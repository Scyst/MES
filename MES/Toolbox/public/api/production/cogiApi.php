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

        case 'batch_reprocess_ready':
            if (!hasPermission('execute_production') && !hasPermission('manage_production') && !hasPermission('manage_store') && !hasRole(['admin', 'creator'])) {
                cogiError('ไม่มีสิทธิ์ Batch Reprocess รายการ COGI', 403);
            }
            handleBatchReprocessReadyCogi($pdo, $input, $userId);
            break;

        case 'sku_summary':
            handleSkuSummaryCogi($pdo, $input);
            break;

        case 'cancel':
            if (!hasPermission('manage_production') && !hasPermission('manage_settings') && !hasRole(['admin', 'creator'])) {
                cogiError('เฉพาะหัวหน้างาน / Admin เท่านั้นที่สามารถยกเลิกรายการ COGI ได้', 403);
            }
            handleCancelCogi($pdo, $input, $userId);
            break;

        case 'batch_cancel':
            if (!hasPermission('manage_production') && !hasPermission('manage_settings') && !hasRole(['admin', 'creator'])) {
                cogiError('เฉพาะหัวหน้างาน / Admin เท่านั้นที่สามารถยกเลิกรายการ COGI แบบกลุ่มได้', 403);
            }
            handleBatchCancelCogi($pdo, $input, $userId);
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
    $onlyReady = !empty($input['only_ready']) && $input['only_ready'] !== '0' && $input['only_ready'] !== 'false';
    $dateFrom = trim((string)($input['date_from'] ?? ''));
    $dateTo = trim((string)($input['date_to'] ?? ''));
    $search = trim((string)($input['search'] ?? ''));
    $page = max((int)($input['page'] ?? 1), 1);
    $limit = min(max((int)($input['limit'] ?? 100), 1), 300);
    $offset = ($page - 1) * $limit;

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
    if ($onlyReady) {
        $where[] = "q.status = 'OPEN' AND ISNULL(oh.quantity, 0) >= q.required_qty";
    }
    if ($dateFrom !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
        $where[] = 'CAST(q.created_at AS DATE) >= ?';
        $params[] = $dateFrom;
    }
    if ($dateTo !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
        $where[] = 'CAST(q.created_at AS DATE) <= ?';
        $params[] = $dateTo;
    }
    if ($search !== '') {
        $where[] = '(fg.sap_no LIKE ? OR rm.sap_no LIKE ? OR rm.part_no LIKE ? OR q.sap_order_no LIKE ? OR q.lot_no LIKE ?)';
        $like = '%' . $search . '%';
        array_push($params, $like, $like, $like, $like, $like);
    }

    $fromClause = "
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS fg WITH (NOLOCK) ON q.fg_item_id = fg.item_id
        LEFT JOIN dbo.ITEMS rm WITH (NOLOCK) ON q.component_item_id = rm.item_id
        LEFT JOIN dbo.LOCATIONS loc WITH (NOLOCK) ON q.issue_location_id = loc.location_id
        LEFT JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
            ON oh.parameter_id = q.component_item_id
           AND oh.location_id = q.issue_location_id
           AND oh.stock_type = 'UNRESTRICTED'
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON q.created_by_user_id = u.id
    ";
    $whereSql = implode(' AND ', $where);

    $cntStmt = $pdo->prepare("SELECT COUNT(*) {$fromClause} WHERE {$whereSql}");
    $cntStmt->execute($params);
    $totalFiltered = (int)$cntStmt->fetchColumn();

    $sql = "
        SELECT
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
        {$fromClause}
        WHERE {$whereSql}
        ORDER BY q.created_at DESC, q.cogi_id DESC
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
    ";
    $listParams = array_merge($params, [$offset, $limit]);
    $stmt = $pdo->prepare($sql);
    foreach ($listParams as $idx => $val) {
        $stmt->bindValue($idx + 1, $val, is_int($val) ? PDO::PARAM_INT : PDO::PARAM_STR);
    }
    $stmt->execute();
    $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $sumRow = $pdo->query("
        SELECT
            SUM(CASE WHEN q.status = 'OPEN' THEN 1 ELSE 0 END) AS open_count,
            SUM(CASE WHEN q.status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved_count,
            SUM(CASE WHEN q.status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_count,
            SUM(CASE WHEN q.status = 'OPEN' AND ISNULL(oh.quantity, 0) >= q.required_qty THEN 1 ELSE 0 END) AS ready_total_count,
            SUM(CASE WHEN q.status = 'OPEN' AND ISNULL(oh.quantity, 0) < 0 THEN 1 ELSE 0 END) AS blocked_negative_count,
            SUM(CASE WHEN q.status = 'OPEN' AND ISNULL(ptx.is_reversed, 0) = 1 THEN 1 ELSE 0 END) AS reversed_parent_count
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
        LEFT JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
            ON oh.parameter_id = q.component_item_id AND oh.location_id = q.issue_location_id AND oh.stock_type = 'UNRESTRICTED'
        LEFT JOIN dbo.STOCK_TRANSACTIONS ptx WITH (NOLOCK)
            ON ptx.transaction_id = q.parent_transaction_id
    ")->fetch(PDO::FETCH_ASSOC) ?: [];

    $locBreakdown = $pdo->query("
        SELECT
            q.issue_location_id AS location_id,
            ISNULL(loc.location_name, CONCAT('#', q.issue_location_id)) AS location_name,
            COUNT(*) AS open_cnt,
            COUNT(DISTINCT q.component_item_id) AS distinct_skus,
            SUM(CASE WHEN ISNULL(oh.quantity, 0) >= q.required_qty THEN 1 ELSE 0 END) AS ready_cnt,
            SUM(CASE WHEN ISNULL(oh.quantity, 0) < 0 THEN 1 ELSE 0 END) AS blocked_negative_cnt
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
        LEFT JOIN dbo.LOCATIONS loc WITH (NOLOCK) ON q.issue_location_id = loc.location_id
        LEFT JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
            ON oh.parameter_id = q.component_item_id AND oh.location_id = q.issue_location_id AND oh.stock_type = 'UNRESTRICTED'
        WHERE q.status = 'OPEN'
        GROUP BY q.issue_location_id, loc.location_name
        ORDER BY open_cnt DESC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $locations = $pdo->query("
        SELECT location_id, location_name, location_type
        FROM dbo.LOCATIONS WITH (NOLOCK)
        WHERE ISNULL(is_active, 1) = 1
        ORDER BY location_name ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $bfMode = $pdo->query("SELECT config_value FROM dbo.MES_SYSTEM_CONFIG WITH (NOLOCK) WHERE config_key = 'BACKFLUSH_SHORTAGE_MODE'")->fetchColumn() ?: 'COGI_QUEUE';

    cogiSuccess([
        'schema_ready' => true,
        'items' => $items,
        'pagination' => [
            'page' => $page,
            'limit' => $limit,
            'total' => $totalFiltered,
            'total_pages' => max(1, (int)ceil($totalFiltered / $limit)),
        ],
        'location_breakdown' => $locBreakdown,
        'locations' => $locations,
        'summary' => [
            'open_count' => (int)($sumRow['open_count'] ?? 0),
            'resolved_count' => (int)($sumRow['resolved_count'] ?? 0),
            'cancelled_count' => (int)($sumRow['cancelled_count'] ?? 0),
            'ready_total_count' => (int)($sumRow['ready_total_count'] ?? 0),
            'blocked_negative_count' => (int)($sumRow['blocked_negative_count'] ?? 0),
            'reversed_parent_count' => (int)($sumRow['reversed_parent_count'] ?? 0),
        ],
        'backflush_mode' => $bfMode,
    ]);
}

function handleSkuSummaryCogi(PDO $pdo, array $input): void {
    $locationId = !empty($input['location_id']) ? (int)$input['location_id'] : 0;
    $search = trim((string)($input['search'] ?? ''));
    $limit = min(max((int)($input['limit'] ?? 250), 1), 500);

    $where = ["q.status = 'OPEN'"];
    $params = [];
    if ($locationId > 0) {
        $where[] = 'q.issue_location_id = ?';
        $params[] = $locationId;
    }
    if ($search !== '') {
        $where[] = '(rm.sap_no LIKE ? OR rm.part_no LIKE ? OR rm.part_description LIKE ?)';
        $like = '%' . $search . '%';
        array_push($params, $like, $like, $like);
    }

    $sql = "
        WITH SAP_STK AS (
            SELECT LTRIM(RTRIM(Mat_No)) AS sap_no, SUM(ISNULL(Quantity, 0)) AS sap_qty
            FROM dbo.SAP_STG_ALL_STOCK WITH (NOLOCK)
            WHERE ISNULL(LTRIM(RTRIM(Mat_No)), '') != ''
            GROUP BY LTRIM(RTRIM(Mat_No))
        )
        SELECT TOP ({$limit})
            q.component_item_id,
            rm.sap_no AS rm_sap_no,
            rm.part_no AS rm_part_no,
            rm.part_description AS rm_description,
            q.issue_location_id,
            ISNULL(loc.location_name, CONCAT('#', q.issue_location_id)) AS issue_location_name,
            COUNT(*) AS open_rows_count,
            CAST(SUM(q.required_qty) AS DECIMAL(18,3)) AS total_required_qty,
            CAST(ISNULL(oh.quantity, 0) AS DECIMAL(18,3)) AS current_unrestricted_qty,
            CAST(ISNULL(s.sap_qty, 0) AS DECIMAL(18,3)) AS sap_stock_qty,
            CAST(SUM(q.required_qty) - CASE WHEN ISNULL(oh.quantity, 0) > 0 THEN ISNULL(oh.quantity, 0) ELSE 0 END AS DECIMAL(18,3)) AS net_shortage_qty,
            MIN(q.created_at) AS oldest_at,
            MAX(q.created_at) AS newest_at
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
        LEFT JOIN dbo.ITEMS rm WITH (NOLOCK) ON q.component_item_id = rm.item_id
        LEFT JOIN dbo.LOCATIONS loc WITH (NOLOCK) ON q.issue_location_id = loc.location_id
        LEFT JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
            ON oh.parameter_id = q.component_item_id AND oh.location_id = q.issue_location_id AND oh.stock_type = 'UNRESTRICTED'
        LEFT JOIN SAP_STK s ON LTRIM(RTRIM(rm.sap_no)) = s.sap_no
        WHERE " . implode(' AND ', $where) . "
        GROUP BY q.component_item_id, rm.sap_no, rm.part_no, rm.part_description, q.issue_location_id, loc.location_name, oh.quantity, s.sap_qty
        ORDER BY open_rows_count DESC, total_required_qty DESC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    cogiSuccess(['skus' => $rows]);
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

function handleBatchReprocessReadyCogi(PDO $pdo, array $input, int $userId): void {
    $locationId = !empty($input['location_id']) ? (int)$input['location_id'] : 0;
    $overrideLoc = !empty($input['override_location_id']) ? (int)$input['override_location_id'] : null;
    $limit = min(max((int)($input['limit'] ?? 200), 1), 200);

    $where = ["q.status = 'OPEN'"];
    $params = [];
    if ($locationId > 0) {
        $where[] = 'q.issue_location_id = ?';
        $params[] = $locationId;
    }

    if ($overrideLoc !== null) {
        $pickSql = "
            SELECT TOP ({$limit}) q.cogi_id
            FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
            INNER JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
                ON oh.parameter_id = q.component_item_id AND oh.location_id = ? AND oh.stock_type = 'UNRESTRICTED'
            WHERE " . implode(' AND ', $where) . " AND ISNULL(oh.quantity, 0) >= q.required_qty
            ORDER BY q.created_at ASC, q.cogi_id ASC
        ";
        array_unshift($params, $overrideLoc);
    } else {
        $pickSql = "
            SELECT TOP ({$limit}) q.cogi_id
            FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q WITH (NOLOCK)
            INNER JOIN dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
                ON oh.parameter_id = q.component_item_id AND oh.location_id = q.issue_location_id AND oh.stock_type = 'UNRESTRICTED'
            WHERE " . implode(' AND ', $where) . " AND ISNULL(oh.quantity, 0) >= q.required_qty
            ORDER BY q.created_at ASC, q.cogi_id ASC
        ";
    }

    $pickStmt = $pdo->prepare($pickSql);
    $pickStmt->execute($params);
    $ids = $pickStmt->fetchAll(PDO::FETCH_COLUMN);

    if (empty($ids)) {
        cogiSuccess(['resolved_count' => 0, 'failed_count' => 0, 'errors' => []], 'ไม่มีรายการที่สต็อกพร้อมตัดซ้ำในขณะนี้');
    }

    $resolved = 0;
    $errors = [];
    $stmt = $pdo->prepare("EXEC dbo.sp_ReprocessCogiItem @cogi_id = ?, @user_id = ?, @override_location_id = ?, @note = ?");
    foreach ($ids as $cid) {
        try {
            $stmt->execute([(int)$cid, $userId, $overrideLoc, 'Auto Batch Reprocess Ready via COGI Queue UI']);
            $stmt->closeCursor();
            $resolved++;
        } catch (Throwable $e) {
            $errors[] = ['cogi_id' => (int)$cid, 'error' => $e->getMessage()];
        }
    }

    writeLog($pdo, 'BATCH_REPROCESS_READY_COGI', 'COGI_QUEUE', 'AUTO_READY', null, [
        'location_id' => $locationId,
        'override_location_id' => $overrideLoc,
        'resolved_count' => $resolved,
        'failed_count' => count($errors),
    ], 'Batch Reprocess Ready COGI items');

    cogiSuccess([
        'resolved_count' => $resolved,
        'failed_count' => count($errors),
        'errors' => array_slice($errors, 0, 10),
    ], sprintf('ตัดสต็อกที่พร้อมสำเร็จ %d รายการ (ไม่สำเร็จ %d รายการ)', $resolved, count($errors)));
}

function handleCancelCogi(PDO $pdo, array $input, int $userId): void {
    $cogiId = (int)($input['cogi_id'] ?? 0);
    $reason = trim((string)($input['reason'] ?? ''));
    if ($cogiId <= 0) throw new InvalidArgumentException('กรุณาระบุ cogi_id ที่ถูกต้อง');
    if ($reason === '') throw new InvalidArgumentException('กรุณาระบุเหตุผลการยกเลิกรายการ COGI');

    $pdo->beginTransaction();
    $oldStmt = $pdo->prepare("SELECT cogi_id, status, required_qty, component_item_id, created_at FROM dbo.MES_BACKFLUSH_ERROR_QUEUE WITH (UPDLOCK, HOLDLOCK) WHERE cogi_id = ?");
    $oldStmt->execute([$cogiId]);
    $old = $oldStmt->fetch(PDO::FETCH_ASSOC);
    if (!$old) throw new InvalidArgumentException('ไม่พบรายการ COGI');
    if ($old['status'] !== 'OPEN') throw new InvalidArgumentException('สามารถยกเลิกได้เฉพาะรายการสถานะ OPEN เท่านั้น');

    if (!empty($old['created_at'])) {
        $periodStmt = $pdo->prepare("
            SELECT TOP 1 period_id
            FROM dbo.ACCOUNTING_PERIODS WITH (NOLOCK)
            WHERE fiscal_year = YEAR(CAST(? AS DATETIME))
              AND fiscal_month = MONTH(CAST(? AS DATETIME))
              AND status = 'HARD_CLOSE'
        ");
        $periodStmt->execute([$old['created_at'], $old['created_at']]);
        if ($periodStmt->fetchColumn()) {
            throw new InvalidArgumentException('ไม่สามารถยกเลิกรายการ COGI ในงวดบัญชีที่ปิดถาวร (HARD_CLOSE) ได้');
        }
    }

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

function handleBatchCancelCogi(PDO $pdo, array $input, int $userId): void {
    $mode = trim((string)($input['mode'] ?? 'selected'));
    $reason = trim((string)($input['reason'] ?? ''));
    if (mb_strlen($reason) < 5) {
        throw new InvalidArgumentException('กรุณาระบุเหตุผลการยกเลิกอย่างน้อย 5 ตัวอักษร (สำหรับ Audit Trail)');
    }
    $note = mb_substr('[BATCH CANCEL] ' . $reason, 0, 500);

    $pdo->beginTransaction();
    $affected = 0;

    if ($mode === 'selected') {
        $rawIds = $input['cogi_ids'] ?? [];
        if (!is_array($rawIds) || empty($rawIds) || count($rawIds) > 500) {
            throw new InvalidArgumentException('กรุณาเลือกรายการ 1–500 รายการต่อครั้ง');
        }
        $cleanIds = array_values(array_unique(array_filter(array_map('intval', $rawIds), fn($v) => $v > 0)));
        if (empty($cleanIds)) throw new InvalidArgumentException('ไม่พบ cogi_id ที่ถูกต้อง');
        $ph = implode(',', array_fill(0, count($cleanIds), '?'));
        $sql = "
            UPDATE dbo.MES_BACKFLUSH_ERROR_QUEUE
            SET status = 'CANCELLED',
                resolved_by_user_id = ?,
                resolved_at = GETDATE(),
                resolution_note = ?
            WHERE status = 'OPEN'
              AND cogi_id IN ({$ph})
              AND NOT EXISTS (
                  SELECT 1 FROM dbo.ACCOUNTING_PERIODS ap WITH (NOLOCK)
                  WHERE ap.fiscal_year = YEAR(created_at)
                    AND ap.fiscal_month = MONTH(created_at)
                    AND ap.status = 'HARD_CLOSE'
              )
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute(array_merge([$userId, $note], $cleanIds));
        $affected = $stmt->rowCount();
    } elseif ($mode === 'reversed_parents') {
        $sql = "
            UPDATE q
            SET q.status = 'CANCELLED',
                q.resolved_by_user_id = ?,
                q.resolved_at = GETDATE(),
                q.resolution_note = ?
            FROM dbo.MES_BACKFLUSH_ERROR_QUEUE q
            INNER JOIN dbo.STOCK_TRANSACTIONS ptx ON ptx.transaction_id = q.parent_transaction_id
            WHERE q.status = 'OPEN'
              AND ISNULL(ptx.is_reversed, 0) = 1
              AND NOT EXISTS (
                  SELECT 1 FROM dbo.ACCOUNTING_PERIODS ap WITH (NOLOCK)
                  WHERE ap.fiscal_year = YEAR(q.created_at)
                    AND ap.fiscal_month = MONTH(q.created_at)
                    AND ap.status = 'HARD_CLOSE'
              )
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$userId, $note]);
        $affected = $stmt->rowCount();
    } elseif ($mode === 'by_location_before_date') {
        if (!hasPermission('manage_settings') && !hasRole(['admin', 'creator'])) {
            $pdo->rollBack();
            cogiError('เฉพาะ Admin / manage_settings เท่านั้นที่สามารถล้างคิว COGI ตามคลังและวันที่ย้อนหลังได้', 403);
        }
        $locationId = (int)($input['location_id'] ?? 0);
        $beforeDate = trim((string)($input['before_date'] ?? ''));
        if ($locationId <= 0 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $beforeDate)) {
            throw new InvalidArgumentException('กรุณาระบุคลัง Issue และวันที่ตัดยอด (YYYY-MM-DD) ให้ถูกต้อง');
        }
        $sql = "
            UPDATE dbo.MES_BACKFLUSH_ERROR_QUEUE
            SET status = 'CANCELLED',
                resolved_by_user_id = ?,
                resolved_at = GETDATE(),
                resolution_note = ?
            WHERE status = 'OPEN'
              AND issue_location_id = ?
              AND CAST(created_at AS DATE) <= ?
              AND NOT EXISTS (
                  SELECT 1 FROM dbo.ACCOUNTING_PERIODS ap WITH (NOLOCK)
                  WHERE ap.fiscal_year = YEAR(created_at)
                    AND ap.fiscal_month = MONTH(created_at)
                    AND ap.status = 'HARD_CLOSE'
              )
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$userId, $note, $locationId, $beforeDate]);
        $affected = $stmt->rowCount();
    } else {
        throw new InvalidArgumentException('ไม่รองรับ mode การยกเลิกที่ระบุ');
    }

    $pdo->commit();

    writeLog($pdo, 'BATCH_CANCEL_COGI', 'COGI_QUEUE', strtoupper($mode), null, [
        'mode' => $mode,
        'affected_rows' => $affected,
        'location_id' => $input['location_id'] ?? null,
        'before_date' => $input['before_date'] ?? null,
        'reason' => $reason,
    ], $note);

    cogiSuccess(['affected_rows' => $affected, 'mode' => $mode], sprintf('ยกเลิกรายการ COGI แบบกลุ่มสำเร็จ %d รายการ', $affected));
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
