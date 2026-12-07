// Mod DERBY: semua pemain (dan bot jika solo) dalam arena berpagar, rempuh sesama sendiri.
// Kereta ada "nyawa" 100; hentaman mengurangkannya; kereta terakhir yang hidup menang.
import { AIDriver } from '../entities/aiDriver.js';
import { randomPaint } from '../entities/carModel.js';

export class Derby {
  constructor(scene, factory, city) {
    this.scene = scene; this.factory = factory; this.city = city;
    this.state = 'idle'; this.bots = []; this.out = []; // senarai tersingkir (awal -> akhir)
  }
  spawnPos(i, n) {
    const a = this.city.arena, ang = (i / Math.max(n, 2)) * Math.PI * 2;
    const rx = (a.x1 - a.x0) * 0.36, rz = (a.z1 - a.z0) * 0.32;
    const x = a.cx + Math.cos(ang) * rx, z = a.cz + Math.sin(ang) * rz;
    return { x, z, yaw: Math.atan2(a.cx - x, a.cz - z) };
  }
  start(startAtLocal, order, solo) {
    this.state = 'countdown'; this.startAt = startAtLocal; this.out = []; this.order = order;
    this.clearBots();
    if (solo) { // 3 bot untuk main seorang
      for (let k = 0; k < 3; k++) {
        const p = this.spawnPos(k + 1, 4);
        const b = new AIDriver({ scene: this.scene, factory: this.factory, city: this.city, ...p, color: randomPaint(), id: 'bot' + k });
        b.name = ['Bot Merah', 'Bot Biru', 'Bot Hijau'][k]; b.v.health = 100; b.aggr = 0.8 + k * 0.08; b.dead = false;
        this.bots.push(b);
      }
    }
  }
  get countdown() { return Math.ceil((this.startAt - performance.now()) / 1000); }
  clearBots() { for (const b of this.bots) b.dispose(); this.bots = []; }
  reset() { this.state = 'idle'; this.clearBots(); this.out = []; }

  // Bot pilih sasaran: kereta hidup terdekat (pemain atau bot lain)
  updateBots(dt, playerV, night) {
    const live = this.bots.filter((b) => !b.dead);
    for (const b of live) {
      if (this.state !== 'running') { b.v.vx = b.v.vz = 0; b.v.sync(night); continue; }
      let tx = playerV && playerV.health > 0 ? playerV.x : null, tz = playerV?.z, bd = tx === null ? 1e9 : Math.hypot(tx - b.v.x, tz - b.v.z);
      for (const o of live) if (o !== b) { const d = Math.hypot(o.v.x - b.v.x, o.v.z - b.v.z); if (d < bd * 0.8) { bd = d; tx = o.v.x; tz = o.v.z; } }
      if (tx === null) { b.v.sync(night); continue; }
      const imp = b.update(dt, tx, tz, { night });
      if (imp > 4) b.v.health -= imp * 0.7; // langgar dinding
    }
  }
}
