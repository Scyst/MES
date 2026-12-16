import * as XLSX from 'xlsx';

/**
 * Export 2-sheet Excel workbook (Detail: 11 rows per sheet + Summary: 1 row per sheet)
 * with trilingual TH / ZH / EN column headers.
 */
export function exportIqsDetailExcel({ lineCode = 'ASSEMBLY', sheets = [], defectCodes = [] }) {
  if (!sheets.length) return false;

  const sortedCodes = [...defectCodes].sort(
    (a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || a.defect_code.localeCompare(b.defect_code)
  );

  const detailHeaders = [
    'Date / 日期 / วันที่',
    'Line / 产线 / ไลน์',
    'Shift / 班次 / กะ',
    'Sheet / 张号 / ใบที่',
    'Model # / 型号',
    'PO No. / PO号码 / เลขที่ PO',
    'Inspectors / 检验员 / ผู้ตรวจสอบ',
    'No / 序号',
    'Time / 时间 / ช่วงเวลา',
    'Qty Output / 检验数量 / ยอดตรวจ',
    'Defect Total / 缺陷合计 / รวม NG',
    '% Defect / 缺陷率',
    ...sortedCodes.map((c) => `${c.defect_code} ${c.name_th} / ${c.name_zh} / ${c.name_en}`),
    'Other Defects / 其他缺陷 / อื่นๆ',
    'Nut Location (03/04) / 螺丝位置 / ตำแหน่งน็อต',
  ];

  const detailRows = [detailHeaders];
  const summaryRows = [
    [
      'Date / 日期 / วันที่',
      'Line / 产线 / ไลน์',
      'Doc No. / 文件编号',
      'Shift / 班次 / กะ',
      'Sheet / 张号 / ใบที่',
      'Model # / 型号',
      'PO No. / PO号码 / เลขที่ PO',
      'Inspectors / 检验员 / ผู้ตรวจสอบ',
      'Total Inspected / 检验总数',
      'Total Defects / 缺陷总数',
      '% Defect / 缺陷率',
    ],
  ];

  // Export chronological order (oldest -> newest) for clean Excel reporting
  const ordered = [...sheets].sort(
    (a, b) =>
      a.prod_date.localeCompare(b.prod_date) ||
      a.shift.localeCompare(b.shift) ||
      Number(a.sheet_no) - Number(b.sheet_no)
  );

  ordered.forEach((sheet) => {
    const totalQty = Number(sheet.total_inspected || 0);
    const totalDef = Number(sheet.total_defects || 0);
    const pctStr = totalQty > 0 ? Number(((totalDef / totalQty) * 100).toFixed(2)) : '';

    summaryRows.push([
      sheet.prod_date,
      sheet.line_code || lineCode,
      sheet.doc_no || '',
      sheet.shift,
      Number(sheet.sheet_no),
      sheet.model_no || '',
      sheet.po_no || '',
      sheet.inspectors || '',
      totalQty,
      totalDef,
      pctStr === '' ? '' : `${pctStr}%`,
    ]);

    const otherMap = {};
    (sheet.other_notes || []).forEach((o) => {
      if (o?.code) otherMap[o.code] = o.name || o.code;
    });
    const knownSet = new Set(sortedCodes.map((c) => c.defect_code));

    (sheet.slots || []).forEach((slot, idx) => {
      const qty = Number(slot.qty_inspected || 0);
      const defs = slot.defects || {};
      const slotDefTotal = Number(slot.defect_total || 0);
      const slotPct = qty > 0 ? `${((slotDefTotal / qty) * 100).toFixed(1)}%` : '';

      const codeCounts = sortedCodes.map((c) => {
        const val = Number(defs[c.defect_code] || 0);
        return val > 0 ? val : '';
      });

      const otherText = Object.entries(defs)
        .filter(([code, cnt]) => !knownSet.has(code) && Number(cnt) > 0)
        .map(([code, cnt]) => `${otherMap[code] || code}: ${cnt}`)
        .join(' | ');

      const locParts = [
        slot.loc_03 ? `03: ${slot.loc_03}` : '',
        slot.loc_04 ? `04: ${slot.loc_04}` : '',
      ].filter(Boolean);

      detailRows.push([
        sheet.prod_date,
        sheet.line_code || lineCode,
        sheet.shift,
        Number(sheet.sheet_no),
        sheet.model_no || '',
        sheet.po_no || '',
        sheet.inspectors || '',
        idx + 1,
        slot.slot_label,
        qty,
        slotDefTotal,
        slotPct,
        ...codeCounts,
        otherText,
        locParts.join(' | '),
      ]);
    });
  });

  const wb = XLSX.utils.book_new();
  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);

  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `IQS_${lineCode}_Detail_${today}.xlsx`);
  return true;
}
