<?php
// Toolbox/public/api/paintChem/get_oven_telemetry.php
// Returns time-bucketed IIoT Oven & Conveyor Speed telemetry from dbo.PAINT_OVEN_LOG.

header('Content-Type: application/json; charset=utf-8');
$origin = $_SERVER['HTTP_ORIGIN'] ?? 'https://oem.sncformer.com';
header("Access-Control-Allow-Origin: $origin");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-CSRF-TOKEN");
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';

$prodToday = date('Y-m-d', time() - 8 * 3600);
$dateFrom  = $_GET['date_from'] ?? date('Y-m-d', strtotime($prodToday . ' -7 days'));
$dateTo    = $_GET['date_to']   ?? $prodToday;
$bucketReq = (int)($_GET['bucket_minutes'] ?? 0);
$shift     = strtoupper(trim((string)($_GET['shift'] ?? '')));

if (!in_array($bucketReq, [0, 2, 5, 15, 60], true)) {
    $bucketReq = 0;
}
if (!in_array($shift, ['', 'DAY', 'NIGHT'], true)) {
    $shift = '';
}

if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'data' => null, 'message' => 'รูปแบบวันที่ไม่ถูกต้อง']);
    exit;
}

try {
    $daysDiff = max(1, (int)round((strtotime($dateTo) - strtotime($dateFrom)) / 86400) + 1);
    if ($bucketReq > 0) {
        $bucketMin = $bucketReq;
    } elseif ($daysDiff <= 1) {
        $bucketMin = 2;
    } elseif ($daysDiff <= 3) {
        $bucketMin = 5;
    } elseif ($daysDiff <= 10) {
        $bucketMin = 15;
    } else {
        $bucketMin = 60;
    }

    $startTs = "$dateFrom 08:00:00";
    $endTs   = date('Y-m-d', strtotime($dateTo . ' +1 day')) . ' 07:59:59';
    $shiftFilter = '';
    if ($shift === 'DAY') {
        $shiftFilter = 'AND DATEPART(HOUR, ts) BETWEEN 8 AND 19';
    } elseif ($shift === 'NIGHT') {
        $shiftFilter = 'AND (DATEPART(HOUR, ts) >= 20 OR DATEPART(HOUR, ts) < 8)';
    }

    // 1. Latest reading (includes age in minutes for stale/offline detection)
    $stmtLatest = $pdo->query("
        SELECT TOP 1
            device_id,
            CONVERT(VARCHAR(19), ts, 120) AS ts_str,
            DATEDIFF(MINUTE, ts, GETDATE()) AS age_minutes,
            baking_oven_room_pv, baking_oven_room_sv,
            baking_exchanger_room_pv, baking_exchanger_room_sv,
            line_speed,
            dryoff_oven_room_pv, dryoff_oven_room_sv,
            dryoff_exchanger_room_pv, dryoff_exchanger_room_sv
        FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
        ORDER BY ts DESC
    ");
    $latest = $stmtLatest->fetch(PDO::FETCH_ASSOC) ?: null;

    // 2. Overall KPI weighted equally by uniform 5-minute time buckets
    // Prevents recent 10-second rows (8,640/day) from outweighing older compacted 5-min rows (288/day) 30:1.
    $stmtKpi = $pdo->prepare("
        ;WITH Bucket5 AS (
            SELECT
                (DATEDIFF(MINUTE, '2026-01-01', ts) / 5) AS b5,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN 1.0 ELSE 0.0 END) AS run_ratio,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN CAST(line_speed AS FLOAT) END) AS avg_speed,
                MIN(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN line_speed END) AS min_speed,
                MAX(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN line_speed END) AS max_speed,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 AND baking_oven_room_pv BETWEEN 20 AND 400 THEN CAST(baking_oven_room_pv AS FLOAT) END) AS avg_bake_pv,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 AND dryoff_oven_room_pv BETWEEN 20 AND 400 THEN CAST(dryoff_oven_room_pv AS FLOAT) END) AS avg_dry_pv,
                MAX(CASE WHEN baking_exchanger_room_pv BETWEEN 20 AND 600 THEN baking_exchanger_room_pv END) AS max_bake_exch,
                MAX(CASE WHEN dryoff_exchanger_room_pv BETWEEN 20 AND 650 THEN dryoff_exchanger_room_pv END) AS max_dry_exch,
                COUNT(*) AS raw_samples,
                SUM(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN 1 ELSE 0 END) AS raw_running,
                SUM(CASE WHEN line_speed IS NULL OR baking_oven_room_pv IS NULL OR dryoff_oven_room_pv IS NULL THEN 1 ELSE 0 END) AS raw_nulls
            FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
            WHERE ts BETWEEN ? AND ? {$shiftFilter}
            GROUP BY (DATEDIFF(MINUTE, '2026-01-01', ts) / 5)
        ),
        Marked AS (
            SELECT
                *,
                CASE WHEN run_ratio < 0.5 THEN 1 ELSE 0 END AS is_stopped,
                LAG(CASE WHEN run_ratio < 0.5 THEN 1 ELSE 0 END) OVER (ORDER BY b5) AS prev_stopped,
                LAG(b5) OVER (ORDER BY b5) AS prev_b5
            FROM Bucket5
        )
        SELECT
            COUNT(*) AS total_buckets,
            SUM(run_ratio) AS running_buckets,
            SUM(raw_samples) AS total_samples,
            SUM(raw_running) AS running_samples,
            SUM(raw_nulls) AS ocr_null_samples,
            AVG(avg_speed) AS avg_speed,
            MIN(min_speed) AS min_speed,
            MAX(max_speed) AS max_speed,
            AVG(avg_bake_pv) AS avg_bake_pv,
            AVG(avg_dry_pv) AS avg_dry_pv,
            MAX(max_bake_exch) AS max_bake_exch,
            MAX(max_dry_exch) AS max_dry_exch,
            SUM(CASE WHEN is_stopped = 1 AND (prev_stopped IS NULL OR prev_stopped = 0 OR b5 - prev_b5 > 1) THEN 1 ELSE 0 END) AS stop_count,
            ROUND(SUM(1.0 - run_ratio) * 5.0, 1) AS total_stop_minutes
        FROM Marked
    ");
    $stmtKpi->execute([$startTs, $endTs]);
    $kpiRaw = $stmtKpi->fetch(PDO::FETCH_ASSOC) ?: [];

    $totalBuckets     = (int)($kpiRaw['total_buckets'] ?? 0);
    $runningBuckets   = (float)($kpiRaw['running_buckets'] ?? 0);
    $totalSamples     = (int)($kpiRaw['total_samples'] ?? 0);
    $runningSamples   = (int)($kpiRaw['running_samples'] ?? 0);
    $nullSamples      = (int)($kpiRaw['ocr_null_samples'] ?? 0);
    $stopCount        = (int)($kpiRaw['stop_count'] ?? 0);
    $totalStopMinutes = $kpiRaw['total_stop_minutes'] !== null ? round((float)$kpiRaw['total_stop_minutes'], 1) : 0.0;

    $kpi = [
        'totalBuckets'     => $totalBuckets,
        'totalHours'       => round(($totalBuckets * 5.0) / 60.0, 1),
        'totalSamples'     => $totalSamples,
        'runningSamples'   => $runningSamples,
        'runningPct'       => $totalBuckets > 0 ? round(($runningBuckets / $totalBuckets) * 100, 1) : 0,
        'runningHours'     => round(($runningBuckets * 5.0) / 60.0, 1),
        'stopCount'        => $stopCount,
        'totalStopMinutes' => $totalStopMinutes,
        'totalStopHours'   => round($totalStopMinutes / 60.0, 1),
        'avgStopMinutes'   => $stopCount > 0 ? round($totalStopMinutes / $stopCount, 1) : 0,
        'ocrNullSamples'   => $nullSamples,
        'ocrSuccessPct'    => $totalSamples > 0 ? round((($totalSamples - $nullSamples) / $totalSamples) * 100, 1) : 100,
        'avgSpeed'         => $kpiRaw['avg_speed'] !== null ? round((float)$kpiRaw['avg_speed'], 2) : null,
        'minSpeed'         => $kpiRaw['min_speed'] !== null ? round((float)$kpiRaw['min_speed'], 2) : null,
        'maxSpeed'         => $kpiRaw['max_speed'] !== null ? round((float)$kpiRaw['max_speed'], 2) : null,
        'avgBakePv'        => $kpiRaw['avg_bake_pv'] !== null ? round((float)$kpiRaw['avg_bake_pv'], 1) : null,
        'avgDryPv'         => $kpiRaw['avg_dry_pv'] !== null ? round((float)$kpiRaw['avg_dry_pv'], 1) : null,
        'maxBakeExch'      => $kpiRaw['max_bake_exch'] !== null ? (int)$kpiRaw['max_bake_exch'] : null,
        'maxDryExch'       => $kpiRaw['max_dry_exch'] !== null ? (int)$kpiRaw['max_dry_exch'] : null,
        'bucketMinutes'    => $bucketMin,
        'workdayWindow'    => "$startTs ~ $endTs",
    ];

    // 3. Time-bucketed series (CTE avoids SQL Server pdo_sqlsrv GROUP BY param mismatch)
    $stmtSeries = $pdo->prepare("
        ;WITH Bucketed AS (
            SELECT
                (DATEDIFF(MINUTE, '2026-01-01', ts) / {$bucketMin}) AS b_idx,
                line_speed,
                baking_oven_room_pv, baking_oven_room_sv,
                baking_exchanger_room_pv, baking_exchanger_room_sv,
                dryoff_oven_room_pv, dryoff_oven_room_sv,
                dryoff_exchanger_room_pv, dryoff_exchanger_room_sv
            FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
            WHERE ts BETWEEN ? AND ? {$shiftFilter}
        )
        SELECT
            CONVERT(VARCHAR(16), DATEADD(MINUTE, b_idx * {$bucketMin}, '2026-01-01'), 120) AS bucket_ts,
            ROUND(AVG(CASE WHEN line_speed <= 10 THEN CAST(line_speed AS FLOAT) END), 2) AS line_speed,
            ROUND(AVG(CASE WHEN baking_oven_room_pv BETWEEN 20 AND 400 THEN CAST(baking_oven_room_pv AS FLOAT) END), 1) AS bake_pv,
            ROUND(AVG(CASE WHEN baking_oven_room_sv BETWEEN 20 AND 400 THEN CAST(baking_oven_room_sv AS FLOAT) END), 1) AS bake_sv,
            ROUND(AVG(CASE WHEN baking_exchanger_room_pv BETWEEN 20 AND 600 THEN CAST(baking_exchanger_room_pv AS FLOAT) END), 1) AS bake_exch_pv,
            ROUND(AVG(CASE WHEN baking_exchanger_room_sv BETWEEN 20 AND 600 THEN CAST(baking_exchanger_room_sv AS FLOAT) END), 1) AS bake_exch_sv,
            ROUND(AVG(CASE WHEN dryoff_oven_room_pv BETWEEN 20 AND 400 THEN CAST(dryoff_oven_room_pv AS FLOAT) END), 1) AS dry_pv,
            ROUND(AVG(CASE WHEN dryoff_oven_room_sv BETWEEN 20 AND 400 THEN CAST(dryoff_oven_room_sv AS FLOAT) END), 1) AS dry_sv,
            ROUND(AVG(CASE WHEN dryoff_exchanger_room_pv BETWEEN 20 AND 650 THEN CAST(dryoff_exchanger_room_pv AS FLOAT) END), 1) AS dry_exch_pv,
            ROUND(AVG(CASE WHEN dryoff_exchanger_room_sv BETWEEN 20 AND 650 THEN CAST(dryoff_exchanger_room_sv AS FLOAT) END), 1) AS dry_exch_sv,
            COUNT(*) AS sample_count
        FROM Bucketed
        GROUP BY b_idx
        ORDER BY b_idx ASC
    ");
    $stmtSeries->execute([$startTs, $endTs]);
    $rawSeries = $stmtSeries->fetchAll(PDO::FETCH_ASSOC);

    $series = [];
    foreach ($rawSeries as $row) {
        $t = strtotime($row['bucket_ts']);
        $series[] = [
            'ts'           => date('Y-m-d H:i', $t),
            'label'        => $daysDiff <= 1 ? date('H:i', $t) : date('d/m H:i', $t),
            'line_speed'   => $row['line_speed']   !== null ? (float)$row['line_speed']   : null,
            'bake_pv'      => $row['bake_pv']      !== null ? (float)$row['bake_pv']      : null,
            'bake_sv'      => $row['bake_sv']      !== null ? (float)$row['bake_sv']      : null,
            'bake_exch_pv' => $row['bake_exch_pv'] !== null ? (float)$row['bake_exch_pv'] : null,
            'bake_exch_sv' => $row['bake_exch_sv'] !== null ? (float)$row['bake_exch_sv'] : null,
            'dry_pv'       => $row['dry_pv']       !== null ? (float)$row['dry_pv']       : null,
            'dry_sv'       => $row['dry_sv']       !== null ? (float)$row['dry_sv']       : null,
            'dry_exch_pv'  => $row['dry_exch_pv']  !== null ? (float)$row['dry_exch_pv']  : null,
            'dry_exch_sv'  => $row['dry_exch_sv']  !== null ? (float)$row['dry_exch_sv']  : null,
            'samples'      => (int)$row['sample_count'],
        ];
    }

    // 4. Daily breakdown (time-weighted via 5-min buckets)
    $stmtDaily = $pdo->prepare("
        ;WITH DailyBucket5 AS (
            SELECT
                CONVERT(VARCHAR(10), CAST(DATEADD(HOUR, -8, ts) AS DATE), 120) AS log_date,
                (DATEDIFF(MINUTE, '2026-01-01', ts) / 5) AS b5,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN 1.0 ELSE 0.0 END) AS run_ratio,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN CAST(line_speed AS FLOAT) END) AS avg_speed,
                MIN(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 AND baking_oven_room_pv BETWEEN 20 AND 400 THEN baking_oven_room_pv END) AS min_bake_pv,
                MAX(CASE WHEN baking_oven_room_pv BETWEEN 20 AND 400 THEN baking_oven_room_pv END) AS max_bake_pv,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 AND baking_oven_room_pv BETWEEN 20 AND 400 THEN CAST(baking_oven_room_pv AS FLOAT) END) AS avg_bake_pv,
                MIN(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 AND dryoff_oven_room_pv BETWEEN 20 AND 400 THEN dryoff_oven_room_pv END) AS min_dry_pv,
                MAX(CASE WHEN dryoff_oven_room_pv BETWEEN 20 AND 400 THEN dryoff_oven_room_pv END) AS max_dry_pv,
                AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 AND dryoff_oven_room_pv BETWEEN 20 AND 400 THEN CAST(dryoff_oven_room_pv AS FLOAT) END) AS avg_dry_pv,
                MAX(CASE WHEN baking_exchanger_room_pv BETWEEN 20 AND 600 THEN baking_exchanger_room_pv END) AS max_bake_exch,
                MAX(CASE WHEN dryoff_exchanger_room_pv BETWEEN 20 AND 650 THEN dryoff_exchanger_room_pv END) AS max_dry_exch,
                COUNT(*) AS raw_samples,
                SUM(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN 1 ELSE 0 END) AS raw_running,
                SUM(CASE WHEN line_speed IS NULL OR baking_oven_room_pv IS NULL OR dryoff_oven_room_pv IS NULL THEN 1 ELSE 0 END) AS raw_nulls
            FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
            WHERE ts BETWEEN ? AND ? {$shiftFilter}
            GROUP BY CONVERT(VARCHAR(10), CAST(DATEADD(HOUR, -8, ts) AS DATE), 120), (DATEDIFF(MINUTE, '2026-01-01', ts) / 5)
        ),
        DailyMarked AS (
            SELECT
                *,
                CASE WHEN run_ratio < 0.5 THEN 1 ELSE 0 END AS is_stopped,
                LAG(CASE WHEN run_ratio < 0.5 THEN 1 ELSE 0 END) OVER (PARTITION BY log_date ORDER BY b5) AS prev_stopped,
                LAG(b5) OVER (PARTITION BY log_date ORDER BY b5) AS prev_b5
            FROM DailyBucket5
        )
        SELECT
            log_date,
            SUM(raw_samples) AS total_samples,
            SUM(raw_running) AS running_samples,
            SUM(raw_nulls) AS null_samples,
            ROUND(COUNT(*) * 5.0 / 60.0, 2) AS span_hours,
            ROUND((SUM(run_ratio) / NULLIF(COUNT(*), 0)) * 100.0, 1) AS running_pct,
            ROUND(SUM(run_ratio) * 5.0 / 60.0, 1) AS running_hours,
            ROUND(AVG(avg_speed), 2) AS avg_speed,
            MIN(min_bake_pv) AS min_bake_pv,
            MAX(max_bake_pv) AS max_bake_pv,
            ROUND(AVG(avg_bake_pv), 1) AS avg_bake_pv,
            MIN(min_dry_pv) AS min_dry_pv,
            MAX(max_dry_pv) AS max_dry_pv,
            ROUND(AVG(avg_dry_pv), 1) AS avg_dry_pv,
            MAX(max_bake_exch) AS max_bake_exch,
            MAX(max_dry_exch) AS max_dry_exch,
            SUM(CASE WHEN is_stopped = 1 AND (prev_stopped IS NULL OR prev_stopped = 0 OR b5 - prev_b5 > 1) THEN 1 ELSE 0 END) AS stop_count,
            ROUND(SUM(1.0 - run_ratio) * 5.0, 1) AS stop_minutes
        FROM DailyMarked
        GROUP BY log_date
        ORDER BY log_date DESC
    ");
    $stmtDaily->execute([$startTs, $endTs]);
    $rawDaily = $stmtDaily->fetchAll(PDO::FETCH_ASSOC);
    $dailySummary = array_map(static function (array $row): array {
        $stopCount = (int)($row['stop_count'] ?? 0);
        $stopMinutes = $row['stop_minutes'] !== null ? round((float)$row['stop_minutes'], 1) : 0.0;
        return [
            'log_date'        => $row['log_date'],
            'total_samples'   => (int)$row['total_samples'],
            'running_samples' => (int)$row['running_samples'],
            'null_samples'    => (int)$row['null_samples'],
            'span_hours'      => $row['span_hours'] !== null ? round((float)$row['span_hours'], 2) : 0,
            'running_pct'     => $row['running_pct'] !== null ? round((float)$row['running_pct'], 1) : 0,
            'running_hours'   => $row['running_hours'] !== null ? round((float)$row['running_hours'], 1) : 0,
            'stop_count'      => $stopCount,
            'stop_minutes'    => $stopMinutes,
            'avg_stop_minutes'=> $stopCount > 0 ? round($stopMinutes / $stopCount, 1) : 0.0,
            'avg_speed'       => $row['avg_speed'] !== null ? round((float)$row['avg_speed'], 2) : null,
            'min_bake_pv'     => $row['min_bake_pv'] !== null ? (int)$row['min_bake_pv'] : null,
            'max_bake_pv'     => $row['max_bake_pv'] !== null ? (int)$row['max_bake_pv'] : null,
            'avg_bake_pv'     => $row['avg_bake_pv'] !== null ? round((float)$row['avg_bake_pv'], 1) : null,
            'min_dry_pv'      => $row['min_dry_pv'] !== null ? (int)$row['min_dry_pv'] : null,
            'max_dry_pv'      => $row['max_dry_pv'] !== null ? (int)$row['max_dry_pv'] : null,
            'avg_dry_pv'      => $row['avg_dry_pv'] !== null ? round((float)$row['avg_dry_pv'], 1) : null,
            'max_bake_exch'   => $row['max_bake_exch'] !== null ? (int)$row['max_bake_exch'] : null,
            'max_dry_exch'    => $row['max_dry_exch'] !== null ? (int)$row['max_dry_exch'] : null,
        ];
    }, $rawDaily);

    echo json_encode([
        'success' => true,
        'data' => [
            'latest'       => $latest,
            'kpi'          => $kpi,
            'series'       => $series,
            'dailySummary' => $dailySummary,
        ],
        'message' => 'OK',
    ]);
} catch (Exception $e) {
    writeErrorLog($pdo, 'PAINT_CHEM', $e->getMessage(), [
        'endpoint'  => 'get_oven_telemetry',
        'date_from' => $dateFrom,
        'date_to'   => $dateTo,
        'shift'     => $shift,
    ]);
    http_response_code(500);
    echo json_encode(['success' => false, 'data' => null, 'message' => 'เกิดข้อผิดพลาดในการดึงข้อมูล IIoT เตาอบ']);
}
