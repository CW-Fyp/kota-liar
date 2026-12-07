<?php
// API Kota Liar (PHP 8.2+): akaun, simpan kemajuan, garaj, leaderboard.
// Semua pertanyaan guna prepared statement; duit ditolak secara atomik.
declare(strict_types=1);
require __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function out(array $data, int $code = 200): never { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg, int $code = 400): never { out(['ok' => false, 'error' => $msg], $code); }
function body(): array {
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 4096) fail('Permintaan terlalu besar', 413);
    $j = json_decode($raw, true);
    return is_array($j) ? $j : [];
}
function clientIp(): string { return substr($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0', 0, 45); }

function authPlayer(PDO $pdo): array {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer ([a-f0-9]{64})$/', $h, $m)) fail('Sila log masuk', 401);
    $st = $pdo->prepare('SELECT p.* FROM kl_sessions s JOIN kl_players p ON p.id = s.player_id WHERE s.token_hash = ? AND s.expires > ?');
    $st->execute([hash('sha256', $m[1]), time()]);
    $p = $st->fetch();
    if (!$p) fail('Sesi tamat, sila log masuk semula', 401);
    return $p;
}
function newSession(PDO $pdo, int $pid): string {
    $tok = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO kl_sessions (token_hash, player_id, expires) VALUES (?, ?, ?)')->execute([hash('sha256', $tok), $pid, time() + 30 * 86400]);
    $pdo->prepare('DELETE FROM kl_sessions WHERE expires < ?')->execute([time()]);
    return $tok;
}
function profile(PDO $pdo, array $p): array {
    $st = $pdo->prepare('SELECT item FROM kl_owned WHERE player_id = ?'); $st->execute([$p['id']]);
    return [
        'name' => $p['name'], 'money' => (int)$p['money'],
        'stats' => ['races' => (int)$p['races'], 'wins' => (int)$p['wins'], 'derby' => (int)$p['derby_wins'], 'cnr' => (int)$p['cnr_wins']],
        'owned' => array_column($st->fetchAll(), 'item'),
        'car' => $p['car'], 'finish' => $p['finish'], 'color' => $p['color'],
    ];
}
function rateLimit(PDO $pdo): void {
    $ip = clientIp(); $since = time() - 900;
    $st = $pdo->prepare('SELECT COUNT(*) FROM kl_attempts WHERE ip = ? AND at > ?'); $st->execute([$ip, $since]);
    if ((int)$st->fetchColumn() >= 10) fail('Terlalu banyak cubaan. Tunggu 15 minit.', 429);
    $pdo->prepare('INSERT INTO kl_attempts (ip, at) VALUES (?, ?)')->execute([$ip, time()]);
    $pdo->prepare('DELETE FROM kl_attempts WHERE at < ?')->execute([$since]);
}

try {
    $pdo = db();
    $action = $_GET['a'] ?? '';
    $isPost = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
    $catalog = require __DIR__ . '/catalog.php';

    switch ($action) {
        case 'register': {
            if (!$isPost) fail('POST sahaja', 405);
            rateLimit($pdo);
            $b = body();
            $name = trim((string)($b['name'] ?? '')); $pass = (string)($b['password'] ?? '');
            if (!preg_match('/^[A-Za-z0-9_]{3,14}$/', $name)) fail('Nama 3-14 aksara (huruf, nombor, _)');
            if (strlen($pass) < 6 || strlen($pass) > 72) fail('Kata laluan sekurang-kurangnya 6 aksara');
            $st = $pdo->prepare('SELECT 1 FROM kl_players WHERE LOWER(name) = LOWER(?)'); $st->execute([$name]);
            if ($st->fetch()) fail('Nama sudah digunakan');
            $pdo->prepare('INSERT INTO kl_players (name, pass_hash, created_at, last_sync) VALUES (?, ?, ?, ?)')
                ->execute([$name, password_hash($pass, PASSWORD_DEFAULT), time(), time()]);
            $pid = (int)$pdo->lastInsertId();
            $pdo->prepare('INSERT INTO kl_owned (player_id, item) VALUES (?, ?), (?, ?)')->execute([$pid, 'car:asas', $pid, 'finish:kilat']);
            $st = $pdo->prepare('SELECT * FROM kl_players WHERE id = ?'); $st->execute([$pid]);
            out(['ok' => true, 'token' => newSession($pdo, $pid), 'profile' => profile($pdo, $st->fetch())]);
        }
        case 'login': {
            if (!$isPost) fail('POST sahaja', 405);
            rateLimit($pdo);
            $b = body();
            $st = $pdo->prepare('SELECT * FROM kl_players WHERE LOWER(name) = LOWER(?)'); $st->execute([trim((string)($b['name'] ?? ''))]);
            $p = $st->fetch();
            if (!$p || !password_verify((string)($b['password'] ?? ''), $p['pass_hash'])) fail('Nama atau kata laluan salah', 401);
            $pdo->prepare('UPDATE kl_players SET last_sync = ? WHERE id = ?')->execute([time(), $p['id']]);
            out(['ok' => true, 'token' => newSession($pdo, (int)$p['id']), 'profile' => profile($pdo, $p)]);
        }
        case 'me': {
            out(['ok' => true, 'profile' => profile($pdo, authPlayer($pdo))]);
        }
        case 'logout': {
            $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
            if (preg_match('/^Bearer ([a-f0-9]{64})$/', $h, $m)) $pdo->prepare('DELETE FROM kl_sessions WHERE token_hash = ?')->execute([hash('sha256', $m[1])]);
            out(['ok' => true]);
        }
        case 'sync': {
            // Tambah duit/statistik yang diperoleh dalam game. Dihadkan ikut masa
            // supaya tak boleh "cetak duit" melalui permintaan palsu.
            if (!$isPost) fail('POST sahaja', 405);
            $p = authPlayer($pdo); $b = body(); $now = time();
            $elapsed = max(1, min(3600, $now - (int)$p['last_sync']));
            $cap = min(30000, 120 * $elapsed + 1500);
            $earn = max(0, min((int)($b['earn'] ?? 0), $cap));
            $spend = max(0, min((int)($b['spend'] ?? 0), 1000000)); // denda tertangkap dsb.
            $inc = fn($k) => max(0, min((int)(($b['stats'] ?? [])[$k] ?? 0), 5));
            $pdo->prepare('UPDATE kl_players SET money = CASE WHEN money + ? - ? < 0 THEN 0 ELSE money + ? - ? END, races = races + ?, wins = wins + ?, derby_wins = derby_wins + ?, cnr_wins = cnr_wins + ?, last_sync = ? WHERE id = ?')
                ->execute([$earn, $spend, $earn, $spend, $inc('races'), $inc('wins'), $inc('derby'), $inc('cnr'), $now, $p['id']]);
            $st = $pdo->prepare('SELECT * FROM kl_players WHERE id = ?'); $st->execute([$p['id']]);
            out(['ok' => true, 'accepted' => $earn, 'profile' => profile($pdo, $st->fetch())]);
        }
        case 'buy': {
            if (!$isPost) fail('POST sahaja', 405);
            $p = authPlayer($pdo); $b = body();
            [$kind, $key] = array_pad(explode(':', (string)($b['item'] ?? ''), 2), 2, '');
            $table = $kind === 'car' ? 'cars' : ($kind === 'finish' ? 'finish' : null);
            if (!$table || !isset($catalog[$table][$key])) fail('Barang tidak wujud');
            $price = (int)$catalog[$table][$key]; $item = "$kind:$key";
            $pdo->beginTransaction();
            try {
                $st = $pdo->prepare('SELECT 1 FROM kl_owned WHERE player_id = ? AND item = ?'); $st->execute([$p['id'], $item]);
                if ($st->fetch()) { $pdo->rollBack(); fail('Sudah dimiliki'); }
                // tolak duit secara atomik: hanya berjaya jika baki cukup
                $up = $pdo->prepare('UPDATE kl_players SET money = money - ? WHERE id = ? AND money >= ?');
                $up->execute([$price, $p['id'], $price]);
                if ($up->rowCount() !== 1) { $pdo->rollBack(); fail('Duit tidak cukup'); }
                $pdo->prepare('INSERT INTO kl_owned (player_id, item) VALUES (?, ?)')->execute([$p['id'], $item]);
                $pdo->commit();
            } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
            $st = $pdo->prepare('SELECT * FROM kl_players WHERE id = ?'); $st->execute([$p['id']]);
            out(['ok' => true, 'profile' => profile($pdo, $st->fetch())]);
        }
        case 'select': {
            if (!$isPost) fail('POST sahaja', 405);
            $p = authPlayer($pdo); $b = body();
            $car = (string)($b['car'] ?? 'asas'); $finish = (string)($b['finish'] ?? 'kilat'); $color = (string)($b['color'] ?? '#c0392b');
            if (!preg_match('/^#[0-9a-fA-F]{6}$/', $color)) fail('Warna tidak sah');
            $own = $pdo->prepare('SELECT item FROM kl_owned WHERE player_id = ?'); $own->execute([$p['id']]);
            $owned = array_column($own->fetchAll(), 'item');
            if (!in_array("car:$car", $owned, true) || !in_array("finish:$finish", $owned, true)) fail('Belum dibeli');
            $pdo->prepare('UPDATE kl_players SET car = ?, finish = ?, color = ? WHERE id = ?')->execute([$car, $finish, $color, $p['id']]);
            $st = $pdo->prepare('SELECT * FROM kl_players WHERE id = ?'); $st->execute([$p['id']]);
            out(['ok' => true, 'profile' => profile($pdo, $st->fetch())]);
        }
        case 'leaderboard': {
            $cols = ['money' => 'money', 'wins' => 'wins', 'derby' => 'derby_wins', 'cnr' => 'cnr_wins'];
            $col = $cols[$_GET['by'] ?? 'money'] ?? 'money'; // nama lajur dari senarai putih sahaja
            $rows = $pdo->query("SELECT name, money, wins, derby_wins AS derby, cnr_wins AS cnr FROM kl_players ORDER BY $col DESC, id ASC LIMIT 20")->fetchAll();
            out(['ok' => true, 'by' => array_search($col, $cols, true), 'rows' => $rows]);
        }
        default: fail('Tindakan tidak dikenali', 404);
    }
} catch (Throwable $e) {
    error_log('[kota-liar api] ' . $e->getMessage());
    fail('Ralat pelayan', 500);
}
