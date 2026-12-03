<?php
/**
 * Self-contained Toolbox QMS API: QM Hold Release (Movement 321 / 551) with E-Signature.
 * Compliant with SAP Movement Types (321 = QI to Unrestricted, 551 = Scrap) & ISO 27001/IATF 16949.
 */
require_once __DIR__ . '/_common.php';

try {
    [$action, $input, $currentUser] = parseQmsRequest();
    requireQmsAccess(['view_qms', 'manage_qms'], ['admin', 'creator', 'manager', 'supervisor', 'qa', 'qc']);
    $userId = (int)$currentUser['id'];
    $actor = $currentUser['fullname'] ?? $currentUser['username'] ?? "User#{$userId}";

    switch ($action) {
        case 'list': {
            $sqlHold = "
                SELECT
                    o.parameter_id AS item_id,
                    o.location_id,
                    o.stock_type,
                    CAST(o.quantity AS FLOAT) AS quantity,
                    CONVERT(VARCHAR(19), o.last_updated, 120) AS last_updated,
                    i.part_no,
                    i.sap_no,
                    i.part_description,
                    i.material_type,
                    l.location_name,
                    l.location_type
                FROM dbo.INVENTORY_ONHAND o WITH (NOLOCK)
                JOIN dbo.ITEMS i WITH (NOLOCK) ON o.parameter_id = i.item_id
                JOIN dbo.LOCATIONS l WITH (NOLOCK) ON o.location_id = l.location_id
                WHERE o.stock_type IN ('QUALITY_INSPECTION', 'BLOCKED_SCRAP')
                  AND ISNULL(o.quantity, 0) > 0
                ORDER BY o.last_updated DESC, i.part_no ASC
            ";
            $holdRows = $pdo->query($sqlHold)->fetchAll(PDO::FETCH_ASSOC) ?: [];

            $sqlHist = "
                SELECT TOP (50)
                    t.transaction_id,
                    t.parameter_id AS item_id,
                    COALESCE(t.to_location_id, t.from_location_id) AS location_id,
                    t.transaction_type,
                    t.movement_code,
                    t.stock_type,
                    CAST(t.quantity AS FLOAT) AS quantity,
                    t.reference_id,
                    t.notes,
                    CONVERT(VARCHAR(19), t.transaction_timestamp, 120) AS created_at,
                    i.part_no,
                    i.sap_no,
                    l.location_name,
                    COALESCE(NULLIF(u.fullname, ''), u.username, '-') AS actor_name
                FROM dbo.STOCK_TRANSACTIONS t WITH (NOLOCK)
                LEFT JOIN dbo.ITEMS i WITH (NOLOCK) ON t.parameter_id = i.item_id
                LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON COALESCE(t.to_location_id, t.from_location_id) = l.location_id
                LEFT JOIN dbo." . USERS_TABLE . " u WITH (NOLOCK) ON t.created_by_user_id = u.id
                WHERE t.movement_code IN ('321', '551')
                  AND t.transaction_type IN ('QI_RELEASE', 'QI_SCRAP_551')
                ORDER BY t.transaction_id DESC
            ";
            $historyRows = $pdo->query($sqlHist)->fetchAll(PDO::FETCH_ASSOC) ?: [];

            $qiQty = 0.0;
            $blockedQty = 0.0;
            foreach ($holdRows as $r) {
                if ($r['stock_type'] === 'QUALITY_INSPECTION') {
                    $qiQty += (float)$r['quantity'];
                } else {
                    $blockedQty += (float)$r['quantity'];
                }
            }

            qmsJsonSuccess([
                'holds' => $holdRows,
                'history' => $historyRows,
                'summary' => [
                    'hold_sku_count' => count($holdRows),
                    'qi_qty' => $qiQty,
                    'blocked_qty' => $blockedQty,
                    'recent_releases' => count($historyRows),
                ],
            ], 'Loaded QM Hold balances');
            break;
        }

        case 'release': {
            requireQmsAccess(['manage_qms'], ['admin', 'creator', 'manager', 'qa', 'qc']);

            $itemId = parseQmsPositiveInt($input['item_id'] ?? null, 'รหัสสินค้า (Item)');
            $locationId = parseQmsPositiveInt($input['location_id'] ?? null, 'รหัสคลัง/จุดเก็บ (Location)');
            $sourceType = strtoupper(trim((string)($input['source_stock_type'] ?? '')));
            $disposition = strtoupper(trim((string)($input['disposition'] ?? '')));
            $qty = (float)($input['qty'] ?? 0);
            $reason = mb_substr(trim((string)($input['reason'] ?? '')), 0, 300, 'UTF-8');
            $password = (string)($input['password'] ?? '');

            if (!in_array($sourceType, ['QUALITY_INSPECTION', 'BLOCKED_SCRAP'], true)) {
                qmsJsonError('ประเภทสต็อกต้นทางต้องเป็น QUALITY_INSPECTION หรือ BLOCKED_SCRAP', 400);
            }
            if (!in_array($disposition, ['RELEASE_321', 'SCRAP_551'], true)) {
                qmsJsonError('คำสั่งจัดการต้องเป็น RELEASE_321 หรือ SCRAP_551', 400);
            }
            if (!is_finite($qty) || $qty <= 0) {
                qmsJsonError('จำนวนที่ดำเนินการต้องมากกว่า 0', 400);
            }
            if ($reason === '') {
                qmsJsonError('กรุณาระบุเหตุผล/ผลการตรวจสอบคุณภาพก่อนยืนยัน', 400);
            }
            if ($password === '') {
                qmsJsonError('กรุณากรอกรหัสผ่านเพื่อลงนามอิเล็กทรอนิกส์ (E-Signature)', 400);
            }

            // E-Signature Password Re-Authentication (21 CFR Part 11 / ISO 27001)
            $stmtAuth = $pdo->prepare('SELECT password, is_active FROM dbo.' . USERS_TABLE . ' WITH (NOLOCK) WHERE id = ?');
            $stmtAuth->execute([$userId]);
            $userRow = $stmtAuth->fetch(PDO::FETCH_ASSOC);
            if (!$userRow || (int)($userRow['is_active'] ?? 1) !== 1 || !password_verify($password, (string)$userRow['password'])) {
                writeLog(
                    $pdo,
                    'E_SIGN_FAILED',
                    'QM_HOLD_RELEASE',
                    "{$itemId}_{$locationId}",
                    null,
                    ['disposition' => $disposition, 'qty' => $qty],
                    "Failed E-Signature verification by {$actor}"
                );
                qmsJsonError('รหัสผ่านยืนยันตัวตน (E-Signature) ไม่ถูกต้อง', 403);
            }

            $pdo->beginTransaction();

            $balStmt = $pdo->prepare("
                SELECT TOP 1 CAST(quantity AS FLOAT) AS qty
                FROM dbo.INVENTORY_ONHAND WITH (UPDLOCK, ROWLOCK)
                WHERE parameter_id = ? AND location_id = ? AND stock_type = ?
            ");
            $balStmt->execute([$itemId, $locationId, $sourceType]);
            $currentQty = (float)($balStmt->fetchColumn() ?: 0);

            if ($currentQty <= 0 || $qty > $currentQty + 0.0001) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                qmsJsonError("ยอดคงเหลือในถัง {$sourceType} ไม่เพียงพอ (คงเหลือ {$currentQty})", 409);
            }

            $refNo = 'QM-' . ($disposition === 'RELEASE_321' ? '321' : '551') . '-' . date('YmdHis');
            $movementCode = $disposition === 'RELEASE_321' ? '321' : '551';
            $txnType = $disposition === 'RELEASE_321' ? 'QI_RELEASE' : 'QI_SCRAP_551';

            // 1. Deduct from Hold/Blocked bucket
            $spDeduct = $pdo->prepare('EXEC dbo.sp_UpdateOnhandBalance @item_id = ?, @location_id = ?, @quantity_to_change = ?, @stock_type = ?');
            $spDeduct->execute([$itemId, $locationId, -$qty, $sourceType]);

            // 2. If 321 Release -> add to UNRESTRICTED
            $targetStockType = $sourceType;
            if ($disposition === 'RELEASE_321') {
                $targetStockType = 'UNRESTRICTED';
                $spAdd = $pdo->prepare('EXEC dbo.sp_UpdateOnhandBalance @item_id = ?, @location_id = ?, @quantity_to_change = ?, @stock_type = ?');
                $spAdd->execute([$itemId, $locationId, $qty, 'UNRESTRICTED']);
            }

            // 3. Log immutable stock movement
            $noteText = "[E-SIGN:{$actor}] {$reason} (from {$sourceType})";
            $stmtTxn = $pdo->prepare("
                INSERT INTO dbo.STOCK_TRANSACTIONS (
                    parameter_id, from_location_id, to_location_id, transaction_type, movement_code, stock_type,
                    quantity, reference_id, notes, created_by_user_id, transaction_timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE())
            ");
            $stmtTxn->execute([
                $itemId,
                $locationId,
                $disposition === 'RELEASE_321' ? $locationId : null,
                $txnType,
                $movementCode,
                $targetStockType,
                $disposition === 'RELEASE_321' ? $qty : -$qty,
                $refNo,
                $noteText,
                $userId,
            ]);

            // 4. Write immutable SYSTEM_LOGS audit trail
            writeLog(
                $pdo,
                'E_SIGN_RELEASE',
                'QM_HOLD_RELEASE',
                $refNo,
                ['item_id' => $itemId, 'location_id' => $locationId, 'stock_type' => $sourceType, 'qty' => $currentQty],
                ['movement_code' => $movementCode, 'disposition' => $disposition, 'released_qty' => $qty, 'remaining_qty' => $currentQty - $qty, 'reason' => $reason],
                "QM Hold {$movementCode} signed by {$actor}"
            );

            $pdo->commit();

            qmsJsonSuccess([
                'reference_id' => $refNo,
                'movement_code' => $movementCode,
                'released_qty' => $qty,
            ], $disposition === 'RELEASE_321' ? "ปลดล็อกเข้าคลังปกติ (321) จำนวน {$qty} สำเร็จ" : "ยืนยันตัดของเสีย (551) จำนวน {$qty} สำเร็จ");
            break;
        }

        default:
            qmsJsonError('Unknown action: ' . $action, 400);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    writeErrorLog($pdo ?? null, 'QM_HOLD_RELEASE_ERROR', $e->getMessage(), ['action' => $action ?? '']);
    qmsJsonError('เกิดข้อผิดพลาด: ' . $e->getMessage(), 500);
}
