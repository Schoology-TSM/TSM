// Refinery: the smallest map. Pipes, tanks and a raised central deck; mostly
// mid-range rooms that favour the AR and SMG.

export default {
  bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 },
  env: {
    skyTop: 0x5f93c6,
    skyHorizon: 0xdde5ea,
    fogColor: 0xd2d9de,
    fogNear: 30,
    fogFar: 150,
    sunColor: 0xfff3e0,
    sunIntensity: 2.5,
    sunDir: [-0.45, 0.78, 0.42],
    hemiSky: 0xd9e8f5,
    hemiGround: 0x5f5a55,
    hemiIntensity: 1.35,
    shadowSize: 40,
  },
  build(k) {
    k.flatGround(-30, -30, 30, 30, 0x6f7377, 0, 10);
    for (let x = -26; x < 26; x += 5) k.deco(x, 0, -14.1, x + 2.5, 0.015, -13.9, 0xe7c23c, 0);
    for (let x = -26; x < 26; x += 5) k.deco(x, 0, 13.9, x + 2.5, 0.015, 14.1, 0xe7c23c, 0);

    // perimeter: concrete base + chain-link fence
    const edges = [
      [-31, -31, 31, -30],
      [-31, 30, 31, 31],
      [-31, -30, -30, 30],
      [30, -30, 31, 30],
    ];
    for (const [x0, z0, x1, z1] of edges) {
      k.solid(x0, 0, z0, x1, 1.0, z1, 0x9ca1a6);
      k.collider(x0, 1, z0, x1, 5, z1);
    }
    for (let t = -30; t <= 30; t += 3) {
      k.deco(t - 0.06, 1, -30.6, t + 0.06, 4, -30.4, 0x5b6068);
      k.deco(t - 0.06, 1, 30.4, t + 0.06, 4, 30.6, 0x5b6068);
      k.deco(-30.6, 1, t - 0.06, -30.4, 4, t + 0.06, 0x5b6068);
      k.deco(30.4, 1, t - 0.06, 30.6, 4, t + 0.06, 0x5b6068);
    }
    k.deco(-30, 3.9, -30.6, 30, 4.0, -30.4, 0x5b6068);
    k.deco(-30, 3.9, 30.4, 30, 4.0, 30.6, 0x5b6068);

    // tanks
    k.tank(-20, -20, 4, 9, 0xdadde2);
    k.tank(20, 20, 4, 9, 0xdadde2);
    k.tank(20, -20, 3.2, 7, 0xc6ccd3);
    k.tank(-20, 20, 3.2, 7, 0xc6ccd3);
    // flare stack
    k.vpipe(-26.5, 26.5, 0, 16, 0.5, 0x8e949b);
    k.glowBox(-26.9, 16, 26.1, -26.1, 16.8, 26.9, 0xff8a2a);

    // central raised deck
    k.platform(-7, -7, 7, 7, 3.4, 0x5c6168, { rails: false, postColor: 0x3d4148 });
    k.solid(-7, 3.4, -7, -7 + 0.08, 4.4, 7, 0xe0b83a);
    k.solid(7 - 0.08, 3.4, -7, 7, 4.4, 7, 0xe0b83a);
    k.solid(-7, 3.4, 6.92, -3.2, 4.4, 7, 0xe0b83a);
    k.solid(-0.8, 3.4, 6.92, 7, 4.4, 7, 0xe0b83a);
    k.solid(-7, 3.4, -7, 0.8, 4.4, -6.92, 0xe0b83a);
    k.solid(3.2, 3.4, -7, 7, 4.4, -6.92, 0xe0b83a);
    k.stairs(-2, 11.2, 'nz', 2.2, 3.4, 4.2, 0x6a6f76);
    k.stairs(2, -11.2, 'pz', 2.2, 3.4, 4.2, 0x6a6f76);
    k.block(3.5, 4.0, 2.5, 1.2, 1.2, 1.2, 0x9a6b3c);
    k.block(-3.8, 4.0, -2.8, 1.2, 1.2, 1.2, 0x9a6b3c);
    k.block(-3.8, 4.0, -1.6, 1.2, 1.2, 1.2, 0x9a6b3c);
    k.pipe(-5, 5, 5, 5, 4.0, 0.3, 0xc9443a);
    // under the deck
    k.block(0, 1, 0, 3, 2, 2, 0xc9443a);
    k.vpipe(0, 0, 2, 3.1, 0.35, 0x8e949b);
    k.glowBox(-6, 3.05, -0.1, 6, 3.1, 0.1, 0xfff0c8);

    // pipe racks along z = ±13
    for (const z of [-13, 13]) {
      for (let x = -25; x <= 25; x += 6.25) {
        k.solid(x - 0.2, 0, z - 1.3, x + 0.2, 5, z - 0.9, 0x5b6068);
        k.solid(x - 0.2, 0, z + 0.9, x + 0.2, 5, z + 1.3, 0x5b6068);
        k.deco(x - 0.2, 4.8, z - 1.3, x + 0.2, 5.1, z + 1.3, 0x5b6068);
      }
      k.pipe(-26, z - 0.6, 26, z - 0.6, 5.35, 0.28, 0xc9443a, false);
      k.pipe(-26, z, 26, z, 5.35, 0.22, 0xe0b83a, false);
      k.pipe(-26, z + 0.6, 26, z + 0.6, 5.35, 0.3, 0x9aa1a8, false);
    }

    // low pipes: crouch cover
    k.pipe(-11.5, -6, -11.5, 6, 0.55, 0.5, 0x8e949b);
    k.pipe(11.5, -6, 11.5, 6, 0.55, 0.5, 0x8e949b);
    k.pipe(-26, -3, -21, -3, 0.5, 0.45, 0xc9443a);
    k.pipe(21, 3, 26, 3, 0.5, 0.45, 0xc9443a);
    for (const [x, z] of [[-11.5, -6], [-11.5, 6], [11.5, -6], [11.5, 6]]) k.block(x, 0.7, z, 1.3, 1.4, 1.3, 0x5b6068);

    // control rooms
    k.building(-17, 0, 7, 9, 3.6, { color: 0xd6d2c8, doors: { e: [0], w: [2.5] }, roofColor: 0x5b6068, windows: true, floorColor: 0x7b776f });
    k.building(17, 0, 7, 9, 3.6, { color: 0xd6d2c8, doors: { w: [0], e: [-2.5] }, roofColor: 0x5b6068, windows: true, floorColor: 0x7b776f });
    k.block(-18.8, 0.5, -2.5, 2.4, 1, 1, 0x2f6fb0);
    k.block(18.8, 0.5, 2.5, 2.4, 1, 1, 0x2f6fb0);
    k.glowBox(-18.8, 1.0, -3.02, -17.8, 1.4, -2.98, 0x6affc8);
    k.glowBox(17.8, 1.0, 2.98, 18.8, 1.4, 3.02, 0x6affc8);

    // clutter
    k.crateStack(-8, -18, [2, 1]);
    k.crateStack(8, 18, [2, 1]);
    k.crate(-24, 9);
    k.crate(24, -9);
    k.crate(9, -20.5, 1.1);
    k.crate(-9, 20.5, 1.1);
    for (const [x, z, c] of [[-4, -22, 0xe0b83a], [-3.2, -22.6, 0xe0b83a], [4, 22, 0x2f6fb0], [3.2, 22.6, 0x2f6fb0], [25, 12, 0xc9443a], [-25, -12, 0xc9443a]]) k.barrel(x, z, 0, c);
    k.lamp(-8, -26);
    k.lamp(8, 26);

    for (const [x, z] of [[-8, -26], [0, -26.5], [8, -25.5], [-26, -7], [26, -8]]) k.spawn(x, z, 0);
    for (const [x, z] of [[8, 26], [0, 26.5], [-8, 25.5], [26, 7], [-26, 8]]) k.spawn(x, z, 1);
    for (const [x, z] of [[-3.5, -3.5], [3.5, 3.5], [-12, -18], [12, 18], [-24, 0], [24, 0], [0, 19], [0, -19], [-8, 12], [8, -12], [-17, 0], [17, 0]]) k.spawn(x, z);

    k.dom('A', 0, -19);
    k.dom('B', 0, 0, 5);
    k.dom('C', 0, 19);
    for (const [x, z] of [[0, 0], [-17, 0], [17, 0], [-12, -16], [12, 16], [0, 22]]) k.hp(x, z, 4.5);
  },
};
