<?php
// Toolbox/public/api/paintChem/sync_oven_logs.php
// Syncs PAINT_OVEN_LOG (OCR telemetry) into PAINT_CHEM_SHEET_HEADER & PAINT_CHEM_LOG (Stations 10 & 11)
// Supports POST from Toolbox UI (CSRF-protected) and GET/CLI cron execution.

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/logger.php';
require_once __DIR__ . '/oven_sync_helper.php';

$isCli = (php_sapi_name() === 'cli');

if (!$isCli) {
    header('Content-Type: application/json; charset=utf-8');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? 'https://oem.sncformer.com';
    header("Access-Control-Allow-Origin: $origin");
    header("Access-Control-Allow-Credentials: true");
    header("Access-Control-Allow-Methods: POST, OPTIONS");
    header("Access-Control-Allow-Headers: Content-Type, X-CSRF-TOKEN");
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(200);
        exit;
    }

    require_once __DIR__ . '/../../utils/check_auth.php';

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'data' => null, 'message' => 'Method Not Allowed: POST required']);
        exit;
    }

    $clientToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? '';
    $serverToken = $_SESSION['csrf_token'] ?? '';
    if (empty($clientToken) || empty($serverToken) || !hash_equals($serverToken, $clientToken)) {
        http_response_code(403);
        echo json_encode(['success' => false, 'data' => null, 'message' => 'Security Error: CSRF Token mismatch']);
        exit;
    }
}

$rawInput = $isCli ? [] : (json_decode(file_get_contents('php://input'), true) ?? []);
$dateFrom = $_POST['date_from'] ?? $rawInput['date_from'] ?? ($argv[1] ?? date('Y-m-d', strtotime('-1 day')));
$dateTo   = $_POST['date_to']   ?? $rawInput['date_to']   ?? ($argv[2] ?? date('Y-m-d'));

if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
    if (!$isCli) http_response_code(400);
    echo json_encode(['success' => false, 'data' => null, 'message' => 'รูปแบบวันที่ไม่ถูกต้อง']);
    exit;
}

$startTs = strtotime($dateFrom);
$endTs   = min(strtotime($dateTo), strtotime(date('Y-m-d')));
if ($startTs === false || $endTs === false || $startTs > $endTs || (($endTs - $startTs) / 86400) > 31) {
    if (!$isCli) http_response_code(400);
    echo json_encode(['success' => false, 'data' => null, 'message' => 'ช่วงวันที่ไม่ถูกต้องหรือไม่เกิน 31 วันต่อครั้ง']);
    exit;
}

try {
    $userId = $isCli ? null : ($_SESSION['user']['id'] ?? null);

    $totalSlots = 0;
    $totalParams = 0;
    $details = [];

    for ($cur = $startTs; $cur <= $endTs; $cur += 86400) {
        $d = date('Y-m-d', $cur);
        foreach (['DAY', 'NIGHT'] as $shift) {
            $res = syncOvenDataForShift($pdo, $d, $shift, $userId);
            $totalSlots  += (int)($res['synced_slots'] ?? 0);
            $totalParams += (int)($res['updated_params'] ?? 0);
            if (($res['synced_slots'] ?? 0) > 0) {
                $details[] = ['date' => $d, 'shift' => $shift, 'slots' => $res['synced_slots'], 'params' => $res['updated_params']];
            }
        }
    }

    writeLog(
        $pdo,
        'SYNC',
        'PAINT_CHEM',
        "{$dateFrom}_{$dateTo}",
        null,
        ['synced_slots' => $totalSlots, 'updated_params' => $totalParams],
        "Sync IIoT oven logs ({$dateFrom} to {$dateTo})"
    );

    echo json_encode([
        'success' => true,
        'data' => [
            'date_from'      => $dateFrom,
            'date_to'        => $dateTo,
            'synced_slots'   => $totalSlots,
            'updated_params' => $totalParams,
            'details'        => $details,
        ],
        'message' => $totalParams > 0
            ? "ซิงค์ข้อมูลเตาอบ & สายพานสำเร็จ {$totalSlots} สล็อต ({$totalParams} ค่า)"
            : 'ข้อมูลเตาอบ & สายพานในระบบครบถ้วนอยู่แล้ว',
    ]);
} catch (Exception $e) {
    writeErrorLog($pdo, 'PAINT_CHEM', $e->getMessage(), [
        'endpoint'  => 'sync_oven_logs',
        'date_from' => $dateFrom,
        'date_to'   => $dateTo,
    ]);
    if (!$isCli) http_response_code(500);
    echo json_encode(['success' => false, 'data' => null, 'message' => 'เกิดข้อผิดพลาดในการซิงค์ข้อมูลเตาอบ']);
}
