// Snowfall: a snow-covered town. Narrow streets between houses and an open
// plaza, ringed by pine-covered hills. A sniper's playground.

import { fbm } from './kit.js';

function heightAt(x, z) {
  const ax = Math.max(0, Math.abs(x) - 42);
  const az = Math.max(0, Math.abs(z) - 36);
  const d = Math.hypot(ax, az);
  if (d <= 0) return 0;
  return d * 0.75 + fbm(x * 0.07, z * 0.07, 3) * d * 0.4;
}

export default {
  bounds: { minX: -50, maxX: 50, minZ: -44, maxZ: 44 },
  heightAt,
  surface: 'snow',
  env: {
    skyTop: 0x8fb0d2,
    skyHorizon: 0xe6edf4,
    fogColor: 0xdfe7ef,
    fogNear: 30,
    fogFar: 170,
    stormColor: 0xe9eef3,
    sunColor: 0xf3f6ff,
    sunIntensity: 2.1,
    sunDir: [-0.35, 0.6, -0.55],
    hemiSky: 0xeaf2ff,
    hemiGround: 0x9aa6b5,
    hemiIntensity: 1.55,
    shadowSize: 60,
  },
  build(k) {
    const SNOW = 0xeef3f8;
    const ROAD = 0xc9d2dc;
    const ROOF = 0xf4f7fa;
    k.surface = 'snow';
    k.terrain(-50, -44, 50, 44, 50, heightAt, (x, z, h) => {
      const n = fbm(x * 0.2, z * 0.2, 11);
      if (h > 3 && n > 0.62) return 0xb9c3cd;
      return n > 0.55 ? 0xe4ebf2 : SNOW;
    });

    // streets
    k.deco(-42, 0, -4, 42, 0.02, 4, ROAD, 0.02);
    k.deco(-4, 0, -20, 4, 0.02, 36, ROAD, 0.02);
    k.deco(-9, 0, -9, 9, 0.025, 9, 0xd3dbe3, 0.02);

    // plaza fountain (frozen)
    const ring = 3.2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.cos(a) * ring;
      const z = Math.sin(a) * ring;
      k.block(x, 0.4, z, 1.5, 0.8, 1.5, 0x9aa3ad);
    }
    k.deco(-2.6, 0, -2.6, 2.6, 0.6, 2.6, 0xbfe6ff, 0.02);
    k.block(0, 1.4, 0, 1.0, 2.8, 1.0, 0x8a939c);
    k.block(0, 3.2, 0, 0.7, 0.8, 0.7, 0xa9b2bb);
    // market stalls
    for (const [x, z] of [[-7, -6.5], [7, 6.5]]) {
      k.block(x, 0.5, z, 3, 1, 1.2, 0x7b5a3a);
      for (const dx of [-1.4, 1.4]) k.deco(x + dx - 0.07, 0, z - 0.6, x + dx + 0.07, 2.4, z - 0.46, 0x5a3b24);
      k.deco(x - 1.7, 2.3, z - 1.0, x + 1.7, 2.45, z + 0.9, x < 0 ? 0xc0392b : 0x2e86c1);
      k.deco(x - 1.6, 2.45, z - 0.9, x + 1.6, 2.55, z + 0.8, ROOF);
    }

    // houses
    const house = (cx, cz, w, d, h, doors, color) =>
      k.building(cx, cz, w, d, h, { color, doors, roof: 'pitched', roofColor: ROOF, windows: true, windowColor: 0x40566e, floorColor: 0x7a6250, trim: 0x6e4f36 });
    house(-34, -12, 10, 8, 5, { s: [0] }, 0xb8674b);
    house(-20, -13, 9, 9, 6, { s: [-2], e: [0] }, 0xc9b79c);
    house(18, -12, 10, 8, 5, { s: [2], w: [0] }, 0x8f9fae);
    house(33, -13, 9, 9, 6, { s: [0] }, 0xb8674b);
    house(-33, 12, 9, 8, 5, { n: [0] }, 0x8f9fae);
    house(-19, 13, 10, 9, 6, { n: [2], w: [0] }, 0xa35d44);
    house(19, 12, 9, 8, 5, { n: [0], e: [0] }, 0xc9b79c);
    house(33, 13, 10, 9, 6, { n: [-2] }, 0x7f8f6f);
    house(-34, -28, 9, 8, 5, { s: [0], e: [0] }, 0xc9b79c);
    house(34, 28, 9, 8, 5, { n: [0], w: [0] }, 0xa35d44);
    house(-34, 28, 8, 7, 4.5, { n: [0] }, 0x8f9fae);
    house(34, -28, 8, 7, 4.5, { s: [0] }, 0xb8674b);
    // interior furniture
    for (const [x, z] of [[-34, -13], [18, -13], [-19, 14], [33, 14]]) k.block(x, 0.45, z, 2, 0.9, 1, 0x6e4f36);

    // church + tower
    k.building(0, -29, 12, 16, 8, { color: 0xdad5cb, doors: { s: [0] }, doorWidth: 2.4, doorH: 3.4, roof: 'pitched', roofColor: 0x5d6b7a, roofHeight: 5, windows: true, windowColor: 0x6a5acd, floorColor: 0x8a7f70 });
    k.solid(-2, 0, -40.5, 2, 16, -36.5, 0xd2ccc1);
    k.pitchedRoof(-2.3, -40.8, 2.3, -36.2, 16, 4, 0x5d6b7a, true);
    for (let i = 0; i < 4; i++) k.block(-3.5 + i * 2.35, 0.25, -26, 1.8, 0.5, 0.6, 0x6e4f36);
    // inn
    k.building(0, 28, 16, 10, 5, { color: 0xb8674b, doors: { n: [-4, 4] }, roof: 'pitched', roofColor: ROOF, windows: true, floorColor: 0x7a6250, trim: 0x6e4f36 });
    k.block(0, 0.55, 28, 5, 1.1, 1.2, 0x6e4f36);

    // cars, fences, lamps, clutter
    k.car(-26, -3, true, 0x9c2f2f, true);
    k.car(10, 2.8, true, 0x2f5f9c, true);
    k.car(28, -2.6, true, 0x3a3a3a, true);
    k.car(-2.2, 20, false, 0x7f8f6f, true);
    k.fence(-40, -20, -24, -20);
    k.fence(24, 20, 40, 20);
    k.fence(-40, 20, -26, 20);
    k.fence(26, -20, 40, -20);
    for (const x of [-30, -12, 12, 30]) {
      k.lamp(x, -5, 4.5);
      k.lamp(x, 5.4, 4.5);
    }
    k.crateStack(-11, -17, [2, 1], 1.1, 0x7b5a3a);
    k.crateStack(11, 17, [2], 1.1, 0x7b5a3a);
    for (const [x, z] of [[-12, 20], [12, -20], [-26, 21], [26, -21]]) {
      k.block(x, 0.5, z, 2.6, 1.0, 1.0, 0x6e4f36);
      k.deco(x - 1.3, 1.0, z - 0.5, x + 1.3, 1.12, z + 0.5, ROOF);
    }
    // snowmen
    for (const [x, z] of [[-8, 14], [9, -15]]) {
      k.block(x, 0.45, z, 0.9, 0.9, 0.9, 0xffffff, false);
      k.block(x, 1.2, z, 0.65, 0.65, 0.65, 0xffffff, false);
      k.block(x, 1.75, z, 0.45, 0.45, 0.45, 0xffffff, false);
      k.block(x, 1.75, z - 0.3, 0.08, 0.08, 0.3, 0xff8a2a, false);
      k.collider(x - 0.45, 0, z - 0.45, x + 0.45, 2, z + 0.45);
    }

    // pines on the surrounding hills
    for (let i = 0; i < 70; i++) {
      const a = k.r(0, Math.PI * 2);
      const px = Math.cos(a) * k.r(44, 60);
      const pz = Math.sin(a) * k.r(38, 52);
      const x = Math.max(-49, Math.min(49, px));
      const z = Math.max(-43, Math.min(43, pz));
      if (Math.abs(x) < 43 && Math.abs(z) < 37) continue;
      k.pine(x, z, k.r(0.9, 1.5), heightAt(x, z) - 0.2, true);
    }
    for (const [x, z] of [[-40, -36], [40, 36], [-24, 34], [24, -34]]) k.pine(x, z + (z > 0 ? 1 : -1) * 2.5, 1.1, 0, true);

    for (const [x, z] of [[-44, 0], [-44, -10], [-44, 10], [-40, -22], [-40, 22]]) k.spawn(x, z, 0);
    for (const [x, z] of [[44, 0], [44, -10], [44, 10], [40, -22], [40, 22]]) k.spawn(x, z, 1);
    for (const [x, z] of [[-6, 3], [6, -3], [-26, 0.5], [26, 0.5], [0, -14], [0, 18], [-12, -24], [12, 24], [-28, -20], [28, 20], [-12, 26], [12, -30], [-19, 13], [18, -12]]) k.spawn(x, z);

    k.dom('A', -27, 0.5);
    k.dom('B', 0, 0, 5);
    k.dom('C', 27, 0.5);
    for (const [x, z] of [[0, 0], [-26, -21], [26, 21], [0, -24], [0, 24], [-20, 13], [18, -12]]) k.hp(x, z, 4.5);
  },
};
