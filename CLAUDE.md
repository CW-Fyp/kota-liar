# CLAUDE.md: Kota Liar Online

## Ringkasan
Game dunia terbuka 3D gaya GTA dalam browser PC. Three.js r187 (disimpan dalam repo), tiada build step.
Online 2–6 pemain secara P2P (PeerJS, percuma). Dihos sebagai fail statik di cPanel pengguna.
Repo: `CW-Fyp/kota-liar`. Bahasa UI dan komen kod: Bahasa Melayu.

## Cara jalankan secara tempatan
`python3 -m http.server 8080` dalam folder ini → `http://localhost:8080/`
Parameter URL untuk debug/ujian:
- `?debug` (papar FPS)
- `?q=low|medium|high`
- `?time=21` (jam permulaan)
- `?auto=solo|host|join&room=TEST&name=X` (mula terus tanpa menu)
- `?net=local` (BroadcastChannel antara tab, tanpa internet)

## Hosting (cPanel)
- Live: https://gamekota.unisoc.cc (folder `public_html/gamekota.unisoc.cc`).
- Repo di-clone dalam cPanel Git Version Control ke `~/repositories/kota-liar`.
- Cara update: push ke GitHub → cPanel Git → Manage → Pull or Deploy → **Update from Remote** → **Deploy HEAD Commit** (ikut `.cpanel.yml`).
- Salinan tempatan di laptop pengguna: `D:\Games Claude`.
- **ARAHAN PENGGUNA:** setiap perubahan mesti dikemas kini SERENTAK ke GitHub dan cPanel (push + deploy), dan ke `D:\Games Claude`.
- **ARAHAN PENGGUNA:** JANGAN letak API key, kata laluan, `.htaccess` atau fail sulit dalam GitHub. `.htaccess` dan `api/config.php` hanya wujud di pelayan (lihat `.gitignore`). Contoh tanpa rahsia: `api/config.sample.php`.

## Akaun & database (M3)
- API PHP 8.2+ di `api/index.php` (PDO, prepared statements, token Bearer, kadar had log masuk). Jadual `kl_*` dicipta automatik.
- `api/config.php` (kredensial DB) dan `api/.htaccess` HANYA di pelayan. Ujian tempatan: `php -S localhost:8090` + config SQLite.
- Harga garaj sahih di `api/catalog.php`; paparan di `js/data/garage.js` (mesti sepadan).
- Duit pemain berakaun disegerak setiap 20s (`sync`, dihadkan ikut masa untuk elak cetak duit palsu).

## Struktur
Lihat `docs/BLUEPRINT.md` bahagian 2. Fail penting:
- `js/main.js`: kelas Game, state machine, logik kereta naik/turun, lumba, sync rangkaian
- `js/world/city.js`: bandar prosedural (grid 7x7 blok, PITCH 84m), graf jalan, perlanggaran
- `js/entities/carModel.js`: model kereta (glTF Draco) → kereta penuh + versi instanced untuk trafik/parkir
- `js/net/session.js` + `transport.js`: topologi bintang, host sahkan dan sebar mesej
- `js/world/trafficLights.js`: lampu isyarat (fasa dari jam sebenar, sama untuk semua pemain)
- `js/modes/wanted.js` (polis AI & bintang), `js/modes/derby.js`, Polis vs Penjahat dalam `main.js` (`*Cnr*`)
- `js/entities/aiDriver.js`: pemandu AI (polis, bot derby) guna fizik Vehicle + navigasi graf jalan
- `js/game/account.js`: log masuk, garaj, leaderboard, sync duit · `js/ui/touch.js`: kawalan iPad
- `manifest.webmanifest` + `sw.js`: boleh dipasang sebagai app desktop (PWA), aset besar di-cache

