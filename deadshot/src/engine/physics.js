// Collision world: axis-aligned boxes in a uniform XZ grid, plus an optional
// terrain height function. No three.js dependency so it runs under node --test.

const EPS = 1e-4;
const OFFSET = 2048;

export function rayAABB(ox, oy, oz, idx, idy, idz, minX, minY, minZ, maxX, maxY, maxZ) {
  let t1 = (minX - ox) * idx;
  let t2 = (maxX - ox) * idx;
  let tmin = Math.min(t1, t2);
  let tmax = Math.max(t1, t2);
  t1 = (minY - oy) * idy;
  t2 = (maxY - oy) * idy;
  tmin = Math.max(tmin, Math.min(t1, t2));
  tmax = Math.min(tmax, Math.max(t1, t2));
  t1 = (minZ - oz) * idz;
  t2 = (maxZ - oz) * idz;
  tmin = Math.max(tmin, Math.min(t1, t2));
  tmax = Math.min(tmax, Math.max(t1, t2));
  if (tmax < Math.max(tmin, 0)) return Infinity;
  return tmin < 0 ? 0 : tmin;
}

function inv(d) {
  return d === 0 ? 1e12 : 1 / d;
}

export class World {
  constructor(opts = {}) {
    this.cell = opts.cell || 6;
    this.grid = new Map();
    this.boxes = [];
    this.stamp = 0;
    this.heightAt = opts.heightAt || null;
    this.floorY = opts.floorY ?? 0;
    this.bounds = opts.bounds || { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    this.ceiling = opts.ceiling ?? Infinity;
  }

  groundAt(x, z) {
    return this.heightAt ? this.heightAt(x, z) : this.floorY;
  }

  key(ix, iz) {
    return (ix + OFFSET) * 8192 + (iz + OFFSET);
  }

  addBox(minX, minY, minZ, maxX, maxY, maxZ, tag = null) {
    if (minX > maxX) [minX, maxX] = [maxX, minX];
    if (minY > maxY) [minY, maxY] = [maxY, minY];
    if (minZ > maxZ) [minZ, maxZ] = [maxZ, minZ];
    const box = { minX, minY, minZ, maxX, maxY, maxZ, tag, stamp: 0, id: this.boxes.length };
    this.boxes.push(box);
    const c = this.cell;
    const x0 = Math.floor(minX / c);
    const x1 = Math.floor(maxX / c);
    const z0 = Math.floor(minZ / c);
    const z1 = Math.floor(maxZ / c);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = this.key(ix, iz);
        let list = this.grid.get(k);
        if (!list) {
          list = [];
          this.grid.set(k, list);
        }
        list.push(box);
      }
    }
    return box;
  }

  queryAABB(minX, minY, minZ, maxX, maxY, maxZ, out = []) {
    out.length = 0;
    const stamp = ++this.stamp;
    const c = this.cell;
    const x0 = Math.floor(minX / c);
    const x1 = Math.floor(maxX / c);
    const z0 = Math.floor(minZ / c);
    const z1 = Math.floor(maxZ / c);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = this.grid.get(this.key(ix, iz));
        if (!list) continue;
        for (const b of list) {
          if (b.stamp === stamp) continue;
          b.stamp = stamp;
          if (b.maxX > minX && b.minX < maxX && b.maxY > minY && b.minY < maxY && b.maxZ > minZ && b.minZ < maxZ) {
            out.push(b);
          }
        }
      }
    }
    return out;
  }

  overlaps(minX, minY, minZ, maxX, maxY, maxZ) {
    return this.queryAABB(minX, minY, minZ, maxX, maxY, maxZ, this._tmp || (this._tmp = [])).length > 0;
  }

  // Returns { t, nx, ny, nz, box } for the first hit within maxDist, or null.
  // dir must be normalised.
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    const idx = inv(dx);
    const idy = inv(dy);
    const idz = inv(dz);
    let best = maxDist;
    let bestBox = null;
    const stamp = ++this.stamp;
    const c = this.cell;

    // 2D DDA over the XZ grid
    let ix = Math.floor(ox / c);
    let iz = Math.floor(oz / c);
    const stepX = dx > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = Math.abs(c * idx);
    const tDeltaZ = Math.abs(c * idz);
    let tMaxX = dx === 0 ? Infinity : ((dx > 0 ? (ix + 1) * c : ix * c) - ox) * idx;
    let tMaxZ = dz === 0 ? Infinity : ((dz > 0 ? (iz + 1) * c : iz * c) - oz) * idz;
    let tEnter = 0;
    for (let guard = 0; guard < 4096; guard++) {
      const list = this.grid.get(this.key(ix, iz));
      if (list) {
        for (const b of list) {
          if (b.stamp === stamp) continue;
          b.stamp = stamp;
          const t = rayAABB(ox, oy, oz, idx, idy, idz, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ);
          if (t < best) {
            best = t;
            bestBox = b;
          }
        }
      }
      const tExit = Math.min(tMaxX, tMaxZ);
      if (best <= tExit || tExit > maxDist) break;
      tEnter = tExit;
      if (tMaxX < tMaxZ) {
        ix += stepX;
        tMaxX += tDeltaX;
      } else {
        iz += stepZ;
        tMaxZ += tDeltaZ;
      }
    }
    void tEnter;

    // ground / terrain
    let groundT = Infinity;
    let gn = null;
    if (!this.heightAt) {
      if (dy < 0) {
        const t = (this.floorY - oy) / dy;
        if (t >= 0 && t < best) {
          groundT = t;
          gn = [0, 1, 0];
        }
      }
    } else {
      const limit = Math.min(best, maxDist);
      const step = 0.4;
      let prevT = 0;
      if (oy >= this.heightAt(ox, oz)) {
        for (let t = step; t <= limit + step; t += step) {
          const tt = Math.min(t, limit);
          const x = ox + dx * tt;
          const z = oz + dz * tt;
          const y = oy + dy * tt;
          if (y < this.heightAt(x, z)) {
            // refine
            let lo = prevT;
            let hi = tt;
            for (let i = 0; i < 8; i++) {
              const mid = (lo + hi) / 2;
              if (oy + dy * mid < this.heightAt(ox + dx * mid, oz + dz * mid)) hi = mid;
              else lo = mid;
            }
            groundT = hi;
            const hx = ox + dx * hi;
            const hz = oz + dz * hi;
            const e = 0.3;
            const nx = this.heightAt(hx - e, hz) - this.heightAt(hx + e, hz);
            const nz = this.heightAt(hx, hz - e) - this.heightAt(hx, hz + e);
            const len = Math.hypot(nx, 2 * e, nz);
            gn = [nx / len, (2 * e) / len, nz / len];
            break;
          }
          prevT = tt;
          if (tt >= limit) break;
        }
      }
    }
    if (groundT < best) {
      return { t: groundT, nx: gn[0], ny: gn[1], nz: gn[2], box: null, ground: true };
    }
    if (!bestBox) return null;
    // normal from the face we hit
    const px = ox + dx * best;
    const py = oy + dy * best;
    const pz = oz + dz * best;
    const b = bestBox;
    const d = [
      [Math.abs(px - b.minX), -1, 0, 0],
      [Math.abs(px - b.maxX), 1, 0, 0],
      [Math.abs(py - b.minY), 0, -1, 0],
      [Math.abs(py - b.maxY), 0, 1, 0],
      [Math.abs(pz - b.minZ), 0, 0, -1],
      [Math.abs(pz - b.maxZ), 0, 0, 1],
    ];
    d.sort((a, b2) => a[0] - b2[0]);
    return { t: best, nx: d[0][1], ny: d[0][2], nz: d[0][3], box: b, ground: false };
  }

  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return true;
    return this.raycast(ax, ay, az, dx / len, dy / len, dz / len, len - 0.05) === null;
  }
}

