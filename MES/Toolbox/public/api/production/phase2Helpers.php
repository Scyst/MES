<?php
/**
 * Phase 2 Shared Helpers for Production APIs:
 *   - Auto-Draft QMS_CASES + QMS_NCR when HOLD/SCRAP exceeds threshold (with deduplication)
 *   - Record RM-to-FG Genealogy links (PRODUCTION_GENEALOGY)
 *   - Read MES_SYSTEM_CONFIG safely (graceful fallback if Phase 2 migration not yet run)
 */

function mesGetConfig(PDO $pdo, string $key, string $default): string {
    try {
        $exists = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.MES_SYSTEM_CONFIG', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
        if ($exists === 0) return $default;
        $stmt = $pdo->prepare("SELECT config_value FROM dbo.MES_SYSTEM_CONFIG WITH (NOLOCK) WHERE config_key = ?");
        $stmt->execute([$key]);
        $val = $stmt->fetchColumn();
        return ($val !== false && trim((string)$val) !== '') ? trim((string)$val) : $default;
    } catch (Throwable $e) {
        return $default;
    }
}

/**
 * Auto-draft QMS_CASES (DRAFT_AUTO) + QMS_NCR when HOLD or SCRAP exceeds configured threshold.
 * Deduplicated per (item_id, lot_no, production_date).
 * Returns generated car_no or null if not triggered / already drafted.
 */
