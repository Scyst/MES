<?php
/**
 * Phase 2 (P2-04): RM-to-FG Lot Genealogy & Traceability Tree API (IATF 16949)
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../db.php';
if (!defined('LOCATIONS_TABLE')) {
    require_once __DIR__ . '/../../config.php';
}
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';
require_once __DIR__ . '/phase2Helpers.php';

function genSuccess($data = null, string $message = 'OK'): void {
    echo json_encode(['success' => true, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function genError(string $message, int $httpCode = 400): void {
    http_response_code($httpCode);
    echo json_encode(['success' => false, 'data' => null, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method !== 'GET' && $method !== 'HEAD' && $method !== 'OPTIONS') {
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if (empty($headerToken) || empty($sessionToken) || !hash_equals($sessionToken, $headerToken)) {
        genError('CSRF token validation failed. กรุณารีเฟรชหน้าจอ', 403);
    }
}

$rawBody = file_get_contents('php://input');
$jsonBody = ($rawBody !== false && trim($rawBody) !== '') ? (json_decode($rawBody, true) ?: []) : [];
$input = array_merge($_GET, $_POST, is_array($jsonBody) ? $jsonBody : []);
$action = trim((string)($input['action'] ?? 'trace'));
$userId = (int)(($_SESSION['user'] ?? [])['id'] ?? 0);

try {
    $schemaReady = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.PRODUCTION_GENEALOGY', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    if ($schemaReady === 0 && $action !== 'lookup_rm_tag') {
        genSuccess([
            'schema_ready' => false,
            'query' => '',
            'backward' => [],
            'forward' => [],
            'fg_transactions' => [],
            'fpi_logs' => [],
            'ncr_cases' => [],
        ], 'กรุณารันไฟล์ migrations/phase2/01_schema_migration_phase2.sql ก่อนใช้งาน Traceability');
    }

    switch ($action) {
        case 'lookup_rm_tag':
            handleLookupRmTag($pdo, $input);
            break;

        case 'link_rm_tags':
            if (!hasPermission('execute_production') && !hasPermission('manage_production') && !hasRole(['admin', 'creator'])) {
                genError('ไม่มีสิทธิ์บันทึกข้อมูล Genealogy', 403);
            }
            handleLinkRmTags($pdo, $input, $userId);
            break;

        case 'trace':
            handleTrace($pdo, $input);
            break;

        case 'recent':
            handleRecentGenealogy($pdo, $input);
            break;

        default:
            genError("ไม่พบ Action '{$action}' ใน Genealogy API", 400);
    }
} catch (InvalidArgumentException $e) {
    genError($e->getMessage(), 400);
} catch (Throwable $e) {
    handleApiError($e, $pdo ?? null, $input ?? $_REQUEST);
}

function handleLookupRmTag(PDO $pdo, array $input): void {
    $code = trim((string)($input['code'] ?? ''));
    if ($code === '') throw new InvalidArgumentException('กรุณาสแกนหรือระบุเลข RM Serial Tag');

    $stmt = $pdo->prepare("
        SELECT TOP 1
            t.tag_id, t.serial_no, t.item_id, t.received_date, t.qty_per_pallet, t.current_qty,
            t.pallet_no, t.po_number, t.status, t.location_id,
            i.sap_no, i.part_no, i.part_description,
            l.location_name
        FROM dbo.RM_SERIAL_TAGS t WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS i WITH (NOLOCK) ON t.item_id = i.item_id
        LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON t.location_id = l.location_id
        WHERE t.serial_no = ?
    ");
    $stmt->execute([$code]);
    $tag = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$tag) {
        genError("ไม่พบแท็กวัตถุดิบ '{$code}' ในระบบ RM_SERIAL_TAGS", 404);
    }
    genSuccess(['tag' => $tag]);
}

function handleLinkRmTags(PDO $pdo, array $input, int $userId): void {
    $fgLotNo = trim((string)($input['fg_lot_no'] ?? ''));
    $fgItemId = (int)($input['fg_item_id'] ?? 0);
    $locationId = (int)($input['location_id'] ?? 0);
    $rmTags = $input['rm_tags'] ?? [];

    if ($fgLotNo === '' || $fgItemId <= 0 || !is_array($rmTags) || empty($rmTags)) {
        throw new InvalidArgumentException('ข้อมูลไม่ครบถ้วน (fg_lot_no, fg_item_id, rm_tags)');
    }

    $cnt = mesLinkGenealogyTags($pdo, [
        'fg_transaction_id' => !empty($input['fg_transaction_id']) ? (int)$input['fg_transaction_id'] : null,
        'job_id' => !empty($input['job_id']) ? (int)$input['job_id'] : null,
        'sap_order_no' => $input['sap_order_no'] ?? null,
        'fg_item_id' => $fgItemId,
        'fg_lot_no' => $fgLotNo,
        'location_id' => $locationId,
        'machine_id' => !empty($input['machine_id']) ? (int)$input['machine_id'] : null,
        'work_center_code' => $input['work_center_code'] ?? null,
        'operator_id' => $userId,
        'quantity' => (float)($input['quantity'] ?? 1),
    ], $rmTags);

    writeLog($pdo, 'LINK_GENEALOGY', 'GENEALOGY', $fgLotNo, null, ['linked_count' => $cnt], "Linked {$cnt} RM tags to FG Lot {$fgLotNo}");
    genSuccess(['linked_count' => $cnt], "ผูกแท็กวัตถุดิบ {$cnt} รายการเข้ากับ FG Lot {$fgLotNo} สำเร็จ");
}

function handleTrace(PDO $pdo, array $input): void {
    $q = trim((string)($input['q'] ?? ''));
    if ($q === '') {
        genSuccess([
            'schema_ready' => true,
            'query' => '',
            'backward' => [],
            'forward' => [],
            'fg_transactions' => [],
            'fpi_logs' => [],
            'ncr_cases' => [],
        ]);
    }

    $like = '%' . $q . '%';

    // 1. Backward Trace: FG Lot / SAP Order -> RM Tags, Machine, Operator, Job
    $backStmt = $pdo->prepare("
        SELECT TOP 200
            g.*,
            fg.sap_no AS fg_sap_no, fg.part_no AS fg_part_no, fg.part_description AS fg_desc,
            rm.sap_no AS rm_sap_no, rm.part_no AS rm_part_no, rm.part_description AS rm_desc,
            t.po_number AS rm_po_number, t.received_date AS rm_received_date, t.pallet_no AS rm_pallet_no,
            m.machine_code, m.machine_name,
            l.location_name,
            u.fullname AS operator_name,
            j.job_no
        FROM dbo.PRODUCTION_GENEALOGY g WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS fg WITH (NOLOCK) ON g.fg_item_id = fg.item_id
        LEFT JOIN dbo.ITEMS rm WITH (NOLOCK) ON g.rm_item_id = rm.item_id
        LEFT JOIN dbo.RM_SERIAL_TAGS t WITH (NOLOCK) ON g.rm_tag_id = t.tag_id
        LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON g.machine_id = m.machine_id
        LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON g.location_id = l.location_id
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON g.operator_id = u.id
        LEFT JOIN dbo.PRODUCTION_JOBS j WITH (NOLOCK) ON g.job_id = j.job_id
        WHERE g.fg_lot_no = ? OR g.fg_lot_no LIKE ? OR g.sap_order_no = ?
        ORDER BY g.created_at DESC
    ");
    $backStmt->execute([$q, $like, $q]);
    $backward = $backStmt->fetchAll(PDO::FETCH_ASSOC);

    // 2. Forward Trace: RM Serial Tag / RM Lot / PO -> All FG Lots produced
    $fwdStmt = $pdo->prepare("
        SELECT TOP 200
            g.*,
            fg.sap_no AS fg_sap_no, fg.part_no AS fg_part_no, fg.part_description AS fg_desc,
            rm.sap_no AS rm_sap_no, rm.part_no AS rm_part_no,
            t.po_number AS rm_po_number, t.received_date AS rm_received_date,
            m.machine_code, m.machine_name,
            l.location_name,
            u.fullname AS operator_name,
            j.job_no
        FROM dbo.PRODUCTION_GENEALOGY g WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS fg WITH (NOLOCK) ON g.fg_item_id = fg.item_id
        LEFT JOIN dbo.ITEMS rm WITH (NOLOCK) ON g.rm_item_id = rm.item_id
        LEFT JOIN dbo.RM_SERIAL_TAGS t WITH (NOLOCK) ON g.rm_tag_id = t.tag_id
        LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON g.machine_id = m.machine_id
        LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON g.location_id = l.location_id
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON g.operator_id = u.id
        LEFT JOIN dbo.PRODUCTION_JOBS j WITH (NOLOCK) ON g.job_id = j.job_id
        WHERE g.rm_serial_tag = ? OR g.rm_lot_no = ? OR g.rm_lot_no LIKE ? OR t.po_number = ?
        ORDER BY g.created_at DESC
    ");
    $fwdStmt->execute([$q, $q, $like, $q]);
    $forward = $fwdStmt->fetchAll(PDO::FETCH_ASSOC);

    // 3. Matching Stock Transactions (FG production, consumption, outbound)
    $txStmt = $pdo->prepare("
        SELECT TOP 100
            st.transaction_id, st.transaction_type, st.movement_code, st.stock_type,
            st.quantity, st.reference_id, st.sap_order_no, st.work_center_code, st.cost_center_code,
            st.transaction_timestamp, st.is_reversed,
            i.sap_no, i.part_no,
            m.machine_code,
            l_to.location_name AS to_location_name,
            l_from.location_name AS from_location_name,
            u.fullname AS created_by_name
        FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id
        LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON st.machine_id = m.machine_id
        LEFT JOIN dbo.LOCATIONS l_to WITH (NOLOCK) ON st.to_location_id = l_to.location_id
        LEFT JOIN dbo.LOCATIONS l_from WITH (NOLOCK) ON st.from_location_id = l_from.location_id
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON st.created_by_user_id = u.id
        WHERE st.reference_id = ? OR st.sap_order_no = ?
        ORDER BY st.transaction_timestamp DESC
    ");
    $txStmt->execute([$q, $q]);
    $txns = $txStmt->fetchAll(PDO::FETCH_ASSOC);

    // 4. Related FPI & QMS_NCR records
    $fpiLogs = [];
    if ((int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.PRODUCTION_FPI_LOGS', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn() === 1) {
        $fpiStmt = $pdo->prepare("
            SELECT TOP 20 f.*, m.machine_code
            FROM dbo.PRODUCTION_FPI_LOGS f WITH (NOLOCK)
            LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON f.machine_id = m.machine_id
            WHERE f.lot_no = ? OR f.sap_order_no = ?
            ORDER BY f.inspected_at DESC
        ");
        $fpiStmt->execute([$q, $q]);
        $fpiLogs = $fpiStmt->fetchAll(PDO::FETCH_ASSOC);
    }

    $ncrStmt = $pdo->prepare("
        SELECT TOP 20 c.case_id, c.car_no, c.current_status, c.case_date, n.defect_type, n.defect_qty, n.lot_no, n.defect_description
        FROM dbo.QMS_CASES c WITH (NOLOCK)
        JOIN dbo.QMS_NCR n WITH (NOLOCK) ON n.case_id = c.case_id
        WHERE n.lot_no = ? OR n.lot_no LIKE ?
        ORDER BY c.created_at DESC
    ");
    $ncrStmt->execute([$q, $like]);
    $ncrCases = $ncrStmt->fetchAll(PDO::FETCH_ASSOC);

    genSuccess([
        'schema_ready' => true,
        'query' => $q,
        'backward' => $backward,
        'forward' => $forward,
        'fg_transactions' => $txns,
        'fpi_logs' => $fpiLogs,
        'ncr_cases' => $ncrCases,
    ]);
}

function handleRecentGenealogy(PDO $pdo, array $input): void {
    $limit = min(max((int)($input['limit'] ?? 50), 1), 200);
    $rows = $pdo->query("
        SELECT TOP ({$limit})
            g.genealogy_id, g.fg_lot_no, g.sap_order_no, g.rm_serial_tag, g.rm_lot_no, g.consumed_qty, g.created_at,
            fg.sap_no AS fg_sap_no, rm.sap_no AS rm_sap_no,
            m.machine_code, u.fullname AS operator_name
        FROM dbo.PRODUCTION_GENEALOGY g WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS fg WITH (NOLOCK) ON g.fg_item_id = fg.item_id
        LEFT JOIN dbo.ITEMS rm WITH (NOLOCK) ON g.rm_item_id = rm.item_id
        LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON g.machine_id = m.machine_id
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON g.operator_id = u.id
        ORDER BY g.created_at DESC
    ")->fetchAll(PDO::FETCH_ASSOC);
    genSuccess(['schema_ready' => true, 'recent' => $rows]);
}
