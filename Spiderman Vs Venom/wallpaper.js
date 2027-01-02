/* Face Off — rigged 2.5D live wallpaper. Image px measurements are in the shader. */
const MOODS = {"classic": {"name": "Classic", "hue": 0, "sat": 1, "light": [0.3, 0.95, 1]}, "blood": {"name": "Blood", "hue": 0, "sat": 1, "light": [1, 0.25, 0.2]}, "toxic": {"name": "Toxic", "hue": 0, "sat": 1, "light": [0.5, 1, 0.4]}, "violet": {"name": "Violet", "hue": 0, "sat": 1, "light": [0.75, 0.45, 1]}, "gold": {"name": "Gold", "hue": 0, "sat": 1, "light": [1, 0.8, 0.35]}};
const mood = (S) => MOODS[S.mood] || MOODS[Object.keys(MOODS)[0]];
let charge = 0, squint = 0, lastT = 0, pmx = .5, pmy = .5, mvx = 0, mvy = 0;
function mvel(st, dt) { if (dt > 0) { const k = Math.min(dt * 5, 1); mvx += (Math.max(-3, Math.min(3, (st.ms.x - pmx) / dt)) - mvx) * k; mvy += (Math.max(-3, Math.min(3, (st.ms.y - pmy) / dt)) - mvy) * k; } pmx = st.ms.x; pmy = st.ms.y; return [mvx, mvy]; }

let evNext = 6, evT = -99;
function extraU(st, dt) {
  const t = st.t;
  if (t > evNext) { evT = t; evNext = t + 16 + Math.random() * 12; }
  if (st.click.t > evT && t - st.click.t < 0.1) evT = st.click.t;
  const k = t - evT; const f = k >= 0 && k < 4 ? (1 - Math.exp(-k * 10)) * Math.exp(-k * 1.1) : 0;
  const cam = st.S.cam ?? 1; const z = 1.06 + (0.03 * (0.5 - 0.5 * Math.cos(t * 2 * Math.PI / 44)) + 0.004 * Math.sin(t * 0.7)) * cam;
  return { uFlash: f, uGust: k >= 0 && k < 4 ? Math.sin(Math.min(k / 4, 1) * Math.PI) : 0, uZoom: z, uFlat: 1 };
}