// A kinematic body: feet position, half width `r`, height `h`.
export function createBody(x, y, z, r = 0.32, h = 1.8) {
  return {
    pos: { x, y, z },
    vel: { x: 0, y: 0, z: 0 },
    r,
    h,
    onGround: false,
    stepHeight: 0.6,
    hitWall: false,
  };
}

const scratch = [];

function horizontal(world, body, axis, delta) {
  if (delta === 0) return;
  const p = body.pos;
  const r = body.r;
  const old = p[axis];
  const next = old + delta;
  const minY = p.y + EPS;
  const maxY = p.y + body.h - EPS;
  const nx = axis === 'x' ? next : p.x;
  const nz = axis === 'z' ? next : p.z;
  const hits = world.queryAABB(nx - r, minY, nz - r, nx + r, maxY, nz + r, scratch);
  if (hits.length === 0) {
    p[axis] = next;
    return;
  }
  // try stepping up onto low obstacles
  if (body.onGround) {
    let top = -Infinity;
    for (const b of hits) top = Math.max(top, b.maxY);
    if (top - p.y <= body.stepHeight + EPS) {
      if (!world.overlaps(nx - r, top + EPS, nz - r, nx + r, top + body.h, nz + r)) {
        p[axis] = next;
        p.y = top;
        return;
      }
    }
  }
  const minKey = axis === 'x' ? 'minX' : 'minZ';
  const maxKey = axis === 'x' ? 'maxX' : 'maxZ';
  let limit = next;
  let blocked = false;
  for (const b of hits) {
    if (delta > 0 && b[minKey] >= old + r - 0.02) {
      limit = Math.min(limit, b[minKey] - r - EPS);
      blocked = true;
    } else if (delta < 0 && b[maxKey] <= old - r + 0.02) {
      limit = Math.max(limit, b[maxKey] + r + EPS);
      blocked = true;
    }
  }
  p[axis] = limit;
  if (blocked) {
    body.vel[axis] = 0;
    body.hitWall = true;
  }
}

