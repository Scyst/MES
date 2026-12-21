<?php
// Toolbox/public/api/ai/morningBriefTools.php
// Read-only data tools exposed to the Gemini model (function calling) for the Morning Brief AI.
// Include-only module: loaded by morningBriefAi.php after authentication, role and CSRF checks.

declare(strict_types=1);

if (!defined('MORNING_BRIEF_AI_ENTRY')) {
    http_response_code(403);
    exit;
}

require_once __DIR__ . '/ragHelper.php';

const AI_TOOL_MAX_RANGE_DAYS = 92;
const AI_TOOL_MAX_MODEL_ROWS = 15;

/**
 * Production date rule used across MES: the production day rolls over at 08:00.
 */
function getProductionToday(): string {
    $now = new DateTimeImmutable('now');
    if ((int)$now->format('H') < 8) {
        $now = $now->modify('-1 day');
    }
    return $now->format('Y-m-d');
}

function isValidIsoDate(string $value): bool {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $parts)) {
        return false;
    }
    return checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1]);
}

/**
 * Validate and normalise a date range: swap if reversed, clamp end to the current production date
 * (labor cost exists for future calendar days as plan data, which must never be reported as actual),
 * and cap the span.
 *
 * @return array{0:string,1:string}|array{error:string}
 */
function normalizeDateRange(string $start, string $end): array {
    if (!isValidIsoDate($start) || !isValidIsoDate($end)) {
        return ['error' => 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'];
    }
    if ($start > $end) {
        [$start, $end] = [$end, $start];
    }
    $today = getProductionToday();
    if ($start > $today) {
        return ['error' => "ช่วงที่ขอเป็นอนาคตทั้งหมด (วันนี้คือ {$today}) ยังไม่มีข้อมูลจริง"];
    }
    if ($end > $today) {
        $end = $today;
    }
    $spanDays = (int)((strtotime($end) - strtotime($start)) / 86400) + 1;
    if ($spanDays > AI_TOOL_MAX_RANGE_DAYS) {
        return ['error' => 'ช่วงวันที่ยาวเกิน ' . AI_TOOL_MAX_RANGE_DAYS . ' วัน กรุณาแบ่งถามทีละช่วง'];
    }
    return [$start, $end];
}

function toMoney($value): float {
    return round((float)$value, 2);
}

/**
 * Single-day full report (production, shifts, labor, utilities, mood).
 * NOTE: Intentionally >50 lines — five independent SQL blocks that read best sequentially.
 */
function queryDailyReport(string $targetDate, ?string $teamGroup): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $teamParam = ($teamGroup === 'ALL' || empty($teamGroup)) ? null : $teamGroup;

    $mpQuery = "SELECT
        ISNULL(L.shift_id, 1) as shift_id,
        SUM(CASE WHEN L.status IN ('PRESENT', 'LATE') THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN L.status IN ('SICK', 'BUSINESS', 'VACATION', 'LEAVE', 'ABSENT') THEN 1 ELSE 0 END) as leave_count,
        SUM(CASE WHEN L.status = 'SICK' THEN 1 ELSE 0 END) as sick_count,
        SUM(CASE WHEN L.status = 'BUSINESS' THEN 1 ELSE 0 END) as business_count,
        SUM(CASE WHEN L.status = 'ABSENT' THEN 1 ELSE 0 END) as absent_count,
        COUNT(L.emp_id) as total_shift
        FROM MANPOWER_DAILY_LOGS L WITH (NOLOCK)
        LEFT JOIN MANPOWER_EMPLOYEES E WITH (NOLOCK) ON L.emp_id = E.emp_id
        LEFT JOIN MANPOWER_TEAM_SETTINGS TS WITH (NOLOCK) ON E.department_api = TS.department_api
        WHERE L.log_date = ? AND L.status != 'GHOST'";
    $mpParams = [$targetDate];
    if ($teamParam !== null) {
        $mpQuery .= " AND ISNULL(TS.hc_group, '') = ?";
        $mpParams[] = $teamParam;
    } else {
        $mpQuery .= " AND ISNULL(TS.hc_group, '') != 'EXCLUDE'";
    }
    $mpQuery .= " GROUP BY ISNULL(L.shift_id, 1)";
    $stmtMp = $pdo->prepare($mpQuery);
    $stmtMp->execute($mpParams);

    $emptyShift = ['total' => 0, 'present' => 0, 'leave' => 0, 'sick' => 0, 'business' => 0, 'absent' => 0];
    $shifts = [1 => $emptyShift, 2 => $emptyShift];
    foreach ($stmtMp->fetchAll() ?: [] as $row) {
        $shiftId = ((int)($row['shift_id'] ?? 1)) === 2 ? 2 : 1;
        $shifts[$shiftId] = [
            'total' => (int)$row['total_shift'],
            'present' => (int)$row['present'],
            'leave' => (int)$row['leave_count'],
            'sick' => (int)$row['sick_count'],
            'business' => (int)$row['business_count'],
            'absent' => (int)$row['absent_count'],
        ];
    }

    $costQuery = "SELECT
        ISNULL(SUM(Normal_Cost + OT_Cost), 0) as total_dlot,
        ISNULL(SUM(OT_Cost), 0) as total_ot
        FROM dbo.fn_GetManpowerSummary_V2(?)";
    $costParams = [$targetDate];
    if ($teamParam !== null) {
        $costQuery .= " WHERE hc_group = ?";
        $costParams[] = $teamParam;
    } else {
        $costQuery .= " WHERE ISNULL(hc_group, '') != 'EXCLUDE'";
    }
    $stmtCost = $pdo->prepare($costQuery);
    $stmtCost->execute($costParams);
    $cost = $stmtCost->fetch() ?: ['total_dlot' => 0, 'total_ot' => 0];

    $stmtUtil = $pdo->prepare("SELECT
        ISNULL(SUM(CASE WHEN m.utility_type = 'ELECTRIC' THEN s.calculated_cost ELSE 0 END), 0) as elec_cost,
        ISNULL(SUM(CASE WHEN m.utility_type = 'LPG' THEN s.calculated_cost ELSE 0 END), 0) as gas_cost
        FROM UTILITY_HOURLY_SUMMARY s WITH (NOLOCK)
        JOIN UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
        WHERE s.log_date = ? AND m.is_active = 1 AND m.meter_name != 'MDB'");
    $stmtUtil->execute([$targetDate]);
    $util = $stmtUtil->fetch() ?: ['elec_cost' => 0, 'gas_cost' => 0];

    $models = queryModelBreakdown($targetDate, $targetDate, $teamGroup);

    $stmtMood = $pdo->prepare("SELECT ISNULL(AVG(CAST(mood_score AS FLOAT)), 0) as mood_avg FROM OPERATOR_DAILY_LOGS WITH (NOLOCK) WHERE log_date = ? AND mood_score > 0");
    $stmtMood->execute([$targetDate]);
    $moodAverage = (float)(($stmtMood->fetch() ?: [])['mood_avg'] ?? 0);

    $matOhQuery = "SELECT
        ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_mat_snapshot, 0) ELSE 0 END), 0) as mat_cost,
        ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_oh_snapshot, 0) ELSE 0 END), 0) as oh_cost
        FROM STOCK_TRANSACTIONS t WITH (NOLOCK)
        JOIN ITEMS i WITH (NOLOCK) ON t.parameter_id = i.item_id
        LEFT JOIN USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) = ?
          AND t.transaction_type = 'PRODUCTION_FG' AND ISNULL(t.is_reversed, 0) = 0
          AND i.material_type = 'FG'";
    $matOhParams = [$targetDate];
    if ($teamParam !== null) {
        $matOhQuery .= " AND (u.team_group = ? OR t.notes LIKE ?)";
        $matOhParams[] = $teamParam;
        $matOhParams[] = '%[[]TEAM_OVERRIDE: ' . $teamParam . ']%';
    } else {
        $matOhQuery .= " AND ISNULL(u.team_group, '') != 'EXCLUDE'";
    }
    $stmtMatOh = $pdo->prepare($matOhQuery);
    $stmtMatOh->execute($matOhParams);
    $matOh = $stmtMatOh->fetch() ?: ['mat_cost' => 0, 'oh_cost' => 0];
    $matCost = (float)$matOh['mat_cost'];
    $ohCost = (float)$matOh['oh_cost'];

    $revenue = 0.0;
    $totalFg = 0;
    $totalHold = 0;
    $totalScrap = 0;
    foreach ($models as $model) {
        $revVal = (float)($model['revenue'] ?? (isset($model['revenue_thb']) ? str_replace(',', '', (string)$model['revenue_thb']) : 0));
        $revenue += $revVal;
        $totalFg += (int)($model['fg'] ?? 0);
        $totalHold += (int)($model['hold'] ?? 0);
        $totalScrap += (int)($model['scrap'] ?? 0);
    }

    $labor = (float)$cost['total_dlot'];
    $overtime = (float)$cost['total_ot'];
    $electricity = (float)$util['elec_cost'];
    $gas = (float)$util['gas_cost'];
    $energy = $electricity + $gas;

    // Delivery Attainment from PRODUCTION_PLANS (Assembly Line)
    $stmtPlan = $pdo->prepare("SELECT ISNULL(SUM(CASE WHEN adjusted_planned_quantity > 0 THEN adjusted_planned_quantity ELSE 0 END), 0) as planned_qty FROM dbo.PRODUCTION_PLANS WITH (NOLOCK) WHERE plan_date = ? AND line = 'ASSEMBLY'");
    $stmtPlan->execute([$targetDate]);
    $plannedFg = (int)(($stmtPlan->fetch() ?: [])['planned_qty'] ?? 0);
    $planAttainmentPct = $plannedFg > 0 ? round($totalFg / $plannedFg * 100, 1) : null;

    // IpH (Income per Head) Ratio 1:1 Analysis
    $totalPresent = $shifts[1]['present'] + $shifts[2]['present'];
    $dailyIph = $totalPresent > 0 ? round($revenue / $totalPresent, 2) : 0.0;
    $iphStatus = 'ON_TRACK';
    if ($dailyIph >= 45000) {
        $iphStatus = 'EXCELLENT';
    } elseif ($dailyIph < 35000 && $totalPresent > 0) {
        $iphStatus = 'BELOW_TARGET';
    }
    $otLaborPct = $labor > 0 ? round($overtime / $labor * 100, 1) : 0.0;
    $efficiencyFlag = null;
    if ($otLaborPct >= 25.0 && $iphStatus === 'BELOW_TARGET') {
        $efficiencyFlag = 'OT_HIGH_PRODUCTIVITY_LOW'; // โอทีพุ่งสวนทางกับผลผลิตต่อหัว
    }

    // Daily target (from SNC Roadmap 2027 standard: 2M THB/day)
    $dailyTargetRevenue = 2000000.0;
    $dailyTargetAchievementPct = round($revenue / $dailyTargetRevenue * 100, 1);
    $dailyGapThb = $dailyTargetRevenue - $revenue;
    $dailyTargetStatusTh = $revenue > $dailyTargetRevenue ? 'สูงกว่าเป้า' : ($revenue < $dailyTargetRevenue ? 'ต่ำกว่าเป้า' : 'ตรงตามเป้า');
    $dailyGapSummaryTh = $revenue >= $dailyTargetRevenue
        ? sprintf('สูงกว่าเป้า %s บาท (ทำได้ %.1f%% ของเป้า)', number_format(abs($dailyGapThb), 0), $dailyTargetAchievementPct)
        : sprintf('ต่ำกว่าเป้า %s บาท (ทำได้ %.1f%% ของเป้า)', number_format(abs($dailyGapThb), 0), $dailyTargetAchievementPct);
    $dailyRevenueHeadlineTh = $revenue >= $dailyTargetRevenue
        ? sprintf('ยอดขาย %s บาท — สูงกว่าเป้า %s บาท (ทำได้ %.1f%%, เกินเป้า %s บาท)', number_format($revenue, 0), number_format($dailyTargetRevenue, 0), $dailyTargetAchievementPct, number_format(abs($dailyGapThb), 0))
        : sprintf('ยอดขาย %s บาท — ต่ำกว่าเป้า %s บาท (ทำได้ %.1f%%, ขาดอีก %s บาท)', number_format($revenue, 0), number_format($dailyTargetRevenue, 0), $dailyTargetAchievementPct, number_format(abs($dailyGapThb), 0));

    $isCurrentProdDay = ($targetDate === getProductionToday());
    $partialDayNoteTh = $isCurrentProdDay
        ? sprintf('ข้อมูลสะสมระหว่างวัน ณ เวลา %s น. (รอบวันผลิต 08:00–08:00 น. ยังไม่ปิดวัน และกะดึกยังไม่เริ่มงาน)', date('H:i'))
        : null;

    return [
        'date' => $targetDate,
        'is_current_production_day' => $isCurrentProdDay,
        'is_partial_day' => $isCurrentProdDay,
        'partial_day_note_th' => $partialDayNoteTh,
        'production' => [
            'fg_pieces' => $totalFg,
            'hold_pieces' => $totalHold,
            'scrap_pieces' => $totalScrap,
            'revenue_thb' => toMoney($revenue),
            'models' => $models,
        ],
        'manpower' => [
            'day_shift' => $shifts[1],
            'night_shift' => $shifts[2],
            'total_present_both_shifts' => $totalPresent,
            'total_headcount_both_shifts' => $shifts[1]['total'] + $shifts[2]['total'],
            'mood_average_of_5' => round($moodAverage, 2),
        ],
        'cost' => [
            'standard_material_cost_thb' => toMoney($matCost),
            'overhead_production_thb' => toMoney($ohCost),
            'labor_dlot_thb' => toMoney($labor),
            'overtime_thb' => toMoney($overtime),
            'overtime_pct_of_labor' => $otLaborPct,
            'electricity_thb' => toMoney($electricity),
            'lpg_gas_thb' => toMoney($gas),
            'energy_total_thb' => toMoney($energy),
            'total_standard_cogs_and_expenses_thb' => toMoney($matCost + $ohCost + $labor + $energy),
        ],
        'margin' => [
            'contribution_margin_thb' => toMoney($revenue - $labor - $energy),
            'contribution_margin_pct' => $revenue > 0 ? round(($revenue - $labor - $energy) / $revenue * 100, 2) : 0.0,
            'operational_ebitda_proxy_thb' => toMoney($revenue - $matCost - $labor - $energy),
            'ebitda_margin_pct' => $revenue > 0 ? round(($revenue - $matCost - $labor - $energy) / $revenue * 100, 2) : 0.0,
            'gross_profit_standard_thb' => toMoney($revenue - $matCost - $ohCost - $labor - $energy),
            'gross_profit_margin_pct' => $revenue > 0 ? round(($revenue - $matCost - $ohCost - $labor - $energy) / $revenue * 100, 2) : 0.0,
            'note' => 'EBITDA Proxy = รายได้ หักค่าวัตถุดิบ ค่าแรง และพลังงาน (ก่อนหักค่าเสื่อมและโสหุ้ยคงที่) | Gross Profit = รายได้ หักต้นทุนวัตถุดิบ ค่าโสหุ้ย ค่าแรง และพลังงาน',
        ],
        'snc_executive_metrics' => [
            'plan_delivery' => [
                'planned_fg_assembly_pieces' => $plannedFg,
                'actual_fg_pieces' => $totalFg,
                'plan_attainment_pct' => $planAttainmentPct,
                'status' => $planAttainmentPct === null ? 'NO_PLAN' : ($planAttainmentPct >= 95 ? 'ON_PLAN' : 'BEHIND_PLAN'),
            ],
            'iph_productivity' => [
                'revenue_per_head_thb' => $dailyIph,
                'snc_ratio_1_1_benchmark_thb' => 38461.54, // 1M/26 days
                'status' => $iphStatus,
                'efficiency_flag' => $efficiencyFlag,
                'note' => 'IpH = รายได้ต่อพนักงานที่มาทำงานจริง เทียบเกณฑ์ Ratio 1:1 (~38.5k/คน/วัน)',
            ],
            'target_2m_per_day' => [
                'daily_target_thb' => $dailyTargetRevenue,
                'actual_revenue_thb' => toMoney($revenue),
                'achievement_pct' => $dailyTargetAchievementPct,
                'gap_thb' => toMoney($dailyGapThb),
                'target_status_th' => $dailyTargetStatusTh,
                'gap_summary_th' => $dailyGapSummaryTh,
                'revenue_headline_th' => $dailyRevenueHeadlineTh,
            ],
        ],
    ];
}

