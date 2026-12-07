// HUD: duit, jam, meter laju, mesej, chat, senarai pemain, kotak lumba.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Hud {
  constructor() {
    this.el = { hud: $('hud'), money: $('money'), clock: $('clock'), speedo: $('speedo'), speedVal: $('speedVal'), prompt: $('prompt'), toast: $('toast'), chatLog: $('chatLog'), chatInput: $('chatInput'), players: $('players'), raceBox: $('raceBox'), bigText: $('bigText'), room: $('room') };
    this._shownMoney = -1;
  }
  show(v) { this.el.hud.classList.toggle('hidden', !v); }
  money(v) { if (v !== this._shownMoney) { this._shownMoney = v; this.el.money.textContent = 'RM ' + v.toLocaleString('ms-MY'); } }
  clock(t) { this.el.clock.textContent = t; }
  speed(kmh) { if (kmh === null) { this.el.speedo.classList.add('hidden'); return; } this.el.speedo.classList.remove('hidden'); this.el.speedVal.textContent = Math.round(kmh); }
  prompt(t) { this.el.prompt.classList.toggle('hidden', !t); if (t) this.el.prompt.textContent = t; }
  room(t) { this.el.room.classList.toggle('hidden', !t); this.el.room.textContent = t || ''; }
  toast(t, ms = 2500) {
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; this.el.toast.appendChild(d);
    setTimeout(() => d.remove(), ms);
    while (this.el.toast.children.length > 4) this.el.toast.firstChild.remove();
  }
  chat(name, text, color = '#ffd24a') {
    const d = document.createElement('div'); d.innerHTML = `<b style="color:${esc(color)}">${esc(name)}:</b> ${esc(text)}`;
    this.el.chatLog.appendChild(d); while (this.el.chatLog.children.length > 7) this.el.chatLog.firstChild.remove();
    setTimeout(() => d.remove(), 20000);
  }
  players(list, show) {
    this.el.players.classList.toggle('hidden', !show);
    if (show) this.el.players.innerHTML = '<b>PEMAIN DALAM BILIK</b><br>' + list.map((p) => `• ${esc(p.name)}${p.self ? ' (awak)' : ''}${p.id === 'host' ? ' (host)' : ''}${p.w ? ' <span style="color:#ffd24a">' + '★'.repeat(p.w) + '</span>' : ''}`).join('<br>');
  }
  race(html) { this.el.raceBox.classList.toggle('hidden', !html); if (html) this.el.raceBox.innerHTML = html; }
  big(t) { this.el.bigText.classList.toggle('hidden', !t); if (t) this.el.bigText.textContent = t; }
}
export { esc };
