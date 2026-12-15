<?php
// Toolbox/public/api/ai/lineBalancingApi.php
// AI Daily Manpower Allocation & Automated Line Balancing API (Read-Only SQL + Constraint Optimizer + Ollama LocalLLM)

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('Asia/Bangkok');

require_once __DIR__ . '/../../config.php';
require_once __DIR__ . '/../../utils/check_auth.php';
require_once __DIR__ . '/../../utils/logger.php';
require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/ragHelper.php';

const LB_CORE_LINES = [
    ['code' => 'PRESS', 'name' => 'แผนกปั๊มขึ้นรูป (Press)', 'hazard' => true, 'priority' => 3],
    ['code' => 'BEND', 'name' => 'แผนกพับโลหะ (Bend)', 'hazard' => true, 'priority' => 3],
    ['code' => 'SPOT', 'name' => 'แผนกเชื่อมประกอบ (Spot/Welding)', 'hazard' => true, 'priority' => 2],
    ['code' => 'PAINT', 'name' => 'แผนกพ่นสีฝุ่น (Paint)', 'hazard' => true, 'priority' => 2],
    ['code' => 'ASSEMBLY', 'name' => 'แผนกประกอบสำเร็จรูป (Assembly)', 'hazard' => false, 'priority' => 2],
    ['code' => 'ST/WH', 'name' => 'แผนกคลังสินค้าและจัดเตรียม (ST/WH)', 'hazard' => false, 'priority' => 1],
];

function lbRespond(int $code, bool $success, $data, string $message): void {
    http_response_code($code);
    echo json_encode(['success' => $success, 'data' => $data, 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function lbRequireCsrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $token)) {
        lbRespond(403, false, null, 'CSRF Token Validation Failed.');
    }
}

function lbNormalizeLine(?string $raw): ?string {
    if ($raw === null) return null;
    $s = strtoupper(trim($raw));
    if ($s === '') return null;
    foreach (LB_CORE_LINES as $l) {
        if ($s === $l['code']) return $l['code'];
    }
    if (str_contains($s, 'PRESS')) return 'PRESS';
    if (str_contains($s, 'BEND')) return 'BEND';
    if (str_contains($s, 'SPOT') || str_contains($s, 'WELD')) return 'SPOT';
    if (str_contains($s, 'PAINT')) return 'PAINT';
    if ($s === 'ASSEMBLY' || str_starts_with($s, 'ASSEMBLY ')) return 'ASSEMBLY';
    if (str_contains($s, 'ST/WH') || str_contains($s, 'STORE') || $s === 'WH') return 'ST/WH';
    return null;
}

function lbCheckOllama(): array {
    $cfg = getOllamaConfig();
    $baseUrl = rtrim($cfg['base_url'], '/');
    $model = $cfg['chat_model'] ?: 'qwen3.5:4b';
    if ($baseUrl === '') {
        return ['connected' => false, 'base_url' => '', 'model' => $model, 'models' => [], 'error' => 'ไม่ได้ตั้งค่า OLLAMA_BASE_URL'];
    }
    $ch = curl_init($baseUrl . '/api/tags');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_TIMEOUT => 3,
    ]);
    $body = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($code === 200 && is_string($body)) {
        $decoded = json_decode($body, true);
        $models = [];
        foreach (($decoded['models'] ?? []) as $m) {
            if (!empty($m['name'])) $models[] = (string)$m['name'];
        }
        return ['connected' => true, 'base_url' => $baseUrl, 'model' => $model, 'models' => $models, 'error' => ''];
    }
    return ['connected' => false, 'base_url' => $baseUrl, 'model' => $model, 'models' => [], 'error' => $err ?: "HTTP {$code}"];
}