function mesMaybeAutoDraftNcr(PDO $pdo, array $ctx): ?string {
    $countType = strtoupper(trim((string)($ctx['count_type'] ?? '')));
    if (!in_array($countType, ['HOLD', 'SCRAP'], true)) {
        return null;
    }

    $qty = (float)($ctx['quantity'] ?? 0);
    if ($qty <= 0) return null;

    $qtyThreshold = (float)mesGetConfig($pdo, 'AUTO_NCR_HOLD_SCRAP_QTY', '5');
    $pctThreshold = (float)mesGetConfig($pdo, 'AUTO_NCR_HOLD_SCRAP_PCT', '2.0');

    $triggered = ($qty >= $qtyThreshold);
    $jobId = !empty($ctx['job_id']) ? (int)$ctx['job_id'] : null;

    if (!$triggered && $jobId !== null) {
        $jStmt = $pdo->prepare("SELECT target_qty, ISNULL(hold_qty, 0) AS hold_qty, ISNULL(scrap_qty, 0) AS scrap_qty FROM dbo.PRODUCTION_JOBS WITH (NOLOCK) WHERE job_id = ?");
        $jStmt->execute([$jobId]);
        $job = $jStmt->fetch(PDO::FETCH_ASSOC);
        if ($job && (float)$job['target_qty'] > 0) {
            $defectPct = (((float)$job['hold_qty'] + (float)$job['scrap_qty']) / (float)$job['target_qty']) * 100.0;
            if ($defectPct >= $pctThreshold) {
                $triggered = true;
            }
        }
    }

    if (!$triggered) return null;

    $itemId = (int)($ctx['item_id'] ?? 0);
    $lotNo = trim((string)($ctx['lot_no'] ?? ''));
    $prodDate = date('Y-m-d');
    $userId = (int)($ctx['user_id'] ?? 0);
    $username = trim((string)($ctx['username'] ?? 'SYSTEM'));
    $locationName = trim((string)($ctx['location_name'] ?? ''));
    $notes = trim((string)($ctx['notes'] ?? ''));

    // Deduplication check: 1 auto-draft per (item_id, lot_no, production_date)
    $dupStmt = $pdo->prepare("
        SELECT TOP 1 c.car_no
        FROM dbo.QMS_CASES c WITH (NOLOCK)
        JOIN dbo.QMS_NCR n WITH (NOLOCK) ON n.case_id = c.case_id
        WHERE c.item_id = ?
          AND ISNULL(n.lot_no, '') = ?
          AND n.production_date = ?
          AND c.current_status = 'DRAFT_AUTO'
    ");
    $dupStmt->execute([$itemId, $lotNo, $prodDate]);
    $existing = $dupStmt->fetchColumn();
    if ($existing !== false) {
        return null;
    }

    // Fetch item info for QMS_CASES
    $iStmt = $pdo->prepare("SELECT sap_no, part_no, part_description FROM dbo.ITEMS WITH (NOLOCK) WHERE item_id = ?");
    $iStmt->execute([$itemId]);
    $item = $iStmt->fetch(PDO::FETCH_ASSOC) ?: [];
    $productName = trim(($item['sap_no'] ?? '') . ' ' . ($item['part_no'] ?? '') . ' ' . ($item['part_description'] ?? ''));
    if ($productName === '') $productName = 'Item #' . $itemId;

    $carNo = 'NCR-AUTO-' . date('Ym') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));

    $startedTx = false;
    if (!$pdo->inTransaction()) {
        $pdo->beginTransaction();
        $startedTx = true;
    }

    try {
        $cStmt = $pdo->prepare("
            INSERT INTO dbo.QMS_CASES
                (car_no, case_date, customer_name, product_name, item_id, current_status, created_by, issue_by_name, created_at, updated_at)
            VALUES
                (?, GETDATE(), ?, ?, ?, 'DRAFT_AUTO', ?, ?, GETDATE(), GETDATE())
        ");
        $cStmt->execute([
            $carNo,
            'INTERNAL MES',
            mb_substr($productName, 0, 250),
            $itemId > 0 ? $itemId : null,
            $userId > 0 ? $userId : 1,
            mb_substr($username, 0, 100),
        ]);
        $caseId = (int)$pdo->lastInsertId();

        $defectDesc = sprintf(
            '[Auto-Draft MES] %s Qty: %s | Lot: %s | Job: %s | Note: %s',
            $countType,
            $qty,
            $lotNo !== '' ? $lotNo : '-',
            $jobId !== null ? ('#' . $jobId) : '-',
            $notes !== '' ? $notes : '-'
        );

        $nStmt = $pdo->prepare("
            INSERT INTO dbo.QMS_NCR
                (case_id, defect_type, defect_qty, defect_description, production_date, lot_no, product_model, production_line, found_by_type)
            VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $nStmt->execute([
            $caseId,
            $countType === 'SCRAP' ? 'PRODUCTION_SCRAP' : 'PRODUCTION_HOLD',
            $qty,
            $defectDesc,
            $prodDate,
            $lotNo !== '' ? mb_substr($lotNo, 0, 100) : null,
            mb_substr((string)($item['part_no'] ?? ''), 0, 100) ?: null,
            mb_substr($locationName, 0, 50) ?: null,
            'MES_AUTO_GATE',
        ]);

        if ($startedTx) {
            $pdo->commit();
        }
        return $carNo;
    } catch (Throwable $e) {
        if ($startedTx && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[MES Auto-NCR] Failed: ' . $e->getMessage());
        return null;
    }
}

/**
 * Link scanned RM Serial Tags / RM Lots to an FG production transaction in PRODUCTION_GENEALOGY.
 */
function mesLinkGenealogyTags(PDO $pdo, array $ctx, array $rmTags): int {
    if (empty($rmTags)) return 0;
    try {
        $exists = (int)$pdo->query("SELECT CASE WHEN OBJECT_ID('dbo.PRODUCTION_GENEALOGY', 'U') IS NOT NULL THEN 1 ELSE 0 END")->fetchColumn();
        if ($exists === 0) return 0;
    } catch (Throwable $e) {
        return 0;
    }

    $inserted = 0;
    $insStmt = $pdo->prepare("
        INSERT INTO dbo.PRODUCTION_GENEALOGY
            (fg_transaction_id, job_id, sap_order_no, fg_item_id, fg_lot_no,
             rm_item_id, rm_lot_no, rm_serial_tag, rm_tag_id, consumed_qty,
             location_id, machine_id, work_center_code, operator_id, staged_at)
        VALUES
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE())
    ");

    foreach ($rmTags as $tag) {
        $serial = is_array($tag) ? trim((string)($tag['serial_no'] ?? $tag['rm_serial_tag'] ?? '')) : trim((string)$tag);
        $rmLot  = is_array($tag) ? trim((string)($tag['rm_lot_no'] ?? $tag['lot_no'] ?? '')) : '';
        $rmItemId = is_array($tag) ? (int)($tag['item_id'] ?? $tag['rm_item_id'] ?? 0) : 0;
        $rmTagId  = is_array($tag) && !empty($tag['tag_id']) ? (int)$tag['tag_id'] : null;
        $qty = is_array($tag) && isset($tag['consumed_qty']) ? (float)$tag['consumed_qty'] : (float)($ctx['quantity'] ?? 1);

        if ($serial !== '' && ($rmItemId <= 0 || $rmTagId === null)) {
            $tStmt = $pdo->prepare("SELECT TOP 1 tag_id, item_id, po_number, pallet_no FROM dbo.RM_SERIAL_TAGS WITH (NOLOCK) WHERE serial_no = ?");
            $tStmt->execute([$serial]);
            $found = $tStmt->fetch(PDO::FETCH_ASSOC);
            if ($found) {
                $rmTagId = (int)$found['tag_id'];
                if ($rmItemId <= 0) $rmItemId = (int)$found['item_id'];
                if ($rmLot === '') $rmLot = trim((string)($found['po_number'] ?: $found['pallet_no'] ?: $serial));
            }
        }

        if ($rmItemId <= 0) continue;

        $insStmt->execute([
            !empty($ctx['fg_transaction_id']) ? (int)$ctx['fg_transaction_id'] : null,
            !empty($ctx['job_id']) ? (int)$ctx['job_id'] : null,
            !empty($ctx['sap_order_no']) ? trim((string)$ctx['sap_order_no']) : null,
            (int)($ctx['fg_item_id'] ?? 0),
            mb_substr(trim((string)($ctx['fg_lot_no'] ?? '')), 0, 100),
            $rmItemId,
            $rmLot !== '' ? mb_substr($rmLot, 0, 100) : null,
            $serial !== '' ? mb_substr($serial, 0, 50) : null,
            $rmTagId,
            $qty > 0 ? $qty : 1,
            (int)($ctx['location_id'] ?? 0),
            !empty($ctx['machine_id']) ? (int)$ctx['machine_id'] : null,
            !empty($ctx['work_center_code']) ? trim((string)$ctx['work_center_code']) : null,
            (int)($ctx['operator_id'] ?? 0),
        ]);
        $inserted++;
    }

    return $inserted;
}