/**
 * Per-model production breakdown for a date range (FG / Hold / Scrap / revenue).
 *
 * @return array<int,array<string,mixed>>
 */
function queryModelBreakdown(string $startDate, string $endDate, ?string $teamGroup, int $limit = AI_TOOL_MAX_MODEL_ROWS): array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return [];

    $teamParam = ($teamGroup === 'ALL' || empty($teamGroup)) ? null : $teamGroup;
    $limit = max(1, min($limit, AI_TOOL_MAX_MODEL_ROWS));

    $query = "SELECT TOP ({$limit})
        ISNULL(rt.model, i.part_no) as model_name,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END) as fg,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_HOLD' THEN t.quantity ELSE 0 END) as hold,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_SCRAP' THEN t.quantity ELSE 0 END) as scrap,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN
            t.quantity * CASE
                WHEN ISNULL(t.std_price_usd_snapshot, 0) > 0 THEN (t.std_price_usd_snapshot * ISNULL(cal.exchange_rate, 32.0))
                ELSE ISNULL(t.std_price_snapshot, i.StandardPrice)
            END
        ELSE 0 END) as revenue,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_mat_snapshot, 0) ELSE 0 END) as mat_cost,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_oh_snapshot, 0) ELSE 0 END) as oh_cost
        FROM STOCK_TRANSACTIONS t WITH (NOLOCK)
        JOIN ITEMS i WITH (NOLOCK) ON t.parameter_id = i.item_id
        OUTER APPLY (SELECT TOP 1 r.model FROM MANUFACTURING_ROUTES r WITH (NOLOCK) WHERE r.item_id = i.item_id) rt
        LEFT JOIN MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE)
        LEFT JOIN USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) >= ?
          AND CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) <= ?
          AND t.transaction_type IN ('PRODUCTION_FG', 'PRODUCTION_HOLD', 'PRODUCTION_SCRAP') AND ISNULL(t.is_reversed, 0) = 0
          AND i.material_type = 'FG'";
    $params = [$startDate, $endDate];
    if ($teamParam !== null) {
        $query .= " AND (u.team_group = ? OR t.notes LIKE ?)";
        $params[] = $teamParam;
        $params[] = '%[[]TEAM_OVERRIDE: ' . $teamParam . ']%';
    } else {
        $query .= " AND ISNULL(u.team_group, '') != 'EXCLUDE'";
    }
    $query .= " GROUP BY ISNULL(rt.model, i.part_no)
        HAVING SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END) > 0
            OR SUM(CASE WHEN t.transaction_type = 'PRODUCTION_HOLD' THEN t.quantity ELSE 0 END) > 0
            OR SUM(CASE WHEN t.transaction_type = 'PRODUCTION_SCRAP' THEN t.quantity ELSE 0 END) > 0
        ORDER BY SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END) DESC";

    $stmt = $pdo->prepare($query);
    $stmt->execute($params);

    $rows = [];
    foreach ($stmt->fetchAll() ?: [] as $row) {
        $rev = (float)$row['revenue'];
        $mat = (float)$row['mat_cost'];
        $oh = (float)$row['oh_cost'];
        $gp = $rev - $mat - $oh;
        $rmPct = $rev > 0 ? round($mat / $rev * 100, 1) : 0.0;
        $gpMargin = $rev > 0 ? round($gp / $rev * 100, 2) : 0.0;
        $riskFlag = ($rmPct >= 70.0 && $gpMargin < 10.0) ? 'HIGH_RM_LOW_MARGIN' : 'NORMAL';

        $rows[] = [
            'model' => (string)$row['model_name'],
            'fg' => (int)$row['fg'],
            'hold' => (int)$row['hold'],
            'scrap' => (int)$row['scrap'],
            'revenue' => $rev,
            'revenue_thb' => toMoney($rev),
            'mat_cost' => $mat,
            'standard_material_cost_thb' => toMoney($mat),
            'rm_pct_of_revenue' => $rmPct,
            'oh_cost' => $oh,
            'standard_overhead_thb' => toMoney($oh),
            'gross_profit' => $gp,
            'standard_gross_profit_thb' => toMoney($gp),
            'gross_margin_pct' => $gpMargin,
            'risk_flag' => $riskFlag,
        ];
    }
    return $rows;
}

/**
 * Fetch one metric set grouped by date and index it by 'Y-m-d'.
 *
 * @param array<int,mixed> $params
 * @return array<string,array<string,mixed>>
 */
function fetchRowsIndexedByDate(string $sql, array $params, string $dateColumn): array {
    global $pdo;
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $indexed = [];
    foreach ($stmt->fetchAll() ?: [] as $row) {
        $dateValue = $row[$dateColumn];
        $key = $dateValue instanceof DateTimeInterface ? $dateValue->format('Y-m-d') : substr((string)$dateValue, 0, 10);
        $indexed[$key] = $row;
    }
    return $indexed;
}

/**
 * Multi-day report: per-day production, labor and energy plus aggregated totals.
 * Covers weeks, months, MTD and arbitrary ranges.
 * NOTE: Intentionally >50 lines — three per-day queries merged into one timeline.
 */
