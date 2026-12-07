// Mod lumba checkpoint dalam bandar. Host (atau solo) mula, semua pemain dapat laluan sama
// (dijana dari biji rawak), kiraan detik 3-2-1, siapa sampai dulu menang.
import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

export class Race {
  constructor(scene, city) {
    this.scene = scene; this.city = city; this.state = 'idle'; // idle | countdown | running | done
    this.group = new THREE.Group(); scene.add(this.group);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffc400, emissive: 0xffb000, emissiveIntensity: 2.5, roughness: 0.3 });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.28, 16, 64), ringMat);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc400, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 80, 40, 1, true), beamMat); this.beam.position.y = 40;
    this.marker = new THREE.Group(); this.marker.add(this.ring, this.beam); this.marker.visible = false; this.group.add(this.marker);
  }
  // Bina laluan: jalan rawak di atas graf jalan, tiada simpang berulang
  build(seed, n = 8) {
    const r = makeRng(seed), nodes = this.city.nodes;
    let cur = r.pick(nodes.filter((x) => x.nb.length === 4)); const path = [cur], used = new Set([cur]);
    let prev = null, guard = 0;
    while (path.length < n) {
      // lompat 2 simpang setiap checkpoint supaya laluan lebih panjang
      let step = cur;
      for (let k = 0; k < 2; k++) {
        let opts = step.nb.filter((x) => x !== prev && !used.has(x));
        if (!opts.length) opts = step.nb.filter((x) => x !== prev); // buntu: benarkan simpang lama
        if (!opts.length) break;
        prev = step; step = r.pick(opts);
      }
      if (step === cur || path.includes(step)) { if (++guard > 20) break; continue; }
      used.add(step); path.push(step); cur = step;
    }
    this.cps = path.map((p) => ({ x: p.x, z: p.z }));
    const a = this.cps[0], b = this.cps[1] || a;
    this.startYaw = Math.atan2(b.x - a.x, b.z - a.z);
  }
  gridPos(index) { // kedudukan permulaan berbaris
    const a = this.cps[0], f = [Math.sin(this.startYaw), Math.cos(this.startYaw)], l = [f[1], -f[0]];
    const row = Math.floor(index / 2), side = index % 2 ? -1 : 1;
    return { x: a.x - f[0] * (6 + row * 7) + l[0] * side * 3.6, z: a.z - f[1] * (6 + row * 7) + l[1] * side * 3.6, yaw: this.startYaw };
  }
  start(seed, startAtLocal) {
    this.build(seed); this.seed = seed; this.startAt = startAtLocal; this.idx = 1; this.state = 'countdown';
    this.finishTime = null; this.results = null; this.marker.visible = true; this._place();
  }
  _place() { const c = this.cps[this.idx]; if (!c) return; this.marker.position.set(c.x, 0, c.z); this.ring.position.y = 3.2; this.ring.rotation.y = this.startYaw; }
  get next() { return this.cps?.[this.idx]; }
  // pulangkan peristiwa: 'go' | 'cp' | 'finish' | null
  update(dt, pos) {
    if (this.state === 'idle' || this.state === 'done') return null;
    this.ring.rotation.z += dt * 0.8;
    const now = performance.now();
    if (this.state === 'countdown') { if (now >= this.startAt) { this.state = 'running'; return 'go'; } return null; }
    const c = this.next; if (!c) return null;
    const prev = this.cps[this.idx - 1];
    this.ring.rotation.y = Math.atan2(c.x - prev.x, c.z - prev.z);
    if (Math.hypot(pos.x - c.x, pos.z - c.z) < 9) {
      this.idx++;
      if (this.idx >= this.cps.length) { this.state = 'done'; this.finishTime = (now - this.startAt) / 1000; this.marker.visible = false; return 'finish'; }
      this._place(); return 'cp';
    }
    return null;
  }
  get countdown() { return Math.ceil((this.startAt - performance.now()) / 1000); }
  get elapsed() { return this.state === 'running' ? (performance.now() - this.startAt) / 1000 : 0; }
  reset() { this.state = 'idle'; this.marker.visible = false; this.cps = null; }
}
