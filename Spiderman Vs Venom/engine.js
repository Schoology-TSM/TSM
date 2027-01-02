/* DesktopHut live wallpaper engine — plain WebGL, no libraries.
   A wallpaper calls Wallpaper({...}) with its scene shader, maps and settings.
   The engine provides: image + map loading, cover fit, parallax/mouse/press state,
   the liquid-glass clock, lens finish, settings panel, credits, auto quality, music input. */
window.Wallpaper = function (cfg) {
const TEST = /[?&]test/.test(location.search);

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
const COMMON = {
  vignette: 0.55, grain: 0.3,
  clock: true, clockPos: 'top', h24: true, seconds: false, date: true, clockSize: 1, glass: 'clear', refract: 1,
  music: true, quality: 'auto', fps: 60,
};
const DEFAULTS = { ...COMMON, ...cfg.defaults };
const S = { ...DEFAULTS };
try { Object.assign(S, JSON.parse(localStorage.getItem(cfg.key) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(cfg.key, JSON.stringify(S)); } catch (e) {} };

/* ------------------------------------------------------------------ */
/* WebGL                                                               */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: TEST });
if (!gl) { document.getElementById('ltext').textContent = 'WebGL is not available on this device.'; return; }
gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

const GLSL_COMMON = `
uniform sampler2D uPhoto, uAux;
uniform vec2 uRes, uImg, uPar, uMouse, uClick;
uniform vec4 uCover;
uniform float uZoom, uTime, uDown, uKick, uClickT, uBass;
varying vec2 vUv;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
float fbm3(vec2 p){ float v=0., a=.5; for(int i=0;i<3;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
float luma(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
vec2 toImg(vec2 s){ return (s-.5)*uCover.xy/uZoom+.5+uCover.zw; }
vec3 hue(vec3 c, float a){ const vec3 k=vec3(.57735); float ca=cos(a); return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.-ca); }
/* ---- effects library (fx*) ---- */
vec2 fxToScreen(vec2 i){ return (i-.5-uCover.zw)*uZoom/uCover.xy+.5; }
// drifting glowing dots on a grid: sc = cells per screen height, vel in cells/s, thr = rarity (0..1), sz = dot radius in cell units
float fxField(vec2 sp, float sc, vec2 vel, float thr, float sz, float seed){
  vec2 q=sp*sc+vel*uTime+seed*17.31;
  vec2 id=floor(q), f=fract(q)-.5; float h=hash(id+seed*3.7);
  vec2 o=(vec2(hash(id+1.3),hash(id+2.7))-.5)*.55+.16*vec2(sin(uTime*(.7+h)+h*9.),cos(uTime*(.6+h)+h*7.));
  float d=length(f-o);
  return (smoothstep(sz,0.,d)+exp(-d*d/(sz*sz*10.))*.3)*step(thr,h)*(.55+.45*sin(uTime*(1.5+h*4.)+h*40.));
}
// streaks: elongated particles moving along dir
float fxStreaks(vec2 sp, float sc, vec2 dir, float speed, float thr, float seed){
  vec2 n=vec2(-dir.y,dir.x);
  vec2 q=vec2(dot(sp,dir)*sc*.25-uTime*speed, dot(sp,n)*sc)+seed*9.1;
  vec2 id=floor(q), f=fract(q)-.5; float h=hash(id+seed);
  float w=smoothstep(.08,.0,abs(f.y-(hash(id+4.)-.5)*.6))*smoothstep(.5,.0,abs(f.x));
  return w*step(thr,h);
}
// jagged lightning between a and b (screen space, aspect corrected)
float fxBolt(vec2 p, vec2 a, vec2 b, float seed, float th){
  vec2 d=b-a; float L2=dot(d,d); float s=clamp(dot(p-a,d)/L2,0.,1.);
  vec2 n=normalize(vec2(-d.y,d.x));
  float jag=(fbm3(vec2(s*7.+seed*13.,seed))-.5)*.09+(noise(vec2(s*45.+seed*3.,seed))-.5)*.018;
  float off=dot(p-a,n)-jag*sqrt(L2);
  float taper=sin(3.14159*s); float dd=abs(off)/max(taper,.05);
  float along=step(0.,dot(p-a,d))*step(dot(p-a,d),L2);
  return along*(smoothstep(th,.0,dd)+exp(-dd*55./max(th*200.,1.))*.6)*taper;
}
// expanding shockwave: returns uv offset; k = progress 0..1
vec2 fxShock(vec2 uv, vec2 c, float k, float amp, float asp){
  if(k<=0.||k>=1.) return vec2(0.);
  vec2 d=(uv-c)*vec2(asp,1.); float L=length(d), R=k*1.3;
  float w=exp(-pow((L-R)*9.,2.))*(1.-k);
  return d/(L+1e-4)/vec2(asp,1.)*w*amp;
}
float fxRing(vec2 uv, vec2 c, float R, float wd, float asp){ float L=length((uv-c)*vec2(asp,1.)); return exp(-pow((L-R)/wd,2.)); }
// soft glow of an aux channel (ch selects the channel) sampled around iuv
float fxGlow(vec2 iuv, vec2 r, vec4 ch){ float g=0.; for(int i=0;i<8;i++){ float a=float(i)*.785+.2; g+=dot(texture2D(uAux,iuv+vec2(cos(a),sin(a))*r),ch); } return g/8.; }
float fxSmoke(vec2 p, vec2 flow){ return fbm(p+flow*uTime+fbm3(p*.8+uTime*.02)*1.3); }
float fxBand(float x, float pos, float w){ return exp(-pow((x-pos)/w,2.)); }
float fxBird(vec2 q, float flap){
  float ax=abs(q.x); if(ax>1.) return 0.;
  float h=(.15+.55*flap)*ax-.35*ax*ax*(1.-flap*.5);
  float th=.11*(1.-ax*.8)+.02;
  return max(smoothstep(th,th*.3,abs(q.y-h)), smoothstep(.16,.05,length(q*vec2(1.6,1.))));
}
// burst of particles flying from c (screen space with aspect), k = progress 0..1
float fxBurst(vec2 sp, vec2 c, float k, float seed, float spread, float grav){
  if(k<=0.||k>=1.) return 0.;
  float s=0.;
  for(int i=0;i<28;i++){
    float fi=float(i); float a=hash(vec2(fi,seed))*6.283; float v=(.25+.75*hash(vec2(fi,seed+1.)))*spread;
    float e=1.-pow(1.-k,3.);
    vec2 p=c+vec2(cos(a),sin(a))*v*e-vec2(0.,grav*k*k);
    float d=length(sp-p);
    s+=(smoothstep(.006,.0,d)+exp(-d*d*2500.)*.35)*(1.-k);
  }
  return s;
}
// exact placement: image pixel (y down) -> screen space with aspect (x*asp, y); image pixels -> screen-height units
vec2 fxP2S(vec2 px){ vec2 s=fxToScreen(vec2(px.x/uImg.x,1.-px.y/uImg.y)); return vec2(s.x*uRes.x/uRes.y,s.y); }
float fxPx(float px){ return px/uImg.y*uZoom/uCover.y; }
vec2 fxSwirl(vec2 p, vec2 c, float R, float amt){ vec2 d=p-c; float r=length(d); if(r>R) return p; float a=pow(1.-r/R,2.)*amt; float cs=cos(a), sn=sin(a); return c+mat2(cs,-sn,sn,cs)*d; }
`;

