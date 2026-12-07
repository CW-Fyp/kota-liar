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
    for (const k of ['idle', 'walk', 'run']) {
      const c = THREE.AnimationClip.findByName(src, cfg.names[k]); if (!c) continue;
      // pinggul (Hips) dibuang: ia membawa orientasi rangka sumber yang berbeza (watak jadi baring)
      const tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion') && !/Hips\.quaternion$/.test(t.name)).map((t) => {
        const tt = t.clone(); if (cfg.strip) tt.name = tt.name.replace(cfg.strip, ''); return tt;
      });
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
      // tulang tangan kanan (untuk pegang senjata)
      m.traverse((o) => { if (o.isBone && /RightHand$/.test(o.name)) this.handBone = o; });
    } else { // fallback: kapsul licin
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 8, 16), new THREE.MeshStandardMaterial({ color: tint || 0x3366aa, roughness: 0.6 }));
      mesh.position.y = 0.85; mesh.castShadow = true; this.root.add(mesh);
    }
    this.weights = { idle: 1, walk: 0, run: 0 };
    this.state = 'idle'; this.timeScale = 1;
    this.lie = 0;      // 0 berdiri, 1 terbaring (pengsan)
    this.punchT = 0;   // animasi tumbukan ringkas (badan terhuyung ke depan)
  }

  setState(s, timeScale = 1) { this.state = s; this.timeScale = timeScale; }
  punch() { this.punchT = 0.35; }

  // Pegang senjata (mesh dilekat ke tulang tangan kanan)
  hold(mesh) {
    if (this.held) this.held.removeFromParent();
    this.held = mesh || null;
    if (mesh && this.handBone) { this.handBone.add(mesh); }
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
      const lean = this.punchT > 0 ? Math.sin((1 - this.punchT / 0.35) * Math.PI) * 0.35 : 0;
      this.model.rotation.x = -this.lie * Math.PI / 2 + lean;
      this.model.position.z = lean * 0.4;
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
