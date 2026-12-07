// Penyusun grafik: WebGL renderer + pasca-proses (bloom, SMAA) + tone mapping filem.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { QUALITY } from '../config.js';

export class Renderer {
  constructor(canvas, qualityName) {
    this.q = QUALITY[qualityName] || QUALITY.high;
    this.qualityName = qualityName;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: this.q.antialias, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(devicePixelRatio, this.q.pixelRatio));
    this.gl.setSize(innerWidth, innerHeight);
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.0;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.shadowMap.enabled = this.q.shadows;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2500);

    this.composer = new EffectComposer(this.gl);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (this.q.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.5, 0.92);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
    if (this.q.smaa) this.composer.addPass(new SMAAPass());

    this._onResize = () => this.resize();
    addEventListener('resize', this._onResize);
    this.resize();
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.gl.setSize(innerWidth, innerHeight);
    this.composer.setPixelRatio(this.gl.getPixelRatio());
    this.composer.setSize(innerWidth, innerHeight);
  }
  // Bloom lebih kuat waktu malam supaya lampu bandar "bersinar"
  setNight(n) {
    if (this.bloom) { this.bloom.strength = 0.18 + n * 0.42; this.bloom.threshold = 1.05 - n * 0.2; this.bloom.radius = 0.45; }
  }
  render() { this.composer.render(); }
  dispose() { removeEventListener('resize', this._onResize); this.composer.dispose(); this.gl.dispose(); }
}