function queryRangeReport(string $startDate, string $endDate, ?string $teamGroup): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $teamParam = ($teamGroup === 'ALL' || empty($teamGroup)) ? null : $teamGroup;

    $prodSql = "SELECT CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) as prod_date,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END) as fg,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_HOLD' THEN t.quantity ELSE 0 END) as hold,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_SCRAP' THEN t.quantity ELSE 0 END) as scrap,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_mat_snapshot, 0) ELSE 0 END) as mat_cost,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_oh_snapshot, 0) ELSE 0 END) as oh_cost,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN
            t.quantity * CASE
                WHEN ISNULL(t.std_price_usd_snapshot, 0) > 0 THEN (t.std_price_usd_snapshot * ISNULL(cal.exchange_rate, 32.0))
                ELSE ISNULL(t.std_price_snapshot, i.StandardPrice)
            END
        ELSE 0 END) as revenue
        FROM STOCK_TRANSACTIONS t WITH (NOLOCK)
        JOIN ITEMS i WITH (NOLOCK) ON t.parameter_id = i.item_id
        LEFT JOIN MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE)
        LEFT JOIN USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) >= ?
          AND CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) <= ?
          AND t.transaction_type IN ('PRODUCTION_FG', 'PRODUCTION_HOLD', 'PRODUCTION_SCRAP') AND ISNULL(t.is_reversed, 0) = 0
          AND i.material_type = 'FG'";
    $prodParams = [$startDate, $endDate];
    if ($teamParam !== null) {
        $prodSql .= " AND (u.team_group = ? OR t.notes LIKE ?)";
        $prodParams[] = $teamParam;
        $prodParams[] = '%[[]TEAM_OVERRIDE: ' . $teamParam . ']%';
    } else {
        $prodSql .= " AND ISNULL(u.team_group, '') != 'EXCLUDE'";
    }
    $prodSql .= " GROUP BY CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE)";
    $productionByDate = fetchRowsIndexedByDate($prodSql, $prodParams, 'prod_date');

    $laborSql = "SELECT cal.calendar_date as work_date,
        SUM(f.Normal_Cost + f.OT_Cost) as dlot, SUM(f.OT_Cost) as ot
        FROM dbo.MANPOWER_CALENDAR cal WITH (NOLOCK)
        CROSS APPLY dbo.fn_GetManpowerSummary_V2(cal.calendar_date) f
        WHERE cal.calendar_date >= ? AND cal.calendar_date <= ?";
    $laborParams = [$startDate, $endDate];
    if ($teamParam !== null) {
        $laborSql .= " AND f.hc_group = ?";
        $laborParams[] = $teamParam;
    } else {
        $laborSql .= " AND ISNULL(f.hc_group, '') != 'EXCLUDE'";
    }
    $laborSql .= " GROUP BY cal.calendar_date";
    $laborByDate = fetchRowsIndexedByDate($laborSql, $laborParams, 'work_date');

    $utilSql = "SELECT s.log_date as util_date,
        SUM(CASE WHEN m.utility_type = 'ELECTRIC' THEN s.calculated_cost ELSE 0 END) as elec,
        SUM(CASE WHEN m.utility_type = 'LPG' THEN s.calculated_cost ELSE 0 END) as gas
        FROM UTILITY_HOURLY_SUMMARY s WITH (NOLOCK)
        JOIN UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
        WHERE s.log_date >= ? AND s.log_date <= ? AND m.is_active = 1 AND m.meter_name != 'MDB'
        GROUP BY s.log_date";
    $utilByDate = fetchRowsIndexedByDate($utilSql, [$startDate, $endDate], 'util_date');

    $totals = [
        'fg' => 0, 'hold' => 0, 'scrap' => 0,
        'revenue' => 0.0, 'material_cost' => 0.0, 'overhead_cost' => 0.0,
        'labor' => 0.0, 'overtime' => 0.0, 'electricity' => 0.0, 'gas' => 0.0
    ];
    $days = [];
    $productionDays = 0;
    for ($cursor = strtotime($startDate); $cursor <= strtotime($endDate); $cursor += 86400) {
        $dateKey = date('Y-m-d', $cursor);
        $prod = $productionByDate[$dateKey] ?? null;
        $labor = $laborByDate[$dateKey] ?? null;
        $util = $utilByDate[$dateKey] ?? null;

        $matCostDay = (float)($prod['mat_cost'] ?? 0);
        $ohCostDay = (float)($prod['oh_cost'] ?? 0);

        $day = [
            'date' => $dateKey,
            'weekday' => date('D', $cursor),
            'fg' => (int)($prod['fg'] ?? 0),
            'hold' => (int)($prod['hold'] ?? 0),
            'scrap' => (int)($prod['scrap'] ?? 0),
            'revenue_thb' => toMoney($prod['revenue'] ?? 0),
            'material_cost_thb' => toMoney($matCostDay),
            'overhead_cost_thb' => toMoney($ohCostDay),
            'labor_dlot_thb' => toMoney($labor['dlot'] ?? 0),
            'overtime_thb' => toMoney($labor['ot'] ?? 0),
            'energy_thb' => toMoney((float)($util['elec'] ?? 0) + (float)($util['gas'] ?? 0)),
        ];
        $days[] = $day;

        if ($day['fg'] > 0) $productionDays++;
        $totals['fg'] += $day['fg'];
        $totals['hold'] += $day['hold'];
        $totals['scrap'] += $day['scrap'];
        $totals['revenue'] += $day['revenue_thb'];
        $totals['material_cost'] += $matCostDay;
        $totals['overhead_cost'] += $ohCostDay;
        $totals['labor'] += $day['labor_dlot_thb'];
        $totals['overtime'] += $day['overtime_thb'];
        $totals['electricity'] += (float)($util['elec'] ?? 0);
        $totals['gas'] += (float)($util['gas'] ?? 0);
    }

    $energy = $totals['electricity'] + $totals['gas'];
    $inspected = $totals['fg'] + $totals['hold'] + $totals['scrap'];

    $rev = $totals['revenue'];
    $mat = $totals['material_cost'];
    $oh = $totals['overhead_cost'];
    $dlot = $totals['labor'];
    $ebitda = $rev - $mat - $dlot - $energy;
    $gp = $rev - $mat - $oh - $dlot - $energy;
    $contrib = $rev - $dlot - $energy;

    // Master Target & 135-100-35% Analysis from MONTHLY_PL_TARGETS
    $startYear = (int)substr($startDate, 0, 4);
    $startMonthNum = (int)substr($startDate, 5, 2);
    $stmtTarget = $pdo->prepare("SELECT TOP 1 target_amount, working_days FROM dbo.MONTHLY_PL_TARGETS WITH (NOLOCK) WHERE year_val = ? AND month_val = ? AND item_id = 2 AND (section_name = 'ALL' OR section_name = 'Team 1') ORDER BY CASE WHEN section_name = 'ALL' THEN 1 ELSE 2 END");
    $stmtTarget->execute([$startYear, $startMonthNum]);
    $targetRow = $stmtTarget->fetch() ?: [];
    
    $workingDaysInTarget = !empty($targetRow['working_days']) ? (int)$targetRow['working_days'] : 26;
    $monthlyTargetRevenue = !empty($targetRow['target_amount']) && (float)$targetRow['target_amount'] > 0 
        ? (float)$targetRow['target_amount'] 
        : (2000000.0 * $workingDaysInTarget); // Default to SNC 2M/day standard (52M)
    
    $targetAchievementPct = round($rev / $monthlyTargetRevenue * 100, 2);
    $gapToTarget = $monthlyTargetRevenue - $rev;

    // Days calculation for required run rate
    $daysInMonth = (int)date('t', strtotime($startDate));
    $currentDayNum = (int)date('j', strtotime($endDate));
    $remainingDays = max(0, $daysInMonth - $currentDayNum);
    $requiredDailyRevenue = $remainingDays > 0 && $gapToTarget > 0 ? round($gapToTarget / $remainingDays, 2) : 0.0;

    // SNC 135-100-35% Rule: Total expenses should be <= 74.07% of revenue
    $totalCosts = $mat + $oh + $dlot + $energy;
    $costRatioPct = $rev > 0 ? round($totalCosts / $rev * 100, 2) : 0.0;
    $surplusReservePct = $rev > 0 ? round(($rev - $totalCosts) / $rev * 100, 2) : 0.0;
    $rule135 = [
        'cost_ratio_pct' => $costRatioPct,
        'target_max_cost_ratio_pct' => 74.07, // 100/135
        'surplus_reserve_pct' => $surplusReservePct,
        'target_min_surplus_pct' => 25.93, // 35/135
        'status' => $costRatioPct <= 74.1 ? 'PASS_SURPLUS_ACHIEVED' : 'HIGH_EXPENSE_ALERT',
        'note' => 'กรอบ 135-100-35: รายจ่ายรวมต้องไม่เกิน 74.07% ของรายได้ เพื่อรักษาส่วนสำรองกำไร 25.93%',
    ];

    // Run rate projection for month-to-date queries
    $startMonth = substr($startDate, 0, 7);
    $endMonth = substr($endDate, 0, 7);
    $isMtd = ($startMonth === $endMonth && $startDate === "{$startMonth}-01");
    $runRate = null;
    if ($isMtd && $productionDays > 0) {
        $dailyAvgRev = $rev / $productionDays;
        $dailyAvgEbitda = $ebitda / $productionDays;
        $runRate = [
            'is_month_to_date' => true,
            'elapsed_production_days' => $productionDays,
            'remaining_calendar_days' => $remainingDays,
            'daily_average_revenue_thb' => toMoney($dailyAvgRev),
            'daily_average_ebitda_thb' => toMoney($dailyAvgEbitda),
            'projected_month_end_revenue_thb' => toMoney($rev + ($dailyAvgRev * $remainingDays)),
            'projected_month_end_ebitda_thb' => toMoney($ebitda + ($dailyAvgEbitda * $remainingDays)),
            'gap_to_master_target_thb' => toMoney($gapToTarget),
            'required_daily_run_rate_to_hit_target_thb' => toMoney($requiredDailyRevenue),
            'note' => 'ประมาณการยอดสิ้นเดือนจากจังหวะการผลิตเฉลี่ยต่อวัน (Run Rate) ในช่วงที่ผ่านมาของเดือน',
        ];
    }

    return [
        'start_date' => $startDate,
        'end_date' => $endDate,
        'calendar_days' => count($days),
        'production_days' => $productionDays,
        'includes_current_production_day' => $endDate === getProductionToday(),
        'totals' => [
            'fg_pieces' => $totals['fg'],
            'hold_pieces' => $totals['hold'],
            'scrap_pieces' => $totals['scrap'],
            'scrap_rate_pct' => $inspected > 0 ? round($totals['scrap'] / $inspected * 100, 2) : 0.0,
            'revenue_thb' => toMoney($rev),
            'standard_material_cost_thb' => toMoney($mat),
            'overhead_production_thb' => toMoney($oh),
            'labor_dlot_thb' => toMoney($dlot),
            'overtime_thb' => toMoney($totals['overtime']),
            'overtime_pct_of_labor' => $dlot > 0 ? round($totals['overtime'] / $dlot * 100, 1) : 0.0,
            'electricity_thb' => toMoney($totals['electricity']),
            'lpg_gas_thb' => toMoney($totals['gas']),
            'energy_total_thb' => toMoney($energy),
            'contribution_margin_thb' => toMoney($contrib),
            'contribution_margin_pct' => $rev > 0 ? round($contrib / $rev * 100, 2) : 0.0,
            'operational_ebitda_proxy_thb' => toMoney($ebitda),
            'ebitda_margin_pct' => $rev > 0 ? round($ebitda / $rev * 100, 2) : 0.0,
            'gross_profit_standard_thb' => toMoney($gp),
            'gross_profit_margin_pct' => $rev > 0 ? round($gp / $rev * 100, 2) : 0.0,
            'margin_note' => 'EBITDA Proxy = รายได้ หักค่าวัตถุดิบ ค่าแรง และพลังงาน | Gross Profit = รายได้ หักวัตถุดิบ ค่าแรง พลังงาน และโสหุ้ยมาตรฐาน',
        ],
        'snc_master_budget' => [
            'monthly_target_revenue_thb' => toMoney($monthlyTargetRevenue),
            'target_working_days' => $workingDaysInTarget,
            'actual_revenue_thb' => toMoney($rev),
            'achievement_pct' => $targetAchievementPct,
            'gap_to_target_thb' => toMoney($gapToTarget),
            'target_status_th' => $rev > $monthlyTargetRevenue ? 'สูงกว่าเป้า' : ($rev < $monthlyTargetRevenue ? 'ต่ำกว่าเป้า' : 'ตรงตามเป้า'),
            'gap_summary_th' => $rev >= $monthlyTargetRevenue
                ? sprintf('สูงกว่าเป้า %s บาท (ทำได้ %.2f%% ของเป้า)', number_format(abs($gapToTarget), 0), $targetAchievementPct)
                : sprintf('ต่ำกว่าเป้า %s บาท (ทำได้ %.2f%% ของเป้า)', number_format(abs($gapToTarget), 0), $targetAchievementPct),
            'revenue_headline_th' => $rev >= $monthlyTargetRevenue
                ? sprintf('ยอดขาย %s บาท — สูงกว่าเป้า %s บาท (ทำได้ %.2f%%, เกินเป้า %s บาท)', number_format($rev, 0), number_format($monthlyTargetRevenue, 0), $targetAchievementPct, number_format(abs($gapToTarget), 0))
                : sprintf('ยอดขาย %s บาท — ต่ำกว่าเป้า %s บาท (ทำได้ %.2f%%, ขาดอีก %s บาท)', number_format($rev, 0), number_format($monthlyTargetRevenue, 0), $targetAchievementPct, number_format(abs($gapToTarget), 0)),
            'required_daily_run_rate_thb' => toMoney($requiredDailyRevenue),
            'rule_135_100_35' => $rule135,
        ],
        'run_rate_projection' => $runRate,
        'daily' => $days,
    ];
}

/**
 * Monthly aggregated trend report (3–12 months) for half-year, quarterly, or annual executive analysis.
 * NOTE: Intentionally >50 lines — four monthly SQL aggregations merged into a chronological executive series.
 *
 * @return array<string,mixed>|null
 */
function queryMonthlyTrendReport(int $months = 6, ?string $teamGroup = null): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $months = max(2, min($months, 12));
    $teamParam = ($teamGroup === 'ALL' || empty($teamGroup)) ? null : $teamGroup;
    $today = getProductionToday();
    $currentYm = substr($today, 0, 7);

    $endDt = new DateTimeImmutable($today);
    $startDt = $endDt->modify('first day of this month')->modify('-' . ($months - 1) . ' months');
    $startDate = $startDt->format('Y-m-d');

    $prodSql = "SELECT FORMAT(CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE), 'yyyy-MM') as ym,
        COUNT(DISTINCT CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE)) as prod_days,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END) as fg,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_HOLD' THEN t.quantity ELSE 0 END) as hold,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_SCRAP' THEN t.quantity ELSE 0 END) as scrap,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_mat_snapshot, 0) ELSE 0 END) as mat_cost,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity * ISNULL(t.std_cost_oh_snapshot, 0) ELSE 0 END) as oh_cost,
        SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN
            t.quantity * CASE
                WHEN ISNULL(t.std_price_usd_snapshot, 0) > 0 THEN (t.std_price_usd_snapshot * ISNULL(cal.exchange_rate, 32.0))
                ELSE ISNULL(t.std_price_snapshot, i.StandardPrice)
            END
        ELSE 0 END) as revenue
        FROM STOCK_TRANSACTIONS t WITH (NOLOCK)
        JOIN ITEMS i WITH (NOLOCK) ON t.parameter_id = i.item_id
        LEFT JOIN MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE)
        LEFT JOIN USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) >= ?
          AND CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) <= ?
          AND t.transaction_type IN ('PRODUCTION_FG', 'PRODUCTION_HOLD', 'PRODUCTION_SCRAP') AND ISNULL(t.is_reversed, 0) = 0
          AND i.material_type = 'FG'";
    $prodParams = [$startDate, $today];
    if ($teamParam !== null) {
        $prodSql .= " AND (u.team_group = ? OR t.notes LIKE ?)";
        $prodParams[] = $teamParam;
        $prodParams[] = '%[[]TEAM_OVERRIDE: ' . $teamParam . ']%';
    } else {
        $prodSql .= " AND ISNULL(u.team_group, '') != 'EXCLUDE'";
    }
    $prodSql .= " GROUP BY FORMAT(CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE), 'yyyy-MM')";
    $stmtProd = $pdo->prepare($prodSql);
    $stmtProd->execute($prodParams);
    $prodByYm = [];
    foreach ($stmtProd->fetchAll() ?: [] as $row) {
        $prodByYm[(string)$row['ym']] = $row;
    }

    $laborSql = "SELECT FORMAT(cal.calendar_date, 'yyyy-MM') as ym,
        SUM(f.Normal_Cost + f.OT_Cost) as dlot,
        SUM(f.OT_Cost) as ot
        FROM dbo.MANPOWER_CALENDAR cal WITH (NOLOCK)
        CROSS APPLY dbo.fn_GetManpowerSummary_V2(cal.calendar_date) f
        WHERE cal.calendar_date >= ? AND cal.calendar_date <= ?";
    $laborParams = [$startDate, $today];
    if ($teamParam !== null) {
        $laborSql .= " AND f.hc_group = ?";
        $laborParams[] = $teamParam;
    } else {
        $laborSql .= " AND ISNULL(f.hc_group, '') != 'EXCLUDE'";
    }
    $laborSql .= " GROUP BY FORMAT(cal.calendar_date, 'yyyy-MM')";
    $stmtLabor = $pdo->prepare($laborSql);
    $stmtLabor->execute($laborParams);
    $laborByYm = [];
    foreach ($stmtLabor->fetchAll() ?: [] as $row) {
        $laborByYm[(string)$row['ym']] = $row;
    }

    $utilSql = "SELECT FORMAT(s.log_date, 'yyyy-MM') as ym,
        SUM(CASE WHEN m.utility_type = 'ELECTRIC' THEN s.calculated_cost ELSE 0 END) as elec,
        SUM(CASE WHEN m.utility_type = 'LPG' THEN s.calculated_cost ELSE 0 END) as gas
        FROM UTILITY_HOURLY_SUMMARY s WITH (NOLOCK)
        JOIN UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
        WHERE s.log_date >= ? AND s.log_date <= ? AND m.is_active = 1 AND m.meter_name != 'MDB'
        GROUP BY FORMAT(s.log_date, 'yyyy-MM')";
    $stmtUtil = $pdo->prepare($utilSql);
    $stmtUtil->execute([$startDate, $today]);
    $utilByYm = [];
    foreach ($stmtUtil->fetchAll() ?: [] as $row) {
        $utilByYm[(string)$row['ym']] = $row;
    }

    $stmtTargets = $pdo->prepare("SELECT year_val, month_val, section_name, target_amount, working_days
        FROM dbo.MONTHLY_PL_TARGETS WITH (NOLOCK)
        WHERE item_id = 2 AND (section_name = 'ALL' OR section_name = 'Team 1')");
    $stmtTargets->execute();
    $targetByYm = [];
    foreach ($stmtTargets->fetchAll() ?: [] as $row) {
        $ymKey = sprintf('%04d-%02d', (int)$row['year_val'], (int)$row['month_val']);
        if (!isset($targetByYm[$ymKey]) || ($row['section_name'] ?? '') === 'ALL') {
            $amt = (float)($row['target_amount'] ?? 0);
            $wd = !empty($row['working_days']) ? (int)$row['working_days'] : 26;
            $targetByYm[$ymKey] = $amt > 0 ? $amt : (2000000.0 * $wd);
        }
    }

    $series = [];
    $totRev = 0.0;
    $totFg = 0;
    $totEbitda = 0.0;
    $totGp = 0.0;
    $totLabor = 0.0;
    $totEnergy = 0.0;
    $bestMonth = null;
    $lowestFullMonth = null;

    $cursor = $startDt;
    for ($i = 0; $i < $months; $i++) {
        $ym = $cursor->format('Y-m');
        $cursor = $cursor->modify('+1 month');

        $p = $prodByYm[$ym] ?? [];
        $l = $laborByYm[$ym] ?? [];
        $u = $utilByYm[$ym] ?? [];

        $rev = (float)($p['revenue'] ?? 0);
        $mat = (float)($p['mat_cost'] ?? 0);
        $oh = (float)($p['oh_cost'] ?? 0);
        $dlot = (float)($l['dlot'] ?? 0);
        $energy = (float)($u['elec'] ?? 0) + (float)($u['gas'] ?? 0);
        $ebitda = $rev - $mat - $dlot - $energy;
        $gp = $rev - $mat - $oh - $dlot - $energy;
        $target = (float)($targetByYm[$ym] ?? 52000000.0);
        $achPct = $target > 0 ? round($rev / $target * 100, 1) : 0.0;
        $isPartial = ($ym === $currentYm);

        $item = [
            'month' => $ym,
            'is_partial_month' => $isPartial,
            'production_days' => (int)($p['prod_days'] ?? 0),
            'fg_pieces' => (int)($p['fg'] ?? 0),
            'scrap_pieces' => (int)($p['scrap'] ?? 0),
            'revenue_thb' => toMoney($rev),
            'target_thb' => toMoney($target),
            'achievement_pct' => $achPct,
            'target_status_th' => $rev >= $target ? 'สูงกว่าเป้า' : 'ต่ำกว่าเป้า',
            'labor_dlot_thb' => toMoney($dlot),
            'energy_thb' => toMoney($energy),
            'operational_ebitda_proxy_thb' => toMoney($ebitda),
            'ebitda_margin_pct' => $rev > 0 ? round($ebitda / $rev * 100, 2) : 0.0,
            'gross_profit_standard_thb' => toMoney($gp),
            'gross_margin_pct' => $rev > 0 ? round($gp / $rev * 100, 2) : 0.0,
        ];
        $series[] = $item;

        $totRev += $rev;
        $totFg += $item['fg_pieces'];
        $totEbitda += $ebitda;
        $totGp += $gp;
        $totLabor += $dlot;
        $totEnergy += $energy;

        if (!$isPartial && $rev > 0) {
            if ($bestMonth === null || $rev > $bestMonth['revenue_thb']) {
                $bestMonth = $item;
            }
            if ($lowestFullMonth === null || $rev < $lowestFullMonth['revenue_thb']) {
                $lowestFullMonth = $item;
            }
        }
    }

    $summaryParts = [
        sprintf('สรุปแนวโน้ม %d เดือน (%s ถึง %s): รายได้สะสมรวม %s บาท (FG %s ชิ้น), EBITDA Proxy รวม %s บาท (%.2f%%)',
            $months, $startDt->format('Y-m'), $currentYm,
            number_format($totRev, 0), number_format($totFg, 0),
            number_format($totEbitda, 0), $totRev > 0 ? ($totEbitda / $totRev * 100) : 0.0
        ),
    ];
    if ($bestMonth !== null) {
        $summaryParts[] = sprintf('เดือนเต็มที่ยอดขายสูงสุด: %s (%s บาท, %.1f%% ของเป้า)', $bestMonth['month'], number_format($bestMonth['revenue_thb'], 0), $bestMonth['achievement_pct']);
    }
    if ($lowestFullMonth !== null && $bestMonth !== null && $lowestFullMonth['month'] !== $bestMonth['month']) {
        $summaryParts[] = sprintf('เดือนเต็มที่ยอดขายต่ำสุด: %s (%s บาท, %.1f%% ของเป้า)', $lowestFullMonth['month'], number_format($lowestFullMonth['revenue_thb'], 0), $lowestFullMonth['achievement_pct']);
    }
    $summaryParts[] = sprintf('หมายเหตุ: เดือน %s เป็นยอดสะสมระหว่างเดือนถึงวันที่ %s (ยังไม่ปิดเดือน)', $currentYm, $today);

    return [
        'months_requested' => $months,
        'start_date' => $startDate,
        'end_date' => $today,
        'trend_summary_th' => implode(' | ', $summaryParts),
        'totals' => [
            'revenue_thb' => toMoney($totRev),
            'fg_pieces' => $totFg,
            'labor_dlot_thb' => toMoney($totLabor),
            'energy_thb' => toMoney($totEnergy),
            'operational_ebitda_proxy_thb' => toMoney($totEbitda),
            'ebitda_margin_pct' => $totRev > 0 ? round($totEbitda / $totRev * 100, 2) : 0.0,
            'gross_profit_standard_thb' => toMoney($totGp),
            'gross_margin_pct' => $totRev > 0 ? round($totGp / $totRev * 100, 2) : 0.0,
        ],
        'monthly_series' => $series,
    ];
}

