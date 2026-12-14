// Actors (the local player and bots) share one movement model and weapon state.
// Slide rules follow the wiki: boosts you toward the held movement keys, ~1s
// cooldown after the slide ends, and a failed slide becomes a crouch.

import { createBody, moveBody, canStand } from '../engine/physics.js';
import { WEAPONS, PLAYER_HEALTH, fireInterval } from '../config/weapons.js';

export const MOVE = {
  gravity: 22,
  jump: 7.6,
  walk: 7.2,
  groundAccel: 75,
  friction: 9,
  stopSpeed: 3,
  airAccel: 55,
  airCap: 1.3,
  maxAir: 17,
  slideBoost: 11.5,
  slideTime: 0.75,
  slideFriction: 1.2,
  slideCooldown: 1.0,
  crouchMult: 0.5,
  bhopWindow: 0.08,
  standHeight: 1.8,
  crouchHeight: 1.2,
  slideHeight: 1.0,
};

export class WeaponState {
  constructor(def, mods = {}) {
    this.def = def;
    this.ammo = def.mag;
    this.cooldown = 0;
    this.reloadT = 0;
    this.bloom = 0;
    this.ads = 0;
    this.infinite = !!mods.infiniteAmmo;
    this.justReloaded = false;
  }

  get reloading() {
    return this.reloadT > 0;
  }

  update(dt, wantAds) {
    this.justReloaded = false;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        this.reloadT = 0;
        this.ammo = this.def.mag;
        this.justReloaded = true;
      }
    }
    const target = wantAds && !this.reloading ? 1 : 0;
    const rate = dt / this.def.adsTime;
    this.ads = target > this.ads ? Math.min(1, this.ads + rate) : Math.max(0, this.ads - rate * 1.4);
    this.bloom = Math.max(0, this.bloom - dt * 0.3);
  }

  canFire() {
    return this.cooldown <= 0 && this.reloadT <= 0 && this.ammo > 0;
  }

  startReload() {
    if (this.reloadT > 0 || this.ammo >= this.def.mag) return false;
    this.reloadT = this.def.reload;
    return true;
  }

  consume() {
    if (!this.infinite) this.ammo -= 1;
    this.cooldown = fireInterval(this.def);
    this.bloom = Math.min(this.def.spread.bloomMax, this.bloom + this.def.spread.bloom);
  }

  spread(actor) {
    const s = this.def.spread;
    let cone = s.hip + (s.ads - s.hip) * this.ads;
    const v = actor.body.vel;
    cone += s.move * Math.min(1, Math.hypot(v.x, v.z) / 7) * (1 - this.ads * 0.5);
    if (!actor.body.onGround) cone += s.air;
    cone += this.bloom;
    if (actor.crouching) cone *= s.crouch;
    return cone;
  }
}

let nextId = 1;

export class Actor {
  constructor(opts) {
    this.id = nextId++;
    this.name = opts.name;
    this.team = opts.team ?? null;
    this.isBot = !!opts.isBot;
    this.isLocal = !!opts.isLocal;
    this.body = createBody(0, 0, 0, 0.32, MOVE.standHeight);
    this.yaw = 0;
    this.pitch = 0;
    this.health = PLAYER_HEALTH;
    this.alive = false;
    this.respawnAt = 0;
    this.sliding = false;
    this.slideT = 0;
    this.slideCooldown = 0;
    this.crouching = false;
    this.groundTime = 0;
    this.eye = 1.62;
    this.lastDamageTime = -99;
    this.damageLog = new Map();
    this.skinItem = opts.item || null;
    this.stats = {
      score: 0, kills: 0, deaths: 0, assists: 0, headshots: 0, streak: 0, bestStreak: 0,
      confirms: 0, denies: 0, captures: 0, hardpointTime: 0, shotsFired: 0, shotsHit: 0,
      slideKills: 0, killsByWeapon: {},
    };
    this.setWeapon(opts.weaponId || 'ar', opts.mods);
  }

  setWeapon(weaponId, mods = {}) {
    this.weaponId = weaponId;
    this.weaponDef = WEAPONS[weaponId];
    this.weapon = new WeaponState(this.weaponDef, mods);
  }

  get pos() {
    return this.body.pos;
  }

  eyePos(out = { x: 0, y: 0, z: 0 }) {
    out.x = this.body.pos.x;
    out.y = this.body.pos.y + this.eye;
    out.z = this.body.pos.z;
    return out;
  }

  forward(out = { x: 0, y: 0, z: 0 }, pitchOffset = 0) {
    const p = this.pitch + pitchOffset;
    const cp = Math.cos(p);
    out.x = -Math.sin(this.yaw) * cp;
    out.y = Math.sin(p);
    out.z = -Math.cos(this.yaw) * cp;
    return out;
  }

  spawnAt(x, y, z, yaw) {
    const b = this.body;
    b.pos.x = x;
    b.pos.y = y;
    b.pos.z = z;
    b.vel.x = b.vel.y = b.vel.z = 0;
    b.h = MOVE.standHeight;
    b.onGround = true;
    this.yaw = yaw;
    this.pitch = 0;
    this.health = PLAYER_HEALTH;
    this.alive = true;
    this.sliding = false;
    this.crouching = false;
    this.slideCooldown = 0;
    this.eye = 1.62;
    this.damageLog.clear();
    this.lastDamageTime = -99;
    this.weapon.ammo = this.weapon.def.mag;
    this.weapon.reloadT = 0;
    this.weapon.cooldown = 0.3;
    this.weapon.ads = 0;
    this.weapon.bloom = 0;
  }

