// Bandar prosedural: jalan raya, kaki lima, bangunan PBR, taman, pokok, lampu jalan,
// laut di sekeliling pulau. Juga sediakan graf jalan untuk trafik & titik spawn.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Water } from 'three/addons/objects/Water.js';
import { CITY } from '../config.js';
import { makeRng, lerp } from '../core/rng.js';
import { Collision } from './collision.js';

const { GRID, PITCH, ROAD_W, WALK_W, CURB_H, HALF } = CITY;
export const ISLAND = HALF + 75;      // tepi pulau
const TILE = 14;               // saiz jubin fasad (m)

class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  quad(a, b, c, d, n, uvs) { // a,b,c,d: lawan jam dilihat dari arah normal
    const base = this.p.length / 3;
    for (const v of [a, b, c, d]) this.p.push(v[0], v[1], v[2]);
    for (let k = 0; k < 4; k++) this.n.push(n[0], n[1], n[2]);
    this.uv.push(...uvs);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // Kotak dengan UV dunia (tekstur tak meregang ikut saiz bangunan)
  box(x0, y0, z0, x1, y1, z1, tile = TILE, top = true) {
    const w = (x1 - x0) / tile, d = (z1 - z0) / tile, v0 = y0 / tile, v1 = y1 / tile;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [0, v0, w, v0, w, v1, 0, v1]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [0, v0, w, v0, w, v1, 0, v1]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [0, v0, d, v0, d, v1, 0, v1]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [0, v0, d, v0, d, v1, 0, v1]);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0 / 8, z1 / 8, x1 / 8, z1 / 8, x1 / 8, z0 / 8, x0 / 8, z0 / 8]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

export class City {
  constructor(scene, assets, T, quality) {
    this.scene = scene; this.T = T;
    this.group = new THREE.Group(); scene.add(this.group);
    this.col = new Collision();
    this.rng = makeRng(CITY.SEED);
    this.nightMats = [];
    this.parkSpots = []; this.pickupSpots = []; this.pedLoops = [];
    this.blocks = []; this.buildings = [];

    this._layout();
    this._ground(assets, quality);
    this._buildings(assets);
    this._markings();
    this._trees();
    this._lamps();
    this._arenaBuild();
    this._graph();
    this._bounds();
  }

