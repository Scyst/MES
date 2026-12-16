export const SLOTS_DAY = [
  '08.00-09.00', '09.01-10.00', '10.16-11.00', '11.01-12.00',
  '13.00-14.00', '14.01-15.00', '15.16-16.00', '16.01-17.00',
  '17.30-18.30', '18.31-19.30', '19.31-20.00',
];

export const START_DAY_MINS = [480, 541, 616, 661, 780, 841, 916, 961, 1050, 1111, 1171];

export const SLOTS_NIGHT = [
  '20.00-21.00', '21.01-22.00', '22.16-23.00', '23.01-00.00',
  '01.00-02.00', '02.01-03.00', '03.16-04.00', '04.01-05.00',
  '05.30-06.30', '06.31-07.30', '07.31-08.00',
];

export const START_NIGHT_MINS = [1200, 1261, 1336, 1381, 1500, 1561, 1636, 1681, 1770, 1831, 1891];

export const LINE_META = {
  ASSEMBLY: {
    code: 'ASSEMBLY',
    docNo: 'IQS-OTI-ASM-001',
    label: { th: 'ไลน์ Assembly (ประกอบ)', zh: '装配线 Assembly', en: 'Assembly Line' },
  },
  PAINT: {
    code: 'PAINT',
    docNo: 'IQS-OTI-PNT-001',
    label: { th: 'ไลน์ Paint (พ่นสี)', zh: '喷涂线 Paint', en: 'Paint Line' },
  },
};

export function toLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysStr(dateStr, offsetDays) {
  const dt = new Date(`${dateStr}T00:00:00`);
  dt.setDate(dt.getDate() + offsetDays);
  return toLocalDateStr(dt);
}

export function getCurrentShiftInfo() {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const today = toLocalDateStr(now);

  if (mins >= 480 && mins < 1200) {
    let idx = 0;
    START_DAY_MINS.forEach((s, i) => {
      if (mins >= s) idx = i;
    });
    return { date: today, shift: 'DAY', slotIndex: idx };
  }

  const adjusted = mins < 480 ? mins + 1440 : mins;
  let nIdx = 0;
  START_NIGHT_MINS.forEach((s, i) => {
    if (adjusted >= s) nIdx = i;
  });
  return {
    date: mins < 480 ? addDaysStr(today, -1) : today,
    shift: 'NIGHT',
    slotIndex: nIdx,
  };
}

export function createBlankSlots(shift = 'DAY') {
  const labels = shift === 'NIGHT' ? SLOTS_NIGHT : SLOTS_DAY;
  return labels.map((label, idx) => ({
    slot_index: idx,
    slot_label: label,
    qty_inspected: 0,
    defect_total: 0,
    defects: {},
    loc_03: '',
    loc_04: '',
  }));
}

export const DEFECT_CATEGORIES = [
  { key: 'all', label: { th: 'ทั้งหมด', zh: '全部', en: 'All' } },
  { key: 'used', label: { th: 'ในใบนี้', zh: '本单', en: 'In Sheet' } },
  { key: 'fastener', label: { th: 'Rivet & น็อต', zh: '铆钉与螺丝', en: 'Rivets & Screws' } },
  { key: 'paint', label: { th: 'สี & ผิวงาน', zh: '漆面与外观', en: 'Paint & Surface' } },
  { key: 'mechanism', label: { th: 'ลิ้นชัก & BBS', zh: '抽屉与滑轨', en: 'Drawers & BBS' } },
  { key: 'structure', label: { th: 'เชื่อม & บอดี้', zh: '焊接与箱体', en: 'Weld & Body' } },
  { key: 'accessory', label: { th: 'อุปกรณ์ & อื่นๆ', zh: '配件及其他', en: 'Parts & Other' } },
];

const CATEGORY_MAP = {
  fastener: new Set(['01', '02', '03', '04', '30', '35', '36', '37', '38', '41', '54']),
  paint: new Set(['20', '25', '26', '27', '28', '31', '32', '33', '39', '43', '50', '51', '52']),
  mechanism: new Set(['06', '07', '08', '09', '10', '11', '18', '19', '29', '42', '46', '49', '53', '55']),
  structure: new Set(['12', '13', '14', '15', '17', '21', '22', '23', '48']),
};