export function moveBody(world, body, dt) {
  const p = body.pos;
  const v = body.vel;
  const wasGrounded = body.onGround;
  body.hitWall = false;

  horizontal(world, body, 'x', v.x * dt);
  horizontal(world, body, 'z', v.z * dt);

  const b = world.bounds;
  if (p.x < b.minX + body.r) { p.x = b.minX + body.r; v.x = 0; }
  if (p.x > b.maxX - body.r) { p.x = b.maxX - body.r; v.x = 0; }
  if (p.z < b.minZ + body.r) { p.z = b.minZ + body.r; v.z = 0; }
  if (p.z > b.maxZ - body.r) { p.z = b.maxZ - body.r; v.z = 0; }

  // vertical
  const oldY = p.y;
  let newY = oldY + v.y * dt;
  let landed = false;
  const r = body.r;
  const hits = world.queryAABB(p.x - r + EPS, Math.min(oldY, newY) - EPS, p.z - r + EPS, p.x + r - EPS, Math.max(oldY, newY) + body.h, p.z + r - EPS, scratch);
  if (v.y <= 0) {
    for (const bx of hits) {
      if (bx.maxY <= oldY + 0.05 && bx.maxY > newY) {
        newY = bx.maxY;
        landed = true;
      }
    }
  } else {
    for (const bx of hits) {
      if (bx.minY >= oldY + body.h - 0.05 && bx.minY < newY + body.h) {
        newY = bx.minY - body.h - EPS;
        v.y = 0;
      }
    }
  }
  if (newY + body.h > world.ceiling) {
    newY = world.ceiling - body.h;
    if (v.y > 0) v.y = 0;
  }
  const ground = world.groundAt(p.x, p.z);
  if (newY <= ground) {
    newY = ground;
    landed = true;
  }

  // snap down slopes and stairs while walking
  if (!landed && wasGrounded && v.y <= 0) {
    const snap = 0.4;
    let floor = ground;
    const below = world.queryAABB(p.x - r + EPS, newY - snap, p.z - r + EPS, p.x + r - EPS, newY + EPS, p.z + r - EPS, scratch);
    for (const bx of below) if (bx.maxY <= newY + 0.05) floor = Math.max(floor, bx.maxY);
    if (newY - floor <= snap) {
      newY = floor;
      landed = true;
    }
  }

  p.y = newY;
  if (landed) {
    if (v.y < 0) v.y = 0;
    body.onGround = true;
  } else {
    body.onGround = false;
  }
  return { landed: landed && !wasGrounded };
}

export function canStand(world, body, height) {
  const r = body.r;
  const p = body.pos;
  return !world.overlaps(p.x - r + EPS, p.y + 0.1, p.z - r + EPS, p.x + r - EPS, p.y + height, p.z + r - EPS);
}
