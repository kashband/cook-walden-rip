<?php
/** GET: the live plot records. Public callers get the filtered public view. */
declare(strict_types=1);
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    fail(405, 'Use GET.');
}
$data = load_records();
if (!is_admin()) {
    $data['records'] = array_map('public_view', $data['records']);
}
send_json(200, ['updated' => $data['updated'] ?? null, 'records' => $data['records']]);
