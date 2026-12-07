// Lapisan pengangkutan rangkaian. Dua jenis dengan API sama:
//  - Peer*  : WebRTC P2P melalui PeerJS (pelayan isyarat awam PERCUMA, tiada server sendiri)
//  - Local* : BroadcastChannel (beberapa tab dalam PC sama) - untuk ujian & debug
import { NET } from '../config.js';

let peerLibPromise = null;
function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!peerLibPromise) peerLibPromise = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = NET.PEERJS_URL; s.async = true;
    s.onload = () => res(window.Peer); s.onerror = () => { peerLibPromise = null; rej(new Error('Gagal muat PeerJS (semak internet)')); };
    document.head.appendChild(s);
  });
  return peerLibPromise;
}
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

// ---------------- PeerJS ----------------
export class PeerHost {
  constructor(code) { this.code = code; this.conns = new Map(); this.seq = 0; this.onMessage = () => {}; this.onJoin = () => {}; this.onLeave = () => {}; }
  async start() {
    const Peer = await loadPeerJS();
    this.peer = new Peer(NET.PEER_PREFIX + this.code);
    await withTimeout(new Promise((res, rej) => { this.peer.on('open', res); this.peer.on('error', rej); }), 12000, 'Pelayan isyarat tidak menjawab');
    this.peer.on('connection', (conn) => {
      if (this.conns.size >= NET.MAX_PLAYERS - 1) { conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); }); return; }
      const id = 'p' + (++this.seq);
      conn.on('open', () => { this.conns.set(id, conn); this.onJoin(id); });
      conn.on('data', (d) => this.onMessage(id, d));
      const bye = () => { if (this.conns.delete(id)) this.onLeave(id); };
      conn.on('close', bye); conn.on('error', bye);
    });
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* abaikan */ } });
  }
  sendTo(id, msg) { const c = this.conns.get(id); if (c?.open) c.send(msg); }
  broadcast(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open) c.send(msg); }
  close() { for (const c of this.conns.values()) c.close(); this.conns.clear(); this.peer?.destroy(); }
}

export class PeerClient {
  constructor(code) { this.code = code; this.onMessage = () => {}; this.onClose = () => {}; }
  async start() {
    const Peer = await loadPeerJS();
    this.peer = new Peer();
    await withTimeout(new Promise((res, rej) => { this.peer.on('open', res); this.peer.on('error', rej); }), 12000, 'Pelayan isyarat tidak menjawab');
    this.conn = this.peer.connect(NET.PEER_PREFIX + this.code, { reliable: true });
    await withTimeout(new Promise((res, rej) => {
      this.conn.on('open', res);
      this.peer.on('error', (e) => rej(new Error(e.type === 'peer-unavailable' ? 'Bilik tidak dijumpai' : e.message)));
    }), 12000, 'Tidak dapat sambung ke host');
    this.conn.on('data', (d) => this.onMessage(d));
    this.conn.on('close', () => this.onClose());
  }
  send(msg) { if (this.conn?.open) this.conn.send(msg); }
  close() { this.conn?.close(); this.peer?.destroy(); }
}

// ---------------- Tempatan (BroadcastChannel) ----------------
export class LocalHost {
  constructor(code) { this.code = code; this.seen = new Map(); this.seq = 0; this.onMessage = () => {}; this.onJoin = () => {}; this.onLeave = () => {}; }
  async start() {
    this.ch = new BroadcastChannel('kotaliar-' + this.code);
    this.ch.onmessage = ({ data }) => {
      if (data.to !== 'host') return;
      if (data.k === 'join') { const id = 'p' + (++this.seq); this.seen.set(id, { nonce: data.nonce, last: performance.now() }); this.ch.postMessage({ to: data.nonce, k: 'id', id }); this.onJoin(id); return; }
      const s = this.seen.get(data.from); if (!s) return; s.last = performance.now();
      if (data.k === 'leave') { this.seen.delete(data.from); this.onLeave(data.from); return; }
      this.onMessage(data.from, data.m);
    };
    this.ch.postMessage({ to: 'all', k: 'hostup' });
    this.timer = setInterval(() => { // putus jika senyap 15s
      const now = performance.now();
      for (const [id, s] of this.seen) if (now - s.last > 15000) { this.seen.delete(id); this.onLeave(id); }
    }, 1000);
  }
  sendTo(id, m) { this.ch.postMessage({ to: id, m }); }
  broadcast(m, except) { for (const id of this.seen.keys()) if (id !== except) this.sendTo(id, m); }
  close() { clearInterval(this.timer); this.ch?.close(); }
}

export class LocalClient {
  constructor(code) { this.code = code; this.onMessage = () => {}; this.onClose = () => {}; }
  async start() {
    this.ch = new BroadcastChannel('kotaliar-' + this.code);
    const nonce = 'n' + Math.random().toString(36).slice(2);
    await withTimeout(new Promise((res) => {
      this.ch.onmessage = ({ data }) => { if (data.to === nonce && data.k === 'id') { this.id = data.id; res(); } };
      this.ch.postMessage({ to: 'host', k: 'join', nonce });
    }), 4000, 'Bilik tidak dijumpai');
    this.ch.onmessage = ({ data }) => { if (data.to === this.id) this.onMessage(data.m); };
    this.ping = setInterval(() => this.ch.postMessage({ to: 'host', from: this.id, k: 'ping' }), 2000);
    addEventListener('beforeunload', () => this.close());
  }
  send(m) { this.ch?.postMessage({ to: 'host', from: this.id, m }); }
  close() { clearInterval(this.ping); try { this.ch?.postMessage({ to: 'host', from: this.id, k: 'leave' }); this.ch?.close(); } catch { /* sudah ditutup */ } this.ch = null; }
}
