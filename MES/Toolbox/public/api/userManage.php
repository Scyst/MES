<?php
ini_set('display_errors', 0);
error_reporting(E_ALL);

if (isset($_REQUEST['action']) && $_REQUEST['action'] === 'sync_manpower' && isset($_REQUEST['actionBy']) && $_REQUEST['actionBy'] === 'SYSTEM') {
    define('ALLOW_GUEST_ACCESS', true);
}

require_once __DIR__ . '/../db.php';
require_once __DIR__ . '/../utils/check_auth.php';
require_once __DIR__ . '/../utils/logger.php';

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    if (empty($_SERVER['HTTP_X_CSRF_TOKEN']) || empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $_SERVER['HTTP_X_CSRF_TOKEN'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'CSRF Token Validation Failed.']);
        exit;
    }
}

$action = $_REQUEST['action'] ?? '';
$input = json_decode(file_get_contents("php://input"), true) ?: $_POST;

if (!defined('ALLOW_GUEST_ACCESS') && !hasPermission('manage_users') && !hasPermission('manage_roles')) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Permission Denied.']);
    exit;
}

try {
    $currentUser = $_SESSION['user'];
    $actionBy = $currentUser['username'];

    switch ($action) {
        case 'read':
            $stmt = $pdo->query("SELECT id, username, fullname, role, line, team_group, emp_id, phone,
                                        is_active, is_auto_generated, created_at,
                                        profile_picture, pwd_changed_at, last_login,
                                        account_type, approval_status, expires_at, company_name,
                                        request_reason, approved_by, approved_at
                                 FROM " . USERS_TABLE . " 
                                 WHERE role != 'creator' AND (approval_status IS NULL OR approval_status != 'pending')
                                 ORDER BY is_active DESC, role ASC, id ASC");
            $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['success' => true, 'data' => $users]);
            break;

        case 'pending_approvals':
            $stmt = $pdo->query("SELECT id, username, fullname, role, line, team_group, emp_id, phone,
                                        account_type, approval_status, expires_at, company_name,
                                        request_reason, created_at
                                 FROM " . USERS_TABLE . " 
                                 WHERE approval_status = 'pending'
                                 ORDER BY created_at DESC, id DESC");
            $pendingUsers = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['success' => true, 'data' => $pendingUsers, 'count' => count($pendingUsers)]);
            break;

        case 'get_lines':
            $stmt = $pdo->query("SELECT DISTINCT line_name FROM (
                SELECT RTRIM(LTRIM(production_line)) AS line_name FROM dbo.LOCATIONS WITH (NOLOCK) WHERE production_line IS NOT NULL AND production_line <> '' AND is_active = 1
                UNION
                SELECT RTRIM(LTRIM(line)) AS line_name FROM dbo.LINE_SCHEDULES WITH (NOLOCK) WHERE line IS NOT NULL AND line <> '' AND is_active = 1
                UNION
                SELECT RTRIM(LTRIM(line)) AS line_name FROM dbo.PE_MACHINES WITH (NOLOCK) WHERE line IS NOT NULL AND line <> '' AND is_active = 1
                UNION
                SELECT RTRIM(LTRIM(line)) AS line_name FROM dbo.USERS WITH (NOLOCK) WHERE line IS NOT NULL AND line <> '' AND line NOT LIKE 'LINE %'
                UNION
                SELECT RTRIM(LTRIM(location_name)) AS line_name FROM dbo.LOCATIONS WITH (NOLOCK) WHERE is_active = 1 AND location_name IN ('Warehouse', 'Store', 'Store PE', 'Shipping', 'MT Shop')
            ) AS src
            WHERE line_name <> '' AND line_name IS NOT NULL
            ORDER BY line_name ASC");
            $lines = $stmt->fetchAll(PDO::FETCH_COLUMN);
            echo json_encode(['success' => true, 'data' => $lines]);
            break;

        case 'approve_user':
            $targetId = (int)($input['id'] ?? 0);
            if (!$targetId) throw new Exception("Missing target user ID.");

            $assignedRole = trim($input['role'] ?? 'operator');
            $assignedLine = trim($input['line'] ?? '');
            $expiresAt = !empty($input['expires_at']) ? $input['expires_at'] : null;
            $perms = isset($input['permissions']) && is_array($input['permissions']) ? $input['permissions'] : [];

            $userCheck = $pdo->prepare("SELECT username, approval_status FROM " . USERS_TABLE . " WHERE id = ?");
            $userCheck->execute([$targetId]);
            $userData = $userCheck->fetch(PDO::FETCH_ASSOC);
            if (!$userData) throw new Exception("User not found.");

            $updateStmt = $pdo->prepare("UPDATE " . USERS_TABLE . " SET 
                approval_status = 'approved',
                role = ?,
                line = ?,
                expires_at = ?,
                is_active = 1,
                approved_by = ?,
                approved_at = GETDATE()
                WHERE id = ?");
            $updateStmt->execute([
                $assignedRole,
                $assignedLine ?: null,
                $expiresAt,
                $actionBy,
                $targetId
            ]);

            $delStmt = $pdo->prepare("DELETE FROM dbo.SYS_USER_PERMISSIONS WHERE user_id = ?");
            $delStmt->execute([$targetId]);

            if (!empty($perms)) {
                $insPerm = $pdo->prepare("INSERT INTO dbo.SYS_USER_PERMISSIONS (user_id, perm_code, granted_by, granted_at) VALUES (?, ?, ?, GETDATE())");
                foreach ($perms as $p) {
                    $insPerm->execute([$targetId, $p, $actionBy]);
                }
            }

            writeLog($pdo, 'APPROVE_USER', 'USER_MANAGE', $userData['username'], null, [
                'role' => $assignedRole,
                'line' => $assignedLine,
                'expires_at' => $expiresAt,
                'permissions_count' => count($perms)
            ], "Approved user registration by $actionBy");

            echo json_encode(['success' => true, 'message' => "อนุมัติบัญชีผู้ใช้ '{$userData['username']}' สำเร็จ"]);
            break;

        case 'reject_user':
            $targetId = (int)($input['id'] ?? 0);
            if (!$targetId) throw new Exception("Missing target user ID.");
            $rejectReason = trim($input['reason'] ?? 'ไม่ผ่านการอนุมัติ');

            $userCheck = $pdo->prepare("SELECT username FROM " . USERS_TABLE . " WHERE id = ?");
            $userCheck->execute([$targetId]);
            $userData = $userCheck->fetch(PDO::FETCH_ASSOC);
            if (!$userData) throw new Exception("User not found.");

            $updateStmt = $pdo->prepare("UPDATE " . USERS_TABLE . " SET 
                approval_status = 'rejected',
                is_active = 0,
                approved_by = ?,
                approved_at = GETDATE(),
                request_reason = ?
                WHERE id = ?");
            $updateStmt->execute([$actionBy, $rejectReason, $targetId]);

            writeLog($pdo, 'REJECT_USER', 'USER_MANAGE', $userData['username'], null, ['reason' => $rejectReason], "Rejected user registration by $actionBy");

            echo json_encode(['success' => true, 'message' => "ปฏิเสธคำขอของ '{$userData['username']}' เรียบร้อยแล้ว"]);
            break;

        case 'extend_expiry':
            $targetId = (int)($input['id'] ?? 0);
            if (!$targetId) throw new Exception("Missing target user ID.");
            $newExpiresAt = $input['expires_at'] ?? null;
            $addDays = (int)($input['days'] ?? 0);

            if ($addDays > 0) {
                $updateStmt = $pdo->prepare("UPDATE " . USERS_TABLE . " SET 
                    expires_at = DATEADD(day, ?, ISNULL(expires_at, GETDATE()))
                    WHERE id = ?");
                $updateStmt->execute([$addDays, $targetId]);
            } else if ($newExpiresAt) {
                $updateStmt = $pdo->prepare("UPDATE " . USERS_TABLE . " SET expires_at = ? WHERE id = ?");
                $updateStmt->execute([$newExpiresAt, $targetId]);
            } else {
                throw new Exception("Invalid expiry parameters.");
            }

            writeLog($pdo, 'EXTEND_EXPIRY', 'USER_MANAGE', (string)$targetId, null, [
                'days' => $addDays,
                'new_expires_at' => $newExpiresAt
            ], "Extended user expiry by $actionBy");

            echo json_encode(['success' => true, 'message' => 'ปรับปรุงวันหมดอายุเรียบร้อยแล้ว']);
            break;

        case 'sync_manpower':
            $stmtSync = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_SyncExistingUsersFromManpower @ActionBy=?");
            $stmtSync->execute([$actionBy]);
            $syncResult = $stmtSync->fetch(PDO::FETCH_ASSOC);
            $updatedCount = $syncResult['updated_count'] ?? 0;
            $stmtNew = $pdo->query("
                SELECT E.emp_id, E.name_th, E.line, TS.hc_group 
                FROM " . MANPOWER_EMPLOYEES_TABLE . " E
                LEFT JOIN dbo.MANPOWER_TEAM_SETTINGS TS ON E.department_api = TS.department_api
                WHERE E.is_active = 1 
                  AND ISNULL(TS.hc_group, '') != 'EXCLUDE'
                  AND E.emp_id NOT IN (SELECT emp_id FROM " . USERS_TABLE . " WHERE emp_id IS NOT NULL)
                  AND E.emp_id NOT IN (SELECT username FROM " . USERS_TABLE . " WHERE username IS NOT NULL)
            ");
            $newEmployees = $stmtNew->fetchAll(PDO::FETCH_ASSOC);

            $addedCount = 0;
            $stmtAddUser = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_ManageUser @Action='ADD', @Username=?, @PasswordHash=?, @Role='operator', @Line=?, @EmpId=?, @Fullname=?, @TeamGroup=?, @IsAutoGenerated=1, @ActionBy=?");

            foreach ($newEmployees as $emp) {
                $empId = trim($emp['emp_id']);
                if(strlen($empId) < 4) continue; 

                $username = $empId;
                $password = substr($empId, -4); 
                $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
                $teamGroup = $emp['hc_group'] ?? null;
                $line = $emp['line'] ?? 'UNASSIGNED';
                $fullname = $emp['name_th'] ?? $username;

                try {
                    $stmtAddUser->execute([$username, $hashedPassword, $line, $empId, $fullname, $teamGroup, $actionBy]);
                    $addedCount++;
                } catch (Exception $e) {
                    error_log("Failed to auto-sync user $empId: " . $e->getMessage());
                }
            }

            writeLog($pdo, 'SYNC_MANPOWER', 'USER_MANAGE', 'SYSTEM', null, ['added' => $addedCount, 'updated' => $updatedCount], "Manual manpower sync by $actionBy");

            echo json_encode([
                'success' => true, 
                'message' => "Sync Complete. Updated: {$updatedCount}, Added: {$addedCount} new users."
            ]);
            break;

        case 'get_emp_info':
            $empId = trim($_GET['emp_id'] ?? '');
            if (!$empId) throw new Exception("Employee ID is required");
            
            $stmt = $pdo->prepare("
                SELECT name_th, line, department_api 
                FROM " . MANPOWER_EMPLOYEES_TABLE . " 
                WHERE emp_id = ?
            ");
            $stmt->execute([$empId]);
            $emp = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if ($emp) {
                $teamGroup = '';
                $dept = $emp['department_api'] ?? '';
                if (strpos($dept, '-') !== false) {
                    $parts = explode('-', $dept);
                    $afterDash = trim($parts[1] ?? '');
                    $subParts = explode(' ', $afterDash);
                    if (!empty($subParts[0]) && strtoupper($subParts[0]) !== 'UNASSIGNED') {
                        $teamGroup = strtoupper($subParts[0]);
                    }
                }

                echo json_encode(['success' => true, 'data' => [
                    'name_th' => $emp['name_th'],
                    'line' => $emp['line'],
                    'team_group' => $teamGroup
                ]]);
            } else {
                echo json_encode(['success' => false, 'message' => 'Not found']);
            }
            break;

        case 'create':
        case 'update':
            $targetId = (int)($input['id'] ?? 0);
            $username = trim($input['username'] ?? '');
            $role = trim($input['role'] ?? '');
            $line = !empty(trim($input['line'] ?? '')) ? strtoupper(trim($input['line'])) : null;
            $emp_id = !empty(trim($input['emp_id'] ?? '')) ? trim($input['emp_id']) : null;
            $fullname = !empty(trim($input['fullname'] ?? '')) ? trim($input['fullname']) : null;
            $team_group = !empty(trim($input['team_group'] ?? '')) ? strtoupper(trim($input['team_group'])) : null;
            $password = trim($input['password'] ?? '');

            if (empty($role)) throw new Exception("Role is required.");
            if ($role === 'creator') throw new Exception("Cannot manage 'creator' role via UI.");
            if ($role === 'admin' && !hasRole('creator')) throw new Exception("Only creators can manage admin users.");

            if ($action === 'create') {
                if (empty($username) || empty($password)) throw new Exception("Username and password are required.");
                $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
                $stmt = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_ManageUser @Action='ADD', @Username=?, @PasswordHash=?, @Role=?, @Line=?, @EmpId=?, @Fullname=?, @TeamGroup=?, @ActionBy=?");
                $stmt->execute([$username, $hashedPassword, $role, $line, $emp_id, $fullname, $team_group, $actionBy]);
                
                // Fetch the new user's ID
                $newIdStmt = $pdo->prepare("SELECT id FROM " . USERS_TABLE . " WHERE username = ?");
                $newIdStmt->execute([$username]);
                $targetId = $newIdStmt->fetchColumn();

                if (isset($input['permissions']) && is_array($input['permissions']) && $targetId) {
                    $insertPerm = $pdo->prepare("INSERT INTO dbo.SYS_USER_PERMISSIONS (user_id, perm_code, granted_by) VALUES (?, ?, ?)");
                    foreach ($input['permissions'] as $perm) {
                        $insertPerm->execute([$targetId, $perm, $actionBy]);
                    }
                }

                if ($targetId && array_key_exists('expires_at', $input)) {
                    $expVal = !empty($input['expires_at']) ? $input['expires_at'] : null;
                    $pdo->prepare("UPDATE " . USERS_TABLE . " SET expires_at = ? WHERE id = ?")->execute([$expVal, $targetId]);
                }

                if ($targetId && !empty($input['account_type'])) {
                    $accType = trim((string)$input['account_type']);
                    $pdo->prepare("UPDATE " . USERS_TABLE . " SET account_type = ? WHERE id = ?")->execute([$accType, $targetId]);
                }

                writeLog($pdo, 'CREATE_USER', 'USER_MANAGE', $username, null, [
                    'id' => $targetId,
                    'username' => $username,
                    'role' => $role,
                    'line' => $line,
                    'emp_id' => $emp_id,
                    'fullname' => $fullname,
                    'team_group' => $team_group,
                    'permissions' => $input['permissions'] ?? []
                ], "Created new user '$username' (Role: $role) by $actionBy");

                echo json_encode(['success' => true, 'message' => 'User created successfully.']);
            } else {
                if (!$targetId) throw new Exception("Target user ID is required.");
                
                // Snapshot old user state before mutation
                $oldUserStmt = $pdo->prepare("SELECT id, username, role, line, emp_id, fullname, team_group, is_active, expires_at, account_type FROM " . USERS_TABLE . " WHERE id = ?");
                $oldUserStmt->execute([$targetId]);
                $oldUserData = $oldUserStmt->fetch(PDO::FETCH_ASSOC) ?: [];

                $oldPermStmt = $pdo->prepare("SELECT perm_code FROM dbo.SYS_USER_PERMISSIONS WHERE user_id = ?");
                $oldPermStmt->execute([$targetId]);
                $oldUserData['permissions'] = $oldPermStmt->fetchAll(PDO::FETCH_COLUMN) ?: [];

                $stmtUpdate = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_ManageUser @Action='EDIT', @UserId=?, @Role=?, @Line=?, @EmpId=?, @Fullname=?, @TeamGroup=?, @ActionBy=?");
                $stmtUpdate->execute([$targetId, $role, $line, $emp_id, $fullname, $team_group, $actionBy]);

                $pwdChanged = false;
                if (!empty($password)) {
                    $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
                    $stmtPwd = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_ManageUser @Action='RESET_PWD', @UserId=?, @PasswordHash=?, @ActionBy=?");
                    $stmtPwd->execute([$targetId, $hashedPassword, $actionBy]);
                    $pwdChanged = true;
                }

                if (isset($input['permissions']) && is_array($input['permissions'])) {
                    // Delete old permissions
                    $delStmt = $pdo->prepare("DELETE FROM dbo.SYS_USER_PERMISSIONS WHERE user_id = ?");
                    $delStmt->execute([$targetId]);
                    
                    // Insert new permissions
                    $insertPerm = $pdo->prepare("INSERT INTO dbo.SYS_USER_PERMISSIONS (user_id, perm_code, granted_by) VALUES (?, ?, ?)");
                    foreach ($input['permissions'] as $perm) {
                        $insertPerm->execute([$targetId, $perm, $actionBy]);
                    }
                }

                if (array_key_exists('expires_at', $input)) {
                    $expVal = !empty($input['expires_at']) ? $input['expires_at'] : null;
                    $updExp = $pdo->prepare("UPDATE " . USERS_TABLE . " SET expires_at = ? WHERE id = ?");
                    $updExp->execute([$expVal, $targetId]);
                }

                if (!empty($input['account_type'])) {
                    $accType = trim($input['account_type']);
                    $updAcc = $pdo->prepare("UPDATE " . USERS_TABLE . " SET account_type = ? WHERE id = ?");
                    $updAcc->execute([$accType, $targetId]);
                }

                $newUserData = [
                    'role' => $role,
                    'line' => $line,
                    'emp_id' => $emp_id,
                    'fullname' => $fullname,
                    'team_group' => $team_group,
                    'expires_at' => array_key_exists('expires_at', $input) ? $input['expires_at'] : ($oldUserData['expires_at'] ?? null),
                    'account_type' => !empty($input['account_type']) ? $input['account_type'] : ($oldUserData['account_type'] ?? null),
                    'permissions' => $input['permissions'] ?? ($oldUserData['permissions'] ?? []),
                    'password_changed' => $pwdChanged
                ];

                writeLog($pdo, 'UPDATE_USER', 'USER_MANAGE', $oldUserData['username'] ?? (string)$targetId, $oldUserData, $newUserData, "Updated user '{$oldUserData['username']}' by $actionBy");

                echo json_encode(['success' => true, 'message' => 'User updated successfully.']);
            }
            break;

        case 'reset_password_default':
            $targetId = (int)($input['id'] ?? $_GET['id'] ?? 0);
            if (!$targetId) throw new Exception("Missing user ID.");
            
            // Security Check
            $stmtRoleCheck = $pdo->prepare("SELECT username, role FROM " . USERS_TABLE . " WHERE id = ?");
            $stmtRoleCheck->execute([$targetId]);
            $targetUserRow = $stmtRoleCheck->fetch(PDO::FETCH_ASSOC);
            if (!$targetUserRow) throw new Exception("User not found.");

            $targetRole = $targetUserRow['role'] ?? '';
            $targetUsername = $targetUserRow['username'] ?? (string)$targetId;
            
            if ($targetRole === 'creator') throw new Exception("Cannot manage 'creator' role via UI.");
            if ($targetRole === 'admin' && !hasRole('creator')) throw new Exception("Only creators can manage admin users.");
            
            // Default password is 123456
            $hashedPassword = password_hash('123456', PASSWORD_DEFAULT);
            $stmtPwd = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_ManageUser @Action='RESET_PWD', @UserId=?, @PasswordHash=?, @ActionBy=?");
            $stmtPwd->execute([$targetId, $hashedPassword, $actionBy]);

            writeLog($pdo, 'RESET_PASSWORD', 'USER_MANAGE', $targetUsername, null, ['default_pwd' => '123456'], "Reset password to default (123456) for user '$targetUsername' by $actionBy");
            
            echo json_encode(['success' => true, 'message' => 'Password reset to 123456 successfully.']);
            break;

        case 'toggle_status':
            $targetId = (int)($input['id'] ?? $_GET['id'] ?? 0);
            if (!$targetId) throw new Exception("Missing user ID.");
            if ($targetId === (int)$currentUser['id']) throw new Exception("You cannot disable your own account.");
            
            // Security Check
            $stmtRoleCheck = $pdo->prepare("SELECT username, role, is_active FROM " . USERS_TABLE . " WHERE id = ?");
            $stmtRoleCheck->execute([$targetId]);
            $targetUserRow = $stmtRoleCheck->fetch(PDO::FETCH_ASSOC);
            if (!$targetUserRow) throw new Exception("User not found.");

            $targetRole = $targetUserRow['role'] ?? '';
            $targetUsername = $targetUserRow['username'] ?? (string)$targetId;
            $oldActive = (int)($targetUserRow['is_active'] ?? 0);
            $newActive = $oldActive === 1 ? 0 : 1;
            
            if ($targetRole === 'creator') throw new Exception("Cannot manage 'creator' role via UI.");
            if ($targetRole === 'admin' && !hasRole('creator')) throw new Exception("Only creators can manage admin users.");
            
            $stmtToggle = $pdo->prepare("EXEC " . DB_DATABASE . ".dbo.sp_ManageUser @Action='TOGGLE_STATUS', @UserId=?, @ActionBy=?");
            $stmtToggle->execute([$targetId, $actionBy]);

            writeLog(
                $pdo,
                'TOGGLE_STATUS',
                'USER_MANAGE',
                $targetUsername,
                ['is_active' => $oldActive],
                ['is_active' => $newActive],
                ($newActive ? "Activated" : "Deactivated") . " user '$targetUsername' by $actionBy"
            );

            echo json_encode(['success' => true, 'message' => 'User status updated.']);
            break;
            
        case 'get_permissions':
            $targetId = (int)($_GET['id'] ?? 0);
            $roleCode = $_GET['role'] ?? '';
            
            // All available permissions
            $allPerms = $pdo->query("SELECT perm_code, description, module_name FROM dbo.SYS_PERMISSIONS")->fetchAll(PDO::FETCH_ASSOC);
            
            // Permissions from the role
            $rolePerms = [];
            if ($roleCode) {
                $stmtRole = $pdo->prepare("SELECT perm_code FROM dbo.SYS_ROLE_PERMISSIONS WHERE role_code = ?");
                $stmtRole->execute([$roleCode]);
                $rolePerms = $stmtRole->fetchAll(PDO::FETCH_COLUMN);
            }
            
            // Individual user permissions
            $userPerms = [];
            if ($targetId) {
                $stmtUser = $pdo->prepare("SELECT perm_code FROM dbo.SYS_USER_PERMISSIONS WHERE user_id = ?");
                $stmtUser->execute([$targetId]);
                $userPerms = $stmtUser->fetchAll(PDO::FETCH_COLUMN);
            }
            
            $resultData = [
                'all' => $allPerms, 
                'role_perms' => $rolePerms, 
                'user_perms' => $userPerms
            ];
            
            echo json_encode([
                'success' => true, 
                'data' => $resultData,
                'all' => $allPerms, 
                'role_perms' => $rolePerms, 
                'user_perms' => $userPerms
            ]);
            break;
            
        case 'add_permission':
            $permCode = trim($input['perm_code'] ?? '');
            $desc = trim($input['description'] ?? '');
            $module = trim($input['module_name'] ?? 'General');
            
            if (empty($permCode)) throw new Exception("Permission code is required.");
            if (!preg_match('/^[a-z0-9_]+$/', $permCode)) throw new Exception("Permission code can only contain lowercase letters, numbers, and underscores.");
            
            // Check if exists
            $check = $pdo->prepare("SELECT COUNT(*) FROM dbo.SYS_PERMISSIONS WHERE perm_code = ?");
            $check->execute([$permCode]);
            if ($check->fetchColumn() > 0) throw new Exception("Permission code already exists.");
            
            $stmt = $pdo->prepare("INSERT INTO dbo.SYS_PERMISSIONS (perm_code, description, module_name) VALUES (?, ?, ?)");
            $stmt->execute([$permCode, $desc, $module]);
            echo json_encode(['success' => true, 'message' => 'Permission added successfully.']);
            break;
            
        case 'delete_permission':
            $permCode = trim($input['perm_code'] ?? '');
            if (empty($permCode)) throw new Exception("Permission code is required.");
            
            $stmt = $pdo->prepare("DELETE FROM dbo.SYS_PERMISSIONS WHERE perm_code = ?");
            $stmt->execute([$permCode]);
            echo json_encode(['success' => true, 'message' => 'Permission deleted successfully.']);
            break;
            
        case 'logs':
            $page = max(1, intval($_GET['page'] ?? 1));
            $limit = max(1, intval($_GET['limit'] ?? 50));
            $startRow = ($page - 1) * $limit;
            
            $conditions = []; $params = [];
            if (!empty($_GET['startDate'])) { $conditions[] = "CAST(s.created_at AS DATE) >= ?"; $params[] = $_GET['startDate']; }
            if (!empty($_GET['endDate'])) { $conditions[] = "CAST(s.created_at AS DATE) <= ?"; $params[] = $_GET['endDate']; }
            if (!empty($_GET['user'])) { 
                $conditions[] = "(s.username LIKE ? OR u.fullname LIKE ?)"; 
                $userKw = '%' . $_GET['user'] . '%';
                $params[] = $userKw;
                $params[] = $userKw;
            }
            if (!empty($_GET['action_type'])) { $conditions[] = "s.action LIKE ?"; $params[] = '%' . $_GET['action_type'] . '%'; }
            if (!empty($_GET['module'])) { $conditions[] = "s.module LIKE ?"; $params[] = '%' . $_GET['module'] . '%'; }
            if (!empty($_GET['search'])) { 
                $conditions[] = "(s.remark LIKE ? OR s.old_value LIKE ? OR s.new_value LIKE ? OR s.ref_id LIKE ? OR s.ip_address LIKE ?)"; 
                $searchKw = '%' . $_GET['search'] . '%';
                array_push($params, $searchKw, $searchKw, $searchKw, $searchKw, $searchKw); 
            }
            
            $whereClause = $conditions ? "WHERE " . implode(" AND ", $conditions) : "";

            $totalStmt = $pdo->prepare("
                SELECT COUNT(*) AS total 
                FROM dbo.SYSTEM_LOGS s WITH (NOLOCK)
                LEFT JOIN " . USERS_TABLE . " u WITH (NOLOCK) ON s.username = u.username
                $whereClause
            ");
            $totalStmt->execute($params);
            $total = (int)$totalStmt->fetch()['total'];
            
            $dataSql = "
                SELECT * FROM ( 
                    SELECT 
                        s.id, s.user_id, s.username, s.role, s.action, s.module, s.ref_id, 
                        s.old_value, s.new_value, s.remark, s.ip_address, 
                        s.created_at,
                        u.fullname,
                        ROW_NUMBER() OVER (ORDER BY s.created_at DESC, s.id DESC) AS RowNum 
                    FROM dbo.SYSTEM_LOGS s WITH (NOLOCK)
                    LEFT JOIN " . USERS_TABLE . " u WITH (NOLOCK) ON s.username = u.username
                    $whereClause 
                ) AS NumberedRows 
                WHERE RowNum > ? AND RowNum <= ?";
            
            $paginationParams = array_merge($params, [$startRow, $startRow + $limit]);
            $dataStmt = $pdo->prepare($dataSql);
            $dataStmt->execute($paginationParams);
            $logs = $dataStmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($logs as &$log) {
                if ($log['created_at']) {
                    $log['created_at'] = (new DateTime($log['created_at']))->format('Y-m-d H:i:s');
                }
            }
            
            echo json_encode(['success' => true, 'data' => $logs, 'total' => $total, 'page' => $page, 'limit' => $limit]);
            break;

        case 'get_permission_matrix':
            $roles = $pdo->query("SELECT role_code, role_name, role_level FROM dbo.SYS_ROLES ORDER BY role_level ASC")->fetchAll(PDO::FETCH_ASSOC);
            $perms = $pdo->query("SELECT perm_code, module_name, description FROM dbo.SYS_PERMISSIONS ORDER BY module_name ASC, perm_code ASC")->fetchAll(PDO::FETCH_ASSOC);
            $mappings = $pdo->query("SELECT role_code, perm_code FROM dbo.SYS_ROLE_PERMISSIONS")->fetchAll(PDO::FETCH_ASSOC);
            $mapDict = [];
            foreach ($mappings as $m) {
                $mapDict[$m['role_code']][] = $m['perm_code'];
            }
            
            echo json_encode(['success' => true, 'data' => ['roles' => $roles, 'permissions' => $perms, 'mappings' => $mapDict]]);
            break;

        case 'toggle_permission':
            if (!hasPermission('manage_roles')) throw new Exception("Permission denied. You cannot modify roles.");
            
            $roleCode = $input['role_code'] ?? '';
            $permCode = $input['perm_code'] ?? '';
            $isGranted = filter_var($input['is_granted'] ?? false, FILTER_VALIDATE_BOOLEAN);
            
            if (!$roleCode || !$permCode) throw new Exception("Invalid parameters.");
            if ($roleCode === 'creator') throw new Exception("System Owner permissions cannot be modified.");
            if ($isGranted) {
                $stmt = $pdo->prepare("
                    IF NOT EXISTS (SELECT 1 FROM dbo.SYS_ROLE_PERMISSIONS WHERE role_code=? AND perm_code=?) 
                    INSERT INTO dbo.SYS_ROLE_PERMISSIONS (role_code, perm_code) VALUES (?, ?)
                ");
                $stmt->execute([$roleCode, $permCode, $roleCode, $permCode]);
            } else {
                $stmt = $pdo->prepare("DELETE FROM dbo.SYS_ROLE_PERMISSIONS WHERE role_code=? AND perm_code=?");
                $stmt->execute([$roleCode, $permCode]);
            }
            
            $actionWord = $isGranted ? 'GRANTED' : 'REVOKED';
            writeLog($pdo, 'UPDATE_ROLE', 'USER_MANAGE', $roleCode, null, ["permission" => $permCode, "action" => $actionWord], "Permission $actionWord");

            echo json_encode(['success' => true, 'message' => "Permission $actionWord successfully."]);
            break;

        default:
            throw new Exception("Invalid action specified.");
    }
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
?>