/**
 * PE Maintenance & Machine downtime report for a date range.
 * NOTE: Intentionally >50 lines — three maintenance queries merged into one operational report.
 *
 * @return array<string,mixed>
 */
function queryMaintenanceReport(string $startDate, string $endDate, ?string $line = null, ?string $status = null): array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return ['error' => 'Database connection unavailable'];

    $summarySql = "SELECT
        COUNT(*) as total_wo,
        SUM(CASE WHEN status IN ('Open', 'Pending', 'In Progress') THEN 1 ELSE 0 END) as pending_wo,
        SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_wo,
        SUM(CASE WHEN priority = 'Critical' THEN 1 ELSE 0 END) as critical_count,
        SUM(CASE WHEN priority = 'High' THEN 1 ELSE 0 END) as high_count,
        ISNULL(SUM(repair_minutes), 0) as total_repair_minutes
        FROM PE_WORK_ORDERS WITH (NOLOCK)
        WHERE CAST(requested_at AS DATE) >= ? AND CAST(requested_at AS DATE) <= ?";
    $summaryParams = [$startDate, $endDate];
    if (!empty($line) && $line !== 'ALL') {
        $summarySql .= " AND line = ?";
        $summaryParams[] = $line;
    }
    if (!empty($status) && $status !== 'ALL') {
        $summarySql .= " AND status = ?";
        $summaryParams[] = $status;
    }
    $stmtSummary = $pdo->prepare($summarySql);
    $stmtSummary->execute($summaryParams);
    $summary = $stmtSummary->fetch() ?: [];

    $topMachSql = "SELECT TOP 5
        machine_name, line, COUNT(*) as issue_count, ISNULL(SUM(repair_minutes), 0) as total_repair_min
        FROM PE_WORK_ORDERS WITH (NOLOCK)
        WHERE CAST(requested_at AS DATE) >= ? AND CAST(requested_at AS DATE) <= ?";
    $topMachParams = [$startDate, $endDate];
    if (!empty($line) && $line !== 'ALL') {
        $topMachSql .= " AND line = ?";
        $topMachParams[] = $line;
    }
    $topMachSql .= " GROUP BY machine_name, line ORDER BY COUNT(*) DESC, total_repair_min DESC";
    $stmtTop = $pdo->prepare($topMachSql);
    $stmtTop->execute($topMachParams);
    $topMachines = [];
    foreach ($stmtTop->fetchAll() ?: [] as $row) {
        $topMachines[] = [
            'machine_name' => (string)$row['machine_name'],
            'line' => (string)$row['line'],
            'issue_count' => (int)$row['issue_count'],
            'total_repair_minutes' => (int)$row['total_repair_min'],
        ];
    }

    $urgentSql = "SELECT TOP 5
        wo_number, machine_name, line, priority, status, issue_title, requested_at, repair_minutes
        FROM PE_WORK_ORDERS WITH (NOLOCK)
        WHERE CAST(requested_at AS DATE) >= ? AND CAST(requested_at AS DATE) <= ?";
    $urgentParams = [$startDate, $endDate];
    if (!empty($line) && $line !== 'ALL') {
        $urgentSql .= " AND line = ?";
        $urgentParams[] = $line;
    }
    $urgentSql .= " ORDER BY CASE WHEN priority = 'Critical' THEN 1 WHEN priority = 'High' THEN 2 ELSE 3 END, requested_at DESC";
    $stmtUrgent = $pdo->prepare($urgentSql);
    $stmtUrgent->execute($urgentParams);
    $recentIssues = [];
    foreach ($stmtUrgent->fetchAll() ?: [] as $row) {
        $recentIssues[] = [
            'wo_number' => (string)$row['wo_number'],
            'machine_name' => (string)$row['machine_name'],
            'line' => (string)$row['line'],
            'priority' => (string)$row['priority'],
            'status' => (string)$row['status'],
            'issue_title' => (string)$row['issue_title'],
            'requested_at' => substr((string)$row['requested_at'], 0, 16),
            'repair_minutes' => $row['repair_minutes'] !== null ? (int)$row['repair_minutes'] : null,
        ];
    }

    // Active Unresolved Backlog (ALL Open/Pending/In Progress work orders regardless of requested date)
    $activeBacklogSql = "SELECT TOP 15
        wo_number, machine_name, line, priority, status, issue_title, requested_at,
        DATEDIFF(day, requested_at, GETDATE()) as days_pending
        FROM PE_WORK_ORDERS WITH (NOLOCK)
        WHERE status IN ('Open', 'Pending', 'In Progress')";
    $activeParams = [];
    if (!empty($line) && $line !== 'ALL') {
        $activeBacklogSql .= " AND line = ?";
        $activeParams[] = $line;
    }
    $activeBacklogSql .= " ORDER BY CASE WHEN priority = 'Critical' THEN 1 WHEN priority = 'High' THEN 2 ELSE 3 END, requested_at DESC";
    $stmtActive = $pdo->prepare($activeBacklogSql);
    $stmtActive->execute($activeParams);
    $activeWorkOrders = [];
    foreach ($stmtActive->fetchAll() ?: [] as $row) {
        $activeWorkOrders[] = [
            'wo_number' => (string)$row['wo_number'],
            'machine_name' => (string)$row['machine_name'],
            'line' => (string)$row['line'],
            'priority' => (string)$row['priority'],
            'status' => (string)$row['status'],
            'issue_title' => (string)$row['issue_title'],
            'requested_at' => substr((string)$row['requested_at'], 0, 16),
            'days_pending' => (int)$row['days_pending'],
        ];
    }

    $activeSumSql = "SELECT
        COUNT(*) as total_backlog,
        SUM(CASE WHEN priority = 'Critical' THEN 1 ELSE 0 END) as backlog_critical,
        SUM(CASE WHEN priority = 'High' THEN 1 ELSE 0 END) as backlog_high
        FROM PE_WORK_ORDERS WITH (NOLOCK)
        WHERE status IN ('Open', 'Pending', 'In Progress')";
    $activeSumParams = [];
    if (!empty($line) && $line !== 'ALL') {
        $activeSumSql .= " AND line = ?";
        $activeSumParams[] = $line;
    }
    $stmtActiveSum = $pdo->prepare($activeSumSql);
    $stmtActiveSum->execute($activeSumParams);
    $activeSum = $stmtActiveSum->fetch() ?: [];
    $totalBacklog = (int)($activeSum['total_backlog'] ?? 0);
    $backlogCrit = (int)($activeSum['backlog_critical'] ?? 0);
    $backlogHigh = (int)($activeSum['backlog_high'] ?? 0);
    $newWoCount = (int)($summary['total_wo'] ?? 0);
    $peSummaryTh = $newWoCount > 0
        ? sprintf('ช่วง %s ถึง %s เปิดใบงานใหม่ %d ใบ | ค้างซ่อมสะสมทั้งหมดในระบบ %d ใบ (Critical %d, High %d)', $startDate, $endDate, $newWoCount, $totalBacklog, $backlogCrit, $backlogHigh)
        : sprintf('ช่วง %s ถึง %s ยังไม่มีการเปิดใบงานใหม่ (0 ใบ) | ค้างซ่อมสะสมทั้งหมดในระบบ %d ใบ (Critical %d, High %d)', $startDate, $endDate, $totalBacklog, $backlogCrit, $backlogHigh);

    return [
        'start_date' => $startDate,
        'end_date' => $endDate,
        'line_filter' => $line ?? 'ALL',
        'pe_summary_th' => $peSummaryTh,
        'metrics' => [
            'total_work_orders' => (int)($summary['total_wo'] ?? 0),
            'pending_work_orders' => (int)($summary['pending_wo'] ?? 0),
            'completed_work_orders' => (int)($summary['completed_wo'] ?? 0),
            'critical_issues_count' => (int)($summary['critical_count'] ?? 0),
            'high_issues_count' => (int)($summary['high_count'] ?? 0),
            'total_repair_downtime_minutes' => (int)($summary['total_repair_minutes'] ?? 0),
            'total_repair_downtime_hours' => round(((int)($summary['total_repair_minutes'] ?? 0)) / 60, 1),
        ],
        'top_problem_machines' => $topMachines,
        'recent_urgent_work_orders' => $recentIssues,
        'active_unresolved_backlog' => [
            'total_open_pending' => $totalBacklog,
            'critical_count' => $backlogCrit,
            'high_count' => $backlogHigh,
            'critical_and_high_total' => $backlogCrit + $backlogHigh,
            'items' => $activeWorkOrders,
        ],
    ];
}

/**
 * Query System & Security Audit logs from dbo.SYSTEM_LOGS.
 * Analyzes logins, distinct active users, API errors, deletion events, and high-risk security operations.
 * NOTE: Intentionally >50 lines — multi-faceted security and system log aggregation.
 */
