// Procedural low-poly models: weapons, viewmodel arms, characters, dog tags.
// Weapons point down -Z with +Y up; the origin sits near the trigger.

import * as THREE from '../../vendor/three/three.module.js';
import { skinTexture } from './skintex.js';
import { SKIN_BY_ID } from '../config/skins.js';

const PI = Math.PI;

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

export const M = {
  metalDark: mat(0x2a2c30),
  metalMid: mat(0x4b4f56),
  polymer: mat(0x1c1d20),
  wood: mat(0x7b4a28),
  rubber: mat(0x141414),
  lens: new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.18, depthWrite: false }),
  scopeGlass: new THREE.MeshBasicMaterial({ color: 0x2b5d8a }),
  redDot: new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }),
  sleeve: mat(0x3d4450),
  glove: mat(0x1e1f22),
  skin: mat(0xe0b08a),
};

const DEFAULT_SKIN_COLORS = {
  ar: 0x3c3f45,
  smg: 0x303238,
  shotgun: 0x7b4a28,
  sniper: 0x55653f,
  semisniper: 0x8a7a5a,
};

const skinMatCache = new Map();
export function skinMaterial(weaponId, item) {
  const skinId = item ? item.skin : 'default';
  const quality = item ? item.quality : 'flawless';
  const key = `${weaponId}:${skinId}:${quality}`;
  if (skinMatCache.has(key)) return skinMatCache.get(key);
  let m;
  if (!item || !SKIN_BY_ID[skinId] || skinId === 'default') {
    m = mat(DEFAULT_SKIN_COLORS[weaponId] || 0x3c3f45);
  } else {
    m = new THREE.MeshLambertMaterial({ map: skinTexture(skinId, quality), flatShading: true });
  }
  skinMatCache.set(key, m);
  return m;
}

// Box geometry whose UVs scale with its size so skin patterns keep a steady density.
function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] * 4, uv.getY(i) * dims[f][1] * 4);
    }
  }
  return g;
}

function cylGeo(rt, rb, h, seg = 8) {
  return new THREE.CylinderGeometry(rt, rb, h, seg);
}

function add(group, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  group.add(m);
  return m;
}

// Along-Z cylinder helper
function tube(group, r0, r1, len, material, x, y, z, seg = 8) {
  return add(group, cylGeo(r0, r1, len, seg), material, x, y, z, PI / 2);
}

function redDotFrame(g, y, z, w = 0.052, h = 0.05) {
  add(g, boxGeo(0.008, h, 0.028), M.metalDark, -w / 2 + 0.004, y, z);
  add(g, boxGeo(0.008, h, 0.028), M.metalDark, w / 2 - 0.004, y, z);
  add(g, boxGeo(w, 0.008, 0.028), M.metalDark, 0, y + h / 2, z);
  add(g, boxGeo(w, 0.012, 0.034), M.metalDark, 0, y - h / 2, z);
  add(g, new THREE.PlaneGeometry(w - 0.012, h - 0.01), M.lens, 0, y, z);
}

