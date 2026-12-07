// Perlanggaran statik (bangunan = kotak, pokok/tiang = bulatan) dengan grid hash
// supaya semakan hanya pada objek berdekatan (laju walaupun bandar besar).
const CELL = 32;
const key = (i, j) => i * 73856093 ^ j * 19349663;

export class Collision {
  constructor() { this.cells = new Map(); this.boxes = []; this.circles = []; this._stamp = 0; }

  _insert(obj, minX, minZ, maxX, maxZ) {
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const k = key(i, j); let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(obj);
      }
  }
  addBox(minX, minZ, maxX, maxZ, h = 100) {
    const b = { t: 0, minX, minZ, maxX, maxZ, h, s: 0 }; this.boxes.push(b); this._insert(b, minX, minZ, maxX, maxZ); return b;
  }
  addCircle(x, z, r, h = 6) {
    const c = { t: 1, x, z, r, h, s: 0 }; this.circles.push(c); this._insert(c, x - r, z - r, x + r, z + r); return c;
  }
  query(minX, minZ, maxX, maxZ, out = []) {
    const st = ++this._stamp; out.length = 0;
    for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
      for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) {
        const c = this.cells.get(key(i, j)); if (!c) continue;
        for (const o of c) if (o.s !== st) { o.s = st; out.push(o); }
      }
    return out;
  }

  // Tolak bulatan (pemain / kereta) keluar dari objek statik. Pulangkan normal hentaman terbesar.
  resolveCircle(p, r, y = 0) {
    const res = { hit: false, nx: 0, nz: 0, depth: 0 };
    const list = this.query(p.x - r, p.z - r, p.x + r, p.z + r, this._q || (this._q = []));
    for (const o of list) {
      if (y > o.h) continue; // di atas objek (cth. melompat atas tiang rendah)
      let nx, nz, d;
      if (o.t === 0) {
        const cx = Math.max(o.minX, Math.min(p.x, o.maxX)), cz = Math.max(o.minZ, Math.min(p.z, o.maxZ));
        let dx = p.x - cx, dz = p.z - cz; let dist = Math.hypot(dx, dz);
        if (dist >= r) continue;
        if (dist < 1e-6) { // pusat di dalam kotak: tolak ikut paksi terdekat
          const l = p.x - o.minX, rr = o.maxX - p.x, t = p.z - o.minZ, b = o.maxZ - p.z, m = Math.min(l, rr, t, b);
          if (m === l) { dx = -1; dz = 0; } else if (m === rr) { dx = 1; dz = 0; } else if (m === t) { dx = 0; dz = -1; } else { dx = 0; dz = 1; }
          nx = dx; nz = dz; d = r + m;
        } else { nx = dx / dist; nz = dz / dist; d = r - dist; }
      } else {
        const dx = p.x - o.x, dz = p.z - o.z, dist = Math.hypot(dx, dz), rr = r + o.r;
        if (dist >= rr || dist < 1e-6) continue;
        nx = dx / dist; nz = dz / dist; d = rr - dist;
      }
      p.x += nx * d; p.z += nz * d;
      if (d > res.depth) { res.hit = true; res.nx = nx; res.nz = nz; res.depth = d; }
    }
    return res;
  }

  // Sinar 3D melawan kotak bangunan (untuk kamera tak tembus dinding). Pulang jarak terdekat.
  raycast(o, dir, maxD) {
    const ex = o.x + dir.x * maxD, ez = o.z + dir.z * maxD;
    const list = this.query(Math.min(o.x, ex), Math.min(o.z, ez), Math.max(o.x, ex), Math.max(o.z, ez), this._r || (this._r = []));
    let best = maxD;
    for (const b of list) {
      if (b.t !== 0) continue;
      let tmin = 0, tmax = best;
      const ax = [[o.x, dir.x, b.minX, b.maxX], [o.y, dir.y, 0, b.h], [o.z, dir.z, b.minZ, b.maxZ]];
      let ok = true;
      for (const [s, d, lo, hi] of ax) {
        if (Math.abs(d) < 1e-8) { if (s < lo || s > hi) { ok = false; break; } continue; }
        let t1 = (lo - s) / d, t2 = (hi - s) / d; if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) { ok = false; break; }
      }
      if (ok && tmin < best) best = tmin;
    }
    return best;
  }
}
