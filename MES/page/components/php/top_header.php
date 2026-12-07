<?php
require_once __DIR__ . '/i18n.php';
if (!function_exists('getThaiDateHeader')) {
    function getThaiDateHeader() {
        $thaiMonths = [
            1 => 'มกราคม', 2 => 'กุมภาพันธ์', 3 => 'มีนาคม', 4 => 'เมษายน', 5 => 'พฤษภาคม', 6 => 'มิถุนายน',
            7 => 'กรกฎาคม', 8 => 'สิงหาคม', 9 => 'กันยายน', 10 => 'ตุลาคม', 11 => 'พฤศจิกายน', 12 => 'ธันวาคม'
        ];
        $day = date('j');
        $month = $thaiMonths[(int)date('n')];
        $year = date('Y') + 543;
        return "$day $month $year";
    }
}

$headerIcon     = isset($pageIcon) ? $pageIcon : 'fas fa-cube';
$headerTitle    = isset($pageHeaderTitle) ? $pageHeaderTitle : 'MES System';
$headerSubtitle = isset($pageHeaderSubtitle) ? $pageHeaderSubtitle : 'Manufacturing Execution System';
$helpModalId    = isset($pageHelpId) ? $pageHelpId : '';
$backLink       = isset($pageBackLink) ? $pageBackLink : ''; 

$userRole    = $_SESSION['user']['role'] ?? 'guest';
$fullName    = $_SESSION['user']['fullname'] ?? $_SESSION['user']['username'] ?? 'Guest User';
$profilePic  = $_SESSION['user']['profile_picture'] ?? null;
$userTheme   = $_SESSION['user']['theme_preference'] ?? 'light';
$headerBaseUrl = function_exists('getMesBaseUrl') ? getMesBaseUrl() : (defined('BASE_URL') ? BASE_URL : '/iot-toolbox/sandbox-b9/MES/MES');
?>

