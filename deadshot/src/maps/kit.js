// Shared helpers for building maps: every solid() adds both a merged low-poly
// visual and a physics collider.

import * as THREE from '../../vendor/three/three.module.js';
import { GeoBuilder, litMaterial, unlitMaterial, matrixFrom, makeRng, hash2 } from '../engine/geo.js';

export class MapKit {
  constructor(world, seed = 1) {
    this.world = world;
    this.rng = makeRng(seed);
    this.lit = new GeoBuilder(makeRng(seed + 1));
    this.flat = new GeoBuilder(makeRng(seed + 2));
    this.glow = new GeoBuilder(makeRng(seed + 3));
    this.spawns = [];
    this.domPoints = [];
    this.hardpoints = [];
    this.lights = [];
    this.surface = 'hard';
  }

  r(a = 0, b = 1) {
    return a + (b - a) * this.rng();
  }

  collider(x0, y0, z0, x1, y1, z1, tag) {
    return this.world.addBox(x0, y0, z0, x1, y1, z1, tag);
  }

  solid(x0, y0, z0, x1, y1, z1, color, jitter = 0.05) {
    this.lit.addBox(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), color, jitter);
    return this.collider(x0, y0, z0, x1, y1, z1);
  }

  deco(x0, y0, z0, x1, y1, z1, color, jitter = 0.05) {
    this.lit.addBox(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), color, jitter);
  }

  glowBox(x0, y0, z0, x1, y1, z1, color) {
    this.glow.addBox(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), color, 0);
  }

  // centre/size helper
  block(cx, cy, cz, sx, sy, sz, color, collide = true) {
    const f = collide ? this.solid : this.deco;
    return f.call(this, cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, color);
  }

  spawn(x, z, team = null) {
    this.spawns.push({ x, z, team });
  }

  dom(name, x, z, r = 4) {
    this.domPoints.push({ name, x, z, r });
  }

  hp(x, z, r = 5) {
    this.hardpoints.push({ x, z, r });
  }

  pointLight(x, y, z, color, intensity = 20, distance = 18) {
    this.lights.push({ x, y, z, color, intensity, distance });
  }

  flatGround(x0, z0, x1, z1, color, y = 0, tiles = 8) {
    // tiled so vertex colours vary a little
    const sx = (x1 - x0) / tiles;
    const sz = (z1 - z0) / tiles;
    const base = new THREE.Color(color);
    for (let i = 0; i < tiles; i++) {
      for (let j = 0; j < tiles; j++) {
        const c = base.clone().multiplyScalar(0.94 + hash2(i * 3.1, j * 7.7) * 0.1);
        this.flat.addBox(x0 + i * sx, y - 0.5, z0 + j * sz, x0 + (i + 1) * sx, y, z0 + (j + 1) * sz, c, 0.01);
      }
    }
  }

  // Heightfield terrain mesh (physics uses world.heightAt directly).
  terrain(x0, z0, x1, z1, res, heightFn, colorFn) {
    const dx = (x1 - x0) / res;
    const dz = (z1 - z0) / res;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < res; i++) {
      for (let j = 0; j < res; j++) {
        const xa = x0 + i * dx;
        const xb = xa + dx;
        const za = z0 + j * dz;
        const zb = za + dz;
        const h00 = heightFn(xa, za);
        const h10 = heightFn(xb, za);
        const h01 = heightFn(xa, zb);
        const h11 = heightFn(xb, zb);
        const cx = xa + dx / 2;
        const cz = za + dz / 2;
        col.set(colorFn(cx, cz, (h00 + h11) / 2, 0));
        a.set(xa, h00, za);
        b.set(xa, h01, zb);
        c.set(xb, h10, za);
        this.flat.pushTri(a, b, c, col, 0.95 + hash2(cx, cz) * 0.1);
        col.set(colorFn(cx, cz, (h00 + h11) / 2, 1));
        a.set(xb, h10, za);
        b.set(xa, h01, zb);
        c.set(xb, h11, zb);
        this.flat.pushTri(a, b, c, col, 0.95 + hash2(cz, cx) * 0.1);
      }
    }
  }

  // Axis-aligned wall from (x0,z0) to (x1,z1) with optional door gaps [[from,to],...]
  // measured along the wall from its start.
  wall(x0, z0, x1, z1, h, t, color, gaps = [], y = 0, doorH = 2.6) {
    const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const start = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
    const fixed = alongX ? z0 : x0;
    const sorted = gaps.slice().sort((p, q) => p[0] - q[0]);
    let cur = 0;
    const seg = (a, b, y0, y1) => {
      if (b - a < 0.01) return;
      if (alongX) this.solid(start + a, y + y0, fixed - t / 2, start + b, y + y1, fixed + t / 2, color);
      else this.solid(fixed - t / 2, y + y0, start + a, fixed + t / 2, y + y1, start + b, color);
    };
    for (const [g0, g1] of sorted) {
      seg(cur, g0, 0, h);
      if (doorH < h) seg(g0, g1, doorH, h);
      cur = g1;
    }
    seg(cur, len, 0, h);
  }

  // Hollow building. doors: { n:[offset...], s:[], e:[], w:[] } offsets from wall centre.
  building(cx, cz, w, d, h, opts = {}) {
    const t = opts.thick || 0.3;
    const color = opts.color || 0xb9b2a4;
    const dw = opts.doorWidth || 2.0;
    const doors = opts.doors || {};
    const y = opts.y || 0;
    const gapsFor = (list, len) => (list || []).map((o) => [len / 2 + o - dw / 2, len / 2 + o + dw / 2]);
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    this.wall(x0, z0, x1, z0, h, t, color, gapsFor(doors.n, w), y, opts.doorH);
    this.wall(x0, z1, x1, z1, h, t, color, gapsFor(doors.s, w), y, opts.doorH);
    this.wall(x0, z0 + t / 2, x0, z1 - t / 2, h, t, color, gapsFor(doors.w, d - t).map(([a, b]) => [a, b]), y, opts.doorH);
    this.wall(x1, z0 + t / 2, x1, z1 - t / 2, h, t, color, gapsFor(doors.e, d - t), y, opts.doorH);
    if (opts.floor !== false) this.deco(x0 + t / 2, y, z0 + t / 2, x1 - t / 2, y + 0.04, z1 - t / 2, opts.floorColor || 0x6d665c, 0.02);
    // trim band
    if (opts.trim) {
      this.deco(x0 - 0.05, y + h - 0.35, z0 - 0.05, x1 + 0.05, y + h, z0 + 0.05, opts.trim);
      this.deco(x0 - 0.05, y + h - 0.35, z1 - 0.05, x1 + 0.05, y + h, z1 + 0.05, opts.trim);
    }
    if (opts.windows) this.windows(cx, cz, w, d, h, y, opts.windowColor || 0x3b4a5a, doors, dw);
    const roofColor = opts.roofColor || 0x7a4a3a;
    if (opts.roof === 'pitched') {
      this.solid(x0, y + h, z0, x1, y + h + 0.2, z1, roofColor);
      this.pitchedRoof(x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4, y + h + 0.2, opts.roofHeight || Math.min(w, d) * 0.35, roofColor, w >= d);
    } else if (opts.roof !== 'none') {
      this.solid(x0 - 0.1, y + h, z0 - 0.1, x1 + 0.1, y + h + 0.35, z1 + 0.1, roofColor);
    }
  }

  windows(cx, cz, w, d, h, y, color, doors, dw) {
    const rows = h > 5 ? [1.6, 4.4] : [1.6];
    const place = (len, fn, doorList = []) => {
      const n = Math.floor(len / 3.2);
      for (let i = 0; i < n; i++) {
        const o = -len / 2 + (i + 0.5) * (len / n);
        if (doorList.some((dOff) => Math.abs(dOff - o) < dw)) continue;
        for (const ry of rows) if (ry + 1.2 < h) fn(o, y + ry);
      }
    };
    const s = 0.06;
    place(w, (o, wy) => this.deco(cx + o - 0.55, wy, cz - d / 2 - s, cx + o + 0.55, wy + 1.1, cz - d / 2 + 0.02, color, 0.02), doors.n);
    place(w, (o, wy) => this.deco(cx + o - 0.55, wy, cz + d / 2 - 0.02, cx + o + 0.55, wy + 1.1, cz + d / 2 + s, color, 0.02), doors.s);
    place(d, (o, wy) => this.deco(cx - w / 2 - s, wy, cz + o - 0.55, cx - w / 2 + 0.02, wy + 1.1, cz + o + 0.55, color, 0.02), doors.w);
    place(d, (o, wy) => this.deco(cx + w / 2 - 0.02, wy, cz + o - 0.55, cx + w / 2 + s, wy + 1.1, cz + o + 0.55, color, 0.02), doors.e);
  }

  pitchedRoof(x0, z0, x1, z1, y, rh, color, ridgeAlongX) {
    const g = new THREE.BufferGeometry();
    let v;
    if (ridgeAlongX) {
      const zm = (z0 + z1) / 2;
      v = [
        x0, y, z0, x0, y + rh, zm, x1, y + rh, zm, x0, y, z0, x1, y + rh, zm, x1, y, z0,
        x1, y, z1, x1, y + rh, zm, x0, y + rh, zm, x1, y, z1, x0, y + rh, zm, x0, y, z1,
        x0, y, z1, x0, y + rh, zm, x0, y, z0, x1, y, z0, x1, y + rh, zm, x1, y, z1,
      ];
    } else {
      const xm = (x0 + x1) / 2;
      v = [
        x0, y, z1, xm, y + rh, z1, xm, y + rh, z0, x0, y, z1, xm, y + rh, z0, x0, y, z0,
        x1, y, z0, xm, y + rh, z0, xm, y + rh, z1, x1, y, z0, xm, y + rh, z1, x1, y, z1,
        x0, y, z0, xm, y + rh, z0, x1, y, z0, x1, y, z1, xm, y + rh, z1, x0, y, z1,
      ];
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.lit.addGeometry(g, null, color, 0.04);
  }

  // dir: 'px' | 'nx' | 'pz' | 'nz' — direction you walk while climbing.
  stairs(x, z, dir, width, rise, run, color, y = 0) {
    const steps = Math.max(2, Math.ceil(rise / 0.3));
    const sh = rise / steps;
    const sr = run / steps;
    for (let i = 0; i < steps; i++) {
      const top = y + sh * (i + 1);
      const a = sr * i;
      const b = sr * (i + 1);
      if (dir === 'px') this.solid(x + a, y, z - width / 2, x + b, top, z + width / 2, color, 0.03);
      if (dir === 'nx') this.solid(x - b, y, z - width / 2, x - a, top, z + width / 2, color, 0.03);
      if (dir === 'pz') this.solid(x - width / 2, y, z + a, x + width / 2, top, z + b, color, 0.03);
      if (dir === 'nz') this.solid(x - width / 2, y, z - b, x + width / 2, top, z - a, color, 0.03);
    }
  }

  platform(x0, z0, x1, z1, y, color, opts = {}) {
    const th = opts.thick || 0.3;
    this.solid(x0, y - th, z0, x1, y, z1, color);
    const post = opts.postColor || 0x3b3e44;
    if (opts.supports !== false) {
      const ps = 0.35;
      const xs = [x0 + ps, x1 - ps];
      const zs = [z0 + ps, z1 - ps];
      const spanX = Math.abs(x1 - x0);
      const spanZ = Math.abs(z1 - z0);
      if (spanX > 10) xs.push((x0 + x1) / 2);
      if (spanZ > 10) zs.push((z0 + z1) / 2);
      for (const px of xs) for (const pz of zs) this.solid(px - ps / 2, opts.baseY || 0, pz - ps / 2, px + ps / 2, y - th, pz + ps / 2, post);
    }
    if (opts.rails) {
      const rc = opts.railColor || 0xd9b43a;
      const rh = 1.0;
      const skip = opts.railSkip || [];
      if (!skip.includes('n')) this.solid(x0, y, z0, x1, y + rh, z0 + 0.08, rc);
      if (!skip.includes('s')) this.solid(x0, y, z1 - 0.08, x1, y + rh, z1, rc);
      if (!skip.includes('w')) this.solid(x0, y, z0, x0 + 0.08, y + rh, z1, rc);
      if (!skip.includes('e')) this.solid(x1 - 0.08, y, z0, x1, y + rh, z1, rc);
    }
  }

  crate(x, z, s = 1.2, y = 0, color = 0x9a6b3c) {
    this.solid(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, color, 0.07);
    const dark = new THREE.Color(color).multiplyScalar(0.7);
    const e = 0.03;
    // frame planks
    this.deco(x - s / 2 - e, y, z - s / 2 - e, x + s / 2 + e, y + 0.1, z + s / 2 + e, dark);
    this.deco(x - s / 2 - e, y + s - 0.1, z - s / 2 - e, x + s / 2 + e, y + s, z + s / 2 + e, dark);
  }

  crateStack(x, z, layout = [2, 1], s = 1.2, color) {
    let y = 0;
    for (let level = 0; level < layout.length; level++) {
      const n = layout[level];
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * s;
        this.crate(x + off, z + (level % 2) * 0.1, s, y, color);
      }
      y += s;
    }
  }

  barrel(x, z, y = 0, color = 0x2f6fb0, r = 0.42, h = 1.1) {
    this.lit.addGeometry(new THREE.CylinderGeometry(r, r, h, 10), matrixFrom(x, y + h / 2, z), color, 0.05);
    this.lit.addGeometry(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.06, 10), matrixFrom(x, y + h * 0.33, z), new THREE.Color(color).multiplyScalar(0.7), 0);
    this.lit.addGeometry(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.06, 10), matrixFrom(x, y + h * 0.66, z), new THREE.Color(color).multiplyScalar(0.7), 0);
    const c = r * 0.85;
    this.collider(x - c, y, z - c, x + c, y + h, z + c);
  }

  container(x, z, alongX = true, color = 0xb5452f, len = 6.1, wid = 2.45, h = 2.6, y = 0) {
    const hx = alongX ? len / 2 : wid / 2;
    const hz = alongX ? wid / 2 : len / 2;
    this.solid(x - hx, y, z - hz, x + hx, y + h, z + hz, color, 0.04);
    const dark = new THREE.Color(color).multiplyScalar(0.75);
    const ribs = Math.floor(len / 0.6);
    for (let i = 1; i < ribs; i++) {
      const o = -len / 2 + i * (len / ribs);
      if (alongX) {
        this.deco(x + o - 0.05, y + 0.1, z - hz - 0.05, x + o + 0.05, y + h - 0.1, z - hz, dark, 0);
        this.deco(x + o - 0.05, y + 0.1, z + hz, x + o + 0.05, y + h - 0.1, z + hz + 0.05, dark, 0);
      } else {
        this.deco(x - hx - 0.05, y + 0.1, z + o - 0.05, x - hx, y + h - 0.1, z + o + 0.05, dark, 0);
        this.deco(x + hx, y + 0.1, z + o - 0.05, x + hx + 0.05, y + h - 0.1, z + o + 0.05, dark, 0);
      }
    }
    this.deco(x - hx - 0.03, y + h - 0.12, z - hz - 0.03, x + hx + 0.03, y + h, z + hz + 0.03, dark, 0);
  }

  pine(x, z, s = 1, y = 0, snowy = false) {
    const trunk = 0x5a3b24;
    const leaf = snowy ? 0x3d5e4a : 0x2f5a35;
    this.lit.addGeometry(new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 1.6 * s, 6), matrixFrom(x, y + 0.8 * s, z), trunk);
    const layers = 3;
    for (let i = 0; i < layers; i++) {
      const ly = y + (1.2 + i * 1.25) * s;
      const rad = (1.9 - i * 0.45) * s;
      const hh = 2.0 * s;
      this.lit.addGeometry(new THREE.ConeGeometry(rad, hh, 7), matrixFrom(x, ly + hh / 2, z, 0, i * 0.7, 0), leaf, 0.1);
      if (snowy) this.lit.addGeometry(new THREE.ConeGeometry(rad * 0.55, hh * 0.45, 7), matrixFrom(x, ly + hh * 0.78, z, 0, i * 0.7, 0), 0xf2f6fa, 0.04);
    }
    const c = 0.3 * s;
    this.collider(x - c, y, z - c, x + c, y + 5 * s, z + c);
  }

  broadleaf(x, z, s = 1, y = 0, color = 0x4f7d3a) {
    this.lit.addGeometry(new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 2.6 * s, 6), matrixFrom(x, y + 1.3 * s, z), 0x5c4028);
    this.lit.addGeometry(new THREE.IcosahedronGeometry(1.8 * s, 0), matrixFrom(x, y + 3.6 * s, z, this.r(0, 3), this.r(0, 3), 0), color, 0.12);
    this.lit.addGeometry(new THREE.IcosahedronGeometry(1.2 * s, 0), matrixFrom(x + 0.9 * s, y + 3.0 * s, z + 0.4 * s, this.r(0, 3), 0, 0), new THREE.Color(color).multiplyScalar(0.85), 0.12);
    const c = 0.32 * s;
    this.collider(x - c, y, z - c, x + c, y + 2.6 * s, z + c);
  }

  cypress(x, z, s = 1, y = 0) {
    this.lit.addGeometry(new THREE.CylinderGeometry(0.15, 0.2, 1.2 * s, 5), matrixFrom(x, y + 0.6 * s, z), 0x5a3b24);
    this.lit.addGeometry(new THREE.ConeGeometry(0.9 * s, 6.5 * s, 7), matrixFrom(x, y + 4.2 * s, z), 0x2d4d2a, 0.1);
    this.collider(x - 0.3, y, z - 0.3, x + 0.3, y + 5 * s, z + 0.3);
  }

  rock(x, z, s = 1, y = 0, color = 0x8a8a86, collide = true) {
    const g = new THREE.DodecahedronGeometry(s, 0);
    this.lit.addGeometry(g, matrixFrom(x, y + s * 0.45, z, this.r(0, 3), this.r(0, 3), this.r(0, 3), 1.2, 0.8, 1), color, 0.12);
    if (collide) {
      const c = s * 0.8;
      this.collider(x - c * 1.1, y - 1, z - c, x + c * 1.1, y + s * 1.05, z + c);
    }
  }

  // Horizontal pipe along X or Z.
  pipe(x0, z0, x1, z1, y, r, color, collide = true) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const m = alongX ? matrixFrom(cx, y, cz, 0, 0, Math.PI / 2) : matrixFrom(cx, y, cz, Math.PI / 2, 0, 0);
    this.lit.addGeometry(new THREE.CylinderGeometry(r, r, len, 8), m, color, 0.05);
    if (collide) {
      if (alongX) this.collider(Math.min(x0, x1), y - r, cz - r, Math.max(x0, x1), y + r, cz + r);
      else this.collider(cx - r, y - r, Math.min(z0, z1), cx + r, y + r, Math.max(z0, z1));
    }
  }

  vpipe(x, z, y0, y1, r, color, collide = true) {
    this.lit.addGeometry(new THREE.CylinderGeometry(r, r, y1 - y0, 8), matrixFrom(x, (y0 + y1) / 2, z), color, 0.05);
    if (collide) this.collider(x - r, y0, z - r, x + r, y1, z + r);
  }

  tank(x, z, r, h, color = 0xd8dbe0, y = 0) {
    this.lit.addGeometry(new THREE.CylinderGeometry(r, r, h, 14), matrixFrom(x, y + h / 2, z), color, 0.04);
    this.lit.addGeometry(new THREE.SphereGeometry(r, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2), matrixFrom(x, y + h, z, 0, 0, 0, 1, 0.35, 1), color, 0.04);
    const band = new THREE.Color(color).multiplyScalar(0.8);
    for (const by of [0.25, 0.6]) this.lit.addGeometry(new THREE.CylinderGeometry(r + 0.04, r + 0.04, 0.2, 14), matrixFrom(x, y + h * by, z), band, 0);
    const c = r * 0.86;
    this.collider(x - c, y, z - c, x + c, y + h + r * 0.3, z + c);
    const c2 = r * 0.6;
    this.collider(x - r, y, z - c2, x + r, y + h, z + c2);
    this.collider(x - c2, y, z - r, x + c2, y + h, z + r);
  }

  lamp(x, z, h = 5, color = 0x3a3d42, lightColor = 0xfff1c4, y = 0) {
    this.solid(x - 0.1, y, z - 0.1, x + 0.1, y + h, z + 0.1, color);
    this.deco(x - 0.1, y + h - 0.1, z - 0.1, x + 0.9, y + h, z + 0.1, color);
    this.glowBox(x + 0.5, y + h - 0.22, z - 0.15, x + 0.95, y + h - 0.1, z + 0.15, lightColor);
  }

  fence(x0, z0, x1, z1, h = 1.1, color = 0x7a5a3a, collide = true) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const n = Math.max(1, Math.round(len / 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      this.deco(px - 0.07, 0, pz - 0.07, px + 0.07, h, pz + 0.07, color);
    }
    for (const ry of [h * 0.4, h * 0.85]) {
      if (alongX) this.deco(Math.min(x0, x1), ry - 0.06, z0 - 0.03, Math.max(x0, x1), ry + 0.06, z0 + 0.03, color);
      else this.deco(x0 - 0.03, ry - 0.06, Math.min(z0, z1), x0 + 0.03, ry + 0.06, Math.max(z0, z1), color);
    }
    if (collide) {
      if (alongX) this.collider(Math.min(x0, x1), 0, z0 - 0.08, Math.max(x0, x1), h, z0 + 0.08);
      else this.collider(x0 - 0.08, 0, Math.min(z0, z1), x0 + 0.08, h, Math.max(z0, z1));
    }
  }

  car(x, z, alongX = true, color = 0x9c2f2f, snowy = false) {
    const L = 4.2;
    const W = 1.8;
    const hx = alongX ? L / 2 : W / 2;
    const hz = alongX ? W / 2 : L / 2;
    this.solid(x - hx, 0.3, z - hz, x + hx, 1.1, z + hz, color);
    const cabX = alongX ? L * 0.28 : W / 2 - 0.1;
    const cabZ = alongX ? W / 2 - 0.1 : L * 0.28;
    this.solid(x - cabX, 1.1, z - cabZ, x + cabX, 1.75, z + cabZ, snowy ? 0xf0f4f8 : 0x2c3440);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const wx = alongX ? x + sx * L * 0.32 : x + sx * (W / 2);
        const wz = alongX ? z + sz * (W / 2) : z + sz * L * 0.32;
        this.lit.addGeometry(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 8), alongX ? matrixFrom(wx, 0.34, wz, Math.PI / 2, 0, 0) : matrixFrom(wx, 0.34, wz, 0, 0, Math.PI / 2), 0x151515, 0);
      }
    }
    this.collider(x - hx, 0, z - hz, x + hx, 0.3, z + hz);
    if (snowy) this.deco(x - hx + 0.1, 1.1, z - hz + 0.1, x + hx - 0.1, 1.2, z + hz - 0.1, 0xf4f7fa);
  }

  finish(scene, opts = {}) {
    const group = new THREE.Group();
    if (!this.flat.empty) {
      const m = this.flat.build(litMaterial());
      m.receiveShadow = true;
      group.add(m);
    }
    if (!this.lit.empty) {
      const m = this.lit.build(litMaterial());
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
    if (!this.glow.empty) {
      const m = this.glow.build(unlitMaterial());
      group.add(m);
    }
    const maxLights = opts.quality === 'low' ? 2 : opts.quality === 'medium' ? 4 : 8;
    for (const l of this.lights.slice(0, maxLights)) {
      const pl = new THREE.PointLight(l.color, l.intensity, l.distance, 1.6);
      pl.position.set(l.x, l.y, l.z);
      group.add(pl);
    }
    scene.add(group);
    return group;
  }
}

// Smooth value noise for terrain.
export function valueNoise(x, z, seed = 0) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t);
  const h = (a, b) => hash2(a + seed * 17.3, b - seed * 9.1);
  const v00 = h(xi, zi);
  const v10 = h(xi + 1, zi);
  const v01 = h(xi, zi + 1);
  const v11 = h(xi + 1, zi + 1);
  const u = s(xf);
  const v = s(zf);
  return (v00 * (1 - u) + v10 * u) * (1 - v) + (v01 * (1 - u) + v11 * u) * v;
}

export function fbm(x, z, seed = 0, oct = 3) {
  let a = 0;
  let amp = 1;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < oct; i++) {
    a += valueNoise(x * f, z * f, seed + i) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return a / norm;
}
