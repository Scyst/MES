const LEGACY_BASE = '/iot-toolbox/sandbox-b9/MES/MES/page/';

const ROUTE_TO_LEGACY = {
  '/': 'dailyLog/dailyLogUI.php',
  '/daily-log': 'dailyLog/dailyLogUI.php',
  '/mood-report': 'dailyLog/moodReport.php',
  '/production': 'production/productionUI.php',
  '/scan-barcode': 'scanBarcode/scanBarcodeUI.php',
  '/planning': 'planning/daily_meeting.php',
  '/pe': 'PE/peDashboard.php',
  '/pe/request': 'PE/peRequest.php',
  '/pe/tech': 'PE/peTechMobile.php',
  '/store': 'storeManagement/inventoryDashboard.php',
  '/requisition': 'storeManagement/materialReq.php',
  '/forklift': 'forklift/forkliftUI.php',
  '/forklift/scan': 'forklift/scan.php',
  '/loading-report': 'loadingReport/loading_report.php',
  '/fleet-log': 'fleetLog/fleetLog.php',
  '/area-access': 'areaAccess/areaAccess.php',
  '/cctv-downloader': 'cctv_downloader/cctv_downloaderUI.php',
  '/qms': 'QMS/qmsDashboard.php',
  '/accessories-inspection': 'AccessoriesInspection/accessoriesInspectionUI.php',
  '/management': 'management/managementDashboard.php',
  '/utility': 'management/utilityDashboard.php',
  '/oee': 'OEE_Dashboard/OEE_Dashboard.php',
  '/manpower': 'manpower/manpowerUI.php',
  '/manpower/grading': 'manpower/employeeGrading.php',
  '/daily-pl': 'dailyPL/pl_entry.php',
  '/auto-invoice': 'autoInvoice/finance_dashboard.php',
  '/sales': 'sales/salesDashboard.php',
  '/documents': 'documentCenter/documentCenterUI.php',
  '/profile': 'profile/profileUI.php',
  '/system-settings': 'systemSettings/systemSettings.php',
  '/admin/users': 'userManage/userManageUI.php',
};

const TAB_OVERRIDES = {
  '/production': {
    queue: 'production/jobQueueUI.php',
    printer: 'production/label_printer.php',
  },
  '/store': {
    kds: 'storeManagement/storeDashboard.php',
    'cycle-count': 'storeManagement/cycleCount.php',
    ledger: 'storeManagement/stockTransaction.php',
    receiving: 'storeManagement/rmReceiving.php',
    scrap: 'storeManagement/storeRequest.php',
    requisition: 'storeManagement/materialReq.php',
  },
  '/forklift': {
    map: 'forklift/forkliftMapUI.php',
  },
  '/manpower/grading': {
    trends: 'manpower/gradingTrend.php',
    skills: 'manpower/skillMatrix.php',
  },
  '/sales': {
    shipping: 'sales/shipping_loading.php',
  },
  '/system-settings': {
    holidays: 'manpower/holidayUI.php',
  },
};

function normalizeToolboxPath(pathname) {
  let path = String(pathname || '/').replace(/^\/iot-toolbox\/sandbox-b9\/Toolbox/, '') || '/';
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  return path;
}

/**
 * Resolves the equivalent Legacy PHP URL (with `legacy=1`) for the current Toolbox route,
 * forwarding non-routing query params (e.g. `machine_code`, `code`). Returns `null` for Toolbox-only routes.
 */
export function getLegacyFallbackUrl(pathname, search = '') {
  const path = normalizeToolboxPath(pathname);
  const params = new URLSearchParams(search || '');
  const tab = params.get('tab') || '';
  const view = params.get('view') || '';

  let target = null;
  if (path === '/manpower/grading' && view && TAB_OVERRIDES[path]?.[view]) {
    target = TAB_OVERRIDES[path][view];
  } else if (tab && TAB_OVERRIDES[path]?.[tab]) {
    target = TAB_OVERRIDES[path][tab];
  } else if (ROUTE_TO_LEGACY[path]) {
    target = ROUTE_TO_LEGACY[path];
  }

  if (!target) {
    return null;
  }

  const forwarded = new URLSearchParams(params);
  forwarded.delete('tab');
  forwarded.delete('view');
  forwarded.delete('embedded');
  forwarded.set('legacy', '1');

  return `${LEGACY_BASE}${target}?${forwarded.toString()}`;
}
