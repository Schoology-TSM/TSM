// Neo Tokyo: an underground subway station lit by neon. Two sunken tracks with
// parked trains, pillared platforms and a bridge over the tracks.

const TRACK_DEPTH = 0.9;

function heightAt(x, z) {
  const az = Math.abs(z);
  return az > 3 && az < 9 ? -TRACK_DEPTH : 0;
}

export default {
  bounds: { minX: -46, maxX: 46, minZ: -22.5, maxZ: 22.5 },
  heightAt,
  ceiling: 7,
  env: {
    indoor: true,
    shadows: false,
    fogColor: 0x140e22,
    fogNear: 22,
    fogFar: 95,
    sunColor: 0xb8a8ff,
    sunIntensity: 0.55,
    sunDir: [0.3, 1, 0.2],
    hemiSky: 0x9d8fd0,
    hemiGround: 0x2a2140,
    hemiIntensity: 1.25,
    shadowSize: 50,
  },
  build(k) {
    const TILE = 0x4f5461;
    const WALL = 0x2e3140;
    const WALL_TILE = 0xc9c4bb;
    const PINK = 0xff3fa4;
    const CYAN = 0x3ff2ff;
    const PURPLE = 0x9b5cff;
    const AMBER = 0xffb13b;

    // platforms (solid so you have to jump out of the track bed)
    k.flatGround(-46, -22, 46, -9, TILE, 0, 10);
    k.flatGround(-46, -3, 46, 3, TILE, 0, 10);
    k.flatGround(-46, 9, 46, 22, TILE, 0, 10);
    for (const [z0, z1] of [[-22, -9], [-3, 3], [9, 22]]) k.collider(-46, -1.5, z0, 46, 0, z1);
    for (const z of [-9.35, -2.65, 2.65, 9.35]) k.deco(-46, 0, z - 0.3, 46, 0.012, z + 0.3, 0xe8c33a, 0);
    // track beds
    for (const zc of [-6, 6]) {
      k.flat.addBox(-46, -TRACK_DEPTH - 0.4, zc - 3, 46, -TRACK_DEPTH, zc + 3, 0x3a3530, 0.03);
      for (let x = -45; x < 46; x += 1.2) k.deco(x, -TRACK_DEPTH, zc - 1.2, x + 0.35, -TRACK_DEPTH + 0.1, zc + 1.2, 0x4a3a2c, 0.05);
      for (const dz of [-0.75, 0.75]) k.deco(-46, -TRACK_DEPTH + 0.1, zc + dz - 0.05, 46, -TRACK_DEPTH + 0.22, zc + dz + 0.05, 0x9aa1a8, 0);
      k.deco(-46, -TRACK_DEPTH, zc - 3.0, 46, 0, zc - 2.95, 0x2a2b30);
      k.deco(-46, -TRACK_DEPTH, zc + 2.95, 46, 0, zc + 3.0, 0x2a2b30);
    }

    // outer walls + ceiling
    k.solid(-47, -1, -23, 47, 7.5, -22, WALL);
    k.solid(-47, -1, 22, 47, 7.5, 23, WALL);
    k.solid(-47, -1, -22, -46, 7.5, 22, WALL);
    k.solid(46, -1, -22, 47, 7.5, 22, WALL);
    k.deco(-46, 0, -22, 46, 3.2, -21.9, WALL_TILE, 0.02);
    k.deco(-46, 0, 21.9, 46, 3.2, 22, WALL_TILE, 0.02);
    k.deco(-46, 3.2, -22, 46, 3.5, -21.85, 0x2a9d8f);
    k.deco(-46, 3.2, 21.85, 46, 3.5, 22, 0x2a9d8f);
    k.deco(-47, 7, -23, 47, 7.6, 23, 0x22242d);
    // tunnel mouths at both ends
    for (const x of [-45.95, 45.9]) {
      for (const zc of [-6, 6]) k.deco(x, -TRACK_DEPTH, zc - 2.6, x + 0.05, 3.4, zc + 2.6, 0x07060c, 0);
    }
    // ceiling light strips
    for (const z of [-15.5, 0, 15.5]) {
      for (let x = -42; x < 42; x += 7) k.glowBox(x, 6.85, z - 0.2, x + 4.5, 6.95, z + 0.2, 0xf4f0ff);
    }

    // pillars
    for (let x = -40; x <= 40; x += 10) {
      if (x === 0) continue;
      for (const z of [-11, 0, 11]) {
        k.solid(x - 0.5, 0, z - 0.5, x + 0.5, 7, z + 0.5, 0x8d8a96);
        k.glowBox(x - 0.52, 2.6, z - 0.52, x + 0.52, 2.75, z + 0.52, z === 0 ? PURPLE : x % 20 === 0 ? PINK : CYAN);
      }
    }

    // bridge over the tracks at x = 0
    k.solid(-2, 3.7, -16, 2, 4, 16, 0x3b3e4a);
    k.stairs(0, -21.2, 'pz', 3, 4, 5.2, 0x5b5e6a);
    k.stairs(0, 21.2, 'nz', 3, 4, 5.2, 0x5b5e6a);
    k.solid(-2, 4, -16, -1.9, 5, 16, 0x6fd6ff);
    k.solid(1.9, 4, -16, 2, 5, 16, 0x6fd6ff);
    for (const z of [-12, -1.5, 1.5, 12]) k.solid(-1.8, 0, z - 0.3, -1.2, 3.7, z + 0.3, 0x5b5e6a);
    for (const z of [-12, -1.5, 1.5, 12]) k.solid(1.2, 0, z - 0.3, 1.8, 3.7, z + 0.3, 0x5b5e6a);
    k.glowBox(-2.02, 3.72, -16, -1.98, 3.8, 16, CYAN);
    k.glowBox(1.98, 3.72, -16, 2.02, 3.8, 16, CYAN);

    // trains
    const car = (x0, x1, zc, stripe) => {
      const y0 = -TRACK_DEPTH + 0.3;
      k.solid(x0, y0, zc - 1.6, x1, y0 + 3.1, zc + 1.6, 0xc9ccd2);
      k.deco(x0 - 0.02, y0 + 3.1, zc - 1.5, x1 + 0.02, y0 + 3.3, zc + 1.5, 0x9aa0a8);
      k.collider(x0, -TRACK_DEPTH, zc - 1.6, x1, y0, zc + 1.6);
      k.glowBox(x0, y0 + 0.9, zc - 1.62, x1, y0 + 1.05, zc - 1.6, stripe);
      k.glowBox(x0, y0 + 0.9, zc + 1.6, x1, y0 + 1.05, zc + 1.62, stripe);
      for (let x = x0 + 1; x < x1 - 1.5; x += 2.4) {
        k.deco(x, y0 + 1.5, zc - 1.64, x + 1.6, y0 + 2.5, zc - 1.6, 0x1a2230, 0);
        k.deco(x, y0 + 1.5, zc + 1.6, x + 1.6, y0 + 2.5, zc + 1.64, 0x1a2230, 0);
      }
      k.deco(x0 - 0.04, y0 + 1.4, zc - 1.2, x0, y0 + 2.6, zc + 1.2, 0x1a2230, 0);
      k.deco(x1, y0 + 1.4, zc - 1.2, x1 + 0.04, y0 + 2.6, zc + 1.2, 0x1a2230, 0);
    };
    car(-34, -20, -6, PINK);
    car(-18, -4, -6, PINK);
    car(8, 24, 6, CYAN);
    car(26, 40, 6, CYAN);

    // platform furniture
    const bench = (x, z) => {
      k.block(x, 0.45, z, 2.4, 0.12, 0.6, 0x8a5a3a);
      k.block(x - 1, 0.2, z, 0.12, 0.4, 0.5, 0x3a3d45);
      k.block(x + 1, 0.2, z, 0.12, 0.4, 0.5, 0x3a3d45);
    };
    for (const x of [-35, -15, 15, 35]) {
      bench(x, -13.5);
      bench(x, 13.5);
    }
    const vending = (x, z, face, color) => {
      k.block(x, 1.0, z, 1.1, 2.0, 0.8, 0x2b2e38);
      k.glowBox(x - 0.45, 0.8, z + face * 0.41, x + 0.45, 1.85, z + face * 0.43, color);
    };
    vending(-26, -21.2, 1, CYAN);
    vending(-24.8, -21.2, 1, PINK);
    vending(24, 21.2, -1, AMBER);
    vending(25.2, 21.2, -1, CYAN);
    vending(-8, 1.6, -1, PURPLE);
    vending(8, -1.6, 1, PINK);
    // turnstiles + ticket booth
    for (let x = -14; x <= -6; x += 2) k.block(x, 0.5, 17, 0.4, 1, 1.4, 0x9aa1a8);
    k.building(-19, 18.5, 4, 3, 2.8, { color: 0x3a3d4a, doors: { e: [0] }, roofColor: 0x2a2c36, floor: false });
    k.glowBox(-21.02, 1.2, 17.4, -20.98, 2.0, 19.6, AMBER);
    // crates and clutter for cover
    k.crateStack(30, -15, [2, 1], 1.1, 0x5c6a7a);
    k.crateStack(-30, 16, [2, 1], 1.1, 0x5c6a7a);
    k.crate(-12, -18, 1.1, 0, 0x5c6a7a);
    k.crate(12, 18.5, 1.1, 0, 0x5c6a7a);
    k.block(15, 0.55, 0, 3, 1.1, 1, 0x3a3d45);
    k.block(-15, 0.55, 0, 3, 1.1, 1, 0x3a3d45);

    // neon signage and ads
    const signs = [
      [-38, -21.8, PINK, 5],
      [-20, -21.8, CYAN, 7],
      [10, -21.8, PURPLE, 6],
      [32, -21.8, AMBER, 5],
      [-34, 21.8, CYAN, 6],
      [-4, 21.8, PINK, 5],
      [16, 21.8, PURPLE, 7],
      [38, 21.8, PINK, 4],
    ];
    for (const [x, z, c, w] of signs) {
      const d = z < 0 ? 1 : -1;
      k.glowBox(x - w / 2, 4.2, z, x + w / 2, 4.35, z + d * 0.08, c);
      k.glowBox(x - w / 2, 5.6, z, x + w / 2, 5.75, z + d * 0.08, c);
      k.glowBox(x - w / 2, 4.2, z, x - w / 2 + 0.15, 5.75, z + d * 0.08, c);
      k.glowBox(x + w / 2 - 0.15, 4.2, z, x + w / 2, 5.75, z + d * 0.08, c);
      for (let i = 0; i < Math.floor(w / 1.2); i++) {
        const bx = x - w / 2 + 0.6 + i * 1.2;
        k.glowBox(bx, 4.6, z, bx + 0.7, 5.3, z + d * 0.06, i % 2 ? 0xffffff : c);
      }
    }
    for (const [x, z, c] of [[-28, -21.9, 0x6b2bd9], [26, 21.9, 0xd92b6b], [-6, -21.9, 0x2bb5d9]]) {
      const d = z < 0 ? 1 : -1;
      k.glowBox(x - 2.4, 0.9, z, x + 2.4, 2.9, z + d * 0.05, c);
      k.glowBox(x - 2.1, 1.2, z, x + 0.6, 2.6, z + d * 0.07, 0xf4f0ff);
    }

    k.pointLight(-30, 5, -14, PINK, 30, 26);
    k.pointLight(30, 5, 14, CYAN, 30, 26);
    k.pointLight(0, 5, 0, PURPLE, 26, 24);
    k.pointLight(-30, 5, 14, CYAN, 24, 22);
    k.pointLight(30, 5, -14, PINK, 24, 22);
    k.pointLight(-12, 3, 0, 0xfff0e0, 14, 16);
    k.pointLight(12, 3, 0, 0xfff0e0, 14, 16);
    k.pointLight(0, 5.5, -16, AMBER, 14, 16);

    for (const [x, z] of [[-43, -16], [-43, -12], [-43, 0], [-43, 13], [-43, 18]]) k.spawn(x, z, 0);
    for (const [x, z] of [[43, -16], [43, -12], [43, 0], [43, 13], [43, 18]]) k.spawn(x, z, 1);
    for (const [x, z] of [[-20, -15], [20, 15], [5, -12], [-5, 12], [-25, 0], [25, 0], [-12, 19.5], [12, -18.5], [8, 0], [-8, -1], [-36, -17], [36, 17]]) k.spawn(x, z);

    k.dom('A', -28, -15);
    k.dom('B', 0, 0, 4.5);
    k.dom('C', 28, 15);
    for (const [x, z] of [[0, 0], [-28, -15], [28, 15], [-24, 15], [24, -15], [6, -17]]) k.hp(x, z, 4.5);
  },
};
