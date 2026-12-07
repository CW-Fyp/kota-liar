// KOTA LIAR ONLINE - titik masuk & mesin keadaan (state machine) permainan.
// BOOT -> MENU -> CONNECTING -> PLAYING <-> PAUSED / RESULTS
import * as THREE from 'three';
import { GAME, NET, CITY } from './config.js';
import { Input } from './core/input.js';
import { loadAssets } from './core/assets.js';
import { loadSave, writeSave } from './core/save.js';
import { Audio } from './core/audio.js';
import { Renderer } from './render/renderer.js';
import { Environment } from './render/environment.js';
import { makeTextures } from './render/textures.js';
import { CameraRig } from './render/cameraRig.js';
import { City } from './world/city.js';
import { CarFactory, CarInstances, randomPaint } from './entities/carModel.js';
import { Vehicle } from './entities/vehicle.js';
import { Player } from './entities/player.js';
import { Traffic } from './entities/traffic.js';
import { Peds } from './entities/peds.js';
import { Pickups } from './entities/pickups.js';
import { RemotePlayer } from './entities/remote.js';
import { Session } from './net/session.js';
import { Race } from './modes/race.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { makeRng } from './core/rng.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const S = { BOOT: 'BOOT', MENU: 'MENU', CONNECTING: 'CONNECTING', PLAYING: 'PLAYING', PAUSED: 'PAUSED', RESULTS: 'RESULTS' };

class Game {
  constructor() {
    this.state = S.BOOT;
    this.save = loadSave();
    this.audio = new Audio();
    this.hud = new Hud();
    this.remotes = new Map();
    this.parked = new Map();     // id -> {id,x,z,yaw,color,slot}
    this.remoteTaken = new Set();
    this.carSeq = 0; this.sendAcc = 0; this.saveAcc = 0;
    this.chatting = false; this.showPlayers = false;
    this.fps = 0; this._fpsAcc = 0; this._fpsN = 0;
  }

  // ================= BOOT =================
  async boot() {
    const canvas = $('game');
    const quality = Q.get('q') || this.save.settings.quality;
    try { this.r = new Renderer(canvas, quality); }
    catch (e) { $('bootText').textContent = 'WebGL tidak disokong pada pelayar ini. Guna Chrome/Edge terkini.'; throw e; }
    this.input = new Input(canvas);
    const assets = await loadAssets((p, url) => { $('bootBar').style.width = (p * 100).toFixed(0) + '%'; $('bootText').textContent = 'Memuatkan ' + url.split('/').pop(); });
    $('bootText').textContent = 'Membina bandar...';
    await new Promise((r) => setTimeout(r, 30));
    this.assets = assets;
    const T = makeTextures(this.r.gl.capabilities.getMaxAnisotropy());
    this.env = new Environment(this.r, assets);
    if (Q.get('time')) this.env.hour = parseFloat(Q.get('time'));
    this.city = new City(this.r.scene, assets, T, this.r.q);
    this.factory = new CarFactory(this.r.scene, assets);
    this.inst = new CarInstances(this.r.scene, this.factory, GAME.TRAFFIC + GAME.PARKED + 30);
    this.traffic = new Traffic(this.city, this.inst, GAME.TRAFFIC);
    this.peds = new Peds(this.r.scene, assets, this.city, GAME.PEDS);
    this.pickups = new Pickups(this.r.scene, this.city, T, GAME.PICKUPS);
    this.race = new Race(this.r.scene, this.city);
    this.rig = new CameraRig(this.r.camera); this.rig.sens = this.save.settings.sens;
    this.minimap = new Minimap($('minimap'), this.city);
    this._spawnParked();
    this._bindUi();
    // pra-kompil shader supaya tiada "sentak" pertama kali
    this.r.gl.compile(this.r.scene, this.r.camera);
    this.clock = new THREE.Timer();
    $('boot').classList.add('hidden');
    this.setState(S.MENU);
    this.r.gl.setAnimationLoop(() => this.frame());
    // mod automatik untuk ujian: ?auto=solo|host|join&room=ABCD
    const auto = Q.get('auto');
    if (auto) { if (Q.get('name')) $('inName').value = Q.get('name'); setTimeout(() => this.startGame(auto, Q.get('room')), 50); }
  }

