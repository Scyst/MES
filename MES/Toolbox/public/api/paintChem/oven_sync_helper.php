<?php
// Toolbox/public/api/paintChem/oven_sync_helper.php
// Reusable helper to aggregate 10-second OCR telemetry from dbo.PAINT_OVEN_LOG
// into 2-hour PaintChem Check Sheet slots (Stations 10 & 11) without overwriting manual entries.

const OVEN_SYNC_SLOTS = [
    'DAY' => [
        '08:00-09:00' => [0, '08:00:00', 0, '09:00:00'],
        '10:00-11:00' => [0, '10:00:00', 0, '11:00:00'],
        '13:00-14:00' => [0, '13:00:00', 0, '14:00:00'],
        '15:00-16:00' => [0, '15:00:00', 0, '16:00:00'],
        '17:30-18:30' => [0, '17:30:00', 0, '18:30:00'],
        '19:30-20:30' => [0, '19:30:00', 0, '20:30:00'],
    ],
    'NIGHT' => [
        '20:00-22:00' => [0, '20:00:00', 0, '22:00:00'],
        '22:00-00:00' => [0, '22:00:00', 1, '00:00:00'],
        '01:00-03:00' => [1, '01:00:00', 1, '03:00:00'],
        '03:00-05:00' => [1, '03:00:00', 1, '05:00:00'],
        '05:30-07:00' => [1, '05:30:00', 1, '07:00:00'],
        '07:00-08:00' => [1, '07:00:00', 1, '08:00:00'],
    ],
];

function resolveOvenSyncUserId(PDO $pdo, ?int $preferredUserId = null): int {
    if ($preferredUserId && $preferredUserId > 0) {
        return $preferredUserId;
    }
    $id = $pdo->query("SELECT TOP 1 id FROM dbo.USERS WITH (NOLOCK) ORDER BY id ASC")->fetchColumn();
    return $id ? (int)$id : 1;
}

function isOvenValueOutOfRange(string $paramKey, ?float $val): int {
    if ($val === null) return 0;
    $specs = [
        'BakeOvenTemp'  => [175.0, 220.0],
        'DryOvenTemp'   => [175.0, 220.0],
        'ConveyorSpeed' => [2.5,   5.0],
    ];
    if (!isset($specs[$paramKey])) return 0;
    [$min, $max] = $specs[$paramKey];
    return ($val < $min || $val > $max) ? 1 : 0;
}

/**
 * Syncs PAINT_OVEN_LOG readings for a single (logDate, shift) into PAINT_CHEM_SHEET_HEADER & PAINT_CHEM_LOG.
 * Only fills missing (NULL) values; never overwrites manual entries or SUBMITTED/APPROVED sheets.
 */
