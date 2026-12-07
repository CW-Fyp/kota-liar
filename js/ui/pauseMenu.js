// Menu jeda bertab: PETA (peta besar), MOD, TETAPAN (grafik/kawalan/bunyi), STATISTIK.
import { writeSave } from '../core/save.js';
import { esc } from './hud.js';

const $ = (id) => document.getElementById(id);

// Definisi tetapan: setiap satu ada pilihan (opts) atau julat (min/max/step)
const SETTINGS = [
  { key: 'quality', label: 'Kualiti grafik', opts: [['low', 'Rendah'], ['medium', 'Sederhana'], ['high', 'Tinggi'], ['ultra', 'Ultra']], reload: true, desc: 'Tahap keseluruhan grafik. Ultra menambah pantulan air sebenar (perlu kad grafik kuat). Menukar ini akan memuat semula game.' },
  { key: 'resScale', label: 'Resolusi render', opts: [['auto', 'Auto'], [1, '100%'], [0.85, '85%'], [0.7, '70%'], [0.5, '50%']], desc: 'Auto: game turunkan resolusi sendiri bila FPS rendah supaya kekal lancar.' },
  { key: 'shadows', label: 'Bayang-bayang', opts: [[true, 'Hidup'], [false, 'Mati']], desc: 'Bayang matahari. Matikan untuk FPS lebih tinggi.' },
  { key: 'bloom', label: 'Cahaya bersinar (bloom)', opts: [[true, 'Hidup'], [false, 'Mati']], desc: 'Kesan lampu bersinar waktu malam.' },
  { key: 'fogMul', label: 'Jarak pandangan', opts: [[1.6, 'Dekat'], [1, 'Biasa'], [0.6, 'Jauh']], desc: 'Kabus jauh. "Jauh" nampak lebih banyak bangunan.' },
  { key: 'fov', label: 'Medan pandangan (FOV)', min: 50, max: 85, step: 1, desc: 'Lebar pandangan kamera.' },
  { key: 'sens', label: 'Sensitiviti tetikus', min: 0.4, max: 3, step: 0.1, desc: 'Kelajuan kamera berpusing.' },
  { key: 'invertY', label: 'Terbalikkan paksi Y', opts: [[false, 'Tidak'], [true, 'Ya']], desc: 'Tetikus ke atas = kamera ke bawah.' },
  { key: 'volume', label: 'Bunyi', min: 0, max: 1, step: 0.05, desc: 'Kekuatan bunyi enjin, hon, siren.' },
  { key: 'showFps', label: 'Papar FPS', opts: [[false, 'Tidak'], [true, 'Ya']], desc: 'Tunjuk bilangan bingkai sesaat di sebelah jam.' },
  { key: 'pvp', label: 'PvP (tembak kawan)', opts: [[true, 'Hidup'], [false, 'Pasif']], desc: 'Pasif = pemain lain tak boleh cederakan awak, dan awak tak boleh serang mereka.' },
  { key: 'hour', label: 'Masa hari', min: 0, max: 23.75, step: 0.25, desc: 'Ubah masa dalam game (siang/malam).', live: true },
];

