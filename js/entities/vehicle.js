// Fizik kereta gaya arcade (GTA): pecutan, brek, undur, stereng ikut laju,
// brek tangan untuk drift, perlanggaran dengan bangunan.
import { clamp, damp } from '../core/rng.js';

export class Vehicle {
  constructor({ id, x, z, yaw, color, model }) {
    this.id = id; this.color = color; this.model = model;   // model = kereta penuh dari CarFactory
    this.x = x; this.z = z; this.y = 0; this.yaw = yaw;
    this.vx = 0; this.vz = 0; this.vF = 0; this.steer = 0; this.yawRate = 0;
    this.wheelSpin = 0; this.roll = 0; this.pitch = 0;
    this.lightsOn = false; this.braking = false;
    this.radius = 1.15;
    this.health = 100;   // untuk mod Derby
    this.tune = { accel: 1, top: 1, grip: 1, steer: 1 }; // naik taraf dari garaj
  }
  get speed() { return Math.hypot(this.vx, this.vz); }

  update(dt, c, city) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw);
    let vF = this.vx * fx + this.vz * fz, vL = this.vx * lx + this.vz * lz;
    const T = this.tune, MAX = 52 * T.top, REV = -12;
    this.braking = false;
    if (c.throttle > 0) vF += c.throttle * 15 * T.accel * (1 - clamp(vF / MAX, 0, 1)) * dt;
    if (c.brake > 0) {
      if (vF > 0.8) { vF -= 19 * dt; this.braking = true; }
      else vF = Math.max(REV, vF - 8 * dt);
    }
    // seretan udara + geseran golek
    vF -= vF * 0.12 * dt;
    if (!c.throttle && !c.brake) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 2.5 * dt);
    if (c.handbrake) { vF -= Math.sign(vF) * Math.min(Math.abs(vF), 7 * dt); this.braking = true; }

    // stereng: sudut maksimum berkurang pada laju tinggi supaya stabil
    const maxSteer = 0.6 * T.steer / (1 + Math.abs(vF) / 20);
    this.steer = damp(this.steer, c.steer * maxSteer, 8, dt);
    let yawRate = (vF / 2.7) * Math.tan(this.steer);
    if (c.handbrake && Math.abs(vF) > 6) yawRate *= 1.5;
    this.yawRate = yawRate;
    this.yaw += yawRate * dt;

    // cengkaman tayar: hapuskan gelinciran sisi (kurang semasa brek tangan = drift)
    const grip = (c.handbrake ? 1.6 : 8.5) * T.grip;
    vL *= Math.exp(-grip * dt);
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw), nlx = Math.cos(this.yaw), nlz = -Math.sin(this.yaw);
    this.vx = nfx * vF + nlx * vL; this.vz = nfz * vF + nlz * vL;
    this.vF = vF;

    this.x += this.vx * dt; this.z += this.vz * dt;
    let impact = 0;
    // dua bulatan (hadapan & belakang) melawan bangunan / pokok / tiang
    for (const off of [1.25, -1.25]) {
      const p = { x: this.x + nfx * off, z: this.z + nfz * off };
      const r = city.col.resolveCircle(p, this.radius, 0.5);
      if (r.hit) {
        this.x += p.x - (this.x + nfx * off); this.z += p.z - (this.z + nfz * off);
        const vn = this.vx * r.nx + this.vz * r.nz;
        if (vn < 0) { this.vx -= r.nx * vn * 1.35; this.vz -= r.nz * vn * 1.35; this.vx *= 0.8; this.vz *= 0.8; impact = Math.max(impact, -vn); }
      }
    }
    // ketinggian (naik kaki lima) + gerak badan
    const gh = city.heightAt(this.x, this.z);
    this.y = damp(this.y, gh, 12, dt);
    this.roll = damp(this.roll, clamp(-vL * 0.02 - yawRate * vF * 0.004, -0.09, 0.09), 6, dt);
    this.wheelSpin += vF * dt / 0.34;
    return impact;
  }

  // Kemas kini model 3D penuh
  sync(night) {
    const m = this.model; if (!m) return;
    m.group.position.set(this.x, this.y, this.z);
    m.group.rotation.set(0, this.yaw, 0, 'YXZ');
    if (m.group.children[0]) m.group.children[0].rotation.z = this.roll;
    m.wheels.forEach((w, i) => {
      w.rotation.x = -this.wheelSpin;
      if (i < 2) { w.rotation.order = 'YXZ'; w.rotation.y = this.steer; }
    });
    const lights = this.lightsOn || night > 0.5;
    m.head.emissiveIntensity = lights ? 4 : 0;
    m.tail.emissiveIntensity = this.braking ? 5 : (lights ? 1.2 : 0.15);
    for (const l of m.lights) l.intensity = lights ? 60 : 0;
  }
}
