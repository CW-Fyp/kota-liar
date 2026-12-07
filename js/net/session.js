// Sesi multiplayer topologi bintang: host = pusat. Klien hantar kepada host,
// host semak & sebar kepada yang lain (id pengirim ditetapkan oleh host, bukan klien).
import { PeerHost, PeerClient, LocalHost, LocalClient } from './transport.js';

const ALLOWED = new Set(['s', 'chat', 'carTake', 'carDrop', 'raceFinish', 'raceProg', 'hit', 'derbyOut', 'cnrEscaped', 'fx']);

export class Session {
  constructor({ role, code, local, profile }) {
    this.role = role; this.code = code; this.local = local; this.profile = profile;
    this.id = role === 'host' ? 'host' : null;
    this.players = new Map(); // id -> {id,name,model,color}
    this.handlers = {};
    this.world = { cars: {} };  // keadaan kereta yang dikongsi (dipegang host)
  }
  on(t, fn) { (this.handlers[t] ||= []).push(fn); return this; }
  emit(t, m) { for (const fn of this.handlers[t] || []) fn(m); }
  clean(str, n) { return String(str || '').replace(/[<>]/g, '').slice(0, n); }

  async start() {
    const me = { id: this.id, name: this.profile.name, model: this.profile.model, color: this.profile.color };
    if (this.role === 'host') {
      this.tr = this.local ? new LocalHost(this.code) : new PeerHost(this.code);
      this.tr.onJoin = () => {};
      this.tr.onLeave = (id) => { if (this.players.delete(id)) { this.tr.broadcast({ t: 'leave', id }); this.emit('leave', { id }); } };
      this.tr.onMessage = (from, m) => this._hostReceive(from, m);
      await this.tr.start();
      this.players.set('host', me);
    } else {
      this.tr = this.local ? new LocalClient(this.code) : new PeerClient(this.code);
      this.tr.onMessage = (m) => this._clientReceive(m);
      this.tr.onClose = () => this.emit('closed', {});
      await this.tr.start();
      const welcome = new Promise((res, rej) => { this._welcome = res; setTimeout(() => rej(new Error('Host tidak menjawab')), 8000); });
      this.tr.send({ t: 'hello', name: me.name, model: me.model, color: me.color });
      await welcome;
    }
  }

  _hostReceive(from, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      const p = { id: from, name: this.clean(m.name, 14) || 'Pemain', model: ['lelaki', 'perempuan', 'soldier'].includes(m.model) ? m.model : 'lelaki', color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#888888' };
      this.players.set(from, p);
      this.tr.sendTo(from, { t: 'welcome', id: from, players: [...this.players.values()], world: this.world, race: this.raceInfo || null });
      this.tr.broadcast({ t: 'join', p }, from);
      this.emit('join', { p });
      return;
    }
    if (!this.players.has(from) || !ALLOWED.has(m.t)) return; // tolak mesej tak dikenali
    m.id = from;
    if (m.t === 'chat') m.text = this.clean(m.text, 120);
    this._track(m);
    if (!['raceFinish', 'derbyOut', 'cnrEscaped'].includes(m.t)) this.tr.broadcast(m, from);
    this.emit(m.t, m);
  }
  _clientReceive(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'welcome') {
      this.id = m.id; for (const p of m.players) this.players.set(p.id, p);
      this.world = m.world || { cars: {} };
      this._welcome?.(); this.emit('welcome', m); return;
    }
    if (m.t === 'full') { this.emit('closed', { reason: 'Bilik penuh' }); return; }
    if (m.t === 'join') this.players.set(m.p.id, m.p);
    if (m.t === 'leave') this.players.delete(m.id);
    this._track(m);
    this.emit(m.t, m);
  }
  // Host jejak kereta yang diambil/ditinggal supaya pemain baru dapat keadaan terkini
  _track(m) {
    if (m.t === 'carTake') this.world.cars[m.car] = { ...(this.world.cars[m.car] || {}), taken: m.id };
    if (m.t === 'carDrop' && m.car) this.world.cars[m.car.id] = { ...m.car, taken: null };
  }

  send(m) {
    m.id = this.id;
    if (this.role === 'host') { this._track(m); this.tr.broadcast(m); }
    else this.tr.send(m);
  }
  hostBroadcast(m) { if (this.role === 'host') this.tr.broadcast(m); }
  close() { try { this.tr?.close(); } catch { /* abaikan */ } }
}
