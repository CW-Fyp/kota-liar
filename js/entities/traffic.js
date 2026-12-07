// Trafik AI: kereta ikut lorong KIRI (macam Malaysia), belok rawak di simpang,
// perlahan/berhenti bila ada halangan di hadapan. Dilukis guna CarInstances (laju).
import { CITY } from '../config.js';
import { makeRng, dampAngle, angleDiff, damp, clamp } from '../core/rng.js';
import { randomPaint } from './carModel.js';

const { ROAD_W, LANE_OFF } = CITY;

export class Traffic {
  constructor(city, instances, count, seed = 7, lights = null) {
    this.city = city; this.lights = lights; this.inst = instances; this.rng = makeRng(seed);
    this.cars = []; this.nextId = 0;
    for (let i = 0; i < count; i++) this.spawn();
  }
  _lanePoint(a, b, atEnd) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    const lx = uz, lz = -ux;                // kiri arah pemanduan
    const n = atEnd ? b : a, back = atEnd ? -1 : 1, e = ROAD_W / 2 + 3.5;
    return { x: n.x + lx * LANE_OFF + ux * back * e, z: n.z + lz * LANE_OFF + uz * back * e };
  }
  spawn(farFrom = null) {
    const r = this.rng, nodes = this.city.nodes;
    let a, b, tries = 0;
    do { a = r.pick(nodes); b = r.pick(a.nb); tries++; }
    while (farFrom && tries < 20 && Math.hypot(a.x - farFrom.x, a.z - farFrom.z) < 120);
    const color = randomPaint(r);
    const slot = this.inst.alloc(color);
    if (slot < 0) return null;
    const start = this._lanePoint(a, b, false), t = r.range(0, 0.6), end = this._lanePoint(a, b, true);
    const car = {
      id: 't' + (this.nextId++), slot, color, a, b, phase: 'lane',
      x: start.x + (end.x - start.x) * t, z: start.z + (end.z - start.z) * t,
      yaw: Math.atan2(b.x - a.x, b.z - a.z), speed: 8, stun: 0, cruise: r.range(9, 13), vx: 0, vz: 0, wait: 0,
    };
    car.target = end; this.cars.push(car);
    return car;
  }
  remove(car) { this.inst.release(car.slot); this.cars.splice(this.cars.indexOf(car), 1); }

  // obstacles: senarai {x,z} (pemain, kereta pemain, pejalan kaki)
  update(dt, obstacles) {
    for (const c of this.cars) {
      if (c.stun > 0) { // baru dirempuh: gelongsor & berhenti seketika
        c.stun -= dt; c.x += c.vx * dt; c.z += c.vz * dt; c.vx *= Math.exp(-3 * dt); c.vz *= Math.exp(-3 * dt);
        const p = { x: c.x, z: c.z }; this.city.col.resolveCircle(p, 1.2, 0.5); c.x = p.x; c.z = p.z;
        this.inst.set(c.slot, c.x, this.city.heightAt(c.x, c.z), c.z, c.yaw); continue;
      }
      const dx = c.target.x - c.x, dz = c.target.z - c.z, dist = Math.hypot(dx, dz);
      if (dist < 2.5) {
        if (c.phase === 'lane') {
          const opts = c.b.nb.filter((n) => n !== c.a);
          const nxt = opts.length ? this.rng.pick(opts) : c.a;
          c.a = c.b; c.b = nxt; c.phase = 'turn'; c.target = this._lanePoint(c.a, c.b, false);
        } else { c.phase = 'lane'; c.target = this._lanePoint(c.a, c.b, true); }
      }
      const want = Math.atan2(c.target.x - c.x, c.target.z - c.z);
      const turnAmt = Math.abs(angleDiff(c.yaw, want));
      let targetSpeed = c.phase === 'turn' ? 6 : c.cruise;
      if (turnAmt > 0.6) targetSpeed = Math.min(targetSpeed, 4);
      // patuh lampu isyarat: berhenti di garisan sebelum simpang
      if (this.lights && c.phase === 'lane') {
        const axis = c.a.x !== c.b.x ? 'ew' : 'ns', st = this.lights.state(c.b, axis);
        if (st === 'red' || (st === 'yellow' && dist > 9)) targetSpeed = Math.min(targetSpeed, Math.max(0, (dist - 1.2) * 0.8));
      }
      // halangan di hadapan
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const check = (o) => {
        const rx = o.x - c.x, rz = o.z - c.z, ahead = rx * fx + rz * fz;
        if (ahead <= 0 || ahead > 16) return;
        const lat = Math.abs(rx * fz - rz * fx);
        if (lat < 2.3) targetSpeed = Math.min(targetSpeed, Math.max(0, (ahead - 5.5) * 1.3));
      };
      for (const o of obstacles) check(o);
      // elak kebuntuan sesama trafik: selepas menunggu lama, abaikan kereta AI lain seketika
      if (c.ghost > 0) c.ghost -= dt; else for (const o of this.cars) if (o !== c) check(o);
      c.wait = targetSpeed < 0.5 ? c.wait + dt : 0;
      if (c.wait > 6) { c.wait = 0; c.ghost = 2.5; }
      c.speed = damp(c.speed, targetSpeed, targetSpeed < c.speed ? 4 : 1.2, dt);
      c.yaw = dampAngle(c.yaw, want, clamp(c.speed * 0.45, 1.2, 4), dt);
      c.x += Math.sin(c.yaw) * c.speed * dt; c.z += Math.cos(c.yaw) * c.speed * dt;
      this.inst.set(c.slot, c.x, this.city.heightAt(c.x, c.z), c.z, c.yaw);
    }
  }
}
