// Tekstur prosedural resolusi tinggi (dilukis dengan Canvas) - licin, bukan pixel.
import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Bunyi halus (speckle) untuk rupa permukaan sebenar
function speckle(g, w, h, rng, n, minA, maxA, light = 255) {
  for (let i = 0; i < n; i++) {
    const s = rng.range(0.6, 2.2);
    const v = Math.floor(rng.range(0, light));
    g.fillStyle = `rgba(${v},${v},${v},${rng.range(minA, maxA)})`;
    g.beginPath(); g.arc(rng() * w, rng() * h, s, 0, Math.PI * 2); g.fill();
  }
}

export function makeTextures(aniso = 8) {
  const rng = makeRng(99);
  const T = {};

  // ---------- ASFALT ----------
  {
    const S = 1024; const [c, g] = canvas(S); const [cr, gr] = canvas(S);
    g.fillStyle = '#3b3c3f'; g.fillRect(0, 0, S, S);
    speckle(g, S, S, rng, 60000, 0.05, 0.35);
    // tompok tampalan
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(${rng() < 0.5 ? '20,20,22' : '80,80,84'},${rng.range(0.08, 0.18)})`;
      g.beginPath(); g.ellipse(rng() * S, rng() * S, rng.range(30, 160), rng.range(20, 90), rng() * 3, 0, 7); g.fill();
    }
    // retak halus
    g.strokeStyle = 'rgba(15,15,15,0.45)'; g.lineWidth = 1.2;
    for (let i = 0; i < 18; i++) {
      let x = rng() * S, y = rng() * S; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += rng.range(-30, 30); y += rng.range(-30, 30); g.lineTo(x, y); }
      g.stroke();
    }
    gr.fillStyle = '#d8d8d8'; gr.fillRect(0, 0, S, S); speckle(gr, S, S, rng, 30000, 0.1, 0.4);
    T.asphalt = tex(c, { aniso }); T.asphaltRough = tex(cr, { srgb: false, aniso });
  }

  // ---------- KAKI LIMA (jubin konkrit) ----------
  {
    const S = 1024; const [c, g] = canvas(S);
    g.fillStyle = '#a7a39b'; g.fillRect(0, 0, S, S);
    const n = 4, cell = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = rng.range(-12, 12);
      g.fillStyle = `rgb(${167 + v},${163 + v},${155 + v})`; g.fillRect(i * cell + 3, j * cell + 3, cell - 6, cell - 6);
    }
    speckle(g, S, S, rng, 40000, 0.04, 0.2);
    g.strokeStyle = 'rgba(60,58,55,0.8)'; g.lineWidth = 5;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, S); g.stroke(); g.beginPath(); g.moveTo(0, i * cell); g.lineTo(S, i * cell); g.stroke(); }
    T.pavement = tex(c, { aniso });
  }

  // ---------- BUMBUNG ----------
  {
    const S = 512; const [c, g] = canvas(S);
    g.fillStyle = '#55575a'; g.fillRect(0, 0, S, S); speckle(g, S, S, rng, 30000, 0.05, 0.3);
    T.roof = tex(c, { aniso });
  }

  // ---------- FASAD BANGUNAN ----------
  // Satu jubin = 4 tingkap lebar x 4 tingkat tinggi = 14m x 14m dunia.
  const facade = (name, opt) => {
    const S = 1024, bays = 4, floors = 4, bw = S / bays, fh = S / floors;
    const [c, g] = canvas(S), [ce, ge] = canvas(S), [cr, gr] = canvas(S);
    // asas dinding
    if (opt.wallImage) { g.drawImage(opt.wallImage, 0, 0, S, S); }
    else { g.fillStyle = opt.wall; g.fillRect(0, 0, S, S); speckle(g, S, S, rng, 25000, 0.03, 0.15); }
    ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
    gr.fillStyle = '#e6e6e6'; gr.fillRect(0, 0, S, S); // dinding kasar
    for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) {
      const x = b * bw + bw * opt.mx, y = f * fh + fh * opt.my, w = bw * (1 - 2 * opt.mx), h = fh * (1 - opt.my - opt.mb);
      // kaca: kecerunan langit pantulan
      const grd = g.createLinearGradient(x, y, x + w * 0.4, y + h);
      grd.addColorStop(0, opt.glassA); grd.addColorStop(1, opt.glassB);
      g.fillStyle = grd; g.fillRect(x, y, w, h);
      // bingkai
      g.strokeStyle = opt.frame; g.lineWidth = opt.frameW; g.strokeRect(x, y, w, h);
      if (opt.mullion) { g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke(); }
      gr.fillStyle = '#1a1a1a'; gr.fillRect(x, y, w, h); // kaca licin => pantulan tajam
      // lampu malam rawak
      if (rng() < opt.lit) {
        const warm = rng() < 0.7;
        const a = rng.range(0.55, 1);
        ge.fillStyle = warm ? `rgba(255,${Math.floor(rng.range(190, 225))},140,${a})` : `rgba(190,220,255,${a})`;
        ge.fillRect(x + 3, y + 3, w - 6, h - 6);
        if (rng() < 0.4) { ge.fillStyle = 'rgba(0,0,0,0.55)'; ge.fillRect(x + 3, y + h * rng.range(0.3, 0.7), w - 6, h); }
      }
    }
    // garisan lantai
    if (opt.band) { g.fillStyle = opt.band; for (let f = 0; f < floors; f++) g.fillRect(0, f * fh + fh - fh * opt.mb * 0.6, S, fh * opt.mb * 0.6); }
    T[name] = { map: tex(c, { aniso }), emissive: tex(ce, { aniso }), rough: tex(cr, { srgb: false, aniso }) };
  };
  facade('glassBlue', { wall: '#2a3442', glassA: '#6f9bc4', glassB: '#1d3550', frame: '#1b222b', frameW: 6, mx: 0.03, my: 0.05, mb: 0.05, lit: 0.45, mullion: true });
  facade('glassDark', { wall: '#1d1f24', glassA: '#4a5563', glassB: '#12161d', frame: '#2c2f36', frameW: 8, mx: 0.02, my: 0.03, mb: 0.03, lit: 0.4, mullion: false });
  facade('office', { wall: '#c9c1b4', glassA: '#7d93a8', glassB: '#2d3a48', frame: '#555', frameW: 5, mx: 0.18, my: 0.22, mb: 0.18, lit: 0.5, mullion: true, band: '#b3ab9e' });
  facade('apartment', { wall: '#e4d8c3', glassA: '#8ca5b8', glassB: '#354858', frame: '#eee', frameW: 7, mx: 0.22, my: 0.25, mb: 0.25, lit: 0.6, mullion: true, band: '#cbbfa9' });
  T._facade = facade;

  // ---------- TANDA JALAN ----------
  {
    const [c, g] = canvas(64, 256);
    g.clearRect(0, 0, 64, 256); g.fillStyle = '#fff'; g.fillRect(8, 0, 48, 150);
    T.dash = tex(c, { aniso });
  }

  // ---------- RUMPUT (lembut, tiada bintik tajam yang 'berkelip') ----------
  {
    const S = 1024; const [c, g] = canvas(S);
    g.fillStyle = '#4f6b34'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) { // tompok warna besar & lembut
      const x = rng() * S, y = rng() * S, r = rng.range(40, 160);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = rng() < 0.5 ? `rgba(${90 + rng.range(-15, 15) | 0},${120 + rng.range(-15, 20) | 0},60,0.35)` : `rgba(55,${80 + rng.range(-10, 10) | 0},35,0.35)`;
      grd.addColorStop(0, tone); grd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(g, S, S, rng, 22000, 0.03, 0.08, 120); // butiran halus, kontras rendah
    T.grassSoft = tex(c, { aniso });
  }

  // ---------- DAUN (peta normal bergerutu untuk kanopi pokok) ----------
  {
    const S = 512; const [c, g] = canvas(S);
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 5000; i++) {
      const x = rng() * S, y = rng() * S, r = rng.range(3, 9), a = rng() * Math.PI * 2;
      const nx = 128 + Math.cos(a) * 90, ny = 128 + Math.sin(a) * 90;
      g.fillStyle = `rgba(${nx | 0},${ny | 0},230,0.7)`; g.beginPath(); g.ellipse(x, y, r, r * 0.55, a, 0, 7); g.fill();
    }
    T.leaf = tex(c, { srgb: false, aniso });
  }

  // ---------- WANG (pickup) ----------
  {
    const [c, g] = canvas(256, 128);
    g.fillStyle = '#2e8b57'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#c8f7c5'; g.lineWidth = 6; g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#e8ffe6'; g.font = 'bold 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RM', 128, 66);
    T.cash = tex(c, { repeat: false, aniso });
  }
  return T;
}
