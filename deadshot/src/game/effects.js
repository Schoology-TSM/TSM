// Pooled visual effects: tracers, impact sparks, bullet holes, muzzle flashes.

import * as THREE from '../../vendor/three/three.module.js';

function decalTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(10,10,10,0.95)');
  g.addColorStop(0.45, 'rgba(25,25,25,0.8)');
  g.addColorStop(1, 'rgba(40,40,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function flashTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.3, 'rgba(255,200,90,0.9)');
  g.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 ? 12 : 31;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.flashTex = flashTexture();

    // tracers: thin stretched boxes
    this.tracers = [];
    const tg = new THREE.BoxGeometry(0.018, 0.018, 1);
    tg.translate(0, 0, -0.5);
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
      m.visible = false;
      m.userData.life = 0;
      m.frustumCulled = false;
      scene.add(m);
      this.tracers.push(m);
    }
    this.tracerIdx = 0;

    // impact particles as one Points cloud
    this.maxParticles = 600;
    const pg = new THREE.BufferGeometry();
    this.pPos = new Float32Array(this.maxParticles * 3);
    this.pCol = new Float32Array(this.maxParticles * 3);
    this.pVel = new Float32Array(this.maxParticles * 3);
    this.pLife = new Float32Array(this.maxParticles);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.pIdx = 0;
    for (let i = 0; i < this.maxParticles; i++) this.pPos[i * 3 + 1] = -9999;

    // bullet holes
    this.decals = [];
    const dg = new THREE.PlaneGeometry(0.13, 0.13);
    const dm = new THREE.MeshBasicMaterial({ map: decalTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(dg, dm);
      m.visible = false;
      scene.add(m);
      this.decals.push(m);
    }
    this.decalIdx = 0;

    // third-person muzzle flashes
    this.flashes = [];
    const fm = new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(fm);
      s.visible = false;
      s.scale.setScalar(0.5);
      s.userData.life = 0;
      scene.add(s);
      this.flashes.push(s);
    }
    this.flashIdx = 0;

    this.light = new THREE.PointLight(0xffc36b, 0, 9, 2);
    scene.add(this.light);
    this.lightLife = 0;
    this.tmp = new THREE.Vector3();
    this.tmpN = new THREE.Vector3();
  }

  tracer(from, to, color = 0xffe9a8) {
    const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (len < 1) return;
    const m = this.tracers[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracers.length;
    m.position.set(from.x, from.y, from.z);
    this.tmp.set(to.x, to.y, to.z);
    m.lookAt(this.tmp);
    m.rotateY(Math.PI);
    m.scale.set(1, 1, len);
    m.material.color.setHex(color);
    m.material.opacity = 0.85;
    m.userData.life = 0.07;
    m.visible = true;
  }

  impact(p, n, color = 0xb8b2a8, count = 7, speed = 3) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const k = this.pIdx;
      this.pIdx = (this.pIdx + 1) % this.maxParticles;
      this.pPos[k * 3] = p.x;
      this.pPos[k * 3 + 1] = p.y;
      this.pPos[k * 3 + 2] = p.z;
      this.pVel[k * 3] = (n.x + (Math.random() - 0.5) * 1.4) * speed;
      this.pVel[k * 3 + 1] = (n.y + Math.random() * 0.9) * speed;
      this.pVel[k * 3 + 2] = (n.z + (Math.random() - 0.5) * 1.4) * speed;
      const shade = 0.75 + Math.random() * 0.4;
      this.pCol[k * 3] = c.r * shade;
      this.pCol[k * 3 + 1] = c.g * shade;
      this.pCol[k * 3 + 2] = c.b * shade;
      this.pLife[k] = 0.35 + Math.random() * 0.3;
    }
  }

  decal(p, n) {
    const m = this.decals[this.decalIdx];
    this.decalIdx = (this.decalIdx + 1) % this.decals.length;
    m.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012);
    this.tmpN.set(n.x, n.y, n.z);
    this.tmp.copy(m.position).add(this.tmpN);
    m.lookAt(this.tmp);
    m.rotation.z = Math.random() * Math.PI;
    m.visible = true;
  }

  muzzle(p, withLight = true) {
    const s = this.flashes[this.flashIdx];
    this.flashIdx = (this.flashIdx + 1) % this.flashes.length;
    s.position.set(p.x, p.y, p.z);
    s.material.rotation = Math.random() * Math.PI;
    s.scale.setScalar(0.45 + Math.random() * 0.25);
    s.userData.life = 0.05;
    s.visible = true;
    if (withLight) this.lightFlash(p);
  }

  lightFlash(p, intensity = 6) {
    this.light.position.set(p.x, p.y, p.z);
    this.light.intensity = intensity;
    this.lightLife = 0.05;
  }

  update(dt) {
    for (const m of this.tracers) {
      if (!m.visible) continue;
      m.userData.life -= dt;
      m.material.opacity = Math.max(0, m.userData.life / 0.07) * 0.85;
      if (m.userData.life <= 0) m.visible = false;
    }
    for (const s of this.flashes) {
      if (!s.visible) continue;
      s.userData.life -= dt;
      if (s.userData.life <= 0) s.visible = false;
    }
    if (this.lightLife > 0) {
      this.lightLife -= dt;
      if (this.lightLife <= 0) this.light.intensity = 0;
    }
    let any = false;
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.pLife[i] <= 0) continue;
      any = true;
      this.pLife[i] -= dt;
      if (this.pLife[i] <= 0) {
        this.pPos[i * 3 + 1] = -9999;
        continue;
      }
      this.pVel[i * 3 + 1] -= 12 * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
    }
    if (any || this._wasAny) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
    this._wasAny = any;
  }
}
