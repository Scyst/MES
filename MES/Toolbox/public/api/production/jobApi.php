<?php
/**
 * Self-contained Toolbox API for Live Production Job Queue (KDS).
 * Enforces state transitions, BOM readiness checks, and atomic transaction logging.
 */

require_once __DIR__ . '/_common.php';
require_once __DIR__ . '/phase2Helpers.php';

[$action, $input, $currentUser] = parseProductionRequest();

try {
    switch ($action) {
        case 'get_locations':
            handleJobLocations($pdo);
            break;

        case 'get_items':
            handleJobItems($pdo);
            break;

        case 'get_active_jobs':
            handleGetActiveJobs($pdo, $input);
            break;

        case 'get_all_jobs':
            handleGetAllJobs($pdo, $input);
            break;

        case 'create_job':
            handleCreateJob($pdo, $input, $currentUser);
            break;

        case 'start_job':
            handleStartJob($pdo, $input, $currentUser);
            break;

        case 'pause_job':
            handlePauseJob($pdo, $input, $currentUser);
            break;

        case 'record_output':
            handleRecordJobOutput($pdo, $input, $currentUser);
            break;

        case 'reverse_txn':
        case 'delete_txn':
            handleDeleteJobTxn($pdo, $input, $currentUser);
            break;

        case 'close_job':
            handleCloseJob($pdo, $input, $currentUser);
            break;

        case 'edit_job':
            handleEditJob($pdo, $input, $currentUser);
            break;

        case 'delete_job':
            handleDeleteJob($pdo, $input, $currentUser);
            break;

        case 'reopen_job':
            handleReopenJob($pdo, $input, $currentUser);
            break;

        case 'reorder_queue':
            handleReorderQueue($pdo, $input, $currentUser);
            break;

        case 'get_job_logs':
            handleGetJobLogs($pdo, $input);
            break;

        case 'sync_sap_orders':
            handleSyncSapOrders($pdo, $input, $currentUser);
            break;

        default:
            prodJsonError("ไม่พบ Action '{$action}' ในระบบ Job API", 400);
    }
} catch (Throwable $e) {
    handleApiError($e, $pdo ?? null, $input ?? $_REQUEST);
}

