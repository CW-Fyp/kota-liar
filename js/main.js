// KOTA LIAR ONLINE - titik masuk & mesin keadaan (state machine) permainan.
// BOOT -> MENU -> CONNECTING -> PLAYING <-> PAUSED / RESULTS (keputusan mod / TERTANGKAP)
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
import { Smoke } from './render/smoke.js';
import { City } from './world/city.js';
import { TrafficLights } from './world/trafficLights.js';
import { CarFactory, CarInstances, randomPaint } from './entities/carModel.js';
import { Vehicle } from './entities/vehicle.js';
import { Player } from './entities/player.js';
import { Traffic } from './entities/traffic.js';
import { Peds } from './entities/peds.js';
import { Pickups } from './entities/pickups.js';
import { RemotePlayer } from './entities/remote.js';
import { makeLightBar, flashLightBar } from './entities/aiDriver.js';
import { Session } from './net/session.js';
import { Race } from './modes/race.js';
import { Wanted } from './modes/wanted.js';
import { Derby } from './modes/derby.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { TouchControls, isTouchDevice } from './ui/touch.js';
import { Account } from './game/account.js';
import { PauseMenu } from './ui/pauseMenu.js';
import { Story } from './modes/story.js';
import { Combat } from './game/combat.js';
import { Vitals } from './game/vitals.js';
import { CARS, applyFinish } from './data/garage.js';
import { makeRng } from './core/rng.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const S = { BOOT: 'BOOT', MENU: 'MENU', CONNECTING: 'CONNECTING', PLAYING: 'PLAYING', PAUSED: 'PAUSED', RESULTS: 'RESULTS' };
const NO_INPUT = { axis: () => 0, down: () => false, hit: () => false, mouseDX: 0, mouseDY: 0 };

class Game {
  constructor() {
    this.state = S.BOOT;
    this.save = loadSave();
    this.audio = new Audio();
    this.hud = new Hud();
    this.remotes = new Map();
    this.parked = new Map();     // id -> {id,x,z,yaw,color,slot,finish?,tune?}
    this.remoteTaken = new Set();
    this.passengers = new Set();
    this.carSeq = 0; this.sendAcc = 0; this.saveAcc = 0; this.kCool = 0;
    this.chatting = false; this.showPlayers = false;
    this.mode = null;            // null | 'race' | 'derby' | 'cnr'
    this.ride = null;            // id pemain yang kita tumpang keretanya
    this.fps = 0; this._fpsAcc = 0; this._fpsN = 0;
  }

