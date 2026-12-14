// Main menu, custom games, locker, shop, challenges, leaderboard, settings,
// loading and end-of-match screens.

import { WEAPONS, WEAPON_ORDER, statBars } from '../config/weapons.js';
import { MODES, MODE_ORDER, TIME_LIMITS, MUTATORS } from '../config/modes.js';
import { MAPS, MAP_ORDER } from '../config/maps.js';
import { SKIN_BY_ID, RARITIES, RARITY_ORDER, WHEEL_COST, WHEEL_ODDS, TRADE_UP_COUNT, qualityById, nextRarity } from '../config/skins.js';
import { DAILY_REWARD, WEEKLY_REWARD, mulberry32, dayKey, weekKey, refreshChallenges } from '../config/challenges.js';
import { BOT_NAMES } from '../config/names.js';
import { DEFAULT_KEYBINDS, KEYBIND_LABELS, DEFAULT_SETTINGS, levelFromXp, rarityColor } from '../engine/profile.js';
import { codeLabel } from '../engine/input.js';
import { skinDataUrl } from '../engine/skintex.js';
import { weaponIcon, coinIcon } from './icons.js';
import { esc, h } from './dom.js';

const TABS = ['play', 'locker', 'shop', 'challenges', 'leaderboard', 'settings'];
const TAB_LABELS = { play: 'Play', locker: 'Locker', shop: 'Shop', challenges: 'Challenges', leaderboard: 'Leaderboard', settings: 'Settings' };

function fmtDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const hh = Math.floor((s % 86400) / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (d > 0) return `${d}d ${hh}h`;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function itemLabel(item) {
  const skin = SKIN_BY_ID[item.skin];
  return `${WEAPONS[item.weapon].name} | ${skin ? skin.name : item.skin}`;
}

export class Menu {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.profile = app.profile;
    this.tab = 'play';
    this.lockerWeapon = this.profile.data.selectedClass;
    this.lbStat = 'kills';
    this.lbPeriod = 'weekly';
    this.tradeSel = new Set();
    this.spinning = false;
    this.custom = { map: 'random', mode: 'ffa', time: 10, bots: null, difficulty: 'normal', mutators: {} };
    this.buildShell();
    this.profile.onChange(() => this.refreshTopbar());
    this.setTab('play');
    setInterval(() => {
      if (this.tab === 'challenges' && this.visible) this.updateTimers();
    }, 1000);
  }

  get visible() {
    return !this.root.classList.contains('hidden');
  }

  sfx(kind = 'click') {
    this.app.audio.ensure();
    if (kind === 'hover') this.app.audio.uiHover();
    else this.app.audio.uiClick();
  }

  buildShell() {
    this.root.innerHTML = `
      <header class="topbar">
        <div class="logo" title="Deadshot remake">DEADSHOT<span>.io</span></div>
        <nav class="tabs">${TABS.map((t) => `<button class="tab" data-tab="${t}">${TAB_LABELS[t]}<i class="badge"></i></button>`).join('')}</nav>
        <div class="top-right">
          <div class="coins-pill">${coinIcon()}<span class="coins-val"></span></div>
          <button class="profile-chip" title="Edit name">
            <div class="lvl-badge"><span class="lvl"></span></div>
            <div class="pc-meta"><div class="pc-name"></div><div class="xp-bar"><i></i></div></div>
          </button>
        </div>
      </header>
      <main class="menu-body"></main>
      <footer class="menu-footer">
        <span>Unofficial fan-made low-poly recreation · single-player vs bots</span>
        <span class="controls-hint">WASD move · Space jump · Shift slide · LMB shoot · RMB aim · R reload · F inspect · Tab scores</span>
      </footer>
      <div class="modal-layer"></div>
      <div class="loading-screen"><div class="ld-inner"><div class="ld-map"></div><div class="ld-mode"></div><div class="ld-bar"><i></i></div><div class="ld-tip"></div></div></div>
      <div class="end-screen"></div>
    `;
    this.body = this.root.querySelector('.menu-body');
    this.modalLayer = this.root.querySelector('.modal-layer');
    this.root.querySelectorAll('.tab').forEach((b) =>
      b.addEventListener('click', () => {
        this.sfx();
        this.setTab(b.dataset.tab);
      }),
    );
    this.root.querySelector('.profile-chip').addEventListener('click', () => {
      this.sfx();
      this.openNameEdit();
    });
    this.root.addEventListener('mouseover', (e) => {
      const b = e.target.closest('button');
      if (b && b !== this._hover && !b.disabled) {
        this._hover = b;
        if (this.app.audio.ready) this.app.audio.uiHover();
      }
    });
    this.refreshTopbar();
  }

  refreshTopbar() {
    const d = this.profile.data;
    this.root.querySelector('.coins-val').textContent = d.coins.toLocaleString();
    const lv = levelFromXp(d.xp);
    this.root.querySelector('.lvl').textContent = lv.level;
    this.root.querySelector('.pc-name').textContent = d.name;
    this.root.querySelector('.xp-bar i').style.width = `${(lv.into / lv.needed) * 100}%`;
    const claimable = ['daily', 'weekly'].some((k) => d.challenges[k] && d.challenges[k].list.some((c) => !c.claimed && c.progress >= c.goal));
    this.root.querySelector('.tab[data-tab="challenges"] .badge').classList.toggle('on', claimable);
  }

  show() {
    this.root.classList.remove('hidden');
    this.setTab(this.tab);
  }

  hide() {
    this.root.classList.add('hidden');
    this.closeModal();
  }

  setTab(tab) {
    this.tab = tab;
    this.root.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    this.body.className = `menu-body tab-${tab}`;
    const sr = this.app.showroom;
    if (tab === 'locker') {
      sr.setMode('weapon');
      sr.setClass(this.lockerWeapon, this.profile.equippedItem(this.lockerWeapon));
    } else if (tab === 'play') {
      sr.setMode('character');
      const c = this.profile.data.selectedClass;
      sr.setClass(c, this.profile.equippedItem(c));
    } else {
      sr.setMode('none');
    }
    this[`render_${tab}`]();
  }

  // ---------------------------------------------------------------- PLAY
  render_play() {
    const sel = this.profile.data.selectedClass;
    const bans = this.profile.data.bans;
    this.body.innerHTML = `
      <section class="play-panel">
        <div class="panel-kicker">Quick Play</div>
        <button class="btn primary huge play-btn"><span>PLAY</span></button>
        <div class="play-sub">Random map &amp; mode · 10 min · bots${bans.maps.length + bans.modes.length ? ` · ${bans.maps.length + bans.modes.length} banned` : ''}</div>
        <div class="mode-list">
          ${MODE_ORDER.map((id) => `<button class="mode-row ${bans.modes.includes(id) ? 'banned' : ''}" data-mode="${id}"><b>${MODES[id].short}</b><span>${MODES[id].name}</span><em>${bans.modes.includes(id) ? 'banned' : '▶'}</em></button>`).join('')}
        </div>
        <div class="btn-row">
          <button class="btn custom-btn">Custom Game</button>
          <button class="btn ghost bans-btn">Ban Maps &amp; Modes</button>
        </div>
      </section>
      <section class="class-info">
        <div class="ci-kicker">Selected class</div>
        <div class="ci-name">${esc(WEAPONS[sel].name)}</div>
        <div class="ci-desc">${esc(WEAPONS[sel].desc)}</div>
        <div class="ci-tags"><span>${WEAPONS[sel].range} range</span><span>${WEAPONS[sel].mag} rounds</span><span>${WEAPONS[sel].auto ? 'Automatic' : 'Semi / Bolt'}</span></div>
      </section>
      <section class="class-bar">
        ${WEAPON_ORDER.map((id) => this.classCard(id, id === sel)).join('')}
      </section>`;
    this.body.querySelector('.play-btn').addEventListener('click', () => {
      this.sfx();
      this.app.quickPlay();
    });
    this.body.querySelectorAll('.mode-row').forEach((b) =>
      b.addEventListener('click', () => {
        this.sfx();
        this.app.quickPlay(b.dataset.mode);
      }),
    );
    this.body.querySelector('.custom-btn').addEventListener('click', () => {
      this.sfx();
      this.openCustom();
    });
    this.body.querySelector('.bans-btn').addEventListener('click', () => {
      this.sfx();
      this.openBans();
    });
    this.body.querySelectorAll('.class-card').forEach((c) =>
      c.addEventListener('click', () => {
        this.sfx();
        this.profile.data.selectedClass = c.dataset.class;
        this.profile.save();
        this.setTab('play');
      }),
    );
  }

  classCard(id, selected) {
    const w = WEAPONS[id];
    const b = statBars(w);
    const item = this.profile.equippedItem(id);
    const bar = (label, v) => `<div class="stat"><span>${label}</span><div class="sbar"><i style="width:${Math.round(v * 100)}%"></i></div></div>`;
    return `<button class="class-card ${selected ? 'selected' : ''}" data-class="${id}">
      <div class="cc-top">${weaponIcon(id, 'wicon big')}${item ? `<i class="cc-skin" style="background:${rarityColor(item.rarity)}"></i>` : ''}</div>
      <div class="cc-name">${esc(w.name)}</div>
      ${bar('DMG', b.damage)}${bar('RATE', b.fireRate)}${bar('RANGE', b.range)}${bar('MOBILITY', b.mobility)}
    </button>`;
  }

  // ---------------------------------------------------------------- MODALS
  openModal(html, cls = '') {
    this.modalLayer.innerHTML = `<div class="modal-backdrop"><div class="modal ${cls}"><button class="modal-x" aria-label="Close">×</button>${html}</div></div>`;
    this.modalLayer.classList.add('open');
    const back = this.modalLayer.querySelector('.modal-backdrop');
    back.addEventListener('mousedown', (e) => {
      if (e.target === back) this.closeModal();
    });
    this.modalLayer.querySelector('.modal-x').addEventListener('click', () => {
      this.sfx();
      this.closeModal();
    });
    return this.modalLayer.querySelector('.modal');
  }

  closeModal() {
    this.modalLayer.classList.remove('open');
    this.modalLayer.innerHTML = '';
    if (this.onModalClose) {
      const fn = this.onModalClose;
      this.onModalClose = null;
      fn();
    }
  }

  openCustom() {
    const c = this.custom;
    const mode = MODES[c.mode];
    if (c.bots === null) c.bots = mode.players - 1;
    const m = this.openModal(`
      <div class="modal-title">Create Custom Game</div>
      <div class="cg-grid">
        <div class="cg-section">
          <div class="cg-label">Map</div>
          <div class="map-grid">
            <button class="map-card ${c.map === 'random' ? 'sel' : ''}" data-map="random" style="--a:#39414f;--b:#1d222b"><span>Random</span></button>
            ${MAP_ORDER.map((id) => `<button class="map-card ${c.map === id ? 'sel' : ''}" data-map="${id}" style="--a:${MAPS[id].thumb[0]};--b:${MAPS[id].thumb[1]}"><span>${esc(MAPS[id].name)}</span></button>`).join('')}
          </div>
          <div class="cg-desc map-desc">${c.map === 'random' ? 'A random map.' : esc(MAPS[c.map].desc)}</div>
        </div>
        <div class="cg-section">
          <div class="cg-label">Mode</div>
          <div class="chip-row modes">${MODE_ORDER.map((id) => `<button class="chip ${c.mode === id ? 'sel' : ''}" data-mode="${id}">${MODES[id].short}</button>`).join('')}</div>
          <div class="cg-desc mode-desc">${esc(mode.name)} — ${esc(mode.desc)}</div>
          <div class="cg-label">Time limit</div>
          <div class="chip-row times">${TIME_LIMITS.map((t) => `<button class="chip ${c.time === t ? 'sel' : ''}" data-time="${t}">${t} min</button>`).join('')}</div>
          <div class="cg-label">Bots <b class="bots-val">${c.bots}</b></div>
          <input type="range" class="bots-range" min="1" max="15" value="${c.bots}" />
          <div class="cg-label">Bot difficulty</div>
          <div class="chip-row diffs">${['easy', 'normal', 'hard'].map((d) => `<button class="chip ${c.difficulty === d ? 'sel' : ''}" data-diff="${d}">${d}</button>`).join('')}</div>
          <div class="cg-label">Mutators</div>
          <div class="mutators">${Object.entries(MUTATORS).map(([k, v]) => `<label class="toggle" title="${esc(v.desc)}"><input type="checkbox" data-mut="${k}" ${c.mutators[k] ? 'checked' : ''}/><span></span>${esc(v.name)}</label>`).join('')}</div>
        </div>
      </div>
      <div class="modal-actions"><button class="btn primary big start-custom">Start Match</button></div>
    `, 'custom-modal');
    const rerender = () => {
      this.closeModal();
      this.openCustom();
    };
    m.querySelectorAll('.map-card').forEach((b) => b.addEventListener('click', () => { this.sfx(); c.map = b.dataset.map; rerender(); }));
    m.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { this.sfx(); c.mode = b.dataset.mode; c.bots = MODES[c.mode].players - 1; rerender(); }));
    m.querySelectorAll('[data-time]').forEach((b) => b.addEventListener('click', () => { this.sfx(); c.time = Number(b.dataset.time); rerender(); }));
    m.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => { this.sfx(); c.difficulty = b.dataset.diff; rerender(); }));
    const range = m.querySelector('.bots-range');
    range.addEventListener('input', () => {
      c.bots = Number(range.value);
      m.querySelector('.bots-val').textContent = c.bots;
    });
    m.querySelectorAll('[data-mut]').forEach((i) => i.addEventListener('change', () => { this.sfx(); c.mutators[i.dataset.mut] = i.checked; }));
    m.querySelector('.start-custom').addEventListener('click', () => {
      this.sfx();
      const mapId = c.map === 'random' ? MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)] : c.map;
      this.closeModal();
      this.app.startMatch({ mapId, modeId: c.mode, timeLimit: c.time, botCount: c.bots, difficulty: c.difficulty, mutators: { ...c.mutators }, custom: true });
    });
  }

  openBans() {
    const bans = this.profile.data.bans;
    const m = this.openModal(`
      <div class="modal-title">Ban Maps &amp; Modes</div>
      <p class="modal-p">Banned maps and modes are skipped by Quick Play. You can ban up to 2 of each.</p>
      <div class="cg-label">Maps</div>
      <div class="chip-row wrap">${MAP_ORDER.map((id) => `<button class="chip ban ${bans.maps.includes(id) ? 'sel' : ''}" data-ban-map="${id}">${esc(MAPS[id].name)}</button>`).join('')}</div>
      <div class="cg-label">Modes</div>
      <div class="chip-row wrap">${MODE_ORDER.map((id) => `<button class="chip ban ${bans.modes.includes(id) ? 'sel' : ''}" data-ban-mode="${id}">${esc(MODES[id].name)}</button>`).join('')}</div>
    `, 'small');
    const toggle = (list, id) => {
      const i = list.indexOf(id);
      if (i >= 0) list.splice(i, 1);
      else if (list.length < 2) list.push(id);
      else this.toast('You can only ban 2.');
      this.profile.save();
    };
    m.querySelectorAll('[data-ban-map]').forEach((b) => b.addEventListener('click', () => { this.sfx(); toggle(bans.maps, b.dataset.banMap); this.closeModal(); this.openBans(); }));
    m.querySelectorAll('[data-ban-mode]').forEach((b) => b.addEventListener('click', () => { this.sfx(); toggle(bans.modes, b.dataset.banMode); this.closeModal(); this.openBans(); }));
    this.onModalClose = () => {
      if (this.tab === 'play') this.render_play();
    };
  }

  openNameEdit() {
    const m = this.openModal(`
      <div class="modal-title">Player Name</div>
      <input class="text-input name-input" maxlength="16" value="${esc(this.profile.data.name)}" />
      <div class="modal-actions"><button class="btn primary save-name">Save</button></div>`, 'small');
    const input = m.querySelector('.name-input');
    input.focus();
    input.select();
    const save = () => {
      const v = input.value.trim().replace(/\s+/g, ' ').slice(0, 16);
      if (v) {
        this.profile.data.name = v;
        this.profile.save();
      }
      this.closeModal();
    };
    m.querySelector('.save-name').addEventListener('click', save);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') save();
    });
  }

  openSettingsModal() {
    const m = this.openModal('<div class="modal-title">Settings</div><div class="settings-host"></div>', 'settings-modal');
    this.renderSettings(m.querySelector('.settings-host'), true);
    this.root.classList.add('modal-only');
    this.root.classList.remove('hidden');
    this.onModalClose = () => {
      this.root.classList.remove('modal-only');
      if (this.app.match) this.root.classList.add('hidden');
      this.app.hud.applyCrosshairStyle();
    };
  }

  toast(text) {
    const t = h(`<div class="toast">${esc(text)}</div>`);
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('out'), 1800);
    setTimeout(() => t.remove(), 2200);
  }

  // ---------------------------------------------------------------- LOCKER
  render_locker() {
    const wid = this.lockerWeapon;
    const inv = this.profile.data.inventory.filter((it) => it.weapon === wid);
    inv.sort((a, b) => RARITIES[b.rarity].rank - RARITIES[a.rarity].rank);
    const equipped = this.profile.data.equipped[wid];
    const card = (item) => {
      const skin = item ? SKIN_BY_ID[item.skin] : SKIN_BY_ID.default;
      const rarity = item ? item.rarity : 'common';
      const q = item ? qualityById(item.quality) : null;
      const isEq = item ? equipped === item.uid : !equipped;
      return `<button class="skin-card ${isEq ? 'equipped' : ''}" data-uid="${item ? item.uid : ''}" style="--rar:${rarityColor(rarity)}">
        <div class="sk-swatch" style="background-image:url(${skinDataUrl(skin.id, item ? item.quality : 'flawless')})">${weaponIcon(wid, 'wicon sk-icon')}</div>
        <div class="sk-name">${esc(skin.name)}</div>
        <div class="sk-meta"><span class="sk-rar">${RARITIES[rarity].name}</span>${q ? `<span class="sk-q" style="color:${q.color}">${q.name}</span>` : ''}</div>
        ${isEq ? '<div class="sk-eq">EQUIPPED</div>' : ''}
      </button>`;
    };
    this.body.innerHTML = `
      <section class="locker-panel">
        <div class="panel-kicker">Locker</div>
        <div class="weapon-tabs">${WEAPON_ORDER.map((id) => `<button class="wtab ${id === wid ? 'sel' : ''}" data-w="${id}">${weaponIcon(id)}<span>${WEAPONS[id].short}</span></button>`).join('')}</div>
        <div class="locker-title">${esc(WEAPONS[wid].name)} <small>${inv.length} skin${inv.length === 1 ? '' : 's'} owned</small></div>
        <div class="skin-grid">${card(null)}${inv.map(card).join('')}</div>
        ${inv.length ? '' : '<div class="empty-note">No skins yet for this weapon. Spin the prize wheel in the <a href="#" class="go-shop">Shop</a>.</div>'}
      </section>
      <div class="drag-hint">Drag to rotate</div>`;
    this.body.querySelectorAll('.wtab').forEach((b) => b.addEventListener('click', () => {
      this.sfx();
      this.lockerWeapon = b.dataset.w;
      this.setTab('locker');
    }));
    this.body.querySelectorAll('.skin-card').forEach((b) => b.addEventListener('click', () => {
      this.sfx();
      this.profile.equip(wid, b.dataset.uid || null);
      this.setTab('locker');
    }));
    const gs = this.body.querySelector('.go-shop');
    if (gs) gs.addEventListener('click', (e) => { e.preventDefault(); this.setTab('shop'); });
  }

  // ---------------------------------------------------------------- SHOP
  render_shop() {
    const inv = this.profile.data.inventory;
    const equippedSet = new Set(Object.values(this.profile.data.equipped));
    for (const uid of [...this.tradeSel]) if (!inv.some((it) => it.uid === uid)) this.tradeSel.delete(uid);
    const selItems = inv.filter((it) => this.tradeSel.has(it.uid));
    const selRarity = selItems[0] ? selItems[0].rarity : null;
    const tradeable = inv.filter((it) => nextRarity(it.rarity) && it.rarity !== 'common');
    tradeable.sort((a, b) => RARITIES[a.rarity].rank - RARITIES[b.rarity].rank);
    this.body.innerHTML = `
      <section class="shop-panel">
        <div class="wheel-wrap">
          <div class="panel-kicker">Prize Wheel</div>
          <div class="wheel-box">
            <canvas class="wheel" width="440" height="440"></canvas>
            <div class="wheel-pointer"></div>
            <div class="wheel-hub">${coinIcon()}</div>
          </div>
          <button class="btn primary big spin-btn" ${this.profile.data.coins < WHEEL_COST || this.spinning ? 'disabled' : ''}>Spin · ${coinIcon()} ${WHEEL_COST}</button>
          <div class="odds">${WHEEL_ODDS.map((o) => `<span style="--c:${RARITIES[o.rarity].color}"><i></i>${RARITIES[o.rarity].name} ${Math.round(o.chance * 100)}%</span>`).join('')}</div>
          <div class="coin-help">Earn coins from matches and from <a href="#" class="go-ch">challenges</a> (daily ${DAILY_REWARD}, weekly ${WEEKLY_REWARD}).</div>
        </div>
        <div class="trade-wrap">
          <div class="panel-kicker">Trade Ups</div>
          <p class="trade-p">Trade in ${TRADE_UP_COUNT} skins of the same rarity for 1 skin of the next rarity. Legendary skins can't be traded.</p>
          <div class="trade-slots">${Array.from({ length: TRADE_UP_COUNT }, (_, i) => {
            const it = selItems[i];
            return it ? `<div class="slot full" style="--rar:${rarityColor(it.rarity)};background-image:url(${skinDataUrl(it.skin, it.quality)})"></div>` : '<div class="slot"></div>';
          }).join('')}</div>
          <button class="btn trade-btn" ${selItems.length === TRADE_UP_COUNT ? '' : 'disabled'}>Trade Up${selRarity ? ` → ${RARITIES[nextRarity(selRarity)].name}` : ''}</button>
          <div class="trade-grid">
            ${tradeable.length ? tradeable.map((it) => {
              const dis = selRarity && it.rarity !== selRarity;
              return `<button class="inv-item ${this.tradeSel.has(it.uid) ? 'sel' : ''} ${dis ? 'dim' : ''}" data-uid="${it.uid}" style="--rar:${rarityColor(it.rarity)}" title="${esc(itemLabel(it))}">
                <div class="ii-sw" style="background-image:url(${skinDataUrl(it.skin, it.quality)})">${weaponIcon(it.weapon, 'wicon')}</div>
                <div class="ii-name">${esc(SKIN_BY_ID[it.skin].name)}</div>
                ${equippedSet.has(it.uid) ? '<i class="ii-eq">E</i>' : ''}
              </button>`;
            }).join('') : '<div class="empty-note">Your tradeable skins will show up here.</div>'}
          </div>
        </div>
      </section>`;
    this.drawWheel(this.wheelAngle || 0);
    this.body.querySelector('.spin-btn').addEventListener('click', () => this.spin());
    this.body.querySelector('.go-ch').addEventListener('click', (e) => { e.preventDefault(); this.setTab('challenges'); });
    this.body.querySelectorAll('.inv-item').forEach((b) => b.addEventListener('click', () => {
      this.sfx();
      const uid = b.dataset.uid;
      const it = inv.find((x) => x.uid === uid);
      if (this.tradeSel.has(uid)) this.tradeSel.delete(uid);
      else if (selRarity && it.rarity !== selRarity) this.toast('All trade-up skins must share a rarity.');
      else if (this.tradeSel.size >= TRADE_UP_COUNT) this.toast(`Only ${TRADE_UP_COUNT} skins per trade.`);
      else this.tradeSel.add(uid);
      this.render_shop();
    }));
    this.body.querySelector('.trade-btn').addEventListener('click', () => {
      const res = this.profile.tradeUp([...this.tradeSel]);
      if (!res.ok) {
        this.toast(res.error);
        return;
      }
      this.tradeSel.clear();
      this.app.audio.reward(RARITIES[res.item.rarity].rank);
      this.render_shop();
      this.revealItem(res.item, 'Trade Up Result');
    });
  }

  wheelSlices() {
    if (this._slices) return this._slices;
    // 40 slices that approximate the published odds, spread around the wheel
    const counts = { uncommon: 20, rare: 15, epic: 4, legendary: 1 };
    const slices = new Array(40).fill(null);
    const place = (rarity, n) => {
      for (let i = 0; i < n; i++) {
        let idx = Math.floor((i + 0.5) * (40 / n)) % 40;
        while (slices[idx]) idx = (idx + 1) % 40;
        slices[idx] = rarity;
      }
    };
    place('legendary', counts.legendary);
    place('epic', counts.epic);
    place('rare', counts.rare);
    place('uncommon', counts.uncommon);
    this._slices = slices;
    return slices;
  }

  drawWheel(angle) {
    const c = this.body.querySelector('.wheel');
    if (!c) return;
    const ctx = c.getContext('2d');
    const slices = this.wheelSlices();
    const n = slices.length;
    const R = c.width / 2;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(R, R);
    ctx.rotate(angle);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R - 8, a0, a1);
      ctx.closePath();
      ctx.fillStyle = RARITIES[slices[i]].color;
      ctx.globalAlpha = i % 2 ? 0.86 : 1;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(10,12,16,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, R - 6, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#1c222c';
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6), 3, 0, Math.PI * 2);
      ctx.fillStyle = '#e8edf5';
      ctx.fill();
    }
    ctx.restore();
  }

  spin() {
    if (this.spinning) return;
    this.app.audio.ensure();
    const res = this.profile.spinWheel();
    if (!res.ok) {
      this.toast(res.error);
      return;
    }
    this.spinning = true;
    this.body.querySelector('.spin-btn').disabled = true;
    const slices = this.wheelSlices();
    const n = slices.length;
    const candidates = slices.map((r, i) => (r === res.item.rarity ? i : -1)).filter((i) => i >= 0);
    const idx = candidates[Math.floor(Math.random() * candidates.length)];
    // pointer is at the top; slice idx centre sits at angle (idx+0.5)/n*2PI from the top
    const start = this.wheelAngle || 0;
    const jitter = (Math.random() - 0.5) * 0.7 * ((Math.PI * 2) / n);
    let target = -((idx + 0.5) / n) * Math.PI * 2 + jitter;
    const turns = 5 + Math.floor(Math.random() * 2);
    target -= Math.PI * 2 * Math.ceil((target - start) / (Math.PI * 2));
    target -= turns * Math.PI * 2;
    target = start - Math.abs(target - start);
    const dur = 4200;
    const t0 = performance.now();
    let lastSlice = -1;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - (1 - t) ** 4;
      const a = start + (target - start) * e;
      this.wheelAngle = a;
      this.drawWheel(a);
      const sl = Math.floor((((-a / (Math.PI * 2)) % 1) + 1) % 1 * n);
      if (sl !== lastSlice) {
        lastSlice = sl;
        this.app.audio.tick();
      }
      if (t < 1 && this.tab === 'shop') requestAnimationFrame(step);
      else {
        this.wheelAngle = target % (Math.PI * 2);
        this.spinning = false;
        this.app.audio.reward(RARITIES[res.item.rarity].rank);
        if (this.tab === 'shop') this.render_shop();
        this.revealItem(res.item, 'You unboxed');
      }
    };
    requestAnimationFrame(step);
  }

  revealItem(item, title) {
    const skin = SKIN_BY_ID[item.skin];
    const q = qualityById(item.quality);
    const m = this.openModal(`
      <div class="reveal" style="--rar:${rarityColor(item.rarity)}">
        <div class="rv-title">${esc(title)}</div>
        <div class="rv-rarity">${RARITIES[item.rarity].name}</div>
        <div class="rv-swatch" style="background-image:url(${skinDataUrl(item.skin, item.quality)})">${weaponIcon(item.weapon, 'wicon rv-icon')}</div>
        <div class="rv-name">${esc(WEAPONS[item.weapon].name)} <b>${esc(skin.name)}</b></div>
        <div class="rv-q" style="color:${q.color}">${q.name}</div>
        <div class="modal-actions"><button class="btn primary equip-now">Equip</button><button class="btn ghost close-rv">Close</button></div>
      </div>`, 'small reveal-modal');
    m.querySelector('.equip-now').addEventListener('click', () => {
      this.profile.equip(item.weapon, item.uid);
      this.sfx();
      this.closeModal();
      this.toast(`Equipped ${skin.name} on ${WEAPONS[item.weapon].name}`);
    });
    m.querySelector('.close-rv').addEventListener('click', () => this.closeModal());
  }

  // ---------------------------------------------------------------- CHALLENGES
  render_challenges() {
    if (refreshChallenges(this.profile.data)) this.profile.save();
    const ch = this.profile.data.challenges;
    const list = (kind, reward) => ch[kind].list.map((c, i) => {
      const done = c.progress >= c.goal;
      return `<div class="ch-card ${c.claimed ? 'claimed' : done ? 'done' : ''}">
        <div class="ch-text">${esc(c.text)}</div>
        <div class="ch-prog"><div class="ch-bar"><i style="width:${(c.progress / c.goal) * 100}%"></i></div><span>${Math.floor(c.progress)} / ${c.goal}</span></div>
        <div class="ch-reward">${coinIcon()} ${reward}</div>
        <button class="btn ${done && !c.claimed ? 'primary' : 'ghost'} claim" data-kind="${kind}" data-i="${i}" ${done && !c.claimed ? '' : 'disabled'}>${c.claimed ? 'Claimed' : done ? 'Claim' : 'In progress'}</button>
      </div>`;
    }).join('');
    this.body.innerHTML = `
      <section class="challenges-panel">
        <div class="ch-col">
          <div class="panel-kicker">Daily Challenges <span class="timer" data-t="daily"></span></div>
          ${list('daily', DAILY_REWARD)}
        </div>
        <div class="ch-col">
          <div class="panel-kicker">Weekly Challenges <span class="timer" data-t="weekly"></span></div>
          ${list('weekly', WEEKLY_REWARD)}
        </div>
      </section>`;
    this.body.querySelectorAll('.claim').forEach((b) => b.addEventListener('click', () => {
      const got = this.profile.claimChallenge(b.dataset.kind, Number(b.dataset.i));
      if (got) {
        this.app.audio.reward(1);
        this.toast(`+${got} coins`);
      }
      this.render_challenges();
    }));
    this.updateTimers();
  }

  updateTimers() {
    const now = Date.now();
    const nextDay = (dayKey() + 1) * 86400000;
    const nextWeek = ((weekKey() + 1) * 7 - 3) * 86400000;
    const d = this.body.querySelector('[data-t="daily"]');
    const w = this.body.querySelector('[data-t="weekly"]');
    if (d) d.textContent = `resets in ${fmtDuration(nextDay - now)}`;
    if (w) w.textContent = `resets in ${fmtDuration(nextWeek - now)}`;
  }

  // ---------------------------------------------------------------- LEADERBOARD
  render_leaderboard() {
    const periodMs = { weekly: 7 * 86400000, monthly: 30 * 86400000, all: Infinity }[this.lbPeriod];
    const mine = this.lbPeriod === 'all'
      ? { kills: this.profile.data.stats.kills, wins: this.profile.data.stats.wins }
      : this.profile.periodStats(periodMs);
    const key = this.lbPeriod === 'weekly' ? weekKey() : this.lbPeriod === 'monthly' ? Math.floor(dayKey() / 30) : 1;
    const rng = mulberry32(key * 131 + (this.lbStat === 'kills' ? 7 : 13));
    const scale = { weekly: 1, monthly: 4, all: 40 }[this.lbPeriod] * (this.lbStat === 'kills' ? 1 : 0.07);
    const rows = [];
    const names = BOT_NAMES.concat(['Zypher', 'kaio', 'Meridian', 'tofu', 'Specter', 'Jolt', 'Nimbus', 'arcade', 'Ravage', 'Solace', 'Halcyon', 'Quill']);
    for (let i = 0; i < 40; i++) {
      const v = Math.floor(3200 * scale * Math.pow(rng(), 2.2) + 20 * scale * rng());
      rows.push({ name: names[i % names.length], value: v, me: false });
    }
    rows.push({ name: this.profile.data.name, value: mine[this.lbStat], me: true });
    rows.sort((a, b) => b.value - a.value);
    const myRank = rows.findIndex((r) => r.me) + 1;
    const shown = rows.slice(0, 25);
    this.body.innerHTML = `
      <section class="lb-panel">
        <div class="panel-kicker">Leaderboard</div>
        <div class="lb-controls">
          <div class="chip-row">${['kills', 'wins'].map((s) => `<button class="chip ${this.lbStat === s ? 'sel' : ''}" data-stat="${s}">${s}</button>`).join('')}</div>
          <div class="chip-row">${['weekly', 'monthly', 'all'].map((p) => `<button class="chip ${this.lbPeriod === p ? 'sel' : ''}" data-period="${p}">${p === 'all' ? 'all time' : p}</button>`).join('')}</div>
        </div>
        <table class="lb-table">
          <tr><th>#</th><th>Player</th><th>${this.lbStat}</th></tr>
          ${shown.map((r, i) => `<tr class="${r.me ? 'me' : ''} ${i < 3 ? `top${i + 1}` : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.value.toLocaleString()}</td></tr>`).join('')}
          ${myRank > 25 ? `<tr class="gap"><td colspan="3">…</td></tr><tr class="me"><td>${myRank}</td><td>${esc(this.profile.data.name)}</td><td>${mine[this.lbStat].toLocaleString()}</td></tr>` : ''}
        </table>
        <div class="lb-note">Offline build: other entries are simulated players.</div>
        ${this.statsBlock()}
      </section>`;
    this.body.querySelectorAll('[data-stat]').forEach((b) => b.addEventListener('click', () => { this.sfx(); this.lbStat = b.dataset.stat; this.render_leaderboard(); }));
    this.body.querySelectorAll('[data-period]').forEach((b) => b.addEventListener('click', () => { this.sfx(); this.lbPeriod = b.dataset.period; this.render_leaderboard(); }));
  }

  statsBlock() {
    const s = this.profile.data.stats;
    const kd = s.deaths ? (s.kills / s.deaths).toFixed(2) : s.kills.toFixed(2);
    const acc = s.shotsFired ? `${Math.round((s.shotsHit / s.shotsFired) * 100)}%` : '—';
    const hsp = s.kills ? `${Math.round((s.headshots / s.kills) * 100)}%` : '—';
    const fav = WEAPON_ORDER.slice().sort((a, b) => (s.killsByWeapon[b] || 0) - (s.killsByWeapon[a] || 0))[0];
    const cell = (l, v) => `<div class="st-cell"><b>${v}</b><span>${l}</span></div>`;
    return `<div class="panel-kicker small">Career</div><div class="stats-grid">
      ${cell('Kills', s.kills)}${cell('Deaths', s.deaths)}${cell('K/D', kd)}${cell('Wins', s.wins)}
      ${cell('Matches', s.matches)}${cell('Accuracy', acc)}${cell('Headshot %', hsp)}${cell('Best Streak', s.bestStreak)}
      ${cell('Favourite', s.kills ? WEAPONS[fav].short : '—')}${cell('Play Time', `${Math.floor(s.playtime / 60)}m`)}
    </div>`;
  }

  // ---------------------------------------------------------------- SETTINGS
  render_settings() {
    this.body.innerHTML = '<section class="settings-panel"><div class="panel-kicker">Settings</div><div class="settings-host"></div></section>';
    this.renderSettings(this.body.querySelector('.settings-host'), false);
  }

  renderSettings(host, inModal) {
    const s = this.profile.settings;
    const slider = (key, label, min, max, step, fmt = (v) => v) => `
      <div class="set-row"><label>${label}</label><input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"/><output>${fmt(s[key])}</output></div>`;
    const toggle = (key, label) => `<div class="set-row"><label>${label}</label><label class="toggle"><input type="checkbox" data-key="${key}" ${s[key] ? 'checked' : ''}/><span></span></label></div>`;
    const colors = ['#ffffff', '#00ff66', '#00e5ff', '#ffe600', '#ff3b3b', '#ff4fd8'];
    host.innerHTML = `
      <div class="set-cols">
        <div class="set-group">
          <h4>Mouse</h4>
          ${slider('sensitivity', 'Sensitivity', 0.1, 5, 0.05, (v) => Number(v).toFixed(2))}
          ${slider('adsSensitivity', 'ADS multiplier', 0.1, 2, 0.05, (v) => Number(v).toFixed(2))}
          ${slider('scopeSensitivity', 'Scope multiplier', 0.1, 2, 0.05, (v) => Number(v).toFixed(2))}
          ${toggle('invertY', 'Invert Y')}
          <h4>Video</h4>
          ${slider('fov', 'Field of view', 70, 120, 1)}
          <div class="set-row"><label>Graphics</label><div class="chip-row">${['low', 'medium', 'high'].map((q) => `<button class="chip ${s.graphics === q ? 'sel' : ''}" data-gfx="${q}">${q}</button>`).join('')}</div></div>
          ${slider('resolutionScale', 'Resolution scale', 0.5, 1.5, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${toggle('viewBob', 'View bobbing')}
          ${toggle('showFps', 'Show FPS')}
        </div>
        <div class="set-group">
          <h4>Crosshair</h4>
          ${toggle('staticCrosshair', 'Static crosshair')}
          <div class="set-row"><label>Color</label><div class="swatches">${colors.map((c) => `<button class="sw ${s.crosshairColor === c ? 'sel' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}</div></div>
          ${slider('crosshairSize', 'Size', 0.5, 2, 0.05, (v) => Number(v).toFixed(2))}
          <div class="ch-preview" style="--ch-color:${s.crosshairColor};--ch-size:${s.crosshairSize}"><div class="crosshair demo" style="--gap:6px"><i class="ch-t"></i><i class="ch-b"></i><i class="ch-l"></i><i class="ch-r"></i><i class="ch-dot"></i></div></div>
          <h4>Audio</h4>
          ${slider('masterVolume', 'Master', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`)}
          ${slider('sfxVolume', 'Effects', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`)}
          ${slider('weatherVolume', 'Weather', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`)}
          ${toggle('hitmarkerSound', 'Hitmarker sound')}
        </div>
        <div class="set-group">
          <h4>Keybinds <button class="btn tiny ghost reset-binds">Reset</button></h4>
          <div class="binds">${Object.keys(DEFAULT_KEYBINDS).map((act) => `<div class="set-row"><label>${KEYBIND_LABELS[act]}</label><button class="bind" data-act="${act}">${(s.keybinds[act] || []).map(codeLabel).join(' / ') || '—'}</button></div>`).join('')}</div>
          ${inModal ? '' : '<h4>Profile</h4><div class="set-row"><button class="btn tiny ghost reset-settings">Reset settings</button><button class="btn tiny danger reset-profile">Reset all progress</button></div>'}
        </div>
      </div>`;
    host.querySelectorAll('input[type=range]').forEach((inp) => inp.addEventListener('input', () => {
      const key = inp.dataset.key;
      s[key] = Number(inp.value);
      const out = inp.parentElement.querySelector('output');
      const fmt = { sensitivity: 2, adsSensitivity: 2, scopeSensitivity: 2, crosshairSize: 2 }[key];
      if (key === 'resolutionScale') out.textContent = `${Math.round(s[key] * 100)}%`;
      else if (key.endsWith('Volume')) out.textContent = `${Math.round(s[key] * 100)}%`;
      else out.textContent = fmt ? s[key].toFixed(fmt) : s[key];
      this.applySettingsLive();
    }));
    host.querySelectorAll('input[type=checkbox][data-key]').forEach((inp) => inp.addEventListener('change', () => {
      s[inp.dataset.key] = inp.checked;
      this.sfx();
      this.applySettingsLive();
    }));
    host.querySelectorAll('[data-gfx]').forEach((b) => b.addEventListener('click', () => {
      s.graphics = b.dataset.gfx;
      this.sfx();
      this.applySettingsLive();
      this.renderSettings(host, inModal);
      if (this.app.match) this.toast('Shadow and light quality apply from the next match.');
    }));
    host.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => {
      s.crosshairColor = b.dataset.color;
      this.sfx();
      this.applySettingsLive();
      this.renderSettings(host, inModal);
    }));
    host.querySelectorAll('.bind').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      b.textContent = 'Press a key…';
      b.classList.add('listening');
      setTimeout(() => this.app.input.capture((code) => {
        if (code !== 'Escape') s.keybinds[b.dataset.act] = [code];
        this.profile.save();
        this.renderSettings(host, inModal);
      }), 0);
    }));
    host.querySelector('.reset-binds').addEventListener('click', () => {
      s.keybinds = structuredClone(DEFAULT_KEYBINDS);
      this.profile.save();
      this.renderSettings(host, inModal);
    });
    const rs = host.querySelector('.reset-settings');
    if (rs) rs.addEventListener('click', () => {
      this.profile.data.settings = structuredClone(DEFAULT_SETTINGS);
      this.profile.save();
      this.applySettingsLive();
      this.renderSettings(host, inModal);
    });
    const rp = host.querySelector('.reset-profile');
    if (rp) rp.addEventListener('click', () => {
      if (!confirm('Reset all coins, skins, stats and settings?')) return;
      this.profile.reset();
      this.applySettingsLive();
      this.setTab('settings');
    });
  }

  applySettingsLive() {
    this.profile.save();
    this.app.applySettings();
    const pv = this.root.querySelector('.ch-preview');
    if (pv) {
      pv.style.setProperty('--ch-color', this.profile.settings.crosshairColor);
      pv.style.setProperty('--ch-size', this.profile.settings.crosshairSize);
    }
  }

  // ---------------------------------------------------------------- LOADING / END
  showLoading(mapId, modeId) {
    const ls = this.root.querySelector('.loading-screen');
    const tips = [
      'Slide with Shift, then jump out of the slide to keep your speed.',
      'Headshots are worth an extra 50 points.',
      'Shotgun: shoot at your feet mid-air to launch yourself higher.',
      'Health regenerates after a few seconds without taking damage.',
      'Strafe in the air while turning your mouse to carry momentum.',
      'The Sniper’s scope is nearly useless up close. Keep your distance.',
      'Spawns avoid enemy sightlines when possible.',
    ];
    ls.style.setProperty('--a', MAPS[mapId].thumb[0]);
    ls.style.setProperty('--b', MAPS[mapId].thumb[1]);
    ls.querySelector('.ld-map').textContent = MAPS[mapId].name;
    ls.querySelector('.ld-mode').textContent = MODES[modeId].name;
    ls.querySelector('.ld-tip').textContent = tips[Math.floor(Math.random() * tips.length)];
    ls.classList.add('visible');
  }

  hideLoading() {
    this.root.querySelector('.loading-screen').classList.remove('visible');
  }

  showEnd(match, data) {
    const es = this.root.querySelector('.end-screen');
    const { summary, rewards, result } = data;
    const title = summary.draw ? 'DRAW' : summary.won ? 'VICTORY' : 'DEFEAT';
    const cls = summary.draw ? 'draw' : summary.won ? 'win' : 'lose';
    const kd = summary.deaths ? (summary.kills / summary.deaths).toFixed(2) : summary.kills.toFixed(2);
    const acc = summary.shotsFired ? `${Math.round((summary.shotsHit / summary.shotsFired) * 100)}%` : '—';
    const lv = levelFromXp(this.profile.data.xp);
    let sub = `${match.modeDef.name} · ${match.map.meta.name}`;
    if (match.modeDef.teams) sub += ` · ${Math.floor(match.mode.teamScores[match.player.team])} – ${Math.floor(match.mode.teamScores[1 - match.player.team])}`;
    else if (result.winner) sub += ` · Winner: ${result.winner.name}`;
    const ch = this.profile.data.challenges;
    const chList = [...ch.daily.list.map((c) => ({ ...c, kind: 'Daily' })), ...ch.weekly.list.map((c) => ({ ...c, kind: 'Weekly' }))];
    es.innerHTML = `
      <div class="end-inner">
        <div class="end-title ${cls}">${title}</div>
        <div class="end-sub">${esc(sub)}</div>
        <div class="end-grid">
          <div class="end-card">
            <div class="panel-kicker small">Your match</div>
            <div class="stats-grid">
              <div class="st-cell"><b>${summary.score}</b><span>Score</span></div>
              <div class="st-cell"><b>${summary.kills}</b><span>Kills</span></div>
              <div class="st-cell"><b>${summary.deaths}</b><span>Deaths</span></div>
              <div class="st-cell"><b>${kd}</b><span>K/D</span></div>
              <div class="st-cell"><b>${summary.headshots}</b><span>Headshots</span></div>
              <div class="st-cell"><b>${acc}</b><span>Accuracy</span></div>
            </div>
            <div class="rewards">
              <div class="rw"><b>+${rewards.xp}</b> XP</div>
              <div class="rw">${coinIcon()} <b>+${rewards.coins}</b></div>
              <div class="rw lvl-line">Level ${lv.level}<div class="xp-bar"><i style="width:${(lv.into / lv.needed) * 100}%"></i></div></div>
            </div>
          </div>
          <div class="end-card">
            <div class="panel-kicker small">Challenges</div>
            ${chList.map((c) => `<div class="end-ch ${c.progress >= c.goal ? 'done' : ''}"><span class="k">${c.kind}</span><span class="t">${esc(c.text)}</span><span class="p">${Math.floor(c.progress)}/${c.goal}</span></div>`).join('')}
          </div>
        </div>
        <div class="end-actions">
          <button class="btn primary big again">Play Again</button>
          <button class="btn big ghost to-menu">Main Menu</button>
        </div>
      </div>`;
    es.classList.add('visible');
    this.root.classList.remove('hidden');
    this.root.classList.add('end-only');
    es.querySelector('.again').addEventListener('click', () => {
      this.sfx();
      this.hideEnd();
      this.app.playAgain();
    });
    es.querySelector('.to-menu').addEventListener('click', () => {
      this.sfx();
      this.hideEnd();
      this.app.leaveMatch();
    });
  }

  hideEnd() {
    const es = this.root.querySelector('.end-screen');
    es.classList.remove('visible');
    this.root.classList.remove('end-only');
  }
}
