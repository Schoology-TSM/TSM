// Weapon classes. Magazine sizes, pellet counts and sniper damage come from the
// Deadshot.io wiki; the rest is tuned to match the feel of each class.
// Angles are radians, distances metres, times seconds.

export const PLAYER_HEALTH = 100;

export const WEAPONS = {
  ar: {
    id: 'ar',
    name: 'Assault Rifle',
    short: 'AR',
    desc: 'The most versatile class. Good damage with a moderate rate of fire.',
    range: 'Medium',
    damage: 25,
    headMult: 1.6,
    legMult: 0.8,
    pellets: 1,
    rpm: 600,
    auto: true,
    mag: 30,
    reload: 1.9,
    spread: { hip: 0.03, ads: 0.003, move: 0.025, air: 0.07, crouch: 0.7, bloom: 0.006, bloomMax: 0.04 },
    recoil: { pitch: 0.011, yaw: 0.005, kick: 0.035 },
    falloff: { start: 30, end: 70, min: 0.7 },
    scope: 'reddot',
    adsZoom: 1.3,
    adsTime: 0.16,
    moveSpeed: 1.0,
    adsMoveMult: 0.75,
    tracer: 0xffe9a8,
  },
  smg: {
    id: 'smg',
    name: 'SMG',
    short: 'SMG',
    desc: 'Close range bullet hose. High fire rate, low damage per bullet and a noticeable damage dropoff. The scope stretches it to mid range.',
    range: 'Close',
    damage: 18,
    headMult: 1.5,
    legMult: 0.8,
    pellets: 1,
    rpm: 900,
    auto: true,
    mag: 40,
    reload: 1.7,
    spread: { hip: 0.04, ads: 0.008, move: 0.015, air: 0.05, crouch: 0.75, bloom: 0.005, bloomMax: 0.05 },
    recoil: { pitch: 0.008, yaw: 0.007, kick: 0.025 },
    falloff: { start: 12, end: 35, min: 0.55 },
    scope: 'holo',
    adsZoom: 1.25,
    adsTime: 0.13,
    moveSpeed: 1.06,
    adsMoveMult: 0.8,
    tracer: 0xfff2c4,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    short: 'SG',
    desc: 'Double barrel, two shells, 13 pellets per shot. Damage depends heavily on distance. Shoot at your feet mid-air to shotgun jump.',
    range: 'Close',
    damage: 11,
    headMult: 1.4,
    legMult: 0.85,
    pellets: 13,
    rpm: 240,
    auto: false,
    mag: 2,
    reload: 1.8,
    spread: { hip: 0.085, ads: 0.06, move: 0.01, air: 0.02, crouch: 0.9, bloom: 0, bloomMax: 0 },
    recoil: { pitch: 0.06, yaw: 0.015, kick: 0.12 },
    falloff: { start: 6, end: 26, min: 0.2 },
    scope: 'iron',
    adsZoom: 1.12,
    adsTime: 0.14,
    moveSpeed: 1.04,
    adsMoveMult: 0.85,
    jumpBoost: 7.5,
    tracer: 0xffd27a,
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper',
    short: 'SR',
    desc: 'Bolt-action long range rifle. 3 rounds of 100 damage, instant kill on headshots. The high magnification scope is nearly useless up close.',
    range: 'Long',
    damage: 100,
    headMult: 2,
    legMult: 0.75,
    pellets: 1,
    rpm: 50,
    auto: false,
    mag: 3,
    reload: 2.6,
    spread: { hip: 0.11, ads: 0, move: 0.06, air: 0.12, crouch: 0.8, bloom: 0, bloomMax: 0 },
    recoil: { pitch: 0.05, yaw: 0.01, kick: 0.16 },
    falloff: null,
    scope: 'sniper',
    adsZoom: 4.5,
    adsTime: 0.24,
    moveSpeed: 0.93,
    adsMoveMult: 0.45,
    tracer: 0xffffff,
  },
  semisniper: {
    id: 'semisniper',
    name: 'Semi-Auto Sniper',
    short: 'SAS',
    desc: 'Added in the September 2026 patch. Lower damage than the bolt-action but fires as fast as you can click. Headshots still kill.',
    range: 'Long',
    damage: 60,
    headMult: 2,
    legMult: 0.8,
    pellets: 1,
    rpm: 220,
    auto: false,
    mag: 8,
    reload: 2.3,
    spread: { hip: 0.08, ads: 0.0015, move: 0.04, air: 0.1, crouch: 0.8, bloom: 0.004, bloomMax: 0.02 },
    recoil: { pitch: 0.03, yaw: 0.01, kick: 0.08 },
    falloff: { start: 60, end: 120, min: 0.85 },
    scope: 'sniper',
    adsZoom: 3,
    adsTime: 0.2,
    moveSpeed: 0.96,
    adsMoveMult: 0.55,
    tracer: 0xffffff,
  },
};

export const WEAPON_ORDER = ['ar', 'smg', 'shotgun', 'sniper', 'semisniper'];

export function fireInterval(weapon) {
  return 60 / weapon.rpm;
}

// Linear falloff between start and end, clamped to the minimum multiplier.
export function falloffMult(weapon, dist) {
  const f = weapon.falloff;
  if (!f || dist <= f.start) return 1;
  if (dist >= f.end) return f.min;
  const t = (dist - f.start) / (f.end - f.start);
  return 1 + (f.min - 1) * t;
}

export function zoneMult(weapon, zone) {
  if (zone === 'head') return weapon.headMult;
  if (zone === 'legs') return weapon.legMult;
  return 1;
}

export function damageFor(weapon, dist, zone) {
  return weapon.damage * falloffMult(weapon, dist) * zoneMult(weapon, zone);
}

// Normalised 0-1 values for the class select stat bars.
export function statBars(weapon) {
  const perShot = weapon.damage * weapon.pellets;
  return {
    damage: Math.min(1, perShot / 140),
    fireRate: Math.min(1, weapon.rpm / 900),
    range: weapon.falloff ? Math.min(1, weapon.falloff.end / 120) : 1,
    mobility: Math.min(1, (weapon.moveSpeed - 0.85) / 0.25),
    magazine: Math.min(1, weapon.mag / 40),
  };
}
