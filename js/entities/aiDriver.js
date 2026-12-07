// Pemandu AI yang mengejar sasaran (polis, bot derby).
// Guna fizik Vehicle sebenar + navigasi graf jalan bila sasaran terlindung bangunan.
import * as THREE from 'three';
import { Vehicle } from './vehicle.js';
import { angleDiff, clamp } from '../core/rng.js';

export function makeLightBar() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.28), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }));
  const red = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.24), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  const blue = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.24), new THREE.MeshBasicMaterial({ color: 0x2040ff }));
  red.position.x = -0.27; blue.position.x = 0.27; red.position.y = blue.position.y = 0.1;
  g.add(base, red, blue); g.position.set(0, 1.18, -0.35);
  g.userData = { red, blue };
  return g;
}
export function flashLightBar(bar, t) {
  const on = Math.floor(t * 6) % 2 === 0;
  bar.userData.red.material.color.setRGB(on ? 6 : 0.25, 0.1, 0.1);
  bar.userData.blue.material.color.setRGB(0.1, 0.2, on ? 0.25 : 6);
}

export class AIDriver {
  constructor({ scene, factory, city, x, z, yaw, color, police = false, id }) {
    this.city = city; this.factory = factory;
    this.model = factory.createFull(color);
    scene.add(this.model.group);
    this.v = new Vehicle({ id, x, z, yaw, color, model: this.model });
    this.v.y = city.heightAt(x, z);
    if (police) { this.bar = makeLightBar(); this.model.group.children[0].add(this.bar); }
    this.wp = null; this.stuck = 0; this.reverse = 0; this.aggr = 1;
  }
  nearestNode(x, z) {
    let best = null, bd = 1e9;
    for (const n of this.city.nodes) { const d = Math.abs(n.x - x) + Math.abs(n.z - z); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  // Pilih titik tuju: terus ke sasaran jika nampak, jika tidak ikut simpang jalan
  _target(tx, tz) {
    const v = this.v, d = Math.hypot(tx - v.x, tz - v.z);
    const dir = new THREE.Vector3((tx - v.x) / d, 0, (tz - v.z) / d);
    const los = this.city.col.raycast(new THREE.Vector3(v.x, 1, v.z), dir, d) >= d - 0.5;
    if (los || d < 18) { this.wp = null; return { x: tx, z: tz }; }
    const goal = this.nearestNode(tx, tz);
    if (!this.wp || Math.hypot(this.wp.x - v.x, this.wp.z - v.z) < 9) {
      const here = this.nearestNode(v.x, v.z);
      if (Math.hypot(here.x - v.x, here.z - v.z) > 12) this.wp = here;
      else {
        const opts = here.nb.slice().sort((a, b) => (Math.abs(a.x - goal.x) + Math.abs(a.z - goal.z)) - (Math.abs(b.x - goal.x) + Math.abs(b.z - goal.z)));
        this.wp = opts[0] || goal;
      }
    }
    return this.wp;
  }
  update(dt, tx, tz, opts = {}) {
    const v = this.v;
    const t = this._target(tx, tz);
    const want = Math.atan2(t.x - v.x, t.z - v.z), diff = angleDiff(v.yaw, want);
    const dist = Math.hypot(tx - v.x, tz - v.z);
    let c = { throttle: 1, brake: 0, steer: clamp(diff * 2.2, -1, 1), handbrake: false };
    if (Math.abs(diff) > 1.4 && v.speed > 8) { c.throttle = 0.3; c.handbrake = true; }
    if (opts.slowNear && dist < opts.slowNear) { c.throttle = 0; c.brake = v.vF > 3 ? 1 : 0; }
    // tersangkut: undur sekejap dengan stereng terbalik
    if (this.reverse > 0) { this.reverse -= dt; c = { throttle: 0, brake: 1, steer: -Math.sign(diff || 1), handbrake: false }; }
    else if (c.throttle > 0.5 && v.speed < 1.2) { this.stuck += dt; if (this.stuck > 1.8) { this.stuck = 0; this.reverse = 1.3; } }
    else this.stuck = 0;
    const imp = v.update(dt, { ...c, throttle: c.throttle * this.aggr }, this.city);
    v.sync(opts.night || 0);
    if (this.bar) flashLightBar(this.bar, performance.now() / 1000);
    return imp;
  }
  dispose() { this.factory.disposeFull(this.model); }
}
