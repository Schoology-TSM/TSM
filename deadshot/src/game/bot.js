// Bot AI: perceive -> pick target -> aim with human-ish error -> move/strafe.

import { simulateMovement } from './actor.js';

export const DIFFICULTY = {
  easy: { reaction: 0.6, aimErr: 0.09, turn: 5, headChance: 0.08, strafe: 0.5, fovCos: 0.35, moveSkill: 0.15, fireRate: 0.55, hunt: 0.3 },
  normal: { reaction: 0.36, aimErr: 0.05, turn: 8, headChance: 0.2, strafe: 0.8, fovCos: 0.15, moveSkill: 0.45, fireRate: 0.75, hunt: 0.55 },
  hard: { reaction: 0.2, aimErr: 0.028, turn: 12, headChance: 0.33, strafe: 1, fovCos: -0.1, moveSkill: 0.8, fireRate: 0.92, hunt: 0.8 },
};

const RANGES = {
  ar: { min: 8, max: 38, fire: 80 },
  smg: { min: 4, max: 18, fire: 45 },
  shotgun: { min: 0, max: 7, fire: 17 },
  sniper: { min: 18, max: 70, fire: 150 },
  semisniper: { min: 14, max: 60, fire: 130 },
};

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class BotBrain {
  constructor(match, actor, difficulty = 'normal') {
    this.match = match;
    this.actor = actor;
    this.skill = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.reset();
    this.perceiveT = Math.random() * 0.2;
  }

  reset() {
    this.target = null;
    this.targetVisible = false;
    this.lastSeen = null;
    this.lastSeenTime = -99;
    this.reactT = 0;
    this.trackT = 0;
    this.errX = 0;
    this.errY = 0;
    this.errTX = 0;
    this.errTY = 0;
    this.errTimer = 0;
    this.aimHead = false;
    this.path = null;
    this.pathIdx = 0;
    this.goal = null;
    this.goalKind = null;
    this.repathT = 0;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 0;
    this.stuckT = 0;
    this.lastPos = null;
    this.jumpWant = false;
    this.burstT = 0;
    this.pauseT = 0;
    this.holdT = 0;
    this.idleYaw = this.actor.yaw;
    this.semiDelay = 0;
    this.slideWant = false;
    this.heard = null;
  }

  onDamaged(attacker) {
    if (!attacker || attacker === this.actor) return;
    if (!this.target || !this.targetVisible) {
      this.target = attacker;
      this.lastSeen = { x: attacker.pos.x, y: attacker.pos.y, z: attacker.pos.z };
      this.lastSeenTime = this.match.time;
    }
  }

  hear(pos) {
    if (this.targetVisible) return;
    const d = Math.hypot(pos.x - this.actor.pos.x, pos.z - this.actor.pos.z);
    if (d < 40) this.heard = { x: pos.x, z: pos.z, t: this.match.time };
  }

  isEnemy(o) {
    return o !== this.actor && o.alive && (this.match.mode.teams ? o.team !== this.actor.team : true);
  }

  perceive() {
    const a = this.actor;
    const w = this.match.world;
    const eye = a.eyePos();
    const fwd = a.forward();
    let best = null;
    let bestScore = Infinity;
    for (const o of this.match.actors) {
      if (!this.isEnemy(o)) continue;
      const dx = o.pos.x - eye.x;
      const dz = o.pos.z - eye.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 110) continue;
      const dot = (dx * fwd.x + dz * fwd.z) / Math.max(0.01, dist);
      const recentlyTarget = o === this.target && this.match.time - this.lastSeenTime < 1.5;
      if (dot < this.skill.fovCos && dist > 9 && !recentlyTarget) continue;
      const oy = o.pos.y + o.body.h * 0.8;
      if (!w.lineOfSight(eye.x, eye.y, eye.z, o.pos.x, oy, o.pos.z) && !w.lineOfSight(eye.x, eye.y, eye.z, o.pos.x, o.pos.y + o.body.h * 0.45, o.pos.z)) continue;
      const score = dist * (o === this.target ? 0.6 : 1) * (o.isLocal ? 0.9 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    }
    if (best) {
      if (best !== this.target || !this.targetVisible) {
        if (best !== this.target) {
          this.reactT = 0;
          this.trackT = 0;
          this.aimHead = Math.random() < this.skill.headChance;
        }
        this.target = best;
      }
      this.targetVisible = true;
      this.lastSeen = { x: best.pos.x, y: best.pos.y, z: best.pos.z };
      this.lastSeenTime = this.match.time;
      this.heard = null;
    } else {
      this.targetVisible = false;
      if (this.target && (!this.target.alive || this.match.time - this.lastSeenTime > 5)) this.target = null;
    }
  }

  chooseGoal() {
    const a = this.actor;
    const m = this.match;
    const modeGoal = m.mode.botGoal ? m.mode.botGoal(a) : null;
    if (modeGoal && Math.random() < 0.8) return { ...modeGoal, kind: 'objective' };
    if (this.lastSeen && m.time - this.lastSeenTime < 6) return { x: this.lastSeen.x, z: this.lastSeen.z, kind: 'chase' };
    if (this.heard && m.time - this.heard.t < 6) return { x: this.heard.x, z: this.heard.z, kind: 'heard' };
    if (Math.random() < this.skill.hunt) {
      let near = null;
      let nd = Infinity;
      for (const o of m.actors) {
        if (!this.isEnemy(o)) continue;
        const d = Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z);
        if (d < nd) {
          nd = d;
          near = o;
        }
      }
      if (near) return { x: near.pos.x + (Math.random() - 0.5) * 16, z: near.pos.z + (Math.random() - 0.5) * 16, kind: 'hunt' };
    }
    const nav = m.map.nav;
    const c = nav.center(nav.randomCell());
    return { x: c.x, z: c.z, kind: 'roam' };
  }

  repath(goal) {
    const a = this.actor;
    this.goal = goal;
    this.path = this.match.map.nav.findPath(a.pos.x, a.pos.z, goal.x, goal.z);
    this.pathIdx = 0;
    this.repathT = 2.5 + Math.random() * 2;
  }

  pathDirection() {
    const a = this.actor;
    if (!this.path || this.pathIdx >= this.path.length) return null;
    let p = this.path[this.pathIdx];
    let d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
    while (d < 0.9 && this.pathIdx < this.path.length - 1) {
      this.pathIdx++;
      p = this.path[this.pathIdx];
      d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
    }
    if (d < 0.9) {
      this.path = null;
      return null;
    }
    // hop up ledges (track beds, low walls)
    if (a.body.onGround && p.y - a.pos.y > 0.45 && d < 2.2) this.jumpWant = true;
    return { x: (p.x - a.pos.x) / d, z: (p.z - a.pos.z) / d, dist: d };
  }

  update(dt) {
    const a = this.actor;
    if (!a.alive) return;
    const m = this.match;
    const sk = this.skill;
    const def = a.weaponDef;
    const range = RANGES[a.weaponId] || RANGES.ar;

    this.perceiveT -= dt;
    if (this.perceiveT <= 0) {
      this.perceiveT = 0.14 + Math.random() * 0.06;
      this.perceive();
    }

    let wx = 0;
    let wz = 0;
    let wantAds = false;
    let wantFire = false;
    let desiredYaw = a.yaw;
    let desiredPitch = 0;
    const eye = a.eyePos();
    const t = this.target;

    if (t && this.targetVisible && t.alive) {
      this.reactT += dt;
      this.trackT += dt;
      // aim point
      const hb = t.hitboxes(m.mods.headScale);
      const box = this.aimHead ? hb[0] : hb[1];
      const tx = (box.minX + box.maxX) / 2;
      const ty = (box.minY + box.maxY) / 2;
      const tz = (box.minZ + box.maxZ) / 2;
      const dx = tx - eye.x;
      const dy = ty - eye.y;
      const dz = tz - eye.z;
      const dist = Math.hypot(dx, dz);
      desiredYaw = Math.atan2(-dx, -dz);
      desiredPitch = Math.atan2(dy, dist);
      // wandering aim error that tightens while tracking
      this.errTimer -= dt;
      if (this.errTimer <= 0) {
        this.errTimer = 0.25 + Math.random() * 0.2;
        this.errTX = Math.random() * 2 - 1;
        this.errTY = Math.random() * 2 - 1;
      }
      const ek = 1 - Math.exp(-dt * 6);
      this.errX += (this.errTX - this.errX) * ek;
      this.errY += (this.errTY - this.errY) * ek;
      const tv = t.body.vel;
      const lateral = Math.abs((tv.x * dz - tv.z * dx) / Math.max(1, dist));
      const errMag = sk.aimErr * (0.35 + 0.65 * Math.exp(-this.trackT * 1.6)) + lateral * 0.0035 + (t.sliding ? 0.01 : 0);
      desiredYaw += this.errX * errMag;
      desiredPitch += this.errY * errMag * 0.7;

      const yawErr = Math.abs(angleDiff(desiredYaw, a.yaw));
      const pitchErr = Math.abs(desiredPitch - a.pitch);
      const onTarget = yawErr + pitchErr < Math.max(0.035, Math.atan2(0.45, dist));
      wantAds = def.scope === 'sniper' ? dist > 6 : a.weaponId !== 'shotgun' && dist > 16;
      const inRange = dist < range.fire;
      const scopedEnough = def.scope !== 'sniper' || a.weapon.ads > 0.95 || dist < 6;
      if (this.reactT >= sk.reaction && onTarget && inRange && scopedEnough) wantFire = true;

      // combat movement
      const toX = dx / Math.max(0.01, dist);
      const toZ = dz / Math.max(0.01, dist);
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = 0.35 + Math.random() * 1.0;
        this.strafeDir = Math.random() < 0.5 ? 1 : -1;
        if (Math.random() < sk.moveSkill * 0.25 && a.body.onGround) this.jumpWant = true;
      }
      const strafe = sk.strafe * this.strafeDir;
      wx = -toZ * strafe;
      wz = toX * strafe;
      if (dist > range.max) {
        wx += toX * 1.2;
        wz += toZ * 1.2;
        if (dist < range.max + 12 && a.body.onGround && Math.random() < sk.moveSkill * dt * 1.2) this.slideWant = true;
      } else if (dist < range.min) {
        wx -= toX;
        wz -= toZ;
      }
      if (def.scope === 'sniper' && a.weapon.ads > 0.5) {
        wx *= 0.25;
        wz *= 0.25;
      }
      // avoid walking off into walls: bias along the nav path when it exists
      if (dist > range.max && (!this.path || this.repathT <= 0)) this.repath({ x: t.pos.x, z: t.pos.z });
      if (dist > range.max && this.path) {
        const pd = this.pathDirection();
        if (pd) {
          wx = pd.x + wx * 0.3;
          wz = pd.z + wz * 0.3;
        }
      }
      this.repathT -= dt;
    } else {
      this.reactT = Math.max(0, this.reactT - dt * 2);
      this.trackT = 0;
      this.repathT -= dt;
      let pd = null;
      if (this.holdT > 0) {
        // reached the goal: hold and look around
        this.holdT -= dt;
        this.pauseT -= dt;
        if (this.pauseT <= 0) {
          this.pauseT = 0.8 + Math.random() * 1.2;
          this.idleYaw = a.yaw + (Math.random() - 0.5) * 2.4;
        }
        desiredYaw = this.idleYaw;
      } else {
        if (!this.path || this.repathT <= 0) this.repath(this.chooseGoal());
        pd = this.pathDirection();
        if (pd) {
          wx = pd.x;
          wz = pd.z;
          desiredYaw = Math.atan2(-pd.x, -pd.z);
        } else {
          const objective = this.goal && this.goal.kind === 'objective';
          this.holdT = objective ? 1.5 + Math.random() * 2.5 : 0.2 + Math.random() * 0.8;
          this.pauseT = 0;
          this.path = null;
        }
      }
      if (this.lastSeen && m.time - this.lastSeenTime < 2) {
        desiredYaw = Math.atan2(-(this.lastSeen.x - a.pos.x), -(this.lastSeen.z - a.pos.z));
      }
      if (!a.weapon.reloading && a.weapon.ammo < def.mag * 0.5 && a.weapon.startReload()) this.match.audio.reload(a.weaponId, def.reload);
      // slide around corners now and then
      if (pd && a.body.onGround && Math.random() < sk.moveSkill * dt * 0.25) this.slideWant = true;
    }

    // turn toward desired angles
    const maxTurn = sk.turn * dt * (this.targetVisible ? 1 : 0.6);
    const dyaw = angleDiff(desiredYaw, a.yaw);
    a.yaw += Math.max(-maxTurn, Math.min(maxTurn, dyaw * Math.min(1, dt * 12)));
    const dp = desiredPitch - a.pitch;
    a.pitch += Math.max(-maxTurn, Math.min(maxTurn, dp * Math.min(1, dt * 12)));

    // stuck detection
    const p = a.pos;
    if (!this.lastPos) this.lastPos = { x: p.x, z: p.z, t: 0 };
    this.lastPos.t += dt;
    if (this.lastPos.t > 1.0) {
      const moved = Math.hypot(p.x - this.lastPos.x, p.z - this.lastPos.z);
      const intent = Math.hypot(wx, wz) > 0.3;
      if (intent && moved < 0.35) {
        this.stuckT += 1;
        this.jumpWant = true;
        if (this.stuckT >= 2) {
          this.path = null;
          this.repathT = 0;
          this.stuckT = 0;
          const nav = m.map.nav;
          const c = nav.center(nav.randomCell());
          this.repath({ x: c.x, z: c.z, kind: 'roam' });
        }
      } else {
        this.stuckT = 0;
      }
      this.lastPos.x = p.x;
      this.lastPos.z = p.z;
      this.lastPos.t = 0;
    }
    if (a.body.hitWall && Math.hypot(wx, wz) > 0.3 && a.body.onGround && Math.random() < 0.08) this.jumpWant = true;

    const ev = simulateMovement(
      a,
      { wx, wz, jump: this.jumpWant, slidePressed: this.slideWant, slideHeld: false },
      dt,
      m.world,
      m.mods,
    );
    this.jumpWant = false;
    this.slideWant = false;
    if (ev.slid) m.audio.noiseBurst(900, 0.3, 0.12, 0, 'bandpass', 1, a.pos);

    // footsteps others can hear
    const hs = Math.hypot(a.body.vel.x, a.body.vel.z);
    if (a.body.onGround && hs > 3) {
      this.stepDist = (this.stepDist || 0) + hs * dt;
      if (this.stepDist > 2.4) {
        this.stepDist = 0;
        m.audio.footstep(p, m.map.surface);
      }
    }

    // weapon
    const w = a.weapon;
    w.update(dt, wantAds);
    if (w.ammo <= 0 && !w.reloading && w.startReload()) m.audio.reload(a.weaponId, def.reload);
    if (wantFire) {
      if (def.auto) {
        this.burstT -= dt;
        if (this.burstT < -0.6 - Math.random() * 0.5) this.burstT = 0.4 + Math.random() * 0.8;
        if (this.burstT > 0 && m.fire(a)) a.pitch += def.recoil.pitch * 0.5;
      } else {
        this.semiDelay -= dt;
        if (w.canFire() && this.semiDelay <= 0) {
          if (m.fire(a)) {
            a.pitch += def.recoil.pitch * 0.4;
            this.semiDelay = (60 / def.rpm) * (1 / sk.fireRate - 1) + Math.random() * 0.12;
          }
        }
      }
    } else {
      this.burstT = 0.4;
    }
  }
}