export function getDefectCategory(code) {
  const c = String(code || '').trim();
  if (CATEGORY_MAP.fastener.has(c)) return 'fastener';
  if (CATEGORY_MAP.paint.has(c)) return 'paint';
  if (CATEGORY_MAP.mechanism.has(c)) return 'mechanism';
  if (CATEGORY_MAP.structure.has(c)) return 'structure';
  return 'accessory';
}

export function getDefectName(codeObj, lang = 'th') {
  if (!codeObj) return '';
  if (lang === 'zh') return codeObj.name_zh || codeObj.name_en || codeObj.name_th || '';
  if (lang === 'en') return codeObj.name_en || codeObj.name_th || codeObj.name_zh || '';
  return codeObj.name_th || codeObj.name_en || codeObj.name_zh || '';
}

export const IQS_TEXT = {
  th: {
    pageTitle: 'IQS 100% Inspection',
    pageSubtitle: 'ใบตรวจสอบคุณภาพ 100% หน้าไลน์ผลิต',
    docNo: 'เลขที่เอกสาร',
    tabEntry: 'ลงข้อมูล',
    tabStats: 'สถิติและย้อนหลัง',
    tabMaster: 'ตั้งค่ารหัส Defect',
    prodDate: 'วันที่ผลิต',
    shift: 'กะทำงาน',
    shiftDay: 'กะกลางวัน 08:00–20:00',
    shiftNight: 'กะกลางคืน 20:00–08:00',
    shiftDayShort: 'กลางวัน',
    shiftNightShort: 'กลางคืน',
    sheetNo: 'ใบที่',
    modelNo: 'Model #',
    modelPlaceholder: 'พิมพ์หรือเลือก Model...',
    poNo: 'เลขที่ PO (PO No.)',
    poNoPlaceholder: 'ระบุเลขที่ PO...',
    inspectors: 'ผู้ตรวจสอบ',
    warnPct: 'เตือนเกิน (%)',
    totalInspected: 'ยอดตรวจรวม',
    totalDefects: 'จำนวน Defect รวม',
    defectPct: '% Defect รวม',
    sheetCount: 'จำนวนใบตรวจ',
    slotSectionTitle: 'ลงข้อมูลรายชั่วโมง',
    slotSectionHint: 'เลือกช่วงเวลา ใส่ยอดตรวจ แล้วแตะรหัส Defect ที่พบ',
    qtyLabel: 'ยอดตรวจช่วงนี้',
    minusMode: 'โหมดลบ (-1)',
    nextSlot: 'ชั่วโมงถัดไป',
    saveNow: 'บันทึก',
    statusSaved: 'บันทึกแล้ว',
    statusSaving: 'กำลังบันทึก...',
    statusDirty: 'ยังไม่บันทึก',
    statusError: 'บันทึกไม่สำเร็จ',
    searchDefectPh: 'ค้นหารหัส หรือชื่อ Defect (ไทย / จีน / อังกฤษ)...',
    clearSearch: 'ล้างค้นหา',
    loc03Ph: 'ตำแหน่งน็อตไม่ครบ (03)',
    loc04Ph: 'ตำแหน่งน็อตหลวม (04)',
    otherTitle: 'Defect อื่นๆ นอกรายการ',
    otherPh: 'พิมพ์ชื่อ Defect เพิ่มเติม...',
    addOther: 'เพิ่มรายการ',
    otherEmpty: 'ยังไม่มี Defect อื่นๆ ในใบนี้ (เพิ่มชื่อแล้วกดแตะเพื่อนับยอดได้ทันที)',
    hintPlus: 'แตะปุ่ม 1 ครั้ง = เพิ่ม Defect 1 ชิ้น',
    hintMinus: 'โหมดลบเปิดอยู่: แตะปุ่มเพื่อลด Defect ทีละ 1 ชิ้น',
    paperTitle: 'ตารางใบตรวจสอบรายชั่วโมง',
    printSheet: 'พิมพ์ PDF ใบนี้',
    printDay: 'พิมพ์ PDF ทุกใบของวันที่',
    exportExcel: 'Export Excel (Detail)',
    thNo: 'No',
    thTime: 'ช่วงเวลา',
    thQty: 'ยอดตรวจ',
    thDefects: 'รหัส Defect / จำนวน',
    thDefTotal: 'รวม NG',
    totalRow: 'รวมทั้งหมด',
    topDefectsTitle: 'Defect ที่พบบ่อยในใบนี้',
    noDefectsYet: 'ยังไม่มี Defect ที่บันทึกในใบนี้',
    resetSheet: 'ล้างข้อมูลใบนี้',
    resetConfirm: 'กดอีกครั้งเพื่อยืนยันล้างข้อมูล',
    dateFrom: 'ตั้งแต่วันที่',
    dateTo: 'ถึงวันที่',
    all: 'ทั้งหมด',
    d7: '7 วัน',
    d30: '30 วัน',
    chartDaily: '% Defect รายวัน',
    chartPareto: 'Defect ที่พบบ่อย 10 อันดับ',
    chartSlot: '% Defect แยกตามช่วงเวลาในกะ',
    historyTitle: 'ประวัติใบตรวจย้อนหลัง',
    noData: 'ไม่พบข้อมูลในช่วงที่เลือก',
    masterTitle: 'จัดการรหัส Defect มาตรฐาน 3 ภาษา',
    masterAdd: 'เพิ่มรหัสใหม่',
    masterCode: 'รหัส',
    masterTh: 'ภาษาไทย',
    masterZh: 'ภาษาจีนกลาง',
    masterEn: 'ภาษาอังกฤษ',
    masterStatus: 'สถานะ',
    masterActive: 'ใช้งาน',
    masterInactive: 'ปิดใช้งาน',
    masterEdit: 'แก้ไข',
    masterSave: 'บันทึกรหัส',
    masterCancel: 'ยกเลิก',
    printedAt: 'พิมพ์เมื่อ',
    defectDetailPrint: 'รายละเอียด Defect ในใบนี้',
    locationNote: 'ตำแหน่ง 03/04',
    editHeader: 'แก้ไขหัวใบ',
    collapseHeader: 'พับเก็บ',
    slotActiveDefects: 'Defect ที่พบในชั่วโมงนี้',
    noSlotDefects: 'ยังไม่มี Defect ในชั่วโมงนี้ — แตะรหัสฝั่งซ้ายเพื่อนับยอด',
    hourlyTimeline: 'สรุป 11 ช่วงเวลา (แตะเพื่อสลับชั่วโมง)',
    allSlotsBtn: 'ดู 11 ช่วงเวลา & พิมพ์',
    actionsMore: 'พิมพ์ / ส่งออก / ล้างข้อมูล',
    noMatchingDefects: 'ไม่พบรหัส Defect ที่ตรงกับคำค้นหา',
    selectModelHint: 'ยังไม่ระบุ Model',
    otherQuickHint: 'แตะเพื่อเพิ่ม · กด − เพื่อลด',
    paperPreview: 'ดูหน้ากระดาษ',
    editSheet: 'แก้ไข',
    close: 'ปิด',
    loadingPaper: 'กำลังโหลดใบตรวจสอบ...',
    filterToggle: 'ตัวกรอง',
    fitScreen: 'พอดีจอ',
  },
  zh: {
    pageTitle: 'IQS 100% 全检系统',
    pageSubtitle: '产线100%过程质量检验单',
    docNo: '文件编号',
    tabEntry: '数据录入',
    tabStats: '统计与历史',
    tabMaster: '缺陷代码设置',
    prodDate: '生产日期',
    shift: '班次',
    shiftDay: '白班 08:00–20:00',
    shiftNight: '夜班 20:00–08:00',
    shiftDayShort: '白班',
    shiftNightShort: '夜班',
    sheetNo: '张号',
    modelNo: 'Model # 型号',
    modelPlaceholder: '输入或选择型号...',
    poNo: 'PO 号码',
    poNoPlaceholder: '输入 PO 号码...',
    inspectors: '检验员',
    warnPct: '警戒线 (%)',
    totalInspected: '检验总数',
    totalDefects: '缺陷总数',
    defectPct: '总缺陷率',
    sheetCount: '检验单数量',
    slotSectionTitle: '按时段录入',
    slotSectionHint: '选择时段，填写检验数量后点击发现的缺陷代码',
    qtyLabel: '本时段检验数',
    minusMode: '减少模式 (-1)',
    nextSlot: '下一时段',
    saveNow: '保存',
    statusSaved: '已保存',
    statusSaving: '保存中...',
    statusDirty: '未保存',
    statusError: '保存失败',
    searchDefectPh: '搜索代码或缺陷名称 (泰文 / 中文 / 英文)...',
    clearSearch: '清除',
    loc03Ph: '螺丝缺失位置 (03)',
    loc04Ph: '螺丝松动位置 (04)',
    otherTitle: '其他缺陷项',
    otherPh: '输入其他缺陷名称...',
    addOther: '添加',
    otherEmpty: '暂无其他缺陷（可随时添加名称并点击计数）',
    hintPlus: '点击一次按钮 = 增加1件缺陷',
    hintMinus: '减少模式已开启：点击按钮减少1件缺陷',
    paperTitle: '小时检验明细表',
    printSheet: '打印 / PDF 本张',
    printDay: '打印当日全部检验单',
    exportExcel: '导出 Excel (Detail)',
    thNo: '序号',
    thTime: '时间',
    thQty: '检验数',
    thDefects: '缺陷代码 / 数量',
    thDefTotal: '缺陷数',
    totalRow: '合计',
    topDefectsTitle: '本单主要缺陷',
    noDefectsYet: '本检验单尚无缺陷记录',
    resetSheet: '清除本张数据',
    resetConfirm: '再次点击确认清除',
    dateFrom: '起始日期',
    dateTo: '截止日期',
    all: '全部',
    d7: '7天',
    d30: '30天',
    chartDaily: '每日缺陷率 (%)',
    chartPareto: '常见缺陷前10名',
    chartSlot: '各时段缺陷率 (%)',
    historyTitle: '历史检验单',
    noData: '所选范围内无数据',
    masterTitle: '三语缺陷代码主数据管理',
    masterAdd: '新增代码',
    masterCode: '代码',
    masterTh: '泰文名称',
    masterZh: '中文名称',
    masterEn: '英文名称',
    masterStatus: '状态',
    masterActive: '启用',
    masterInactive: '停用',
    masterEdit: '编辑',
    masterSave: '保存代码',
    masterCancel: '取消',
    printedAt: '打印时间',
    defectDetailPrint: '本单缺陷明细',
    locationNote: '位置 03/04',
    editHeader: '编辑表头',
    collapseHeader: '收起',
    slotActiveDefects: '本时段缺陷汇总',
    noSlotDefects: '本时段暂无缺陷记录 — 点击左侧代码即可计数',
    hourlyTimeline: '11时段汇总 (点击切换时段)',
    allSlotsBtn: '11时段与打印',
    actionsMore: '打印 / 导出 / 清除',
    noMatchingDefects: '未找到匹配的缺陷代码',
    selectModelHint: '未指定型号',
    otherQuickHint: '点击计数 · 点 − 减1',
    paperPreview: '纸质表单预览',
    editSheet: '编辑',
    close: '关闭',
    loadingPaper: '正在加载检验单...',
    filterToggle: '筛选',
    fitScreen: '适应屏幕',
  },
  en: {
    pageTitle: 'IQS 100% Inspection',
    pageSubtitle: 'In-Process 100% Quality Inspection Sheet',
    docNo: 'Doc No.',
    tabEntry: 'Entry',
    tabStats: 'Analytics & History',
    tabMaster: 'Defect Master',
    prodDate: 'Prod. Date',
    shift: 'Shift',
    shiftDay: 'Day Shift 08:00–20:00',
    shiftNight: 'Night Shift 20:00–08:00',
    shiftDayShort: 'Day',
    shiftNightShort: 'Night',
    sheetNo: 'Sheet #',
    modelNo: 'Model #',
    modelPlaceholder: 'Type or select model...',
    poNo: 'PO No.',
    poNoPlaceholder: 'Enter PO No...',
    inspectors: 'Inspectors',
    warnPct: 'Alert Limit (%)',
    totalInspected: 'Total Inspected',
    totalDefects: 'Total Defects',
    defectPct: 'Defect Rate',
    sheetCount: 'Sheets',
    slotSectionTitle: 'Hourly Slot Entry',
    slotSectionHint: 'Pick time slot, set inspected qty, and tap defect codes',
    qtyLabel: 'Slot Output Qty',
    minusMode: 'Subtract (-1)',
    nextSlot: 'Next Slot',
    saveNow: 'Save',
    statusSaved: 'Saved',
    statusSaving: 'Saving...',
    statusDirty: 'Unsaved',
    statusError: 'Save Error',
    searchDefectPh: 'Search defect code or name (TH / ZH / EN)...',
    clearSearch: 'Clear',
    loc03Ph: 'Missing screw location (03)',
    loc04Ph: 'Loose screw location (04)',
    otherTitle: 'Other Custom Defects',
    otherPh: 'Type custom defect name...',
    addOther: 'Add Item',
    otherEmpty: 'No custom defects added yet (add a name below to start counting)',
    hintPlus: 'Tap once = +1 defect count',
    hintMinus: 'Subtract mode active: tap to decrement by 1',
    paperTitle: 'Hourly Inspection Table',
    printSheet: 'Print / PDF Sheet',
    printDay: 'Print All Sheets (Date)',
    exportExcel: 'Export Excel (Detail)',
    thNo: 'No',
    thTime: 'Time',
    thQty: 'Qty Output',
    thDefects: 'Defect Code / Qty',
    thDefTotal: 'NG',
    totalRow: 'Total',
    topDefectsTitle: 'Top Defects in Sheet',
    noDefectsYet: 'No defects recorded on this sheet yet',
    resetSheet: 'Reset Sheet',
    resetConfirm: 'Click again to confirm reset',
    dateFrom: 'From',
    dateTo: 'To',
    all: 'All',
    d7: '7 Days',
    d30: '30 Days',
    chartDaily: 'Daily Defect Rate (%)',
    chartPareto: 'Top 10 Defects (Pareto)',
    chartSlot: 'Hourly Slot Defect Rate (%)',
    historyTitle: 'Inspection History',
    noData: 'No records found in selected range',
    masterTitle: 'Trilingual Defect Code Master',
    masterAdd: 'Add Code',
    masterCode: 'Code',
    masterTh: 'Thai Name',
    masterZh: 'Chinese Name',
    masterEn: 'English Name',
    masterStatus: 'Status',
    masterActive: 'Active',
    masterInactive: 'Inactive',
    masterEdit: 'Edit',
    masterSave: 'Save Code',
    masterCancel: 'Cancel',
    printedAt: 'Printed at',
    defectDetailPrint: 'Defect Breakdown',
    locationNote: 'Loc 03/04',
    editHeader: 'Edit Sheet',
    collapseHeader: 'Done',
    slotActiveDefects: 'Defects in Active Slot',
    noSlotDefects: 'No defects in this slot yet — tap any code to count',
    hourlyTimeline: '11-Slot Summary (Tap to switch)',
    allSlotsBtn: 'Slots & Export',
    actionsMore: 'Print / Export / Reset',
    noMatchingDefects: 'No matching defect codes found',
    selectModelHint: 'No Model Selected',
    otherQuickHint: 'Tap to add · Tap − to subtract',
    paperPreview: 'Paper View',
    editSheet: 'Edit',
    close: 'Close',
    loadingPaper: 'Loading sheet...',
    filterToggle: 'Filters',
    fitScreen: 'Fit',
  },
};
