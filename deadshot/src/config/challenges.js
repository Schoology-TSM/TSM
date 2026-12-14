// Daily challenges pay 100 coins and weekly challenges pay 250 (Deadshot.io wiki).

export const DAILY_REWARD = 100;
export const WEEKLY_REWARD = 250;

// stat: key in the per-match stat delta that advances the challenge.
const TEMPLATES = [
  { id: 'kills', stat: 'kills', text: (n) => `Get ${n} kills`, daily: 20, weekly: 120 },
  { id: 'headshots', stat: 'headshots', text: (n) => `Get ${n} headshot kills`, daily: 6, weekly: 40 },
  { id: 'wins', stat: 'wins', text: (n) => `Win ${n} match${n > 1 ? 'es' : ''}`, daily: 1, weekly: 6 },
  { id: 'matches', stat: 'matches', text: (n) => `Play ${n} matches`, daily: 3, weekly: 15 },
  { id: 'ar', stat: 'kills_ar', text: (n) => `Get ${n} kills with the Assault Rifle`, daily: 10, weekly: 60 },
  { id: 'smg', stat: 'kills_smg', text: (n) => `Get ${n} kills with the SMG`, daily: 10, weekly: 60 },
  { id: 'shotgun', stat: 'kills_shotgun', text: (n) => `Get ${n} kills with the Shotgun`, daily: 8, weekly: 50 },
  { id: 'sniper', stat: 'kills_sniper', text: (n) => `Get ${n} kills with the Sniper`, daily: 6, weekly: 40 },
  { id: 'semisniper', stat: 'kills_semisniper', text: (n) => `Get ${n} kills with the Semi-Auto Sniper`, daily: 8, weekly: 50 },
  { id: 'slide', stat: 'slideKills', text: (n) => `Get ${n} kills while sliding or airborne`, daily: 3, weekly: 20 },
  { id: 'captures', stat: 'captures', text: (n) => `Capture ${n} Domination points`, daily: 3, weekly: 20 },
  { id: 'tags', stat: 'confirms', text: (n) => `Confirm ${n} kills in Kill Confirmed`, daily: 8, weekly: 50 },
  { id: 'hardpoint', stat: 'hardpointTime', text: (n) => `Spend ${n} seconds on the Hardpoint`, daily: 60, weekly: 400 },
  { id: 'score', stat: 'score', text: (n) => `Earn ${n} score`, daily: 3000, weekly: 20000 },
];

// Deterministic PRNG so every day/week gets a stable challenge set.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dayKey(date = new Date()) {
  return Math.floor(date.getTime() / 86400000);
}

export function weekKey(date = new Date()) {
  // weeks start on Monday (1970-01-01 was a Thursday)
  return Math.floor((dayKey(date) + 3) / 7);
}

function pick(seed, count, kind) {
  const rng = mulberry32(seed * 7919 + (kind === 'weekly' ? 17 : 3));
  const pool = TEMPLATES.slice();
  const out = [];
  while (out.length < count && pool.length) {
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const goal = t[kind];
    out.push({ id: t.id, stat: t.stat, text: t.text(goal), goal, progress: 0, claimed: false });
  }
  return out;
}

export function generateDaily(key) {
  return { key, list: pick(key, 3, 'daily') };
}

export function generateWeekly(key) {
  return { key, list: pick(key, 3, 'weekly') };
}

// Refresh stale challenge sets in place. Returns true if anything changed.
export function refreshChallenges(profile, now = new Date()) {
  let changed = false;
  const d = dayKey(now);
  const w = weekKey(now);
  if (!profile.challenges.daily || profile.challenges.daily.key !== d) {
    profile.challenges.daily = generateDaily(d);
    changed = true;
  }
  if (!profile.challenges.weekly || profile.challenges.weekly.key !== w) {
    profile.challenges.weekly = generateWeekly(w);
    changed = true;
  }
  return changed;
}

export function applyChallengeProgress(profile, delta) {
  for (const set of [profile.challenges.daily, profile.challenges.weekly]) {
    if (!set) continue;
    for (const c of set.list) {
      if (c.claimed) continue;
      c.progress = Math.min(c.goal, c.progress + (delta[c.stat] || 0));
    }
  }
}
