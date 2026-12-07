// Pertarungan: tumbuk (rompak orang awam), pistol & SMG.
// Sasaran dipengsankan & bangun semula (tiada darah/gore). Jenayah menaikkan bintang polis.
import * as THREE from 'three';
import { writeSave } from '../core/save.js';

export const WEAPONS = {
  fist:   { name: 'Tangan',  icon: '👊', rate: 0.45, range: 1.9 },
  pistol: { name: 'Pistol',  icon: '🔫', rate: 0.32, range: 80, clip: 12, dmg: 1 },
  smg:    { name: 'SMG',     icon: '🔫', rate: 0.09, range: 70, clip: 30, dmg: 1 },
};
const ORDER = ['fist', 'pistol', 'smg'];

export function gunMesh(kind) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.7, roughness: 0.35 });
  const long = kind === 'smg' ? 0.34 : 0.2;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.07, long), m); body.position.z = long / 2 - 0.03;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), m); grip.position.set(0, -0.06, 0); grip.rotation.x = 0.25;
  g.add(body, grip);
  if (kind === 'smg') { const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.12, 0.035), m); mag.position.set(0, -0.08, 0.12); g.add(mag); }
  // skala badan model (tulang tangan dalam unit rangka)
  g.userData.kind = kind;
  return g;
}

