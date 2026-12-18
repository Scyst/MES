<?php
/**
  * Central API Endpoint for Document Center
  * Handles all actions except file viewing.
  * Last Updated: Replaced hardcoded table names with config variables.
  */

header('Content-Type: application/json');
error_reporting(0);
ini_set('display_errors', 0);

require_once __DIR__ . '/../../../config/config.php';
require_once __DIR__ . '/../../../auth/check_auth.php';
require_once __DIR__ . '/../../db.php';

// Determine the action from the request
$action = $_REQUEST['action'] ?? '';
if (empty($action)) {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = $input['action'] ?? '';
}

// Centralized CSRF check for all write actions.
$writeActions = ['upload', 'update', 'delete', 'revise', 'create_folder', 'rename'];
if (in_array($action, $writeActions)) {
    $csrfTokenHeader = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $csrfTokenHeader)) {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'CSRF token mismatch or missing. Please refresh the page.']);
        exit;
    }
}

try {
    // ดึงชื่อตารางจาก config มาใส่ในตัวแปรเพื่อง่ายต่อการใช้งาน
    $documentsTable = DOCUMENTS_TABLE;
    $usersTable = USERS_TABLE;
    $manpowerEmployeesTable = defined('MANPOWER_EMPLOYEES_TABLE') ? MANPOWER_EMPLOYEES_TABLE : 'MANPOWER_EMPLOYEES';

    switch ($action) {
        //==================================
        //  GET DOCUMENTS & FOLDERS
        //==================================
        case 'get_documents':
            if (!hasRole(['admin', 'creator', 'supervisor', 'operator', 'qc'])) {
                http_response_code(403);
                echo json_encode(['success' => false, 'error' => 'Permission denied']);
                exit;
            }

            $page = isset($_GET['page']) ? (int)$_GET['page'] : 1;
            $limit = 30;
            $offset = ($page - 1) * $limit;
            $searchTerm = isset($_GET['search']) ? $_GET['search'] : '';
            $folderPath = isset($_GET['folderPath']) ? trim($_GET['folderPath']) : '';

            // 1. Get explicit folders (only if not searching, or if search term matches)
            $explicitFolders = [];
            if (empty($searchTerm)) {
                $sqlFolders = "SELECT d.id, d.file_name, d.category, CONVERT(VARCHAR, d.created_at, 126) AS created_at, 
                                      COALESCE(NULLIF(LTRIM(RTRIM(u.fullname)), ''), NULLIF(LTRIM(RTRIM(m.name_th)), ''), u.username) AS uploaded_by,
                                      u.username AS uploader_username,
                                      u.profile_picture AS uploader_avatar
                               FROM dbo.{$documentsTable} d 
                               LEFT JOIN dbo.{$usersTable} u ON d.uploaded_by_user_id = u.id 
                               LEFT JOIN dbo.{$manpowerEmployeesTable} m ON u.emp_id = m.emp_id
                               WHERE d.file_type = 'folder' AND d.category = ?";
                $stmtFolders = $pdo->prepare($sqlFolders);
                $stmtFolders->execute([$folderPath]);
                $explicitFolders = $stmtFolders->fetchAll(PDO::FETCH_ASSOC);
            }

            // 2. Get implicit folders from document categories (only if not searching)
            $implicitFolders = [];
            if (empty($searchTerm)) {
                $likeSearch = $folderPath === '' ? '%' : $folderPath . '/%';
                $sqlCategories = "SELECT DISTINCT category FROM dbo.{$documentsTable} WHERE category LIKE ? AND (file_type != 'folder' OR file_type IS NULL)";
                $stmtCat = $pdo->prepare($sqlCategories);
                $stmtCat->execute([$likeSearch]);
                $categories = $stmtCat->fetchAll(PDO::FETCH_COLUMN, 0);

                foreach ($categories as $cat) {
                    if ($cat === $folderPath) continue;
                    $remainingPath = $folderPath === '' ? $cat : substr($cat, strlen($folderPath) + 1);
                    $parts = explode('/', $remainingPath);
                    $directChild = $parts[0];
                    if (!empty($directChild)) {
                        $implicitFolders[$directChild] = true;
                    }
                }
            }

            $foldersToReturn = [];
            $existingExplicitFolderNames = [];
            foreach ($explicitFolders as $f) {
                $f['is_folder'] = true;
                $foldersToReturn[] = $f;
                $existingExplicitFolderNames[$f['file_name']] = true;
            }
            
            foreach ($implicitFolders as $folderName => $val) {
                if (!isset($existingExplicitFolderNames[$folderName])) {
                    $foldersToReturn[] = [
                        'id' => null,
                        'file_name' => $folderName,
                        'category' => $folderPath,
                        'created_at' => null,
                        'uploaded_by' => 'System',
                        'uploader_username' => 'System',
                        'uploader_avatar' => null,
                        'is_folder' => true
                    ];
                }
            }
            
            usort($foldersToReturn, function($a, $b) {
                return strcasecmp($a['file_name'], $b['file_name']);
            });

            // 3. Get Documents
            $whereClauses = ["(d.file_type != 'folder' OR d.file_type IS NULL)"];
            $params = [];

            if (!empty($searchTerm)) {
                // If searching, ignore folderPath and search globally
                $whereClauses[] = "(d.file_name LIKE ? OR d.file_description LIKE ? OR u.username LIKE ? OR u.fullname LIKE ? OR m.name_th LIKE ?)";
                $searchValue = "%{$searchTerm}%";
                array_push($params, $searchValue, $searchValue, $searchValue, $searchValue, $searchValue);
            } else {
                $whereClauses[] = "d.category = ?";
                $params[] = $folderPath;
            }

            if (!hasRole(['admin', 'creator', 'qc'])) {
                $whereClauses[] = "d.file_name LIKE '%.pdf'";
            }

            $whereClauses[] = "(d.status = 'ACTIVE' OR d.status IS NULL)";

            $finalWhereClause = 'WHERE ' . implode(' AND ', $whereClauses);
            
            $sqlDocs = "
                SELECT d.id, d.file_name, d.file_description, d.category, d.file_size,
                      CONVERT(VARCHAR, d.created_at, 126) AS created_at, 
                      COALESCE(NULLIF(LTRIM(RTRIM(u.fullname)), ''), NULLIF(LTRIM(RTRIM(m.name_th)), ''), u.username) AS uploaded_by,
                      u.username AS uploader_username,
                      u.profile_picture AS uploader_avatar
                FROM dbo.{$documentsTable} d
                LEFT JOIN dbo.{$usersTable} u ON d.uploaded_by_user_id = u.id
                LEFT JOIN dbo.{$manpowerEmployeesTable} m ON u.emp_id = m.emp_id
                {$finalWhereClause}
                ORDER BY d.created_at DESC
                OFFSET ? ROWS FETCH NEXT ? ROWS ONLY
            ";
            
            $stmtDocs = $pdo->prepare($sqlDocs);
            $paramIndex = 1;
            foreach ($params as $param) {
                $stmtDocs->bindValue($paramIndex++, $param);
            }
            $stmtDocs->bindValue($paramIndex++, $offset, PDO::PARAM_INT);
            $stmtDocs->bindValue($paramIndex++, $limit, PDO::PARAM_INT);
            $stmtDocs->execute();
            $documentsToReturn = $stmtDocs->fetchAll(PDO::FETCH_ASSOC);

            foreach ($documentsToReturn as &$doc) {
                $doc['is_folder'] = false;
                $doc['linked_3d_id'] = null;
                $doc['linked_3d_name'] = null;
                
                $ext = strtolower(pathinfo($doc['file_name'], PATHINFO_EXTENSION));
                if ($ext === 'pdf') {
                    $baseName = pathinfo($doc['file_name'], PATHINFO_FILENAME);
                    
                    $sql3D = "SELECT TOP 1 id, file_name FROM dbo.{$documentsTable} 
                              WHERE category = ? 
                              AND LOWER(file_name) IN (?, ?, ?, ?, ?, ?, ?, ?)";
                    $stmt3D = $pdo->prepare($sql3D);
                    $stmt3D->execute([
                        $doc['category'],
                        strtolower($baseName . '.step'),
                        strtolower($baseName . '.stp'),
                        strtolower($baseName . '.igs'),
                        strtolower($baseName . '.iges'),
                        strtolower($baseName . '.stl'),
                        strtolower($baseName . '.obj'),
                        strtolower($baseName . '.gltf'),
                        strtolower($baseName . '.glb')
                    ]);
                    $linked3D = $stmt3D->fetch(PDO::FETCH_ASSOC);
                    
                    if ($linked3D) {
                        $doc['linked_3d_id'] = $linked3D['id'];
                        $doc['linked_3d_name'] = $linked3D['file_name'];
                    }
                }
            }

            // Combine: Folders first, then documents
            $data = array_merge($foldersToReturn, $documentsToReturn);

            $countSql = "SELECT COUNT(*) FROM dbo.{$documentsTable} d 
                         LEFT JOIN dbo.{$usersTable} u ON d.uploaded_by_user_id = u.id 
                         LEFT JOIN dbo.{$manpowerEmployeesTable} m ON u.emp_id = m.emp_id 
                         {$finalWhereClause}";
            $countStmt = $pdo->prepare($countSql);
            $countStmt->execute($params);
            $totalRecords = $countStmt->fetchColumn();

            echo json_encode([
                'success' => true,
                'data' => $data,
                'pagination' => [ 'currentPage' => $page, 'totalPages' => ceil($totalRecords / $limit), 'totalRecords' => (int)$totalRecords ]
            ]);
            break;

        //==================================
        //  CREATE FOLDER
        //==================================
        case 'create_folder':
            if (!hasRole(['admin', 'creator', 'qc'])) {
                throw new Exception('Permission denied.', 403);
            }
            $inputData = json_decode(file_get_contents('php://input'), true);
            $folderName = trim($inputData['folder_name'] ?? '');
            $parentPath = trim($inputData['parent_path'] ?? '');
            
            if (empty($folderName)) {
                throw new Exception('Folder name is required.', 400);
            }
            
            try {
                $sql = "INSERT INTO dbo.{$documentsTable} (file_name, file_type, category, uploaded_by_user_id, file_path, file_size) VALUES (?, 'folder', ?, ?, '', 0)";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([$folderName, $parentPath, $_SESSION['user']['id']]);
                
                echo json_encode(['success' => true, 'message' => 'Folder created successfully.']);
            } catch (PDOException $e) {
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => 'Database error: ' . $e->getMessage()]);
            }
            break;

        //==================================
        //  UPLOAD DOCUMENT
        //==================================
        case 'upload':
            if (!hasRole(['admin', 'creator', 'qc'])) {
                http_response_code(403);
                echo json_encode(['error' => 'Permission Denied. You do not have rights to upload documents.']);
                exit;
            }
            if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
                http_response_code(405);
                echo json_encode(['error' => 'Method Not Allowed']);
                exit;
            }
            if (!isset($_FILES['doc_file']) || $_FILES['doc_file']['error'] !== UPLOAD_ERR_OK) {
                http_response_code(400);
                $uploadErr = $_FILES['doc_file']['error'] ?? 'missing';
                $errMsg = 'No file uploaded or an upload error occurred.';
                if ($uploadErr === UPLOAD_ERR_INI_SIZE || $uploadErr === UPLOAD_ERR_FORM_SIZE) {
                    $errMsg = 'File is too large and exceeds the server upload limit (php.ini upload_max_filesize).';
                }
                echo json_encode(['success' => false, 'error' => $errMsg]);
                exit;
            }
            $file = $_FILES['doc_file'];
            $maxFileSize = 50 * 1024 * 1024;
            $originalFileName = basename($file['name']);
            $fileExtension = strtolower(pathinfo($originalFileName, PATHINFO_EXTENSION));
            $allowedExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg', 'gif', 'zip', 'rar', '7z', 'txt', 'step', 'stp', 'igs', 'iges', 'stl', 'obj', 'gltf', 'glb'];

            if ($file['size'] > $maxFileSize) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'File is too large. Maximum size is 50MB.']);
                exit;
            }
            if (!in_array($fileExtension, $allowedExtensions)) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Invalid file type. Please check supported formats.']);
                exit;
            }
            try {
                $uploadDir = __DIR__ . '/../../../uploads/documentCenter/';
                $safeFileName = preg_replace("/[^A-Za-z0-9\\._-]/", '', pathinfo($originalFileName, PATHINFO_FILENAME));
                $newFileName = $safeFileName . '_' . uniqid() . '.' . $fileExtension;
                $destination = $uploadDir . $newFileName;

                if (move_uploaded_file($file['tmp_name'], $destination)) {
                    $sql = "INSERT INTO dbo.{$documentsTable} (file_name, file_description, file_path, file_type, file_size, category, uploaded_by_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)";
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute([ $originalFileName, $_POST['file_description'] ?? null, $newFileName, $file['type'], $file['size'], $_POST['category'] ?? null, $_SESSION['user']['id'] ]);
                    echo json_encode(['success' => true, 'message' => 'File uploaded successfully.']);
                } else {
                    http_response_code(500);
                    echo json_encode(['success' => false, 'error' => 'Failed to move uploaded file. Check folder permissions.']);
                }
            } catch (PDOException $e) {
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => 'Database error: ' . $e->getMessage()]);
            }
            exit;

        //==================================
        //  REVISE DOCUMENT
        //==================================
        case 'revise':
            if (!hasRole(['admin', 'creator', 'qc'])) {
                http_response_code(403);
                echo json_encode(['error' => 'Permission Denied. You do not have rights to revise documents.']);
                exit;
            }
            if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
                http_response_code(405);
                echo json_encode(['error' => 'Method Not Allowed']);
                exit;
            }
            $documentId = $_POST['document_id'] ?? null;
            if (!$documentId) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Document ID is required.']);
                exit;
            }
            if (!isset($_FILES['doc_file']) || $_FILES['doc_file']['error'] !== UPLOAD_ERR_OK) {
                http_response_code(400);
                $uploadErr = $_FILES['doc_file']['error'] ?? 'missing';
                $errMsg = 'No file uploaded or an upload error occurred.';
                if ($uploadErr === UPLOAD_ERR_INI_SIZE || $uploadErr === UPLOAD_ERR_FORM_SIZE) {
                    $errMsg = 'File is too large and exceeds the server upload limit (php.ini upload_max_filesize).';
                }
                echo json_encode(['success' => false, 'error' => $errMsg]);
                exit;
            }
            $file = $_FILES['doc_file'];
            $maxFileSize = 50 * 1024 * 1024;
            $originalFileName = basename($file['name']);
            $fileExtension = strtolower(pathinfo($originalFileName, PATHINFO_EXTENSION));
            $allowedExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg', 'gif', 'zip', 'rar', '7z', 'txt', 'step', 'stp', 'igs', 'iges', 'stl', 'obj', 'gltf', 'glb'];

            if ($file['size'] > $maxFileSize) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'File is too large. Maximum size is 50MB.']);
                exit;
            }
            if (!in_array($fileExtension, $allowedExtensions)) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'Invalid file type. Please check supported formats.']);
                exit;
            }
            try {
                $stmtOld = $pdo->prepare("SELECT id, file_description, category, doc_group_id, COALESCE(revision_no, 'Rev.00') AS revision_no FROM dbo.{$documentsTable} WHERE id = ?");
                $stmtOld->execute([$documentId]);
                $oldDoc = $stmtOld->fetch(PDO::FETCH_ASSOC);
                if (!$oldDoc) {
                    http_response_code(404);
                    echo json_encode(['success' => false, 'error' => 'Document not found.']);
                    exit;
                }

                $uploadDir = __DIR__ . '/../../../uploads/documentCenter/';
                $safeFileName = preg_replace("/[^A-Za-z0-9\\._-]/", '', pathinfo($originalFileName, PATHINFO_FILENAME));
                $newFileName = $safeFileName . '_rev_' . uniqid() . '.' . $fileExtension;
                $destination = $uploadDir . $newFileName;

                if (move_uploaded_file($file['tmp_name'], $destination)) {
                    $pdo->beginTransaction();

                    $groupId = !empty($oldDoc['doc_group_id']) ? (int)$oldDoc['doc_group_id'] : (int)$oldDoc['id'];
                    $userId = $_SESSION['user']['id'] ?? null;
                    $revMatch = preg_match('/(\d+)/', (string)$oldDoc['revision_no'], $rm) ? ((int)$rm[1] + 1) : 1;
                    $nextRev = 'Rev.' . str_pad((string)$revMatch, 2, '0', STR_PAD_LEFT);

                    // Non-destructive: keep physical old file and mark OBSOLETE
                    $stmtObs = $pdo->prepare("
                        UPDATE dbo.{$documentsTable}
                        SET status = 'OBSOLETE',
                            doc_group_id = ?,
                            superseded_at = GETDATE(),
                            superseded_by_user_id = ?
                        WHERE (id = ? OR doc_group_id = ?)
                          AND (status = 'ACTIVE' OR status IS NULL)
                    ");
                    $stmtObs->execute([$groupId, $userId, $groupId, $groupId]);

                    $sqlIns = "INSERT INTO dbo.{$documentsTable} (file_name, file_description, file_path, file_type, file_size, category, uploaded_by_user_id, doc_group_id, revision_no, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')";
                    $stmtIns = $pdo->prepare($sqlIns);
                    $stmtIns->execute([
                        $originalFileName,
                        $oldDoc['file_description'],
                        $newFileName,
                        $file['type'],
                        $file['size'],
                        $oldDoc['category'],
                        $userId,
                        $groupId,
                        $nextRev
                    ]);

                    $pdo->commit();
                    echo json_encode(['success' => true, 'message' => 'Document revised successfully (previous version preserved as OBSOLETE).']);
                } else {
                    http_response_code(500);
                    echo json_encode(['success' => false, 'error' => 'Failed to move uploaded file. Check folder permissions.']);
                }
            } catch (PDOException $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                http_response_code(500);
                echo json_encode(['success' => false, 'error' => 'Database error: ' . $e->getMessage()]);
            }
            exit;

        //==================================
        //  RENAME DOCUMENT OR FOLDER
        //==================================
        case 'rename':
            if (!hasRole(['admin', 'creator', 'qc'])) {
                throw new Exception('Permission denied.', 403);
            }
            $inputData = json_decode(file_get_contents('php://input'), true);
            $itemType = $inputData['item_type'] ?? 'document';
            $docId = !empty($inputData['id']) ? (int)$inputData['id'] : null;
            $oldName = trim($inputData['old_name'] ?? '');
            $newName = trim($inputData['new_name'] ?? '');
            $category = trim($inputData['category'] ?? '');

            if (empty($newName)) {
                throw new Exception('กรุณาระบุชื่อใหม่', 400);
            }

            if (preg_match('/[\\\\\\/:*?"<>|]/', $newName)) {
                throw new Exception('ชื่อไฟล์หรือโฟลเดอร์ต้องไม่มีอักขระพิเศษ: \\ / : * ? " < > |', 400);
            }

            if ($itemType === 'folder') {
                if (empty($oldName)) {
                    throw new Exception('ไม่พบชื่อโฟลเดอร์เดิม', 400);
                }
                if ($oldName === $newName) {
                    echo json_encode(['success' => true, 'message' => 'ชื่อโฟลเดอร์ไม่มีการเปลี่ยนแปลง']);
                    exit;
                }

                $oldFullPath = ($category === '' ? $oldName : $category . '/' . $oldName);
                $newFullPath = ($category === '' ? $newName : $category . '/' . $newName);

                // Check conflict
                $checkStmt = $pdo->prepare("SELECT COUNT(*) FROM dbo.{$documentsTable} WHERE category = ? AND file_name = ? AND file_type = 'folder'");
                $checkStmt->execute([$category, $newName]);
                if ($checkStmt->fetchColumn() > 0) {
                    throw new Exception('มีโฟลเดอร์ชื่อ "' . $newName . '" อยู่แล้วในตำแหน่งนี้', 400);
                }

                $pdo->beginTransaction();

                // 1. Update explicit folder record if exists, or create one if it was implicit
                if ($docId) {
                    $stmtF = $pdo->prepare("UPDATE dbo.{$documentsTable} SET file_name = ? WHERE id = ? AND file_type = 'folder'");
                    $stmtF->execute([$newName, $docId]);
                } else {
                    $stmtCheckExp = $pdo->prepare("SELECT id FROM dbo.{$documentsTable} WHERE file_type = 'folder' AND file_name = ? AND category = ?");
                    $stmtCheckExp->execute([$oldName, $category]);
                    $expId = $stmtCheckExp->fetchColumn();
                    if ($expId) {
                        $stmtF = $pdo->prepare("UPDATE dbo.{$documentsTable} SET file_name = ? WHERE id = ?");
                        $stmtF->execute([$newName, $expId]);
                    } else {
                        $stmtF = $pdo->prepare("INSERT INTO dbo.{$documentsTable} (file_name, file_type, category, uploaded_by_user_id, file_path, file_size) VALUES (?, 'folder', ?, ?, '', 0)");
                        $stmtF->execute([$newName, $category, $_SESSION['user']['id']]);
                    }
                }

                // 2. Cascade exact category matches
                $stmtC1 = $pdo->prepare("UPDATE dbo.{$documentsTable} SET category = ? WHERE category = ?");
                $stmtC1->execute([$newFullPath, $oldFullPath]);

                // 3. Cascade sub-category matches
                $oldPrefix = $oldFullPath . '/';
                $stmtC2 = $pdo->prepare("
                    UPDATE dbo.{$documentsTable} 
                    SET category = STUFF(category, 1, LEN(?), ?)
                    WHERE category LIKE ? + '%'
                ");
                $stmtC2->execute([$oldFullPath, $newFullPath, $oldPrefix]);

                $pdo->commit();
                echo json_encode(['success' => true, 'message' => 'เปลี่ยนชื่อโฟลเดอร์สำเร็จ', 'new_name' => $newName]);
            } else {
                // Document rename
                if (!$docId) {
                    throw new Exception('ไม่พบรหัสเอกสาร', 400);
                }

                $stmtDoc = $pdo->prepare("SELECT file_name, category FROM dbo.{$documentsTable} WHERE id = ?");
                $stmtDoc->execute([$docId]);
                $doc = $stmtDoc->fetch(PDO::FETCH_ASSOC);
                if (!$doc) {
                    throw new Exception('ไม่พบเอกสารที่ระบุ', 404);
                }

                $origExt = strtolower(pathinfo($doc['file_name'], PATHINFO_EXTENSION));
                $newExt = strtolower(pathinfo($newName, PATHINFO_EXTENSION));

                $finalName = $newName;
                if (empty($newExt) && !empty($origExt)) {
                    $finalName .= '.' . $origExt;
                }

                // Check conflict
                $checkDocStmt = $pdo->prepare("SELECT COUNT(*) FROM dbo.{$documentsTable} WHERE category = ? AND file_name = ? AND id != ? AND (file_type != 'folder' OR file_type IS NULL)");
                $checkDocStmt->execute([$doc['category'], $finalName, $docId]);
                if ($checkDocStmt->fetchColumn() > 0) {
                    throw new Exception('มีเอกสารชื่อ "' . $finalName . '" อยู่แล้วในโฟลเดอร์นี้', 400);
                }

                $stmtUpdateName = $pdo->prepare("UPDATE dbo.{$documentsTable} SET file_name = ? WHERE id = ?");
                $stmtUpdateName->execute([$finalName, $docId]);

                echo json_encode(['success' => true, 'message' => 'เปลี่ยนชื่อเอกสารสำเร็จ', 'new_name' => $finalName]);
            }
            break;

        //==================================
        //  UPDATE DOCUMENT
        //==================================
        case 'update':
            if (!hasRole(['admin', 'creator', 'qc'])) {
                throw new Exception('Permission denied.', 403);
            }
            $inputData = json_decode(file_get_contents('php://input'), true);
            $documentId = $inputData['document_id'] ?? null;
            if (!$documentId) {
                throw new Exception('Document ID is required.', 400);
            }

            if (isset($inputData['file_name']) && trim($inputData['file_name']) !== '') {
                $newFileName = trim($inputData['file_name']);
                if (preg_match('/[\\\\\\/:*?"<>|]/', $newFileName)) {
                    throw new Exception('File name cannot contain: \\ / : * ? " < > |', 400);
                }
                $sql = "UPDATE dbo.{$documentsTable} SET file_name = ?, file_description = ?, category = ? WHERE id = ?";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([$newFileName, $inputData['description'] ?? null, $inputData['category'] ?? null, $documentId]);
            } else {
                $sql = "UPDATE dbo.{$documentsTable} SET file_description = ?, category = ? WHERE id = ?";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([$inputData['description'] ?? null, $inputData['category'] ?? null, $documentId]);
            }
            echo json_encode(['success' => true, 'message' => 'Document updated successfully.']);
            break;
            
        //==================================
        //  DELETE DOCUMENTS
        //==================================
        case 'delete':
            if (!hasRole(['admin', 'creator', 'qc'])) {
                throw new Exception('Permission Denied.', 403);
            }
            $inputData = json_decode(file_get_contents('php://input'), true);
            $docIds = $inputData['docIds'] ?? [];
            $password = $inputData['password'] ?? '';
            
            if (empty($docIds) || !is_array($docIds) || empty($password)) {
                throw new Exception('Document IDs (an array) and password are required.', 400);
            }

            $stmt = $pdo->prepare("SELECT password FROM dbo.{$usersTable} WHERE id = ?");
            $stmt->execute([$_SESSION['user']['id']]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$user || !password_verify($password, $user['password'])) {
                throw new Exception('Invalid password for deletion confirmation.', 401);
            }
            
            $pdo->beginTransaction();

            $placeholders = implode(',', array_fill(0, count($docIds), '?'));
            
            $sqlSelect = "SELECT file_path FROM dbo.{$documentsTable} WHERE id IN ($placeholders)";
            $stmtSelect = $pdo->prepare($sqlSelect);
            $stmtSelect->execute($docIds);
            $filesToDelete = $stmtSelect->fetchAll(PDO::FETCH_COLUMN, 0);

            $sqlDelete = "DELETE FROM dbo.{$documentsTable} WHERE id IN ($placeholders)";
            $stmtDelete = $pdo->prepare($sqlDelete);
            $stmtDelete->execute($docIds);
            $deletedCount = $stmtDelete->rowCount();

            foreach ($filesToDelete as $filePath) {
                if ($filePath) {
                    $fullPath = __DIR__ . '/../../../uploads/documentCenter/' . $filePath;
                    if (file_exists($fullPath)) {
                        unlink($fullPath);
                    }
                }
            }
            
            $pdo->commit();
            echo json_encode(['success' => true, 'message' => "Successfully deleted {$deletedCount} document(s)."]);
            break;

        //==================================
        //  DEFAULT
        //==================================
        default:
            throw new Exception('Invalid action specified.', 400);
            break;
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    $errorCode = is_int($e->getCode()) && $e->getCode() >= 400 ? $e->getCode() : 500;
    http_response_code($errorCode);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>
