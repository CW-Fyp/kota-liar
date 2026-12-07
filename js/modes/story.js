// MOD CERITA: siri misi dengan watak penghubung "Abang Jo", sari kata, objektif & penanda.
// Setiap misi = senarai langkah (dialog / pergi ke / syarat / tindakan). Kemajuan disimpan.
import * as THREE from 'three';
import { Character, makeNameTag } from '../entities/character.js';
import { AIDriver } from '../entities/aiDriver.js';
import { CITY } from '../config.js';
import { writeSave } from '../core/save.js';
import { esc } from '../ui/hud.js';

const $ = (id) => document.getElementById(id);
const JO = 'Abang Jo';

export class Story {
  constructor(game) {
    this.g = game; const c = game.city;
    const L = (i) => c.roadLine(i), W = CITY.ROAD_W / 2 + 2.2;
    // Lokasi penting
    this.garage = { x: L(2) + W, z: L(4) + W + 6 };          // bengkel Abang Jo
    this.spots = { d1: { x: L(5) - W, z: L(1) + W + 10 }, d2: { x: L(6) + W, z: L(5) - W - 8 }, d3: { x: L(1) - W, z: L(6) - W - 12 }, heat: { x: L(5) + W, z: L(3) - W - 6 } };
    this.save = game.save; this.save.story = this.save.story || { done: 0 };
    this.active = null; this.step = 0; this.t = 0; this.lines = []; this.target = null; this.markers = [];
    this.missions = this._missions();
    this.total = this.missions.length;
    // Watak penghubung (NPC) + tanda nama
    this.jo = new Character(game.assets, 'xbot', '#e67e22');
    const tag = makeNameTag(JO, '#f2c94c'); tag.position.y = 2.2; this.jo.root.add(tag);
    this.jo.root.position.set(this.garage.x, c.heightAt(this.garage.x, this.garage.z), this.garage.z);
    game.r.scene.add(this.jo.root); this.jo.root.visible = false;
    // Penanda permulaan misi (tiang cahaya kuning)
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 6, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.beam.visible = false; game.r.scene.add(this.beam);
    this.goal = this.beam.clone(); this.goal.material = this.beam.material.clone(); this.goal.scale.set(2.2, 12, 2.2); game.r.scene.add(this.goal);
  }

  get enabled() { return !this.g.session && this.g.player; } // cerita = main seorang sahaja
  get nextMission() { return this.missions[this.save.story.done] || null; }

