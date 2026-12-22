<?php
// MES/page/paintChem/api/save_slot.php
header('Content-Type: application/json; charset=utf-8');
$origin = $_SERVER['HTTP_ORIGIN'] ?? 'https://oem.sncformer.com';
header("Access-Control-Allow-Origin: $origin");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-CSRF-TOKEN");
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';

$clientToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? '';
$serverToken = $_SESSION['csrf_token'] ?? '';
if (empty($clientToken) || empty($serverToken) || !hash_equals($serverToken, $clientToken)) {
    http_response_code(403);
    echo json_encode(['success' => false, 'data' => null, 'message' => 'Security Error: CSRF Token mismatch']);
    exit;
}

const PARAM_STANDARDS = [
    'F_Al'         => ['min' => 10.0,  'max' => 14.0],
    'Temperature'  => ['min' => 25.0,  'max' => 35.0],
    'Pressure'     => ['min' => 0.4,   'max' => 0.8],
    'Conta_WR1'    => ['min' => null,  'max' => null],
    'Conta_WR2'    => ['min' => null,  'max' => null],
    'pH'           => ['min' => 9.0,   'max' => 11.0],
    'TC'           => ['min' => 2.0,   'max' => 4.0],
    'FA'           => ['min' => 0.3,   'max' => 0.5],
    'TA'           => ['min' => 23.0,  'max' => 27.0],
    'AC'           => ['min' => 2.0,   'max' => 4.0],
    'Conta_WR3'    => ['min' => null,  'max' => null],
    'Conta_WR4'    => ['min' => null,  'max' => null],
    'pH_DI'        => ['min' => null,  'max' => null],
    'EC'           => ['min' => null,  'max' => 300.0],
    'FlowRate'     => ['min' => 1.5,   'max' => null],
    'BakeOvenTemp' => ['min' => 175.0, 'max' => 220.0],
    'DryOvenTemp'  => ['min' => 175.0, 'max' => 220.0],
    'ConveyorSpeed'=> ['min' => 2.5,   'max' => 5.0],
];

function isOutOfRange(string $paramKey, ?float $value): bool {
    if ($value === null) return false;
    if (!array_key_exists($paramKey, PARAM_STANDARDS)) return false;
    ['min' => $min, 'max' => $max] = PARAM_STANDARDS[$paramKey];
    if ($min !== null && $value < $min) return true;
    if ($max !== null && $value > $max) return true;
    return false;
}

function parseNullableFloat($raw): ?float {
    if ($raw === null || $raw === '') return null;
    if (!is_numeric($raw)) return null;
    $val = floatval($raw);
    return is_nan($val) || is_infinite($val) ? null : $val;
}

function parseNullableBool($raw): ?int {
    if ($raw === null || $raw === '') return null;
    if (is_bool($raw)) return $raw ? 1 : 0;
    return ((int)$raw) ? 1 : 0;
}

function isDeadlockException(Throwable $e): bool {
    $code = (string)$e->getCode();
    $msg  = strtolower($e->getMessage());
    return $code === '40001' || strpos($msg, '40001') !== false || strpos($msg, 'deadlock') !== false || strpos($msg, '1205') !== false;
}

$logDate        = trim($_POST['log_date']    ?? '');
$shift          = strtoupper(trim($_POST['shift'] ?? ''));
$timeSlot       = trim($_POST['time_slot']   ?? '');
$userId         = $_SESSION['user']['id'];
$validShifts    = ['DAY', 'NIGHT'];
$validSlotsByShift = [
    'DAY'   => ['08:00-09:00','10:00-11:00','13:00-14:00','15:00-16:00','17:30-18:30','19:30-20:30'],
    'NIGHT' => ['20:00-22:00','22:00-00:00','01:00-03:00','03:00-05:00','05:30-07:00','07:00-08:00'],
];

