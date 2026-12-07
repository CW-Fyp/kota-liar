// Klien API akaun (PHP di cPanel). Token disimpan dalam localStorage pelayar pemain.
const KEY = 'kotaliar.token';
const BASE = 'api/index.php';

export class Api {
  constructor() { this.token = null; try { this.token = localStorage.getItem(KEY); } catch { /* mod privasi */ } this.profile = null; }
  get loggedIn() { return !!(this.token && this.profile); }
  async call(a, body = null, method = body ? 'POST' : 'GET', extra = '') {
    const res = await fetch(`${BASE}?a=${a}${extra}`, {
      method, headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) },
      body: body ? JSON.stringify(body) : undefined, keepalive: a === 'sync',
    });
    let j; try { j = await res.json(); } catch { throw new Error('Pelayan akaun tidak tersedia'); }
    if (!j.ok) { if (res.status === 401 && a !== 'login') this.logoutLocal(); throw new Error(j.error || 'Ralat'); }
    if (j.profile) this.profile = j.profile;
    return j;
  }
  _setToken(t) { this.token = t; try { localStorage.setItem(KEY, t); } catch { /* abaikan */ } }
  logoutLocal() { this.token = null; this.profile = null; try { localStorage.removeItem(KEY); } catch { /* abaikan */ } }
  async restore() { if (!this.token) return null; try { await this.call('me'); return this.profile; } catch { return null; } }
  async login(name, password) { const j = await this.call('login', { name, password }); this._setToken(j.token); return j.profile; }
  async register(name, password) { const j = await this.call('register', { name, password }); this._setToken(j.token); return j.profile; }
  async logout() { try { await this.call('logout', {}); } catch { /* abaikan */ } this.logoutLocal(); }
  sync(earn, spend, stats) { return this.call('sync', { earn, spend, stats }); }
  buy(item) { return this.call('buy', { item }); }
  select(car, finish, color) { return this.call('select', { car, finish, color }); }
  leaderboard(by) { return this.call('leaderboard', null, 'GET', '&by=' + encodeURIComponent(by)); }
}
