import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  CheckCircle2, Search, X, Plus, Printer, Download, RotateCcw,
  Save, ChevronRight, MinusCircle, BarChart3, ClipboardCheck, Settings2
} from 'lucide-react';
import { useAuth } from '../../../shared/contexts/AuthContext';
import { iqsApi } from '../../../shared/services/iqsApi';
import {
  LINE_META, IQS_TEXT, SLOTS_DAY, SLOTS_NIGHT,
  getCurrentShiftInfo, createBlankSlots, getDefectName
} from '../utils/iqsI18n';
import { exportIqsDetailExcel } from '../utils/exportIqsDetailExcel';
import IqsPrintView from '../components/IqsPrintView';
import IqsAnalyticsTab from '../components/IqsAnalyticsTab';
import IqsDefectMasterTab from '../components/IqsDefectMasterTab';

function makeBlankSheetState(lineCode, date, shift, sheetNo, defaultInspector = '') {
  const meta = LINE_META[lineCode] || LINE_META.ASSEMBLY;
  return {
    line_code: lineCode,
    doc_no: meta.docNo,
    prod_date: date,
    shift,
    sheet_no: sheetNo,
    model_no: '',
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

export default function IqsInspectionPage() {
  const { user } = useAuth();
  const defaultInspector = user?.fullname || user?.username || '';
  const initialNow = useMemo(() => getCurrentShiftInfo(), []);

  const [lineCode, setLineCode] = useState('ASSEMBLY');
  const [lang, setLang] = useState(() => localStorage.getItem('iqs_lang') || 'th');
  const [activeTab, setActiveTab] = useState('entry');

  // Active sheet selector
  const [prodDate, setProdDate] = useState(initialNow.date);
  const [shift, setShift] = useState(initialNow.shift);
  const [sheetNo, setSheetNo] = useState(1);
  const [activeSlot, setActiveSlot] = useState(initialNow.slotIndex);

  // Master data
  const [defectCodes, setDefectCodes] = useState([]);
  const [models, setModels] = useState([]);
  const [canManageMaster, setCanManageMaster] = useState(false);

  // Active sheet state
  const [sheet, setSheet] = useState(() =>
    makeBlankSheetState('ASSEMBLY', initialNow.date, initialNow.shift, 1, defaultInspector)
  );
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved'); // saved | saving | dirty | error
  const [minusMode, setMinusMode] = useState(false);
  const [defectSearch, setDefectSearch] = useState('');
  const [newOtherName, setNewOtherName] = useState('');
  const [armedReset, setArmedReset] = useState(false);
  const [printSheets, setPrintSheets] = useState([]);

  const saveTimerRef = useRef(null);
  const resetArmTimerRef = useRef(null);
  const latestSheetRef = useRef(sheet);
  latestSheetRef.current = sheet;

  const t = IQS_TEXT[lang] || IQS_TEXT.th;
  const lineMeta = LINE_META[lineCode] || LINE_META.ASSEMBLY;

  const handleLangChange = (nextLang) => {
    setLang(nextLang);
    localStorage.setItem('iqs_lang', nextLang);
  };

  // Load master codes & FG models on line change
  useEffect(() => {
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
  }, [lineCode]);

  // Load active sheet whenever key changes
  useEffect(() => {
    let cancelled = false;
    clearTimeout(saveTimerRef.current);
    setLoadingSheet(true);
    setArmedReset(false);

    iqsApi.getSheet({ line: lineCode, date: prodDate, shift, sheetNo }).then((res) => {
      if (cancelled) return;
      const srv = res?.data?.sheet;
      if (srv) {
        setSheet(srv);
      } else {
        setSheet(makeBlankSheetState(lineCode, prodDate, shift, sheetNo, defaultInspector));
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
  }, [lineCode, prodDate, shift, sheetNo, defaultInspector]);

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
        inspectors: payload.inspectors,
        warn_pct: payload.warn_pct,
        other_notes: payload.other_notes,
        slots: payload.slots,
        total_inspected: totalQty,
        total_defects: totalDef,
      });
      if (res?.success) {
        setSaveStatus('saved');
      } else {
        setSaveStatus('error');
      }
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

  const handleDefectTap = (code) => {
    mutateCurrentSlot((sl) => {
      const curDefs = { ...(sl.defects || {}) };
      const nextVal = Number(curDefs[code] || 0) + (minusMode ? -1 : 1);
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

  const filteredDefectCodes = useMemo(() => {
    const q = defectSearch.trim().toLowerCase();
    if (!q) return activeDefectCodes;
    return activeDefectCodes.filter((c) =>
      c.defect_code.toLowerCase().includes(q) ||
      c.name_th.toLowerCase().includes(q) ||
      c.name_zh.toLowerCase().includes(q) ||
      c.name_en.toLowerCase().includes(q)
    );
  }, [activeDefectCodes, defectSearch]);

  const totals = useMemo(() => computeTotals(sheet.slots), [sheet.slots]);
  const totalPct = totals.totalQty > 0 ? (totals.totalDef / totals.totalQty) * 100 : null;
  const warnLimit = Number(sheet.warn_pct ?? 3);

  const topSheetDefects = useMemo(() => {
    const agg = {};
    (sheet.slots || []).forEach((sl) => {
      Object.entries(sl.defects || {}).forEach(([code, qty]) => {
        const n = Number(qty || 0);
        if (n > 0) agg[code] = (agg[code] || 0) + n;
      });
    });
    return Object.entries(agg)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8);
  }, [sheet.slots]);

  const triggerPrintSingle = () => {
    const prepared = {
      ...latestSheetRef.current,
      total_inspected: totals.totalQty,
      total_defects: totals.totalDef,
    };
    setPrintSheets([prepared]);
    setTimeout(() => window.print(), 150);
  };

  const triggerPrintDay = async () => {
    try {
      const res = await iqsApi.getDaySheets({ line: lineCode, date: prodDate });
      const list = res?.data?.sheets || [];
      if (!list.length) return;
      setPrintSheets(list);
      setTimeout(() => window.print(), 180);
    } catch {
      // keep silent; API client surfaces toast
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

  const currentSlot = sheet.slots[activeSlot] || createBlankSlots(shift)[activeSlot];
  const slotLabels = shift === 'NIGHT' ? SLOTS_NIGHT : SLOTS_DAY;
  const nowInfo = getCurrentShiftInfo();
  const liveSlotIdx = prodDate === nowInfo.date && shift === nowInfo.shift ? nowInfo.slotIndex : -1;

  const statusBadge = {
    saved: { text: t.statusSaved, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' },
    saving: { text: t.statusSaving, cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800' },
    dirty: { text: t.statusDirty, cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' },
    error: { text: t.statusError, cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' },
  }[saveStatus];

  return (
    <div className="w-full max-w-[1440px] mx-auto space-y-4 pb-8">
      {/* Slim Workspace Header */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-300 flex items-center justify-center shrink-0">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">{t.pageTitle}</h1>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                {sheet.doc_no || lineMeta.docNo}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.pageSubtitle}</p>
          </div>
        </div>

        {/* Right Controls: Line Switcher + Language + Tab Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Line Selector */}
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700">
            {['ASSEMBLY', 'PAINT'].map((lc) => (
              <button
                key={lc}
                type="button"
                onClick={() => setLineCode(lc)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  lineCode === lc
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {lc === 'ASSEMBLY' ? 'Assembly' : 'Paint'}
              </button>
            ))}
          </div>

          {/* Trilingual Switcher */}
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700">
            {[
              { code: 'th', label: 'ไทย' },
              { code: 'zh', label: '中文' },
              { code: 'en', label: 'EN' },
            ].map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => handleLangChange(item.code)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  lang === item.code
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Navigation Tabs */}
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActiveTab('entry')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                activeTab === 'entry'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ClipboardCheck size={14} />
              <span>{t.tabEntry}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                activeTab === 'stats'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <BarChart3 size={14} />
              <span>{t.tabStats}</span>
            </button>
            {canManageMaster && (
              <button
                type="button"
                onClick={() => setActiveTab('master')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                  activeTab === 'master'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Settings2 size={14} />
                <span>{t.tabMaster}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {activeTab === 'entry' && (
        <div className="space-y-4">
          {/* Header Fields Card */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.prodDate}</label>
                <input
                  type="date"
                  value={prodDate}
                  onChange={(e) => setProdDate(e.target.value || initialNow.date)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.shift}</label>
                <select
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="DAY">{t.shiftDay}</option>
                  <option value="NIGHT">{t.shiftNight}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.sheetNo}</label>
                <select
                  value={sheetNo}
                  onChange={(e) => setSheetNo(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-mono"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>#{n}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.modelNo}</label>
                <input
                  type="text"
                  list="iqs-fg-models"
                  value={sheet.model_no}
                  onChange={(e) => {
                    const v = e.target.value;
                    mutateSheet((prev) => ({ ...prev, model_no: v }));
                  }}
                  placeholder={t.modelPlaceholder}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
                <datalist id="iqs-fg-models">
                  {models.map((m) => (
                    <option key={m.part_no} value={m.part_no}>
                      {m.sku ? `${m.sku} — ${m.part_description || ''}` : m.part_description || ''}
                    </option>
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.inspectors}</label>
                <input
                  type="text"
                  value={sheet.inspectors}
                  onChange={(e) => {
                    const v = e.target.value;
                    mutateSheet((prev) => ({ ...prev, inspectors: v }));
                  }}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.warnPct}</label>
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
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
                />
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <div className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-xs font-medium ${statusBadge.cls}`}>
                <span className="w-2 h-2 rounded-full bg-current" />
                <span>{loadingSheet ? '...' : statusBadge.text}</span>
              </div>
              <button
                type="button"
                onClick={() => persistSheet(latestSheetRef.current)}
                disabled={saveStatus === 'saving'}
                className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Save size={14} />
                <span>{t.saveNow}</span>
              </button>
            </div>
          </div>

          {/* 3 Neutral KPI Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 md:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.totalInspected}</div>
              <div className="text-xl md:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {totals.totalQty.toLocaleString()}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 md:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.totalDefects}</div>
              <div className="text-xl md:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {totals.totalDef.toLocaleString()}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 md:p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.defectPct}</div>
              <div className={`text-xl md:text-3xl font-bold font-mono tabular-nums mt-0.5 ${totalPct !== null && totalPct > warnLimit ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                {totalPct !== null ? `${totalPct.toFixed(1)}%` : '–'}
              </div>
            </div>
          </div>

          {/* Hourly Entry Card */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.slotSectionTitle}</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">{t.slotSectionHint}</span>
            </div>

            {/* 11 Hourly Slot Tabs */}
            <div className="flex gap-2 overflow-x-auto pb-1.5">
              {slotLabels.map((label, idx) => {
                const sl = sheet.slots[idx] || { qty_inspected: 0, defect_total: 0 };
                const selected = idx === activeSlot;
                const isLive = idx === liveSlotIdx;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setActiveSlot(idx)}
                    className={`relative shrink-0 min-w-[116px] text-left px-3 py-2 rounded-lg border transition-colors ${
                      selected
                        ? 'bg-red-600 border-red-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {isLive && (
                      <span
                        className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                          selected ? 'bg-white' : 'bg-emerald-500'
                        }`}
                      />
                    )}
                    <div className="font-mono text-xs font-bold">{label}</div>
                    <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${selected ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'}`}>
                      {sl.qty_inspected || 0} / {sl.defect_total || 0} NG
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Qty Controls + Mode Bar */}
            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {t.qtyLabel} ({slotLabels[activeSlot]})
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) - 1)}
                    className="h-12 min-w-[48px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-bold text-lg active:scale-95"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={currentSlot.qty_inspected}
                    onChange={(e) => handleQtyChange(e.target.value)}
                    className="w-28 h-12 text-center font-mono font-bold text-xl rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) + 1)}
                    className="h-12 min-w-[48px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-bold text-lg active:scale-95"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQtyChange((currentSlot.qty_inspected || 0) + 10)}
                    className="h-12 min-w-[52px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-mono font-semibold text-sm active:scale-95"
                  >
                    +10
                  </button>
                </div>
              </div>

              <div className="flex-1" />

              <button
                type="button"
                aria-pressed={minusMode}
                onClick={() => setMinusMode((m) => !m)}
                className={`h-12 px-4 rounded-lg border text-sm font-semibold flex items-center gap-1.5 transition-colors ${
                  minusMode
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                }`}
              >
                <MinusCircle size={16} />
                <span>{t.minusMode}</span>
              </button>

              <button
                type="button"
                disabled={activeSlot >= 10}
                onClick={() => setActiveSlot((i) => Math.min(10, i + 1))}
                className="h-12 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-40"
              >
                <span>{t.nextSlot}</span>
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Defect Search Bar */}
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={defectSearch}
                onChange={(e) => setDefectSearch(e.target.value)}
                placeholder={t.searchDefectPh}
                className="w-full h-11 pl-10 pr-24 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-sm"
              />
              {defectSearch && (
                <button
                  type="button"
                  onClick={() => setDefectSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-md text-xs text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1"
                >
                  <X size={14} />
                  <span>{t.clearSearch}</span>
                </button>
              )}
            </div>

            {/* Defect Code Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
              {filteredDefectCodes.map((c) => {
                const count = Number((currentSlot.defects || {})[c.defect_code] || 0);
                const has = count > 0;
                return (
                  <button
                    key={c.defect_code}
                    type="button"
                    onClick={() => handleDefectTap(c.defect_code)}
                    className={`relative min-h-[58px] px-3 py-2.5 pr-11 rounded-lg border text-left flex items-center gap-2.5 transition-all active:scale-[0.98] ${
                      minusMode ? 'border-dashed' : ''
                    } ${
                      has
                        ? minusMode
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30'
                          : 'border-red-500 bg-red-50/80 dark:bg-red-950/30'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 hover:border-slate-400'
                    }`}
                  >
                    <span className="font-mono font-bold text-sm text-slate-700 dark:text-slate-200 shrink-0 w-7">
                      {c.defect_code}
                    </span>
                    <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-snug break-words">
                      {getDefectName(c, lang)}
                    </span>
                    {has && (
                      <span
                        className={`absolute top-1.5 right-1.5 min-w-[26px] h-[26px] px-1.5 rounded-full text-xs font-mono font-bold flex items-center justify-center text-white ${
                          minusMode ? 'bg-rose-600' : 'bg-red-600'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {minusMode ? t.hintMinus : t.hintPlus}
            </p>

            {/* Nut Locations 03 / 04 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-2 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  03
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={currentSlot.loc_03 || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    mutateCurrentSlot((sl) => ({ ...sl, loc_03: v }));
                  }}
                  placeholder={t.loc03Ph}
                  className="flex-1 h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-2 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  04
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={currentSlot.loc_04 || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    mutateCurrentSlot((sl) => ({ ...sl, loc_04: v }));
                  }}
                  placeholder={t.loc04Ph}
                  className="flex-1 h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            {/* Dynamic Custom "Other" Defects */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{t.otherTitle}</div>
              <form onSubmit={handleAddOtherDefect} className="flex gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={newOtherName}
                  onChange={(e) => setNewOtherName(e.target.value)}
                  placeholder={t.otherPh}
                  className="flex-1 h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  className="h-11 px-4 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-xs font-semibold flex items-center gap-1"
                >
                  <Plus size={15} />
                  <span>{t.addOther}</span>
                </button>
              </form>

              {sheet.other_notes?.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {sheet.other_notes.map((oth) => {
                    const count = Number((currentSlot.defects || {})[oth.code] || 0);
                    return (
                      <button
                        key={oth.code}
                        type="button"
                        onClick={() => handleDefectTap(oth.code)}
                        className={`relative min-h-[48px] px-3 py-2 pr-11 rounded-lg border text-left flex items-center gap-2 ${
                          count > 0
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60'
                        }`}
                      >
                        <span className="font-mono text-xs font-bold text-slate-500">{oth.code}</span>
                        <span className="text-sm text-slate-800 dark:text-slate-100 truncate">{oth.name}</span>
                        {count > 0 && (
                          <span className="absolute top-2 right-2 min-w-[24px] h-[24px] px-1.5 rounded-full bg-red-600 text-white text-xs font-mono font-bold flex items-center justify-center">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">{t.otherEmpty}</p>
              )}
            </div>
          </div>

          {/* Paper Form Preview Table + Actions */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.paperTitle}</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={triggerPrintSingle}
                  className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  <span>{t.printSheet}</span>
                </button>
                <button
                  type="button"
                  onClick={triggerPrintDay}
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  <span>{t.printDay}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCurrentSheetExcel}
                  className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download size={14} />
                  <span>{t.exportExcel}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 w-12">{t.thNo}</th>
                    <th className="px-3 py-2.5 w-28">{t.thTime}</th>
                    <th className="px-3 py-2.5 text-right w-24">{t.thQty}</th>
                    <th className="px-3 py-2.5">{t.thDefects}</th>
                    <th className="px-3 py-2.5 text-right w-20">{t.thDefTotal}</th>
                    <th className="px-3 py-2.5 text-right w-20">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {sheet.slots.map((sl, idx) => {
                    const q = Number(sl.qty_inspected || 0);
                    const d = Number(sl.defect_total || 0);
                    const p = q > 0 ? (d / q) * 100 : null;
                    const over = p !== null && p > warnLimit;
                    const entries = Object.entries(sl.defects || {}).filter(([, v]) => Number(v) > 0);

                    return (
                      <tr
                        key={sl.slot_label || idx}
                        onClick={() => setActiveSlot(idx)}
                        className={`cursor-pointer transition-colors ${
                          idx === activeSlot
                            ? 'bg-red-50/70 dark:bg-red-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-700/40'
                        }`}
                      >
                        <td className="px-3 py-2 font-mono text-xs">{idx + 1}</td>
                        <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{slotLabels[idx]}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{q > 0 ? q : '–'}</td>
                        <td className="px-3 py-2">
                          {entries.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {entries.map(([code, cnt]) => {
                                const tip = codeLookup[code]
                                  ? getDefectName(codeLookup[code], lang)
                                  : otherLookup[code] || code;
                                return (
                                  <span
                                    key={code}
                                    title={tip}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                                  >
                                    <b>{code}</b>×{cnt}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-slate-400">–</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{d > 0 ? d : '–'}</td>
                        <td className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${over ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                          {p !== null ? `${p.toFixed(1)}%` : '–'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-slate-900/60 font-bold">
                  <tr>
                    <td className="px-3 py-2.5" colSpan={2}>{t.totalRow}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{totals.totalQty}</td>
                    <td className="px-3 py-2.5"></td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{totals.totalDef}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {totalPct !== null ? `${totalPct.toFixed(1)}%` : '–'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Mini Pareto + Reset */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t.topDefectsTitle}</h2>
            {topSheetDefects.length > 0 ? (
              <div className="space-y-2">
                {topSheetDefects.map(([code, cnt]) => {
                  const maxCnt = topSheetDefects[0][1];
                  const label = codeLookup[code]
                    ? getDefectName(codeLookup[code], lang)
                    : otherLookup[code] || code;
                  return (
                    <div key={code} className="grid grid-cols-[minmax(140px,260px)_1fr_48px] gap-3 items-center text-xs">
                      <div className="truncate">
                        <span className="font-mono font-bold mr-1.5">{code}</span>
                        <span>{label}</span>
                      </div>
                      <div className="h-3 rounded bg-slate-100 dark:bg-slate-900 overflow-hidden">
                        <div className="h-full bg-red-600 rounded" style={{ width: `${(cnt / maxCnt) * 100}%` }} />
                      </div>
                      <div className="text-right font-mono font-semibold tabular-nums">{cnt}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400">{t.noDefectsYet}</p>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleResetSheet}
                className={`h-10 px-4 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  armedReset
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <RotateCcw size={14} />
                <span>{armedReset ? t.resetConfirm : t.resetSheet}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'stats' && (
        <IqsAnalyticsTab lineCode={lineCode} lang={lang} onOpenSheet={handleOpenFromHistory} />
      )}

      {activeTab === 'master' && canManageMaster && (
        <IqsDefectMasterTab
          lineCode={lineCode}
          lang={lang}
          defectCodes={defectCodes}
          onUpdated={(nextCodes) => setDefectCodes(nextCodes)}
        />
      )}

      <IqsPrintView sheets={printSheets} defectCodes={defectCodes} lang={lang} />
    </div>
  );
}