  _missions() {
    const S = this.spots, G = () => this.garage;
    const say = (...lines) => ({ say: lines });
    const go = (obj, pt, r = 6, needCar = false) => ({ obj, pt, r, needCar });
    const until = (obj, fn, pt = null) => ({ obj, until: fn, pt });
    const act = (fn) => ({ act: fn });
    return [
      { name: 'Kerja Pertama', reward: 500, steps: [
        say([JO, 'Hah, budak baru! Kau yang nak cari makan dekat Kota Liar ni?'], [JO, 'Aku Jo. Bengkel ni aku punya. Kerja aku senang je, kereta.'], [JO, 'Pergi cari mana-mana kereta, bawa balik sini. Tunjuk kau reti pandu.']),
        until('Naik mana-mana <b>kereta</b> (tekan F dekat kereta)', (g) => !!g.player.vehicle),
        go('Pandu balik ke <b>bengkel Abang Jo</b>', G(), 7, true),
        say([JO, 'Boleh tahan! Kereta ni aku ambil. Esok aku ada kerja lagi besar.']),
      ] },
      { name: 'Penghantaran Segera', reward: 900, time: 170, steps: [
        say([JO, 'Ada tiga bungkusan kena hantar. Pelanggan aku tak suka tunggu.'], [JO, 'Kau ada masa tak sampai tiga minit. Jangan rosakkan barang!']),
        until('Naik <b>kereta</b>', (g) => !!g.player.vehicle),
        act((st) => { st.timer = st.active.time; }),
        go('Hantar bungkusan ke <b>titik 1</b>', S.d1, 7, true),
        go('Hantar bungkusan ke <b>titik 2</b>', S.d2, 7, true),
        go('Hantar bungkusan ke <b>titik 3</b>', S.d3, 7, true),
        act((st) => { st.timer = null; }),
        say([JO, 'Laju! Pelanggan puas hati. Ni upah kau.']),
      ] },
      { name: 'Panas!', reward: 1500, steps: [
        say([JO, 'Ada kereta pelanggan kena tahan polis dekat simpang timur.'], [JO, 'Pergi ambil. Polis mesti kejar, kau pandai-pandai lah lepaskan diri.']),
        go('Pergi ke <b>kereta yang ditahan</b>', S.heat, 6),
        act((st, g) => { g.summonCarAt(S.heat.x, S.heat.z); g.wanted.crime(3, 'Curi kereta tahanan', g.hud); }),
        until('<b>Lepaskan diri</b> dari polis (hilang semua bintang)', (g) => g.wanted.stars <= 0),
        go('Bawa kereta balik ke <b>bengkel</b>', G(), 7, true),
        say([JO, 'Hahaha! Polis pun kalah dengan kau. Ni bonus.']),
      ] },
      { name: 'Lumba Jalanan', reward: 2500, steps: [
        say([JO, 'Ada budak geng Selatan cabar bengkel kita berlumba.'], [JO, 'Nama dia Rizal. Laju, tapi bodoh. Jangan malukan aku.']),
        until('Naik <b>kereta</b>', (g) => !!g.player.vehicle),
        act((st, g) => st.startRival(g)),
        until('Kalahkan <b>Rizal</b>: ikut gelang kuning', (g, st) => st.rivalDone !== null),
        act((st) => { if (st.rivalDone === 'rival') st.fail('Rizal sampai dulu!'); }),
        say([JO, 'Rizal menangis balik rumah. Hahaha!']),
      ] },
      { name: 'Raja Arena', reward: 4000, steps: [
        say([JO, 'Last sekali. Arena derby utara. Tiga orang upahan nak hancurkan kereta kau.'], [JO, 'Kereta terakhir yang hidup menang. Kau menang, kau orang kanan aku.']),
        act((st, g) => { st.derbyPos = null; g.beginDerby(5000, ['solo']); }),
        until('<b>Menang derby</b>: jadi kereta terakhir', (g, st) => st.derbyPos !== null && g.state === 'PLAYING'),
        act((st) => { if (st.derbyPos !== 0) st.fail('Kereta awak hancur di arena.'); }),
        say([JO, 'Mulai hari ni, Kota Liar kenal nama kau. Tahniah, bos!']),
      ] },
    ];
  }

  // Mula misi bila pemain masuk penanda
  start(i) {
    const g = this.g; this.active = this.missions[i]; this.idx = i; this.step = 0; this.t = 0; this.lines = []; this.timer = null; this.rivalDone = null;
    g.mode = 'story'; g.wanted.clear();
    g.hud.big(null); g.audio.beep(660, 0.2);
    this._banner(`MISI ${i + 1}: ${this.active.name.toUpperCase()}`);
  }
  _banner(t) { g_banner(t); }
  fail(reason) {
    const g = this.g; this._cleanup();
    g.overlay('MISI GAGAL', esc(reason), null, true);
  }
  pass() {
    const g = this.g, m = this.active, i = this.idx; this._cleanup();
    this.save.story.done = Math.max(this.save.story.done, i + 1); writeSave(this.save);
    g.addMoney(m.reward); g.audio.cash();
    const last = i + 1 >= this.total;
    g.overlay('MISI BERJAYA', `${esc(m.name)}<br>Ganjaran: <b style="color:#7dff8a">RM ${m.reward.toLocaleString('ms-MY')}</b>${last ? '<br><br>🏆 TAMAT CERITA! Awak raja Kota Liar.' : '<br><br>Misi seterusnya: cari penanda kuning di peta.'}`);
  }
  _cleanup() {
    const g = this.g;
    this.active = null; this.target = null; this.timer = null; this.lines = [];
    if (this.rival) { this.rival.dispose(); this.rival = null; }
    if (g.mode === 'story') g.mode = null;
    g.race.reset(); this.goal.visible = false;
    $('subs').innerHTML = ''; $('objective').innerHTML = '';
  }
  onBusted() { if (this.active) { this.fail('Awak ditangkap polis.'); return true; } return false; }
  onDerbyResult(pos) { this.derbyPos = pos; if (this.active && this.g.mode !== 'story') this.g.mode = 'story'; }