function program(fs) {
  const vs = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv=p*.5+.5; gl_Position=vec4(p,0.,1.); }';
  const pr = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, 'precision highp float;\n' + fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); throw new Error(gl.getShaderInfoLog(s)); }
    gl.attachShader(pr, s);
  }
  gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  const u = {}; const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(pr, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(pr, a.name); }
  return { pr, u };
}
function texture(src) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  return t;
}
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

const scene = program(GLSL_COMMON + cfg.shader);
const post = program(`
uniform sampler2D tScene, tMask, tH; uniform vec2 uRes, uLight; uniform vec3 uTint, uFlashCol;
uniform float uTime, uGlass, uRefr, uFrost, uTintAmt, uVig, uGrain, uFlash, uCA, uLift;
varying vec2 vUv;
float hash(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
vec3 sceneAt(vec2 uv){
  vec2 dc=uv-.5; float k=uCA*length(dc)*.02;
  if(k<.0001) return texture2D(tScene,uv).rgb;
  return vec3(texture2D(tScene,uv+dc*k).r,texture2D(tScene,uv).g,texture2D(tScene,uv-dc*k).b);
}
void main(){
  vec2 uv=vUv; vec3 c=sceneAt(uv);
  if(uGlass>.5){
    float m=texture2D(tMask,uv).r;
    float sh=texture2D(tH,uv+uLight*.006+vec2(0.,.005)).r;
    c*=1.-.32*sh*(1.-m);
    if(m>.002){
      vec2 px=2./uRes;
      float hl=texture2D(tH,uv-vec2(px.x,0.)).r, hr=texture2D(tH,uv+vec2(px.x,0.)).r;
      float hd=texture2D(tH,uv-vec2(0.,px.y)).r, hu=texture2D(tH,uv+vec2(0.,px.y)).r;
      float h=texture2D(tH,uv).r;
      vec3 n=normalize(vec3(-vec2(hr-hl,hu-hd)*5.5,1.));
      vec2 wob=vec2(sin(uv.y*38.+uTime*1.7),cos(uv.x*31.+uTime*1.3))*.0012;
      vec2 off=-n.xy*uRefr+wob+(uv-.5)*-.012*h;
      vec3 acc=vec3(0.);
      for(int i=0;i<6;i++){
        float a=float(i)*1.047+.3; vec2 o=vec2(cos(a),sin(a))*uFrost/uRes;
        acc+=vec3(texture2D(tScene,uv+off*.92+o).r,texture2D(tScene,uv+off+o).g,texture2D(tScene,uv+off*1.1+o).b);
      }
      vec3 g=acc/6.;
      g=g*(1.+.45*uTintAmt)+uTint*uTintAmt*(.2+uLift*1.5)+.03+uLift*(.6+.4*h);
      vec3 L=normalize(vec3(uLight,.75)), H=normalize(L+vec3(0,0,1));
      float spec=pow(max(dot(n,H),0.),70.)*1.4;
      vec3 L2=normalize(vec3(-uLight,.9)), H2=normalize(L2+vec3(0,0,1));
      float spec2=pow(max(dot(n,H2),0.),18.)*.22;
      float fres=pow(1.-n.z,1.6), lit=clamp(dot(n.xy,normalize(uLight)),0.,1.);
      g+=vec3(1.)*(spec+spec2)+mix(vec3(1.),uTint,.3)*fres*(.35+.8*lit);
      g*=1.-.12*(1.-h);
      c=mix(c,g,m);
    }
  }
  c+=uFlashCol*uFlash;
  vec2 v=uv-.5; c*=1.-uVig*.75*smoothstep(.25,.95,length(v*vec2(1.05,1.25)));
  c+=(hash(uv*uRes+fract(uTime*7.1)*97.)-.5)*.07*uGrain;
  gl_FragColor=vec4(c,1.);
}`);

