// Watak 3D bertulang (skinned) dengan animasi Idle / Jalan / Lari dan peralihan lembut.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const ANIM = {
  soldier: { idle: 'Idle', walk: 'Walk', run: 'Run' },
  xbot: { idle: 'idle', walk: 'walk', run: 'run' },
};

export class Character {
  constructor(assets, modelName = 'soldier', tint = null) {
    this.root = new THREE.Group();
    this.current = null; this.actions = {};
    const g = assets[modelName] || assets.soldier || assets.xbot;
    const names = ANIM[modelName] || ANIM.soldier;
    if (g) {
      const m = SkeletonUtils.clone(g.scene);
      // Model Mixamo ini sudah ~1.8m pada skala 1 (Box3 pada skinned mesh tak tepat, jadi tak dikira)
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          if (tint && o.material) { o.material = o.material.clone(); if (!/Joints/i.test(o.material.name)) o.material.color.set(tint); }
        }
      });
      // Model Mixamo asal menghadap -Z; game guna +Z sebagai hadapan, jadi pusing 180°
      m.rotation.y = Math.PI;
      this.root.add(m); this.model = m;
      this.mixer = new THREE.AnimationMixer(m);
      for (const k of ['idle', 'walk', 'run']) {
        const clip = THREE.AnimationClip.findByName(g.animations, names[k]);
        if (clip) { const a = this.mixer.clipAction(clip); a.play(); a.setEffectiveWeight(0); this.actions[k] = a; }
      }
    } else { // fallback: kapsul licin
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 8, 16), new THREE.MeshStandardMaterial({ color: tint || 0x3366aa, roughness: 0.6 }));
      mesh.position.y = 0.85; mesh.castShadow = true; this.root.add(mesh);
    }
    this.weights = { idle: 1, walk: 0, run: 0 };
    this.state = 'idle'; this.timeScale = 1;
    this.lie = 0; // 0 berdiri, 1 terbaring (dirempuh)
  }

  setState(s, timeScale = 1) { this.state = s; this.timeScale = timeScale; }

  update(dt) {
    if (!this.mixer) return;
    // campur berat animasi dengan lancar (crossfade manual)
    for (const k of ['idle', 'walk', 'run']) {
      const target = this.state === k ? 1 : 0;
      this.weights[k] += (target - this.weights[k]) * Math.min(1, dt * 8);
      const a = this.actions[k]; if (a) { a.setEffectiveWeight(this.weights[k]); a.timeScale = this.timeScale; }
    }
    this.mixer.update(dt);
    if (this.model) this.model.rotation.x = -this.lie * Math.PI / 2;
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