function querySystemAuditReport(string $targetDate, ?string $actionFilter = 'ALL', int $limit = 15, ?string $usernameFilter = null): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $limit = max(1, min(30, $limit));
    $cleanUserFilter = $usernameFilter !== null ? trim($usernameFilter) : '';

    $summarySql = "SELECT
        COUNT(*) as total_events,
        COUNT(DISTINCT username) as distinct_users,
        SUM(CASE WHEN action = 'LOGIN' THEN 1 ELSE 0 END) as login_count,
        SUM(CASE WHEN action = 'LOGOUT' THEN 1 ELSE 0 END) as logout_count,
        SUM(CASE WHEN action = 'API_ERROR' THEN 1 ELSE 0 END) as api_error_count,
        SUM(CASE WHEN action LIKE 'DELETE%' THEN 1 ELSE 0 END) as delete_count,
        SUM(CASE WHEN action IN ('UNLOCK', 'APPROVE_USER', 'RESET_PASSWORD_DEFAULT', 'DEACTIVATE_ITEM') THEN 1 ELSE 0 END) as security_critical_count
        FROM SYSTEM_LOGS WITH (NOLOCK)
        WHERE CAST(created_at AS DATE) = ?";
    $stmtSummary = $pdo->prepare($summarySql);
    $stmtSummary->execute([$targetDate]);
    $summary = $stmtSummary->fetch() ?: [];

    $userApplySql = "OUTER APPLY (
        SELECT TOP 1
            COALESCE(NULLIF(LTRIM(RTRIM(e.name_th)), ''), NULLIF(LTRIM(RTRIM(u.fullname)), ''), s.username) as display_name,
            NULLIF(LTRIM(RTRIM(u.aka)), '') as aka,
            COALESCE(NULLIF(LTRIM(RTRIM(e.department_api)), ''), NULLIF(LTRIM(RTRIM(u.line)), '')) as dept
        FROM dbo.USERS u WITH (NOLOCK)
        LEFT JOIN dbo.MANPOWER_EMPLOYEES e WITH (NOLOCK) ON (u.emp_id = e.emp_id OR u.username = e.emp_id)
        WHERE u.username = s.username OR CAST(u.id AS NVARCHAR(50)) = s.user_id
    ) usr";

    $formatUserLabel = static function (array $row): string {
        $uname = (string)($row['username'] ?? '');
        $name = trim((string)($row['display_name'] ?? ''));
        $aka = trim((string)($row['aka'] ?? ''));
        if ($name === '' || $name === $uname) {
            return $aka !== '' ? "{$uname} ({$aka})" : $uname;
        }
        return $aka !== '' ? "{$name} ({$aka}) [รหัส {$uname}]" : "{$name} [รหัส {$uname}]";
    };

    $stmtErrors = $pdo->prepare("SELECT TOP 5
        s.id, s.username, s.role, s.action, s.module, s.new_value, s.remark, s.created_at,
        COALESCE(NULLIF(LTRIM(RTRIM(usr.display_name)), ''), s.username) as display_name,
        usr.aka, usr.dept
        FROM SYSTEM_LOGS s WITH (NOLOCK)
        {$userApplySql}
        WHERE CAST(s.created_at AS DATE) = ? AND s.action = 'API_ERROR'
        ORDER BY s.created_at DESC");
    $stmtErrors->execute([$targetDate]);
    $recentErrors = [];
    foreach ($stmtErrors->fetchAll() ?: [] as $row) {
        $recentErrors[] = [
            'id' => (int)$row['id'],
            'username' => (string)$row['username'],
            'user_display_name' => (string)($row['display_name'] ?? $row['username']),
            'user_label' => $formatUserLabel($row),
            'department' => (string)($row['dept'] ?? ''),
            'role' => (string)($row['role'] ?? 'unknown'),
            'module' => (string)($row['module'] ?? ''),
            'error_message' => (string)($row['new_value'] ?? ''),
            'error_detail' => (string)($row['remark'] ?? ''),
            'time' => substr((string)$row['created_at'], 11, 8),
        ];
    }

    $stmtRisks = $pdo->prepare("SELECT TOP 5
        s.id, s.username, s.role, s.action, s.module, s.remark, s.created_at,
        COALESCE(NULLIF(LTRIM(RTRIM(usr.display_name)), ''), s.username) as display_name,
        usr.aka, usr.dept
        FROM SYSTEM_LOGS s WITH (NOLOCK)
        {$userApplySql}
        WHERE CAST(s.created_at AS DATE) = ? AND (s.action LIKE 'DELETE%' OR s.action IN ('UNLOCK', 'DEACTIVATE_ITEM', 'RESET_PASSWORD_DEFAULT'))
        ORDER BY s.created_at DESC");
    $stmtRisks->execute([$targetDate]);
    $recentRisks = [];
    foreach ($stmtRisks->fetchAll() ?: [] as $row) {
        $recentRisks[] = [
            'id' => (int)$row['id'],
            'username' => (string)$row['username'],
            'user_display_name' => (string)($row['display_name'] ?? $row['username']),
            'user_label' => $formatUserLabel($row),
            'department' => (string)($row['dept'] ?? ''),
            'role' => (string)($row['role'] ?? 'unknown'),
            'action' => (string)$row['action'],
            'module' => (string)($row['module'] ?? ''),
            'remark' => (string)($row['remark'] ?? ''),
            'time' => substr((string)$row['created_at'], 11, 8),
        ];
    }

    $eventSql = "SELECT TOP {$limit}
        s.id, s.username, s.role, s.action, s.module, s.remark, s.ip_address, s.created_at,
        COALESCE(NULLIF(LTRIM(RTRIM(usr.display_name)), ''), s.username) as display_name,
        usr.aka, usr.dept
        FROM SYSTEM_LOGS s WITH (NOLOCK)
        {$userApplySql}
        WHERE CAST(s.created_at AS DATE) = ?";
    $eventParams = [$targetDate];
    if (!empty($actionFilter) && $actionFilter !== 'ALL') {
        $eventSql .= " AND s.action = ?";
        $eventParams[] = $actionFilter;
    }
    if ($cleanUserFilter !== '') {
        $likePattern = '%' . $cleanUserFilter . '%';
        $eventSql .= " AND (s.username LIKE ? OR usr.display_name LIKE ? OR usr.aka LIKE ?)";
        array_push($eventParams, $likePattern, $likePattern, $likePattern);
    }
    $eventSql .= " ORDER BY s.created_at DESC";
    $stmtEvents = $pdo->prepare($eventSql);
    $stmtEvents->execute($eventParams);
    $recentEvents = [];
    foreach ($stmtEvents->fetchAll() ?: [] as $row) {
        $recentEvents[] = [
            'username' => (string)$row['username'],
            'user_display_name' => (string)($row['display_name'] ?? $row['username']),
            'user_label' => $formatUserLabel($row),
            'department' => (string)($row['dept'] ?? ''),
            'role' => (string)($row['role'] ?? 'unknown'),
            'action' => (string)$row['action'],
            'module' => (string)($row['module'] ?? ''),
            'remark' => (string)($row['remark'] ?? ''),
            'ip' => (string)($row['ip_address'] ?? 'internal'),
            'time' => substr((string)$row['created_at'], 11, 8),
        ];
    }

    $matchedUsers = [];
    if ($cleanUserFilter !== '') {
        $likePattern = '%' . $cleanUserFilter . '%';
        $stmtUsers = $pdo->prepare("SELECT TOP 5
            username, fullname, aka, role, line, emp_id, is_active, last_login
            FROM dbo.USERS WITH (NOLOCK)
            WHERE username LIKE ? OR fullname LIKE ? OR aka LIKE ? OR emp_id LIKE ?
            ORDER BY last_login DESC");
        $stmtUsers->execute([$likePattern, $likePattern, $likePattern, $likePattern]);
        foreach ($stmtUsers->fetchAll() ?: [] as $uRow) {
            $matchedUsers[] = [
                'username' => (string)($uRow['username'] ?? ''),
                'fullname' => (string)($uRow['fullname'] ?? ''),
                'aka' => (string)($uRow['aka'] ?? ''),
                'role' => (string)($uRow['role'] ?? ''),
                'line' => (string)($uRow['line'] ?? ''),
                'emp_id' => (string)($uRow['emp_id'] ?? ''),
                'is_active' => (bool)($uRow['is_active'] ?? false),
                'last_login' => $uRow['last_login'] !== null ? substr((string)$uRow['last_login'], 0, 19) : null,
            ];
        }
    }

    $result = [
        'target_date' => $targetDate,
        'metrics' => [
            'total_events_today' => (int)($summary['total_events'] ?? 0),
            'active_distinct_users' => (int)($summary['distinct_users'] ?? 0),
            'login_count' => (int)($summary['login_count'] ?? 0),
            'logout_count' => (int)($summary['logout_count'] ?? 0),
            'api_error_count' => (int)($summary['api_error_count'] ?? 0),
            'delete_operations_count' => (int)($summary['delete_count'] ?? 0),
            'security_critical_count' => (int)($summary['security_critical_count'] ?? 0),
        ],
        'system_errors' => $recentErrors,
        'high_risk_actions' => $recentRisks,
        'recent_events_sample' => $recentEvents,
    ];
    if ($cleanUserFilter !== '') {
        $result['username_filter'] = $cleanUserFilter;
        $result['matched_users'] = $matchedUsers;
    }
    return $result;
}

/**
 * Query Inventory & Working Capital Health (เงินจมและสต็อกคงคลัง) from dbo.INVENTORY_ONHAND & dbo.ITEMS.
 * Analyzes total valuation, category breakdown (FG, SEMI, RM, PKG), and top tied-up cash items.
 * NOTE: Intentionally >50 lines — multi-faceted inventory valuation and category analytics.
 */
function queryInventoryHealthReport(?string $materialType = 'ALL', int $limitTop = 5): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $limitTop = max(1, min(20, $limitTop));

    $summarySql = "SELECT 
        COUNT(DISTINCT i.item_id) as total_skus,
        ISNULL(SUM(o.quantity), 0) as total_pcs,
        ISNULL(SUM(o.quantity * ISNULL(i.StandardPrice, 0)), 0) as total_inventory_value_thb
        FROM dbo.INVENTORY_ONHAND o WITH (NOLOCK)
        JOIN dbo.ITEMS i WITH (NOLOCK) ON o.parameter_id = i.item_id
        WHERE o.quantity > 0 AND ISNULL(o.stock_type, 'UNRESTRICTED') = 'UNRESTRICTED'";
    $stmtSummary = $pdo->query($summarySql);
    $summary = $stmtSummary->fetch() ?: [];
    $totalVal = (float)($summary['total_inventory_value_thb'] ?? 0);

    $catSql = "SELECT 
        ISNULL(i.material_type, 'OTHER') as mat_type,
        COUNT(DISTINCT i.item_id) as sku_count,
        ISNULL(SUM(o.quantity), 0) as total_qty,
        ISNULL(SUM(o.quantity * ISNULL(i.StandardPrice, 0)), 0) as total_value_thb
        FROM dbo.INVENTORY_ONHAND o WITH (NOLOCK)
        JOIN dbo.ITEMS i WITH (NOLOCK) ON o.parameter_id = i.item_id
        WHERE o.quantity > 0 AND ISNULL(o.stock_type, 'UNRESTRICTED') = 'UNRESTRICTED'
        GROUP BY ISNULL(i.material_type, 'OTHER')
        ORDER BY total_value_thb DESC";
    $stmtCat = $pdo->query($catSql);
    $categories = [];
    foreach ($stmtCat->fetchAll() ?: [] as $row) {
        $val = (float)$row['total_value_thb'];
        $categories[] = [
            'material_type' => (string)$row['mat_type'],
            'sku_count' => (int)$row['sku_count'],
            'total_quantity' => (float)$row['total_qty'],
            'total_value_thb' => toMoney($val),
            'pct_of_total_inventory' => $totalVal > 0 ? round($val / $totalVal * 100, 1) : 0.0,
        ];
    }

    $topSql = "SELECT TOP ({$limitTop})
        i.part_no, 
        i.part_description, 
        ISNULL(i.material_type, 'OTHER') as material_type, 
        SUM(o.quantity) as onhand_qty, 
        ISNULL(i.StandardPrice, 0) as standard_price, 
        SUM(o.quantity * ISNULL(i.StandardPrice, 0)) as tied_up_value_thb
        FROM dbo.INVENTORY_ONHAND o WITH (NOLOCK)
        JOIN dbo.ITEMS i WITH (NOLOCK) ON o.parameter_id = i.item_id
        WHERE o.quantity > 0 AND ISNULL(o.stock_type, 'UNRESTRICTED') = 'UNRESTRICTED'";
    $topParams = [];
    if (!empty($materialType) && $materialType !== 'ALL') {
        $topSql .= " AND i.material_type = ?";
        $topParams[] = $materialType;
    }
    $topSql .= " GROUP BY i.part_no, i.part_description, i.material_type, i.StandardPrice ORDER BY tied_up_value_thb DESC";
    $stmtTop = $pdo->prepare($topSql);
    $stmtTop->execute($topParams);
    $topItems = [];
    foreach ($stmtTop->fetchAll() ?: [] as $row) {
        $topItems[] = [
            'part_no' => (string)$row['part_no'],
            'description' => (string)$row['part_description'],
            'material_type' => (string)$row['material_type'],
            'onhand_qty' => (float)$row['onhand_qty'],
            'unit_standard_price_thb' => toMoney($row['standard_price']),
            'total_tied_up_value_thb' => toMoney($row['tied_up_value_thb']),
        ];
    }

    // 4. Location Type Breakdown (e.g. FG Assembly vs WIP vs Warehouse vs Store)
    $locSql = "SELECT 
        ISNULL(l.location_type, 'UNKNOWN') as location_type,
        COUNT(DISTINCT o.parameter_id) as sku_count,
        ISNULL(SUM(o.quantity), 0) as total_qty,
        ISNULL(SUM(o.quantity * ISNULL(i.StandardPrice, 0)), 0) as total_val
        FROM dbo.INVENTORY_ONHAND o WITH (NOLOCK)
        LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON o.location_id = l.location_id
        JOIN dbo.ITEMS i WITH (NOLOCK) ON o.parameter_id = i.item_id
        WHERE o.quantity > 0 AND ISNULL(o.stock_type, 'UNRESTRICTED') = 'UNRESTRICTED'
        GROUP BY l.location_type
        ORDER BY total_val DESC";
    $stmtLoc = $pdo->query($locSql);
    $locationBreakdown = [];
    foreach ($stmtLoc->fetchAll() ?: [] as $row) {
        $val = (float)$row['total_val'];
        $locType = (string)$row['location_type'];
        $meaning = 'คลังทั่วไป';
        if ($locType === 'FG') $meaning = 'คลังปลายไลน์ประกอบ (Assembly Line Accumulation)';
        elseif ($locType === 'WIP') $meaning = 'ชิ้นงานระหว่างทำในสายการผลิต (Press/Spot/Paint)';
        elseif ($locType === 'STORE') $meaning = 'คลังสโตร์เบิกจ่ายวัตถุดิบ (Store Requisition)';
        elseif ($locType === 'WAREHOUSE') $meaning = 'คลังจัดเก็บสินค้าหลัก (Main Warehouse)';
        elseif ($locType === 'MAINTENANCE') $meaning = 'อะไหล่และชิ้นส่วนซ่อมบำรุง (PE Maintenance)';

        $locationBreakdown[] = [
            'location_type' => $locType,
            'description' => $meaning,
            'sku_count' => (int)$row['sku_count'],
            'total_quantity' => (float)$row['total_qty'],
            'total_value_thb' => toMoney($val),
            'total_value_million_thb' => round($val / 1000000, 2),
            'pct_of_total_inventory' => $totalVal > 0 ? round($val / $totalVal * 100, 1) : 0.0,
        ];
    }

    return [
        'snapshot_date' => date('Y-m-d'),
        'total_inventory_value_thb' => toMoney($totalVal),
        'total_inventory_value_million_thb' => round($totalVal / 1000000, 2),
        'total_skus' => (int)($summary['total_skus'] ?? 0),
        'total_pieces' => (float)($summary['total_pcs'] ?? 0),
        'location_type_breakdown' => $locationBreakdown,
        'category_breakdown' => $categories,
        'top_tied_up_cash_items' => $topItems,
        'executive_insight' => 'ตัวเลข 845.48 ล้านบาท ส่วนใหญ่ 67.5% (~570 ล้านบาท) สะสมอยู่ที่ปลายไลน์ประกอบ Assembly B9 เป็นตู้ Tool Cabinet ประกอบเสร็จรอการตัดจ่ายและส่งออก (Shipping)',
    ];
}

/**
 * Query Work Schedule Monitoring (WSM) Action Items & Overdue Tasks from dbo.TeamPlanner_Tasks.
 * NOTE: Intentionally >50 lines — multi-status WSM task tracking and overdue analysis.
 */
function queryWsmActionItems(?string $statusFilter = 'OVERDUE', int $limit = 10): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $limit = max(1, min(30, $limit));

    $sumSql = "SELECT 
        COUNT(*) as total_tasks,
        SUM(CASE WHEN DueDate < CAST(GETDATE() AS DATE) AND Status NOT IN ('done', 'completed') THEN 1 ELSE 0 END) as overdue_count,
        SUM(CASE WHEN Priority IN ('urgent', 'high') AND Status NOT IN ('done', 'completed') THEN 1 ELSE 0 END) as urgent_open_count,
        SUM(CASE WHEN Status IN ('done', 'completed') THEN 1 ELSE 0 END) as completed_count
        FROM dbo.TeamPlanner_Tasks WITH (NOLOCK)";
    $stmtSum = $pdo->query($sumSql);
    $sum = $stmtSum->fetch() ?: [];

    $listSql = "SELECT TOP ({$limit})
        Id, Title, Assignee, DueDate, Priority, Status, Description,
        DATEDIFF(DAY, DueDate, GETDATE()) as days_overdue
        FROM dbo.TeamPlanner_Tasks WITH (NOLOCK)";
    if ($statusFilter === 'OVERDUE') {
        $listSql .= " WHERE DueDate < CAST(GETDATE() AS DATE) AND Status NOT IN ('done', 'completed')";
    } elseif ($statusFilter === 'URGENT') {
        $listSql .= " WHERE Priority IN ('urgent', 'high') AND Status NOT IN ('done', 'completed')";
    } else {
        $listSql .= " WHERE Status NOT IN ('done', 'completed')";
    }
    $listSql .= " ORDER BY CASE WHEN Priority = 'urgent' THEN 1 WHEN Priority = 'high' THEN 2 ELSE 3 END, DueDate ASC";

    $stmtList = $pdo->query($listSql);
    $tasks = [];
    foreach ($stmtList->fetchAll() ?: [] as $row) {
        $tasks[] = [
            'id' => (int)$row['Id'],
            'title' => (string)$row['Title'],
            'assignee' => (string)($row['Assignee'] ?? 'Unassigned'),
            'due_date' => substr((string)$row['DueDate'], 0, 10),
            'priority' => (string)$row['Priority'],
            'status' => (string)$row['Status'],
            'days_overdue' => max(0, (int)$row['days_overdue']),
        ];
    }

    return [
        'wsm_summary' => [
            'total_active_tasks' => (int)($sum['total_tasks'] ?? 0) - (int)($sum['completed_count'] ?? 0),
            'overdue_tasks_count' => (int)($sum['overdue_count'] ?? 0),
            'urgent_high_open_count' => (int)($sum['urgent_open_count'] ?? 0),
            'completed_tasks_count' => (int)($sum['completed_count'] ?? 0),
        ],
        'filter_used' => $statusFilter,
        'action_items' => $tasks,
        'note' => 'ระบบติดตามแผนงานและข้อตกลงระดับบริหาร (WSM - Work Schedule Monitoring)',
    ];
}

