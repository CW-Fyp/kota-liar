// Duit bersinar di kaki lima. Kutip untuk tambah RM. Muncul semula selepas 60 saat.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export class Pickups {
  constructor(scene, city, T, count) {
    this.list = [];
    const geo = new RoundedBoxGeometry(0.9, 0.45, 0.1, 3, 0.04);
    const mat = new THREE.MeshStandardMaterial({ map: T.cash, emissive: 0x2bff6a, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.1 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
    const ringGeo = new THREE.RingGeometry(0.55, 0.8, 40); ringGeo.rotateX(-Math.PI / 2);
    const spots = [...city.pickupSpots].sort(() => 0.5 - Math.random()).slice(0, count);
    for (const s of spots) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(geo, mat); m.position.y = 0.9; m.castShadow = true; g.add(m);
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.05; g.add(ring);
      g.position.set(s.x, city.heightAt(s.x, s.z), s.z); scene.add(g);
      this.list.push({ g, m, x: s.x, z: s.z, cd: 0, value: [50, 100, 150, 200][Math.floor(Math.random() * 4)] });
    }
  }
  update(dt, pos, inCar, onCollect) {
    const t = performance.now() / 1000;
    for (const p of this.list) {
      if (p.cd > 0) { p.cd -= dt; if (p.cd <= 0) p.g.visible = true; continue; }
      p.m.rotation.y = t * 2; p.m.position.y = 0.9 + Math.sin(t * 3 + p.x) * 0.12;
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < (inCar ? 2.6 : 1.3)) { p.g.visible = false; p.cd = 60; onCollect(p.value); }
    }
  }
}
