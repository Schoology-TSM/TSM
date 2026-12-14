// Skin rarities, qualities and prize wheel odds from the Deadshot.io wiki:
// 5 rarities (Common only on default weapons), 5 qualities, a 500 coin prize
// wheel (Uncommon 50%, Rare 37%, Epic 10%, Legendary 3%) and 6-for-1 trade-ups.

import { WEAPON_ORDER } from './weapons.js';

export const RARITIES = {
  common: { id: 'common', name: 'Common', color: '#b7bcc4', rank: 0 },
  uncommon: { id: 'uncommon', name: 'Uncommon', color: '#5ec46a', rank: 1 },
  rare: { id: 'rare', name: 'Rare', color: '#3f8cff', rank: 2 },
  epic: { id: 'epic', name: 'Epic', color: '#b05bff', rank: 3 },
  legendary: { id: 'legendary', name: 'Legendary', color: '#ffb52e', rank: 4 },
};

export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const WHEEL_COST = 500;
export const TRADE_UP_COUNT = 6;

export const WHEEL_ODDS = [
  { rarity: 'uncommon', chance: 0.5 },
  { rarity: 'rare', chance: 0.37 },
  { rarity: 'epic', chance: 0.1 },
  { rarity: 'legendary', chance: 0.03 },
];

// wear: how much of the scratch overlay is drawn (0 = pristine).
export const QUALITIES = [
  { id: 'flawless', name: 'Flawless', color: '#7dffcf', wear: 0, chance: 0.06 },
  { id: 'clean', name: 'Clean', color: '#9be27a', wear: 0.18, chance: 0.2 },
  { id: 'scuffed', name: 'Scuffed', color: '#e6d36a', wear: 0.38, chance: 0.34 },
  { id: 'worn', name: 'Worn', color: '#e89a55', wear: 0.6, chance: 0.25 },
  { id: 'rugged', name: 'Rugged', color: '#e0605a', wear: 0.85, chance: 0.15 },
];

// pattern names map to generators in src/engine/skintex.js
export const SKINS = [
  { id: 'default', name: 'Factory Issue', rarity: 'common', pattern: 'solid', colors: ['#3a3d42', '#2a2c30'] },

  { id: 'woodland', name: 'Woodland', rarity: 'uncommon', pattern: 'camo', colors: ['#4b5a32', '#6f7b45', '#2f3a22', '#8a7a52'] },
  { id: 'desert', name: 'Dune', rarity: 'uncommon', pattern: 'camo', colors: ['#c8a86b', '#a78550', '#e0c992', '#7d6440'] },
  { id: 'urban', name: 'Urban', rarity: 'uncommon', pattern: 'camo', colors: ['#8e9399', '#5f646b', '#c3c7cc', '#3d4146'] },
  { id: 'olive', name: 'Olive Drab', rarity: 'uncommon', pattern: 'solid', colors: ['#5b6138', '#474c2b'] },
  { id: 'rust', name: 'Oxidized', rarity: 'uncommon', pattern: 'noise', colors: ['#8a4b2a', '#b5673a', '#5a2f1c'] },
  { id: 'skyline', name: 'Skyline', rarity: 'uncommon', pattern: 'stripes', colors: ['#6ea8d8', '#e9f1f8'] },

  { id: 'digital', name: 'Digital Blue', rarity: 'rare', pattern: 'digital', colors: ['#1f4f8f', '#3f7fd0', '#0f2c55', '#8cc0ff'] },
  { id: 'arctic', name: 'Arctic', rarity: 'rare', pattern: 'digital', colors: ['#e8eef4', '#b8c6d6', '#8a9bb0', '#ffffff'] },
  { id: 'tiger', name: 'Tiger', rarity: 'rare', pattern: 'tiger', colors: ['#f08a1c', '#1b1b1b'] },
  { id: 'carbon', name: 'Carbon Fiber', rarity: 'rare', pattern: 'carbon', colors: ['#1c1d20', '#34363b'] },
  { id: 'hazard', name: 'Hazard', rarity: 'rare', pattern: 'stripes', colors: ['#ffcc1a', '#1c1c1c'] },
  { id: 'cherry', name: 'Cherry Bomb', rarity: 'rare', pattern: 'gradient', colors: ['#ff3b5c', '#6a0f24'] },

  { id: 'neongrid', name: 'Neon Grid', rarity: 'epic', pattern: 'grid', colors: ['#12081f', '#ff3fd0', '#3ff2ff'] },
  { id: 'crimsonhex', name: 'Crimson Hex', rarity: 'epic', pattern: 'hex', colors: ['#2a0a0e', '#e0243c'] },
  { id: 'toxic', name: 'Toxic', rarity: 'epic', pattern: 'drip', colors: ['#1a1f14', '#8dff2e'] },
  { id: 'sunset', name: 'Sunset', rarity: 'epic', pattern: 'gradient', colors: ['#ff7a18', '#af002d', '#319197'] },
  { id: 'wave', name: 'Tidal', rarity: 'epic', pattern: 'waves', colors: ['#0b3d6b', '#1d8fd1', '#bfe9ff'] },

  { id: 'gilded', name: 'Gilded', rarity: 'legendary', pattern: 'gold', colors: ['#ffd76a', '#b8860b', '#fff4c2'] },
  { id: 'galaxy', name: 'Galaxy', rarity: 'legendary', pattern: 'galaxy', colors: ['#0b0620', '#5a2ea6', '#e84fd8', '#ffffff'] },
  { id: 'inferno', name: 'Inferno', rarity: 'legendary', pattern: 'fire', colors: ['#1a0500', '#ff4d00', '#ffd000'] },
  { id: 'frostbite', name: 'Frostbite', rarity: 'legendary', pattern: 'ice', colors: ['#dff6ff', '#6fc8ff', '#1f5f9f'] },
  { id: 'dragon', name: 'Dragon Scale', rarity: 'legendary', pattern: 'scales', colors: ['#0f3d2a', '#2fbf71', '#d4ff6a'] },
];