export class PauseMenu {
  constructor(game) {
    this.g = game; this.tab = 'map';
    for (const b of document.querySelectorAll('.pm-tab')) b.onclick = () => this.show(b.dataset.tab);
  }
  open() { this.show(this.tab); }
  show(tab) {
    this.tab = tab;
    for (const b of document.querySelectorAll('.pm-tab')) b.classList.toggle('on', b.dataset.tab === tab);
    for (const p of document.querySelectorAll('.pm-page')) p.classList.toggle('hidden', p.dataset.page !== tab);
    const g = this.g, s = g.save;
    $('pmName').textContent = s.name || 'Pemain'; $('pmClock').textContent = g.env.clockText; $('pmMoney').textContent = 'RM ' + s.money.toLocaleString('ms-MY');
    if (tab === 'map') this.drawMap();
    if (tab === 'settings') this.drawSettings();
    if (tab === 'stats') this.drawStats();
  }
  get(key) { return key === 'hour' ? this.g.env.hour : this.g.save.settings[key]; }
  set(def, v) {
    const g = this.g;
    if (def.key === 'hour') g.env.hour = v; else { g.save.settings[def.key] = v; writeSave(g.save); }
    if (def.reload) { location.reload(); return; }
    g.applySettings(); this.drawSettings(def.key);
  }
  drawSettings(focus) {
    const list = $('settingsList'); list.innerHTML = '';
    for (const def of SETTINGS) {
      const v = this.get(def.key), row = document.createElement('div');
      row.className = 'pm-row' + (focus === def.key ? ' sel' : '');
      let ctl;
      if (def.opts) {
        const i = Math.max(0, def.opts.findIndex(([k]) => k === v));
        ctl = `<span class="set"><button class="arr" data-d="-1">‹</button><span class="val">${def.opts[i][1]}</span><button class="arr" data-d="1">›</button></span>`;
        row.onclick = (e) => { const d = +(e.target.dataset.d || 1); this.set(def, def.opts[(i + d + def.opts.length) % def.opts.length][0]); };
      } else {
        const f = (v - def.min) / (def.max - def.min);
        ctl = `<span class="set"><button class="arr" data-d="-1">‹</button><span class="meter"><i style="width:${(f * 100).toFixed(0)}%"></i></span><button class="arr" data-d="1">›</button></span>`;
        row.onclick = (e) => { const d = +(e.target.dataset.d || 1); this.set(def, Math.round(Math.min(def.max, Math.max(def.min, v + d * def.step)) * 100) / 100); };
      }
      row.innerHTML = `${esc(def.label)}${ctl}`;
      row.onmouseenter = () => { $('settingsDesc').textContent = def.desc; };
      list.appendChild(row);
    }
  }
  drawStats() {
    const s = this.g.save, st = s.stats || {}, story = s.story || { done: 0 };
    const rows = [
      ['Duit', 'RM ' + s.money.toLocaleString('ms-MY')], ['Misi cerita selesai', `${story.done || 0} / ${this.g.story?.total ?? 5}`],
      ['Lumba dimainkan', st.races || 0], ['Lumba dimenangi', st.wins || 0], ['Derby dimenangi', st.derby || 0],
      ['Polis vs Penjahat dimenangi', st.cnr || 0], ['Duit dikutip di jalan', 'RM ' + (st.cash || 0).toLocaleString('ms-MY')],
      ['Kali ditangkap polis', st.busted || 0], ['Kali tumpas', st.deaths || 0], ['Akaun', this.g.account.loggedIn ? this.g.account.api.profile.name : 'Tetamu (tidak log masuk)'],
    ];
    $('statsList').innerHTML = rows.map(([a, b]) => `<div class="pm-row">${esc(a)}<span>${esc(String(b))}</span></div>`).join('');
  }
  drawMap() {
    const c = $('bigMap'), g2 = c.getContext('2d'), mm = this.g.minimap, W = c.width, H = c.height;
    g2.fillStyle = '#14324a'; g2.fillRect(0, 0, W, H);
    const size = Math.min(W, H), ox = (W - size) / 2, oy = (H - size) / 2;
    g2.drawImage(mm.base, ox, oy, size, size);
    const k = size / mm.base.width, P = (v) => mm.P(v) * k;
    const dot = (x, z, col, r = 6) => { g2.fillStyle = col; g2.beginPath(); g2.arc(ox + P(x), oy + P(z), r, 0, 7); g2.fill(); g2.strokeStyle = '#000'; g2.lineWidth = 1.5; g2.stroke(); };
    const game = this.g;
    for (const r of game.remotes.values()) dot(r.x, r.z, '#ffd24a');
    for (const pv of game.wanted.cars) dot(pv.x, pv.z, '#3d7bff');
    if (game.mode === 'race' && game.race.next) dot(game.race.next.x, game.race.next.z, '#ffc400', 8);
    if (game.cnr?.role === 'rob') dot(game.cnr.esc.x, game.cnr.esc.z, '#3dff7a', 9);
    const t = game.story?.target; if (t) dot(t.x, t.z, '#ffd24a', 9);
    for (const m of game.story?.markers || []) dot(m.x, m.z, '#f2c94c', 8);
    if (game.player) { // anak panah pemain
      const p = game.player.pos, h = game.player.heading;
      g2.save(); g2.translate(ox + P(p.x), oy + P(p.z)); g2.rotate(-h + Math.PI);
      g2.fillStyle = '#fff'; g2.strokeStyle = '#000'; g2.lineWidth = 2;
      g2.beginPath(); g2.moveTo(0, -11); g2.lineTo(8, 9); g2.lineTo(0, 4); g2.lineTo(-8, 9); g2.closePath(); g2.fill(); g2.stroke(); g2.restore();
    }
  }
}
