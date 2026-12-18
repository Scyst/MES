<?php
/**
 * IQS Process Inspection API (SPOT / BENDING / PRESS)
 * Path: Toolbox/public/api/iqs/iqsProcessApi.php
 */

if (($_GET['action'] ?? $_REQUEST['action'] ?? '') !== 'view_drawing') {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
}
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');

date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';

const PROC_SUPPORTED = ['PAINT', 'SPOT', 'BENDING', 'PRESS'];
const PROC_DEFAULT_DOCS = [
    'PAINT'   => 'IQS-OTI-PNT-001',
    'SPOT'    => 'IQS-OLY-001',
    'BENDING' => 'IQS-OLY-002',
    'PRESS'   => 'IQS-OLY-003',
];
const PROC_SLOTS_DAY = [
    'START 1', 'START 2',
    '08.00', '09.00', '10.00', '11.00',
    '13.00', '14.00', '15.00', '16.00',
    '17.00', '18.00', '19.00',
];
const PROC_SLOTS_NIGHT = [
    'START 1', 'START 2',
    '20.00', '21.00', '22.00', '23.00',
    '01.00', '02.00', '03.00', '04.00',
    '05.00', '06.00', '07.00',
];
const PROC_SLOTS_LOT_11 = [
    'HEAD 1', 'HEAD 2', 'HEAD 3',
    'CTR 1', 'CTR 2', 'CTR 3',
    'LAST 1', 'LAST 2', 'LAST 3',
    'QC First', 'QC Last',
];
const PROC_SLOTS_PAINT_DAY = [
    'First',
    '08.00', '09.00', '10.00', '11.00',
    '13.00', '14.00', '15.00', '16.00',
    '17.00', '18.00', '19.00',
];
const PROC_SLOTS_PAINT_NIGHT = [
    'First',
    '20.00', '21.00', '22.00', '23.00',
    '01.00', '02.00', '03.00', '04.00',
    '05.00', '06.00', '07.00',
];

