// Pemain tempatan: berjalan/berlari/melompat, atau memandu kereta.
import { Character } from './character.js';
import { dampAngle } from '../core/rng.js';

export class Player {
  constructor(scene, assets, profile, spawn) {
    this.profile = profile;
    this.char = new Character(assets, profile.model);
    scene.add(this.char.root);
    this.x = spawn.x; this.z = spawn.z; this.y = 0.15; this.vy = 0; this.yaw = 0;
    this.vx = 0; this.vz = 0; this.grounded = true;
    this.vehicle = null;   // Vehicle bila sedang memandu
    this.anim = 'idle';
  }

  // camYaw: arah kamera supaya W = gerak ke depan skrin
  updateFoot(dt, input, camYaw, city) {
    const f = input.axis('KeyS', 'KeyW'), s = input.axis('KeyA', 'KeyD');
    const sprint = input.down('ShiftLeft') || input.down('ShiftRight');
    let mx = 0, mz = 0;
    if (f || s) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
      mx = fx * f + rx * s; mz = fz * f + rz * s;
      const l = Math.hypot(mx, mz); mx /= l; mz /= l;
    }
    const speed = (f || s) ? (sprint ? 7.6 : 4.6) : 0;
    const accel = this.grounded ? 14 : 3;
    this.vx += (mx * speed - this.vx) * Math.min(1, accel * dt);
    this.vz += (mz * speed - this.vz) * Math.min(1, accel * dt);
    if (speed) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), 12, dt);

    // lompat + graviti
    const ground = city.heightAt(this.x, this.z);
    if (this.grounded && input.hit('Space')) { this.vy = 5.2; this.grounded = false; }
    this.vy -= 15 * dt; this.y += this.vy * dt;
    if (this.y <= ground) { this.y = ground; this.vy = 0; this.grounded = true; }
    else if (this.y - ground > 0.25) this.grounded = false;

    this.x += this.vx * dt; this.z += this.vz * dt;
    const p = { x: this.x, z: this.z }; city.col.resolveCircle(p, 0.38, this.y); this.x = p.x; this.z = p.z;

    const v = Math.hypot(this.vx, this.vz);
    if (v < 0.4) this.char.setState('idle');
    else if (v < 3) this.char.setState('walk', 1.1);
    else this.char.setState('run', sprint ? 1.25 : 0.95);
    this.anim = this.char.state;
  }

  syncModel(dt) {
    const r = this.char.root;
    r.visible = !this.vehicle;
    r.position.set(this.x, this.y, this.z);
    r.rotation.y = this.yaw;
    this.char.update(dt);
  }
  get pos() { return this.vehicle ? { x: this.vehicle.x, y: this.vehicle.y, z: this.vehicle.z } : { x: this.x, y: this.y, z: this.z }; }
  get heading() { return this.vehicle ? this.vehicle.yaw : this.yaw; }
}