function syncOvenDataForShift(PDO $pdo, string $logDate, string $shift, ?int $userId = null): array {
    $shift = strtoupper($shift);
    if (!isset(OVEN_SYNC_SLOTS[$shift]) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $logDate)) {
        return ['synced_slots' => 0, 'updated_params' => 0, 'skipped' => 'invalid_args'];
    }

    $nextDate = date('Y-m-d', strtotime($logDate . ' +1 day'));
    $rangeStart = $shift === 'DAY' ? "$logDate 08:00:00" : "$logDate 20:00:00";
    $rangeEnd   = $shift === 'DAY' ? "$logDate 20:30:00" : "$nextDate 08:00:00";
    $nowStr     = date('Y-m-d H:i:s');

    if ($rangeStart > $nowStr) {
        return ['synced_slots' => 0, 'updated_params' => 0, 'skipped' => 'future_shift'];
    }

    // Fetch all raw telemetry for this shift in a single query
    $stmtRaw = $pdo->prepare("
        SELECT
            CONVERT(VARCHAR(19), ts, 120) AS ts_str,
            baking_oven_room_pv,
            dryoff_oven_room_pv,
            line_speed
        FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
        WHERE ts >= ? AND ts <= ?
        ORDER BY ts ASC
    ");
    $stmtRaw->execute([$rangeStart, $rangeEnd]);
    $rawRows = $stmtRaw->fetchAll(PDO::FETCH_ASSOC);

    if (empty($rawRows)) {
        return ['synced_slots' => 0, 'updated_params' => 0, 'skipped' => 'no_telemetry'];
    }

    // Aggregate per time_slot
    $slotAggs = [];
    foreach (OVEN_SYNC_SLOTS[$shift] as $slotName => [$d1, $t1, $d2, $t2]) {
        $sDate = $d1 === 0 ? $logDate : $nextDate;
        $eDate = $d2 === 0 ? $logDate : $nextDate;
        $sTs = "$sDate $t1";
        $eTs = "$eDate $t2";
        if ($sTs > $nowStr) continue;

        $bakeRun = []; $bakeAll = [];
        $dryRun  = []; $dryAll  = [];
        $spdRun  = [];

        foreach ($rawRows as $r) {
            $ts = $r['ts_str'];
            if ($ts < $sTs || $ts > $eTs) continue;

            $spd = $r['line_speed'] !== null ? (float)$r['line_speed'] : null;
            $isRun = ($spd !== null && $spd >= 0.1 && $spd <= 10.0);
            if ($isRun) $spdRun[] = $spd;

            if ($r['baking_oven_room_pv'] !== null) {
                $b = (float)$r['baking_oven_room_pv'];
                if ($b >= 20 && $b <= 400) {
                    $bakeAll[] = $b;
                    if ($isRun) $bakeRun[] = $b;
                }
            }
            if ($r['dryoff_oven_room_pv'] !== null) {
                $d = (float)$r['dryoff_oven_room_pv'];
                if ($d >= 20 && $d <= 400) {
                    $dryAll[] = $d;
                    if ($isRun) $dryRun[] = $d;
                }
            }
        }

        $bList = count($bakeRun) > 0 ? $bakeRun : $bakeAll;
        $dList = count($dryRun)  > 0 ? $dryRun  : $dryAll;

        $avgBake  = count($bList)  > 0 ? round(array_sum($bList) / count($bList), 1) : null;
        $avgDry   = count($dList)  > 0 ? round(array_sum($dList) / count($dList), 1) : null;
        $avgSpeed = count($spdRun) > 0 ? round(array_sum($spdRun) / count($spdRun), 2) : null;

        if ($avgBake !== null || $avgDry !== null || $avgSpeed !== null) {
            $slotAggs[$slotName] = [
                'BakeOvenTemp'  => $avgBake,
                'DryOvenTemp'   => $avgDry,
                'ConveyorSpeed' => $avgSpeed,
            ];
        }
    }

    if (empty($slotAggs)) {
        return ['synced_slots' => 0, 'updated_params' => 0, 'skipped' => 'no_valid_slot_samples'];
    }

    $actorId = resolveOvenSyncUserId($pdo, $userId);
    $syncedSlots = 0;
    $updatedParams = 0;

    $ownTx = !$pdo->inTransaction();
    if ($ownTx) $pdo->beginTransaction();

    try {
        // Check existing header
        $stmtH = $pdo->prepare("
            SELECT header_id, status, bake_oven_temp, dry_oven_temp, conveyor_speed
            FROM dbo.PAINT_CHEM_SHEET_HEADER
            WHERE log_date = ? AND shift = ?
        ");
        $stmtH->execute([$logDate, $shift]);
        $header = $stmtH->fetch(PDO::FETCH_ASSOC);

        if ($header && in_array($header['status'], ['SUBMITTED', 'APPROVED'], true)) {
            if ($ownTx) $pdo->rollBack();
            return ['synced_slots' => 0, 'updated_params' => 0, 'skipped' => 'locked_sheet'];
        }

        if (!$header) {
            $stmtInsH = $pdo->prepare("
                INSERT INTO dbo.PAINT_CHEM_SHEET_HEADER (log_date, shift, status, prepared_by, created_at, updated_at)
                VALUES (?, ?, 'DRAFT', ?, GETDATE(), GETDATE())
            ");
            $stmtInsH->execute([$logDate, $shift, $actorId]);
            $headerId = (int)$pdo->lastInsertId();
            if ($headerId <= 0) {
                $stmtGetId = $pdo->prepare("SELECT header_id FROM dbo.PAINT_CHEM_SHEET_HEADER WHERE log_date = ? AND shift = ?");
                $stmtGetId->execute([$logDate, $shift]);
                $headerId = (int)$stmtGetId->fetchColumn();
            }
            $header = ['header_id' => $headerId, 'bake_oven_temp' => null, 'dry_oven_temp' => null, 'conveyor_speed' => null];
        } else {
            $headerId = (int)$header['header_id'];
        }

        // Fetch existing station 10 & 11 logs for this header
        $stmtEx = $pdo->prepare("
            SELECT time_slot, station_no, parameter_key, before_value, note
            FROM dbo.PAINT_CHEM_LOG
            WHERE header_id = ? AND station_no IN (10, 11)
        ");
        $stmtEx->execute([$headerId]);
        $existingMap = [];
        foreach ($stmtEx->fetchAll(PDO::FETCH_ASSOC) as $ex) {
            $existingMap[$ex['time_slot'] . '|' . $ex['station_no'] . '|' . $ex['parameter_key']] = [
                'val'  => $ex['before_value'],
                'note' => (string)($ex['note'] ?? ''),
            ];
        }

        $stmtMerge = $pdo->prepare("
            MERGE dbo.PAINT_CHEM_LOG AS target
            USING (SELECT ? AS header_id, ? AS time_slot, ? AS station_no, ? AS parameter_key) AS src
               ON target.header_id = src.header_id
              AND target.time_slot = src.time_slot
              AND target.station_no = src.station_no
              AND target.parameter_key = src.parameter_key
            WHEN MATCHED AND (target.before_value IS NULL OR target.note = 'AUTO_OCR_SYNC') THEN
                UPDATE SET
                    before_value = ?,
                    is_out_of_range = ?,
                    recorded_by = ?,
                    recorded_at = GETDATE(),
                    note = 'AUTO_OCR_SYNC'
            WHEN NOT MATCHED THEN
                INSERT (header_id, time_slot, station_no, parameter_key, before_value, is_out_of_range, recorded_by, recorded_at, note)
                VALUES (?, ?, ?, ?, ?, ?, ?, GETDATE(), 'AUTO_OCR_SYNC');
        ");

        $bakeHdrVals = [];
        $dryHdrVals  = [];
        $spdHdrVals  = [];

        foreach ($slotAggs as $slotName => $vals) {
            $slotChanged = false;
            $targets = [
                [10, 'BakeOvenTemp',  $vals['BakeOvenTemp']],
                [10, 'DryOvenTemp',   $vals['DryOvenTemp']],
                [11, 'ConveyorSpeed', $vals['ConveyorSpeed']],
            ];

            if ($vals['BakeOvenTemp']  !== null) $bakeHdrVals[] = $vals['BakeOvenTemp'];
            if ($vals['DryOvenTemp']   !== null) $dryHdrVals[]  = $vals['DryOvenTemp'];
            if ($vals['ConveyorSpeed'] !== null) $spdHdrVals[]  = $vals['ConveyorSpeed'];

            foreach ($targets as [$stn, $pKey, $val]) {
                if ($val === null) continue;
                $mapKey = "$slotName|$stn|$pKey";
                $ex = $existingMap[$mapKey] ?? null;
                if ($ex && $ex['val'] !== null && $ex['note'] !== 'AUTO_OCR_SYNC') {
                    continue; // Preserve human-edited values
                }
                if ($ex && $ex['note'] === 'AUTO_OCR_SYNC' && abs((float)$ex['val'] - (float)$val) < 0.005) {
                    continue; // Already up to date
                }
                $oor = isOvenValueOutOfRange($pKey, $val);
                $stmtMerge->execute([
                    $headerId, $slotName, $stn, $pKey,
                    $val, $oor, $actorId,
                    $headerId, $slotName, $stn, $pKey, $val, $oor, $actorId,
                ]);
                $updatedParams++;
                $slotChanged = true;
            }
            if ($slotChanged) $syncedSlots++;
        }

        // Fill header summary columns if currently NULL
        $updBake = $header['bake_oven_temp'] === null && count($bakeHdrVals) > 0 ? round(array_sum($bakeHdrVals) / count($bakeHdrVals), 1) : null;
        $updDry  = $header['dry_oven_temp']  === null && count($dryHdrVals)  > 0 ? round(array_sum($dryHdrVals)  / count($dryHdrVals),  1) : null;
        $updSpd  = $header['conveyor_speed'] === null && count($spdHdrVals)  > 0 ? round(array_sum($spdHdrVals)  / count($spdHdrVals),  2) : null;

        if ($updBake !== null || $updDry !== null || $updSpd !== null || $updatedParams > 0) {
            $stmtUpdH = $pdo->prepare("
                UPDATE dbo.PAINT_CHEM_SHEET_HEADER
                SET bake_oven_temp = COALESCE(bake_oven_temp, ?),
                    dry_oven_temp  = COALESCE(dry_oven_temp, ?),
                    conveyor_speed = COALESCE(conveyor_speed, ?),
                    updated_at     = GETDATE()
                WHERE header_id = ?
            ");
            $stmtUpdH->execute([$updBake, $updDry, $updSpd, $headerId]);
        }

        if ($ownTx) $pdo->commit();
        return ['synced_slots' => $syncedSlots, 'updated_params' => $updatedParams, 'header_id' => $headerId];
    } catch (Exception $e) {
        if ($ownTx && $pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
