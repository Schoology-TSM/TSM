// Local player: input -> movement, look, shooting, camera and viewmodel.

import * as THREE from '../../vendor/three/three.module.js';
import { simulateMovement } from './actor.js';

const DEG = Math.PI / 180;

export function hfovToVfov(hfovDeg, aspect) {
  return (2 * Math.atan(Math.tan((hfovDeg * DEG) / 2) / aspect)) / DEG;
}

export class PlayerController {
  constructor(match, actor) {
    this.match = match;
    this.actor = actor;
    this.jumpBuffer = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.lastShot = -1;
    this.stepDist = 0;
    this.roll = 0;
    this.shake = 0;
    this.fovKick = 0;
    this.mouse = { x: 0, y: 0 };
    this.lastVelY = 0;
  }

  get settings() {
    return this.match.profile.settings;
  }

  aimAngles() {
    return { yaw: this.actor.yaw + this.recoilYaw, pitch: this.actor.pitch + this.recoilPitch };
  }

  onFire(def) {
    const ads = this.actor.weapon.ads;
    const k = 1 - ads * 0.4;
    this.recoilPitch = Math.min(0.14, this.recoilPitch + def.recoil.pitch * k * (0.85 + Math.random() * 0.3));
    this.recoilYaw += (Math.random() - 0.5) * 2 * def.recoil.yaw * k;
    this.lastShot = this.match.time;
    this.match.viewmodel.fire(def, ads);
  }

  onDamaged(amount) {
    this.shake = Math.min(1, this.shake + amount / 60);
  }

  update(dt, allowInput) {
    const a = this.actor;
    const input = this.match.input;
    const s = this.settings;
    const m = allowInput ? input.consumeMouse() : { x: 0, y: 0 };
    this.mouse = m;

    if (!a.alive) return;

    const def = a.weaponDef;
    const scoped = def.scope === 'sniper' && a.weapon.ads > 0.9;
    const adsMul = scoped ? s.scopeSensitivity : 1 + (s.adsSensitivity - 1) * a.weapon.ads;
    const k = 0.0021 * s.sensitivity * adsMul;
    a.yaw -= m.x * k;
    a.pitch -= m.y * k * (s.invertY ? -1 : 1);
    a.pitch = Math.max(-1.5, Math.min(1.5, a.pitch));

    const held = (act) => allowInput && input.held(act);
    const pressed = (act) => allowInput && input.pressed(act);

    const f = (held('forward') ? 1 : 0) - (held('back') ? 1 : 0);
    const r = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
    const sy = Math.sin(a.yaw);
    const cy = Math.cos(a.yaw);
    const wx = -sy * f + cy * r;
    const wz = -cy * f - sy * r;

    if (pressed('jump')) this.jumpBuffer = 0.14;
    this.jumpBuffer -= dt;
    const wasGround = a.body.onGround;
    const vyBefore = a.body.vel.y;
    const ev = simulateMovement(
      a,
      { wx, wz, jump: this.jumpBuffer > 0, slidePressed: pressed('slide'), slideHeld: held('slide') },
      dt,
      this.match.world,
      this.match.mods,
    );
    const audio = this.match.audio;
    if (ev.jumped) {
      this.jumpBuffer = 0;
      audio.jump();
    }
    if (ev.slid) {
      audio.slide();
      this.fovKick = 1;
    }
    if (ev.landed) {
      const impact = Math.min(1, -vyBefore / 12);
      if (impact > 0.2) {
        audio.land();
        this.match.viewmodel.land(impact);
      }
    }
    void wasGround;
    const hs = Math.hypot(a.body.vel.x, a.body.vel.z);
    if (a.body.onGround && !a.sliding && hs > 2) {
      this.stepDist += hs * dt;
      if (this.stepDist > (a.crouching ? 3.2 : 2.3)) {
        this.stepDist = 0;
        if (!a.crouching) audio.footstep(null, this.match.map.surface);
      }
    }

    // weapon
    const w = a.weapon;
    w.update(dt, held('ads'));
    if (w.justReloaded) this.match.hud.flashAmmo();
    if (pressed('reload') && w.startReload()) this.startedReload();
    if (pressed('inspect')) this.match.viewmodel.inspect();
    const wantFire = def.auto ? held('fire') : pressed('fire');
    if (wantFire) {
      if (w.ammo <= 0 && !w.reloading) {
        if (pressed('fire')) audio.dryFire();
        if (w.startReload()) this.startedReload();
      } else if (this.match.fire(a)) {
        this.onFire(def);
        if (w.ammo <= 0 && !w.infinite && w.startReload()) this.startedReload(0.25);
      }
    }

    // recoil recovery
    if (this.match.time - this.lastShot > 0.08) {
      const rk = 1 - Math.exp(-dt * 7);
      this.recoilPitch -= this.recoilPitch * rk;
      this.recoilYaw -= this.recoilYaw * rk;
    }

    this.updateCamera(dt);
    this.match.viewmodel.update(dt, {
      ads: w.ads,
      speed: hs,
      onGround: a.body.onGround,
      sliding: a.sliding,
      mouseDX: m.x,
      mouseDY: m.y,
      scoped,
      bob: s.viewBob,
    });
  }

  startedReload(delay = 0) {
    const a = this.actor;
    this.match.viewmodel.reload(a.weaponDef.reload);
    setTimeout(() => this.match.audio.reload(a.weaponId, a.weaponDef.reload - delay), delay * 1000);
  }

  updateCamera(dt) {
    const a = this.actor;
    const cam = this.match.camera;
    const s = this.settings;
    const e = a.eyePos();
    cam.position.set(e.x, e.y, e.z);
    const hs = Math.hypot(a.body.vel.x, a.body.vel.z);
    const rollTarget = a.alive ? (a.sliding ? -0.07 : 0) : 0.35;
    this.roll += (rollTarget - this.roll) * (1 - Math.exp(-dt * 8));
    this.shake = Math.max(0, this.shake - dt * 3);
    const sh = this.shake * 0.012;
    const { yaw, pitch } = this.aimAngles();
    cam.rotation.set(pitch + (Math.random() - 0.5) * sh, yaw + (Math.random() - 0.5) * sh, this.roll, 'YXZ');
    this.fovKick = Math.max(0, this.fovKick - dt * 1.6);

    const def = a.weaponDef;
    const ads = a.weapon.ads;
    const zoom = 1 + (def.adsZoom - 1) * (def.scope === 'sniper' ? (ads > 0.9 ? 1 : ads * 0.3) : ads);
    const hfov = (s.fov + this.fovKick * 6 + Math.min(4, Math.max(0, hs - 8) * 0.6)) / zoom;
    const vfov = hfovToVfov(Math.min(160, hfov), cam.aspect);
    if (Math.abs(cam.fov - vfov) > 0.01) {
      cam.fov = vfov;
      cam.updateProjectionMatrix();
    }
    this.match.audio.setListener(e.x, e.y, e.z, yaw);
  }
}

export const tmpVec = new THREE.Vector3();