export class Combat {
  constructor(game) {
    this.g = game; this.cool = 0; this.cur = 'fist';
    const s = game.save; s.weapons = s.weapons || { pistol: 0, smg: 0 }; s.owned = s.owned || {};
    // kesan: garisan peluru & kilatan
    this.tracers = [];
    const tm = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 12; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const l = new THREE.Line(geo, tm.clone()); l.visible = false; l.frustumCulled = false; game.r.scene.add(l); this.tracers.push({ l, t: 0 });
    }
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,240,180,1)'); grd.addColorStop(1, 'rgba(255,160,40,0)');
    x.fillStyle = grd; x.fillRect(0, 0, 64, 64);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.flash.scale.setScalar(0.6); this.flash.visible = false; game.r.scene.add(this.flash);
    this.ti = 0; this._ray = new THREE.Ray(); this._v = new THREE.Vector3(); this._d = new THREE.Vector3();
  }
  get owned() { const w = this.g.save.weapons; return ORDER.filter((k) => k === 'fist' || (this.g.save.owned[k])); }
  give(kind, ammo) {
    const s = this.g.save; s.owned[kind] = true; s.weapons[kind] = (s.weapons[kind] || 0) + ammo; writeSave(s);
    if (this.cur === 'fist') this.equip(kind);
  }
  equip(kind) {
    if (!this.owned.includes(kind)) return;
    this.cur = kind; const ch = this.g.player?.char; if (!ch) return;
    ch.hold(kind === 'fist' ? null : gunMesh(kind));
  }
  cycle(dir) { const o = this.owned, i = o.indexOf(this.cur); this.equip(o[(i + dir + o.length) % o.length]); }

  // Semua sasaran yang boleh dipengsankan: pejalan kaki + pengawal misi
  targets() {
    const out = [...this.g.peds.list, ...(this.g.story?.guards || [])];
    // PvP: pemain lain yang berjalan kaki (tak dalam kereta / menumpang / tumpas)
    if (this.g.save.settings.pvp !== false) for (const r of this.g.remotes?.values() || []) {
      if (r.car || r.ride || r.passive || (r.ph ?? 100) <= 0 || !r.char.root.visible) continue;
      out.push({ x: r.x, y: r.y, z: r.z, down: 0, remote: r });
    }
    return out;
  }
  // PvP: hantar kecederaan kepada pemain lain (penerima yang tolak/terima ikut tetapan PvP dia)
  hitRemote(t, dmg) {
    const r = t.remote; this.g.session?.send({ t: 'hit', target: r.info.id, pv: 1, dmg });
    this.g.hud.toast(`Kena ${r.info.name}!`, 900); this.g.audio.beep(520, 0.05, 'square', 0.1);
  }
  knock(t, fx, fz, power = 4) {
    if (t.down > 0) return false;
    t.vx = fx * power; t.vz = fz * power; t.down = t.guard ? 1e9 : 6; t.flee = 0;
    if (t.guard) t.ko = true;
    return true;
  }
  panic(x, z, r = 30) {
    for (const p of this.g.peds.list) { const d = Math.hypot(p.x - x, p.z - z); if (d < r && p.down <= 0) { p.flee = 4; p.fx = (p.x - x) / (d || 1); p.fz = (p.z - z) / (d || 1); } }
  }

  update(dt, I) {
    const g = this.g, p = g.player; this.cool -= dt;
    for (const t of this.tracers) if (t.t > 0) { t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.08); if (t.t <= 0) t.l.visible = false; }
    if (this.flash.visible && (this.ft -= dt) <= 0) this.flash.visible = false;
    if (!p || p.vehicle || g.ride) { g.rig.aiming = false; return; }
    if (I.hit('Digit1')) this.equip('fist'); if (I.hit('Digit2')) this.equip('pistol'); if (I.hit('Digit3')) this.equip('smg');
    if (I.hit('KeyQ') || I.hit('WheelDown')) this.cycle(1); if (I.hit('WheelUp')) this.cycle(-1);
    const w = WEAPONS[this.cur];
    g.rig.aiming = this.cur !== 'fist' && I.down('Mouse2');
    // pose watak: bidik ke arah kamera (juga sekejap selepas menembak)
    const ch = p.char; g.r.camera.getWorldDirection(ch.aimDir);
    if (this.cur !== 'fist' && (g.rig.aiming || this.cool > -0.6)) { ch.aiming = true; p.yaw = Math.atan2(ch.aimDir.x, ch.aimDir.z); } else ch.aiming = false;
    const fire = this.cur === 'smg' ? I.down('Mouse0') : I.hit('Mouse0');
    if (!fire || this.cool > 0) return;
    this.cool = w.rate;
    if (this.cur === 'fist') return this._punch();
    const s = g.save; if ((s.weapons[this.cur] || 0) <= 0) { g.hud.toast('Peluru habis!'); g.audio.beep(200, 0.06, 'square', 0.08); return; }
    s.weapons[this.cur]--; this._shoot(w);
  }

  _punch() {
    const g = this.g, p = g.player; p.char.punch(); g.audio.beep(140, 0.08, 'triangle', 0.15);
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    for (const t of this.targets()) {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d > 2.0 || (dx * fx + dz * fz) / (d || 1) < 0.5) continue;
      if (t.remote) { this.hitRemote(t, 12); g.audio.crash(6); break; }
      if (!this.knock(t, fx, fz, 3)) continue;
      g.audio.crash(6);
      if (t.guard) { g.hud.toast('Pengawal pengsan!'); continue; }
      // rompak: duit + kadang-kadang senjata
      const cash = 15 + Math.floor(Math.random() * 60); g.addMoney(cash); g.audio.cash();
      let msg = `Rompak: +RM ${cash}`;
      if (!g.save.owned.pistol && Math.random() < 0.3) { this.give('pistol', 24); msg += ' · Dapat PISTOL! (tekan 2)'; }
      else if (g.save.owned.pistol && Math.random() < 0.35) { this.give('pistol', 12); msg += ' · +12 peluru'; }
      g.hud.toast(msg);
      if (g.freeish && !g.story?.active?.noCops) g.wanted.crime(1, 'Serang orang awam', g.hud);
      this.panic(t.x, t.z, 14);
      break;
    }
  }

  _shoot(w) {
    const g = this.g, cam = g.r.camera, p = g.player;
    cam.getWorldDirection(this._d); this._ray.set(cam.position, this._d);
    const muzzle = new THREE.Vector3(p.x + Math.sin(p.yaw) * 0.6, p.y + 1.35, p.z + Math.cos(p.yaw) * 0.6);
    let best = null, bd = w.range, hitPt = null;
    const test = (cx, cy, cz, r, obj) => {
      this._v.set(cx, cy, cz); const d = this._ray.distanceSqToPoint(this._v);
      if (d > r * r) return; const along = this._v.sub(this._ray.origin).dot(this._d);
      if (along > 1 && along < bd) { bd = along; best = obj; }
    };
    for (const t of this.targets()) if (t.down <= 0) test(t.x, (t.y ?? 0) + 1.1, t.z, 0.55, t);
    for (const u of g.wanted.units) test(u.v.x, u.v.y + 0.8, u.v.z, 1.4, u);
    // tembok bangunan menghalang peluru
    const wall = g.city.col.raycast(cam.position, this._d, w.range);
    if (wall < bd) { best = null; bd = wall; }
    hitPt = cam.position.clone().addScaledVector(this._d, bd);
    // kesan visual & bunyi
    this.tracer(muzzle, hitPt);
    const r2 = (v) => [+v.x.toFixed(1), +v.y.toFixed(1), +v.z.toFixed(1)];
    g.session?.send({ t: 'fx', k: 'shot', a: r2(muzzle), b: r2(hitPt) });
    g.audio.beep(this.cur === 'smg' ? 260 : 180, 0.07, 'sawtooth', 0.22); g._shake = Math.max(g._shake || 0, 0.12);
    this.panic(p.x, p.z, 35);
    if (g.freeish && !g.story?.active?.noCops) g.wanted.crime(this.cur === 'smg' ? 1 : 0.5, 'Tembak di bandar', g.hud);
    if (!best) return;
    if (best.v) { // kereta polis
      best.hits = (best.hits || 0) + 1;
      if (best.hits >= 8 && !best.disabled) { best.disabled = true; best.aggr = 0; best.v.health = 0; g.hud.toast('Kereta polis rosak!'); g.wanted.crime(1, 'Serang polis', g.hud); }
      return;
    }
    if (best.remote) { this.hitRemote(best, this.cur === 'smg' ? 9 : 22); return; }
    const fx = this._d.x, fz = this._d.z, l = Math.hypot(fx, fz) || 1;
    if (this.knock(best, fx / l, fz / l, 2.5)) { if (best.guard) g.hud.toast('Pengawal tumbang!'); }
  }

  // garisan peluru + kilatan muncung (juga untuk tembakan musuh & pemain lain)
  tracer(a, b) {
    const tr = this.tracers[this.ti++ % this.tracers.length];
    tr.l.geometry.setFromPoints([a, b]); tr.l.visible = true; tr.t = 0.08; tr.l.material.opacity = 1;
    this.flash.position.copy(a); this.flash.visible = true; this.ft = 0.05;
  }

  // Musuh menembak pemain dari titik o (Vector3). acc = peluang kena asas, dmg = kecederaan.
  enemyShot(o, acc, dmg, by) {
    const g = this.g, p = g.player, pv = p.vehicle;
    const tx = pv ? pv.x : p.x, ty = (pv ? pv.y : p.y) + 1.1, tz = pv ? pv.z : p.z;
    const d = this._d.set(tx - o.x, ty - o.y, tz - o.z), dist = d.length(); d.normalize();
    // tembok menghalang pandangan
    if (g.city.col.raycast(o, d, dist) < dist - 0.5) return false;
    const speed = pv ? Math.abs(pv.speed) : Math.hypot(p.vx, p.vz);
    let chance = acc * Math.max(0.25, 1 - dist / 45) * (speed > 5 ? 0.55 : 1) * (g.rig.aiming ? 0.85 : 1);
    const hit = Math.random() < chance;
    const end = new THREE.Vector3(tx, ty, tz);
    if (!hit) end.add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.3) * 1.5, (Math.random() - 0.5) * 3));
    this.tracer(o.clone(), end);
    g.audio.beep(150, 0.06, 'sawtooth', Math.max(0.04, 0.18 - dist / 300));
    if (hit) g.vitals.hurt(dmg, by);
    return true;
  }

  // Polis menembak bila 3+ bintang & dekat (unit kereta polis)
  updateEnemies(dt) {
    const g = this.g; if (!g.freeish || g.vitals.dead || g.ride) return;
    if (Math.ceil(g.wanted.stars) < 3) return;
    const p = g.player.vehicle || g.player;
    for (const u of g.wanted.units) {
      if (u.disabled) continue;
      const d = Math.hypot(u.v.x - p.x, u.v.z - p.z);
      u.shotT = (u.shotT ?? 1 + Math.random()) - dt;
      if (d > 30 || u.shotT > 0) continue;
      u.shotT = 0.9 + Math.random() * 0.9;
      this.enemyShot(new THREE.Vector3(u.v.x, u.v.y + 1.4, u.v.z), 0.45, 7, 'Polis');
    }
  }

  hudText() {
    const w = WEAPONS[this.cur];
    if (this.cur === 'fist') return `${w.icon} ${w.name}`;
    return `${w.icon} ${w.name} · ${this.g.save.weapons[this.cur] || 0}`;
  }
}