<header class="portal-top-header border-bottom shadow-sm">
    <div class="d-flex align-items-center gap-3">
        <button class="btn btn-link text-secondary d-xl-none p-0 me-2" id="sidebar-toggle-mobile-top">
            <i class="fas fa-bars fa-lg"></i>
        </button>

        <?php if($backLink): ?>
            <a href="<?php echo $backLink; ?>" class="btn btn-light bg-white border text-secondary shadow-sm rounded-circle d-flex align-items-center justify-content-center" style="width: 45px; height: 45px;" title="<?php _e('header.back'); ?>">
                <i class="fas fa-arrow-left"></i>
            </a>
        <?php else: ?>
            <div class="header-logo-box bg-secondary bg-opacity-10 text-primary">
                <i class="<?php echo $headerIcon; ?> fa-lg"></i>
            </div>
        <?php endif; ?>
        
        <div class="d-flex flex-column justify-content-center">
            <h5 class="fw-bold mb-0 text-body" style="line-height: 1.2;">
                <?php echo $headerTitle; ?>
            </h5>
            <small class="text-muted" style="font-size: 0.75rem;">
                <?php echo $headerSubtitle; ?>
            </small>
        </div>
    </div>

    <div class="d-flex align-items-center gap-3">
        <?php if($helpModalId): ?>
        <button class="btn btn-link text-secondary p-0" onclick="new bootstrap.Modal(document.getElementById('<?php echo $helpModalId; ?>')).show()" title="<?php _e('header.user_manual'); ?>">
            <i class="far fa-question-circle fa-lg"></i>
        </button>
        <?php endif; ?>

        <div class="d-none d-lg-flex align-items-center text-muted small pe-3 me-1 border-end">
            <span id="realTimeClock" class="me-2" style="font-variant-numeric: tabular-nums;">00:00:00</span>
            <span id="realTimeDate"><?php echo getThaiDateHeader(); ?></span>
        </div>

        <?php if (isset($_SESSION['user'])): ?>
        <div class="dropdown d-none d-md-block">
            <a class="nav-link dropdown-toggle text-secondary d-flex align-items-center" href="#" id="userDropdown" role="button" data-bs-toggle="dropdown" aria-expanded="false">
                <?php if ($profilePic): ?>
                    <img id="headerAvatarImg" src="<?= htmlspecialchars($profilePic) ?>" alt="<?php _e('header.profile'); ?>"
                         class="rounded-circle me-2 profile-icon-hover"
                         style="width:32px;height:32px;object-fit:cover;border:2px solid var(--bs-border-color);"
                         onerror="this.style.display='none';document.getElementById('headerAvatarFallback').style.display='inline-block';">
                    <i id="headerAvatarFallback" class="fas fa-user-circle fa-lg me-2 profile-icon-hover d-none" style="transition: color 0.2s;"></i>
                <?php else: ?>
                    <i id="headerAvatarFallback" class="fas fa-user-circle fa-lg me-2 profile-icon-hover" style="transition: color 0.2s;"></i>
                    <img id="headerAvatarImg" src="" alt="" class="rounded-circle me-2 profile-icon-hover d-none"
                         style="width:32px;height:32px;object-fit:cover;border:2px solid var(--bs-border-color);">
                <?php endif; ?>
                <span class="d-none d-md-inline small fw-bold">
                    <?php echo htmlspecialchars($fullName); ?>
                </span>
                <span id="topHeaderQuickGrade" class="badge ms-2 d-none" style="font-size: 0.7rem; border: 1px solid rgba(0,0,0,0.1);"></span>
            </a>
            <ul class="dropdown-menu dropdown-menu-end shadow border border-light mt-2 p-2" style="min-width: 280px; border-radius: 12px;">
                <li class="text-center p-3 border-bottom mb-2 bg-light rounded">
                    <?php if ($profilePic): ?>
                        <img src="<?= htmlspecialchars($profilePic) ?>" alt="<?php _e('header.profile'); ?>"
                             class="rounded-circle mb-2" style="width:56px;height:56px;object-fit:cover;border:2px solid var(--bs-border-color);"
                             onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
                        <i class="fas fa-user-circle fa-3x text-secondary mb-2 d-none"></i>
                    <?php else: ?>
                        <i class="fas fa-user-circle fa-3x text-secondary mb-2"></i>
                    <?php endif; ?>
                    <h6 class="mb-0 fw-bold text-dark"><?php echo htmlspecialchars($fullName); ?></h6>
                    <small class="text-muted text-uppercase" style="font-size: 0.7rem; letter-spacing: 0.5px;"><?php echo htmlspecialchars($userRole); ?></small>
                </li>
                <!-- Performance Summary -->
                <li class="px-3 py-2 border-bottom mb-2 d-none" id="headerPerformanceCard">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                        <span class="small fw-bold text-muted"><?php _e('header.eval_grade_colon'); ?></span>
                        <span class="badge bg-secondary" id="headerGradeDisplay"><?php _e('header.grade_waiting'); ?></span>
                    </div>
                    <div class="d-flex justify-content-between align-items-center mb-1">
                        <span class="small text-secondary"><?php _e('header.income'); ?></span>
                        <span class="small fw-bold text-primary" id="headerIncomeDisplay">฿0.00</span>
                    </div>
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="small text-secondary">Ratio:</span>
                        <span class="small fw-bold text-success" id="headerRatioDisplay">0.00</span>
                    </div>
                </li>
                <?php if ($userRole === 'display'): ?>
                <li>
                    <a class="dropdown-item text-primary fw-bold rounded py-2 d-flex align-items-center" href="<?php echo $headerBaseUrl; ?>/auth/login_form.php?switch_user=1&redirect=<?php echo urlencode($_SERVER['REQUEST_URI']); ?>">
                        <i class="fas fa-sign-in-alt fa-fw me-3"></i> เข้าสู่ระบบจัดการ (Sign In)
                    </a>
                </li>
                <?php else: ?>
                <li>
                    <a class="dropdown-item rounded py-2 d-flex align-items-center" href="<?php echo $headerBaseUrl; ?>/page/profile/profileUI.php">
                        <i class="fas fa-user-edit fa-fw me-3 text-muted"></i> <?php _e('header.my_profile'); ?>
                    </a>
                </li>
                <?php endif; ?>
                <li>
                    <a class="dropdown-item rounded py-2 d-flex align-items-center" href="#" id="theme-switcher-btn">
                        <i class="fas fa-adjust fa-fw me-3 text-muted"></i> <?php _e('header.theme_switch'); ?>
                    </a>
                </li>
                <li>
                    <a class="dropdown-item text-danger fw-bold logout-action rounded py-2 mt-1 d-flex align-items-center" href="<?php echo $headerBaseUrl; ?>/auth/logout.php">
                        <i class="fas fa-sign-out-alt fa-fw me-3"></i> <?php _e('header.logout'); ?>
                    </a>
                </li>
            </ul>
        </div>
        <?php else: ?>
        <a href="<?php echo $headerBaseUrl; ?>/auth/login.php" class="btn btn-primary btn-sm rounded-pill px-3">เข้าสู่ระบบ</a>
        <?php endif; ?>
    </div>
