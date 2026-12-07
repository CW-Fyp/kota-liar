// Bunyi sintetik (WebAudio) - tiada fail audio luaran diperlukan.
export class Audio {
  constructor() { this.ctx = null; this.volume = 0.6; }
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
      // Enjin: dua osilator + penapis lowpass
      this.eng = this.ctx.createGain(); this.eng.gain.value = 0;
      this.engFilter = this.ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 600;
      this.o1 = this.ctx.createOscillator(); this.o1.type = 'sawtooth';
      this.o2 = this.ctx.createOscillator(); this.o2.type = 'square';
      const g2 = this.ctx.createGain(); g2.gain.value = 0.35;
      this.o1.connect(this.engFilter); this.o2.connect(g2); g2.connect(this.engFilter);
      this.engFilter.connect(this.eng); this.eng.connect(this.master);
      this.o1.start(); this.o2.start();
    } catch { this.ctx = null; }
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  engine(on, rpm01) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 45 + rpm01 * 140;
    this.o1.frequency.setTargetAtTime(f, t, 0.05);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(400 + rpm01 * 1800, t, 0.05);
    this.eng.gain.setTargetAtTime(on ? 0.06 + rpm01 * 0.07 : 0, t, 0.1);
  }
  beep(freq = 880, dur = 0.12, type = 'sine', vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  // Siren polis: osilator yang frekuensinya diayun oleh LFO
  siren(on, dist = 50) {
    if (!this.ctx) return;
    if (!this.sir) {
      const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
      o.type = 'square'; o.frequency.value = 760; lfo.frequency.value = 1.6; lg.gain.value = 260;
      lfo.connect(lg); lg.connect(o.frequency); g.gain.value = 0; o.connect(g); g.connect(this.master); o.start(); lfo.start();
      this.sir = g;
    }
    const v = on ? Math.max(0, 0.05 * (1 - dist / 160)) : 0;
    this.sir.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2);
  }
  horn() { this.beep(392, 0.35, 'square', 0.12); this.beep(494, 0.35, 'square', 0.08); }
  cash() { this.beep(1046, 0.08); setTimeout(() => this.beep(1568, 0.12), 70); }
  crash(power) { this.beep(90 + Math.random() * 40, 0.25, 'sawtooth', Math.min(0.3, power * 0.03)); }
}
