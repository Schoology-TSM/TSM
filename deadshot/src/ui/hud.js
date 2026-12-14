// In-match HUD (DOM overlay).

import * as THREE from '../../vendor/three/three.module.js';
import { WEAPONS, WEAPON_ORDER } from '../config/weapons.js';
import { TEAM_NAMES } from '../config/modes.js';
import { weaponIcon } from './icons.js';
import { esc } from './dom.js';

const v3 = new THREE.Vector3();

function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class HUD {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    root.innerHTML = `
      <div class="hud-vignette"></div>
      <div class="hud-scope"><div class="scope-lines"></div></div>
      <div class="hud-markers"></div>
      <div class="hud-top">
        <div class="score-bar"></div>
        <div class="hud-notices"></div>
      </div>
      <div class="hud-killfeed"></div>
      <div class="crosshair"><i class="ch-t"></i><i class="ch-b"></i><i class="ch-l"></i><i class="ch-r"></i><i class="ch-dot"></i></div>
      <div class="hitmarker"><i></i><i></i><i></i><i></i></div>
      <div class="hud-target-name"></div>
      <div class="hud-dmg"></div>
      <div class="hud-center-msg"></div>
      <div class="hud-popups"></div>
      <div class="hud-chat"><div class="chat-log"></div><input class="chat-input" maxlength="80" placeholder="Say something… (Enter to send)" /></div>
      <div class="hud-bottom-left">
        <div class="hp-num">100</div>
        <div class="hp-bar"><div class="hp-fill"></div></div>
        <div class="hud-weather"></div>
      </div>
      <div class="hud-bottom-right">
        <div class="ammo"><span class="ammo-cur">30</span><span class="ammo-max">/ 30</span></div>
        <div class="weapon-name"></div>
        <div class="reload-hint">Press <b>R</b> to reload</div>
      </div>
      <div class="hud-fps"></div>
      <div class="scoreboard"></div>
      <div class="death-screen"></div>
      <div class="pause-screen"></div>
    `;
    const q = (s) => root.querySelector(s);
    this.el = {
      vignette: q('.hud-vignette'),
      scope: q('.hud-scope'),
      markers: q('.hud-markers'),
      scoreBar: q('.score-bar'),
      notices: q('.hud-notices'),
      killfeed: q('.hud-killfeed'),
      crosshair: q('.crosshair'),
      hitmarker: q('.hitmarker'),
      targetName: q('.hud-target-name'),
      dmg: q('.hud-dmg'),
      centerMsg: q('.hud-center-msg'),
      popups: q('.hud-popups'),
      chatLog: q('.chat-log'),
      chatInput: q('.chat-input'),
      hpNum: q('.hp-num'),
      hpFill: q('.hp-fill'),
      weather: q('.hud-weather'),
      ammoCur: q('.ammo-cur'),
      ammoMax: q('.ammo-max'),
      weaponName: q('.weapon-name'),
      reloadHint: q('.reload-hint'),
      fps: q('.hud-fps'),
      scoreboard: q('.scoreboard'),
      death: q('.death-screen'),
      pause: q('.pause-screen'),
    };
    this.markerEls = new Map();
    this.tagEls = new Map();
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.targetT = 0;
    this.hitT = 0;
    this.chatInputOpen = false;

    this.el.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = this.el.chatInput.value.trim();
        if (text && this.match) this.match.playerChat(text);
        this.closeChat();
      } else if (e.key === 'Escape') {
        this.closeChat();
      }
    });
  }

  show(on) {
    this.root.classList.toggle('visible', on);
  }

  startMatch(match) {
    this.match = match;
    this.el.killfeed.innerHTML = '';
    this.el.chatLog.innerHTML = '';
    this.el.markers.innerHTML = '';
    this.el.popups.innerHTML = '';
    this.el.notices.innerHTML = '';
    this.markerEls.clear();
    this.tagEls.clear();
    this.el.death.classList.remove('visible');
    this.hidePause();
    this.root.classList.toggle('teams', match.modeDef.teams);
    this.applyCrosshairStyle();
    this.show(true);
  }

  applyCrosshairStyle() {
    const s = this.app.profile.settings;
    this.root.style.setProperty('--ch-color', s.crosshairColor);
    this.root.style.setProperty('--ch-size', s.crosshairSize);
  }

  // ---- events from the match
  notice(text, kind = 'neutral', dur = 2.6) {
    const d = document.createElement('div');
    d.className = `notice ${kind}`;
    d.textContent = text;
    this.el.notices.appendChild(d);
    setTimeout(() => d.classList.add('out'), dur * 1000);
    setTimeout(() => d.remove(), dur * 1000 + 400);
    while (this.el.notices.children.length > 3) this.el.notices.firstChild.remove();
  }

  pointsPopup(text) {
    const d = document.createElement('div');
    d.className = 'popup';
    d.textContent = text;
    this.el.popups.appendChild(d);
    setTimeout(() => d.remove(), 1600);
    while (this.el.popups.children.length > 4) this.el.popups.firstChild.remove();
  }

  hitmarker(headshot, killed) {
    const h = this.el.hitmarker;
    h.classList.remove('show', 'head', 'kill');
    void h.offsetWidth;
    h.classList.add('show');
    if (headshot) h.classList.add('head');
    if (killed) h.classList.add('kill');
  }

  damage(fromPos, amount) {
    const m = this.match;
    this.el.vignette.style.setProperty('--hit', Math.min(1, amount / 40));
    this.el.vignette.classList.remove('hit');
    void this.el.vignette.offsetWidth;
    this.el.vignette.classList.add('hit');
    if (!fromPos) return;
    const p = m.player.pos;
    const ang = Math.atan2(fromPos.x - p.x, fromPos.z - p.z);
    const rel = ang - Math.atan2(-Math.sin(m.player.yaw), -Math.cos(m.player.yaw));
    const d = document.createElement('div');
    d.className = 'dmg-arc';
    d.style.transform = `rotate(${-rel}rad)`;
    this.el.dmg.appendChild(d);
    setTimeout(() => d.remove(), 1300);
  }

  killfeed(killer, victim, weaponId, headshot) {
    const m = this.match;
    const cls = (a) => {
      if (!a) return '';
      if (a.isLocal) return 'me';
      if (m.modeDef.teams) return a.team === m.player.team ? 'friend' : 'foe';
      return 'foe';
    };
    const d = document.createElement('div');
    d.className = 'kf-row';
    const icon = `<span class="kf-weapon">${weaponIcon(weaponId)}</span>`;
    const hs = headshot ? '<span class="kf-hs" title="Headshot">✹</span>' : '';
    d.innerHTML = killer && killer !== victim
      ? `<span class="${cls(killer)}">${esc(killer.name)}</span>${icon}${hs}<span class="${cls(victim)}">${esc(victim.name)}</span>`
      : `${icon}<span class="${cls(victim)}">${esc(victim.name)}</span>`;
    this.el.killfeed.prepend(d);
    setTimeout(() => d.classList.add('out'), 5000);
    setTimeout(() => d.remove(), 5400);
    while (this.el.killfeed.children.length > 6) this.el.killfeed.lastChild.remove();
  }

  killNotice(victim, headshot, points) {
    const c = this.el.centerMsg;
    c.innerHTML = `<div class="kn-title">ELIMINATED</div><div class="kn-name">${esc(victim.name)}</div>`;
    c.classList.remove('show');
    void c.offsetWidth;
    c.classList.add('show');
    this.pointsPopup(`+100 Kill`);
    if (headshot) this.pointsPopup(`+50 Headshot`);
    void points;
  }

  flashAmmo() {
    this.el.ammoCur.classList.remove('flash');
    void this.el.ammoCur.offsetWidth;
    this.el.ammoCur.classList.add('flash');
  }

  chat(name, text, team, localTeam) {
    const d = document.createElement('div');
    const teams = this.match && this.match.modeDef.teams;
    const cls = name === this.app.profile.data.name ? 'me' : teams && team === localTeam ? 'friend' : 'foe';
    d.className = 'chat-row';
    d.innerHTML = `<span class="${cls}">${esc(name)}:</span> ${esc(text)}`;
    this.el.chatLog.appendChild(d);
    setTimeout(() => d.classList.add('fade'), 9000);
    while (this.el.chatLog.children.length > 7) this.el.chatLog.firstChild.remove();
  }

  openChat() {
    if (!this.match) return;
    this.chatInputOpen = true;
    this.match.chatOpen = true;
    this.app.input.textFocus = true;
    this.app.input.clear();
    this.root.classList.add('chatting');
    this.el.chatInput.value = '';
    setTimeout(() => this.el.chatInput.focus(), 0);
  }

  closeChat() {
    this.chatInputOpen = false;
    if (this.match) this.match.chatOpen = false;
    this.app.input.textFocus = false;
    this.root.classList.remove('chatting');
    this.el.chatInput.blur();
  }

  showDeath(killer, weaponId, headshot) {
    const m = this.match;
    const d = this.el.death;
    const by = killer && killer !== m.player ? killer : null;
    const classes = m.mods.snipersOnly ? ['sniper'] : WEAPON_ORDER;
    const selected = m.pendingClass || m.player.weaponId;
    d.innerHTML = `
      <div class="death-card">
        <div class="death-title">${by ? 'ELIMINATED BY' : 'YOU DIED'}</div>
        ${by ? `<div class="death-killer ${m.modeDef.teams ? 'foe' : 'foe'}">${esc(by.name)}</div>
        <div class="death-weapon">${weaponIcon(weaponId)} ${esc(WEAPONS[weaponId].name)}${headshot ? ' <span class="hs-tag">HEADSHOT</span>' : ''}</div>
        <div class="death-hp">Enemy health: <b>${Math.max(1, Math.round(by.health))}</b></div>` : ''}
        <div class="death-classes">
          ${classes.map((id) => `<button class="dc-class ${id === selected ? 'sel' : ''}" data-class="${id}">${weaponIcon(id)}<span>${esc(WEAPONS[id].short)}</span></button>`).join('')}
        </div>
        <button class="btn primary respawn-btn" disabled>RESPAWN IN 3</button>
        <div class="death-hint">Pick a class, then click Respawn or press Space</div>
      </div>`;
    d.classList.add('visible');
    d.querySelectorAll('.dc-class').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        d.querySelectorAll('.dc-class').forEach((x) => x.classList.remove('sel'));
        b.classList.add('sel');
        this.deathClass = b.dataset.class;
        this.app.audio.uiClick();
      }),
    );
    this.deathClass = selected;
    d.querySelector('.respawn-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.tryRespawn();
    });
    if (document.pointerLockElement) document.exitPointerLock();
  }

  tryRespawn() {
    const m = this.match;
    if (!m || m.player.alive || m.time < m.player.respawnAt) return;
    m.requestRespawn(this.deathClass);
    this.app.lockPointer();
  }

  onRespawn() {
    this.el.death.classList.remove('visible');
  }

  showPause(kind = 'pause') {
    const p = this.el.pause;
    const first = kind === 'start';
    p.innerHTML = `
      <div class="pause-card">
        <div class="pause-title">${first ? 'READY?' : 'PAUSED'}</div>
        <button class="btn primary big resume">${first ? 'CLICK TO PLAY' : 'RESUME'}</button>
        ${first ? '' : '<button class="btn settings">SETTINGS</button><button class="btn danger leave">LEAVE MATCH</button>'}
        <div class="pause-help">
          <span><b>WASD</b> move</span><span><b>Space</b> jump</span><span><b>Shift</b> slide / crouch</span>
          <span><b>LMB</b> shoot</span><span><b>RMB</b> aim</span><span><b>R</b> reload</span><span><b>F</b> inspect</span>
          <span><b>Tab</b> scores</span><span><b>Enter</b> chat</span><span><b>Esc / ~</b> pause</span>
        </div>
      </div>`;
    p.classList.add('visible');
    p.querySelector('.resume').addEventListener('click', () => this.app.resumeMatch());
    const s = p.querySelector('.settings');
    if (s) s.addEventListener('click', () => this.app.menu.openSettingsModal());
    const l = p.querySelector('.leave');
    if (l) l.addEventListener('click', () => this.app.leaveMatch());
  }

  hidePause() {
    this.el.pause.classList.remove('visible');
  }

  // ---- per frame
  update(dt, m) {
    const p = m.player;
    const s = this.app.profile.settings;
    const cam = m.camera;
    const W = window.innerWidth;
    const H = window.innerHeight;

    // health
    const hp = Math.max(0, Math.round(p.health));
    this.el.hpNum.textContent = hp;
    this.el.hpFill.style.width = `${hp}%`;
    this.el.hpFill.classList.toggle('low', hp < 35);
    this.el.vignette.style.setProperty('--low', p.alive ? Math.max(0, (45 - hp) / 45) : 0);

    // ammo
    const w = p.weapon;
    this.el.ammoCur.textContent = w.reloading ? '—' : w.ammo;
    this.el.ammoMax.textContent = w.infinite ? '/ ∞' : `/ ${w.def.mag}`;
    this.el.ammoCur.classList.toggle('low', w.ammo <= Math.ceil(w.def.mag * 0.25));
    this.el.weaponName.innerHTML = `${weaponIcon(p.weaponId)} ${esc(w.def.name)}`;
    this.el.reloadHint.classList.toggle('show', p.alive && !w.reloading && w.ammo <= Math.ceil(w.def.mag * 0.25));
    this.el.reloadHint.innerHTML = w.reloading ? 'Reloading…' : 'Press <b>R</b> to reload';
    this.el.weather.textContent = m.weatherLabel();

    // crosshair
    const scoped = p.weaponDef.scope === 'sniper' && w.ads > 0.9;
    const sightAds = (p.weaponDef.scope === 'reddot' || p.weaponDef.scope === 'holo') && w.ads > 0.55;
    this.el.scope.classList.toggle('visible', scoped && p.alive);
    const hideCh = !p.alive || scoped || sightAds || m.paused;
    this.el.crosshair.classList.toggle('hidden', hideCh);
    if (!hideCh) {
      const cone = s.staticCrosshair ? 0.012 : w.spread(p);
      const gap = Math.min(90, 3 + (Math.tan(cone) / Math.tan((cam.fov * Math.PI) / 360)) * (H / 2));
      this.el.crosshair.style.setProperty('--gap', `${gap.toFixed(1)}px`);
      this.el.crosshair.classList.toggle('sniper-hip', p.weaponDef.scope === 'sniper');
    }

    this.updateScoreBar(m);
    this.updateMarkers(m, cam, W, H);

    // enemy name under the crosshair
    this.targetT -= dt;
    if (this.targetT <= 0) {
      this.targetT = 0.1;
      let name = '';
      if (p.alive) {
        const e = p.eyePos();
        const d = p.forward({ x: 0, y: 0, z: 0 }, m.controller.recoilPitch);
        const res = m.trace(p, e, d, 120);
        if (res.actor) name = res.actor.name;
      }
      this.el.targetName.textContent = name;
    }

    // scoreboard
    const showSb = (m.input.held('scoreboard') && !m.chatOpen) || m.ended;
    this.el.scoreboard.classList.toggle('visible', showSb);
    if (showSb) this.renderScoreboard(m);

    // death countdown
    if (!p.alive && this.el.death.classList.contains('visible')) {
      const btn = this.el.death.querySelector('.respawn-btn');
      const left = p.respawnAt - m.time;
      if (btn) {
        if (left > 0) {
          btn.disabled = true;
          btn.textContent = `RESPAWN IN ${Math.ceil(left)}`;
        } else {
          btn.disabled = false;
          btn.textContent = 'RESPAWN';
        }
      }
    }

    // fps
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.el.fps.textContent = s.showFps ? `${Math.round(this.fpsFrames / this.fpsAcc)} FPS` : '';
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
  }

  updateScoreBar(m) {
    const lim = m.modeDef.scoreLimit;
    const time = fmtTime(m.timeLeft);
    if (m.modeDef.teams) {
      const my = m.player.team;
      const a = Math.floor(m.mode.teamScores[my]);
      const b = Math.floor(m.mode.teamScores[1 - my]);
      const html = `
        <div class="sb-team friend"><div class="sb-num">${a}</div><div class="sb-prog"><i style="width:${Math.min(100, (a / lim) * 100)}%"></i></div></div>
        <div class="sb-mid"><div class="sb-time">${time}</div><div class="sb-mode">${m.modeDef.short} · ${lim}</div></div>
        <div class="sb-team foe"><div class="sb-num">${b}</div><div class="sb-prog"><i style="width:${Math.min(100, (b / lim) * 100)}%"></i></div></div>`;
      if (html !== this._sbHtml) {
        this.el.scoreBar.innerHTML = html;
        this._sbHtml = html;
      }
    } else {
      const ranking = m.mode.ranking();
      const rank = ranking.indexOf(m.player) + 1;
      const mine = m.mode.individualScore(m.player);
      const leader = ranking[0] === m.player ? ranking[1] : ranking[0];
      const lead = leader ? m.mode.individualScore(leader) : 0;
      const html = `
        <div class="sb-team friend"><div class="sb-label">YOU · #${rank}</div><div class="sb-num">${mine}</div></div>
        <div class="sb-mid"><div class="sb-time">${time}</div><div class="sb-mode">${m.modeDef.short} · ${lim}</div></div>
        <div class="sb-team foe"><div class="sb-label">${ranking[0] === m.player ? '2ND' : 'LEADER'}</div><div class="sb-num">${lead}</div></div>`;
      if (html !== this._sbHtml) {
        this.el.scoreBar.innerHTML = html;
        this._sbHtml = html;
      }
    }
  }

  project(x, y, z, cam, W, H) {
    v3.set(x, y, z).project(cam);
    const behind = v3.z > 1;
    let sx = (v3.x * 0.5 + 0.5) * W;
    let sy = (-v3.y * 0.5 + 0.5) * H;
    if (behind) {
      sx = W - sx;
      sy = H - 40;
    }
    return { x: sx, y: sy, behind, inView: !behind && sx > 0 && sx < W && sy > 0 && sy < H };
  }

  updateMarkers(m, cam, W, H) {
    const seen = new Set();
    for (const mk of m.mode.markers()) {
      const key = `obj-${mk.label}`;
      seen.add(key);
      let el = this.markerEls.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = 'marker obj';
        el.innerHTML = '<div class="mk-icon"><span></span></div><div class="mk-sub"></div>';
        this.el.markers.appendChild(el);
        this.markerEls.set(key, el);
      }
      const p = this.project(mk.x, mk.y, mk.z, cam, W, H);
      const x = Math.max(30, Math.min(W - 30, p.x));
      const y = Math.max(70, Math.min(H - 90, p.y));
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      el.dataset.state = mk.state;
      el.querySelector('span').textContent = mk.label;
      const dist = Math.round(Math.hypot(mk.x - m.player.pos.x, mk.z - m.player.pos.z));
      let sub = `${dist}m`;
      if (mk.timer !== undefined) sub = `${Math.ceil(mk.timer)}s · ${dist}m`;
      el.querySelector('.mk-sub').textContent = sub;
      if (mk.progress !== undefined) el.style.setProperty('--prog', mk.progress);
    }
    // teammate name tags
    if (m.modeDef.teams) {
      for (const a of m.actors) {
        if (a.isLocal || a.team !== m.player.team || !a.alive) continue;
        const key = `tm-${a.id}`;
        const dist = Math.hypot(a.pos.x - cam.position.x, a.pos.z - cam.position.z);
        if (dist > 70) continue;
        const p = this.project(a.pos.x, a.pos.y + a.body.h + 0.45, a.pos.z, cam, W, H);
        if (!p.inView) continue;
        seen.add(key);
        let el = this.markerEls.get(key);
        if (!el) {
          el = document.createElement('div');
          el.className = 'marker mate';
          this.el.markers.appendChild(el);
          this.markerEls.set(key, el);
        }
        el.textContent = a.name;
        el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      }
    }
    for (const [key, el] of this.markerEls) {
      if (!seen.has(key)) {
        el.remove();
        this.markerEls.delete(key);
      }
    }
  }

  renderScoreboard(m) {
    const objCol = m.modeDef.objective === 'domination' ? ['CAPS', (a) => a.stats.captures]
      : m.modeDef.objective === 'hardpoint' ? ['TIME', (a) => `${Math.floor(a.stats.hardpointTime)}s`]
      : m.modeDef.objective === 'tags' ? ['TAGS', (a) => a.stats.confirms]
      : ['A', (a) => a.stats.assists];
    const row = (a, i) => `<tr class="${a.isLocal ? 'me' : ''} ${a.alive ? '' : 'dead'}">
        <td class="rank">${i + 1}</td><td class="name">${esc(a.name)}${a.isBot ? '' : ' <span class="you">YOU</span>'}</td>
        <td>${weaponIcon(a.weaponId)}</td><td>${Math.floor(a.stats.score)}</td><td>${a.stats.kills}</td><td>${a.stats.deaths}</td><td>${objCol[1](a)}</td></tr>`;
    const head = `<tr><th></th><th>PLAYER</th><th>CLASS</th><th>SCORE</th><th>K</th><th>D</th><th>${objCol[0]}</th></tr>`;
    let html;
    if (m.modeDef.teams) {
      const my = m.player.team;
      const team = (t) => m.actors.filter((a) => a.team === t).sort((a, b) => b.stats.score - a.stats.score);
      html = [my, 1 - my].map((t) => `
        <div class="sb-panel ${t === my ? 'friend' : 'foe'}">
          <div class="sb-head"><span>${TEAM_NAMES[t].toUpperCase()} TEAM${t === my ? ' (YOU)' : ''}</span><b>${Math.floor(m.mode.teamScores[t])}</b></div>
          <table>${head}${team(t).map(row).join('')}</table>
        </div>`).join('');
    } else {
      html = `<div class="sb-panel single"><div class="sb-head"><span>${m.modeDef.name.toUpperCase()}</span><b>${m.map.meta.name}</b></div>
        <table>${head}${m.mode.ranking().map(row).join('')}</table></div>`;
    }
    if (html !== this._sbBoard) {
      this.el.scoreboard.innerHTML = html;
      this._sbBoard = html;
    }
  }

  hideAll() {
    this.show(false);
    this.el.death.classList.remove('visible');
    this.hidePause();
    this.closeChat();
    this.match = null;
  }
}