function buildAR(skin) {
  const g = new THREE.Group();
  add(g, boxGeo(0.07, 0.09, 0.34), skin, 0, 0, -0.02);
  add(g, boxGeo(0.052, 0.024, 0.38), M.metalDark, 0, 0.056, -0.04);
  add(g, boxGeo(0.078, 0.078, 0.3), skin, 0, 0.005, -0.34);
  for (let i = 0; i < 4; i++) add(g, boxGeo(0.081, 0.012, 0.035), M.polymer, 0, 0.018, -0.24 - i * 0.065);
  tube(g, 0.013, 0.013, 0.2, M.metalDark, 0, 0.012, -0.58);
  tube(g, 0.021, 0.019, 0.06, M.metalDark, 0, 0.012, -0.71, 6);
  add(g, boxGeo(0.012, 0.05, 0.02), M.metalDark, 0, 0.06, -0.47);
  add(g, boxGeo(0.05, 0.12, 0.075), M.polymer, 0, -0.1, -0.08, 0.15);
  add(g, boxGeo(0.048, 0.1, 0.07), M.polymer, 0, -0.195, -0.052, 0.38);
  add(g, boxGeo(0.045, 0.13, 0.055), M.polymer, 0, -0.095, 0.1, -0.35);
  add(g, boxGeo(0.012, 0.012, 0.08), M.metalDark, 0, -0.06, 0.035);
  add(g, boxGeo(0.034, 0.045, 0.16), M.metalDark, 0, 0.005, 0.22);
  add(g, boxGeo(0.055, 0.11, 0.11), skin, 0, -0.02, 0.33);
  add(g, boxGeo(0.058, 0.13, 0.02), M.rubber, 0, -0.025, 0.395);
  add(g, boxGeo(0.02, 0.025, 0.03), M.metalDark, 0.04, 0.02, 0.05);
  // red dot
  add(g, boxGeo(0.036, 0.02, 0.05), M.metalDark, 0, 0.078, -0.03);
  const sy = 0.113;
  redDotFrame(g, sy, -0.03);
  add(g, new THREE.SphereGeometry(0.0022, 6, 4), M.redDot, 0, sy, -0.035);
  g.userData.sight = new THREE.Vector3(0, sy, -0.03);
  g.userData.muzzle = new THREE.Vector3(0, 0.012, -0.75);
  g.userData.hands = { right: new THREE.Vector3(0.0, -0.085, 0.1), left: new THREE.Vector3(0, -0.025, -0.36) };
  return g;
}

function buildSMG(skin) {
  const g = new THREE.Group();
  add(g, boxGeo(0.06, 0.07, 0.34), skin, 0, 0.02, -0.04);
  add(g, boxGeo(0.058, 0.12, 0.14), skin, 0, -0.05, -0.03, 0.5);
  add(g, boxGeo(0.046, 0.046, 0.15), M.metalDark, 0, 0.0, -0.27);
  tube(g, 0.012, 0.012, 0.08, M.metalDark, 0, 0.0, -0.38);
  add(g, boxGeo(0.04, 0.21, 0.055), M.polymer, 0, -0.15, -0.14, 0.05);
  add(g, boxGeo(0.04, 0.12, 0.05), M.polymer, 0, -0.085, 0.08, -0.3);
  add(g, boxGeo(0.03, 0.08, 0.032), M.polymer, 0, -0.06, -0.27);
  add(g, boxGeo(0.028, 0.028, 0.2), M.metalDark, 0, 0.01, 0.23);
  add(g, boxGeo(0.04, 0.09, 0.025), M.rubber, 0, -0.015, 0.335);
  add(g, boxGeo(0.052, 0.012, 0.3), M.metalDark, 0, 0.061, -0.05);
  // holo sight
  add(g, boxGeo(0.04, 0.018, 0.07), M.metalDark, 0, 0.072, -0.03);
  const sy = 0.104;
  redDotFrame(g, sy, -0.03, 0.058, 0.046);
  const ring = add(g, new THREE.RingGeometry(0.0065, 0.0085, 16), M.redDot, 0, sy, -0.034);
  ring.rotation.y = PI;
  add(g, new THREE.SphereGeometry(0.0015, 6, 4), M.redDot, 0, sy, -0.034);
  g.userData.sight = new THREE.Vector3(0, sy, -0.03);
  g.userData.muzzle = new THREE.Vector3(0, 0.0, -0.43);
  g.userData.hands = { right: new THREE.Vector3(0, -0.08, 0.08), left: new THREE.Vector3(0, -0.085, -0.27) };
  return g;
}

