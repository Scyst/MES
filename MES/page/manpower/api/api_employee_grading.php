<?php
// page/manpower/api/api_employee_grading.php
require_once __DIR__ . '/../../db.php';
require_once __DIR__ . '/../../components/init.php';

header('Content-Type: application/json');

if (!hasRole(['creator', 'admin', 'manager']) || !hasPermission('manage_manpower')) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Access denied. Employee Grading is restricted to Admin and Manager level only.']);
    exit;
}

$action = $_GET['action'] ?? $_POST['action'] ?? '';
$period = $_GET['period'] ?? date('Y-m'); // Default current month (or date)
$periodLength = strlen($period) == 10 ? 10 : 7;
$line = $_GET['line'] ?? 'ALL';
$hcGroup = $_GET['hcGroup'] ?? 'ALL';

$startDate = $period;
if (strlen($period) === 21 && strpos($period, '_') !== false) {
    // Range mode: YYYY-MM-DD_YYYY-MM-DD
    $parts = explode('_', $period);
    $startDate = $parts[0];
    $endDate = date('Y-m-d', strtotime($parts[1] . ' +1 day'));
} elseif ($periodLength == 7) {
    // Monthly mode
    $startDate = $period . '-01';
    $endDate = date('Y-m-d', strtotime("$startDate +1 month"));
} else {
    // Daily mode
    $endDate = date('Y-m-d', strtotime("$startDate +1 day"));
}

