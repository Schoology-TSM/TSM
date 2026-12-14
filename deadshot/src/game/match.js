// A single match: map, actors, bots, mode rules, hit detection and scoring.

import * as THREE from '../../vendor/three/three.module.js';
import { loadMap } from '../maps/index.js';
import { Environment } from '../engine/environment.js';
import { rayAABB } from '../engine/physics.js';
import { CharacterModel } from '../engine/models.js';
import { MODES, POINTS } from '../config/modes.js';
import { WEAPONS, damageFor, WEAPON_ORDER } from '../config/weapons.js';
import { BOT_NAMES, BOT_CHAT } from '../config/names.js';
import { rollItem } from '../config/skins.js';
import { WEATHER } from '../config/maps.js';
import { Actor, MOVE } from './actor.js';
import { PlayerController } from './player.js';
import { BotBrain } from './bot.js';
import { ModeController, FRIENDLY, ENEMY } from './modes.js';
import { Effects } from './effects.js';
import { ViewModel } from './viewmodel.js';

const BOT_CLASS_WEIGHTS = [
  ['ar', 0.3],
  ['smg', 0.24],
  ['shotgun', 0.16],
  ['sniper', 0.15],
  ['semisniper', 0.15],
];

function pickBotClass() {
  let r = Math.random();
  for (const [id, w] of BOT_CLASS_WEIGHTS) {
    if (r < w) return id;
    r -= w;
  }
  return 'ar';
}

export function computeMods(mutators = {}) {
  return {
    speed: mutators.speed ? 1.3 : 1,
    gravity: mutators.lowGravity ? 0.45 : 1,
    jump: mutators.lowGravity ? 0.85 : 1,
    headScale: mutators.bigHeads ? 2 : 1,
    infiniteAmmo: !!mutators.infiniteAmmo,
    oneShot: !!mutators.oneShot,
    headshotsOnly: !!mutators.headshotsOnly,
    noRegen: !!mutators.noRegen,
    snipersOnly: !!mutators.snipersOnly,
  };
}

