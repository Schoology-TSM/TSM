// Map metadata. Geometry lives in src/maps/<id>.js.
// Weather lists are the states the Sep 2026 dynamic weather system can cycle through.

export const MAPS = {
  factory: {
    id: 'factory',
    name: 'Factory',
    desc: 'Industrial yard of machinery, crates and containers. Long lanes for snipers, tight corners for shotguns.',
    weather: ['clear', 'overcast', 'rain'],
    thumb: ['#8d8f93', '#d0873c'],
  },
  refinery: {
    id: 'refinery',
    name: 'Refinery',
    desc: 'The smallest map. A maze of pipes, tanks and platforms built for mid and close range fights.',
    weather: ['clear', 'fog', 'rain'],
    thumb: ['#c9cdd2', '#d94f3d'],
  },
  snowfall: {
    id: 'snowfall',
    name: 'Snowfall',
    desc: 'A snow-covered town of narrow streets and open squares. A sniper’s playground.',
    weather: ['snow', 'blizzard', 'clear'],
    thumb: ['#e8eef6', '#6e8fb3'],
  },
  forest: {
    id: 'forest',
    name: 'Forest',
    desc: 'Dense tree cover with rocky caves and slopes. Great for flanking.',
    weather: ['clear', 'fog', 'rain'],
    thumb: ['#3f6b3a', '#8fb35a'],
  },
  vineyard: {
    id: 'vineyard',
    name: 'Vineyard',
    desc: 'Open rows of vines around a stone winery. A mix of long sightlines and covered positions.',
    weather: ['golden', 'clear', 'rain'],
    thumb: ['#b58b4a', '#6d8f3c'],
  },
  neotokyo: {
    id: 'neotokyo',
    name: 'Neo Tokyo',
    desc: 'An underground subway station lit by neon. Tight corridors, train cars for cover and corners to ambush from.',
    weather: ['indoor'],
    thumb: ['#1b1433', '#ff3fa4'],
  },
};

export const MAP_ORDER = ['factory', 'refinery', 'snowfall', 'forest', 'vineyard', 'neotokyo'];

export const WEATHER = {
  clear: { label: 'Clear', fogMul: 1, sunMul: 1, particles: null },
  overcast: { label: 'Overcast', fogMul: 1.6, sunMul: 0.55, particles: null },
  rain: { label: 'Rain', fogMul: 2.2, sunMul: 0.4, particles: 'rain', sound: 'rain' },
  fog: { label: 'Fog', fogMul: 3.4, sunMul: 0.6, particles: null, sound: 'wind' },
  snow: { label: 'Snow', fogMul: 1.8, sunMul: 0.75, particles: 'snow', sound: 'wind' },
  blizzard: { label: 'Blizzard', fogMul: 3.2, sunMul: 0.5, particles: 'blizzard', sound: 'wind' },
  golden: { label: 'Golden Hour', fogMul: 1.2, sunMul: 1.1, particles: null },
  indoor: { label: 'Indoor', fogMul: 1, sunMul: 1, particles: null },
};
