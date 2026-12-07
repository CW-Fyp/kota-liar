// Model kereta realistik (glTF) + cat berkilat (clearcoat) + bayang AO di bawah kereta.
// Dua cara render:
//  1) "Penuh" - untuk kereta yang dipandu (roda berpusing, lampu).
//  2) "Instanced" - semua kereta trafik & parkir dalam beberapa draw call sahaja (laju).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CAR_LEN = 4.6;

const PAINTS = ['#c0392b', '#1f3a93', '#f2f2f2', '#111111', '#7f8c8d', '#f1c40f', '#16a085', '#8e44ad', '#d35400', '#2c3e50', '#bdc3c7', '#6d1a1a'];
export const randomPaint = (rng = Math.random) => PAINTS[Math.floor(rng() * PAINTS.length)];

export class CarFactory {
  constructor(scene, assets) {
    this.scene = scene;
    this.ok = !!assets.car;
    this.bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.03 });
    this.glassMat = new THREE.MeshPhysicalMaterial({ color: 0x111418, metalness: 0.2, roughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 1.5 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.2, roughness: 0.2 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xfff2d0, emissiveIntensity: 0.0, roughness: 0.1, metalness: 0.3 });

    if (this.ok) {
      const src = assets.car.scene.children[0].clone(true);
      // Normalkan saiz kepada panjang CAR_LEN, hadapan menghala +Z, roda atas tanah (y=0)
      const box = new THREE.Box3().setFromObject(src); const size = box.getSize(new THREE.Vector3());
      const longZ = size.z >= size.x;
      const s = CAR_LEN / Math.max(size.x, size.z);
      const root = new THREE.Group(); root.add(src);
      src.scale.multiplyScalar(s); src.rotation.y = longZ ? Math.PI : Math.PI / 2; // model asal menghala -Z
      root.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(src);
      src.position.y -= b2.min.y; src.position.x -= (b2.min.x + b2.max.x) / 2; src.position.z -= (b2.min.z + b2.max.z) / 2;
      root.updateMatrixWorld(true);
      // Tukar bahan ikut nama
      src.traverse((o) => {
        if (!o.isMesh) return;
        const n = (o.material?.name || '') + ' ' + o.name;
        if (/Body_Color|body/i.test(n) && !/carbon/i.test(n)) o.material = this.bodyMat, o.userData.paint = true;
        else if (/Glass_Gray|glass$/i.test(n)) o.material = this.glassMat;
        else if (/Taillight|lights_red/i.test(n)) o.material = this.tailMat;
        else if (/Projector|lights$/i.test(n)) o.material = this.headMat;
        o.castShadow = true; o.receiveShadow = false;
      });
      this.template = root;
      this.halfW = (b2.max.x - b2.min.x) / 2;
    }
    // Dua lampu hadapan SEBENAR dikongsi (bilangan lampu tetap => tiada kompil semula shader / sentak)
    this.sharedLights = [-0.62, 0.62].map((x) => {
      const sl = new THREE.SpotLight(0xfff2d6, 0, 45, 0.42, 0.55, 1.6);
      sl.position.set(x, 0.75, CAR_LEN / 2 - 0.2); sl.target.position.set(x * 1.5, 0, CAR_LEN / 2 + 14);
      scene.add(sl, sl.target); return sl;
    });
    // Bayang lembut di bawah kereta (tekstur AO)
    if (assets.carAO) {
      this.aoMat = new THREE.MeshBasicMaterial({ map: assets.carAO, blending: THREE.MultiplyBlending, toneMapped: false, transparent: true, depthWrite: false, premultipliedAlpha: true });
      this.aoGeo = new THREE.PlaneGeometry(2.2, 5.0); this.aoGeo.rotateX(-Math.PI / 2); this.aoGeo.translate(0, 0.03, 0);
    }
  }

  // ---------- KERETA PENUH ----------
  createFull(color, withLights = false) {
    const g = new THREE.Group();
    let wheels = [], body = null, paintMat = this.bodyMat.clone(), tail = this.tailMat.clone(), head = this.headMat.clone();
    paintMat.color.set(color);
    if (this.ok) {
      const m = this.template.clone(true);
      m.traverse((o) => {
        if (!o.isMesh) return;
        if (o.userData.paint) o.material = paintMat;
        else if (o.material === this.tailMat) o.material = tail;
        else if (o.material === this.headMat) o.material = head;
      });
      for (const n of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) { const w = m.getObjectByName(n); if (w) wheels.push(w); }
      body = m; g.add(m);
    } else { // fallback tanpa model
      body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, CAR_LEN), paintMat); body.position.y = 0.7; body.castShadow = true; g.add(body);
    }
    if (this.aoMat) g.add(new THREE.Mesh(this.aoGeo, this.aoMat));
    // Lampu hadapan sebenar (dihidupkan waktu malam)
    const lights = withLights ? this.sharedLights : [];
    for (const sl of lights) g.add(sl, sl.target);
    return { group: g, wheels, paintMat, tail, head, lights, setColor: (c) => paintMat.color.set(c) };
  }
  disposeFull(car) {
    for (const sl of car.lights) { sl.intensity = 0; this.scene.add(sl, sl.target); }
    car.group.removeFromParent();
    car.paintMat.dispose(); car.tail.dispose(); car.head.dispose();
  }
}

