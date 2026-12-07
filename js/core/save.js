// Simpanan kemajuan dalam localStorage (pelayar pemain sendiri).
const KEY = 'kotaliar.save.v1';
const DEFAULT = {
  name: '', model: 'lelaki', color: '#c0392b', money: 500,
  settings: { quality: 'high', sens: 1.4, volume: 0.6 },
  stats: { races: 0, wins: 0, cash: 0 },
};

export function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT);
    return {
      ...structuredClone(DEFAULT), ...raw,
      settings: { ...DEFAULT.settings, ...(raw.settings || {}) },
      stats: { ...DEFAULT.stats, ...(raw.stats || {}) },
      model: ['lelaki', 'perempuan', 'soldier'].includes(raw.model) ? raw.model : 'lelaki',
      money: Number.isFinite(raw.money) ? Math.max(0, Math.floor(raw.money)) : DEFAULT.money,
    };
  } catch { return structuredClone(DEFAULT); }
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storan penuh / mod privasi */ }
}
