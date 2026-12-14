// Ground-level navigation grid for bots, built from the collision world.

class MinHeap {
  constructor() {
    this.items = [];
    this.prio = [];
  }
  get size() {
    return this.items.length;
  }
  push(item, p) {
    const a = this.items;
    const q = this.prio;
    a.push(item);
    q.push(p);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (q[parent] <= q[i]) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      [q[parent], q[i]] = [q[i], q[parent]];
      i = parent;
    }
  }
  pop() {
    const a = this.items;
    const q = this.prio;
    const top = a[0];
    const lastItem = a.pop();
    const lastP = q.pop();
    if (a.length) {
      a[0] = lastItem;
      q[0] = lastP;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && q[l] < q[m]) m = l;
        if (r < a.length && q[r] < q[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [q[m], q[i]] = [q[i], q[m]];
        i = m;
      }
    }
    return top;
  }
}

export class NavGrid {
  constructor(world, opts = {}) {
    this.world = world;
    this.cell = opts.cell || 1.0;
    this.clearance = opts.clearance || 0.36;
    this.maxStep = opts.maxStep || 1.05;
    const b = world.bounds;
    this.minX = b.minX;
    this.minZ = b.minZ;
    this.nx = Math.ceil((b.maxX - b.minX) / this.cell);
    this.nz = Math.ceil((b.maxZ - b.minZ) / this.cell);
    const n = this.nx * this.nz;
    this.walk = new Uint8Array(n);
    this.height = new Float32Array(n);
    this.build();
  }

  build() {
    const w = this.world;
    const c = this.clearance;
    for (let iz = 0; iz < this.nz; iz++) {
      for (let ix = 0; ix < this.nx; ix++) {
        const i = iz * this.nx + ix;
        const x = this.minX + (ix + 0.5) * this.cell;
        const z = this.minZ + (iz + 0.5) * this.cell;
        const h = w.groundAt(x, z);
        this.height[i] = h;
        const edge = ix === 0 || iz === 0 || ix === this.nx - 1 || iz === this.nz - 1;
        this.walk[i] = !edge && !w.overlaps(x - c, h + 0.5, z - c, x + c, h + 1.7, z + c) ? 1 : 0;
      }
    }
    // keep only the largest connected region so bots never target unreachable pockets
    const region = new Int32Array(this.walk.length).fill(-1);
    let bestRegion = -1;
    let bestSize = 0;
    let id = 0;
    const stack = [];
    for (let s = 0; s < this.walk.length; s++) {
      if (!this.walk[s] || region[s] >= 0) continue;
      let size = 0;
      stack.push(s);
      region[s] = id;
      while (stack.length) {
        const cur = stack.pop();
        size++;
        for (const nb of this.neighbors(cur)) {
          if (region[nb] < 0) {
            region[nb] = id;
            stack.push(nb);
          }
        }
      }
      if (size > bestSize) {
        bestSize = size;
        bestRegion = id;
      }
      id++;
    }
    this.walkableCells = [];
    for (let i = 0; i < this.walk.length; i++) {
      if (this.walk[i] && region[i] !== bestRegion) this.walk[i] = 0;
      if (this.walk[i]) this.walkableCells.push(i);
    }
  }

  index(x, z) {
    const ix = Math.floor((x - this.minX) / this.cell);
    const iz = Math.floor((z - this.minZ) / this.cell);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return -1;
    return iz * this.nx + ix;
  }

  center(i) {
    const ix = i % this.nx;
    const iz = (i - ix) / this.nx;
    return { x: this.minX + (ix + 0.5) * this.cell, z: this.minZ + (iz + 0.5) * this.cell, y: this.height[i] };
  }

  isWalkable(x, z) {
    const i = this.index(x, z);
    return i >= 0 && this.walk[i] === 1;
  }

