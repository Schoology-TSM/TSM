// Factory: industrial yard around a central hall. Long south lane for snipers,
// tight interior corners for shotguns.

export default {
  bounds: { minX: -48, maxX: 48, minZ: -36, maxZ: 36 },
  env: {
    skyTop: 0x3f86d8,
    skyHorizon: 0xcfe2ef,
    fogColor: 0xc7d6e2,
    fogNear: 45,
    fogFar: 200,
    sunColor: 0xfff0d8,
    sunIntensity: 2.7,
    sunDir: [0.55, 0.75, 0.35],
    hemiSky: 0xd4e8ff,
    hemiGround: 0x6d655c,
    hemiIntensity: 1.35,
    shadowSize: 58,
  },
  build(k) {
    const CONCRETE = 0x8e9196;
    const WALL = 0x9aa0a8;
    k.flatGround(-48, -36, 48, 36, CONCRETE, 0, 12);

    // painted lane markings
    for (let x = -44; x < 44; x += 6) k.deco(x, 0, -24.1, x + 3, 0.015, -23.9, 0xe0b53a, 0);
    for (let z = -32; z < 32; z += 6) k.deco(-16.1, 0, z, -15.9, 0.015, z + 3, 0xe0b53a, 0);
    for (let z = -32; z < 32; z += 6) k.deco(15.9, 0, z, 16.1, 0.015, z + 3, 0xe0b53a, 0);

    // perimeter
    k.solid(-49, 0, -37, 49, 7, -36, WALL);
    k.solid(-49, 0, 36, 49, 7, 37, WALL);
    k.solid(-49, 0, -36, -48, 7, 36, WALL);
    k.solid(48, 0, -36, 49, 7, 36, WALL);
    k.deco(-48, 0, -36, 48, 1.2, -35.85, 0x6d737b);
    k.deco(-48, 0, 35.85, 48, 1.2, 36, 0x6d737b);
    for (let x = -44; x <= 44; x += 8) {
      k.deco(x - 0.3, 0, -36, x + 0.3, 7.4, -35.6, 0x7b8189);
      k.deco(x - 0.3, 0, 35.6, x + 0.3, 7.4, 36, 0x7b8189);
    }

    // ---- main hall
    k.building(0, 0, 28, 20, 8, {
      color: 0xa9abaf,
      doors: { w: [0], e: [0], n: [-7, 7], s: [-7, 7] },
      doorWidth: 4,
      doorH: 4.6,
      roofColor: 0x5f646b,
      floorColor: 0x7b7f85,
      trim: 0xd08a2e,
      windows: true,
      windowColor: 0x51708a,
    });
    // hazard stripes on door frames
    for (const x of [-14.2, 13.95]) k.deco(x, 4.6, -2.2, x + 0.25, 5.0, 2.2, 0xe8b830);
    // conveyor line
    k.solid(-9, 0, -1, 9, 0.95, 1, 0x3d4148);
    k.deco(-9, 0.95, -0.9, 9, 1.05, 0.9, 0x232427);
    for (let x = -8.5; x <= 8.5; x += 2) k.crate(x, 0, 0.6, 1.05, 0xa8773f);
    // machines
    k.block(-6.6, 1.6, -5, 3.0, 3.2, 2.6, 0x2f7fbf);
    k.block(-6.6, 3.4, -5, 1.2, 0.5, 1.2, 0x23272c);
    k.block(9.5, 1.6, 5.5, 3.2, 3.2, 2.6, 0xd8a13a);
    k.block(9.5, 3.4, 5.5, 1.2, 0.5, 1.2, 0x23272c);
    k.block(-7.5, 1.1, 6, 2, 2.2, 2, 0x55595f);
    k.block(7.5, 1.1, -5.5, 2, 2.2, 2, 0x55595f);
    k.block(0, 0.6, 6.5, 3, 1.2, 1.2, 0x6b3f2a);
    for (const x of [-4.5, 4.5]) for (const z of [-5, 5]) k.block(x, 4, z, 0.6, 8, 0.6, 0x6f747b);
    // catwalk + stairs along the north wall
    k.platform(-13.8, -9.8, 13.8, -7.5, 3.6, 0x5c6168, { rails: true, railSkip: ['n', 's', 'w', 'e'] });
    k.solid(-13.8, 3.6, -7.58, -12.1, 4.6, -7.5, 0xd9b43a);
    k.solid(-9.9, 3.6, -7.58, 10.1, 4.6, -7.5, 0xd9b43a);
    k.solid(11.9, 3.6, -7.58, 13.8, 4.6, -7.5, 0xd9b43a);
    k.stairs(-11, -3.0, 'nz', 1.8, 3.6, 4.5, 0x6a6f76);
    k.stairs(11, -3.0, 'nz', 1.8, 3.6, 4.5, 0x6a6f76);
    k.glowBox(-10, 7.7, -1, 10, 7.8, 1, 0xfff4d6);
    k.pointLight(0, 6.5, 0, 0xffe9c4, 28, 26);

    // ---- west yard: containers & crates
    k.container(-30, -12, true, 0xb5452f);
    k.container(-30, -12, true, 0x2f6fb0, 6.1, 2.45, 2.6, 2.6);
    k.container(-24, 8, false, 0x3f8f4a);
    k.container(-38, 4, false, 0xc9a23a);
    k.container(-22, -22, true, 0x8a3fb0);
    k.container(-40, 22, true, 0x2f6fb0);
    k.container(-40, 22, true, 0xb5452f, 6.1, 2.45, 2.6, 2.6);
    k.crateStack(-26, -3, [2, 1]);
    k.crate(-35, -20);
    k.crate(-34.2, -20.4, 0.9, 1.2);
    k.crateStack(-20, 18, [3, 2, 1]);
    k.crate(-43, 12);
    for (const [x, z] of [[-45, -12], [-44.2, -13], [-45.3, -13.3], [-19, -8]]) k.barrel(x, z, 0, 0x2f6fb0);

    // ---- east yard: silos, truck, crates
    k.tank(34, -14, 3.2, 9, 0xcfd3d8);
    k.tank(42, -5, 2.4, 7, 0xbfc4ca);
    k.pipe(34, -14, 42, -14, 6, 0.3, 0x9aa1a8, false);
    k.container(27, 12, true, 0xe6e6e6, 8, 2.5, 2.8, 0.6);
    k.collider(23, 0, 10.75, 31, 0.6, 13.25);
    k.block(32.8, 1.5, 12, 2.2, 3, 2.5, 0x2f6fb0);
    k.block(33.6, 2.2, 12, 0.6, 1.1, 2.3, 0x9fd0ef, false);
    k.crateStack(22, -4, [2, 1]);
    k.crate(38, 21);
    k.crateStack(44, 28, [2]);
    k.container(26, -27, false, 0x3f8f4a);
    for (const [x, z] of [[22, 25], [23, 25.8], [22.3, 26.9], [40, 10]]) k.barrel(x, z, 0, 0xc93f2f);

    // ---- north strip: office + loading dock
    k.building(-24, 27, 14, 10, 4.5, {
      color: 0xc8c0b0,
      doors: { s: [-3, 3], e: [0] },
      roofColor: 0x6a6f76,
      windows: true,
      trim: 0x7d8590,
      floorColor: 0x8a7f70,
    });
    k.block(-27, 0.4, 26, 2.4, 0.8, 1.2, 0x7b5a3a);
    k.block(-21, 0.4, 28, 2.4, 0.8, 1.2, 0x7b5a3a);
    k.block(-30.3, 1, 30.8, 0.8, 2, 1.4, 0x5b6068);
    k.solid(6, 0, 16, 22, 1.2, 24, 0x7b7f85);
    k.deco(6, 1.2, 16, 22, 1.25, 16.3, 0xe8b830);
    k.stairs(4, 20, 'px', 3, 1.2, 2, 0x6a6f76);
    k.crate(9.4, 22, 1.2, 1.2);
    k.crate(10.6, 22, 1.2, 1.2);
    k.crate(18, 18.5, 1.2, 1.2);
    k.building(14, 30, 18, 8, 6, { color: 0xb3aca2, doors: { s: [-5, 5] }, doorWidth: 3.2, doorH: 4, roofColor: 0x5f646b, trim: 0xd08a2e });

    // ---- south lane: low barriers and a shed
    for (const [x, z] of [[-40, -30], [-20, -31], [0, -29.5], [20, -31], [40, -30]]) k.block(x, 0.55, z, 3, 1.1, 0.8, 0xb9bcc0);
    k.building(21, -18, 8, 6, 3.5, { color: 0xa19a8e, doors: { n: [0], w: [0] }, roofColor: 0x6a6f76 });
    k.pipe(-46, -34.8, 46, -34.8, 1.6, 0.35, 0x8a8f96, false);
    k.pipe(-46, -34.8, 46, -34.8, 2.5, 0.25, 0xc55a2f, false);
    k.lamp(-10, -22);
    k.lamp(10, 22);
    k.lamp(-36, 30);
    k.lamp(36, -24);

    for (const [x, z] of [[-44, -22], [-44, 0], [-44, 18], [-41, 31], [-41, -31]]) k.spawn(x, z, 0);
    for (const [x, z] of [[44, -22], [44, 3], [44, 18], [41, 31], [41, -31]]) k.spawn(x, z, 1);
    for (const [x, z] of [[0, 4], [-8, -3], [8, 3], [-31, 0], [31, 4], [0, -26], [0, 26], [-24, -30], [24, 32], [16, -12], [-18, 13], [-10, 30], [30, -30]]) k.spawn(x, z);

    k.dom('A', -33, -3);
    k.dom('B', 0, 4.5);
    k.dom('C', 33, 4);
    for (const [x, z] of [[0, 4.5], [-30, -28], [30, 27], [-24, 27], [28, -20], [12, 13]]) k.hp(x, z);
  },
};
