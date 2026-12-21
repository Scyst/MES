<?php
/**
 * api_profile.php
 * Self-service Profile API — เฉพาะข้อมูลของ user ที่ login อยู่เท่านั้น
 * Actions: get_my_profile | update_my_info | change_password
 */
ini_set('display_errors', 0);
error_reporting(E_ALL);

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';

header('Content-Type: application/json; charset=utf-8');

// CSRF — ทุก POST ต้องตรวจ
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    if (
        empty($_SERVER['HTTP_X_CSRF_TOKEN'])
        || empty($_SESSION['csrf_token'])
        || !hash_equals($_SESSION['csrf_token'], $_SERVER['HTTP_X_CSRF_TOKEN'])
    ) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'CSRF Token Validation Failed.']);
        exit;
    }
}

$action    = $_REQUEST['action'] ?? '';
$input     = json_decode(file_get_contents('php://input'), true) ?: $_POST;
$currentId = (int)$_SESSION['user']['id'];
$username  = $_SESSION['user']['username'];

try {
    switch ($action) {

        // ─────────────────────────────────────────────
        case 'get_my_profile':
            $stmt = $pdo->prepare("
                SELECT
                    u.id, u.username, u.fullname, u.role, u.line, u.team_group,
                    u.emp_id, u.profile_picture, u.phone, u.bio,
                    u.social_line_id, u.social_facebook,
                    u.commute_method, u.vehicle_registration,
                    u.emergency_contact_name, u.emergency_contact_phone, u.emergency_contact_relation, u.current_address,
                    u.date_of_birth, u.marital_status, u.children_count, u.shirt_size, u.shoe_size,
                    u.last_login, u.pwd_changed_at,
                    u.preferred_lang, u.theme_preference, u.created_at,
                    m.position, m.department_api, m.start_date,
                    m.emp_level, m.education_level, m.jd_role
                FROM " . USERS_TABLE . " u
                LEFT JOIN " . MANPOWER_EMPLOYEES_TABLE . " m ON u.emp_id = m.emp_id
                WHERE u.id = ?
            ");
            $stmt->execute([$currentId]);
            $profile = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$profile) {
                throw new Exception('ไม่พบข้อมูลผู้ใช้งาน');
            }

            // ไม่ส่ง password hash กลับไปยัง client เด็ดขาด
            unset($profile['password']);

            echo json_encode(['success' => true, 'data' => $profile]);
            break;

        // ─────────────────────────────────────────────
        case 'update_my_info':
            // Fetch existing profile first so partial updates (e.g. Theme/Lang tab) never wipe omitted columns
            $oldStmt = $pdo->prepare("
                SELECT phone, bio, preferred_lang, theme_preference,
                       social_line_id, social_facebook,
                       commute_method, vehicle_registration,
                       emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
                       current_address,
                       date_of_birth, marital_status, children_count, shirt_size, shoe_size
                FROM " . USERS_TABLE . " WITH (NOLOCK)
                WHERE id = ?
            ");
            $oldStmt->execute([$currentId]);
            $oldProfile = $oldStmt->fetch(PDO::FETCH_ASSOC) ?: [];

            // Basic fields (preserve old value when key is omitted from payload)
            $phone     = array_key_exists('phone', $input)            ? trim((string)$input['phone'])            : ($oldProfile['phone'] ?? null);
            $bio       = array_key_exists('bio', $input)              ? trim((string)$input['bio'])              : ($oldProfile['bio'] ?? null);
            $lang      = array_key_exists('preferred_lang', $input)   ? trim((string)$input['preferred_lang'])   : ($oldProfile['preferred_lang'] ?? null);
            $theme     = array_key_exists('theme_preference', $input) ? trim((string)$input['theme_preference']) : ($oldProfile['theme_preference'] ?? null);

            // New fields (Contact & Social)
            $line_id   = array_key_exists('social_line_id', $input)             ? trim((string)$input['social_line_id'])             : ($oldProfile['social_line_id'] ?? null);
            $facebook  = array_key_exists('social_facebook', $input)            ? trim((string)$input['social_facebook'])            : ($oldProfile['social_facebook'] ?? null);
            $commute   = array_key_exists('commute_method', $input)             ? trim((string)$input['commute_method'])             : ($oldProfile['commute_method'] ?? null);
            $vehicle   = array_key_exists('vehicle_registration', $input)       ? trim((string)$input['vehicle_registration'])       : ($oldProfile['vehicle_registration'] ?? null);
            $emergName = array_key_exists('emergency_contact_name', $input)     ? trim((string)$input['emergency_contact_name'])     : ($oldProfile['emergency_contact_name'] ?? null);
            $emergPhone= array_key_exists('emergency_contact_phone', $input)    ? trim((string)$input['emergency_contact_phone'])    : ($oldProfile['emergency_contact_phone'] ?? null);
            $emergRel  = array_key_exists('emergency_contact_relation', $input) ? trim((string)$input['emergency_contact_relation']) : ($oldProfile['emergency_contact_relation'] ?? null);
            $address   = array_key_exists('current_address', $input)            ? trim((string)$input['current_address'])            : ($oldProfile['current_address'] ?? null);

            // New fields (Personal & Welfare)
            $dob       = array_key_exists('date_of_birth', $input)  ? (!empty($input['date_of_birth']) ? trim((string)$input['date_of_birth']) : null) : ($oldProfile['date_of_birth'] ?? null);
            $marital   = array_key_exists('marital_status', $input) ? trim((string)$input['marital_status']) : ($oldProfile['marital_status'] ?? null);
            $children  = array_key_exists('children_count', $input) ? ($input['children_count'] !== '' && $input['children_count'] !== null ? (int)$input['children_count'] : 0) : (int)($oldProfile['children_count'] ?? 0);
            $shirt     = array_key_exists('shirt_size', $input)     ? trim((string)$input['shirt_size'])     : ($oldProfile['shirt_size'] ?? null);
            $shoe      = array_key_exists('shoe_size', $input)      ? trim((string)$input['shoe_size'])      : ($oldProfile['shoe_size'] ?? null);

            // Validation
            if ($phone !== null && $phone !== '' && !preg_match('/^[0-9+\-\s()]{7,20}$/', $phone)) {
                throw new Exception('รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง');
            }
            if ($emergPhone !== null && $emergPhone !== '' && !preg_match('/^[0-9+\-\s()]{7,20}$/', $emergPhone)) {
                throw new Exception('รูปแบบเบอร์โทรศัพท์ฉุกเฉินไม่ถูกต้อง');
            }
            if ($lang !== null && $lang !== '' && !in_array($lang, ['th', 'en'], true)) {
                throw new Exception('ภาษาที่ระบุไม่รองรับ');
            }
            if ($theme !== null && $theme !== '' && !in_array($theme, ['light', 'dark'], true)) {
                throw new Exception('ธีมที่ระบุไม่รองรับ');
            }
            if ($bio !== null && mb_strlen($bio) > 500) {
                throw new Exception('คำแนะนำตัวต้องไม่เกิน 500 ตัวอักษร');
            }

            // Execute Update via Raw SQL
            $stmt = $pdo->prepare("
                UPDATE " . USERS_TABLE . "
                SET phone = ?, bio = ?, preferred_lang = ?, theme_preference = ?,
                    social_line_id = ?, social_facebook = ?,
                    commute_method = ?, vehicle_registration = ?,
                    emergency_contact_name = ?, emergency_contact_phone = ?, emergency_contact_relation = ?,
                    current_address = ?,
                    date_of_birth = ?, marital_status = ?, children_count = ?, shirt_size = ?, shoe_size = ?
                WHERE id = ?
            ");
            $stmt->execute([
                $phone, $bio, $lang, $theme,
                $line_id, $facebook, $commute, $vehicle,
                $emergName, $emergPhone, $emergRel,
                $address,
                $dob, $marital, $children, $shirt, $shoe,
                $currentId
            ]);

            // อัปเดต session theme เพื่อ sync ทันที
            if ($theme !== null) $_SESSION['user']['theme_preference'] = $theme;
            if ($lang !== null)  $_SESSION['user']['preferred_lang'] = $lang;

            writeLog($pdo, 'UPDATE_PROFILE', 'PROFILE', (string)$currentId, $oldProfile, $input, 'User updated comprehensive profile info');
            echo json_encode(['success' => true, 'message' => 'บันทึกข้อมูลส่วนตัวสำเร็จ']);
            break;

        // ─────────────────────────────────────────────
        case 'change_password':
            $oldPassword = $input['old_password'] ?? '';
            $newPassword = $input['new_password']  ?? '';
            $confirmPwd  = $input['confirm_password'] ?? '';

            if (empty($oldPassword) || empty($newPassword) || empty($confirmPwd)) {
                throw new Exception('กรุณากรอกข้อมูลให้ครบทุกช่อง');
            }

            if ($newPassword !== $confirmPwd) {
                throw new Exception('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
            }

            if (mb_strlen($newPassword) < 6) {
                throw new Exception('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
            }

            if ($newPassword === $oldPassword) {
                throw new Exception('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
            }

            // ดึง password hash ปัจจุบันจาก DB — ตรวจ old password
            $stmt = $pdo->prepare("SELECT password FROM " . USERS_TABLE . " WHERE id = ?");
            $stmt->execute([$currentId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$row || !password_verify($oldPassword, $row['password'])) {
                // ดีเลย์เพื่อป้องกัน timing attack
                usleep(300000);
                throw new Exception('รหัสผ่านเดิมไม่ถูกต้อง');
            }

            $newHash = password_hash($newPassword, PASSWORD_DEFAULT);

            $stmtPwd = $pdo->prepare("
                EXEC " . DB_DATABASE . ".dbo.sp_ManageUser
                    @Action       = 'CHANGE_PWD',
                    @UserId       = ?,
                    @PasswordHash = ?,
                    @ActionBy     = ?
            ");
            $stmtPwd->execute([$currentId, $newHash, $username]);

            // อัปเดต session เพื่อ admin ที่ดู userManage จะเห็น status ถูกต้อง
            writeLog($pdo, 'CHANGE_PASSWORD', 'PROFILE', (string)$currentId, null, null, 'User changed own password via self-service');
            echo json_encode(['success' => true, 'message' => 'เปลี่ยนรหัสผ่านสำเร็จ กรุณาเข้าสู่ระบบใหม่อีกครั้ง']);
            break;

        // ─────────────────────────────────────────────
        case 'get_activity_log':
            $stmt = $pdo->prepare("
                SELECT TOP 20
                    action, module, remark, ip_address, user_agent,
                    FORMAT(created_at, 'yyyy-MM-dd HH:mm:ss') AS created_at
                FROM SYSTEM_LOGS WITH (NOLOCK)
                WHERE user_id = ? OR username = ?
                ORDER BY created_at DESC
            ");
            $stmt->execute([$currentId, $username]);
            $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['success' => true, 'data' => $logs]);
            break;

        // ─────────────────────────────────────────────
        case 'get_my_attendance_kpi':
            $startDate = trim((string)($_GET['startDate'] ?? date('Y-01-01')));
            $endDate = trim((string)($_GET['endDate'] ?? date('Y-m-d')));
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $startDate)) {
                $startDate = date('Y-01-01');
            }
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $endDate)) {
                $endDate = date('Y-m-d');
            }

            // Strictly resolve emp_id server-side from the authenticated session user
            $stmtEmp = $pdo->prepare("SELECT emp_id, fullname FROM " . USERS_TABLE . " WITH (NOLOCK) WHERE id = ?");
            $stmtEmp->execute([$currentId]);
            $uRow = $stmtEmp->fetch(PDO::FETCH_ASSOC) ?: [];
            $empId = trim((string)($uRow['emp_id'] ?? ''));

            if ($empId === '' && !empty($uRow['fullname'])) {
                $stmtFallback = $pdo->prepare("SELECT TOP 1 emp_id FROM dbo.MANPOWER_EMPLOYEES WITH (NOLOCK) WHERE name_th = ? ORDER BY is_active DESC, emp_id DESC");
                $stmtFallback->execute([trim((string)$uRow['fullname'])]);
                $empId = trim((string)($stmtFallback->fetchColumn() ?: ''));
            }

            if ($empId === '') {
                echo json_encode([
                    'success' => true,
                    'data' => [
                        'has_emp_id' => false,
                        'emp_id' => '',
                        'start_date' => $startDate,
                        'end_date' => $endDate,
                        'summary' => null,
                        'events' => [],
                    ],
                ]);
                break;
            }

            $isWorkdaySql = "ISNULL(C.day_type, 'NORMAL') NOT IN ('HOLIDAY', 'SUNDAY', 'OFFDAY') AND DATENAME(dw, C.calendar_date) != 'Sunday'";

            $summarySql = "
                SELECT
                    E.emp_id,
                    E.name_th,
                    E.line,
                    E.position,
                    E.emp_level,
                    E.education_level,
                    E.jd_role,
                    CONVERT(VARCHAR(10), E.start_date, 23) AS start_date,
                    CONVERT(VARCHAR(10), COALESCE(E.start_date, FL.first_log_date, CAST(E.created_at AS DATE)), 23) AS effective_start_date,
                    CONVERT(VARCHAR(10), E.resign_date, 23) AS resign_date,
                    E.is_active,
                    ISNULL(TS.hc_group, E.team_group) AS team_group,
                    SUM(CASE WHEN {$isWorkdaySql} THEN 1 ELSE 0 END) AS total_working_days,
                    SUM(CASE WHEN {$isWorkdaySql} AND L.status = 'PRESENT' THEN 1 ELSE 0 END) AS count_present,
                    SUM(CASE WHEN {$isWorkdaySql} AND L.status = 'LATE' THEN 1 ELSE 0 END) AS count_late,
                    SUM(CASE
                        WHEN {$isWorkdaySql}
                             AND (L.status = 'ABSENT' OR (L.log_id IS NULL AND C.calendar_date < CAST(GETDATE() AS DATE)))
                        THEN 1 ELSE 0 END) AS count_absent,
                    SUM(CASE WHEN {$isWorkdaySql} AND L.status = 'SICK' THEN 1 ELSE 0 END) AS count_sick,
                    SUM(CASE WHEN {$isWorkdaySql} AND L.status = 'BUSINESS' THEN 1 ELSE 0 END) AS count_business,
                    SUM(CASE WHEN {$isWorkdaySql} AND L.status = 'VACATION' THEN 1 ELSE 0 END) AS count_vacation,
                    SUM(CASE WHEN NOT ({$isWorkdaySql}) AND L.status IN ('PRESENT', 'LATE') THEN 1 ELSE 0 END) AS count_holiday_work
                FROM dbo.MANPOWER_EMPLOYEES E WITH (NOLOCK)
                OUTER APPLY (
                    SELECT MIN(log_date) AS first_log_date
                    FROM dbo.MANPOWER_DAILY_LOGS WITH (NOLOCK)
                    WHERE emp_id = E.emp_id
                ) FL
                JOIN dbo.MANPOWER_CALENDAR C WITH (NOLOCK)
                  ON (COALESCE(E.start_date, FL.first_log_date, CAST(E.created_at AS DATE)) IS NULL OR C.calendar_date >= COALESCE(E.start_date, FL.first_log_date, CAST(E.created_at AS DATE)))
                 AND (E.resign_date IS NULL OR C.calendar_date <= E.resign_date)
                LEFT JOIN dbo.MANPOWER_TEAM_SETTINGS TS WITH (NOLOCK) ON E.department_api = TS.department_api
                LEFT JOIN dbo.MANPOWER_DAILY_LOGS L WITH (NOLOCK) ON L.emp_id = E.emp_id AND L.log_date = C.calendar_date
                WHERE E.emp_id = ? AND C.calendar_date BETWEEN ? AND ?
                GROUP BY
                    E.emp_id, E.name_th, E.line, E.position, E.emp_level, E.education_level, E.jd_role,
                    E.start_date, FL.first_log_date, E.created_at, E.resign_date, E.is_active, ISNULL(TS.hc_group, E.team_group)
            ";
            $stmtSum = $pdo->prepare($summarySql);
            $stmtSum->execute([$empId, $startDate, $endDate]);
            $summaryRow = $stmtSum->fetch(PDO::FETCH_ASSOC);

            $eventsSql = "
                SELECT TOP (250)
                    CONVERT(VARCHAR(10), C.calendar_date, 23) AS log_date,
                    DATENAME(dw, C.calendar_date) AS dow,
                    ISNULL(C.day_type, 'NORMAL') AS day_type,
                    ISNULL(L.status, 'ABSENT') AS status,
                    CASE
                        WHEN NOT ({$isWorkdaySql}) AND L.status IN ('PRESENT', 'LATE') THEN 'HOLIDAY_WORK'
                        WHEN L.log_id IS NULL THEN 'ABSENT'
                        ELSE L.status
                    END AS event_type,
                    CONVERT(VARCHAR(5), L.scan_in_time, 108) AS scan_in_time,
                    CONVERT(VARCHAR(5), L.scan_out_time, 108) AS scan_out_time,
                    CASE
                        WHEN L.scan_out_time IS NOT NULL AND S.start_time IS NOT NULL AND L.status IN ('PRESENT', 'LATE')
                        THEN
                            CASE WHEN DATEDIFF(MINUTE, CAST(CONCAT(CONVERT(VARCHAR(10), L.log_date, 120), ' ', CONVERT(VARCHAR(8), S.start_time, 108)) AS DATETIME), L.scan_out_time) > 570
                            THEN FLOOR((DATEDIFF(MINUTE, CAST(CONCAT(CONVERT(VARCHAR(10), L.log_date, 120), ' ', CONVERT(VARCHAR(8), S.start_time, 108)) AS DATETIME), L.scan_out_time) - 570) / 30.0) * 0.5
                            ELSE 0 END
                        ELSE 0
                    END AS ot_hours,
                    L.remark,
                    ISNULL(L.is_verified, 0) AS is_verified
                FROM dbo.MANPOWER_EMPLOYEES E WITH (NOLOCK)
                OUTER APPLY (
                    SELECT MIN(log_date) AS first_log_date
                    FROM dbo.MANPOWER_DAILY_LOGS WITH (NOLOCK)
                    WHERE emp_id = E.emp_id
                ) FL
                JOIN dbo.MANPOWER_CALENDAR C WITH (NOLOCK)
                  ON (COALESCE(E.start_date, FL.first_log_date, CAST(E.created_at AS DATE)) IS NULL OR C.calendar_date >= COALESCE(E.start_date, FL.first_log_date, CAST(E.created_at AS DATE)))
                 AND (E.resign_date IS NULL OR C.calendar_date <= E.resign_date)
                LEFT JOIN dbo.MANPOWER_DAILY_LOGS L WITH (NOLOCK) ON L.emp_id = E.emp_id AND L.log_date = C.calendar_date
                LEFT JOIN dbo.MANPOWER_SHIFTS S WITH (NOLOCK) ON S.shift_id = ISNULL(L.shift_id, E.default_shift_id)
                WHERE E.emp_id = ?
                  AND C.calendar_date BETWEEN ? AND ?
                  AND (
                        ({$isWorkdaySql} AND (
                            L.status IN ('LATE', 'ABSENT', 'SICK', 'BUSINESS', 'VACATION', 'LEAVE')
                            OR (L.log_id IS NULL AND C.calendar_date < CAST(GETDATE() AS DATE))
                        ))
                        OR (NOT ({$isWorkdaySql}) AND L.status IN ('PRESENT', 'LATE'))
                  )
                ORDER BY C.calendar_date DESC
            ";
            $stmtEvt = $pdo->prepare($eventsSql);
            $stmtEvt->execute([$empId, $startDate, $endDate]);
            $events = $stmtEvt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode([
                'success' => true,
                'data' => [
                    'has_emp_id' => true,
                    'emp_id' => $empId,
                    'start_date' => $startDate,
                    'end_date' => $endDate,
                    'summary' => $summaryRow ?: null,
                    'events' => $events,
                ],
            ]);
            break;

        // ─────────────────────────────────────────────
        default:
            throw new Exception('Invalid action specified.');
    }

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
?>
