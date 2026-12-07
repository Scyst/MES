<?php
/**
 * Self-contained Toolbox API for Phase 1 Enterprise Master Data:
 *   - Cost Centers (SAP CO)
 *   - Work Centers (58 SAP_STG_OPERATION_SLIP WorkCenters) & Machine Mapping
 *   - Accounting Period Lock (OPEN | SOFT_CLOSE | HARD_CLOSE)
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

function ccJsonSuccess($data = null, string $message = 'OK'): void {
    echo json_encode(['success' => true, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function ccJsonError(string $message, int $httpCode = 400): void {
    http_response_code($httpCode);
    echo json_encode(['success' => false, 'data' => null, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!hasPermission('manage_settings') && !hasPermission('manage_production') && !hasRole(['admin', 'creator'])) {
    ccJsonError('คุณไม่มีสิทธิ์เข้าถึงการตั้งค่า Cost Center / Work Center / ปิดงวดบัญชี (ต้องมีสิทธิ์ manage_settings หรือ manage_production)', 403);
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method !== 'GET' && $method !== 'HEAD' && $method !== 'OPTIONS') {
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if (empty($headerToken) || empty($sessionToken) || !hash_equals($sessionToken, $headerToken)) {
        ccJsonError('CSRF token validation failed. กรุณารีเฟรชหน้าจอ', 403);
    }
}

$rawBody = file_get_contents('php://input');
$jsonBody = ($rawBody !== false && trim($rawBody) !== '') ? (json_decode($rawBody, true) ?: []) : [];
$input = array_merge($_GET, $_POST, is_array($jsonBody) ? $jsonBody : []);
$action = trim((string)($input['action'] ?? 'get_overview'));
$currentUser = $_SESSION['user'] ?? [];
$userId = (int)($currentUser['id'] ?? 0);

try {
    // Verify Phase 1 schema is migrated
    $schemaReady = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.COST_CENTERS', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    if ($schemaReady === 0) {
        ccJsonSuccess([
            'schema_ready' => false,
            'cost_centers' => [],
            'work_centers' => [],
            'machines' => [],
            'locations' => [],
            'periods' => [],
            'movement_types' => [],
        ], 'กรุณารันไฟล์ migrations/phase1/01_schema_migration_phase1.sql และ 02_seed_phase1_master_data.sql บนฐานข้อมูลก่อนใช้งาน');
    }

    switch ($action) {
        case 'get_overview':
            handleGetOverview($pdo);
            break;

        case 'save_cost_center':
            handleSaveCostCenter($pdo, $input);
            break;

        case 'toggle_cost_center':
            handleToggleCostCenter($pdo, $input);
            break;

        case 'save_work_center':
            handleSaveWorkCenter($pdo, $input);
            break;

        case 'sync_sap_work_centers':
            handleSyncSapWorkCenters($pdo);
            break;

        case 'map_work_center_machine':
            handleMapMachine($pdo, $input);
            break;

        case 'unmap_work_center_machine':
            handleUnmapMachine($pdo, $input);
            break;

        case 'save_accounting_period':
            handleSaveAccountingPeriod($pdo, $input, $userId);
            break;

        case 'update_period_status':
            handleUpdatePeriodStatus($pdo, $input, $userId);
            break;

        case 'get_period_cockpit':
            handleGetPeriodCockpit($pdo, $input);
            break;

        case 'get_cost_center_actuals':
            handleGetCostCenterActuals($pdo, $input);
            break;

        // Phase 2 (P2-06): 2 Independent Bulk Master Data Export/Import Sets (.xlsx)
        case 'export_machine_mapping':
            handleExportMachineMapping($pdo);
            break;

        case 'import_machine_mapping':
            handleImportMachineMapping($pdo, $input);
            break;

        case 'export_item_routing':
            handleExportItemRouting($pdo);
            break;

        case 'import_item_routing':
            handleImportItemRouting($pdo, $input);
            break;

        default:
            ccJsonError("ไม่พบ Action '{$action}' ใน Cost Center API", 400);
    }
} catch (InvalidArgumentException $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    ccJsonError($e->getMessage(), 400);
} catch (Throwable $e) {
    handleApiError($e, $pdo ?? null, $input ?? $_REQUEST);
}

function handleGetOverview(PDO $pdo): void {
    $costCenters = $pdo->query("
        SELECT cc.*,
               (SELECT COUNT(*) FROM dbo.WORK_CENTERS wc WITH (NOLOCK) WHERE wc.cost_center_id = cc.cost_center_id AND wc.is_active = 1) AS work_center_count
        FROM dbo.COST_CENTERS cc WITH (NOLOCK)
        ORDER BY cc.cost_center_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $workCenters = $pdo->query("
        SELECT wc.*,
               cc.cost_center_code, cc.cost_center_name,
               l.location_name AS default_location_name
        FROM dbo.WORK_CENTERS wc WITH (NOLOCK)
        LEFT JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON wc.cost_center_id = cc.cost_center_id
        LEFT JOIN " . LOCATIONS_TABLE . " l WITH (NOLOCK) ON wc.default_location_id = l.location_id
        ORDER BY wc.work_center_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $mappings = $pdo->query("
        SELECT wcm.wc_machine_id, wcm.work_center_id, wcm.machine_id, wcm.is_primary,
               m.machine_code, m.machine_name, m.line, m.status, ISNULL(m.is_loto, 0) AS is_loto
        FROM dbo.WORK_CENTER_MACHINES wcm WITH (NOLOCK)
        JOIN " . PE_MACHINES_TABLE . " m WITH (NOLOCK) ON wcm.machine_id = m.machine_id
        ORDER BY wcm.is_primary DESC, m.machine_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $mapByWc = [];
    foreach ($mappings as $m) {
        $mapByWc[(int)$m['work_center_id']][] = $m;
    }
    foreach ($workCenters as &$wc) {
        $wc['machines'] = $mapByWc[(int)$wc['work_center_id']] ?? [];
    }
    unset($wc);

    $machines = $pdo->query("
        SELECT machine_id, machine_code, machine_name, line, status, ISNULL(is_loto, 0) AS is_loto, loto_reason
        FROM " . PE_MACHINES_TABLE . " WITH (NOLOCK)
        WHERE is_active = 1
        ORDER BY line ASC, machine_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $locations = $pdo->query("
        SELECT location_id, location_name, location_type, production_line
        FROM " . LOCATIONS_TABLE . " WITH (NOLOCK)
        WHERE is_active = 1
        ORDER BY location_name ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $periods = $pdo->query("
        SELECT ap.*, COALESCE(NULLIF(u.fullname, ''), u.username) AS closed_by_name
        FROM dbo.ACCOUNTING_PERIODS ap WITH (NOLOCK)
        LEFT JOIN " . USERS_TABLE . " u WITH (NOLOCK) ON ap.closed_by_user_id = u.id
        ORDER BY ap.fiscal_year DESC, ap.fiscal_month DESC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $movementTypes = $pdo->query("
        SELECT movement_code, movement_name, legacy_txn_type, stock_direction, reversal_code, is_active
        FROM dbo.MOVEMENT_TYPES WITH (NOLOCK)
        ORDER BY movement_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $sapWcCount = (int)$pdo->query("
        SELECT COUNT(DISTINCT LTRIM(RTRIM(WorkCenter)))
        FROM dbo.SAP_STG_OPERATION_SLIP WITH (NOLOCK)
        WHERE WorkCenter IS NOT NULL AND LTRIM(RTRIM(WorkCenter)) != ''
    ")->fetchColumn();

    ccJsonSuccess([
        'schema_ready' => true,
        'cost_centers' => $costCenters,
        'work_centers' => $workCenters,
        'machines' => $machines,
        'locations' => $locations,
        'periods' => $periods,
        'movement_types' => $movementTypes,
        'sap_wc_count' => $sapWcCount,
    ], 'Loaded Cost Center & Work Center overview');
}

function handleSaveCostCenter(PDO $pdo, array $input): void {
    $id = (int)($input['cost_center_id'] ?? 0);
    $code = strtoupper(trim((string)($input['cost_center_code'] ?? '')));
    $name = trim((string)($input['cost_center_name'] ?? ''));
    $plant = trim((string)($input['plant_code'] ?? '1820')) ?: '1820';
    $dept = trim((string)($input['department'] ?? ''));
    $laborRate = max(0.0, round((float)($input['std_labor_rate_hr'] ?? 0), 4));
    $machRate = max(0.0, round((float)($input['std_machine_rate_hr'] ?? 0), 4));
    $ohRate = max(0.0, round((float)($input['std_oh_rate_hr'] ?? 0), 4));

    if ($code === '' || $name === '') {
        throw new InvalidArgumentException('กรุณาระบุรหัสและชื่อ Cost Center');
    }

    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            $oldStmt = $pdo->prepare("SELECT * FROM dbo.COST_CENTERS WITH (UPDLOCK) WHERE cost_center_id = ?");
            $oldStmt->execute([$id]);
            $old = $oldStmt->fetch(PDO::FETCH_ASSOC);
            if (!$old) {
                $pdo->rollBack();
                ccJsonError('ไม่พบข้อมูล Cost Center ที่ต้องการแก้ไข', 404);
            }

            $upd = $pdo->prepare("
                UPDATE dbo.COST_CENTERS
                SET cost_center_code = ?, cost_center_name = ?, plant_code = ?, department = ?,
                    std_labor_rate_hr = ?, std_machine_rate_hr = ?, std_oh_rate_hr = ?, updated_at = GETDATE()
                WHERE cost_center_id = ?
            ");
            $upd->execute([$code, $name, $plant, $dept !== '' ? $dept : null, $laborRate, $machRate, $ohRate, $id]);
            writeLog($pdo, 'UPDATE_COST_CENTER', 'COST_CENTER_API', (string)$id, $old, $input, "Updated Cost Center {$code}");
        } else {
            $ins = $pdo->prepare("
                INSERT INTO dbo.COST_CENTERS (cost_center_code, cost_center_name, plant_code, department, std_labor_rate_hr, std_machine_rate_hr, std_oh_rate_hr, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1)
            ");
            $ins->execute([$code, $name, $plant, $dept !== '' ? $dept : null, $laborRate, $machRate, $ohRate]);
            $id = (int)$pdo->lastInsertId();
            writeLog($pdo, 'CREATE_COST_CENTER', 'COST_CENTER_API', (string)$id, null, $input, "Created Cost Center {$code}");
        }
        $pdo->commit();
        ccJsonSuccess(['cost_center_id' => $id], "บันทึก Cost Center {$code} เรียบร้อยแล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleToggleCostCenter(PDO $pdo, array $input): void {
    $id = (int)($input['cost_center_id'] ?? 0);
    if ($id <= 0) throw new InvalidArgumentException('กรุณาระบุ Cost Center ID');
    $isActive = !empty($input['is_active']) ? 1 : 0;

    $pdo->prepare("UPDATE dbo.COST_CENTERS SET is_active = ?, updated_at = GETDATE() WHERE cost_center_id = ?")->execute([$isActive, $id]);
    writeLog($pdo, 'TOGGLE_COST_CENTER', 'COST_CENTER_API', (string)$id, null, ['is_active' => $isActive], 'Toggled Cost Center active status');
    ccJsonSuccess(['cost_center_id' => $id, 'is_active' => $isActive], 'อัปเดตสถานะ Cost Center เรียบร้อยแล้ว');
}

function handleSaveWorkCenter(PDO $pdo, array $input): void {
    $id = (int)($input['work_center_id'] ?? 0);
    $code = strtoupper(trim((string)($input['work_center_code'] ?? '')));
    $name = trim((string)($input['work_center_name'] ?? ''));
    $plant = trim((string)($input['plant_code'] ?? '1820')) ?: '1820';
    $ccId = !empty($input['cost_center_id']) ? (int)$input['cost_center_id'] : null;
    $locId = !empty($input['default_location_id']) ? (int)$input['default_location_id'] : null;
    $cap = max(0.0, min(24.0, round((float)($input['capacity_hrs_day'] ?? 16), 2)));

    if ($code === '' || $name === '') {
        throw new InvalidArgumentException('กรุณาระบุรหัสและชื่อ Work Center');
    }

    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            $oldStmt = $pdo->prepare("SELECT * FROM dbo.WORK_CENTERS WITH (UPDLOCK) WHERE work_center_id = ?");
            $oldStmt->execute([$id]);
            $old = $oldStmt->fetch(PDO::FETCH_ASSOC);
            if (!$old) {
                $pdo->rollBack();
                ccJsonError('ไม่พบข้อมูล Work Center', 404);
            }
            $pdo->prepare("
                UPDATE dbo.WORK_CENTERS
                SET work_center_code = ?, work_center_name = ?, plant_code = ?, cost_center_id = ?, default_location_id = ?, capacity_hrs_day = ?, updated_at = GETDATE()
                WHERE work_center_id = ?
            ")->execute([$code, $name, $plant, $ccId, $locId, $cap, $id]);
            writeLog($pdo, 'UPDATE_WORK_CENTER', 'COST_CENTER_API', (string)$id, $old, $input, "Updated Work Center {$code}");
        } else {
            $pdo->prepare("
                INSERT INTO dbo.WORK_CENTERS (work_center_code, work_center_name, plant_code, cost_center_id, default_location_id, capacity_hrs_day, is_active)
                VALUES (?, ?, ?, ?, ?, ?, 1)
            ")->execute([$code, $name, $plant, $ccId, $locId, $cap]);
            $id = (int)$pdo->lastInsertId();
            writeLog($pdo, 'CREATE_WORK_CENTER', 'COST_CENTER_API', (string)$id, null, $input, "Created Work Center {$code}");
        }
        $pdo->commit();
        ccJsonSuccess(['work_center_id' => $id], "บันทึก Work Center {$code} เรียบร้อยแล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleSyncSapWorkCenters(PDO $pdo): void {
    $pdo->beginTransaction();
    try {
        $sql = "
            WITH SapWCs AS (
                SELECT
                    LTRIM(RTRIM(WorkCenter)) AS wc_code,
                    COALESCE(NULLIF(LTRIM(RTRIM(MIN(OptShortText))), ''), LTRIM(RTRIM(WorkCenter))) AS wc_name,
                    COALESCE(NULLIF(LTRIM(RTRIM(MIN(Plant))), ''), '1820') AS plant_code
                FROM dbo.SAP_STG_OPERATION_SLIP WITH (NOLOCK)
                WHERE WorkCenter IS NOT NULL AND LTRIM(RTRIM(WorkCenter)) != ''
                GROUP BY LTRIM(RTRIM(WorkCenter))
            )
            MERGE dbo.WORK_CENTERS AS T
            USING (
                SELECT s.wc_code, s.wc_name, s.plant_code, cc.cost_center_id
                FROM SapWCs s
                LEFT JOIN dbo.COST_CENTERS cc ON cc.cost_center_code = CASE
                    WHEN s.wc_code LIKE 'SCESBA%' THEN 'CC-1820-PRESS'
                    WHEN s.wc_code LIKE 'SCEBEA%' OR s.wc_code LIKE 'SCEPBA%' OR s.wc_code LIKE 'SCEROA%' THEN 'CC-1820-BEND'
                    WHEN s.wc_code LIKE 'SCESGA%' OR s.wc_code LIKE 'SCEOAS%' THEN 'CC-1820-SPOT'
                    WHEN s.wc_code LIKE 'SCEGWA%' THEN 'CC-1820-WELD'
                    WHEN s.wc_code LIKE 'SCECOA%' OR s.wc_code LIKE 'SCEHGA%' THEN 'CC-1820-PAINT'
                    WHEN s.wc_code LIKE 'SCEASA%' THEN 'CC-1820-ASSY'
                    WHEN s.wc_code LIKE 'SCB1F%'  THEN 'CC-1820-INJ'
                    ELSE 'CC-1820-OTHER'
                END
            ) AS S
            ON T.work_center_code = S.wc_code
            WHEN NOT MATCHED THEN
                INSERT (work_center_code, work_center_name, plant_code, cost_center_id, is_active)
                VALUES (S.wc_code, S.wc_name, S.plant_code, S.cost_center_id, 1);
        ";
        $affected = $pdo->exec($sql);
        writeLog($pdo, 'SYNC_SAP_WORK_CENTERS', 'COST_CENTER_API', 'SAP_STG_OPERATION_SLIP', null, ['inserted_count' => $affected], 'Synced SAP Work Centers from SAP_STG_OPERATION_SLIP');
        $pdo->commit();
        ccJsonSuccess(['inserted_count' => (int)$affected], "ซิงค์ Work Center จาก SAP เรียบร้อยแล้ว (เพิ่มใหม่ {$affected} รายการ)");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleMapMachine(PDO $pdo, array $input): void {
    $wcId = (int)($input['work_center_id'] ?? 0);
    $machineId = (int)($input['machine_id'] ?? 0);
    $isPrimary = !empty($input['is_primary']) ? 1 : 0;
    if ($wcId <= 0 || $machineId <= 0) {
        throw new InvalidArgumentException('กรุณาเลือก Work Center และเครื่องจักรให้ถูกต้อง');
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare("
            MERGE dbo.WORK_CENTER_MACHINES AS T
            USING (SELECT ? AS work_center_id, ? AS machine_id) AS S
            ON (T.work_center_id = S.work_center_id AND T.machine_id = S.machine_id)
            WHEN MATCHED THEN UPDATE SET is_primary = ?
            WHEN NOT MATCHED THEN INSERT (work_center_id, machine_id, is_primary) VALUES (S.work_center_id, S.machine_id, ?);
        ")->execute([$wcId, $machineId, $isPrimary, $isPrimary]);

        // Propagate Cost Center to PE_MACHINES if Work Center has one
        $pdo->prepare("
            UPDATE m
            SET m.cost_center_id = wc.cost_center_id
            FROM " . PE_MACHINES_TABLE . " m
            JOIN dbo.WORK_CENTERS wc ON wc.work_center_id = ?
            WHERE m.machine_id = ? AND wc.cost_center_id IS NOT NULL
        ")->execute([$wcId, $machineId]);

        writeLog($pdo, 'MAP_WC_MACHINE', 'COST_CENTER_API', "{$wcId}:{$machineId}", null, ['is_primary' => $isPrimary], 'Mapped machine to Work Center');
        $pdo->commit();
        ccJsonSuccess(['work_center_id' => $wcId, 'machine_id' => $machineId], 'ผูกเครื่องจักรเข้ากับ Work Center สำเร็จ');
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleUnmapMachine(PDO $pdo, array $input): void {
    $wcId = (int)($input['work_center_id'] ?? 0);
    $machineId = (int)($input['machine_id'] ?? 0);
    if ($wcId <= 0 || $machineId <= 0) {
        throw new InvalidArgumentException('กรุณาระบุ Work Center และเครื่องจักร');
    }

    $pdo->prepare("DELETE FROM dbo.WORK_CENTER_MACHINES WHERE work_center_id = ? AND machine_id = ?")->execute([$wcId, $machineId]);
    writeLog($pdo, 'UNMAP_WC_MACHINE', 'COST_CENTER_API', "{$wcId}:{$machineId}", null, null, 'Unmapped machine from Work Center');
    ccJsonSuccess(['work_center_id' => $wcId, 'machine_id' => $machineId], 'ยกเลิกการผูกเครื่องจักรแล้ว');
}

function verifyClosingESignature(PDO $pdo, int $userId, string $password, string $targetLabel, string $actionLabel = 'HARD_CLOSE'): void {
    $pwd = trim($password);
    if ($pwd === '') {
        throw new InvalidArgumentException('กรุณากรอกรหัสผ่านเพื่อลงนามอิเล็กทรอนิกส์ (E-Signature) สำหรับการปิดหรือปลดล็อกงวดบัญชี HARD_CLOSE');
    }
    $stmt = $pdo->prepare('SELECT password, is_active FROM dbo.' . USERS_TABLE . ' WITH (NOLOCK) WHERE id = ?');
    $stmt->execute([$userId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row || (int)($row['is_active'] ?? 1) !== 1 || !password_verify($pwd, (string)$row['password'])) {
        writeLog($pdo, 'E_SIGN_FAILED', 'COST_CENTER_API', $targetLabel, null, ['action' => $actionLabel], "Failed E-Signature verification ({$actionLabel})");
        ccJsonError('รหัสผ่านลงนามอิเล็กทรอนิกส์ (E-Signature) ไม่ถูกต้อง', 403);
    }
}

function handleSaveAccountingPeriod(PDO $pdo, array $input, int $userId): void {
    $year = (int)($input['fiscal_year'] ?? date('Y'));
    $month = (int)($input['fiscal_month'] ?? date('n'));
    $status = strtoupper(trim((string)($input['status'] ?? 'OPEN')));
    $notes = trim((string)($input['notes'] ?? ''));
    $password = (string)($input['password'] ?? '');

    if ($year < 2020 || $year > 2099 || $month < 1 || $month > 12) {
        throw new InvalidArgumentException('ปีหรือเดือนของงวดบัญชีไม่ถูกต้อง');
    }
    if (!in_array($status, ['OPEN', 'SOFT_CLOSE', 'HARD_CLOSE'], true)) {
        throw new InvalidArgumentException('สถานะงวดบัญชีต้องเป็น OPEN, SOFT_CLOSE หรือ HARD_CLOSE');
    }

    $preStmt = $pdo->prepare('SELECT period_id, status FROM dbo.ACCOUNTING_PERIODS WITH (NOLOCK) WHERE fiscal_year = ? AND fiscal_month = ?');
    $preStmt->execute([$year, $month]);
    $existing = $preStmt->fetch(PDO::FETCH_ASSOC);
    $prevStatus = strtoupper((string)($existing['status'] ?? ''));
    $requiresESign = ($status === 'HARD_CLOSE') || ($prevStatus === 'HARD_CLOSE' && $status !== 'HARD_CLOSE');
    if ($requiresESign) {
        $actionLabel = $status === 'HARD_CLOSE' ? 'HARD_CLOSE' : "UNLOCK_HARD_CLOSE:{$status}";
        verifyClosingESignature($pdo, $userId, $password, "{$year}-{$month}", $actionLabel);
    }

    $startDate = sprintf('%04d-%02d-01', $year, $month);
    $endDate = date('Y-m-t', strtotime($startDate));

    $pdo->beginTransaction();
    try {
        if (!$requiresESign) {
            $lockStmt = $pdo->prepare('SELECT status FROM dbo.ACCOUNTING_PERIODS WITH (UPDLOCK) WHERE fiscal_year = ? AND fiscal_month = ?');
            $lockStmt->execute([$year, $month]);
            $lockedStatus = strtoupper((string)($lockStmt->fetchColumn() ?: ''));
            if ($lockedStatus === 'HARD_CLOSE' && $status !== 'HARD_CLOSE') {
                $pdo->rollBack();
                throw new InvalidArgumentException('งวดบัญชีนี้ถูกปิดถาวร (HARD_CLOSE) แล้ว กรุณารีเฟรชและลงนาม E-Signature ก่อนปลดล็อก');
            }
        }

        $pdo->prepare("
            MERGE dbo.ACCOUNTING_PERIODS AS T
            USING (SELECT ? AS fiscal_year, ? AS fiscal_month) AS S
            ON (T.fiscal_year = S.fiscal_year AND T.fiscal_month = S.fiscal_month)
            WHEN MATCHED THEN
                UPDATE SET status = ?, notes = ?,
                           closed_by_user_id = CASE WHEN ? = 'OPEN' THEN NULL ELSE ? END,
                           closed_at = CASE WHEN ? = 'OPEN' THEN NULL ELSE GETDATE() END
            WHEN NOT MATCHED THEN
                INSERT (fiscal_year, fiscal_month, period_start_date, period_end_date, status, closed_by_user_id, closed_at, notes)
                VALUES (S.fiscal_year, S.fiscal_month, ?, ?, ?, CASE WHEN ? = 'OPEN' THEN NULL ELSE ? END, CASE WHEN ? = 'OPEN' THEN NULL ELSE GETDATE() END, ?);
        ")->execute([
            $year, $month,
            $status, $notes !== '' ? $notes : null, $status, $userId, $status,
            $startDate, $endDate, $status, $status, $userId, $status, $notes !== '' ? $notes : null,
        ]);

        writeLog($pdo, 'SAVE_ACCOUNTING_PERIOD', 'COST_CENTER_API', "{$year}-{$month}", $existing ?: null, ['status' => $status, 'notes' => $notes, 'e_signed' => $requiresESign], "Set accounting period {$year}-{$month} to {$status}");
        $pdo->commit();
        ccJsonSuccess(['fiscal_year' => $year, 'fiscal_month' => $month, 'status' => $status], "บันทึกงวดบัญชี {$month}/{$year} ({$status}) เรียบร้อยแล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleUpdatePeriodStatus(PDO $pdo, array $input, int $userId): void {
    $periodId = (int)($input['period_id'] ?? 0);
    $status = strtoupper(trim((string)($input['status'] ?? '')));
    $notes = trim((string)($input['notes'] ?? ''));
    $password = (string)($input['password'] ?? '');

    if ($periodId <= 0 || !in_array($status, ['OPEN', 'SOFT_CLOSE', 'HARD_CLOSE'], true)) {
        throw new InvalidArgumentException('ข้อมูล Period ID หรือสถานะไม่ถูกต้อง');
    }

    $preStmt = $pdo->prepare('SELECT period_id, status FROM dbo.ACCOUNTING_PERIODS WITH (NOLOCK) WHERE period_id = ?');
    $preStmt->execute([$periodId]);
    $preRow = $preStmt->fetch(PDO::FETCH_ASSOC);
    if (!$preRow) {
        ccJsonError('ไม่พบงวดบัญชีที่ระบุ', 404);
    }

    $prevStatus = strtoupper((string)($preRow['status'] ?? ''));
    $requiresESign = ($status === 'HARD_CLOSE') || ($prevStatus === 'HARD_CLOSE' && $status !== 'HARD_CLOSE');
    if ($requiresESign) {
        $actionLabel = $status === 'HARD_CLOSE' ? 'HARD_CLOSE' : "UNLOCK_HARD_CLOSE:{$status}";
        verifyClosingESignature($pdo, $userId, $password, "period:{$periodId}", $actionLabel);
    }

    $pdo->beginTransaction();
    try {
        $oldStmt = $pdo->prepare("SELECT * FROM dbo.ACCOUNTING_PERIODS WITH (UPDLOCK) WHERE period_id = ?");
        $oldStmt->execute([$periodId]);
        $old = $oldStmt->fetch(PDO::FETCH_ASSOC);
        if (!$old) {
            $pdo->rollBack();
            ccJsonError('ไม่พบงวดบัญชีที่ระบุ', 404);
        }
        if (strtoupper((string)$old['status']) === 'HARD_CLOSE' && $status !== 'HARD_CLOSE' && !$requiresESign) {
            $pdo->rollBack();
            throw new InvalidArgumentException('งวดบัญชีนี้ถูกปิดถาวร (HARD_CLOSE) แล้ว กรุณารีเฟรชและลงนาม E-Signature ก่อนปลดล็อก');
        }

        $pdo->prepare("
            UPDATE dbo.ACCOUNTING_PERIODS
            SET status = ?,
                notes = CASE WHEN ? != '' THEN ? ELSE notes END,
                closed_by_user_id = CASE WHEN ? = 'OPEN' THEN NULL ELSE ? END,
                closed_at = CASE WHEN ? = 'OPEN' THEN NULL ELSE GETDATE() END
            WHERE period_id = ?
        ")->execute([$status, $notes, $notes, $status, $userId, $status, $periodId]);

        writeLog($pdo, 'UPDATE_PERIOD_STATUS', 'COST_CENTER_API', (string)$periodId, $old, ['status' => $status, 'notes' => $notes, 'e_signed' => $requiresESign], "Changed period {$old['fiscal_month']}/{$old['fiscal_year']} to {$status}");
        $pdo->commit();
        ccJsonSuccess(['period_id' => $periodId, 'status' => $status], "เปลี่ยนสถานะงวดบัญชี {$old['fiscal_month']}/{$old['fiscal_year']} เป็น {$status} สำเร็จ");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

/** Period Closing Pre-Check Cockpit (OB52 / MMPV Readiness Gates). */
function handleGetPeriodCockpit(PDO $pdo, array $input): void {
    $year = (int)($input['fiscal_year'] ?? date('Y'));
    $month = (int)($input['fiscal_month'] ?? date('n'));
    if ($year < 2020 || $year > 2099 || $month < 1 || $month > 12) {
        throw new InvalidArgumentException('ปีหรือเดือนงวดบัญชีไม่ถูกต้อง');
    }
    $startDate = sprintf('%04d-%02d-01', $year, $month);
    $endDate = date('Y-m-t', strtotime($startDate));

    $cogiStmt = $pdo->prepare("
        SELECT
            SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS open_cogi_total,
            SUM(CASE WHEN status = 'OPEN' AND CAST(created_at AS DATE) BETWEEN ? AND ? THEN 1 ELSE 0 END) AS open_cogi_month
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE WITH (NOLOCK)
    ");
    $cogiStmt->execute([$startDate, $endDate]);
    $cogi = $cogiStmt->fetch(PDO::FETCH_ASSOC) ?: [];

    $negStock = (int)$pdo->query("SELECT COUNT(*) FROM dbo.INVENTORY_ONHAND WITH (NOLOCK) WHERE quantity < 0")->fetchColumn();
    $openJobs = (int)$pdo->query("SELECT COUNT(*) FROM dbo.PRODUCTION_JOBS WITH (NOLOCK) WHERE status IN ('RUNNING', 'PAUSED', 'QUEUED')")->fetchColumn();

    $unlockedStmt = $pdo->prepare("
        SELECT COUNT(DISTINCT st.ProductionDate)
        FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
        LEFT JOIN dbo.DAILY_PL_STATUS ps WITH (NOLOCK) ON ps.entry_date = st.ProductionDate AND ps.section_name = 'ALL'
        WHERE st.transaction_type = 'PRODUCTION_FG'
          AND ISNULL(st.is_reversed, 0) = 0
          AND st.ProductionDate BETWEEN ? AND ?
          AND ISNULL(ps.is_locked, 0) = 0
    ");
    $unlockedStmt->execute([$startDate, $endDate]);
    $unlockedDays = (int)$unlockedStmt->fetchColumn();

    $openCogiMonth = (int)($cogi['open_cogi_month'] ?? 0);
    $openCogiTotal = (int)($cogi['open_cogi_total'] ?? 0);

    ccJsonSuccess([
        'fiscal_year' => $year,
        'fiscal_month' => $month,
        'period_start_date' => $startDate,
        'period_end_date' => $endDate,
        'open_cogi_month' => $openCogiMonth,
        'open_cogi_total' => $openCogiTotal,
        'negative_stock_count' => $negStock,
        'open_jobs_count' => $openJobs,
        'unlocked_pl_days' => $unlockedDays,
        'ready_for_hard_close' => ($openCogiMonth === 0 && $negStock === 0),
    ], 'Loaded Period Closing Pre-check Cockpit');
}

/** Actual Costing & Variance Cockpit grouped by Cost Center (Standard vs Consumption + Utility + PE Parts). */
function handleGetCostCenterActuals(PDO $pdo, array $input): void {
    $defaultStart = date('Y-m-01');
    $defaultEnd = date('Y-m-d');
    $startDate = trim((string)($input['start_date'] ?? $defaultStart));
    $endDate = trim((string)($input['end_date'] ?? $defaultEnd));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $startDate)) $startDate = $defaultStart;
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $endDate)) $endDate = $defaultEnd;

    $sql = "
        WITH FG_BY_CC AS (
            SELECT
                ISNULL(NULLIF(LTRIM(RTRIM(st.cost_center_code)), ''), 'UNASSIGNED') AS cc_code,
                SUM(st.quantity) AS fg_qty,
                SUM(st.quantity * ISNULL(st.std_cost_mat_snapshot, 0)) AS std_mat_val,
                SUM(st.quantity * ISNULL(st.std_cost_dl_snapshot, 0)) AS std_dl_val,
                SUM(st.quantity * ISNULL(st.std_cost_oh_snapshot, 0)) AS std_oh_val,
                SUM(st.quantity * (ISNULL(st.std_cost_mat_snapshot, 0) + ISNULL(st.std_cost_dl_snapshot, 0) + ISNULL(st.std_cost_oh_snapshot, 0))) AS std_total_val
            FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
            WHERE st.transaction_type = 'PRODUCTION_FG'
              AND ISNULL(st.is_reversed, 0) = 0
              AND st.ProductionDate BETWEEN ? AND ?
            GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(st.cost_center_code)), ''), 'UNASSIGNED')
        ),
        RM_BY_CC AS (
            SELECT
                ISNULL(NULLIF(LTRIM(RTRIM(st.cost_center_code)), ''), 'UNASSIGNED') AS cc_code,
                SUM(ABS(st.quantity) * COALESCE(NULLIF(st.std_cost_mat_snapshot, 0), NULLIF(i.Cost_RM, 0), 0)) AS actual_rm_val
            FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
            LEFT JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id
            WHERE (st.transaction_type = 'CONSUMPTION' OR st.movement_code = '261')
              AND ISNULL(st.is_reversed, 0) = 0
              AND CAST(st.transaction_timestamp AS DATE) BETWEEN ? AND ?
            GROUP BY ISNULL(NULLIF(LTRIM(RTRIM(st.cost_center_code)), ''), 'UNASSIGNED')
        ),
        UTIL_BY_CC AS (
            SELECT
                ISNULL(cc.cost_center_code, 'UNASSIGNED') AS cc_code,
                SUM(s.calculated_cost) AS utility_cost,
                SUM(s.consumption) AS utility_units
            FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK)
            JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
            LEFT JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON m.cost_center_id = cc.cost_center_id
            WHERE s.log_date BETWEEN ? AND ?
              AND m.is_active = 1
              AND m.meter_name != 'MDB'
            GROUP BY ISNULL(cc.cost_center_code, 'UNASSIGNED')
        ),
        PE_BY_CC AS (
            SELECT
                ISNULL(cc.cost_center_code, 'UNASSIGNED') AS cc_code,
                SUM(ABS(t.quantity) * ISNULL(i.unit_price, 0)) AS pe_parts_cost
            FROM dbo.MT_TRANSACTIONS t WITH (NOLOCK)
            JOIN dbo.MT_ITEMS i WITH (NOLOCK) ON t.item_id = i.item_id
            LEFT JOIN dbo.PE_WORK_ORDERS j WITH (NOLOCK) ON COALESCE(t.pe_wo_id, t.ref_job_id) = j.wo_id
            LEFT JOIN dbo.PE_MACHINES pm WITH (NOLOCK) ON j.machine_id = pm.machine_id
            LEFT JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON pm.cost_center_id = cc.cost_center_id
            WHERE t.transaction_type = 'ISSUE'
              AND CAST(t.created_at AS DATE) BETWEEN ? AND ?
            GROUP BY ISNULL(cc.cost_center_code, 'UNASSIGNED')
        )
        SELECT
            cc.cost_center_id,
            cc.cost_center_code,
            cc.cost_center_name,
            cc.department,
            CAST(ISNULL(fg.fg_qty, 0) AS DECIMAL(18,2)) AS fg_qty,
            CAST(ISNULL(fg.std_mat_val, 0) AS DECIMAL(18,2)) AS std_mat_val,
            CAST(ISNULL(fg.std_dl_val, 0) AS DECIMAL(18,2)) AS std_dl_val,
            CAST(ISNULL(fg.std_oh_val, 0) AS DECIMAL(18,2)) AS std_oh_val,
            CAST(ISNULL(fg.std_total_val, 0) AS DECIMAL(18,2)) AS std_total_val,
            CAST(ISNULL(rm.actual_rm_val, 0) AS DECIMAL(18,2)) AS actual_rm_val,
            CAST(ISNULL(ut.utility_cost, 0) AS DECIMAL(18,2)) AS actual_utility_val,
            CAST(ISNULL(pe.pe_parts_cost, 0) AS DECIMAL(18,2)) AS actual_pe_parts_val,
            CAST(ISNULL(rm.actual_rm_val, 0) + ISNULL(ut.utility_cost, 0) + ISNULL(pe.pe_parts_cost, 0) AS DECIMAL(18,2)) AS actual_direct_tracked_val
        FROM dbo.COST_CENTERS cc WITH (NOLOCK)
        LEFT JOIN FG_BY_CC fg ON cc.cost_center_code = fg.cc_code
        LEFT JOIN RM_BY_CC rm ON cc.cost_center_code = rm.cc_code
        LEFT JOIN UTIL_BY_CC ut ON cc.cost_center_code = ut.cc_code
        LEFT JOIN PE_BY_CC pe ON cc.cost_center_code = pe.cc_code
        WHERE ISNULL(cc.is_active, 1) = 1
        ORDER BY cc.cost_center_code ASC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$startDate, $endDate, $startDate, $endDate, $startDate, $endDate, $startDate, $endDate]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $unStmt = $pdo->prepare("
        SELECT
            CAST((SELECT ISNULL(SUM(st.quantity * (ISNULL(st.std_cost_mat_snapshot, 0) + ISNULL(st.std_cost_dl_snapshot, 0) + ISNULL(st.std_cost_oh_snapshot, 0))), 0)
                  FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
                  WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND st.ProductionDate BETWEEN ? AND ? AND ISNULL(LTRIM(RTRIM(st.cost_center_code)), '') = '') AS DECIMAL(18,2)) AS unassigned_fg_std_val,
            CAST((SELECT ISNULL(SUM(ABS(st.quantity) * COALESCE(NULLIF(st.std_cost_mat_snapshot, 0), NULLIF(i.Cost_RM, 0), 0)), 0)
                  FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) LEFT JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id
                  WHERE (st.transaction_type = 'CONSUMPTION' OR st.movement_code = '261') AND ISNULL(st.is_reversed, 0) = 0 AND CAST(st.transaction_timestamp AS DATE) BETWEEN ? AND ? AND ISNULL(LTRIM(RTRIM(st.cost_center_code)), '') = '') AS DECIMAL(18,2)) AS unassigned_rm_val,
            CAST((SELECT ISNULL(SUM(s.calculated_cost), 0)
                  FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
                  WHERE s.log_date BETWEEN ? AND ? AND m.is_active = 1 AND m.meter_name != 'MDB' AND m.cost_center_id IS NULL) AS DECIMAL(18,2)) AS unassigned_utility_val,
            CAST((SELECT ISNULL(SUM(ABS(t.quantity) * ISNULL(i.unit_price, 0)), 0)
                  FROM dbo.MT_TRANSACTIONS t WITH (NOLOCK) JOIN dbo.MT_ITEMS i WITH (NOLOCK) ON t.item_id = i.item_id
                  LEFT JOIN dbo.PE_WORK_ORDERS j WITH (NOLOCK) ON COALESCE(t.pe_wo_id, t.ref_job_id) = j.wo_id
                  LEFT JOIN dbo.PE_MACHINES pm WITH (NOLOCK) ON j.machine_id = pm.machine_id
                  WHERE t.transaction_type = 'ISSUE' AND CAST(t.created_at AS DATE) BETWEEN ? AND ? AND pm.cost_center_id IS NULL) AS DECIMAL(18,2)) AS unassigned_pe_parts_val
    ");
    $unStmt->execute([$startDate, $endDate, $startDate, $endDate, $startDate, $endDate, $startDate, $endDate]);
    $unassigned = $unStmt->fetch(PDO::FETCH_ASSOC) ?: [];

    ccJsonSuccess([
        'start_date' => $startDate,
        'end_date' => $endDate,
        'rows' => $rows,
        'unassigned' => $unassigned,
    ], 'Loaded Cost Center Actual Costing summary');
}

