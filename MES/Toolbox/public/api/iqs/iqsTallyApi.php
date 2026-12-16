<?php
/**
 * IQS 100% Tally Inspection API (Assembly & Paint)
 * Path: Toolbox/public/api/iqs/iqsTallyApi.php
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');

date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';

const SUPPORTED_LINES = ['ASSEMBLY', 'PAINT'];
const DEFAULT_DOC_NOS = [
    'ASSEMBLY' => 'IQS-OTI-ASM-001',
    'PAINT'    => 'IQS-OTI-PNT-001',
];
const SLOTS_DAY = [
    '08.00-09.00', '09.01-10.00', '10.16-11.00', '11.01-12.00',
    '13.00-14.00', '14.01-15.00', '15.16-16.00', '16.01-17.00',
    '17.30-18.30', '18.31-19.30', '19.31-20.00',
];
const SLOTS_NIGHT = [
    '20.00-21.00', '21.01-22.00', '22.16-23.00', '23.01-00.00',
    '01.00-02.00', '02.01-03.00', '03.16-04.00', '04.01-05.00',
    '05.30-06.30', '06.31-07.30', '07.31-08.00',
];

function iqsJsonSuccess($data = null, string $message = 'OK'): void {
    echo json_encode([
        'success' => true,
        'data'    => $data,
        'message' => $message,
    ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function iqsJsonError(string $message, int $httpCode = 400, $data = null): void {
    http_response_code($httpCode);
    echo json_encode([
        'success' => false,
        'data'    => $data,
        'message' => $message,
    ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function normalizeLineCode(string $raw): string {
    $line = strtoupper(trim($raw));
    if (!in_array($line, SUPPORTED_LINES, true)) {
        iqsJsonError('ไม่รองรับไลน์ผลิตที่ระบุ (ต้องเป็น ASSEMBLY หรือ PAINT)', 400);
    }
    return $line;
}

function normalizeShift(string $raw, bool $allowAll = false): string {
    $shift = strtoupper(trim($raw));
    $valid = $allowAll ? ['ALL', 'DAY', 'NIGHT'] : ['DAY', 'NIGHT'];
    if (!in_array($shift, $valid, true)) {
        iqsJsonError('ค่ากะการทำงานไม่ถูกต้อง (ต้องเป็น DAY หรือ NIGHT)', 400);
    }
    return $shift;
}

function validateProdDate(string $raw, bool $allowEmpty = false): string {
    $d = trim($raw);
    if ($d === '' && $allowEmpty) {
        return '';
    }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) {
        iqsJsonError('รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)', 400);
    }
    return $d;
}

function canManageDefectMaster(): bool {
    return hasRole(['admin', 'creator', 'manager', 'supervisor', 'qa', 'qc']);
}

function decodeJsonArray(?string $raw): array {
    if ($raw === null || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getSlotLabels(string $shift): array {
    return $shift === 'NIGHT' ? SLOTS_NIGHT : SLOTS_DAY;
}

function sanitizeOtherNotes($rawNotes): array {
    if (!is_array($rawNotes)) {
        return [];
    }
    $clean = [];
    $seen = [];
    foreach ($rawNotes as $idx => $item) {
        if (count($clean) >= 30) break;
        if (!is_array($item)) continue;
        $code = preg_replace('/[^A-Za-z0-9_-]/', '', trim((string)($item['code'] ?? '')));
        if ($code === '') {
            $code = 'OTH-' . ($idx + 1);
        }
        $code = substr($code, 0, 20);
        if (isset($seen[$code])) continue;
        $seen[$code] = true;
        $name = mb_substr(trim((string)($item['name'] ?? '')), 0, 120, 'UTF-8');
        $clean[] = ['code' => $code, 'name' => $name];
    }
    return $clean;
}

function sanitizeSlotsInput($rawSlots, string $shift): array {
    $labels = getSlotLabels($shift);
    $slots = [];
    $totalQty = 0;
    $totalDefects = 0;

    for ($i = 0; $i < 11; $i++) {
        $src = is_array($rawSlots[$i] ?? null) ? $rawSlots[$i] : [];
        $qty = max(0, min(1000000, intval($src['qty_inspected'] ?? 0)));
        $loc03 = mb_substr(trim((string)($src['loc_03'] ?? '')), 0, 200, 'UTF-8');
        $loc04 = mb_substr(trim((string)($src['loc_04'] ?? '')), 0, 200, 'UTF-8');

        $defects = [];
        $slotDefSum = 0;
        if (is_array($src['defects'] ?? null)) {
            foreach ($src['defects'] as $k => $v) {
                $code = preg_replace('/[^A-Za-z0-9_-]/', '', trim((string)$k));
                if ($code === '') continue;
                $cnt = max(0, min(100000, intval($v)));
                if ($cnt > 0) {
                    $defects[substr($code, 0, 20)] = $cnt;
                    $slotDefSum += $cnt;
                }
            }
        }

        $totalQty += $qty;
        $totalDefects += $slotDefSum;

        $slots[] = [
            'slot_index'    => $i,
            'slot_label'    => $labels[$i],
            'qty_inspected' => $qty,
            'defect_total'  => $slotDefSum,
            'defects'       => $defects,
            'loc_03'        => $loc03,
            'loc_04'        => $loc04,
        ];
    }

    $defectPct = $totalQty > 0 ? round(($totalDefects / $totalQty) * 100, 3) : 0.0;
    return [
        'slots'           => $slots,
        'total_inspected' => $totalQty,
        'total_defects'   => $totalDefects,
        'defect_pct'      => $defectPct,
    ];
}

function formatSheetRow(array $sheetRow, array $slotRows): array {
    $labels = getSlotLabels($sheetRow['shift']);
    $slotMap = [];
    foreach ($slotRows as $sr) {
        $slotMap[(int)$sr['slot_index']] = $sr;
    }

    $formattedSlots = [];
    for ($i = 0; $i < 11; $i++) {
        $sr = $slotMap[$i] ?? null;
        $formattedSlots[] = [
            'slot_index'    => $i,
            'slot_label'    => $sr ? $sr['slot_label'] : $labels[$i],
            'qty_inspected' => $sr ? (int)$sr['qty_inspected'] : 0,
            'defect_total'  => $sr ? (int)$sr['defect_total'] : 0,
            'defects'       => $sr ? decodeJsonArray($sr['defects_json']) : new stdClass(),
            'loc_03'        => $sr ? (string)($sr['loc_03'] ?? '') : '',
            'loc_04'        => $sr ? (string)($sr['loc_04'] ?? '') : '',
        ];
    }

    return [
        'sheet_id'        => (int)$sheetRow['sheet_id'],
        'line_code'       => (string)$sheetRow['line_code'],
        'doc_no'          => (string)$sheetRow['doc_no'],
        'prod_date'       => substr((string)$sheetRow['prod_date'], 0, 10),
        'shift'           => (string)$sheetRow['shift'],
        'sheet_no'        => (int)$sheetRow['sheet_no'],
        'model_no'        => (string)($sheetRow['model_no'] ?? ''),
        'po_no'           => (string)($sheetRow['po_no'] ?? ''),
        'inspectors'      => (string)($sheetRow['inspectors'] ?? ''),
        'warn_pct'        => (float)$sheetRow['warn_pct'],
        'other_notes'     => sanitizeOtherNotes(decodeJsonArray($sheetRow['other_notes_json'] ?? null)),
        'total_inspected' => (int)$sheetRow['total_inspected'],
        'total_defects'   => (int)$sheetRow['total_defects'],
        'defect_pct'      => (float)$sheetRow['defect_pct'],
        'updated_at'      => (string)($sheetRow['updated_at'] ?? ''),
        'slots'           => $formattedSlots,
    ];
}

function fetchDefectCodes(PDO $pdo, string $lineCode, bool $includeInactive = false): array {
    $sql = "SELECT defect_id, line_code, defect_code, name_th, name_zh, name_en, sort_order, is_active
            FROM dbo.IQS_TALLY_DEFECT_CODES
            WHERE line_code = ?";
    if (!$includeInactive) {
        $sql .= " AND is_active = 1";
    }
    $sql .= " ORDER BY sort_order ASC, defect_code ASC";

    $stmt = $pdo->prepare($sql);
    $stmt->execute([$lineCode]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    return array_map(static function ($r) {
        return [
            'defect_id'   => (int)$r['defect_id'],
            'line_code'   => (string)$r['line_code'],
            'defect_code' => (string)$r['defect_code'],
            'name_th'     => (string)$r['name_th'],
            'name_zh'     => (string)$r['name_zh'],
            'name_en'     => (string)$r['name_en'],
            'sort_order'  => (int)$r['sort_order'],
            'is_active'   => (bool)$r['is_active'],
        ];
    }, $rows);
}

function fetchSheetByKey(PDO $pdo, string $lineCode, string $prodDate, string $shift, int $sheetNo): ?array {
    $stmt = $pdo->prepare("
        SELECT TOP 1 sheet_id, line_code, doc_no, prod_date, shift, sheet_no,
               model_no, po_no, inspectors, warn_pct, other_notes_json,
               total_inspected, total_defects, defect_pct, updated_at
        FROM dbo.IQS_TALLY_SHEETS
        WHERE line_code = ? AND prod_date = ? AND shift = ? AND sheet_no = ?
    ");
    $stmt->execute([$lineCode, $prodDate, $shift, $sheetNo]);
    $sheet = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$sheet) {
        return null;
    }

    $stmtSlots = $pdo->prepare("
        SELECT slot_index, slot_label, qty_inspected, defect_total, defects_json, loc_03, loc_04
        FROM dbo.IQS_TALLY_SLOTS
        WHERE sheet_id = ?
        ORDER BY slot_index ASC
    ");
    $stmtSlots->execute([(int)$sheet['sheet_id']]);
    $slotRows = $stmtSlots->fetchAll(PDO::FETCH_ASSOC);

    return formatSheetRow($sheet, $slotRows);
}

function fetchSheetsWithSlots(PDO $pdo, string $lineCode, string $from, string $to, string $shift, string $model): array {
    $where = ["line_code = ?"];
    $params = [$lineCode];

    if ($from !== '') {
        $where[] = "prod_date >= ?";
        $params[] = $from;
    }
    if ($to !== '') {
        $where[] = "prod_date <= ?";
        $params[] = $to;
    }
    if ($shift !== 'ALL') {
        $where[] = "shift = ?";
        $params[] = $shift;
    }
    if ($model !== '') {
        if ($model === '__NO_MODEL__') {
            $where[] = "(model_no IS NULL OR LTRIM(RTRIM(model_no)) = '')";
        } else {
            $where[] = "model_no = ?";
            $params[] = $model;
        }
    }

    $sql = "
        SELECT TOP 500 sheet_id, line_code, doc_no, prod_date, shift, sheet_no,
               model_no, po_no, inspectors, warn_pct, other_notes_json,
               total_inspected, total_defects, defect_pct, updated_at
        FROM dbo.IQS_TALLY_SHEETS
        WHERE " . implode(' AND ', $where) . "
        ORDER BY prod_date DESC, shift ASC, sheet_no ASC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $sheets = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($sheets)) {
        return [];
    }

    $sheetIds = array_map(static fn($s) => (int)$s['sheet_id'], $sheets);
    $placeholders = implode(',', array_fill(0, count($sheetIds), '?'));
    $stmtSlots = $pdo->prepare("
        SELECT sheet_id, slot_index, slot_label, qty_inspected, defect_total, defects_json, loc_03, loc_04
        FROM dbo.IQS_TALLY_SLOTS
        WHERE sheet_id IN ($placeholders)
        ORDER BY sheet_id ASC, slot_index ASC
    ");
    $stmtSlots->execute($sheetIds);
    $allSlots = $stmtSlots->fetchAll(PDO::FETCH_ASSOC);

    $slotsBySheet = [];
    foreach ($allSlots as $sr) {
        $slotsBySheet[(int)$sr['sheet_id']][] = $sr;
    }

    $result = [];
    foreach ($sheets as $s) {
        $sid = (int)$s['sheet_id'];
        $result[] = formatSheetRow($s, $slotsBySheet[$sid] ?? []);
    }
    return $result;
}

// ---------- Parse Request ----------
$rawBody = file_get_contents('php://input');
$jsonBody = [];
if ($rawBody !== false && trim($rawBody) !== '') {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $jsonBody = $decoded;
    }
}
$input = array_merge($_GET, $_POST, $jsonBody);
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

if ($method !== 'GET' && $method !== 'HEAD' && $method !== 'OPTIONS') {
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($input['csrf_token'] ?? '');
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if ($headerToken === '' || $sessionToken === '' || !hash_equals($sessionToken, $headerToken)) {
        iqsJsonError('การตรวจสอบความปลอดภัย (CSRF Token) ไม่ถูกต้อง กรุณารีเฟรชหน้าจอ', 403);
    }
}

$currentUser = $_SESSION['user'] ?? [];
$userId = intval($currentUser['id'] ?? 0);
if ($userId <= 0) {
    iqsJsonError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 401);
}

$action = trim((string)($input['action'] ?? ''));

try {
    switch ($action) {
        case 'bootstrap': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $includeInactive = intval($input['include_inactive'] ?? 0) === 1;
            $defectCodes = fetchDefectCodes($pdo, $lineCode, $includeInactive);

            $stmtModels = $pdo->query("
                SELECT TOP 500 part_no, sku, part_description
                FROM dbo.ITEMS
                WHERE is_active = 1 AND material_type = 'FG'
                ORDER BY part_no ASC
            ");
            $models = $stmtModels->fetchAll(PDO::FETCH_ASSOC);

            iqsJsonSuccess([
                'line_code'         => $lineCode,
                'default_doc_no'    => DEFAULT_DOC_NOS[$lineCode],
                'defect_codes'      => $defectCodes,
                'models'            => $models,
                'can_manage_master' => canManageDefectMaster(),
            ]);
            break;
        }

        case 'get_sheet': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $prodDate = validateProdDate((string)($input['date'] ?? date('Y-m-d')));
            $shift = normalizeShift((string)($input['shift'] ?? 'DAY'));
            $sheetNo = max(1, min(10, intval($input['sheet_no'] ?? 1)));

            $sheet = fetchSheetByKey($pdo, $lineCode, $prodDate, $shift, $sheetNo);
            iqsJsonSuccess(['sheet' => $sheet]);
            break;
        }

        case 'save_sheet': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $prodDate = validateProdDate((string)($input['date'] ?? ''));
            $shift = normalizeShift((string)($input['shift'] ?? 'DAY'));
            $sheetNo = max(1, min(10, intval($input['sheet_no'] ?? 1)));

            $docNo = trim((string)($input['doc_no'] ?? DEFAULT_DOC_NOS[$lineCode]));
            $docNo = substr($docNo !== '' ? $docNo : DEFAULT_DOC_NOS[$lineCode], 0, 50);
            $modelNo = mb_substr(trim((string)($input['model_no'] ?? '')), 0, 120, 'UTF-8');
            $poNo = mb_substr(trim((string)($input['po_no'] ?? '')), 0, 100, 'UTF-8');
            $inspectors = mb_substr(trim((string)($input['inspectors'] ?? '')), 0, 250, 'UTF-8');

            $warnPctRaw = floatval($input['warn_pct'] ?? 3.0);
            if (!is_finite($warnPctRaw) || $warnPctRaw < 0 || $warnPctRaw > 100) {
                $warnPctRaw = 3.0;
            }
            $warnPct = round($warnPctRaw, 2);

            $otherNotes = sanitizeOtherNotes($input['other_notes'] ?? []);
            $otherNotesJson = json_encode($otherNotes, JSON_UNESCAPED_UNICODE);

            $sanitized = sanitizeSlotsInput($input['slots'] ?? [], $shift);
            $oldSheet = fetchSheetByKey($pdo, $lineCode, $prodDate, $shift, $sheetNo);

            $pdo->beginTransaction();

            $stmtFind = $pdo->prepare("
                SELECT sheet_id FROM dbo.IQS_TALLY_SHEETS
                WHERE line_code = ? AND prod_date = ? AND shift = ? AND sheet_no = ?
            ");
            $stmtFind->execute([$lineCode, $prodDate, $shift, $sheetNo]);
            $existingId = $stmtFind->fetchColumn();

            if ($existingId) {
                $sheetId = (int)$existingId;
                $stmtUpd = $pdo->prepare("
                    UPDATE dbo.IQS_TALLY_SHEETS
                    SET doc_no = ?, model_no = ?, po_no = ?, inspectors = ?, warn_pct = ?, other_notes_json = ?,
                        total_inspected = ?, total_defects = ?, defect_pct = ?,
                        updated_by = ?, updated_at = SYSDATETIME()
                    WHERE sheet_id = ?
                ");
                $stmtUpd->execute([
                    $docNo, $modelNo, $poNo, $inspectors, $warnPct, $otherNotesJson,
                    $sanitized['total_inspected'], $sanitized['total_defects'], $sanitized['defect_pct'],
                    $userId, $sheetId,
                ]);
                $auditAction = 'UPDATE';
            } else {
                $stmtIns = $pdo->prepare("
                    INSERT INTO dbo.IQS_TALLY_SHEETS
                        (line_code, doc_no, prod_date, shift, sheet_no, model_no, po_no, inspectors,
                         warn_pct, other_notes_json, total_inspected, total_defects, defect_pct,
                         created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ");
                $stmtIns->execute([
                    $lineCode, $docNo, $prodDate, $shift, $sheetNo, $modelNo, $poNo, $inspectors,
                    $warnPct, $otherNotesJson, $sanitized['total_inspected'],
                    $sanitized['total_defects'], $sanitized['defect_pct'],
                    $userId, $userId,
                ]);
                $sheetId = (int)$pdo->lastInsertId();
                $auditAction = 'CREATE';
            }

            $stmtSlotFind = $pdo->prepare("SELECT slot_id FROM dbo.IQS_TALLY_SLOTS WHERE sheet_id = ? AND slot_index = ?");
            $stmtSlotUpd = $pdo->prepare("
                UPDATE dbo.IQS_TALLY_SLOTS
                SET slot_label = ?, qty_inspected = ?, defect_total = ?, defects_json = ?,
                    loc_03 = ?, loc_04 = ?, updated_by = ?, updated_at = SYSDATETIME()
                WHERE slot_id = ?
            ");
            $stmtSlotIns = $pdo->prepare("
                INSERT INTO dbo.IQS_TALLY_SLOTS
                    (sheet_id, slot_index, slot_label, qty_inspected, defect_total, defects_json, loc_03, loc_04, updated_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            foreach ($sanitized['slots'] as $slot) {
                $defJson = json_encode(empty($slot['defects']) ? new stdClass() : $slot['defects'], JSON_UNESCAPED_UNICODE);
                $stmtSlotFind->execute([$sheetId, $slot['slot_index']]);
                $slotId = $stmtSlotFind->fetchColumn();
                if ($slotId) {
                    $stmtSlotUpd->execute([
                        $slot['slot_label'], $slot['qty_inspected'], $slot['defect_total'], $defJson,
                        $slot['loc_03'], $slot['loc_04'], $userId, (int)$slotId,
                    ]);
                } else {
                    $stmtSlotIns->execute([
                        $sheetId, $slot['slot_index'], $slot['slot_label'], $slot['qty_inspected'],
                        $slot['defect_total'], $defJson, $slot['loc_03'], $slot['loc_04'], $userId,
                    ]);
                }
            }

            $pdo->commit();

            $savedSheet = fetchSheetByKey($pdo, $lineCode, $prodDate, $shift, $sheetNo);
            writeLog(
                $pdo,
                $auditAction,
                'IQS_TALLY',
                $sheetId,
                $oldSheet,
                ['total_inspected' => $sanitized['total_inspected'], 'total_defects' => $sanitized['total_defects'], 'model_no' => $modelNo],
                "Save {$lineCode} {$prodDate} {$shift} #{$sheetNo}"
            );

            iqsJsonSuccess(['sheet' => $savedSheet], 'บันทึกข้อมูลเรียบร้อยแล้ว');
            break;
        }

        case 'reset_sheet': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $prodDate = validateProdDate((string)($input['date'] ?? ''));
            $shift = normalizeShift((string)($input['shift'] ?? 'DAY'));
            $sheetNo = max(1, min(10, intval($input['sheet_no'] ?? 1)));

            $oldSheet = fetchSheetByKey($pdo, $lineCode, $prodDate, $shift, $sheetNo);
            if ($oldSheet) {
                $pdo->beginTransaction();
                $stmtDel = $pdo->prepare("DELETE FROM dbo.IQS_TALLY_SHEETS WHERE sheet_id = ?");
                $stmtDel->execute([$oldSheet['sheet_id']]);
                $pdo->commit();

                writeLog(
                    $pdo,
                    'DELETE',
                    'IQS_TALLY',
                    $oldSheet['sheet_id'],
                    $oldSheet,
                    null,
                    "Reset {$lineCode} {$prodDate} {$shift} #{$sheetNo}"
                );
            }

            iqsJsonSuccess(['reset' => true], 'ล้างข้อมูลใบตรวจเรียบร้อยแล้ว');
            break;
        }

        case 'get_day_sheets': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $prodDate = validateProdDate((string)($input['date'] ?? ''));
            $sheets = fetchSheetsWithSlots($pdo, $lineCode, $prodDate, $prodDate, 'ALL', '');
            iqsJsonSuccess(['sheets' => $sheets]);
            break;
        }

        case 'get_stats': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $from = validateProdDate((string)($input['from'] ?? ''), true);
            $to = validateProdDate((string)($input['to'] ?? ''), true);
            $shift = normalizeShift((string)($input['shift'] ?? 'ALL'), true);
            $model = trim((string)($input['model'] ?? ''));

            $sheets = fetchSheetsWithSlots($pdo, $lineCode, $from, $to, $shift, $model);
            $codes = fetchDefectCodes($pdo, $lineCode, true);
            $codeMap = [];
            foreach ($codes as $c) {
                $codeMap[$c['defect_code']] = $c;
            }

            $totalIns = 0;
            $totalDef = 0;
            $dayAgg = [];
            $defectAgg = [];
            $slotAgg = [];
            $modelSet = [];

            for ($i = 0; $i < 11; $i++) {
                $slotAgg[$i] = ['slot_index' => $i, 'label' => SLOTS_DAY[$i], 'qty' => 0, 'defects' => 0];
            }

            $history = [];
            foreach ($sheets as $s) {
                $totalIns += $s['total_inspected'];
                $totalDef += $s['total_defects'];

                $dKey = $s['prod_date'];
                if (!isset($dayAgg[$dKey])) {
                    $dayAgg[$dKey] = ['date' => $dKey, 'qty' => 0, 'defects' => 0];
                }
                $dayAgg[$dKey]['qty'] += $s['total_inspected'];
                $dayAgg[$dKey]['defects'] += $s['total_defects'];

                $mVal = trim($s['model_no']);
                $modelSet[$mVal !== '' ? $mVal : '__NO_MODEL__'] = $mVal !== '' ? $mVal : '(ไม่ระบุ Model)';

                $otherMap = [];
                foreach ($s['other_notes'] as $on) {
                    $otherMap[$on['code']] = $on['name'];
                }

                foreach ($s['slots'] as $sl) {
                    $idx = (int)$sl['slot_index'];
                    if (isset($slotAgg[$idx])) {
                        $slotAgg[$idx]['qty'] += (int)$sl['qty_inspected'];
                        $slotAgg[$idx]['defects'] += (int)$sl['defect_total'];
                    }
                    $defs = is_array($sl['defects']) ? $sl['defects'] : (array)$sl['defects'];
                    foreach ($defs as $code => $cnt) {
                        $n = (int)$cnt;
                        if ($n <= 0) continue;
                        if (isset($codeMap[$code])) {
                            $aggKey = $code;
                            if (!isset($defectAgg[$aggKey])) {
                                $defectAgg[$aggKey] = [
                                    'key'     => $aggKey,
                                    'code'    => $code,
                                    'name_th' => $codeMap[$code]['name_th'],
                                    'name_zh' => $codeMap[$code]['name_zh'],
                                    'name_en' => $codeMap[$code]['name_en'],
                                    'count'   => 0,
                                ];
                            }
                        } else {
                            $customName = trim((string)($otherMap[$code] ?? ''));
                            $aggKey = 'OTH:' . ($customName !== '' ? $customName : $code);
                            if (!isset($defectAgg[$aggKey])) {
                                $label = $customName !== '' ? $customName : $code;
                                $defectAgg[$aggKey] = [
                                    'key'     => $aggKey,
                                    'code'    => $code,
                                    'name_th' => $label,
                                    'name_zh' => $label,
                                    'name_en' => $label,
                                    'count'   => 0,
                                ];
                            }
                        }
                        $defectAgg[$aggKey]['count'] += $n;
                    }
                }

                $history[] = [
                    'sheet_id'        => $s['sheet_id'],
                    'prod_date'       => $s['prod_date'],
                    'shift'           => $s['shift'],
                    'sheet_no'        => $s['sheet_no'],
                    'model_no'        => $s['model_no'],
                    'po_no'           => $s['po_no'],
                    'inspectors'      => $s['inspectors'],
                    'warn_pct'        => $s['warn_pct'],
                    'total_inspected' => $s['total_inspected'],
                    'total_defects'   => $s['total_defects'],
                    'defect_pct'      => $s['defect_pct'],
                ];
            }

            ksort($dayAgg);
            $dailyTrend = array_values(array_map(static function ($d) {
                $d['pct'] = $d['qty'] > 0 ? round(($d['defects'] / $d['qty']) * 100, 2) : 0;
                return $d;
            }, $dayAgg));

            usort($defectAgg, static fn($a, $b) => $b['count'] <=> $a['count'] ?: strcmp($a['code'], $b['code']));
            $topDefects = array_slice($defectAgg, 0, 10);

            $slotTrend = array_values(array_map(static function ($sl) {
                $sl['pct'] = $sl['qty'] > 0 ? round(($sl['defects'] / $sl['qty']) * 100, 2) : 0;
                return $sl;
            }, $slotAgg));

            $modelOptions = [];
            foreach ($modelSet as $val => $label) {
                $modelOptions[] = ['value' => $val, 'label' => $label];
            }

            iqsJsonSuccess([
                'summary' => [
                    'total_inspected' => $totalIns,
                    'total_defects'   => $totalDef,
                    'defect_pct'      => $totalIns > 0 ? round(($totalDef / $totalIns) * 100, 2) : null,
                    'sheet_count'     => count($sheets),
                ],
                'daily_trend'   => $dailyTrend,
                'top_defects'   => $topDefects,
                'slot_trend'    => $slotTrend,
                'model_options' => $modelOptions,
                'history'       => $history,
            ]);
            break;
        }

        case 'get_export_detail': {
            $lineCode = normalizeLineCode((string)($input['line'] ?? 'ASSEMBLY'));
            $from = validateProdDate((string)($input['from'] ?? ''), true);
            $to = validateProdDate((string)($input['to'] ?? ''), true);
            $shift = normalizeShift((string)($input['shift'] ?? 'ALL'), true);
            $model = trim((string)($input['model'] ?? ''));

            $sheets = fetchSheetsWithSlots($pdo, $lineCode, $from, $to, $shift, $model);
            $codes = fetchDefectCodes($pdo, $lineCode, true);

            iqsJsonSuccess([
                'line_code'    => $lineCode,
                'defect_codes' => $codes,
                'sheets'       => $sheets,
            ]);
            break;
        }

        case 'save_defect_code': {
            if (!canManageDefectMaster()) {
                iqsJsonError('เฉพาะ Admin / Creator / Manager / Supervisor / QA / QC เท่านั้นที่แก้ไขรหัส Defect ได้', 403);
            }

            $lineCode = normalizeLineCode((string)($input['line_code'] ?? $input['line'] ?? 'ASSEMBLY'));
            $defectCode = preg_replace('/[^A-Za-z0-9_-]/', '', trim((string)($input['defect_code'] ?? '')));
            if ($defectCode === '' || strlen($defectCode) > 10) {
                iqsJsonError('รหัส Defect ไม่ถูกต้อง (ต้องยาว 1-10 ตัวอักษร)', 400);
            }
            $nameTh = mb_substr(trim((string)($input['name_th'] ?? '')), 0, 200, 'UTF-8');
            $nameZh = mb_substr(trim((string)($input['name_zh'] ?? '')), 0, 200, 'UTF-8');
            $nameEn = mb_substr(trim((string)($input['name_en'] ?? '')), 0, 200, 'UTF-8');
            if ($nameTh === '' || $nameZh === '' || $nameEn === '') {
                iqsJsonError('กรุณาระบุชื่อ Defect ให้ครบทั้ง 3 ภาษา (ไทย / จีน / อังกฤษ)', 400);
            }
            $sortOrder = intval($input['sort_order'] ?? (is_numeric($defectCode) ? intval($defectCode) : 999));
            $isActive = intval($input['is_active'] ?? 1) === 1 ? 1 : 0;

            $stmtFind = $pdo->prepare("
                SELECT defect_id, line_code, defect_code, name_th, name_zh, name_en, sort_order, is_active
                FROM dbo.IQS_TALLY_DEFECT_CODES
                WHERE line_code = ? AND defect_code = ?
            ");
            $stmtFind->execute([$lineCode, $defectCode]);
            $existing = $stmtFind->fetch(PDO::FETCH_ASSOC);

            $pdo->beginTransaction();
            if ($existing) {
                $stmtUpd = $pdo->prepare("
                    UPDATE dbo.IQS_TALLY_DEFECT_CODES
                    SET name_th = ?, name_zh = ?, name_en = ?, sort_order = ?, is_active = ?, updated_at = SYSDATETIME()
                    WHERE defect_id = ?
                ");
                $stmtUpd->execute([$nameTh, $nameZh, $nameEn, $sortOrder, $isActive, (int)$existing['defect_id']]);
                $defectId = (int)$existing['defect_id'];
                $auditAction = 'UPDATE';
            } else {
                $stmtIns = $pdo->prepare("
                    INSERT INTO dbo.IQS_TALLY_DEFECT_CODES
                        (line_code, defect_code, name_th, name_zh, name_en, sort_order, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ");
                $stmtIns->execute([$lineCode, $defectCode, $nameTh, $nameZh, $nameEn, $sortOrder, $isActive]);
                $defectId = (int)$pdo->lastInsertId();
                $auditAction = 'CREATE';
            }
            $pdo->commit();

            $newData = [
                'line_code'   => $lineCode,
                'defect_code' => $defectCode,
                'name_th'     => $nameTh,
                'name_zh'     => $nameZh,
                'name_en'     => $nameEn,
                'sort_order'  => $sortOrder,
                'is_active'   => (bool)$isActive,
            ];
            writeLog($pdo, $auditAction, 'IQS_DEFECT_MASTER', $defectId, $existing ?: null, $newData, "{$auditAction} defect {$lineCode}:{$defectCode}");

            $codes = fetchDefectCodes($pdo, $lineCode, true);
            iqsJsonSuccess(['defect_codes' => $codes], 'บันทึกรหัส Defect เรียบร้อยแล้ว');
            break;
        }

        default:
            iqsJsonError('ไม่พบ Action ที่ร้องขอ: ' . htmlspecialchars($action, ENT_QUOTES, 'UTF-8'), 400);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if (isset($pdo) && $pdo instanceof PDO) {
        writeErrorLog($pdo, 'IQS_TALLY_API', $e->getMessage(), ['action' => $action, 'input' => $input]);
    }
    iqsJsonError('เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง', 500);
}
