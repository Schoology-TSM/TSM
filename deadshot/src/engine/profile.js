// Local player profile, persisted to localStorage.

import { refreshChallenges, DAILY_REWARD, WEEKLY_REWARD, applyChallengeProgress } from '../config/challenges.js';
import { WEAPON_ORDER } from '../config/weapons.js';
import { WHEEL_COST, rollItem, tradeUp, RARITIES } from '../config/skins.js';

const KEY = 'deadshot-remake-profile-v1';

export const DEFAULT_KEYBINDS = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['Space'],
  slide: ['ShiftLeft', 'ShiftRight'],
  fire: ['Mouse0'],
  ads: ['Mouse2', 'KeyL'],
  reload: ['KeyR'],
  inspect: ['KeyF'],
  scoreboard: ['Tab'],
  chat: ['Enter'],
  pause: ['Backquote'],
};

export const KEYBIND_LABELS = {
  forward: 'Move Forward',
  back: 'Move Back',
  left: 'Move Left',
  right: 'Move Right',
  jump: 'Jump',
  slide: 'Slide / Crouch',
  fire: 'Shoot',
  ads: 'Aim Down Sights',
  reload: 'Reload',
  inspect: 'Inspect Weapon',
  scoreboard: 'Leaderboard',
  chat: 'Chat',
  pause: 'Pause',
};

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,
  adsSensitivity: 0.8,
  scopeSensitivity: 0.6,
  invertY: false,
  fov: 90,
  staticCrosshair: false,
  crosshairColor: '#ffffff',
  crosshairSize: 1,
  showFps: false,
  graphics: 'high',
  resolutionScale: 1,
  masterVolume: 0.7,
  sfxVolume: 1,
  weatherVolume: 0.6,
  viewBob: true,
  hitmarkerSound: true,
  keybinds: DEFAULT_KEYBINDS,
};

function defaultProfile() {
  return {
    version: 1,
    name: `Player${Math.floor(1000 + Math.random() * 9000)}`,
    coins: 1000,
    xp: 0,
    selectedClass: 'ar',
    inventory: [],
    equipped: Object.fromEntries(WEAPON_ORDER.map((w) => [w, null])),
    stats: {
      kills: 0, deaths: 0, headshots: 0, wins: 0, losses: 0, matches: 0,
      shotsFired: 0, shotsHit: 0, score: 0, playtime: 0, bestStreak: 0,
      killsByWeapon: Object.fromEntries(WEAPON_ORDER.map((w) => [w, 0])),
      history: [],
    },
    challenges: { daily: null, weekly: null },
    bans: { maps: [], modes: [] },
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

function merge(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (!(k in saved)) continue;
    const b = base[k];
    const s = saved[k];
    if (b && typeof b === 'object' && !Array.isArray(b) && s && typeof s === 'object' && !Array.isArray(s)) {
      base[k] = merge(b, s);
    } else if (typeof s === typeof b || b === null) {
      base[k] = s;
    }
  }
  return base;
}

export class Profile {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = defaultProfile();
    this.listeners = new Set();
    this.load();
  }

  load() {
    try {
      const raw = this.storage && this.storage.getItem(KEY);
      if (raw) this.data = merge(defaultProfile(), JSON.parse(raw));
    } catch {
      this.data = defaultProfile();
    }
    if (refreshChallenges(this.data)) this.save();
  }

  save() {
    try {
      if (this.storage) this.storage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // storage can be unavailable (private mode); the session still works
    }
    for (const fn of this.listeners) fn(this.data);
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  reset() {
    this.data = defaultProfile();
    refreshChallenges(this.data);
    this.save();
  }

  get settings() {
    return this.data.settings;
  }

  level() {
    return levelFromXp(this.data.xp);
  }

  equippedItem(weaponId) {
    const uid = this.data.equipped[weaponId];
    if (!uid) return null;
    return this.data.inventory.find((it) => it.uid === uid) || null;
  }

  equip(weaponId, uid) {
    this.data.equipped[weaponId] = uid;
    this.save();
  }

  spinWheel(rng = Math.random) {
    if (this.data.coins < WHEEL_COST) return { ok: false, error: 'Not enough coins.' };
    this.data.coins -= WHEEL_COST;
    const item = rollItem(rng);
    this.data.inventory.push(item);
    this.save();
    return { ok: true, item };
  }

  tradeUp(uids, rng = Math.random) {
    const items = uids.map((u) => this.data.inventory.find((it) => it.uid === u)).filter(Boolean);
    const res = tradeUp(items, rng);
    if (!res.ok) return res;
    const used = new Set(uids);
    this.data.inventory = this.data.inventory.filter((it) => !used.has(it.uid));
    for (const w of WEAPON_ORDER) {
      if (used.has(this.data.equipped[w])) this.data.equipped[w] = null;
    }
    this.data.inventory.push(res.item);
    this.save();
    return res;
  }

  claimChallenge(kind, index) {
    const set = this.data.challenges[kind];
    const c = set && set.list[index];
    if (!c || c.claimed || c.progress < c.goal) return 0;
    c.claimed = true;
    const reward = kind === 'weekly' ? WEEKLY_REWARD : DAILY_REWARD;
    this.data.coins += reward;
    this.save();
    return reward;
  }

  // Called at the end of every match with the local player's results.
  recordMatch(result) {
    const s = this.data.stats;
    s.kills += result.kills;
    s.deaths += result.deaths;
    s.headshots += result.headshots;
    s.matches += 1;
    if (result.won) s.wins += 1;
    else s.losses += 1;
    s.shotsFired += result.shotsFired;
    s.shotsHit += result.shotsHit;
    s.score += result.score;
    s.playtime += result.duration;
    s.bestStreak = Math.max(s.bestStreak, result.bestStreak);
    for (const [w, n] of Object.entries(result.killsByWeapon)) s.killsByWeapon[w] = (s.killsByWeapon[w] || 0) + n;
    s.history.push({ t: Date.now(), kills: result.kills, wins: result.won ? 1 : 0 });
    if (s.history.length > 400) s.history.splice(0, s.history.length - 400);

    const xp = Math.round(result.score / 5 + (result.won ? 250 : 100));
    const coins = result.won ? 50 : 20;
    this.data.xp += xp;
    this.data.coins += coins;

    refreshChallenges(this.data);
    const delta = {
      kills: result.kills,
      headshots: result.headshots,
      wins: result.won ? 1 : 0,
      matches: 1,
      slideKills: result.slideKills,
      captures: result.captures,
      confirms: result.confirms,
      hardpointTime: Math.floor(result.hardpointTime),
      score: result.score,
    };
    for (const [w, n] of Object.entries(result.killsByWeapon)) delta[`kills_${w}`] = n;
    applyChallengeProgress(this.data, delta);
    this.save();
    return { xp, coins };
  }

  periodStats(periodMs) {
    const since = Date.now() - periodMs;
    let kills = 0;
    let wins = 0;
    for (const h of this.data.stats.history) {
      if (h.t >= since) {
        kills += h.kills;
        wins += h.wins;
      }
    }
    return { kills, wins };
  }
}

export function xpForLevel(level) {
  return 400 + 150 * (level - 1);
}

export function levelFromXp(xp) {
  let level = 1;
  let remaining = xp;
  while (remaining >= xpForLevel(level)) {
    remaining -= xpForLevel(level);
    level += 1;
  }
  return { level, into: remaining, needed: xpForLevel(level) };
}

export function rarityColor(rarity) {
  return (RARITIES[rarity] || RARITIES.common).color;
}