let photoTex = null, auxTex = null, layerTex = [];
const maskCv = document.createElement('canvas'), heightCv = document.createElement('canvas');
const maskTex = texture(), heightTex = texture(), sceneTex = texture();
const fbo = gl.createFramebuffer();
let W = 1, H = 1, CW = 1, CH = 1;   // W,H: scene resolution · CW,CH: screen canvas

const QUALITY = { low: 0.6, medium: 0.8, high: 1, auto: 1 };
let dyn = 1;
// The screen canvas only changes size when the window does: resizing a canvas wipes it to black,
// which showed as a blink. Auto quality changes only the internal scene resolution.
function resize() {
  const w = innerWidth, h = innerHeight;
  const pr = Math.max(0.35, Math.min(Math.min(devicePixelRatio || 1, 2), Math.sqrt(2.1e6 / (w * h))) * (QUALITY[S.quality] || 1));
  const cw = Math.max(2, Math.round(w * pr)), ch = Math.max(2, Math.round(h * pr));
  if (cw !== CW || ch !== CH) {
    CW = cw; CH = ch; canvas.width = CW; canvas.height = CH;
    maskCv.width = heightCv.width = CW; maskCv.height = heightCv.height = CH;
    drawClock(true);
  }
  resizeScene();
  if (photoTex) render(0);   // draw at once so the browser never shows an empty canvas
}
function resizeScene() {
  const k = S.quality === 'auto' ? dyn : 1;
  W = Math.max(2, Math.round(CW * k)); H = Math.max(2, Math.round(CH * k));
  gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
addEventListener('resize', resize);

/* ------------------------------------------------------------------ */
/* Liquid glass clock                                                  */
/* ------------------------------------------------------------------ */
const pad = (n) => String(n).padStart(2, '0');
let dateFmt = null, lastTick = '';
function drawClock(force) {
  const now = new Date();
  const tick = now.getSeconds() * (S.seconds ? 1 : 0) + ':' + now.getMinutes() + ':' + now.getHours();
  if (!force && tick === lastTick) return;
  lastTick = tick;
  const h = now.getHours();
  let time = (S.h24 ? pad(h) : String(h % 12 || 12)) + ':' + pad(now.getMinutes());
  if (S.seconds) time += ':' + pad(now.getSeconds());
  let date = '';
  try { dateFmt = dateFmt || new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); date = dateFmt.format(now); } catch (e) { date = now.toDateString(); }
  const cw = maskCv.width, ch = maskCv.height;
  const ts = Math.min(ch * 0.2, cw * 0.13) * S.clockSize * (S.seconds ? 0.8 : 1);
  const ds = ts * 0.17;
  let x = cw / 2, y = ch * 0.1 + ts * 0.2, align = 'center';
  if (S.clockPos === 'center') y = ch * 0.5 - ts * 0.55;
  if (S.clockPos === 'left') { x = cw * 0.06; align = 'left'; y = ch * 0.93 - ts * 1.15; }
  if (S.clockPos === 'right') { x = cw * 0.94; align = 'right'; y = ch * 0.93 - ts * 1.15; }
  if (S.clockPos === 'topleft') { x = cw * 0.06; align = 'left'; }
  const dateY = y + ds, timeY = dateY + ts * 0.98;
  for (const [cv, blur] of [[maskCv, 0], [heightCv, 1]]) {
    const g = cv.getContext('2d');
    g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#fff'; g.textAlign = align; g.textBaseline = 'alphabetic';
    if (S.date) {
      g.font = `500 ${ds}px Outfit, "Segoe UI", sans-serif`;
      if ('letterSpacing' in g) g.letterSpacing = `${ds * 0.01}px`;
      g.filter = blur ? `blur(${ds * 0.07}px)` : 'none';
      g.fillText(date, x, dateY);
    }
    g.font = `600 ${ts}px Outfit, "Segoe UI", sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${-ts * 0.02}px`;
    g.filter = blur ? `blur(${ts * 0.04}px)` : 'none';
    g.fillText(time, x, timeY);
    if (blur) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35;
      g.filter = `blur(${ts * 0.09}px)`; g.fillText(time, x, timeY);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
  }
  for (const [t, cv] of [[maskTex, maskCv], [heightTex, heightCv]]) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  }
}

