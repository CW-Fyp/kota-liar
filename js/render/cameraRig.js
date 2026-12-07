// Kamera orang ketiga: ikut pemain, tetikus untuk pusing, auto ke belakang kereta,
// dan tak tembus dinding bangunan.
import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/rng.js';

export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.yaw = 0; this.pitch = 0.25; this.dist = 4.5;
    this.idle = 10; this.target = new THREE.Vector3(); this.sens = 1.4; this.baseFov = 62; this.invert = false; this.aiming = false;
    this._dir = new THREE.Vector3(); this._o = new THREE.Vector3();
  }
  update(dt, input, focus, inCar, carYaw, speed, col) {
    const dx = input.mouseDX, dy = input.mouseDY;
    if (dx || dy) this.idle = 0; else this.idle += dt;
    this.yaw -= dx * 0.0022 * this.sens;
    this.pitch = clamp(this.pitch + (this.invert ? -dy : dy) * 0.0018 * this.sens, -0.35, 1.2);
    // dalam kereta: kamera kembali ke belakang selepas tetikus berhenti
    if (inCar && this.idle > 1.0 && speed > 2) {
      this.yaw = dampAngle(this.yaw, carYaw, 2.5, dt);
      this.pitch = damp(this.pitch, 0.18, 2, dt);
    }
    const wantDist = inCar ? 7.2 + Math.min(speed, 40) * 0.06 : (this.aiming ? 2.3 : 4.3);
    this.dist = damp(this.dist, wantDist, 4, dt);
    const h = inCar ? 1.6 : 1.55;
    this.target.set(focus.x, focus.y + h, focus.z);

    const cp = Math.cos(this.pitch);
    this._dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp).normalize();
    const hit = col.raycast(this.target, this._dir, this.dist);
    const d = Math.max(0.8, hit - 0.35);
    this._o.copy(this.target).addScaledVector(this._dir, d);
    // sisi kanan sedikit (gaya GTA) bila berjalan
    const side = this.aiming ? 0.75 : 0.45;
    if (!inCar) { this._o.x += -Math.cos(this.yaw) * side; this._o.z += Math.sin(this.yaw) * side; }
    this._o.y = Math.max(this._o.y, focus.y + 0.4);
    this.cam.position.copy(this._o);
    const look = this.target.clone(); if (!inCar) { look.x += -Math.cos(this.yaw) * side; look.z += Math.sin(this.yaw) * side; }
    this.cam.lookAt(look);
    const fov = inCar ? this.baseFov + Math.min(speed, 45) * 0.32 : (this.aiming ? this.baseFov - 14 : this.baseFov);
    if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov = damp(this.cam.fov, fov, 3, dt); this.cam.updateProjectionMatrix(); }
  }
}
