# Kota Liar Online: Blueprint Reka Bentuk & Teknikal

## Pilihan teknologi

| Perkara | Pilihan | Sebab |
|---|---|---|
| Perspektif | 3D orang ketiga, dunia terbuka (gaya GTA) | Ini yang diminta |
| Platform | Browser PC/laptop (Chrome/Edge) | Tiada install. Kawan-kawan cuma buka link |
| Enjin | Three.js r187 (disimpan dalam `vendor/`, tiada CDN) | Percuma, grafik PBR, tiada build step |
| Hos | cPanel (fail statik + `.htaccess`) | Pengguna sudah ada hosting |
| Online | WebRTC P2P melalui PeerJS (pelayan isyarat awam percuma) | Tiada server berbayar, laptop host cuma satu tab |
| Simpanan | `localStorage` dalam browser | Versi 1 tak perlukan database |

## 1. Game Design

### Core loop
Jalan / lari → curi atau ambil kereta → pandu keliling bandar → kutip duit (RM) → lumba dengan kawan → dapat hadiah → ulang.

### Syarat menang / kalah / kemajuan
- **Lumba**: tempat 1 dapat RM1000, tempat 2 RM500, tempat 3 RM250.
- **Duit**: dikutip di kaki lima (RM50–200, muncul semula selepas 60s).
- **Kalah**: tiada mati dalam M1. Mod "Wasted" (nyawa, polis) dirancang untuk M2.
- **Statistik** disimpan: bilangan lumba, kemenangan, jumlah duit dikutip.

### States
```
BOOT ──► MENU ──► CONNECTING ──► PLAYING ◄──► PAUSED
                     │  (gagal)      │  ▲
                     └──► MENU       ▼  │
                               RESULTS (MISSION_COMPLETE: keputusan lumba)
```
`GAME_OVER` tiada dalam M1 (tiada sistem nyawa). Ia dirancang untuk M2.

### Seni bina
```mermaid
flowchart LR
  I[Input<br/>papan kekunci + tetikus] --> U[Update / Simulasi<br/>pemain, kereta, trafik, pejalan kaki, lumba]
  U --> N[Network Sync 15Hz<br/>Session ▸ PeerJS / BroadcastChannel]
  N -->|snapshot pemain lain| U
  U --> R[Render<br/>Three.js PBR + bloom + SMAA]
  U --> H[UI / HUD<br/>duit, jam, peta mini, chat]
  U --> P[Persistence<br/>localStorage]
```

### Rangkaian (topologi bintang)
```
 Kawan A ─┐
 Kawan B ─┼──► HOST (tab Chrome) ──► sebar semula kepada semua
 Kawan C ─┘
```
- Setiap pemain menyimulasi watak dan keretanya sendiri, dan hantar `{kedudukan, arah, animasi, kereta}` 15 kali sesaat.
- Host tetapkan id pengirim (klien tak boleh menyamar), tapis jenis mesej, dan pegang keadaan kereta yang dikongsi.
- Penerima render 120ms di belakang masa sebenar (interpolasi), jadi pergerakan nampak licin.
- Lumba: host jana `seed`. Semua pemain bina laluan yang sama dari seed itu, dan host kira kedudukan akhir.

## 2. Struktur fail

```
kota-liar/
├── index.html            # skrin BOOT, MENU, HUD, JEDA, KEPUTUSAN
├── .htaccess             # jenis fail .glb/.hdr/.wasm, HTTPS, gzip, cache (cPanel)
├── css/style.css
├── js/
│   ├── main.js           # kelas Game + state machine + gelung utama
│   ├── config.js         # semua tetapan (saiz bandar, trafik, rangkaian, kualiti)
│   ├── core/             # input, aset, simpanan, audio, rng
│   ├── render/           # renderer+pasca-proses, langit/siang-malam, tekstur prosedural, kamera
│   ├── world/            # bandar prosedural, perlanggaran (grid hash)
│   ├── entities/         # pemain, watak, kereta (model+fizik), trafik, pejalan kaki, duit, pemain jauh
│   ├── net/              # transport (PeerJS / tempatan) + session
│   ├── modes/race.js     # mod lumba checkpoint
│   └── ui/               # HUD, peta mini
├── assets/
│   ├── models/           # soldier.glb, xbot.glb (Mixamo), car.glb (+AO)
│   ├── hdr/              # langit HDR untuk pantulan (siang/senja/malam)
│   └── textures/         # bata, rumput, air
├── vendor/three/         # Three.js + addon yang digunakan sahaja
├── tests/                # skrip ujian automatik (Playwright)
└── docs/                 # dokumen ini
```

## 3. Skema simpanan (localStorage `kotaliar.save.v1`)
```json
{
  "name": "Emran", "model": "soldier", "color": "#c0392b", "money": 1500,
  "settings": { "quality": "high", "sens": 1.4, "volume": 0.6 },
  "stats": { "races": 3, "wins": 1, "cash": 850 }
}
```
Untuk M3 (leaderboard dalam MySQL cPanel), skema SQL yang dicadangkan:
```sql
CREATE TABLE players (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(14) UNIQUE, pass_hash VARCHAR(255), money INT NOT NULL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE race_results (id INT AUTO_INCREMENT PRIMARY KEY, player_id INT, seed BIGINT, time_ms INT, position TINYINT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (player_id) REFERENCES players(id));
```
Semua tulisan perlu guna PDO prepared statements. Duit diubah dalam transaksi.

## 4. Mesej rangkaian
| Jenis | Arah | Isi |
|---|---|---|
| `hello` | klien → host | nama, watak, warna |
| `welcome` | host → klien | id, senarai pemain, keadaan kereta, lumba |
| `join` / `leave` | host → semua | pemain masuk / keluar |
| `s` | semua | `p:[x,y,z]`, `r` arah, `a` animasi, `c` kereta {id, warna, roda, stereng, brek} |
| `chat` | semua | teks (maks 120, ditapis) |
| `carTake` / `carDrop` | semua | kereta parkir diambil / ditinggal |
| `raceStart` / `raceEnd` | host → semua | seed, kiraan detik, susunan / keputusan |
| `raceProg` / `raceFinish` | klien → host | checkpoint / masa tamat |

## 5. Ujian & pelan seterusnya
Rujuk `CLAUDE.md` (keputusan & isu tertunggak) dan `README.md` (cara main & upload).

- **M1 (siap)**: bandar, kereta, trafik, pejalan kaki, duit, siang/malam, online 2–6 pemain, chat, lumba.
- **M2**: penumpang dalam kereta kawan, lampu isyarat, polis & tahap "dikehendaki", senjata ringan atau mod Polis vs Penjahat, mod Derby.
- **M3**: akaun dan leaderboard dalam MySQL cPanel (PHP 8.2 + PDO), garaj kereta yang boleh dibeli dengan RM.
