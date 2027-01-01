<?php
/**
 * Shared helpers for the plot-records API (records.php, auth.php, save.php).
 *
 * Everything mutable lives in a PRIVATE folder outside the web root, so a site
 * deploy (which replaces public_html) can never overwrite it and no browser can
 * download it directly:
 *
 *   <private>/records.json    the live plot records (uploaded once by hand; the
 *                             repo's git-ignored private/records.json is the start copy)
 *   <private>/config.json     {"password_hash": "..."} — created by first-run setup
 *   <private>/backups/        a dated copy of records.json before every save
 *   <private>/changes.log     one JSON line per save: who/when/before/after
 *   <private>/login-attempts.json  failed-login counter (simple lockout)
 *
 * <private> defaults to a "data" folder beside the web root, e.g. on Hostinger
 * /home/uXXXX/domains/kabrastan.rip/data next to .../public_html. Override with
 * the CEMETERY_PRIVATE_DIR environment variable (`npm run dev:api` points it at
 * .dev-data/ so local testing never touches the repo's own data/ folder).
 *
 * To move to MySQL later, only load_records()/save_record() need rewriting.
 */

declare(strict_types=1);

const STATUSES = ['buried', 'occupied', 'vacant', 'unowned', 'bohri', 'other', 'unusable'];
const MAX_TEXT = 120;
const KEEP_BACKUPS = 500;
const MAX_FAILED_LOGINS = 10;
const LOCKOUT_SECONDS = 900;

function private_dir(): string
{
    $dir = getenv('CEMETERY_PRIVATE_DIR');
    if (!$dir) {
        $dir = dirname(rtrim($_SERVER['DOCUMENT_ROOT'] ?? __DIR__ . '/..', '/')) . '/data';
    }
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        fail(500, 'Server storage folder is missing and could not be created.');
    }
    return $dir;
}

function send_json(int $code, array $body): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $code, string $message): void
{
    send_json($code, ['error' => $message]);
}

function read_json_file(string $path): ?array
{
    if (!is_file($path)) {
        return null;
    }
    $data = json_decode((string) file_get_contents($path), true);
    return is_array($data) ? $data : null;
}

/** Write atomically: temp file + rename, so readers never see half a file. */
function write_json_file(string $path, array $data): void
{
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false || file_put_contents($tmp, $json . "\n") === false || !rename($tmp, $path)) {
        @unlink($tmp);
        fail(500, 'Could not write to server storage.');
    }
}

function request_body(): array
{
    $body = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($body)) {
        fail(400, 'Expected a JSON body.');
    }
    return $body;
}

// ---- Sessions & auth -------------------------------------------------------

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = ($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off';
    session_name('cemetery_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
}

function is_admin(): bool
{
    // Don't hand every public visitor a session cookie just to say "no".
    if (session_status() !== PHP_SESSION_ACTIVE && !isset($_COOKIE['cemetery_admin'])) {
        return false;
    }
    start_session();
    return !empty($_SESSION['admin']);
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['csrf'];
}

/** Every state-changing request must be a POST carrying the session's CSRF token. */
function require_post_with_csrf(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fail(405, 'Use POST.');
    }
    $body = request_body();
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sent) || !hash_equals(csrf_token(), $sent)) {
        fail(403, 'Your session expired. Reload the page and try again.');
    }
    return $body;
}

function load_config(): array
{
    return read_json_file(private_dir() . '/config.json') ?? [];
}

// ---- Records ---------------------------------------------------------------

/**
 * Live records. Names never ship with the site, so the first records.json has to
 * be uploaded into the private folder by hand (docs/ADMIN.md).
 */
function load_records(): array
{
    $path = private_dir() . '/records.json';
    if (!is_file($path)) {
        fail(503, 'No records file on the server yet. Upload records.json into the data folder.');
    }
    $data = read_json_file($path);
    if ($data === null || !isset($data['records']) || !is_array($data['records'])) {
        fail(500, 'The records file is damaged. Restore one from the backups folder.');
    }
    return $data;
}

/** What the public may see: owner names only on vacant plots (owner-approved 2026-07-12). */
function public_view(array $record): array
{
    if (($record['status'] ?? '') !== 'vacant') {
        unset($record['owner']);
    }
    return $record;
}

function clean_text($value): string
{
    if (!is_string($value)) {
        return '';
    }
    $value = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $value) ?? '';
    return trim(mb_substr(trim($value), 0, MAX_TEXT));
}

/** Validate an incoming record and normalize it to the stored shape. */
function normalize_record(array $in): array
{
    $status = $in['status'] ?? '';
    if (!in_array($status, STATUSES, true)) {
        fail(422, 'Unknown status.');
    }
    $out = ['status' => $status];

    $owner = clean_text($in['owner'] ?? '');
    if ($owner !== '') {
        $out['owner'] = $owner;
    }

    $person = is_array($in['person'] ?? null) ? $in['person'] : [];
    $name = clean_text($person['name'] ?? '');
    $burial = clean_text($person['burial'] ?? '');
    if ($burial !== '') {
        $d = DateTime::createFromFormat('!Y-m-d', $burial);
        if (!$d || $d->format('Y-m-d') !== $burial) {
            fail(422, 'Burial date must be a real date (YYYY-MM-DD).');
        }
        if ($name === '') {
            fail(422, 'A burial date needs the name of the deceased.');
        }
    }
    if ($name !== '') {
        $out['person'] = ['name' => $name];
        if ($burial !== '') {
            $out['person']['burial'] = $burial;
        }
    }
    return $out;
}

/**
 * Replace one plot's record, holding an exclusive lock for the read-modify-write.
 * $expected is the record as the editor loaded it; if someone else changed the
 * plot since, the save is refused (409) rather than silently overwriting.
 */
function save_record(string $id, ?array $expected, array $record): array
{
    $dir = private_dir();
    $lock = fopen($dir . '/.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        fail(500, 'Could not lock server storage.');
    }
    try {
        $data = load_records();
        if (!array_key_exists($id, $data['records'])) {
            fail(404, "No plot with ID $id.");
        }
        $current = $data['records'][$id];
        if ($expected !== null && $expected != $current) {
            send_json(409, [
                'error' => 'Someone else changed this plot after you opened it. Their version is shown now; make your change again.',
                'record' => $current,
            ]);
        }

        backup_records($dir, $data);
        $data['records'][$id] = $record;
        $data['updated'] = gmdate('c');
        write_json_file($dir . '/records.json', $data);

        file_put_contents($dir . '/changes.log', json_encode([
            'time' => gmdate('c'),
            'id' => $id,
            'before' => $current,
            'after' => $record,
            'ip' => $_SERVER['REMOTE_ADDR'] ?? '',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", FILE_APPEND);

        return $data;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function backup_records(string $dir, array $data): void
{
    $backups = $dir . '/backups';
    if (!is_dir($backups)) {
        mkdir($backups, 0700, true);
    }
    $name = sprintf('%s/records-%s-%s.json', $backups, gmdate('Ymd-His'), bin2hex(random_bytes(2)));
    write_json_file($name, $data);
    $all = glob($backups . '/records-*.json') ?: [];
    sort($all);
    foreach (array_slice($all, 0, max(0, count($all) - KEEP_BACKUPS)) as $old) {
        @unlink($old);
    }
}
