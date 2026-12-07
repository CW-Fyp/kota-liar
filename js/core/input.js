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
      blur: () => this.keys.clear(),
    };
    addEventListener('keydown', this._h.kd);
    addEventListener('keyup', this._h.ku);
    addEventListener('mousemove', this._h.mm);
    addEventListener('blur', this._h.blur);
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
    document.removeEventListener('pointerlockchange', this._h.plc);
  }
}
