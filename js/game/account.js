// Akaun pemain (log masuk/daftar), penyegerakan duit ke MySQL, GARAJ dan LEADERBOARD.
// Tanpa akaun: duit disimpan dalam pelayar (localStorage) seperti biasa.
import { Api } from '../net/api.js';
import { CARS, FINISHES } from '../data/garage.js';
import { writeSave } from '../core/save.js';
import { esc } from '../ui/hud.js';

const $ = (id) => document.getElementById(id);

export class Account {
  constructor(game) {
    this.g = game; this.api = new Api();
    this.pendEarn = 0; this.pendSpend = 0; this.pendStats = { races: 0, wins: 0, derby: 0, cnr: 0 };
    this.syncing = false; this.acc = 0;
    // pilihan garaj (tetamu disimpan setempat)
    const s = game.save;
    s.garage = s.garage || { car: 'asas', finish: 'kilat', color: s.color };
    this.bind();
  }
  get loggedIn() { return this.api.loggedIn; }
  get choice() {
    const p = this.api.profile;
    return p ? { car: p.car, finish: p.finish, color: p.color } : this.g.save.garage;
  }
  owns(item) { return this.api.profile ? this.api.profile.owned.includes(item) : (item === 'car:asas' || item === 'finish:kilat'); }

  async init() {
    const p = await this.api.restore();
    if (p) this._applyProfile(); this.render();
  }
  _applyProfile() {
    const p = this.api.profile; if (!p) return;
    this.g.save.money = p.money + this.pendEarn - this.pendSpend;
    this.g.save.stats = { ...this.g.save.stats, races: p.stats.races, wins: p.stats.wins };
    writeSave(this.g.save);
  }
  render() {
    const p = this.api.profile;
    $('accOut').classList.toggle('hidden', !!p); $('accIn').classList.toggle('hidden', !p);
    if (p) {
      $('accWho').innerHTML = `Log masuk sebagai <b>${esc(p.name)}</b><br>RM ${p.money.toLocaleString('ms-MY')} · 🏁 ${p.stats.wins} · 💥 ${p.stats.derby} · 🚓 ${p.stats.cnr}`;
      if (!$('inName').value) $('inName').value = p.name;
    }
  }
  bind() {
    const msg = (t) => { $('accMsg').textContent = t; };
    const doAuth = async (fn) => {
      msg('Sila tunggu...');
      try { await fn($('accName').value.trim(), $('accPass').value); $('accPass').value = ''; msg(''); this._applyProfile(); this.render(); $('inName').value = this.api.profile.name; }
      catch (e) { msg(e.message); }
    };
    $('btnLogin').onclick = () => doAuth((n, p) => this.api.login(n, p));
    $('btnRegister').onclick = () => doAuth((n, p) => this.api.register(n, p));
    $('btnLogout').onclick = async () => { await this.flush(); await this.api.logout(); this.render(); msg('Telah log keluar'); };
    $('btnGarage').onclick = () => this.openGarage();
    $('btnGarage2').onclick = () => this.openGarage();
    $('btnGarageClose').onclick = () => this.closeGarage();
    $('btnGarageSave').onclick = () => this.saveGarage();
    $('btnBoard').onclick = () => this.openBoard('money');
    $('btnBoardClose').onclick = () => $('board').classList.add('hidden');
    for (const b of document.querySelectorAll('#board .tabs .btn')) b.onclick = () => this.openBoard(b.dataset.by);
    addEventListener('pagehide', () => this.flush());
  }

  // ---------- DUIT ----------
  money(delta) {
    const s = this.g.save; s.money = Math.max(0, Math.floor(s.money + delta));
    if (this.loggedIn) { if (delta > 0) this.pendEarn += delta; else this.pendSpend += -delta; }
  }
  stat(k, n = 1) { if (this.loggedIn && k in this.pendStats) this.pendStats[k] += n; }
  async flush() {
    if (!this.loggedIn || this.syncing) return;
    if (!this.pendEarn && !this.pendSpend && !Object.values(this.pendStats).some(Boolean)) return;
    const earn = this.pendEarn, spend = this.pendSpend, stats = this.pendStats;
    this.pendEarn = 0; this.pendSpend = 0; this.pendStats = { races: 0, wins: 0, derby: 0, cnr: 0 }; this.syncing = true;
    try { await this.api.sync(earn, spend, stats); this._applyProfile(); }
    catch { this.pendEarn += earn; this.pendSpend += spend; for (const k in stats) this.pendStats[k] += stats[k]; }
    finally { this.syncing = false; }
  }
  update(dt) { this.acc += dt; if (this.acc > 20) { this.acc = 0; this.flush(); } }