  // ================= BOOT =================
  async boot() {
    const canvas = $('game');
    const TIPS = ['Tekan F dekat kereta untuk memandu. Kereta trafik pun boleh dicuri, tapi polis akan kejar!',
      'Bintang kuning = tahap dikehendaki. Lari jauh dari polis selama 15 saat untuk hilangkan satu bintang.',
      'Tekan K untuk panggil kereta dari garaj awak. Beli kereta laju dengan duit RM.',
      'Space semasa memandu = brek tangan. Guna untuk drift di selekoh!',
      'Buka bilik (HOST) dan beri kod 4 huruf kepada kawan untuk main bersama.',
      'Mod Cerita: cari Abang Jo di bengkel (penanda kuning di peta).',
      'Pandu sebelah KIRI. Kereta AI berhenti di lampu merah.'];
    const tip = () => { $('bootTip').textContent = '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)]; };
    tip(); this._tipTimer = setInterval(tip, 4500);
    this.touch = isTouchDevice();
    if (this.touch && !this.save.settings._touchInit) { this.save.settings.quality = 'medium'; this.save.settings._touchInit = 1; writeSave(this.save); }
    const quality = Q.get('q') || this.save.settings.quality;
    try { this.r = new Renderer(canvas, quality); }
    catch (e) { $('bootText').textContent = 'WebGL tidak disokong pada pelayar ini. Guna Chrome/Edge/Safari terkini.'; throw e; }
    this.input = new Input(canvas);
    if (this.touch) { document.body.classList.add('touch'); this.touchUi = new TouchControls(this.input); this.touchUi.show(false); }
    const assets = await loadAssets((p, url) => { $('bootBar').style.width = (p * 100).toFixed(0) + '%'; $('bootText').textContent = 'Memuatkan ' + url.split('/').pop(); });
    $('bootText').textContent = 'Membina bandar...';
    await new Promise((r) => setTimeout(r, 30));
    this.assets = assets;
    const T = makeTextures(this.r.gl.capabilities.getMaxAnisotropy());
    this.env = new Environment(this.r, assets);
    if (Q.get('time')) this.env.hour = parseFloat(Q.get('time'));
    this.city = new City(this.r.scene, assets, T, this.r.q);
    this.lights = new TrafficLights(this.r.scene, this.city);
    this.factory = new CarFactory(this.r.scene, assets);
    this.inst = new CarInstances(this.r.scene, this.factory, GAME.TRAFFIC + GAME.PARKED + 40);
    this.traffic = new Traffic(this.city, this.inst, GAME.TRAFFIC, 7, this.lights);
    this.peds = new Peds(this.r.scene, assets, this.city, GAME.PEDS);
    this.peds.onHitByPlayer = () => { if (this.freeish) this.wanted.crime(1, 'Langgar orang awam', this.hud); };
    this.pickups = new Pickups(this.r.scene, this.city, T, GAME.PICKUPS);
    this.race = new Race(this.r.scene, this.city);
    this.wanted = new Wanted(this.r.scene, this.factory, this.city);
    this.derby = new Derby(this.r.scene, this.factory, this.city);
    this.smoke = new Smoke(this.r.scene);
    this.rig = new CameraRig(this.r.camera); this.rig.sens = this.save.settings.sens;
    this.minimap = new Minimap($('minimap'), this.city);
    this.account = new Account(this);
    this.pause = new PauseMenu(this);
    this.story = new Story(this);
    this.combat = new Combat(this);
    this.vitals = new Vitals(this);
    this._spawnParked();
    this._bindUi();
    this.account.init();
    this.applySettings();
    this.r.gl.compile(this.r.scene, this.r.camera);
    clearInterval(this._tipTimer);
    this.clock = new THREE.Timer();
    $('boot').classList.add('hidden');
    this.setState(S.MENU);
    this.r.gl.setAnimationLoop(() => this.frame());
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
    $('btnSolo').onclick = () => this.startGame('solo');
    $('btnStory').onclick = async () => { await this.startGame('solo'); if (this.player) this.hud.toast(this.story.nextMission ? `Mod Cerita: pergi ke penanda kuning (bengkel ${'Abang Jo'})` : 'Cerita dah tamat! Teruskan main bebas.', 5000); };
    $('btnHost').onclick = () => this.startGame('host');
    $('btnJoin').onclick = () => this.startGame('join', $('inRoom').value);
    $('inQuality').onchange = () => { s.settings.quality = $('inQuality').value; writeSave(s); location.reload(); };
    $('btnResume').onclick = () => this.setState(S.PLAYING);
    $('btnQuit').onclick = () => this.quit();
    $('btnRace').onclick = () => { this.hostStartRace(); this.setState(S.PLAYING); };
    $('btnDerby').onclick = () => { this.hostStartDerby(); this.setState(S.PLAYING); };
    $('btnCnr').onclick = () => { this.hostStartCnr(); this.setState(S.PLAYING); };
    $('btnResultsOk').onclick = () => { this._afterResults?.(); this._afterResults = null; document.body.classList.remove('desat'); this.setState(S.PLAYING); };
    $('game').addEventListener('click', () => { if (this.state === S.PLAYING && !this.chatting) this.input.lock(); });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === S.PLAYING && !this.chatting && !this._noPauseOnUnlock && !this._overlayOpen()) this.setState(S.PAUSED);
    });
    const ci = $('chatInput');
    ci.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = ci.value.trim(); if (t) this.sendChat(t); this.closeChat(); }
      if (e.key === 'Escape') this.closeChat();
    });
  }
  _overlayOpen() { return !$('garage').classList.contains('hidden') || !$('board').classList.contains('hidden'); }

  setState(st) {
    this.state = st;
    $('menu').classList.toggle('hidden', st !== S.MENU && st !== S.CONNECTING);
    $('pause').classList.toggle('hidden', st !== S.PAUSED);
    $('results').classList.toggle('hidden', st !== S.RESULTS);
    this.hud.show(st === S.PLAYING || st === S.PAUSED || st === S.RESULTS);
    this.touchUi?.show(st === S.PLAYING);
    if (st === S.PLAYING) { this.input.lock(); }
    else { this._noPauseOnUnlock = true; this.input.unlock(); setTimeout(() => { this._noPauseOnUnlock = false; }, 100); }
    if (st === S.PAUSED) { this._refreshPause(); this.pause.open(); }
    if (st === S.MENU) { this.account.render(); document.body.classList.remove('desat'); }
  }
  _refreshPause() {
    const canHost = !this.session || this.session.role === 'host', n = this.session ? this.session.players.size : 1;
    const busy = !!this.mode && this.mode !== 'story';
    for (const [id, ok] of [['btnRace', canHost && !busy], ['btnDerby', canHost && !busy], ['btnCnr', canHost && !busy && n >= 2]]) { $(id).disabled = !ok; $(id).style.opacity = ok ? 1 : 0.4; }
    $('modeNote').textContent = !canHost ? '(host sahaja yang boleh mula)' : busy ? '(mod sedang berjalan)' : n < 2 ? '(Polis vs Penjahat perlu 2+ pemain)' : '';
  }

  // ================= MULA PERMAINAN =================
  async startGame(mode, room) {
    if (this.state !== S.MENU) return;
    const s = this.save;
    s.name = ($('inName').value.trim() || this.account.api.profile?.name || 'Pemain' + Math.floor(Math.random() * 99)).slice(0, 14);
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
    this.combat.equip(this.combat.cur); this.vitals.reset();
    if (this.session) {
      for (const p of this.session.players.values()) if (p.id !== this.session.id) this._addRemote(p);
      this._applyWorld(this.session.world);
    }
    this.hud.toast(this.session ? (this.session.role === 'host' ? 'Bilik dibuka! Beri kod kepada kawan.' : 'Berjaya sertai bilik!') : 'Selamat datang ke Kota Liar!');
    this.hud.toast(this.touch ? 'Butang F untuk naik kereta · K kereta garaj' : 'Tekan F dekat kereta untuk memandu · K panggil kereta garaj', 4500);
    this.setState(S.PLAYING);
  }

  quit() {
    if (this.player?.vehicle) this.exitCar();
    this.ride = null;
    this.session?.close(); this.session = null;
    for (const r of this.remotes.values()) r.dispose(); this.remotes.clear();
    this.player?.char.dispose(); this.player = null;
    this._endModeCleanup();
    this.wanted.clear();
    for (const id of this.remoteTaken) { const c = this.parked.get(id); if (c && c.slot < 0) { c.slot = this.inst.alloc(c.color); this._placeParked(c); } }
    this.remoteTaken.clear();
    writeSave(this.save); this.account.flush(); this.audio.engine(false, 0); this.audio.siren(false);
    this.setState(S.MENU);
  }

  // ================= RANGKAIAN =================
  _bindSession() {
    const s = this.session;
    s.on('join', ({ p }) => { this._addRemote(p); this.hud.toast(`${p.name} masuk bilik`); this.audio.beep(660); });
    s.on('leave', ({ id }) => {
      const r = this.remotes.get(id); if (r) { this.hud.toast(`${r.info.name} keluar`); r.dispose(); this.remotes.delete(id); }
      this._raceDrop(id); if (this.ride === id) this.stopRide(); this._modeDrop(id);
    });
    s.on('s', (m) => {
      let r = this.remotes.get(m.id); if (!r) { const info = s.players.get(m.id); if (!info) return; r = this._addRemote(info); }
      r.push(m);
      if (m.rd === s.id && !this.passengers.has(m.id)) { this.passengers.add(m.id); this.hud.toast(`${r.info.name} menumpang kereta awak`); }
      if (m.rd !== s.id) this.passengers.delete(m.id);
    });
    s.on('chat', (m) => { const p = s.players.get(m.id); this.hud.chat(p?.name || '?', m.text); this.audio.beep(990, 0.06); });
    s.on('carTake', (m) => { const c = this.parked.get(m.car); if (c && c.slot >= 0) { this.inst.release(c.slot); c.slot = -1; } this.remoteTaken.add(m.car); });
    s.on('carDrop', (m) => this._dropFromNet(m.car));
    s.on('closed', (m) => { this.hud.toast(m.reason || 'Sambungan ke host terputus', 5000); this.quit(); $('menuMsg').textContent = m.reason || 'Host menutup bilik.'; });
    s.on('raceStart', (m) => this.beginRace(m.seed, m.delay, m.order));
    s.on('raceProg', (m) => { if (this.raceProg) this.raceProg[m.id] = m.cp; });
    s.on('raceFinish', (m) => this._hostFinish(m.id, m.time));
    s.on('raceEnd', (m) => this.showResults(m.results));
    s.on('derbyStart', (m) => this.beginDerby(m.delay, m.order));
    s.on('derbyOut', (m) => this._hostDerbyOut(m.id));
    s.on('derbyEnd', (m) => this.showDerbyResults(m.results));
    s.on('hit', (m) => {
      if (m.target !== s.id) return;
      if (m.pv) { // PvP: kena tembak/tumbuk pemain lain (hanya mod bebas & PvP hidup)
        if (this.freeish && this.save.settings.pvp !== false && !this.ride) this.vitals.hurt(Math.min(30, Math.max(0, +m.dmg || 0)), s.players.get(m.id)?.name || 'Pemain', m.id);
        return;
      }
      if (this.mode === 'derby' && this.player?.vehicle) this._damage(Math.min(40, +m.imp || 0));
    });
    s.on('fx', (m) => {
      const ok = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
      if (m.k === 'shot' && ok(m.a) && ok(m.b)) this.combat.tracer(new THREE.Vector3(...m.a), new THREE.Vector3(...m.b));
      if (m.k === 'kill') { const v = s.players.get(m.id)?.name || '?', k = m.by === s.id ? 'Awak' : (s.players.get(m.by)?.name || '?'); this.hud.toast(`☠ ${k} tumpaskan ${v}`, 3500); if (m.by === s.id) { this.addMoney(100); this.hud.toast('+RM 100 (tumpaskan pemain)'); } }
    });
    s.on('cnrStart', (m) => this.beginCnr(m));
    s.on('cnrCaught', (m) => this._cnrCaught(m.target));
    s.on('cnrEscaped', (m) => this._hostCnrEscaped(m.id));
    s.on('cnrEnd', (m) => this.showCnrResults(m));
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
  sendChat(t) { this.hud.chat(this.save.name, t, '#7dff8a'); this.session?.send({ t: 'chat', text: t.slice(0, 120) }); }
  openChat() { this.chatting = true; this.input.enabled = false; this.input.keys.clear(); this._noPauseOnUnlock = true; this.input.unlock(); const ci = $('chatInput'); ci.classList.remove('hidden'); ci.value = ''; setTimeout(() => ci.focus(), 0); }
  closeChat() { const ci = $('chatInput'); ci.classList.add('hidden'); ci.blur(); this.chatting = false; this.input.enabled = true; this._noPauseOnUnlock = false; this.input.lock(); }

  // ================= KERETA =================
  nearestCar(maxD = 4) {
    const p = this.player; let best = null, bd = maxD;
    for (const c of this.parked.values()) { if (c.slot < 0) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = { kind: 'parked', c }; } }
    for (const c of this.traffic.cars) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = { kind: 'traffic', c }; } }
    return best;
  }
  _makeVehicle(id, x, z, yaw, color, finish = 'kilat', tune = null) {
    const model = this.factory.createFull(color, true); this.r.scene.add(model.group);
    applyFinish(model.paintMat, finish);
    const v = new Vehicle({ id, x, z, yaw, color, model }); v.finish = finish;
    if (tune) Object.assign(v.tune, tune);
    v.y = this.city.heightAt(x, z);
    return v;
  }
  enterCar(found) {
    const { kind, c } = found;
    let id = c.id;
    if (kind === 'parked') { this.inst.release(c.slot); c.slot = -1; this.parked.delete(c.id); }
    else {
      this.traffic.remove(c); id = `${this.session?.id || 'solo'}-${++this.carSeq}`; setTimeout(() => this.traffic.spawn(this.player?.pos), 4000);
      if (this.freeish) this.wanted.crime(1, 'Curi kereta', this.hud);
    }
    const v = this._makeVehicle(id, c.x, c.z, c.yaw, c.color, c.finish, c.tune);
    this.player.vehicle = v; this.rig.yaw = c.yaw;
    if (kind === 'parked') this.session?.send({ t: 'carTake', car: id });
    this.audio.beep(300, 0.15, 'triangle', 0.2);
  }
  exitCar() {
    const v = this.player.vehicle; if (!v) return;
    const rx = -Math.cos(v.yaw), rz = Math.sin(v.yaw); // keluar sebelah kanan (pemandu kanan)
    this.player.x = v.x + rx * 1.9; this.player.z = v.z + rz * 1.9; this.player.yaw = v.yaw;
    const pp = { x: this.player.x, z: this.player.z }; this.city.col.resolveCircle(pp, 0.4, 0); this.player.x = pp.x; this.player.z = pp.z;
    this.player.y = this.city.heightAt(this.player.x, this.player.z); this.player.vx = this.player.vz = 0;
    if (this.myBar) { this.myBar.removeFromParent(); this.myBar = null; }
    this.factory.disposeFull(v.model);
    const car = { id: v.id, x: v.x, z: v.z, yaw: v.yaw, color: v.color, slot: this.inst.alloc(v.color), finish: v.finish, tune: { ...v.tune } };
    this.parked.set(car.id, car); this._placeParked(car);
    this.player.vehicle = null; this.audio.engine(false, 0);
    this.session?.send({ t: 'carDrop', car: { id: car.id, x: car.x, z: car.z, yaw: car.yaw, color: car.color } });
  }
  // Kereta garaj pemain sendiri (pilihan + naik taraf)
  giveCar(x, z, yaw) {
    const ch = this.account.choice, tune = CARS[ch.car]?.tune;
    if (this.player.vehicle) { const old = this.player.vehicle.id; this.exitCar(); this._removeParked(old); this.session?.send({ t: 'carTake', car: old }); }
    const id = `${this.session?.id || 'solo'}-${++this.carSeq}`;
    this.player.vehicle = this._makeVehicle(id, x, z, yaw, ch.color, ch.finish, tune);
    return this.player.vehicle;
  }
  _removeParked(id) { const c = id && this.parked.get(id); if (c) { this.inst.release(c.slot); this.parked.delete(id); } }
  summonCar() {
    if (this.kCool > 0) { this.hud.toast(`Tunggu ${Math.ceil(this.kCool)}s untuk panggil kereta`); return; }
    if (this.player.vehicle || this.ride) return;
    if (this.myOwnId) { this._removeParked(this.myOwnId); this.session?.send({ t: 'carTake', car: this.myOwnId }); }
    const p = this.player, f = [Math.sin(p.yaw), Math.cos(p.yaw)];
    let x = p.x + f[0] * 3.5, z = p.z + f[1] * 3.5;
    const pt = { x, z }; this.city.col.resolveCircle(pt, 1.6, 0); x = pt.x; z = pt.z;
    const v = this.giveCar(x, z, p.yaw); this.myOwnId = v.id; this.kCool = 8;
    this.hud.toast(`${CARS[this.account.choice.car]?.name || 'Kereta'} sampai!`); this.audio.beep(520, 0.15);
  }

  // ================= TUMPANG (PENUMPANG) =================
  nearestRemoteCar(maxD = 4.5) {
    let best = null, bd = maxD;
    for (const r of this.remotes.values()) if (r.car) { const d = Math.hypot(r.x - this.player.x, r.z - this.player.z); if (d < bd) { bd = d; best = r; } }
    return best;
  }
  startRide(r) { this.ride = r.info.id; this.hud.toast(`Menumpang kereta ${r.info.name}. Tekan F untuk turun.`); }
  stopRide() {
    const r = this.remotes.get(this.ride); this.ride = null;
    if (r) { const rx = -Math.cos(r.yaw), rz = Math.sin(r.yaw); this.player.x = r.x - rx * 1.9; this.player.z = r.z - rz * 1.9; }
    const pp = { x: this.player.x, z: this.player.z }; this.city.col.resolveCircle(pp, 0.4, 0); this.player.x = pp.x; this.player.z = pp.z;
    this.player.y = this.city.heightAt(this.player.x, this.player.z);
  }

  // Perlanggaran dinamik: kereta pemain lawan trafik/parkir/polis/bot/pemain lain
  _dynamicCollisions() {
    const v = this.player.vehicle;
    if (v) {
      const hitCircle = (ox, oz, r, onHit) => {
        const dx = v.x - ox, dz = v.z - oz, d = Math.hypot(dx, dz), rr = 2.0 + r;
        if (d >= rr || d < 1e-4) return;
        const nx = dx / d, nz = dz / d, pen = rr - d; v.x += nx * pen; v.z += nz * pen;
        const vn = v.vx * nx + v.vz * nz;
        if (vn < 0) { v.vx -= nx * vn * 1.2; v.vz -= nz * vn * 1.2; onHit?.(-vn, nx, nz); }
      };
      for (const c of this.traffic.cars) hitCircle(c.x, c.z, 2.0, (imp, nx, nz) => {
        c.stun = 3 + imp * 0.1; c.vx = -nx * imp * 0.9; c.vz = -nz * imp * 0.9; c.speed = 0; this._crash(imp);
        if (imp > 12 && this.freeish) this.wanted.crime(0.5, 'Pandu bahaya', this.hud);
      });
      for (const c of this.parked.values()) if (c.slot >= 0) hitCircle(c.x, c.z, 2.0, (imp, nx, nz) => {
        c.x -= nx * imp * 0.08; c.z -= nz * imp * 0.08; c.yaw += (Math.random() - 0.5) * imp * 0.02; this._placeParked(c); this._crash(imp);
      });
      for (const pv of this.wanted.cars) hitCircle(pv.x, pv.z, 2.0, (imp, nx, nz) => { pv.vx -= nx * imp * 0.6; pv.vz -= nz * imp * 0.6; this._crash(imp); if (imp > 4) this.wanted.crime(1, 'Rempuh polis', this.hud); });
      for (const b of this.derby.bots) hitCircle(b.v.x, b.v.z, 2.0, (imp, nx, nz) => {
        b.v.vx -= nx * imp * 0.9; b.v.vz -= nz * imp * 0.9; this._crash(imp);
        if (this.mode === 'derby' && this.derby.state === 'running' && imp > 3 && performance.now() > (b.v.hitAt || 0)) { b.v.hitAt = performance.now() + 450; b.v.health -= imp * 1.3; this._damage(imp * 0.6); }
      });
      for (const r of this.remotes.values()) if (r.car && r.info.id !== this.ride) hitCircle(r.x, r.z, 2.0, (imp) => {
        this._crash(imp);
        if (this.mode === 'derby' && this.derby.state === 'running' && imp > 3 && performance.now() > (r.hitAt || 0)) { r.hitAt = performance.now() + 450; this._damage(imp * 0.6); this.session?.send({ t: 'hit', target: r.info.id, imp: +(imp * 1.3).toFixed(1) }); }
      });
    } else if (!this.ride) {
      const p = this.player;
      const push = (ox, oz, rr) => { const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz); if (d < rr && d > 1e-4) { p.x = ox + dx / d * rr; p.z = oz + dz / d * rr; } };
      for (const c of this.traffic.cars) push(c.x, c.z, 2.1);
      for (const c of this.parked.values()) if (c.slot >= 0) push(c.x, c.z, 2.1);
      for (const pv of this.wanted.cars) push(pv.x, pv.z, 2.1);
    }
    // bot derby sesama sendiri
    const bots = this.derby.bots;
    for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
      const a = bots[i].v, b = bots[j].v, dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
      if (d < 4 && d > 1e-4) {
        const nx = dx / d, nz = dz / d, pen = (4 - d) / 2; a.x += nx * pen; a.z += nz * pen; b.x -= nx * pen; b.z -= nz * pen;
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (rel < 0) {
          a.vx -= nx * rel * 0.6; a.vz -= nz * rel * 0.6; b.vx += nx * rel * 0.6; b.vz += nz * rel * 0.6;
          // rosak hanya pada hentaman baharu (bukan setiap frame bersentuhan)
          const now = performance.now();
          if (this.derby.state === 'running' && rel < -3 && now > (a.hitAt || 0) && now > (b.hitAt || 0)) { a.health -= -rel * 0.9; b.health -= -rel * 0.9; a.hitAt = b.hitAt = now + 450; }
        }
      }
    }
  }
  _crash(imp) { if (imp > 3) { this.audio.crash(imp); this._shake = Math.min(0.6, imp * 0.03); } }

  // ================= LUMBA =================
  hostStartRace() {
    if ((this.session && this.session.role !== 'host') || this.mode) return;
    const seed = Math.floor(Math.random() * 1e9), delay = 5000;
    const order = this.session ? [...this.session.players.keys()] : ['solo'];
    this.session?.hostBroadcast({ t: 'raceStart', seed, delay, order });
    this.beginRace(seed, delay, order);
  }
  _prepMode() { this.wanted.clear(); if (this.ride) this.stopRide(); this.audio.siren(false); }
  beginRace(seed, delay, order) {
    this._prepMode(); this.mode = 'race';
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
    this.showResults(results);
  }
  showResults(results) {
    this.race.reset(); this.mode = null; this.hud.race(null); this.hud.big(null);
    const myId = this.session?.id || 'solo';
    const pos = results.findIndex((r) => r.id === myId);
    let html = results.map((r, i) => `${i + 1}. ${r.name.replace(/[<>]/g, '')} — ${r.time.toFixed(2)}s${r.id === myId ? ' ⭐' : ''}`).join('<br>') || 'Tiada pemain tamat.';
    if (pos >= 0 && pos < GAME.RACE_REWARD.length) {
      const prize = GAME.RACE_REWARD[pos]; this.addMoney(prize); html += `<br><br>Hadiah awak: <b style="color:#7dff8a">RM ${prize}</b>`;
      this.save.stats.races++; this.account.stat('races'); if (pos === 0) { this.save.stats.wins++; this.account.stat('wins'); }
    } else if (pos < 0) html += '<br><br>Awak tak sempat tamat.';
    this.overlay('KEPUTUSAN LUMBA', html);
  }
  overlay(title, html, after = null, fail = false) {
    $('resultsTitle').textContent = title; $('resultsList').innerHTML = html; this._afterResults = after;
    document.querySelector('#results .band').classList.toggle('fail', fail);
    document.body.classList.toggle('desat', fail);
    this.setState(S.RESULTS);
  }

  // Tetapan grafik/kawalan dari menu jeda (TETAPAN)
  applySettings() {
    const st = this.save.settings;
    st.resScale ??= 'auto'; st.shadows ??= true; st.bloom ??= true; st.fogMul ??= 1; st.fov ??= 62; st.invertY ??= false; st.showFps ??= false; st.pvp ??= true;
    if (this.r.bloom) this.r.bloom.enabled = !!st.bloom;
    this.env.sun.castShadow = !!st.shadows && this.r.q.shadows;
    this.env.fogMul = st.fogMul;
    this.rig.baseFov = st.fov; this.rig.sens = st.sens; this.rig.invert = !!st.invertY;
    this.audio.setVolume(st.volume);
    const maxPr = Math.min(devicePixelRatio, this.r.q.pixelRatio);
    if (st.resScale !== 'auto') { this.r.gl.setPixelRatio(maxPr * st.resScale); this.r.resize(); }
  }
  // Letak kereta garaj (tanpa naik) di satu titik - untuk misi cerita
  summonCarAt(x, z, color = null) {
    const ch = this.account.choice, id = `story-${++this.carSeq}`;
    const car = { id, x, z, yaw: 0, color: color || ch.color, slot: this.inst.alloc(ch.color), finish: ch.finish, tune: CARS[ch.car]?.tune };
    this.parked.set(id, car); this._placeParked(car);
  }

  // ================= DERBY =================
  hostStartDerby() {
    if ((this.session && this.session.role !== 'host') || this.mode) return;
    const order = this.session ? [...this.session.players.keys()] : ['solo'], delay = 5000;
    this.session?.hostBroadcast({ t: 'derbyStart', delay, order });
    this.beginDerby(delay, order);
  }
  beginDerby(delay, order) {
    this._prepMode(); this.mode = 'derby';
    const solo = !this.session;
    this.derby.start(performance.now() + delay, order, solo);
    const n = solo ? 4 : order.length, i = Math.max(0, order.indexOf(this.session?.id || 'solo'));
    const sp = this.derby.spawnPos(i, n);
    const v = this.giveCar(sp.x, sp.z, sp.yaw); v.health = 100; this.rig.yaw = sp.yaw;
    this.derbyOutMe = false; this.derbyAlive = new Set(order); this.derbyOuts = [];
    this.hud.toast('DERBY! Rempuh lawan, kereta terakhir menang', 3500);
  }
  _damage(amount) {
    const v = this.player.vehicle; if (!v || this.derbyOutMe || this.mode !== 'derby') return;
    v.health = Math.max(0, v.health - amount);
    if (v.health <= 0) {
      this.derbyOutMe = true; this.hud.toast('KERETA AWAK ROSAK!', 3000); this.audio.crash(20);
      if (this.session) { if (this.session.role === 'host') this._hostDerbyOut('host'); else this.session.send({ t: 'derbyOut' }); }
      else this._soloDerbyCheck();
    }
  }
  _soloDerbyCheck() {
    const d = this.derby;
    for (const b of d.bots) if (!b.dead && b.v.health <= 0) { b.dead = true; d.out.push({ name: b.name }); this.hud.toast(`${b.name} tersingkir!`); }
    if (this.derbyOutMe && !d.out.find((o) => o.id === 'solo')) d.out.push({ name: this.save.name, id: 'solo' });
    const alive = d.bots.filter((b) => !b.dead).map((b) => ({ name: b.name }));
    if (!this.derbyOutMe) alive.unshift({ name: this.save.name, id: 'solo' });
    if (this.derbyOutMe || alive.length <= 1) this.showDerbyResults([...alive, ...d.out.slice().reverse()]);
  }
  _hostDerbyOut(id) {
    if ((this.session && this.session.role !== 'host') || this.mode !== 'derby' || !this.derbyAlive?.has(id)) return;
    this.derbyAlive.delete(id); this.derbyOuts.push(id);
    if (this.derbyAlive.size <= 1) {
      const name = (k) => this.session.players.get(k)?.name || '?';
      const results = [...this.derbyAlive, ...this.derbyOuts.slice().reverse()].map((k) => ({ id: k, name: name(k) }));
      this.session.hostBroadcast({ t: 'derbyEnd', results });
      this.showDerbyResults(results);
    }
  }
  showDerbyResults(results) {
    if (this.mode !== 'derby') return;
    const myId = this.session?.id || 'solo', pos = results.findIndex((r) => r.id === myId);
    let html = results.map((r, i) => `${i + 1}. ${String(r.name).replace(/[<>]/g, '')}${r.id === myId ? ' ⭐' : ''}`).join('<br>');
    if (pos === 0) { this.addMoney(800); this.save.stats.derby = (this.save.stats.derby || 0) + 1; this.account.stat('derby'); html += '<br><br>Juara Derby! Hadiah <b style="color:#7dff8a">RM 800</b>'; }
    else if (pos === 1) { this.addMoney(300); html += '<br><br>Tempat kedua: <b style="color:#7dff8a">RM 300</b>'; }
    this.overlay('KEPUTUSAN DERBY', html, () => this._leaveArena());
    this._endModeCleanup(false);
    if (this.story.active) this.story.onDerbyResult(pos);
  }
  _leaveArena() { // keluar dari arena ke jalan lingkaran utara
    const v = this.player.vehicle;
    if (v) { v.x = 6; v.z = CITY.HALF - 3; v.yaw = Math.PI; v.vx = v.vz = 0; v.health = 100; }
    else { this.player.x = 9; this.player.z = CITY.HALF - 3; }
  }

  // ================= POLIS vs PENJAHAT =================
  hostStartCnr() {
    if (!this.session || this.session.role !== 'host' || this.mode || this.session.players.size < 2) return;
    const ids = [...this.session.players.keys()].sort(() => Math.random() - 0.5);
    const nRob = Math.max(1, Math.round(ids.length / 3));
    const roles = {}; ids.forEach((id, i) => { roles[id] = i < nRob ? 'rob' : 'cop'; });
    const nodes = this.city.nodes, rnd = (a) => a[Math.floor(Math.random() * a.length)];
    const robN = rnd(nodes.filter((n) => n.nb.length === 4));
    const copN = rnd(nodes.filter((n) => { const d = Math.abs(n.x - robN.x) + Math.abs(n.z - robN.z); return d > 200 && d < 320; })) || nodes[0];
    const esc = nodes.slice().sort((a, b) => (Math.hypot(b.x - copN.x, b.z - copN.z) + Math.hypot(b.x - robN.x, b.z - robN.z) * 0.6) - (Math.hypot(a.x - copN.x, a.z - copN.z) + Math.hypot(a.x - robN.x, a.z - robN.z) * 0.6))[0];
    const m = { t: 'cnrStart', roles, rob: { x: robN.x, z: robN.z }, cop: { x: copN.x, z: copN.z }, esc: { x: esc.x, z: esc.z }, delay: 6000, dur: 180 };
    this.session.hostBroadcast(m);
    this.beginCnr(m);
  }
  beginCnr(m) {
    this._prepMode(); this.mode = 'cnr';
    const myId = this.session.id; this.cnr = { roles: m.roles, esc: m.esc, startAt: performance.now() + m.delay, endAt: performance.now() + m.delay + m.dur * 1000, status: {}, done: false };
    for (const [id, r] of Object.entries(m.roles)) if (r === 'rob') this.cnr.status[id] = 'free';
    this.cnr.role = m.roles[myId] || 'cop';
    const base = this.cnr.role === 'rob' ? m.rob : m.cop;
    const sameRole = Object.keys(m.roles).filter((k) => m.roles[k] === this.cnr.role), k = Math.max(0, sameRole.indexOf(myId));
    const yaw = Math.atan2(this.cnr.role === 'rob' ? m.esc.x - base.x : m.rob.x - base.x, this.cnr.role === 'rob' ? m.esc.z - base.z : m.rob.z - base.z);
    const v = this.giveCar(base.x + (k % 2) * 4 - 2, base.z + Math.floor(k / 2) * 6 - 3, yaw); this.rig.yaw = yaw;
    if (this.cnr.role === 'cop') { v.model.paintMat.color.set('#f4f4f4'); this.myBar = makeLightBar(); v.model.group.children[0].add(this.myBar); v.police = true; }
    if (this.cnr.role === 'rob') { // tiang cahaya hijau di titik lari
      this.escBeam = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 120, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.escBeam.position.set(m.esc.x, 60, m.esc.z); this.r.scene.add(this.escBeam);
    }
    this.hud.toast(this.cnr.role === 'rob' ? 'AWAK PENJAHAT! Lari ke tiang cahaya hijau (titik kuning di peta)' : 'AWAK POLIS! Tangkap penjahat (titik merah)', 5000);
  }
  _cnrCaught(id) {
    if (!this.cnr || this.cnr.status[id] !== 'free') return;
    this.cnr.status[id] = 'caught';
    const name = this.session.players.get(id)?.name || '?';
    this.hud.toast(`🚓 ${name} ditangkap!`); this.audio.beep(330, 0.3);
    if (id === this.session.id) this.hud.big('TERTANGKAP!');
  }
  _hostCnrEscaped(id) {
    if (this.session?.role !== 'host' || !this.cnr || this.cnr.status[id] !== 'free') return;
    this.cnr.status[id] = 'escaped'; this._hostCnrEnd('rob');
  }
  _hostCnrTick() { // host semak tangkapan & tamat masa
    const c = this.cnr; if (!c || c.done || performance.now() < c.startAt) return;
    const pos = (id) => id === this.session.id ? this.player.pos : this.remotes.get(id);
    for (const [rid, st] of Object.entries(c.status)) {
      if (st !== 'free') continue; const rp = pos(rid); if (!rp) continue;
      for (const [cid, role] of Object.entries(c.roles)) {
        if (role !== 'cop') continue; const cp = pos(cid); if (!cp) continue;
        if (Math.hypot(cp.x - rp.x, cp.z - rp.z) < 5.5) { this.session.hostBroadcast({ t: 'cnrCaught', target: rid }); this._cnrCaught(rid); break; }
      }
    }
    const free = Object.values(c.status).filter((s) => s === 'free').length;
    if (free === 0 || performance.now() > c.endAt) this._hostCnrEnd('cop');
  }
  _hostCnrEnd(winner) {
    if (this.cnr.done) return; this.cnr.done = true;
    const m = { t: 'cnrEnd', winner, roles: this.cnr.roles, status: this.cnr.status };
    this.session.hostBroadcast(m); this.showCnrResults(m);
  }
  _modeDrop(id) {
    if (this.derbyAlive?.has(id)) this._hostDerbyOut(id);
    if (this.cnr && this.cnr.status[id] === 'free') { this.cnr.status[id] = 'caught'; }
  }
  showCnrResults(m) {
    if (this.mode !== 'cnr') return;
    const myId = this.session.id, myRole = m.roles[myId], won = myRole === m.winner;
    const name = (k) => String(this.session.players.get(k)?.name || '?').replace(/[<>]/g, '');
    let html = `<b>${m.winner === 'rob' ? '🏃 PENJAHAT MENANG!' : '🚓 POLIS MENANG!'}</b><br><br>`;
    html += Object.entries(m.roles).map(([k, r]) => `${r === 'rob' ? '🏃' : '🚓'} ${name(k)} — ${r === 'rob' ? ({ free: 'tak tertangkap', caught: 'tertangkap', escaped: 'berjaya lari' }[m.status[k]] || '') : 'polis'}${k === myId ? ' ⭐' : ''}`).join('<br>');
    if (won) { this.addMoney(800); this.account.stat('cnr'); this.save.stats.cnr = (this.save.stats.cnr || 0) + 1; html += '<br><br>Pasukan awak menang! <b style="color:#7dff8a">RM 800</b>'; }
    this.overlay('POLIS vs PENJAHAT', html);
    this._endModeCleanup(false);
  }
  _endModeCleanup(resetRace = true) {
    if (resetRace) this.race.reset();
    this.derby.reset(); this.cnr = null; this.mode = null; this.derbyAlive = null;
    if (this.escBeam) { this.escBeam.removeFromParent(); this.escBeam.geometry.dispose(); this.escBeam.material.dispose(); this.escBeam = null; }
    if (this.myBar) { this.myBar.removeFromParent(); this.myBar = null; }
    if (this.player?.vehicle) this.player.vehicle.police = false;
    this.hud.race(null); this.hud.big(null); $('health').classList.add('hidden');
  }

  // ================= TERTANGKAP (oleh polis AI) =================
  busted() {
    this.save.stats.busted = (this.save.stats.busted || 0) + 1;
    const fine = Math.min(this.save.money, Math.max(100, Math.floor(this.save.money * 0.1)));
    this.addMoney(-fine); this.wanted.clear(); this.audio.siren(false);
    if (this.player.vehicle) this.exitCar();
    const sp = this.city.spawn; this.player.x = sp.x; this.player.z = sp.z; this.player.y = this.city.heightAt(sp.x, sp.z);
    if (this.story.onBusted()) return; // misi cerita gagal (story papar skrin sendiri)
    this.overlay('TERTANGKAP!', `Polis menangkap awak.<br>Denda: <b style="color:#ff6b6b">RM ${fine}</b><br><br>Awak dihantar ke balai polis.`, null, true);
  }

  get freeish() { return !this.mode || this.mode === 'story'; }

  addMoney(v) { this.account.money(v); this._dirtySave = true; }

  // ================= GELUNG UTAMA =================
  frame() {
    this.clock.update(); const dt = Math.min(0.05, this.clock.getDelta());
    this._fpsAcc += dt; this._fpsN++; if (this._fpsAcc > 0.5) { this.fps = Math.round(this._fpsN / this._fpsAcc); this._fpsAcc = 0; this._fpsN = 0; this._adapt(); }
    const playing = this.state === S.PLAYING || this.state === S.PAUSED || this.state === S.RESULTS;
    const focus = playing && this.player ? this.player.pos : { x: 0, y: 0, z: 0 };
    this.env.update(dt, new THREE.Vector3(Math.round(focus.x), 0, Math.round(focus.z)));
    this.city.setNight(this.env.night); this.city.setSun(this.env._sunDir); this.city.update(dt);
    this.lights.update();
    this.factory.tailMat.emissiveIntensity = this.env.night > 0.5 ? 1.2 : 0.15;
    this.factory.headMat.emissiveIntensity = this.env.night > 0.5 ? 3 : 0;

    if (playing && this.player) this.updatePlaying(dt);
    else this.updateMenu(dt);
    this.smoke.update(dt);
    this.account.update(dt);
    this.inst.flush();
    this.r.render();
    this.input.endFrame();
  }

  // Resolusi adaptif: jika FPS < 45 berterusan, kurangkan resolusi render sedikit demi sedikit
  _adapt() {
    if (document.visibilityState !== 'visible' || this.state !== S.PLAYING || this.save.settings.resScale !== 'auto') return;
    const gl = this.r.gl, maxPr = Math.min(devicePixelRatio, this.r.q.pixelRatio);
    this._lowN = this.fps < 45 ? (this._lowN || 0) + 1 : 0; this._highN = this.fps > 58 ? (this._highN || 0) + 1 : 0;
    let pr = gl.getPixelRatio();
    if (this._lowN >= 4 && pr > 0.6) pr = Math.max(0.6, pr - 0.1);
    else if (this._highN >= 10 && pr < maxPr) pr = Math.min(maxPr, pr + 0.05);
    else return;
    this._lowN = this._highN = 0; gl.setPixelRatio(pr); this.r.resize();
  }

  updateMenu(dt) {
    this.traffic.update(dt, []);
    this.peds.update(dt, [], this.r.camera.position);
    const t = performance.now() / 1000 * 0.04;
    this.r.camera.position.set(Math.sin(t) * 190, 75, Math.cos(t) * 190);
    this.r.camera.lookAt(0, 20, 0);
  }

  updatePlaying(dt) {
    const p = this.player, input = this.input, active = this.state === S.PLAYING && !this.chatting && !this._overlayOpen();
    const I = active ? input : NO_INPUT;
    this.kCool -= dt;
    if (active) {
      if (input.hit('KeyT') && this.session) this.openChat();
      if (input.hit('Escape')) this.setState(S.PAUSED);
    }
    this.showPlayers = active && input.down('Tab');
    const myId = this.session?.id || 'solo';
    this.hud.players([...(this.session ? this.session.players.values() : [{ id: 'solo', name: this.save.name }])].map((x) => ({ ...x, self: x.id === myId, w: x.id === myId ? this.wanted.stars : this.remotes.get(x.id)?.wanted })), this.showPlayers && !!this.session);

    const frozen = (this.mode === 'race' && this.race.state === 'countdown') || (this.mode === 'derby' && this.derby.state === 'countdown') || (this.mode === 'cnr' && this.cnr && performance.now() < this.cnr.startAt);
    const disabled = (this.mode === 'derby' && this.derbyOutMe) || (this.mode === 'cnr' && this.cnr?.status[myId] === 'caught') || this.vitals.dead;
    let prompt = null;

    if (this.ride) { // ---- menumpang kereta kawan ----
      const r = this.remotes.get(this.ride);
      if (!r || !r.car) this.stopRide();
      else { p.x = r.x; p.z = r.z; p.y = r.y; p.yaw = r.yaw; prompt = 'Menumpang · F untuk turun'; if (I.hit('KeyF') || I.hit('KeyG')) this.stopRide(); }
    } else if (p.vehicle) { // ---- memandu ----
      const v = p.vehicle;
      const c = !frozen && !disabled ? { throttle: I.down('KeyW') || I.down('ArrowUp') ? 1 : 0, brake: I.down('KeyS') || I.down('ArrowDown') ? 1 : 0, steer: I.axis('KeyD', 'KeyA') + I.axis('ArrowRight', 'ArrowLeft'), handbrake: I.down('Space') } : { throttle: 0, brake: 1, steer: 0, handbrake: true };
      if (frozen) { v.vx = v.vz = 0; }
      const imp = v.update(dt, c, this.city); this._crash(imp);
      if (this.mode === 'derby' && this.derby.state === 'running' && imp > 4) this._damage(imp * 0.7);
      if (I.hit('KeyL')) v.lightsOn = !v.lightsOn;
      if (I.hit('KeyH')) { this.audio.horn(); for (const pd of this.peds.list) if (Math.hypot(pd.x - v.x, pd.z - v.z) < 15) { pd.flee = 2; const d = Math.hypot(pd.x - v.x, pd.z - v.z) || 1; pd.fx = (pd.x - v.x) / d; pd.fz = (pd.z - v.z) / d; } }
      if (I.hit('KeyR')) { v.vx = v.vz = 0; v.y += 0.5; this.hud.toast('Kereta dipulihkan'); }
      if (I.hit('KeyF')) { if (!this.freeish) this.hud.toast('Tak boleh keluar semasa mod berjalan'); else if (v.speed < 4) this.exitCar(); else this.hud.toast('Perlahankan dulu untuk keluar'); }
      this.audio.engine(true, Math.min(1, Math.abs(v.vF) / 45 + (c.throttle ? 0.1 : 0)));
    } else { // ---- berjalan kaki ----
      p.updateFoot(dt, frozen ? NO_INPUT : I, this.rig.yaw, this.city);
      if (this.rig.aiming) p.yaw = this.rig.yaw; // bidik: badan ikut arah kamera
      const near = this.nearestCar(3.6), rc = this.session ? this.nearestRemoteCar() : null;
      if (rc) prompt = `G untuk tumpang kereta ${rc.info.name}` + (near ? ' · F naik kereta' : '');
      else if (near) prompt = 'Tekan F untuk naik kereta';
      if (near && I.hit('KeyF')) this.enterCar(near);
      else if (rc && I.hit('KeyG')) this.startRide(rc);
      if (I.hit('KeyK')) { if (!this.freeish) this.hud.toast('Tak boleh semasa mod berjalan'); else this.summonCar(); }
    }
    this.combat.update(dt, frozen || disabled ? NO_INPUT : I);
    this._dynamicCollisions();
    p.vehicle?.sync(this.env.night);
    if (this.myBar) flashLightBar(this.myBar, performance.now() / 1000);
    p.syncModel(dt);
    if (this.ride) p.char.root.visible = false;
    this.hud.prompt(prompt);
    this.story.update(dt);
    this.combat.updateEnemies(dt);
    this.vitals.update(dt);

    // ---- dunia hidup ----
    const pos = p.pos, myV = p.vehicle;
    const obstacles = [pos]; for (const r of this.remotes.values()) obstacles.push(r); for (const pv of this.wanted.cars) obstacles.push(pv);
    this.traffic.update(dt, obstacles);
    const threats = []; if (myV) threats.push({ x: myV.x, z: myV.z, vx: myV.vx, vz: myV.vz, speed: myV.speed, me: true });
    for (const r of this.remotes.values()) if (r.car) threats.push(r);
    for (const pv of this.wanted.cars) threats.push(pv);
    for (const c of this.traffic.cars) threats.push({ x: c.x, z: c.z, vx: Math.sin(c.yaw) * c.speed, vz: Math.cos(c.yaw) * c.speed, speed: c.speed * 0.3 });
    this.peds.update(dt, threats, this.r.camera.position);
    this.pickups.update(dt, pos, !!myV, (val, kind) => {
      if (kind === 'hp') { if (this.vitals.hp >= 100) return false; this.vitals.heal(val); this.hud.toast('+ Nyawa'); this.audio.beep(880, 0.08); return; }
      if (kind === 'ar') { if (this.vitals.armor >= 100) return false; this.vitals.addArmor(val); this.hud.toast('+ Perisai badan'); this.audio.beep(700, 0.08); return; }
      this.addMoney(val); this.save.stats.cash += val; this.hud.toast(`+RM ${val}`); this.audio.cash();
    });
    for (const r of this.remotes.values()) r.update(dt, this.env.night);

    // ---- polis & dikehendaki (hanya bila tiada mod) ----
    if (this.freeish && !this.ride) { if (this.wanted.update(dt, p, this.env.night, this.audio) === 'busted') this.busted(); }
    const st = Math.ceil(this.wanted.stars);
    $('stars').textContent = st > 0 ? '★'.repeat(st) + '☆'.repeat(5 - st) : '';
    $('stars').classList.toggle('flash', this.wanted.evading);

    // ---- mod ----
    this._updateRace();
    this._updateDerby(dt);
    this._updateCnr();

    // ---- asap kereta rosak ----
    const smokeFor = (x, y, z, hp) => { if (hp < 55 && Math.random() < (hp < 25 ? 0.6 : 0.3)) this.smoke.emit(x, y + 1.0, z, hp < 25); };
    if (myV) smokeFor(myV.x, myV.y, myV.z, myV.health);
    for (const b of this.derby.bots) smokeFor(b.v.x, b.v.y, b.v.z, Math.max(0, b.v.health));
    for (const r of this.remotes.values()) if (r.car) smokeFor(r.x, r.y, r.z, r.hp ?? 100);

    // ---- kamera ----
    const camFocus = this.ride && this.remotes.get(this.ride) ? this.remotes.get(this.ride) : pos;
    const inCar = !!myV || !!this.ride, carYaw = myV ? myV.yaw : (this.ride ? this.remotes.get(this.ride)?.yaw || 0 : 0), spd = myV ? myV.speed : (this.ride ? this.remotes.get(this.ride)?.speed || 0 : 0);
    this.rig.update(dt, active ? input : NO_INPUT, camFocus, inCar, carYaw, spd, this.city.col);
    if (this._shake > 0) { this._shake -= dt; const k = this._shake * 0.25; this.r.camera.position.x += (Math.random() - 0.5) * k; this.r.camera.position.y += (Math.random() - 0.5) * k; }

    // ---- HUD ----
    this.hud.money(this.save.money);
    this.hud.clock(this.env.clockText + (Q.has('debug') || this.save.settings.showFps ? ` · ${this.fps} FPS` : ''));
    this.hud.speed(myV ? Math.abs(myV.vF) * 3.6 : null);
    const wt = myV || this.ride ? '' : this.combat.hudText(); if (wt !== this._wt) { this._wt = wt; $('weapon').textContent = wt; }
    $('crosshair').classList.toggle('aim', this.rig.aiming);
    $('health').classList.toggle('hidden', this.mode !== 'derby' || !myV);
    if (this.mode === 'derby' && myV) $('healthFill').style.width = Math.max(0, myV.health) + '%';
    const players = [{ x: pos.x, z: pos.z, self: true, yaw: p.heading - this.rig.yaw }];
    for (const r of this.remotes.values()) {
      let color = '#ffd24a';
      if (this.cnr) { const role = this.cnr.roles[r.info.id]; color = role === 'cop' ? '#3d7bff' : '#ff3d3d'; if (this.cnr.role === 'rob' && role === 'rob') color = '#ffd24a'; }
      players.push({ x: r.x, z: r.z, color });
    }
    for (const pv of this.wanted.cars) players.push({ x: pv.x, z: pv.z, color: '#3d7bff' });
    for (const b of this.derby.bots) if (!b.dead) players.push({ x: b.v.x, z: b.v.z, color: '#ff8c3d' });
    let target = null;
    if (this.mode === 'race') target = this.race.next;
    else if (this.mode === 'cnr' && this.cnr?.role === 'rob') target = this.cnr.esc;
    else if (this.story.active && this.story.target) target = this.story.target;
    else if (this.story.markers.length) target = this.story.markers[0];
    this.minimap.draw(pos, this.rig.yaw, players, target);

    // ---- hantar keadaan ke rangkaian ----
    if (this.session) {
      this.sendAcc += dt;
      if (this.sendAcc >= 1 / NET.SEND_HZ) {
        this.sendAcc = 0;
        const m = { t: 's', p: [+pos.x.toFixed(2), +pos.y.toFixed(2), +pos.z.toFixed(2)], r: +p.heading.toFixed(3), a: p.anim };
        if (myV) m.c = { id: myV.id, col: myV.color, f: myV.finish, w: +myV.wheelSpin.toFixed(2), st: +myV.steer.toFixed(2), br: myV.braking ? 1 : 0, pb: myV.police ? 1 : 0 };
        if (myV && this.mode === 'derby') m.hp = Math.round(myV.health);
        if (this.wanted.stars > 0) m.w = Math.ceil(this.wanted.stars);
        if (this.ride) m.rd = this.ride;
        if (!myV && this.combat.cur !== 'fist') { m.wp = this.combat.cur; if (p.char.aiming) m.am = 1; }
        if (this.save.settings.pvp === false) m.ps = 1;
        if (this.vitals.hp < 100) m.ph = Math.round(this.vitals.hp);
        this.session.send(m);
      }
    }
    this.saveAcc += dt;
    if (this._dirtySave && this.saveAcc > 3) { this.saveAcc = 0; this._dirtySave = false; writeSave(this.save); }
  }

  _updateRace() {
    if (this.mode !== 'race') return;
    const pos = this.player.pos, ev = this.race.update(0, pos);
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
      const ahead = Object.values(this.raceProg || {}).filter((cp) => cp > done).length, el = this.race.elapsed;
      this.hud.race(`<b>LUMBA</b><br>Checkpoint: ${done}/${total}<br>Masa: ${Math.floor(el / 60)}:${(el % 60).toFixed(1).padStart(4, '0')}${this.session ? `<br>Kedudukan: ${ahead + 1}/${this.raceOrder?.length || 1}` : ''}`);
    }
    if (this.raceFirstAt && performance.now() - this.raceFirstAt > 45000) this._hostEndRace();
  }
  _updateDerby(dt) {
    if (this.mode !== 'derby') { if (this.derby.bots.length) this.derby.updateBots(dt, null, this.env.night); return; }
    const d = this.derby;
    if (d.state === 'countdown') {
      const n = d.countdown; this.hud.big(n > 0 ? String(n) : 'GO!');
      if (n !== this._lastCd) { this._lastCd = n; this.audio.beep(n > 0 ? 440 : 880, 0.2); }
      if (n <= 0) { d.state = 'running'; setTimeout(() => { if (this.mode === 'derby') this.hud.big(null); }, 800); }
    }
    d.updateBots(dt, this.player.vehicle, this.env.night);
    if (!this.session && d.state === 'running') this._soloDerbyCheck();
    if (d.state === 'running') {
      const alive = this.session ? (this.derbyAlive?.size ?? 0) : d.bots.filter((b) => !b.dead).length + (this.derbyOutMe ? 0 : 1);
      this.hud.race(`<b>DERBY</b><br>Masih hidup: ${alive}${this.derbyOutMe ? '<br>Awak tersingkir' : ''}`);
    }
  }
  _updateCnr() {
    if (this.mode !== 'cnr' || !this.cnr) return;
    const c = this.cnr, now = performance.now(), myId = this.session.id;
    if (now < c.startAt) { const n = Math.ceil((c.startAt - now) / 1000); this.hud.big(String(n)); if (n !== this._lastCd) { this._lastCd = n; this.audio.beep(440, 0.2); } }
    else if (!c.go) { c.go = true; this.hud.big('GO!'); this.audio.beep(880, 0.35); setTimeout(() => { if (this.mode === 'cnr' && this.cnr?.status[myId] !== 'caught') this.hud.big(null); }, 900); }
    const left = Math.max(0, (c.endAt - now) / 1000), free = Object.values(c.status).filter((s) => s === 'free').length;
    this.hud.race(`<b>${c.role === 'rob' ? '🏃 PENJAHAT' : '🚓 POLIS'}</b><br>Masa: ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}<br>Penjahat bebas: ${free}${c.role === 'rob' ? '<br>Lari ke tiang cahaya hijau!' : ''}`);
    if (c.role === 'rob' && c.status[myId] === 'free' && now > c.startAt) {
      const p = this.player.pos;
      if (Math.hypot(p.x - c.esc.x, p.z - c.esc.z) < 10) {
        if (this.session.role === 'host') this._hostCnrEscaped(myId); else if (!c.sentEsc) { c.sentEsc = true; this.session.send({ t: 'cnrEscaped' }); }
      }
    }
    if (this.session.role === 'host') this._hostCnrTick();
  }
}

// Pasang sebagai app (PWA): ikon desktop + tetingkap sendiri
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
let installEvt = null;
const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
if (standalone) $('btnInstall').classList.add('hidden'); // sudah dibuka sebagai app
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { $('btnInstall').classList.add('hidden'); $('installHelp').classList.remove('hidden'); $('installHelp').textContent = 'Berjaya dipasang! Buka "Kota Liar" dari desktop / menu Start.'; });
$('btnInstall').onclick = async () => {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; return; }
  // pelayar tak beri tetingkap pasang automatik: tunjuk cara manual
  const ios = /iPad|iPhone|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const h = $('installHelp'); h.classList.remove('hidden');
  h.innerHTML = ios ? 'iPad (Safari): tekan butang <b>Kongsi ⬆</b> → <b>Tambah ke Skrin Utama</b>.'
    : 'Chrome/Edge: tekan ikon <b>pasang ⊕</b> di hujung kanan bar alamat, atau menu <b>⋮</b> → <b>Simpan dan kongsi / Apps</b> → <b>Pasang Kota Liar</b>.';
};

const game = new Game();
window.__game = game; // untuk ujian / debug
game.boot().catch((e) => { console.error(e); $('bootText').textContent = 'Ralat: ' + e.message; });