  startRival(g) {
    const seed = 777 + Math.floor(Math.random() * 1000);
    g.race.build(seed, 7); g.race.idx = 1; g.race.state = 'running'; g.race.startAt = performance.now(); g.race.marker.visible = true; g.race._place();
    const p = g.race.gridPos(0), q = g.race.gridPos(1);
    const v = g.player.vehicle; v.x = p.x; v.z = p.z; v.yaw = p.yaw; v.vx = v.vz = 0;
    this.rival = new AIDriver({ scene: g.r.scene, factory: g.factory, city: g.city, x: q.x, z: q.z, yaw: q.yaw, color: '#111111', id: 'rizal' });
    this.rival.aggr = 0.86; this.rivalIdx = 1; this.rivalDone = null;
  }

  update(dt) {
    const g = this.g; if (!this.enabled) { this.beam.visible = false; this.jo.root.visible = false; return; }
    this.jo.root.visible = true; this.jo.update(dt);
    const p = g.player.pos;
    // Penanda misi seterusnya (bila tiada misi/mod aktif)
    const next = this.nextMission;
    this.markers = !this.active && !g.mode && next ? [this.garage] : [];
    this.beam.visible = this.markers.length > 0;
    if (this.beam.visible) {
      this.beam.position.set(this.garage.x, 3, this.garage.z);
      this.beam.material.opacity = 0.25 + Math.sin(performance.now() / 300) * 0.1;
      const d = Math.hypot(p.x - this.garage.x, p.z - this.garage.z);
      if (d < 3.5) this.start(this.save.story.done);
      else if (d < 25) g.hud.prompt(`Misi ${this.save.story.done + 1}: ${next.name} · masuk ke penanda kuning`);
    }
    if (!this.active) return;
    // Pemasa misi
    if (this.timer !== null && this.timer !== undefined) { this.timer -= dt; if (this.timer <= 0) { this.fail('Masa tamat!'); return; } }
    const s = this.active.steps[this.step];
    if (!s) { this.pass(); return; }
    this.t += dt;
    const next1 = () => { this.step++; this.t = 0; this.lines = []; };
    if (s.say) {
      const i = Math.floor(this.t / 3.6);
      if (i >= s.say.length) { $('subs').innerHTML = ''; next1(); return; }
      const [who, txt] = s.say[i]; $('subs').innerHTML = `<b>${esc(who)}:</b> ${esc(txt)}`;
      $('objective').innerHTML = ''; this.target = null; this.goal.visible = false;
      return;
    }
    if (s.act) { s.act(this, g); if (this.active) next1(); return; }
    const timerTxt = this.timer ? ` · <b>${Math.ceil(this.timer)}s</b>` : '';
    $('objective').innerHTML = s.obj + timerTxt;
    if (s.pt) {
      this.target = s.pt; this.goal.visible = true; this.goal.position.set(s.pt.x, 6, s.pt.z);
      const ok = Math.hypot(p.x - s.pt.x, p.z - s.pt.z) < (s.r || 6) && (!s.needCar || g.player.vehicle);
      if (s.needCar && !g.player.vehicle && Math.hypot(p.x - s.pt.x, p.z - s.pt.z) < 10) $('objective').innerHTML = 'Awak perlu <b>kereta</b>!';
      if (ok && !s.until) { g.audio.beep(1200, 0.12); next1(); return; }
    } else { this.goal.visible = false; this.target = null; }
    if (s.until) {
      if (this.rival && g.race.next) this.target = g.race.next;
      if (s.until(g, this)) { next1(); return; }
    }
    // Pesaing lumba (misi 4)
    if (this.rival) {
      const cps = g.race.cps, cp = cps[this.rivalIdx];
      if (cp) {
        this.rival.update(dt, cp.x, cp.z, { night: g.env.night });
        if (Math.hypot(this.rival.v.x - cp.x, this.rival.v.z - cp.z) < 10) { this.rivalIdx++; if (this.rivalIdx >= cps.length && this.rivalDone === null) this.rivalDone = 'rival'; }
      }
      const ev = g.race.update(dt, p);
      if (ev === 'cp') g.audio.beep(1200, 0.1);
      if (ev === 'finish' && this.rivalDone === null) this.rivalDone = 'player';
    }
  }
}

// Sepanduk nama misi (muncul sebentar di tengah skrin)
function g_banner(text) {
  const el = document.getElementById('bigText');
  el.classList.remove('hidden'); el.textContent = text; el.style.fontSize = '54px';
  clearTimeout(g_banner.t); g_banner.t = setTimeout(() => { el.classList.add('hidden'); el.style.fontSize = ''; }, 3000);
}
