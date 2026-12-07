// Langit fizikal + matahari + kitaran siang/malam + pantulan HDR.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { GAME } from '../config.js';
import { clamp, lerp } from '../core/rng.js';

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Environment {
  constructor(renderer, assets) {
    const { scene, gl } = renderer;
    this.scene = scene; this.renderer = renderer;
    this.hour = 17.0; // mula waktu petang - cahaya cantik
    this.night = 0;

    this.sky = new Sky(); this.sky.scale.setScalar(4500); scene.add(this.sky);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3.5; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.0025; u.mieDirectionalG.value = 0.8;
    if (u.cloudCoverage) { u.cloudCoverage.value = 0.35; u.cloudDensity.value = 0.45; }

    // Bintang (pudar masuk waktu malam)
    const sg = new THREE.BufferGeometry(); const pts = [];
    for (let i = 0; i < 2500; i++) {
      const v = new THREE.Vector3().randomDirection(); if (v.y < 0.05) v.y = Math.abs(v.y) + 0.05;
      pts.push(v.x * 2000, v.y * 2000, v.z * 2000);
    }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    scene.add(this.stars);

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = renderer.q.shadows;
    this.sun.shadow.mapSize.set(renderer.q.shadowSize, renderer.q.shadowSize);
    const sc = this.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun); scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3a3226, 0.6); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xa9b9c9, 0.0016);

    // Peta persekitaran (pantulan pada kereta/kaca)
    const pm = new THREE.PMREMGenerator(gl);
    this.envs = {
      day: assets.hdrDay ? pm.fromEquirectangular(assets.hdrDay).texture : null,
      dusk: assets.hdrDusk ? pm.fromEquirectangular(assets.hdrDusk).texture : null,
      night: assets.hdrNight ? pm.fromEquirectangular(assets.hdrNight).texture : null,
    };
    pm.dispose();
    this._sunDir = new THREE.Vector3();
    this.listeners = []; this.fogMul = 1; // modul lain boleh dengar perubahan 'night'
  }

  update(dt, focus, frozen = false) {
    if (!frozen) this.hour = (this.hour + dt * 24 / (GAME.DAY_MINUTES * 60)) % 24;
    const h = this.hour;
    // Matahari naik 6 pagi, terbenam 7.30 malam
    const dayT = (h - 6.0) / 13.5;               // 0..1 waktu siang
    const elev = Math.sin(clamp(dayT, -0.25, 1.25) * Math.PI) * 62; // darjah
    const azim = lerp(100, 260, dayT);
    const phi = THREE.MathUtils.degToRad(90 - elev), th = THREE.MathUtils.degToRad(azim);
    this._sunDir.setFromSphericalCoords(1, phi, th);
    this.sky.material.uniforms.sunPosition.value.copy(this._sunDir);
    if (this.sky.material.uniforms.time) this.sky.material.uniforms.time.value += dt;

    const day = smooth(-4, 8, elev);              // 0 malam .. 1 siang
    const dusk = 1 - Math.abs(clamp(elev, -4, 22) - 6) / 16; // puncak waktu senja
    this.night = 1 - day;

    // Cahaya matahari (malam: cahaya bulan biru malap dari arah lain)
    const sunUp = elev > -2;
    const lightDir = sunUp ? this._sunDir : this._sunDir.clone().set(-0.4, 0.8, 0.3).normalize();
    this.sun.position.copy(focus).addScaledVector(lightDir, 180);
    this.sun.target.position.copy(focus);
    // Snap kamera bayang kepada grid teksel supaya bayang tak "berkelip" bila bergerak
    this.sun.intensity = sunUp ? lerp(0.6, 3.2, smooth(-2, 25, elev)) : 0.35;
    this.sun.color.setHSL(sunUp ? lerp(0.07, 0.12, smooth(0, 30, elev)) : 0.6, sunUp ? lerp(0.85, 0.15, smooth(0, 35, elev)) : 0.4, sunUp ? 0.6 : 0.75);
    this.hemi.intensity = lerp(0.26, 0.65, day); // malam tak terlalu gelap
    this.hemi.color.setHSL(0.58, 0.5, lerp(0.35, 0.8, day));

    const fogDay = new THREE.Color(0xb3c4d6), fogDusk = new THREE.Color(0xd29a74), fogNight = new THREE.Color(0x0b1020);
    const fc = fogNight.clone().lerp(fogDay, day).lerp(fogDusk, clamp(dusk, 0, 1) * 0.55);
    this.scene.fog.color.copy(fc);
    this.scene.fog.density = lerp(0.0022, 0.0007, day) * this.fogMul;

    this.stars.material.opacity = smooth(0.55, 0.95, this.night);
    // Pilih peta HDR ikut waktu
    const env = this.night > 0.75 ? this.envs.night : (dusk > 0.45 ? this.envs.dusk : this.envs.day);
    if (env && this.scene.environment !== env) this.scene.environment = env;
    this.scene.environmentIntensity = lerp(0.38, 1.0, day);
    this.renderer.gl.toneMappingExposure = lerp(0.9, 0.62, day);
    this.renderer.setNight(this.night);
  }

  get clockText() {
    const hh = Math.floor(this.hour), mm = Math.floor((this.hour - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
}