</header>

<?php include_once __DIR__ . '/nav_dropdown.php'; ?>

<?php
$legacyScriptKey = basename(dirname($_SERVER['SCRIPT_NAME'] ?? '')) . '/' . basename($_SERVER['SCRIPT_NAME'] ?? '');
$legacyBypass = (isset($_GET['legacy']) && $_GET['legacy'] === '1');
$legacyToToolboxMap = [
    'dailyLog/dailyLogUI.php'                  => '/#/daily-log',
    'dailyLog/moodReport.php'                  => '/#/mood-report',
    'production/productionUI.php'              => '/#/production',
    'production/jobQueueUI.php'                => '/#/production?tab=queue',
    'production/label_printer.php'             => '/#/production?tab=printer',
    'scanBarcode/scanBarcodeUI.php'            => '/#/scan-barcode',
    'planning/daily_meeting.php'               => '/#/planning',
    'PE/peDashboard.php'                       => '/#/pe',
    'PE/peRequest.php'                         => '/#/pe/request',
    'PE/peTechMobile.php'                      => '/#/pe/tech',
    'storeManagement/storeDashboard.php'       => '/#/store?tab=kds',
    'storeManagement/warehouse_operations.php' => '/#/store?tab=kds',
    'storeManagement/inventoryDashboard.php'   => '/#/store',
    'storeManagement/cycleCount.php'           => '/#/store?tab=cycle-count',
    'storeManagement/stockTransaction.php'     => '/#/store?tab=ledger',
    'storeManagement/rmReceiving.php'          => '/#/store?tab=receiving',
    'storeManagement/tagHistory.php'           => '/#/store?tab=receiving',
    'storeManagement/storeRequest.php'         => '/#/store?tab=scrap',
    'storeManagement/materialReq.php'          => '/#/requisition',
    'forklift/forkliftUI.php'                  => '/#/forklift',
    'forklift/forkliftMapUI.php'               => '/#/forklift?tab=map',
    'forklift/forkliftDashboard.php'           => '/#/forklift',
    'forklift/scan.php'                        => '/#/forklift/scan',
    'loadingReport/loading_report.php'         => '/#/loading-report',
    'fleetLog/fleetLog.php'                    => '/#/fleet-log',
    'areaAccess/areaAccess.php'                => '/#/area-access',
    'cctv_downloader/cctv_downloaderUI.php'    => '/#/cctv-downloader',
    'QMS/qmsDashboard.php'                     => '/#/qms',
    'AccessoriesInspection/accessoriesInspectionUI.php' => '/#/accessories-inspection',
    'management/managementDashboard.php'       => '/#/management',
    'management/executiveDashboard.php'        => '/#/management',
    'management/utilityDashboard.php'          => '/#/utility',
    'OEE_Dashboard/OEE_Dashboard.php'          => '/#/oee',
    'manpower/manpowerUI.php'                  => '/#/manpower',
    'manpower/employeeGrading.php'             => '/#/manpower/grading',
    'manpower/gradingTrend.php'                => '/#/manpower/grading',
    'manpower/skillMatrix.php'                 => '/#/manpower/grading?view=skills',
    'manpower/holidayUI.php'                   => '/#/system-settings?tab=holidays',
    'dailyPL/pl_entry.php'                     => '/#/daily-pl',
    'dailyPL/pl_setting.php'                   => '/#/daily-pl',
    'autoInvoice/finance_dashboard.php'        => '/#/auto-invoice',
    'sales/salesDashboard.php'                 => '/#/sales',
    'sales/shipping_loading.php'               => '/#/sales?tab=shipping',
    'documentCenter/documentCenterUI.php'      => '/#/documents',
    'profile/profileUI.php'                    => '/#/profile',
    'systemSettings/systemSettings.php'        => '/#/system-settings',
    'userManage/userManageUI.php'              => '/#/admin/users',
];
if (isset($legacyToToolboxMap[$legacyScriptKey])):
    $toolboxTarget = '/iot-toolbox/sandbox-b9/Toolbox' . $legacyToToolboxMap[$legacyScriptKey];
    $safeTarget = htmlspecialchars($toolboxTarget, ENT_QUOTES, 'UTF-8');
    $safeRouteLabel = htmlspecialchars($legacyToToolboxMap[$legacyScriptKey], ENT_QUOTES, 'UTF-8');
