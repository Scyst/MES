import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { QRCodeSVG } from 'qrcode.react';
import {
  Plus, Edit3, QrCode, Search, Printer, Download, RotateCcw, Save,
  ChevronLeft, ChevronRight, ChevronUp, ChevronDown, BarChart3,
  ClipboardCheck, Check, X, ZoomIn, FileText, Copy, Clock, AlertCircle
} from 'lucide-react';
import { useAuth } from '../../../shared/contexts/AuthContext';
import { iqsProcessApi, resolveIqsDrawingUrl, resolveDocCenterUrl } from '../../../shared/services/iqsProcessApi';
import { toLocalDateStr, addDaysStr, getCurrentShiftInfo } from '../utils/iqsI18n';
import IqsProcessTemplateModal from './IqsProcessTemplateModal';

const PROC_SLOTS_DAY = [
  'START 1', 'START 2', '08.00', '09.00', '10.00', '11.00',
  '13.00', '14.00', '15.00', '16.00', '17.00', '18.00', '19.00'
];
const PROC_SLOTS_NIGHT = [
  'START 1', 'START 2', '20.00', '21.00', '22.00', '23.00',
  '01.00', '02.00', '03.00', '04.00', '05.00', '06.00', '07.00'
];
const PROC_START_DAY = [480, 480, 480, 540, 600, 660, 780, 840, 900, 960, 1020, 1080, 1140];
const PROC_START_NIGHT = [1200, 1200, 1200, 1260, 1320, 1380, 1500, 1560, 1620, 1680, 1740, 1800, 1860];

function createEmptySlots(shift) {
  const labels = shift === 'NIGHT' ? PROC_SLOTS_NIGHT : PROC_SLOTS_DAY;
  return labels.map((label, idx) => ({
    slot_index: idx,
    slot_label: label,
    values: {},
    slot_result: 'EMPTY',
    inspector_name: '',
    first_saved_at: null
  }));
}

function getCurrentProcSlotIndex(shift) {
  const now = new Date();
  let mins = now.getHours() * 60 + now.getMinutes();
  if (shift === 'NIGHT') {
    if (mins < 480) mins += 1440;
    for (let i = PROC_START_NIGHT.length - 1; i >= 2; i--) {
      if (mins >= PROC_START_NIGHT[i]) return i;
    }
    return 0;
  }
  for (let i = PROC_START_DAY.length - 1; i >= 2; i--) {
    if (mins >= PROC_START_DAY[i]) return i;
  }
  return 0;
}

function evaluateSpecValue(spec, rawVal) {
  const v = rawVal == null ? '' : String(rawVal).trim();
  if (!v) return 'EMPTY';
  if (spec.input_type === 'PASS_FAIL') {
    if (v === 'OK') return 'OK';
    if (v === 'NG') return 'NG';
    return 'EMPTY';
  }
  if (spec.input_type === 'NUMBER') {
    const num = Number(v);
    if (!Number.isFinite(num)) return 'NG';
    const hasMin = spec.min_val !== null && spec.min_val !== undefined && spec.min_val !== '';
    const hasMax = spec.max_val !== null && spec.max_val !== undefined && spec.max_val !== '';
    if (hasMin && num < Number(spec.min_val)) return 'NG';
    if (hasMax && num > Number(spec.max_val)) return 'NG';
    return 'OK';
  }
  if (v.toUpperCase() === 'NG') return 'NG';
  return 'OK';
}

function evaluateSlotStatus(specItems, values) {
  let hasAny = false;
  let hasNg = false;
  for (const sp of specItems) {
    const res = evaluateSpecValue(sp, values?.[sp.spec_id]);
    if (res !== 'EMPTY') hasAny = true;
    if (res === 'NG') hasNg = true;
  }
  if (!hasAny) return 'EMPTY';
  return hasNg ? 'NG' : 'OK';
}

function getSlotStatusDotClass(status) {
  if (status === 'OK') return 'bg-emerald-500';
  if (status === 'NG') return 'bg-red-500';
  return 'bg-slate-300 dark:bg-slate-600';
}