function buildShotgun(skin) {
  const g = new THREE.Group();
  tube(g, 0.019, 0.019, 0.56, M.metalDark, -0.019, 0.02, -0.37);
  tube(g, 0.019, 0.019, 0.56, M.metalDark, 0.019, 0.02, -0.37);
  add(g, boxGeo(0.012, 0.01, 0.56), M.metalMid, 0, 0.042, -0.37);
  add(g, boxGeo(0.072, 0.075, 0.15), M.metalMid, 0, 0.0, -0.02);
  add(g, boxGeo(0.062, 0.045, 0.22), skin, 0, -0.028, -0.22);
  add(g, boxGeo(0.056, 0.09, 0.32), skin, 0, -0.055, 0.2, 0.13);
  add(g, boxGeo(0.058, 0.13, 0.03), M.rubber, 0, -0.085, 0.365, 0.13);
  add(g, boxGeo(0.012, 0.012, 0.08), M.metalDark, 0, -0.055, 0.03);
  add(g, boxGeo(0.02, 0.02, 0.04), M.metalDark, 0, 0.045, 0.05);
  add(g, new THREE.SphereGeometry(0.005, 6, 4), M.metalMid, 0, 0.05, -0.64);
  g.userData.sight = new THREE.Vector3(0, 0.054, -0.1);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -0.66);
  g.userData.hands = { right: new THREE.Vector3(0, -0.07, 0.1), left: new THREE.Vector3(0, -0.055, -0.22) };
  return g;
}

function scope(g, y, z0, len, r) {
  tube(g, r, r, len, M.metalDark, 0, y, z0);
  tube(g, r * 1.6, r, len * 0.28, M.metalDark, 0, y, z0 - len * 0.55);
  tube(g, r, r * 1.3, len * 0.22, M.metalDark, 0, y, z0 + len * 0.55);
  add(g, cylGeo(r * 0.55, r * 0.55, 0.03), M.metalMid, 0, y + r + 0.012, z0);
  add(g, cylGeo(r * 0.55, r * 0.55, 0.03), M.metalMid, r + 0.012, y, z0, 0, 0, PI / 2);
  const glass = add(g, new THREE.CircleGeometry(r * 1.45, 10), M.scopeGlass, 0, y, z0 - len * 0.69);
  glass.rotation.y = PI;
  add(g, boxGeo(0.03, y - 0.03, 0.025), M.metalDark, 0, (y + 0.03) / 2, z0 - len * 0.3);
  add(g, boxGeo(0.03, y - 0.03, 0.025), M.metalDark, 0, (y + 0.03) / 2, z0 + len * 0.3);
}

function buildSniper(skin) {
  const g = new THREE.Group();
  add(g, boxGeo(0.075, 0.1, 0.5), skin, 0, -0.01, -0.1);
  add(g, boxGeo(0.062, 0.07, 0.22), skin, 0, -0.005, -0.44);
  tube(g, 0.016, 0.018, 0.52, M.metalDark, 0, 0.02, -0.74);
  add(g, boxGeo(0.042, 0.036, 0.075), M.metalDark, 0, 0.02, -1.01);
  add(g, boxGeo(0.06, 0.05, 0.28), skin, 0, 0.012, 0.27);
  add(g, boxGeo(0.06, 0.05, 0.2), skin, 0, -0.125, 0.31);
  add(g, boxGeo(0.062, 0.21, 0.075), skin, 0, -0.05, 0.43);
  add(g, boxGeo(0.052, 0.15, 0.05), skin, 0, -0.1, 0.17, -0.25);
  add(g, boxGeo(0.064, 0.22, 0.025), M.rubber, 0, -0.05, 0.475);
  add(g, boxGeo(0.05, 0.03, 0.12), M.polymer, 0, 0.05, 0.28);
  add(g, boxGeo(0.052, 0.1, 0.09), M.polymer, 0, -0.1, -0.06);
  tube(g, 0.008, 0.008, 0.06, M.metalMid, 0.05, 0.04, 0.06).rotation.set(0, 0, PI / 2);
  add(g, new THREE.SphereGeometry(0.014, 6, 5), M.metalMid, 0.082, 0.035, 0.06);
  tube(g, 0.006, 0.006, 0.25, M.metalDark, -0.022, -0.055, -0.56);
  tube(g, 0.006, 0.006, 0.25, M.metalDark, 0.022, -0.055, -0.56);
  scope(g, 0.115, -0.07, 0.34, 0.021);
  g.userData.sight = new THREE.Vector3(0, 0.115, 0.12);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, -1.05);
  g.userData.hands = { right: new THREE.Vector3(0, -0.1, 0.17), left: new THREE.Vector3(0, -0.05, -0.4) };
  return g;
}

