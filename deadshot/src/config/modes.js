// The six Deadshot.io game modes. Hardpoint scoring (10 points per second for the
// player, +1 team score per player per second) follows the wiki.

export const MODES = {
  ffa: {
    id: 'ffa',
    name: 'Free For All',
    short: 'FFA',
    teams: false,
    objective: null,
    scoreLimit: 30,
    scoreUnit: 'kills',
    players: 8,
    desc: 'Everyone is your enemy. First to 30 kills wins.',
  },
  tdm: {
    id: 'tdm',
    name: 'Team Deathmatch',
    short: 'TDM',
    teams: true,
    objective: null,
    scoreLimit: 75,
    scoreUnit: 'kills',
    players: 10,
    desc: 'Two teams compete for the most kills. First team to 75 wins.',
  },
  dom: {
    id: 'dom',
    name: 'Domination',
    short: 'DOM',
    teams: true,
    objective: 'domination',
    scoreLimit: 200,
    scoreUnit: 'points',
    players: 10,
    tickInterval: 2,
    captureTime: 5,
    desc: 'Capture and hold points A, B and C. Each point you hold earns your team score.',
  },
  hp: {
    id: 'hp',
    name: 'Hardpoint',
    short: 'HP',
    teams: true,
    objective: 'hardpoint',
    scoreLimit: 250,
    scoreUnit: 'points',
    players: 10,
    rotateEvery: 60,
    desc: 'Hold the rotating hardpoint. Every player in the zone earns their team 1 point per second.',
  },
  kc: {
    id: 'kc',
    name: 'Kill Confirmed',
    short: 'KC',
    teams: false,
    objective: 'tags',
    scoreLimit: 25,
    scoreUnit: 'tags',
    players: 8,
    desc: 'Kills only count once you collect the dog tag your victim drops.',
  },
  tkc: {
    id: 'tkc',
    name: 'Team Kill Confirmed',
    short: 'TKC',
    teams: true,
    objective: 'tags',
    scoreLimit: 65,
    scoreUnit: 'tags',
    players: 10,
    desc: 'Collect enemy tags to score. Grab your teammates’ tags to deny the enemy.',
  },
};

export const MODE_ORDER = ['ffa', 'tdm', 'dom', 'hp', 'kc', 'tkc'];

export const TIME_LIMITS = [5, 10, 20];

export const POINTS = {
  kill: 100,
  headshot: 50,
  assist: 50,
  capture: 150,
  hardpointPerSecond: 10,
  confirm: 50,
  deny: 50,
};

export const MUTATORS = {
  headshotsOnly: { name: 'Headshots Only', desc: 'Only headshots deal damage.' },
  oneShot: { name: 'One Shot Kills', desc: 'Every hit is lethal.' },
  lowGravity: { name: 'Low Gravity', desc: 'Jump higher, fall slower.' },
  infiniteAmmo: { name: 'Infinite Ammo', desc: 'No reloading.' },
  speed: { name: 'Speed Boost', desc: 'Everyone moves 30% faster.' },
  noRegen: { name: 'No Regen', desc: 'Health does not regenerate.' },
  bigHeads: { name: 'Big Heads', desc: 'Heads (and head hitboxes) are twice as big.' },
  snipersOnly: { name: 'Snipers Only', desc: 'Everyone is forced onto the Sniper class.' },
};

export const TEAM_NAMES = ['Blue', 'Red'];
export const TEAM_COLORS = [0x3d8bff, 0xff4a4a];
