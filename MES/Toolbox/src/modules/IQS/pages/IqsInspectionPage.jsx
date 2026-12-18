import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2, Search, X, Plus, Minus, Printer, Download, RotateCcw,
  Save, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, BarChart3,
  ClipboardCheck, Settings2, SlidersHorizontal, Check, Eye, HelpCircle
} from 'lucide-react';
import { useAuth } from '../../../shared/contexts/AuthContext';
import { iqsApi } from '../../../shared/services/iqsApi';
import {
  LINE_META, IQS_TEXT, SLOTS_DAY, SLOTS_NIGHT, DEFECT_CATEGORIES,
  getCurrentShiftInfo, createBlankSlots, getDefectName, getDefectCategory
} from '../utils/iqsI18n';
import { exportIqsDetailExcel } from '../utils/exportIqsDetailExcel';
import ModelCombobox from '../components/ModelCombobox';
import IqsPrintView from '../components/IqsPrintView';
import IqsPaperPreviewModal from '../components/IqsPaperPreviewModal';
import IqsAnalyticsTab from '../components/IqsAnalyticsTab';
import IqsDefectMasterTab from '../components/IqsDefectMasterTab';
import IqsProcessWorkspace from '../components/IqsProcessWorkspace';
import IqsGuideModal from '../components/IqsGuideModal';

const ALL_LINES = [
  { code: 'ASSEMBLY', label: 'Assembly', shortLabel: 'ASM', docNo: 'IQS-OTI-ASM-001', isProcess: false },
  { code: 'PAINT', label: 'Paint', shortLabel: 'PNT', docNo: 'IQS-OTI-PNT-001', isProcess: false },
  { code: 'SPOT', label: 'SPOT', shortLabel: 'SPOT', docNo: 'IQS-OLY-001', isProcess: true },
  { code: 'BENDING', label: 'Bending', shortLabel: 'BEND', docNo: 'IQS-OLY-002', isProcess: true },
  { code: 'PRESS', label: 'Press', shortLabel: 'PRESS', docNo: 'IQS-OLY-003', isProcess: true }
];
const PROCESS_CODES = ['SPOT', 'BENDING', 'PRESS'];

function makeBlankSheetState(lineCode, date, shift, sheetNo, defaultInspector = '') {
  const meta = LINE_META[lineCode] || LINE_META.ASSEMBLY;
  return {
    line_code: lineCode,
    doc_no: meta.docNo,
    prod_date: date,
    shift,
    sheet_no: sheetNo,
    model_no: '',
    po_no: '',
    inspectors: defaultInspector,
    warn_pct: 3,
    other_notes: [],
    slots: createBlankSlots(shift),
  };
}

function computeTotals(slots = []) {
  let totalQty = 0;
  let totalDef = 0;
  slots.forEach((sl) => {
    totalQty += Number(sl.qty_inspected || 0);
    Object.values(sl.defects || {}).forEach((v) => {
      totalDef += Number(v || 0);
    });
  });
  return { totalQty, totalDef };
}