## Keputusan penting
- Pandu sebelah KIRI (Malaysia). `LANE_OFF` dalam `config.js`.
- Konvensyen arah: yaw 0 = menghala +Z, hadapan = (sin yaw, cos yaw). Model kereta asal menghala -Z, jadi diputar 180° dalam CarFactory.
- Semua kereta AI dan parkir dirender guna `InstancedMesh` ikut bahan (≈18 draw call untuk ~80 kereta).
- Dua SpotLight lampu hadapan DIKONGSI (dipindah ke kereta pemain). Bilangan lampu mesti tetap, kalau tidak shader dikompil semula dan game tersentak beberapa saat.
- Tekstur jalan, kaki lima dan fasad dilukis guna Canvas (1024px). Tiada aset pixel.
- Watak Mixamo (soldier/xbot) diguna pada skala 1 dan DIPUSING 180° (model asal menghadap -Z). Box3 pada skinned mesh tak tepat, jadi jangan auto-skala.
- Kualiti: low/medium/high/ultra. Pantulan air (render 2x) hanya Ultra. Resolusi adaptif turun bila FPS < 45.
- Trafik dan pejalan kaki adalah setempat (tak di-sync) untuk jimat bandwidth. Kereta parkir yang diambil/ditinggal pula di-sync.

## Status
- M1 siap dan diuji (solo, 2 pemain melalui transport tempatan, lumba hingga keputusan, fizik kereta).
- M2 siap: tumpang kereta kawan (G), lampu isyarat + trafik patuh, polis & bintang dikehendaki + TERTANGKAP, Polis vs Penjahat (2+ pemain), Derby (solo lawan 3 bot / multiplayer).
- M3 siap: akaun, leaderboard (duit/lumba/derby/polis), garaj 5 kereta + 4 jenis cat (beli guna RM), K = panggil kereta garaj.
- Kawalan sentuh iPad; app desktop (PWA).
- Ujian automatik ada dalam `tests/` (Playwright + Chrome headless, SwiftShader).

## KERJA SEPARUH JALAN (cawangan `wip-ui-cerita`, BELUM di-deploy)
Dihentikan 7 Dis 2026 20:45 atas permintaan pengguna. `main` = versi live yang stabil.
- SIAP (belum diintegrasi): `index.html` (menu jeda bertab, loading bergambar, jalur keputusan, #subs/#objective, butang MOD CERITA),
  CSS gaya sinematik (hujung `css/style.css`), `js/ui/pauseMenu.js` (tab PETA/MOD/TETAPAN/STATISTIK + tetapan grafik),
  `js/modes/story.js` (5 misi cerita, NPC Abang Jo), `assets/ui/loading.jpg` (perlu diganti gambar tanpa HUD).
- BELUM: sambung ke `main.js` -> import PauseMenu & Story; `applySettings()` (resScale, shadows, bloom, fogMul, fov, invertY, showFps);
  `overlay(title, html, after, fail)` tambah kelas `.band.fail` + `body.desat`; `summonCarAt(x,z)`; mod 'story' benarkan polis/keluar kereta/K;
  `busted()` panggil `story.onBusted()`; `showDerbyResults` panggil `story.onDerbyResult(pos)`; minimap jadi segi empat (clip roundRect);
  boot tips (#bootTip); butang btnStory; buang ikatan lama inSens/inVol/inTime; CameraRig guna baseFov & invert; pokok palma.
- Rujukan UI: gameuidatabase GTA V (id=115) & video gameplay GTA V (hanya susun atur, jangan salin aset/logo/fon).

## Isu tertunggak / had
- Online sebenar (PeerJS) belum diuji dengan 2 komputer berbeza. Yang diuji hanya transport tempatan. Sesetengah rangkaian (CGNAT telco) mungkin perlukan TURN.
- Hanya satu model kereta (Ferrari 458, lesen bukan komersial). Warna berbeza-beza.
- Pejalan kaki guna model robot Xbot (berwarna).
- Trafik, polis AI & pejalan kaki berbeza bagi setiap pemain (tak di-sync).
- Semua kereta garaj guna model 3D yang sama (beza prestasi & cat sahaja).
- Duit dikira di pelayar pemain (P2P), pelayan hanya hadkan kadar. Untuk game kawan-kawan memadai.
- FPS sebenar belum diukur pada GPU sebenar (persekitaran ujian guna CPU SwiftShader ≈20 FPS).
