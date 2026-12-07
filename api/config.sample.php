<?php
// CONTOH SAHAJA - salin menjadi config.php DI PELAYAN dan isi butiran sebenar.
// config.php TIDAK dimasukkan ke GitHub (lihat .gitignore).
return [
    'dsn'  => 'mysql:host=localhost;dbname=NAMA_DATABASE;charset=utf8mb4',
    'user' => 'NAMA_PENGGUNA_DB',
    'pass' => 'KATA_LALUAN_DB',
    // Untuk ujian tempatan tanpa MySQL:
    // 'dsn' => 'sqlite:' . __DIR__ . '/../test.sqlite', 'user' => null, 'pass' => null,
];
