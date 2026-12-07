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
?>
<div id="legacySunsetBanner" style="position: fixed; bottom: 14px; left: 14px; z-index: 1055; max-width: min(340px, calc(100vw - 28px));">
    <div id="legacySunsetCard" class="card border-warning-subtle shadow-lg rounded-4 overflow-hidden <?= $legacyBypass ? 'd-none' : '' ?>" style="background: rgba(255, 251, 235, 0.96); backdrop-filter: blur(8px);">
        <div class="card-body p-2 px-3 d-flex flex-column gap-2">
            <div class="d-flex align-items-center justify-content-between gap-2">
                <div class="d-flex align-items-center gap-2">
                    <span class="badge bg-primary text-uppercase" style="font-size: 0.65rem;">TOOLBOX OS ใหม่</span>
                    <span class="small fw-semibold text-dark" style="font-size: 0.78rem;">หน้านี้พร้อมใช้งานบนระบบใหม่แล้ว</span>
                </div>
            </div>
            <div class="d-flex align-items-center gap-2">
                <a href="<?= $safeTarget ?>" class="btn btn-primary btn-sm fw-bold rounded-pill px-3 flex-grow-1" style="font-size: 0.75rem;">
                    <i class="fas fa-rocket me-1"></i> เปิดบน TOOLBOX OS
                </a>
                <button type="button" id="legacySunsetMinimizeBtn" class="btn btn-outline-secondary btn-sm rounded-pill px-2" style="font-size: 0.72rem;">
                    ซ่อนไว้ก่อน
                </button>
            </div>
        </div>
    </div>
    <button type="button" id="legacySunsetPill" class="btn btn-sm bg-white text-primary border border-primary-subtle shadow rounded-pill px-3 py-1 fw-bold <?= $legacyBypass ? '' : 'd-none' ?>" style="font-size: 0.75rem; backdrop-filter: blur(8px);" title="เปิดทางลัดไปยัง TOOLBOX OS">
        <i class="fas fa-rocket me-1"></i> TOOLBOX OS ↗
    </button>
</div>
<script>
(function() {
    var minStorageKey = 'mes_legacy_popup_min';
    var cardEl = document.getElementById('legacySunsetCard');
    var pillEl = document.getElementById('legacySunsetPill');
    var minBtn = document.getElementById('legacySunsetMinimizeBtn');
    var isStartMinimized = <?= $legacyBypass ? 'true' : 'false' ?> || (sessionStorage.getItem(minStorageKey) === '1');

    function setMinimized(minimized) {
        if (cardEl) cardEl.classList.toggle('d-none', minimized);
        if (pillEl) pillEl.classList.toggle('d-none', !minimized);
        try {
            sessionStorage.setItem(minStorageKey, minimized ? '1' : '0');
        } catch (e) {}
    }

    if (isStartMinimized) {
        setMinimized(true);
    }

    if (minBtn) {
        minBtn.addEventListener('click', function() {
            setMinimized(true);
        });
    }

    if (pillEl) {
        pillEl.addEventListener('click', function() {
            setMinimized(false);
        });
    }
})();
</script>
<?php
    endif;
endif;
?>