  *neighbors(i) {
    const ix = i % this.nx;
    const iz = (i - ix) / this.nx;
    const h = this.height[i];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const jx = ix + dx;
        const jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
        const j = jz * this.nx + jx;
        if (!this.walk[j]) continue;
        if (Math.abs(this.height[j] - h) > this.maxStep) continue;
        if (dx && dz) {
          if (!this.walk[iz * this.nx + jx] || !this.walk[jz * this.nx + ix]) continue;
        }
        yield j;
      }
    }
  }

  nearestWalkable(x, z, maxRadius = 12) {
    const i = this.index(x, z);
    if (i >= 0 && this.walk[i]) return i;
    const ix = Math.floor((x - this.minX) / this.cell);
    const iz = Math.floor((z - this.minZ) / this.cell);
    const maxR = Math.ceil(maxRadius / this.cell);
    for (let r = 1; r <= maxR; r++) {
      let best = -1;
      let bestD = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const jx = ix + dx;
          const jz = iz + dz;
          if (jx < 0 || jz < 0 || jx >= this.nx || jz >= this.nz) continue;
          const j = jz * this.nx + jx;
          if (!this.walk[j]) continue;
          const d = dx * dx + dz * dz;
          if (d < bestD) {
            bestD = d;
            best = j;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  randomCell(rng = Math.random) {
    return this.walkableCells[Math.floor(rng() * this.walkableCells.length)];
  }

  lineWalkable(ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(len / (this.cell * 0.4)));
    let prevH = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = ax + dx * t;
      const z = az + dz * t;
      // sample the body's width either side of the line
      const i = this.index(x, z);
      if (i < 0 || !this.walk[i]) return false;
      if (prevH !== null && Math.abs(this.height[i] - prevH) > this.maxStep) return false;
      prevH = this.height[i];
    }
    return true;
  }

  findPath(sx, sz, tx, tz, maxNodes = 14000) {
    const start = this.nearestWalkable(sx, sz);
    const goal = this.nearestWalkable(tx, tz);
    if (start < 0 || goal < 0) return null;
    if (start === goal) return [this.center(goal)];
    const g = new Map([[start, 0]]);
    const came = new Map();
    const open = new MinHeap();
    const gc = this.center(goal);
    const hfn = (i) => {
      const c = this.center(i);
      const dx = Math.abs(c.x - gc.x);
      const dz = Math.abs(c.z - gc.z);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    open.push(start, hfn(start));
    const closed = new Set();
    let expanded = 0;
    while (open.size) {
      const cur = open.pop();
      if (cur === goal) break;
      if (closed.has(cur)) continue;
      closed.add(cur);
      if (++expanded > maxNodes) return null;
      const cc = this.center(cur);
      for (const nb of this.neighbors(cur)) {
        if (closed.has(nb)) continue;
        const nc = this.center(nb);
        const step = Math.hypot(nc.x - cc.x, nc.z - cc.z) + Math.abs(nc.y - cc.y) * 0.5;
        const ng = g.get(cur) + step;
        if (ng < (g.get(nb) ?? Infinity)) {
          g.set(nb, ng);
          came.set(nb, cur);
          open.push(nb, ng + hfn(nb));
        }
      }
    }
    if (!came.has(goal)) return null;
    const cells = [goal];
    let cur = goal;
    while (came.has(cur)) {
      cur = came.get(cur);
      cells.push(cur);
    }
    cells.reverse();
    // string pulling
    const pts = cells.map((i) => this.center(i));
    const out = [];
    let anchor = { x: sx, z: sz };
    let k = 0;
    while (k < pts.length - 1) {
      let far = k + 1;
      for (let j = Math.min(pts.length - 1, k + 20); j > k + 1; j--) {
        if (this.lineWalkable(anchor.x, anchor.z, pts[j].x, pts[j].z)) {
          far = j;
          break;
        }
      }
      out.push(pts[far]);
      anchor = pts[far];
      k = far;
    }
    if (!out.length) out.push(pts[pts.length - 1]);
    return out;
  }
}
