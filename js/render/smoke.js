// Asap kereta rosak (mod Derby) - kolam sprite, tiada objek baru dicipta semasa main.
import * as THREE from 'three';

export class Smoke {
  constructor(scene, max = 160) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    this.pool = [];
    for (let i = 0; i < max; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s); this.pool.push({ s, life: 0, max: 1, vy: 0 });
    }
    this.i = 0;
  }
  emit(x, y, z, dark) {
    const p = this.pool[this.i++ % this.pool.length];
    p.s.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
    p.life = p.max = 1.6 + Math.random(); p.vy = 1.2 + Math.random();
    p.s.material.color.setScalar(dark ? 0.12 : 0.55); p.s.visible = true;
  }
  update(dt) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt; p.s.position.y += p.vy * dt;
      const k = 1 - p.life / p.max; p.s.scale.setScalar(0.6 + k * 2.6); p.s.material.opacity = Math.max(0, 0.55 * (1 - k));
      if (p.life <= 0) p.s.visible = false;
    }
  }
}