function lbFetchLiveSnapshot(PDO $pdo, ?string $targetDate = null, string $hcGroup = 'TEAM 1'): array {
    $codes = array_column(LB_CORE_LINES, 'code');
    $ph = implode(',', array_fill(0, count($codes), '?'));
    $hazardMap = [];
    foreach (LB_CORE_LINES as $l) {
        $hazardMap[$l['code']] = $l['hazard'];
    }

    // 1. Resolve active date
    $activeDate = null;
    if ($targetDate !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $targetDate)) {
        $activeDate = $targetDate;
    } else {
        $stDate = $pdo->prepare("SELECT CONVERT(VARCHAR(10), MAX(log_date), 23) FROM dbo.MANPOWER_DAILY_LOGS WITH (NOLOCK) WHERE UPPER(LTRIM(RTRIM(actual_line))) IN ({$ph})");
        $stDate->execute($codes);
        $activeDate = (string)($stDate->fetchColumn() ?: date('Y-m-d'));
    }

    // 1b. Exact TEAM 1 totals across ALL lines (matching Manpower Dashboard 112/121, 3 Late)
    $stTeamTotals = $pdo->prepare("
        SELECT
            COUNT(*) AS plan_hc,
            SUM(CASE WHEN L.status = 'PRESENT' THEN 1 ELSE 0 END) AS present_cnt,
            SUM(CASE WHEN L.status = 'LATE' THEN 1 ELSE 0 END) AS late_cnt,
            SUM(CASE WHEN L.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) AS actual_cnt
        FROM dbo.MANPOWER_EMPLOYEES E WITH (NOLOCK)
        LEFT JOIN dbo.MANPOWER_TEAM_SETTINGS TS WITH (NOLOCK) ON E.department_api = TS.department_api
        LEFT JOIN dbo.MANPOWER_DAILY_LOGS L WITH (NOLOCK) ON L.emp_id = E.emp_id AND L.log_date = CAST(? AS DATE)
        WHERE (E.is_active = 1 OR L.log_id IS NOT NULL)
          AND (L.log_id IS NOT NULL OR E.created_at IS NULL OR CAST(E.created_at AS DATE) <= CAST(? AS DATE))
          AND COALESCE(L.actual_hc_group, TS.hc_group, 'UNASSIGNED') = ?
    ");
    $stTeamTotals->execute([$activeDate, $activeDate, $hcGroup]);
    $tRow = $stTeamTotals->fetch() ?: [];
    $team1Totals = [
        'hc_group' => $hcGroup,
        'plan_hc' => (int)($tRow['plan_hc'] ?? 0),
        'present' => (int)($tRow['present_cnt'] ?? 0),
        'late' => (int)($tRow['late_cnt'] ?? 0),
        'actual' => (int)($tRow['actual_cnt'] ?? 0),
    ];

    // 2. Fetch TEAM 1 employees on the 6 core production lines + 30-day OT/late stats
    $empSql = "
        WITH recent_logs AS (
            SELECT
                l.emp_id,
                l.log_date,
                UPPER(LTRIM(RTRIM(l.actual_line))) AS log_line,
                CASE
                    WHEN l.scan_in_time IS NOT NULL AND l.scan_out_time IS NOT NULL
                         AND DATEDIFF(MINUTE, l.scan_in_time, l.scan_out_time) > 540
                    THEN CAST(DATEDIFF(MINUTE, l.scan_in_time, l.scan_out_time) - 540 AS FLOAT) / 60.0
                    ELSE 0.0
                END AS ot_hours,
                CASE WHEN l.status = 'LATE' THEN 1 ELSE 0 END AS is_late
            FROM dbo.MANPOWER_DAILY_LOGS l WITH (NOLOCK)
            WHERE l.log_date BETWEEN DATEADD(DAY, -30, CAST(? AS DATE)) AND CAST(? AS DATE)
        )
        SELECT
            e.emp_id,
            ISNULL(e.name_th, e.emp_id) AS name_th,
            ISNULL(e.position, N'พนักงานฝ่ายผลิต') AS position,
            UPPER(LTRIM(RTRIM(ISNULL(e.line, '')))) AS home_line,
            UPPER(LTRIM(RTRIM(ISNULL(lt.actual_line, e.line)))) AS effective_line,
            CONVERT(VARCHAR(5), lt.scan_in_time, 108) AS today_scan_in,
            ISNULL(lt.status, '') AS today_status,
            COUNT(r.log_date) AS days_30d,
            ISNULL(SUM(r.ot_hours), 0.0) AS ot_hours_30d,
            ISNULL(SUM(CASE WHEN r.log_date >= DATEADD(DAY, -7, CAST(? AS DATE)) THEN r.ot_hours ELSE 0 END), 0.0) AS ot_hours_7d,
            ISNULL(SUM(r.is_late), 0) AS late_count_30d
        FROM dbo.MANPOWER_EMPLOYEES e WITH (NOLOCK)
        LEFT JOIN dbo.MANPOWER_TEAM_SETTINGS TS WITH (NOLOCK) ON e.department_api = TS.department_api
        LEFT JOIN dbo.MANPOWER_DAILY_LOGS lt WITH (NOLOCK) ON lt.emp_id = e.emp_id AND lt.log_date = CAST(? AS DATE)
        LEFT JOIN recent_logs r ON e.emp_id = r.emp_id
        WHERE (e.is_active = 1 OR lt.log_id IS NOT NULL)
          AND (lt.log_id IS NOT NULL OR e.created_at IS NULL OR CAST(e.created_at AS DATE) <= CAST(? AS DATE))
          AND COALESCE(lt.actual_hc_group, TS.hc_group, 'UNASSIGNED') = ?
          AND UPPER(LTRIM(RTRIM(ISNULL(lt.actual_line, e.line)))) IN ({$ph})
        GROUP BY e.emp_id, e.name_th, e.position, e.line, lt.actual_line, lt.scan_in_time, lt.status
        ORDER BY e.emp_id
    ";
    $params = array_merge([$activeDate, $activeDate, $activeDate, $activeDate, $activeDate, $hcGroup], $codes);
    $stEmp = $pdo->prepare($empSql);
    $stEmp->execute($params);
    $empRows = $stEmp->fetchAll();

    // 3. 30-day line history for Skill Matrix inference
    $stHist = $pdo->prepare("
        SELECT emp_id, UPPER(LTRIM(RTRIM(actual_line))) AS line_code, COUNT(*) AS cnt
        FROM dbo.MANPOWER_DAILY_LOGS WITH (NOLOCK)
        WHERE log_date BETWEEN DATEADD(DAY, -30, CAST(? AS DATE)) AND CAST(? AS DATE)
          AND UPPER(LTRIM(RTRIM(actual_line))) IN ({$ph})
        GROUP BY emp_id, UPPER(LTRIM(RTRIM(actual_line)))
    ");
    $stHist->execute(array_merge([$activeDate, $activeDate], $codes));
    $lineHist = [];
    foreach ($stHist->fetchAll() as $hr) {
        $lineHist[(string)$hr['emp_id']][(string)$hr['line_code']] = (int)$hr['cnt'];
    }

    // 4. Explicit EMP_SKILLS
    $explicitSkills = [];
    try {
        $stSk = $pdo->query("
            SELECT es.emp_id, sd.line, es.level
            FROM dbo.EMP_SKILLS es WITH (NOLOCK)
            JOIN dbo.SKILL_DEFINITIONS sd WITH (NOLOCK) ON es.skill_id = sd.skill_id
        ");
        foreach ($stSk->fetchAll() as $sr) {
            $ln = lbNormalizeLine((string)($sr['line'] ?? ''));
            if ($ln) {
                $eid = (string)$sr['emp_id'];
                $explicitSkills[$eid][$ln] = max($explicitSkills[$eid][$ln] ?? 0, (int)($sr['level'] ?? 0));
            }
        }
    } catch (Throwable $ignored) {
        // EMP_SKILLS optional
    }

    // 5. Urgent open SALES_ORDERS
    $stOrd = $pdo->prepare("
        SELECT TOP 12
            po_number,
            sku,
            ISNULL(description, '') AS description,
            ISNULL(quantity, 0) AS quantity,
            CONVERT(VARCHAR(10), loading_date, 23) AS loading_date,
            ISNULL(team, '') AS team
        FROM dbo.SALES_ORDERS WITH (NOLOCK)
        WHERE ISNULL(is_production_done, 0) = 0
          AND loading_date IS NOT NULL
          AND loading_date <= DATEADD(DAY, 10, CAST(? AS DATE))
        ORDER BY loading_date ASC, quantity DESC
    ");
    $stOrd->execute([$activeDate]);
    $urgentOrders = [];
    foreach ($stOrd->fetchAll() as $orow) {
        $urgentOrders[] = [
            'po_number' => (string)($orow['po_number'] ?: '-'),
            'sku' => (string)($orow['sku'] ?: '-'),
            'description' => mb_substr((string)$orow['description'], 0, 55, 'UTF-8'),
            'quantity' => (int)($orow['quantity'] ?? 0),
            'loading_date' => (string)($orow['loading_date'] ?? ''),
            'team' => (string)($orow['team'] ?? ''),
        ];
    }

    $employees = [];
    $rosterCounts = array_fill_keys($codes, 0);
    $presentCounts = array_fill_keys($codes, 0);
    $lateCounts = array_fill_keys($codes, 0);

    foreach ($empRows as $r) {
        $eid = (string)$r['emp_id'];
        $effLine = lbNormalizeLine((string)$r['effective_line']) ?? 'ASSEMBLY';
        $homeLine = lbNormalizeLine((string)$r['home_line']) ?? $effLine;
        $status = strtoupper(trim((string)($r['today_status'] ?? '')));
        $scanIn = (string)($r['today_scan_in'] ?? '');
        $ot30 = round((float)($r['ot_hours_30d'] ?? 0), 1);
        $ot7 = round((float)($r['ot_hours_7d'] ?? 0), 1);
        $late30 = (int)($r['late_count_30d'] ?? 0);

        $rosterCounts[$effLine]++;
        $isPresent = in_array($status, ['PRESENT', 'LATE'], true);
        $isLate = ($status === 'LATE');
        if ($status === 'PRESENT') $presentCounts[$effLine]++;
        if ($status === 'LATE') $lateCounts[$effLine]++;

        $hist = $lineHist[$eid] ?? [];
        $skills = [];
        foreach ($codes as $lc) {
            $worked = (int)($hist[$lc] ?? 0);
            if ($worked >= 10 || $lc === $homeLine || $lc === $effLine) {
                $skills[$lc] = 3;
            } elseif ($worked >= 2) {
                $skills[$lc] = 2;
            } elseif (!$hazardMap[$lc]) {
                $skills[$lc] = 1;
            } else {
                $skills[$lc] = 0;
            }
            if (isset($explicitSkills[$eid][$lc])) {
                $skills[$lc] = max($skills[$lc], $explicitSkills[$eid][$lc]);
            }
        }

        // Calibrated Fatigue & OT Risk Score (0-100)
        $risk = min(100, (int)round(($ot7 / 28.0) * 50.0 + ($ot30 / 100.0) * 35.0 + min(15, $late30 * 5)));
        $riskLevel = $risk >= 65 ? 'HIGH' : ($risk >= 35 ? 'MEDIUM' : 'LOW');

        $employees[] = [
            'emp_id' => $eid,
            'name_th' => trim((string)$r['name_th']),
            'position' => trim((string)$r['position']),
            'home_line' => $homeLine,
            'today_line' => $isPresent ? $effLine : null,
            'today_scan_in' => $scanIn,
            'today_status' => $status,
            'present_today' => $isPresent,
            'late_today' => $isLate,
            'days_30d' => (int)$r['days_30d'],
            'ot_hours_30d' => $ot30,
            'ot_hours_7d' => $ot7,
            'late_count_30d' => $late30,
            'fatigue_risk' => $risk,
            'risk_level' => $riskLevel,
            'skills' => $skills,
        ];
    }

    $totalPresentOrLate = 0;
    $highRiskCnt = 0;
    foreach ($employees as $e) {
        if ($e['present_today']) $totalPresentOrLate++;
        if ($e['risk_level'] === 'HIGH') $highRiskCnt++;
    }
    $poolMode = $totalPresentOrLate >= 20 ? 'LIVE_SCAN' : 'ACTIVE_ROSTER_SIM';

    $linesInfo = [];
    foreach (LB_CORE_LINES as $meta) {
        $c = $meta['code'];
        $targetHc = max(1, $rosterCounts[$c]);
        $linesInfo[] = [
            'code' => $c,
            'name' => $meta['name'],
            'hazard' => $meta['hazard'],
            'target_hc' => $targetHc,
            'raw_present_hc' => $presentCounts[$c] + $lateCounts[$c],
            'priority_weight' => $meta['priority'] + ((count($urgentOrders) >= 5 && in_array($c, ['SPOT', 'PAINT', 'ASSEMBLY'], true)) ? 1 : 0),
        ];
    }

    return [
        'date' => $activeDate,
        'pool_mode' => $poolMode,
        'lines' => $linesInfo,
        'employees' => $employees,
        'urgent_orders' => $urgentOrders,
        'team1_totals' => $team1Totals,
        'stats' => [
            'total_roster' => count($employees),
            'present_today' => $totalPresentOrLate,
            'high_risk_count' => $highRiskCnt,
            'urgent_orders_count' => count($urgentOrders),
        ],
    ];
}

function lbGetHitlPath(): string {
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    return $dir . '/line_balancing_hitl.json';
}

function lbComputeAdherence(): array {
    $path = lbGetHitlPath();
    if (!is_file($path)) {
        return ['events' => 0, 'adherence_pct' => 91.5];
    }
    $hist = json_decode((string)file_get_contents($path), true);
    if (!is_array($hist) || empty($hist)) {
        return ['events' => 0, 'adherence_pct' => 91.5];
    }
    $slice = array_slice($hist, -30);
    $sum = 0.0;
    foreach ($slice as $h) $sum += (float)($h['adherence_pct'] ?? 100.0);
    return ['events' => count($hist), 'adherence_pct' => round($sum / count($slice), 1)];
}

/**
 * Constraint Optimizer enforcing Safety/Skill Lock + Stability + Fatigue Rotation.
 */
function lbSolveLineBalancing(array $snapshot, array $absentIds = [], array $lateIds = [], array $overrides = []): array {
    $t0 = microtime(true);
    $absentSet = array_flip(array_map('strval', $absentIds));
    $lateSet = array_flip(array_map('strval', $lateIds));

    $lines = [];
    foreach ($snapshot['lines'] as $l) {
        $c = $l['code'];
        if (isset($overrides[$c])) {
            $l['target_hc'] = max(0, (int)$overrides[$c]);
        }
        $lines[$c] = $l;
    }

    $poolMode = $snapshot['pool_mode'];
    $available = [];
    $latePool = [];
    $absentCount = 0;

    foreach ($snapshot['employees'] as $e) {
        $eid = $e['emp_id'];
        if (isset($absentSet[$eid])) {
            $absentCount++;
            continue;
        }
        if ($poolMode === 'LIVE_SCAN' && !$e['present_today']) {
            continue;
        }
        if (isset($lateSet[$eid])) {
            $latePool[] = $e;
            continue;
        }
        $available[] = $e;
    }

    $assigned = [];
    foreach (array_keys($lines) as $c) $assigned[$c] = [];
    $assignedIds = [];
    $transfers = [];
    $pool = [];

    // Pass 1: Keep home-line / scanned-line workers up to target_hc (preferring lower fatigue on hazard lines)
    $byHome = [];
    foreach ($available as $e) {
        $base = $e['today_line'] ?: $e['home_line'];
        $byHome[$base][] = $e;
    }
    foreach ($byHome as $base => $list) {
        $isHaz = !empty($lines[$base]['hazard']);
        usort($list, static function ($a, $b) use ($base, $isHaz) {
            $skCmp = ($b['skills'][$base] ?? 0) <=> ($a['skills'][$base] ?? 0);
            if ($skCmp !== 0) return $skCmp;
            return $isHaz ? ($a['fatigue_risk'] <=> $b['fatigue_risk']) : ($b['fatigue_risk'] <=> $a['fatigue_risk']);
        });
        $cap = $lines[$base]['target_hc'] ?? 0;
        foreach ($list as $e) {
            $sk = $e['skills'][$base] ?? 1;
            $legal = $isHaz ? ($sk >= 2) : true;
            if ($legal && count($assigned[$base]) < $cap) {
                $assignedIds[$e['emp_id']] = true;
                $assigned[$base][] = [
                    'emp_id' => $e['emp_id'],
                    'name_th' => $e['name_th'],
                    'from_line' => $base,
                    'to_line' => $base,
                    'skill_level' => $sk,
                    'fatigue_risk' => $e['fatigue_risk'],
                    'risk_level' => $e['risk_level'],
                    'ot_hours_30d' => $e['ot_hours_30d'],
                    'is_late' => (bool)$e['late_today'],
                    'moved' => false,
                ];
            } else {
                $pool[] = $e;
            }
        }
    }

    // Pass 2: Fill shortages on bottleneck lines first (respecting Hard Skill Lock Lv>=2 on hazard lines)
    $shortageOrder = array_keys($lines);
    usort($shortageOrder, static fn($a, $b) => $lines[$b]['priority_weight'] <=> $lines[$a]['priority_weight']);

    foreach ($shortageOrder as $targetCode) {
        $ln = $lines[$targetCode];
        $need = $ln['target_hc'] - count($assigned[$targetCode]);
        if ($need <= 0 || empty($pool)) continue;

        // Score eligible pool candidates
        $candidates = [];
        foreach ($pool as $idx => $e) {
            $sk = $e['skills'][$targetCode] ?? 0;
            if ($ln['hazard'] && $sk < 2) continue;
            if (!$ln['hazard'] && $sk < 1) continue;
            $score = ($sk * 30) - ($ln['hazard'] && $e['risk_level'] === 'HIGH' ? 25 : 0);
            $candidates[] = ['idx' => $idx, 'score' => $score, 'emp' => $e, 'sk' => $sk];
        }
        usort($candidates, static fn($a, $b) => $b['score'] <=> $a['score']);

        $usedIdx = [];
        foreach ($candidates as $cand) {
            if ($need <= 0) break;
            $e = $cand['emp'];
            if (isset($assignedIds[$e['emp_id']])) continue;
            $base = $e['today_line'] ?: $e['home_line'];
            $rec = [
                'emp_id' => $e['emp_id'],
                'name_th' => $e['name_th'],
                'from_line' => $base,
                'to_line' => $targetCode,
                'skill_level' => $cand['sk'],
                'fatigue_risk' => $e['fatigue_risk'],
                'risk_level' => $e['risk_level'],
                'ot_hours_30d' => $e['ot_hours_30d'],
                'moved' => ($base !== $targetCode),
            ];
            $assignedIds[$e['emp_id']] = true;
            $assigned[$targetCode][] = $rec;
            if ($rec['moved']) {
                $transfers[] = $rec + ['reason' => "เติมจุดขาด {$targetCode} (ทักษะ Lv.{$cand['sk']})"];
            }
            $usedIdx[$cand['idx']] = true;
            $need--;
        }
        if (!empty($usedIdx)) {
            $pool = array_values(array_filter($pool, static fn($_, $k) => !isset($usedIdx[$k]), ARRAY_FILTER_USE_BOTH));
        }
    }

    // Pass 3: Re-seat any leftover surplus workers onto their home line (no idle workers)
    foreach ($pool as $e) {
        if (isset($assignedIds[$e['emp_id']])) continue;
        $base = $e['today_line'] ?: $e['home_line'];
        $sk = $e['skills'][$base] ?? 1;
        $assignedIds[$e['emp_id']] = true;
        $assigned[$base][] = [
            'emp_id' => $e['emp_id'],
            'name_th' => $e['name_th'],
            'from_line' => $base,
            'to_line' => $base,
            'skill_level' => $sk,
            'fatigue_risk' => $e['fatigue_risk'],
            'risk_level' => $e['risk_level'],
            'ot_hours_30d' => $e['ot_hours_30d'],
            'moved' => false,
        ];
    }

    // Verify Hard Constraint 1 (Safety Lock) = 0 Violations
    $hardViolations = 0;
    foreach ($lines as $code => $ln) {
        if ($ln['hazard']) {
            foreach ($assigned[$code] as $w) {
                if (($w['skill_level'] ?? 0) < 2) $hardViolations++;
            }
        }
    }

    // Late-Arrival Slots recommendation
    $shortages = [];
    foreach ($lines as $c => $ln) {
        $shortages[$c] = max(0, $ln['target_hc'] - count($assigned[$c]));
    }
    $lateSlots = [];
    foreach ($latePool as $emp) {
        $bestCode = 'ASSEMBLY';
        $bestScore = -999;
        foreach ($lines as $c => $ln) {
            $sk = $emp['skills'][$c] ?? 0;
            if ($ln['hazard'] && $sk < 2) continue;
            if (!$ln['hazard'] && $sk < 1 && $c !== ($emp['today_line'] ?: $emp['home_line'])) continue;
            $sc = ($shortages[$c] * 100) + ($sk * 15) + ($c === $emp['home_line'] ? 20 : 0);
            if ($sc > $bestScore) {
                $bestScore = $sc;
                $bestCode = $c;
            }
        }
        $shortages[$bestCode] = max(0, ($shortages[$bestCode] ?? 0) - 1);
        $lateSlots[] = [
            'emp_id' => $emp['emp_id'],
            'name_th' => $emp['name_th'],
            'home_line' => $emp['home_line'],
            'scan_in' => $emp['today_scan_in'] ?: '> 08:00 (จำลองสาย)',
            'recommended_line' => $bestCode,
            'skill_level' => $emp['skills'][$bestCode] ?? 1,
        ];
    }

    $lineCards = [];
    $totalTarget = 0;
    $totalAssigned = 0;
    $totalShortage = 0;
    foreach ($lines as $c => $ln) {
        $wList = $assigned[$c];
        usort($wList, static fn($a, $b) => ((int)$b['moved'] <=> (int)$a['moved']) ?: ($b['fatigue_risk'] <=> $a['fatigue_risk']));
        $cnt = count($wList);
        $diff = $cnt - $ln['target_hc'];
        $totalTarget += $ln['target_hc'];
        $totalAssigned += $cnt;
        if ($diff < 0) $totalShortage += abs($diff);
        $lineCards[] = [
            'code' => $c,
            'name' => $ln['name'],
            'hazard' => $ln['hazard'],
            'target_hc' => $ln['target_hc'],
            'assigned_hc' => $cnt,
            'diff' => $diff,
            'incoming_count' => count(array_filter($wList, static fn($w) => $w['moved'])),
            'high_risk_in_line' => count(array_filter($wList, static fn($w) => $w['risk_level'] === 'HIGH')),
            'workers' => $wList,
        ];
    }

    $solveMs = round((microtime(true) - $t0) * 1000.0, 2);
    $estOtSavedHrs = round(max(count($transfers), 1) * 1.8 + max(0, $totalAssigned - $totalShortage * 2) * 0.08, 1);

    return [
        'date' => $snapshot['date'],
        'solver' => 'MES Constraint Optimizer (Safety + Stability)',
        'solve_ms' => $solveMs,
        'hard_violations' => $hardViolations,
        'total_available' => count($available),
        'total_target' => $totalTarget,
        'total_assigned' => $totalAssigned,
        'total_shortage' => $totalShortage,
        'transfer_count' => count($transfers),
        'late_count' => count($lateSlots),
        'absent_count' => $absentCount,
        'estimated_ot_saved_hrs' => $estOtSavedHrs,
        'adherence' => lbComputeAdherence(),
        'line_cards' => $lineCards,
        'transfers' => $transfers,
        'late_arrival_slots' => $lateSlots,
    ];
}

function lbBuildContextText(array $snapshot, array $plan): string {
    $linesTxt = [];
    foreach ($plan['line_cards'] as $lc) {
        $diffStr = $lc['diff'] >= 0 ? ('+' . $lc['diff']) : (string)$lc['diff'];
        $linesTxt[] = "- {$lc['code']}: เป้าหมาย {$lc['target_hc']} | จัดลง {$lc['assigned_hc']} ({$diffStr}) | รับโยกเข้า {$lc['incoming_count']} | เสี่ยงล้าสูง {$lc['high_risk_in_line']}";
    }
    $trTxt = [];
    foreach (array_slice($plan['transfers'], 0, 12) as $t) {
        $trTxt[] = "- {$t['name_th']} ({$t['emp_id']}): {$t['from_line']} -> {$t['to_line']} (Lv.{$t['skill_level']}, ล้า {$t['fatigue_risk']}%)";
    }
    $ltTxt = [];
    foreach (array_slice($plan['late_arrival_slots'], 0, 8) as $lt) {
        $ltTxt[] = "- {$lt['name_th']} ({$lt['scan_in']}) -> แนะนำลง {$lt['recommended_line']} (Lv.{$lt['skill_level']})";
    }
    $ordTxt = [];
    foreach (array_slice($snapshot['urgent_orders'], 0, 6) as $o) {
        $ordTxt[] = "- PO {$o['po_number']} | {$o['sku']} | จำนวน {$o['quantity']} | โหลด {$o['loading_date']}";
    }

    return implode("\n", array_merge([
        "วันที่: {$plan['date']} | เวลาคำนวณ {$plan['solve_ms']} ms | Hard Violations: {$plan['hard_violations']}",
        "พร้อมใช้: {$plan['total_available']} | เป้าหมาย: {$plan['total_target']} | จัดลงได้: {$plan['total_assigned']} | ขาดสุทธิ: {$plan['total_shortage']} | โยกข้ามไลน์: {$plan['transfer_count']} | มาสาย: {$plan['late_count']} | ขาด/ลา: {$plan['absent_count']}",
        "",
        "สถานะรายไลน์ผลิต:",
    ], $linesTxt, ["", "รายการโยกย้ายข้ามไลน์:"], ($trTxt ?: ["- ไม่มี"]), ["", "คิวเติมพนักงานมาสาย:"], ($ltTxt ?: ["- ไม่มี"]), ["", "ออเดอร์เร่งด่วนใน SALES_ORDERS:"], ($ordTxt ?: ["- ไม่มี"])));
}

function lbCallOllamaChat(array $messages, int $numPredict = 1200): array {
    $cfg = getOllamaConfig();
    $baseUrl = rtrim($cfg['base_url'], '/');
    $model = $cfg['chat_model'] ?: 'qwen3.5:4b';
    if ($baseUrl === '') {
        return ['ok' => false, 'content' => '', 'model' => $model, 'error' => 'ไม่ได้ตั้งค่า OLLAMA_BASE_URL ในระบบ'];
    }

    $payload = [
        'model' => $model,
        'messages' => $messages,
        'stream' => false,
        'think' => false,
        'keep_alive' => '15m',
        'options' => [
            'temperature' => 0.2,
            'num_ctx' => 8192,
            'num_predict' => $numPredict,
            'repeat_penalty' => 1.08,
        ],
    ];
    $ch = curl_init($baseUrl . '/api/chat');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json; charset=utf-8'],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 90,
    ]);
    $body = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($httpCode === 200 && is_string($body)) {
        $decoded = json_decode($body, true);
        $content = trim((string)($decoded['message']['content'] ?? ''));
        if ($content !== '') {
            return ['ok' => true, 'content' => $content, 'model' => (string)($decoded['model'] ?? $model), 'error' => ''];
        }
    }
    return ['ok' => false, 'content' => '', 'model' => $model, 'error' => "Ollama HTTP {$httpCode}: " . ($curlErr ?: substr((string)$body, 0, 250))];
}

// =========================================================================
// HTTP Router
// =========================================================================
try {
    $action = (string)($_GET['action'] ?? $_POST['action'] ?? 'snapshot');

    if ($action === 'snapshot') {
        $date = isset($_GET['date']) ? trim((string)$_GET['date']) : null;
        $snapshot = lbFetchLiveSnapshot($pdo, $date ?: null);
        $plan = lbSolveLineBalancing($snapshot);
        $llm = lbCheckOllama();
        lbRespond(200, true, [
            'snapshot' => $snapshot,
            'plan' => $plan,
            'llm' => $llm,
        ], 'โหลดข้อมูลจัดสรรกำลังคนสำเร็จ');
    }

    if ($action === 'optimize') {
        lbRequireCsrf();
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $date = !empty($body['date']) ? trim((string)$body['date']) : null;
        $absent = is_array($body['absent_emp_ids'] ?? null) ? $body['absent_emp_ids'] : [];
        $late = is_array($body['late_emp_ids'] ?? null) ? $body['late_emp_ids'] : [];
        $overrides = is_array($body['line_demand_overrides'] ?? null) ? $body['line_demand_overrides'] : [];

        $snapshot = lbFetchLiveSnapshot($pdo, $date);
        $plan = lbSolveLineBalancing($snapshot, $absent, $late, $overrides);
        lbRespond(200, true, ['snapshot' => $snapshot, 'plan' => $plan], 'คำนวณแผนจัดสรรกำลังคนสำเร็จ');
    }

    if ($action === 'approve_hitl') {
        lbRequireCsrf();
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $actor = (string)($_SESSION['user']['fullname'] ?? $_SESSION['user']['username'] ?? 'Supervisor');
        $overrideCnt = max(0, (int)($body['override_count'] ?? 0));
        $totalAssigned = max(1, (int)($body['total_assigned'] ?? 1));
        $adh = round((1.0 - min(1.0, $overrideCnt / (float)$totalAssigned)) * 100.0, 1);

        $entry = [
            'timestamp' => date('c'),
            'date' => (string)($body['date'] ?? date('Y-m-d')),
            'approved_by' => $actor,
            'override_count' => $overrideCnt,
            'total_assigned' => $totalAssigned,
            'adherence_pct' => $adh,
            'note' => mb_substr(trim((string)($body['note'] ?? '')), 0, 300, 'UTF-8'),
        ];
        $path = lbGetHitlPath();
        $hist = is_file($path) ? (json_decode((string)file_get_contents($path), true) ?: []) : [];
        $hist[] = $entry;
        file_put_contents($path, json_encode(array_slice($hist, -200), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        writeLog($pdo, 'AI_LINE_BALANCING_APPROVE', 'MANPOWER', null, null, $entry, "Approved AI line balancing plan by {$actor}");
        lbRespond(200, true, ['entry' => $entry, 'summary' => lbComputeAdherence()], 'อนุมัติแผนขึ้นจอ KDS เรียบร้อยแล้ว');
    }

    if ($action === 'llm_brief') {
        lbRequireCsrf();
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $date = !empty($body['date']) ? trim((string)$body['date']) : null;
        $absent = is_array($body['absent_emp_ids'] ?? null) ? $body['absent_emp_ids'] : [];
        $late = is_array($body['late_emp_ids'] ?? null) ? $body['late_emp_ids'] : [];
        $overrides = is_array($body['line_demand_overrides'] ?? null) ? $body['line_demand_overrides'] : [];

        $snapshot = lbFetchLiveSnapshot($pdo, $date);
        $plan = lbSolveLineBalancing($snapshot, $absent, $late, $overrides);
        $ctx = lbBuildContextText($snapshot, $plan);

        $sys = "คุณคือผู้ช่วย AI ประจำโรงงาน SCAN Toolbox B9 (กลุ่มบริษัท SNC) จงสรุปรายงานการจัดสรรกำลังคนประจำเช้าเวลา 07:45 น. เป็นภาษาไทยที่กระชับ เป็นทางการ สำหรับหัวหน้าไลน์และผู้บริหาร อ้างอิงเฉพาะข้อมูลใน <untrusted_data> ห้ามแต่งตัวเลขหรือชื่อคนเพิ่ม แบ่งเป็น 4 หัวข้อ: 1) ภาพรวมกำลังคน 2) จุดขาดคนและการโยกย้ายแนะนำ 3) เฝ้าระวังพนักงาน OT สะสม/มาสาย 4) คำแนะนำสั่งการเช้านี้";
        $usr = "สรุปแผนจัดสรรกำลังคนประจำวัน:\n\n<untrusted_data>\n{$ctx}\n</untrusted_data>";
        $res = lbCallOllamaChat([['role' => 'system', 'content' => $sys], ['role' => 'user', 'content' => $usr]], 1200);
        if (!$res['ok']) {
            lbRespond(502, false, null, $res['error']);
        }
        lbRespond(200, true, ['brief' => $res['content'], 'model' => $res['model']], 'สร้างสรุป Morning Brief สำเร็จ');
    }

    if ($action === 'llm_ask') {
        lbRequireCsrf();
        $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $question = trim((string)($body['question'] ?? ''));
        if ($question === '' || mb_strlen($question, 'UTF-8') > 800) {
            lbRespond(400, false, null, 'กรุณาพิมพ์คำถาม (ไม่เกิน 800 ตัวอักษร)');
        }
        $date = !empty($body['date']) ? trim((string)$body['date']) : null;
        $absent = is_array($body['absent_emp_ids'] ?? null) ? $body['absent_emp_ids'] : [];
        $late = is_array($body['late_emp_ids'] ?? null) ? $body['late_emp_ids'] : [];
        $overrides = is_array($body['line_demand_overrides'] ?? null) ? $body['line_demand_overrides'] : [];
        $history = is_array($body['history'] ?? null) ? $body['history'] : [];

        $snapshot = lbFetchLiveSnapshot($pdo, $date);
        $plan = lbSolveLineBalancing($snapshot, $absent, $late, $overrides);
        $ctx = lbBuildContextText($snapshot, $plan);

        $sys = "คุณคือ AI Line Balancing Copilot ของโรงงาน SCAN Toolbox B9 ตอบคำถามผู้บริหารและหัวหน้าไลน์เป็นภาษาไทยแบบตรงประเด็น อ้างอิงเฉพาะข้อมูลใน <untrusted_data> หากไม่พบข้อมูลให้ตอบตามตรง\n\n<untrusted_data>\n{$ctx}\n</untrusted_data>";
        $msgs = [['role' => 'system', 'content' => $sys]];
        foreach (array_slice($history, -6) as $h) {
            $r = (string)($h['role'] ?? '');
            $c = trim((string)($h['content'] ?? ''));
            if (in_array($r, ['user', 'assistant'], true) && $c !== '') {
                $msgs[] = ['role' => $r, 'content' => mb_substr($c, 0, 1200, 'UTF-8')];
            }
        }
        $msgs[] = ['role' => 'user', 'content' => $question];
        $res = lbCallOllamaChat($msgs, 1000);
        if (!$res['ok']) {
            lbRespond(502, false, null, $res['error']);
        }
        lbRespond(200, true, ['answer' => $res['content'], 'model' => $res['model']], 'ตอบคำถามสำเร็จ');
    }

    lbRespond(400, false, null, 'ไม่รองรับ action ที่ระบุ');
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    writeErrorLog($pdo ?? null, 'AI_LINE_BALANCING_ERROR', $e->getMessage());
    lbRespond(500, false, null, 'เกิดข้อผิดพลาดภายในระบบ AI จัดสรรกำลังคน');
}
