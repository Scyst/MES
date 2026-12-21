import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { QRCodeSVG } from 'qrcode.react';
import {
  Plus, Edit3, QrCode, Printer, Download, RotateCcw, Save, Eye,
  ChevronLeft, ChevronRight, ChevronUp, ChevronDown, SlidersHorizontal, Check, X, Maximize2,
  FileText, Copy, Clock, AlertCircle, ExternalLink
} from 'lucide-react';
import { useAuth } from '../../../shared/contexts/AuthContext';
import { iqsProcessApi, resolveIqsDrawingUrl, resolveDocCenterUrl } from '../../../shared/services/iqsProcessApi';
import { toLocalDateStr, addDaysStr, getCurrentShiftInfo } from '../utils/iqsI18n';
import IqsProcessTemplateModal from './IqsProcessTemplateModal';
import PdfCanvasViewer from './PdfCanvasViewer';
import IqsProcessPaperSheet from './IqsProcessPaperSheet';

const PROC_SLOTS_DAY = [
  'START 1', 'START 2', '08.00', '09.00', '10.00', '11.00',
  '13.00', '14.00', '15.00', '16.00', '17.00', '18.00', '19.00'
];
const PROC_SLOTS_NIGHT = [
  'START 1', 'START 2', '20.00', '21.00', '22.00', '23.00',
  '01.00', '02.00', '03.00', '04.00', '05.00', '06.00', '07.00'
];
const PROC_SLOTS_LOT_11 = [
  'HEAD 1', 'HEAD 2', 'HEAD 3',
  'CTR 1', 'CTR 2', 'CTR 3',
  'LAST 1', 'LAST 2', 'LAST 3',
  'QC First', 'QC Last'
];
const PROC_SLOTS_PAINT_DAY = [
  'First', '08.00', '09.00', '10.00', '11.00',
  '13.00', '14.00', '15.00', '16.00', '17.00', '18.00', '19.00'
];
const PROC_SLOTS_PAINT_NIGHT = [
  'First', '20.00', '21.00', '22.00', '23.00',
  '01.00', '02.00', '03.00', '04.00', '05.00', '06.00', '07.00'
];
const PROC_START_DAY = [480, 480, 480, 540, 600, 660, 780, 840, 900, 960, 1020, 1080, 1140];
const PROC_START_NIGHT = [1200, 1200, 1200, 1260, 1320, 1380, 1500, 1560, 1620, 1680, 1740, 1800, 1860];
const PROC_START_PAINT_DAY = [480, 480, 540, 600, 660, 780, 840, 900, 960, 1020, 1080, 1140];
const PROC_START_PAINT_NIGHT = [1200, 1200, 1260, 1320, 1380, 1500, 1560, 1620, 1680, 1740, 1800, 1860];

const DEFAULT_EXTRA_HEADER = { code_color: '', gloss: '', cross_cut: '', lab_de: '', lot_no: '', remark: '' };

const PROC_I18N = {
  th: {
    allModels: 'ทั้งหมด',
    editHeader: 'แก้ไขหัวใบ',
    collapse: 'พับเก็บ',
    save: 'บันทึก',
    day: 'กลางวัน',
    night: 'กลางคืน',
    checked: 'ตรวจ',
    lotTitle: 'ลงข้อมูลตามช่วงล็อตผลิต (HEAD / CENTER / LAST / QC)',
    hourlyTitle: 'ลงข้อมูลแต่ละช่วงเวลา',
    goCurrentSlot: 'ไปช่วงเวลาปัจจุบัน',
    show: 'แสดง',
    hide: 'ซ่อน',
    fullscreen: 'ขยายเต็มจอ',
    openPdf: 'เปิด PDF',
    sourceFile: 'ไฟล์ต้นฉบับ',
    notChecked: 'ยังไม่ได้ตรวจ',
    passAll: 'ผ่านทั้งกลุ่ม',
    copyPrev: 'ใช้ค่าเดิมจากช่วงก่อนหน้า',
    pass: 'ผ่าน',
    fail: 'ไม่ผ่าน',
    measuredVal: 'ค่าที่วัด',
    enterResult: 'ระบุผล',
    inspector: 'ผู้ตรวจช่วงนี้:',
    ctqAlert: '★ พบจุด CTQ หลุดสเปก (Min–Max) — กรุณาหยุดไลน์ผลิตและแจ้งหัวหน้างานทันที',
    dateFrom: 'ตั้งแต่วันที่',
    dateTo: 'ถึงวันที่',
    d7: '7 วัน',
    d30: '30 วัน',
    all: 'ทั้งหมด',
    loading: 'กำลังโหลด...',
    fetch: 'ดึงข้อมูล',
    addEntry: 'ลงข้อมูลใบตรวจ',
    sheetCount: 'จำนวนใบตรวจ',
    okSheets: 'ใบที่ผ่าน (OK)',
    ngSheets: 'ใบที่พบ NG',
    totalCheckedSlots: 'ช่วงเวลาที่ตรวจรวม',
    historyPrefix: 'ประวัติใบตรวจสอบ',
    tapToEdit: 'แตะแถวเพื่อเปิดแก้ไข',
    loadingHistory: 'กำลังโหลดข้อมูลประวัติ...',
    noHistory: 'ไม่พบประวัติในช่วงที่เลือก',
    colDate: 'วันที่',
    colShiftPage: 'กะ / หน้า',
    colModelPart: 'Model / Part',
    colMachine: 'เครื่องจักร',
    colInspector: 'ผู้ตรวจ',
    colChecked: 'ตรวจแล้ว',
    colResult: 'ผล',
    colorLabel: 'สี',
    paperPreview: 'ดูหน้ากระดาษ',
    printPdf: 'พิมพ์ / PDF',
    includeDrawing: 'แสดงรูป Drawing',
  },
  zh: {
    allModels: '全部',
    editHeader: '编辑表头',
    collapse: '收起',
    save: '保存',
    day: '白班',
    night: '夜班',
    checked: '已检',
    lotTitle: '按批次区间录入 (HEAD / CENTER / LAST / QC)',
    hourlyTitle: '按时间段录入',
    goCurrentSlot: '当前时段',
    show: '显示',
    hide: '隐藏',
    fullscreen: '全屏查看',
    openPdf: '打开 PDF',
    sourceFile: '原始文件',
    notChecked: '未检验',
    passAll: '全组通过',
    copyPrev: '沿用上一时段数值',
    pass: '通过',
    fail: '不合格',
    measuredVal: '实测值',
    enterResult: '输入结果',
    inspector: '本时段检验员:',
    ctqAlert: '★ 发现 CTQ 关键点超差 (Min–Max) — 请立即停线并通知主管',
    dateFrom: '开始日期',
    dateTo: '结束日期',
    d7: '7 天',
    d30: '30 天',
    all: '全部',
    loading: '加载中...',
    fetch: '查询',
    addEntry: '新建检验单',
    sheetCount: '检验单总数',
    okSheets: '合格单 (OK)',
    ngSheets: '异常单 (NG)',
    totalCheckedSlots: '累计已检时段',
    historyPrefix: '检验记录历史',
    tapToEdit: '点击行可打开编辑',
    loadingHistory: '正在加载历史记录...',
    noHistory: '所选时段暂无记录',
    colDate: '日期',
    colShiftPage: '班次 / 页',
    colModelPart: '型号 / 零件',
    colMachine: '机台',
    colInspector: '检验员',
    colChecked: '已检',
    colResult: '判定',
    colorLabel: '颜色',
    paperPreview: '纸张预览',
    printPdf: '打印 / PDF',
    includeDrawing: '包含图纸',
  },
  en: {
    allModels: 'All',
    editHeader: 'Edit Sheet',
    collapse: 'Done',
    save: 'Save',
    day: 'Day',
    night: 'Night',
    checked: 'Checked',
    lotTitle: 'Lot Sampling Entry (HEAD / CENTER / LAST / QC)',
    hourlyTitle: 'Hourly Inspection Entry',
    goCurrentSlot: 'Current Slot',
    show: 'Show',
    hide: 'Hide',
    fullscreen: 'Fullscreen',
    openPdf: 'Open PDF',
    sourceFile: 'Source File',
    notChecked: 'Pending',
    passAll: 'Pass All',
    copyPrev: 'Copy Previous Slot',
    pass: 'OK',
    fail: 'NG',
    measuredVal: 'Value',
    enterResult: 'Enter value',
    inspector: 'Inspector:',
    ctqAlert: '★ CTQ Out-of-Spec (Min–Max) — Stop production line and notify supervisor immediately',
    dateFrom: 'From',
    dateTo: 'To',
    d7: '7D',
    d30: '30D',
    all: 'All',
    loading: 'Loading...',
    fetch: 'Refresh',
    addEntry: 'New Sheet',
    sheetCount: 'Total Sheets',
    okSheets: 'OK Sheets',
    ngSheets: 'NG Sheets',
    totalCheckedSlots: 'Checked Slots',
    historyPrefix: 'Inspection History',
    tapToEdit: 'Tap a row to edit',
    loadingHistory: 'Loading inspection history...',
    noHistory: 'No records found in selected range',
    colDate: 'Date',
    colShiftPage: 'Shift / Page',
    colModelPart: 'Model / Part',
    colMachine: 'Machine',
    colInspector: 'Inspector',
    colChecked: 'Checked',
    colResult: 'Result',
    colorLabel: 'Color',
    paperPreview: 'Paper Preview',
    printPdf: 'Print / PDF',
    includeDrawing: 'Include Drawing',
  }
};

