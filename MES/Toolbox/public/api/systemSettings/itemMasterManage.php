<?php
header('Content-Type: application/json; charset=utf-8');
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");
require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';

// Hybrid Auth: checks granular permission or fallback to administrative roles
if (!hasPermission('manage_items') && !hasPermission('manage_system_settings') && !hasRole(['admin', 'creator', 'supervisor'])) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Unauthorized Access.']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    if (empty($_SERVER['HTTP_X_CSRF_TOKEN']) || empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $_SERVER['HTTP_X_CSRF_TOKEN'])) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'CSRF token validation failed.']);
        exit;
    }
}

$action = $_REQUEST['action'] ?? '';
$input = json_decode(file_get_contents("php://input"), true) ?: $_POST;
$currentUser = $_SESSION['user'];

try {
    switch ($action) {
        // =====================================================================
        // [1] ITEM MASTER DATA
        // =====================================================================
        case 'audit_trail':
        case 'get_audit_trail':
            $target_id = $input['target_id'] ?? $_GET['target_id'] ?? $input['item_id'] ?? $_GET['item_id'] ?? '';
            $target_sap = $input['target_sap'] ?? $_GET['target_sap'] ?? $input['sap_no'] ?? $_GET['sap_no'] ?? '';
            
            if (!$target_id && !$target_sap) throw new Exception("Required target ID");
            
            $sql = "
                SELECT TOP 50 
                    id,
                    username, 
                    action, 
                    remark AS details, 
                    old_value,
                    new_value,
                    ip_address,
                    FORMAT(created_at, 'yyyy-MM-dd HH:mm:ss') AS log_time,
                    FORMAT(created_at, 'yyyy-MM-dd HH:mm:ss') AS created_at
                FROM SYSTEM_LOGS WITH (NOLOCK) 
                WHERE ref_id = ? OR ref_id = ?
                ORDER BY created_at DESC
            ";
            
            $stmt = $pdo->prepare($sql);
            $stmt->execute([(string)$target_id, (string)$target_sap]);
            
            echo json_encode(['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            break;

        case 'get_item':
        case 'get_item_by_sap':
            $sap_no = $_GET['sap_no'] ?? '';
            if (empty($sap_no)) {
                echo json_encode(['success' => false, 'message' => 'SAP No is required']);
                break;
            }
            $stmt = $pdo->prepare("SELECT * FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE sap_no = ?");
            $stmt->execute([$sap_no]);
            $item = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($item) {
                echo json_encode(['success' => true, 'data' => $item]);
            } else {
                echo json_encode(['success' => false, 'message' => 'Item not found']);
            }
            break;

        case 'get_sub_types':
            $stmt = $pdo->query("SELECT DISTINCT RTRIM(LTRIM(material_sub_type)) as sub_type FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE material_sub_type IS NOT NULL AND material_sub_type != '' ORDER BY sub_type ASC");
            $subTypes = $stmt->fetchAll(PDO::FETCH_COLUMN);
            echo json_encode(['success' => true, 'data' => $subTypes]);
            break;

        case 'read':
        case 'get_items':
            $page = isset($_GET['page']) ? max(1, intval($_GET['page'])) : 1;
            $rawLimit = isset($_GET['limit']) ? intval($_GET['limit']) : 50;
            $limit = ($rawLimit === -1) ? 999999 : max(1, min(2000, $rawLimit));
            $startRow = ($page - 1) * $limit;
            $endRow = $startRow + $limit;

            $searchTerm = $_GET['search'] ?? '';
            $status = strtolower(trim($_GET['status'] ?? ''));
            $showInactive = ($status === 'inactive') || (isset($_GET['show_inactive']) && $_GET['show_inactive'] === 'true');
            $filter_model = $_GET['filter_model'] ?? '';
            $filter_material = $_GET['filter_material'] ?? $_GET['type'] ?? ''; 
            $filter_sub_material = $_GET['filter_sub_material'] ?? '';

            $params = [];
            $fromClause = "FROM " . ITEMS_TABLE . " i WITH (NOLOCK)";
            $conditions = [];

            if (!empty($filter_material)) {
                $conditions[] = "i.material_type = ?";
                $params[] = $filter_material;
            }

            if (!empty($filter_sub_material)) {
                $conditions[] = "i.material_sub_type = ?";
                $params[] = $filter_sub_material;
            }

            if ($currentUser['role'] === 'admin' || $currentUser['role'] === 'creator') {
                // Admin sees all
            } else if ($currentUser['role'] === 'supervisor' || !empty($currentUser['line'])) {
                $user_line = $currentUser['line'];
                $conditions[] = "
                    (
                        i.material_type = 'UNCLASSIFIED' OR 
                        i.item_id IN (
                            SELECT item_id FROM " . ROUTES_TABLE . " WITH (NOLOCK) WHERE line = ?
                            UNION
                            SELECT DISTINCT b.component_item_id
                            FROM " . BOM_TABLE . " b WITH (NOLOCK)
                            WHERE b.fg_item_id IN (SELECT item_id FROM " . ROUTES_TABLE . " WITH (NOLOCK) WHERE line = ?)
                        )
                    )
                ";
                $params[] = $user_line;
                $params[] = $user_line;
            }

            if (!empty($filter_model)) {
                $fromClause .= " JOIN " . ROUTES_TABLE . " r WITH (NOLOCK) ON i.item_id = r.item_id";
                $conditions[] = "RTRIM(LTRIM(r.model)) LIKE ?";
                $params[] = '%' . $filter_model . '%';
            }

            if ($status === 'inactive') {
                $conditions[] = "i.is_active = 0";
            } else if ($status === 'active') {
                $conditions[] = "i.is_active = 1";
            } else if ($status === 'all') {
                // Show both active and inactive
            } else if (!$showInactive) {
                $conditions[] = "i.is_active = 1";
            }
            
            if (!empty($searchTerm)) {
                $conditions[] = "(i.sap_no LIKE ? OR i.part_no LIKE ? OR i.sku LIKE ? OR i.part_description LIKE ?)";
                $params = array_merge($params, ['%' . $searchTerm . '%', '%' . $searchTerm . '%', '%' . $searchTerm . '%', '%' . $searchTerm . '%']);
            }
            
            $whereClause = !empty($conditions) ? "WHERE " . implode(" AND ", $conditions) : "";

            $orderByClause = "ORDER BY i.sap_no DESC";
            if ($showInactive) {
                $orderByClause = "ORDER BY i.is_active ASC, i.sap_no DESC";
            }

            $totalSql = "SELECT COUNT(DISTINCT i.item_id) {$fromClause} {$whereClause}";
            $totalStmt = $pdo->prepare($totalSql);
            $totalStmt->execute($params);
            $total = (int)$totalStmt->fetchColumn();

            $costingCols_CTE = "
                , i.planned_output, i.strokes_per_part, i.material_type, i.material_sub_type, i.CTN, i.net_weight, i.gross_weight, i.cbm, i.invoice_product_type, i.invoice_description
                , i.Cost_RM, i.Cost_PKG, i.Cost_SUB, i.Cost_DL
                , i.Cost_OH_Machine, i.Cost_OH_Utilities, i.Cost_OH_Indirect, i.Cost_OH_Staff, i.Cost_OH_Accessory, i.Cost_OH_Others
                , i.Cost_Total, i.StandardPrice, i.StandardGP, i.Price_USD
            ";
            
            // High-Performance Two-Stage CTE:
            // Stage 1 filters and paginates only item_id, so expensive XML string aggregations run ONLY on the target page (25-50 rows) instead of all rows.
            $dataSql = "
                WITH PagedItems AS (
                    SELECT 
                        i.item_id,
                        ROW_NUMBER() OVER ({$orderByClause}) AS RowNum
                    {$fromClause}
                    {$whereClause}
                    GROUP BY i.item_id, i.sap_no, i.is_active
                )
                SELECT 
                    i.item_id, i.sap_no, i.part_no, i.sku, i.barcode, ISNULL(NULLIF(LTRIM(RTRIM(i.unit)), ''), 'PCS') AS unit, i.pack_unit, ISNULL(i.conversion_rate, 1) AS conversion_rate, i.part_description, FORMAT(i.created_at, 'yyyy-MM-dd HH:mm') as created_at, 
                    i.is_active, i.min_stock, i.max_stock, i.is_tracking
                    {$costingCols_CTE} 
                    ,
                    STUFF((
                        SELECT ', ' + r_sub.model FROM " . ROUTES_TABLE . " r_sub WITH (NOLOCK)
                        WHERE r_sub.item_id = i.item_id ORDER BY r_sub.model FOR XML PATH('')
                    ), 1, 2, '') AS used_in_models,
                    (
                        SELECT 
                            CASE 
                                WHEN COUNT(r_spd.route_id) = 0 THEN 'N/A'
                                WHEN MIN(r_spd.planned_output) = MAX(r_spd.planned_output) THEN CAST(MIN(r_spd.planned_output) AS VARCHAR(20))
                                ELSE CAST(MIN(r_spd.planned_output) AS VARCHAR(20)) + ' - ' + CAST(MAX(r_spd.planned_output) AS VARCHAR(20))
                            END
                        FROM " . ROUTES_TABLE . " r_spd WITH (NOLOCK)
                        WHERE r_spd.item_id = i.item_id AND r_spd.planned_output > 0
                    ) AS route_speed_range
                FROM PagedItems p
                JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON p.item_id = i.item_id
                WHERE p.RowNum > ? AND p.RowNum <= ?
                ORDER BY p.RowNum ASC
            ";

            $paginationParams = array_merge($params, [$startRow, $endRow]);
            $dataStmt = $pdo->prepare($dataSql);
            $dataStmt->execute($paginationParams);
            $items = $dataStmt->fetchAll(PDO::FETCH_ASSOC);

            echo json_encode(['success' => true, 'data' => $items, 'total' => $total, 'page' => $page]);
            break;

        case 'delete':
        case 'delete_item':
            $id = $input['item_id'] ?? $_GET['item_id'] ?? 0;
            if (!$id) throw new Exception("Item ID is required.");

            $oldStmt = $pdo->prepare("SELECT item_id, sap_no, part_no, is_active FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE item_id = ?");
            $oldStmt->execute([$id]);
            $oldItem = $oldStmt->fetch(PDO::FETCH_ASSOC);

            $sql = "UPDATE " . ITEMS_TABLE . " SET is_active = 0 WHERE item_id = ?";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$id]);

            if ($stmt->rowCount() > 0) {
                writeLog($pdo, 'DEACTIVATE_ITEM', 'SYSTEM_SETTINGS', (string)$id, $oldItem, ['is_active' => 0], "Item SAP: " . ($oldItem['sap_no'] ?? $id));
                echo json_encode(['success' => true, 'message' => 'Item deactivated successfully.']);
            } else {
                throw new Exception("Item not found or could not be deactivated.");
            }
            break;

        case 'restore':
        case 'restore_item':
            $id = $input['item_id'] ?? $_GET['item_id'] ?? 0;
            if (!$id) throw new Exception("Item ID is required.");

            $oldStmt = $pdo->prepare("SELECT item_id, sap_no, part_no, is_active FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE item_id = ?");
            $oldStmt->execute([$id]);
            $oldItem = $oldStmt->fetch(PDO::FETCH_ASSOC);

            $sql = "UPDATE " . ITEMS_TABLE . " SET is_active = 1 WHERE item_id = ?";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$id]);

            if ($stmt->rowCount() > 0) {
                writeLog($pdo, 'RESTORE_ITEM', 'SYSTEM_SETTINGS', (string)$id, $oldItem, ['is_active' => 1], "Item SAP: " . ($oldItem['sap_no'] ?? $id));
                echo json_encode(['success' => true, 'message' => 'Item restored successfully.']);
            } else {
                throw new Exception("Item not found or could not be restored.");
            }
            break;

        case 'save':
        case 'save_item':
        case 'save_item_and_routes':
            if (!hasPermission('manage_items') && !hasRole(['admin', 'creator'])) {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                exit;
            }

            $item_details = $input['item_details'] ?? $input;
            $routes_data = $input['routes_data'] ?? $input['routes'] ?? [];

            if (empty($item_details['sap_no']) || empty($item_details['part_no'])) {
                throw new Exception("SAP No. and Part No. are required.");
            }
            
            $pdo->beginTransaction();
            try {
                $item_id = (int)($item_details['item_id'] ?? 0);
                $sap_no = trim($item_details['sap_no']);
                $part_no = trim($item_details['part_no']);
                $sku = trim($item_details['sku'] ?? '');
                $barcode = trim($item_details['barcode'] ?? '');
                $unit = strtoupper(trim($item_details['unit'] ?? 'PCS')) ?: 'PCS';
                $rawPackUnit = strtoupper(trim((string)($item_details['pack_unit'] ?? '')));
                $pack_unit = $rawPackUnit !== '' ? $rawPackUnit : null;
                $conversion_rate = (float)($item_details['conversion_rate'] ?? 1);
                if ($conversion_rate <= 0) $conversion_rate = 1;
                $desc = trim($item_details['part_description'] ?? '');
                $mat_type = trim($item_details['material_type'] ?? 'FG');
                $mat_sub_type = trim($item_details['material_sub_type'] ?? '');
                
                $planned_output = (int)($item_details['planned_output'] ?? 0);
                $strokes_per_part = max(1, (int)($item_details['strokes_per_part'] ?? 1));
                $min_stock = (float)($item_details['min_stock'] ?? 0);
                $max_stock = (float)($item_details['max_stock'] ?? 0);
                $is_active = (int)($item_details['is_active'] ?? 1);
                $is_tracking = (int)($item_details['is_tracking'] ?? 0);
                
                $ctn = (int)($item_details['CTN'] ?? 0);
                $nw = (float)($item_details['net_weight'] ?? 0);
                $gw = (float)($item_details['gross_weight'] ?? 0);
                $cbm = (float)($item_details['cbm'] ?? 0);
                $inv_type = trim($item_details['invoice_product_type'] ?? '');
                $inv_desc = trim($item_details['invoice_description'] ?? '');

                $c_rm = (float)($item_details['Cost_RM'] ?? 0);
                $c_pkg = (float)($item_details['Cost_PKG'] ?? 0);
                $c_sub = (float)($item_details['Cost_SUB'] ?? 0);
                $c_dl = (float)($item_details['Cost_DL'] ?? 0);
                $c_ohm = (float)($item_details['Cost_OH_Machine'] ?? 0);
                $c_ohu = (float)($item_details['Cost_OH_Utilities'] ?? 0);
                $c_ohi = (float)($item_details['Cost_OH_Indirect'] ?? 0);
                $c_ohs = (float)($item_details['Cost_OH_Staff'] ?? 0);
                $c_oha = (float)($item_details['Cost_OH_Accessory'] ?? 0);
                $c_oho = (float)($item_details['Cost_OH_Others'] ?? 0);
                $p_std = (float)($item_details['StandardPrice'] ?? 0);
                $p_usd = (float)($item_details['Price_USD'] ?? 0);

                $oldItem = null;
                if ($item_id > 0) {
                    $oldStmt = $pdo->prepare("SELECT * FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE item_id = ?");
                    $oldStmt->execute([$item_id]);
                    $oldItem = $oldStmt->fetch(PDO::FETCH_ASSOC);

                    $sql = "UPDATE " . ITEMS_TABLE . " SET 
                                sap_no = ?, part_no = ?, sku = ?, barcode = ?, unit = ?, pack_unit = ?, conversion_rate = ?, part_description = ?, material_type = ?, material_sub_type = ?,
                                min_stock = ?, max_stock = ?, is_tracking = ?, planned_output = ?, strokes_per_part = ?, is_active = ?,
                                CTN = ?, net_weight = ?, gross_weight = ?, cbm = ?, invoice_product_type = ?, invoice_description = ?,
                                Cost_RM = ?, Cost_PKG = ?, Cost_SUB = ?, Cost_DL = ?,
                                Cost_OH_Machine = ?, Cost_OH_Utilities = ?, Cost_OH_Indirect = ?, Cost_OH_Staff = ?, Cost_OH_Accessory = ?, Cost_OH_Others = ?,
                                StandardPrice = ?, Price_USD = ?
                            WHERE item_id = ?";
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute([
                        $sap_no, $part_no, $sku, $barcode, $unit, $pack_unit, $conversion_rate, $desc, $mat_type, $mat_sub_type,
                        $min_stock, $max_stock, $is_tracking, $planned_output, $strokes_per_part, $is_active,
                        $ctn, $nw, $gw, $cbm, $inv_type, $inv_desc,
                        $c_rm, $c_pkg, $c_sub, $c_dl,
                        $c_ohm, $c_ohu, $c_ohi, $c_ohs, $c_oha, $c_oho,
                        $p_std, $p_usd,
                        $item_id
                    ]);
                    writeLog($pdo, 'UPDATE_ITEM', 'SYSTEM_SETTINGS', (string)$item_id, $oldItem, $item_details, "Updated item SAP: {$sap_no}");
                } else {
                    $sql = "INSERT INTO " . ITEMS_TABLE . " (
                                sap_no, part_no, sku, barcode, unit, pack_unit, conversion_rate, part_description, material_type, material_sub_type, created_at, 
                                min_stock, max_stock, is_tracking, planned_output, strokes_per_part, is_active,
                                CTN, net_weight, gross_weight, cbm, invoice_product_type, invoice_description,
                                Cost_RM, Cost_PKG, Cost_SUB, Cost_DL,
                                Cost_OH_Machine, Cost_OH_Utilities, Cost_OH_Indirect, Cost_OH_Staff, Cost_OH_Accessory, Cost_OH_Others,
                                StandardPrice, Price_USD
                            ) VALUES (
                                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE(), 
                                ?, ?, ?, ?, ?, ?,
                                ?, ?, ?, ?, ?, ?,
                                ?, ?, ?, ?, 
                                ?, ?, ?, ?, ?, ?, 
                                ?, ?
                            )";
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute([
                        $sap_no, $part_no, $sku, $barcode, $unit, $pack_unit, $conversion_rate, $desc, $mat_type, $mat_sub_type,
                        $min_stock, $max_stock, $is_tracking, $planned_output, $strokes_per_part, $is_active,
                        $ctn, $nw, $gw, $cbm, $inv_type, $inv_desc,
                        $c_rm, $c_pkg, $c_sub, $c_dl,
                        $c_ohm, $c_ohu, $c_ohi, $c_ohs, $c_oha, $c_oho,
                        $p_std, $p_usd
                    ]);
                    $item_id = $pdo->lastInsertId();
                    writeLog($pdo, 'CREATE_ITEM', 'SYSTEM_SETTINGS', (string)$item_id, null, $item_details, "Created new item SAP: {$sap_no}");
                }

                foreach ($routes_data as $route) {
                    $route_id = (int)($route['route_id'] ?? 0);
                    $status = $route['status'] ?? '';
                    $r_line = trim($route['line'] ?? '');
                    $r_model = trim($route['model'] ?? '');
                    $r_plan = (int)($route['planned_output'] ?? 0);

                    if ($status === 'deleted' && $route_id > 0) {
                        $stmt = $pdo->prepare("DELETE FROM " . ROUTES_TABLE . " WHERE route_id = ?");
                        $stmt->execute([$route_id]);
                    } else if ($status === 'new') {
                        $sql = "INSERT INTO " . ROUTES_TABLE . " (item_id, line, model, planned_output) VALUES (?, ?, ?, ?)";
                        $stmt = $pdo->prepare($sql);
                        $stmt->execute([$item_id, $r_line, $r_model, $r_plan]);
                    } else if ($status === 'existing' && $route_id > 0) {
                        $sql = "UPDATE " . ROUTES_TABLE . " SET line = ?, model = ?, planned_output = ?, updated_at = GETDATE() WHERE route_id = ?";
                        $stmt = $pdo->prepare($sql);
                        $stmt->execute([$r_line, $r_model, $r_plan, $route_id]);
                    }
                }
                
                $pdo->commit();
                echo json_encode(['success' => true, 'message' => 'Item and routes saved successfully.']);

            } catch (Exception $e) {
                $pdo->rollBack();
                throw $e;
            }
            break;

        // =====================================================================
        // [2] ROUTE MANAGEMENT
        // =====================================================================
        case 'read_routes':
        case 'get_item_routes':
            $item_id = $_GET['item_id'] ?? 0;
            if (!$item_id) {
                echo json_encode(['success' => true, 'data' => []]);
                exit;
            }
            $stmt = $pdo->prepare("SELECT * FROM " . ROUTES_TABLE . " WITH (NOLOCK) WHERE item_id = ? ORDER BY line, model");
            $stmt->execute([$item_id]);
            $routes = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['success' => true, 'data' => $routes]);
            break;

        case 'save_route':
            $route_id = $input['route_id'] ?? 0;
            $item_id = $input['route_item_id'] ?? null;
            $line = trim($input['route_line'] ?? '');
            $model = trim($input['route_model'] ?? '');
            $planned_output = (int)($input['route_planned_output'] ?? 0);

            if (empty($item_id) || empty($line) || empty($model)) throw new Exception("Item ID, Line, and Model are required.");

            if ($route_id > 0) {
                $sql = "UPDATE " . ROUTES_TABLE . " SET line = ?, model = ?, planned_output = ?, updated_at = GETDATE() WHERE route_id = ?";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([$line, $model, $planned_output, $route_id]);
                echo json_encode(['success' => true, 'message' => 'Route updated successfully.']);
            } else {
                $sql = "INSERT INTO " . ROUTES_TABLE . " (item_id, line, model, planned_output) VALUES (?, ?, ?, ?)";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([$item_id, $line, $model, $planned_output]);
                echo json_encode(['success' => true, 'message' => 'New route created successfully.']);
            }
            break;

        // =====================================================================
        // [3] UTILITIES (DROPDOWNS)
        // =====================================================================
        case 'read_lines':
        case 'get_lines':
            $sql = "SELECT DISTINCT RTRIM(LTRIM(line)) as line FROM " . ROUTES_TABLE . " WITH (NOLOCK) WHERE line IS NOT NULL AND line != '' ORDER BY line ASC";
            $stmt = $pdo->prepare($sql);
            $stmt->execute();
            $lines = $stmt->fetchAll(PDO::FETCH_COLUMN);
            echo json_encode(['success' => true, 'data' => $lines]);
            break;

        case 'read_models':
        case 'get_models':
            $searchTerm = $_GET['search'] ?? '';
            $sql = "SELECT DISTINCT RTRIM(LTRIM(model)) as model FROM " . ROUTES_TABLE . " WITH (NOLOCK) WHERE model IS NOT NULL AND model != ''";
            $params = [];
            if (!empty($searchTerm)) {
                $sql .= " AND model LIKE ?";
                $params[] = '%' . $searchTerm . '%';
            }
            $sql .= " ORDER BY model ASC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $models = $stmt->fetchAll(PDO::FETCH_COLUMN);
            echo json_encode(['success' => true, 'data' => $models]);
            break;

        // =====================================================================
        // [4] BULK IMPORT 
        // =====================================================================
        case 'bulk_import':
        case 'unified_bulk_import':
            if (!hasPermission('manage_items') && !hasRole(['admin', 'creator'])) {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => 'Unauthorized to import master data.']);
                exit;
            }

            $items = (is_array($input) && isset($input['items']) && is_array($input['items']))
                ? $input['items']
                : $input;
            if (!is_array($items) || empty($items)) {
                throw new Exception("No items to import.");
            }

            $sapNos = [];
            foreach ($items as $item) {
                if (!is_array($item)) continue;
                $sap = trim((string)($item['sap_no'] ?? $item['SAP No'] ?? $item['SAP No.'] ?? $item['SAP_NO'] ?? ''));
                if ($sap !== '') $sapNos[] = $sap;
            }
            $sapNos = array_values(array_unique($sapNos));

            if (empty($sapNos)) {
                throw new Exception("ไม่พบรายการที่มีรหัส SAP No. ที่ถูกต้องสำหรับการนำเข้า");
            }

            $existingDataMap = [];
            foreach (array_chunk($sapNos, 500) as $sapChunk) {
                $placeholders = implode(',', array_fill(0, count($sapChunk), '?'));
                $stmtExisting = $pdo->prepare("SELECT * FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE sap_no IN ($placeholders)");
                $stmtExisting->execute($sapChunk);
                while ($row = $stmtExisting->fetch(PDO::FETCH_ASSOC)) {
                    $existingDataMap[strtolower(trim($row['sap_no']))] = $row;
                }
            }

            $parseNum = function($val, $fallback = 0.0) {
                if ($val === '' || $val === null) return (float)$fallback;
                if (is_string($val)) {
                    $val = str_replace([',', ' '], '', trim($val));
                }
                return is_numeric($val) ? (float)$val : (float)$fallback;
            };

            $mappedItems = [];
            foreach ($items as $item) {
                if (!is_array($item)) continue;
                $sap = trim((string)($item['sap_no'] ?? $item['SAP No'] ?? $item['SAP No.'] ?? $item['SAP_NO'] ?? ''));
                if ($sap === '') continue;

                $sapKey = strtolower($sap);
                $oldRow = $existingDataMap[$sapKey] ?? [];

                $getValue = function($excelKeys, $dbKey, $default) use ($item, $oldRow) {
                    foreach ($excelKeys as $k) {
                        if (array_key_exists($k, $item) && $item[$k] !== '' && $item[$k] !== null) {
                            return $item[$k];
                        }
                    }
                    if (!empty($oldRow) && isset($oldRow[$dbKey]) && $oldRow[$dbKey] !== null) {
                        return $oldRow[$dbKey];
                    }
                    return $default;
                };

                $mat_type = strtoupper(trim((string)$getValue(['material_type', 'Material Type', 'Type'], 'material_type', 'FG')));
                $raw_sub_type = strtoupper(trim((string)$getValue(['material_sub_type', 'Sub Type', 'Sub-Type', 'Group', 'Material Sub Type'], 'material_sub_type', '')));
                $final_sub_type = $raw_sub_type;
                if ($final_sub_type === '') {
                    $final_sub_type = in_array($mat_type, ['FG', 'SEMI', 'WIP'], true) ? 'STANDARD' : 'OTHER';
                }

                $raw_active = $getValue(['is_active', 'Is Active', 'Is_Active', 'Status'], 'is_active', 1);
                $is_active_val = 1;
                if (is_string($raw_active)) {
                    $chk = strtolower(trim($raw_active));
                    if (in_array($chk, ['no', '0', 'false', 'inactive'], true)) {
                        $is_active_val = 0;
                    }
                } elseif ($raw_active === 0 || $raw_active === false) {
                    $is_active_val = 0;
                }

                $mapped = [
                    'sap_no' => $sap,
                    'part_no' => (string)$getValue(['part_no', 'Part No', 'Part No.'], 'part_no', ''),
                    'sku' => (string)$getValue(['sku', 'Customer SKU', 'SKU'], 'sku', ''),
                    'barcode' => (string)$getValue(['barcode', 'Barcode'], 'barcode', ''),
                    'unit' => strtoupper(trim((string)$getValue(['unit', 'Unit', 'UOM', 'uom', 'หน่วย'], 'unit', 'PCS'))) ?: 'PCS',
                    'pack_unit' => strtoupper(trim((string)$getValue(['pack_unit', 'Pack Unit', 'หน่วยรับเข้า'], 'pack_unit', ''))),
                    'conversion_rate' => (($cr = $parseNum($getValue(['conversion_rate', 'Conversion Rate', 'ตัวคูณแปลงหน่วย'], 'conversion_rate', 1))) > 0 ? $cr : 1),
                    'part_description' => (string)$getValue(['part_description', 'Description', 'Part Description'], 'part_description', ''),
                    'material_type' => $mat_type,
                    'material_sub_type' => $final_sub_type,
                    'planned_output' => (int)$parseNum($getValue(['planned_output', 'Planned Output', 'UPH'], 'planned_output', 0)),
                    'min_stock' => $parseNum($getValue(['min_stock', 'Min Stock'], 'min_stock', 0)),
                    'max_stock' => $parseNum($getValue(['max_stock', 'Max Stock'], 'max_stock', 0)),
                    'is_active' => $is_active_val,
                    'ctn' => (int)$parseNum($getValue(['ctn', 'CTN'], 'CTN', 0)),
                    'net_weight' => $parseNum($getValue(['net_weight', 'Net Weight'], 'net_weight', 0)),
                    'gross_weight' => $parseNum($getValue(['gross_weight', 'Gross Weight'], 'gross_weight', 0)),
                    'cbm' => $parseNum($getValue(['cbm', 'CBM'], 'cbm', 0)),
                    'invoice_product_type' => (string)$getValue(['invoice_product_type', 'Invoice Product Type'], 'invoice_product_type', ''),
                    'invoice_description' => (string)$getValue(['invoice_description', 'Invoice Description'], 'invoice_description', ''),
                    'StandardPrice' => $parseNum($getValue(['StandardPrice', 'Standard Price', 'Price THB'], 'StandardPrice', 0)),
                    'Price_USD' => $parseNum($getValue(['Price_USD', 'Price USD'], 'Price_USD', 0)),
                    'Cost_RM' => $parseNum($getValue(['Cost_RM', 'Cost RM'], 'Cost_RM', 0)),
                    'Cost_PKG' => $parseNum($getValue(['Cost_PKG', 'Cost PKG'], 'Cost_PKG', 0)),
                    'Cost_SUB' => $parseNum($getValue(['Cost_SUB', 'Cost SUB'], 'Cost_SUB', 0)),
                    'Cost_DL' => $parseNum($getValue(['Cost_DL', 'Cost DL'], 'Cost_DL', 0)),
                    'Cost_OH_Machine' => $parseNum($getValue(['Cost_OH_Machine', 'OH Machine', 'Cost OH Mach'], 'Cost_OH_Machine', 0)),
                    'Cost_OH_Utilities' => $parseNum($getValue(['Cost_OH_Utilities', 'OH Utilities', 'Cost OH Util'], 'Cost_OH_Utilities', 0)),
                    'Cost_OH_Indirect' => $parseNum($getValue(['Cost_OH_Indirect', 'OH Indirect', 'Cost OH Ind'], 'Cost_OH_Indirect', 0)),
                    'Cost_OH_Staff' => $parseNum($getValue(['Cost_OH_Staff', 'OH Staff', 'Cost OH Staff'], 'Cost_OH_Staff', 0)),
                    'Cost_OH_Accessory' => $parseNum($getValue(['Cost_OH_Accessory', 'OH Accessory', 'Cost OH Acc'], 'Cost_OH_Accessory', 0)),
                    'Cost_OH_Others' => $parseNum($getValue(['Cost_OH_Others', 'OH Others', 'Cost OH Other'], 'Cost_OH_Others', 0)),
                ];

                $mappedItems[] = $mapped;
            }

            if (empty($mappedItems)) {
                throw new Exception("ไม่พบข้อมูลที่พร้อมนำเข้า");
            }

            $pdo->beginTransaction();
            try {
                $jsonData = json_encode($mappedItems, JSON_UNESCAPED_UNICODE);
                $stmt = $pdo->prepare("EXEC dbo.sp_ImportMasterAndCosting_Batch ?, ?");
                $stmt->bindValue(1, $jsonData, PDO::PARAM_STR);
                $stmt->bindValue(2, $currentUser['username'], PDO::PARAM_STR);
                $stmt->execute();

                $result = $stmt->fetch(PDO::FETCH_ASSOC);
                $inserted = $result['InsertedCount'] ?? 0;
                $updated = $result['UpdatedCount'] ?? 0;

                $pdo->commit();
                echo json_encode([
                    'success' => true,
                    'message' => "Import successful. Inserted: {$inserted}, Updated: {$updated}.",
                    'inserted' => (int)$inserted,
                    'updated' => (int)$updated
                ]);

            } catch (Exception $e) {
                $pdo->rollBack();
                throw $e;
            }
            break;

        case 'validate_import_saps':
            $sapNos = $input['sap_nos'] ?? [];
            if (empty($sapNos)) {
                echo json_encode(['success' => true, 'existing_saps' => []]);
                break;
            }

            $placeholders = implode(',', array_fill(0, count($sapNos), '?'));
            $stmt = $pdo->prepare("SELECT sap_no FROM " . ITEMS_TABLE . " WITH (NOLOCK) WHERE sap_no IN ($placeholders)");
            $stmt->execute($sapNos);
            $existing = $stmt->fetchAll(PDO::FETCH_COLUMN);
            echo json_encode(['success' => true, 'existing_saps' => $existing]);
            break;

        // =====================================================================
        // [5] LINE SCHEDULES
        // =====================================================================
        case 'read_schedules':
            $sql = "SELECT id, line, shift_name, CONVERT(VARCHAR(8), start_time, 108) AS start_time, CONVERT(VARCHAR(8), end_time, 108) AS end_time, planned_break_minutes, is_active FROM " . SCHEDULES_TABLE . " WITH (NOLOCK) ORDER BY line, shift_name";
            $stmt = $pdo->prepare($sql);
            $stmt->execute();
            echo json_encode(['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            break;

        case 'save_schedule':
            if (!hasPermission('manage_line_schedules') && !hasPermission('manage_system_settings') && !hasRole(['admin', 'creator', 'supervisor'])) {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                exit;
            }

            $id = $input['id'] ?? 0;
            $line = trim($input['line'] ?? '');
            $shift_name = trim($input['shift_name'] ?? '');
            $start_time = $input['start_time'] ?? '08:00';
            $end_time = $input['end_time'] ?? '17:00';
            $break_min = (int)($input['planned_break_minutes'] ?? 0);
            $is_active = !empty($input['is_active']) ? 1 : 0;
            
            if (empty($line) || empty($shift_name)) throw new Exception("Line and Shift Name are required.");
            
            if ($id > 0) {
                $sql = "UPDATE " . SCHEDULES_TABLE . " SET line = ?, shift_name = ?, start_time = ?, end_time = ?, planned_break_minutes = ?, is_active = ? WHERE id = ?";
                $params = [$line, $shift_name, $start_time, $end_time, $break_min, $is_active, $id];
                $msg = 'Schedule updated successfully.';
            } else {
                $sql = "INSERT INTO " . SCHEDULES_TABLE . " (line, shift_name, start_time, end_time, planned_break_minutes, is_active) VALUES (?, ?, ?, ?, ?, ?)";
                $params = [$line, $shift_name, $start_time, $end_time, $break_min, $is_active];
                $msg = 'Schedule created successfully.';
            }
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            echo json_encode(['success' => true, 'message' => $msg]);
            break;

        case 'delete_schedule':
            if (!hasPermission('manage_line_schedules') && !hasPermission('manage_system_settings') && !hasRole(['admin', 'creator', 'supervisor'])) {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                exit;
            }

            $id = $input['id'] ?? 0;
            if (!$id) { throw new Exception("Missing Schedule ID"); }
            $sql = "DELETE FROM " . SCHEDULES_TABLE . " WHERE id = ?";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([(int)$id]);
            echo json_encode(['success' => true, 'message' => 'Schedule deleted.']);
            break;

        // =====================================================================
        // [6] HEALTH CHECK
        // =====================================================================
        case 'health_check_parameters':
            $sql = "
                WITH ProducedItems AS (
                    SELECT DISTINCT t.parameter_id AS item_id 
                    FROM " . TRANSACTIONS_TABLE . " t WITH (NOLOCK) 
                    WHERE t.transaction_type LIKE 'PRODUCTION_%'
                ), 
                ItemRoutes AS (
                    SELECT DISTINCT r.item_id 
                    FROM " . ROUTES_TABLE . " r WITH (NOLOCK) 
                    WHERE r.planned_output > 0
                ) 
                SELECT i.sap_no, i.part_no, i.part_description, 'N/A' as line, 'N/A' as model 
                FROM ProducedItems p 
                JOIN " . ITEMS_TABLE . " i WITH (NOLOCK) ON p.item_id = i.item_id 
                WHERE p.item_id NOT IN (SELECT item_id FROM ItemRoutes) 
                  AND i.is_active = 1 
                ORDER BY i.sap_no
            ";
            $stmt = $pdo->prepare($sql);
            $stmt->execute();
            echo json_encode(['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            break;

        default:
            throw new Exception("Invalid action specified for Item Master.");
    }

} catch (Throwable $e) {
    handleApiError($e, $pdo ?? null, $input ?? $_REQUEST);
}
?>