  // ---------- SUSUN ATUR ----------
  roadLine(k) { return -HALF + k * PITCH; }
  _layout() {
    const r = this.rng;
    // Arena Derby di utara pulau (luar bandar), berpagar penuh
    this.arena = { x0: -58, x1: 58, z0: HALF + 18, z1: ISLAND - 8 };
    this.arena.cx = 0; this.arena.cz = (this.arena.z0 + this.arena.z1) / 2;
    const parks = new Set(['1,5', '5,1', '3,3', '6,4', '0,2']);
    for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
      const x0 = this.roadLine(i) + ROAD_W / 2, x1 = this.roadLine(i + 1) - ROAD_W / 2;
      const z0 = this.roadLine(j) + ROAD_W / 2, z1 = this.roadLine(j + 1) - ROAD_W / 2;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const d = Math.min(1, Math.hypot(cx, cz) / (HALF * 0.95));
      this.blocks.push({ i, j, x0, x1, z0, z1, cx, cz, d, park: parks.has(`${i},${j}`) });
      // laluan pejalan kaki: segi empat mengelilingi blok, atas kaki lima
      const o = WALK_W * 0.5;
      this.pedLoops.push([[x0 + o, z0 + o], [x1 - o, z0 + o], [x1 - o, z1 - o], [x0 + o, z1 - o]]);
    }
    // titik letak kereta di tepi jalan (sebelah kiri arah pemanduan)
    for (let k = 0; k <= GRID; k++) for (let s = 0; s < GRID; s++) {
      if (r() < 0.55) continue;
      const along = this.roadLine(s) + PITCH * r.range(0.3, 0.7), off = (ROAD_W / 2 - 1.5) * (r() < 0.5 ? 1 : -1);
      if (r() < 0.5) this.parkSpots.push({ x: along, z: this.roadLine(k) + off, yaw: off > 0 ? -Math.PI / 2 : Math.PI / 2 });
      else this.parkSpots.push({ x: this.roadLine(k) + off, z: along, yaw: off > 0 ? Math.PI : 0 });
    }
    for (const b of this.blocks) for (let n = 0; n < 2; n++) {
      const side = r.int(0, 3), t = r.range(0.15, 0.85), o = WALK_W * 0.5;
      const pts = [[lerp(b.x0, b.x1, t), b.z0 + o], [b.x1 - o, lerp(b.z0, b.z1, t)], [lerp(b.x0, b.x1, t), b.z1 - o], [b.x0 + o, lerp(b.z0, b.z1, t)]];
      this.pickupSpots.push({ x: pts[side][0], z: pts[side][1] });
    }
  }

  // Ketinggian tanah (kaki lima lebih tinggi sedikit dari jalan)
  heightAt(x, z) {
    if (Math.abs(x) > HALF + ROAD_W / 2 || Math.abs(z) > HALF + ROAD_W / 2) return 0;
    const lx = ((x + HALF) % PITCH + PITCH) % PITCH, lz = ((z + HALF) % PITCH + PITCH) % PITCH;
    const inX = lx > ROAD_W / 2 && lx < PITCH - ROAD_W / 2, inZ = lz > ROAD_W / 2 && lz < PITCH - ROAD_W / 2;
    return inX && inZ ? CURB_H : 0;
  }
  onRoad(x, z) { return this.heightAt(x, z) === 0 && Math.abs(x) <= HALF + ROAD_W / 2 && Math.abs(z) <= HALF + ROAD_W / 2; }

  // ---------- TANAH, JALAN, LAUT ----------
  _ground(assets, quality) {
    const T = this.T;
    const ext = HALF + ROAD_W / 2;
    // Asfalt: satu satah besar, blok kaki lima diletak di atasnya
    const asphaltMat = new THREE.MeshStandardMaterial({ map: T.asphalt, roughnessMap: T.asphaltRough, roughness: 0.95, metalness: 0.0, color: 0xffffff });
    T.asphalt.repeat.set(ext * 2 / 10, ext * 2 / 10); T.asphaltRough.repeat.copy(T.asphalt.repeat);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ext * 2, ext * 2), asphaltMat);
    road.rotation.x = -Math.PI / 2; road.receiveShadow = true; this.group.add(road);

    // Blok kaki lima (kotak rendah) - satu geometri gabungan
    const walk = new GeoBuilder(), grassB = new GeoBuilder();
    for (const b of this.blocks) {
      walk.box(b.x0, 0, b.z0, b.x1, CURB_H, b.z1, 4, true);
      if (b.park) grassB.quad([b.x0 + WALK_W, CURB_H + 0.01, b.z1 - WALK_W], [b.x1 - WALK_W, CURB_H + 0.01, b.z1 - WALK_W], [b.x1 - WALK_W, CURB_H + 0.01, b.z0 + WALK_W], [b.x0 + WALK_W, CURB_H + 0.01, b.z0 + WALK_W], [0, 1, 0],
        [b.x0 / 12, b.z1 / 12, b.x1 / 12, b.z1 / 12, b.x1 / 12, b.z0 / 12, b.x0 / 12, b.z0 / 12]);
    }
    // UV atas kaki lima: guna jubin 4m
    const wg = walk.build(); const uv = wg.attributes.uv, pos = wg.attributes.position, nor = wg.attributes.normal;
    for (let k = 0; k < uv.count; k++) if (nor.getY(k) > 0.5) uv.setXY(k, pos.getX(k) / 4, pos.getZ(k) / 4);
    const walkMesh = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ map: T.pavement, roughness: 0.85 }));
    walkMesh.receiveShadow = true; this.group.add(walkMesh);

    // Rumput: tekstur lembut prosedural (tekstur foto lama nampak bertompok/berkelip dari jauh)
    const grassMat = new THREE.MeshStandardMaterial({ map: T.grassSoft, roughness: 1, color: 0xffffff });
    const parks = new THREE.Mesh(grassB.build(), grassMat); parks.receiveShadow = true; this.group.add(parks);

    // Tanah pulau di luar jalan lingkaran + tembok laut
    const isl = new GeoBuilder();
    isl.box(-ISLAND, -3, -ISLAND, ISLAND, -0.02, ISLAND, 6, true);
    const ig = isl.build(); const iuv = ig.attributes.uv, ip = ig.attributes.position, inr = ig.attributes.normal;
    for (let k = 0; k < iuv.count; k++) if (inr.getY(k) > 0.5) iuv.setXY(k, ip.getX(k) / 20, ip.getZ(k) / 20);
    const island = new THREE.Mesh(ig, [grassMat]); island.receiveShadow = true;
    ig.addGroup(0, ig.index.count, 0); this.group.add(island);
    const wall = new GeoBuilder(); wall.box(-ISLAND - 1.5, -4, -ISLAND - 1.5, ISLAND + 1.5, 0.25, ISLAND + 1.5, 4, false);
    const wallMesh = new THREE.Mesh(wall.build(), new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.9, map: T.pavement, side: THREE.DoubleSide }));
    this.group.add(wallMesh);

    // Laut
    const wn = assets.waterNormals; if (wn) wn.wrapS = wn.wrapT = THREE.RepeatWrapping;
    if (quality.water && wn) {
      this.water = new Water(new THREE.PlaneGeometry(6000, 6000), {
        textureWidth: 512, textureHeight: 512, waterNormals: wn, sunDirection: new THREE.Vector3(0.5, 0.6, 0.2),
        sunColor: 0xffffff, waterColor: 0x0b3d5a, distortionScale: 2.2, fog: true,
      });
    } else {
      if (wn) wn.repeat.set(200, 200);
      this.water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x0d3a52, roughness: 0.12, metalness: 0.1, normalMap: wn || null, normalScale: new THREE.Vector2(0.6, 0.6) }));
    }
    this.water.rotation.x = -Math.PI / 2; this.water.position.y = -0.45; this.group.add(this.water);
  }

  // ---------- BANGUNAN ----------
  _buildings(assets) {
    const r = this.rng, T = this.T;
    if (assets.brick) T._facade('brick', { wallImage: assets.brick.image, glassA: '#8aa0b2', glassB: '#2a3542', frame: '#d9d4c8', frameW: 9, mx: 0.24, my: 0.26, mb: 0.24, lit: 0.55, mullion: true });
    const styles = ['glassBlue', 'glassDark', 'office', 'apartment', assets.brick ? 'brick' : 'apartment'];
    const geo = {}; for (const s of styles) geo[s] = new GeoBuilder();
    const roof = new GeoBuilder();

    for (const b of this.blocks) {
      if (b.park) continue;
      const ix0 = b.x0 + WALK_W, ix1 = b.x1 - WALK_W, iz0 = b.z0 + WALK_W, iz1 = b.z1 - WALK_W;
      const lots = [];
      const split = r();
      if (split < 0.25) lots.push([ix0, iz0, ix1, iz1]);
      else if (split < 0.55) { const m = lerp(ix0, ix1, r.range(0.4, 0.6)); lots.push([ix0, iz0, m, iz1], [m, iz0, ix1, iz1]); }
      else { const mx = lerp(ix0, ix1, r.range(0.4, 0.6)), mz = lerp(iz0, iz1, r.range(0.4, 0.6)); lots.push([ix0, iz0, mx, mz], [mx, iz0, ix1, mz], [ix0, mz, mx, iz1], [mx, mz, ix1, iz1]); }
      for (const [a0, c0, a1, c1] of lots) {
        const m = 1.2;
        const x0 = a0 + m, z0 = c0 + m, x1 = a1 - m, z1 = c1 - m;
        const down = 1 - b.d; // 1 di pusat bandar
        let h = lerp(14, 115, down * down) * r.range(0.55, 1.25);
        h = Math.max(10.5, Math.round(h / 3.5) * 3.5);
        const style = down > 0.55 ? r.pick(['glassBlue', 'glassDark', 'office']) : down > 0.3 ? r.pick(['office', 'glassDark', 'apartment', 'brick']) : r.pick(['apartment', 'brick', 'office']);
        const g = geo[style] || geo.apartment;
        const y0 = CURB_H;
        g.box(x0, y0, z0, x1, h, z1, TILE, false);
        roof.box(x0, h, z0, x1, h + 0.01, z1, 8, true);
        // mahkota / setback untuk bangunan tinggi
        if (h > 45) {
          const ins = Math.min(x1 - x0, z1 - z0) * 0.18, h2 = h + Math.round(r.range(7, 21) / 3.5) * 3.5;
          g.box(x0 + ins, h, z0 + ins, x1 - ins, h2, z1 - ins, TILE, false);
          roof.box(x0 + ins, h2, z0 + ins, x1 - ins, h2 + 0.01, z1 - ins, 8, true);
          roof.box(x0 + ins * 1.8, h2, z0 + ins * 1.8, x0 + ins * 1.8 + 4, h2 + 3, z0 + ins * 1.8 + 3, 4, true);
        } else {
          // parapet + unit penyaman udara atas bumbung
          roof.box(x0, h, z0, x1, h + 1, z0 + 0.4, 4, true); roof.box(x0, h, z1 - 0.4, x1, h + 1, z1, 4, true);
          roof.box(x0, h, z0, x0 + 0.4, h + 1, z1, 4, true); roof.box(x1 - 0.4, h, z0, x1, h + 1, z1, 4, true);
          const ax = lerp(x0 + 2, x1 - 4, r()), az = lerp(z0 + 2, z1 - 4, r());
          roof.box(ax, h, az, ax + 2.5, h + 1.6, az + 2, 4, true);
        }
        this.col.addBox(x0, z0, x1, z1, h);
        this.buildings.push([x0, z0, x1, z1]);
      }
    }
    for (const s of styles) {
      const tx = T[s] || T.apartment;
      if (!geo[s].p.length) continue;
      const glass = s.startsWith('glass');
      const mat = new THREE.MeshStandardMaterial({
        map: tx.map, roughnessMap: tx.rough, roughness: 1, metalness: glass ? 0.55 : 0.2,
        emissiveMap: tx.emissive, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: glass ? 1.4 : 0.9,
      });
      this.nightMats.push({ mat, max: 0.85 });
      const mesh = new THREE.Mesh(geo[s].build(), mat); mesh.castShadow = true; mesh.receiveShadow = true; this.group.add(mesh);
    }
    const roofMesh = new THREE.Mesh(roof.build(), new THREE.MeshStandardMaterial({ map: T.roof, roughness: 0.9 }));
    roofMesh.castShadow = true; roofMesh.receiveShadow = true; this.group.add(roofMesh);
  }

  // ---------- GARISAN JALAN & LINTASAN ZEBRA ----------
  _markings() {
    const dashGeo = [], zebra = [];
    const y = 0.02;
    for (let k = 0; k <= GRID; k++) for (let s = 0; s < GRID; s++) {
      const a = this.roadLine(s) + ROAD_W / 2 + 6, b = this.roadLine(s + 1) - ROAD_W / 2 - 6, len = b - a, mid = (a + b) / 2;
      const line = this.roadLine(k);
      const pg = new THREE.PlaneGeometry(0.22, len); pg.rotateX(-Math.PI / 2);
      const uvs = pg.attributes.uv; for (let q = 0; q < uvs.count; q++) uvs.setY(q, uvs.getY(q) * len / 6);
      dashGeo.push(pg.clone().translate(line, y, mid));
      dashGeo.push(pg.clone().rotateY(Math.PI / 2).translate(mid, y, line));
    }
    // lintasan zebra di setiap simpang
    for (let i = 0; i <= GRID; i++) for (let j = 0; j <= GRID; j++) {
      const cx = this.roadLine(i), cz = this.roadLine(j);
      for (let n = -5; n <= 5; n++) {
        const off = n * 1.15;
        for (const [dx, dz, rot] of [[0, ROAD_W / 2 + 2.2, 0], [0, -ROAD_W / 2 - 2.2, 0], [ROAD_W / 2 + 2.2, 0, 1], [-ROAD_W / 2 - 2.2, 0, 1]]) {
          const g = new THREE.PlaneGeometry(0.55, 3.2); g.rotateX(-Math.PI / 2);
          if (rot) g.rotateY(Math.PI / 2);
          g.translate(cx + dx + (rot ? 0 : off), y, cz + dz + (rot ? off : 0));
          zebra.push(g);
        }
      }
    }
    const tex = this.T.dash; tex.wrapT = THREE.RepeatWrapping;
    const dm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, color: 0xf2e6b8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const dashes = new THREE.Mesh(mergeGeometries(dashGeo), dm); dashes.receiveShadow = true; this.group.add(dashes);
    const zm = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const z = new THREE.Mesh(mergeGeometries(zebra), zm); z.receiveShadow = true; this.group.add(z);
  }

  // ---------- POKOK (bentuk bulat licin, bukan kotak) ----------
  _trees() {
    const r = this.rng, spots = [];
    for (const b of this.blocks) {
      if (b.park) for (let n = 0; n < 16; n++) spots.push([r.range(b.x0 + WALK_W + 3, b.x1 - WALK_W - 3), r.range(b.z0 + WALK_W + 3, b.z1 - WALK_W - 3), r.range(0.9, 1.4)]);
      // pokok tepi jalan
      for (let t = 0.15; t < 0.9; t += 0.35) {
        spots.push([lerp(b.x0, b.x1, t), b.z0 + 1.2, 0.8], [lerp(b.x0, b.x1, t + 0.1), b.z1 - 1.2, 0.8]);
      }
    }
    for (let n = 0; n < 160; n++) { // hutan kecil di pinggir pulau
      const a = r() * Math.PI * 2, d = r.range(HALF + 18, ISLAND - 8);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.abs(x) < HALF + 12 && Math.abs(z) < HALF + 12) continue;
      if (x > this.arena.x0 - 6 && x < this.arena.x1 + 6 && z > this.arena.z0 - 6) continue;
      spots.push([Math.max(-ISLAND + 6, Math.min(ISLAND - 6, x)), Math.max(-ISLAND + 6, Math.min(ISLAND - 6, z)), r.range(1, 1.6)]);
    }
    const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 3.2, 10); trunkG.translate(0, 1.6, 0);
    // kanopi: beberapa sfera licin bercantum dengan sedikit gangguan bentuk (organik)
    const parts = [];
    const blobs = [[0, 4.3, 0, 1.75], [1.0, 3.8, 0.35, 1.2], [-0.95, 3.9, -0.4, 1.3], [0.25, 5.15, -0.3, 1.15], [-0.3, 4.0, 1.0, 1.1], [0.5, 4.2, -1.0, 1.05]];
    for (const [x, y, z, s] of blobs) {
      const g = new THREE.SphereGeometry(s, 22, 16); // berindeks => normal licin
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const vx = p.getX(k), vy = p.getY(k), vz = p.getZ(k);
        const f = 1 + Math.sin(vx * 2.9 + vy * 2.1) * 0.07 + Math.cos(vz * 3.3 - vy) * 0.05;
        p.setXYZ(k, vx * f, vy * f * 0.92, vz * f);
      }
      g.computeVertexNormals(); g.translate(x, y, z); parts.push(g);
    }
    const canopyG = mergeGeometries(parts);
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95 }), spots.length);
    const canopy = new THREE.InstancedMesh(canopyG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, normalMap: this.T.leaf, normalScale: new THREE.Vector2(0.9, 0.9) }), spots.length);
    this.T.leaf.repeat.set(4, 4);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    spots.forEach(([x, z, s], k) => {
      const y = this.heightAt(x, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * r.range(0.9, 1.2), s));
      trunk.setMatrixAt(k, m); canopy.setMatrixAt(k, m);
      canopy.setColorAt(k, c.setHSL(r.range(0.22, 0.32), r.range(0.35, 0.55), r.range(0.22, 0.32)));
      this.col.addCircle(x, z, 0.45 * s, 3);
    });
    for (const im of [trunk, canopy]) { im.castShadow = true; im.receiveShadow = true; this.group.add(im); }
  }

  // ---------- LAMPU JALAN (bersinar waktu malam) ----------
  _lamps() {
    const spots = [];
    for (let k = 0; k <= GRID; k++) for (let s = 0; s < GRID; s++) for (const t of [0.33, 0.66]) {
      const along = this.roadLine(s) + PITCH * t, line = this.roadLine(k), e = ROAD_W / 2 + 0.6;
      spots.push([along, line - e, 0], [along + 8, line + e, Math.PI], [line - e, along + 4, Math.PI / 2], [line + e, along - 4, -Math.PI / 2]);
    }
    const poleG = new THREE.CylinderGeometry(0.09, 0.13, 7.5, 10); poleG.translate(0, 3.75, 0);
    const armG = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8); armG.rotateX(Math.PI / 2); armG.translate(0, 7.4, 1.0);
    const headG = new THREE.CapsuleGeometry(0.22, 0.6, 6, 12); headG.rotateX(Math.PI / 2); headG.scale(1, 0.45, 1); headG.translate(0, 7.3, 2.0);
    const poleMesh = new THREE.InstancedMesh(mergeGeometries([poleG, armG]), new THREE.MeshStandardMaterial({ color: 0x3b3f44, metalness: 0.7, roughness: 0.4 }), spots.length);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc98a, emissiveIntensity: 0 });
    const head = new THREE.InstancedMesh(headG, headMat, spots.length);
    // "kolam cahaya" palsu di atas jalan (murah, tiada lampu sebenar)
    const pc = document.createElement('canvas'); pc.width = pc.height = 128; const g = pc.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, 'rgba(255,220,170,0.55)'); grd.addColorStop(0.55, 'rgba(255,200,140,0.18)'); grd.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), color: 0xffb070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const poolG = new THREE.PlaneGeometry(9, 9); poolG.rotateX(-Math.PI / 2);
    const pool = new THREE.InstancedMesh(poolG, poolMat, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    spots.forEach(([x, z, yaw], k) => {
      q.setFromAxisAngle(up, yaw);
      m.compose(new THREE.Vector3(x, CURB_H, z), q, one); poleMesh.setMatrixAt(k, m); head.setMatrixAt(k, m);
      const fx = x + Math.sin(yaw) * 2.6, fz = z + Math.cos(yaw) * 2.6;
      m.compose(new THREE.Vector3(fx, 0.035, fz), q, one); pool.setMatrixAt(k, m);
      this.col.addCircle(x, z, 0.2, 8);
    });
    poleMesh.castShadow = true; this.group.add(poleMesh, head, pool);
    this.lampHead = headMat; this.lampPool = poolMat;
  }

  // ---------- ARENA DERBY ----------
  _arenaBuild() {
    const a = this.arena, T = this.T;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(a.x1 - a.x0, a.z1 - a.z0), new THREE.MeshStandardMaterial({ map: T.asphalt.clone(), roughness: 0.9, color: 0xcfcfcf }));
    floor.material.map.repeat.set((a.x1 - a.x0) / 10, (a.z1 - a.z0) / 10); floor.material.map.needsUpdate = true;
    floor.rotation.x = -Math.PI / 2; floor.position.set(a.cx, 0.02, a.cz); floor.receiveShadow = true; this.group.add(floor);
    // pagar konkrit + jalur merah putih
    const b = new GeoBuilder(), stripe = new GeoBuilder(), w = 1.2, h = 1.6;
    const walls = [[a.x0 - w, a.z0 - w, a.x1 + w, a.z0], [a.x0 - w, a.z1, a.x1 + w, a.z1 + w], [a.x0 - w, a.z0, a.x0, a.z1], [a.x1, a.z0, a.x1 + w, a.z1]];
    for (const [x0, z0, x1, z1] of walls) { b.box(x0, 0, z0, x1, h, z1, 4, true); stripe.box(x0 - 0.02, h, z0 - 0.02, x1 + 0.02, h + 0.25, z1 + 0.02, 2, true); this.col.addBox(x0, z0, x1, z1, 3); }
    const wm = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ map: T.pavement, color: 0xb9b5ad, roughness: 0.85 }));
    const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#d62828'; g.fillRect(i * 32, 0, 32, 32); }
    const st = new THREE.CanvasTexture(c); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.Mesh(stripe.build(), new THREE.MeshStandardMaterial({ map: st, roughness: 0.6 }));
    wm.castShadow = wm.receiveShadow = true; sm.castShadow = true; this.group.add(wm, sm);
  }

  setNight(n) {
    for (const { mat, max } of this.nightMats) mat.emissiveIntensity = n * max;
    this.lampHead.emissiveIntensity = n > 0.35 ? 2.2 * n : 0;
    this.lampPool.opacity = Math.max(0, (n - 0.35) * 0.4);
  }

  // ---------- GRAF JALAN (untuk trafik AI) ----------
  _graph() {
    this.nodes = [];
    for (let i = 0; i <= GRID; i++) for (let j = 0; j <= GRID; j++) this.nodes.push({ i, j, x: this.roadLine(i), z: this.roadLine(j), nb: [] });
    const at = (i, j) => (i < 0 || j < 0 || i > GRID || j > GRID) ? null : this.nodes[i * (GRID + 1) + j];
    for (const n of this.nodes) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = at(n.i + di, n.j + dj); if (o) n.nb.push(o); }
  }
  // Dinding halimunan di tepi pulau supaya tak jatuh ke laut
  _bounds() {
    const e = ISLAND - 1;
    this.col.addBox(-e - 10, -e - 10, e + 10, -e, 50); this.col.addBox(-e - 10, e, e + 10, e + 10, 50);
    this.col.addBox(-e - 10, -e, -e, e, 50); this.col.addBox(e, -e, e + 10, e, 50);
  }

  update(dt) {
    if (this.water?.material?.uniforms?.time) this.water.material.uniforms.time.value += dt * 0.6;
  }
  setSun(dir) { if (this.water?.material?.uniforms?.sunDirection) this.water.material.uniforms.sunDirection.value.copy(dir); }
  get spawn() { return { x: this.roadLine(3) + ROAD_W / 2 + 2, z: this.roadLine(4) + ROAD_W / 2 + 2 }; }
}
