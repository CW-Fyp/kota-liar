// Tetapan global permainan. Ubah di sini, bukan di dalam modul.
export const CITY = {
  GRID: 7,            // bilangan blok setiap paksi
  PITCH: 84,          // jarak antara garis tengah jalan (m)
  ROAD_W: 14,         // lebar jalan (2 lorong)
  WALK_W: 4.5,        // lebar kaki lima
  CURB_H: 0.15,
  LANE_OFF: 3.6,      // jarak lorong dari garis tengah jalan (pandu sebelah KIRI, macam Malaysia)
  SEED: 20261207,
};
CITY.HALF = (CITY.GRID * CITY.PITCH) / 2; // separuh saiz bandar

export const NET = {
  SEND_HZ: 15,        // kadar hantar keadaan pemain
  INTERP_MS: 120,     // render pemain lain sedikit di belakang supaya licin
  PEER_PREFIX: 'kotaliar-v1-',
  MAX_PLAYERS: 6,
  PEERJS_URL: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',
};

export const GAME = {
  TRAFFIC: 24,
  PARKED: 26,
  PEDS: 14,
  PICKUPS: 28,
  DAY_MINUTES: 24,    // satu hari dalam game = 24 minit sebenar
  RACE_REWARD: [1000, 500, 250],
};

export const QUALITY = {
  low:    { pixelRatio: 1,   shadows: false, shadowSize: 1024, bloom: false, smaa: false, water: false, antialias: true },
  medium: { pixelRatio: 1,   shadows: true,  shadowSize: 1024, bloom: true,  smaa: false, water: false, antialias: true },
  high:   { pixelRatio: 1.25, shadows: true, shadowSize: 2048, bloom: true,  smaa: true,  water: false, antialias: false },
  ultra:  { pixelRatio: 1.5, shadows: true,  shadowSize: 4096, bloom: true,  smaa: true,  water: true,  antialias: false },
};