  _spawnParked() {
    const r = makeRng(CITY.SEED + 5);
    this.city.parkSpots.slice(0, GAME.PARKED).forEach((s, i) => {
      const id = 'p' + i, color = randomPaint(r);
      const car = { id, x: s.x, z: s.z, yaw: s.yaw, color, slot: this.inst.alloc(color) };
      this.parked.set(id, car); this._placeParked(car);
    });
  }
  _placeParked(c) { this.inst.set(c.slot, c.x, this.city.heightAt(c.x, c.z), c.z, c.yaw); }

  // ================= UI =================
  _bindUi() {
    const s = this.save;
    $('inName').value = s.name; $('inModel').value = s.model; $('inColor').value = s.color; $('inQuality').value = this.r.qualityName;
    $('inSens').value = s.settings.sens; $('inVol').value = s.settings.volume;
    $('btnSolo').onclick = () => this.startGame('solo');
    $('btnHost').onclick = () => this.startGame('host');
    $('btnJoin').onclick = () => this.startGame('join', $('inRoom').value);
    $('inQuality').onchange = () => { s.settings.quality = $('inQuality').value; writeSave(s); location.reload(); };
    $('btnResume').onclick = () => this.setState(S.PLAYING);
    $('btnQuit').onclick = () => this.quit();
    $('btnRace').onclick = () => { this.hostStartRace(); this.setState(S.PLAYING); };
    $('btnResultsOk').onclick = () => this.setState(S.PLAYING);
    $('inSens').oninput = () => { s.settings.sens = +$('inSens').value; this.rig.sens = s.settings.sens; writeSave(s); };
    $('inVol').oninput = () => { s.settings.volume = +$('inVol').value; this.audio.setVolume(s.settings.volume); writeSave(s); };
    $('inTime').oninput = () => { this.env.hour = +$('inTime').value; };
    $('game').addEventListener('click', () => { if (this.state === S.PLAYING && !this.chatting) this.input.lock(); });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === S.PLAYING && !this.chatting && !this._noPauseOnUnlock) this.setState(S.PAUSED);
    });
    const ci = $('chatInput');
    ci.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = ci.value.trim(); if (t) this.sendChat(t); this.closeChat(); }
      if (e.key === 'Escape') this.closeChat();
    });
  }

  setState(st) {
    this.state = st;
    $('menu').classList.toggle('hidden', st !== S.MENU && st !== S.CONNECTING);
    $('pause').classList.toggle('hidden', st !== S.PAUSED);
    $('results').classList.toggle('hidden', st !== S.RESULTS);
    this.hud.show(st === S.PLAYING || st === S.PAUSED || st === S.RESULTS);
    if (st === S.PLAYING) { this.input.lock(); }
    else { this._noPauseOnUnlock = true; this.input.unlock(); setTimeout(() => { this._noPauseOnUnlock = false; }, 100); }
    $('btnRace').disabled = !(this.session === null || this.session?.role === 'host');
    $('btnRace').style.opacity = $('btnRace').disabled ? 0.4 : 1;
    $('inTime').value = this.env?.hour ?? 17;
  }

  // ================= MULA PERMAINAN =================
  async startGame(mode, room) {
    if (this.state !== S.MENU) return;
    const s = this.save;
    s.name = ($('inName').value.trim() || 'Pemain' + Math.floor(Math.random() * 99)).slice(0, 14);
    s.model = $('inModel').value; s.color = $('inColor').value; writeSave(s);
    this.audio.init(); this.audio.setVolume(s.settings.volume);
    this.session = null;
    if (mode !== 'solo') {
      const code = mode === 'host' ? (room || Math.random().toString(36).slice(2, 6)).toUpperCase() : String(room || '').trim().toUpperCase();
      if (mode === 'join' && !/^[A-Z0-9]{4,6}$/.test(code)) { $('menuMsg').textContent = 'Masukkan kod bilik yang betul (4 huruf).'; return; }
      this.setState(S.CONNECTING); $('menuMsg').textContent = mode === 'host' ? 'Membuka bilik...' : 'Menyambung ke bilik ' + code + '...';
      const sess = new Session({ role: mode === 'host' ? 'host' : 'client', code, local: Q.get('net') === 'local', profile: s });
      try { await sess.start(); }
      catch (e) { sess.close(); $('menuMsg').textContent = 'Gagal: ' + e.message; this.setState(S.MENU); return; }
      this.session = sess; this._bindSession();
      this.hud.room(`BILIK: ${code} · ${mode === 'host' ? 'Awak host' : 'Disambung'}`);
      $('menuMsg').textContent = '';
    } else this.hud.room(null);

    const sp = this.city.spawn;
    const idx = this.session ? [...this.session.players.keys()].indexOf(this.session.id) : 0;
    this.player = new Player(this.r.scene, this.assets, s, { x: sp.x + (idx % 3) * 1.5, z: sp.z + Math.floor(idx / 3) * 1.5 });
    this.player.y = this.city.heightAt(this.player.x, this.player.z);
    this.rig.yaw = 0;
    if (this.session) {
      for (const p of this.session.players.values()) if (p.id !== this.session.id) this._addRemote(p);
      this._applyWorld(this.session.world);
    }
    this.hud.toast(this.session ? (this.session.role === 'host' ? 'Bilik dibuka! Beri kod kepada kawan.' : 'Berjaya sertai bilik!') : 'Selamat datang ke Kota Liar!');
    this.hud.toast('Tekan F dekat kereta untuk memandu', 4000);
    this.setState(S.PLAYING);
  }

  quit() {
    if (this.player?.vehicle) this.exitCar();
    this.session?.close(); this.session = null;
    for (const r of this.remotes.values()) r.dispose(); this.remotes.clear();
    this.player?.char.dispose(); this.player = null;
    this.race.reset(); this.hud.race(null); this.hud.big(null);
    // pulihkan kereta yang diambil pemain lain
    for (const id of this.remoteTaken) { const c = this.parked.get(id); if (c && c.slot < 0) { c.slot = this.inst.alloc(c.color); this._placeParked(c); } }
    this.remoteTaken.clear();
    writeSave(this.save); this.audio.engine(false, 0);
    this.setState(S.MENU);
  }

  // ================= RANGKAIAN =================
  _bindSession() {
    const s = this.session;
    s.on('join', ({ p }) => { this._addRemote(p); this.hud.toast(`${p.name} masuk bilik`); this.audio.beep(660); });
    s.on('leave', ({ id }) => { const r = this.remotes.get(id); if (r) { this.hud.toast(`${r.info.name} keluar`); r.dispose(); this.remotes.delete(id); } this._raceDrop(id); });
    s.on('s', (m) => { let r = this.remotes.get(m.id); if (!r) { const info = s.players.get(m.id); if (!info) return; r = this._addRemote(info); } r.push(m); });
    s.on('chat', (m) => { const p = s.players.get(m.id); this.hud.chat(p?.name || '?', m.text); this.audio.beep(990, 0.06); });
    s.on('carTake', (m) => { const c = this.parked.get(m.car); if (c && c.slot >= 0) { this.inst.release(c.slot); c.slot = -1; } this.remoteTaken.add(m.car); });
    s.on('carDrop', (m) => this._dropFromNet(m.car));
    s.on('closed', (m) => { this.hud.toast(m.reason || 'Sambungan ke host terputus', 5000); this.quit(); $('menuMsg').textContent = m.reason || 'Host menutup bilik.'; });
    s.on('raceStart', (m) => this.beginRace(m.seed, m.delay, m.order));
    s.on('raceProg', (m) => { if (this.raceProg) this.raceProg[m.id] = m.cp; });
    s.on('raceFinish', (m) => this._hostFinish(m.id, m.time));
    s.on('raceEnd', (m) => this.showResults(m.results));
  }
  _addRemote(info) {
    if (this.remotes.has(info.id)) return this.remotes.get(info.id);
    const r = new RemotePlayer(this.r.scene, this.assets, this.factory, info);
    this.remotes.set(info.id, r); return r;
  }
  _applyWorld(world) {
    for (const [id, c] of Object.entries(world?.cars || {})) {
      if (c.taken) { const p = this.parked.get(id); if (p && p.slot >= 0) { this.inst.release(p.slot); p.slot = -1; } this.remoteTaken.add(id); }
      else this._dropFromNet({ id, ...c });
    }
  }
  _dropFromNet(car) {
    if (!car || typeof car.x !== 'number') return;
    let c = this.parked.get(car.id);
    if (!c) { c = { id: car.id, slot: -1 }; this.parked.set(car.id, c); }
    Object.assign(c, { x: car.x, z: car.z, yaw: car.yaw, color: car.color || '#888888' });
    if (c.slot < 0) c.slot = this.inst.alloc(c.color); else this.inst.setColor(c.slot, c.color);
    this._placeParked(c); this.remoteTaken.delete(car.id);
  }
  sendChat(t) {
    this.hud.chat(this.save.name, t, '#7dff8a');
    this.session?.send({ t: 'chat', text: t.slice(0, 120) });
  }
  openChat() { this.chatting = true; this.input.enabled = false; this.input.keys.clear(); this._noPauseOnUnlock = true; this.input.unlock(); const ci = $('chatInput'); ci.classList.remove('hidden'); ci.value = ''; setTimeout(() => ci.focus(), 0); }
  closeChat() { const ci = $('chatInput'); ci.classList.add('hidden'); ci.blur(); this.chatting = false; this.input.enabled = true; this._noPauseOnUnlock = false; this.input.lock(); }

  // ================= KERETA =================
  nearestCar(maxD = 4) {
    const p = this.player; let best = null, bd = maxD;
    for (const c of this.parked.values()) { if (c.slot < 0) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = { kind: 'parked', c }; } }
    for (const c of this.traffic.cars) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = { kind: 'traffic', c }; } }
    return best;
  }
  enterCar(found) {
    const { kind, c } = found;
    let id = c.id;
    if (kind === 'parked') { this.inst.release(c.slot); c.slot = -1; this.parked.delete(c.id); }
    else { this.traffic.remove(c); id = `${this.session?.id || 'solo'}-${++this.carSeq}`; setTimeout(() => this.traffic.spawn(this.player?.pos), 4000); }
    const model = this.factory.createFull(c.color, true); this.r.scene.add(model.group);
    const v = new Vehicle({ id, x: c.x, z: c.z, yaw: c.yaw, color: c.color, model });
    v.y = this.city.heightAt(c.x, c.z);
    this.player.vehicle = v; this.rig.yaw = c.yaw;
    if (kind === 'parked') this.session?.send({ t: 'carTake', car: id });
    this.audio.beep(300, 0.15, 'triangle', 0.2);
  }
  exitCar() {
    const v = this.player.vehicle; if (!v) return;
    // keluar sebelah kanan (pemandu di kanan, kereta Malaysia)
    const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw);
    this.player.x = v.x + rx * 1.9; this.player.z = v.z + rz * 1.9; this.player.yaw = v.yaw;
    const pp = { x: this.player.x, z: this.player.z }; this.city.col.resolveCircle(pp, 0.4, 0); this.player.x = pp.x; this.player.z = pp.z;
    this.player.y = this.city.heightAt(this.player.x, this.player.z); this.player.vx = this.player.vz = 0;
    this.factory.disposeFull(v.model);
    const car = { id: v.id, x: v.x, z: v.z, yaw: v.yaw, color: v.color, slot: this.inst.alloc(v.color) };
    this.parked.set(car.id, car); this._placeParked(car);
    this.player.vehicle = null; this.audio.engine(false, 0);
    this.session?.send({ t: 'carDrop', car: { id: car.id, x: car.x, z: car.z, yaw: car.yaw, color: car.color } });
  }
  giveCar(x, z, yaw) { // untuk lumba: beri kereta baharu
    if (this.player.vehicle) { const v = this.player.vehicle; v.x = x; v.z = z; v.yaw = yaw; v.vx = v.vz = 0; v.vF = 0; return; }
    const id = `${this.session?.id || 'solo'}-${++this.carSeq}`, color = this.save.color;
    const model = this.factory.createFull(color, true); this.r.scene.add(model.group);
    this.player.vehicle = new Vehicle({ id, x, z, yaw, color, model });
  }

  // Perlanggaran dinamik ringkas: bulatan antara kereta / pemain
  _dynamicCollisions(dt) {
    const v = this.player.vehicle;
    if (v) {
      const hitCircle = (ox, oz, r, onHit) => {
        const dx = v.x - ox, dz = v.z - oz, d = Math.hypot(dx, dz), rr = 2.0 + r;
        if (d >= rr || d < 1e-4) return;
        const nx = dx / d, nz = dz / d, pen = rr - d; v.x += nx * pen; v.z += nz * pen;
        const vn = v.vx * nx + v.vz * nz;
        if (vn < 0) { v.vx -= nx * vn * 1.2; v.vz -= nz * vn * 1.2; onHit?.(-vn, nx, nz); }
      };
      for (const c of this.traffic.cars) hitCircle(c.x, c.z, 2.0, (imp, nx, nz) => { c.stun = 3 + imp * 0.1; c.vx = -nx * imp * 0.9; c.vz = -nz * imp * 0.9; c.speed = 0; this._crash(imp); });
      for (const c of this.parked.values()) if (c.slot >= 0) hitCircle(c.x, c.z, 2.0, (imp, nx, nz) => {
        c.x -= nx * imp * 0.08; c.z -= nz * imp * 0.08; c.yaw += (Math.random() - 0.5) * imp * 0.02; this._placeParked(c); this._crash(imp);
      });
      for (const r of this.remotes.values()) if (r.car) hitCircle(r.x, r.z, 2.0, (imp) => this._crash(imp));
    } else {
      const p = this.player;
      const push = (ox, oz, rr) => { const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz); if (d < rr && d > 1e-4) { p.x = ox + dx / d * rr; p.z = oz + dz / d * rr; } };
      for (const c of this.traffic.cars) push(c.x, c.z, 2.1);
      for (const c of this.parked.values()) if (c.slot >= 0) push(c.x, c.z, 2.1);
    }
  }
  _crash(imp) { if (imp > 3) { this.audio.crash(imp); this._shake = Math.min(0.6, imp * 0.03); } }

  // ================= LUMBA =================
  hostStartRace() {
    if (this.session && this.session.role !== 'host') return;
    if (this.race.state === 'countdown' || this.race.state === 'running') { this.hud.toast('Lumba sedang berjalan'); return; }
    const seed = Math.floor(Math.random() * 1e9), delay = 5000;
    const order = this.session ? [...this.session.players.keys()] : ['solo'];
    this.session?.hostBroadcast({ t: 'raceStart', seed, delay, order });
    if (this.session) this.session.raceInfo = { seed };
    this.beginRace(seed, delay, order);
  }
  beginRace(seed, delay, order) {
    this.race.start(seed, performance.now() + delay);
    const myIdx = Math.max(0, order.indexOf(this.session?.id || 'solo'));
    const g = this.race.gridPos(myIdx);
    this.giveCar(g.x, g.z, g.yaw); this.rig.yaw = g.yaw;
    this.raceProg = {}; this.raceResults = []; this.raceOrder = order; this.raceFirstAt = null;
    this.hud.toast('LUMBA! Ikut gelang kuning', 3000); this.audio.beep(520);
  }
  _hostFinish(id, time) {
    if (this.session && this.session.role !== 'host') return;
    if (!this.raceResults || this.raceResults.find((r) => r.id === id)) return;
    const name = this.session ? (this.session.players.get(id)?.name || '?') : this.save.name;
    this.raceResults.push({ id, name, time: +(+time).toFixed(2) });
    this.raceFirstAt ??= performance.now();
    const active = this.session ? [...this.session.players.keys()].filter((k) => this.raceOrder.includes(k)) : ['solo'];
    if (this.raceResults.length >= active.length) this._hostEndRace();
  }
  _raceDrop(id) { if (this.raceOrder) this.raceOrder = this.raceOrder.filter((k) => k !== id); }
  _hostEndRace() {
    if (!this.raceResults) return;
    const results = [...this.raceResults].sort((a, b) => a.time - b.time);
    this.raceResults = null; this.raceFirstAt = null;
    this.session?.hostBroadcast({ t: 'raceEnd', results });
    if (this.session) this.session.raceInfo = null;
    this.showResults(results);
  }
  showResults(results) {
    this.race.reset(); this.hud.race(null); this.hud.big(null);
    const myId = this.session?.id || 'solo';
    const pos = results.findIndex((r) => r.id === myId);
    let html = results.map((r, i) => `${i + 1}. ${r.name.replace(/[<>]/g, '')} — ${r.time.toFixed(2)}s${r.id === myId ? ' ⭐' : ''}`).join('<br>') || 'Tiada pemain tamat.';
    if (pos >= 0 && pos < GAME.RACE_REWARD.length) {
      const prize = GAME.RACE_REWARD[pos]; this.addMoney(prize); html += `<br><br>Hadiah awak: <b style="color:#7dff8a">RM ${prize}</b>`;
      this.save.stats.races++; if (pos === 0) this.save.stats.wins++;
    } else if (pos < 0) html += '<br><br>Awak tak sempat tamat.';
    $('resultsList').innerHTML = html;
    this.setState(S.RESULTS);
  }

  addMoney(v) { this.save.money = Math.max(0, Math.floor(this.save.money + v)); this._dirtySave = true; }

  // ================= GELUNG UTAMA =================
  frame() {
    this.clock.update(); const dt = Math.min(0.05, this.clock.getDelta());
    this._fpsAcc += dt; this._fpsN++; if (this._fpsAcc > 0.5) { this.fps = Math.round(this._fpsN / this._fpsAcc); this._fpsAcc = 0; this._fpsN = 0; }
    const playing = this.state === S.PLAYING || this.state === S.PAUSED || this.state === S.RESULTS;
    const focus = playing && this.player ? this.player.pos : { x: 0, y: 0, z: 0 };
    const snap = new THREE.Vector3(Math.round(focus.x), 0, Math.round(focus.z));
    this.env.update(dt, snap);
    this.city.setNight(this.env.night); this.city.setSun(this.env._sunDir); this.city.update(dt);
    this.factory.tailMat.emissiveIntensity = this.env.night > 0.5 ? 1.2 : 0.15;
    this.factory.headMat.emissiveIntensity = this.env.night > 0.5 ? 3 : 0;

    if (playing && this.player) this.updatePlaying(dt);
    else this.updateMenu(dt);
    this.inst.flush();
    this.r.render();
    this.input.endFrame();
  }

  updateMenu(dt) {
    this.traffic.update(dt, []);
    this.peds.update(dt, [], this.r.camera.position);
    const t = performance.now() / 1000 * 0.04;
    this.r.camera.position.set(Math.sin(t) * 190, 75, Math.cos(t) * 190);
    this.r.camera.lookAt(0, 20, 0);
  }

  updatePlaying(dt) {
    const p = this.player, input = this.input, active = this.state === S.PLAYING && !this.chatting;
    // kekunci global
    if (active) {
      if (input.hit('KeyT') && this.session) { this.openChat(); }
      if (input.hit('Escape')) this.setState(S.PAUSED);
    }
    this.showPlayers = active && input.down('Tab');
    this.hud.players([...(this.session ? this.session.players.values() : [{ id: 'solo', name: this.save.name }])].map((x) => ({ ...x, self: x.id === (this.session?.id || 'solo') })), this.showPlayers && !!this.session);

    const frozen = this.race.state === 'countdown';
    let prompt = null;
    if (p.vehicle) {
      const v = p.vehicle;
      const c = active && !frozen ? { throttle: input.down('KeyW') || input.down('ArrowUp') ? 1 : 0, brake: input.down('KeyS') || input.down('ArrowDown') ? 1 : 0, steer: input.axis('KeyD', 'KeyA') + input.axis('ArrowRight', 'ArrowLeft'), handbrake: input.down('Space') } : { throttle: 0, brake: frozen ? 1 : 0, steer: 0, handbrake: frozen };
      if (frozen) { v.vx = v.vz = 0; }
      const imp = v.update(dt, c, this.city); this._crash(imp);
      if (active && input.hit('KeyL')) v.lightsOn = !v.lightsOn;
      if (active && input.hit('KeyH')) { this.audio.horn(); for (const pd of this.peds.list) if (Math.hypot(pd.x - v.x, pd.z - v.z) < 15) { pd.flee = 2; const d = Math.hypot(pd.x - v.x, pd.z - v.z) || 1; pd.fx = (pd.x - v.x) / d; pd.fz = (pd.z - v.z) / d; } }
      if (active && input.hit('KeyR')) { v.vx = v.vz = 0; v.y += 0.5; this.hud.toast('Kereta dipulihkan'); }
      if (active && input.hit('KeyF') && v.speed < 4 && !frozen && this.race.state !== 'running') this.exitCar();
      else if (active && input.hit('KeyF') && v.speed >= 4) this.hud.toast('Perlahankan dulu untuk keluar');
      this.audio.engine(true, Math.min(1, Math.abs(v.vF) / 45 + (c.throttle ? 0.1 : 0)));
    } else {
      if (active) p.updateFoot(dt, input, this.rig.yaw, this.city);
      else p.updateFoot(dt, { axis: () => 0, down: () => false, hit: () => false }, this.rig.yaw, this.city);
      const near = this.nearestCar(3.6);
      if (near) prompt = 'Tekan F untuk naik kereta';
      if (near && active && input.hit('KeyF')) this.enterCar(near);
    }
    this._dynamicCollisions(dt);
    p.vehicle?.sync(this.env.night);
    p.syncModel(dt);
    this.hud.prompt(prompt);

    // dunia hidup
    const pos = p.pos, myV = p.vehicle;
    const obstacles = [pos]; for (const r of this.remotes.values()) obstacles.push(r);
    this.traffic.update(dt, obstacles);
    const threats = []; if (myV) threats.push({ x: myV.x, z: myV.z, vx: myV.vx, vz: myV.vz, speed: myV.speed });
    for (const r of this.remotes.values()) if (r.car) threats.push(r);
    for (const c of this.traffic.cars) threats.push({ x: c.x, z: c.z, vx: Math.sin(c.yaw) * c.speed, vz: Math.cos(c.yaw) * c.speed, speed: c.speed * 0.3 });
    this.peds.update(dt, threats, this.r.camera.position);
    this.pickups.update(dt, pos, !!myV, (val) => { this.addMoney(val); this.save.stats.cash += val; this.hud.toast(`+RM ${val}`); this.audio.cash(); });
    for (const r of this.remotes.values()) r.update(dt, this.env.night);

    // lumba
    const ev = this.race.update(dt, pos);
    if (this.race.state === 'countdown') { const n = this.race.countdown; this.hud.big(n > 0 ? String(n) : 'GO!'); if (n !== this._lastCd) { this._lastCd = n; this.audio.beep(n > 0 ? 440 : 880, 0.2); } }
    if (ev === 'go') { this.hud.big('GO!'); this.audio.beep(880, 0.35); setTimeout(() => { if (this.race.state === 'running') this.hud.big(null); }, 900); }
    if (ev === 'cp') { this.audio.beep(1200, 0.1); this.session?.send({ t: 'raceProg', cp: this.race.idx - 1 }); }
    if (ev === 'finish') {
      this.audio.beep(1500, 0.4); this.hud.big('TAMAT!'); this.hud.race(null);
      if (!this.session || this.session.role === 'host') this._hostFinish(this.session ? 'host' : 'solo', this.race.finishTime);
      else this.session.send({ t: 'raceFinish', time: this.race.finishTime });
    }
    if (this.race.state === 'running') {
      const done = this.race.idx - 1, total = this.race.cps.length - 1;
      const ahead = Object.values(this.raceProg || {}).filter((cp) => cp > done).length;
      const el = this.race.elapsed;
      this.hud.race(`<b>LUMBA</b><br>Checkpoint: ${done}/${total}<br>Masa: ${Math.floor(el / 60)}:${(el % 60).toFixed(1).padStart(4, '0')}${this.session ? `<br>Kedudukan: ${ahead + 1}/${this.raceOrder?.length || 1}` : ''}`);
    }
    // host tamatkan lumba 45s selepas pemenang pertama
    if (this.raceFirstAt && performance.now() - this.raceFirstAt > 45000) this._hostEndRace();

    // kamera
    this.rig.update(dt, active ? input : { mouseDX: 0, mouseDY: 0 }, pos, !!myV, myV ? myV.yaw : 0, myV ? myV.speed : 0, this.city.col);
    if (this._shake > 0) { this._shake -= dt; const k = this._shake * 0.25; this.r.camera.position.x += (Math.random() - 0.5) * k; this.r.camera.position.y += (Math.random() - 0.5) * k; }

    // HUD
    this.hud.money(this.save.money);
    this.hud.clock(this.env.clockText + (Q.has('debug') ? ` · ${this.fps} FPS` : ''));
    this.hud.speed(myV ? Math.abs(myV.vF) * 3.6 : null);
    const players = [{ x: pos.x, z: pos.z, self: true, yaw: p.heading - this.rig.yaw }];
    for (const r of this.remotes.values()) players.push({ x: r.x, z: r.z, color: '#ffd24a' });
    this.minimap.draw(pos, this.rig.yaw, players, this.race.state === 'running' || this.race.state === 'countdown' ? this.race.next : null);

    // hantar keadaan ke rangkaian
    if (this.session) {
      this.sendAcc += dt;
      if (this.sendAcc >= 1 / NET.SEND_HZ) {
        this.sendAcc = 0;
        const m = { t: 's', p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], r: +p.heading.toFixed(3), a: p.anim };
        if (myV) m.c = { id: myV.id, col: myV.color, w: +myV.wheelSpin.toFixed(2), st: +myV.steer.toFixed(2), br: myV.braking ? 1 : 0 };
        this.session.send(m);
      }
    }
    // simpan berkala
    this.saveAcc += dt;
    if (this._dirtySave && this.saveAcc > 3) { this.saveAcc = 0; this._dirtySave = false; writeSave(this.save); }
  }
}

const game = new Game();
window.__game = game; // untuk ujian / debug
game.boot().catch((e) => { console.error(e); $('bootText').textContent = 'Ralat: ' + e.message; });
