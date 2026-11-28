<?php
/**
 * Phase 2 (P2-03): COGI Backflush Error Queue API
 * Equivalent to SAP COGI — manage RM backflush shortages without negative stock.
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

function cogiSuccess($data = null, string $message = 'OK'): void {
    echo json_encode(['success' => true, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function cogiError(string $message, int $httpCode = 400): void {
    http_response_code($httpCode);
    echo json_encode(['success' => false, 'data' => null, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method !== 'GET' && $method !== 'HEAD' && $method !== 'OPTIONS') {
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if (empty($headerToken) || empty($sessionToken) || !hash_equals($sessionToken, $headerToken)) {
        cogiError('CSRF token validation failed. กรุณารีเฟรชหน้าจอ', 403);
    }
}

$rawBody = file_get_contents('php://input');
$jsonBody = ($rawBody !== false && trim($rawBody) !== '') ? (json_decode($rawBody, true) ?: []) : [];
$input = array_merge($_GET, $_POST, is_array($jsonBody) ? $jsonBody : []);
$action = trim((string)($input['action'] ?? 'list'));
$currentUser = $_SESSION['user'] ?? [];
$userId = (int)($currentUser['id'] ?? 0);

try {
    $schemaReady = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.MES_BACKFLUSH_ERROR_QUEUE', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    if ($schemaReady === 0) {
        cogiSuccess([
            'schema_ready' => false,
            'items' => [],
            'summary' => ['open_count' => 0, 'resolved_count' => 0, 'cancelled_count' => 0],
            'config' => [],
        ], 'กรุณารันไฟล์ migrations/phase2/01_schema_migration_phase2.sql และ 02_sp_phase2_cogi_execution.sql ก่อนใช้งาน');
    }

    switch ($action) {
        case 'list':
            handleListCogi($pdo, $input);
            break;

        case 'reprocess':
            if (!hasPermission('execute_production') && !hasPermission('manage_production') && !hasPermission('manage_store') && !hasRole(['admin', 'creator'])) {
                cogiError('ไม่มีสิทธิ์ Reprocess รายการ COGI', 403);
            }
            handleReprocessCogi($pdo, $input, $userId);
            break;

        case 'batch_reprocess':
            if (!hasPermission('execute_production') && !hasPermission('manage_production') && !hasPermission('manage_store') && !hasRole(['admin', 'creator'])) {
                cogiError('ไม่มีสิทธิ์ Batch Reprocess รายการ COGI', 403);
            }
            handleBatchReprocessCogi($pdo, $input, $userId);
            break;

        case 'cancel':
            if (!hasPermission('manage_production') && !hasPermission('manage_settings') && !hasRole(['admin', 'creator'])) {
                cogiError('เฉพาะหัวหน้างาน / Admin เท่านั้นที่สามารถยกเลิกรายการ COGI ได้', 403);
            }
            handleCancelCogi($pdo, $input, $userId);
            break;

        case 'get_config':
            handleGetConfig($pdo);
            break;

        case 'update_config':
            if (!hasPermission('manage_settings') && !hasRole(['admin', 'creator'])) {
                cogiError('ต้องมีสิทธิ์ manage_settings เพื่อปรับแต่ง Feature Flag', 403);
            }
            handleUpdateConfig($pdo, $input, $userId);
            break;

        default:
            cogiError("ไม่พบ Action '{$action}' ใน COGI API", 400);
    }
} catch (InvalidArgumentException $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    cogiError($e->getMessage(), 400);
} catch (Throwable $e) {
    handleApiError($e, $pdo ?? null, $input ?? $_REQUEST);
}

function handleListCogi(PDO $pdo, array $input): void {
    $status = strtoupper(trim((string)($input['status'] ?? 'OPEN')));
    $locationId = !empty($input['location_id']) ? (int)$input['location_id'] : 0;
    $search = trim((string)($input['search'] ?? ''));
    $limit = min(max((int)($input['limit'] ?? 200), 1), 500);

    $where = ['1=1'];
    $params = [];

    if (in_array($status, ['OPEN', 'RESOLVED', 'CANCELLED'], true)) {
        $where[] = 'q.status = ?';
        $params[] = $status;
    }
    if ($locationId > 0) {
        $where[] = 'q.issue_location_id = ?';
        $params[] = $locationId;
    }
    if ($search !== '') {
        $where[] = '(fg.sap_no LIKE ? OR rm.sap_no LIKE ? OR rm.part_no LIKE ? OR q.sap_order_no LIKE ? OR q.lot_no LIKE ?)';
        $like = '%' . $search . '%';
        array_push($params, $like, $like, $like, $like, $like);
    }

    $sql = "
        SELECT TOP ({$limit})
            q.*,
            fg.sap_no AS fg_sap_no,
            fg.part_no AS fg_part_no,
            rm.sap_no AS rm_sap_no,
            rm.part_no AS rm_part_no,
            rm.part_description AS rm_description,
            loc.location_name AS issue_location_name,
            ISNULL(oh.quantity, 0) AS current_unrestricted_qty,
            CASE WHEN ISNULL(oh.quantity, 0) >= q.required_qty THEN 1 ELSE 0 END AS can_reprocess_now,
            u.fullname AS created_by_name
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS fg WITH (NOLOCK) ON q.fg_item_id = fg.item_id
        LEFT JOIN dbo.ITEMS rm WITH (NOLOCK) ON q.component_item_id = rm.item_id
        LEFT JOIN dbo.LOCATIONS loc WITH (NOLOCK) ON q.issue_location_id = loc.location_id
        LEFT JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
            ON oh.parameter_id = q.component_item_id
           AND oh.location_id = q.issue_location_id
           AND oh.stock_type = 'UNRESTRICTED'
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON q.created_by_user_id = u.id
        WHERE " . implode(' AND ', $where) . "
        ORDER BY q.created_at DESC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $sumRow = $pdo->query("
        SELECT
            SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS open_count,
            SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved_count,
            SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_count
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE WITH (NOLOCK)
    ")->fetch(PDO::FETCH_ASSOC) ?: ['open_count' => 0, 'resolved_count' => 0, 'cancelled_count' => 0];

    $bfMode = $pdo->query("SELECT config_value FROM dbo.MES_SYSTEM_CONFIG WITH (NOLOCK) WHERE config_key = 'BACKFLUSH_SHORTAGE_MODE'")->fetchColumn() ?: 'COGI_QUEUE';

    cogiSuccess([
        'schema_ready' => true,
        'items' => $items,
        'summary' => [
            'open_count' => (int)($sumRow['open_count'] ?? 0),
            'resolved_count' => (int)($sumRow['resolved_count'] ?? 0),
            'cancelled_count' => (int)($sumRow['cancelled_count'] ?? 0),
        ],
        'backflush_mode' => $bfMode,
    ]);
}

function handleReprocessCogi(PDO $pdo, array $input, int $userId): void {
    $cogiId = (int)($input['cogi_id'] ?? 0);
    if ($cogiId <= 0) throw new InvalidArgumentException('กรุณาระบุ cogi_id ที่ถูกต้อง');
    $overrideLoc = !empty($input['override_location_id']) ? (int)$input['override_location_id'] : null;
    $note = trim((string)($input['note'] ?? 'Reprocessed via COGI Queue UI'));

    $stmt = $pdo->prepare("EXEC dbo.sp_ReprocessCogiItem @cogi_id = ?, @user_id = ?, @override_location_id = ?, @note = ?");
    $stmt->execute([$cogiId, $userId, $overrideLoc, $note]);
    $res = $stmt->fetch(PDO::FETCH_ASSOC);

    writeLog($pdo, 'REPROCESS_COGI', 'COGI_QUEUE', (string)$cogiId, null, [
        'resolved_transaction_id' => $res['resolved_transaction_id'] ?? null,
        'override_location_id' => $overrideLoc,
    ], $note);

    cogiSuccess($res, "ตัดสต็อกซ้ำ (COGI #{$cogiId}) สำเร็จเรียบร้อยแล้ว");
}

function handleBatchReprocessCogi(PDO $pdo, array $input, int $userId): void {
    $ids = $input['cogi_ids'] ?? [];
    if (!is_array($ids) || empty($ids)) {
        throw new InvalidArgumentException('กรุณาเลือกรายการ COGI อย่างน้อย 1 รายการ');
    }

    $resolved = [];
    $failed = [];
    $stmt = $pdo->prepare("EXEC dbo.sp_ReprocessCogiItem @cogi_id = ?, @user_id = ?, @override_location_id = NULL, @note = ?");

    foreach ($ids as $rawId) {
        $cid = (int)$rawId;
        if ($cid <= 0) continue;
        try {
            $stmt->execute([$cid, $userId, 'Batch Reprocessed via COGI Queue UI']);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            $stmt->closeCursor();
            $resolved[] = ['cogi_id' => $cid, 'resolved_transaction_id' => $row['resolved_transaction_id'] ?? null];
        } catch (Throwable $e) {
            $failed[] = ['cogi_id' => $cid, 'error' => $e->getMessage()];
        }
    }

    writeLog($pdo, 'BATCH_REPROCESS_COGI', 'COGI_QUEUE', 'BATCH', null, [
        'resolved_count' => count($resolved),
        'failed_count' => count($failed),
    ], 'Batch COGI Reprocess');

    cogiSuccess([
        'resolved' => $resolved,
        'failed' => $failed,
    ], sprintf('ตัดสต็อกซ้ำสำเร็จ %d รายการ, ยังไม่สำเร็จ %d รายการ', count($resolved), count($failed)));
}

function handleCancelCogi(PDO $pdo, array $input, int $userId): void {
    $cogiId = (int)($input['cogi_id'] ?? 0);
    $reason = trim((string)($input['reason'] ?? ''));
    if ($cogiId <= 0) throw new InvalidArgumentException('กรุณาระบุ cogi_id ที่ถูกต้อง');
    if ($reason === '') throw new InvalidArgumentException('กรุณาระบุเหตุผลการยกเลิกรายการ COGI');

    $pdo->beginTransaction();
    $oldStmt = $pdo->prepare("SELECT cogi_id, status, required_qty, component_item_id FROM dbo.MES_BACKFLUSH_ERROR_QUEUE WITH (UPDLOCK, HOLDLOCK) WHERE cogi_id = ?");
    $oldStmt->execute([$cogiId]);
    $old = $oldStmt->fetch(PDO::FETCH_ASSOC);
    if (!$old) throw new InvalidArgumentException('ไม่พบรายการ COGI');
    if ($old['status'] !== 'OPEN') throw new InvalidArgumentException('สามารถยกเลิกได้เฉพาะรายการสถานะ OPEN เท่านั้น');

    $upd = $pdo->prepare("
        UPDATE dbo.MES_BACKFLUSH_ERROR_QUEUE
        SET status = 'CANCELLED',
            resolved_by_user_id = ?,
            resolved_at = GETDATE(),
            resolution_note = ?
        WHERE cogi_id = ?
    ");
    $upd->execute([$userId, mb_substr($reason, 0, 500), $cogiId]);
    $pdo->commit();

    writeLog($pdo, 'CANCEL_COGI', 'COGI_QUEUE', (string)$cogiId, $old, ['status' => 'CANCELLED', 'reason' => $reason], $reason);
    cogiSuccess(['cogi_id' => $cogiId, 'status' => 'CANCELLED'], 'ยกเลิกรายการ COGI เรียบร้อยแล้ว');
}

function handleGetConfig(PDO $pdo): void {
    $rows = $pdo->query("SELECT config_key, config_value, description, updated_at FROM dbo.MES_SYSTEM_CONFIG WITH (NOLOCK) ORDER BY config_key")->fetchAll(PDO::FETCH_ASSOC);
    cogiSuccess(['configs' => $rows]);
}

function handleUpdateConfig(PDO $pdo, array $input, int $userId): void {
    $key = trim((string)($input['config_key'] ?? ''));
    $val = trim((string)($input['config_value'] ?? ''));
    $allowedKeys = [
        'BACKFLUSH_SHORTAGE_MODE' => ['COGI_QUEUE', 'STRICT_BLOCK', 'ALLOW_LEGACY'],
        'SKILL_CHECK_MODE' => ['WARN', 'BLOCK', 'OFF'],
        'FPI_GATE_MODE' => ['WARN', 'BLOCK', 'OFF'],
        'REQUIRE_JOB_ON_SCAN' => ['SOFT_REQUIRED', 'STRICT_REQUIRED'],
    ];
    if (!isset($allowedKeys[$key]) && !in_array($key, ['AUTO_NCR_HOLD_SCRAP_QTY', 'AUTO_NCR_HOLD_SCRAP_PCT'], true)) {
        throw new InvalidArgumentException('ไม่รองรับ config_key ที่ระบุ');
    }
    if (isset($allowedKeys[$key]) && !in_array($val, $allowedKeys[$key], true)) {
        throw new InvalidArgumentException('ค่า config_value ไม่ถูกต้องสำหรับ ' . $key);
    }

    $oldVal = $pdo->prepare("SELECT config_value FROM dbo.MES_SYSTEM_CONFIG WITH (NOLOCK) WHERE config_key = ?");
    $oldVal->execute([$key]);
    $prev = $oldVal->fetchColumn();

    $upd = $pdo->prepare("UPDATE dbo.MES_SYSTEM_CONFIG SET config_value = ?, updated_by = ?, updated_at = GETDATE() WHERE config_key = ?");
    $upd->execute([$val, $userId, $key]);

    writeLog($pdo, 'UPDATE_MES_CONFIG', 'SYSTEM_CONFIG', $key, ['value' => $prev], ['value' => $val], "Updated {$key}");
    cogiSuccess(['config_key' => $key, 'config_value' => $val], 'อัปเดตการตั้งค่าระบบผลิตสำเร็จ');
}
