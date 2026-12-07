// Input papan kekunci + tetikus (pointer lock). Satu tempat sahaja daftar listener,
// dan semuanya dibuang dalam dispose() untuk elak memory leak.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();   // ditekan pada frame ini sahaja
    this.mouseDX = 0; this.mouseDY = 0;
    this.locked = false;
    this.enabled = true;        // dimatikan semasa menaip chat
    this._h = {
      kd: (e) => {
        if (!this.enabled) return;
        if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
        if (!this.keys.has(e.code)) this.pressed.add(e.code);
        this.keys.add(e.code);
      },
      ku: (e) => this.keys.delete(e.code),
      mm: (e) => { if (this.locked) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; } },
      plc: () => { this.locked = document.pointerLockElement === canvas; },
      // butang tetikus dianggap "kekunci" Mouse0 (kiri) / Mouse2 (kanan) hanya bila pointer dikunci
      md: (e) => { if (!this.enabled || !this.locked) return; const c = 'Mouse' + e.button; if (!this.keys.has(c)) this.pressed.add(c); this.keys.add(c); },
      mu: (e) => this.keys.delete('Mouse' + e.button),
      wh: (e) => { if (this.locked && this.enabled) this.pressed.add(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); },
      ctx: (e) => { if (this.locked) e.preventDefault(); },
      blur: () => this.keys.clear(),
    };
    addEventListener('keydown', this._h.kd);
    addEventListener('keyup', this._h.ku);
    addEventListener('mousemove', this._h.mm);
    addEventListener('blur', this._h.blur);
    addEventListener('mousedown', this._h.md); addEventListener('mouseup', this._h.mu);
    addEventListener('wheel', this._h.wh, { passive: true }); addEventListener('contextmenu', this._h.ctx);
    document.addEventListener('pointerlockchange', this._h.plc);
  }
  lock() { if (!this.locked) this.canvas.requestPointerLock?.()?.catch?.(() => {}); }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.enabled && this.keys.has(code); }
  hit(code) { return this.enabled && this.pressed.has(code); }
  axis(neg, pos) { return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0); }
  endFrame() { this.pressed.clear(); this.mouseDX = 0; this.mouseDY = 0; }
  dispose() {
    removeEventListener('keydown', this._h.kd); removeEventListener('keyup', this._h.ku);
    removeEventListener('mousemove', this._h.mm); removeEventListener('blur', this._h.blur);
    removeEventListener('mousedown', this._h.md); removeEventListener('mouseup', this._h.mu);
    removeEventListener('wheel', this._h.wh); removeEventListener('contextmenu', this._h.ctx);
    document.removeEventListener('pointerlockchange', this._h.plc);
  }
}
