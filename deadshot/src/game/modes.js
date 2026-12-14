// Mode rules, objective visuals and bot objective goals.

import * as THREE from '../../vendor/three/three.module.js';
import { POINTS } from '../config/modes.js';
import { buildDogTag } from '../engine/models.js';

export const FRIENDLY = 0x3d8bff;
export const ENEMY = 0xff4a4a;
const NEUTRAL = 0xf2f2f2;
const CONTESTED = 0xffd23f;

function zoneMesh(r, color) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.3, r, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);
  const fill = new THREE.Mesh(
    new THREE.CircleGeometry(r - 0.3, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
  );
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.05;
  g.add(fill);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, 5, 40, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
  );
  beam.position.y = 2.5;
  g.add(beam);
  g.userData.setColor = (c) => {
    ring.material.color.setHex(c);
    fill.material.color.setHex(c);
    beam.material.color.setHex(c);
  };
  return g;
}

export class ModeController {
  constructor(match, def) {
    this.match = match;
    this.def = def;
    this.teams = def.teams;
    this.teamScores = [0, 0];
    this.group = new THREE.Group();
    match.scene.add(this.group);
    this.tickT = 0;
    const world = match.world;

    if (def.objective === 'domination') {
      this.points = match.map.domPoints.map((p) => {
        const mesh = zoneMesh(p.r, NEUTRAL);
        mesh.position.set(p.x, world.groundAt(p.x, p.z), p.z);
        this.group.add(mesh);
        return { ...p, y: world.groundAt(p.x, p.z), owner: -1, progress: 0, contested: false, mesh };
      });
    }
    if (def.objective === 'hardpoint') {
      this.hps = match.map.hardpoints.map((p) => ({ ...p, y: world.groundAt(p.x, p.z) }));
      this.hpIndex = 0;
      this.hpTimer = def.rotateEvery;
      this.hpMesh = zoneMesh(this.hps[0].r, NEUTRAL);
      this.group.add(this.hpMesh);
      this.placeHardpoint();
      this.hpState = 'neutral';
    }
    if (def.objective === 'tags') this.tags = [];
  }

  get localTeam() {
    return this.match.player.team;
  }

  colorFor(team) {
    if (team < 0 || team === null) return NEUTRAL;
    return team === this.localTeam ? FRIENDLY : ENEMY;
  }

  placeHardpoint() {
    const hp = this.hps[this.hpIndex];
    this.hpMesh.position.set(hp.x, hp.y, hp.z);
    this.hpMesh.scale.setScalar(hp.r / this.hps[0].r);
  }

  // value used to rank players in FFA modes
  individualScore(actor) {
    return this.def.objective === 'tags' ? actor.stats.confirms : actor.stats.kills;
  }

  onKill(victim, killer) {
    if (this.def.id === 'tdm' && killer && killer !== victim) this.teamScores[killer.team] += 1;
    if (this.tags && killer && killer !== victim) this.dropTag(victim, killer);
  }

  dropTag(victim, killer) {
    let color = 0xffd23f;
    if (this.teams) color = victim.team === this.localTeam ? FRIENDLY : ENEMY;
    const mesh = buildDogTag(color);
    const y = this.match.world.groundAt(victim.pos.x, victim.pos.z);
    const baseY = Math.max(y, victim.pos.y) + 0.7;
    mesh.position.set(victim.pos.x, baseY, victim.pos.z);
    this.group.add(mesh);
    this.tags.push({ victimId: victim.id, victimTeam: victim.team, killerId: killer.id, x: victim.pos.x, y: baseY, z: victim.pos.z, t: this.match.time, mesh });
  }

  actorsIn(x, y, z, r) {
    const counts = [0, 0];
    const list = [];
    for (const a of this.match.actors) {
      if (!a.alive) continue;
      if (Math.hypot(a.pos.x - x, a.pos.z - z) > r) continue;
      if (Math.abs(a.pos.y - y) > 3) continue;
      if (a.team === 0 || a.team === 1) counts[a.team]++;
      list.push(a);
    }
    return { counts, list };
  }

  update(dt) {
    const m = this.match;
    if (this.points) this.updateDomination(dt);
    if (this.hps) this.updateHardpoint(dt);
    if (this.tags) this.updateTags(dt);
    void m;
  }

