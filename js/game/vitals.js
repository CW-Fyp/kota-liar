// Nyawa & perisai pemain (gaya GTA): bar hijau/biru bawah peta, skrin merah bila kena,
// nyawa pulih sendiri hingga 50% selepas 5 saat tanpa cedera, TUMPAS -> hospital.
const $ = (id) => document.getElementById(id);

export class Vitals {
  constructor(game) {
    this.g = game; this.hp = 100; this.armor = 0; this.since = 99; this.dead = false; this.flash = 0;
  }
  reset(full = true) { this.hp = 100; if (full) this.armor = 0; this.since = 99; this.dead = false; this.flash = 0; }

  // by: nama penyerang (untuk mesej), pvpId: id pemain lain (untuk mesej "X tumpaskan Y")
  hurt(dmg, by = null, pvpId = null) {
    const g = this.g;
    if (this.dead || g.state !== 'PLAYING' || dmg <= 0) return;
    if (g.player?.vehicle) dmg *= 0.5; // badan kereta lindungi sedikit
    const a = Math.min(this.armor, dmg * 0.7); this.armor -= a; dmg -= a;
    this.hp = Math.max(0, this.hp - dmg); this.since = 0; this.flash = Math.min(1, this.flash + 0.35 + dmg / 40);
    g.audio.beep(90, 0.09, 'square', 0.12); g._shake = Math.max(g._shake || 0, 0.15);
    if (this.hp <= 0) this.die(by, pvpId);
  }
  heal(v) { this.hp = Math.min(100, this.hp + v); }
  addArmor(v) { this.armor = Math.min(100, this.armor + v); }

  die(by, pvpId) {
    const g = this.g; this.dead = true;
    g.save.stats.deaths = (g.save.stats.deaths || 0) + 1;
    if (pvpId) g.session?.send({ t: 'fx', k: 'kill', by: pvpId });
    // tunggu 1.6 saat (watak rebah) sebelum skrin TUMPAS
    g.player.char.lie = 0.01;
    setTimeout(() => this._respawn(by), 1600);
  }
  _respawn(by) {
    const g = this.g; if (g.state !== 'PLAYING' && g.state !== 'PAUSED') { this.reset(); return; }
    const bill = Math.min(g.save.money, Math.max(50, Math.floor(g.save.money * 0.05)));
    g.addMoney(-bill); g.wanted.clear(); g.audio.siren(false);
    if (g.player.vehicle) g.exitCar();
    const h = g.city.hospital || g.city.spawn;
    g.player.x = h.x; g.player.z = h.z; g.player.y = g.city.heightAt(h.x, h.z); g.player.vx = g.player.vz = 0;
    g.player.char.lie = 0; this.reset();
    if (g.story.active) { g.story.fail('Awak TUMPAS.'); return; }
    g.overlay('TUMPAS', `${by ? `Ditumpaskan oleh <b>${esc(by)}</b>.<br>` : ''}Bil hospital: <b style="color:#ff6b6b">RM ${bill}</b><br><br>Awak bangun di Hospital Kota Liar.`, null, true);
  }

  update(dt) {
    if (this.dead) { const c = this.g.player.char; c.lie = Math.min(1, c.lie + dt * 3); }
    this.since += dt;
    if (!this.dead && this.since > 5 && this.hp < 50) this.hp = Math.min(50, this.hp + dt * 6);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    // HUD (tulis DOM hanya bila berubah)
    const k = `${Math.ceil(this.hp)}|${Math.ceil(this.armor)}|${this.flash.toFixed(2)}`;
    if (k === this._k) return; this._k = k;
    $('hpFill').style.width = this.hp + '%'; $('hpFill').classList.toggle('low', this.hp < 30);
    $('arFill').style.width = this.armor + '%';
    $('hurt').style.opacity = this.flash.toFixed(2);
  }
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