?>
<div id="legacySunsetBanner" class="alert alert-warning border border-warning rounded-4 mb-0 py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2 shadow-lg" style="background: linear-gradient(90deg, #fffbeb 0%, #fef3c7 100%); position: fixed; <?= $legacyBypass ? 'bottom: 14px;' : 'top: 78px;' ?> left: 50%; transform: translateX(-50%); width: min(940px, calc(100vw - 24px)); z-index: 1060;">
    <div class="d-flex align-items-center gap-2 small">
        <span class="badge bg-primary text-uppercase">TOOLBOX OS</span>
        <span class="fw-bold text-dark">หน้านี้ถูกย้ายไปใช้งานบนระบบใหม่ (<?= $safeRouteLabel ?>) แล้ว</span>
        <?php if (!$legacyBypass): ?>
        <span id="legacySunsetCountdownWrap" class="text-secondary">
            • กำลังพาท่านไปอัตโนมัติใน <strong id="legacySunsetSec">4</strong> วินาที...
        </span>
        <?php endif; ?>
    </div>
    <div class="d-flex align-items-center gap-2">
        <a href="<?= $safeTarget ?>" class="btn btn-primary btn-sm fw-bold rounded-pill px-3">
            <i class="fas fa-rocket me-1"></i> ไปที่ TOOLBOX OS ทันที
        </a>
        <button type="button" id="legacySunsetStayBtn" class="btn btn-outline-secondary btn-sm rounded-pill px-3">
            ใช้งานหน้าเดิมชั่วคราว
        </button>
    </div>
