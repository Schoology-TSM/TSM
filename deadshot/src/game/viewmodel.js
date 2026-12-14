// First-person weapon + arms rendered in their own scene so they never clip
// into walls. ADS lines the weapon's sight up with the screen centre.

import * as THREE from '../../vendor/three/three.module.js';
import { buildWeapon, attachArms } from '../engine/models.js';

const HIP = {
  ar: [0.13, -0.15, -0.46],
  smg: [0.13, -0.14, -0.42],
  shotgun: [0.14, -0.14, -0.44],
  sniper: [0.14, -0.15, -0.5],
  semisniper: [0.13, -0.15, -0.47],
};
const ADS_DIST = { ar: 0.4, smg: 0.38, shotgun: 0.42, sniper: 0.3, semisniper: 0.3 };

function flashTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,235,1)');
  g.addColorStop(0.25, 'rgba(255,214,110,0.95)');
  g.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 10 : 31;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.01, 20);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    this.sun.position.set(0.4, 1, 0.3);
    this.scene.add(this.sun);
    this.flashLight = new THREE.PointLight(0xffc36b, 0, 3, 2);
    this.scene.add(this.flashLight);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);

    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.flash.visible = false;

    this.bob = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.kick = 0;
    this.kickRot = 0;
    this.flashT = 0;
    this.reloadT = 0;
    this.reloadDur = 1;
    this.inspectT = 0;
    this.equipT = 0;
    this.boltT = 0;
    this.slideLean = 0;
    this.landDip = 0;
  }

  setLighting(env) {
    this.hemi.color.setHex(env.hemiSky);
    this.hemi.groundColor.setHex(env.hemiGround);
    this.hemi.intensity = env.indoor ? 1.6 : 1.3;
    this.sun.color.setHex(env.sunColor);
    this.sun.intensity = env.indoor ? 1.0 : 1.7;
  }

  setWeapon(weaponId, item) {
    if (this.weapon) {
      this.pivot.remove(this.weapon);
    }
    this.weaponId = weaponId;
    const w = buildWeapon(weaponId, item);
    attachArms(w);
    w.traverse((o) => {
      if (o.isMesh) o.castShadow = false;
    });
    this.weapon = w;
    this.pivot.add(w);
    w.add(this.flash);
    this.flash.position.copy(w.userData.muzzle).add(new THREE.Vector3(0, 0, -0.04));
    this.flash.scale.setScalar(weaponId === 'shotgun' ? 0.3 : 0.2);
    const s = w.userData.sight;
    const hip = HIP[weaponId] || HIP.ar;
    this.hipPos = new THREE.Vector3(...hip);
    this.adsPos = new THREE.Vector3(-s.x, -s.y, -(ADS_DIST[weaponId] || 0.27) - s.z);
    this.equip();
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  fire(def, ads) {
    const k = ads > 0.5 ? 0.45 : 1;
    this.kick += def.recoil.kick * k;
    this.kickRot += def.recoil.kick * 2.2 * k;
    this.flashT = 0.045;
    this.flash.material.rotation = Math.random() * Math.PI * 2;
    this.flashLight.intensity = 3;
    if (def.id === 'sniper') this.boltT = 0.55;
  }

  reload(duration) {
    this.reloadT = duration;
    this.reloadDur = duration;
    this.inspectT = 0;
  }

  inspect() {
    if (this.reloadT > 0) return;
    this.inspectT = 2.4;
  }

  equip() {
    this.equipT = 0.45;
    this.reloadT = 0;
    this.inspectT = 0;
  }

  land(amount = 1) {
    this.landDip = Math.min(0.06, this.landDip + 0.03 * amount);
  }

  // st: { ads, speed (m/s), onGround, sliding, mouseDX, mouseDY, scoped, bob }
  update(dt, st) {
    const ads = st.ads;
    const moving = st.onGround && !st.sliding ? Math.min(1, st.speed / 7) : 0;
    this.bob += dt * (6 + st.speed * 0.9) * (moving > 0.05 ? 1 : 0);
    const bobAmt = (st.bob ? 1 : 0.3) * moving * (1 - ads * 0.85);

    const tsx = Math.max(-0.05, Math.min(0.05, -st.mouseDX * 0.0005));
    const tsy = Math.max(-0.05, Math.min(0.05, st.mouseDY * 0.0005));
    const sk = 1 - Math.exp(-dt * 10);
    this.swayX += (tsx * (1 - ads * 0.7) - this.swayX) * sk;
    this.swayY += (tsy * (1 - ads * 0.7) - this.swayY) * sk;

    this.kick -= this.kick * Math.min(1, dt * 16);
    this.kickRot -= this.kickRot * Math.min(1, dt * 14);
    this.landDip -= this.landDip * Math.min(1, dt * 10);
    this.slideLean += ((st.sliding ? 1 : 0) - this.slideLean) * (1 - Math.exp(-dt * 10));

    const p = this.root.position;
    p.lerpVectors(this.hipPos, this.adsPos, easeInOut(ads));
    p.x += Math.sin(this.bob) * 0.012 * bobAmt + this.swayX * 0.4 - this.slideLean * 0.03;
    p.y += -Math.abs(Math.cos(this.bob)) * 0.01 * bobAmt + this.swayY * 0.4 - this.landDip - this.slideLean * 0.02;
    p.z += this.kick;
    const r = this.root.rotation;
    r.set(this.kickRot + this.swayY, this.swayX, this.slideLean * 0.35 + Math.sin(this.bob) * 0.01 * bobAmt);

    // pivot animations: reload, inspect, equip, bolt
    const pv = this.pivot;
    pv.position.set(0, 0, 0);
    pv.rotation.set(0, 0, 0);
    if (this.reloadT > 0) {
      this.reloadT = Math.max(0, this.reloadT - dt);
      const t = 1 - this.reloadT / this.reloadDur;
      const s = Math.sin(Math.PI * Math.min(1, t * 1.05));
      pv.rotation.x = -s * 0.35;
      pv.rotation.z = s * 0.55;
      pv.position.y = -s * 0.07;
      pv.position.x = -s * 0.03;
    } else if (this.inspectT > 0) {
      this.inspectT = Math.max(0, this.inspectT - dt);
      const t = 1 - this.inspectT / 2.4;
      const s = Math.sin(Math.PI * t);
      pv.rotation.y = s * 0.95;
      pv.rotation.z = s * 0.4 + Math.sin(t * Math.PI * 3) * 0.05 * s;
      pv.rotation.x = s * 0.15;
      pv.position.x = -s * 0.06;
      pv.position.y = s * 0.03;
    }
    if (this.equipT > 0) {
      this.equipT = Math.max(0, this.equipT - dt);
      const t = this.equipT / 0.45;
      pv.rotation.x -= t * t * 0.9;
      pv.position.y -= t * t * 0.18;
    }
    if (this.boltT > 0) {
      this.boltT = Math.max(0, this.boltT - dt);
      const t = 1 - this.boltT / 0.55;
      if (t > 0.3) {
        const s = Math.sin(Math.PI * ((t - 0.3) / 0.7));
        pv.rotation.z += s * 0.18;
        pv.position.y -= s * 0.015;
      }
    }

    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flash.visible = this.flashT > 0 && !(st.scoped);
    } else {
      this.flash.visible = false;
    }
    this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 70);
    this.flashLight.position.set(p.x, p.y + 0.1, p.z - 0.6);

    this.root.visible = !st.scoped;
    this.root.updateMatrixWorld();
  }

  render(renderer) {
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