function KpiStrip({ totals, totalPct, warnLimit, t, compact = false }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 lg:gap-2">
      <div className={`min-w-0 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 ${compact ? 'px-2 py-1.5 lg:px-3 lg:py-2' : 'p-3'}`}>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{t.totalInspected}</div>
        <div className={`${compact ? 'text-sm lg:text-base' : 'text-xl'} font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate`}>
          {totals.totalQty.toLocaleString()}
        </div>
      </div>
      <div className={`min-w-0 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 ${compact ? 'px-2 py-1.5 lg:px-3 lg:py-2' : 'p-3'}`}>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{t.totalDefects}</div>
        <div className={`${compact ? 'text-sm lg:text-base' : 'text-xl'} font-bold font-mono tabular-nums text-slate-900 dark:text-white truncate`}>
          {totals.totalDef.toLocaleString()}
        </div>
      </div>
      <div className={`min-w-0 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 ${compact ? 'px-2 py-1.5 lg:px-3 lg:py-2' : 'p-3'}`}>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{t.defectPct}</div>
        <div className={`${compact ? 'text-sm lg:text-base' : 'text-xl'} font-bold font-mono tabular-nums truncate ${totalPct !== null && totalPct > warnLimit ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
          {totalPct !== null ? `${totalPct.toFixed(1)}%` : '–'}
        </div>
      </div>
    </div>
  );
}

function ContextualNutLocations({ currentSlot, onChangeLoc, t }) {
  const defs = currentSlot?.defects || {};
  const show03 = Number(defs['03'] || 0) > 0 || Boolean((currentSlot?.loc_03 || '').trim());
  const show04 = Number(defs['04'] || 0) > 0 || Boolean((currentSlot?.loc_04 || '').trim());
  if (!show03 && !show04) return null;

  return (
    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
      {show03 && (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold px-2 py-1.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
            03
          </span>
          <input
            type="text"
            maxLength={200}
            value={currentSlot.loc_03 || ''}
            onChange={(e) => onChangeLoc('loc_03', e.target.value)}
            placeholder={t.loc03Ph}
            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
      )}
      {show04 && (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold px-2 py-1.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
            04
          </span>
          <input
            type="text"
            maxLength={200}
            value={currentSlot.loc_04 || ''}
            onChange={(e) => onChangeLoc('loc_04', e.target.value)}
            placeholder={t.loc04Ph}
            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
      )}
    </div>
  );
}

function SheetActionButtons({ onPreview, onPrintSingle, onPrintDay, onExportExcel, onReset, armedReset, t }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={onPreview}
        className="col-span-2 h-10 px-3 rounded-lg border border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 text-xs font-bold flex items-center justify-center gap-1.5"
      >
        <Eye size={15} />
        <span className="truncate">{t.paperPreview}</span>
      </button>
      <button
        type="button"
        onClick={onPrintSingle}
        className="h-10 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
      >
        <Printer size={14} />
        <span className="truncate">{t.printSheet}</span>
      </button>
      <button
        type="button"
        onClick={onPrintDay}
        className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center gap-1.5"
      >
        <Printer size={14} />
        <span className="truncate">{t.printDay}</span>
      </button>
      <button
        type="button"
        onClick={onExportExcel}
        className="h-10 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
      >
        <Download size={14} />
        <span className="truncate">{t.exportExcel}</span>
      </button>
      <button
        type="button"
        onClick={onReset}
        className={`h-10 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
          armedReset
            ? 'bg-rose-600 border-rose-600 text-white'
            : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`}
      >
        <RotateCcw size={14} />
        <span className="truncate">{armedReset ? t.resetConfirm : t.resetSheet}</span>
      </button>
    </div>
  );
}

export default function IqsInspectionPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const defaultInspector = user?.fullname || user?.username || '';
  const initialNow = useMemo(() => getCurrentShiftInfo(), []);

  const initialQueryProcess = (searchParams.get('process') || '').toUpperCase();
  const qrTemplateId = searchParams.get('template_id') || null;
  const [lineCode, setLineCode] = useState(() =>
    ALL_LINES.some((l) => l.code === initialQueryProcess) ? initialQueryProcess : 'ASSEMBLY'
  );
  const [lang, setLang] = useState(() => localStorage.getItem('iqs_lang') || 'th');
  const [activeTab, setActiveTab] = useState('entry');
  const [paintMode, setPaintMode] = useState(() =>
    (initialQueryProcess === 'PAINT' && qrTemplateId ? 'process' : 'tally')
  );

  // Active sheet selector
  const [prodDate, setProdDate] = useState(initialNow.date);
  const [shift, setShift] = useState(initialNow.shift);
  const [sheetNo, setSheetNo] = useState(1);
  const [activeSlot, setActiveSlot] = useState(initialNow.slotIndex);

  // Master data
  const [defectCodes, setDefectCodes] = useState([]);
  const [models, setModels] = useState([]);
  const [canManageMaster, setCanManageMaster] = useState(false);

  // Sheet & UX states
  const [sheet, setSheet] = useState(() =>
    makeBlankSheetState('ASSEMBLY', initialNow.date, initialNow.shift, 1, defaultInspector)
  );
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [headerExpanded, setHeaderExpanded] = useState(true);
  const [activeCategory, setActiveCategory] = useState('all');
  const [defectSearch, setDefectSearch] = useState('');
  const [newOtherName, setNewOtherName] = useState('');
  const [armedReset, setArmedReset] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [printSheets, setPrintSheets] = useState([]);
  const [printLang, setPrintLang] = useState(null);
  const [previewSheet, setPreviewSheet] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [processStatus, setProcessStatus] = useState({ docNo: '', saveStatus: 'saved', loading: false });

  const saveTimerRef = useRef(null);
  const resetArmTimerRef = useRef(null);
  const latestSheetRef = useRef(sheet);
  latestSheetRef.current = sheet;

  const t = IQS_TEXT[lang] || IQS_TEXT.th;
  const lineMeta = LINE_META[lineCode] || LINE_META.ASSEMBLY;
  const isProcessLine = PROCESS_CODES.includes(lineCode);
  const isProcessView = isProcessLine || (lineCode === 'PAINT' && paintMode === 'process');
  const currentLineDef = ALL_LINES.find((l) => l.code === lineCode) || ALL_LINES[0];
  const isPrivilegedRole = ['admin', 'creator', 'supervisor', 'qa', 'qc'].includes(
    String(user?.role || '').toLowerCase()
  );
  const showMasterTab = canManageMaster || isPrivilegedRole;

  const handleLangChange = (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('iqs_lang', nextLang);
  };

  useEffect(() => {
    if (isProcessView) return undefined;
    let cancelled = false;
    iqsApi.bootstrap(lineCode, true).then((res) => {
      if (cancelled || !res?.success || !res?.data) return;
      setDefectCodes(res.data.defect_codes || []);
      setModels(res.data.models || []);
      setCanManageMaster(Boolean(res.data.can_manage_master));
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lineCode, isProcessView]);

  useEffect(() => {
    if (isProcessView) return undefined;
    let cancelled = false;
    clearTimeout(saveTimerRef.current);
    setLoadingSheet(true);
    setArmedReset(false);

    iqsApi.getSheet({ line: lineCode, date: prodDate, shift, sheetNo }).then((res) => {
      if (cancelled) return;
      const srv = res?.data?.sheet;
      if (srv) {
        setSheet(srv);
        setHeaderExpanded(!String(srv.model_no || '').trim());
      } else {
        setSheet(makeBlankSheetState(lineCode, prodDate, shift, sheetNo, defaultInspector));
        setHeaderExpanded(true);
      }
      const nowInfo = getCurrentShiftInfo();
      setActiveSlot(prodDate === nowInfo.date && shift === nowInfo.shift ? nowInfo.slotIndex : 0);
      setSaveStatus('saved');
    }).catch(() => {
      if (!cancelled) setSaveStatus('error');
    }).finally(() => {
      if (!cancelled) setLoadingSheet(false);
    });

    return () => {
      cancelled = true;
    };
  }, [lineCode, prodDate, shift, sheetNo, defaultInspector, isProcessView]);

  useEffect(() => {
    return () => {
      clearTimeout(saveTimerRef.current);
      clearTimeout(resetArmTimerRef.current);
    };
  }, []);

  const persistSheet = useCallback(async (payload) => {
    setSaveStatus('saving');
    try {
      const { totalQty, totalDef } = computeTotals(payload.slots);
      const res = await iqsApi.saveSheet({
        line: payload.line_code,
        doc_no: payload.doc_no,
        date: payload.prod_date,
        shift: payload.shift,
        sheet_no: payload.sheet_no,
        model_no: payload.model_no,
        po_no: payload.po_no || '',
        inspectors: payload.inspectors,
        warn_pct: payload.warn_pct,
        other_notes: payload.other_notes,
        slots: payload.slots,
        total_inspected: totalQty,
        total_defects: totalDef,
      });
      setSaveStatus(res?.success ? 'saved' : 'error');
    } catch {
      setSaveStatus('error');
    }
  }, []);

  const scheduleSave = useCallback((nextSheet) => {
    setSaveStatus('dirty');
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      persistSheet(nextSheet);
    }, 800);
  }, [persistSheet]);

  const mutateSheet = (updater) => {
    setSheet((prev) => {
      const next = updater(prev);
      scheduleSave(next);
      return next;
    });
  };

  const mutateCurrentSlot = (slotUpdater) => {
    mutateSheet((prev) => {
      const nextSlots = prev.slots.map((sl, idx) => (idx === activeSlot ? slotUpdater(sl) : sl));
      return { ...prev, slots: nextSlots };
    });
  };

  const adjustDefectCount = (code, delta) => {
    if (delta > 0 && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
    mutateCurrentSlot((sl) => {
      const curDefs = { ...(sl.defects || {}) };
      const nextVal = Number(curDefs[code] || 0) + delta;
      if (nextVal <= 0) {
        delete curDefs[code];
      } else {
        curDefs[code] = nextVal;
      }
      const defectTotal = Object.values(curDefs).reduce((acc, v) => acc + Number(v || 0), 0);
      return { ...sl, defects: curDefs, defect_total: defectTotal };
    });
  };

  const handleQtyChange = (nextVal) => {
    const qty = Math.max(0, Math.min(1000000, parseInt(nextVal, 10) || 0));
    mutateCurrentSlot((sl) => ({ ...sl, qty_inspected: qty }));
  };

  const handleAddOtherDefect = (e) => {
    e.preventDefault();
    const trimmed = newOtherName.trim();
    if (!trimmed) return;
    mutateSheet((prev) => {
      const list = [...(prev.other_notes || [])];
      const code = `OTH-${list.length + 1}`;
      list.push({ code, name: trimmed.slice(0, 120) });
      return { ...prev, other_notes: list };
    });
    setNewOtherName('');
  };

  const handleResetSheet = async () => {
    if (!armedReset) {
      setArmedReset(true);
      clearTimeout(resetArmTimerRef.current);
      resetArmTimerRef.current = setTimeout(() => setArmedReset(false), 4000);
      return;
    }
    setArmedReset(false);
    clearTimeout(saveTimerRef.current);
    setSaveStatus('saving');
    try {
      await iqsApi.resetSheet({ line: lineCode, date: prodDate, shift, sheetNo });
      setSheet(makeBlankSheetState(lineCode, prodDate, shift, sheetNo, defaultInspector));
      setHeaderExpanded(true);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const activeDefectCodes = useMemo(
    () => defectCodes.filter((c) => c.is_active),
    [defectCodes]
  );

  const codeLookup = useMemo(() => {
    const map = {};
    defectCodes.forEach((c) => {
      map[c.defect_code] = c;
    });
    return map;
  }, [defectCodes]);

  const otherLookup = useMemo(() => {
    const map = {};
    (sheet.other_notes || []).forEach((o) => {
      if (o?.code) map[o.code] = o.name;
    });
    return map;
  }, [sheet.other_notes]);

  // All defect codes used across any slot in the active sheet
  const usedInSheetSet = useMemo(() => {
    const set = new Set();
    (sheet.slots || []).forEach((sl) => {
      Object.entries(sl.defects || {}).forEach(([code, qty]) => {
        if (Number(qty || 0) > 0) set.add(code);
      });
    });
    return set;
  }, [sheet.slots]);

  const filteredDefectCodes = useMemo(() => {
    const q = defectSearch.trim().toLowerCase();
    return activeDefectCodes.filter((c) => {
      if (q) {
        const hit =
          c.defect_code.toLowerCase().includes(q) ||
          c.name_th.toLowerCase().includes(q) ||
          c.name_zh.toLowerCase().includes(q) ||
          c.name_en.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (activeCategory === 'used') return usedInSheetSet.has(c.defect_code);
      if (activeCategory !== 'all') return getDefectCategory(c.defect_code) === activeCategory;
      return true;
    });
  }, [activeDefectCodes, defectSearch, activeCategory, usedInSheetSet]);

  const totals = useMemo(() => computeTotals(sheet.slots), [sheet.slots]);
  const totalPct = totals.totalQty > 0 ? (totals.totalDef / totals.totalQty) * 100 : null;
  const warnLimit = Number(sheet.warn_pct ?? 3);

  const triggerPrintSingle = () => {
    const prepared = {
      ...latestSheetRef.current,
      total_inspected: totals.totalQty,
      total_defects: totals.totalDef,
    };
    setPrintLang(null);
    setPrintSheets([prepared]);
    setTimeout(() => window.print(), 150);
  };

  const triggerPrintFromPreview = (targetSheet, modalLang) => {
    setPrintLang(modalLang || lang);
    setPrintSheets([targetSheet]);
    setTimeout(() => window.print(), 150);
  };

  const handlePreviewCurrentSheet = () => {
    setPreviewLoading(false);
    setPreviewSheet({
      ...latestSheetRef.current,
      total_inspected: totals.totalQty,
      total_defects: totals.totalDef,
    });
  };

  const handlePreviewFromHistory = async (row) => {
    setPreviewLoading(true);
    setPreviewSheet(null);
    try {
      const res = await iqsApi.getSheet({
        line: lineCode,
        date: row.prod_date,
        shift: row.shift,
        sheetNo: Number(row.sheet_no),
      });
      if (res?.data?.sheet) {
        setPreviewSheet(res.data.sheet);
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const triggerPrintDay = async () => {
    try {
      const res = await iqsApi.getDaySheets({ line: lineCode, date: prodDate });
      const list = res?.data?.sheets || [];
      if (!list.length) return;
      setPrintLang(null);
      setPrintSheets(list);
      setTimeout(() => window.print(), 180);
    } catch {
      // handled by apiClient
    }
  };

  const handleExportCurrentSheetExcel = () => {
    const prepared = {
      ...latestSheetRef.current,
      total_inspected: totals.totalQty,
      total_defects: totals.totalDef,
    };
    exportIqsDetailExcel({
      lineCode,
      sheets: [prepared],
      defectCodes,
    });
  };

  const handleOpenFromHistory = (row) => {
    setProdDate(row.prod_date);
    setShift(row.shift);
    setSheetNo(Number(row.sheet_no));
    setActiveTab('entry');
  };

  const slotLabels = shift === 'NIGHT' ? SLOTS_NIGHT : SLOTS_DAY;
  const currentSlot = sheet.slots[activeSlot] || createBlankSlots(shift)[activeSlot];
  const currentSlotDefects = Object.entries(currentSlot.defects || {}).filter(([, v]) => Number(v) > 0);
  const currentSlotPct = currentSlot.qty_inspected > 0
    ? ((currentSlot.defect_total || 0) / currentSlot.qty_inspected) * 100
    : null;

  const nowInfo = getCurrentShiftInfo();
  const liveSlotIdx = prodDate === nowInfo.date && shift === nowInfo.shift ? nowInfo.slotIndex : -1;

  const statusStyles = {
    saved: { text: t.statusSaved, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' },
    saving: { text: t.statusSaving, cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800' },
    dirty: { text: t.statusDirty, cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' },
    error: { text: t.statusError, cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' },
  };
  const effectiveSaveStatus = isProcessView ? (processStatus.saveStatus || 'saved') : saveStatus;
  const effectiveLoading = isProcessView ? Boolean(processStatus.loading) : loadingSheet;
  const statusBadge = statusStyles[effectiveSaveStatus] || statusStyles.saved;
  const headerDocNo = isProcessView
    ? (processStatus.docNo || currentLineDef.docNo)
    : (sheet.doc_no || lineMeta.docNo);

  const resolveDefectLabel = (code) =>
    codeLookup[code] ? getDefectName(codeLookup[code], lang) : otherLookup[code] || code;

  const renderTimelineRows = (closeOnSelect = false) => (
    <div className="divide-y divide-slate-100 dark:divide-slate-700/70 max-h-[380px] overflow-y-auto">
      {sheet.slots.map((sl, idx) => {
        const q = Number(sl.qty_inspected || 0);
        const d = Number(sl.defect_total || 0);
        const p = q > 0 ? (d / q) * 100 : null;
        const over = p !== null && p > warnLimit;
        const selected = idx === activeSlot;
        const isLive = idx === liveSlotIdx;
        const entries = Object.entries(sl.defects || {}).filter(([, v]) => Number(v) > 0);

        return (
          <button
            key={sl.slot_label || idx}
            type="button"
            onClick={() => {
              setActiveSlot(idx);
              if (closeOnSelect) setMobileDrawerOpen(false);
            }}
            className={`w-full text-left px-3 py-2 flex items-start justify-between gap-2 transition-colors ${
              selected
                ? 'bg-red-50/90 dark:bg-red-950/30 border-l-4 border-red-600'
                : 'hover:bg-slate-50 dark:hover:bg-slate-700/40 border-l-4 border-transparent'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                  {slotLabels[idx]}
                </span>
                {isLive && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
              </div>
              {entries.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {entries.map(([code, cnt]) => (
                    <span
                      key={code}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[10px]"
                    >
                      {code}×{cnt}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {q > 0 ? q : '–'} <span className="text-slate-400">/</span>{' '}
                <span className={d > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}>
                  {d > 0 ? d : '–'}
                </span>
              </div>
              <div className={`text-[11px] ${over ? 'font-bold text-rose-600 dark:text-rose-400' : 'text-slate-500'}`}>
                {p !== null ? `${p.toFixed(1)}%` : '–'}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="w-full space-y-2.5 pb-20 md:pb-6">
      {/* Unified 2-Row Fixed-Anchor Shell Header */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        {/* Row 1: Fixed Title + DocNo + Status | Language Switcher */}
        <div className="px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white dark:bg-blue-600 flex items-center justify-center shrink-0">
              <CheckCircle2 size={18} />
            </div>
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h1 className="text-sm md:text-base font-bold text-slate-900 dark:text-white whitespace-nowrap">
                IQS Inspection
              </h1>
              <span className="hidden sm:inline-block text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {headerDocNo}
              </span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap ${statusBadge.cls}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                <span>{effectiveLoading ? '...' : statusBadge.text}</span>
              </span>
            </div>
          </div>

          {/* Guide Button & Trilingual Switcher (Always pinned top-right) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title={lang === 'zh' ? '使用指南与 UAT 清单' : lang === 'en' ? 'User Guide & UAT Checklist' : 'คู่มือการใช้งานและรายการตรวจรับ UAT'}
            >
              <HelpCircle size={15} className="text-blue-600 dark:text-blue-400" />
              <span className="hidden sm:inline">{lang === 'zh' ? '使用指南' : lang === 'en' ? 'User Guide' : 'คู่มือการใช้งาน'}</span>
              <span className="sm:hidden">{lang === 'zh' ? '指南' : lang === 'en' ? 'Guide' : 'คู่มือ'}</span>
            </button>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
              {[
                { code: 'th', label: 'ไทย' },
                { code: 'zh', label: '中文' },
                { code: 'en', label: 'EN' },
              ].map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleLangChange(item.code)}
                  className={`h-8 px-2.5 rounded-md text-xs font-semibold transition-colors ${
                    lang === item.code
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: View Tabs Left | 5-Line Switcher Right (Single-row aligned on tablet portrait & landscape) */}
        <div className="px-2.5 sm:px-4 py-1.5 sm:py-2 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Unified View Tabs (Compact on tablet portrait to stay aligned on 1 row with 5-Line Switcher) */}
          <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('entry')}
              className={`h-8 xl:h-9 px-2 sm:px-2.5 xl:px-3 rounded-md text-xs xl:text-sm font-semibold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'entry'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ClipboardCheck size={14} className="shrink-0" />
              <span>{t.tabEntry}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className={`h-8 xl:h-9 px-2 sm:px-2.5 xl:px-3 rounded-md text-xs xl:text-sm font-semibold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'stats'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 size={14} className="shrink-0" />
              <span className="xl:hidden">{lang === 'zh' ? '统计' : lang === 'en' ? 'Stats' : 'สถิติ'}</span>
              <span className="hidden xl:inline">{t.tabStats}</span>
            </button>
            {showMasterTab && (
              <button
                type="button"
                onClick={() => setActiveTab('master')}
                className={`h-8 xl:h-9 px-2 sm:px-2.5 xl:px-3 rounded-md text-xs xl:text-sm font-semibold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap transition-colors ${
                  activeTab === 'master'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Settings2 size={14} className="shrink-0" />
                <span>{lang === 'zh' ? '设置' : lang === 'en' ? 'Settings' : 'ตั้งค่า'}</span>
              </button>
            )}
          </div>

          <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 shrink-0 lg:hidden" aria-hidden="true" />

          {/* 5-Line Tab Strip */}
          <div className="flex items-center gap-1 shrink-0">
            {ALL_LINES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLineCode(l.code)}
                className={`h-8 xl:h-9 px-2 sm:px-2.5 xl:px-3.5 rounded-lg text-xs xl:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  lineCode === l.code
                    ? 'bg-slate-900 text-white dark:bg-blue-600 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {lineCode === 'PAINT' && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            <span className="hidden sm:inline">
              {lang === 'zh' ? '喷涂线记录模式:' : lang === 'en' ? 'Paint Line Entry Mode:' : 'โหมดบันทึกข้อมูลไลน์ Paint:'}
            </span>
            <span className="sm:hidden">
              {lang === 'zh' ? '喷涂模式:' : lang === 'en' ? 'Paint Mode:' : 'โหมด Paint:'}
            </span>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setPaintMode('tally')}
              className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors ${
                paintMode === 'tally'
                  ? 'bg-slate-900 text-white dark:bg-blue-600 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'zh' ? '100%不良计数' : lang === 'en' ? '100% Defect Count' : 'นับ Defect 100%'}
            </button>
            <button
              type="button"
              onClick={() => setPaintMode('process')}
              className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors ${
                paintMode === 'process'
                  ? 'bg-slate-900 text-white dark:bg-blue-600 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'zh' ? '膜厚测量 (图纸)' : lang === 'en' ? 'Thickness (Drawing)' : 'วัดความหนาสี (Drawing)'}
            </button>
          </div>
        </div>
      )}

      {isProcessView ? (
        <IqsProcessWorkspace
          processCode={lineCode}
          initialTemplateId={qrTemplateId}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onStatusChange={setProcessStatus}
          lang={lang}
        />
      ) : (
        <>
          {activeTab === 'entry' && (
        <div className="space-y-3">
          {/* Compact Context Strip */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{prodDate}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 font-medium whitespace-nowrap">
                    {shift === 'NIGHT' ? t.shiftNightShort : t.shiftDayShort} · #{sheetNo}
                  </span>
                </div>
                <div className="text-xs truncate">
                  <span className={`font-semibold ${sheet.model_no ? 'text-blue-700 dark:text-blue-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {t.modelNo}: {sheet.model_no || t.selectModelHint}
                  </span>
                  {sheet.po_no && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                      PO: {sheet.po_no}
                    </span>
                  )}
                  {sheet.inspectors && (
                    <span className="text-slate-500 dark:text-slate-400"> · {sheet.inspectors}</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setHeaderExpanded((v) => !v)}
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1 whitespace-nowrap"
                >
                  {headerExpanded ? <Check size={13} /> : <SlidersHorizontal size={13} />}
                  <span>{headerExpanded ? t.collapseHeader : t.editHeader}</span>
                </button>
                <button
                  type="button"
                  onClick={() => persistSheet(latestSheetRef.current)}
                  disabled={saveStatus === 'saving'}
                  className="hidden sm:inline-flex h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold items-center gap-1.5 whitespace-nowrap"
                >
                  <Save size={13} />
                  <span>{t.saveNow}</span>
                </button>
              </div>
            </div>

            {headerExpanded && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.prodDate}</label>
                  <input
                    type="date"
                    value={prodDate}
                    onChange={(e) => setProdDate(e.target.value || initialNow.date)}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.shift}</label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="DAY">{t.shiftDay}</option>
                    <option value="NIGHT">{t.shiftNight}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.sheetNo}</label>
                  <select
                    value={sheetNo}
                    onChange={(e) => setSheetNo(Number(e.target.value))}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-mono"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>#{n}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1 lg:col-span-1">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.modelNo}</label>
                  <ModelCombobox
                    models={models}
                    value={sheet.model_no}
                    onChange={(v) => mutateSheet((prev) => ({ ...prev, model_no: v }))}
                    placeholder={t.modelPlaceholder}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.poNo}</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={sheet.po_no || ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      mutateSheet((prev) => ({ ...prev, po_no: v }));
                    }}
                    placeholder={t.poNoPlaceholder}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.inspectors}</label>
                  <input
                    type="text"
                    value={sheet.inspectors}
                    onChange={(e) => {
                      const v = e.target.value;
                      mutateSheet((prev) => ({ ...prev, inspectors: v }));
                    }}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.warnPct}</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={sheet.warn_pct}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(100, Number(e.target.value || 0)));
                      mutateSheet((prev) => ({ ...prev, warn_pct: v }));
                    }}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Mobile Compact KPI Strip */}
          <div className="md:hidden">
            <KpiStrip totals={totals} totalPct={totalPct} warnLimit={warnLimit} t={t} compact />
          </div>

          {/* Main Split-Pane Workspace (Activates at Tablet Landscape md: 768px+) */}
          <div className="md:grid md:grid-cols-12 md:gap-3 lg:gap-4 items-start">
            {/* LEFT PANE: Primary Inspection Pad */}
            <div className="md:col-span-8 min-w-0 space-y-2.5">
              {/* Active Slot & Output Qty Control Bar */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 w-full xl:w-auto min-w-0">
                  <button
                    type="button"
                    disabled={activeSlot <= 0}
                    onClick={() => setActiveSlot((i) => Math.max(0, i - 1))}
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0 disabled:opacity-35 hover:bg-slate-100 dark:hover:bg-slate-700"
                    aria-label="Previous slot"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <div className="flex-1 xl:flex-none min-w-0 h-10 sm:h-11 px-3 sm:px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center gap-2 whitespace-nowrap">
                    {activeSlot === liveSlotIdx && <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />}
                    <span className="font-mono font-bold text-sm truncate">{slotLabels[activeSlot]}</span>
                    <span className="text-xs opacity-85 font-mono shrink-0">({activeSlot + 1}/11)</span>
                  </div>
                  <button
                    type="button"
                    disabled={activeSlot >= 10}
                    onClick={() => setActiveSlot((i) => Math.min(10, i + 1))}
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0 disabled:opacity-35 hover:bg-slate-100 dark:hover:bg-slate-700"
                    aria-label="Next slot"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                {/* Qty Output Controls */}
                <div className="w-full xl:w-auto min-w-0">
                  <div className="sm:hidden text-[11px] text-slate-500 dark:text-slate-400 mb-1">{t.qtyLabel}</div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap shrink-0">{t.qtyLabel}</span>
                    <button
                      type="button"
                      onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) - 1)}
                      className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-bold text-lg active:scale-95"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={currentSlot.qty_inspected}
                      onChange={(e) => handleQtyChange(e.target.value)}
                      className="flex-1 min-w-[56px] xl:flex-none xl:w-24 h-10 sm:h-11 text-center font-mono font-bold text-lg rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) + 1)}
                      className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-bold text-lg active:scale-95"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) + 10)}
                      className="h-10 w-11 sm:h-11 sm:w-12 shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-mono font-semibold text-xs active:scale-95"
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) + 50)}
                      className="h-10 w-11 sm:h-11 sm:w-12 shrink-0 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-mono font-semibold text-xs active:scale-95"
                    >
                      +50
                    </button>
                  </div>
                </div>
              </div>

              {/* Search + Category Filter + Inline +/- Defect Grid */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={defectSearch}
                    onChange={(e) => setDefectSearch(e.target.value)}
                    placeholder={t.searchDefectPh}
                    className="w-full h-10 pl-9 pr-20 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm truncate"
                  />
                  {defectSearch && (
                    <button
                      type="button"
                      onClick={() => setDefectSearch('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 px-2 rounded text-xs text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1 whitespace-nowrap"
                    >
                      <X size={13} />
                      <span>{t.clearSearch}</span>
                    </button>
                  )}
                </div>

                {/* Category Filter Pills */}
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {DEFECT_CATEGORIES.map((cat) => {
                    const selected = activeCategory === cat.key;
                    const suffix = cat.key === 'used' && usedInSheetSet.size > 0 ? ` (${usedInSheetSet.size})` : '';
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setActiveCategory(cat.key)}
                        className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold border transition-colors ${
                          selected
                            ? 'bg-slate-900 border-slate-900 text-white dark:bg-blue-600 dark:border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {(cat.label[lang] || cat.label.th) + suffix}
                      </button>
                    );
                  })}
                </div>

                {/* Defect Cards Grid */}
                {filteredDefectCodes.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                    {filteredDefectCodes.map((c) => {
                      const count = Number((currentSlot.defects || {})[c.defect_code] || 0);
                      const has = count > 0;
                      return (
                        <div
                          key={c.defect_code}
                          role="button"
                          tabIndex={0}
                          onClick={() => adjustDefectCount(c.defect_code, 1)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              adjustDefectCount(c.defect_code, 1);
                            }
                          }}
                          className={`select-none cursor-pointer h-[60px] px-2.5 rounded-lg border flex items-center justify-between gap-2 transition-all active:scale-[0.98] ${
                            has
                              ? 'border-red-500 bg-red-50/85 dark:bg-red-950/35 shadow-2xs'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 hover:border-slate-400'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className={`shrink-0 w-8 h-6 rounded flex items-center justify-center font-mono font-bold text-xs ${has ? 'bg-red-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                              {c.defect_code}
                            </span>
                            <span className="min-w-0 text-[13px] font-medium text-slate-800 dark:text-slate-100 leading-tight line-clamp-2">
                              {getDefectName(c, lang)}
                            </span>
                          </div>

                          {has && (
                            <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => adjustDefectCount(c.defect_code, -1)}
                                className="w-9 h-9 rounded-md bg-white dark:bg-slate-800 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 hover:bg-red-100 flex items-center justify-center active:scale-95"
                                aria-label={`Decrease ${c.defect_code}`}
                              >
                                <Minus size={14} />
                              </button>
                              <span className="min-w-[30px] h-9 px-1.5 rounded-md bg-red-600 text-white text-sm font-mono font-bold flex items-center justify-center tabular-nums">
                                {count}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-400">{t.noMatchingDefects}</div>
                )}

                {/* Custom "Other" Defect Bar */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                  <form onSubmit={handleAddOtherDefect} className="flex gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={newOtherName}
                      onChange={(e) => setNewOtherName(e.target.value)}
                      placeholder={t.otherPh}
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
                    />
                    <button
                      type="submit"
                      className="h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1 shrink-0"
                    >
                      <Plus size={14} />
                      <span>{t.addOther}</span>
                    </button>
                  </form>

                  {sheet.other_notes?.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                      {sheet.other_notes.map((oth) => {
                        const count = Number((currentSlot.defects || {})[oth.code] || 0);
                        const has = count > 0;
                        return (
                          <div
                            key={oth.code}
                            role="button"
                            tabIndex={0}
                            onClick={() => adjustDefectCount(oth.code, 1)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                adjustDefectCount(oth.code, 1);
                              }
                            }}
                            className={`select-none cursor-pointer h-[52px] px-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                              has
                                ? 'border-red-500 bg-red-50 dark:bg-red-950/35'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className={`shrink-0 h-6 px-1.5 rounded flex items-center justify-center font-mono text-[11px] font-bold ${has ? 'bg-red-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>{oth.code}</span>
                              <span className="min-w-0 text-xs font-medium text-slate-800 dark:text-slate-100 leading-tight line-clamp-2">{oth.name}</span>
                            </div>
                            {has && (
                              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => adjustDefectCount(oth.code, -1)}
                                  className="w-8 h-8 rounded bg-white dark:bg-slate-800 border border-red-300 text-red-700 flex items-center justify-center"
                                >
                                  <Minus size={13} />
                                </button>
                                <span className="min-w-[24px] h-8 px-1 rounded bg-red-600 text-white text-xs font-mono font-bold flex items-center justify-center">
                                  {count}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Inline Contextual Active Slot Summary & Nut Locations */}
              {(currentSlotDefects.length > 0 || currentSlot.loc_03 || currentSlot.loc_04) && (
                <div className="md:hidden bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {t.slotActiveDefects} · {slotLabels[activeSlot]}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentSlotDefects.map(([code, cnt]) => (
                      <div
                        key={code}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs"
                      >
                        <span className="font-mono font-bold">{code}</span>
                        <span className="max-w-[140px] truncate">{resolveDefectLabel(code)}</span>
                        <button
                          type="button"
                          onClick={() => adjustDefectCount(code, -1)}
                          className="w-6 h-6 rounded bg-white dark:bg-slate-800 border border-slate-300 flex items-center justify-center"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="font-mono font-bold text-red-700 dark:text-red-300">{cnt}</span>
                        <button
                          type="button"
                          onClick={() => adjustDefectCount(code, 1)}
                          className="w-6 h-6 rounded bg-white dark:bg-slate-800 border border-slate-300 flex items-center justify-center"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <ContextualNutLocations
                    currentSlot={currentSlot}
                    onChangeLoc={(field, val) => mutateCurrentSlot((sl) => ({ ...sl, [field]: val }))}
                    t={t}
                  />
                </div>
              )}
            </div>

            {/* RIGHT PANE (Desktop/Tablet Landscape Sticky): KPI + Active Slot + 11-Slot Timeline + Actions */}
            <div className="hidden md:block md:col-span-4 min-w-0 md:sticky md:top-3 space-y-2.5">
              <KpiStrip totals={totals} totalPct={totalPct} warnLimit={warnLimit} t={t} compact />

              {/* Active Slot Defect Summary & Contextual Nut Locations */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {t.slotActiveDefects} · <span className="font-mono text-red-600">{slotLabels[activeSlot]}</span>
                  </h3>
                  <span className="font-mono text-xs text-slate-500">
                    {currentSlot.qty_inspected || 0} / {currentSlot.defect_total || 0} NG
                  </span>
                </div>

                {currentSlotDefects.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {currentSlotDefects.map(([code, cnt]) => (
                      <div
                        key={code}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="font-mono font-bold text-red-600 dark:text-red-400 shrink-0">{code}</span>
                          <span className="truncate text-slate-800 dark:text-slate-100">{resolveDefectLabel(code)}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustDefectCount(code, -1)}
                            className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 flex items-center justify-center hover:bg-slate-100"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="min-w-[22px] text-center font-mono font-bold tabular-nums">{cnt}</span>
                          <button
                            type="button"
                            onClick={() => adjustDefectCount(code, 1)}
                            className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 flex items-center justify-center hover:bg-slate-100"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-1">{t.noSlotDefects}</p>
                )}

                <ContextualNutLocations
                  currentSlot={currentSlot}
                  onChangeLoc={(field, val) => mutateCurrentSlot((sl) => ({ ...sl, [field]: val }))}
                  t={t}
                />
              </div>

              {/* Compact 11-Slot Hourly Timeline */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100">
                  {t.hourlyTimeline}
                </div>
                {renderTimelineRows(false)}
              </div>

              {/* Export / Print / Reset Actions */}
              <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <SheetActionButtons
                  onPreview={handlePreviewCurrentSheet}
                  onPrintSingle={triggerPrintSingle}
                  onPrintDay={triggerPrintDay}
                  onExportExcel={handleExportCurrentSheetExcel}
                  onReset={handleResetSheet}
                  armedReset={armedReset}
                  t={t}
                />
              </div>
            </div>
          </div>

          {/* Mobile Sticky Bottom Action Bar (Hidden on Tablet Landscape md:+ where Right Pane is sticky) */}
          <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-700 px-2.5 py-2 flex items-center gap-2 shadow-lg">
            <button
              type="button"
              disabled={activeSlot <= 0}
              onClick={() => setActiveSlot((i) => Math.max(0, i - 1))}
              className="w-11 h-11 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0 disabled:opacity-35"
              aria-label="Previous slot"
            >
              <ChevronLeft size={18} />
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="flex-1 h-11 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 min-w-0"
            >
              <div className="text-left min-w-0">
                <div className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                  {slotLabels[activeSlot]}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {currentSlot.qty_inspected || 0} / {currentSlot.defect_total || 0} NG
                  {currentSlotPct !== null ? ` (${currentSlotPct.toFixed(1)}%)` : ''}
                </div>
              </div>
              <ChevronUp size={16} className="text-slate-500 shrink-0" />
            </button>

            <button
              type="button"
              disabled={activeSlot >= 10}
              onClick={() => setActiveSlot((i) => Math.min(10, i + 1))}
              className="w-11 h-11 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0 disabled:opacity-35"
              aria-label="Next slot"
            >
              <ChevronRight size={18} />
            </button>

            <button
              type="button"
              onClick={() => persistSheet(latestSheetRef.current)}
              disabled={saveStatus === 'saving'}
              className="h-11 px-3.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Save size={15} />
              <span>{t.saveNow}</span>
            </button>
          </div>

          {/* Mobile Slide-Up Drawer (11-Slot Timeline + Print/Export/Reset) */}
          {mobileDrawerOpen && (
            <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={() => setMobileDrawerOpen(false)}>
              <div
                className="bg-white dark:bg-slate-800 rounded-t-2xl max-h-[82vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{t.allSlotsBtn}</span>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center"
                  >
                    <ChevronDown size={18} />
                  </button>
                </div>

                <div className="overflow-y-auto flex-1">
                  {renderTimelineRows(true)}
                  <div className="p-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="text-xs font-bold text-slate-500">{t.actionsMore}</div>
                    <SheetActionButtons
                      onPreview={() => { setMobileDrawerOpen(false); handlePreviewCurrentSheet(); }}
                      onPrintSingle={() => { setMobileDrawerOpen(false); triggerPrintSingle(); }}
                      onPrintDay={() => { setMobileDrawerOpen(false); triggerPrintDay(); }}
                      onExportExcel={() => { setMobileDrawerOpen(false); handleExportCurrentSheetExcel(); }}
                      onReset={handleResetSheet}
                      armedReset={armedReset}
                      t={t}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && (
        <IqsAnalyticsTab
          lineCode={lineCode}
          lang={lang}
          onOpenSheet={handleOpenFromHistory}
          onPreviewSheet={handlePreviewFromHistory}
        />
      )}

      {activeTab === 'master' && canManageMaster && (
        <IqsDefectMasterTab
          lineCode={lineCode}
          lang={lang}
          defectCodes={defectCodes}
          onUpdated={(nextCodes) => setDefectCodes(nextCodes)}
        />
      )}

      <IqsPaperPreviewModal
        sheet={previewSheet}
        loading={previewLoading}
        defectCodes={defectCodes}
        initialLang={lang}
        onClose={() => { setPreviewSheet(null); setPreviewLoading(false); }}
        onPrint={triggerPrintFromPreview}
        onEdit={(s) => { setPreviewSheet(null); handleOpenFromHistory(s); }}
      />

      <IqsPrintView sheets={printSheets} defectCodes={defectCodes} lang={printLang || lang} />
        </>
      )}

      <IqsGuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
