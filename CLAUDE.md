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
- **Auto-deploy:** cron cPanel `*/10 * * * *` jalankan `~/kota-liar-autodeploy.sh` (hanya di pelayan; salinan di laptop `server/`). Ia `git fetch` + salin fail jika `main` berubah, log di `~/kota-liar-autodeploy.log`. Jadi: push ke `main` = live dalam ≤10 minit, laptop tak perlu hidup.
- Deploy manual (jika perlu): cPanel Git → Manage → Pull or Deploy → Update from Remote → Deploy HEAD Commit (ikut `.cpanel.yml`).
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
- Watak (`js/entities/character.js` MODELS): Askar=Soldier (yaw π, model asal hadap -Z), Lelaki=Ready Player Me, Perempuan=Michelle (yaw 0, hadap +Z; diukur dari arah jari kaki). Animasi Idle/Walk/Run Soldier disalin (putaran tulang, tanpa posisi). Trek Hips diperbetulkan `q' = rehatSasaran * inv(rehatSumber) * q` supaya pinggul bergoyang tanpa watak baring. retargetClip penuh gagal (watak terbalik) - jangan guna.
- Pose prosedural dalam `character.js` (`_pose`/`_point`): bidik dua tangan ke `aimDir`, tumbukan kiri/kanan berselang (`punch()`), senjata diletak di tulang tangan (`_placeHeld`). Box3 pada skinned mesh tak tepat.
- Kualiti: low/medium/high/ultra. Pantulan air (render 2x) hanya Ultra. Resolusi adaptif turun bila FPS < 45.
- Trafik dan pejalan kaki adalah setempat (tak di-sync) untuk jimat bandwidth. Kereta parkir yang diambil/ditinggal pula di-sync.

## Status
- M1 siap dan diuji (solo, 2 pemain melalui transport tempatan, lumba hingga keputusan, fizik kereta).
- M2 siap: tumpang kereta kawan (G), lampu isyarat + trafik patuh, polis & bintang dikehendaki + TERTANGKAP, Polis vs Penjahat (2+ pemain), Derby (solo lawan 3 bot / multiplayer).
- M3 siap: akaun, leaderboard (duit/lumba/derby/polis), garaj 5 kereta + 4 jenis cat (beli guna RM), K = panggil kereta garaj.
- Kawalan sentuh iPad; app desktop (PWA).
- UI gaya sinematik (rujukan susun atur GTA V, aset sendiri): menu jeda bertab PETA/MOD/TETAPAN/STATISTIK (`js/ui/pauseMenu.js`),
  11 tetapan grafik/kawalan (`applySettings()` dalam main.js), peta mini segi empat, jalur MISI BERJAYA/GAGAL (+ skrin hitam-putih), loading bergambar + tip.
- MOD CERITA (`js/modes/story.js`): 9 misi dengan Abang Jo di bengkel (penanda kuning): 1-5 asas + siri HEIST 6-9 (Setup: Kereta Lari, Setup: Senjata [3 pengawal], Setup: Tinjau Bank, HEIST bank [tahan E 7s, 4 bintang, lari ke lokap]). Diuji penuh 1-9. Langkah boleh guna `pt` fungsi & `hold`.
- Pertarungan (`js/game/combat.js`): klik kiri tumbuk/tembak, klik kanan bidik, 1/2/3/Q/roda tukar senjata. Tumbuk orang = rompak RM (+30% dapat pistol). Pistol & SMG; sasaran pengsan & bangun (tiada darah). Kereta polis rosak selepas 8 das. Jenayah naikkan bintang (kecuali misi `noCops`).
- Betulkan glitch video pengguna: rumput prosedural lembut (`T.grassSoft`), cahaya lampu jalan dilembutkan, pejalan kaki warna semula jadi, malam lebih cerah sikit.
- Nyawa & perisai (`js/game/vitals.js`): bar hijau/biru bawah peta mini, skrin merah bila kena, pulih sendiri ke 50% selepas 5s, TUMPAS -> hospital (bil 5%, min RM50), misi cerita gagal. Pickup nyawa (salib merah) & perisai (vest biru) di kaki lima.
- Musuh tembak balik: pengawal misi 7 pegang pistol & tembak bila pemain <30m (ada garis pandangan); polis tembak pada 3+ bintang (<30m). `combat.enemyShot()` (ketepatan turun ikut jarak & bila berlari). Misi 7 beri vest 100%.
- PvP: tembak/tumbuk pemain lain (`hit` dengan `pv:1`), garis peluru dikongsi (`fx` k:'shot'), mesej "X tumpaskan Y" + RM100 (`fx` k:'kill'). Tetapan PvP Hidup/Pasif dalam menu jeda. Keadaan rangkaian tambah `wp` (senjata), `am` (bidik), `ph` (nyawa), `ps` (pasif). Pemain lain nampak pegang senjata, membidik & rebah.
- Ujian automatik ada dalam `tests/` (termasuk `pvp.py`) (Playwright + Chrome headless, SwiftShader).

## Isu tertunggak / had
- Online sebenar (PeerJS) belum diuji dengan 2 komputer berbeza. Yang diuji hanya transport tempatan. Sesetengah rangkaian (CGNAT telco) mungkin perlukan TURN.
- Hanya satu model kereta (Ferrari 458, lesen bukan komersial). Warna berbeza-beza.
- Pose bidik/tumbuk adalah prosedural (bukan animasi Mixamo sebenar); jari tak menggenggam senjata.
- PvP dikira di pelayar penyerang (P2P), boleh ditipu oleh pemain yang mengubah kod. Memadai untuk kawan-kawan.
- Pejalan kaki tidak menembak; polis tembak dari kereta sahaja (tiada polis berjalan kaki).
- Trafik, polis AI & pejalan kaki berbeza bagi setiap pemain (tak di-sync).
- Semua kereta garaj guna model 3D yang sama (beza prestasi & cat sahaja).
- Duit dikira di pelayar pemain (P2P), pelayan hanya hadkan kadar. Untuk game kawan-kawan memadai.
- FPS sebenar belum diukur pada GPU sebenar (persekitaran ujian guna CPU SwiftShader ≈20 FPS).