function procJsonSuccess($data = null, string $message = 'OK'): void {
    echo json_encode([
        'success' => true,
        'data'    => $data,
        'message' => $message,
    ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function procJsonError(string $message, int $httpCode = 400, $data = null): void {
    http_response_code($httpCode);
    echo json_encode([
        'success' => false,
        'data'    => $data,
        'message' => $message,
    ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function normalizeProcessCode(string $raw): string {
    $p = strtoupper(trim($raw));
    if (!in_array($p, PROC_SUPPORTED, true)) {
        procJsonError('ประเภท Process ไม่ถูกต้อง (ต้องเป็น SPOT, BENDING หรือ PRESS)', 400);
    }
    return $p;
}

function normalizeProcShift(string $raw): string {
    $s = strtoupper(trim($raw));
    if (!in_array($s, ['DAY', 'NIGHT'], true)) {
        procJsonError('ค่ากะการทำงานไม่ถูกต้อง (ต้องเป็น DAY หรือ NIGHT)', 400);
    }
    return $s;
}

function validateProcDate(string $raw, bool $allowEmpty = false): string {
    $d = trim($raw);
    if ($d === '' && $allowEmpty) return '';
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) {
        procJsonError('รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)', 400);
    }
    return $d;
}

function canManageProcTemplates(): bool {
    return hasRole(['admin', 'creator', 'manager', 'supervisor', 'qa', 'qc']);
}

function defaultSamplingModeForProcess(string $processCode): string {
    if ($processCode === 'BENDING' || $processCode === 'PRESS') return 'LOT_11';
    if ($processCode === 'PAINT') return 'PAINT_12';
    return 'HOURLY_13';
}

function normalizeSamplingMode(?string $raw, string $processCode = 'SPOT'): string {
    $m = strtoupper(trim((string)$raw));
    if (in_array($m, ['HOURLY_13', 'LOT_11', 'PAINT_12'], true)) {
        return $m;
    }
    return defaultSamplingModeForProcess($processCode);
}

function procSlotLabelsByMode(string $mode, string $shift): array {
    $m = strtoupper(trim($mode));
    if ($m === 'LOT_11') return PROC_SLOTS_LOT_11;
    if ($m === 'PAINT_12') return $shift === 'NIGHT' ? PROC_SLOTS_PAINT_NIGHT : PROC_SLOTS_PAINT_DAY;
    return $shift === 'NIGHT' ? PROC_SLOTS_NIGHT : PROC_SLOTS_DAY;
}

function procSlotLabels(string $shift): array {
    return $shift === 'NIGHT' ? PROC_SLOTS_NIGHT : PROC_SLOTS_DAY;
}

function sanitizeExtraHeader($raw): array {
    if (!is_array($raw)) return [];
    $fields = ['code_color', 'gloss', 'cross_cut', 'lab_de', 'lot_no', 'remark'];
    $clean = [];
    foreach ($fields as $f) {
        if (isset($raw[$f])) {
            $clean[$f] = mb_substr(trim((string)$raw[$f]), 0, 200, 'UTF-8');
        }
    }
    return $clean;
}

function resolveIqsDrawingsDir(): string {
    $candidates = [
        dirname(__DIR__, 3) . '/MES/MES/uploads',
        dirname(__DIR__, 4) . '/MES/MES/uploads',
        dirname(__DIR__, 4) . '/uploads',
        dirname(__DIR__, 3) . '/uploads',
        dirname(__DIR__, 2) . '/uploads',
    ];
    $base = null;
    foreach ($candidates as $c) {
        if (is_dir($c)) {
            $real = realpath($c);
            $base = $real !== false ? $real : $c;
            break;
        }
    }
    if ($base === null) {
        $fallback = dirname(__DIR__, 4) . '/uploads';
        if (!is_dir($fallback)) {
            @mkdir($fallback, 0755, true);
        }
        $base = realpath($fallback) ?: $fallback;
    }
    $target = $base . DIRECTORY_SEPARATOR . 'iqs_drawings';
    if (!is_dir($target)) {
        @mkdir($target, 0755, true);
    }
    return $target;
}

function findIqsDrawingFile(string $fileName): ?string {
    $safe = basename($fileName);
    if (!preg_match('/^[A-Za-z0-9._-]+$/', $safe)) {
        return null;
    }
    $candidates = [
        resolveIqsDrawingsDir() . DIRECTORY_SEPARATOR . $safe,
        dirname(__DIR__, 3) . '/MES/MES/uploads/iqs_drawings/' . $safe,
        dirname(__DIR__, 4) . '/MES/MES/uploads/iqs_drawings/' . $safe,
        dirname(__DIR__, 4) . '/uploads/iqs_drawings/' . $safe,
        dirname(__DIR__, 2) . '/uploads/iqs_drawings/' . $safe,
    ];
    foreach ($candidates as $path) {
        $real = @realpath($path);
        if ($real !== false && @is_file($real)) {
            return $real;
        }
    }
    return null;
}

function fetchTemplateWithSpecs(PDO $pdo, int $templateId): ?array {
    $stmt = $pdo->prepare("
        SELECT TOP 1 t.template_id, t.process_code, t.doc_no, t.fg_item_id, t.model_no,
               t.part_item_id, t.part_code, t.part_name, t.part_nos, t.dwg_no,
               t.document_id, t.drawing_image_path, t.drawing_note, t.default_machine_id,
               t.sampling_mode, t.is_active, d.file_name AS document_file_name, d.file_type AS document_file_type
        FROM dbo.IQS_PROC_TEMPLATES t
        LEFT JOIN dbo.DOCUMENTS d ON d.id = t.document_id
        WHERE t.template_id = ?
    ");
    $stmt->execute([$templateId]);
    $tpl = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$tpl) return null;

    $stmtSpecs = $pdo->prepare("
        SELECT spec_id, template_id, group_name, item_no, spec_label, limit_text,
               tool_name, input_type, min_val, max_val, pin_x, pin_y, is_ctq, sort_order
        FROM dbo.IQS_PROC_SPEC_ITEMS
        WHERE template_id = ?
        ORDER BY sort_order ASC, spec_id ASC
    ");
    $stmtSpecs->execute([$templateId]);
    $specs = $stmtSpecs->fetchAll(PDO::FETCH_ASSOC);

    $formattedSpecs = array_map(static function ($s) {
        return [
            'spec_id'    => (int)$s['spec_id'],
            'group_name' => (string)$s['group_name'],
            'item_no'    => (string)$s['item_no'],
            'spec_label' => (string)$s['spec_label'],
            'limit_text' => (string)($s['limit_text'] ?? ''),
            'tool_name'  => (string)($s['tool_name'] ?? ''),
            'input_type' => (string)$s['input_type'],
            'min_val'    => $s['min_val'] !== null ? (float)$s['min_val'] : null,
            'max_val'    => $s['max_val'] !== null ? (float)$s['max_val'] : null,
            'pin_x'      => $s['pin_x'] !== null ? (float)$s['pin_x'] : null,
            'pin_y'      => $s['pin_y'] !== null ? (float)$s['pin_y'] : null,
            'is_ctq'     => !empty($s['is_ctq']),
            'sort_order' => (int)$s['sort_order'],
        ];
    }, $specs);

    $samplingMode = normalizeSamplingMode($tpl['sampling_mode'] ?? null, (string)$tpl['process_code']);

    return [
        'template_id'        => (int)$tpl['template_id'],
        'process_code'       => (string)$tpl['process_code'],
        'sampling_mode'      => $samplingMode,
        'slot_count'         => count(procSlotLabelsByMode($samplingMode, 'DAY')),
        'doc_no'             => (string)$tpl['doc_no'],
        'fg_item_id'         => $tpl['fg_item_id'] !== null ? (int)$tpl['fg_item_id'] : null,
        'model_no'           => (string)$tpl['model_no'],
        'part_item_id'       => $tpl['part_item_id'] !== null ? (int)$tpl['part_item_id'] : null,
        'part_code'          => (string)$tpl['part_code'],
        'part_name'          => (string)$tpl['part_name'],
        'part_nos'           => (string)($tpl['part_nos'] ?? ''),
        'dwg_no'             => (string)($tpl['dwg_no'] ?? ''),
        'document_id'        => $tpl['document_id'] !== null ? (int)$tpl['document_id'] : null,
        'document_file_name' => (string)($tpl['document_file_name'] ?? ''),
        'document_file_type' => (string)($tpl['document_file_type'] ?? ''),
        'drawing_image_path' => (string)($tpl['drawing_image_path'] ?? ''),
        'drawing_note'       => (string)($tpl['drawing_note'] ?? ''),
        'default_machine_id' => $tpl['default_machine_id'] !== null ? (int)$tpl['default_machine_id'] : null,
        'is_active'          => (bool)$tpl['is_active'],
        'spec_items'         => $formattedSpecs,
    ];
}

function evaluateSlotResult(array $specItems, array $rawValues): array {
    $cleanValues = [];
    $hasAny = false;
    $hasNg = false;

    foreach ($specItems as $sp) {
        $sid = (string)$sp['spec_id'];
        $raw = $rawValues[$sid] ?? null;
        if ($raw === null || $raw === '') {
            continue;
        }
        $hasAny = true;

        if ($sp['input_type'] === 'PASS_FAIL') {
            $v = strtoupper(trim((string)$raw));
            if ($v === 'OK' || $v === 'NG') {
                $cleanValues[$sid] = $v;
                if ($v === 'NG') $hasNg = true;
            }
        } elseif ($sp['input_type'] === 'NUMBER') {
            $strVal = trim((string)$raw);
            if (is_numeric($strVal)) {
                $num = (float)$strVal;
                $cleanValues[$sid] = $strVal;
                if ($sp['min_val'] !== null && $num < (float)$sp['min_val']) $hasNg = true;
                if ($sp['max_val'] !== null && $num > (float)$sp['max_val']) $hasNg = true;
            }
        } else {
            $cleanValues[$sid] = mb_substr(trim((string)$raw), 0, 200, 'UTF-8');
        }
    }

    $result = 'EMPTY';
    if ($hasAny) {
        $result = $hasNg ? 'NG' : 'OK';
    }
    return ['values' => $cleanValues, 'result' => $result];
}

function formatProcSheet(array $sheetRow, array $slotRows, string $shift, string $samplingMode = 'HOURLY_13'): array {
    $labels = procSlotLabelsByMode($samplingMode, $shift);
    $slotCount = count($labels);
    $slotMap = [];
    foreach ($slotRows as $sr) {
        $slotMap[(int)$sr['slot_index']] = $sr;
    }

    $slots = [];
    for ($i = 0; $i < $slotCount; $i++) {
        $sr = $slotMap[$i] ?? null;
        $vals = [];
        if ($sr && !empty($sr['values_json'])) {
            $dec = json_decode((string)$sr['values_json'], true);
            if (is_array($dec)) $vals = $dec;
        }
        $slots[] = [
            'slot_index'     => $i,
            'slot_label'     => $sr ? (string)$sr['slot_label'] : $labels[$i],
            'values'         => empty($vals) ? new stdClass() : $vals,
            'slot_result'    => $sr ? (string)$sr['slot_result'] : 'EMPTY',
            'inspector_name' => $sr ? (string)($sr['inspector_name'] ?? '') : '',
            'first_saved_at' => $sr && $sr['first_saved_at'] ? (string)$sr['first_saved_at'] : '',
        ];
    }

    $extraHeader = [];
    if (!empty($sheetRow['extra_header_json'])) {
        $decExtra = json_decode((string)$sheetRow['extra_header_json'], true);
        if (is_array($decExtra)) $extraHeader = sanitizeExtraHeader($decExtra);
    }

    return [
        'sheet_id'        => (int)$sheetRow['sheet_id'],
        'template_id'     => (int)$sheetRow['template_id'],
        'process_code'    => (string)$sheetRow['process_code'],
        'sampling_mode'   => $samplingMode,
        'prod_date'       => substr((string)$sheetRow['prod_date'], 0, 10),
        'shift'           => (string)$sheetRow['shift'],
        'page_no'         => (int)$sheetRow['page_no'],
        'work_order_no'   => (string)($sheetRow['work_order_no'] ?? ''),
        'po_no'           => (string)($sheetRow['po_no'] ?? ''),
        'qty_total'       => (int)$sheetRow['qty_total'],
        'qty_ok'          => (int)$sheetRow['qty_ok'],
        'qty_ng'          => (int)$sheetRow['qty_ng'],
        'machine_id'      => $sheetRow['machine_id'] !== null ? (int)$sheetRow['machine_id'] : null,
        'machine_name'    => (string)($sheetRow['machine_name'] ?? ''),
        'operator_name'   => (string)($sheetRow['operator_name'] ?? ''),
        'qc_name'         => (string)($sheetRow['qc_name'] ?? ''),
        'qc_approved_by'  => (string)($sheetRow['qc_approved_by'] ?? ''),
        'sup_approved_by' => (string)($sheetRow['sup_approved_by'] ?? ''),
        'extra_header'    => empty($extraHeader) ? new stdClass() : $extraHeader,
        'checked_slots'   => (int)$sheetRow['checked_slots'],
        'ok_slots'        => (int)$sheetRow['ok_slots'],
        'ng_slots'        => (int)$sheetRow['ng_slots'],
        'overall_result'  => (string)$sheetRow['overall_result'],
        'updated_at'      => (string)($sheetRow['updated_at'] ?? ''),
        'slots'           => $slots,
    ];
}

function fetchProcSheet(PDO $pdo, int $templateId, string $prodDate, string $shift, int $pageNo): ?array {
    $stmt = $pdo->prepare("
        SELECT TOP 1 s.*, t.sampling_mode
        FROM dbo.IQS_PROC_SHEETS s
        LEFT JOIN dbo.IQS_PROC_TEMPLATES t ON t.template_id = s.template_id
        WHERE s.template_id = ? AND s.prod_date = ? AND s.shift = ? AND s.page_no = ?
    ");
    $stmt->execute([$templateId, $prodDate, $shift, $pageNo]);
    $sheet = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$sheet) return null;

    $stmtSlots = $pdo->prepare("
        SELECT * FROM dbo.IQS_PROC_SLOT_LOGS
        WHERE sheet_id = ?
        ORDER BY slot_index ASC
    ");
    $stmtSlots->execute([(int)$sheet['sheet_id']]);
    $slotRows = $stmtSlots->fetchAll(PDO::FETCH_ASSOC);
    $samplingMode = normalizeSamplingMode($sheet['sampling_mode'] ?? null, (string)$sheet['process_code']);
    return formatProcSheet($sheet, $slotRows, $shift, $samplingMode);
}

// ---------- Parse Request ----------
$rawBody = file_get_contents('php://input');
$jsonBody = [];
if ($rawBody !== false && trim($rawBody) !== '') {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) $jsonBody = $decoded;
}
$input = array_merge($_GET, $_POST, $jsonBody);
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

if ($method !== 'GET' && $method !== 'HEAD' && $method !== 'OPTIONS') {
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($input['csrf_token'] ?? '');
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if ($headerToken === '' || $sessionToken === '' || !hash_equals($sessionToken, $headerToken)) {
        procJsonError('การตรวจสอบความปลอดภัย (CSRF Token) ไม่ถูกต้อง กรุณารีเฟรชหน้าจอ', 403);
    }
}

$currentUser = $_SESSION['user'] ?? [];
$userId = intval($currentUser['id'] ?? 0);
if ($userId <= 0) {
    procJsonError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 401);
}

$action = trim((string)($input['action'] ?? ''));

try {
    switch ($action) {
        case 'view_drawing': {
            $file = (string)($input['file'] ?? '');
            $found = findIqsDrawingFile($file);
            if ($found === null) {
                http_response_code(404);
                exit('Drawing image not found');
            }
            $ext = strtolower(pathinfo($found, PATHINFO_EXTENSION));
            $mimeMap = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
            $mime = $mimeMap[$ext] ?? 'application/octet-stream';
            if (class_exists('finfo')) {
                $finfo = new finfo(FILEINFO_MIME_TYPE);
                $det = $finfo->file($found);
                if (is_string($det) && strpos($det, 'image/') === 0) $mime = $det;
            }
            header('Content-Type: ' . $mime);
            header('Content-Length: ' . filesize($found));
            header('Cache-Control: private, max-age=3600');
            readfile($found);
            exit;
        }

        case 'bootstrap': {
            $processCode = normalizeProcessCode((string)($input['process'] ?? 'SPOT'));
            $prodDate = validateProcDate((string)($input['date'] ?? date('Y-m-d')));
            $shift = normalizeProcShift((string)($input['shift'] ?? 'DAY'));
            $pageNo = max(1, min(20, intval($input['page_no'] ?? 1)));

            $stmtTpl = $pdo->prepare("
                SELECT t.template_id, t.process_code, t.doc_no, t.fg_item_id, t.model_no,
                       t.part_item_id, t.part_code, t.part_name, t.part_nos, t.dwg_no,
                       t.document_id, t.drawing_image_path, t.drawing_note, t.default_machine_id,
                       t.sampling_mode,
                       COALESCE(s.overall_result, 'EMPTY') AS status_today,
                       COALESCE(s.checked_slots, 0) AS checked_slots_today
                FROM dbo.IQS_PROC_TEMPLATES t
                LEFT JOIN dbo.IQS_PROC_SHEETS s
                  ON s.template_id = t.template_id
                 AND s.prod_date = ?
                 AND s.shift = ?
                 AND s.page_no = ?
                WHERE t.process_code = ? AND t.is_active = 1
                ORDER BY t.model_no ASC, t.part_name ASC
            ");
            $stmtTpl->execute([$prodDate, $shift, $pageNo, $processCode]);
            $templates = $stmtTpl->fetchAll(PDO::FETCH_ASSOC);
            foreach ($templates as &$tplItem) {
                $mode = normalizeSamplingMode($tplItem['sampling_mode'] ?? null, (string)$tplItem['process_code']);
                $tplItem['sampling_mode'] = $mode;
                $tplItem['slot_count'] = count(procSlotLabelsByMode($mode, $shift));
            }
            unset($tplItem);

            $fgModels = $pdo->query("
                SELECT TOP 200 item_id, part_no, sku, part_description
                FROM dbo.ITEMS
                WHERE is_active = 1 AND material_type = 'FG'
                ORDER BY part_no ASC
            ")->fetchAll(PDO::FETCH_ASSOC);

            $machines = $pdo->query("
                SELECT TOP 300 machine_id, machine_code, machine_name, line, machine_type
                FROM dbo.PE_MACHINES
                WHERE is_active = 1
                ORDER BY line ASC, machine_code ASC
            ")->fetchAll(PDO::FETCH_ASSOC);

            $drawings = $pdo->query("
                SELECT TOP 400 id, file_name, category, file_type
                FROM dbo.DOCUMENTS
                WHERE category LIKE '%Drawing%' OR category LIKE '%QA/%'
                ORDER BY category ASC, file_name ASC
            ")->fetchAll(PDO::FETCH_ASSOC);

            procJsonSuccess([
                'process_code'         => $processCode,
                'default_doc_no'       => PROC_DEFAULT_DOCS[$processCode],
                'templates'            => $templates,
                'fg_models'            => $fgModels,
                'machines'             => $machines,
                'drawings'             => $drawings,
                'can_manage_templates' => canManageProcTemplates(),
            ]);
            break;
        }

        case 'get_bom_parts': {
            $fgItemId = intval($input['fg_item_id'] ?? 0);
            if ($fgItemId <= 0) {
                procJsonSuccess(['parts' => []]);
            }
            $stmt = $pdo->prepare("
                SELECT DISTINCT c.item_id, c.part_no, c.part_description, c.material_type
                FROM dbo.PRODUCT_BOM b
                INNER JOIN dbo.ITEMS c ON c.item_id = b.component_item_id
                WHERE b.fg_item_id = ? AND c.is_active = 1
                ORDER BY c.material_type DESC, c.part_no ASC
            ");
            $stmt->execute([$fgItemId]);
            $parts = $stmt->fetchAll(PDO::FETCH_ASSOC);
            procJsonSuccess(['parts' => $parts]);
            break;
        }

        case 'get_template': {
            $templateId = intval($input['template_id'] ?? 0);
            if ($templateId <= 0) {
                procJsonError('template_id ไม่ถูกต้อง', 400);
            }
            $tpl = fetchTemplateWithSpecs($pdo, $templateId);
            if (!$tpl) {
                procJsonError('ไม่พบ Template ที่ระบุ', 404);
            }
            procJsonSuccess(['template' => $tpl]);
            break;
        }

        case 'save_template': {
            if (!canManageProcTemplates()) {
                procJsonError('เฉพาะ QA / QC / Supervisor / Manager / Admin เท่านั้นที่ตั้งค่า Template ได้', 403);
            }
            $templateId = intval($input['template_id'] ?? 0);
            $processCode = normalizeProcessCode((string)($input['process_code'] ?? 'SPOT'));
            $docNo = substr(trim((string)($input['doc_no'] ?? PROC_DEFAULT_DOCS[$processCode])) ?: PROC_DEFAULT_DOCS[$processCode], 0, 50);
            $fgItemId = intval($input['fg_item_id'] ?? 0) ?: null;
            $modelNo = mb_substr(trim((string)($input['model_no'] ?? '')), 0, 120, 'UTF-8');
            $partItemId = intval($input['part_item_id'] ?? 0) ?: null;
            $partCode = mb_substr(trim((string)($input['part_code'] ?? '')), 0, 100, 'UTF-8');
            $partName = mb_substr(trim((string)($input['part_name'] ?? '')), 0, 200, 'UTF-8');
            $partNos = mb_substr(trim((string)($input['part_nos'] ?? '')), 0, 300, 'UTF-8');
            $dwgNo = mb_substr(trim((string)($input['dwg_no'] ?? '')), 0, 120, 'UTF-8');
            $documentId = intval($input['document_id'] ?? 0) ?: null;
            $drawingPath = mb_substr(trim((string)($input['drawing_image_path'] ?? '')), 0, 300, 'UTF-8');
            $drawingNote = mb_substr(trim((string)($input['drawing_note'] ?? '')), 0, 500, 'UTF-8');
            $defaultMachineId = intval($input['default_machine_id'] ?? 0) ?: null;
            $samplingMode = normalizeSamplingMode($input['sampling_mode'] ?? null, $processCode);

            if ($modelNo === '' || $partCode === '' || $partName === '') {
                procJsonError('กรุณาระบุ Model, Part Code และชื่อชิ้นส่วนให้ครบถ้วน', 400);
            }

            $specItems = is_array($input['spec_items'] ?? null) ? $input['spec_items'] : [];
            if (empty($specItems)) {
                procJsonError('กรุณากำหนดหัวข้อการตรวจสอบอย่างน้อย 1 รายการ', 400);
            }

            $oldTpl = $templateId > 0 ? fetchTemplateWithSpecs($pdo, $templateId) : null;

            $pdo->beginTransaction();
            if ($templateId > 0 && $oldTpl) {
                $stmtUpd = $pdo->prepare("
                    UPDATE dbo.IQS_PROC_TEMPLATES
                    SET process_code = ?, doc_no = ?, fg_item_id = ?, model_no = ?, part_item_id = ?,
                        part_code = ?, part_name = ?, part_nos = ?, dwg_no = ?, document_id = ?,
                        drawing_image_path = ?, drawing_note = ?, default_machine_id = ?, sampling_mode = ?,
                        updated_by = ?, updated_at = SYSDATETIME()
                    WHERE template_id = ?
                ");
                $stmtUpd->execute([
                    $processCode, $docNo, $fgItemId, $modelNo, $partItemId,
                    $partCode, $partName, $partNos, $dwgNo, $documentId,
                    $drawingPath, $drawingNote, $defaultMachineId, $samplingMode, $userId, $templateId,
                ]);
                $auditAction = 'UPDATE';
            } else {
                $stmtIns = $pdo->prepare("
                    INSERT INTO dbo.IQS_PROC_TEMPLATES
                        (process_code, doc_no, fg_item_id, model_no, part_item_id, part_code, part_name,
                         part_nos, dwg_no, document_id, drawing_image_path, drawing_note, default_machine_id,
                         sampling_mode, is_active, created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                ");
                $stmtIns->execute([
                    $processCode, $docNo, $fgItemId, $modelNo, $partItemId, $partCode, $partName,
                    $partNos, $dwgNo, $documentId, $drawingPath, $drawingNote, $defaultMachineId,
                    $samplingMode, $userId, $userId,
                ]);
                $templateId = (int)$pdo->lastInsertId();
                $auditAction = 'CREATE';
            }

            // Preserve existing spec_ids where provided so historical slot values_json keys remain valid
            $existingSpecIds = $pdo->prepare("SELECT spec_id FROM dbo.IQS_PROC_SPEC_ITEMS WHERE template_id = ?");
            $existingSpecIds->execute([$templateId]);
            $validExisting = array_flip(array_map('intval', $existingSpecIds->fetchAll(PDO::FETCH_COLUMN)));

            $keptIds = [];
            $stmtSpecUpd = $pdo->prepare("
                UPDATE dbo.IQS_PROC_SPEC_ITEMS
                SET group_name = ?, item_no = ?, spec_label = ?, limit_text = ?, tool_name = ?,
                    input_type = ?, min_val = ?, max_val = ?, pin_x = ?, pin_y = ?, is_ctq = ?, sort_order = ?
                WHERE spec_id = ? AND template_id = ?
            ");
            $stmtSpecIns = $pdo->prepare("
                INSERT INTO dbo.IQS_PROC_SPEC_ITEMS
                    (template_id, group_name, item_no, spec_label, limit_text, tool_name,
                     input_type, min_val, max_val, pin_x, pin_y, is_ctq, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            foreach ($specItems as $idx => $sp) {
                if (!is_array($sp)) continue;
                $groupName = mb_substr(trim((string)($sp['group_name'] ?? 'APPEARANCE')), 0, 120, 'UTF-8') ?: 'APPEARANCE';
                $itemNo = substr(trim((string)($sp['item_no'] ?? ($idx + 1))), 0, 16) ?: (string)($idx + 1);
                $specLabel = mb_substr(trim((string)($sp['spec_label'] ?? '')), 0, 250, 'UTF-8');
                if ($specLabel === '') continue;
                $limitText = mb_substr(trim((string)($sp['limit_text'] ?? '')), 0, 120, 'UTF-8');
                $toolName = mb_substr(trim((string)($sp['tool_name'] ?? 'VISUAL')), 0, 100, 'UTF-8');
                $inputType = strtoupper(trim((string)($sp['input_type'] ?? 'PASS_FAIL')));
                if (!in_array($inputType, ['PASS_FAIL', 'NUMBER', 'TEXT'], true)) $inputType = 'PASS_FAIL';

                $minVal = ($sp['min_val'] !== null && $sp['min_val'] !== '' && is_numeric($sp['min_val'])) ? (float)$sp['min_val'] : null;
                $maxVal = ($sp['max_val'] !== null && $sp['max_val'] !== '' && is_numeric($sp['max_val'])) ? (float)$sp['max_val'] : null;
                $pinX = ($sp['pin_x'] !== null && $sp['pin_x'] !== '' && is_numeric($sp['pin_x'])) ? (float)$sp['pin_x'] : null;
                $pinY = ($sp['pin_y'] !== null && $sp['pin_y'] !== '' && is_numeric($sp['pin_y'])) ? (float)$sp['pin_y'] : null;
                $isCtq = !empty($sp['is_ctq']) ? 1 : 0;
                $sortOrder = $idx + 1;

                $spId = intval($sp['spec_id'] ?? 0);
                if ($spId > 0 && isset($validExisting[$spId])) {
                    $stmtSpecUpd->execute([
                        $groupName, $itemNo, $specLabel, $limitText, $toolName,
                        $inputType, $minVal, $maxVal, $pinX, $pinY, $isCtq, $sortOrder, $spId, $templateId,
                    ]);
                    $keptIds[] = $spId;
                } else {
                    $stmtSpecIns->execute([
                        $templateId, $groupName, $itemNo, $specLabel, $limitText, $toolName,
                        $inputType, $minVal, $maxVal, $pinX, $pinY, $isCtq, $sortOrder,
                    ]);
                    $keptIds[] = (int)$pdo->lastInsertId();
                }
            }

            if (!empty($keptIds)) {
                $ph = implode(',', array_fill(0, count($keptIds), '?'));
                $stmtDel = $pdo->prepare("DELETE FROM dbo.IQS_PROC_SPEC_ITEMS WHERE template_id = ? AND spec_id NOT IN ($ph)");
                $stmtDel->execute(array_merge([$templateId], $keptIds));
            }

            $pdo->commit();

            $savedTpl = fetchTemplateWithSpecs($pdo, $templateId);
            writeLog($pdo, $auditAction, 'IQS_PROC_TEMPLATE', $templateId, $oldTpl, $savedTpl, "{$auditAction} {$processCode}:{$partCode}");
            procJsonSuccess(['template' => $savedTpl], 'บันทึก Template สำเร็จ');
            break;
        }

        case 'upload_drawing': {
            if (!canManageProcTemplates()) {
                procJsonError('เฉพาะ QA / QC / Admin เท่านั้นที่อัปโหลดรูป Drawing ได้', 403);
            }
            if (empty($_FILES['drawing']) || (int)($_FILES['drawing']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                procJsonError('กรุณาเลือกไฟล์รูปภาพ Drawing (PNG / JPG / WebP)', 400);
            }
            $file = $_FILES['drawing'];
            if ((int)$file['size'] > 5 * 1024 * 1024) {
                procJsonError('ขนาดรูป Drawing ต้องไม่เกิน 5 MB', 400);
            }
            $extMap = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
            $finfo = class_exists('finfo') ? new finfo(FILEINFO_MIME_TYPE) : null;
            $mime = $finfo ? (string)$finfo->file($file['tmp_name']) : '';
            if (!isset($extMap[$mime])) {
                procJsonError('รองรับเฉพาะรูปภาพ JPG, PNG หรือ WebP เท่านั้น', 400);
            }

            $destDir = resolveIqsDrawingsDir();
            $newName = 'dwg_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $extMap[$mime];
            $destPath = $destDir . DIRECTORY_SEPARATOR . $newName;
            if (!move_uploaded_file($file['tmp_name'], $destPath) && !@copy($file['tmp_name'], $destPath)) {
                procJsonError('ไม่สามารถบันทึกรูปภาพ Drawing บนเซิร์ฟเวอร์ได้', 500);
            }

            $templateId = intval($input['template_id'] ?? 0);
            if ($templateId > 0) {
                $stmt = $pdo->prepare("UPDATE dbo.IQS_PROC_TEMPLATES SET drawing_image_path = ?, updated_by = ?, updated_at = SYSDATETIME() WHERE template_id = ?");
                $stmt->execute([$newName, $userId, $templateId]);
            }

            procJsonSuccess(['file_name' => $newName], 'อัปโหลดรูป Drawing สำเร็จ');
            break;
        }

        case 'get_sheet': {
            $templateId = intval($input['template_id'] ?? 0);
            $prodDate = validateProcDate((string)($input['date'] ?? date('Y-m-d')));
            $shift = normalizeProcShift((string)($input['shift'] ?? 'DAY'));
            $pageNo = max(1, min(20, intval($input['page_no'] ?? 1)));
            if ($templateId <= 0) {
                procJsonError('template_id ไม่ถูกต้อง', 400);
            }
            $sheet = fetchProcSheet($pdo, $templateId, $prodDate, $shift, $pageNo);
            procJsonSuccess(['sheet' => $sheet]);
            break;
        }

        case 'save_sheet': {
            $templateId = intval($input['template_id'] ?? 0);
            $prodDate = validateProcDate((string)($input['date'] ?? ''));
            $shift = normalizeProcShift((string)($input['shift'] ?? 'DAY'));
            $pageNo = max(1, min(20, intval($input['page_no'] ?? 1)));
            if ($templateId <= 0) {
                procJsonError('template_id ไม่ถูกต้อง', 400);
            }

            $tpl = fetchTemplateWithSpecs($pdo, $templateId);
            if (!$tpl) {
                procJsonError('ไม่พบ Template ที่ระบุ', 404);
            }

            $workOrderNo = mb_substr(trim((string)($input['work_order_no'] ?? '')), 0, 100, 'UTF-8');
            $poNo = mb_substr(trim((string)($input['po_no'] ?? '')), 0, 100, 'UTF-8');
            $qtyTotal = max(0, min(1000000, intval($input['qty_total'] ?? 0)));
            $qtyOk = max(0, min(1000000, intval($input['qty_ok'] ?? 0)));
            $qtyNg = max(0, min(1000000, intval($input['qty_ng'] ?? 0)));
            $machineId = intval($input['machine_id'] ?? 0) ?: null;
            $machineName = mb_substr(trim((string)($input['machine_name'] ?? '')), 0, 150, 'UTF-8');
            $operatorName = mb_substr(trim((string)($input['operator_name'] ?? '')), 0, 150, 'UTF-8');
            $qcName = mb_substr(trim((string)($input['qc_name'] ?? '')), 0, 150, 'UTF-8');
            $qcApprovedBy = mb_substr(trim((string)($input['qc_approved_by'] ?? '')), 0, 150, 'UTF-8');
            $supApprovedBy = mb_substr(trim((string)($input['sup_approved_by'] ?? '')), 0, 150, 'UTF-8');
            $extraHeader = sanitizeExtraHeader($input['extra_header'] ?? []);
            $extraHeaderJson = empty($extraHeader) ? null : json_encode($extraHeader, JSON_UNESCAPED_UNICODE);

            $rawSlots = is_array($input['slots'] ?? null) ? $input['slots'] : [];
            $samplingMode = normalizeSamplingMode($tpl['sampling_mode'] ?? null, (string)$tpl['process_code']);
            $labels = procSlotLabelsByMode($samplingMode, $shift);
            $slotCount = count($labels);
            $checkedSlots = 0;
            $okSlots = 0;
            $ngSlots = 0;
            $preparedSlots = [];

            for ($i = 0; $i < $slotCount; $i++) {
                $src = is_array($rawSlots[$i] ?? null) ? $rawSlots[$i] : [];
                $eval = evaluateSlotResult($tpl['spec_items'], is_array($src['values'] ?? null) ? $src['values'] : []);
                if ($eval['result'] !== 'EMPTY') $checkedSlots++;
                if ($eval['result'] === 'OK') $okSlots++;
                if ($eval['result'] === 'NG') $ngSlots++;

                $preparedSlots[] = [
                    'slot_index'     => $i,
                    'slot_label'     => $labels[$i],
                    'values_json'    => json_encode(empty($eval['values']) ? new stdClass() : $eval['values'], JSON_UNESCAPED_UNICODE),
                    'slot_result'    => $eval['result'],
                    'inspector_name' => mb_substr(trim((string)($src['inspector_name'] ?? '')), 0, 150, 'UTF-8'),
                ];
            }

            $overallResult = $checkedSlots === 0 ? 'EMPTY' : ($ngSlots > 0 ? 'NG' : 'OK');
            $oldSheet = fetchProcSheet($pdo, $templateId, $prodDate, $shift, $pageNo);

            $pdo->beginTransaction();

            $stmtFind = $pdo->prepare("SELECT sheet_id FROM dbo.IQS_PROC_SHEETS WHERE template_id = ? AND prod_date = ? AND shift = ? AND page_no = ?");
            $stmtFind->execute([$templateId, $prodDate, $shift, $pageNo]);
            $sheetId = $stmtFind->fetchColumn();

            if ($sheetId) {
                $sheetId = (int)$sheetId;
                $stmtUpd = $pdo->prepare("
                    UPDATE dbo.IQS_PROC_SHEETS
                    SET work_order_no = ?, po_no = ?, qty_total = ?, qty_ok = ?, qty_ng = ?,
                        machine_id = ?, machine_name = ?, operator_name = ?, qc_name = ?,
                        qc_approved_by = ?, sup_approved_by = ?, extra_header_json = ?,
                        checked_slots = ?, ok_slots = ?, ng_slots = ?, overall_result = ?,
                        updated_by = ?, updated_at = SYSDATETIME()
                    WHERE sheet_id = ?
                ");
                $stmtUpd->execute([
                    $workOrderNo, $poNo, $qtyTotal, $qtyOk, $qtyNg,
                    $machineId, $machineName, $operatorName, $qcName,
                    $qcApprovedBy, $supApprovedBy, $extraHeaderJson,
                    $checkedSlots, $okSlots, $ngSlots, $overallResult, $userId, $sheetId,
                ]);
                $auditAction = 'UPDATE';
            } else {
                $stmtIns = $pdo->prepare("
                    INSERT INTO dbo.IQS_PROC_SHEETS
                        (template_id, process_code, prod_date, shift, page_no, work_order_no, po_no,
                         qty_total, qty_ok, qty_ng, machine_id, machine_name, operator_name,
                         qc_name, qc_approved_by, sup_approved_by, extra_header_json,
                         checked_slots, ok_slots, ng_slots, overall_result, created_by, updated_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ");
                $stmtIns->execute([
                    $templateId, $tpl['process_code'], $prodDate, $shift, $pageNo, $workOrderNo, $poNo,
                    $qtyTotal, $qtyOk, $qtyNg, $machineId, $machineName, $operatorName,
                    $qcName, $qcApprovedBy, $supApprovedBy, $extraHeaderJson,
                    $checkedSlots, $okSlots, $ngSlots, $overallResult, $userId, $userId,
                ]);
                $sheetId = (int)$pdo->lastInsertId();
                $auditAction = 'CREATE';
            }

            $stmtSlotFind = $pdo->prepare("SELECT slot_log_id, first_saved_at FROM dbo.IQS_PROC_SLOT_LOGS WHERE sheet_id = ? AND slot_index = ?");
            $stmtSlotUpd = $pdo->prepare("
                UPDATE dbo.IQS_PROC_SLOT_LOGS
                SET slot_label = ?, values_json = ?, slot_result = ?, inspector_name = ?,
                    first_saved_at = COALESCE(first_saved_at, CASE WHEN ? <> 'EMPTY' THEN SYSDATETIME() ELSE NULL END),
                    updated_by = ?, updated_at = SYSDATETIME()
                WHERE slot_log_id = ?
            ");
            $stmtSlotIns = $pdo->prepare("
                INSERT INTO dbo.IQS_PROC_SLOT_LOGS
                    (sheet_id, slot_index, slot_label, values_json, slot_result, inspector_name, first_saved_at, updated_by)
                VALUES (?, ?, ?, ?, ?, ?, CASE WHEN ? <> 'EMPTY' THEN SYSDATETIME() ELSE NULL END, ?)
            ");

            foreach ($preparedSlots as $ps) {
                $stmtSlotFind->execute([$sheetId, $ps['slot_index']]);
                $existingSlot = $stmtSlotFind->fetch(PDO::FETCH_ASSOC);
                if ($existingSlot) {
                    $stmtSlotUpd->execute([
                        $ps['slot_label'], $ps['values_json'], $ps['slot_result'], $ps['inspector_name'],
                        $ps['slot_result'], $userId, (int)$existingSlot['slot_log_id'],
                    ]);
                } else {
                    $stmtSlotIns->execute([
                        $sheetId, $ps['slot_index'], $ps['slot_label'], $ps['values_json'],
                        $ps['slot_result'], $ps['inspector_name'], $ps['slot_result'], $userId,
                    ]);
                }
            }

            $pdo->commit();

            $savedSheet = fetchProcSheet($pdo, $templateId, $prodDate, $shift, $pageNo);
            writeLog(
                $pdo,
                $auditAction,
                'IQS_PROC_SHEET',
                $sheetId,
                $oldSheet,
                ['checked_slots' => $checkedSlots, 'overall_result' => $overallResult],
                "Save {$tpl['process_code']} {$tpl['part_code']} {$prodDate} {$shift} P{$pageNo}"
            );

            procJsonSuccess(['sheet' => $savedSheet], 'บันทึกใบตรวจ Process สำเร็จ');
            break;
        }

        case 'reset_sheet': {
            $templateId = intval($input['template_id'] ?? 0);
            $prodDate = validateProcDate((string)($input['date'] ?? ''));
            $shift = normalizeProcShift((string)($input['shift'] ?? 'DAY'));
            $pageNo = max(1, min(20, intval($input['page_no'] ?? 1)));
            if ($templateId <= 0) {
                procJsonError('template_id ไม่ถูกต้อง', 400);
            }

            $oldSheet = fetchProcSheet($pdo, $templateId, $prodDate, $shift, $pageNo);
            if ($oldSheet) {
                $pdo->beginTransaction();
                $stmtDel = $pdo->prepare("DELETE FROM dbo.IQS_PROC_SHEETS WHERE sheet_id = ?");
                $stmtDel->execute([$oldSheet['sheet_id']]);
                $pdo->commit();
                writeLog($pdo, 'DELETE', 'IQS_PROC_SHEET', $oldSheet['sheet_id'], $oldSheet, null, "Reset sheet {$oldSheet['sheet_id']}");
            }
            procJsonSuccess(['reset' => true], 'ล้างข้อมูลใบตรวจเรียบร้อยแล้ว');
            break;
        }

        case 'get_stats': {
            $processCode = normalizeProcessCode((string)($input['process'] ?? 'SPOT'));
            $templateId = intval($input['template_id'] ?? 0);
            $from = validateProcDate((string)($input['from'] ?? ''), true);
            $to = validateProcDate((string)($input['to'] ?? ''), true);

            $where = ["s.process_code = ?"];
            $params = [$processCode];
            if ($templateId > 0) {
                $where[] = "s.template_id = ?";
                $params[] = $templateId;
            }
            if ($from !== '') {
                $where[] = "s.prod_date >= ?";
                $params[] = $from;
            }
            if ($to !== '') {
                $where[] = "s.prod_date <= ?";
                $params[] = $to;
            }

            $sql = "
                SELECT TOP 200 s.sheet_id, s.template_id, s.process_code,
                       CONVERT(varchar(10), s.prod_date, 23) AS prod_date,
                       s.shift, s.page_no, s.work_order_no, s.po_no, s.machine_name,
                       s.operator_name, s.qc_name, s.checked_slots, s.ok_slots, s.ng_slots,
                       s.overall_result, t.model_no, t.part_code, t.part_name, t.sampling_mode,
                       (CASE t.sampling_mode WHEN 'LOT_11' THEN 11 WHEN 'PAINT_12' THEN 12 ELSE 13 END) AS slot_count
                FROM dbo.IQS_PROC_SHEETS s
                INNER JOIN dbo.IQS_PROC_TEMPLATES t ON t.template_id = s.template_id
                WHERE " . implode(' AND ', $where) . "
                ORDER BY s.prod_date DESC, s.shift ASC, s.page_no ASC
            ";
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $history = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $okSheets = 0;
            $ngSheets = 0;
            $totalCheckedSlots = 0;
            foreach ($history as $h) {
                if ($h['overall_result'] === 'OK') $okSheets++;
                if ($h['overall_result'] === 'NG') $ngSheets++;
                $totalCheckedSlots += (int)$h['checked_slots'];
            }

            procJsonSuccess([
                'summary' => [
                    'sheet_count'   => count($history),
                    'ok_sheets'     => $okSheets,
                    'ng_sheets'     => $ngSheets,
                    'checked_slots' => $totalCheckedSlots,
                ],
                'history' => $history,
            ]);
            break;
        }

        default:
            procJsonError('ไม่พบ Action ที่ร้องขอ: ' . htmlspecialchars($action, ENT_QUOTES, 'UTF-8'), 400);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if (isset($pdo) && $pdo instanceof PDO) {
        writeErrorLog($pdo, 'IQS_PROCESS_API', $e->getMessage(), ['action' => $action]);
    }
    procJsonError('เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง', 500);
}
