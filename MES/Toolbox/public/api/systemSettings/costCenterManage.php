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

function handleSaveAccountingPeriod(PDO $pdo, array $input, int $userId): void {
    $year = (int)($input['fiscal_year'] ?? date('Y'));
    $month = (int)($input['fiscal_month'] ?? date('n'));
    $status = strtoupper(trim((string)($input['status'] ?? 'OPEN')));
    $notes = trim((string)($input['notes'] ?? ''));

    if ($year < 2020 || $year > 2099 || $month < 1 || $month > 12) {
        throw new InvalidArgumentException('ปีหรือเดือนของงวดบัญชีไม่ถูกต้อง');
    }
    if (!in_array($status, ['OPEN', 'SOFT_CLOSE', 'HARD_CLOSE'], true)) {
        throw new InvalidArgumentException('สถานะงวดบัญชีต้องเป็น OPEN, SOFT_CLOSE หรือ HARD_CLOSE');
    }

    $startDate = sprintf('%04d-%02d-01', $year, $month);
    $endDate = date('Y-m-t', strtotime($startDate));

    $pdo->beginTransaction();
    try {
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

        writeLog($pdo, 'SAVE_ACCOUNTING_PERIOD', 'COST_CENTER_API', "{$year}-{$month}", null, ['status' => $status, 'notes' => $notes], "Set accounting period {$year}-{$month} to {$status}");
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

    if ($periodId <= 0 || !in_array($status, ['OPEN', 'SOFT_CLOSE', 'HARD_CLOSE'], true)) {
        throw new InvalidArgumentException('ข้อมูล Period ID หรือสถานะไม่ถูกต้อง');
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

        $pdo->prepare("
            UPDATE dbo.ACCOUNTING_PERIODS
            SET status = ?,
                notes = CASE WHEN ? != '' THEN ? ELSE notes END,
                closed_by_user_id = CASE WHEN ? = 'OPEN' THEN NULL ELSE ? END,
                closed_at = CASE WHEN ? = 'OPEN' THEN NULL ELSE GETDATE() END
            WHERE period_id = ?
        ")->execute([$status, $notes, $notes, $status, $userId, $status, $periodId]);

        writeLog($pdo, 'UPDATE_PERIOD_STATUS', 'COST_CENTER_API', (string)$periodId, $old, ['status' => $status, 'notes' => $notes], "Changed period {$old['fiscal_month']}/{$old['fiscal_year']} to {$status}");
        $pdo->commit();
        ccJsonSuccess(['period_id' => $periodId, 'status' => $status], "เปลี่ยนสถานะงวดบัญชี {$old['fiscal_month']}/{$old['fiscal_year']} เป็น {$status} สำเร็จ");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