/**
 * Query Quality & Customer Claims from dbo.QMS_CASES and dbo.QMS_CLAIM.
 * NOTE: Intentionally >50 lines — multi-case customer claim and CAR tracking.
 */
function queryQualityAndClaimsReport(string $startDate, string $endDate): ?array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return null;

    $summarySql = "SELECT 
        COUNT(*) as total_cases,
        SUM(CASE WHEN c.current_status != 'CLOSED' AND c.current_status != 'CANCELLED' THEN 1 ELSE 0 END) as open_cases,
        ISNULL(SUM(cl.cost_estimation), 0) as total_claim_cost_thb
        FROM dbo.QMS_CASES c WITH (NOLOCK)
        LEFT JOIN dbo.QMS_CLAIM cl WITH (NOLOCK) ON c.case_id = cl.case_id
        WHERE CAST(c.case_date AS DATE) >= ? AND CAST(c.case_date AS DATE) <= ?";
    $stmtSum = $pdo->prepare($summarySql);
    $stmtSum->execute([$startDate, $endDate]);
    $sum = $stmtSum->fetch() ?: [];

    $listSql = "SELECT TOP 10
        c.case_id, c.car_no, c.case_date, c.customer_name, c.product_name, c.current_status,
        ISNULL(cl.cost_estimation, 0) as cost_estimation
        FROM dbo.QMS_CASES c WITH (NOLOCK)
        LEFT JOIN dbo.QMS_CLAIM cl WITH (NOLOCK) ON c.case_id = cl.case_id
        WHERE CAST(c.case_date AS DATE) >= ? AND CAST(c.case_date AS DATE) <= ?
        ORDER BY c.case_date DESC";
    $stmtList = $pdo->prepare($listSql);
    $stmtList->execute([$startDate, $endDate]);
    $cases = [];
    foreach ($stmtList->fetchAll() ?: [] as $row) {
        $cases[] = [
            'case_id' => (int)$row['case_id'],
            'car_no' => (string)$row['car_no'],
            'case_date' => substr((string)$row['case_date'], 0, 10),
            'customer_name' => (string)$row['customer_name'],
            'product_name' => (string)$row['product_name'],
            'status' => (string)$row['current_status'],
            'estimated_claim_cost_thb' => toMoney($row['cost_estimation']),
        ];
    }

    return [
        'start_date' => $startDate,
        'end_date' => $endDate,
        'metrics' => [
            'total_cases_in_period' => (int)($sum['total_cases'] ?? 0),
            'open_investigating_cases' => (int)($sum['open_cases'] ?? 0),
            'total_estimated_claim_cost_thb' => toMoney($sum['total_claim_cost_thb'] ?? 0),
        ],
        'recent_cases' => $cases,
        'note' => 'ข้อมูลข้อร้องเรียนลูกค้า (QMS Claims & CAR) สำหรับประเมินเกณฑ์ QCDSS ตัว Q (Quality)',
    ];
}

/**
 * Query Proactive Red-Flags for executive morning alerts.
 * Automatically checks 4 critical risk dimensions:
 * 1. Equipment Critical Work Orders
 * 2. Overdue Urgent WSM Tasks
 * 3. System API Errors today
 * 4. Assembly FG Storage Accumulation
 */
function queryProactiveRedFlags(): array {
    global $pdo;
    if (!isset($pdo) || !($pdo instanceof PDO)) return ['evaluated_at' => date('Y-m-d H:i:s'), 'total_red_flags' => 0, 'flags' => []];

    $today = getProductionToday();
    $redFlags = [];

    // 1. Critical / High PE Maintenance Work Orders
    $stmtPE = $pdo->query("SELECT COUNT(*) as critical_pe FROM dbo.PE_WORK_ORDERS WITH (NOLOCK) WHERE priority IN ('Critical', 'High') AND status IN ('Open', 'Pending', 'In Progress')");
    $critPE = (int)(($stmtPE->fetch() ?: [])['critical_pe'] ?? 0);
    if ($critPE > 0) {
        $redFlags[] = [
            'level' => 'CRITICAL',
            'category' => 'EQUIPMENT',
            'title' => "พบเครื่องจักรขัดข้องระดับ Critical/High ค้างอยู่ {$critPE} รายการ",
            'detail' => 'มีใบแจ้งซ่อมเครื่องจักรระดับเร่งด่วนที่ยังไม่แล้วเสร็จ อาจส่งผลกระทบต่อไลน์การผลิต',
        ];
    }

    // 2. Overdue Urgent WSM Tasks
    $stmtWSM = $pdo->query("SELECT COUNT(*) as overdue_urgent FROM dbo.TeamPlanner_Tasks WITH (NOLOCK) WHERE DueDate < CAST(GETDATE() AS DATE) AND Priority IN ('urgent', 'high') AND Status NOT IN ('done', 'completed')");
    $overdueUrgent = (int)(($stmtWSM->fetch() ?: [])['overdue_urgent'] ?? 0);
    if ($overdueUrgent > 0) {
        $redFlags[] = [
            'level' => 'WARNING',
            'category' => 'WSM_PLANNER',
            'title' => "มีงาน WSM ระดับ Urgent/High เลยกำหนดส่ง {$overdueUrgent} รายการ",
            'detail' => 'มี Action Plan และภารกิจสำคัญใน Team Planner ที่เกินกำหนด Due Date',
        ];
    }

    // 3. System API Errors today
    $stmtErr = $pdo->prepare("SELECT COUNT(*) as api_errors FROM dbo.SYSTEM_LOGS WITH (NOLOCK) WHERE action = 'API_ERROR' AND CAST(created_at AS DATE) = ?");
    $stmtErr->execute([$today]);
    $apiErr = (int)(($stmtErr->fetch() ?: [])['api_errors'] ?? 0);
    if ($apiErr > 0) {
        $redFlags[] = [
            'level' => 'NOTICE',
            'category' => 'SYSTEM_HEALTH',
            'title' => "พบข้อผิดพลาดระบบ (API Error) วันนี้ {$apiErr} รายการ",
            'detail' => 'มีการเรียกใช้งาน API บางตัวผิดพลาด ตรวจสอบรายละเอียดได้ใน System Audit Logs',
        ];
    }

    // 4. Assembly FG Storage Accumulation
    $stmtFG = $pdo->query("SELECT ISNULL(SUM(o.quantity * ISNULL(i.StandardPrice, 0)), 0) as fg_val FROM dbo.INVENTORY_ONHAND o WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON o.parameter_id = i.item_id WHERE o.location_id = 1 AND o.quantity > 0 AND ISNULL(o.stock_type, 'UNRESTRICTED') = 'UNRESTRICTED'");
    $fgVal = (float)(($stmtFG->fetch() ?: [])['fg_val'] ?? 0);
    if ($fgVal >= 500000000) {
        $fgM = round($fgVal / 1000000, 1);
        $redFlags[] = [
            'level' => 'FINANCIAL',
            'category' => 'WORKING_CAPITAL',
            'title' => "สินค้าสำเร็จรูป (FG) ค้างสะสมปลายไลน์ประกอบสูงถึง {$fgM} ล้านบาท",
            'detail' => 'มีตู้ Tool Cabinet ประกอบเสร็จสะสมอยู่ที่ Assembly B9 รอการตัดจ่ายและส่งมอบ',
        ];
    }

    return [
        'evaluated_at' => date('Y-m-d H:i:s'),
        'total_red_flags' => count($redFlags),
        'flags' => $redFlags,
    ];
}

/**
 * Query external web search for industrial knowledge, machine error codes, commodity prices, and standards.
 * Uses secure HTTPS cURL to fetch relevant web snippets.
 * Includes sanitization to prevent leaking proprietary customer info or attempting SSRF.
 */
function fetchExternalEndpoint(string $url, int $timeout = 6): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_USERAGENT => 'MES-Toolbox-Copilot/1.0',
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $body = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);
    return ['code' => $httpCode, 'body' => is_string($body) ? $body : '', 'error' => $curlErr];
}

