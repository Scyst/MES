<?php
if (!defined('MES_LEGACY_SUNSET_RENDERED')):
    define('MES_LEGACY_SUNSET_RENDERED', true);

    $legacyScriptKey = basename(dirname($_SERVER['SCRIPT_NAME'] ?? '')) . '/' . basename($_SERVER['SCRIPT_NAME'] ?? '');
    $legacyBypass = (isset($_GET['legacy']) && $_GET['legacy'] === '1');
    $legacyEmbedded = (isset($_GET['embedded']) && $_GET['embedded'] === '1');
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
    if (!$legacyEmbedded && isset($legacyToToolboxMap[$legacyScriptKey])):
        $mappedRoute = $legacyToToolboxMap[$legacyScriptKey];
        $forwardParams = $_GET;
        unset($forwardParams['legacy'], $forwardParams['embedded']);
        if (!empty($forwardParams)) {
            $mappedRoute .= (strpos($mappedRoute, '?') !== false ? '&' : '?') . http_build_query($forwardParams);
        }
        $toolboxTarget = '/iot-toolbox/sandbox-b9/Toolbox' . $mappedRoute;
        $safeTarget = htmlspecialchars($toolboxTarget, ENT_QUOTES, 'UTF-8');
        $safeRouteLabel = htmlspecialchars($mappedRoute, ENT_QUOTES, 'UTF-8');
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
<?php
    endif;
endif;
?>
