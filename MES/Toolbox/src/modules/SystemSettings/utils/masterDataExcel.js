import * as XLSX from 'xlsx';

/**
 * Phase 2 (P2-06): Independent Excel (.xlsx) Export/Import helpers for:
 *   Set 1: Machine Mapping (PE_MACHINES <-> WORK_CENTERS <-> COST_CENTERS)
 *   Set 2: Item Routing Mapping (MANUFACTURING_ROUTES <-> WORK_CENTERS / LOCATIONS)
 */

const todayTag = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');

export function downloadMachineMappingWorkbook(data) {
  const wb = XLSX.utils.book_new();
  const mainRows = (data.rows || []).map((r) => ({
    machine_id: r.machine_id,
    machine_code: r.machine_code || '',
    machine_name: r.machine_name || '',
    line: r.line || '',
    work_center_code: r.work_center_code || '',
    is_primary: r.is_primary ?? 1,
    cost_center_code: r.cost_center_code || '',
    is_active: r.is_active ?? 1,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mainRows), 'Machine_Mapping');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.ref_work_centers || []), 'Ref_WorkCenters');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.ref_cost_centers || []), 'Ref_CostCenters');
  XLSX.writeFile(wb, `Machine_Mapping_Template_${todayTag()}.xlsx`);
}

export function downloadItemRoutingWorkbook(data) {
  const wb = XLSX.utils.book_new();
  const mainRows = (data.rows || []).map((r) => ({
    item_id: r.item_id,
    sap_no: r.sap_no || '',
    part_no: r.part_no || '',
    line: r.line || '',
    model: r.model || '',
    operation_seq: r.operation_seq ?? 10,
    work_center_code: r.work_center_code || '',
    default_machine_code: r.default_machine_code || '',
    issue_location_code: r.issue_location_code || '',
    setup_time_min: r.setup_time_min ?? 0,
    cycle_time_sec: r.cycle_time_sec ?? 0,
    planned_output: r.planned_output ?? 0,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mainRows), 'Item_Routing');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.ref_work_centers || []), 'Ref_WorkCenters');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.ref_machines || []), 'Ref_Machines');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.ref_locations || []), 'Ref_Locations');
  XLSX.writeFile(wb, `Item_Routing_Template_${todayTag()}.xlsx`);
}

export async function parseExcelFirstSheet(file, preferredSheetName = '') {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName =
    preferredSheetName && wb.SheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : wb.SheetNames[0];
  if (!sheetName) return [];
  return XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
}
