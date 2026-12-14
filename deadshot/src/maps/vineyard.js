// Vineyard: rows of vines on gentle hills around a stone winery. Long lanes
// down the rows, covered fights in the courtyard and cellar.

import { fbm } from './kit.js';

function smooth(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function heightAt(x, z) {
  let h = (fbm(x * 0.028, z * 0.028, 31, 3) - 0.5) * 3.2;
  const d = Math.hypot(x / 1.3, z);
  const w = 1 - smooth((d - 14) / 8);
  h *= 1 - w;
  const edge = Math.max(0, Math.abs(z) - 38) + Math.max(0, Math.abs(x) - 47);
  return h + edge * 1.2;
}

export default {
  bounds: { minX: -50, maxX: 50, minZ: -42, maxZ: 42 },
  heightAt,
  surface: 'grass',
  env: {
    skyTop: 0x6b9fd4,
    skyHorizon: 0xf3d6a2,
    fogColor: 0xe6d0aa,
    fogNear: 35,
    fogFar: 180,
    stormColor: 0x9a9a92,
    sunColor: 0xffd49c,
    sunIntensity: 2.8,
    sunDir: [0.82, 0.38, 0.3],
    sunSize: 1.6,
    hemiSky: 0xffe6c2,
    hemiGround: 0x6b5a3a,
    hemiIntensity: 1.25,
    shadowSize: 62,
  },
  build(k) {
    k.surface = 'grass';
    k.terrain(-50, -42, 50, 42, 56, heightAt, (x, z) => {
      const n = fbm(x * 0.1, z * 0.1, 7);
      if (Math.abs(z - 18) < 2.2) return 0xb09063;
      if (Math.hypot(x / 1.3, z) < 13) return n > 0.5 ? 0xb9a27a : 0xab9570;
      return n > 0.55 ? 0x8a9a4a : n > 0.4 ? 0x7f9244 : 0x74883e;
    });

    const STONE = 0xcbb89a;
    const STONE_DARK = 0xa8987e;
    const TERRACOTTA = 0xb5552f;

    // winery
    k.building(0, -5, 16, 11, 6, { color: STONE, doors: { s: [-3.5, 3.5], n: [0], e: [0] }, doorWidth: 2, doorH: 3, roof: 'pitched', roofColor: TERRACOTTA, windows: true, windowColor: 0x3e3a33, floorColor: 0x7d6a55, trim: STONE_DARK });
    for (const [x, z] of [[-5.5, -8], [-3, -8], [3, -8], [5.5, -8]]) k.tank(x, z, 1.1, 2.4, 0x7a4e2c);
    for (let i = 0; i < 3; i++) k.barrel(-7.3 + i * 0.9, -1.2, 0, 0x6e4a2c, 0.42, 1);
    k.barrel(5, -1.5, 0, 0x6e4a2c, 0.42, 1);
    k.barrel(6, -1.5, 0, 0x6e4a2c, 0.42, 1);
    k.block(0, 0.5, -4, 3, 1, 1.2, 0x5a3b24);
    k.pointLight(0, 4.8, -5, 0xffd49c, 14, 14);

    // courtyard walls and well
    k.solid(-11, 0, 13.7, -2, 1.15, 14.3, STONE_DARK);
    k.solid(2, 0, 13.7, 11, 1.15, 14.3, STONE_DARK);
    k.solid(-11.3, 0, 1, -10.7, 1.15, 9.5, STONE_DARK);
    k.solid(10.7, 0, 1, 11.3, 1.15, 9.5, STONE_DARK);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.block(Math.cos(a) * 1.1, 0.45, 8 + Math.sin(a) * 1.1, 0.7, 0.9, 0.7, STONE_DARK);
    }
    k.deco(-0.1, 0.9, 7.9 - 0.9, 0.1, 2.4, 8.1 - 0.9, 0x5a3b24);
    k.deco(-0.1, 0.9, 7.9 + 0.9, 0.1, 2.4, 8.1 + 0.9, 0x5a3b24);
    k.deco(-0.15, 2.4, 7.0, 0.15, 2.55, 9.0, 0x5a3b24);
    k.pitchedRoof(-1.1, 6.6, 1.1, 9.4, 2.55, 0.8, TERRACOTTA, false);
    k.crateStack(-7, 5, [2, 1], 1.0, 0x8a6a42);
    k.crate(7.5, 10.5, 1.0, 0, 0x8a6a42);
    k.block(6.5, 0.55, 4.5, 2.4, 1.1, 1.1, 0xd9c26a);

    // barn
    k.building(-17, -21, 11, 8, 6, { color: 0x8a3a2a, doors: { s: [0], e: [0] }, doorWidth: 3, doorH: 3.6, roof: 'pitched', roofColor: 0x4d3a32, floorColor: 0x7d6a55 });
    for (const [x, z] of [[-19.5, -22.5], [-19.5, -19.5], [-18.3, -21], [-14, -23]]) k.block(x, 0.5, z, 1.3, 1.0, 1.0, 0xd9c26a);
    // stone tower
    const ty = heightAt(17, -18);
    k.solid(15, ty - 1, -20, 19, ty + 9, -16, STONE);
    k.pitchedRoof(14.6, -20.4, 19.4, -15.6, ty + 9, 2.5, TERRACOTTA, true);
    // tractor
    k.block(15, 1.2 + heightAt(15, 6), 6, 2.2, 1.4, 1.6, 0x2f7f3a);
    k.block(15.6, 2.3 + heightAt(15, 6), 6, 1.1, 1.0, 1.4, 0x2f7f3a);
    k.pipe(13.6, 5.1, 13.6, 6.9, 0.7 + heightAt(15, 6), 0.7, 0x1b1b1b, false);
    k.pipe(16.2, 5.2, 16.2, 6.8, 0.45 + heightAt(15, 6), 0.45, 0x1b1b1b, false);

    // road with cypresses
    for (let x = -46; x <= 46; x += 7) {
      if (Math.abs(x) < 12) continue;
      k.cypress(x, 15.4, k.r(0.9, 1.15), heightAt(x, 15.4) - 0.1);
      k.cypress(x + 3.5, 20.6, k.r(0.9, 1.15), heightAt(x + 3.5, 20.6) - 0.1);
    }

    // vine rows: split into short segments that follow the ground
    const row = (x, z0, z1) => {
      for (let z = z0; z < z1; z += 3) {
        const ze = Math.min(z1, z + 3);
        const h = heightAt(x, (z + ze) / 2);
        k.lit.addBox(x - 0.3, h - 0.3, z, x + 0.3, h + 1.35, ze, 0x4f7a2a, 0.12);
        k.lit.addBox(x - 0.38, h + 0.7, z + 0.3, x + 0.38, h + 1.2, ze - 0.3, 0x6b8f34, 0.15);
        k.deco(x - 0.06, h - 0.3, z - 0.06, x + 0.06, h + 1.6, z + 0.06, 0x6e5238);
        k.collider(x - 0.3, h - 1, z, x + 0.3, h + 1.35, ze);
        if (k.rng() < 0.35) k.lit.addBox(x - 0.42, h + 0.55, z + 1, x + 0.42, h + 0.8, z + 1.4, 0x5b2a5e, 0.1);
      }
    };
    const fields = [
      { x0: -45, x1: -24 },
      { x0: 24, x1: 45 },
    ];
    for (const f of fields) {
      for (let x = f.x0; x <= f.x1; x += 3.2) {
        row(x, -38, -13);
        row(x, -9, 12);
        row(x, 24, 38);
      }
    }
    // hay bales in the rows' paths
    for (const [x, z] of [[-33, -11], [-26, 22], [33, 22], [27, -11], [-40, 21], [40, -11]]) k.block(x, heightAt(x, z) + 0.6, z, 1.6, 1.2, 1.2, 0xd9c26a);
    // low stone walls along the fields
    for (const [x0, z0, x1, z1] of [[-20, -38, -20, -26], [-20, 26, -20, 38], [20, -38, 20, -26], [20, 26, 20, 38]]) {
      for (let z = z0; z < z1; z += 3) k.block(x0, heightAt(x0, z + 1.5) + 0.3, z + 1.5, 0.7, 1.4, 3, STONE_DARK);
    }

    for (const [x, z] of [[-47.5, -11], [-47.5, 0], [-47.5, 18], [-46.5, 30], [-46.5, -30]]) k.spawn(x, z, 0);
    for (const [x, z] of [[47.5, -11], [47.5, 0], [47.5, 18], [46.5, 30], [46.5, -30]]) k.spawn(x, z, 1);
    for (const [x, z] of [[0, 10], [-6, -5], [6, -5], [-14, 4], [14, 0], [0, 18], [-30, 18], [30, 18], [-30, -11], [30, -11], [0, -18], [-8, 30], [8, 30], [-15, -19]]) k.spawn(x, z);

    k.dom('A', -33, 18);
    k.dom('B', 0, 9, 4.5);
    k.dom('C', 33, -11);
    for (const [x, z] of [[0, 9], [0, -5], [-17, -21], [-33, -11], [33, 18], [8, 30]]) k.hp(x, z, 4.5);
  },
};