$errors = [];
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $logDate)) $errors[] = 'Invalid date';
if (!in_array($shift, $validShifts, true))          $errors[] = 'Invalid shift';
if ($shift && !in_array($timeSlot, $validSlotsByShift[$shift] ?? [], true)) $errors[] = 'Invalid time slot';

// Support both Batch Mode (items JSON array) and Single-Item Mode (backward compatible)
$items = [];
$isBatchMode = isset($_POST['items']) && $_POST['items'] !== '';

if ($isBatchMode) {
    $decoded = json_decode((string)$_POST['items'], true);
    if (!is_array($decoded) || empty($decoded)) {
        $errors[] = 'Invalid batch items';
    } else {
        foreach ($decoded as $idx => $rawItem) {
            if (!is_array($rawItem)) {
                $errors[] = "Invalid item at index {$idx}";
                continue;
            }
            $stNo   = intval($rawItem['station_no'] ?? 0);
            $pKey   = trim((string)($rawItem['parameter_key'] ?? ''));
            if ($stNo < 0 || $stNo > 12) $errors[] = "Invalid station at index {$idx}";
            if ($pKey === '')            $errors[] = "Invalid param at index {$idx}";

            $bVal = parseNullableFloat($rawItem['before_value'] ?? null);
            $items[] = [
                'station_no'        => $stNo,
                'parameter_key'     => $pKey,
                'before_value'      => $bVal,
                'after_value'       => parseNullableFloat($rawItem['after_value'] ?? null),
                'chemical_added_kg' => parseNullableFloat($rawItem['chemical_added_kg'] ?? null),
                'is_overflow'       => array_key_exists('is_overflow', $rawItem) ? parseNullableBool($rawItem['is_overflow']) : null,
                'note'              => mb_substr(trim((string)($rawItem['note'] ?? '')), 0, 500, 'UTF-8'),
                'oor'               => isOutOfRange($pKey, $bVal) ? 1 : 0,
            ];
        }
    }
} else {
    $stationNo = intval($_POST['station_no'] ?? 0);
    $paramKey  = trim($_POST['parameter_key'] ?? '');
    if ($stationNo < 0 || $stationNo > 12) $errors[] = 'Invalid station';
    if ($paramKey === '')                  $errors[] = 'Invalid param';

    $bVal = parseNullableFloat($_POST['before_value'] ?? null);
    $items[] = [
        'station_no'        => $stationNo,
        'parameter_key'     => $paramKey,
        'before_value'      => $bVal,
        'after_value'       => parseNullableFloat($_POST['after_value'] ?? null),
        'chemical_added_kg' => parseNullableFloat($_POST['chemical_added_kg'] ?? null),
        'is_overflow'       => isset($_POST['is_overflow']) ? parseNullableBool($_POST['is_overflow']) : null,
        'note'              => mb_substr(trim((string)($_POST['note'] ?? '')), 0, 500, 'UTF-8'),
        'oor'               => isOutOfRange($paramKey, $bVal) ? 1 : 0,
    ];
}

if (!empty($errors)) {
    http_response_code(422);
    echo json_encode(['success' => false, 'data' => null, 'message' => implode(', ', $errors)]);
    exit;
}

$maxAttempts = 3;
$headerId    = null;
$anyOor      = false;

