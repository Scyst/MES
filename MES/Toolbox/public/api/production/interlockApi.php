<?php
/**
 * Phase 2 (P2-05): Shopfloor Interlocks API
 *   - Skill Matrix Check (EMP_SKILLS vs MACHINE_REQUIRED_SKILLS — WARN/BLOCK mode)
 *   - First-Piece Inspection (FPI) Gate (PRODUCTION_FPI_LOGS + PRODUCTION_JOBS.fpi_status)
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

function ilSuccess($data = null, string $message = 'OK'): void {
    echo json_encode(['success' => true, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function ilError(string $message, int $httpCode = 400): void {
    http_response_code($httpCode);
    echo json_encode(['success' => false, 'data' => null, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method !== 'GET' && $method !== 'HEAD' && $method !== 'OPTIONS') {
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if (empty($headerToken) || empty($sessionToken) || !hash_equals($sessionToken, $headerToken)) {
        ilError('CSRF token validation failed. กรุณารีเฟรชหน้าจอ', 403);
    }
}

$rawBody = file_get_contents('php://input');
$jsonBody = ($rawBody !== false && trim($rawBody) !== '') ? (json_decode($rawBody, true) ?: []) : [];
$input = array_merge($_GET, $_POST, is_array($jsonBody) ? $jsonBody : []);
$action = trim((string)($input['action'] ?? 'check_operator_skill'));
$currentUser = $_SESSION['user'] ?? [];
$userId = (int)($currentUser['id'] ?? 0);
$username = trim((string)($currentUser['fullname'] ?? $currentUser['username'] ?? 'SYSTEM'));

try {
    switch ($action) {
        case 'check_operator_skill':
            handleCheckOperatorSkill($pdo, $input, $currentUser);
            break;

        case 'get_fpi_history':
            handleGetFpiHistory($pdo, $input);
            break;

        case 'record_fpi':
            if (!hasPermission('execute_production') && !hasPermission('manage_production') && !hasPermission('manage_qms') && !hasRole(['admin', 'creator', 'qa'])) {
                ilError('ไม่มีสิทธิ์บันทึกผลตรวจชิ้นงานแรก (FPI)', 403);
            }
            handleRecordFpi($pdo, $input, $userId, $username);
            break;

        case 'get_machine_skills':
            handleGetMachineSkills($pdo, $input);
            break;

        case 'save_machine_skill':
            if (!hasPermission('manage_settings') && !hasPermission('manage_production') && !hasRole(['admin', 'creator'])) {
                ilError('ไม่มีสิทธิ์กำหนดทักษะประจำเครื่องจักร', 403);
            }
            handleSaveMachineSkill($pdo, $input);
            break;

        default:
            ilError("ไม่พบ Action '{$action}' ใน Interlock API", 400);
    }
} catch (InvalidArgumentException $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    ilError($e->getMessage(), 400);
} catch (Throwable $e) {
    handleApiError($e, $pdo ?? null, $input ?? $_REQUEST);
}

function handleCheckOperatorSkill(PDO $pdo, array $input, array $currentUser): void {
    $machineId = (int)($input['machine_id'] ?? 0);
    if ($machineId <= 0) {
        ilSuccess(['qualified' => true, 'mode' => 'OFF', 'missing_skills' => [], 'warnings' => []]);
    }

    $mode = strtoupper(mesGetConfig($pdo, 'SKILL_CHECK_MODE', 'WARN'));
    if ($mode === 'OFF') {
        ilSuccess(['qualified' => true, 'mode' => 'OFF', 'missing_skills' => [], 'warnings' => []]);
    }

    $tblExists = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.MACHINE_REQUIRED_SKILLS', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    if ($tblExists === 0) {
        ilSuccess(['qualified' => true, 'mode' => $mode, 'missing_skills' => [], 'warnings' => []]);
    }

    $empId = trim((string)($input['emp_id'] ?? $currentUser['emp_id'] ?? ''));
    if ($empId === '' && !empty($currentUser['id'])) {
        $eStmt = $pdo->prepare("SELECT emp_id FROM dbo.USERS WITH (NOLOCK) WHERE id = ?");
        $eStmt->execute([(int)$currentUser['id']]);
        $empId = trim((string)($eStmt->fetchColumn() ?: ''));
    }

    $reqStmt = $pdo->prepare("
        SELECT mrs.skill_id, mrs.min_level, mrs.enforcement, sd.skill_code, sd.skill_name
        FROM dbo.MACHINE_REQUIRED_SKILLS mrs WITH (NOLOCK)
        JOIN dbo.SKILL_DEFINITIONS sd WITH (NOLOCK) ON mrs.skill_id = sd.skill_id
        WHERE mrs.machine_id = ? AND mrs.is_active = 1
    ");
    $reqStmt->execute([$machineId]);
    $required = $reqStmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($required)) {
        ilSuccess(['qualified' => true, 'mode' => $mode, 'missing_skills' => [], 'warnings' => []]);
    }

    $empLevels = [];
    if ($empId !== '') {
        $sStmt = $pdo->prepare("SELECT skill_id, MAX(level) AS max_level FROM dbo.EMP_SKILLS WITH (NOLOCK) WHERE emp_id = ? GROUP BY skill_id");
        $sStmt->execute([$empId]);
        foreach ($sStmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $empLevels[(int)$row['skill_id']] = (int)$row['max_level'];
        }
    }

    $missing = [];
    $warnings = [];
    $shouldBlock = false;
    foreach ($required as $req) {
        $sid = (int)$req['skill_id'];
        $minLvl = (int)$req['min_level'];
        $curLvl = $empLevels[$sid] ?? 0;
        if ($curLvl < $minLvl) {
            $missing[] = [
                'skill_id' => $sid,
                'skill_code' => $req['skill_code'],
                'skill_name' => $req['skill_name'],
                'required_level' => $minLvl,
                'current_level' => $curLvl,
            ];
            $warnings[] = sprintf('ขาดทักษะ %s (ต้องการระดับ %d, ปัจจุบันระดับ %d)', $req['skill_name'], $minLvl, $curLvl);
            if ($mode === 'BLOCK' || strtoupper((string)$req['enforcement']) === 'BLOCK') {
                $shouldBlock = true;
            }
        }
    }

    ilSuccess([
        'qualified' => empty($missing),
        'blocked' => $shouldBlock,
        'mode' => $mode,
        'emp_id' => $empId,
        'missing_skills' => $missing,
        'warnings' => $warnings,
    ]);
}

function handleGetFpiHistory(PDO $pdo, array $input): void {
    $jobId = (int)($input['job_id'] ?? 0);
    $tblExists = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.PRODUCTION_FPI_LOGS', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
    if ($tblExists === 0) {
        ilSuccess(['schema_ready' => false, 'logs' => [], 'fpi_mode' => 'WARN']);
    }

    $fpiMode = strtoupper(mesGetConfig($pdo, 'FPI_GATE_MODE', 'WARN'));
    if ($jobId <= 0) {
        ilSuccess(['schema_ready' => true, 'logs' => [], 'fpi_mode' => $fpiMode]);
    }

    $stmt = $pdo->prepare("
        SELECT TOP 20 f.*, m.machine_code
        FROM dbo.PRODUCTION_FPI_LOGS f WITH (NOLOCK)
        LEFT JOIN dbo.PE_MACHINES m WITH (NOLOCK) ON f.machine_id = m.machine_id
        WHERE f.job_id = ?
        ORDER BY f.inspected_at DESC
    ");
    $stmt->execute([$jobId]);
    ilSuccess(['schema_ready' => true, 'logs' => $stmt->fetchAll(PDO::FETCH_ASSOC), 'fpi_mode' => $fpiMode]);
}

function handleRecordFpi(PDO $pdo, array $input, int $userId, string $username): void {
    $jobId = (int)($input['job_id'] ?? 0);
    $result = strtoupper(trim((string)($input['result'] ?? '')));
    $remark = trim((string)($input['remark'] ?? ''));
    $checklist = isset($input['checklist']) ? json_encode($input['checklist'], JSON_UNESCAPED_UNICODE) : null;

    if ($jobId <= 0) throw new InvalidArgumentException('กรุณาระบุ job_id');
    if (!in_array($result, ['PASS', 'FAIL'], true)) {
        throw new InvalidArgumentException('ผลตรวจ FPI ต้องเป็น PASS หรือ FAIL เท่านั้น');
    }

    $pdo->beginTransaction();
    $jStmt = $pdo->prepare("SELECT job_id, item_id, machine_id, sap_order_no, lot_no FROM dbo.PRODUCTION_JOBS WITH (UPDLOCK, HOLDLOCK) WHERE job_id = ?");
    $jStmt->execute([$jobId]);
    $job = $jStmt->fetch(PDO::FETCH_ASSOC);
    if (!$job) throw new InvalidArgumentException('ไม่พบใบงานที่ระบุ');

    $ins = $pdo->prepare("
        INSERT INTO dbo.PRODUCTION_FPI_LOGS
            (job_id, sap_order_no, item_id, machine_id, lot_no, result, checklist_json, remark, inspector_user_id, inspector_name)
        VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $ins->execute([
        $jobId,
        $job['sap_order_no'] ?? null,
        (int)$job['item_id'],
        !empty($input['machine_id']) ? (int)$input['machine_id'] : ($job['machine_id'] ?? null),
        $job['lot_no'] ?? null,
        $result,
        $checklist,
        $remark !== '' ? mb_substr($remark, 0, 500) : null,
        $userId,
        mb_substr($username, 0, 100),
    ]);
    $fpiId = (int)$pdo->lastInsertId();

    $upd = $pdo->prepare("
        UPDATE dbo.PRODUCTION_JOBS
        SET fpi_status = ?, fpi_checked_by = ?, fpi_checked_at = GETDATE()
        WHERE job_id = ?
    ");
    $upd->execute([$result, $userId, $jobId]);
    $pdo->commit();

    writeLog($pdo, 'RECORD_FPI', 'PRODUCTION_FPI', (string)$jobId, null, [
        'fpi_id' => $fpiId,
        'result' => $result,
        'remark' => $remark,
    ], "FPI {$result} for Job #{$jobId}");

    ilSuccess(['fpi_id' => $fpiId, 'job_id' => $jobId, 'fpi_status' => $result], "บันทึกผลตรวจชิ้นงานแรก (FPI: {$result}) สำเร็จ");
}

function handleGetMachineSkills(PDO $pdo, array $input): void {
    $machineId = (int)($input['machine_id'] ?? 0);
    $skills = $pdo->query("SELECT skill_id, skill_code, skill_name, category FROM dbo.SKILL_DEFINITIONS WITH (NOLOCK) WHERE is_active = 1 ORDER BY skill_name")->fetchAll(PDO::FETCH_ASSOC);
    $assigned = [];
    if ($machineId > 0 && (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.MACHINE_REQUIRED_SKILLS', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn() === 1) {
        $stmt = $pdo->prepare("SELECT * FROM dbo.MACHINE_REQUIRED_SKILLS WITH (NOLOCK) WHERE machine_id = ? AND is_active = 1");
        $stmt->execute([$machineId]);
        $assigned = $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
    ilSuccess(['skills' => $skills, 'assigned' => $assigned]);
}

function handleSaveMachineSkill(PDO $pdo, array $input): void {
    $machineId = (int)($input['machine_id'] ?? 0);
    $skillId = (int)($input['skill_id'] ?? 0);
    $minLevel = max(1, (int)($input['min_level'] ?? 1));
    $enforcement = strtoupper(trim((string)($input['enforcement'] ?? 'WARN')));
    if (!in_array($enforcement, ['WARN', 'BLOCK'], true)) $enforcement = 'WARN';

    if ($machineId <= 0 || $skillId <= 0) throw new InvalidArgumentException('กรุณาระบุ machine_id และ skill_id');

    $stmt = $pdo->prepare("
        MERGE dbo.MACHINE_REQUIRED_SKILLS AS tgt
        USING (SELECT ? AS machine_id, ? AS skill_id) AS src
        ON tgt.machine_id = src.machine_id AND tgt.skill_id = src.skill_id
        WHEN MATCHED THEN
            UPDATE SET min_level = ?, enforcement = ?, is_active = 1
        WHEN NOT MATCHED THEN
            INSERT (machine_id, skill_id, min_level, enforcement, is_active)
            VALUES (src.machine_id, src.skill_id, ?, ?, 1);
    ");
    $stmt->execute([$machineId, $skillId, $minLevel, $enforcement, $minLevel, $enforcement]);

    writeLog($pdo, 'SAVE_MACHINE_SKILL', 'INTERLOCK', "{$machineId}:{$skillId}", null, [
        'min_level' => $minLevel,
        'enforcement' => $enforcement,
    ], 'Updated machine required skill');

    ilSuccess(['machine_id' => $machineId, 'skill_id' => $skillId], 'บันทึกเงื่อนไขทักษะประจำเครื่องจักรสำเร็จ');
}