Wallpaper({
  key: 'dh13.versus.v1', size: [2576, 1449], glassLift: 0.04,
  defaults: {"mood": "classic", "a1": 1, "a2": 1, "a3": 1, "a4": 1, "eyes": 1, "embers": 1, "bloom": 0.55, "bokeh": 0, "fog": 1, "mlight": 0, "cam": 1, "parallax": 0.8, "clockPos": "topleft", "clockSize": 0.72},
  ui: [['Mood', [['mood', 'seg', 'Mood', Object.entries(MOODS).map(([k, m]) => [k, m.name])]]], ...[["Fight", [["a1", "range", "Glowing eyes", 0, 2], ["embers", "range", "Neon outline", 0, 2], ["a3", "range", "Venom gloss & web glints", 0, 2]]], ["Scene", [["a2", "range", "Storm fog", 0, 2], ["a4", "range", "Lightning & surges", 0, 2]]], ["Look", [["bloom", "range", "Bloom", 0, 2], ["cam", "range", "Camera motion", 0, 2]]]]],
  accent: (S) => `rgb(${mood(S).light.map((v) => Math.round(Math.max(.25, v) * 230)).join(',')})`,
  glassTint: (S) => mood(S).light,
  onRelease(st) { st.flash = 0.09; st.flashCol = mood(st.S).light; st.ca = 1.2; st.shake = 0.5;  },
  frame(st) {
    const S = st.S, M = mood(S), t = st.t;
    const dt = Math.min(Math.max(t - lastT, 0), 0.1); lastT = t;
    charge += ((st.down ? 1 : 0) - charge) * Math.min(dt * (st.down ? 1.2 : 4), 1);
    const ph = (t / 4.8) % 1; const breath = Math.sin(ph * Math.PI * 2) * 0.5 + Math.sin(ph * Math.PI * 4 - 1.2) * 0.12;
    const sq = typeof squintAt === 'function' ? squintAt(st) : 0; squint += (sq - squint) * Math.min(dt * 10, 1);
    const X = typeof extraU === 'function' ? extraU(st, dt) : {};
    const ck = t - st.click.t, cam = S.cam ?? 1; const punch = ck >= 0 && ck < 2 ? 0.032 * Math.exp(-ck * 2.6) * (1 - Math.exp(-ck * 25)) : 0;
    return { ...X, uMV: mvel(st, dt), uZoom: X.uZoom != null ? X.uZoom + punch * cam : 1.055 + (Math.sin(t * 0.045) * 0.006 + punch) * cam, uParAmt: S.parallax, uHue: M.hue, uSat: M.sat, uLight: M.light, uSel: 0, uBloomThr: 0.82, uFogK: 0.3, uAmt3: [S.fog ?? 1, S.mlight ?? 1, S.cam ?? 1, 0],
      uBreath: breath, uPulse: 0.5 + 0.5 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1), uCharge: charge, uSquint: squint,
      uAmt: [S.a1 ?? 1, S.a2 ?? 1, S.a3 ?? 1, S.a4 ?? 1], uAmt2: [S.embers ?? 1, S.eyes ?? 1, S.bloom ?? 1, S.bokeh ?? 1], uSpin: X.uSpin ?? 0, uSpin2: X.uSpin2 ?? 0, uGl: X.uGl ?? 0 };
  },
  shader: `
uniform sampler2D uL0,uL1,uL2,uL3; uniform vec4 uAmt3; uniform float uFogK,uSpin,uSpin2,uGl,uBloomThr,uParAmt,uHue,uSat,uBreath,uPulse,uSel,uCharge,uSquint; uniform vec3 uLight; uniform vec4 uAmt,uAmt2; uniform vec2 uMV; uniform float uFlat,uFlash,uGust;
vec2 rot(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
float ell(vec2 p,vec2 c,vec2 r,float soft){ return smoothstep(1.,1.-soft,length((p-c)/r)); }
vec2 UV(vec2 q){ return vec2(q.x/uImg.x,1.-q.y/uImg.y); }
vec3 PH(vec2 q){ vec2 uv=UV(q); float a=max(texture2D(uL1,uv).r,uFlat);
  vec2 qb=q-vec2(uPar.x*uImg.x,-uPar.y*uImg.y)*.0058*uParAmt*(1.-uFlat);                       // the clean background plate sits deeper than the subject
  return mix(texture2D(uL0,UV(qb)).rgb,texture2D(uPhoto,uv).rgb,a); }
float RL(vec2 q,vec2 src,float rad){ vec2 uv=UV(q); vec2 n2=texture2D(uL2,uv).rg*2.-1.; vec3 N=vec3(n2,sqrt(max(1.-dot(n2,n2),0.)));
  vec2 dv=src-q; vec3 Ld=normalize(vec3(dv,240.)); float lam=max(dot(N,Ld),0.);
  float rim=pow(1.-N.z,1.3)*max(dot(normalize(n2+1e-4),normalize(dv+1e-4)),0.);
  return (lam*.55+rim*2.4)*smoothstep(.03,.35,luma(texture2D(uPhoto,uv).rgb))*exp(-length(dv)/rad); }
vec3 BLOOM(vec2 q,float thr,float r){ vec3 s=vec3(0.); for(int i=0;i<10;i++){ float fi=float(i); float a=fi*2.39996+hash(q+fract(uTime))*6.2832; float rr=r*(.25+.75*fract(fi*.618+hash(q.yx)*.5)); s+=max(PH(q+vec2(cos(a),sin(a))*rr)-thr,0.); } return s/10.; }
float BOKEH(vec2 sp,float sc,float seed){ vec2 g=sp*sc+vec2(seed*7.3,uTime*.015*sc); vec2 id=floor(g), f=fract(g)-.5; float h=hash(id+seed);
  vec2 o=(vec2(hash(id+3.1),hash(id+5.7))-.5)*.5+.07*vec2(sin(uTime*.3+h*6.),cos(uTime*.25+h*5.)); float dd=length(f-o); float r=.1+.16*h;
  return step(.7,h)*(smoothstep(r,r*.88,dd)*.55+smoothstep(r,0.,dd)*.45)*(.55+.45*sin(uTime*.4+h*20.)); }
float SHAFTS(vec2 p,vec2 c,float n){ vec2 v=p-c; float a=atan(v.y,v.x); return pow(noise(vec2(a*n,uTime*.12))*.6+noise(vec2(a*n*2.7,-uTime*.09))*.4,3.); }

vec3 SCR(vec3 a,vec3 b){ a=clamp(a,0.,1.); return 1.-(1.-a)*(1.-clamp(b,0.,1.)); }
vec3 NRM(vec2 q){ vec2 n2=texture2D(uL2,UV(q)).rg*2.-1.; return vec3(n2,sqrt(max(1.-dot(n2,n2),0.))); }
float SPEC(vec2 q,vec2 L,float h,float sh){ vec3 N=NRM(q); vec3 l=normalize(vec3(L-q,h)); vec3 H=normalize(l+vec3(0.,0.,1.)); return pow(max(dot(N,H),0.),sh); }
float STAR(vec2 v,float s){ float r2=dot(v,v); return exp(-r2/(s*s))+exp(-v.y*v.y/(s*s*.015))*exp(-abs(v.x)/(s*6.5))*.5+exp(-v.x*v.x/(s*s*.015))*exp(-abs(v.y)/(s*3.))*.3+exp(-r2/(s*s*20.))*.1; }
float SPK(vec2 v,float s){ float r2=dot(v,v); vec2 a=abs(v); vec2 b=abs(rot(v,.785398));
  float rays=exp(-a.y/(s*.16))*exp(-a.x/(s*3.2))+exp(-a.x/(s*.16))*exp(-a.y/(s*3.2))+.35*(exp(-b.y/(s*.14))*exp(-b.x/(s*1.6))+exp(-b.x/(s*.14))*exp(-b.y/(s*1.6)));
  return exp(-r2/(s*s*.35))+rays*.7+exp(-r2/(s*s*10.))*.12; }
float SWP(float s,float P){ float x=s-P; return exp(-x*x/(16.*16.))*.85+exp(-x*x/(70.*70.))*.28+exp(-x*x/(190.*190.))*.07; }
float SMK(vec2 s){ vec2 q2=s*1.3; q2.y-=uTime*.03; float w1=fbm(q2+vec2(uTime*.015,0.)); float w2=fbm(q2*1.7+w1*1.6+vec2(0.,-uTime*.04)); return fbm(q2*2.+vec2(w1,w2)*1.8); }
vec2 SWIRL(vec2 s,vec2 c,float r,float amt){ vec2 v=s-c; float f=exp(-dot(v,v)/(r*r)); return c+rot(v,amt*f)+normalize(v+1e-4)*f*r*.25; }
float EMB(vec2 sp,float sc,float seed,float speed,float thr,float soft){ vec2 g=(sp-vec2(0.,uTime*speed))*sc+seed*7.7; vec2 id=floor(g), f=fract(g)-.5; float h=hash(id+seed);
  if(h<thr) return 0.; vec2 o=(vec2(hash(id+1.3),hash(id+2.9))-.5)*.55+vec2(.16*sin(uTime*(.9+h)+h*40.),0.);
  vec2 v=f-o; float len=.05+.05*h; float d=length(vec2(v.x,max(abs(v.y)-len,0.))); float r=.012+.012*hash(id+4.4);
  return smoothstep(r*(1.+soft*3.),r*.2,d)*(.35+.65*smoothstep(-len,len,v.y))*(.55+.45*sin(uTime*(5.+h*7.)+h*50.)); }
float MOTE(vec2 sp,float sc,float seed,float soft){ vec2 g=sp*sc+vec2(uTime*.012,-uTime*.02)*sc+seed*3.1; vec2 id=floor(g), f=fract(g)-.5; float h=hash(id+seed);
  vec2 o=(vec2(hash(id+1.3),hash(id+2.9))-.5)*.6+.1*vec2(sin(uTime*.35+h*30.),cos(uTime*.29+h*17.)); float r=.025+.05*h;
  return step(.6,h)*smoothstep(r,r*soft,length(f-o))*(.55+.45*sin(uTime*.7+h*40.)); }
vec4 AX(vec2 q){ return texture2D(uAux,vec2(q.x/uImg.x,1.-q.y/uImg.y)); }
void main(){
  float asp=uRes.x/uRes.y; vec2 sp=vec2(vUv.x*asp,vUv.y); float t=uTime;
  float k=clamp(uClickT/2.,0.,1.); float on=step(0.,uClickT)*step(uClickT,2.); float surge=on*(1.-k)*(1.-k);
  vec2 iuv=toImg(vUv)+uPar*.007*uParAmt;
  vec2 p=vec2(iuv.x,1.-iuv.y)*uImg; vec4 A=texture2D(uAux,iuv); vec2 d=vec2(0.);

  float fgw=texture2D(uL1,UV(p)).r;
  float srg=uFlash;

  // both fighters are solid layers that move on their own: Venom lunges and breathes, Spider-Man leans back and braces.
  // Each moves as one rigid piece (no bending), over a rebuilt background.
  float lv=smoothstep(-.6,1.,sin(t*.55))+srg*1.6;
  vec2 cV=vec2(1550.,760.), cS=vec2(760.,560.);
  float sV=1.+.012*lv+.004*sin(t*1.9), sS=1.-.005*lv+.003*sin(t*1.5+1.);
  vec2 oV=vec2(-14.*lv-3.*sin(t*1.7),5.*sin(t*1.1)-4.*lv), oS=vec2(-8.*lv+2.*sin(t*1.3),3.*sin(t*1.2+1.)-3.*lv);
  vec2 pv=cV+(p-cV-oV)/sV, ps=cS+(p-cS-oS)/sS;
  float tz=smoothstep(1950.,2150.,pv.x)*smoothstep(380.,520.,pv.y);                          // his back tendrils writhe
  pv+=vec2(fbm3(pv*.006+vec2(t*.35,-t*.2))-.5,fbm3(pv*.006+vec2(3.,t*.3))-.5)*34.*tz*uAmt.x;
  float aV=texture2D(uL1,UV(pv)).r*smoothstep(1170.,1290.,pv.x), aS=texture2D(uL1,UV(ps)).r*(1.-smoothstep(1170.,1290.,ps.x));
  vec3 col=texture2D(uL0,UV(p)).rgb;
  col=mix(col,texture2D(uPhoto,UV(ps)).rgb,aS); col=mix(col,texture2D(uPhoto,UV(pv)).rgb,aV);
  vec4 B=mix(mix(vec4(0.),AX(ps),aS),AX(pv),aV);
  vec2 q=p; float bg=1.-max(aV,aS);
  // storm: rolling fog, real lightning bolts behind them
  float fA=SMK(sp*.9+vec2(t*.02,0.)), fB=SMK(sp*1.8+vec2(-t*.03,3.));
  float fog=smoothstep(.45,.85,fA)*.6+smoothstep(.5,.88,fB)*.4;
  float lcyc=fract(t/7.3); float strike=step(lcyc,.08)*(.6+.4*step(.5,fract(t*11.)))+srg*(.6+.4*step(.5,fract(t*9.)));
  col+=vec3(.35,.5,.65)*fog*bg*(.1+strike*.9)*uAmt.y;
  vec2 b0=vec2(.55+.25*hash(vec2(floor(t/7.3),1.)),1.05), b1=vec2(.6+.35*hash(vec2(floor(t/7.3),2.)),.25);
  col+=vec3(.75,.85,1.)*fxBolt(sp,vec2(b0.x*asp,b0.y),vec2(b1.x*asp,b1.y),floor(t/7.3),.0025)*strike*bg*uAmt.w;
  col+=vec3(.5,.65,.85)*bg*strike*.1*uAmt.w;
  // eyes: heartbeat pulse and bloom (they ride with each fighter)
  float hb=fract(t/3.6); float beat=exp(-hb*6.)*(1.-exp(-hb*60.))+.6*step(.16,hb)*exp(-max(hb-.16,0.)*6.)*(1.-exp(-max(hb-.16,0.)*60.));
  float eg=.45+beat*.5+srg*1.3+strike*.3;
  col=mix(col,col+uLight*eg*.9,B.r*uAmt.x);
  vec2 eS=cS+(vec2(1062.,612.)-cS)*sS+oS, eV=cV+(vec2(1440.,628.)-cV)*sV+oV;
  for(int i=0;i<2;i++){ vec2 v=sp-fxP2S(i==0?eS:eV); col+=uLight*(exp(-dot(v,v)/.0012)*.35+exp(-v.y*v.y/.00001)*exp(-abs(v.x)/.08)*.25)*eg*uAmt.x; }
  // Venom's hot breath steams out of his jaws
  vec2 mo2=cV+(vec2(1430.,1080.)-cV)*sV+oV; vec2 sv2=q-mo2;
  float puff=fract(t/4.2); float env=smoothstep(0.,.15,puff)*smoothstep(1.,.4,puff);
  vec2 sq=sv2+vec2(puff*260.,puff*180.);
  float steam=smoothstep(.45,.8,SMK(q/uImg.y*2.5+vec2(t*.1,t*.15)))*exp(-length(sq/vec2(220.,140.)))*env*bg;
  col+=vec3(.6,.7,.8)*steam*.55*uAmt.y;
  // neon outline flickers like a live tube; spider-sense ring on surges
  float nf=.7+.3*sin(t*2.3)*sin(t*5.1)+.3*step(.985,hash(vec2(floor(t*20.),3.)));
  col+=vec3(1.,.25,.2)*B.g*(nf+srg*1.5)*.9*uAmt2.x;
  float pr=length(q-cS-oS-(vec2(820.,520.)-cS));
  col+=vec3(1.,.3,.25)*exp(-pow((pr-(1.-srg)*1400.)/40.,2.))*smoothstep(.02,.25,srg)*bg*.6*uAmt.w;
  // liquid sheen crawls over Venom; webs glint in a travelling wave
  float flow=pow(noise(q*.006+vec2(t*.14,-t*.2))*.6+noise(q*.016-vec2(t*.22,-t*.1))*.4,4.)*3.;
  col=SCR(col,mix(uLight,vec3(1.),.6)*B.a*flow*.45*uAmt.z);
  float ww=pow(.5+.5*sin(q.x*.012+q.y*.008-t*2.),10.);
  col+=vec3(1.)*B.b*(ww*1.2+srg*.5)*uAmt.z;
  col+=vec3(.7,.85,1.)*strike*.18*(1.-bg)*smoothstep(.1,.5,luma(col))*uAmt.w;              // lightning catches them too

  vec2 mpi=toImg(uMouse); vec2 mp=vec2(mpi.x,1.-mpi.y)*uImg;
  float f1=fbm(sp*1.3+uPar*.05*uParAmt+vec2(t*.015,-t*.01)), f2=fbm(sp*2.7+uPar*.1*uParAmt+vec2(-t*.03,t*.012));
  col+=uLight*(smoothstep(.5,.95,f1)*.05+smoothstep(.55,.95,f2)*.035)*uAmt3.x*uFogK;   // drifting atmosphere at two depths
  col+=(BLOOM(q,uBloomThr,20.)*.55+BLOOM(q,uBloomThr+.08,58.)*.4)*uAmt2.z*(1.+surge*.6);
  col+=uLight*BOKEH(sp+uPar*.05*uParAmt,3.2,1.)*.09*uAmt2.w+mix(uLight,vec3(1.),.4)*BOKEH(sp+uPar*.1*uParAmt,1.7,2.)*.06*uAmt2.w;
  vec3 ex=max(col-.82,0.); col=min(col,.82)+ex/(1.+ex*5.56);                      // soft highlight shoulder, no blown flats
  vec3 cc0=clamp(col,0.,1.); col=mix(col,cc0*cc0*(3.-2.*cc0),.18);
  vec3 hcol=hue(col,uHue); float selw=uSel>.5?clamp((col.r-max(col.g,col.b))*3.,0.,1.):1.;
  col=mix(col,hcol,selw); col=mix(vec3(luma(col)),col,uSat);
  col*=1.+uBass*.12;
  gl_FragColor=vec4(max(col,0.),1.);
}`,
});