  updateDomination(dt) {
    const m = this.match;
    const capTime = this.def.captureTime;
    for (const p of this.points) {
      const { counts, list } = this.actorsIn(p.x, p.y, p.z, p.r);
      p.contested = counts[0] > 0 && counts[1] > 0;
      let team = -1;
      if (counts[0] > 0 && counts[1] === 0) team = 0;
      if (counts[1] > 0 && counts[0] === 0) team = 1;
      const before = p.owner;
      if (team >= 0) {
        const dir = team === 0 ? 1 : -1;
        const n = counts[team];
        const rate = (dt / capTime) * Math.min(1.8, 1 + 0.25 * (n - 1));
        p.progress = Math.max(-1, Math.min(1, p.progress + dir * rate));
        if (p.owner !== team && Math.sign(p.progress) !== dir && p.owner >= 0 && Math.abs(p.progress) < 0.001) p.owner = -1;
        if (p.owner >= 0 && p.owner !== team && Math.sign(p.progress) === dir) p.owner = -1;
        if (Math.abs(p.progress) >= 1 && p.owner !== team) {
          p.owner = team;
          for (const a of list) {
            if (a.team !== team) continue;
            a.stats.captures += 1;
            a.stats.score += POINTS.capture;
            if (a.isLocal) m.hud.pointsPopup(`+${POINTS.capture} Captured ${p.name}`);
          }
          const friendly = team === this.localTeam;
          m.hud.notice(friendly ? `We captured ${p.name}` : `Enemy captured ${p.name}`, friendly ? 'friendly' : 'enemy');
          m.audio.capture(friendly);
        }
      } else if (!p.contested) {
        const rest = p.owner === 0 ? 1 : p.owner === 1 ? -1 : 0;
        const step = dt / capTime;
        if (p.progress < rest) p.progress = Math.min(rest, p.progress + step);
        else if (p.progress > rest) p.progress = Math.max(rest, p.progress - step);
      }
      if (before >= 0 && p.owner === -1) {
        m.hud.notice(before === this.localTeam ? `${p.name} is being captured` : `${p.name} neutralized`, before === this.localTeam ? 'enemy' : 'friendly');
      }
      p.mesh.userData.setColor(p.contested ? CONTESTED : this.colorFor(p.owner));
    }
    this.tickT += dt;
    if (this.tickT >= this.def.tickInterval) {
      this.tickT -= this.def.tickInterval;
      for (const p of this.points) if (p.owner >= 0) this.teamScores[p.owner] += 1;
    }
  }

  updateHardpoint(dt) {
    const m = this.match;
    this.hpTimer -= dt;
    if (this.hpTimer <= 0) {
      this.hpTimer = this.def.rotateEvery;
      this.hpIndex = (this.hpIndex + 1) % this.hps.length;
      this.placeHardpoint();
      m.hud.notice('Hardpoint moved', 'neutral');
      m.audio.beep(true);
    }
    const hp = this.hps[this.hpIndex];
    const { counts, list } = this.actorsIn(hp.x, hp.y, hp.z, hp.r);
    let state = 'neutral';
    if (counts[0] > 0 && counts[1] > 0) state = 'contested';
    else if (counts[0] > 0 || counts[1] > 0) {
      const team = counts[0] > 0 ? 0 : 1;
      state = team === this.localTeam ? 'friendly' : 'enemy';
      this.teamScores[team] += counts[team] * dt;
      for (const a of list) {
        a.stats.score += POINTS.hardpointPerSecond * dt;
        a.stats.hardpointTime += dt;
      }
    }
    this.hpState = state;
    const col = state === 'contested' ? CONTESTED : state === 'friendly' ? FRIENDLY : state === 'enemy' ? ENEMY : NEUTRAL;
    this.hpMesh.userData.setColor(col);
  }

  updateTags(dt) {
    const m = this.match;
    const t = m.time;
    for (let i = this.tags.length - 1; i >= 0; i--) {
      const tag = this.tags[i];
      tag.mesh.rotation.y += dt * 2.5;
      tag.mesh.position.y = tag.y + Math.sin((t - tag.t) * 3) * 0.12;
      let taken = null;
      for (const a of m.actors) {
        if (!a.alive) continue;
        if (Math.hypot(a.pos.x - tag.x, a.pos.z - tag.z) < 1.3 && Math.abs(a.pos.y + 0.8 - tag.y) < 2) {
          taken = a;
          break;
        }
      }
      if (taken) {
        this.collectTag(tag, taken);
        this.group.remove(tag.mesh);
        this.tags.splice(i, 1);
      } else if (t - tag.t > 45) {
        this.group.remove(tag.mesh);
        this.tags.splice(i, 1);
      }
    }
  }

