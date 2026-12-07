import { apiGet, apiPost } from './apiClient';

const BASE = `${import.meta.env.BASE_URL}api/systemSettings`;
const LOCATIONS_API = `${BASE}/locationsManage.php`;
const ITEM_API = `${BASE}/itemMasterManage.php`;
const BOM_API = `${BASE}/bomManager.php`;
const SAP_VALUATION_API = `${BASE}/sapValuationManage.php`;
const SAP_SYNC_API = `${BASE}/sync_sap_items.php`;

export const systemSettingsApi = {
  // ================= Locations =================
  getLocations: async () => {
    return apiGet(LOCATIONS_API, { action: 'read', _t: Date.now() });
  },

  saveLocation: async (data) => {
    return apiPost(`${LOCATIONS_API}?action=save`, data);
  },

  deleteLocation: async (id) => {
    return apiPost(`${LOCATIONS_API}?action=delete`, { location_id: id });
  },

  // ================= Item Master =================
  getItems: async (params = {}) => {
    return apiGet(ITEM_API, { action: 'read', ...params, _t: Date.now() });
  },

  getItemBySap: async (sapNo) => {
    return apiGet(ITEM_API, { action: 'get_item', sap_no: sapNo, _t: Date.now() });
  },

  saveItem: async (data) => {
    return apiPost(`${ITEM_API}?action=save`, data);
  },

  deleteItem: async (itemId) => {
    return apiPost(`${ITEM_API}?action=delete`, { item_id: itemId });
  },

  restoreItem: async (itemId) => {
    return apiPost(`${ITEM_API}?action=restore`, { item_id: itemId });
  },

  getItemRoutes: async (itemId) => {
    return apiGet(ITEM_API, { action: 'read_routes', item_id: itemId, _t: Date.now() });
  },

  saveRoute: async (data) => {
    return apiPost(`${ITEM_API}?action=save_route`, data);
  },

  getLines: async () => {
    return apiGet(ITEM_API, { action: 'read_lines', _t: Date.now() });
  },

  getModels: async (search = '') => {
    return apiGet(ITEM_API, { action: 'read_models', search, _t: Date.now() });
  },

  getSubTypes: async () => {
    return apiGet(ITEM_API, { action: 'get_sub_types', _t: Date.now() });
  },

  bulkImportItems: async (items) => {
    return apiPost(`${ITEM_API}?action=bulk_import`, { items });
  },

  getItemAuditTrail: async (itemId, limit = 50) => {
    return apiGet(ITEM_API, { action: 'audit_trail', item_id: itemId, limit, _t: Date.now() });
  },

  // ================= Line Schedules =================
  getSchedules: async (params = {}) => {
    return apiGet(ITEM_API, { action: 'read_schedules', ...params, _t: Date.now() });
  },

  saveSchedule: async (data) => {
    return apiPost(`${ITEM_API}?action=save_schedule`, data);
  },

  deleteSchedule: async (id) => {
    return apiPost(`${ITEM_API}?action=delete_schedule`, { id });
  },

  // ================= BOM Manager =================
  getFgsWithBom: async () => {
    return apiGet(BOM_API, { action: 'get_bom_master_list', _t: Date.now() });
  },

  getFgsWithoutBom: async (search = '') => {
    return apiGet(BOM_API, { action: 'get_fgs_without_bom', search, _t: Date.now() });
  },

  getBomVersions: async (fgItemId) => {
    return apiGet(BOM_API, { action: 'get_bom_versions', fg_item_id: fgItemId, _t: Date.now() });
  },

  getBomComponents: async (fgItemId, version = '') => {
    return apiGet(BOM_API, { action: 'get_bom_components', fg_item_id: fgItemId, version, _t: Date.now() });
  },

  getWhereUsed: async (componentItemId) => {
    return apiGet(BOM_API, { action: 'get_where_used', component_item_id: componentItemId, _t: Date.now() });
  },

  addBomComponent: async (data) => {
    return apiPost(`${BOM_API}?action=add_component`, data);
  },

  updateBomComponent: async (data) => {
    return apiPost(`${BOM_API}?action=update_component`, data);
  },

  deleteBomComponent: async (bomId) => {
    return apiPost(`${BOM_API}?action=delete_component`, { bom_id: bomId });
  },

  deleteFullBom: async (fgItemId, bomVersion) => {
    return apiPost(`${BOM_API}?action=delete_full_bom`, { fg_item_id: fgItemId, bom_version: bomVersion });
  },

  rollupBomCost: async (fgItemId, bomVersion) => {
    return apiPost(`${BOM_API}?action=rollup_cost`, { fg_item_id: fgItemId, bom_version: bomVersion });
  },

  createBomRevision: async (data) => {
    return apiPost(`${BOM_API}?action=create_revision`, data);
  },

  approveBomRevision: async (fgItemId, bomVersion) => {
    return apiPost(`${BOM_API}?action=approve_revision`, { fg_item_id: fgItemId, bom_version: bomVersion });
  },

  copyBom: async (data) => {
    return apiPost(`${BOM_API}?action=copy_bom`, data);
  },

  // ================= SAP Valuation & Sync =================
  getSapValuation: async () => {
    return apiGet(SAP_VALUATION_API, { action: 'read', _t: Date.now() });
  },

  syncSapCosts: async (sapNos = []) => {
    return apiPost(`${SAP_VALUATION_API}?action=sync_costs`, { sap_nos: sapNos });
  },

  previewSapSync: async () => {
    return apiGet(SAP_SYNC_API, { action: 'preview', _t: Date.now() });
  },

  executeSapSync: async (selectedSapNos = []) => {
    return apiPost(`${SAP_SYNC_API}?action=sync`, { selected_sap_nos: selectedSapNos });
  },

  // ================= Cost Center, Work Center & Accounting Period Lock (Phase 1) =================
  getCostCenterOverview: async () => {
    return apiGet('api/systemSettings/costCenterManage.php', { action: 'get_overview', _t: Date.now() });
  },

  saveCostCenter: async (payload) => {
    return apiPost('api/systemSettings/costCenterManage.php', { action: 'save_cost_center', ...payload });
  },

  toggleCostCenter: async (costCenterId, isActive) => {
    return apiPost('api/systemSettings/costCenterManage.php', {
      action: 'toggle_cost_center',
      cost_center_id: costCenterId,
      is_active: isActive ? 1 : 0,
    });
  },

  saveWorkCenter: async (payload) => {
    return apiPost('api/systemSettings/costCenterManage.php', { action: 'save_work_center', ...payload });
  },

  syncSapWorkCenters: async () => {
    return apiPost('api/systemSettings/costCenterManage.php', { action: 'sync_sap_work_centers' });
  },

  mapWorkCenterMachine: async (workCenterId, machineId, isPrimary = true) => {
    return apiPost('api/systemSettings/costCenterManage.php', {
      action: 'map_work_center_machine',
      work_center_id: workCenterId,
      machine_id: machineId,
      is_primary: isPrimary ? 1 : 0,
    });
  },

  unmapWorkCenterMachine: async (workCenterId, machineId) => {
    return apiPost('api/systemSettings/costCenterManage.php', {
      action: 'unmap_work_center_machine',
      work_center_id: workCenterId,
      machine_id: machineId,
    });
  },

  saveAccountingPeriod: async (payload) => {
    return apiPost('api/systemSettings/costCenterManage.php', { action: 'save_accounting_period', ...payload });
  },

  updatePeriodStatus: async (periodId, status, notes = '', password = '') => {
    return apiPost('api/systemSettings/costCenterManage.php', {
      action: 'update_period_status',
      period_id: periodId,
      status,
      notes,
      password,
    });
  },

  getPeriodCockpit: async (fiscalYear, fiscalMonth) => {
    return apiGet('api/systemSettings/costCenterManage.php', {
      action: 'get_period_cockpit',
      fiscal_year: fiscalYear,
      fiscal_month: fiscalMonth,
      _t: Date.now(),
    });
  },

  getCostCenterActuals: async (startDate, endDate) => {
    return apiGet('api/systemSettings/costCenterManage.php', {
      action: 'get_cost_center_actuals',
      start_date: startDate,
      end_date: endDate,
      _t: Date.now(),
    });
  },

  // ================= Phase 2: 2 Independent Bulk Excel Export/Import Sets =================
  exportMachineMapping: async () => {
    return apiGet('api/systemSettings/costCenterManage.php', { action: 'export_machine_mapping', _t: Date.now() });
  },

  importMachineMapping: async (rows, dryRun = true) => {
    return apiPost('api/systemSettings/costCenterManage.php', {
      action: 'import_machine_mapping',
      dry_run: dryRun,
      rows,
    });
  },

  exportItemRouting: async () => {
    return apiGet('api/systemSettings/costCenterManage.php', { action: 'export_item_routing', _t: Date.now() });
  },

  importItemRouting: async (rows, dryRun = true) => {
    return apiPost('api/systemSettings/costCenterManage.php', {
      action: 'import_item_routing',
      dry_run: dryRun,
      rows,
    });
  },
};

