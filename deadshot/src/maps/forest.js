// Forest: dense trees over rolling hills, two rock caves to cut through and a
// lookout tower. Built for flanking.

import { fbm } from './kit.js';

const FLAT = [
  { x: 0, z: 0, r: 12, h: 0 },
  { x: -28, z: -22, r: 15, h: 0 },
  { x: 28, z: -24, r: 12, h: 0.5 },
  { x: 26, z: 24, r: 10, h: 0.8 },
];

function smooth(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function heightAt(x, z) {
  let h = (fbm(x * 0.035, z * 0.035, 21, 3) - 0.5) * 9;
  const edge = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 44);
  h += edge * 1.4;
  for (const f of FLAT) {
    const d = Math.hypot(x - f.x, z - f.z);
    const w = 1 - smooth((d - f.r * 0.6) / (f.r * 0.4));
    h = h * (1 - w) + f.h * w;
  }
  return h;
}

export default {
  bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 },
  heightAt,
  surface: 'grass',
  env: {
    skyTop: 0x4f95d6,
    skyHorizon: 0xcde2e6,
    fogColor: 0xb7cdc6,
    fogNear: 25,
    fogFar: 150,
    stormColor: 0x9aa89f,
    sunColor: 0xfff0d2,
    sunIntensity: 2.5,
    sunDir: [0.4, 0.72, -0.5],
    hemiSky: 0xd2ead2,
    hemiGround: 0x4a5a38,
    hemiIntensity: 1.3,
    shadowSize: 60,
  },
  build(k) {
    k.surface = 'grass';
    k.terrain(-50, -50, 50, 50, 60, heightAt, (x, z, h) => {
      const n = fbm(x * 0.12, z * 0.12, 5);
      for (const f of FLAT) {
        if (Math.hypot(x - f.x, z - f.z) < f.r * 0.45) return n > 0.5 ? 0x8a7550 : 0x7d6a48;
      }
      if (h > 4) return n > 0.5 ? 0x7da04a : 0x6f9443;
      if (h < -2) return n > 0.5 ? 0x46702f : 0x3f672b;
      return n > 0.55 ? 0x5f8c3a : n > 0.4 ? 0x557f35 : 0x4f7a32;
    });

    const ROCK = 0x7f807b;
    const ROCK2 = 0x6c6d69;
    // cave 1: ridge along x with a tunnel running north-south
    const ridge1 = (x0, x1) => k.solid(x0, -1, -26, x1, 7, -18, ROCK);
    ridge1(-40, -29.8);
    ridge1(-26.2, -16);
    k.solid(-29.8, 3.4, -26, -26.2, 7, -18, ROCK2);
    for (let x = -39; x < -16; x += 3.5) k.rock(x, -22 + k.r(-2, 2), 2.4, 5.8, ROCK, false);
    k.rock(-30.8, -17, 1.2, 0, ROCK2);
    k.rock(-25.2, -27, 1.0, 0, ROCK2);
    k.glowBox(-28.1, 3.3, -22.2, -27.9, 3.4, -21.8, 0xffc36b);
    k.pointLight(-28, 2.6, -22, 0xffb45a, 10, 9);
    // cave 2: outcrop with an east-west tunnel
    k.solid(22, -1, -30, 34, 6.5, -25.7, ROCK);
    k.solid(22, -1, -22.3, 34, 6.5, -18, ROCK);
    k.solid(22, 3.3, -25.7, 34, 6.5, -22.3, ROCK2);
    for (let x = 23; x < 34; x += 3.2) k.rock(x, -24 + k.r(-1.5, 1.5), 2.2, 5.3, ROCK, false);

    // cabin and campfire
    k.building(0, 0, 8, 6, 3.4, { color: 0x7a5234, doors: { n: [0], s: [1.5] }, roof: 'pitched', roofColor: 0x4d3322, windows: true, windowColor: 0x2b2f2a, floorColor: 0x5e4630 });
    k.block(-2.4, 0.4, -1.5, 2, 0.8, 1, 0x5a3b24);
    k.block(2.6, 0.5, 1.8, 1.2, 1.0, 1.2, 0x5a3b24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.rock(6 + Math.cos(a) * 0.7, 6 + Math.sin(a) * 0.7, 0.22, 0, 0x6c6d69, false);
    }
    k.glowBox(5.8, 0.05, 5.8, 6.2, 0.45, 6.2, 0xff8a2a);
    k.pointLight(6, 1.2, 6, 0xff9a40, 6, 8);
    // log piles
    for (const [x, z] of [[-6, 4], [7, -5]]) {
      for (let i = 0; i < 3; i++) k.pipe(x - 1.4, z + i * 0.45 - 0.45, x + 1.4, z + i * 0.45 - 0.45, 0.25, 0.22, 0x6e4a2c);
      k.pipe(x - 1.4, z - 0.22, x + 1.4, z - 0.22, 0.62, 0.22, 0x6e4a2c);
      k.pipe(x - 1.4, z + 0.22, x + 1.4, z + 0.22, 0.62, 0.22, 0x6e4a2c);
    }

    // lookout tower
    const ty = heightAt(26, 24);
    k.platform(24, 22, 28, 26, ty + 5, 0x6e4a2c, { rails: false, baseY: ty - 0.5, postColor: 0x5a3b24 });
    k.solid(24, ty + 5, 22, 28, ty + 6, 22.1, 0x5a3b24);
    k.solid(24, ty + 5, 25.9, 28, ty + 6, 26, 0x5a3b24);
    k.solid(27.9, ty + 5, 22, 28, ty + 6, 26, 0x5a3b24);
    k.solid(24, ty + 5, 22, 24.1, ty + 6, 23.2, 0x5a3b24);
    k.stairs(17.5, 23.9, 'px', 1.4, 5 + ty - heightAt(17.5, 24), 6.5, 0x6e4a2c, heightAt(17.5, 24));
    k.pitchedRoof(23.6, 21.6, 28.4, 26.4, ty + 7.6, 1.4, 0x4d3322, true);
    for (const [x, z] of [[24.1, 22.1], [27.9, 22.1], [24.1, 25.9], [27.9, 25.9]]) k.deco(x - 0.08, ty + 5, z - 0.08, x + 0.08, ty + 7.6, z + 0.08, 0x5a3b24);

    // trees, keeping clearings, caves and spawns open
    const keepOut = [
      ...FLAT.map((f) => ({ x: f.x, z: f.z, r: f.r * 0.75 })),
      { x: -28, z: -22, r: 14 },
      { x: 28, z: -24, r: 9 },
      { x: 20, z: 24, r: 6 },
    ];
    const spawnsT0 = [[-43, 0], [-43, 12], [-40, -8], [-38, 30], [-42, -38]];
    const spawnsT1 = [[43, 0], [43, -10], [43, 12], [38, -38], [38, 36]];
    const free = [[0, -9], [0, 9], [-14, 10], [14, -10], [-28, -12], [-28, -32], [28, -14], [10, 30], [-10, -34], [20, 6], [-20, -4], [-22, 22], [0, 38], [0, -40]];
    for (const [x, z] of [...spawnsT0, ...spawnsT1, ...free]) keepOut.push({ x, z, r: 3.5 });
    const blocked = (x, z) => keepOut.some((o) => Math.hypot(x - o.x, z - o.z) < o.r);
    let placed = 0;
    for (let tries = 0; tries < 900 && placed < 135; tries++) {
      const x = k.r(-47, 47);
      const z = k.r(-47, 47);
      if (blocked(x, z)) continue;
      keepOut.push({ x, z, r: 2.6 });
      const y = heightAt(x, z) - 0.15;
      if (k.rng() < 0.6) k.pine(x, z, k.r(0.9, 1.6), y);
      else k.broadleaf(x, z, k.r(0.9, 1.4), y, k.rng() < 0.5 ? 0x4f7d3a : 0x5d8a3f);
      placed++;
    }
    for (let i = 0; i < 26; i++) {
      const x = k.r(-45, 45);
      const z = k.r(-45, 45);
      if (blocked(x, z)) continue;
      k.rock(x, z, k.r(0.6, 1.5), heightAt(x, z) - 0.3, k.rng() < 0.5 ? ROCK : ROCK2);
    }
    // fallen logs for cover
    for (const [x0, z0, x1, z1] of [[-18, 12, -12, 12], [12, -18, 18, -18], [-8, 26, -8, 32], [34, 4, 34, 10], [-40, 6, -34, 6]]) {
      k.pipe(x0, z0, x1, z1, heightAt((x0 + x1) / 2, (z0 + z1) / 2) + 0.35, 0.42, 0x6e4a2c);
    }

    for (const [x, z] of spawnsT0) k.spawn(x, z, 0);
    for (const [x, z] of spawnsT1) k.spawn(x, z, 1);
    for (const [x, z] of free) k.spawn(x, z);

    k.dom('A', -28, -13);
    k.dom('B', 0, 0, 5);
    k.dom('C', 26, 16);
    for (const [x, z] of [[0, 0], [-28, -22], [28, -24], [26, 24], [-22, 22], [20, 6]]) k.hp(x, z, 4.5);
  },
};