// ============================================================================
// Phase 2 (P2-06): Bulk Master Data Export / Import (.xlsx) — 2 Independent Sets
//   Set 1: Machine Mapping (PE_MACHINES <-> WORK_CENTERS <-> COST_CENTERS)
//   Set 2: Item Routing Mapping (MANUFACTURING_ROUTES <-> WORK_CENTERS / LOCATIONS)
// ============================================================================

function handleExportMachineMapping(PDO $pdo): void {
    $machines = $pdo->query("
        SELECT
            m.machine_id,
            m.machine_code,
            m.machine_name,
            m.line,
            ISNULL(m.is_active, 1) AS is_active,
            wc.work_center_code,
            ISNULL(wcm.is_primary, 1) AS is_primary,
            COALESCE(cc_m.cost_center_code, cc_wc.cost_center_code) AS cost_center_code
        FROM dbo.PE_MACHINES m WITH (NOLOCK)
        OUTER APPLY (
            SELECT TOP 1 work_center_id, is_primary
            FROM dbo.WORK_CENTER_MACHINES WITH (NOLOCK)
            WHERE machine_id = m.machine_id
            ORDER BY is_primary DESC, wc_machine_id ASC
        ) wcm
        LEFT JOIN dbo.WORK_CENTERS wc WITH (NOLOCK) ON wcm.work_center_id = wc.work_center_id
        LEFT JOIN dbo.COST_CENTERS cc_m WITH (NOLOCK) ON m.cost_center_id = cc_m.cost_center_id
        LEFT JOIN dbo.COST_CENTERS cc_wc WITH (NOLOCK) ON wc.cost_center_id = cc_wc.cost_center_id
        ORDER BY m.line ASC, m.machine_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $refWorkCenters = $pdo->query("
        SELECT wc.work_center_code, wc.work_center_name, cc.cost_center_code, l.location_name AS default_location_name
        FROM dbo.WORK_CENTERS wc WITH (NOLOCK)
        LEFT JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON wc.cost_center_id = cc.cost_center_id
        LEFT JOIN " . LOCATIONS_TABLE . " l WITH (NOLOCK) ON wc.default_location_id = l.location_id
        WHERE wc.is_active = 1
        ORDER BY wc.work_center_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $refCostCenters = $pdo->query("
        SELECT cost_center_code, cost_center_name, plant_code, department
        FROM dbo.COST_CENTERS WITH (NOLOCK)
        WHERE is_active = 1
        ORDER BY cost_center_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    ccJsonSuccess([
        'rows' => $machines,
        'ref_work_centers' => $refWorkCenters,
        'ref_cost_centers' => $refCostCenters,
    ], 'Exported Machine Mapping dataset');
}

function handleImportMachineMapping(PDO $pdo, array $input): void {
    $dryRun = !isset($input['dry_run']) ? true : (bool)$input['dry_run'];
    $rows = $input['rows'] ?? [];
    if (!is_array($rows) || empty($rows)) {
        throw new InvalidArgumentException('ไม่พบข้อมูลแถวสำหรับนำเข้า (rows ว่างเปล่า)');
    }
    if (count($rows) > 2000) {
        throw new InvalidArgumentException('จำนวนแถวเกินขีดจำกัด (สูงสุด 2,000 แถวต่อครั้ง)');
    }

    // Load lookup maps
    $machMap = [];
    foreach ($pdo->query("SELECT machine_id, machine_code, cost_center_id FROM dbo.PE_MACHINES WITH (NOLOCK)")->fetchAll(PDO::FETCH_ASSOC) as $m) {
        $machMap[strtoupper(trim((string)$m['machine_code']))] = $m;
    }
    $wcMap = [];
    foreach ($pdo->query("SELECT work_center_id, work_center_code, cost_center_id FROM dbo.WORK_CENTERS WITH (NOLOCK) WHERE is_active = 1")->fetchAll(PDO::FETCH_ASSOC) as $w) {
        $wcMap[strtoupper(trim((string)$w['work_center_code']))] = $w;
    }
    $ccMap = [];
    foreach ($pdo->query("SELECT cost_center_id, cost_center_code FROM dbo.COST_CENTERS WITH (NOLOCK) WHERE is_active = 1")->fetchAll(PDO::FETCH_ASSOC) as $c) {
        $ccMap[strtoupper(trim((string)$c['cost_center_code']))] = (int)$c['cost_center_id'];
    }

    $preview = [];
    $seenCodes = [];
    $errorCount = 0;
    $validOps = [];

    foreach ($rows as $idx => $r) {
        $rowNo = $idx + 2; // Excel row number (header = row 1)
        $mCode = strtoupper(trim((string)($r['machine_code'] ?? '')));
        $wcCode = strtoupper(trim((string)($r['work_center_code'] ?? '')));
        $ccCode = strtoupper(trim((string)($r['cost_center_code'] ?? '')));
        $isPrimary = isset($r['is_primary']) && (string)$r['is_primary'] !== '' ? ((int)$r['is_primary'] ? 1 : 0) : 1;
        $errors = [];

        if ($mCode === '') {
            $errors[] = 'machine_code ว่างเปล่า';
        } elseif (!isset($machMap[$mCode])) {
            $errors[] = "ไม่พบเครื่องจักร '{$mCode}' ใน PE_MACHINES";
        } elseif (isset($seenCodes[$mCode])) {
            $errors[] = "machine_code '{$mCode}' ซ้ำกับแถวที่ {$seenCodes[$mCode]}";
        } else {
            $seenCodes[$mCode] = $rowNo;
        }

        $wcId = null;
        $wcDefaultCcId = null;
        if ($wcCode !== '') {
            if (!isset($wcMap[$wcCode])) {
                $errors[] = "ไม่พบ Work Center '{$wcCode}' ในระบบ";
            } else {
                $wcId = (int)$wcMap[$wcCode]['work_center_id'];
                $wcDefaultCcId = !empty($wcMap[$wcCode]['cost_center_id']) ? (int)$wcMap[$wcCode]['cost_center_id'] : null;
            }
        }

        $ccId = null;
        if ($ccCode !== '') {
            if (!isset($ccMap[$ccCode])) {
                $errors[] = "ไม่พบ Cost Center '{$ccCode}' ในระบบ";
            } else {
                $ccId = $ccMap[$ccCode];
            }
        } elseif ($wcDefaultCcId !== null) {
            $ccId = $wcDefaultCcId; // inherit from Work Center
        }

        $status = empty($errors) ? 'VALID' : 'ERROR';
        if ($status === 'ERROR') $errorCount++;
        else {
            $validOps[] = [
                'machine_id' => (int)$machMap[$mCode]['machine_id'],
                'machine_code' => $mCode,
                'work_center_id' => $wcId,
                'work_center_code' => $wcCode,
                'cost_center_id' => $ccId,
                'cost_center_code' => $ccCode,
                'is_primary' => $isPrimary,
            ];
        }

        $preview[] = [
            'row_no' => $rowNo,
            'machine_code' => $mCode,
            'work_center_code' => $wcCode,
            'cost_center_code' => $ccCode,
            'is_primary' => $isPrimary,
            'status' => $status,
            'errors' => $errors,
        ];
    }

    if ($dryRun) {
        ccJsonSuccess([
            'dry_run' => true,
            'total_rows' => count($rows),
            'valid_count' => count($validOps),
            'error_count' => $errorCount,
            'can_commit' => ($errorCount === 0 && count($validOps) > 0),
            'preview' => $preview,
        ], $errorCount === 0 ? 'ตรวจสอบข้อมูล Machine Mapping ผ่านทั้งหมด พร้อมบันทึกจริง' : "พบข้อผิดพลาด {$errorCount} แถว กรุณาแก้ไขก่อนนำเข้า");
    }

    if ($errorCount > 0) {
        ccJsonError("ไม่สามารถบันทึกได้ เนื่องจากยังมีข้อผิดพลาด {$errorCount} แถว กรุณาตรวจสอบใน Dry-Run Preview", 400);
    }

    $pdo->beginTransaction();
    try {
        $updMach = $pdo->prepare("UPDATE dbo.PE_MACHINES SET cost_center_id = ?, updated_at = GETDATE() WHERE machine_id = ?");
        $delWcm = $pdo->prepare("DELETE FROM dbo.WORK_CENTER_MACHINES WHERE machine_id = ?");
        $insWcm = $pdo->prepare("INSERT INTO dbo.WORK_CENTER_MACHINES (work_center_id, machine_id, is_primary) VALUES (?, ?, ?)");

        $updatedMachines = 0;
        $mappedWcLinks = 0;
        foreach ($validOps as $op) {
            if ($op['cost_center_id'] !== null) {
                $updMach->execute([$op['cost_center_id'], $op['machine_id']]);
                $updatedMachines++;
            }
            if ($op['work_center_id'] !== null) {
                $delWcm->execute([$op['machine_id']]);
                $insWcm->execute([$op['work_center_id'], $op['machine_id'], $op['is_primary']]);
                $mappedWcLinks++;
            }
        }

        writeLog($pdo, 'BULK_IMPORT_MACHINE_MAPPING', 'COST_CENTER_API', 'PE_MACHINES', null, [
            'total_rows' => count($validOps),
            'updated_cost_center' => $updatedMachines,
            'mapped_work_centers' => $mappedWcLinks,
        ], "Bulk imported Machine Mapping ({$updatedMachines} CC, {$mappedWcLinks} WC links)");

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    ccJsonSuccess([
        'dry_run' => false,
        'committed_rows' => count($validOps),
        'updated_cost_center' => $updatedMachines,
        'mapped_work_centers' => $mappedWcLinks,
    ], "นำเข้า Machine Mapping สำเร็จจำนวน " . count($validOps) . " เครื่อง");
}

function handleExportItemRouting(PDO $pdo): void {
    $routes = $pdo->query("
        SELECT
            r.route_id,
            r.item_id,
            i.sap_no,
            i.part_no,
            r.line,
            r.model,
            ISNULL(r.operation_seq, 10) AS operation_seq,
            wc.work_center_code,
            m.machine_code AS default_machine_code,
            l.location_name AS issue_location_code,
            ISNULL(r.setup_time_min, 0) AS setup_time_min,
            ISNULL(r.cycle_time_sec, 0) AS cycle_time_sec,
            ISNULL(r.planned_output, 0) AS planned_output
        FROM " . ROUTES_TABLE . " r WITH (NOLOCK)
        JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON r.item_id = i.item_id
        LEFT JOIN dbo.WORK_CENTERS wc WITH (NOLOCK) ON r.work_center_id = wc.work_center_id
        LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON r.machine_id = m.machine_id
        LEFT JOIN " . LOCATIONS_TABLE . " l WITH (NOLOCK) ON r.issue_location_id = l.location_id
        ORDER BY i.sap_no ASC, r.line ASC, r.operation_seq ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $refWorkCenters = $pdo->query("
        SELECT wc.work_center_code, wc.work_center_name, cc.cost_center_code
        FROM dbo.WORK_CENTERS wc WITH (NOLOCK)
        LEFT JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON wc.cost_center_id = cc.cost_center_id
        WHERE wc.is_active = 1
        ORDER BY wc.work_center_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $refMachines = $pdo->query("
        SELECT m.machine_code, m.machine_name, m.line, wc.work_center_code
        FROM dbo.PE_MACHINES m WITH (NOLOCK)
        OUTER APPLY (SELECT TOP 1 work_center_id FROM dbo.WORK_CENTER_MACHINES WITH (NOLOCK) WHERE machine_id = m.machine_id ORDER BY is_primary DESC) wcm
        LEFT JOIN dbo.WORK_CENTERS wc WITH (NOLOCK) ON wcm.work_center_id = wc.work_center_id
        WHERE ISNULL(m.is_active, 1) = 1
        ORDER BY m.machine_code ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $refLocations = $pdo->query("
        SELECT location_id, location_name, production_line, location_type
        FROM " . LOCATIONS_TABLE . " WITH (NOLOCK)
        WHERE is_active = 1
        ORDER BY location_name ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    ccJsonSuccess([
        'rows' => $routes,
        'ref_work_centers' => $refWorkCenters,
        'ref_machines' => $refMachines,
        'ref_locations' => $refLocations,
    ], 'Exported Item Routing dataset');
}

function handleImportItemRouting(PDO $pdo, array $input): void {
    $dryRun = !isset($input['dry_run']) ? true : (bool)$input['dry_run'];
    $rows = $input['rows'] ?? [];
    if (!is_array($rows) || empty($rows)) {
        throw new InvalidArgumentException('ไม่พบข้อมูลแถวสำหรับนำเข้า Routing (rows ว่างเปล่า)');
    }
    if (count($rows) > 5000) {
        throw new InvalidArgumentException('จำนวนแถวเกินขีดจำกัด (สูงสุด 5,000 แถวต่อครั้ง)');
    }

    $itemById = [];
    $itemBySap = [];
    foreach ($pdo->query("SELECT item_id, sap_no FROM " . ITEMS_TABLE . " WITH (NOLOCK)")->fetchAll(PDO::FETCH_ASSOC) as $it) {
        $itemById[(int)$it['item_id']] = (string)$it['sap_no'];
        $itemBySap[strtoupper(trim((string)$it['sap_no']))] = (int)$it['item_id'];
    }
    $wcMap = [];
    foreach ($pdo->query("SELECT work_center_id, work_center_code FROM dbo.WORK_CENTERS WITH (NOLOCK) WHERE is_active = 1")->fetchAll(PDO::FETCH_ASSOC) as $w) {
        $wcMap[strtoupper(trim((string)$w['work_center_code']))] = (int)$w['work_center_id'];
    }
    $machMap = [];
    foreach ($pdo->query("SELECT machine_id, machine_code FROM dbo.PE_MACHINES WITH (NOLOCK)")->fetchAll(PDO::FETCH_ASSOC) as $m) {
        $machMap[strtoupper(trim((string)$m['machine_code']))] = (int)$m['machine_id'];
    }
    $locByName = [];
    $locById = [];
    foreach ($pdo->query("SELECT location_id, location_name FROM " . LOCATIONS_TABLE . " WITH (NOLOCK) WHERE is_active = 1")->fetchAll(PDO::FETCH_ASSOC) as $l) {
        $locById[(int)$l['location_id']] = (string)$l['location_name'];
        $locByName[strtoupper(trim((string)$l['location_name']))] = (int)$l['location_id'];
    }

    $preview = [];
    $seenKeys = [];
    $errorCount = 0;
    $validOps = [];

    foreach ($rows as $idx => $r) {
        $rowNo = $idx + 2;
        $rawItemId = (int)($r['item_id'] ?? 0);
        $sapNo = strtoupper(trim((string)($r['sap_no'] ?? '')));
        $line = trim((string)($r['line'] ?? ''));
        $model = trim((string)($r['model'] ?? ''));
        $opSeq = (int)($r['operation_seq'] ?? 10);
        $wcCode = strtoupper(trim((string)($r['work_center_code'] ?? '')));
        $machCode = strtoupper(trim((string)($r['default_machine_code'] ?? '')));
        $locCode = trim((string)($r['issue_location_code'] ?? ''));
        $setupMin = isset($r['setup_time_min']) && $r['setup_time_min'] !== '' ? (float)$r['setup_time_min'] : 0.0;
        $cycleSec = isset($r['cycle_time_sec']) && $r['cycle_time_sec'] !== '' ? (float)$r['cycle_time_sec'] : 0.0;
        $plannedOut = isset($r['planned_output']) && $r['planned_output'] !== '' ? (int)$r['planned_output'] : 0;
        $errors = [];

        $itemId = 0;
        if ($rawItemId > 0 && isset($itemById[$rawItemId])) {
            $itemId = $rawItemId;
        } elseif ($sapNo !== '' && isset($itemBySap[$sapNo])) {
            $itemId = $itemBySap[$sapNo];
        } else {
            $errors[] = "ไม่พบสินค้า (item_id={$rawItemId}, sap_no='{$sapNo}') ใน ITEMS";
        }

        if ($line === '') $errors[] = 'line ว่างเปล่า';
        if ($model === '') $errors[] = 'model ว่างเปล่า';
        if ($opSeq <= 0) $errors[] = 'operation_seq ต้องมากกว่า 0';
        if ($setupMin < 0) $errors[] = 'setup_time_min ห้ามติดลบ';
        if ($cycleSec < 0) $errors[] = 'cycle_time_sec ห้ามติดลบ';

        $compKey = "{$itemId}|" . strtoupper($line) . "|" . strtoupper($model) . "|{$opSeq}";
        if ($itemId > 0 && $line !== '' && $model !== '') {
            if (isset($seenKeys[$compKey])) {
                $errors[] = "Composite Key (item_id, line, model, op_seq) ซ้ำกับแถวที่ {$seenKeys[$compKey]}";
            } else {
                $seenKeys[$compKey] = $rowNo;
            }
        }

        $wcId = null;
        if ($wcCode !== '') {
            if (!isset($wcMap[$wcCode])) $errors[] = "ไม่พบ Work Center '{$wcCode}'";
            else $wcId = $wcMap[$wcCode];
        }

        $machId = null;
        if ($machCode !== '') {
            if (!isset($machMap[$machCode])) $errors[] = "ไม่พบเครื่องจักร '{$machCode}'";
            else $machId = $machMap[$machCode];
        }

        $issueLocId = null;
        if ($locCode !== '') {
            if (ctype_digit($locCode) && isset($locById[(int)$locCode])) {
                $issueLocId = (int)$locCode;
            } elseif (isset($locByName[strtoupper($locCode)])) {
                $issueLocId = $locByName[strtoupper($locCode)];
            } else {
                $errors[] = "ไม่พบคลัง issue_location_code '{$locCode}'";
            }
        }

        $status = empty($errors) ? 'VALID' : 'ERROR';
        if ($status === 'ERROR') $errorCount++;
        else {
            $validOps[] = [
                'item_id' => $itemId,
                'line' => $line,
                'model' => $model,
                'operation_seq' => $opSeq,
                'work_center_id' => $wcId,
                'machine_id' => $machId,
                'issue_location_id' => $issueLocId,
                'setup_time_min' => $setupMin,
                'cycle_time_sec' => $cycleSec,
                'planned_output' => max(0, $plannedOut),
            ];
        }

        $preview[] = [
            'row_no' => $rowNo,
            'item_id' => $itemId ?: $rawItemId,
            'sap_no' => $sapNo ?: ($itemById[$itemId] ?? ''),
            'line' => $line,
            'model' => $model,
            'operation_seq' => $opSeq,
            'work_center_code' => $wcCode,
            'default_machine_code' => $machCode,
            'issue_location_code' => $locCode,
            'status' => $status,
            'errors' => $errors,
        ];
    }

    if ($dryRun) {
        ccJsonSuccess([
            'dry_run' => true,
            'total_rows' => count($rows),
            'valid_count' => count($validOps),
            'error_count' => $errorCount,
            'can_commit' => ($errorCount === 0 && count($validOps) > 0),
            'preview' => array_slice($preview, 0, 500),
            'preview_truncated' => count($preview) > 500,
        ], $errorCount === 0 ? 'ตรวจสอบข้อมูล Item Routing ผ่านทั้งหมด พร้อมบันทึกจริง' : "พบข้อผิดพลาด {$errorCount} แถว กรุณาแก้ไขก่อนนำเข้า");
    }

    if ($errorCount > 0) {
        ccJsonError("ไม่สามารถบันทึกได้ เนื่องจากยังมีข้อผิดพลาด {$errorCount} แถว กรุณาตรวจสอบใน Dry-Run Preview", 400);
    }

    $pdo->beginTransaction();
    try {
        $findRoute = $pdo->prepare("SELECT route_id FROM " . ROUTES_TABLE . " WITH (UPDLOCK, HOLDLOCK) WHERE item_id = ? AND line = ? AND model = ? AND operation_seq = ?");
        $updRoute = $pdo->prepare("
            UPDATE " . ROUTES_TABLE . "
            SET work_center_id = ?, machine_id = ?, issue_location_id = ?,
                setup_time_min = ?, cycle_time_sec = ?,
                planned_output = CASE WHEN ? > 0 THEN ? ELSE planned_output END,
                updated_at = GETDATE()
            WHERE route_id = ?
        ");
        $insRoute = $pdo->prepare("
            INSERT INTO " . ROUTES_TABLE . "
                (item_id, line, model, planned_output, updated_at, machine_id, operation_seq, work_center_id, issue_location_id, setup_time_min, cycle_time_sec)
            VALUES
                (?, ?, ?, ?, GETDATE(), ?, ?, ?, ?, ?, ?)
        ");

        $inserted = 0;
        $updated = 0;
        foreach ($validOps as $op) {
            $findRoute->execute([$op['item_id'], $op['line'], $op['model'], $op['operation_seq']]);
            $existingId = $findRoute->fetchColumn();
            if ($existingId !== false) {
                $updRoute->execute([
                    $op['work_center_id'], $op['machine_id'], $op['issue_location_id'],
                    $op['setup_time_min'], $op['cycle_time_sec'],
                    $op['planned_output'], $op['planned_output'],
                    (int)$existingId,
                ]);
                $updated++;
            } else {
                $insRoute->execute([
                    $op['item_id'], $op['line'], $op['model'], $op['planned_output'],
                    $op['machine_id'], $op['operation_seq'], $op['work_center_id'],
                    $op['issue_location_id'], $op['setup_time_min'], $op['cycle_time_sec'],
                ]);
                $inserted++;
            }
        }

        writeLog($pdo, 'BULK_IMPORT_ITEM_ROUTING', 'COST_CENTER_API', 'MANUFACTURING_ROUTES', null, [
            'total_rows' => count($validOps),
            'inserted' => $inserted,
            'updated' => $updated,
        ], "Bulk imported Item Routing (+{$inserted} new, {$updated} updated)");

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    ccJsonSuccess([
        'dry_run' => false,
        'committed_rows' => count($validOps),
        'inserted' => $inserted,
        'updated' => $updated,
    ], "นำเข้า Item Routing สำเร็จ (เพิ่มใหม่ {$inserted} แถว, อัปเดต {$updated} แถว)");
}
