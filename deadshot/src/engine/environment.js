// Sky, lights, fog and the dynamic weather system.

import * as THREE from '../../vendor/three/three.module.js';
import { WEATHER } from '../config/maps.js';

const skyVert = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w;
}`;

const skyFrag = `
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 bottom;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunSize;
uniform float haze;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, bottom, clamp(-h * 3.0, 0.0, 1.0));
  float d = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  col += sunColor * (pow(d, 900.0 / sunSize) * 1.4 + pow(d, 12.0) * 0.18);
  col = mix(col, horizon, haze * (1.0 - clamp(abs(h) * 2.5, 0.0, 1.0)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function circleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Environment {
  constructor(scene, env, quality = 'high') {
    this.scene = scene;
    this.env = env;
    this.quality = quality;

    const fogColor = new THREE.Color(env.fogColor);
    scene.fog = new THREE.Fog(fogColor, env.fogNear, env.fogFar);
    scene.background = fogColor.clone();

    if (!env.indoor) {
      const skyMat = new THREE.ShaderMaterial({
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(env.skyTop) },
          horizon: { value: new THREE.Color(env.skyHorizon) },
          bottom: { value: new THREE.Color(env.skyBottom || env.skyHorizon) },
          sunDir: { value: new THREE.Vector3(...env.sunDir).normalize() },
          sunColor: { value: new THREE.Color(env.sunColor) },
          sunSize: { value: env.sunSize || 1 },
          haze: { value: 0 },
        },
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 12), skyMat);
      this.sky.renderOrder = -1;
      this.sky.frustumCulled = false;
      scene.add(this.sky);
    }

    this.hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, env.hemiIntensity);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(env.sunColor, env.sunIntensity);
    const sd = new THREE.Vector3(...env.sunDir).normalize();
    this.sunDir = sd;
    this.sun.position.copy(sd).multiplyScalar(120);
    this.sun.target.position.set(0, 0, 0);
    scene.add(this.sun);
    scene.add(this.sun.target);
    if (quality !== 'low' && env.shadows !== false) {
      this.sun.castShadow = true;
      const size = env.shadowSize || 60;
      const cam = this.sun.shadow.camera;
      cam.left = -size;
      cam.right = size;
      cam.top = size;
      cam.bottom = -size;
      cam.near = 10;
      cam.far = 300;
      const res = quality === 'high' ? 4096 : 2048;
      this.sun.shadow.mapSize.set(res, res);
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.04;
    }

    this.baseFogFar = env.fogFar;
    this.baseFogNear = env.fogNear;
    this.baseSun = env.sunIntensity;
    this.baseHemi = env.hemiIntensity;
    this.baseFogColor = fogColor.clone();
    this.stormColor = new THREE.Color(env.stormColor || 0x8a9099);

    this.weatherList = env.weather || ['clear'];
    this.weather = this.weatherList[0];
    this.target = WEATHER[this.weather];
    this.current = { fogMul: this.target.fogMul, sunMul: this.target.sunMul, rain: 0, snow: 0, storm: 0 };
    this.nextChange = 50 + Math.random() * 40;
    this.onWeatherChange = null;
    this.buildParticles();
  }

  buildParticles() {
    // rain streaks
    const rainCount = this.quality === 'low' ? 700 : 1600;
    const rp = new Float32Array(rainCount * 6);
    this.rainSeed = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainSeed[i * 3] = (Math.random() - 0.5) * 60;
      this.rainSeed[i * 3 + 1] = Math.random() * 30;
      this.rainSeed[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaec2d6, transparent: true, opacity: 0, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rainCount = rainCount;
    this.scene.add(this.rain);

    const snowCount = this.quality === 'low' ? 900 : 2400;
    const sp = new Float32Array(snowCount * 3);
    this.snowSeed = new Float32Array(snowCount * 4);
    for (let i = 0; i < snowCount; i++) {
      this.snowSeed[i * 4] = (Math.random() - 0.5) * 60;
      this.snowSeed[i * 4 + 1] = Math.random() * 30;
      this.snowSeed[i * 4 + 2] = (Math.random() - 0.5) * 60;
      this.snowSeed[i * 4 + 3] = Math.random() * Math.PI * 2;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: circleTexture(), transparent: true, opacity: 0, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.snowCount = snowCount;
    this.scene.add(this.snow);
    this.time = 0;
  }

  setWeather(kind, instant = false) {
    if (!WEATHER[kind]) return;
    this.weather = kind;
    this.target = WEATHER[kind];
    if (instant) {
      this.current.fogMul = this.target.fogMul;
      this.current.sunMul = this.target.sunMul;
      this.current.rain = this.target.particles === 'rain' ? 1 : 0;
      this.current.snow = this.target.particles === 'snow' ? 1 : this.target.particles === 'blizzard' ? 1.6 : 0;
    }
    if (this.onWeatherChange) this.onWeatherChange(kind, WEATHER[kind]);
  }

  randomize() {
    const w = this.weatherList[Math.floor(Math.random() * this.weatherList.length)];
    this.setWeather(w, true);
  }

  update(dt, camPos) {
    this.time += dt;
    // dynamic weather: drift to a new state every minute or two
    if (this.weatherList.length > 1) {
      this.nextChange -= dt;
      if (this.nextChange <= 0) {
        this.nextChange = 70 + Math.random() * 60;
        const options = this.weatherList.filter((w) => w !== this.weather);
        this.setWeather(options[Math.floor(Math.random() * options.length)]);
      }
    }
    const t = this.target;
    const k = 1 - Math.exp(-dt * 0.35);
    const c = this.current;
    c.fogMul += (t.fogMul - c.fogMul) * k;
    c.sunMul += (t.sunMul - c.sunMul) * k;
    const wantRain = t.particles === 'rain' ? 1 : 0;
    const wantSnow = t.particles === 'snow' ? 1 : t.particles === 'blizzard' ? 1.6 : 0;
    c.rain += (wantRain - c.rain) * k;
    c.snow += (wantSnow - c.snow) * k;
    const storm = Math.min(1, (c.fogMul - 1) / 2.4);

    const fog = this.scene.fog;
    fog.far = this.baseFogFar / c.fogMul;
    fog.near = Math.min(this.baseFogNear, fog.far * 0.3);
    if (!this.env.indoor) {
      fog.color.copy(this.baseFogColor).lerp(this.stormColor, Math.max(0, storm) * 0.7);
      this.scene.background.copy(fog.color);
      this.sky.material.uniforms.haze.value = Math.max(0, storm);
      this.sky.position.copy(camPos);
    }
    this.sun.intensity = this.baseSun * c.sunMul;
    this.hemi.intensity = this.baseHemi * (0.75 + 0.25 * c.sunMul);

    // keep the shadow frustum near the camera
    this.sun.target.position.set(camPos.x, 0, camPos.z);
    this.sun.position.set(camPos.x + this.sunDir.x * 120, this.sunDir.y * 120, camPos.z + this.sunDir.z * 120);

    this.updateParticles(dt, camPos);
  }

  updateParticles(dt, cam) {
    const rainOn = this.current.rain > 0.02;
    this.rain.visible = rainOn;
    if (rainOn) {
      this.rain.material.opacity = 0.45 * this.current.rain;
      const pos = this.rain.geometry.attributes.position.array;
      const s = this.rainSeed;
      const fall = this.time * 22;
      for (let i = 0; i < this.rainCount; i++) {
        const x = cam.x + wrap(s[i * 3] - cam.x, 60);
        const z = cam.z + wrap(s[i * 3 + 2] - cam.z, 60);
        const y = cam.y - 8 + ((s[i * 3 + 1] - fall) % 30 + 30) % 30;
        pos[i * 6] = x;
        pos[i * 6 + 1] = y;
        pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x + 0.05;
        pos[i * 6 + 4] = y + 0.7;
        pos[i * 6 + 5] = z + 0.03;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    const snowOn = this.current.snow > 0.02;
    this.snow.visible = snowOn;
    if (snowOn) {
      this.snow.material.opacity = Math.min(1, 0.9 * this.current.snow);
      const pos = this.snow.geometry.attributes.position.array;
      const s = this.snowSeed;
      const strength = this.current.snow;
      const fall = this.time * (1.4 + strength * 1.2);
      const wind = this.time * strength * 3;
      for (let i = 0; i < this.snowCount; i++) {
        const ph = s[i * 4 + 3];
        const x = cam.x + wrap(s[i * 4] + wind + Math.sin(this.time * 0.8 + ph) * 0.6 - cam.x, 60);
        const z = cam.z + wrap(s[i * 4 + 2] + Math.cos(this.time * 0.6 + ph) * 0.6 - cam.z, 60);
        const y = cam.y - 8 + ((s[i * 4 + 1] - fall) % 30 + 30) % 30;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }
  }
}

function wrap(v, size) {
  const h = size / 2;
  return ((((v + h) % size) + size) % size) - h;
}
