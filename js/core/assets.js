// Pemuat aset dengan bar kemajuan. Jika aset gagal dimuat, permainan masih jalan
// (fallback: bentuk asas) supaya skrin tak tersangkut.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const LIST = [
  ['soldier', 'gltf', 'assets/models/soldier.glb'],
  ['xbot', 'gltf', 'assets/models/xbot.glb'],      // sumber animasi jalan/lari untuk model manusia
  ['michelle', 'gltf', 'assets/models/michelle.glb'],
  ['rpm', 'gltf', 'assets/models/rpm.glb'],
  ['car', 'gltf', 'assets/models/car.glb'],
  ['carAO', 'tex', 'assets/models/car_ao.png'],
  ['hdrDay', 'hdr', 'assets/hdr/pedestrian_overpass_1k.hdr'],
  ['hdrDusk', 'hdr', 'assets/hdr/venice_sunset_1k.hdr'],
  ['hdrNight', 'hdr', 'assets/hdr/moonless_golf_1k.hdr'],
  ['brick', 'tex', 'assets/textures/brick_diffuse.jpg'],
  ['brickBump', 'tex', 'assets/textures/brick_bump.jpg'],
  ['brickRough', 'tex', 'assets/textures/brick_roughness.jpg'],
  ['grass', 'tex', 'assets/textures/grasslight-big.jpg'],
  ['waterNormals', 'tex', 'assets/textures/waternormals.jpg'],
];

export async function loadAssets(onProgress) {
  const manager = new THREE.LoadingManager();
  const draco = new DRACOLoader().setDecoderPath('vendor/three/addons/libs/draco/gltf/');
  const gltf = new GLTFLoader(manager).setDRACOLoader(draco), hdr = new HDRLoader(manager), tex = new THREE.TextureLoader(manager);
  const out = {}; let done = 0;
  await Promise.all(LIST.map(([key, type, url]) => {
    const loader = type === 'gltf' ? gltf : type === 'hdr' ? hdr : tex;
    return loader.loadAsync(url).then((r) => { out[key] = r; })
      .catch((e) => { console.warn('Aset gagal:', url, e); out[key] = null; })
      .finally(() => { done++; onProgress?.(done / LIST.length, url); });
  }));
  draco.dispose();
  for (const k of ['brick', 'grass']) if (out[k]) out[k].colorSpace = THREE.SRGBColorSpace;
  for (const k of ['hdrDay', 'hdrDusk', 'hdrNight']) if (out[k]) out[k].mapping = THREE.EquirectangularReflectionMapping;
  return out;
}