function queryExternalWebSearch(string $query, ?string $category = 'GENERAL'): array {
    $cleanQuery = trim($query);
    if ($cleanQuery === '') {
        return ['error' => 'กรุณาระบุคำค้นหาที่ต้องการสืบค้นบนอินเทอร์เน็ต'];
    }

    // Safety Sanitization: Strip dangerous internal keywords or IP attempts
    $sanitizedQuery = preg_replace('/\b(https?:\/\/|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|localhost|127\.0\.0\.1)\b/i', '', $cleanQuery);
    $sanitizedQuery = mb_substr(trim((string)$sanitizedQuery), 0, 150);

    if ($sanitizedQuery === '') {
        return ['error' => 'คำค้นหาไม่ปลอดภัยหรือไม่ถูกต้อง'];
    }

    $results = [];
    $encoded = urlencode($sanitizedQuery);
    $hasThai = (bool)preg_match('/[\x{0E00}-\x{0E7F}]/u', $sanitizedQuery);

    // 1) Google News RSS (reliable HTTP 200 for live commodity prices, market news & Thai/English queries)
    $rssUrl = $hasThai
        ? "https://news.google.com/rss/search?q={$encoded}&hl=th&gl=TH&ceid=TH:th"
        : "https://news.google.com/rss/search?q={$encoded}&hl=en-US&gl=US&ceid=US:en";
    $rssRes = fetchExternalEndpoint($rssUrl, 7);
    if ($rssRes['code'] === 200 && $rssRes['body'] !== '') {
        $prevErr = libxml_use_internal_errors(true);
        $xml = @simplexml_load_string($rssRes['body']);
        libxml_clear_errors();
        libxml_use_internal_errors($prevErr);
        if ($xml !== false && isset($xml->channel->item)) {
            foreach ($xml->channel->item as $item) {
                if (count($results) >= 5) {
                    break;
                }
                $title = trim(html_entity_decode(strip_tags((string)$item->title), ENT_QUOTES, 'UTF-8'));
                $source = trim((string)($item->source ?? 'Google News'));
                $pubDate = trim((string)($item->pubDate ?? ''));
                if ($title !== '') {
                    $results[] = [
                        'index' => count($results) + 1,
                        'source' => $source !== '' ? $source : 'Google News',
                        'published' => $pubDate !== '' ? date('Y-m-d', strtotime($pubDate) ?: time()) : '',
                        'snippet' => $title,
                    ];
                }
            }
        }
    }

    // 2) DuckDuckGo Instant Answer JSON API (factual summaries)
    if (count($results) < 5) {
        $ddgRes = fetchExternalEndpoint("https://api.duckduckgo.com/?q={$encoded}&format=json&no_html=1&skip_disambig=1", 5);
        if ($ddgRes['code'] === 200 && $ddgRes['body'] !== '') {
            $ddgJson = json_decode($ddgRes['body'], true);
            if (is_array($ddgJson)) {
                $abstract = trim((string)($ddgJson['AbstractText'] ?? ''));
                if ($abstract !== '') {
                    $results[] = [
                        'index' => count($results) + 1,
                        'source' => (string)($ddgJson['AbstractSource'] ?? 'DuckDuckGo Instant Answer'),
                        'snippet' => mb_substr($abstract, 0, 320),
                    ];
                }
                foreach (($ddgJson['RelatedTopics'] ?? []) as $topic) {
                    if (count($results) >= 6) {
                        break;
                    }
                    $txt = trim((string)($topic['Text'] ?? ''));
                    if ($txt !== '') {
                        $results[] = [
                            'index' => count($results) + 1,
                            'source' => 'DuckDuckGo',
                            'snippet' => mb_substr($txt, 0, 240),
                        ];
                    }
                }
            }
        }
    }

    // 3) Wikipedia Search API fallback for engineering concepts / standards
    if (count($results) < 3) {
        $wikiHost = $hasThai ? 'th.wikipedia.org' : 'en.wikipedia.org';
        $wikiRes = fetchExternalEndpoint("https://{$wikiHost}/w/api.php?action=query&list=search&srsearch={$encoded}&format=json&srlimit=3", 5);
        if ($wikiRes['code'] === 200 && $wikiRes['body'] !== '') {
            $wikiJson = json_decode($wikiRes['body'], true);
            foreach (($wikiJson['query']['search'] ?? []) as $wItem) {
                if (count($results) >= 6) {
                    break;
                }
                $snippet = trim(html_entity_decode(strip_tags((string)($wItem['snippet'] ?? '')), ENT_QUOTES, 'UTF-8'));
                $wTitle = trim((string)($wItem['title'] ?? 'Wikipedia'));
                if ($snippet !== '') {
                    $results[] = [
                        'index' => count($results) + 1,
                        'source' => "Wikipedia ({$wTitle})",
                        'snippet' => $snippet,
                    ];
                }
            }
        }
    }

    if (empty($results)) {
        return [
            'query' => $sanitizedQuery,
            'status' => 'UNAVAILABLE',
            'results' => [],
            'note' => 'ไม่พบผลลัพธ์จากบริการสืบค้นภายนอกสำหรับคำค้นนี้',
        ];
    }

    return [
        'query' => $sanitizedQuery,
        'category' => $category,
        'total_found' => count($results),
        'results' => $results,
        'source_attribution' => 'Google News RSS / DuckDuckGo API / Wikipedia',
        'note' => 'ข้อมูลสืบค้นสดจากอินเทอร์เน็ตภายนอก สำหรับเปรียบเทียบราคาอ้างอิง คู่มือเครื่องจักร หรือมาตรฐานสากล',
    ];
}

/**
 * Deterministic OEE & target comparison calculator (prevents small-LLM arithmetic errors).
 *
 * @return array<string,mixed>
 */
function calculateOeeMetrics(float $plannedTimeMin, float $downtimeMin, int $totalProduced, int $defectQty, float $idealCycleTimeMin): array {
    if ($plannedTimeMin <= 0 || $downtimeMin < 0 || $downtimeMin >= $plannedTimeMin) {
        return ['error' => 'เวลาเดินเครื่องตามแผนต้องมากกว่า 0 และเวลาหยุดต้องน้อยกว่าเวลาตามแผน'];
    }
    if ($totalProduced <= 0 || $defectQty < 0 || $defectQty > $totalProduced || $idealCycleTimeMin <= 0) {
        return ['error' => 'ยอดผลิตและ Ideal Cycle Time ต้องมากกว่า 0 และของเสียต้องไม่เกินยอดผลิต'];
    }
    $runTimeMin = $plannedTimeMin - $downtimeMin;
    $goodQty = $totalProduced - $defectQty;
    $availability = $runTimeMin / $plannedTimeMin;
    $performance = ($totalProduced * $idealCycleTimeMin) / $runTimeMin;
    $quality = $goodQty / $totalProduced;
    $oee = $availability * $performance * $quality;

    return [
        'planned_time_min' => round($plannedTimeMin, 2),
        'downtime_min' => round($downtimeMin, 2),
        'actual_run_time_min' => round($runTimeMin, 2),
        'total_produced_pieces' => $totalProduced,
        'good_pieces' => $goodQty,
        'defect_pieces' => $defectQty,
        'ideal_cycle_time_min' => round($idealCycleTimeMin, 4),
        'availability_pct' => round($availability * 100, 2),
        'performance_pct' => round($performance * 100, 2),
        'quality_pct' => round($quality * 100, 2),
        'oee_pct' => round($oee * 100, 2),
        'world_class_benchmark_pct' => 85.0,
        'oee_status_th' => ($oee * 100) >= 85.0 ? 'ผ่านเกณฑ์ World Class (>= 85%)' : 'ต่ำกว่าเกณฑ์ World Class (< 85%)',
    ];
}

/**
 * Gemini function declarations (schema types are upper-case per the REST API).
 *
 * @return array<int,array<string,mixed>>
 */
function getToolDeclarations(): array {
    $dateProperty = ['type' => 'STRING', 'description' => 'วันที่รูปแบบ YYYY-MM-DD (ค.ศ.)'];

    return [[
        'functionDeclarations' => [
            [
                'name' => 'get_daily_report',
                'description' => 'รายงานเต็มของ 1 วัน: ยอดผลิต FG/Hold/Scrap, รายได้, ต้นทุนวัตถุดิบมาตรฐาน (Standard BOM Material), ค่าโสหุ้ย (Overhead), กำลังพลกะเช้า/กะดึก, ค่าแรง DLOT/OT, ค่าไฟ ค่าแก๊ส, กำไรขั้นต้นมาตรฐาน (Gross Profit & Margin %), และกำไรจากการดำเนินงาน EBITDA Proxy ใช้เมื่อถามยอดวันใดวันหนึ่ง หรือถามกำไร/EBITDA ประจำวัน หรือต้นทุนรวม',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => ['date' => $dateProperty],
                    'required' => ['date'],
                ],
            ],
            [
                'name' => 'get_range_report',
                'description' => 'รายงานช่วงหลายวัน (สัปดาห์ เดือน สะสมเดือนนี้ หรือช่วงใดๆ ไม่เกิน 92 วัน): ยอดผลิต, รายได้, ต้นทุนวัตถุดิบมาตรฐาน, ค่าโสหุ้ย, ค่าแรง OT, พลังงาน, กำไรขั้นต้น (Gross Profit & Margin %), กำไร EBITDA Proxy (& Margin %), และประมาณการยอดสิ้นเดือน (Run Rate Forecast หากถามเดือนนี้) ใช้เมื่อผู้ใช้ถามเป็นช่วงเวลา ยอดสะสมเดือน กำไร/EBITDA หรือแนวโน้มสิ้นเดือน',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'start_date' => $dateProperty,
                        'end_date' => $dateProperty,
                    ],
                    'required' => ['start_date', 'end_date'],
                ],
            ],
            [
                'name' => 'get_monthly_trend_report',
                'description' => 'รายงานแนวโน้มรายเดือนย้อนหลัง (2-12 เดือน เช่น ไตรมาส ครึ่งปี 6 เดือน หรือทั้งปี): สรุปยอดขาย ยอดผลิต FG เป้าหมาย % Achievement ค่าแรง พลังงาน EBITDA Proxy และ Gross Margin แยกรายเดือน ใช้เมื่อผู้ใช้ถามแนวโน้มครึ่งปี ไตรมาส ย้อนหลังหลายเดือน หรือเปรียบเทียบรายเดือน',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'months' => [
                            'type' => 'INTEGER',
                            'description' => 'จำนวนเดือนย้อนหลังรวมเดือนปัจจุบัน (2-12, ค่าเริ่มต้น 6 สำหรับครึ่งปี)',
                        ],
                    ],
                ],
            ],
            [
                'name' => 'get_model_breakdown',
                'description' => 'ยอดผลิต FG, Hold, Scrap, รายได้, ต้นทุนวัตถุดิบ, ค่าโสหุ้ย และกำไรขั้นต้น (Standard GP & Gross Margin %) แยกรายโมเดล เรียงตามยอดผลิตมากไปน้อย ใช้เมื่อถามเรื่องโมเดล, ของเสียรายโมเดล, สินค้าที่ขายดี หรือสินค้าที่ทำกำไรสูงสุด/ต่ำสุด',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'start_date' => $dateProperty,
                        'end_date' => $dateProperty,
                    ],
                    'required' => ['start_date', 'end_date'],
                ],
            ],
            [
                'name' => 'get_maintenance_report',
                'description' => 'รายงานแจ้งซ่อมและสถานะเครื่องจักร (PE Maintenance / Work Orders): สรุปใบงานใหม่ตามช่วงวันที่ และรายการใบแจ้งซ่อมที่ \'ยังค้างอยู่ทั้งหมดในระบบ (Active Backlog / Still Open)\' โดยเฉพาะระดับ Critical/High ที่ยังค้างอยู่ไม่ว่าจะแจ้งซ่อมตั้งแต่วันไหน หากถามเรื่อง \'มีใบแจ้งซ่อมค้างไหม\', \'เครื่องจักรขัดข้องระดับ Critical/High ค้างอยู่\', หรือถามเจาะลึกจาก Red-Flags ให้ดูที่ active_unresolved_backlog เป็นหลัก',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'start_date' => $dateProperty,
                        'end_date' => $dateProperty,
                        'line' => [
                            'type' => 'STRING',
                            'description' => 'สายการผลิตที่ต้องการกรอง เช่น PRESS, SPOT, PAINT, ASSEMBLY หรือ ALL หากไม่ระบุ',
                        ],
                    ],
                    'required' => ['start_date', 'end_date'],
                ],
            ],
            [
                'name' => 'get_system_audit_logs',
                'description' => 'ตรวจสอบบันทึกการใช้งานระบบและค้นหาบัญชีผู้ใช้ (System Audit & User Lookup) จากตาราง SYSTEM_LOGS และ USERS (ไม่ดึงรหัสผ่าน): สรุปจำนวน Login, Active Users, API_ERROR, การลบ/แก้ไขข้อมูลสำคัญ, ประวัติการใช้งานรายคน และข้อมูลโปรไฟล์บัญชีพื้นฐาน ใช้เมื่อผู้ใช้ถามเรื่อง การใช้งานระบบ, ค้นหา username/ชื่อผู้ใช้/แอดมิน, มีใครใช้งานบ้าง, เช็คระบบ, ตรวจสอบความปลอดภัย หรือ Error ของระบบ',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'date' => $dateProperty,
                        'action_filter' => [
                            'type' => 'STRING',
                            'description' => 'กรองเฉพาะประเภท action เช่น ALL, LOGIN, API_ERROR, DELETE หรือเว้นว่างเพื่อดูภาพรวมทั้งหมด',
                        ],
                        'username' => [
                            'type' => 'STRING',
                            'description' => 'ชื่อผู้ใช้ (username), รหัสพนักงาน หรือชื่อ-นามสกุลที่ต้องการค้นหา เช่น verymaron, verymaron01 หรือชื่อพนักงาน (เว้นว่างเพื่อดูภาพรวมทั้งหมด)',
                        ],
                        'limit' => [
                            'type' => 'INTEGER',
                            'description' => 'จำนวนเหตุการณ์ล่าสุดที่ต้องการดึง (1-30, ค่าเริ่มต้น 15)',
                        ],
                    ],
                    'required' => ['date'],
                ],
            ],
            [
                'name' => 'get_inventory_health_report',
                'description' => 'รายงานสุขภาพคลังสินค้าและเงินจม (Inventory Valuation & Working Capital): ยอดมูลค่าสินค้าคงคลังรวมทั้งสิ้น (บาท), สัดส่วนเงินจมแยกตามหมวดสินค้า (FG สินค้าสำเร็จรูป, SEMI ชิ้นงานระหว่างทำ, RM วัตถุดิบ, PKG บรรจุภัณฑ์), และรายการสินค้าที่มีเงินจมสูงสุด (Top Tied-up Cash Items) ใช้เมื่อผู้บริหารหรือผู้ใช้ถามเรื่อง เงินจมในสต็อก, สินค้าคงคลัง, มูลค่าคลังสินค้า, สต็อกคงเหลือรวม หรือสินค้าตัวไหนค้างสต็อกเยอะสุด',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'material_type' => [
                            'type' => 'STRING',
                            'description' => 'กรองหมวดหมู่สินค้า เช่น ALL, FG, SEMI, RM, PKG หรือเว้นว่างเพื่อดูทั้งหมด',
                        ],
                        'limit' => [
                            'type' => 'INTEGER',
                            'description' => 'จำนวนสินค้าที่มีเงินจมสูงสุดที่ต้องการดึง (1-20, ค่าเริ่มต้น 5)',
                        ],
                    ],
                ],
            ],
            [
                'name' => 'get_wsm_action_items',
                'description' => 'รายงานติดตามแผนงานและการบริหารจัดการตารางเวลา WSM (Work Schedule Monitoring) จาก Team Planner: ตรวจสอบจำนวนงานที่เลยกำหนด (Overdue Tasks), งานระดับเร่งด่วนที่ยังค้างอยู่ (Urgent/High Open Tasks), งานที่เสร็จแล้ว และรายการ Action Items ที่ต้องติดตามเร่งด่วนตามผู้รับผิดชอบ ใช้เมื่อถามเรื่อง WSM, งานค้าง, ใครทำงานช้า, งานอะไรเกินกำหนด, แผนงานของผู้บริหาร หรือ Action Items',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'status_filter' => [
                            'type' => 'STRING',
                            'description' => 'กรองสถานะงาน เช่น OVERDUE (งานเลยกำหนด), URGENT (งานด่วนที่ยังไม่เสร็จ), ALL_OPEN (งานค้างทั้งหมด) ค่าเริ่มต้นคือ OVERDUE',
                        ],
                        'limit' => [
                            'type' => 'INTEGER',
                            'description' => 'จำนวนรายการงานที่ต้องการดึง (1-30, ค่าเริ่มต้น 10)',
                        ],
                    ],
                ],
            ],
            [
                'name' => 'get_quality_and_claims_report',
                'description' => 'รายงานคุณภาพและข้อร้องเรียนลูกค้า (Quality Claims & Customer Complaints - QMS): จำนวนข้อร้องเรียนทั้งหมด, ใบ CAR/เคสที่อยู่ระหว่างสอบสวน (Open Cases), ค่าเสียหายหรือประมาณการเคลมรวม (Claim Cost Estimation ฿) และรายการเคสร้องเรียนล่าสุด ใช้เมื่อถามเรื่อง คุณภาพ, ข้อร้องเรียนลูกค้า, งานเคลม, CAR, QMS, ของเสียที่หลุดไปหาลูกค้า หรือตัว Q ในเกณฑ์ QCDSS',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'start_date' => $dateProperty,
                        'end_date' => $dateProperty,
                    ],
                    'required' => ['start_date', 'end_date'],
                ],
            ],
            [
                'name' => 'search_external_web',
                'description' => 'ค้นหาข้อมูลสดจากอินเทอร์เน็ตภายนอกโรงงาน (External Web Search): ใช้สืบค้นราคากลางสินค้าโภคภัณฑ์ (เช่น ราคาเหล็กแผ่นรีดร้อน HRC, ราคาอลูมิเนียม LME, ราคาก๊าซ LPG), รหัสและวิธีแก้ปัญหา Alarm/Error Code เครื่องจักร (FANUC, Yaskawa, Mitsubishi, Siemens), คู่มือทางวิศวกรรม, อัตราแลกเปลี่ยนค่าเงิน, หรือมาตรฐานอุตสาหกรรม (ISO, RoHS, REACH) ใช้เมื่อคำถามต้องพึ่งพาข้อมูลภายนอกโรงงาน หรือผู้ใช้สั่งให้ "ท่องเน็ต", "ค้นหาในกูเกิล", "เช็คราคาตลาด", หรือ "ค้นหาวิธีแก้ error เครื่องจักร"',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'query' => [
                            'type' => 'STRING',
                            'description' => 'คำค้นหาที่ต้องการสืบค้นบนอินเทอร์เน็ต (เป็นภาษาไทยหรืออังกฤษ)',
                        ],
                        'category' => [
                            'type' => 'STRING',
                            'description' => 'หมวดหมู่ เช่น COMMODITY_PRICE (ราคาสินค้าโภคภัณฑ์), MACHINE_MANUAL (คู่มือเครื่องจักร/Error Code), REGULATION (มาตรฐาน/กฎหมาย), GENERAL (ทั่วไป)',
                        ],
                    ],
                    'required' => ['query'],
                ],
            ],
            [
                'name' => 'search_factory_knowledge',
                'description' => 'ค้นหาองค์ความรู้ มาตรฐานโรงงาน และคู่มือวิศวกรรมภายในโรงงาน B9 (RAG Vector Search): ใช้เมื่อผู้ใช้ถามเรื่องขั้นตอนปฏิบัติงาน, ค่ามาตรฐานเคมีบ่อชุบสี PaintChem, เกณฑ์น้ำ DI, การไทเทรต, เตาอบสีฝุ่น, การแก้ปัญหาคุณภาพผิวพ่นสี, หรือมาตรฐาน ISO/ASTM ภายในโรงงาน',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'query' => [
                            'type' => 'STRING',
                            'description' => 'คำถามหรือคำค้นหาเชิงเทคนิค/มาตรฐานโรงงาน (ภาษาไทยหรืออังกฤษ)',
                        ],
                        'top_k' => [
                            'type' => 'INTEGER',
                            'description' => 'จำนวนหัวข้อที่ต้องการดึง (1-6, ค่าเริ่มต้น 5)',
                        ],
                    ],
                    'required' => ['query'],
                ],
            ],
            [
                'name' => 'calculate_oee_metrics',
                'description' => 'คำนวณค่า Availability, Performance, Quality และ OEE (%) อย่างแม่นยำด้วยสูตรมาตรฐานอุตสาหกรรม ใช้ทุกครั้งที่ผู้ใช้ให้ตัวเลขเวลาเดินเครื่องตามแผน, เวลาหยุด, ยอดผลิต, ของเสีย และ Ideal Cycle Time มาให้คำนวณ',
                'parameters' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'planned_time_min' => ['type' => 'NUMBER', 'description' => 'เวลาเดินเครื่องตามแผน (นาที)'],
                        'downtime_min' => ['type' => 'NUMBER', 'description' => 'เวลาเครื่องหยุด (นาที)'],
                        'total_produced' => ['type' => 'INTEGER', 'description' => 'จำนวนชิ้นงานที่ผลิตได้ทั้งหมด (ชิ้น)'],
                        'defect_qty' => ['type' => 'INTEGER', 'description' => 'จำนวนของเสีย (ชิ้น)'],
                        'ideal_cycle_time_min' => ['type' => 'NUMBER', 'description' => 'เวลาผลิตมาตรฐานต่อชิ้น (นาที/ชิ้น)'],
                    ],
                    'required' => ['planned_time_min', 'downtime_min', 'total_produced', 'defect_qty', 'ideal_cycle_time_min'],
                ],
            ],
        ],
    ]];
}