</div>
<script>
(function() {
    var targetUrl = <?= json_encode($toolboxTarget) ?>;
    var bypassKey = 'mes_legacy_bypass_' + <?= json_encode($legacyScriptKey) ?>;
    var bannerEl = document.getElementById('legacySunsetBanner');
    var stayBtn = document.getElementById('legacySunsetStayBtn');
    var wrap = document.getElementById('legacySunsetCountdownWrap');
    var secEl = document.getElementById('legacySunsetSec');
    var isBypass = <?= $legacyBypass ? 'true' : 'false' ?> || (sessionStorage.getItem(bypassKey) === '1');
    var timer = null;

    function cancelRedirect() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
        sessionStorage.setItem(bypassKey, '1');
        if (bannerEl) {
            bannerEl.style.top = 'auto';
            bannerEl.style.bottom = '14px';
        }
        if (wrap) wrap.textContent = ' • โหมดใช้งานหน้าเดิมชั่วคราว';
        if (stayBtn) stayBtn.classList.add('d-none');
    }

    if (stayBtn) {
        stayBtn.addEventListener('click', cancelRedirect);
    }

    if (isBypass) {
        cancelRedirect();
        return;
    }

    var remaining = 4;
    timer = setInterval(function() {
        remaining -= 1;
        if (secEl) secEl.textContent = String(Math.max(remaining, 0));
        if (remaining <= 0) {
            clearInterval(timer);
            window.location.replace(targetUrl);
        }
    }, 1000);
})();
</script>
<?php endif; ?>