export const SKIN_BY_ID = Object.fromEntries(SKINS.map((s) => [s.id, s]));

export function skinsOfRarity(rarity) {
  return SKINS.filter((s) => s.rarity === rarity);
}

// Pick from a list of { chance } entries using r in [0, 1).
export function pickWeighted(list, r) {
  let acc = 0;
  for (const entry of list) {
    acc += entry.chance;
    if (r < acc) return entry;
  }
  return list[list.length - 1];
}

let uidCounter = 0;
export function makeUid() {
  uidCounter += 1;
  return `${Date.now().toString(36)}${uidCounter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function rollItem(rng = Math.random, forcedRarity = null) {
  const rarity = forcedRarity || pickWeighted(WHEEL_ODDS, rng()).rarity;
  const pool = skinsOfRarity(rarity);
  const skin = pool[Math.floor(rng() * pool.length)];
  const weapon = WEAPON_ORDER[Math.floor(rng() * WEAPON_ORDER.length)];
  const quality = pickWeighted(QUALITIES, rng()).id;
  return { uid: makeUid(), weapon, skin: skin.id, quality, rarity };
}

export function nextRarity(rarity) {
  const i = RARITY_ORDER.indexOf(rarity);
  if (i < 0 || i >= RARITY_ORDER.length - 1) return null;
  return RARITY_ORDER[i + 1];
}

// Returns { ok, item?, error? }. Items must all share one tradeable rarity.
export function tradeUp(items, rng = Math.random) {
  if (items.length !== TRADE_UP_COUNT) return { ok: false, error: `Select exactly ${TRADE_UP_COUNT} skins.` };
  const rarity = items[0].rarity;
  if (!items.every((it) => it.rarity === rarity)) return { ok: false, error: 'All skins must share the same rarity.' };
  if (rarity === 'common') return { ok: false, error: 'Default skins cannot be traded.' };
  const target = nextRarity(rarity);
  if (!target) return { ok: false, error: 'Legendary skins cannot be traded up.' };
  const item = rollItem(rng, target);
  // keep the weapon from one of the inputs so trade-ups feel related
  item.weapon = items[Math.floor(rng() * items.length)].weapon;
  return { ok: true, item };
}

export function qualityById(id) {
  return QUALITIES.find((q) => q.id === id) || QUALITIES[0];
}
