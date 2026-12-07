// Watak 3D manusia bertulang (skinned) dengan animasi Idle / Jalan / Lari dan peralihan lembut.
// Model: Askar (Soldier), Lelaki (Ready Player Me), Perempuan (Michelle). Animasi Mixamo
// dipindahkan (retarget ikut nama tulang) ke model yang tiada animasi jalan sendiri.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// yaw: putaran supaya muka model menghala +Z (arah hadapan game). Diukur dari arah jari kaki.
export const MODELS = {
  soldier:  { src: 'soldier',  clips: 'soldier', names: { idle: 'Idle', walk: 'Walk', run: 'Run' }, yaw: Math.PI, scale: 1.1 },
  lelaki:   { src: 'rpm',      clips: 'soldier', names: { idle: 'Idle', walk: 'Walk', run: 'Run' }, yaw: 0, scale: 0.94, strip: 'mixamorig' },
  perempuan:{ src: 'michelle', clips: 'soldier', names: { idle: 'Idle', walk: 'Walk', run: 'Run' }, yaw: 0, scale: 1.04 },
  xbot:     { src: 'xbot',     clips: 'xbot',    names: { idle: 'idle', walk: 'walk', run: 'run' }, yaw: 0, scale: 1 },
};
export const PLAYER_MODELS = [['lelaki', 'Lelaki'], ['perempuan', 'Perempuan'], ['soldier', 'Askar']];

// Cache klip yang sudah di-retarget bagi setiap model
const clipCache = new Map();
const firstSkinned = (root) => { let m = null; root.traverse((o) => { if (!m && o.isSkinnedMesh) m = o; }); return m; };
function clipsFor(assets, key) {
  if (clipCache.has(key)) return clipCache.get(key);
  const cfg = MODELS[key], srcG = assets[cfg.clips], out = {};
  const src = srcG?.animations || [];
  if (cfg.clips === cfg.src) {
    for (const k of ['idle', 'walk', 'run']) { const c = THREE.AnimationClip.findByName(src, cfg.names[k]); if (c) out[k] = c; }
  } else {
    // Salin putaran tulang Mixamo terus (rangka sama jenis). Trek posisi/skala dibuang (unit berbeza).
    // Pinggul (Hips) diperbetulkan: q' = rehatSasaran * inverse(rehatSumber) * q  -> pinggul bergoyang
    // seperti asal tanpa mewarisi orientasi rangka sumber (yang dulu menyebabkan watak baring).
    const findBone = (root, re) => { let b = null; root.traverse((o) => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
    const sh = findBone(srcG.scene, /Hips$/), th = findBone(assets[cfg.src].scene, /Hips$/);
    const off = sh && th ? th.quaternion.clone().multiply(sh.quaternion.clone().invert()) : null;
    const q = new THREE.Quaternion();
    for (const k of ['idle', 'walk', 'run']) {
      const c = THREE.AnimationClip.findByName(src, cfg.names[k]); if (!c) continue;
      const tracks = [];
      for (const t of c.tracks) {
        if (!t.name.endsWith('.quaternion')) continue;
        const tt = t.clone(); if (cfg.strip) tt.name = tt.name.replace(cfg.strip, '');
        if (/Hips\.quaternion$/.test(tt.name)) {
          if (!off) continue;
          const v = tt.values;
          for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i).premultiply(off).normalize().toArray(v, i); }
        }
        tracks.push(tt);
      }
      out[k] = new THREE.AnimationClip(c.name, c.duration, tracks);
    }
  }
  clipCache.set(key, out); return out;
}