  // Axis-aligned hitboxes: legs, body, head.
  hitboxes(headScale = 1) {
    const p = this.body.pos;
    const s = this.body.h / MOVE.standHeight;
    const out = this._hb || (this._hb = [
      { zone: 'head', minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
      { zone: 'body', minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
      { zone: 'legs', minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
    ]);
    const hh = 0.16 * headScale;
    const hy = p.y + 1.64 * s + (headScale - 1) * 0.12;
    set(out[0], p.x - hh, hy - hh, p.z - hh, p.x + hh, hy + hh, p.z + hh);
    set(out[1], p.x - 0.28, p.y + 0.88 * s, p.z - 0.28, p.x + 0.28, p.y + 1.5 * s, p.z + 0.28);
    set(out[2], p.x - 0.22, p.y, p.z - 0.22, p.x + 0.22, p.y + 0.88 * s, p.z + 0.22);
    return out;
  }
}

function set(b, x0, y0, z0, x1, y1, z1) {
  b.minX = x0;
  b.minY = y0;
  b.minZ = z0;
  b.maxX = x1;
  b.maxY = y1;
  b.maxZ = z1;
}

function friction(v, amount, dt) {
  const speed = Math.hypot(v.x, v.z);
  if (speed < 0.01) {
    v.x = 0;
    v.z = 0;
    return;
  }
  const drop = Math.max(speed, MOVE.stopSpeed) * amount * dt;
  const ns = Math.max(0, speed - drop) / speed;
  v.x *= ns;
  v.z *= ns;
}

function accelerate(v, wx, wz, wishSpeed, accel, dt, cap = Infinity) {
  const cur = v.x * wx + v.z * wz;
  const add = Math.min(wishSpeed, cap) - cur;
  if (add <= 0) return;
  const a = Math.min(accel * dt * wishSpeed, add);
  v.x += a * wx;
  v.z += a * wz;
}

// inp: { wx, wz (world wish dir, length 0-1), jump, slidePressed, slideHeld }
// mods: { speed, gravity, jump }
// Returns events { jumped, landed, slid, step }.
export function simulateMovement(actor, inp, dt, world, mods) {
  const b = actor.body;
  const v = b.vel;
  const ev = { jumped: false, landed: false, slid: false };
  const def = actor.weaponDef;
  const speedMult = def.moveSpeed * (1 + (def.adsMoveMult - 1) * actor.weapon.ads) * mods.speed;
  const hs = Math.hypot(v.x, v.z);
  let wl = Math.hypot(inp.wx, inp.wz);
  let wx = 0;
  let wz = 0;
  if (wl > 0.01) {
    wx = inp.wx / wl;
    wz = inp.wz / wl;
    wl = Math.min(1, wl);
  }

  actor.slideCooldown = Math.max(0, actor.slideCooldown - dt);

  if (inp.slidePressed && b.onGround && !actor.sliding && actor.slideCooldown <= 0 && hs > 3) {
    let dx = wx;
    let dz = wz;
    if (wl < 0.01) {
      dx = v.x / hs;
      dz = v.z / hs;
    }
    const sp = Math.max(hs + 2.5, MOVE.slideBoost * mods.speed);
    v.x = dx * sp;
    v.z = dz * sp;
    actor.sliding = true;
    actor.slideT = MOVE.slideTime;
    ev.slid = true;
  }
  if (actor.sliding) {
    actor.slideT -= dt;
    if (actor.slideT <= 0 || (b.onGround && hs < 3.5)) {
      actor.sliding = false;
      actor.slideCooldown = MOVE.slideCooldown;
    }
  }
  actor.crouching = !actor.sliding && inp.slideHeld;

  // height: can't stand up under a ledge
  let target = actor.sliding ? MOVE.slideHeight : actor.crouching ? MOVE.crouchHeight : MOVE.standHeight;
  if (target > b.h && !canStand(world, b, target)) {
    target = b.h;
    if (!actor.sliding) actor.crouching = true;
  }
  b.h = target;
  const eyeTarget = actor.sliding ? 0.9 : actor.crouching ? 1.08 : 1.62;
  actor.eye += (eyeTarget - actor.eye) * (1 - Math.exp(-dt * 14));

  if (inp.jump && b.onGround) {
    v.y = MOVE.jump * mods.jump;
    b.onGround = false;
    if (actor.sliding) {
      actor.sliding = false;
      actor.slideCooldown = MOVE.slideCooldown;
    }
    ev.jumped = true;
  }

  if (b.onGround) {
    actor.groundTime += dt;
    if (!actor.sliding) {
      if (actor.groundTime > MOVE.bhopWindow) friction(v, MOVE.friction, dt);
      const max = MOVE.walk * speedMult * (actor.crouching ? MOVE.crouchMult : 1);
      if (wl > 0) accelerate(v, wx, wz, max * wl, MOVE.groundAccel, dt);
    } else {
      friction(v, MOVE.slideFriction, dt);
    }
  } else {
    actor.groundTime = 0;
    if (wl > 0) accelerate(v, wx, wz, MOVE.walk * speedMult, MOVE.airAccel, dt, MOVE.airCap);
    const h = Math.hypot(v.x, v.z);
    if (h > MOVE.maxAir) {
      v.x *= MOVE.maxAir / h;
      v.z *= MOVE.maxAir / h;
    }
  }

  v.y -= MOVE.gravity * mods.gravity * dt;
  const wasAir = !b.onGround;
  const r = moveBody(world, b, dt);
  if (r.landed && wasAir) ev.landed = true;
  return ev;
}
