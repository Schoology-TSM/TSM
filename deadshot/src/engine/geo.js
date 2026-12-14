// Merges flat-shaded low-poly primitives into one vertex-coloured BufferGeometry.

import * as THREE from '../../vendor/three/three.module.js';

const tmpColor = new THREE.Color();
const tmpMat = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpScale = new THREE.Vector3();
const tmpPos = new THREE.Vector3();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vc = new THREE.Vector3();
const cb = new THREE.Vector3();
const ab = new THREE.Vector3();

// Deterministic hash noise so rebuilt maps look identical.
export function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function matrixFrom(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  tmpEuler.set(rx, ry, rz);
  tmpQuat.setFromEuler(tmpEuler);
  tmpPos.set(x, y, z);
  tmpScale.set(sx, sy, sz);
  return new THREE.Matrix4().compose(tmpPos, tmpQuat, tmpScale);
}

export class GeoBuilder {
  constructor(rng = makeRng(7)) {
    this.pos = [];
    this.norm = [];
    this.col = [];
    this.rng = rng;
  }

  get empty() {
    return this.pos.length === 0;
  }

  pushTri(a, b, c, color, shade = 1) {
    cb.subVectors(c, b);
    ab.subVectors(a, b);
    cb.cross(ab).normalize();
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) {
      this.norm.push(cb.x, cb.y, cb.z);
      this.col.push(color.r * shade, color.g * shade, color.b * shade);
    }
  }

  // color: hex number or THREE.Color; jitter: random brightness variation per face
  addBox(x0, y0, z0, x1, y1, z1, color, jitter = 0.06) {
    const c = color instanceof THREE.Color ? color : tmpColor.set(color);
    const base = c.clone();
    const faces = [
      // [corner indices] using (x,y,z) choose min/max
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], // +x
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], // -x
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], // +y
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], // -y
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], // +z
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], // -z
    ];
    for (const f of faces) {
      const shade = 1 + (this.rng() - 0.5) * 2 * jitter;
      va.set(...f[0]);
      vb.set(...f[1]);
      vc.set(...f[2]);
      this.pushTri(va, vb, vc, base, shade);
      va.set(...f[0]);
      vb.set(...f[2]);
      vc.set(...f[3]);
      this.pushTri(va, vb, vc, base, shade);
    }
  }

  // Box by centre and size, optionally rotated about Y.
  addBoxC(cx, cy, cz, sx, sy, sz, color, ry = 0, jitter = 0.06) {
    if (!ry) {
      this.addBox(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, color, jitter);
      return;
    }
    this.addGeometry(new THREE.BoxGeometry(sx, sy, sz), matrixFrom(cx, cy, cz, 0, ry, 0), color, jitter);
  }

  addGeometry(geometry, matrix, color, jitter = 0.08, perVertexJitter = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.attributes.position;
    const c = color instanceof THREE.Color ? color.clone() : new THREE.Color(color);
    const vcAttr = g.attributes.color;
    for (let i = 0; i < p.count; i += 3) {
      va.fromBufferAttribute(p, i).applyMatrix4(matrix || tmpMat.identity());
      vb.fromBufferAttribute(p, i + 1).applyMatrix4(matrix || tmpMat.identity());
      vc.fromBufferAttribute(p, i + 2).applyMatrix4(matrix || tmpMat.identity());
      let shade = 1 + (this.rng() - 0.5) * 2 * jitter;
      if (perVertexJitter) shade = 1 + (hash2(va.x + vb.x, va.z + vc.z) - 0.5) * 2 * jitter;
      if (vcAttr) {
        tmpColor.fromBufferAttribute(vcAttr, i);
        this.pushTri(va, vb, vc, tmpColor, shade);
      } else {
        this.pushTri(va, vb, vc, c, shade);
      }
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }

  toGeometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }

  build(material) {
    const mesh = new THREE.Mesh(this.toGeometry(), material);
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

export const litMaterial = () => new THREE.MeshLambertMaterial({ vertexColors: true });
export const unlitMaterial = () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, toneMapped: false });