export default function IqsProcessWorkspace({ processCode = 'SPOT', initialTemplateId = null }) {
  const { user } = useAuth();
  const defaultUser = user?.fullname || user?.username || '';
  const initialNow = useMemo(() => getCurrentShiftInfo(), []);

  const [subTab, setSubTab] = useState('entry');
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

  const [partSearch, setPartSearch] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState(initialTemplateId ? Number(initialTemplateId) : null);
  const [templateDetail, setTemplateDetail] = useState(null);

  const [headerExpanded, setHeaderExpanded] = useState(true);
  const [workOrderNo, setWorkOrderNo] = useState('');
  const [qtyTotal, setQtyTotal] = useState('');
  const [qtyOk, setQtyOk] = useState('');
  const [qtyNg, setQtyNg] = useState('');
  const [machineId, setMachineId] = useState('');
  const [machineName, setMachineName] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [qcName, setQcName] = useState(defaultUser);
  const [qcApprovedBy, setQcApprovedBy] = useState('');
  const [supApprovedBy, setSupApprovedBy] = useState('');

  const [slots, setSlots] = useState(() => createEmptySlots(initialNow.shift === 'N' ? 'NIGHT' : 'DAY'));
  const [activeSlotIdx, setActiveSlotIdx] = useState(() =>
    getCurrentProcSlotIndex(initialNow.shift === 'N' ? 'NIGHT' : 'DAY')
  );
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [syncStatus, setSyncStatus] = useState('saved');
  const [resetArmed, setResetArmed] = useState(false);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [drawingZoomOpen, setDrawingZoomOpen] = useState(false);

  const [statsFrom, setStatsFrom] = useState(() => addDaysStr(toLocalDateStr(new Date()), -14));
  const [statsTo, setStatsTo] = useState(() => toLocalDateStr(new Date()));
  const [statsSummary, setStatsSummary] = useState({ sheet_count: 0, ok_sheets: 0, ng_sheets: 0, checked_slots: 0 });
  const [statsHistory, setStatsHistory] = useState([]);
  const [loadingStats, setLoadingStats] = useState(false);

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
    loadBootstrap(initialTemplateId ? Number(initialTemplateId) : null);
  }, [processCode, prodDate, shift, pageNo, initialTemplateId, loadBootstrap]);

  const loadTemplateAndSheet = useCallback(async () => {
    if (!selectedTemplateId) {
      setTemplateDetail(null);
      setSlots(createEmptySlots(shift));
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

      const s = sheetRes.success ? sheetRes.data?.sheet : null;
      if (s) {
        setWorkOrderNo(s.work_order_no || '');
        setQtyTotal(s.qty_total ?? '');
        setQtyOk(s.qty_ok ?? '');
        setQtyNg(s.qty_ng ?? '');
        setMachineId(s.machine_id ? String(s.machine_id) : (tpl?.default_machine_id ? String(tpl.default_machine_id) : ''));
        setMachineName(s.machine_name || '');
        setOperatorName(s.operator_name || '');
        setQcName(s.qc_name || defaultUser);
        setQcApprovedBy(s.qc_approved_by || '');
        setSupApprovedBy(s.sup_approved_by || '');

        const blank = createEmptySlots(shift);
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
        setSlots(createEmptySlots(shift));
      }
      setSyncStatus('saved');
    } catch (err) {
      console.error('Load IQS process sheet failed:', err);
      setSyncStatus('error');
    } finally {
      setTimeout(() => { isHydratingRef.current = false; }, 100);
      setLoadingSheet(false);
    }
  }, [selectedTemplateId, prodDate, shift, pageNo, defaultUser, machines]);

  useEffect(() => {
    loadTemplateAndSheet();
  }, [loadTemplateAndSheet]);

  const executeSave = useCallback(async (overrideSlots = null) => {
    if (!selectedTemplateId) return;
    setSyncStatus('saving');
    try {
      const targetSlots = overrideSlots || slots;
      const res = await iqsProcessApi.saveSheet({
        template_id: selectedTemplateId,
        date: prodDate,
        shift,
        page_no: pageNo,
        work_order_no: workOrderNo,
        qty_total: qtyTotal === '' ? null : Number(qtyTotal),
        qty_ok: qtyOk === '' ? null : Number(qtyOk),
        qty_ng: qtyNg === '' ? null : Number(qtyNg),
        machine_id: machineId === '' ? null : Number(machineId),
        machine_name: machineName,
        operator_name: operatorName,
        qc_name: qcName,
        qc_approved_by: qcApprovedBy,
        sup_approved_by: supApprovedBy,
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
    selectedTemplateId, prodDate, shift, pageNo, workOrderNo, qtyTotal, qtyOk, qtyNg,
    machineId, machineName, operatorName, qcName, qcApprovedBy, supApprovedBy, slots
  ]);

  const scheduleSave = useCallback((nextSlots = null) => {
    if (isHydratingRef.current || !selectedTemplateId) return;
    setSyncStatus('dirty');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      executeSave(nextSlots);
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

  const filteredTemplates = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) =>
      `${t.model_no} ${t.part_name} ${t.part_code} ${t.part_nos || ''} ${t.dwg_no || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [templates, partSearch]);

  const drawingSrc = useMemo(() => {
    if (!templateDetail) return '';
    if (templateDetail.drawing_image_path) return resolveIqsDrawingUrl(templateDetail.drawing_image_path);
    if (templateDetail.document_id) return resolveDocCenterUrl(templateDetail.document_id);
    return '';
  }, [templateDetail]);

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
          if (sp.input_type === 'PASS_FAIL') nextValues[sp.spec_id] = 'OK';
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
      setSlots(createEmptySlots(shift));
      setWorkOrderNo('');
      setQtyTotal('');
      setQtyOk('');
      setQtyNg('');
      setSyncStatus('saved');
      loadBootstrap(selectedTemplateId);
    } catch (err) {
      console.error('Reset sheet failed:', err);
    }
  };

  const handleExportExcel = () => {
    if (!templateDetail) return;
    const slotLabels = shift === 'NIGHT' ? PROC_SLOTS_NIGHT : PROC_SLOTS_DAY;
    const rows = [
      ['INPROCESS QUALITY SHEET', processCode, templateDetail.doc_no || defaultDocNo],
      ['Model #', templateDetail.model_no, 'Part Name', templateDetail.part_name, 'Part No.', templateDetail.part_nos || templateDetail.part_code],
      ['Drawing No.', templateDetail.dwg_no || '-', 'Date', prodDate, 'Shift', shift === 'NIGHT' ? 'กลางคืน' : 'กลางวัน', 'Page', pageNo],
      ['Work Order', workOrderNo || '-', 'Machine', machineName || '-', 'Operator', operatorName || '-', 'QC', qcName || '-'],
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

  useEffect(() => {
    if (subTab === 'stats') loadStats();
  }, [subTab, loadStats]);

  const qrUrl = templateDetail
    ? `${window.location.origin}${window.location.pathname}#/iqs?process=${processCode}&template_id=${templateDetail.template_id}`
    : '';

  const activeSlot = slots[activeSlotIdx] || createEmptySlots(shift)[0];
  const activeSlotResult = slotEvaluations[activeSlotIdx] || 'EMPTY';

  return (
    <div className="space-y-3">
      <style>{`
        #iqsProcessPrintRoot { display: none; }
        @media print {
          @page { size: A4 landscape; margin: 7mm; }
          body > *:not(#iqsProcessPrintRoot) { display: none !important; }
          #iqsProcessPrintRoot { display: block !important; font-family: sans-serif; color: #000; background: #fff; }
          #iqsProcessPrintRoot table { width: 100%; border-collapse: collapse; font-size: 9px; }
          #iqsProcessPrintRoot th, #iqsProcessPrintRoot td { border: 1px solid #334155; padding: 3px 4px; }
          #iqsProcessPrintRoot th { background: #f1f5f9; }
        }
      `}</style>

      {/* Sub-navigation & Management Actions */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setSubTab('entry')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              subTab === 'entry'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ClipboardCheck size={14} /> ลงข้อมูล
          </button>
          <button
            type="button"
            onClick={() => setSubTab('stats')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              subTab === 'stats'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <BarChart3 size={14} /> สถิติและย้อนหลัง
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {templateDetail && (
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <QrCode size={14} /> QR เครื่อง
            </button>
          )}
          {canManage && templateDetail && (
            <button
              type="button"
              onClick={() => { setEditingTemplate(templateDetail); setTemplateModalOpen(true); }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <Edit3 size={14} /> แก้ไข Template
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => { setEditingTemplate(null); setTemplateModalOpen(true); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              <Plus size={14} /> เพิ่ม Template
            </button>
          )}
        </div>
      </div>

      {subTab === 'entry' && (
        <>
          {/* Part Selector Strip */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                เลือกพาร์ทที่ลงข้อมูล — {processCode}
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-300" /> ยังไม่ตรวจ</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> OK</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> พบ NG</span>
              </div>
            </div>

            {templates.length > 0 && (
              <div className="relative max-w-xs">
                <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  placeholder="ค้นหา Model, Part No., ชื่อชิ้นส่วน..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs"
                />
              </div>
            )}

            {loadingBootstrap ? (
              <div className="text-xs text-slate-500 py-3">กำลังโหลดรายการพาร์ท...</div>
            ) : filteredTemplates.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 p-5 text-center space-y-2">
                <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  ยังไม่มีใบตรวจสอบสำหรับไลน์ {processCode}
                </div>
                <div className="text-xs text-slate-500">
                  สร้าง Template เพื่อผูก Model, Part และ Drawing จาก System Settings
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => { setEditingTemplate(null); setTemplateModalOpen(true); }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                  >
                    <Plus size={14} /> สร้าง Template แรก
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredTemplates.map((tpl) => {
                  const active = Number(tpl.template_id) === Number(selectedTemplateId);
                  return (
                    <button
                      key={tpl.template_id}
                      type="button"
                      onClick={() => setSelectedTemplateId(Number(tpl.template_id))}
                      className={`text-left px-3 py-2 rounded-xl border transition-all min-w-[190px] ${
                        active
                          ? 'bg-slate-900 dark:bg-red-600 text-white border-slate-900 dark:border-red-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${getSlotStatusDotClass(tpl.status_today)}`} />
                        <span className="text-xs font-bold truncate">{tpl.part_name}</span>
                      </div>
                      <div className={`text-[11px] font-mono mt-0.5 truncate ${active ? 'text-slate-200' : 'text-slate-500'}`}>
                        {tpl.model_no} · {tpl.part_code} ({tpl.checked_slots_today || 0}/13)
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {templateDetail && (
            <>
              {/* Collapsible Header Card */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHeaderExpanded((p) => !p)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-white">{templateDetail.model_no}</span>
                    <span className="text-slate-400">/</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{templateDetail.part_name}</span>
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      DWG {templateDetail.dwg_no || '-'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {prodDate} · {shift === 'NIGHT' ? 'กะกลางคืน' : 'กะกลางวัน'} · หน้า {pageNo}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      syncStatus === 'saved'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : syncStatus === 'saving'
                        ? 'bg-amber-50 text-amber-700'
                        : syncStatus === 'error'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {loadingSheet ? 'กำลังโหลด...' : syncStatus === 'saved' ? 'บันทึกแล้ว' : syncStatus === 'saving' ? 'กำลังบันทึก...' : syncStatus === 'error' ? 'บันทึกไม่สำเร็จ' : 'รอการบันทึก'}
                    </span>
                    {headerExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </button>

                {headerExpanded && (
                  <div className="p-3.5 space-y-3">
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 text-xs">
                      <div><div className="text-[10px] text-slate-500">MODEL</div><div className="font-mono font-bold">{templateDetail.model_no}</div></div>
                      <div><div className="text-[10px] text-slate-500">DWG NO.</div><div className="font-mono font-semibold">{templateDetail.dwg_no || '-'}</div></div>
                      <div><div className="text-[10px] text-slate-500">PART NAME</div><div className="font-semibold">{templateDetail.part_name}</div></div>
                      <div><div className="text-[10px] text-slate-500">PART NO.</div><div className="font-mono">{templateDetail.part_nos || templateDetail.part_code}</div></div>
                      <div><div className="text-[10px] text-slate-500">PROCESS</div><div className="font-mono font-bold">{templateDetail.process_code} ({templateDetail.doc_no || defaultDocNo})</div></div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">วันที่ผลิต</label>
                        <input
                          type="date"
                          value={prodDate}
                          onChange={(e) => setProdDate(e.target.value)}
                          className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">รอบผลิต / หน้า</label>
                        <select
                          value={pageNo}
                          onChange={(e) => setPageNo(Number(e.target.value))}
                          className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        >
                          {[1, 2, 3, 4, 5].map((p) => <option key={p} value={p}>ใบที่ {p}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">กะทำงาน</label>
                        <div className="grid grid-cols-2 gap-1">
                          {['DAY', 'NIGHT'].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setShift(s)}
                              className={`h-9 rounded-lg border text-xs font-semibold ${
                                shift === s
                                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-red-600 dark:border-red-600'
                                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {s === 'DAY' ? 'กลางวัน' : 'กลางคืน'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Work Order No.</label>
                        <input
                          type="text"
                          value={workOrderNo}
                          onChange={(e) => { setWorkOrderNo(e.target.value); scheduleSave(); }}
                          placeholder="เลขที่ใบสั่งผลิต"
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">จำนวนรวม / OK / NG</label>
                        <div className="grid grid-cols-3 gap-1">
                          <input type="number" min="0" value={qtyTotal} onChange={(e) => { setQtyTotal(e.target.value); scheduleSave(); }} placeholder="รวม" className="h-9 px-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono" />
                          <input type="number" min="0" value={qtyOk} onChange={(e) => { setQtyOk(e.target.value); scheduleSave(); }} placeholder="OK" className="h-9 px-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono" />
                          <input type="number" min="0" value={qtyNg} onChange={(e) => { setQtyNg(e.target.value); scheduleSave(); }} placeholder="NG" className="h-9 px-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono" />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">เครื่องจักร</label>
                        <select
                          value={machineId}
                          onChange={(e) => {
                            const id = e.target.value;
                            const found = machines.find((m) => String(m.machine_id) === id);
                            setMachineId(id);
                            setMachineName(found ? `${found.machine_code || ''} ${found.machine_name || ''}`.trim() : '');
                            scheduleSave();
                          }}
                          className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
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
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">ผู้ปฏิบัติงาน</label>
                        <input type="text" value={operatorName} onChange={(e) => { setOperatorName(e.target.value); scheduleSave(); }} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">QC ผู้ตรวจ</label>
                        <input type="text" value={qcName} onChange={(e) => { setQcName(e.target.value); scheduleSave(); }} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">QC Approved</label>
                        <input type="text" value={qcApprovedBy} onChange={(e) => { setQcApprovedBy(e.target.value); scheduleSave(); }} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Supervisor Approved</label>
                        <input type="text" value={supApprovedBy} onChange={(e) => { setSupApprovedBy(e.target.value); scheduleSave(); }} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" />
                      </div>
                      <div className="sm:col-span-2 flex items-end justify-end">
                        <button
                          type="button"
                          onClick={() => executeSave()}
                          className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Save size={14} /> บันทึกทันที
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 4 Neutral KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500">ช่วงที่ตรวจแล้ว</div>
                  <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-0.5">{kpi.checked} / 13</div>
                </div>
                <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500">ผ่าน</div>
                  <div className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{kpi.ok}</div>
                </div>
                <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500">ไม่ผ่าน</div>
                  <div className="text-2xl font-mono font-bold text-red-600 dark:text-red-400 mt-0.5">{kpi.ng}</div>
                </div>
                <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-500">ผลการตรวจสอบ</div>
                  <div className={`text-2xl font-mono font-bold mt-0.5 ${
                    kpi.result === 'OK' ? 'text-emerald-600' : kpi.result === 'NG' ? 'text-red-600' : 'text-slate-400'
                  }`}>
                    {kpi.result === 'EMPTY' ? '–' : kpi.result}
                  </div>
                </div>
              </div>

              {/* 13-Slot Inspection Cockpit */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">ลงข้อมูลแต่ละช่วงเวลา</h2>
                    <p className="text-[11px] text-slate-500">START 1–2 สำหรับชิ้นงานตั้งต้น และตรวจซ้ำทุกชั่วโมง</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSlotIdx(getCurrentProcSlotIndex(shift))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <Clock size={14} /> ไปช่วงเวลาปัจจุบัน
                  </button>
                </div>

                {/* 13 Slot Tabs */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {slots.map((sl, idx) => {
                    const isSel = idx === activeSlotIdx;
                    const st = slotEvaluations[idx];
                    return (
                      <button
                        key={sl.slot_label}
                        type="button"
                        onClick={() => setActiveSlotIdx(idx)}
                        className={`relative shrink-0 min-w-[78px] px-2.5 py-2 rounded-lg border text-left transition-all ${
                          isSel
                            ? 'bg-red-600 border-red-600 text-white shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-[10px] ${isSel ? 'text-red-100' : 'text-slate-400'}`}>
                            {idx < 2 ? 'START' : (shift === 'NIGHT' ? 'กลางคืน' : 'กลางวัน')}
                          </span>
                          <span className={`w-2 h-2 rounded-full ${isSel ? 'bg-white' : getSlotStatusDotClass(st)}`} />
                        </div>
                        <div className="text-xs font-mono font-bold mt-0.5">{sl.slot_label}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Drawing + Spec Checklist Split */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left: Drawing Panel */}
                  <div className="lg:col-span-5 space-y-2.5">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden">
                      {drawingSrc ? (
                        <button
                          type="button"
                          onClick={() => setDrawingZoomOpen(true)}
                          className="w-full block relative group"
                        >
                          <img
                            src={drawingSrc}
                            alt={templateDetail.dwg_no || templateDetail.part_name}
                            className="w-full max-h-[340px] object-contain bg-white"
                          />
                          <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                            <ZoomIn size={13} /> ขยายภาพ
                          </span>
                        </button>
                      ) : (
                        <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-1">
                          <FileText size={24} className="mx-auto opacity-50" />
                          <div>ยังไม่มีภาพ Drawing</div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {drawingSrc && (
                        <button
                          type="button"
                          onClick={() => setDrawingZoomOpen(true)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <ZoomIn size={14} /> ขยายภาพ Drawing
                        </button>
                      )}
                      {templateDetail.document_id && (
                        <a
                          href={resolveDocCenterUrl(templateDetail.document_id)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400"
                        >
                          <FileText size={14} /> เปิดเอกสารใน Document Center
                        </a>
                      )}
                    </div>

                    {templateDetail.drawing_note && (
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {templateDetail.drawing_note}
                      </div>
                    )}
                  </div>

                  {/* Right: Grouped Checklist */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-mono font-bold text-slate-900 dark:text-white">
                          {activeSlotIdx < 2 ? 'START · ' : ''}{activeSlot.slot_label}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          activeSlotResult === 'OK'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : activeSlotResult === 'NG'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                        }`}>
                          {activeSlotResult === 'EMPTY' ? 'ยังไม่ได้ตรวจ' : activeSlotResult}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {activeSlot.first_saved_at ? `บันทึกครั้งแรก: ${String(activeSlot.first_saved_at).slice(0, 19)}` : ''}
                      </div>
                    </div>

                    {groupedSpecs.map((grp) => {
                      const hasPassFail = grp.items.some((i) => i.input_type === 'PASS_FAIL');
                      const hasNumeric = grp.items.some((i) => i.input_type === 'NUMBER');
                      return (
                        <div key={grp.name} className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                              {grp.name}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {hasPassFail && (
                                <button
                                  type="button"
                                  onClick={() => passAllInGroup(grp.items)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <Check size={12} /> ผ่านทั้งกลุ่ม
                                </button>
                              )}
                              {hasNumeric && activeSlotIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => copyPrevSlotNumbers(grp.items)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1"
                                >
                                  <Copy size={12} /> ใช้ค่าเดิมจากช่วงก่อนหน้า
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {grp.items.map((sp) => {
                              const currentVal = activeSlot.values?.[sp.spec_id] ?? '';
                              const status = evaluateSpecValue(sp, currentVal);
                              const isOutOfSpec = status === 'NG';

                              return (
                                <div
                                  key={sp.spec_id}
                                  className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                                    isOutOfSpec
                                      ? 'border-red-400 bg-red-50/70 dark:bg-red-950/30 dark:border-red-800'
                                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-mono font-bold shrink-0">
                                      {sp.item_no}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                                        {sp.spec_label}
                                      </div>
                                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                                        {sp.limit_text && <span>เกณฑ์: {sp.limit_text}</span>}
                                        {sp.tool_name && <span>· {sp.tool_name}</span>}
                                        {sp.input_type === 'NUMBER' && (sp.min_val !== null || sp.max_val !== null) && (
                                          <span className="font-mono">
                                            [{sp.min_val ?? '-∞'} .. {sp.max_val ?? '+∞'}]
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {sp.input_type === 'PASS_FAIL' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => updateSlotValue(activeSlotIdx, sp.spec_id, currentVal === 'OK' ? '' : 'OK')}
                                          className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                                            currentVal === 'OK'
                                              ? 'bg-emerald-600 border-emerald-600 text-white'
                                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          <Check size={14} /> ผ่าน
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateSlotValue(activeSlotIdx, sp.spec_id, currentVal === 'NG' ? '' : 'NG')}
                                          className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                                            currentVal === 'NG'
                                              ? 'bg-red-600 border-red-600 text-white'
                                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          <X size={14} /> ไม่ผ่าน
                                        </button>
                                      </>
                                    )}

                                    {sp.input_type === 'NUMBER' && (
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="number"
                                          step="any"
                                          value={currentVal}
                                          onChange={(e) => updateSlotValue(activeSlotIdx, sp.spec_id, e.target.value)}
                                          placeholder="ค่าที่วัดได้"
                                          className={`w-28 h-9 px-2.5 rounded-lg border font-mono text-sm text-center bg-white dark:bg-slate-800 ${
                                            isOutOfSpec
                                              ? 'border-red-500 text-red-600 font-bold'
                                              : status === 'OK'
                                              ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold'
                                              : 'border-slate-300 dark:border-slate-600'
                                          }`}
                                        />
                                        {isOutOfSpec && <AlertCircle size={16} className="text-red-500" />}
                                      </div>
                                    )}

                                    {sp.input_type === 'TEXT' && (
                                      <input
                                        type="text"
                                        value={currentVal}
                                        onChange={(e) => updateSlotValue(activeSlotIdx, sp.spec_id, e.target.value)}
                                        placeholder="ระบุผล"
                                        className="w-36 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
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
                        <span className="text-slate-500">ผู้ตรวจช่วงนี้:</span>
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
                          className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-red-600 text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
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
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">ตารางสรุปใบตรวจสอบ</h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Printer size={14} /> พิมพ์ / PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download size={14} /> Export Excel
                    </button>
                    <button
                      type="button"
                      onClick={handleResetSheet}
                      className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
                        resetArmed
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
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
                              idx === activeSlotIdx ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300' : ''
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
                            <td colSpan={17} className="px-2 py-1 font-bold text-slate-700 dark:text-slate-200">{grp.name}</td>
                          </tr>
                          {grp.items.map((sp) => (
                            <tr key={sp.spec_id} className="border-b border-slate-200 dark:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-900/30">
                              <td className="p-1.5 font-mono font-semibold border-r border-slate-200 dark:border-slate-700">{sp.item_no}</td>
                              <td className="p-1.5 border-r border-slate-200 dark:border-slate-700">{sp.spec_label}</td>
                              <td className="p-1.5 text-slate-500 border-r border-slate-200 dark:border-slate-700">{sp.limit_text || '-'}</td>
                              <td className="p-1.5 text-slate-500 border-r border-slate-200 dark:border-slate-700">{sp.tool_name || '-'}</td>
                              {slots.map((sl, idx) => {
                                const val = sl.values?.[sp.spec_id] ?? '';
                                const status = evaluateSpecValue(sp, val);
                                return (
                                  <td
                                    key={sl.slot_label}
                                    onClick={() => setActiveSlotIdx(idx)}
                                    className={`p-1.5 text-center font-mono border-r border-slate-200 dark:border-slate-700 cursor-pointer ${
                                      status === 'NG'
                                        ? 'bg-red-100 text-red-700 font-bold dark:bg-red-950/50 dark:text-red-300'
                                        : status === 'OK'
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : 'text-slate-400'
                                    } ${idx === activeSlotIdx ? 'ring-1 ring-inset ring-red-400' : ''}`}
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
                            st === 'NG' ? 'text-red-600' : st === 'OK' ? 'text-emerald-600' : 'text-slate-400'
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

      {subTab === 'stats' && (
        <div className="space-y-3">
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex flex-wrap items-end gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">ตั้งแต่วันที่</label>
              <input type="date" value={statsFrom} onChange={(e) => setStatsFrom(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">ถึงวันที่</label>
              <input type="date" value={statsTo} onChange={(e) => setStatsTo(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900" />
            </div>
            <button type="button" onClick={loadStats} className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-red-600 text-white font-semibold">
              {loadingStats ? 'กำลังโหลด...' : 'ดึงข้อมูล'}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              <div className="text-[11px] text-slate-500">จำนวนใบตรวจ</div>
              <div className="text-2xl font-mono font-bold mt-0.5">{statsSummary.sheet_count || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              <div className="text-[11px] text-slate-500">ใบที่ผ่าน (OK)</div>
              <div className="text-2xl font-mono font-bold text-emerald-600 mt-0.5">{statsSummary.ok_sheets || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              <div className="text-[11px] text-slate-500">ใบที่พบ NG</div>
              <div className="text-2xl font-mono font-bold text-red-600 mt-0.5">{statsSummary.ng_sheets || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              <div className="text-[11px] text-slate-500">ช่วงเวลาที่ตรวจรวม</div>
              <div className="text-2xl font-mono font-bold mt-0.5">{statsSummary.checked_slots || 0}</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-700 text-xs font-bold">
              ประวัติใบตรวจสอบ ({processCode}) — แตะแถวเพื่อเปิดแก้ไข
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="p-2 text-left">วันที่</th>
                    <th className="p-2 text-left">กะ / หน้า</th>
                    <th className="p-2 text-left">Model / Part</th>
                    <th className="p-2 text-left">เครื่องจักร</th>
                    <th className="p-2 text-left">ผู้ตรวจ</th>
                    <th className="p-2 text-right">ตรวจแล้ว</th>
                    <th className="p-2 text-center">ผล</th>
                  </tr>
                </thead>
                <tbody>
                  {statsHistory.length === 0 ? (
                    <tr><td colSpan={7} className="p-6 text-center text-slate-400">ไม่พบประวัติในช่วงที่เลือก</td></tr>
                  ) : statsHistory.map((h) => (
                    <tr
                      key={h.sheet_id}
                      onClick={() => {
                        setSelectedTemplateId(Number(h.template_id));
                        setProdDate(String(h.prod_date).slice(0, 10));
                        setShift(h.shift || 'DAY');
                        setPageNo(Number(h.page_no) || 1);
                        setSubTab('entry');
                      }}
                      className="border-b border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/40 cursor-pointer"
                    >
                      <td className="p-2 font-mono">{String(h.prod_date).slice(0, 10)}</td>
                      <td className="p-2 font-mono">{h.shift === 'NIGHT' ? 'กลางคืน' : 'กลางวัน'} #{h.page_no}</td>
                      <td className="p-2"><span className="font-bold">{h.model_no}</span> · {h.part_name}</td>
                      <td className="p-2">{h.machine_name || '-'}</td>
                      <td className="p-2">{h.qc_name || h.operator_name || '-'}</td>
                      <td className="p-2 text-right font-mono">{h.checked_slots || 0}/13</td>
                      <td className="p-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          h.overall_result === 'OK' ? 'bg-emerald-100 text-emerald-700' : h.overall_result === 'NG' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'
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

      {/* Template Modal */}
      <IqsProcessTemplateModal
        open={templateModalOpen}
        processCode={processCode}
        initialTemplate={editingTemplate}
        fgModels={fgModels}
        machines={machines}
        drawings={drawings}
        onClose={() => setTemplateModalOpen(false)}
        onSaved={(newId) => {
          loadBootstrap(newId || selectedTemplateId);
          if (newId) setSelectedTemplateId(Number(newId));
        }}
      />

      {/* QR Sticker Modal */}
      {qrModalOpen && templateDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setQrModalOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 max-w-sm w-full p-5 text-center space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900 dark:text-white">QR ประจำพาร์ท / เครื่อง</div>
              <button type="button" onClick={() => setQrModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600"><X size={18} /></button>
            </div>
            <div className="p-4 bg-white rounded-xl inline-block border border-slate-200">
              <QRCodeSVG value={qrUrl} size={200} />
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{templateDetail.part_name}</div>
              <div className="text-[11px] font-mono text-slate-500">{templateDetail.process_code} · {templateDetail.model_no} · {templateDetail.part_code}</div>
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

      {/* Drawing Zoom Modal */}
      {drawingZoomOpen && drawingSrc && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setDrawingZoomOpen(false)}>
          <div className="relative max-w-5xl w-full bg-white rounded-xl overflow-hidden p-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setDrawingZoomOpen(false)}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center"
            >
              <X size={16} />
            </button>
            <img src={drawingSrc} alt="Drawing" className="w-full max-h-[85vh] object-contain" />
          </div>
        </div>
      )}

      {/* Print Root for Process Sheet */}
      {templateDetail && (
        <div id="iqsProcessPrintRoot" aria-hidden="true">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div>
              <strong style={{ fontSize: 15 }}>SCAN — INPROCESS QUALITY SHEET ({processCode})</strong>
              <div style={{ fontSize: 11 }}>
                Model: {templateDetail.model_no} | Part: {templateDetail.part_name} ({templateDetail.part_nos || templateDetail.part_code}) | DWG: {templateDetail.dwg_no || '-'}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: 11 }}>
              <div>Doc No: {templateDetail.doc_no || defaultDocNo}</div>
              <div>Date: {prodDate} | {shift} | Page {pageNo}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>No.</th>
                <th>SPEC</th>
                <th>LIMIT</th>
                <th>TOOL</th>
                {slots.map((sl) => <th key={sl.slot_label}>{sl.slot_label}</th>)}
              </tr>
            </thead>
            <tbody>
              {groupedSpecs.map((grp) => (
                <React.Fragment key={grp.name}>
                  <tr><td colSpan={17} style={{ fontWeight: 'bold', background: '#f8fafc' }}>{grp.name}</td></tr>
                  {grp.items.map((sp) => (
                    <tr key={sp.spec_id}>
                      <td>{sp.item_no}</td>
                      <td>{sp.spec_label}</td>
                      <td>{sp.limit_text || ''}</td>
                      <td>{sp.tool_name || ''}</td>
                      {slots.map((sl) => <td key={sl.slot_label} style={{ textAlign: 'center' }}>{sl.values?.[sp.spec_id] ?? ''}</td>)}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
              <tr>
                <td colSpan={4} style={{ fontWeight: 'bold' }}>ผลตัดสิน</td>
                {slotEvaluations.map((st, i) => <td key={i} style={{ textAlign: 'center', fontWeight: 'bold' }}>{st === 'EMPTY' ? '' : st}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
