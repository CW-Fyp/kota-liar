// Lampu isyarat di setiap simpang. Fasa dikira dari jam dunia sebenar (Date.now),
// jadi semua pemain nampak warna sama tanpa perlu hantar data rangkaian.
import * as THREE from 'three';
import { CITY } from '../config.js';

const { ROAD_W } = CITY;
const CYCLE = 26;            // saat satu kitaran penuh
// [0,10) NS hijau · [10,13) NS kuning · [13,23) EW hijau · [23,26) EW kuning
function phaseAt(t, axis) {
  const p = ((t % CYCLE) + CYCLE) % CYCLE;
  if (axis === 'ns') return p < 10 ? 'green' : p < 13 ? 'yellow' : 'red';
  return p >= 13 && p < 23 ? 'green' : p >= 23 ? 'yellow' : 'red';
}

export class TrafficLights {
  constructor(scene, city) {
    this.city = city;
    this.poles = []; // {node, axis}
    const items = [];
    for (const n of city.nodes) {
      for (const nb of n.nb) {
        // kereta datang DARI jiran menuju simpang n: arah d = n - nb
        const dx = Math.sign(n.x - nb.x), dz = Math.sign(n.z - nb.z);
        const lx = dz, lz = -dx; // kiri arah pemanduan
        const e = ROAD_W / 2 + 1.6;
        const x = n.x - dx * e + lx * (ROAD_W / 2 + 0.9), z = n.z - dz * e + lz * (ROAD_W / 2 + 0.9);
        const yaw = Math.atan2(-dx, -dz); // muka lampu menghadap kereta yang datang
        items.push({ x, z, yaw, node: n, axis: dx !== 0 ? 'ew' : 'ns' });
        city.col.addCircle(x, z, 0.18, 6);
      }
    }
    this.items = items;
    const n = items.length;
    const poleG = new THREE.CylinderGeometry(0.09, 0.11, 4.2, 10).translate(0, 2.1 + CITY.CURB_H, 0);
    const boxG = new THREE.BoxGeometry(0.42, 1.25, 0.32).translate(0, 4.75 + CITY.CURB_H, 0);
    const lampG = new THREE.SphereGeometry(0.13, 16, 12);
    this.pole = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.6, roughness: 0.45 }), n);
    this.box = new THREE.InstancedMesh(boxG, new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.6 }), n);
    // lampu: MeshBasic (tak perlu cahaya) + warna instance; terang = bersinar dengan bloom
    this.lamps = ['red', 'yellow', 'green'].map((c, k) => {
      const g = lampG.clone().translate(0, 5.17 + CITY.CURB_H - k * 0.4, 0.17);
      const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      return m;
    });
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.yaw); mtx.compose(new THREE.Vector3(it.x, 0, it.z), q, one);
      this.pole.setMatrixAt(i, mtx); this.box.setMatrixAt(i, mtx); for (const l of this.lamps) l.setMatrixAt(i, mtx);
    });
    this.pole.castShadow = true; this.box.castShadow = true;
    scene.add(this.pole, this.box, ...this.lamps);
    this.ON = { red: new THREE.Color(4, 0.25, 0.15), yellow: new THREE.Color(4, 2.6, 0.2), green: new THREE.Color(0.3, 4, 1.2) };
    this.OFF = { red: new THREE.Color(0.18, 0.03, 0.03), yellow: new THREE.Color(0.18, 0.13, 0.02), green: new THREE.Color(0.03, 0.16, 0.06) };
    this._last = '';
  }
  // Masa dunia dikongsi: semua komputer guna jam sebenar
  get time() { return Date.now() / 1000; }
  // offset kecil ikut simpang supaya tak semua serentak (gelombang hijau)
  state(node, axis, t = this.time) { return phaseAt(t + (node.i + node.j) * 3, axis); }

  update() {
    const t = this.time, key = Math.floor((t % CYCLE) * 2); // kemas kini 2x sesaat sahaja
    if (key === this._last) return; this._last = key;
    this.items.forEach((it, i) => {
      const s = this.state(it.node, it.axis, t);
      ['red', 'yellow', 'green'].forEach((c, k) => this.lamps[k].setColorAt(i, s === c ? this.ON[c] : this.OFF[c]));
    });
    for (const l of this.lamps) l.instanceColor.needsUpdate = true;
  }
}