export class Character {
  constructor(assets, modelName = 'lelaki', tint = null) {
    if (!MODELS[modelName]) modelName = 'lelaki';
    if (!assets[MODELS[modelName].src]) modelName = 'soldier'; // model gagal dimuat: guna askar
    const cfg = MODELS[modelName];
    this.root = new THREE.Group();
    this.actions = {};
    const g = assets[cfg.src];
    if (g) {
      const m = SkeletonUtils.clone(g.scene);
      m.rotation.y = cfg.yaw; m.scale.multiplyScalar(cfg.scale);
      m.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        // warna pakaian berbeza untuk pejalan kaki (kulit/mata/gigi tak diubah)
        if (tint && o.material && /Outfit|Body|Surface|Ch03/i.test(o.material.name) && !/Skin|Eye|Teeth/i.test(o.material.name)) {
          o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(tint), 0.55);
        }
      });
      this.root.add(m); this.model = m;
      // Klip hasil retarget menggunakan laluan .bones[...] jadi mixer mesti pada SkinnedMesh
      this.mixer = new THREE.AnimationMixer(m);
      const clips = clipsFor(assets, modelName);
      for (const k of ['idle', 'walk', 'run']) if (clips[k]) { const a = this.mixer.clipAction(clips[k]); a.play(); a.setEffectiveWeight(0); this.actions[k] = a; }
      // tulang untuk pose prosedural (bidik / tumbuk) & pegang senjata
      const B = {}, want = new Set(['RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'Spine2']);
      m.traverse((o) => { if (!o.isBone) return; const n = o.name.replace(/^mixamorig:?/, ''); if (want.has(n) && !B[n]) B[n] = o; });
      this.bones = B; this.handBone = B.RightHand;
    } else { // fallback: kapsul licin
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 8, 16), new THREE.MeshStandardMaterial({ color: tint || 0x3366aa, roughness: 0.6 }));
      mesh.position.y = 0.85; mesh.castShadow = true; this.root.add(mesh);
    }
    this.weights = { idle: 1, walk: 0, run: 0 };
    this.state = 'idle'; this.timeScale = 1;
    this.lie = 0;      // 0 berdiri, 1 terbaring (pengsan)
    this.punchT = 0;   // masa tinggal animasi tumbukan
    this.punchSide = 1;
    this.aimW = 0;     // 0..1 berat pose bidik
    this.aiming = false;
    this.aimDir = new THREE.Vector3(0, 0, 1); // arah bidik (dunia)
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3();
  }

  setState(s, timeScale = 1) { this.state = s; this.timeScale = timeScale; }
  punch() { this.punchT = 0.32; this.punchSide = -this.punchSide; }

  // Pegang senjata (mesh dilekat ke tulang tangan kanan)
  hold(mesh) {
    if (this.held) this.held.removeFromParent();
    this.held = mesh || null;
    if (mesh) this.root.add(mesh); // diletak di tangan setiap frame (lihat _placeHeld)
  }

  // Pusingkan tulang supaya arah ke anak tulangnya menghala ke 'dir' (dunia), dengan berat w
  _point(bone, child, dir, w) {
    if (!bone || !child || w <= 0) return;
    const qcur = bone.getWorldQuaternion(this._q);
    const axis = this._v.copy(child.position).normalize().applyQuaternion(qcur);
    const target = this._q2.setFromUnitVectors(axis, dir).multiply(qcur);
    qcur.slerp(target, w);
    const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    bone.quaternion.copy(pq.multiply(qcur));
    bone.updateMatrixWorld(true);
  }
  _pose(dt) {
    const B = this.bones; if (!B || !B.RightArm) return;
    this.aimW += ((this.aiming ? 1 : 0) - this.aimW) * Math.min(1, dt * 12);
    const fwd = this.aimDir;
    this.root.updateMatrixWorld(true);
    if (this.aimW > 0.01) { // pegang senjata dua tangan ke arah bidik
      const right = this._v2.set(fwd.z, 0, -fwd.x).normalize().multiplyScalar(-1);
      const toGun = fwd.clone().addScaledVector(right, 0.55).normalize();
      this._point(B.RightArm, B.RightForeArm, fwd, this.aimW);
      this._point(B.RightForeArm, B.RightHand, fwd, this.aimW);
      this._point(B.LeftArm, B.LeftForeArm, toGun, this.aimW * 0.9);
      this._point(B.LeftForeArm, B.LeftHand, toGun, this.aimW * 0.9);
    }
    if (this.punchT > 0) { // tumbukan: lengan meluncur ke depan dan ditarik semula
      const k = Math.sin((1 - this.punchT / 0.32) * Math.PI);
      const dir = fwd.clone(); dir.y += 0.12; dir.normalize();
      const [A, F, H] = this.punchSide > 0 ? [B.RightArm, B.RightForeArm, B.RightHand] : [B.LeftArm, B.LeftForeArm, B.LeftHand];
      this._point(A, F, dir, k); this._point(F, H, dir, k);
    }
  }
  _placeHeld() {
    if (!this.held || !this.handBone) return;
    const hp = this.handBone.getWorldPosition(new THREE.Vector3());
    this.held.position.copy(this.root.worldToLocal(hp.clone()));
    const dir = this.aimW > 0.3 ? this.aimDir : this._v.set(Math.sin(this.root.rotation.y), -1.4, Math.cos(this.root.rotation.y)).normalize();
    this.held.lookAt(hp.addScaledVector(dir, 1));
  }

  update(dt) {
    if (!this.mixer) return;
    for (const k of ['idle', 'walk', 'run']) {
      const target = this.state === k ? 1 : 0;
      this.weights[k] += (target - this.weights[k]) * Math.min(1, dt * 8);
      const a = this.actions[k]; if (a) { a.setEffectiveWeight(this.weights[k]); a.timeScale = this.timeScale; }
    }
    this.mixer.update(dt);
    if (this.model) {
      if (this.punchT > 0) this.punchT = Math.max(0, this.punchT - dt);
      const lean = this.punchT > 0 ? Math.sin((1 - this.punchT / 0.32) * Math.PI) * 0.08 : 0;
      this.model.rotation.x = -this.lie * Math.PI / 2 + lean;
      if (this.lie < 0.5) this._pose(dt);
      this._placeHeld();
    }
  }
  dispose() { this.root.removeFromParent(); this.mixer?.stopAllAction(); }
}

// Tanda nama di atas kepala pemain lain
export function makeNameTag(text, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = 'bold 52px Segoe UI, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(500, g.measureText(text).width + 50);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(256 - w / 2, 10, w, 76, 38); g.fill();
  g.fillStyle = color; g.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
  s.scale.set(2.4, 0.45, 1); s.renderOrder = 999;
  return s;
}