  collectTag(tag, a) {
    const m = this.match;
    if (this.teams) {
      if (a.team !== tag.victimTeam) {
        this.teamScores[a.team] += 1;
        a.stats.confirms += 1;
        a.stats.score += POINTS.confirm;
        if (a.isLocal) {
          m.hud.pointsPopup(`+${POINTS.confirm} Kill Confirmed`);
          m.audio.tag();
        }
      } else {
        a.stats.denies += 1;
        a.stats.score += POINTS.deny;
        if (a.isLocal) {
          m.hud.pointsPopup(`+${POINTS.deny} Kill Denied`);
          m.audio.tag();
        }
      }
      return;
    }
    if (a.id === tag.victimId) {
      a.stats.denies += 1;
      if (a.isLocal) {
        m.hud.pointsPopup('Tag Recovered');
        m.audio.tag();
      }
      return;
    }
    a.stats.confirms += 1;
    a.stats.score += POINTS.confirm;
    if (a.isLocal) {
      m.hud.pointsPopup(`+${POINTS.confirm} ${a.id === tag.killerId ? 'Kill Confirmed' : 'Tag Stolen'}`);
      m.audio.tag();
    }
  }

  // Returns { winnerTeam, winner (actor), draw } once a score limit is hit, else null.
  checkLimit() {
    const lim = this.def.scoreLimit;
    if (this.teams) {
      if (this.teamScores[0] >= lim || this.teamScores[1] >= lim) return this.result();
      return null;
    }
    for (const a of this.match.actors) if (this.individualScore(a) >= lim) return this.result();
    return null;
  }

  ranking() {
    return this.match.actors.slice().sort((a, b) => this.individualScore(b) - this.individualScore(a) || b.stats.score - a.stats.score);
  }

  result() {
    if (this.teams) {
      const [a, b] = this.teamScores.map(Math.floor);
      if (a === b) return { draw: true, winnerTeam: -1 };
      return { draw: false, winnerTeam: a > b ? 0 : 1 };
    }
    const r = this.ranking();
    const top = r[0];
    const draw = r.length > 1 && this.individualScore(r[1]) === this.individualScore(top) && r[1].stats.score === top.stats.score;
    return { draw, winner: top };
  }

  botGoal(bot) {
    if (this.points) {
      const mine = bot.team;
      const others = this.points.filter((p) => p.owner !== mine);
      let pick;
      if (others.length && Math.random() < 0.75) {
        others.sort((p, q) => Math.hypot(p.x - bot.pos.x, p.z - bot.pos.z) - Math.hypot(q.x - bot.pos.x, q.z - bot.pos.z));
        pick = Math.random() < 0.7 ? others[0] : others[Math.floor(Math.random() * others.length)];
      } else {
        pick = this.points[Math.floor(Math.random() * this.points.length)];
      }
      return { x: pick.x + (Math.random() - 0.5) * pick.r, z: pick.z + (Math.random() - 0.5) * pick.r };
    }
    if (this.hps) {
      const hp = this.hps[this.hpIndex];
      return { x: hp.x + (Math.random() - 0.5) * hp.r, z: hp.z + (Math.random() - 0.5) * hp.r };
    }
    if (this.tags && this.tags.length) {
      let best = null;
      let bd = 35;
      for (const tag of this.tags) {
        if (!this.teams && tag.victimId === bot.id) continue;
        const d = Math.hypot(tag.x - bot.pos.x, tag.z - bot.pos.z);
        if (d < bd) {
          bd = d;
          best = tag;
        }
      }
      if (best) return { x: best.x, z: best.z };
    }
    return null;
  }

  // Screen markers for the HUD.
  markers() {
    const out = [];
    if (this.points) {
      for (const p of this.points) {
        out.push({ label: p.name, x: p.x, y: p.y + 3.2, z: p.z, state: p.contested ? 'contested' : p.owner < 0 ? 'neutral' : p.owner === this.localTeam ? 'friendly' : 'enemy', progress: p.progress * (this.localTeam === 0 ? 1 : -1) });
      }
    }
    if (this.hps) {
      const hp = this.hps[this.hpIndex];
      out.push({ label: 'HP', x: hp.x, y: hp.y + 3.2, z: hp.z, state: this.hpState, timer: this.hpTimer });
    }
    return out;
  }

  dispose() {
    this.match.scene.remove(this.group);
  }
}
