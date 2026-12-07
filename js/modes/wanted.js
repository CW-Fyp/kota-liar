// Sistem "DIKEHENDAKI" + polis AI yang mengejar (setempat bagi setiap pemain).
// Jenayah menaikkan bintang; lari dari pandangan polis menurunkannya; berhenti dekat polis = TERTANGKAP.
import { AIDriver } from '../entities/aiDriver.js';

const MAX_STARS = 5;

export class Wanted {
  constructor(scene, factory, city) {
    this.scene = scene; this.factory = factory; this.city = city;
    this.stars = 0; this.units = []; this.seenTimer = 0; this.bustTimer = 0; this.cool = 0;
    this.lastCrime = 0; this.n = 0;
  }
  crime(amount, reason, hud) {
    const now = performance.now();
    if (now - this.lastCrime < 1500 && amount < 1) return; // elak bertubi-tubi
    this.lastCrime = now;
    const before = Math.floor(this.stars);
    this.stars = Math.min(MAX_STARS, this.stars + amount);
    this.seenTimer = 0;
    if (Math.floor(this.stars) > before && hud) hud.toast(`★ Dikehendaki: ${reason}`);
  }
  clear() { this.stars = 0; for (const u of this.units) u.dispose(); this.units = []; this.bustTimer = 0; }

  _spawn(px, pz) {
    // muncul di simpang 110-200m dari pemain
    const nodes = this.city.nodes.filter((n) => { const d = Math.hypot(n.x - px, n.z - pz); return d > 110 && d < 200; });
    const n = nodes[Math.floor(Math.random() * nodes.length)] || this.city.nodes[0];
    const u = new AIDriver({ scene: this.scene, factory: this.factory, city: this.city, x: n.x, z: n.z, yaw: Math.atan2(px - n.x, pz - n.z), color: '#f2f2f2', police: true, id: 'police' + (++this.n) });
    u.aggr = 0.85 + Math.floor(this.stars) * 0.06;
    this.units.push(u);
  }

  // pulang 'busted' bila pemain ditangkap
  update(dt, player, night, audio) {
    const p = player.pos, speed = player.vehicle ? player.vehicle.speed : Math.hypot(player.vx, player.vz);
    const want = Math.min(4, Math.ceil(this.stars));
    if (this.stars <= 0 && this.units.length) { for (const u of this.units) u.dispose(); this.units = []; }
    this.cool -= dt;
    if (this.units.length < want && this.cool <= 0) { this._spawn(p.x, p.z); this.cool = 2.5; }
    let seen = false, closest = 1e9;
    for (const u of this.units) {
      u.update(dt, p.x, p.z, { night });
      const d = Math.hypot(u.v.x - p.x, u.v.z - p.z); closest = Math.min(closest, d);
      if (d < 75) seen = true;
    }
    // buang unit yang terlalu jauh / tertinggal
    this.units = this.units.filter((u) => { if (Math.hypot(u.v.x - p.x, u.v.z - p.z) > 380) { u.dispose(); return false; } return true; });
    audio?.siren(this.units.length > 0 && closest < 150, closest);
    if (this.stars > 0) {
      if (seen) this.seenTimer = 0; else this.seenTimer += dt;
      if (this.seenTimer > 15) { this.stars = Math.max(0, Math.ceil(this.stars) - 1); this.seenTimer = 0; }
      // ditangkap: perlahan & polis sangat dekat
      if (closest < 6.5 && speed < 2) this.bustTimer += dt; else this.bustTimer = Math.max(0, this.bustTimer - dt);
      if (this.bustTimer > 2.5) { this.bustTimer = 0; return 'busted'; }
    }
    return null;
  }
  get evading() { return this.stars > 0 && this.seenTimer > 2; }
  // halangan untuk perlanggaran kereta pemain
  get cars() { return this.units.map((u) => u.v); }
}