/* ------------------------------------------------------------------ */
/* Input & shared state                                                */
/* ------------------------------------------------------------------ */
const st = {
  t: 0, dt: 0, S,
  mouse: { x: 0.5, y: 0.5 }, ms: { x: 0.5, y: 0.5 }, lastMove: -99,
  down: 0, pressed: false, holdT: 0, kick: 0, click: { x: 0.5, y: 0.5, t: -99 },
  bass: 0, flash: 0, flashCol: [1, 1, 1], ca: 0, shake: 0,
};
let pressAt = null;
addEventListener('pointermove', (e) => { st.mouse.x = e.clientX / innerWidth; st.mouse.y = 1 - e.clientY / innerHeight; st.lastMove = st.t; wake(); });
canvas.addEventListener('pointerdown', (e) => {
  st.pressed = true; st.holdT = 0;
  pressAt = { x: e.clientX / innerWidth, y: 1 - e.clientY / innerHeight };
  cfg.onPress && cfg.onPress(st, pressAt.x, pressAt.y);
});
const release = () => {
  if (!st.pressed) return;
  st.pressed = false;
  st.click = { x: pressAt.x, y: pressAt.y, t: st.t };
  cfg.onRelease && cfg.onRelease(st, pressAt.x, pressAt.y, st.holdT);
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input,button')) { if (e.key === 'Escape') togglePanel(false); return; }
  if (e.key === 's' || e.key === 'S') togglePanel();
  if (e.key === 'Escape') togglePanel(false);
});
let bassRaw = 0;
if (window.dh && typeof window.dh.onAudio === 'function') {
  window.dh.onAudio((a) => { let s = 0; for (let i = 0; i < 6; i++) s += (a[i] || 0) + (a[64 + i] || 0); bassRaw = s / 12; });
}
window.wallpaperPropertyListener = { applyUserProperties(p) { for (const k in p) if (k in S) S[k] = p[k].value; apply(); } };

