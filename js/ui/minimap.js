// Peta mini bulat yang berpusing ikut arah kamera (gaya GTA).
import { CITY } from '../config.js';
import { ISLAND } from '../world/city.js';

const RES = 1024;
export class Minimap {
  constructor(canvas, city) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.base = document.createElement('canvas'); this.base.width = this.base.height = RES;
    const g = this.base.getContext('2d'), W = ISLAND * 2 + 120, s = RES / W;
    this.scale = s; this.W = W;
    const P = (v) => (v + W / 2) * s;
    g.fillStyle = '#1d4563'; g.fillRect(0, 0, RES, RES);
    g.fillStyle = '#3f5f3a'; g.fillRect(P(-ISLAND), P(-ISLAND), ISLAND * 2 * s, ISLAND * 2 * s);
    const e = CITY.HALF + CITY.ROAD_W / 2;
    g.fillStyle = '#5b5f66'; g.fillRect(P(-e), P(-e), e * 2 * s, e * 2 * s);
    for (const b of city.blocks) { g.fillStyle = b.park ? '#4d7a44' : '#9a9690'; g.fillRect(P(b.x0), P(b.z0), (b.x1 - b.x0) * s, (b.z1 - b.z0) * s); }
    g.fillStyle = '#6d6a66';
    for (const [x0, z0, x1, z1] of city.buildings) g.fillRect(P(x0), P(z0), (x1 - x0) * s, (z1 - z0) * s);
    this.P = P;
  }
  // camYaw: kamera; players: [{x,z,color,self,yaw}]; target: {x,z} atau null
  draw(center, camYaw, players, target) {
    const g = this.g, S = this.c.width, H = this.c.height, zoom = 2.2; // piksel peta besar -> piksel skrin
    g.save(); g.clearRect(0, 0, S, H);
    g.beginPath(); g.roundRect(0, 0, S, H, 12); g.clip();
    g.translate(S / 2, H * 0.62); // pemain sedikit ke bawah: lebih banyak jalan di hadapan nampak g.rotate(Math.PI + camYaw); g.scale(zoom, zoom);
    // peta: x dunia -> kanan, z dunia -> bawah (kemudian diputar ikut kamera)
    g.scale(-1, 1);
    g.drawImage(this.base, -this.P(center.x), -this.P(center.z));
    const ts = this.scale;
    if (target) {
      g.fillStyle = '#ffc400'; g.beginPath(); g.arc((target.x - center.x) * ts, (target.z - center.z) * ts, 4 / zoom * 2, 0, 7); g.fill();
    }
    for (const p of players) {
      const x = (p.x - center.x) * ts, z = (p.z - center.z) * ts;
      if (p.self) continue; // anak panah sendiri dilukis di pusat selepas ini
      g.fillStyle = p.color || '#ffd24a'; g.beginPath(); g.arc(x, z, 3.2 / zoom * 1.5, 0, 7); g.fill();
    }
    g.restore();
    const me = players.find((p) => p.self);
    if (me) { // anak panah pemain: atas = arah kamera
      g.save(); g.translate(S / 2, H * 0.62); g.rotate(-me.yaw);
      g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    // anak panah ke checkpoint jika di luar peta
    if (target) {
      const dx = target.x - center.x, dz = target.z - center.z;
      const ang = Math.atan2(dx, dz) - camYaw, dist = Math.hypot(dx, dz) * ts * zoom;
      const sx = -Math.sin(ang), sy = -Math.cos(ang), cx = S / 2, cy = H * 0.62;
      const tEdge = Math.min(Math.abs((sx > 0 ? S - 10 - cx : cx - 10) / (sx || 1e-6)), Math.abs((sy > 0 ? H - 10 - cy : cy - 10) / (sy || 1e-6)));
      if (dist > tEdge) {
        const x = cx + sx * tEdge, y = cy + sy * tEdge;
        g.fillStyle = '#ffc400'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
      }
    }
  }
}
