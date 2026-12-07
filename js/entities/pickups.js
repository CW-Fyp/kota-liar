// Duit bersinar, pek nyawa & perisai di kaki lima. Kutip untuk tambah RM. Muncul semula selepas 60 saat.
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
    // Pek nyawa (putih + salib merah) & perisai badan (biru)
    const used = new Set(spots), rest = city.pickupSpots.filter((s) => !used.has(s)).sort(() => 0.5 - Math.random());
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 });
    const red = new THREE.MeshStandardMaterial({ color: 0xe02424, emissive: 0xff2020, emissiveIntensity: 0.6 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x1f5fb8, emissive: 0x2a7bff, emissiveIntensity: 0.35, roughness: 0.6 });
    const kit = new RoundedBoxGeometry(0.55, 0.4, 0.22, 3, 0.04), bar = new THREE.BoxGeometry(0.3, 0.08, 0.24), vest = new RoundedBoxGeometry(0.55, 0.6, 0.2, 3, 0.08);
    const ringH = ringMat.clone(); ringH.color.set(0xff4a4a); const ringA = ringMat.clone(); ringA.color.set(0x4aa3ff);
    rest.slice(0, 14).forEach((s, i) => {
      const kind = i % 3 === 2 ? 'ar' : 'hp', g = new THREE.Group(), m = new THREE.Group();
      if (kind === 'hp') { m.add(new THREE.Mesh(kit, white)); const c1 = new THREE.Mesh(bar, red), c2 = c1.clone(); c2.rotation.z = Math.PI / 2; m.add(c1, c2); }
      else m.add(new THREE.Mesh(vest, blue));
      m.position.y = 0.9; m.traverse((o) => { o.castShadow = !!o.isMesh; }); g.add(m);
      const ring = new THREE.Mesh(ringGeo, kind === 'hp' ? ringH : ringA); ring.position.y = 0.05; g.add(ring);
      g.position.set(s.x, city.heightAt(s.x, s.z), s.z); scene.add(g);
      this.list.push({ g, m, x: s.x, z: s.z, cd: 0, kind, value: kind === 'hp' ? 50 : 50 });
    });
  }
  update(dt, pos, inCar, onCollect) {
    const t = performance.now() / 1000;
    for (const p of this.list) {
      if (p.cd > 0) { p.cd -= dt; if (p.cd <= 0) p.g.visible = true; continue; }
      p.m.rotation.y = t * 2; p.m.position.y = 0.9 + Math.sin(t * 3 + p.x) * 0.12;
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < (inCar ? 2.6 : 1.3) && onCollect(p.value, p.kind || 'cash') !== false) { p.g.visible = false; p.cd = p.kind ? 90 : 60; }
    }
  }
}