// ---------- KERETA INSTANCED ----------
// Gabungkan geometri model ikut bahan, kemudian satu InstancedMesh setiap bahan.
export class CarInstances {
  constructor(scene, factory, capacity) {
    this.capacity = capacity; this.meshes = []; this.free = [];
    for (let i = capacity - 1; i >= 0; i--) this.free.push(i);
    const byMat = new Map();
    if (factory.ok) {
      factory.template.updateMatrixWorld(true);
      factory.template.traverse((o) => {
        if (!o.isMesh) return;
        let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
        if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        if (!geo.attributes.normal) geo.computeVertexNormals();
        if (!geo.index) geo = geo.toNonIndexed(), geo.setIndex([...Array(geo.attributes.position.count).keys()]);
        const key = o.material; if (!byMat.has(key)) byMat.set(key, []); byMat.get(key).push(geo);
      });
    } else {
      byMat.set(factory.bodyMat, [new THREE.BoxGeometry(1.9, 1.2, CAR_LEN).translate(0, 0.7, 0)]);
    }
    for (const [mat, geos] of byMat) {
      const merged = mergeGeometries(geos, false);
      const im = new THREE.InstancedMesh(merged, mat, capacity);
      im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false;
      if (mat === factory.bodyMat) { this.body = im; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3); }
      this.meshes.push(im); scene.add(im);
    }
    if (factory.aoMat) { this.ao = new THREE.InstancedMesh(factory.aoGeo, factory.aoMat, capacity); this.ao.frustumCulled = false; scene.add(this.ao); this.meshes.push(this.ao); }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0); this._c = new THREE.Color();
    for (let i = 0; i < capacity; i++) for (const im of this.meshes) im.setMatrixAt(i, this._zero);
    this.dirty = true;
  }
  alloc(color) { const s = this.free.pop(); if (s === undefined) return -1; this.setColor(s, color); return s; }
  release(slot) { if (slot < 0) return; for (const im of this.meshes) im.setMatrixAt(slot, this._zero); this.free.push(slot); this.dirty = true; }
  setColor(slot, color) { if (this.body) { this.body.setColorAt(slot, this._c.set(color)); this.body.instanceColor.needsUpdate = true; } }
  set(slot, x, y, z, yaw, roll = 0) {
    if (slot < 0) return;
    this._q.setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ'));
    this._m.compose(this._v.set(x, y, z), this._q, this._s);
    for (const im of this.meshes) im.setMatrixAt(slot, this._m);
    this.dirty = true;
  }
  flush() { if (!this.dirty) return; for (const im of this.meshes) im.instanceMatrix.needsUpdate = true; this.dirty = false; }
}
