// MOD CERITA: siri misi dengan watak penghubung "Abang Jo", sari kata, objektif & penanda.
// Setiap misi = senarai langkah (dialog / pergi ke / syarat / tindakan). Kemajuan disimpan.
import * as THREE from 'three';
import { Character, makeNameTag } from '../entities/character.js';
import { AIDriver } from '../entities/aiDriver.js';
import { CITY } from '../config.js';
import { writeSave } from '../core/save.js';
import { gunMesh } from '../game/combat.js';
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
    // Bank (bangunan tinggi paling dekat pusat), gudang & lokap untuk siri HEIST
    const bank = c.buildings.slice().sort((a, b) => Math.hypot((a[0] + a[2]) / 2, (a[1] + a[3]) / 2) - Math.hypot((b[0] + b[2]) / 2, (b[1] + b[3]) / 2))[0];
    this.bank = { x: (bank[0] + bank[2]) / 2, z: bank[1] - 1.2, b: bank };                       // pintu bank (muka selatan)
    this.bankFront = { x: this.bank.x + 6, z: bank[1] - 11 };                                      // jalan depan bank
    this.lockup = { x: L(6) - W, z: L(6) - W - 4 };                                                // lokap rahsia
    this.warehouse = { x: L(1) + W + 8, z: L(1) + W + 2 };                                         // gudang senjata
    this.vantage = [{ x: L(3) + W, z: L(3) - W }, { x: L(4) - W, z: L(3) - W - 3 }, { x: L(4) - W, z: L(4) + W }];
    this.guards = [];
    this.save = game.save; this.save.story = this.save.story || { done: 0 };
    this.active = null; this.step = 0; this.t = 0; this.lines = []; this.target = null; this.markers = [];
    this.missions = this._missions();
    this.total = this.missions.length;
    // Watak penghubung (NPC) + tanda nama
    this.jo = new Character(game.assets, 'lelaki', '#e67e22');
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
      // ===================== SIRI HEIST: BANK KOTA LIAR =====================
      { name: 'Setup: Kereta Lari', reward: 1000, steps: [
        say([JO, 'Aku ada rancangan besar. Bank Kota Liar.'], [JO, 'Tapi kita perlu persiapan. Pertama, kereta lari yang laju & bersih.'], [JO, 'Ada kereta hitam parkir dekat timur. Bawa ke lokap rahsia aku. Jangan sampai polis nampak.']),
        act((st, g) => { st.carPt = { x: S.heat.x - 10, z: S.heat.z }; g.summonCarAt(st.carPt.x, st.carPt.z, '#111111'); }),
        go('Pergi ke <b>kereta lari</b> (hitam)', () => this.carPt, 5),
        until('Naik <b>kereta lari</b>', (g) => !!g.player.vehicle),
        go('Bawa ke <b>lokap rahsia</b>', () => this.lockup, 7, true),
        say([JO, 'Kereta dah ada. Seterusnya: senjata.']),
      ] },
      { name: 'Setup: Senjata', reward: 1500, noCops: true, steps: [
        say([JO, 'Ada gudang dekat barat daya. Geng Selatan simpan SMG dekat situ.'], [JO, 'Tiga pengawal. Pengsankan semua, ambil senjata. Tumbuk pun boleh, tembak lagi cepat.']),
        go('Pergi ke <b>gudang</b>', () => this.warehouse, 14),
        say([JO, 'Hati-hati, pengawal tu ada pistol. Pakai vest ni dulu.']),
        act((st, g) => { g.vitals.addArmor(100); g.hud.toast('+ Perisai badan penuh'); st.spawnGuards(g); }),
        until('Pengsankan <b>3 pengawal</b> (klik kiri)', (g, st) => st.guards.length && st.guards.every((x) => x.ko)),
        act((st, g) => { g.combat.give('smg', 120); g.combat.give('pistol', 24); g.hud.toast('Dapat SMG + pistol! (tekan 3)'); }),
        go('Bawa senjata ke <b>lokap rahsia</b>', () => this.lockup, 7),
        act((st) => st.clearGuards()),
        say([JO, 'Mantap! Satu lagi: tinjau bank dulu.']),
      ] },
      { name: 'Setup: Tinjau Bank', reward: 1200, time: 150, steps: [
        say([JO, 'Jalan kaki keliling bank. Tengok kamera & pintu. Tiga tempat.'], [JO, 'Jangan bawa kereta, nanti orang perasan. Ada dua setengah minit.']),
        act((st) => { st.timer = st.active.time; if (st.g.player.vehicle) st.g.exitCar(); }),
        go('Tinjau <b>sudut 1</b> (jalan kaki)', () => this.vantage[0], 4),
        go('Tinjau <b>sudut 2</b> (jalan kaki)', () => this.vantage[1], 4),
        go('Tinjau <b>sudut 3</b> (jalan kaki)', () => this.vantage[2], 4),
        act((st) => { st.timer = null; }),
        say([JO, 'Bagus. Bilik kebal dekat pintu selatan. Malam ni kita masuk!']),
      ] },
      { name: 'HEIST: Bank Kota Liar', reward: 30000, steps: [
        say([JO, 'Ini dia. Kereta lari dah aku letak depan bank.'], [JO, 'Masuk, pecahkan bilik kebal, ambil duit, lari. Polis akan datang ramai!']),
        act((st, g) => { g.summonCarAt(this.bankFront.x, this.bankFront.z, '#111111'); }),
        go('Pergi ke <b>pintu bank</b>', () => this.bank, 4),
        { obj: 'Tahan <b>E</b> untuk pecah bilik kebal', pt: () => this.bank, r: 4, hold: 7 },
        act((st, g) => { g.hud.toast('💰 Dapat beg duit! Polis datang!'); g.wanted.crime(4, 'Rompak bank', g.hud); g.combat.panic(this.bank.x, this.bank.z, 50); }),
        until('Naik <b>kereta lari</b> di depan bank', (g) => !!g.player.vehicle, () => this.bankFront),
        until('<b>Lepaskan diri</b> dari polis!', (g) => g.wanted.stars <= 0),
        go('Bawa duit ke <b>lokap rahsia</b>', () => this.lockup, 7, true),
        say([JO, 'HAHAHA! Tiga puluh ribu! Kota Liar milik kita!']),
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
    g.overlay('MISI BERJAYA', `${esc(m.name)}<br>Ganjaran: <b style="color:#7dff8a">RM ${m.reward.toLocaleString('ms-MY')}</b>${last ? '<br><br>🏆 TAMAT CERITA! Heist berjaya, awak jutawan Kota Liar.' : '<br><br>Misi seterusnya: cari penanda kuning di peta.'}`);
  }
  _cleanup() {
    const g = this.g;
    this.active = null; this.target = null; this.timer = null; this.lines = [];
    if (this.rival) { this.rival.dispose(); this.rival = null; }
    this.clearGuards(); this.holdT = 0;
    if (g.mode === 'story') g.mode = null;
    g.race.reset(); this.goal.visible = false;
    $('subs').innerHTML = ''; $('objective').innerHTML = '';
  }
  onBusted() { if (this.active) { this.fail('Awak ditangkap polis.'); return true; } return false; }
  onDerbyResult(pos) { this.derbyPos = pos; if (this.active && this.g.mode !== 'story') this.g.mode = 'story'; }

  spawnGuards(g) {
    this.clearGuards();
    for (let k = 0; k < 3; k++) {
      const ch = new Character(g.assets, 'soldier');
      const x = this.warehouse.x + Math.cos(k * 2.1) * 5, z = this.warehouse.z + Math.sin(k * 2.1) * 5;
      ch.root.position.set(x, g.city.heightAt(x, z), z); g.r.scene.add(ch.root);
      this.guards.push({ ch, x, z, yaw: 0, down: 0, vx: 0, vz: 0, guard: true, ko: false });
    }
  }
  clearGuards() { for (const q of this.guards) q.ch.dispose(); this.guards = []; }
  _updateGuards(dt) {
    const p = this.g.player.pos;
    for (const q of this.guards) {
      if (q.ko) { q.ch.lie = Math.min(1, q.ch.lie + dt * 5); q.x += q.vx * dt; q.z += q.vz * dt; q.vx *= Math.exp(-4 * dt); q.vz *= Math.exp(-4 * dt); }
      else {
        q.yaw = Math.atan2(p.x - q.x, p.z - q.z); // pandang pemain
        // pengawal bersenjata: bidik & tembak balik bila pemain dalam 30m
        const d = Math.hypot(p.x - q.x, p.z - q.z), alert = d < 30 && !this.g.vitals.dead;
        if (!q.gun) { q.gun = gunMesh('pistol'); q.ch.hold(q.gun); }
        q.ch.aiming = alert; q.ch.aimDir.set(p.x - q.x, (p.y ?? 0) - (this.g.city.heightAt(q.x, q.z)), p.z - q.z).normalize();
        q.shotT = (q.shotT ?? 1.5 + Math.random()) - dt;
        if (alert && q.shotT <= 0) {
          q.shotT = 1.0 + Math.random() * 0.8;
          const y = this.g.city.heightAt(q.x, q.z) + 1.4;
          this.g.combat.enemyShot(new THREE.Vector3(q.x + Math.sin(q.yaw) * 0.6, y, q.z + Math.cos(q.yaw) * 0.6), 0.5, 8, 'Pengawal');
        }
      }
      if (q.ko && q.ch.aiming) { q.ch.aiming = false; q.ch.hold(null); }
      q.ch.root.position.set(q.x, this.g.city.heightAt(q.x, q.z), q.z); q.ch.root.rotation.y = q.yaw; q.ch.setState('idle'); q.ch.update(dt);
    }
  }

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
    this._updateGuards(dt);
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
    const pt = typeof s.pt === 'function' ? s.pt() : s.pt;
    if (s.hold) { // tahan kekunci E di kawasan tertentu
      this.target = pt; this.goal.visible = true; this.goal.position.set(pt.x, 6, pt.z);
      const inside = Math.hypot(p.x - pt.x, p.z - pt.z) < s.r;
      if (inside && g.input.down('KeyE') && g.state === 'PLAYING') this.holdT = (this.holdT || 0) + dt;
      const pct = Math.min(100, Math.round(((this.holdT || 0) / s.hold) * 100));
      $('objective').innerHTML = s.obj + (inside ? ` · <b>${pct}%</b>` : '');
      if (pct >= 100) { this.holdT = 0; g.audio.beep(900, 0.3); next1(); }
      return;
    }
    if (pt) {
      this.goal.visible = true; this.goal.position.set(pt.x, 6, pt.z);
      const ok = Math.hypot(p.x - pt.x, p.z - pt.z) < (s.r || 6) && (!s.needCar || g.player.vehicle);
      if (s.needCar && !g.player.vehicle && Math.hypot(p.x - pt.x, p.z - pt.z) < 10) $('objective').innerHTML = 'Awak perlu <b>kereta</b>!';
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