<script>
document.addEventListener('DOMContentLoaded', function() {
    function updateClock() {
        const now = new Date();
        document.getElementById('realTimeClock').textContent = now.toLocaleTimeString('en-US', { hour12: false });
    }
    setInterval(updateClock, 1000);
    updateClock();

    // Fetch Performance Data (Strictly Admin / Manager / Creator only)
    <?php if (isset($_SESSION['user']['emp_id']) && in_array(strtolower($_SESSION['user']['role'] ?? ''), ['creator', 'admin', 'manager'], true)): ?>
    setTimeout(() => {
        fetch('<?php echo $headerBaseUrl; ?>/page/manpower/api/api_my_performance.php')
            .then(res => res.json())
            .then(json => {
                if (json.success && json.data) {
                    const card = document.getElementById('headerPerformanceCard');
                    const mobileCard = document.getElementById('mobilePerformanceCard');
                    
                    if (card) {
                        card.classList.remove('d-none');
                    }
                    if (mobileCard) {
                        mobileCard.classList.remove('d-none');
                    }
                    
                    if (json.data.has_data) {
                        let grade = json.data.grade;
                        const gradeEl = document.getElementById('headerGradeDisplay');
                        const mobileGradeEl = document.getElementById('mobileHeaderGradeDisplay');
                        const quickBadge = document.getElementById('topHeaderQuickGrade');
                        
                        let isSystemGrade = false;
                        if (!grade || grade === '-' || grade === 'N/A') {
                            if (json.data.system_grade && json.data.system_grade !== 'N/A') {
                                grade = json.data.system_grade;
                                isSystemGrade = true;
                            }
                        }
                        
                        if (gradeEl) gradeEl.className = 'badge';
                        if (mobileGradeEl) mobileGradeEl.className = 'badge';
                        
                        if (grade && grade !== '-' && grade !== 'N/A') {
                            const gradeText = grade + (isSystemGrade ? ' (' + __('header.grade_forecast') + ')' : '');
                            if (gradeEl) gradeEl.textContent = gradeText;
                            if (mobileGradeEl) mobileGradeEl.textContent = gradeText;
                            
                            if (quickBadge) {
                                quickBadge.classList.remove('d-none');
                                quickBadge.textContent = __('header.eval_grade_colon').replace(':', '') + ': ' + grade + (isSystemGrade ? '*' : '');
                                quickBadge.className = 'badge ms-2';
                            }
                            
                            // Desktop Colors
                            if (gradeEl && quickBadge) {
                                if (grade === 'A') {
                                    gradeEl.classList.add('bg-success');
                                    quickBadge.classList.add('bg-success');
                                } else if (grade === 'B') {
                                    gradeEl.classList.add('bg-primary');
                                    quickBadge.classList.add('bg-primary');
                                } else if (grade === 'C') {
                                    gradeEl.classList.add('bg-warning', 'text-dark');
                                    quickBadge.classList.add('bg-warning', 'text-dark');
                                } else if (grade === 'D') {
                                    gradeEl.classList.add('bg-danger');
                                    quickBadge.classList.add('bg-danger');
                                } else {
                                    gradeEl.classList.add('bg-secondary');
                                    quickBadge.classList.add('bg-secondary');
                                }
                            }
                            
                            // Mobile Colors
                            if (mobileGradeEl) {
                                if (grade === 'A') mobileGradeEl.classList.add('bg-success');
                                else if (grade === 'B') mobileGradeEl.classList.add('bg-primary');
                                else if (grade === 'C') mobileGradeEl.classList.add('bg-warning', 'text-dark');
                                else if (grade === 'D') mobileGradeEl.classList.add('bg-danger');
                                else mobileGradeEl.classList.add('bg-secondary');
                            }
                            
                        } else {
                            if (gradeEl) {
                                gradeEl.textContent = __('header.grade_waiting');
                                gradeEl.classList.add('bg-secondary');
                            }
                            if (mobileGradeEl) {
                                mobileGradeEl.textContent = __('header.grade_waiting');
                                mobileGradeEl.classList.add('bg-secondary');
                            }
                            if (quickBadge) quickBadge.classList.add('d-none');
                        }

                        // Income
                        const formattedIncome = '฿' + json.data.income_per_head.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
                        const incomeEl = document.getElementById('headerIncomeDisplay');
                        const mobileIncomeEl = document.getElementById('mobileHeaderIncomeDisplay');
                        if (incomeEl) incomeEl.textContent = formattedIncome;
                        if (mobileIncomeEl) mobileIncomeEl.textContent = formattedIncome;
                        
                        // Ratio
                        const formattedRatio = json.data.income_ratio.toFixed(2);
                        const ratioEl = document.getElementById('headerRatioDisplay');
                        const mobileRatioEl = document.getElementById('mobileHeaderRatioDisplay');
                        if (ratioEl) ratioEl.textContent = formattedRatio;
                        if (mobileRatioEl) mobileRatioEl.textContent = formattedRatio;
                        
                    } else {
                        // No Data Desktop
                        const gradeEl = document.getElementById('headerGradeDisplay');
                        const incomeEl = document.getElementById('headerIncomeDisplay');
                        const ratioEl = document.getElementById('headerRatioDisplay');
                        const quickBadge = document.getElementById('topHeaderQuickGrade');
                        
                        if (gradeEl) gradeEl.textContent = __('header.grade_waiting');
                        if (incomeEl) {
                            incomeEl.textContent = __('header.income_no_data');
                            incomeEl.classList.replace('text-primary', 'text-muted');
                        }
                        if (ratioEl) {
                            ratioEl.textContent = '-';
                            ratioEl.classList.replace('text-success', 'text-muted');
                        }
                        if (quickBadge) quickBadge.classList.add('d-none');
                        
                        // No Data Mobile
                        const mobileGradeEl = document.getElementById('mobileHeaderGradeDisplay');
                        const mobileIncomeEl = document.getElementById('mobileHeaderIncomeDisplay');
                        const mobileRatioEl = document.getElementById('mobileHeaderRatioDisplay');
                        
                        if (mobileGradeEl) mobileGradeEl.textContent = __('header.grade_waiting');
                        if (mobileIncomeEl) {
                            mobileIncomeEl.textContent = __('header.income_no_data');
                            mobileIncomeEl.classList.replace('text-primary', 'text-muted');
                        }
                        if (mobileRatioEl) {
                            mobileRatioEl.textContent = '-';
                            mobileRatioEl.classList.replace('text-success', 'text-muted');
                        }
                    }
                }
            })
            .catch(err => console.error("Error fetching my performance:", err));
    }, 1000); // slight delay
    <?php endif; ?>
});
</script>

<style>
    .profile-icon-hover:hover { color: var(--bs-body-color) !important; cursor: pointer; }
</style>