/* ------------------------------------------------------------------ */
/* Settings panel                                                      */
/* ------------------------------------------------------------------ */
const UI = [
  ...cfg.ui,
  ['Lens', [['vignette', 'range', 'Vignette', 0, 1], ['grain', 'range', 'Film grain', 0, 1]]],
  ['Clock', [
    ['clock', 'toggle', 'Show clock'],
    ['glass', 'seg', 'Glass', [['clear', 'Clear'], ['frosted', 'Frosted'], ['tinted', 'Tinted']]],
    ['clockPos', 'seg', 'Position', [['top', 'Top'], ['topleft', 'Top left'], ['center', 'Center'], ['left', 'Bottom left'], ['right', 'Bottom right']]],
    ['clockSize', 'range', 'Size', 0.3, 1.5], ['refract', 'range', 'Refraction', 0, 2],
    ['h24', 'toggle', '24-hour time'], ['seconds', 'toggle', 'Seconds'], ['date', 'toggle', 'Date'],
  ]],
  ['Performance', [
    ['quality', 'seg', 'Quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]],
    ['fps', 'seg', 'Frame rate', [[30, '30'], [60, '60'], [0, 'Max']]],
    ['music', 'toggle', 'React to music'],
  ]],
];
const fmt = (v) => Math.round(v * 100) + '%';
function rowHTML([k, type, label, a, b]) {
  if (type === 'seg') return `<div class="row stack"><label>${label}</label><div class="seg" role="group" aria-label="${label}">${a.map(([v, l]) =>
    `<button data-k="${k}" data-v="${v}" class="${String(S[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
  if (type === 'toggle') return `<div class="row"><label for="s-${k}">${label}</label><input class="sw" type="checkbox" id="s-${k}" data-k="${k}" ${S[k] ? 'checked' : ''}></div>`;
  return `<div class="row"><label for="s-${k}">${label}</label><span class="rng"><input type="range" id="s-${k}" data-k="${k}" min="${a}" max="${b}" step="0.01" value="${S[k]}"><output>${fmt(S[k])}</output></span></div>`;
}
const pbody = document.getElementById('pbody');
function renderPanel() {
  pbody.innerHTML = UI.map(([title, rows]) => `<section class="sec"><h3>${title}</h3>${rows.map(rowHTML).join('')}</section>`).join('') +
    `<div class="foot"><button id="reset">Reset to defaults</button></div>
     <p class="note">Settings are saved on this device. Press S to open or close this panel.</p>
     <section class="credits"><h3>Credits</h3>
       <a href="https://desktophut.com" target="_blank" rel="noopener"><b>DesktopHut.com</b><span>More live wallpapers</span><i>↗</i></a>
       <p>Live wallpaper by DesktopHut. © ${new Date().getFullYear()} DesktopHut.com</p>
     </section>`;
}
renderPanel();
pbody.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'reset') { Object.assign(S, DEFAULTS); save(); renderPanel(); apply(); return; }
  const k = b.dataset.k; if (!k) return;
  S[k] = typeof DEFAULTS[k] === 'number' ? Number(b.dataset.v) : b.dataset.v;
  b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  save(); apply();
});
pbody.addEventListener('input', (e) => {
  const el = e.target, k = el.dataset.k; if (!k) return;
  S[k] = el.type === 'checkbox' ? el.checked : Number(el.value);
  if (el.type === 'range') el.nextElementSibling.textContent = fmt(S[k]);
  save(); apply();
});
const panel = document.getElementById('panel'), gear = document.getElementById('gear');
function togglePanel(force) { const open = force ?? !panel.classList.contains('open'); panel.classList.toggle('open', open); if (open) wake(); }
gear.addEventListener('click', () => togglePanel());
document.getElementById('close').addEventListener('click', () => togglePanel(false));
let idleTimer = 0;
function wake() {
  gear.classList.remove('idle'); clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (!panel.classList.contains('open')) gear.classList.add('idle'); }, 3500);
}

