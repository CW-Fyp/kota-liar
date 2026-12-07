// Pejalan kaki: berjalan keliling blok atas kaki lima, lari mengelak bila kereta laju dekat,
// tertolak dan bangun semula bila dirempuh (tiada keganasan grafik).
import { Character } from './character.js';
import { makeRng, dampAngle, angleDiff } from '../core/rng.js';

// warna pakaian semula jadi (bukan oren terang)
const TINTS = ['#3b4a63', '#5a5a5a', '#7a2e2e', '#4b5d3a', '#2f3640', '#8a7356', '#2c4f6b', '#6b4a6b', '#9a9a9a'];

export class Peds {
  constructor(scene, assets, city, count) {
    this.city = city; this.rng = makeRng(42); this.list = [];
    for (let i = 0; i < count; i++) {
      const loop = this.rng.pick(city.pedLoops);
      const ch = new Character(assets, this.rng() < 0.5 ? 'lelaki' : 'perempuan', this.rng.pick(TINTS));
      scene.add(ch.root);
      const k = this.rng.int(0, 3), dir = this.rng() < 0.5 ? 1 : -1;
      const p0 = loop[k];
      this.list.push({ ch, loop, k, dir, x: p0[0], z: p0[1], yaw: 0, flee: 0, fx: 0, fz: 0, down: 0, vx: 0, vz: 0, speed: this.rng.range(1.2, 1.6) });
    }
  }
  // threats: senarai kenderaan {x,z,vx,vz,speed}
  update(dt, threats, camPos) {
    for (const p of this.list) {
      const near = Math.hypot(p.x - camPos.x, p.z - camPos.z) < 140;
      p.ch.root.visible = near;
      if (p.down > 0) { // terbaring selepas dirempuh
        p.down -= dt; p.x += p.vx * dt; p.z += p.vz * dt; p.vx *= Math.exp(-4 * dt); p.vz *= Math.exp(-4 * dt);
        p.ch.lie = Math.min(1, p.ch.lie + dt * 6); p.ch.setState('idle');
        if (p.down <= 0) { p.flee = 3; }
      } else {
        p.ch.lie = Math.max(0, p.ch.lie - dt * 2.5);
        for (const t of threats) {
          const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
          if (d < 2.2 && t.speed > 5) { // dirempuh
            const k = Math.min(t.speed, 20) * 0.6;
            p.vx = t.vx * 0.5 + (dx / d) * k * 0.4; p.vz = t.vz * 0.5 + (dz / d) * k * 0.4; p.down = 2.5;
            if (t.me) this.onHitByPlayer?.(); break;
          }
          if (d < 9 && t.speed > 7) { p.flee = 2.5; p.fx = dx / d; p.fz = dz / d; }
        }
        let tx, tz, sp;
        if (p.flee > 0) { p.flee -= dt; tx = p.x + p.fx; tz = p.z + p.fz; sp = 4.2; p.ch.setState('run', 1); }
        else {
          const tgt = p.loop[p.k]; tx = tgt[0]; tz = tgt[1]; sp = p.speed; p.ch.setState('walk', p.speed / 1.4);
          if (Math.hypot(tx - p.x, tz - p.z) < 0.8) p.k = (p.k + p.dir + 4) % 4;
        }
        const want = Math.atan2(tx - p.x, tz - p.z);
        p.yaw = dampAngle(p.yaw, want, 6, dt);
        if (Math.abs(angleDiff(p.yaw, want)) < 1.2) { p.x += Math.sin(p.yaw) * sp * dt; p.z += Math.cos(p.yaw) * sp * dt; }
      }
      const pt = { x: p.x, z: p.z }; this.city.col.resolveCircle(pt, 0.35, 0); p.x = pt.x; p.z = pt.z;
      if (near) {
        p.ch.root.position.set(p.x, this.city.heightAt(p.x, p.z), p.z); p.ch.root.rotation.y = p.yaw;
        p.ch.update(dt);
      }
    }
  }
}