function handleJobLocations(PDO $pdo): void {
    $stmt = $pdo->query("
        SELECT location_id, location_name, location_description, location_type, production_line
        FROM " . LOCATIONS_TABLE . " WITH (NOLOCK)
        WHERE is_active = 1
          AND location_type IN ('WIP', 'FG')
        ORDER BY location_name ASC
    ");
    prodJsonSuccess($stmt->fetchAll(PDO::FETCH_ASSOC), 'Loaded job queue locations');
}

function handleJobItems(PDO $pdo): void {
    $stmt = $pdo->query("
        SELECT TOP 3000 item_id, sap_no, part_no, part_description, material_type, planned_output, sku, CTN
        FROM " . ITEMS_TABLE . " WITH (NOLOCK)
        WHERE is_active = 1
        ORDER BY sap_no ASC
    ");
    prodJsonSuccess($stmt->fetchAll(PDO::FETCH_ASSOC), 'Loaded items');
}

function handleGetActiveJobs(PDO $pdo, array $input): void {
    $conditions = ["j.status IN ('PENDING', 'RUNNING', 'PAUSED', 'PLANNED', 'IN_PROGRESS')"];
    $params = [];
    if (!empty($input['location_id']) && $input['location_id'] !== 'ALL') {
        $conditions[] = "j.location_id = ?";
        $params[] = (int)$input['location_id'];
    }
    $whereSql = 'WHERE ' . implode(' AND ', $conditions);

    $hasJobMachineCol = (int)$pdo->query("SELECT CASE WHEN COL_LENGTH('dbo.PRODUCTION_JOBS', 'machine_id') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    $hasPhase2JobCols = (int)$pdo->query("SELECT CASE WHEN COL_LENGTH('dbo.PRODUCTION_JOBS', 'fpi_status') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    $machineCols = $hasJobMachineCol === 1 ? ', j.machine_id, j.sap_order_no, m.machine_code, m.machine_name' : ', NULL AS machine_id, NULL AS sap_order_no, NULL AS machine_code, NULL AS machine_name';
    $p2Cols = $hasPhase2JobCols === 1
        ? ', j.operation_seq, j.sap_work_center, j.sap_status, j.sap_start_date, j.sap_finish_date, ISNULL(j.fpi_status, \'PENDING\') AS fpi_status, j.fpi_checked_at'
        : ', NULL AS operation_seq, NULL AS sap_work_center, NULL AS sap_status, NULL AS sap_start_date, NULL AS sap_finish_date, \'PENDING\' AS fpi_status, NULL AS fpi_checked_at';
    $machineJoin = $hasJobMachineCol === 1 ? 'LEFT JOIN ' . PE_MACHINES_TABLE . ' m WITH (NOLOCK) ON j.machine_id = m.machine_id' : '';

    $sql = "
        SELECT TOP 300
            j.job_id, j.job_no, j.location_id, j.item_id, j.target_qty, j.actual_qty, j.hold_qty, j.scrap_qty,
            j.status, j.start_time, j.end_time, j.created_by, j.created_at, j.queue_order, j.total_running_minutes, j.lot_no{$machineCols}{$p2Cols},
            i.sap_no, i.part_no, i.part_description, i.planned_output,
            l.location_name, l.location_type, l.production_line,
            COALESCE(NULLIF(u.fullname, ''), u.username) AS created_by_name
        FROM dbo.PRODUCTION_JOBS j WITH (NOLOCK)
        JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON j.item_id = i.item_id
        JOIN " . LOCATIONS_TABLE . " l WITH (NOLOCK) ON j.location_id = l.location_id
        LEFT JOIN " . USERS_TABLE . " u WITH (NOLOCK) ON j.created_by = u.id
        {$machineJoin}
        {$whereSql}
        ORDER BY j.location_id ASC,
                 CASE WHEN j.status = 'RUNNING' THEN 0 WHEN j.status = 'PAUSED' THEN 1 ELSE 2 END ASC,
                 ISNULL(j.queue_order, 999999) ASC,
                 j.created_at ASC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    prodJsonSuccess($stmt->fetchAll(PDO::FETCH_ASSOC), 'Loaded active jobs');
}

function handleGetAllJobs(PDO $pdo, array $input): void {
    $page = max(1, (int)($input['page'] ?? 1));
    $limit = max(1, min(100, (int)($input['limit'] ?? 50)));
    $offset = ($page - 1) * $limit;

    $conditions = ["1=1"];
    $params = [];
    if (!empty($input['location_id']) && $input['location_id'] !== 'ALL') {
        $conditions[] = "j.location_id = ?";
        $params[] = (int)$input['location_id'];
    }
    if (!empty($input['status']) && $input['status'] !== 'ALL') {
        $conditions[] = "j.status = ?";
        $params[] = trim((string)$input['status']);
    }
    if (!empty($input['search'])) {
        $term = '%' . trim((string)$input['search']) . '%';
        $conditions[] = "(j.job_no LIKE ? OR j.lot_no LIKE ? OR i.sap_no LIKE ? OR i.part_no LIKE ?)";
        array_push($params, $term, $term, $term, $term);
    }
    $whereSql = 'WHERE ' . implode(' AND ', $conditions);

    $cntStmt = $pdo->prepare("
        SELECT COUNT(*)
        FROM dbo.PRODUCTION_JOBS j WITH (NOLOCK)
        JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON j.item_id = i.item_id
        {$whereSql}
    ");
    $cntStmt->execute($params);
    $total = (int)$cntStmt->fetchColumn();

    $sql = "
        SELECT
            j.job_id, j.job_no, j.location_id, j.item_id, j.target_qty, j.actual_qty, j.hold_qty, j.scrap_qty,
            j.status, j.start_time, j.end_time, j.created_at, j.queue_order, j.total_running_minutes, j.lot_no,
            i.sap_no, i.part_no, i.part_description,
            l.location_name,
            COALESCE(NULLIF(u.fullname, ''), u.username) AS created_by_name
        FROM dbo.PRODUCTION_JOBS j WITH (NOLOCK)
        JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON j.item_id = i.item_id
        JOIN " . LOCATIONS_TABLE . " l WITH (NOLOCK) ON j.location_id = l.location_id
        LEFT JOIN " . USERS_TABLE . " u WITH (NOLOCK) ON j.created_by = u.id
        {$whereSql}
        ORDER BY j.created_at DESC, j.job_id DESC
        OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
    ";
    $stmt = $pdo->prepare($sql);
    $idx = 1;
    foreach ($params as $val) $stmt->bindValue($idx++, $val);
    $stmt->bindValue($idx++, $offset, PDO::PARAM_INT);
    $stmt->bindValue($idx++, $limit, PDO::PARAM_INT);
    $stmt->execute();

    prodJsonSuccess([
        'rows' => $stmt->fetchAll(PDO::FETCH_ASSOC),
        'pagination' => [
            'page' => $page,
            'limit' => $limit,
            'total' => $total,
            'total_pages' => max(1, (int)ceil($total / $limit)),
        ],
    ], 'Loaded job history');
}

function generateNextJobNumber(PDO $pdo): string {
    $prefix = 'JOB-' . date('ym') . '-';
    $stmt = $pdo->prepare("SELECT TOP 1 job_no FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_no LIKE ? AND LEN(job_no) = 13 ORDER BY job_no DESC");
    $stmt->execute([$prefix . '%']);
    $lastNo = (string)($stmt->fetchColumn() ?: '');
    $seq = 1;
    if ($lastNo !== '' && preg_match('/-(\d+)$/', $lastNo, $m)) {
        $seq = (int)$m[1] + 1;
    }
    return $prefix . str_pad((string)$seq, 4, '0', STR_PAD_LEFT);
}

function requireJobManagePermission(): void {
    if (!hasPermission('manage_production') && !hasRole(['admin', 'creator', 'supervisor', 'planner', 'manager'])) {
        prodJsonError('คุณไม่มีสิทธิ์สร้าง แก้ไข ยกเลิก หรือจัดเรียงคิวงานผลิต', 403);
    }
}

function handleCreateJob(PDO $pdo, array $input, array $currentUser): void {
    requireJobManagePermission();
    $locationId = parsePositiveInt($input['location_id'] ?? 0, 'ไลน์ผลิต / สถานี');
    $itemId = parsePositiveInt($input['item_id'] ?? 0, 'สินค้า');
    $targetQty = parsePositiveQty($input['target_qty'] ?? 0, 'เป้าหมายผลิต');
    $lotNo = trim((string)($input['lot_no'] ?? ''));
    $machineId = !empty($input['machine_id']) ? (int)$input['machine_id'] : null;
    $sapOrderNo = trim((string)($input['sap_order_no'] ?? ''));

    $hasJobMachineCol = (int)$pdo->query("SELECT CASE WHEN COL_LENGTH('dbo.PRODUCTION_JOBS', 'machine_id') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();

    $pdo->beginTransaction();
    try {
        $jobNo = generateNextJobNumber($pdo);
        $maxOrderStmt = $pdo->prepare("SELECT ISNULL(MAX(queue_order), 0) FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK) WHERE location_id = ? AND status IN ('PENDING', 'RUNNING', 'PAUSED') AND queue_order < 900");
        $maxOrderStmt->execute([$locationId]);
        $nextOrder = (int)$maxOrderStmt->fetchColumn() + 1;

        if ($hasJobMachineCol === 1) {
            $ins = $pdo->prepare("
                INSERT INTO dbo.PRODUCTION_JOBS (job_no, location_id, item_id, target_qty, actual_qty, hold_qty, scrap_qty, status, queue_order, lot_no, machine_id, sap_order_no, created_by, created_at)
                VALUES (?, ?, ?, ?, 0, 0, 0, 'PENDING', ?, ?, ?, ?, ?, GETDATE())
            ");
            $ins->execute([$jobNo, $locationId, $itemId, $targetQty, $nextOrder, $lotNo !== '' ? $lotNo : null, $machineId, $sapOrderNo !== '' ? $sapOrderNo : null, (int)$currentUser['id']]);
        } else {
            $ins = $pdo->prepare("
                INSERT INTO dbo.PRODUCTION_JOBS (job_no, location_id, item_id, target_qty, actual_qty, hold_qty, scrap_qty, status, queue_order, lot_no, created_by, created_at)
                VALUES (?, ?, ?, ?, 0, 0, 0, 'PENDING', ?, ?, ?, GETDATE())
            ");
            $ins->execute([$jobNo, $locationId, $itemId, $targetQty, $nextOrder, $lotNo !== '' ? $lotNo : null, (int)$currentUser['id']]);
        }
        $jobId = (int)$pdo->lastInsertId();

        writeLog($pdo, 'CREATE_JOB', 'JOB_API', (string)$jobId, null, [
            'job_no' => $jobNo, 'location_id' => $locationId, 'item_id' => $itemId, 'target_qty' => $targetQty, 'machine_id' => $machineId,
        ], 'Created job queue');
        $pdo->commit();
        prodJsonSuccess(['job_id' => $jobId, 'job_no' => $jobNo], "สร้างคิวงาน {$jobNo} เรียบร้อยแล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

/**
 * Checks BOM component readiness against SAP staging stock in SQL Server.
 * Never fatally crashes the API if staging data is absent.
 */
function inspectSapBomShortages(PDO $pdo, int $itemId, float $targetQty): array {
    $sql = "
        SELECT
            b.component_item_id,
            i.sap_no,
            i.part_no,
            i.part_description,
            b.quantity_required,
            (? * b.quantity_required) AS required_qty,
            ISNULL(stg.sap_stock, 0) AS available_qty
        FROM " . BOM_TABLE . " b WITH (NOLOCK)
        JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON b.component_item_id = i.item_id
        OUTER APPLY (
            SELECT SUM(s.Quantity) AS sap_stock
            FROM dbo.SAP_STG_ALL_STOCK s WITH (NOLOCK)
            WHERE s.Mat_No = i.sap_no
        ) stg
        WHERE b.fg_item_id = ?
          AND ISNULL(b.bom_status, 'ACTIVE') != 'INACTIVE'
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$targetQty, $itemId]);
    $components = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($components)) {
        return [];
    }

    // Skip warning if SAP_STG_ALL_STOCK table has never been populated
    $hasStageData = (int)$pdo->query("SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.SAP_STG_ALL_STOCK WITH (NOLOCK)) THEN 1 ELSE 0 END")->fetchColumn();
    if ($hasStageData === 0) {
        return [];
    }

    $shortages = [];
    foreach ($components as $comp) {
        $req = (float)$comp['required_qty'];
        $avail = (float)$comp['available_qty'];
        if ($avail < $req) {
            $shortages[] = [
                'sap_no' => $comp['sap_no'],
                'part_no' => $comp['part_no'],
                'part_description' => $comp['part_description'],
                'required_qty' => round($req, 3),
                'available_qty' => round($avail, 3),
                'shortage_qty' => round($req - $avail, 3),
            ];
        }
    }
    return $shortages;
}

function handleStartJob(PDO $pdo, array $input, array $currentUser): void {
    requireProductionEntryPermission();
    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');
    $ignoreSapWarning = !empty($input['ignore_sap_warning']);
    if ($ignoreSapWarning) {
        requireProductionManagePermission('การข้ามคำเตือนวัตถุดิบ SAP ไม่เพียงพอ ต้องได้รับอนุมัติจากหัวหน้างาน (manage_production)');
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, item_id, target_qty, actual_qty, status FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$job) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }
        if (!in_array($job['status'], ['PENDING', 'PAUSED'], true)) {
            $pdo->rollBack();
            prodJsonError("ไม่สามารถเริ่มงานจากสถานะ {$job['status']} ได้", 400);
        }

        if (!$ignoreSapWarning && $job['status'] === 'PENDING') {
            $remainingTarget = max(0.0, (float)$job['target_qty'] - (float)$job['actual_qty']);
            $shortages = inspectSapBomShortages($pdo, (int)$job['item_id'], $remainingTarget > 0 ? $remainingTarget : (float)$job['target_qty']);
            if (!empty($shortages)) {
                $pdo->rollBack();
                prodJsonSuccess([
                    'started' => false,
                    'sap_warning' => true,
                    'shortages' => $shortages,
                ], 'พบรายการวัตถุดิบในคลัง SAP ไม่เพียงพอตามสูตร BOM');
            }
        }

        $upd = $pdo->prepare("
            UPDATE dbo.PRODUCTION_JOBS
            SET status = 'RUNNING',
                start_time = CASE WHEN start_time IS NULL THEN GETDATE() ELSE start_time END
            WHERE job_id = ?
        ");
        $upd->execute([$jobId]);
        writeLog($pdo, 'START_JOB', 'JOB_API', (string)$jobId, $job, [
            'status' => 'RUNNING',
            'sap_warning_overridden' => $ignoreSapWarning,
        ], 'Started production job');
        $pdo->commit();
        prodJsonSuccess(['started' => true, 'job_id' => $jobId, 'status' => 'RUNNING'], "เริ่มผลิตใบงาน {$job['job_no']} แล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handlePauseJob(PDO $pdo, array $input, array $currentUser): void {
    requireProductionEntryPermission();
    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, status, start_time, total_running_minutes FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$job) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }
        if ($job['status'] !== 'RUNNING') {
            $pdo->rollBack();
            prodJsonError("สามารถหยุดพักได้เฉพาะงานที่กำลังทำงาน (RUNNING) เท่านั้น สถานะปัจจุบัน: {$job['status']}", 400);
        }

        $upd = $pdo->prepare("
            UPDATE dbo.PRODUCTION_JOBS
            SET status = 'PAUSED',
                total_running_minutes = ISNULL(total_running_minutes, 0) + CASE WHEN start_time IS NOT NULL THEN DATEDIFF(MINUTE, start_time, GETDATE()) ELSE 0 END,
                start_time = NULL
            WHERE job_id = ?
        ");
        $upd->execute([$jobId]);
        writeLog($pdo, 'PAUSE_JOB', 'JOB_API', (string)$jobId, $job, ['status' => 'PAUSED'], 'Paused production job');
        $pdo->commit();
        prodJsonSuccess(['job_id' => $jobId, 'status' => 'PAUSED'], "หยุดพักใบงาน {$job['job_no']} แล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleRecordJobOutput(PDO $pdo, array $input, array $currentUser): void {
    requireProductionEntryPermission();
    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');

    $fgQty = max(0.0, (float)($input['actual_qty'] ?? $input['fg_qty'] ?? 0));
    $holdQty = max(0.0, (float)($input['hold_qty'] ?? 0));
    $scrapQty = max(0.0, (float)($input['scrap_qty'] ?? 0));
    if ($fgQty <= 0 && $holdQty <= 0 && $scrapQty <= 0) {
        throw new InvalidArgumentException('กรุณาระบุยอด FG, Hold หรือ Scrap อย่างน้อย 1 รายการมากกว่า 0');
    }

    $logDate = parseDateOrDefault($input['log_date'] ?? null);
    $startTime = trim((string)($input['start_time'] ?? date('H:00:00')));
    $endTime = trim((string)($input['end_time'] ?? date('H:59:59')));
    $scrapReason = trim((string)($input['scrap_reason'] ?? ''));
    $machineId = !empty($input['machine_id']) ? (int)$input['machine_id'] : null;
    $teamCsv = resolveTeamUserIdsCsv($input['team_user_ids'] ?? '', (int)$currentUser['id']);
    $timestamp = $logDate . ' ' . $endTime;

    $batches = [];
    if ($fgQty > 0) $batches[] = ['type' => 'FG', 'qty' => parsePositiveQty($fgQty, 'ยอดงานดี (FG)')];
    if ($holdQty > 0) $batches[] = ['type' => 'HOLD', 'qty' => parsePositiveQty($holdQty, 'ยอด Hold')];
    if ($scrapQty > 0) $batches[] = ['type' => 'SCRAP', 'qty' => parsePositiveQty($scrapQty, 'ยอด Scrap')];

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, sap_order_no, location_id, item_id, status, lot_no, actual_qty, hold_qty, scrap_qty FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$job) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }
        if ($job['status'] !== 'RUNNING') {
            $pdo->rollBack();
            prodJsonError("ไม่สามารถบันทึกผลผลิตได้ เนื่องจากใบงานอยู่ในสถานะ {$job['status']} (ต้องกด Start ก่อน)", 400);
        }

        $spStmt = $pdo->prepare(
            "EXEC " . SP_EXECUTE_PRODUCTION . "
                @item_id = ?, @location_id = ?, @quantity = ?, @count_type = ?,
                @lot_no = ?, @notes = ?, @timestamp = ?, @start_time = ?, @end_time = ?,
                @user_id = ?, @username = ?, @machine_id = ?, @team_user_ids = ?, @job_id = ?"
        );

        $createdTxns = [];
        $reqUuids = [];
        $totalCogiQueued = 0;
        $autoNcrCars = [];
        $rmTags = is_array($input['rm_tags'] ?? null) ? $input['rm_tags'] : [];
        foreach ($batches as $batch) {
            $note = "Output [Job: {$job['job_no']}]";
            if ($batch['type'] === 'SCRAP' && $scrapReason !== '') {
                $note .= " | Reason: {$scrapReason}";
            }
            $spStmt->execute([
                (int)$job['item_id'],
                (int)$job['location_id'],
                $batch['qty'],
                $batch['type'],
                (string)($job['lot_no'] ?? $job['job_no']),
                mb_substr($note, 0, 490),
                $timestamp,
                $startTime,
                $endTime,
                (int)$currentUser['id'],
                $currentUser['username'],
                $machineId,
                $teamCsv,
                $jobId,
            ]);
            $spRow = $spStmt->fetch(PDO::FETCH_ASSOC) ?: [];
            $spStmt->closeCursor();
            $txnId = (int)($spRow['transaction_id'] ?? 0);
            $totalCogiQueued += (int)($spRow['cogi_queued_count'] ?? 0);

            if ($txnId > 0) {
                $createdTxns[] = $txnId;
                if ($batch['type'] === 'FG' && !empty($rmTags)) {
                    mesLinkGenealogyTags($pdo, [
                        'fg_transaction_id' => $txnId,
                        'job_id' => $jobId,
                        'sap_order_no' => $job['sap_order_no'] ?? null,
                        'fg_item_id' => (int)$job['item_id'],
                        'fg_lot_no' => (string)($job['lot_no'] ?? $job['job_no']),
                        'location_id' => (int)$job['location_id'],
                        'machine_id' => $machineId,
                        'operator_id' => (int)$currentUser['id'],
                        'quantity' => $batch['qty'],
                    ], $rmTags);
                }
            }

            if ($batch['type'] === 'SCRAP') {
                $createdReqs = buildScrapRequisition(
                    $pdo,
                    (int)$job['item_id'],
                    $batch['qty'],
                    (int)$job['location_id'],
                    (int)$currentUser['id'],
                    "Replacement: Job {$job['job_no']} " . $scrapReason,
                    $txnId ?: null
                );
                $reqUuids = array_merge($reqUuids, $createdReqs);
            }

            if (in_array($batch['type'], ['HOLD', 'SCRAP'], true)) {
                $ncrCar = mesMaybeAutoDraftNcr($pdo, [
                    'count_type' => $batch['type'],
                    'quantity' => $batch['qty'],
                    'item_id' => (int)$job['item_id'],
                    'job_id' => $jobId,
                    'lot_no' => (string)($job['lot_no'] ?? $job['job_no']),
                    'user_id' => (int)$currentUser['id'],
                    'username' => $currentUser['username'],
                    'notes' => $note,
                ]);
                if ($ncrCar !== null) $autoNcrCars[] = $ncrCar;
            }
        }

        $updJob = $pdo->prepare("
            UPDATE dbo.PRODUCTION_JOBS
            SET actual_qty = ISNULL(actual_qty, 0) + ?,
                hold_qty = ISNULL(hold_qty, 0) + ?,
                scrap_qty = ISNULL(scrap_qty, 0) + ?
            WHERE job_id = ?
        ");
        $updJob->execute([$fgQty, $holdQty, $scrapQty, $jobId]);

        writeLog($pdo, 'RECORD_JOB_OUTPUT', 'JOB_API', (string)$jobId, $job, [
            'fg_added' => $fgQty, 'hold_added' => $holdQty, 'scrap_added' => $scrapQty,
            'machine_id' => $machineId, 'txns' => $createdTxns,
            'cogi_queued_count' => $totalCogiQueued, 'auto_ncr_car_nos' => $autoNcrCars,
        ], "Recorded output for {$job['job_no']}");

        $pdo->commit();
        prodJsonSuccess([
            'job_id' => $jobId,
            'transaction_ids' => $createdTxns,
            'req_uuids' => $reqUuids,
            'cogi_queued_count' => $totalCogiQueued,
            'auto_ncr_car_nos' => $autoNcrCars,
        ], "บันทึกยอดผลิตใบงาน {$job['job_no']} สำเร็จ");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleDeleteJobTxn(PDO $pdo, array $input, array $currentUser): void {
    requireProductionManagePermission('คุณไม่มีสิทธิ์กลับรายการยอดผลิต ต้องให้หัวหน้างานหรือผู้ดูแลระบบดำเนินการ');
    $txnId = parsePositiveInt($input['txn_id'] ?? $input['transaction_id'] ?? 0, 'Transaction ID');
    $jobId = !empty($input['job_id']) ? (int)$input['job_id'] : null;
    $reason = parseReversalReason($input['reason'] ?? $input['reversal_reason'] ?? '');

    $pdo->beginTransaction();
    try {
        $oldStmt = $pdo->prepare("SELECT transaction_id, parameter_id, quantity, transaction_type, created_by_user_id, ISNULL(is_reversed, 0) AS is_reversed FROM " . TRANSACTIONS_TABLE . " WITH (UPDLOCK, HOLDLOCK) WHERE transaction_id = ?");
        $oldStmt->execute([$txnId]);
        $oldTxn = $oldStmt->fetch(PDO::FETCH_ASSOC);
        if (!$oldTxn) {
            $pdo->rollBack();
            prodJsonError('ไม่พบรายการผลิตที่ต้องการกลับรายการ', 404);
        }
        if ((int)$oldTxn['is_reversed'] === 1) {
            $pdo->rollBack();
            prodJsonError('รายการนี้ถูกกลับรายการไปแล้ว', 400);
        }

        $sp = $pdo->prepare("EXEC dbo.sp_ReverseProductionTransaction @txn_id = ?, @job_id = ?, @user_id = ?, @reason = ?");
        $sp->execute([$txnId, $jobId, (int)$currentUser['id'], $reason]);
        $revTxnId = (int)$sp->fetchColumn();
        $sp->closeCursor();

        writeLog($pdo, 'REVERSE_JOB_TXN', 'JOB_API', (string)$txnId, $oldTxn, [
            'reversal_transaction_id' => $revTxnId,
            'reason' => $reason,
        ], 'Reversed job transaction');

        $pdo->commit();
        prodJsonSuccess([
            'txn_id' => $txnId,
            'reversal_transaction_id' => $revTxnId,
            'job_id' => $jobId,
        ], 'กลับรายการยอดผลิตและคืนสต็อกเรียบร้อยแล้ว');
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleCloseJob(PDO $pdo, array $input, array $currentUser): void {
    requireProductionEntryPermission();
    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, status, start_time FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$job) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }
        if (!in_array($job['status'], ['RUNNING', 'PAUSED'], true)) {
            $pdo->rollBack();
            prodJsonError("ไม่สามารถปิดงานจากสถานะ {$job['status']} ได้", 400);
        }

        $upd = $pdo->prepare("
            UPDATE dbo.PRODUCTION_JOBS
            SET status = 'COMPLETED',
                end_time = GETDATE(),
                total_running_minutes = ISNULL(total_running_minutes, 0) + CASE WHEN status = 'RUNNING' AND start_time IS NOT NULL THEN DATEDIFF(MINUTE, start_time, GETDATE()) ELSE 0 END
            WHERE job_id = ?
        ");
        $upd->execute([$jobId]);
        writeLog($pdo, 'CLOSE_JOB', 'JOB_API', (string)$jobId, $job, ['status' => 'COMPLETED'], "Closed job {$job['job_no']}");
        $pdo->commit();
        prodJsonSuccess(['job_id' => $jobId, 'status' => 'COMPLETED'], "ปิดใบงาน {$job['job_no']} เรียบร้อยแล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleEditJob(PDO $pdo, array $input, array $currentUser): void {
    requireJobManagePermission();
    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');
    $targetQty = parsePositiveQty($input['target_qty'] ?? 0, 'เป้าหมายผลิต');
    $lotNo = trim((string)($input['lot_no'] ?? ''));

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, target_qty, lot_no, status, created_by FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $oldJob = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$oldJob) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }
        if (in_array($oldJob['status'], ['COMPLETED', 'CANCELLED'], true)) {
            $pdo->rollBack();
            prodJsonError('ไม่สามารถแก้ไขใบงานที่ปิดแล้วได้', 400);
        }

        $upd = $pdo->prepare("UPDATE dbo.PRODUCTION_JOBS SET target_qty = ?, lot_no = ? WHERE job_id = ?");
        $upd->execute([$targetQty, $lotNo !== '' ? $lotNo : null, $jobId]);
        writeLog($pdo, 'EDIT_JOB', 'JOB_API', (string)$jobId, $oldJob, ['target_qty' => $targetQty, 'lot_no' => $lotNo], "Edited job {$oldJob['job_no']}");
        $pdo->commit();
        prodJsonSuccess(['job_id' => $jobId], "แก้ไขใบงาน {$oldJob['job_no']} สำเร็จ");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleDeleteJob(PDO $pdo, array $input, array $currentUser): void {
    requireJobManagePermission();
    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, status, actual_qty, hold_qty, scrap_qty, start_time FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$job) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }

        $hasOutput = ((float)$job['actual_qty'] > 0 || (float)$job['hold_qty'] > 0 || (float)$job['scrap_qty'] > 0);
        if ($hasOutput && !hasPermission('manage_production') && !hasRole(['admin', 'creator', 'supervisor'])) {
            $pdo->rollBack();
            prodJsonError('ใบงานนี้มีการบันทึกยอดผลิตแล้ว ต้องให้ผู้ดูแลระบบหรือหัวหน้างานเป็นผู้ยกเลิก', 403);
        }

        // Audit Policy: Never hard-delete production jobs; always transition to CANCELLED
        $pdo->prepare("UPDATE dbo.PRODUCTION_JOBS SET status = 'CANCELLED', end_time = GETDATE() WHERE job_id = ?")->execute([$jobId]);
        writeLog($pdo, 'CANCEL_JOB', 'JOB_API', (string)$jobId, $job, ['status' => 'CANCELLED'], "Cancelled job {$job['job_no']}");
        $pdo->commit();
        prodJsonSuccess(['job_id' => $jobId], "ยกเลิกใบงาน {$job['job_no']} เรียบร้อยแล้ว");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleReopenJob(PDO $pdo, array $input, array $currentUser): void {
    requireProductionManagePermission('คุณไม่มีสิทธิ์เปิดงานที่ปิดแล้วใหม่ (ต้องมีสิทธิ์ manage_production)');

    $jobId = parsePositiveInt($input['job_id'] ?? 0, 'Job ID');

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("SELECT job_id, job_no, status FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
        $stmt->execute([$jobId]);
        $job = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$job) {
            $pdo->rollBack();
            prodJsonError('ไม่พบใบงานที่ระบุ', 404);
        }
        if (!in_array($job['status'], ['COMPLETED', 'CANCELLED'], true)) {
            $pdo->rollBack();
            prodJsonError("ใบงานอยู่ในสถานะ {$job['status']} ไม่จำเป็นต้อง Reopen", 400);
        }

        $pdo->prepare("UPDATE dbo.PRODUCTION_JOBS SET status = 'PAUSED', end_time = NULL WHERE job_id = ?")->execute([$jobId]);
        writeLog($pdo, 'REOPEN_JOB', 'JOB_API', (string)$jobId, $job, ['status' => 'PAUSED'], "Reopened job {$job['job_no']}");
        $pdo->commit();
        prodJsonSuccess(['job_id' => $jobId, 'status' => 'PAUSED'], "เปิดใบงาน {$job['job_no']} ใหม่สำเร็จ (สถานะ PAUSED)");
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleReorderQueue(PDO $pdo, array $input, array $currentUser): void {
    requireJobManagePermission();
    $jobIds = $input['job_ids'] ?? [];
    if (!is_array($jobIds) || empty($jobIds)) {
        throw new InvalidArgumentException('ไม่พบลำดับใบงานสำหรับจัดเรียง');
    }

    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare("UPDATE dbo.PRODUCTION_JOBS SET queue_order = ? WHERE job_id = ?");
        $order = 1;
        foreach ($jobIds as $rawId) {
            $jid = (int)$rawId;
            if ($jid > 0) {
                $upd->execute([$order++, $jid]);
            }
        }
        $pdo->commit();
        prodJsonSuccess(['reordered' => count($jobIds)], 'บันทึกลำดับคิวงานสำเร็จ');
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function handleGetJobLogs(PDO $pdo, array $input): void {
    $jobNo = trim((string)($input['job_no'] ?? ''));
    if ($jobNo === '') {
        throw new InvalidArgumentException('กรุณาระบุเลขที่ใบงาน (Job No.)');
    }

    $stmt = $pdo->prepare("
        SELECT TOP 200
            t.transaction_id, t.transaction_type, t.quantity, t.transaction_timestamp,
            ISNULL(t.stock_type, 'UNRESTRICTED') AS stock_type,
            ISNULL(t.is_reversed, 0) AS is_reversed,
            t.reversal_of_tx_id, t.reversal_reason,
            t.start_time, t.end_time, t.reference_id, t.notes, t.created_by_user_id,
            COALESCE(NULLIF(u.fullname, ''), u.username) AS created_by_name,
            STUFF((
                SELECT ', ' + COALESCE(NULLIF(u2.fullname, ''), u2.username)
                FROM dbo.STOCK_TRANSACTION_USERS stu WITH (NOLOCK)
                JOIN " . USERS_TABLE . " u2 WITH (NOLOCK) ON stu.user_id = u2.id
                WHERE stu.transaction_id = t.transaction_id
                FOR XML PATH(''), TYPE
            ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS team_member_names
        FROM " . TRANSACTIONS_TABLE . " t WITH (NOLOCK)
        LEFT JOIN " . USERS_TABLE . " u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE (t.transaction_type IN ('PRODUCTION_FG', 'PRODUCTION_HOLD', 'PRODUCTION_SCRAP') OR t.transaction_type LIKE 'REVERSAL_PRODUCTION_%')
          AND (t.reference_id = ? OR t.notes LIKE ?)
        ORDER BY t.transaction_timestamp DESC, t.transaction_id DESC
    ");
    $stmt->execute([$jobNo, '%[Job: ' . $jobNo . ']%']);
    prodJsonSuccess($stmt->fetchAll(PDO::FETCH_ASSOC), 'Loaded job logs');
}

/**
 * Phase 2 (P2-02): Sync open SAP Production Orders from SAP_STG_OPERATION_SLIP into PRODUCTION_JOBS.
 * Idempotent on (sap_order_no, operation_seq). Matches ITEMS via sap_no and WORK_CENTERS via work_center_code.
 */
function handleSyncSapOrders(PDO $pdo, array $input, array $currentUser): void {
    requireJobManagePermission();
    $hasPhase2Cols = (int)$pdo->query("SELECT CASE WHEN COL_LENGTH('dbo.PRODUCTION_JOBS', 'operation_seq') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    if ($hasPhase2Cols === 0) {
        prodJsonError('กรุณารัน migrations/phase2/01_schema_migration_phase2.sql ก่อนซิงค์ SAP Production Orders', 400);
    }

    $limit = min(max((int)($input['limit'] ?? 700), 1), 1000);
    $defaultLocId = (int)($pdo->query("SELECT TOP 1 location_id FROM " . LOCATIONS_TABLE . " WITH (NOLOCK) WHERE is_active = 1 AND location_type IN ('WIP','FG') ORDER BY location_id ASC")->fetchColumn() ?: 1);

    $rows = $pdo->query("
        SELECT TOP ({$limit})
            LTRIM(RTRIM(s.Order_ID)) AS order_id,
            LTRIM(RTRIM(s.Mat_No)) AS mat_no,
            s.MatDesc AS mat_desc,
            TRY_CAST(LTRIM(RTRIM(s.Activity)) AS INT) AS op_seq,
            LTRIM(RTRIM(s.WorkCenter)) AS wc_code,
            ISNULL(s.OperationQty, ISNULL(s.TargetQty, 0)) AS target_qty,
            s.BS_StartDate AS start_dt,
            s.BS_FinishDate AS finish_dt,
            LTRIM(RTRIM(ISNULL(s.Status_order, 'REL'))) AS sap_status,
            i.item_id,
            wc.work_center_id,
            wc.default_location_id,
            (SELECT TOP 1 wcm.machine_id FROM dbo.WORK_CENTER_MACHINES wcm WITH (NOLOCK) WHERE wcm.work_center_id = wc.work_center_id ORDER BY wcm.is_primary DESC, wcm.wc_machine_id ASC) AS primary_machine_id
        FROM dbo.SAP_STG_OPERATION_SLIP s WITH (NOLOCK)
        LEFT JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON i.sap_no = LTRIM(RTRIM(s.Mat_No))
        LEFT JOIN dbo.WORK_CENTERS wc WITH (NOLOCK) ON wc.work_center_code = LTRIM(RTRIM(s.WorkCenter))
        WHERE s.Order_ID IS NOT NULL AND LTRIM(RTRIM(s.Order_ID)) <> ''
          AND UPPER(ISNULL(s.Status_order, '')) NOT IN ('TECO', 'CLSD', 'DLFL')
        ORDER BY s.BS_StartDate ASC, s.Order_ID ASC, TRY_CAST(LTRIM(RTRIM(s.Activity)) AS INT) ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $inserted = 0;
    $updated = 0;
    $unmatched = [];
    $userId = (int)($currentUser['id'] ?? 1);

    $findStmt = $pdo->prepare("SELECT job_id, status FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE sap_order_no = ? AND ISNULL(operation_seq, 10) = ?");
    $insStmt = $pdo->prepare("
        INSERT INTO dbo.PRODUCTION_JOBS
            (job_no, location_id, item_id, target_qty, actual_qty, hold_qty, scrap_qty, status,
             created_by, created_at, lot_no, machine_id, work_center_id,
             sap_order_no, operation_seq, sap_work_center, sap_status, sap_start_date, sap_finish_date, fpi_status)
        VALUES
            (?, ?, ?, ?, 0, 0, 0, 'PENDING',
             ?, GETDATE(), ?, ?, ?,
             ?, ?, ?, ?, ?, ?, 'PENDING')
    ");
    $updStmt = $pdo->prepare("
        UPDATE dbo.PRODUCTION_JOBS
        SET target_qty = ?,
            sap_work_center = ?,
            sap_status = ?,
            sap_start_date = ?,
            sap_finish_date = ?,
            work_center_id = COALESCE(work_center_id, ?),
            machine_id = COALESCE(machine_id, ?)
        WHERE job_id = ?
    ");

    $pdo->beginTransaction();
    try {
        foreach ($rows as $r) {
            $orderId = (string)$r['order_id'];
            $opSeq = (int)($r['op_seq'] ?: 10);
            $itemId = !empty($r['item_id']) ? (int)$r['item_id'] : 0;

            if ($itemId <= 0) {
                $unmatched[] = ['order_id' => $orderId, 'mat_no' => $r['mat_no'], 'mat_desc' => $r['mat_desc']];
                continue;
            }

            $targetQty = max(1.0, (float)$r['target_qty']);
            $wcId = !empty($r['work_center_id']) ? (int)$r['work_center_id'] : null;
            $machId = !empty($r['primary_machine_id']) ? (int)$r['primary_machine_id'] : null;
            $locId = !empty($r['default_location_id']) ? (int)$r['default_location_id'] : $defaultLocId;
            $wcCode = $r['wc_code'] !== '' ? $r['wc_code'] : null;

            $findStmt->execute([$orderId, $opSeq]);
            $existing = $findStmt->fetch(PDO::FETCH_ASSOC);
            if ($existing) {
                $updStmt->execute([
                    $targetQty,
                    $wcCode,
                    $r['sap_status'],
                    $r['start_dt'],
                    $r['finish_dt'],
                    $wcId,
                    $machId,
                    (int)$existing['job_id'],
                ]);
                $updated++;
            } else {
                $jobNo = sprintf('SAP-%s-%04d', $orderId, $opSeq);
                $lotNo = $orderId;
                $insStmt->execute([
                    $jobNo, $locId, $itemId, $targetQty,
                    $userId, $lotNo, $machId, $wcId,
                    $orderId, $opSeq, $wcCode, $r['sap_status'], $r['start_dt'], $r['finish_dt'],
                ]);
                $inserted++;
            }
        }

        writeLog($pdo, 'SYNC_SAP_ORDERS', 'JOB_API', 'SAP_STG_OPERATION_SLIP', null, [
            'inserted' => $inserted,
            'updated' => $updated,
            'unmatched_count' => count($unmatched),
        ], "Synced SAP Orders: +{$inserted} new, {$updated} updated");

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    prodJsonSuccess([
        'inserted' => $inserted,
        'updated' => $updated,
        'unmatched_count' => count($unmatched),
        'unmatched_samples' => array_slice($unmatched, 0, 20),
    ], "ซิงค์ใบสั่งผลิต SAP สำเร็จ (สร้างใหม่ {$inserted} งาน, อัปเดต {$updated} งาน, ไม่พบรหัสสินค้า " . count($unmatched) . " รายการ)");
}