let builtQuality = '';
function apply() {
  const a = cfg.accent ? cfg.accent(S) : '#9fb4ff';
  document.documentElement.style.setProperty('--acc', a);
  if (builtQuality !== S.quality) { builtQuality = S.quality; dyn = 1; resize(); }
  cfg.onApply && cfg.onApply(st);
  drawClock(true);
}

/* ------------------------------------------------------------------ */
/* Frame                                                               */
/* ------------------------------------------------------------------ */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
function setU(u, name, v) {
  const loc = u[name]; if (loc == null) return;
  if (typeof v === 'number') gl.uniform1f(loc, v);
  else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
  else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
  else gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
}

function render(dt) {
  st.dt = dt; const t = (st.t += dt);
  // when the mouse rests, the point of interest drifts on its own
  const idle = Math.min(Math.max((t - st.lastMove - 5) / 3, 0), 1);
  const ax = 0.5 + 0.22 * Math.sin(t * 0.09), ay = 0.5 + 0.12 * Math.sin(t * 0.13 + 1);
  const tx = st.mouse.x + (ax - st.mouse.x) * idle, ty = st.mouse.y + (ay - st.mouse.y) * idle;
  st.ms.x = damp(st.ms.x, tx, 3, dt); st.ms.y = damp(st.ms.y, ty, 3, dt);
  if (st.pressed) st.holdT += dt;
  st.down = damp(st.down, st.pressed ? 1 : 0, st.pressed ? 2.5 : 6, dt);
  st.kick = Math.max(0, st.kick - dt * 1.2);
  st.flash = Math.max(0, st.flash - dt * 2.5);
  st.ca = Math.max(0, st.ca - dt * 2);
  st.shake = Math.max(0, st.shake - dt * 2.5);
  st.bass = damp(st.bass, S.music ? bassRaw : 0, 12, dt);

  const extra = cfg.frame ? cfg.frame(st) || {} : {};

  const sa = W / H, ia = cfg.size[0] / cfg.size[1];
  const cx = sa > ia ? 1 : sa / ia, cy = sa > ia ? ia / sa : 1;
  const zoom = extra.uZoom || 1.04;
  const sk = st.shake * st.shake * 0.006;

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H);
  gl.useProgram(scene.pr); const u = scene.u;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, photoTex); gl.uniform1i(u.uPhoto, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, auxTex); gl.uniform1i(u.uAux, 1);
  layerTex.forEach((lt, i) => { if (u['uL' + i]) { gl.activeTexture(gl.TEXTURE2 + i); gl.bindTexture(gl.TEXTURE_2D, lt); gl.uniform1i(u['uL' + i], 2 + i); } });
  setU(u, 'uRes', [W, H]); setU(u, 'uImg', cfg.size);
  setU(u, 'uCover', [cx, cy, (Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk]);
  setU(u, 'uZoom', zoom); setU(u, 'uTime', t);
  setU(u, 'uPar', [(st.ms.x - 0.5) * -2, (st.ms.y - 0.5) * -2]);
  setU(u, 'uMouse', [st.ms.x, st.ms.y]);
  setU(u, 'uDown', st.down); setU(u, 'uKick', st.kick); setU(u, 'uBass', st.bass);
  setU(u, 'uClick', [st.click.x, st.click.y]); setU(u, 'uClickT', t - st.click.t);
  for (const k in extra) if (k !== 'uZoom') setU(u, k, extra[k]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, CW, CH);
  gl.useProgram(post.pr); const p = post.u;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.uniform1i(p.tScene, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(p.tMask, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, heightTex); gl.uniform1i(p.tH, 2);
  setU(p, 'uRes', [CW, CH]); setU(p, 'uTime', t);
  const lx = (st.ms.x - 0.5) * 1.8 - 0.2, ly = (st.ms.y - 0.5) * 1.2 + 0.55, ll = Math.hypot(lx, ly) || 1;
  setU(p, 'uLight', [lx / ll, ly / ll]);
  const tint = cfg.glassTint ? cfg.glassTint(S) : [1, 1, 1];
  const GL = { clear: [0, 0.45, [1, 1, 1]], frosted: [7, 0.7, [1, 1, 1]], tinted: [3, 1, tint] }[S.glass] || [0, 0.45, [1, 1, 1]];
  setU(p, 'uGlass', S.clock ? 1 : 0); setU(p, 'uRefr', 0.022 * S.refract);
  setU(p, 'uFrost', GL[0]); setU(p, 'uTintAmt', GL[1]); setU(p, 'uTint', GL[2]);
  setU(p, 'uVig', S.vignette); setU(p, 'uGrain', S.grain);
  setU(p, 'uLift', cfg.glassLift || 0); setU(p, 'uFlash', st.flash); setU(p, 'uFlashCol', st.flashCol); setU(p, 'uCA', (cfg.baseCA || 0) + st.ca);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  if (S.clock) drawClock(false);
}

let ema = 0, calm = 0, lastAdjust = 0;
function autoQuality(dt) {
  if (S.quality !== 'auto') return;
  const target = 1 / (S.fps || 60);
  ema = ema ? ema * 0.95 + dt * 0.05 : dt;
  if (st.t < 4 || st.t - lastAdjust < 2) return;   // ignore the slow first seconds (loading, shader compile)
  if (ema > target * 1.2 && dyn > 0.5) { dyn = Math.max(0.5, dyn * 0.85); lastAdjust = st.t; calm = 0; resizeScene(); }
  else if (ema < target * 1.05) { calm += dt; if (calm > 6 && dyn < 1) { dyn = Math.min(1, dyn * 1.1); lastAdjust = st.t; calm = 0; resizeScene(); } }
  else calm = 0;
}
let acc = 0, last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  const raw = Math.min((now - last) / 1000, 0.1); last = now;
  if (S.fps) { acc += raw; if (acc < 1 / S.fps - 0.002) return; }
  const dt = S.fps ? Math.min(acc, 0.1) : raw; acc = 0;
  render(dt); autoQuality(dt);
}

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */
const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
document.getElementById('lbar').style.width = '40%';
const layerSrc = window.WP_DATA.layers || [];
Promise.all([load(window.WP_DATA.photo), load(window.WP_DATA.aux), Promise.all(layerSrc.map(load)),
  document.fonts ? Promise.all([document.fonts.load('600 100px Outfit'), document.fonts.load('500 40px Outfit')]).catch(() => {}) : 0])
.then(([ph, ax, lys]) => {
  photoTex = texture(ph); auxTex = texture(ax); layerTex = lys.map((l) => texture(l));
  document.getElementById('lbar').style.width = '100%';
  apply();
  document.getElementById('loader').classList.add('gone');
  if (TEST) {
    window.__render = (t, mx = 0.5, my = 0.5, extra) => {
      st.mouse.x = st.ms.x = mx; st.mouse.y = st.ms.y = my; st.lastMove = t; st.t = t - 1 / 60;
      if (extra) extra({ S, apply, st, cfg });
      render(1 / 60); return true;
    };
    window.__ready = true; return;
  }
  const hint = document.getElementById('hint');
  setTimeout(() => hint.classList.remove('off'), 1200);
  setTimeout(() => hint.classList.add('off'), 7500);
  wake();
  last = performance.now();
  requestAnimationFrame(frame);
}).catch((e) => { document.getElementById('ltext').textContent = 'Could not load the wallpaper.'; console.error(e); });
};
