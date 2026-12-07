<?php
// Sambungan PDO + cipta jadual automatik (MySQL di cPanel, SQLite untuk ujian tempatan).
declare(strict_types=1);

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $file = __DIR__ . '/config.php';
    if (!is_file($file)) { throw new RuntimeException('config.php tiada di pelayan'); }
    $cfg = require $file;
    $pdo = new PDO($cfg['dsn'], $cfg['user'] ?? null, $cfg['pass'] ?? null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    migrate($pdo);
    return $pdo;
}

function migrate(PDO $pdo): void {
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $id = $mysql ? 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS kl_players (
        id $id,
        name VARCHAR(14) NOT NULL UNIQUE,
        pass_hash VARCHAR(255) NOT NULL,
        money INT NOT NULL DEFAULT 500,
        races INT NOT NULL DEFAULT 0, wins INT NOT NULL DEFAULT 0,
        derby_wins INT NOT NULL DEFAULT 0, cnr_wins INT NOT NULL DEFAULT 0,
        car VARCHAR(16) NOT NULL DEFAULT 'asas', finish VARCHAR(16) NOT NULL DEFAULT 'kilat', color VARCHAR(7) NOT NULL DEFAULT '#c0392b',
        last_sync INT NOT NULL DEFAULT 0,
        created_at INT NOT NULL DEFAULT 0
    )$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS kl_sessions (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        player_id INT NOT NULL,
        expires INT NOT NULL
    )$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS kl_owned (
        player_id INT NOT NULL,
        item VARCHAR(24) NOT NULL,
        PRIMARY KEY (player_id, item)
    )$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS kl_attempts (
        ip VARCHAR(45) NOT NULL,
        at INT NOT NULL
    )$tail");
}