  // ---------- GARAJ ----------
  openGarage() {
    this.sel = { ...this.choice }; this._wasState = this.g.state;
    $('garageColor').value = this.sel.color;
    $('garage').classList.remove('hidden'); this.g.input.unlock(); this.drawGarage();
  }
  closeGarage() { $('garage').classList.add('hidden'); }
  drawGarage() {
    const money = this.g.save.money;
    $('garageMoney').textContent = `RM ${money.toLocaleString('ms-MY')}` + (this.loggedIn ? '' : ' · Log masuk untuk membeli');
    const card = (kind, key, info, extra) => {
      const own = this.owns(`${kind}:${key}`), sel = this.sel[kind === 'car' ? 'car' : 'finish'] === key;
      return `<div class="card ${sel ? 'sel' : ''} ${own ? '' : 'lock'}" data-kind="${kind}" data-key="${key}"><b>${esc(info.name)}</b><br>${extra}<br>${own ? '<span class="own">✓ Dimiliki</span>' : `<span class="p">RM ${info.price.toLocaleString('ms-MY')}</span>`}</div>`;
    };
    $('garageCars').innerHTML = Object.entries(CARS).map(([k, c]) => card('car', k, c, `<span class="st">${esc(c.desc)}<br>Pecutan ${Math.round(c.tune.accel * 100)}% · Laju ${Math.round(c.tune.top * 100)}%</span>`)).join('');
    $('garageFinish').innerHTML = Object.entries(FINISHES).map(([k, f]) => card('finish', k, f, '')).join('');
    for (const el of document.querySelectorAll('#garage .card')) el.onclick = () => { this.sel[el.dataset.kind === 'car' ? 'car' : 'finish'] = el.dataset.key; this.drawGarage(); };
    const need = this._cost();
    $('btnGarageSave').textContent = need > 0 ? `BELI & GUNA (RM ${need.toLocaleString('ms-MY')})` : 'GUNA PILIHAN';
  }
  _cost() {
    let c = 0;
    if (!this.owns('car:' + this.sel.car)) c += CARS[this.sel.car].price;
    if (!this.owns('finish:' + this.sel.finish)) c += FINISHES[this.sel.finish].price;
    return c;
  }
  async saveGarage() {
    this.sel.color = $('garageColor').value;
    const m = (t) => { $('garageMsg').textContent = t; };
    try {
      if (!this.loggedIn) {
        if (this._cost() > 0) { m('Log masuk atau daftar akaun dulu untuk membeli.'); return; }
        this.g.save.garage = { ...this.sel }; this.g.save.color = this.sel.color; writeSave(this.g.save);
      } else {
        await this.flush(); // pastikan duit terkini di pelayan sebelum beli
        for (const it of ['car:' + this.sel.car, 'finish:' + this.sel.finish]) if (!this.owns(it)) { m('Membeli...'); await this.api.buy(it); this.g.audio.cash(); }
        await this.api.select(this.sel.car, this.sel.finish, this.sel.color);
        this._applyProfile(); this.render();
      }
      m('Disimpan! Tekan K dalam game untuk panggil kereta ini.'); this.drawGarage();
    } catch (e) { m(e.message); this.drawGarage(); }
  }

  // ---------- LEADERBOARD ----------
  async openBoard(by) {
    $('board').classList.remove('hidden'); this.g.input.unlock();
    for (const b of document.querySelectorAll('#board .tabs .btn')) b.classList.toggle('on', b.dataset.by === by);
    $('boardList').textContent = 'Memuatkan...';
    try {
      const j = await this.api.leaderboard(by);
      const me = this.api.profile?.name;
      const col = { money: ['Duit', (r) => 'RM ' + Number(r.money).toLocaleString('ms-MY')], wins: ['Menang lumba', (r) => r.wins], derby: ['Menang derby', (r) => r.derby], cnr: ['Menang Polis/Penjahat', (r) => r.cnr] }[j.by] || ['Duit', (r) => r.money];
      $('boardList').innerHTML = j.rows.length ? `<table><tr><th>#</th><th>Pemain</th><th>${col[0]}</th></tr>${j.rows.map((r, i) => `<tr class="${r.name === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${col[1](r)}</td></tr>`).join('')}</table>` : 'Belum ada pemain berdaftar.';
    } catch (e) { $('boardList').textContent = e.message; }
  }
}
