// Kawalan sentuh untuk iPad / tablet: kayu bedik kiri (gerak/stereng), seret kanan (kamera),
// butang aksi. Ia "menekan" kekunci maya dalam Input, jadi logik game tak perlu berubah.
export function isTouchDevice() { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1; }

export class TouchControls {
  constructor(input) {
    this.input = input; this.root = document.createElement('div'); this.root.id = 'touch';
    this.root.innerHTML = `
      <div class="stick" id="tStick"><div class="knob" id="tKnob"></div></div>
      <div class="tbtns">
        <button data-k="KeyF">F<br><small>Kereta</small></button>
        <button data-k="Space">⤒<br><small>Lompat/Brek</small></button>
        <button data-k="ShiftLeft" data-hold>⚡<br><small>Lari</small></button>
        <button data-k="KeyG">G<br><small>Tumpang</small></button>
        <button data-k="KeyH">📯<br><small>Hon</small></button>
        <button data-k="KeyK">K<br><small>Kereta saya</small></button>
        <button data-k="Mouse0">👊<br><small>Serang</small></button>
        <button data-k="KeyQ">⇄<br><small>Senjata</small></button>
        <button data-k="KeyE">E<br><small>Guna</small></button>
        <button data-k="KeyT">💬</button>
        <button data-k="Escape">⏸</button>
      </div>`;
    document.body.appendChild(this.root);
    const stick = this.root.querySelector('#tStick'), knob = this.root.querySelector('#tKnob');
    let sid = null, cx = 0, cy = 0, camId = null, lx = 0, ly = 0;
    const setAxis = (dx, dy) => {
      const k = this.input.keys, th = 0.3;
      dy < -th ? k.add('KeyW') : k.delete('KeyW'); dy > th ? k.add('KeyS') : k.delete('KeyS');
      dx < -th ? k.add('KeyA') : k.delete('KeyA'); dx > th ? k.add('KeyD') : k.delete('KeyD');
    };
    stick.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) {
          let dx = (t.clientX - cx) / 55, dy = (t.clientY - cy) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          knob.style.transform = `translate(${dx * 45}px,${dy * 45}px)`; setAxis(dx, dy);
        } else if (t.identifier === camId) { this.input.mouseDX += (t.clientX - lx) * 1.6; this.input.mouseDY += (t.clientY - ly) * 1.6; lx = t.clientX; ly = t.clientY; }
      }
    };
    const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; knob.style.transform = ''; setAxis(0, 0); } if (t.identifier === camId) camId = null; } };
    // seret di separuh kanan skrin (bukan atas butang) = pusing kamera
    const canvas = document.getElementById('game');
    canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (t.clientX > innerWidth * 0.35 && camId === null) { camId = t.identifier; lx = t.clientX; ly = t.clientY; } e.preventDefault(); }, { passive: false });
    addEventListener('touchmove', move, { passive: false }); addEventListener('touchend', end); addEventListener('touchcancel', end);
    this.input.locked = true; // tiada pointer lock pada tablet; anggap sentiasa aktif
    for (const b of this.root.querySelectorAll('button')) {
      const code = b.dataset.k, hold = b.hasAttribute('data-hold');
      b.addEventListener('touchstart', (e) => { e.preventDefault(); this.input.pressed.add(code); this.input.keys.add(code); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); if (!hold || true) this.input.keys.delete(code); }, { passive: false });
    }
  }
  show(v) { this.root.style.display = v ? 'block' : 'none'; }
}