function buildSemiSniper(skin) {
  const g = new THREE.Group();
  add(g, boxGeo(0.07, 0.09, 0.36), skin, 0, 0, -0.02);
  add(g, boxGeo(0.07, 0.076, 0.36), skin, 0, 0.004, -0.39);
  for (let i = 0; i < 5; i++) add(g, boxGeo(0.073, 0.014, 0.03), M.polymer, 0, 0.02, -0.27 - i * 0.06);
  tube(g, 0.014, 0.014, 0.3, M.metalDark, 0, 0.01, -0.72);
  tube(g, 0.02, 0.02, 0.07, M.metalDark, 0, 0.01, -0.89, 6);
  add(g, boxGeo(0.05, 0.14, 0.08), M.polymer, 0, -0.11, -0.06, 0.08);
  add(g, boxGeo(0.045, 0.13, 0.055), M.polymer, 0, -0.095, 0.1, -0.35);
  add(g, boxGeo(0.034, 0.045, 0.16), M.metalDark, 0, 0.005, 0.22);
  add(g, boxGeo(0.055, 0.11, 0.12), skin, 0, -0.02, 0.33);
  add(g, boxGeo(0.058, 0.13, 0.02), M.rubber, 0, -0.025, 0.4);
  add(g, boxGeo(0.052, 0.022, 0.5), M.metalDark, 0, 0.056, -0.12);
  scope(g, 0.108, -0.06, 0.28, 0.018);
  g.userData.sight = new THREE.Vector3(0, 0.108, 0.1);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, -0.93);
  g.userData.hands = { right: new THREE.Vector3(0, -0.085, 0.1), left: new THREE.Vector3(0, -0.02, -0.42) };
  return g;
}

const BUILDERS = {
  ar: buildAR,
  smg: buildSMG,
  shotgun: buildShotgun,
  sniper: buildSniper,
  semisniper: buildSemiSniper,
};

export function buildWeapon(weaponId, item = null) {
  const skin = skinMaterial(weaponId, item);
  const g = (BUILDERS[weaponId] || buildAR)(skin);
  g.userData.weaponId = weaponId;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
    }
  });
  return g;
}

function limb(from, to, thickness, material) {
  const len = from.distanceTo(to);
  const geo = boxGeo(thickness, thickness, len);
  geo.translate(0, 0, len / 2);
  const m = new THREE.Mesh(geo, material);
  m.position.copy(from);
  m.lookAt(to);
  return m;
}

// First-person arms attached to a weapon group (weapon must be un-parented).
export function attachArms(weapon) {
  const hands = weapon.userData.hands;
  const rShoulder = new THREE.Vector3(0.16, -0.36, 0.62);
  const lShoulder = new THREE.Vector3(-0.28, -0.38, 0.3);
  const rWrist = hands.right.clone().add(new THREE.Vector3(0.035, -0.02, 0.06));
  const lWrist = hands.left.clone().add(new THREE.Vector3(-0.045, -0.03, 0.03));
  const arms = new THREE.Group();
  arms.add(limb(rShoulder, rWrist, 0.085, M.sleeve));
  arms.add(limb(lShoulder, lWrist, 0.08, M.sleeve));
  const rg = add(arms, boxGeo(0.06, 0.075, 0.1), M.glove, hands.right.x + 0.02, hands.right.y - 0.005, hands.right.z + 0.02, -0.3);
  rg.rotation.y = 0.1;
  add(arms, boxGeo(0.07, 0.05, 0.1), M.glove, hands.left.x - 0.015, hands.left.y - 0.02, hands.left.z, 0, 0.2, 0.4);
  weapon.add(arms);
  weapon.userData.arms = arms;
  return arms;
}

// Third-person soldier. Root at the feet, facing -Z.
export class CharacterModel {
  constructor(teamColor = 0xff4a4a, weaponId = 'ar', item = null) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const team = mat(teamColor);
    const teamDark = mat(new THREE.Color(teamColor).multiplyScalar(0.55));
    const pants = mat(0x3b4048);
    const shirt = mat(0x4a5058);
    const boot = mat(0x1d1e21);
    this.teamMat = team;

    this.hips = new THREE.Group();
    this.hips.position.y = 0.93;
    this.body.add(this.hips);