for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
    try {
        $pdo->beginTransaction();

        // Acquire UPDLOCK + HOLDLOCK upfront on header to prevent S->X conversion deadlocks
        $stmtH = $pdo->prepare("
            MERGE dbo.PAINT_CHEM_SHEET_HEADER WITH (UPDLOCK, HOLDLOCK) AS target
            USING (SELECT ? AS log_date, ? AS shift) AS src
                ON target.log_date = src.log_date AND target.shift = src.shift
            WHEN NOT MATCHED THEN
                INSERT (log_date, shift, status) VALUES (src.log_date, src.shift, 'DRAFT');
        ");
        $stmtH->execute([$logDate, $shift]);

        $stmtHeader = $pdo->prepare("
            SELECT header_id, status
            FROM dbo.PAINT_CHEM_SHEET_HEADER WITH (UPDLOCK, HOLDLOCK)
            WHERE log_date = ? AND shift = ?
        ");
        $stmtHeader->execute([$logDate, $shift]);
        $headerRow = $stmtHeader->fetch(PDO::FETCH_ASSOC);
        $headerId  = $headerRow ? (int)$headerRow['header_id'] : null;

        if (!$headerId) {
            throw new RuntimeException('Failed to resolve sheet header');
        }
        if (($headerRow['status'] ?? '') === 'APPROVED') {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['success' => false, 'data' => null, 'message' => 'Approved sheets cannot be edited']);
            exit;
        }

        $headerMap = ['conveyorSpeed' => 'conveyor_speed', 'bakeOven' => 'bake_oven_temp', 'dryOven' => 'dry_oven_temp'];
        $stmtLog = $pdo->prepare("
            MERGE dbo.PAINT_CHEM_LOG WITH (UPDLOCK, HOLDLOCK) AS target
            USING (
                SELECT ? AS header_id, ? AS time_slot, ? AS station_no, ? AS parameter_key
            ) AS src
                ON  target.header_id     = src.header_id
                AND target.time_slot     = src.time_slot
                AND target.station_no    = src.station_no
                AND target.parameter_key = src.parameter_key
            WHEN MATCHED THEN
                UPDATE SET
                    before_value       = ?,
                    after_value        = ?,
                    chemical_added_kg  = ?,
                    is_overflow        = ?,
                    is_out_of_range    = ?,
                    recorded_by        = ?,
                    recorded_at        = GETDATE(),
                    note               = ?
            WHEN NOT MATCHED THEN
                INSERT (header_id, time_slot, station_no, parameter_key,
                        before_value, after_value, chemical_added_kg,
                        is_overflow, is_out_of_range, recorded_by, note)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        ");

        $anyOor = false;
        foreach ($items as $item) {
            if ($item['oor']) $anyOor = true;

            if ($item['station_no'] === 0) {
                if (array_key_exists($item['parameter_key'], $headerMap)) {
                    $dbCol = $headerMap[$item['parameter_key']];
                    $stmtUpdateH = $pdo->prepare("UPDATE dbo.PAINT_CHEM_SHEET_HEADER SET {$dbCol} = ? WHERE header_id = ?");
                    $stmtUpdateH->execute([$item['before_value'], $headerId]);
                }
            } else {
                $stmtLog->execute([
                    $headerId, $timeSlot, $item['station_no'], $item['parameter_key'],
                    $item['before_value'], $item['after_value'], $item['chemical_added_kg'],
                    $item['is_overflow'], $item['oor'], $userId, $item['note'],
                    $headerId, $timeSlot, $item['station_no'], $item['parameter_key'],
                    $item['before_value'], $item['after_value'], $item['chemical_added_kg'],
                    $item['is_overflow'], $item['oor'], $userId, $item['note'],
                ]);
            }
        }

        $stmtTouch = $pdo->prepare("UPDATE dbo.PAINT_CHEM_SHEET_HEADER SET updated_at = GETDATE() WHERE header_id = ?");
        $stmtTouch->execute([$headerId]);
        $pdo->commit();

        echo json_encode([
            'success' => true,
            'data'    => [
                'header_id'       => $headerId,
                'saved_count'     => count($items),
                'is_out_of_range' => $anyOor,
            ],
            'message' => 'Saved',
        ]);
        exit;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if (isDeadlockException($e) && $attempt < $maxAttempts) {
            usleep(80000 * $attempt);
            continue;
        }
        error_log('[paintChem/save_slot] ' . $e->getMessage() . ' on line ' . $e->getLine());
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'data'    => null,
            'message' => 'ไม่สามารถบันทึกข้อมูลได้ชั่วคราว กรุณาลองใหม่อีกครั้ง',
        ]);
        exit;
    }
}