try {
    if ($action === 'get_grading_data') {
        
        // Fetch employees and their grades for the selected period
        $sql = "
            SELECT 
                E.emp_id, 
                E.name_th, 
                E.position, 
                E.line, 
                E.team_group,
                G.grade,
                G.notes,
                ISNULL(INC.income_per_head, 0) AS income_per_head,
                ISNULL(WAGE.total_wage, 350.0) AS total_wage,
                ISNULL(WAGE.dl_wage, 350.0) AS dl_wage,
                ISNULL(WAGE.ot_wage, 0.0) AS ot_wage,
                ISNULL(WAGE.ot_hours, 0.0) AS ot_hours,
                ISNULL(WAGE.late_days, 0) AS late_days,
                ISNULL(WAGE.absent_days, 0) AS absent_days,
                C.threshold_a,
                C.threshold_b,
                C.threshold_c,
                G.grade_iph,
                G.grade_5s,
                G.grade_attendance,
                G.grade_learning,
                G.grade_overall,
                C.att_max_late_a,
                C.att_max_late_b,
                C.att_max_late_c,
                ISNULL(TS.weight_iph, 25) AS weight_iph,
                ISNULL(TS.weight_5s, 25) AS weight_5s,
                ISNULL(TS.weight_attendance, 25) AS weight_attendance,
                ISNULL(TS.weight_learning, 25) AS weight_learning,
                AUDIT5S.grade AS system_grade_5s,
                AUDIT5S.total_score AS score_5s,
                ISNULL(SKL.skill_count, 0) AS skill_count,
                ISNULL(LRN.passed_courses, 0) AS passed_courses
            FROM dbo.MANPOWER_EMPLOYEES E WITH (NOLOCK)
            LEFT JOIN dbo.MANPOWER_TEAM_SETTINGS TS WITH (NOLOCK) ON E.department_api = TS.department_api
            INNER JOIN (
                SELECT DISTINCT emp_id 
                FROM dbo.MANPOWER_DAILY_LOGS WITH (NOLOCK)
                WHERE log_date >= :start1 AND log_date < :end1
            ) L ON L.emp_id = E.emp_id
            LEFT JOIN dbo.EMPLOYEE_GRADES G WITH (NOLOCK) 
                ON E.emp_id = G.emp_id AND G.evaluation_period = :period2
            LEFT JOIN (
                SELECT 
                    stu.emp_id,
                    SUM(
                        stu.head_count_ratio * (t.quantity * (
                            ISNULL(t.std_cost_dl_snapshot, ISNULL(i.Cost_DL, 0)) + 
                            ISNULL(t.std_cost_oh_snapshot, (ISNULL(i.Cost_OH_Machine, 0) + ISNULL(i.Cost_OH_Utilities, 0) + ISNULL(i.Cost_OH_Indirect, 0) + ISNULL(i.Cost_OH_Staff, 0) + ISNULL(i.Cost_OH_Accessory, 0) + ISNULL(i.Cost_OH_Others, 0)))
                        ))
                    ) AS income_per_head
                FROM dbo.STOCK_TRANSACTION_USERS stu WITH (NOLOCK)
                INNER JOIN dbo.STOCK_TRANSACTIONS t WITH (NOLOCK) ON stu.transaction_id = t.transaction_id
                LEFT JOIN dbo.ITEMS i WITH (NOLOCK) ON t.parameter_id = i.item_id
                WHERE t.transaction_timestamp >= DATEADD(HOUR, 8, CAST(:start3 AS DATETIME)) 
                  AND t.transaction_timestamp < DATEADD(HOUR, 8, CAST(:end3 AS DATETIME))
                  AND t.transaction_type LIKE 'PRODUCTION_%'
                GROUP BY stu.emp_id
            ) INC ON INC.emp_id = E.emp_id COLLATE Thai_CI_AS
            LEFT JOIN (
                SELECT 
                    LOGS.emp_id,
                    LOGS.present_days * RATES.daily_rate AS dl_wage,
                    LOGS.ot_hours * RATES.ot_rate AS ot_wage,
                    (LOGS.present_days * RATES.daily_rate) + (LOGS.ot_hours * RATES.ot_rate) AS total_wage,
                    LOGS.ot_hours,
                    LOGS.late_days,
                    LOGS.absent_days
                FROM (
                    SELECT 
                        ml.emp_id,
                        SUM(CASE WHEN ml.status IN ('PRESENT', 'LATE') THEN 1 ELSE 0 END) AS present_days,
                        SUM(CASE WHEN ml.status = 'LATE' THEN 1 ELSE 0 END) AS late_days,
                        SUM(CASE WHEN ml.status = 'ABSENT' THEN 1 ELSE 0 END) AS absent_days,
                        SUM(
                            CASE WHEN ml.scan_out_time IS NOT NULL AND ms.start_time IS NOT NULL AND ml.status IN ('PRESENT', 'LATE') 
                            THEN 
                                CASE WHEN DATEDIFF(MINUTE, CAST(CONCAT(ml.log_date, ' ', ms.start_time) AS DATETIME), ml.scan_out_time) > 570 
                                THEN FLOOR((DATEDIFF(MINUTE, CAST(CONCAT(ml.log_date, ' ', ms.start_time) AS DATETIME), ml.scan_out_time) - 570) / 30.0) * 0.5 
                                ELSE 0 END
                            ELSE 0 END
                        ) AS ot_hours
                    FROM dbo.MANPOWER_DAILY_LOGS ml WITH (NOLOCK)
                    LEFT JOIN dbo.MANPOWER_EMPLOYEES emp WITH (NOLOCK) ON ml.emp_id = emp.emp_id COLLATE Thai_CI_AS
                    LEFT JOIN dbo.MANPOWER_SHIFTS ms WITH (NOLOCK) ON ms.shift_id = ISNULL(ml.shift_id, emp.default_shift_id)
                    WHERE ml.log_date >= :start4 AND ml.log_date < :end4
                    GROUP BY ml.emp_id
                ) LOGS
                LEFT JOIN (
                    SELECT 
                        e.emp_id,
                        COALESCE(
                            CASE WHEN cm.rate_type LIKE 'MONTHLY%' THEN cm.hourly_rate / 30.0 ELSE cm.hourly_rate END,
                            350.0
                        ) AS daily_rate,
                        COALESCE(CASE WHEN cm.rate_type LIKE 'MONTHLY%' THEN (cm.hourly_rate / 30.0) / 8.0 ELSE cm.hourly_rate / 8.0 END, 350.0 / 8.0) * 1.5 AS ot_rate
                    FROM dbo.MANPOWER_EMPLOYEES e WITH (NOLOCK)
                    OUTER APPLY (
                        SELECT TOP 1 * FROM dbo.MANPOWER_CATEGORY_MAPPING WITH (NOLOCK) 
                        WHERE e.position LIKE '%' + keyword + '%' COLLATE Thai_CI_AS 
                        ORDER BY display_order DESC
                    ) cm
                ) RATES ON RATES.emp_id = LOGS.emp_id COLLATE Thai_CI_AS
            ) WAGE ON WAGE.emp_id = E.emp_id COLLATE Thai_CI_AS
            LEFT JOIN dbo.EMPLOYEE_GRADING_CRITERIA C WITH (NOLOCK) ON C.line = E.line
            LEFT JOIN (
                -- Average 5S audit score per line across all audited days within the period
                -- (Averages multiple auditors on the same day first, then averages across days in the period)
                SELECT
                    daily.line,
                    ROUND(AVG(daily.day_score), 2) AS total_score,
                    CASE
                        WHEN AVG(daily.day_score) >= 85 THEN 'A'
                        WHEN AVG(daily.day_score) >= 70 THEN 'B'
                        WHEN AVG(daily.day_score) >= 55 THEN 'C'
                        ELSE 'D'
                    END AS grade
                FROM (
                    SELECT line, CONVERT(VARCHAR(10), audit_date, 120) AS audit_day, AVG(CAST(total_score AS FLOAT)) AS day_score
                    FROM dbo.AUDIT_5S WITH (NOLOCK)
                    WHERE audit_date >= :start5 AND audit_date < :end5
                    GROUP BY line, CONVERT(VARCHAR(10), audit_date, 120)
                ) daily
                GROUP BY daily.line
            ) AUDIT5S ON AUDIT5S.line = E.line
            LEFT JOIN (
                -- Count skills at level >= 2 (can perform) per employee
                SELECT es.emp_id, COUNT(*) AS skill_count
                FROM dbo.EMP_SKILLS es WITH (NOLOCK)
                WHERE es.level >= 2
                GROUP BY es.emp_id
            ) SKL ON SKL.emp_id = E.emp_id COLLATE Thai_CI_AS
            LEFT JOIN (
                -- Count passed courses in MES Learning Hub per employee
                SELECT lr.emp_id, COUNT(*) AS passed_courses
                FROM dbo.LEARNING_RECORDS lr WITH (NOLOCK)
                WHERE lr.passed = 1
                GROUP BY lr.emp_id
            ) LRN ON LRN.emp_id = E.emp_id COLLATE Thai_CI_AS
            WHERE E.is_active = 1
        ";
        
        $params = [
            ':start1'  => $startDate,
            ':end1'    => $endDate,
            ':period2' => $period,
            ':start3'  => $startDate,
            ':end3'    => $endDate,
            ':start4'  => $startDate,
            ':end4'    => $endDate,
            ':start5'  => $startDate,
            ':end5'    => $endDate,
        ];
        
        if ($line !== 'ALL') {
            $sql .= " AND E.line = :line";
            $params[':line'] = $line;
        }

        if ($hcGroup !== 'ALL') {
            $sql .= " AND E.department_api IN (SELECT department_api FROM dbo.MANPOWER_TEAM_SETTINGS WHERE hc_group = :hcGroup)";
            $params[':hcGroup'] = $hcGroup;
        }
        
        $sql .= " ORDER BY E.line ASC, E.emp_id ASC";
        
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $employees = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $results = [];
        foreach ($employees as $emp) {
            $income = (float)$emp['income_per_head'];
            $wage = (float)$emp['total_wage'];
            $ratio = $wage > 0 ? ($income / $wage) : 0;
            
            // Calculate System Grade based on Ratio (IPH)
            $systemGrade = 'N/A';
            if (isset($emp['threshold_a']) && $emp['threshold_a'] > 0) {
                if ($ratio >= $emp['threshold_a']) {
                    $systemGrade = 'A';
                } else if ($ratio >= $emp['threshold_b']) {
                    $systemGrade = 'B';
                } else if ($ratio >= $emp['threshold_c']) {
                    $systemGrade = 'C';
                } else {
                    $systemGrade = 'D';
                }
            } else {
                // Default fallback if no criteria is set
                if ($ratio >= 2.0) {
                    $systemGrade = 'A';
                } else if ($ratio >= 1.5) {
                    $systemGrade = 'B';
                } else if ($ratio >= 1.0) {
                    $systemGrade = 'C';
                } else {
                    $systemGrade = 'D';
                }
            }
            
            // Calculate System Attendance Grade
            $lateDays = (int)($emp['late_days'] ?? 0);
            $absentDays = (int)($emp['absent_days'] ?? 0);
            $infractions = $lateDays + $absentDays;

            $attGrade = 'N/A';
            // Only calculate if attendance criteria is configured for this line
            if (isset($emp['att_max_late_a']) || isset($emp['att_max_late_b']) || isset($emp['att_max_late_c'])) {
                $maxA = (int)($emp['att_max_late_a'] ?? 0);
                $maxB = (int)($emp['att_max_late_b'] ?? 1);
                $maxC = (int)($emp['att_max_late_c'] ?? 2);

                if ($infractions <= $maxA) {
                    $attGrade = 'A';
                } else if ($infractions <= $maxB) {
                    $attGrade = 'B';
                } else if ($infractions <= $maxC) {
                    $attGrade = 'C';
                } else {
                    $attGrade = 'D';
                }
            }
            
            // Calculate System Learning Grade using 3-Tier Position Criteria
            // Tier 1 (Operator / พนักงานทั่วไป): A >= 3, B = 2, C = 1
            // Tier 2 (Supervisor / หัวหน้าแผนก / ช่างเทคนิค): A >= 5, B = 3-4, C = 1-2
            // Tier 3 (Executive / ผู้จัดการ / Mini MD / วิศวกร): A >= 8, B = 5-7, C = 2-4
            $skillCount = (int)($emp['skill_count'] ?? 0);
            $passedCourses = (int)($emp['passed_courses'] ?? 0);
            $effectiveLearningCount = max($skillCount, $passedCourses);

            $posUpper = mb_strtoupper(trim($emp['position'] ?? ''), 'UTF-8');
            $isTier3 = mb_strpos($posUpper, 'ผู้จัดการ', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'บริหาร', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'MINI MD', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'วิศวกร', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'ENGINEER', 0, 'UTF-8') !== false;

            $isTier2 = !$isTier3 && (
                mb_strpos($posUpper, 'หัวหน้า', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'SUPERVISOR', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'LEADER', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'SPECIAL', 0, 'UTF-8') !== false
                || mb_strpos($posUpper, 'เทคนิค', 0, 'UTF-8') !== false
            );

            if ($isTier3) {
                $lrnTargetA = 8; $lrnTargetB = 5; $lrnTargetC = 2;
                $lrnTierName = 'ระดับบริหาร/วิศวกร (เกณฑ์ A≥8, B≥5, C≥2)';
            } elseif ($isTier2) {
                $lrnTargetA = 5; $lrnTargetB = 3; $lrnTargetC = 1;
                $lrnTierName = 'ระดับหัวหน้างาน/เทคนิค (เกณฑ์ A≥5, B≥3, C≥1)';
            } else {
                $lrnTargetA = 3; $lrnTargetB = 2; $lrnTargetC = 1;
                $lrnTierName = 'ระดับปฏิบัติการทั่วไป (เกณฑ์ A≥3, B=2, C=1)';
            }

            $learningGrade = 'D';
            if ($effectiveLearningCount >= $lrnTargetA) {
                $learningGrade = 'A';
            } elseif ($effectiveLearningCount >= $lrnTargetB) {
                $learningGrade = 'B';
            } elseif ($effectiveLearningCount >= $lrnTargetC) {
                $learningGrade = 'C';
            }

            $results[] = [
                'emp_id'                   => $emp['emp_id'],
                'name_th'                  => $emp['name_th'],
                'position'                 => $emp['position'],
                'line'                     => $emp['line'],
                'team_group'               => $emp['team_group'],
                'income_per_head'          => $income,
                'total_wage'               => $wage,
                'dl_wage'                  => (float)($emp['dl_wage'] ?? 0),
                'ot_wage'                  => (float)($emp['ot_wage'] ?? 0),
                'ot_hours'                 => (float)($emp['ot_hours'] ?? 0),
                'late_days'                => $lateDays,
                'absent_days'              => $absentDays,
                'ratio'                    => round($ratio, 2),
                'system_grade_iph'         => $systemGrade,
                'system_grade_attendance'  => $attGrade,
                'system_grade_5s'          => $emp['system_grade_5s'] ?? null,
                'score_5s'                 => (int)($emp['score_5s'] ?? 0),
                'skill_count'              => $effectiveLearningCount,
                'passed_courses'           => $passedCourses,
                'learning_target_a'        => $lrnTargetA,
                'learning_tier_name'       => $lrnTierName,
                'system_grade_learning'    => $learningGrade,
                'grade'                    => $emp['grade'] ?? '',
                'grade_iph'                => $emp['grade_iph'] ?? '',
                'grade_5s'                 => $emp['grade_5s'] ?? '',
                'grade_attendance'         => $emp['grade_attendance'] ?? '',
                'grade_learning'           => $emp['grade_learning'] ?? '',
                'grade_overall'            => $emp['grade_overall'] ?? '',
                'weight_iph'               => (int)($emp['weight_iph'] ?? 25),
                'weight_5s'                => (int)($emp['weight_5s'] ?? 25),
                'weight_attendance'        => (int)($emp['weight_attendance'] ?? 25),
                'weight_learning'          => (int)($emp['weight_learning'] ?? 25),
                'notes'                    => $emp['notes'] ?? '',
            ];
        }
        
        echo json_encode(['success' => true, 'data' => $results]);
        exit;
    }

    if ($action === 'get_5s_audits') {
        $auditLine = $_GET['line'] ?? 'ALL';
        $page      = max(1, (int)($_GET['page'] ?? 1));
        $pageSize  = 50;
        $offset    = ($page - 1) * $pageSize;

        $whereClause = '';
        $auditParams = [];
        if ($auditLine !== 'ALL') {
            $whereClause = ' WHERE line = :line';
            $auditParams[':line'] = $auditLine;
        }

        // Count total rows for pagination metadata
        $countSql  = "SELECT COUNT(*) FROM dbo.AUDIT_5S WITH (NOLOCK)" . $whereClause;
        $stmtCount = $pdo->prepare($countSql);
        $stmtCount->execute($auditParams);
        $total = (int)$stmtCount->fetchColumn();

        $offsetInt   = (int)$offset;
        $pageSizeInt = (int)$pageSize;

        $dataSql = "
            SELECT audit_id, line, CONVERT(VARCHAR(10), audit_date, 120) AS audit_date, auditor_emp_id,
                   score_seiri, score_seiton, score_seiso, score_seiketsu, score_shitsuke,
                   total_score, grade, remarks, created_at
            FROM dbo.AUDIT_5S WITH (NOLOCK)
            {$whereClause}
            ORDER BY audit_date DESC, audit_id DESC
            OFFSET {$offsetInt} ROWS FETCH NEXT {$pageSizeInt} ROWS ONLY
        ";

        $stmt = $pdo->prepare($dataSql);
        $stmt->execute($auditParams);

        echo json_encode([
            'success'    => true,
            'data'       => $stmt->fetchAll(PDO::FETCH_ASSOC),
            'pagination' => [
                'total'     => $total,
                'page'      => $page,
                'page_size' => $pageSize,
                'pages'     => (int)ceil($total / $pageSize)
            ]
        ]);
        exit;
    }

    if ($action === 'save_5s_audit') {
        $auditLine      = trim($_POST['line'] ?? '');
        $auditDate      = trim($_POST['audit_date'] ?? '');
        $auditorEmpId   = trim($_SESSION['user']['emp_id'] ?? '');
        $scoreSeiri     = max(0, min(20, (int)($_POST['score_seiri']    ?? 0)));
        $scoreSeiton    = max(0, min(20, (int)($_POST['score_seiton']   ?? 0)));
        $scoreSeiso     = max(0, min(20, (int)($_POST['score_seiso']    ?? 0)));
        $scoreSeiketsu  = max(0, min(20, (int)($_POST['score_seiketsu'] ?? 0)));
        $scoreShitsuke  = max(0, min(20, (int)($_POST['score_shitsuke'] ?? 0)));
        $remarks        = substr(trim($_POST['remarks'] ?? ''), 0, 500);

        if (empty($auditLine) || empty($auditDate)) {
            throw new Exception("Line and audit date are required.");
        }
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $auditDate)) {
            throw new Exception("Invalid audit date format.");
        }

        $stmt = $pdo->prepare("
            INSERT INTO dbo.AUDIT_5S
                (line, audit_date, auditor_emp_id, score_seiri, score_seiton, score_seiso, score_seiketsu, score_shitsuke, remarks)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $auditLine, $auditDate, $auditorEmpId,
            $scoreSeiri, $scoreSeiton, $scoreSeiso, $scoreSeiketsu, $scoreShitsuke,
            $remarks
        ]);
        $newId = $pdo->lastInsertId();

        if (function_exists('writeLog')) {
            $newData = compact('auditLine', 'auditDate', 'scoreSeiri', 'scoreSeiton', 'scoreSeiso', 'scoreSeiketsu', 'scoreShitsuke');
            writeLog($pdo, 'INSERT', 'Audit5S', $auditLine, null, json_encode($newData), "5S Audit recorded by {$auditorEmpId}");
        }

        echo json_encode(['success' => true, 'audit_id' => $newId]);
        exit;
    }

    if ($action === 'save_grades') {
        $grades = json_decode($_POST['grades'] ?? '[]', true);
        $period = $_POST['period'] ?? date('Y-m');
        $userId = $_SESSION['user']['id'];
        
        if (empty($grades)) {
            throw new Exception("No grades provided to save.");
        }
        
        $pdo->beginTransaction();
        
        $stmtInsert = $pdo->prepare("
            INSERT INTO dbo.EMPLOYEE_GRADES (emp_id, evaluation_period, grade, grade_iph, grade_5s, grade_attendance, grade_learning, grade_overall, evaluated_by, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, GETDATE(), GETDATE())
        ");
        
        $stmtUpdate = $pdo->prepare("
            UPDATE dbo.EMPLOYEE_GRADES 
            SET grade = ?, grade_iph = ?, grade_5s = ?, grade_attendance = ?, grade_learning = ?, grade_overall = ?, evaluated_by = ?, notes = ?, updated_at = GETDATE()
            WHERE emp_id = ? AND evaluation_period = ?
        ");
        
        $stmtCheck = $pdo->prepare("SELECT id FROM dbo.EMPLOYEE_GRADES WHERE emp_id = ? AND evaluation_period = ?");
        
        $stmtGetOld = $pdo->prepare("SELECT grade, grade_iph, grade_5s, grade_attendance, grade_learning, grade_overall, notes FROM dbo.EMPLOYEE_GRADES WHERE id = ?");
        
        foreach ($grades as $g) {
            $empId = $g['emp_id'];
            $gradeIph = $g['grade_iph'] ?? '';
            $grade5s = $g['grade_5s'] ?? '';
            $gradeAttendance = $g['grade_attendance'] ?? '';
            $gradeLearning = $g['grade_learning'] ?? '';
            $gradeOverall = $g['grade_overall'] ?? '';
            $grade = $gradeOverall; // Map legacy to overall
            $notes = $g['notes'] ?? '';
            
            $stmtCheck->execute([$empId, $period]);
            $existingId = $stmtCheck->fetchColumn();
            
            $newData = [
                'grade' => $grade, 'grade_iph' => $gradeIph, 'grade_5s' => $grade5s, 
                'grade_attendance' => $gradeAttendance, 'grade_learning' => $gradeLearning, 
                'grade_overall' => $gradeOverall, 'notes' => $notes
            ];
            
            if ($existingId) {
                $stmtGetOld->execute([$existingId]);
                $oldData = $stmtGetOld->fetch(PDO::FETCH_ASSOC);
                
                $stmtUpdate->execute([$grade, $gradeIph, $grade5s, $gradeAttendance, $gradeLearning, $gradeOverall, $userId, $notes, $empId, $period]);
                
                if (function_exists('writeLog')) {
                    writeLog($pdo, 'UPDATE', 'EmployeeGrading', $empId, json_encode($oldData), json_encode($newData), "Updated grades for period $period");
                }
            } else {
                $stmtInsert->execute([$empId, $period, $grade, $gradeIph, $grade5s, $gradeAttendance, $gradeLearning, $gradeOverall, $userId, $notes]);
                
                if (function_exists('writeLog')) {
                    writeLog($pdo, 'INSERT', 'EmployeeGrading', $empId, null, json_encode($newData), "Created grades for period $period");
                }
            }
        }
        
        $pdo->commit();
        echo json_encode(['success' => true]);
        exit;
    }
    
    if ($action === 'save_weightage') {
        $department_api = $_POST['department_api'] ?? '';
        $w_iph = (int)($_POST['weight_iph'] ?? 25);
        $w_5s = (int)($_POST['weight_5s'] ?? 25);
        $w_att = (int)($_POST['weight_attendance'] ?? 25);
        $w_lrn = (int)($_POST['weight_learning'] ?? 25);
        
        if (empty($department_api)) {
            throw new Exception("Department API is required.");
        }
        if (($w_iph + $w_5s + $w_att + $w_lrn) !== 100) {
            throw new Exception("Total weightage must be exactly 100%.");
        }
        
        // Update MANPOWER_TEAM_SETTINGS
        $sql = "UPDATE dbo.MANPOWER_TEAM_SETTINGS 
                SET weight_iph = ?, weight_5s = ?, weight_attendance = ?, weight_learning = ? 
                WHERE department_api = ?";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$w_iph, $w_5s, $w_att, $w_lrn, $department_api]);
        
        if (function_exists('writeLog')) {
            $userId = $_SESSION['user']['id'] ?? '';
            $newData = ['weight_iph' => $w_iph, 'weight_5s' => $w_5s, 'weight_attendance' => $w_att, 'weight_learning' => $w_lrn];
            writeLog($pdo, 'UPDATE_WEIGHTAGE', 'EmployeeGrading', $department_api, null, json_encode($newData), "Updated weightage for department $department_api");
        }
        
        echo json_encode(['success' => true]);
        exit;
    }
    
    if ($action === 'verify_password') {
        $password = $_POST['password'] ?? '';
        $username = $_SESSION['user']['username'] ?? '';
        
        if (empty($password) || empty($username)) {
            throw new Exception("Missing password or session expired.");
        }
        
        // Use the constant defined in init.php or fallback
        $userTable = defined('USERS_TABLE') ? USERS_TABLE : 'dbo.USERS';
        $sql = "SELECT password FROM " . $userTable . " WHERE username = ? AND is_active = 1";
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$username]);
        $hash = $stmt->fetchColumn();
        
        if ($hash && password_verify($password, $hash)) {
            echo json_encode(['success' => true]);
        } else {
            throw new Exception("Incorrect password.");
        }
        exit;
    }
    else if ($action === 'get_criteria') {
        $sql = "SELECT line, threshold_a, threshold_b, threshold_c, att_max_late_a, att_max_late_b, att_max_late_c FROM dbo.EMPLOYEE_GRADING_CRITERIA WITH (NOLOCK)";
        $stmt = $pdo->query($sql);
        $criteria = $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
        
        echo json_encode(['success' => true, 'data' => $criteria]);
        exit;
    }
    else if ($action === 'save_criteria') {
        $criteriaData = json_decode($_POST['criteria'] ?? '[]', true);
        if (!is_array($criteriaData)) {
            throw new Exception("Invalid criteria format");
        }
        
        $pdo->beginTransaction();
        
        $sql = "
            IF EXISTS (SELECT 1 FROM dbo.EMPLOYEE_GRADING_CRITERIA WHERE line = :line)
            BEGIN
                UPDATE dbo.EMPLOYEE_GRADING_CRITERIA 
                SET threshold_a = :a, threshold_b = :b, threshold_c = :c,
                    att_max_late_a = :aa, att_max_late_b = :ab, att_max_late_c = :ac,
                    updated_at = GETDATE(), updated_by = :user_id
                WHERE line = :line2
            END
            ELSE
            BEGIN
                INSERT INTO dbo.EMPLOYEE_GRADING_CRITERIA (line, threshold_a, threshold_b, threshold_c, att_max_late_a, att_max_late_b, att_max_late_c, updated_by)
                VALUES (:line3, :a2, :b2, :c2, :aa2, :ab2, :ac2, :user_id2)
            END
        ";
        
        $stmt = $pdo->prepare($sql);
        $userId = $currentUser['id'] ?? null;
        
        foreach ($criteriaData as $c) {
            $line = $c['line'] ?? '';
            if (empty($line)) continue;
            
            $stmt->execute([
                ':line' => $line,
                ':a' => $c['threshold_a'] ?? 0,
                ':b' => $c['threshold_b'] ?? 0,
                ':c' => $c['threshold_c'] ?? 0,
                ':aa' => $c['att_max_late_a'] ?? 0,
                ':ab' => $c['att_max_late_b'] ?? 1,
                ':ac' => $c['att_max_late_c'] ?? 2,
                ':user_id' => $userId,
                ':line2' => $line,
                ':line3' => $line,
                ':a2' => $c['threshold_a'] ?? 0,
                ':b2' => $c['threshold_b'] ?? 0,
                ':c2' => $c['threshold_c'] ?? 0,
                ':aa2' => $c['att_max_late_a'] ?? 0,
                ':ab2' => $c['att_max_late_b'] ?? 1,
                ':ac2' => $c['att_max_late_c'] ?? 2,
                ':user_id2' => $userId
            ]);
        }
        
        $pdo->commit();
        echo json_encode(['success' => true, 'message' => 'Criteria updated successfully']);
        exit;
    }
    
    throw new Exception("Invalid action");
    
} catch (Exception $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