    const leg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.12, 0, 0);
      add(hip, boxGeo(0.17, 0.46, 0.19), pants, 0, -0.22, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.44;
      add(knee, boxGeo(0.15, 0.42, 0.17), pants, 0, -0.2, 0);
      add(knee, boxGeo(0.17, 0.1, 0.27), boot, 0, -0.44, -0.04);
      hip.add(knee);
      this.hips.add(hip);
      return { hip, knee };
    };
    this.legL = leg(-1);
    this.legR = leg(1);

    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    add(this.torso, boxGeo(0.44, 0.58, 0.25), shirt, 0, 0.3, 0);
    add(this.torso, boxGeo(0.47, 0.4, 0.29), team, 0, 0.33, 0);
    add(this.torso, boxGeo(0.14, 0.12, 0.05), teamDark, -0.1, 0.3, -0.16);
    add(this.torso, boxGeo(0.14, 0.12, 0.05), teamDark, 0.1, 0.3, -0.16);
    add(this.torso, boxGeo(0.3, 0.3, 0.1), teamDark, 0, 0.35, 0.18);

    this.neck = new THREE.Group();
    this.neck.position.y = 0.62;
    this.torso.add(this.neck);
    this.head = new THREE.Group();
    this.head.position.y = 0.14;
    this.neck.add(this.head);
    add(this.head, boxGeo(0.25, 0.27, 0.25), M.skin, 0, 0, 0);
    add(this.head, boxGeo(0.29, 0.12, 0.29), teamDark, 0, 0.13, 0.01);
    add(this.head, boxGeo(0.31, 0.03, 0.33), teamDark, 0, 0.075, -0.01);
    add(this.head, boxGeo(0.23, 0.06, 0.03), mat(0x111111), 0, 0.02, -0.13);
    add(this.head, boxGeo(0.2, 0.05, 0.02), mat(0x5ad1ff, { emissive: 0x1a5570 }), 0, 0.022, -0.145);

    // arms: two-bone IK onto the weapon's grip and handguard (see solveArms)
    const arm = (side, foreLen) => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.27, 0.5, -0.02);
      this.torso.add(upper);
      add(upper, boxGeo(0.13, 0.32, 0.14), shirt, 0, -0.14, 0);
      const fore = new THREE.Group();
      fore.position.y = -0.3;
      add(fore, boxGeo(0.12, foreLen, 0.13), shirt, 0, -foreLen / 2 + 0.02, 0);
      add(fore, boxGeo(0.12, 0.1, 0.12), M.glove, 0, -foreLen, 0);
      upper.add(fore);
      return { upper, fore, a: 0.3, b: foreLen };
    };
    this.armRig = { R: arm(1, 0.32), L: arm(-1, 0.36) };
    this.armR = this.armRig.R.upper;
    this.armL = this.armRig.L.upper;

    this.weaponMount = new THREE.Group();
    this.weaponMount.position.set(0.06, 0.42, -0.2);
    this.torso.add(this.weaponMount);
    this.setWeapon(weaponId, item);

    this.walkPhase = 0;
    this.deathT = -1;
    this.deathDir = 1;
    this.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
      }
    });
  }

  setWeapon(weaponId, item = null) {
    if (this.weapon) this.weaponMount.remove(this.weapon);
    this.weapon = buildWeapon(weaponId, item);
    this.weaponMount.add(this.weapon);
    this.weaponId = weaponId;
    const hands = this.weapon.userData.hands;
    this.solveArm(this.armRig.R, hands.right.clone().add(this.weaponMount.position), new THREE.Vector3(0.7, -1, 0.3));
    this.solveArm(this.armRig.L, hands.left.clone().add(this.weaponMount.position), new THREE.Vector3(-0.8, -1, 0.1));
  }

  // Two-bone IK in torso space. Bones hang along -Y in their rest pose.
  solveArm(rig, target, pole) {
    const S = rig.upper.position.clone();
    const toT = target.clone().sub(S);
    const a = rig.a;
    const b = rig.b;
    const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, toT.length()));
    const u = toT.normalize();
    const p = pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const cosA = (a * a + d * d - b * b) / (2 * a * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const E = S.clone().add(u.clone().multiplyScalar(a * cosA)).add(p.multiplyScalar(a * sinA));
    const T = S.clone().add(u.clone().multiplyScalar(d));
    const down = new THREE.Vector3(0, -1, 0);
    rig.upper.quaternion.setFromUnitVectors(down, E.clone().sub(S).normalize());
    const local = T.clone().sub(E).normalize().applyQuaternion(rig.upper.quaternion.clone().invert());
    rig.fore.quaternion.setFromUnitVectors(down, local);
    rig.restQ = rig.upper.quaternion.clone();
  }

  setHeadScale(s) {
    this.head.scale.setScalar(s);
  }

  // state: { speed, onGround, crouch (0-1), slide, pitch, dead }
  update(dt, s) {
    if (s.dead) {
      if (this.deathT < 0) {
        this.deathT = 0;
        this.deathDir = Math.random() < 0.5 ? 1 : -1;
      }
      this.deathT += dt;
      const t = Math.min(1, this.deathT / 0.45);
      const e = 1 - (1 - t) * (1 - t);
      this.body.rotation.x = -e * (PI / 2) * 0.96;
      this.body.rotation.z = e * 0.3 * this.deathDir;
      this.body.position.y = e * 0.15;
      this.hips.position.y = 0.93 - e * 0.2;
      if (this.deathT > 3) this.body.position.y = 0.15 - (this.deathT - 3) * 0.4;
      return;
    }
    if (this.deathT >= 0) {
      this.deathT = -1;
      this.body.rotation.set(0, 0, 0);
      this.body.position.y = 0;
    }
    const crouch = s.crouch || 0;
    const moving = s.onGround && s.speed > 0.5 && !s.slide;
    this.walkPhase += dt * (moving ? Math.min(14, 4 + s.speed * 1.4) : 0);
    const swing = moving ? Math.sin(this.walkPhase) * Math.min(0.7, s.speed * 0.1) : 0;
    let hipL = swing;
    let hipR = -swing;
    let kneeL = moving ? -Math.max(0, -Math.sin(this.walkPhase)) * 0.9 : 0;
    let kneeR = moving ? -Math.max(0, Math.sin(this.walkPhase)) * 0.9 : 0;
    let hipsY = 0.93 + (moving ? Math.abs(Math.cos(this.walkPhase)) * 0.04 : 0);
    let lean = 0;
    if (crouch > 0 && !s.slide) {
      hipL += 0.9 * crouch;
      hipR += 0.5 * crouch;
      kneeL -= 1.6 * crouch;
      kneeR -= 1.1 * crouch;
      hipsY -= 0.38 * crouch;
    }
    if (s.slide) {
      hipL = 1.4;
      hipR = 0.6;
      kneeL = -0.1;
      kneeR = -1.6;
      hipsY = 0.45;
      lean = 0.35;
    }
    if (!s.onGround && !s.slide) {
      hipL = 0.6;
      hipR = -0.1;
      kneeL = -1.0;
      kneeR = -0.6;
    }
    const k = 1 - Math.exp(-dt * 18);
    this.legL.hip.rotation.x += (hipL - this.legL.hip.rotation.x) * k;
    this.legR.hip.rotation.x += (hipR - this.legR.hip.rotation.x) * k;
    this.legL.knee.rotation.x += (kneeL - this.legL.knee.rotation.x) * k;
    this.legR.knee.rotation.x += (kneeR - this.legR.knee.rotation.x) * k;
    this.hips.position.y += (hipsY - this.hips.position.y) * k;
    this.torso.rotation.x += (lean + (s.pitch || 0) * 0.45 - this.torso.rotation.x) * k;
    this.neck.rotation.x = (s.pitch || 0) * 0.5;
  }
}

export function buildDogTag(color = 0xffd23f) {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.45), flatShading: true });
  add(g, boxGeo(0.16, 0.24, 0.025), m, 0, 0, 0);
  add(g, boxGeo(0.16, 0.24, 0.025), m, 0.05, -0.03, 0.03, 0, 0, 0.3);
  add(g, new THREE.TorusGeometry(0.1, 0.008, 4, 10), M.metalMid, 0, 0.18, 0);
  return g;
}