function coneDir(base, cone, out) {
  if (cone <= 0) {
    out.copy(base);
    return out;
  }
  // uniform disc sample, biased slightly toward the centre
  const r = Math.sqrt(Math.random()) * Math.tan(cone);
  const a = Math.random() * Math.PI * 2;
  const up = Math.abs(base.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(base, up).normalize();
  const up2 = new THREE.Vector3().crossVectors(right, base).normalize();
  out.copy(base).addScaledVector(right, Math.cos(a) * r).addScaledVector(up2, Math.sin(a) * r).normalize();
  return out;
}

export class Match {
  constructor(app, opts) {
    this.app = app;
    this.opts = opts;
    this.profile = app.profile;
    this.audio = app.audio;
    this.input = app.input;
    this.renderer = app.renderer;
    this.hud = app.hud;
    this.modeDef = MODES[opts.modeId] || MODES.ffa;
    this.mods = computeMods(opts.mutators);
    this.quality = this.profile.settings.graphics;
    this.time = 0;
    this.timeLeft = (opts.timeLimit || 5) * 60;
    this.paused = false;
    this.ended = false;
    this.chatOpen = false;
    this.respawnRequested = false;
    this.pendingClass = null;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 600);
    this.camera.rotation.order = 'YXZ';
    this.map = loadMap(opts.mapId, this.scene, this.quality);
    this.world = this.map.world;
    this.env = new Environment(this.scene, this.map.env, this.quality);
    this.env.onWeatherChange = (kind, w) => {
      if (this.started) this.hud.notice(`Weather: ${w.label}`, 'neutral');
      this.audio.setAmbient(w.sound || (this.map.env.indoor ? 'hum' : null));
    };
    this.env.randomize();
    this.effects = new Effects(this.scene);
    this.viewmodel = new ViewModel();
    this.viewmodel.setLighting(this.map.env);
    this.viewmodel.resize(window.innerWidth / window.innerHeight);

    this.createActors();
    this.mode = new ModeController(this, this.modeDef);
    this.hud.startMatch(this);
    for (const a of this.actors) this.spawn(a, true);
    this.started = true;
    this.hud.notice(`${this.modeDef.name} — ${this.map.meta.name}`, 'neutral', 3.5);
    this.botSay(BOT_CHAT.start, 0.35);
    this.tmpV = new THREE.Vector3();
    this.tmpD = new THREE.Vector3();
    this.tmpO = new THREE.Vector3();
  }

  createActors() {
    const teams = this.modeDef.teams;
    const botCount = Math.max(1, Math.min(15, this.opts.botCount ?? this.modeDef.players - 1));
    const total = botCount + 1;
    const team0Size = Math.ceil(total / 2);
    const playerClass = this.mods.snipersOnly ? 'sniper' : this.profile.data.selectedClass;
    this.actors = [];
    this.player = new Actor({
      name: this.profile.data.name,
      team: teams ? 0 : null,
      isLocal: true,
      weaponId: playerClass,
      mods: this.mods,
      item: this.profile.equippedItem(playerClass),
    });
    this.actors.push(this.player);
    this.controller = new PlayerController(this, this.player);
    this.viewmodel.setWeapon(playerClass, this.player.skinItem);

    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    this.brains = new Map();
    for (let i = 0; i < botCount; i++) {
      const team = teams ? (i < team0Size - 1 ? 0 : 1) : null;
      const weaponId = this.mods.snipersOnly ? 'sniper' : pickBotClass();
      const item = Math.random() < 0.45 ? rollItem() : null;
      const bot = new Actor({ name: names[i % names.length], team, isBot: true, weaponId, mods: this.mods, item });
      const color = teams && team === this.player.team ? FRIENDLY : ENEMY;
      bot.model = new CharacterModel(color, weaponId, item && item.weapon === weaponId ? item : null);
      bot.model.setHeadScale(this.mods.headScale);
      this.scene.add(bot.model.root);
      this.actors.push(bot);
      this.brains.set(bot.id, new BotBrain(this, bot, this.opts.difficulty));
    }
  }

  enemiesOf(actor) {
    return this.actors.filter((o) => o !== actor && o.alive && (!this.modeDef.teams || o.team !== actor.team));
  }

  pickSpawn(actor, initial) {
    const spawns = this.map.spawns;
    const teams = this.modeDef.teams;
    let pool = spawns;
    if (teams && initial) pool = spawns.filter((s) => s.team === actor.team);
    else if (teams) pool = spawns.filter((s) => s.team === actor.team || s.team === null);
    else if (initial) pool = spawns.filter(() => true);
    if (!pool.length) pool = spawns;
    const enemies = this.enemiesOf(actor);
    const friends = teams ? this.actors.filter((o) => o !== actor && o.alive && o.team === actor.team) : [];
    let best = null;
    let bestScore = -Infinity;
    for (const s of pool) {
      const gy = this.world.groundAt(s.x, s.z);
      let minD = 70;
      let seen = false;
      for (const e of enemies) {
        const d = Math.hypot(e.pos.x - s.x, e.pos.z - s.z);
        minD = Math.min(minD, d);
        if (!seen && d < 90) {
          const ey = e.pos.y + e.eye;
          if (this.world.lineOfSight(e.pos.x, ey, e.pos.z, s.x, gy + 1.5, s.z)) seen = true;
        }
      }
      let score = minD + (seen ? -45 : 0) + Math.random() * 6;
      if (friends.length) {
        let fd = Infinity;
        for (const f of friends) fd = Math.min(fd, Math.hypot(f.pos.x - s.x, f.pos.z - s.z));
        score += Math.max(0, 20 - Math.abs(fd - 12)) * 0.3;
      }
      // avoid stacking on another actor
      for (const o of this.actors) if (o.alive && o !== actor && Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < 1.5) score -= 100;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  spawn(actor, initial = false) {
    if (!initial && actor.isLocal && this.pendingClass) {
      actor.setWeapon(this.pendingClass, this.mods);
      actor.skinItem = this.profile.equippedItem(this.pendingClass);
      this.viewmodel.setWeapon(this.pendingClass, actor.skinItem);
      this.pendingClass = null;
    }
    if (!initial && actor.isBot && !this.mods.snipersOnly && Math.random() < 0.25) {
      const w = pickBotClass();
      if (w !== actor.weaponId) {
        actor.setWeapon(w, this.mods);
        actor.model.setWeapon(w, null);
      }
    }
    const s = this.pickSpawn(actor, initial);
    const x = s.x + (Math.random() - 0.5) * 0.6;
    const z = s.z + (Math.random() - 0.5) * 0.6;
    const y = this.world.groundAt(x, z) + 0.02;
    const yaw = Math.atan2(x, z);
    actor.spawnAt(x, y, z, yaw);
    if (actor.isBot) this.brains.get(actor.id).reset();
    if (actor.isLocal) {
      this.respawnRequested = false;
      this.viewmodel.equip();
      this.hud.onRespawn();
    }
  }

  // Ray against world + actor hitboxes.
  trace(shooter, o, d, maxDist) {
    const hw = this.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, maxDist);
    let best = hw ? hw.t : maxDist;
    let hitActor = null;
    let zone = null;
    const idx = d.x === 0 ? 1e12 : 1 / d.x;
    const idy = d.y === 0 ? 1e12 : 1 / d.y;
    const idz = d.z === 0 ? 1e12 : 1 / d.z;
    const teams = this.modeDef.teams;
    for (const a of this.actors) {
      if (a === shooter || !a.alive) continue;
      if (teams && a.team === shooter.team) continue;
      // cheap reject: distance from ray to actor centre
      const cx = a.pos.x - o.x;
      const cy = a.pos.y + 1 - o.y;
      const cz = a.pos.z - o.z;
      const along = cx * d.x + cy * d.y + cz * d.z;
      if (along < 0 || along > best + 2) continue;
      const px = cx - d.x * along;
      const py = cy - d.y * along;
      const pz = cz - d.z * along;
      if (px * px + py * py + pz * pz > 4 * this.mods.headScale) continue;
      for (const hb of a.hitboxes(this.mods.headScale)) {
        const t = rayAABB(o.x, o.y, o.z, idx, idy, idz, hb.minX, hb.minY, hb.minZ, hb.maxX, hb.maxY, hb.maxZ);
        if (t < best) {
          best = t;
          hitActor = a;
          zone = hb.zone;
        }
      }
    }
    return { t: best, actor: hitActor, zone, world: hitActor ? null : hw };
  }

  muzzleWorld(actor, out) {
    if (actor.isLocal) {
      const ads = actor.weapon.ads;
      out.set(0.14 * (1 - ads), -0.11 * (1 - ads) - 0.04, -0.75).applyQuaternion(this.camera.quaternion).add(this.camera.position);
      return out;
    }
    const w = actor.model.weapon;
    out.copy(w.userData.muzzle);
    w.localToWorld(out);
    return out;
  }

  fire(actor) {
    const w = actor.weapon;
    if (!w.canFire() || !actor.alive) return false;
    w.consume();
    const def = actor.weaponDef;
    actor.stats.shotsFired += 1;
    const eye = actor.eyePos();
    const o = this.tmpO.set(eye.x, eye.y, eye.z);
    let yaw = actor.yaw;
    let pitch = actor.pitch;
    if (actor.isLocal) ({ yaw, pitch } = this.controller.aimAngles());
    const cp = Math.cos(pitch);
    const base = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    const cone = w.spread(actor);
    const muzzle = this.muzzleWorld(actor, new THREE.Vector3());
    const hits = new Map();
    const d = this.tmpD;
    for (let i = 0; i < def.pellets; i++) {
      coneDir(base, cone, d);
      const res = this.trace(actor, o, d, 400);
      const end = { x: o.x + d.x * res.t, y: o.y + d.y * res.t, z: o.z + d.z * res.t };
      if (res.actor) {
        if (!this.mods.headshotsOnly || res.zone === 'head') {
          const dmg = damageFor(def, res.t, res.zone);
          const h = hits.get(res.actor) || { dmg: 0, head: false, zone: res.zone };
          h.dmg += dmg;
          h.head = h.head || res.zone === 'head';
          hits.set(res.actor, h);
        }
        this.effects.impact(end, { x: -d.x, y: -d.y + 0.3, z: -d.z }, res.zone === 'head' ? 0xffe066 : 0xff6a4a, 5, 2.5);
      } else if (res.world) {
        const n = { x: res.world.nx, y: res.world.ny, z: res.world.nz };
        this.effects.impact(end, n, this.map.surface === 'snow' ? 0xf4f7fa : this.map.surface === 'grass' ? 0x8a7550 : 0xb8b2a8, def.pellets > 1 ? 3 : 7);
        if (i < 5) this.effects.decal(end, n);
      }
      if (def.pellets === 1 || i % 4 === 0) this.effects.tracer(muzzle, end, def.tracer);
    }
    if (actor.isLocal) {
      this.effects.lightFlash(muzzle, 4);
    } else {
      this.effects.muzzle(muzzle);
    }
    this.audio.shot(def.id, actor.isLocal ? null : actor.pos, actor.isLocal);
    for (const [id, brain] of this.brains) if (id !== actor.id) brain.hear(actor.pos);

    let hitAny = false;
    for (const [target, h] of hits) {
      hitAny = true;
      this.applyDamage(target, h.dmg, actor, h.head, def.id);
    }
    if (hitAny) actor.stats.shotsHit += 1;

    if (def.jumpBoost && pitch < -0.55) {
      const v = actor.body.vel;
      v.y = Math.min(11, Math.max(v.y, 0) + def.jumpBoost * Math.min(1, -Math.sin(pitch)));
      actor.body.onGround = false;
    }
    return true;
  }

  applyDamage(target, amount, attacker, headshot, weaponId) {
    if (!target.alive || this.ended) return;
    if (this.mods.oneShot) amount = 999;
    target.health -= amount;
    target.lastDamageTime = this.time;
    if (attacker) {
      const rec = target.damageLog.get(attacker.id) || { amount: 0, t: 0 };
      rec.amount += amount;
      rec.t = this.time;
      target.damageLog.set(attacker.id, rec);
    }
    const killed = target.health <= 0;
    if (attacker && attacker.isLocal) {
      this.hud.hitmarker(headshot, killed);
      this.audio.hitmarker(headshot);
    }
    if (target.isLocal) {
      this.hud.damage(attacker ? attacker.pos : null, amount);
      this.controller.onDamaged(amount);
      this.audio.hurt();
    }
    if (target.isBot) this.brains.get(target.id).onDamaged(attacker);
    if (killed) this.kill(target, attacker, weaponId, headshot);
  }

  kill(victim, killer, weaponId, headshot) {
    victim.alive = false;
    victim.health = 0;
    victim.stats.deaths += 1;
    victim.stats.streak = 0;
    victim.respawnAt = this.time + 3;
    victim.sliding = false;
    victim.killedBy = killer;
    let points = 0;
    if (killer && killer !== victim) {
      const s = killer.stats;
      s.kills += 1;
      s.streak += 1;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      s.killsByWeapon[weaponId] = (s.killsByWeapon[weaponId] || 0) + 1;
      points = POINTS.kill + (headshot ? POINTS.headshot : 0);
      s.score += points;
      if (headshot) s.headshots += 1;
      if (killer.sliding || !killer.body.onGround) s.slideKills += 1;
      for (const [id, rec] of victim.damageLog) {
        if (id === killer.id || this.time - rec.t > 6) continue;
        const helper = this.actors.find((x) => x.id === id);
        if (!helper) continue;
        helper.stats.assists += 1;
        helper.stats.score += POINTS.assist;
        if (helper.isLocal) this.hud.pointsPopup(`+${POINTS.assist} Assist`);
      }
    }
    this.hud.killfeed(killer, victim, weaponId, headshot);
    if (killer && killer.isLocal && killer !== victim) {
      this.hud.killNotice(victim, headshot, points, killer.stats.streak);
      this.audio.kill(headshot);
    }
    if (victim.isLocal) {
      this.hud.showDeath(killer, weaponId, headshot);
      this.deathCam = { t: 0, from: this.camera.position.clone() };
    }
    this.mode.onKill(victim, killer, headshot);
    if (killer && killer.isBot && victim.isLocal && Math.random() < 0.15) this.say(killer, pick(BOT_CHAT.kill), 0.8);
    if (victim.isBot && killer && killer.isLocal && Math.random() < 0.12) this.say(victim, pick(BOT_CHAT.death), 1.2);
  }

  say(actor, text, delay = 0) {
    setTimeout(() => {
      if (!this.disposed) this.hud.chat(actor.name, text, actor.team, this.player.team);
    }, delay * 1000);
  }

  botSay(lines, chance) {
    for (const a of this.actors) if (a.isBot && Math.random() < chance) this.say(a, pick(lines), 0.5 + Math.random() * 3);
  }

  playerChat(text) {
    this.hud.chat(this.player.name, text, this.player.team, this.player.team);
    if (/\b(gg|hi|hello|glhf|gl)\b/i.test(text)) {
      const bot = this.actors.find((a) => a.isBot && Math.random() < 0.5);
      if (bot) this.say(bot, pick(BOT_CHAT.start), 1 + Math.random() * 2);
    }
  }

  requestRespawn(classId) {
    if (classId && WEAPONS[classId] && !this.mods.snipersOnly) {
      this.pendingClass = classId === this.player.weaponId ? null : classId;
      this.profile.data.selectedClass = classId;
      this.profile.save();
    }
    this.respawnRequested = true;
  }

  update(dt) {
    if (this.paused || this.ended) return;
    this.time += dt;
    this.timeLeft -= dt;
    const allowInput = (!!document.pointerLockElement || this.app.noLock) && !this.chatOpen;

    this.controller.update(dt, allowInput);
    for (const a of this.actors) {
      if (a.isBot) this.brains.get(a.id).update(dt);
    }

    for (const a of this.actors) {
      if (a.alive) {
        if (!this.mods.noRegen && a.health < 100 && this.time - a.lastDamageTime > 4.5) a.health = Math.min(100, a.health + 25 * dt);
        if (a.pos.y < -40) this.kill(a, null, a.weaponId, false);
      } else if (this.time >= a.respawnAt) {
        if (a.isBot || this.respawnRequested) this.spawn(a);
      }
      if (a.model) {
        const r = a.model.root;
        r.position.set(a.pos.x, a.pos.y, a.pos.z);
        r.rotation.y = a.yaw;
        a.model.update(dt, {
          speed: Math.hypot(a.body.vel.x, a.body.vel.z),
          onGround: a.body.onGround,
          crouch: a.crouching ? 1 : 0,
          slide: a.sliding,
          pitch: a.pitch,
          dead: !a.alive,
        });
        r.visible = a.alive || this.time - a.respawnAt < 1.5;
      }
    }

    if (!this.player.alive) this.updateDeathCam(dt);

    this.mode.update(dt);
    this.env.update(dt, this.camera.position);
    this.effects.update(dt);

    const limit = this.mode.checkLimit();
    if (limit) this.end(limit);
    else if (this.timeLeft <= 0) this.end(this.mode.result());
    this.hud.update(dt, this);
  }

  updateDeathCam(dt) {
    const dc = this.deathCam;
    if (!dc) return;
    dc.t += dt;
    const p = this.player.pos;
    const killer = this.player.killedBy;
    const cam = this.camera;
    const target = new THREE.Vector3(p.x, p.y + 3.2, p.z);
    if (killer && killer !== this.player) {
      const dx = killer.pos.x - p.x;
      const dz = killer.pos.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      target.x -= (dx / len) * 2.5;
      target.z -= (dz / len) * 2.5;
    }
    cam.position.lerp(target, 1 - Math.exp(-dt * 3));
    const look = killer && killer !== this.player && killer.alive ? new THREE.Vector3(killer.pos.x, killer.pos.y + 1.4, killer.pos.z) : new THREE.Vector3(p.x, p.y + 0.5, p.z);
    const m = new THREE.Matrix4().lookAt(cam.position, look, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    cam.quaternion.slerp(q, 1 - Math.exp(-dt * 4));
    this.audio.setListener(cam.position.x, cam.position.y, cam.position.z, this.player.yaw);
  }

  end(result) {
    if (this.ended) return;
    this.ended = true;
    const p = this.player;
    let won = false;
    if (this.modeDef.teams) won = !result.draw && result.winnerTeam === p.team;
    else won = !result.draw && result.winner === p;
    const s = p.stats;
    const summary = {
      won,
      draw: !!result.draw,
      kills: s.kills,
      deaths: s.deaths,
      headshots: s.headshots,
      assists: s.assists,
      score: Math.floor(s.score),
      shotsFired: s.shotsFired,
      shotsHit: s.shotsHit,
      killsByWeapon: s.killsByWeapon,
      slideKills: s.slideKills,
      captures: s.captures,
      confirms: s.confirms,
      hardpointTime: s.hardpointTime,
      bestStreak: s.bestStreak,
      duration: this.time,
    };
    const rewards = this.profile.recordMatch(summary);
    this.botSay(BOT_CHAT.end, 0.5);
    this.audio.stopAmbient();
    if (document.pointerLockElement) document.exitPointerLock();
    this.app.onMatchEnd(this, { result, summary, rewards });
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewmodel.resize(w / h);
  }

  render() {
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    if (this.player.alive) this.viewmodel.render(r);
  }

  weatherLabel() {
    if (this.map.env.indoor) return '';
    return WEATHER[this.env.weather]?.label || '';
  }

  dispose() {
    this.disposed = true;
    this.audio.stopAmbient();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    // map, sky, weather and objective materials are per-match; weapon/skin materials are shared caches
    for (const root of [this.map.group, this.env.sky, this.env.rain, this.env.snow, this.mode.group]) {
      if (!root) continue;
      root.traverse((o) => {
        if (!o.material) return;
        for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
          if (mat.map && root !== this.map.group) mat.map.dispose();
          mat.dispose();
        }
      });
    }
  }
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export { MOVE, WEAPON_ORDER };
