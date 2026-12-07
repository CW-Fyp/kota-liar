// Pemain lain dalam rangkaian. Disimpan sebagai penimbal snapshot dan dirender
// sedikit di belakang masa sebenar (interpolasi) supaya pergerakan licin.
import { Character, makeNameTag } from './character.js';
import { NET } from '../config.js';
import { angleDiff } from '../core/rng.js';
import { applyFinish } from '../data/garage.js';
import { makeLightBar, flashLightBar } from './aiDriver.js';
import { gunMesh } from '../game/combat.js';

export class RemotePlayer {
  constructor(scene, assets, factory, info) {
    this.info = info; this.scene = scene; this.factory = factory;
    this.char = new Character(assets, info.model);
    this.tag = makeNameTag(info.name, '#ffd24a'); this.tag.position.y = 2.2; this.char.root.add(this.tag);
    scene.add(this.char.root);
    this.buf = []; this.car = null; this.carId = null;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.vx = 0; this.vz = 0;
  }
  push(s) {
    this.buf.push({ ...s, rt: performance.now() });
    if (this.buf.length > 30) this.buf.shift();
  }
  update(dt, night) {
    const rt = performance.now() - NET.INTERP_MS;
    let a = null, b = null;
    for (let i = this.buf.length - 1; i >= 0; i--) if (this.buf[i].rt <= rt) { a = this.buf[i]; b = this.buf[i + 1] || null; break; }
    if (!a) a = this.buf[0];
    if (!a) return;
    const t = b ? Math.min(1, (rt - a.rt) / Math.max(1, b.rt - a.rt)) : 0;
    const L = (u, v) => u + (v - u) * t;
    const px = this.x, pz = this.z;
    this.x = b ? L(a.p[0], b.p[0]) : a.p[0]; this.y = b ? L(a.p[1], b.p[1]) : a.p[1]; this.z = b ? L(a.p[2], b.p[2]) : a.p[2];
    this.yaw = b ? a.r + angleDiff(a.r, b.r) * t : a.r;
    this.vx = (this.x - px) / Math.max(dt, 1e-3); this.vz = (this.z - pz) / Math.max(dt, 1e-3); this.speed = Math.hypot(this.vx, this.vz);

    // dalam kereta?
    const carInfo = a.c;
    if (carInfo && this.carId !== carInfo.id) {
      this._dropCar(); this.car = this.factory.createFull(carInfo.col); this.scene.add(this.car.group); this.carId = carInfo.id;
      if (carInfo.f) applyFinish(this.car.paintMat, carInfo.f);
    }
    // lampu polis (mod Polis vs Penjahat)
    if (this.car && carInfo?.pb && !this.bar) { this.bar = makeLightBar(); this.car.group.children[0].add(this.bar); }
    if (this.bar) flashLightBar(this.bar, performance.now() / 1000);
    this.hp = a.hp ?? 100; this.wanted = a.w || 0; this.ride = a.rd || null; this.role = a.ro || null;
    if (!carInfo && this.car) this._dropCar();
    if (this.car) {
      this.car.group.position.set(this.x, this.y, this.z); this.car.group.rotation.set(0, this.yaw, 0);
      const spin = (carInfo.w || 0);
      this.car.wheels.forEach((w, i) => { w.rotation.x = -spin; if (i < 2) { w.rotation.order = 'YXZ'; w.rotation.y = carInfo.st || 0; } });
      const on = night > 0.5; this.car.head.emissiveIntensity = on ? 4 : 0; this.car.tail.emissiveIntensity = carInfo.br ? 5 : on ? 1.2 : 0.15;
      for (const l of this.car.lights) l.intensity = on ? 60 : 0;
      this.char.root.visible = true; this.char.model && (this.char.model.visible = false);
      this.char.root.position.set(this.x, this.y + 0.6, this.z); // tanda nama ikut kereta
    } else if (a.rd) {
      this.char.root.visible = false;
    } else {
      this.char.root.visible = true;
      if (this.char.model) this.char.model.visible = true;
      this.char.root.position.set(this.x, this.y, this.z); this.char.root.rotation.y = this.yaw;
      this.char.setState(a.a || 'idle', a.a === 'run' ? 1 : 1.1);
      // senjata & bidikan pemain lain
      const wp = a.wp === 'pistol' || a.wp === 'smg' ? a.wp : null;
      if (wp !== this.wp) { this.wp = wp; this.char.hold(wp ? gunMesh(wp) : null); }
      this.char.aiming = !!(wp && a.am); this.char.aimDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.ph = a.ph ?? 100; this.passive = !!a.ps;
      this.char.lie = this.ph <= 0 ? Math.min(1, this.char.lie + dt * 3) : Math.max(0, this.char.lie - dt * 3);
      this.char.update(dt);
    }
  }
  _dropCar() { if (this.car) this.factory.disposeFull(this.car); this.car = null; this.carId = null; this.bar = null; }
  dispose() { this._dropCar(); this.char.dispose(); this.tag.material.map.dispose(); this.tag.material.dispose(); }
}