function defaultModeForProcess(processCode) {
  if (processCode === 'BENDING' || processCode === 'PRESS') return 'LOT_11';
  if (processCode === 'PAINT') return 'PAINT_12';
  return 'HOURLY_13';
}

function getSamplingLabels(mode, shift) {
  if (mode === 'LOT_11') return PROC_SLOTS_LOT_11;
  if (mode === 'PAINT_12') return shift === 'NIGHT' ? PROC_SLOTS_PAINT_NIGHT : PROC_SLOTS_PAINT_DAY;
  return shift === 'NIGHT' ? PROC_SLOTS_NIGHT : PROC_SLOTS_DAY;
}

function createEmptySlots(shift, mode = 'HOURLY_13') {
  const labels = getSamplingLabels(mode, shift);
  return labels.map((label, idx) => ({
    slot_index: idx,
    slot_label: label,
    values: {},
    slot_result: 'EMPTY',
    inspector_name: '',
    first_saved_at: null
  }));
}

function getCurrentProcSlotIndex(shift, mode = 'HOURLY_13') {
  if (mode === 'LOT_11') return 0;
  const now = new Date();
  let mins = now.getHours() * 60 + now.getMinutes();
  const isPaint = mode === 'PAINT_12';
  const startArr = shift === 'NIGHT'
    ? (isPaint ? PROC_START_PAINT_NIGHT : PROC_START_NIGHT)
    : (isPaint ? PROC_START_PAINT_DAY : PROC_START_DAY);
  const firstHourIdx = isPaint ? 1 : 2;
  if (shift === 'NIGHT' && mins < 480) mins += 1440;
  for (let i = startArr.length - 1; i >= firstHourIdx; i--) {
    if (mins >= startArr[i]) return i;
  }
  return 0;
}

function getSlotTopTag(mode, idx, shift) {
  if (mode === 'LOT_11') {
    if (idx < 3) return 'HEAD';
    if (idx < 6) return 'CENTER';
    if (idx < 9) return 'LAST';
    return 'QC';
  }
  if (mode === 'PAINT_12') {
    return idx === 0 ? 'FIRST' : (shift === 'NIGHT' ? 'ดึก' : 'เช้า');
  }
  return idx < 2 ? 'START' : (shift === 'NIGHT' ? 'ดึก' : 'เช้า');
}

function isPassFailType(inputType) {
  return inputType === 'PASS_FAIL' || inputType === 'OK_NG';
}

function evaluateSpecDetail(spec, rawVal) {
  const v = rawVal == null ? '' : String(rawVal).trim();
  if (!v) return { status: 'EMPTY', reason: '' };
  if (isPassFailType(spec.input_type)) {
    if (v === 'OK') return { status: 'OK', reason: '' };
    if (v === 'NG') return { status: 'NG', reason: 'ไม่ผ่านเกณฑ์' };
    return { status: 'EMPTY', reason: '' };
  }
  if (spec.input_type === 'NUMBER') {
    const num = Number(v);
    if (!Number.isFinite(num)) return { status: 'NG', reason: 'ค่าไม่ถูกต้อง' };
    const hasMin = spec.min_val !== null && spec.min_val !== undefined && spec.min_val !== '';
    const hasMax = spec.max_val !== null && spec.max_val !== undefined && spec.max_val !== '';
    if (hasMin && num < Number(spec.min_val)) return { status: 'NG', reason: 'ต่ำกว่าเกณฑ์' };
    if (hasMax && num > Number(spec.max_val)) return { status: 'NG', reason: 'เกินเกณฑ์' };
    return { status: 'OK', reason: '' };
  }
  if (v.toUpperCase() === 'NG') return { status: 'NG', reason: 'NG' };
  return { status: 'OK', reason: '' };
}

function evaluateSlotStatus(specItems, values) {
  let hasAny = false;
  let hasNg = false;
  for (const sp of specItems) {
    const { status } = evaluateSpecDetail(sp, values?.[sp.spec_id]);
    if (status !== 'EMPTY') hasAny = true;
    if (status === 'NG') hasNg = true;
  }
  if (!hasAny) return 'EMPTY';
  return hasNg ? 'NG' : 'OK';
}

function getSlotStatusDotClass(status) {
  if (status === 'OK') return 'bg-emerald-500';
  if (status === 'NG') return 'bg-rose-500';
  return 'bg-slate-300 dark:bg-slate-600';
}