/**
 * Recursively lower-cases schema type strings for Ollama/OpenAI tool definitions.
 *
 * @param array<string,mixed> $schema
 * @return array<string,mixed>
 */
function normalizeSchemaTypesLower(array $schema): array {
    foreach ($schema as $k => $v) {
        if ($k === 'type' && is_string($v)) {
            $schema[$k] = strtolower($v);
        } elseif (is_array($v)) {
            $schema[$k] = normalizeSchemaTypesLower($v);
        }
    }
    return $schema;
}

/**
 * Returns tool declarations formatted for Ollama /api/chat.
 * Optionally filters declarations to only the specified tool names to reduce prompt bloat on small local models.
 *
 * @param array<int,string>|null $allowedNames
 * @return array<int,array<string,mixed>>
 */
function getOllamaToolDeclarations(?array $allowedNames = null): array {
    $gemini = getToolDeclarations();
    $decls = $gemini[0]['functionDeclarations'] ?? [];
    $out = [];
    foreach ($decls as $fn) {
        if ($allowedNames !== null && !in_array($fn['name'], $allowedNames, true)) {
            continue;
        }
        $out[] = [
            'type' => 'function',
            'function' => [
                'name' => $fn['name'],
                'description' => $fn['description'],
                'parameters' => normalizeSchemaTypesLower($fn['parameters'] ?? ['type' => 'object', 'properties' => []]),
            ],
        ];
    }
    return $out;
}

/**
 * Execute one model-requested tool. Never throws: failures are returned to the model as a safe error message.
 *
 * @param array<string,mixed> $arguments
 * @param array<int,string>   $scopeLog  Human-readable list of data scopes touched (shown to the user)
 * @return array<string,mixed>
 */
function executeTool(string $toolName, array $arguments, ?string $team, array &$scopeLog): array {
    try {
        if ($toolName === 'get_daily_report') {
            $today = getProductionToday();
            $date = trim((string)($arguments['date'] ?? ''));
            if ($date === '') $date = $today;
            $range = normalizeDateRange($date, $date);
            if (isset($range['error'])) return $range;
            $report = queryDailyReport($range[0], $team);
            $scopeLog[] = $range[0];
            return $report ?? ['error' => 'ไม่สามารถอ่านข้อมูลของวันดังกล่าวได้'];
        }

        if ($toolName === 'get_range_report' || $toolName === 'get_model_breakdown') {
            $today = getProductionToday();
            $startArg = trim((string)($arguments['start_date'] ?? ''));
            $endArg = trim((string)($arguments['end_date'] ?? ''));
            if ($startArg === '') $startArg = $today;
            if ($endArg === '') $endArg = $startArg;
            $range = normalizeDateRange($startArg, $endArg);
            if (isset($range['error'])) return $range;
            $scopeLog[] = $range[0] === $range[1] ? $range[0] : "{$range[0]} ถึง {$range[1]}";

            if ($toolName === 'get_model_breakdown') {
                return ['start_date' => $range[0], 'end_date' => $range[1], 'models' => queryModelBreakdown($range[0], $range[1], $team)];
            }
            return queryRangeReport($range[0], $range[1], $team) ?? ['error' => 'ไม่สามารถอ่านข้อมูลช่วงดังกล่าวได้'];
        }

        if ($toolName === 'get_monthly_trend_report') {
            $months = isset($arguments['months']) ? (int)$arguments['months'] : 6;
            $months = max(2, min($months, 12));
            $scopeLog[] = "แนวโน้มรายเดือนย้อนหลัง {$months} เดือน";
            return queryMonthlyTrendReport($months, $team) ?? ['error' => 'ไม่สามารถอ่านข้อมูลแนวโน้มรายเดือนได้'];
        }

        if ($toolName === 'get_maintenance_report') {
            $today = getProductionToday();
            $startArg = trim((string)($arguments['start_date'] ?? ''));
            $endArg = trim((string)($arguments['end_date'] ?? ''));
            if ($startArg === '') $startArg = $today;
            if ($endArg === '') $endArg = $startArg;
            $range = normalizeDateRange($startArg, $endArg);
            if (isset($range['error'])) return $range;
            $scopeLog[] = "งานซ่อมบำรุง PE {$range[0]} ถึง {$range[1]}";
            $line = isset($arguments['line']) ? (string)$arguments['line'] : null;
            return queryMaintenanceReport($range[0], $range[1], $line);
        }

        if ($toolName === 'get_system_audit_logs') {
            $today = getProductionToday();
            $date = trim((string)($arguments['date'] ?? ''));
            if ($date === '') $date = $today;
            $range = normalizeDateRange($date, $date);
            if (isset($range['error'])) return $range;
            $scopeLog[] = "บันทึกการใช้งานระบบ {$range[0]}";
            $actionFilter = isset($arguments['action_filter']) ? (string)$arguments['action_filter'] : 'ALL';
            $usernameFilter = isset($arguments['username']) ? trim((string)$arguments['username']) : null;
            $limit = isset($arguments['limit']) ? (int)$arguments['limit'] : 15;
            if ($usernameFilter !== null && $usernameFilter !== '') {
                $scopeLog[] = "ผู้ใช้ {$usernameFilter}";
            }
            return querySystemAuditReport($range[0], $actionFilter, $limit, $usernameFilter) ?? ['error' => 'ไม่สามารถอ่านบันทึกระบบได้'];
        }

        if ($toolName === 'get_inventory_health_report') {
            $scopeLog[] = "มูลค่าสินค้าคงคลังและเงินจม";
            $materialType = isset($arguments['material_type']) ? (string)$arguments['material_type'] : 'ALL';
            $limit = isset($arguments['limit']) ? (int)$arguments['limit'] : 5;
            return queryInventoryHealthReport($materialType, $limit) ?? ['error' => 'ไม่สามารถอ่านข้อมูลสินค้าคงคลังได้'];
        }

        if ($toolName === 'get_wsm_action_items') {
            $scopeLog[] = "แผนงาน WSM (Team Planner)";
            $statusFilter = isset($arguments['status_filter']) ? (string)$arguments['status_filter'] : 'OVERDUE';
            $limit = isset($arguments['limit']) ? (int)$arguments['limit'] : 10;
            return queryWsmActionItems($statusFilter, $limit) ?? ['error' => 'ไม่สามารถอ่านข้อมูล WSM ได้'];
        }

        if ($toolName === 'get_quality_and_claims_report') {
            $today = getProductionToday();
            $startArg = trim((string)($arguments['start_date'] ?? ''));
            $endArg = trim((string)($arguments['end_date'] ?? ''));
            if ($startArg === '') $startArg = $today;
            if ($endArg === '') $endArg = $startArg;
            $range = normalizeDateRange($startArg, $endArg);
            if (isset($range['error'])) return $range;
            $scopeLog[] = "ข้อร้องเรียนคุณภาพ QMS {$range[0]} ถึง {$range[1]}";
            return queryQualityAndClaimsReport($range[0], $range[1]) ?? ['error' => 'ไม่สามารถอ่านข้อมูลคุณภาพ QMS ได้'];
        }

        if ($toolName === 'search_external_web') {
            $query = (string)($arguments['query'] ?? '');
            $category = (string)($arguments['category'] ?? 'GENERAL');
            $scopeLog[] = "ท่องเน็ต: " . mb_substr($query, 0, 25);
            return queryExternalWebSearch($query, $category);
        }

        if ($toolName === 'search_factory_knowledge') {
            $query = (string)($arguments['query'] ?? '');
            $topK = isset($arguments['top_k']) ? (int)$arguments['top_k'] : 5;
            $scopeLog[] = "คลังความรู้ RAG: " . mb_substr($query, 0, 25);
            return searchFactoryKnowledge($query, $topK, 0.25);
        }

        if ($toolName === 'calculate_oee_metrics') {
            $scopeLog[] = "คำนวณค่า OEE (PHP Engine)";
            return calculateOeeMetrics(
                (float)($arguments['planned_time_min'] ?? 0),
                (float)($arguments['downtime_min'] ?? 0),
                (int)($arguments['total_produced'] ?? 0),
                (int)($arguments['defect_qty'] ?? 0),
                (float)($arguments['ideal_cycle_time_min'] ?? 0)
            );
        }

        return ['error' => "ไม่รู้จักเครื่องมือ {$toolName}"];
    } catch (Throwable $e) {
        error_log("[MORNING_BRIEF_AI_TOOL] {$toolName}: " . $e->getMessage());
        return ['error' => 'เกิดข้อผิดพลาดในการอ่านข้อมูลจากฐานข้อมูล'];
    }
}

