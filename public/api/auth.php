<?php
/**
 * Admin login.
 *   GET                          -> {admin, configured, csrf}
 *   POST {action:"login", password}
 *   POST {action:"logout"}
 *   POST {action:"setup", password}   only while no password exists yet
 * POSTs need the X-CSRF-Token header from the GET.
 */
declare(strict_types=1);
require __DIR__ . '/_lib.php';

function status(): void
{
    send_json(200, [
        'admin' => is_admin(),
        'configured' => !empty(load_config()['password_hash']),
        'csrf' => csrf_token(),
    ]);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    status();
}

$body = require_post_with_csrf();
$action = $body['action'] ?? '';
$password = is_string($body['password'] ?? null) ? $body['password'] : '';
$config = load_config();

if ($action === 'logout') {
    $_SESSION = [];
    session_regenerate_id(true);
    status();
}

if ($action === 'setup') {
    if (!empty($config['password_hash'])) {
        fail(409, 'A password is already set. Log in instead.');
    }
    if (mb_strlen($password) < 10) {
        fail(422, 'Use at least 10 characters.');
    }
    $config['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
    write_json_file(private_dir() . '/config.json', $config);
    session_regenerate_id(true);
    $_SESSION['admin'] = true;
    status();
}

if ($action === 'login') {
    if (empty($config['password_hash'])) {
        fail(409, 'No admin password is set yet.');
    }
    $attemptsPath = private_dir() . '/login-attempts.json';
    $attempts = array_filter(
        read_json_file($attemptsPath) ?? [],
        fn ($a) => is_array($a) && time() - ($a['since'] ?? 0) <= LOCKOUT_SECONDS,
    );
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $mine = $attempts[$ip] ?? ['count' => 0, 'since' => time()];
    if (time() - $mine['since'] > LOCKOUT_SECONDS) {
        $mine = ['count' => 0, 'since' => time()];
    }
    if ($mine['count'] >= MAX_FAILED_LOGINS) {
        fail(429, 'Too many wrong passwords. Wait 15 minutes and try again.');
    }
    if (!password_verify($password, $config['password_hash'])) {
        $mine['count']++;
        $attempts[$ip] = $mine;
        write_json_file($attemptsPath, $attempts);
        usleep(500000);
        fail(401, 'That password is not right.');
    }
    unset($attempts[$ip]);
    write_json_file($attemptsPath, $attempts);
    session_regenerate_id(true);
    $_SESSION['admin'] = true;
    status();
}

fail(400, 'Unknown action.');
