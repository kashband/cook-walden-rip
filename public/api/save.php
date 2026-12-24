<?php
/**
 * POST {id, record, expected}: replace one plot's record (admins only).
 * `expected` is the record as the editor loaded it, for conflict detection.
 * Responds {record} with the stored (normalized) record.
 */
declare(strict_types=1);
require __DIR__ . '/_lib.php';

$body = require_post_with_csrf();
if (!is_admin()) {
    fail(401, 'Please log in again.');
}
$id = $body['id'] ?? '';
if (!is_string($id) || !preg_match('/^\d{2}-[A-D][1-4]$/', $id)) {
    fail(422, 'Bad plot ID.');
}
if (!is_array($body['record'] ?? null)) {
    fail(422, 'Missing record.');
}
$record = normalize_record($body['record']);
$expected = is_array($body['expected'] ?? null) ? $body['expected'] : null;

$data = save_record($id, $expected, $record);
send_json(200, ['record' => $record, 'updated' => $data['updated']]);
