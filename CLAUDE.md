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

## Struktur
Lihat `docs/BLUEPRINT.md` bahagian 2. Fail penting:
- `js/main.js`: kelas Game, state machine, logik kereta naik/turun, lumba, sync rangkaian
- `js/world/city.js`: bandar prosedural (grid 7x7 blok, PITCH 84m), graf jalan, perlanggaran
- `js/entities/carModel.js`: model kereta (glTF Draco) → kereta penuh + versi instanced untuk trafik/parkir
- `js/net/session.js` + `transport.js`: topologi bintang, host sahkan dan sebar mesej

## Keputusan penting
- Pandu sebelah KIRI (Malaysia). `LANE_OFF` dalam `config.js`.
- Konvensyen arah: yaw 0 = menghala +Z, hadapan = (sin yaw, cos yaw). Model kereta asal menghala -Z, jadi diputar 180° dalam CarFactory.
- Semua kereta AI dan parkir dirender guna `InstancedMesh` ikut bahan (≈18 draw call untuk ~80 kereta).
- Dua SpotLight lampu hadapan DIKONGSI (dipindah ke kereta pemain). Bilangan lampu mesti tetap, kalau tidak shader dikompil semula dan game tersentak beberapa saat.
- Tekstur jalan, kaki lima dan fasad dilukis guna Canvas (1024px). Tiada aset pixel.
- Watak Mixamo (soldier/xbot) diguna pada skala 1. Box3 pada skinned mesh tak tepat, jadi jangan auto-skala.
- Trafik dan pejalan kaki adalah setempat (tak di-sync) untuk jimat bandwidth. Kereta parkir yang diambil/ditinggal pula di-sync.

## Status
- M1 siap dan diuji (solo, 2 pemain melalui transport tempatan, lumba hingga keputusan, fizik kereta).
- Ujian automatik ada dalam `tests/` (Playwright + Chrome headless, SwiftShader).

## Isu tertunggak / had
- Online sebenar (PeerJS) belum diuji dengan 2 komputer berbeza. Yang diuji hanya transport tempatan. Sesetengah rangkaian (CGNAT telco) mungkin perlukan TURN.
- Hanya satu model kereta (Ferrari 458, lesen bukan komersial). Warna berbeza-beza.
- Pejalan kaki guna model robot Xbot (berwarna).
- Trafik tiada lampu isyarat. Trafik berbeza bagi setiap pemain (tak di-sync).
- Tiada sistem nyawa / polis (M2).
- FPS sebenar belum diukur pada GPU sebenar (persekitaran ujian guna CPU SwiftShader ≈20 FPS).