export default function IqsProcessWorkspace({
  processCode = 'SPOT',
  initialTemplateId = null,
  activeTab = 'entry',
  onTabChange,
  onStatusChange,
  lang = 'th'
}) {
  const tr = PROC_I18N[lang] || PROC_I18N.th;
  const { user } = useAuth();
  const defaultUser = user?.fullname || user?.username || '';
  const initialNow = useMemo(() => getCurrentShiftInfo(), []);

  const [prodDate, setProdDate] = useState(initialNow.date);
  const [shift, setShift] = useState(initialNow.shift === 'N' ? 'NIGHT' : 'DAY');
  const [pageNo, setPageNo] = useState(1);

  const [templates, setTemplates] = useState([]);
  const [fgModels, setFgModels] = useState([]);
  const [machines, setMachines] = useState([]);
  const [drawings, setDrawings] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [defaultDocNo, setDefaultDocNo] = useState('');
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);

  const [selectedTemplateId, setSelectedTemplateId] = useState(initialTemplateId ? Number(initialTemplateId) : null);
  const [modelFilter, setModelFilter] = useState('ALL');
  const [templateDetail, setTemplateDetail] = useState(null);

  const [headerExpanded, setHeaderExpanded] = useState(false);
  const [workOrderNo, setWorkOrderNo] = useState('');
  const [poNo, setPoNo] = useState('');
  const [qtyTotal, setQtyTotal] = useState('');
  const [qtyOk, setQtyOk] = useState('');
  const [qtyNg, setQtyNg] = useState('');
  const [machineId, setMachineId] = useState('');
  const [machineName, setMachineName] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [qcName, setQcName] = useState(defaultUser);
  const [qcApprovedBy, setQcApprovedBy] = useState('');
  const [supApprovedBy, setSupApprovedBy] = useState('');
  const [extraHeader, setExtraHeader] = useState(DEFAULT_EXTRA_HEADER);

  const initMode = defaultModeForProcess(processCode);
  const [slots, setSlots] = useState(() => createEmptySlots(initialNow.shift === 'N' ? 'NIGHT' : 'DAY', initMode));
  const [activeSlotIdx, setActiveSlotIdx] = useState(() =>
    getCurrentProcSlotIndex(initialNow.shift === 'N' ? 'NIGHT' : 'DAY', initMode)
  );
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [syncStatus, setSyncStatus] = useState('saved');
  const [resetArmed, setResetArmed] = useState(false);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [qrTargetTemplate, setQrTargetTemplate] = useState(null);
  const [drawingZoomOpen, setDrawingZoomOpen] = useState(false);
  const [drawingCollapsed, setDrawingCollapsed] = useState(false);

  const [statsFrom, setStatsFrom] = useState(() => addDaysStr(toLocalDateStr(new Date()), -29));
  const [statsTo, setStatsTo] = useState(() => toLocalDateStr(new Date()));
  const [statsPreset, setStatsPreset] = useState('30');
  const [statsSummary, setStatsSummary] = useState({ sheet_count: 0, ok_sheets: 0, ng_sheets: 0, checked_slots: 0 });
  const [statsHistory, setStatsHistory] = useState([]);
  const [loadingStats, setLoadingStats] = useState(false);

  const [paperPreviewOpen, setPaperPreviewOpen] = useState(false);
  const [printShowDrawing, setPrintShowDrawing] = useState(true);
  const [paperZoom, setPaperZoom] = useState('fit');

  useEffect(() => {
    if (!paperPreviewOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setPaperPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paperPreviewOpen]);

  const saveTimerRef = useRef(null);
  const isHydratingRef = useRef(false);

  const loadBootstrap = useCallback(async (targetTemplateId = null) => {
    setLoadingBootstrap(true);
    try {
      const res = await iqsProcessApi.bootstrap({
        process: processCode,
        date: prodDate,
        shift,
        pageNo
      });
      if (res.success && res.data) {
        const list = res.data.templates || [];
        setTemplates(list);
        setFgModels(res.data.fg_models || []);
        setMachines(res.data.machines || []);
        setDrawings(res.data.drawings || []);
        setCanManage(Boolean(res.data.can_manage_templates));
        setDefaultDocNo(res.data.default_doc_no || '');

        setSelectedTemplateId((prev) => {
          const wanted = targetTemplateId || prev || (initialTemplateId ? Number(initialTemplateId) : null);
          if (wanted && list.some((t) => Number(t.template_id) === Number(wanted))) {
            return Number(wanted);
          }
          return list.length > 0 ? Number(list[0].template_id) : null;
        });
      }
    } catch (err) {
      console.error('IQS process bootstrap failed:', err);
    } finally {
      setLoadingBootstrap(false);
    }
  }, [processCode, prodDate, shift, pageNo, initialTemplateId]);

  useEffect(() => {
    setTemplateDetail(null);
    setModelFilter('ALL');
    loadBootstrap(initialTemplateId ? Number(initialTemplateId) : null);
  }, [processCode, prodDate, shift, pageNo, initialTemplateId, loadBootstrap]);

  const loadTemplateAndSheet = useCallback(async () => {
    const fallbackMode = defaultModeForProcess(processCode);
    if (!selectedTemplateId) {
      setTemplateDetail(null);
      setSlots(createEmptySlots(shift, fallbackMode));
      setExtraHeader(DEFAULT_EXTRA_HEADER);
      return;
    }
    setLoadingSheet(true);
    isHydratingRef.current = true;
    try {
      const [tplRes, sheetRes] = await Promise.all([
        iqsProcessApi.getTemplate(selectedTemplateId),
        iqsProcessApi.getSheet({ templateId: selectedTemplateId, date: prodDate, shift, pageNo })
      ]);

      const tpl = tplRes.success ? tplRes.data?.template : null;
      setTemplateDetail(tpl);
      const effectiveMode = tpl?.sampling_mode || fallbackMode;

      const s = sheetRes.success ? sheetRes.data?.sheet : null;
      if (s) {
        setWorkOrderNo(s.work_order_no || '');
        setPoNo(s.po_no || '');
        setQtyTotal(s.qty_total ?? '');
        setQtyOk(s.qty_ok ?? '');
        setQtyNg(s.qty_ng ?? '');
        setMachineId(s.machine_id ? String(s.machine_id) : (tpl?.default_machine_id ? String(tpl.default_machine_id) : ''));
        setMachineName(s.machine_name || '');
        setOperatorName(s.operator_name || '');
        setQcName(s.qc_name || defaultUser);
        setQcApprovedBy(s.qc_approved_by || '');
        setSupApprovedBy(s.sup_approved_by || '');
        setExtraHeader({ ...DEFAULT_EXTRA_HEADER, ...(s.extra_header || {}) });

        const blank = createEmptySlots(shift, effectiveMode);
        const byIdx = {};
        (s.slots || []).forEach((sl) => { byIdx[Number(sl.slot_index)] = sl; });
        setSlots(blank.map((b, idx) => {
          const found = byIdx[idx];
          if (!found) return b;
          return {
            ...b,
            values: found.values && typeof found.values === 'object' ? found.values : {},
            slot_result: found.slot_result || 'EMPTY',
            inspector_name: found.inspector_name || '',
            first_saved_at: found.first_saved_at || null
          };
        }));
      } else {
        setWorkOrderNo('');
        setPoNo('');
        setQtyTotal('');
        setQtyOk('');
        setQtyNg('');
        const defMcId = tpl?.default_machine_id ? String(tpl.default_machine_id) : '';
        const defMc = machines.find((m) => String(m.machine_id) === defMcId);
        setMachineId(defMcId);
        setMachineName(defMc ? `${defMc.machine_code || ''} ${defMc.machine_name || ''}`.trim() : '');
        setOperatorName('');
        setQcName(defaultUser);
        setQcApprovedBy('');
        setSupApprovedBy('');
        setExtraHeader(DEFAULT_EXTRA_HEADER);
        setSlots(createEmptySlots(shift, effectiveMode));
      }
      setActiveSlotIdx((prev) => {
        const maxIdx = getSamplingLabels(effectiveMode, shift).length - 1;
        return prev > maxIdx ? 0 : prev;
      });
      setSyncStatus('saved');
    } catch (err) {
      console.error('Load IQS process sheet failed:', err);
      setSyncStatus('error');
    } finally {
      setTimeout(() => { isHydratingRef.current = false; }, 100);
      setLoadingSheet(false);
    }
  }, [selectedTemplateId, prodDate, shift, pageNo, defaultUser, machines, processCode]);

  useEffect(() => {
    loadTemplateAndSheet();
  }, [loadTemplateAndSheet]);

  useEffect(() => {
    onStatusChange?.({
      docNo: templateDetail?.doc_no || defaultDocNo,
      saveStatus: syncStatus,
      loading: loadingSheet || loadingBootstrap
    });
  }, [onStatusChange, templateDetail, defaultDocNo, syncStatus, loadingSheet, loadingBootstrap]);

  const executeSave = useCallback(async (overrideSlots = null, overrideExtra = null) => {
    if (!selectedTemplateId) return;
    setSyncStatus('saving');
    try {
      const targetSlots = overrideSlots || slots;
      const targetExtra = overrideExtra || extraHeader;
      const res = await iqsProcessApi.saveSheet({
        template_id: selectedTemplateId,
        date: prodDate,
        shift,
        page_no: pageNo,
        work_order_no: workOrderNo,
        po_no: poNo,
        qty_total: qtyTotal === '' ? null : Number(qtyTotal),
        qty_ok: qtyOk === '' ? null : Number(qtyOk),
        qty_ng: qtyNg === '' ? null : Number(qtyNg),
        machine_id: machineId === '' ? null : Number(machineId),
        machine_name: machineName,
        operator_name: operatorName,
        qc_name: qcName,
        qc_approved_by: qcApprovedBy,
        sup_approved_by: supApprovedBy,
        extra_header: targetExtra,
        slots: targetSlots.map((sl) => ({
          slot_index: sl.slot_index,
          values: sl.values,
          inspector_name: sl.inspector_name
        }))
      });
      if (res.success && res.data?.sheet) {
        setSyncStatus('saved');
        const savedSheet = res.data.sheet;
        setTemplates((prev) =>
          prev.map((t) =>
            Number(t.template_id) === Number(selectedTemplateId)
              ? { ...t, status_today: savedSheet.overall_result || 'EMPTY', checked_slots_today: savedSheet.checked_slots || 0 }
              : t
          )
        );
      } else {
        setSyncStatus('error');
      }
    } catch (err) {
      console.error('Save sheet failed:', err);
      setSyncStatus('error');
    }
  }, [
    selectedTemplateId, prodDate, shift, pageNo, workOrderNo, poNo, qtyTotal, qtyOk, qtyNg,
    machineId, machineName, operatorName, qcName, qcApprovedBy, supApprovedBy, extraHeader, slots
  ]);

  const scheduleSave = useCallback((nextSlots = null, nextExtra = null) => {
    if (isHydratingRef.current || !selectedTemplateId) return;
    setSyncStatus('dirty');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      executeSave(nextSlots, nextExtra);
    }, 900);
  }, [executeSave, selectedTemplateId]);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  const specItems = useMemo(() => templateDetail?.spec_items || [], [templateDetail]);

  const groupedSpecs = useMemo(() => {
    const groups = [];
    const map = new Map();
    for (const sp of specItems) {
      const g = sp.group_name || 'GENERAL';
      if (!map.has(g)) {
        const entry = { name: g, items: [] };
        map.set(g, entry);
        groups.push(entry);
      }
      map.get(g).items.push(sp);
    }
    return groups;
  }, [specItems]);

  const slotEvaluations = useMemo(
    () => slots.map((sl) => evaluateSlotStatus(specItems, sl.values)),
    [slots, specItems]
  );

  const kpi = useMemo(() => {
    let checked = 0;
    let ok = 0;
    let ng = 0;
    slotEvaluations.forEach((st) => {
      if (st !== 'EMPTY') checked += 1;
      if (st === 'OK') ok += 1;
      if (st === 'NG') ng += 1;
    });
    const result = checked === 0 ? 'EMPTY' : (ng > 0 ? 'NG' : 'OK');
    return { checked, ok, ng, result };
  }, [slotEvaluations]);

  const selectedTemplateSummary = useMemo(
    () => templates.find((t) => Number(t.template_id) === Number(selectedTemplateId)) || null,
    [templates, selectedTemplateId]
  );

  const distinctModels = useMemo(() => {
    const set = new Set();
    templates.forEach((t) => {
      if (t.model_no) set.add(t.model_no);
    });
    return Array.from(set);
  }, [templates]);

  const visibleTemplates = useMemo(() => {
    if (modelFilter === 'ALL') return templates;
    return templates.filter((t) => t.model_no === modelFilter);
  }, [templates, modelFilter]);

  const activeSamplingMode = templateDetail?.sampling_mode ||
    selectedTemplateSummary?.sampling_mode ||
    defaultModeForProcess(processCode);
  const slotCount = slots.length || getSamplingLabels(activeSamplingMode, shift).length;
  const isPaintSheet = processCode === 'PAINT' || activeSamplingMode === 'PAINT_12';

  const drawingSrc = useMemo(() => {
    if (!templateDetail) return '';
    if (templateDetail.drawing_image_path) return resolveIqsDrawingUrl(templateDetail.drawing_image_path);
    if (templateDetail.document_id) return resolveDocCenterUrl(templateDetail.document_id);
    return '';
  }, [templateDetail]);

  const isDocPdf = useMemo(() => {
    if (!templateDetail) return false;
    return templateDetail.document_file_type === 'application/pdf' || /\.pdf$/i.test(templateDetail.document_file_name || '');
  }, [templateDetail]);

  const isPdfDrawing = useMemo(() => {
    if (!templateDetail || templateDetail.drawing_image_path) return false;
    return isDocPdf;
  }, [templateDetail, isDocPdf]);

  const isImageDrawing = useMemo(() => {
    if (!templateDetail) return false;
    if (templateDetail.drawing_image_path) return true;
    return /^image\//i.test(templateDetail.document_file_type || '') ||
      /\.(png|jpe?g|webp|gif)$/i.test(templateDetail.document_file_name || '');
  }, [templateDetail]);

  const openEditTemplateModal = async (tplId) => {
    if (!tplId) return;
    if (templateDetail && Number(templateDetail.template_id) === Number(tplId)) {
      setEditingTemplate(templateDetail);
      setTemplateModalOpen(true);
      return;
    }
    try {
      const res = await iqsProcessApi.getTemplate(tplId);
      if (res.success && res.data?.template) {
        setEditingTemplate(res.data.template);
        setTemplateModalOpen(true);
      }
    } catch (err) {
      console.error('Load template for edit failed:', err);
    }
  };

  const updateSlotValue = (slotIdx, specId, val) => {
    setSlots((prev) => {
      const next = prev.map((sl, idx) => {
        if (idx !== slotIdx) return sl;
        const nextValues = { ...sl.values, [specId]: val };
        if (val === '' || val === null || val === undefined) delete nextValues[specId];
        return {
          ...sl,
          values: nextValues,
          inspector_name: sl.inspector_name || qcName || operatorName || defaultUser
        };
      });
      scheduleSave(next);
      return next;
    });
  };

  const passAllInGroup = (groupItems) => {
    setSlots((prev) => {
      const next = prev.map((sl, idx) => {
        if (idx !== activeSlotIdx) return sl;
        const nextValues = { ...sl.values };
        groupItems.forEach((sp) => {
          if (isPassFailType(sp.input_type)) nextValues[sp.spec_id] = 'OK';
        });
        return {
          ...sl,
          values: nextValues,
          inspector_name: sl.inspector_name || qcName || operatorName || defaultUser
        };
      });
      scheduleSave(next);
      return next;
    });
  };

  const copyPrevSlotNumbers = (groupItems) => {
    if (activeSlotIdx <= 0) return;
    const prevSlot = slots[activeSlotIdx - 1];
    if (!prevSlot) return;
    setSlots((prev) => {
      const next = prev.map((sl, idx) => {
        if (idx !== activeSlotIdx) return sl;
        const nextValues = { ...sl.values };
        groupItems.forEach((sp) => {
          if (sp.input_type === 'NUMBER' || sp.input_type === 'TEXT') {
            const pv = prevSlot.values?.[sp.spec_id];
            if (pv !== undefined && pv !== '') nextValues[sp.spec_id] = pv;
          }
        });
        return {
          ...sl,
          values: nextValues,
          inspector_name: sl.inspector_name || qcName || operatorName || defaultUser
        };
      });
      scheduleSave(next);
      return next;
    });
  };

  const handleResetSheet = async () => {
    if (!resetArmed) {
      setResetArmed(true);
      setTimeout(() => setResetArmed(false), 3500);
      return;
    }
    if (!selectedTemplateId) return;
    setResetArmed(false);
    try {
      await iqsProcessApi.resetSheet({ templateId: selectedTemplateId, date: prodDate, shift, pageNo });
      setSlots(createEmptySlots(shift, activeSamplingMode));
      setWorkOrderNo('');
      setPoNo('');
      setQtyTotal('');
      setQtyOk('');
      setQtyNg('');
      setExtraHeader(DEFAULT_EXTRA_HEADER);
      setSyncStatus('saved');
      loadBootstrap(selectedTemplateId);
    } catch (err) {
      console.error('Reset sheet failed:', err);
    }
  };

  const handleExportExcel = () => {
    if (!templateDetail) return;
    const slotLabels = getSamplingLabels(activeSamplingMode, shift);
    const rows = [
      ['INPROCESS QUALITY SHEET', processCode, templateDetail.doc_no || defaultDocNo],
      ['Model #', templateDetail.model_no, 'Part Name', templateDetail.part_name, 'Part No.', templateDetail.part_nos || templateDetail.part_code],
      ['Drawing No.', templateDetail.dwg_no || '-', 'Date', prodDate, 'Shift', shift === 'NIGHT' ? 'กลางคืน' : 'กลางวัน', 'Page', pageNo],
      ['Work Order', workOrderNo || '-', 'PO No.', poNo || '-', 'Machine', machineName || '-', 'Operator', operatorName || '-', 'QC', qcName || '-'],
      ...(isPaintSheet ? [['Code Color', extraHeader.code_color || '-', 'Gloss (85±5)', extraHeader.gloss || '-', 'Cross Cut (5B)', extraHeader.cross_cut || '-', 'Lab (ΔE)', extraHeader.lab_de || '-', 'Lot No.', extraHeader.lot_no || '-']] : []),
      [],
      ['หัวข้อ / Group', 'No.', 'Spec', 'Limit', 'Tool', ...slotLabels]
    ];

    groupedSpecs.forEach((grp) => {
      grp.items.forEach((sp) => {
        const vals = slots.map((sl) => sl.values?.[sp.spec_id] ?? '');
        rows.push([grp.name, sp.item_no, sp.spec_label, sp.limit_text || '', sp.tool_name || '', ...vals]);
      });
    });

    rows.push(['SUMMARY', '', 'ผลตัดสินช่วงเวลา', '', '', ...slotEvaluations.map((s) => (s === 'EMPTY' ? '' : s))]);
    rows.push(['SUMMARY', '', 'ผู้ตรวจเช็ค', '', '', ...slots.map((sl) => sl.inspector_name || '')]);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'IQS_Process');
    XLSX.writeFile(wb, `IQS_${processCode}_${templateDetail.part_code}_${prodDate}_${shift}_P${pageNo}.xlsx`);
  };

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const res = await iqsProcessApi.getStats({
        process: processCode,
        from: statsFrom,
        to: statsTo
      });
      if (res.success && res.data) {
        setStatsSummary(res.data.summary || { sheet_count: 0, ok_sheets: 0, ng_sheets: 0, checked_slots: 0 });
        setStatsHistory(res.data.history || []);
      }
    } catch (err) {
      console.error('Load process stats failed:', err);
    } finally {
      setLoadingStats(false);
    }
  }, [processCode, statsFrom, statsTo]);

  const applyStatsPreset = (days) => {
    setStatsPreset(days);
    if (days === 'all') {
      setStatsFrom('');
      setStatsTo('');
      return;
    }
    const today = toLocalDateStr(new Date());
    setStatsTo(today);
    setStatsFrom(addDaysStr(today, -(Number(days) - 1)));
  };

  useEffect(() => {
    if (activeTab === 'stats') loadStats();
  }, [activeTab, loadStats]);

  const qrUrl = qrTargetTemplate
    ? `${window.location.origin}${window.location.pathname}#/iqs?process=${processCode}&template_id=${qrTargetTemplate.template_id}`
    : '';

  const activeSlot = slots[activeSlotIdx] || createEmptySlots(shift, activeSamplingMode)[0];
  const activeSlotResult = slotEvaluations[activeSlotIdx] || 'EMPTY';
  const ctqNgItems = specItems.filter(
    (sp) => sp.is_ctq && evaluateSpecDetail(sp, activeSlot.values?.[sp.spec_id]).status === 'NG'
  );
  const slotGridColsClass = slotCount === 11
    ? 'lg:grid-cols-[repeat(11,minmax(0,1fr))]'
    : slotCount === 12
    ? 'lg:grid-cols-[repeat(12,minmax(0,1fr))]'
    : 'lg:grid-cols-[repeat(13,minmax(0,1fr))]';

  return (
    <div className="space-y-3">
      <style>{`
        #iqsProcessPrintRoot { display: none; }
        @media print {
          @page { size: A4 landscape; margin: 7mm; }
          html, body {
            background: #fff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body > *:not(#iqsProcessPrintRoot) { display: none !important; }
          #iqsProcessPrintRoot {
            display: block !important;
            width: 100% !important;
            font-family: sans-serif;
            color: #000;
            background: #fff;
          }
        }
      `}</style>

      {activeTab === 'entry' && (
        <>
          {!loadingBootstrap && templates.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 p-8 text-center space-y-2.5">
              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                ยังไม่มีใบตรวจสอบสำหรับไลน์ {processCode}
              </div>
              <p className="text-xs text-slate-500">
                สร้างเทมเพลตเพื่อผูก Model, Part และ Drawing จาก System Settings
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={() => { setEditingTemplate(null); setTemplateModalOpen(true); }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                >
                  <Plus size={14} /> สร้าง Template แรก
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Unified 2-Row Deterministic Context Toolbar (Row 1: Controls | Row 2: Metadata & Progress) */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                {/* Row 1: Model + Part Selector | Primary Actions (Single row from 540px+; balanced full-width actions on <540px) */}
                <div className="px-3 py-2 flex flex-col min-[540px]:flex-row min-[540px]:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${getSlotStatusDotClass(selectedTemplateSummary?.status_today)}`} />
                    {distinctModels.length > 1 && (
                      <select
                        value={modelFilter}
                        onChange={(e) => {
                          const nextModel = e.target.value;
                          setModelFilter(nextModel);
                          const pool = nextModel === 'ALL' ? templates : templates.filter((t) => t.model_no === nextModel);
                          if (pool.length > 0 && !pool.some((t) => Number(t.template_id) === Number(selectedTemplateId))) {
                            setSelectedTemplateId(Number(pool[0].template_id));
                          }
                        }}
                        aria-label="Filter Model"
                        className="h-9 shrink-0 max-w-[134px] sm:max-w-[165px] px-2 sm:px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono font-bold text-slate-900 dark:text-white"
                      >
                        <option value="ALL">{tr.allModels} ({templates.length})</option>
                        {distinctModels.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    )}
                    <select
                      value={selectedTemplateId || ''}
                      onChange={(e) => setSelectedTemplateId(Number(e.target.value))}
                      aria-label="Part Template"
                      className="h-9 flex-1 min-w-0 lg:max-w-[460px] px-2 sm:px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate"
                    >
                      {visibleTemplates.map((tpl) => {
                        const cnt = tpl.slot_count || slotCount;
                        const partRef = String(tpl.part_nos || tpl.part_code || tpl.dwg_no || '').trim();
                        const namePart = modelFilter === 'ALL'
                          ? `${tpl.model_no} · ${tpl.part_name}`
                          : tpl.part_name;
                        const optionLabel = partRef
                          ? `${partRef} · ${namePart} (${tpl.checked_slots_today || 0}/${cnt})`
                          : `${namePart} (${tpl.checked_slots_today || 0}/${cnt})`;
                        return (
                          <option key={tpl.template_id} value={tpl.template_id}>
                            {optionLabel}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {templateDetail && (
                      <button
                        type="button"
                        onClick={() => setQrTargetTemplate(templateDetail)}
                        className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1 shrink-0"
                        title="QR Code ประจำชิ้นงาน"
                      >
                        <QrCode size={14} /> <span className="hidden lg:inline">QR</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setHeaderExpanded((v) => !v)}
                      className="h-9 flex-1 min-[540px]:flex-none px-2.5 sm:px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      {headerExpanded ? <Check size={13} /> : <SlidersHorizontal size={13} />}
                      <span>{headerExpanded ? tr.collapse : tr.editHeader}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => executeSave()}
                      disabled={syncStatus === 'saving'}
                      className="h-9 flex-1 min-[540px]:flex-none px-2.5 sm:px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <Save size={13} /> <span>{tr.save}</span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Structured Metadata (Left) | Inspection Progress Summary (Right) */}
                <div className="px-3 py-1.5 bg-slate-50/75 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-[11px] sm:text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{prodDate}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium whitespace-nowrap">
                        {shift === 'NIGHT' ? tr.night : tr.day} · #{pageNo}
                      </span>
                    </span>
                    {templateDetail?.dwg_no && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        DWG: {templateDetail.dwg_no}
                      </span>
                    )}
                    {(() => {
                      const partLabel = String(templateDetail?.part_nos || templateDetail?.part_code || '').trim();
                      const dwgLabel = String(templateDetail?.dwg_no || '').trim();
                      const isRedundant = Boolean(dwgLabel && partLabel && dwgLabel.toUpperCase().includes(partLabel.toUpperCase()));
                      if (!partLabel || isRedundant) return null;
                      return (
                        <span className="hidden md:inline-block font-mono text-[11px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 truncate max-w-[220px]">
                          PART: {partLabel}
                        </span>
                      );
                    })()}
                    {poNo && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 whitespace-nowrap">
                        PO: {poNo}
                      </span>
                    )}
                    {isPaintSheet && extraHeader.code_color && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {tr.colorLabel}: {extraHeader.code_color}
                      </span>
                    )}
                    {isPaintSheet && extraHeader.gloss && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        Gloss: {extraHeader.gloss}
                      </span>
                    )}
                  </div>

                  <div className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums text-[11px]">
                    <span className="px-1.5 sm:px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold">
                      {tr.checked} {kpi.checked}/{slotCount}
                    </span>
                    <span className="px-1.5 sm:px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold">
                      OK {kpi.ok}
                    </span>
                    <span className="px-1.5 sm:px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold">
                      NG {kpi.ng}
                    </span>
                    {kpi.result !== 'EMPTY' && (
                      <span className={`px-1.5 sm:px-2 py-0.5 rounded font-bold text-white ${
                        kpi.result === 'OK' ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}>
                        {kpi.result}
                      </span>
                    )}
                  </div>
                </div>

                {headerExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-100 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">วันที่ผลิต</label>
                      <input
                        type="date"
                        value={prodDate}
                        onChange={(e) => setProdDate(e.target.value || initialNow.date)}
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">กะทำงาน</label>
                      <select
                        value={shift}
                        onChange={(e) => setShift(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="DAY">กะกลางวัน 08:00–20:00</option>
                        <option value="NIGHT">กะกลางคืน 20:00–08:00</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">ใบที่</label>
                      <select
                        value={pageNo}
                        onChange={(e) => setPageNo(Number(e.target.value))}
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                      >
                        {[1, 2, 3, 4, 5].map((p) => <option key={p} value={p}>#{p}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Work Order No.</label>
                      <input
                        type="text"
                        value={workOrderNo}
                        onChange={(e) => { setWorkOrderNo(e.target.value); scheduleSave(); }}
                        placeholder="เลขที่ใบสั่งผลิต"
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">เลขที่ PO (PO No.)</label>
                      <input
                        type="text"
                        maxLength={100}
                        value={poNo}
                        onChange={(e) => { setPoNo(e.target.value); scheduleSave(); }}
                        placeholder="ระบุเลขที่ PO"
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">จำนวนรวม / OK / NG</label>
                      <div className="grid grid-cols-3 gap-1">
                        <input type="number" min="0" value={qtyTotal} onChange={(e) => { setQtyTotal(e.target.value); scheduleSave(); }} placeholder="รวม" className="h-10 px-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono" />
                        <input type="number" min="0" value={qtyOk} onChange={(e) => { setQtyOk(e.target.value); scheduleSave(); }} placeholder="OK" className="h-10 px-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono" />
                        <input type="number" min="0" value={qtyNg} onChange={(e) => { setQtyNg(e.target.value); scheduleSave(); }} placeholder="NG" className="h-10 px-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">เครื่องจักร</label>
                      <select
                        value={machineId}
                        onChange={(e) => {
                          const id = e.target.value;
                          const found = machines.find((m) => String(m.machine_id) === id);
                          setMachineId(id);
                          setMachineName(found ? `${found.machine_code || ''} ${found.machine_name || ''}`.trim() : '');
                          scheduleSave();
                        }}
                        className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="">-- เลือกเครื่องจักร --</option>
                        {machines.map((m) => (
                          <option key={m.machine_id} value={m.machine_id}>
                            {m.machine_code} — {m.machine_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">ผู้ปฏิบัติงาน</label>
                      <input type="text" value={operatorName} onChange={(e) => { setOperatorName(e.target.value); scheduleSave(); }} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">QC ผู้ตรวจ</label>
                      <input type="text" value={qcName} onChange={(e) => { setQcName(e.target.value); scheduleSave(); }} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">QC Approved</label>
                      <input type="text" value={qcApprovedBy} onChange={(e) => { setQcApprovedBy(e.target.value); scheduleSave(); }} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Supervisor Approved</label>
                      <input type="text" value={supApprovedBy} onChange={(e) => { setSupApprovedBy(e.target.value); scheduleSave(); }} className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs" />
                    </div>
                    {isPaintSheet && (
                      <div className="col-span-2 sm:col-span-3 lg:col-span-6 pt-2 border-t border-slate-100 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Code Color (First Piece)</label>
                          <input
                            type="text"
                            value={extraHeader.code_color}
                            onChange={(e) => {
                              const next = { ...extraHeader, code_color: e.target.value };
                              setExtraHeader(next);
                              scheduleSave(null, next);
                            }}
                            placeholder="รหัสสี"
                            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Gloss (85±5)</label>
                          <input
                            type="text"
                            value={extraHeader.gloss}
                            onChange={(e) => {
                              const next = { ...extraHeader, gloss: e.target.value };
                              setExtraHeader(next);
                              scheduleSave(null, next);
                            }}
                            placeholder="ค่าความเงา"
                            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Cross Cut (5B)</label>
                          <input
                            type="text"
                            value={extraHeader.cross_cut}
                            onChange={(e) => {
                              const next = { ...extraHeader, cross_cut: e.target.value };
                              setExtraHeader(next);
                              scheduleSave(null, next);
                            }}
                            placeholder="5B / 4B"
                            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Lab (ΔE ≤ 2 / ≤ 3)</label>
                          <input
                            type="text"
                            value={extraHeader.lab_de}
                            onChange={(e) => {
                              const next = { ...extraHeader, lab_de: e.target.value };
                              setExtraHeader(next);
                              scheduleSave(null, next);
                            }}
                            placeholder="ค่า ΔE"
                            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Lot No.</label>
                          <input
                            type="text"
                            value={extraHeader.lot_no}
                            onChange={(e) => {
                              const next = { ...extraHeader, lot_no: e.target.value };
                              setExtraHeader(next);
                              scheduleSave(null, next);
                            }}
                            placeholder="เลข Lot สี"
                            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {templateDetail && (
                <>
                  {/* 13-Slot Inspection Cockpit + Drawing + High-Density Checklist */}
                  <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-bold text-slate-900 dark:text-white">
                        {activeSamplingMode === 'LOT_11' ? tr.lotTitle : tr.hourlyTitle}
                      </h2>
                      {activeSamplingMode !== 'LOT_11' && (
                        <button
                          type="button"
                          onClick={() => setActiveSlotIdx(getCurrentProcSlotIndex(shift, activeSamplingMode))}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700"
                        >
                          <Clock size={13} /> {tr.goCurrentSlot}
                        </button>
                      )}
                    </div>

                    {/* Dynamic Slot Tabs (11 / 12 / 13) */}
                    <div className={`flex overflow-x-auto lg:grid ${slotGridColsClass} gap-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
                      {slots.map((sl, idx) => {
                        const isSel = idx === activeSlotIdx;
                        const st = slotEvaluations[idx];
                        return (
                          <button
                            key={sl.slot_label}
                            type="button"
                            onClick={() => setActiveSlotIdx(idx)}
                            className={`min-w-[68px] lg:min-w-0 px-2 py-1.5 rounded-lg border text-left transition-all ${
                              isSel
                                ? 'bg-slate-900 border-slate-900 text-white dark:bg-blue-600 dark:border-blue-600 shadow-sm'
                                : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className={`text-[9px] font-semibold leading-none ${isSel ? 'text-slate-300' : 'text-slate-400'}`}>
                                {getSlotTopTag(activeSamplingMode, idx, shift)}
                              </span>
                              <span className={`w-2 h-2 rounded-full shrink-0 ${getSlotStatusDotClass(st)}`} />
                            </div>
                            <div className="text-[11px] font-mono font-bold mt-1 truncate">{sl.slot_label}</div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Split Workspace: Full-Width Drawing on All Tablets (< xl:); Sticky 2-Column Split on Wide Desktop (xl: 1280px+) */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
                      {/* Left / Top: Drawing Panel */}
                      <div className="xl:col-span-5 min-w-0 xl:sticky xl:top-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 overflow-hidden">
                        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 bg-white dark:bg-slate-800">
                          <span className="text-xs font-bold font-mono text-slate-800 dark:text-slate-100 truncate">
                            Drawing: {templateDetail.dwg_no || templateDetail.document_file_name || '-'}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDrawingCollapsed((v) => !v)}
                              className="xl:hidden h-7 px-2 rounded-md border border-slate-300 dark:border-slate-600 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-700"
                            >
                              {drawingCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
                              <span>{drawingCollapsed ? tr.show : tr.hide}</span>
                            </button>
                            {(isPdfDrawing || isImageDrawing) && drawingSrc && (
                              <button
                                type="button"
                                onClick={() => setDrawingZoomOpen(true)}
                                className="h-7 px-2 rounded-md border border-slate-300 dark:border-slate-600 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-700"
                              >
                                <Maximize2 size={12} /> {tr.fullscreen}
                              </button>
                            )}
                            {templateDetail.document_id && (
                              <a
                                href={resolveDocCenterUrl(templateDetail.document_id)}
                                target="_blank"
                                rel="noreferrer"
                                className="h-7 px-2 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink size={12} /> {isDocPdf ? tr.openPdf : tr.sourceFile}
                              </a>
                            )}
                          </div>
                        </div>

                        <div className={`bg-white dark:bg-slate-950 ${drawingCollapsed ? 'hidden xl:block' : ''}`}>
                          {drawingSrc && isPdfDrawing ? (
                            <PdfCanvasViewer
                              src={drawingSrc}
                              className="h-[280px] sm:h-[360px] lg:h-[420px] xl:h-[480px]"
                              onClickZoom={() => setDrawingZoomOpen(true)}
                            />
                          ) : drawingSrc && isImageDrawing ? (
                            <img
                              src={drawingSrc}
                              alt={templateDetail.dwg_no || templateDetail.part_name}
                              onClick={() => setDrawingZoomOpen(true)}
                              className="w-full max-h-[280px] sm:max-h-[360px] lg:max-h-[440px] xl:max-h-[480px] object-contain cursor-zoom-in bg-white"
                            />
                          ) : drawingSrc ? (
                            <div className="py-10 px-4 text-center space-y-2">
                              <FileText size={28} className="mx-auto text-slate-400" />
                              <div className="text-xs text-slate-600 dark:text-slate-300">
                                ไฟล์แนบ: {templateDetail.document_file_name || templateDetail.dwg_no}
                              </div>
                              <a
                                href={drawingSrc}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                              >
                                <ExternalLink size={13} /> เปิดดูไฟล์เอกสาร
                              </a>
                            </div>
                          ) : (
                            <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-1">
                              <FileText size={24} className="mx-auto opacity-50" />
                              <div>ยังไม่มีภาพ Drawing</div>
                            </div>
                          )}
                        </div>

                        {templateDetail.drawing_note && !drawingCollapsed && (
                          <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {templateDetail.drawing_note}
                          </div>
                        )}
                      </div>

                      {/* Right / Bottom: High-Density Grouped Checklist */}
                      <div className="xl:col-span-7 min-w-0 space-y-2.5">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                              {getSlotTopTag(activeSamplingMode, activeSlotIdx, shift)} · {activeSlot.slot_label}
                            </span>
                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              activeSlotResult === 'OK'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : activeSlotResult === 'NG'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                            }`}>
                              {activeSlotResult === 'EMPTY' ? tr.notChecked : activeSlotResult}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {activeSlot.first_saved_at ? `${String(activeSlot.first_saved_at).slice(0, 19)}` : ''}
                          </div>
                        </div>

                        {ctqNgItems.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{tr.ctqAlert}</span>
                          </div>
                        )}

                        {groupedSpecs.map((grp) => {
                          const hasPassFail = grp.items.some((i) => isPassFailType(i.input_type));
                          const hasNumeric = grp.items.some((i) => i.input_type === 'NUMBER');
                          return (
                            <div key={grp.name} className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                  {grp.name}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {hasPassFail && (
                                    <button
                                      type="button"
                                      onClick={() => passAllInGroup(grp.items)}
                                      className="h-6 px-2 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1"
                                    >
                                      <Check size={11} /> {tr.passAll}
                                    </button>
                                  )}
                                  {hasNumeric && activeSlotIdx > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => copyPrevSlotNumbers(grp.items)}
                                      className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1"
                                    >
                                      <Copy size={11} /> {tr.copyPrev}
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-1">
                                {grp.items.map((sp) => {
                                  const currentVal = activeSlot.values?.[sp.spec_id] ?? '';
                                  const { status, reason } = evaluateSpecDetail(sp, currentVal);
                                  const isOutOfSpec = status === 'NG';

                                  return (
                                    <div
                                      key={sp.spec_id}
                                      className={`py-2 px-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                        isOutOfSpec
                                          ? 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-800'
                                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-6 h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[11px] font-mono font-bold shrink-0">
                                          {sp.item_no}
                                        </span>
                                        <div className="min-w-0">
                                          <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug flex items-center gap-1.5 flex-wrap">
                                            <span>{sp.spec_label}</span>
                                            {sp.is_ctq && (
                                              <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-bold">
                                                ★ CTQ
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                                            {sp.limit_text && <span>เกณฑ์: {sp.limit_text}</span>}
                                            {sp.tool_name && <span>· {sp.tool_name}</span>}
                                            {sp.input_type === 'NUMBER' && (sp.min_val !== null || sp.max_val !== null) && (
                                              <span className="font-mono text-slate-400">
                                                [{sp.min_val ?? '-∞'}..{sp.max_val ?? '+∞'}]
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {isPassFailType(sp.input_type) && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => updateSlotValue(activeSlotIdx, sp.spec_id, currentVal === 'OK' ? '' : 'OK')}
                                              className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                                                currentVal === 'OK'
                                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                                              }`}
                                            >
                                              <Check size={14} /> {tr.pass}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => updateSlotValue(activeSlotIdx, sp.spec_id, currentVal === 'NG' ? '' : 'NG')}
                                              className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                                                currentVal === 'NG'
                                                  ? 'bg-rose-600 border-rose-600 text-white'
                                                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                                              }`}
                                            >
                                              <X size={14} /> {tr.fail}
                                            </button>
                                          </>
                                        )}

                                        {sp.input_type === 'NUMBER' && (
                                          <div className="flex items-center gap-1.5">
                                            {isOutOfSpec && (
                                              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-0.5">
                                                <AlertCircle size={13} /> {reason}
                                              </span>
                                            )}
                                            <input
                                              type="number"
                                              step="any"
                                              inputMode="decimal"
                                              value={currentVal}
                                              onChange={(e) => updateSlotValue(activeSlotIdx, sp.spec_id, e.target.value)}
                                              placeholder={tr.measuredVal}
                                              className={`w-28 h-10 px-2.5 rounded-lg border font-mono tabular-nums text-sm text-center bg-white dark:bg-slate-800 ${
                                                isOutOfSpec
                                                  ? 'border-rose-500 text-rose-600 font-bold'
                                                  : status === 'OK'
                                                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold'
                                                  : 'border-slate-300 dark:border-slate-600'
                                              }`}
                                            />
                                          </div>
                                        )}

                                        {sp.input_type === 'TEXT' && (
                                          <input
                                            type="text"
                                            value={currentVal}
                                            onChange={(e) => updateSlotValue(activeSlotIdx, sp.spec_id, e.target.value)}
                                            placeholder={tr.enterResult}
                                            className="w-36 h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm"
                                          />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}

                        <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-500">{tr.inspector}</span>
                            <input
                              type="text"
                              value={activeSlot.inspector_name}
                              onChange={(e) => {
                                const name = e.target.value;
                                setSlots((prev) => {
                                  const next = prev.map((sl, idx) => idx === activeSlotIdx ? { ...sl, inspector_name: name } : sl);
                                  scheduleSave(next);
                                  return next;
                                });
                              }}
                              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 w-44 text-xs"
                            />
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={activeSlotIdx <= 0}
                              onClick={() => setActiveSlotIdx((i) => Math.max(0, i - 1))}
                              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1"
                            >
                              <ChevronLeft size={14} /> ช่วงก่อนหน้า
                            </button>
                            <button
                              type="button"
                              disabled={activeSlotIdx >= slots.length - 1}
                              onClick={() => setActiveSlotIdx((i) => Math.min(slots.length - 1, i + 1))}
                              className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
                            >
                              ช่วงถัดไป <ChevronRight size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 13-Column Paper Summary Table */}
                  <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตารางสรุปใบตรวจสอบ ({templateDetail.doc_no || defaultDocNo})</h2>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => { setPaperZoom('fit'); setPaperPreviewOpen(true); }}
                          className="h-9 px-3 rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Eye size={14} /> {tr.paperPreview}
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Printer size={14} /> {tr.printPdf}
                        </button>
                        <button
                          type="button"
                          onClick={handleExportExcel}
                          className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download size={14} /> Export Excel
                        </button>
                        <button
                          type="button"
                          onClick={handleResetSheet}
                          className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
                            resetArmed
                              ? 'bg-rose-600 border-rose-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          <RotateCcw size={14} /> {resetArmed ? 'กดอีกครั้งเพื่อยืนยันล้างใบนี้' : 'ล้างข้อมูลใบนี้'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[11px] min-w-[960px]">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                            <th className="p-2 text-left border-r border-slate-200 dark:border-slate-700 w-10">No.</th>
                            <th className="p-2 text-left border-r border-slate-200 dark:border-slate-700 min-w-[180px]">หัวข้อ / SPEC</th>
                            <th className="p-2 text-left border-r border-slate-200 dark:border-slate-700">LIMIT</th>
                            <th className="p-2 text-left border-r border-slate-200 dark:border-slate-700">TOOL</th>
                            {slots.map((sl, idx) => (
                              <th
                                key={sl.slot_label}
                                onClick={() => setActiveSlotIdx(idx)}
                                className={`p-1.5 text-center font-mono border-r border-slate-200 dark:border-slate-700 cursor-pointer ${
                                  idx === activeSlotIdx ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300' : ''
                                }`}
                              >
                                {sl.slot_label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {groupedSpecs.map((grp) => (
                            <React.Fragment key={grp.name}>
                              <tr className="bg-slate-100/80 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700">
                                <td colSpan={4 + slotCount} className="px-2 py-1 font-bold text-slate-700 dark:text-slate-200">{grp.name}</td>
                              </tr>
                              {grp.items.map((sp) => (
                                <tr key={sp.spec_id} className="border-b border-slate-200 dark:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-900/30">
                                  <td className="p-1.5 font-mono font-semibold border-r border-slate-200 dark:border-slate-700">{sp.item_no}</td>
                                  <td className="p-1.5 border-r border-slate-200 dark:border-slate-700">
                                    {sp.is_ctq && <span className="text-rose-600 font-bold mr-1">★</span>}
                                    {sp.spec_label}
                                  </td>
                                  <td className="p-1.5 text-slate-500 border-r border-slate-200 dark:border-slate-700">{sp.limit_text || '-'}</td>
                                  <td className="p-1.5 text-slate-500 border-r border-slate-200 dark:border-slate-700">{sp.tool_name || '-'}</td>
                                  {slots.map((sl, idx) => {
                                    const val = sl.values?.[sp.spec_id] ?? '';
                                    const { status } = evaluateSpecDetail(sp, val);
                                    return (
                                      <td
                                        key={sl.slot_label}
                                        onClick={() => setActiveSlotIdx(idx)}
                                        className={`p-1.5 text-center font-mono border-r border-slate-200 dark:border-slate-700 cursor-pointer ${
                                          status === 'NG'
                                            ? 'bg-rose-100 text-rose-700 font-bold dark:bg-rose-950/50 dark:text-rose-300'
                                            : status === 'OK'
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-slate-400'
                                        } ${idx === activeSlotIdx ? 'ring-1 ring-inset ring-blue-400' : ''}`}
                                      >
                                        {val || '–'}
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </React.Fragment>
                          ))}
                          <tr className="bg-slate-50 dark:bg-slate-900/60 font-bold border-b border-slate-200 dark:border-slate-700">
                            <td colSpan={4} className="p-2 border-r border-slate-200 dark:border-slate-700">ผลตัดสิน</td>
                            {slotEvaluations.map((st, idx) => (
                              <td key={idx} className={`p-1.5 text-center font-mono border-r border-slate-200 dark:border-slate-700 ${
                                st === 'NG' ? 'text-rose-600' : st === 'OK' ? 'text-emerald-600' : 'text-slate-400'
                              }`}>
                                {st === 'EMPTY' ? '–' : st}
                              </td>
                            ))}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}

      {activeTab === 'stats' && (
        <div className="space-y-3.5">
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-2 items-end">
              <div className="min-w-0">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">{tr.dateFrom}</label>
                <input
                  type="date"
                  value={statsFrom}
                  onChange={(e) => { setStatsFrom(e.target.value); setStatsPreset('custom'); }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">{tr.dateTo}</label>
                <input
                  type="date"
                  value={statsTo}
                  onChange={(e) => { setStatsTo(e.target.value); setStatsPreset('custom'); }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
                />
              </div>
              <div className="col-span-2 flex gap-1.5">
                {[
                  { id: '7', label: tr.d7 },
                  { id: '30', label: tr.d30 },
                  { id: 'all', label: tr.all }
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyStatsPreset(p.id)}
                    className={`flex-1 h-9 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                      statsPreset === p.id
                        ? 'bg-slate-900 border-slate-900 text-white dark:bg-blue-600 dark:border-blue-600'
                        : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="col-span-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={loadStats}
                  disabled={loadingStats}
                  className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center shrink-0 disabled:opacity-50"
                >
                  {loadingStats ? tr.loading : tr.fetch}
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange?.('entry')}
                  className="flex-1 h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Plus size={14} /> {tr.addEntry}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr.sheetCount}</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">{statsSummary.sheet_count || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr.okSheets}</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-emerald-600 mt-0.5">{statsSummary.ok_sheets || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr.ngSheets}</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-rose-600 mt-0.5">{statsSummary.ng_sheets || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr.totalCheckedSlots}</div>
              <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-white mt-0.5">{statsSummary.checked_slots || 0}</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
              {tr.historyPrefix} ({processCode}) — {tr.tapToEdit}
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-700">
              {loadingStats && statsHistory.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-400">{tr.loadingHistory}</div>
              ) : statsHistory.length === 0 ? (
                <div className="px-4 py-8 text-center text-slate-400 space-y-3">
                  <div className="text-xs sm:text-sm">{tr.noHistory}</div>
                  <div>
                    <button
                      type="button"
                      onClick={() => onTabChange?.('entry')}
                      className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus size={14} /> {tr.addEntry}
                    </button>
                  </div>
                </div>
              ) : statsHistory.map((h) => (
                <button
                  key={h.sheet_id}
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(Number(h.template_id));
                    setProdDate(String(h.prod_date).slice(0, 10));
                    setShift(h.shift || 'DAY');
                    setPageNo(Number(h.page_no) || 1);
                    onTabChange?.('entry');
                  }}
                  className="w-full text-left p-3.5 space-y-1.5 hover:bg-blue-50/60 dark:hover:bg-slate-700/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">{String(h.prod_date).slice(0, 10)}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-xs font-mono">
                        {h.shift === 'NIGHT' ? tr.night : tr.day} #{h.page_no}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                      h.overall_result === 'OK' ? 'bg-emerald-100 text-emerald-700' : h.overall_result === 'NG' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                    }`}>
                      {h.overall_result || 'EMPTY'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {h.model_no} · {h.part_name}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="min-w-0 truncate">
                      {h.po_no && <span className="font-mono text-blue-600 dark:text-blue-400 mr-1.5">PO {h.po_no}</span>}
                      <span>{h.machine_name || '-'}</span>
                      {(h.qc_name || h.operator_name) && <span> · {h.qc_name || h.operator_name}</span>}
                    </div>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 shrink-0">{h.checked_slots || 0}/{h.slot_count || slotCount}</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">{tr.colDate}</th>
                    <th className="px-4 py-2.5">{tr.colShiftPage}</th>
                    <th className="px-4 py-2.5">{tr.colModelPart}</th>
                    <th className="px-4 py-2.5">PO No.</th>
                    <th className="px-4 py-2.5">{tr.colMachine}</th>
                    <th className="px-4 py-2.5">{tr.colInspector}</th>
                    <th className="px-4 py-2.5 text-right">{tr.colChecked}</th>
                    <th className="px-4 py-2.5 text-center">{tr.colResult}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {loadingStats && statsHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">{tr.loadingHistory}</td>
                    </tr>
                  ) : statsHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400 space-y-3">
                        <div>{tr.noHistory}</div>
                        <div>
                          <button
                            type="button"
                            onClick={() => onTabChange?.('entry')}
                            className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                          >
                            <Plus size={15} /> {tr.addEntry}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : statsHistory.map((h) => (
                    <tr
                      key={h.sheet_id}
                      onClick={() => {
                        setSelectedTemplateId(Number(h.template_id));
                        setProdDate(String(h.prod_date).slice(0, 10));
                        setShift(h.shift || 'DAY');
                        setPageNo(Number(h.page_no) || 1);
                        onTabChange?.('entry');
                      }}
                      className="hover:bg-blue-50/70 dark:hover:bg-slate-700/60 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono">{String(h.prod_date).slice(0, 10)}</td>
                      <td className="px-4 py-2.5 font-mono">{h.shift === 'NIGHT' ? tr.night : tr.day} #{h.page_no}</td>
                      <td className="px-4 py-2.5"><span className="font-semibold">{h.model_no}</span> · {h.part_name}</td>
                      <td className="px-4 py-2.5 font-mono">{h.po_no || '-'}</td>
                      <td className="px-4 py-2.5">{h.machine_name || '-'}</td>
                      <td className="px-4 py-2.5">{h.qc_name || h.operator_name || '-'}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{h.checked_slots || 0}/{h.slot_count || slotCount}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          h.overall_result === 'OK' ? 'bg-emerald-100 text-emerald-700' : h.overall_result === 'NG' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {h.overall_result || 'EMPTY'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'master' && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                จัดการเทมเพลตใบตรวจสอบ ({processCode})
              </h2>
              <p className="text-xs text-slate-500">
                กำหนด Model, Part จาก BOM, รูป Drawing และเกณฑ์การตรวจวัดของแต่ละพาร์ท
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => { setEditingTemplate(null); setTemplateModalOpen(true); }}
                className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus size={14} /> เพิ่ม Template
              </button>
            )}
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-700">
            {templates.length === 0 ? (
              <div className="px-4 py-8 text-center text-slate-400">
                ยังไม่มีเทมเพลตในไลน์ {processCode}
              </div>
            ) : templates.map((tpl) => (
              <div key={tpl.template_id} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">{tpl.model_no}</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 dark:text-slate-200">
                    <span className={`w-2 h-2 rounded-full ${getSlotStatusDotClass(tpl.status_today)}`} />
                    {tpl.checked_slots_today || 0}/{tpl.slot_count || slotCount}
                  </span>
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{tpl.part_name}</div>
                  <div className="text-xs font-mono text-slate-500">{tpl.part_code}</div>
                  {(tpl.part_nos || tpl.dwg_no) && (
                    <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                      {tpl.part_nos ? `Part: ${tpl.part_nos}` : ''}{tpl.part_nos && tpl.dwg_no ? ' · ' : ''}{tpl.dwg_no ? `DWG: ${tpl.dwg_no}` : ''}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTemplateId(Number(tpl.template_id));
                      onTabChange?.('entry');
                    }}
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                  >
                    เปิดตรวจ
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrTargetTemplate(tpl)}
                    className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <QrCode size={13} /> QR
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEditTemplateModal(tpl.template_id)}
                      className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Edit3 size={13} /> แก้ไข
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (Unchanged) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                  <th className="px-4 py-2.5">Model #</th>
                  <th className="px-4 py-2.5">Part Code / ชื่อชิ้นส่วน</th>
                  <th className="px-4 py-2.5">Part No.</th>
                  <th className="px-4 py-2.5">DWG No.</th>
                  <th className="px-4 py-2.5 text-center">สถานะวันนี้</th>
                  <th className="px-4 py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {templates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      ยังไม่มีเทมเพลตในไลน์ {processCode}
                    </td>
                  </tr>
                ) : templates.map((tpl) => (
                  <tr key={tpl.template_id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white">{tpl.model_no}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{tpl.part_name}</div>
                      <div className="text-xs font-mono text-slate-500">{tpl.part_code}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{tpl.part_nos || '-'}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{tpl.dwg_no || '-'}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <span className={`w-2 h-2 rounded-full ${getSlotStatusDotClass(tpl.status_today)}`} />
                        {tpl.checked_slots_today || 0}/{tpl.slot_count || slotCount}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTemplateId(Number(tpl.template_id));
                            onTabChange?.('entry');
                          }}
                          className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
                        >
                          เปิดตรวจ
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrTargetTemplate(tpl)}
                          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium inline-flex items-center gap-1"
                        >
                          <QrCode size={13} /> QR
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditTemplateModal(tpl.template_id)}
                            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Edit3 size={13} /> แก้ไข
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Template Modal */}
      <IqsProcessTemplateModal
        open={templateModalOpen}
        processCode={processCode}
        initialTemplate={editingTemplate}
        fgModels={fgModels}
        machines={machines}
        drawings={drawings}
        onClose={() => setTemplateModalOpen(false)}
        onSaved={(saved) => {
          const savedId = typeof saved === 'object' && saved ? Number(saved.template_id) : Number(saved || 0);
          loadBootstrap(savedId || selectedTemplateId);
          if (savedId) setSelectedTemplateId(savedId);
        }}
      />

      {/* QR Sticker Modal */}
      {qrTargetTemplate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setQrTargetTemplate(null)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 max-w-sm w-full p-5 text-center space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900 dark:text-white">QR ประจำพาร์ท / เครื่อง</div>
              <button type="button" onClick={() => setQrTargetTemplate(null)} className="p-1 text-slate-400 hover:text-slate-600"><X size={18} /></button>
            </div>
            <div className="p-4 bg-white rounded-xl inline-block border border-slate-200">
              <QRCodeSVG value={qrUrl} size={200} />
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{qrTargetTemplate.part_name}</div>
              <div className="text-[11px] font-mono text-slate-500">{qrTargetTemplate.process_code} · {qrTargetTemplate.model_no} · {qrTargetTemplate.part_code}</div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full h-9 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Printer size={14} /> พิมพ์สติกเกอร์
            </button>
          </div>
        </div>
      )}

      {/* Drawing Zoom Modal (PDF iframe vs Image) */}
      {drawingZoomOpen && drawingSrc && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setDrawingZoomOpen(false)}>
          <div className="relative max-w-6xl w-full bg-white rounded-xl overflow-hidden p-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setDrawingZoomOpen(false)}
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shadow"
            >
              <X size={16} />
            </button>
            {isPdfDrawing ? (
              <PdfCanvasViewer
                src={drawingSrc}
                className="h-[85vh]"
              />
            ) : (
              <img src={drawingSrc} alt="Drawing" className="w-full max-h-[85vh] object-contain" />
            )}
          </div>
        </div>
      )}

      {/* Paper Preview Modal (A4 Landscape — same sheet as Print/PDF) */}
      {paperPreviewOpen && templateDetail && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex flex-col p-2 sm:p-4"
          onClick={() => setPaperPreviewOpen(false)}
        >
          <div
            className="w-full max-w-6xl mx-auto bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col max-h-[94vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Toolbar */}
            <div className="px-3 sm:px-4 py-2.5 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Eye size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {tr.paperPreview} — {templateDetail.doc_no || defaultDocNo}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {drawingSrc && isImageDrawing && (
                  <label className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer select-none bg-slate-50 dark:bg-slate-900">
                    <input
                      type="checkbox"
                      checked={printShowDrawing}
                      onChange={(e) => setPrintShowDrawing(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    <span>{tr.includeDrawing}</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => setPaperZoom((z) => (z === 'fit' ? '100' : 'fit'))}
                  className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  {paperZoom === 'fit' ? '100%' : 'Fit'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer size={13} /> {tr.printPdf}
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download size={13} /> Excel
                </button>
                <button
                  type="button"
                  onClick={() => setPaperPreviewOpen(false)}
                  className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* A4 Landscape Paper Canvas */}
            <div className="flex-1 overflow-auto p-3 sm:p-5 bg-slate-200/80 dark:bg-slate-950">
              <div
                className={`mx-auto bg-white shadow-xl border border-slate-300 p-4 sm:p-5 ${
                  paperZoom === 'fit' ? 'w-full max-w-[1060px]' : 'w-[1060px]'
                }`}
              >
                <IqsProcessPaperSheet
                  processCode={processCode}
                  templateDetail={templateDetail}
                  defaultDocNo={defaultDocNo}
                  prodDate={prodDate}
                  shift={shift}
                  pageNo={pageNo}
                  workOrderNo={workOrderNo}
                  poNo={poNo}
                  qtyTotal={qtyTotal}
                  qtyOk={qtyOk}
                  qtyNg={qtyNg}
                  machineName={machineName}
                  operatorName={operatorName}
                  qcName={qcName}
                  qcApprovedBy={qcApprovedBy}
                  supApprovedBy={supApprovedBy}
                  isPaintSheet={isPaintSheet}
                  extraHeader={extraHeader}
                  drawingSrc={drawingSrc}
                  isImageDrawing={isImageDrawing}
                  showDrawing={printShowDrawing}
                  groupedSpecs={groupedSpecs}
                  slots={slots}
                  slotEvaluations={slotEvaluations}
                  evaluateSpecDetail={evaluateSpecDetail}
                  lang={lang}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Print Root Portal directly under <body> so @media print hides #root cleanly without blank PDFs */}
      {templateDetail && typeof document !== 'undefined' && createPortal(
        <div id="iqsProcessPrintRoot" aria-hidden="true">
          <IqsProcessPaperSheet
            processCode={processCode}
            templateDetail={templateDetail}
            defaultDocNo={defaultDocNo}
            prodDate={prodDate}
            shift={shift}
            pageNo={pageNo}
            workOrderNo={workOrderNo}
            poNo={poNo}
            qtyTotal={qtyTotal}
            qtyOk={qtyOk}
            qtyNg={qtyNg}
            machineName={machineName}
            operatorName={operatorName}
            qcName={qcName}
            qcApprovedBy={qcApprovedBy}
            supApprovedBy={supApprovedBy}
            isPaintSheet={isPaintSheet}
            extraHeader={extraHeader}
            drawingSrc={drawingSrc}
            isImageDrawing={isImageDrawing}
            showDrawing={printShowDrawing}
            groupedSpecs={groupedSpecs}
            slots={slots}
            slotEvaluations={slotEvaluations}
            evaluateSpecDetail={evaluateSpecDetail}
            lang={lang}
          />
        </div>,
        document.body
      )}
    </div>
  );
}
