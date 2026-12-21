import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Download, ImageDown, RefreshCw, TrendingUp, Users, Coins,
  Search, UserCheck, UserX, CalendarOff, UserPlus, UserMinus, Activity
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, ComposedChart, BarChart, Bar,
  PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';
import { toJpeg } from 'html-to-image';
import * as XLSX from 'xlsx';
import { manpowerOpsApi } from '../../../shared/services/manpowerApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import { formatMoney, formatNumber } from '../utils/manpowerHelpers';
import EmployeeKpiModal from './EmployeeKpiModal';

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const STRUCTURE_COLORS = ['#4f46e5', '#10b981', '#06b6d4', '#f59e0b', '#64748b', '#8b5cf6', '#ec4899', '#14b8a6'];

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'rgba(15, 23, 42, 0.94)',
  border: '1px solid rgba(51, 65, 85, 0.8)',
  borderRadius: '10px',
  color: '#f8fafc',
  fontSize: '12px',
  padding: '8px 12px',
  boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.35)',
};

function normalizeDateKey(rawDate) {
  if (!rawDate) return '';
  return String(rawDate).slice(0, 10);
}

function formatThaiShortDate(rawDate) {
  const key = normalizeDateKey(rawDate);
  const parts = key.split('-');
  if (parts.length !== 3) return key;
  const day = parts[2];
  const monthIdx = Number(parts[1]) - 1;
  return `${day} ${THAI_SHORT_MONTHS[monthIdx] || parts[1]}`;
}

function calcWorkdayStats(trend, key) {
  if (!Array.isArray(trend) || trend.length === 0) {
    return { max: 0, min: 0, avg: '0.0' };
  }
  let max = -Infinity;
  let min = Infinity;
  let sum = 0;
  let count = 0;

  for (const d of trend) {
    if (d.Is_Work_Day !== undefined && Number(d.Is_Work_Day) === 0) continue;
    const val = Number(d[key] || 0);
    if (val > max) max = val;
    if (val < min) min = val;
    sum += val;
    count += 1;
  }

  return {
    max: max === -Infinity ? 0 : max,
    min: min === Infinity ? 0 : min,
    avg: count > 0 ? (sum / count).toFixed(1) : '0.0',
  };
}

function getMonthStartIso(dateIso) {
  if (!dateIso || String(dateIso).length < 7) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  }
  return `${String(dateIso).slice(0, 7)}-01`;
}

function ComboXAxisTick({ x, y, payload, workDayMap }) {
  const dateKey = payload?.value || '';
  const isWorkDay = workDayMap.get(dateKey);
  const fill = isWorkDay === 0 ? '#ef4444' : '#64748b';
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={14}
        textAnchor="middle"
        fill={fill}
        fontSize={10}
        fontWeight={isWorkDay === 0 ? 700 : 500}
      >
        {formatThaiShortDate(dateKey)}
      </text>
    </g>
  );
}

function KpiGradientCard({ label, total, stats, badge, gradientClass, Icon }) {
  return (
    <div className={`relative overflow-hidden rounded-xl p-3 text-white shadow-sm ${gradientClass}`}>
      <div className="relative z-10 flex items-center justify-between gap-1">
        <span className="text-[11px] font-bold uppercase tracking-wide opacity-90">{label}</span>
        {badge}
      </div>
      <div className="relative z-10 my-2 text-center text-3xl font-black leading-none tabular-nums">
        {formatNumber(total)}
      </div>
      <div className="relative z-10 grid grid-cols-3 rounded-lg bg-black/15 px-1.5 py-1 text-center text-[10px]">
        <div>
          <div className="opacity-75 uppercase">Max</div>
          <div className="font-bold tabular-nums">{formatNumber(stats.max)}</div>
        </div>
        <div className="border-x border-white/15">
          <div className="opacity-75 uppercase">Min</div>
          <div className="font-bold tabular-nums">{formatNumber(stats.min)}</div>
        </div>
        <div>
          <div className="opacity-75 uppercase">Avg</div>
          <div className="font-bold tabular-nums">{stats.avg}</div>
        </div>
      </div>
      <Icon className="pointer-events-none absolute -bottom-3 -right-3 h-16 w-16 opacity-15" aria-hidden="true" />
    </div>
  );
}

const MOVEMENT_VARIANTS = {
  emerald: {
    card: 'border-2 border-emerald-300 border-t-4 border-t-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-emerald-100/70 dark:border-emerald-700 dark:border-t-emerald-400 dark:from-emerald-950/60 dark:via-slate-900 dark:to-emerald-900/30',
    title: 'text-emerald-700 dark:text-emerald-300',
    value: 'text-emerald-700 dark:text-emerald-300',
    badge: 'bg-emerald-600 text-white dark:bg-emerald-500',
    footer: 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
    icon: 'text-emerald-500',
  },
  rose: {
    card: 'border-2 border-rose-300 border-t-4 border-t-rose-500 bg-gradient-to-br from-rose-50 via-white to-rose-100/70 dark:border-rose-700 dark:border-t-rose-400 dark:from-rose-950/60 dark:via-slate-900 dark:to-rose-900/30',
    title: 'text-rose-700 dark:text-rose-300',
    value: 'text-rose-700 dark:text-rose-300',
    badge: 'bg-rose-600 text-white dark:bg-rose-500',
    footer: 'bg-rose-100/80 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    icon: 'text-rose-500',
  },
};

function MovementCard({ label, value, variant = 'emerald', badgeText, Icon }) {
  const styles = MOVEMENT_VARIANTS[variant] || MOVEMENT_VARIANTS.emerald;
  return (
    <div className={`relative flex flex-col justify-between overflow-hidden rounded-xl p-3 shadow-sm ${styles.card}`}>
      <div className="relative z-10 flex items-center justify-between gap-1">
        <span className={`text-[11px] font-bold uppercase tracking-wide ${styles.title}`}>
          {label}
        </span>
        {badgeText && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs ${styles.badge}`}>
            {badgeText}
          </span>
        )}
      </div>
      <div className={`relative z-10 my-2 text-center text-3xl font-black leading-none tabular-nums ${styles.value}`}>
        {formatNumber(value)}
      </div>
      <div className={`relative z-10 rounded-lg px-2 py-1 text-center text-[10px] font-semibold ${styles.footer}`}>
        In selected range
      </div>
      <Icon className={`pointer-events-none absolute -bottom-3 -right-3 h-16 w-16 opacity-15 ${styles.icon}`} aria-hidden="true" />
    </div>
  );
}

export default function IntegratedAnalysisModal({
  open,
  onClose,
  date,
  initialHcGroup = 'TEAM 1',
  structure,
}) {
  const { showToast } = useToast();
  const captureRef = useRef(null);

  const [startDate, setStartDate] = useState(() => getMonthStartIso(date));
  const [endDate, setEndDate] = useState(() => date);
  const [hcGroup, setHcGroup] = useState(() => initialHcGroup || 'TEAM 1');
  const [line, setLine] = useState('ALL');
  const [activeTab, setActiveTab] = useState('operations'); // operations | kpi | financial

  const [loading, setLoading] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [analysisData, setAnalysisData] = useState(null);
  const [kpiRows, setKpiRows] = useState([]);
  const [kpiSearch, setKpiSearch] = useState('');
  const [selectedKpiEmp, setSelectedKpiEmp] = useState(null);

  // Sync defaults each time modal opens
  useEffect(() => {
    if (!open) return;
    setStartDate(getMonthStartIso(date));
    setEndDate(date);
    setHcGroup(initialHcGroup || 'TEAM 1');
    setLine('ALL');
    setActiveTab('operations');
    setKpiSearch('');
  }, [open, date, initialHcGroup]);

  // Lock body scroll & close on Escape
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const fetchAnalysis = useCallback(async () => {
    if (!open || !startDate || !endDate) return;
    setLoading(true);
    try {
      const [intRes, kpiRes] = await Promise.all([
        manpowerOpsApi.integratedAnalysis({
          startDate,
          endDate,
          line,
          hcGroup,
        }),
        manpowerOpsApi.readKpiSummary({
          startDate,
          endDate,
          hcGroup,
        }),
      ]);
      setAnalysisData(intRes?.data || null);
      setKpiRows(Array.isArray(kpiRes?.data) ? kpiRes.data : []);
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถโหลดข้อมูลวิเคราะห์กำลังคนได้', 'error');
    } finally {
      setLoading(false);
    }
  }, [open, startDate, endDate, line, hcGroup, showToast]);

  useEffect(() => {
    if (!open) return;
    fetchAnalysis();
  }, [open, fetchAnalysis]);

  const hcOptions = useMemo(() => {
    const groups = Array.isArray(structure?.hc_groups) ? structure.hc_groups : ['TEAM 1', 'EXCLUDE'];
    return Array.from(new Set(['TEAM 1', 'ALL', ...groups]));
  }, [structure]);

  const lineOptions = useMemo(() => {
    const lines = Array.isArray(structure?.lines) ? structure.lines : [];
    const fromFinancials = (analysisData?.financials || []).map((f) => f.section_name).filter(Boolean);
    return Array.from(new Set([...lines, ...fromFinancials])).sort();
  }, [structure, analysisData]);

  const summary = analysisData?.summary || {};
  const trendRaw = useMemo(() => (Array.isArray(analysisData?.trend) ? analysisData.trend : []), [analysisData]);
  const financialsRaw = useMemo(() => (Array.isArray(analysisData?.financials) ? analysisData.financials : []), [analysisData]);
  const distributionRaw = useMemo(() => (Array.isArray(analysisData?.distribution) ? analysisData.distribution : []), [analysisData]);

  const trendData = useMemo(() => trendRaw.map((t) => ({
    ...t,
    dateKey: normalizeDateKey(t.log_date),
    Daily_HC: Number(t.Daily_HC || 0),
    Act_Present: Number(t.Act_Present || 0),
    Act_Late: Number(t.Act_Late || 0),
    Act_Absent: Number(t.Act_Absent || 0),
    Act_Leave: Number(t.Act_Leave || 0),
    Is_Work_Day: t.Is_Work_Day !== undefined ? Number(t.Is_Work_Day) : 1,
  })), [trendRaw]);

  const workDayMap = useMemo(() => {
    const map = new Map();
    for (const d of trendData) {
      map.set(d.dateKey, d.Is_Work_Day);
    }
    return map;
  }, [trendData]);

  const hcStats = useMemo(() => calcWorkdayStats(trendData, 'Daily_HC'), [trendData]);
  const presentStats = useMemo(() => calcWorkdayStats(trendData, 'Act_Present'), [trendData]);
  const absentStats = useMemo(() => calcWorkdayStats(trendData, 'Act_Absent'), [trendData]);
  const leaveStats = useMemo(() => calcWorkdayStats(trendData, 'Act_Leave'), [trendData]);

  const structureData = useMemo(() => distributionRaw.map((d, idx) => ({
    name: d.category || 'อื่นๆ',
    value: Number(d.head_count || 0),
    workDays: Number(d.work_days || 0),
    color: STRUCTURE_COLORS[idx % STRUCTURE_COLORS.length],
  })).filter((d) => d.value > 0), [distributionRaw]);

  const structureTotal = useMemo(
    () => structureData.reduce((s, d) => s + d.value, 0),
    [structureData],
  );

  const attendanceDonut = useMemo(() => {
    const sumPresent = trendData.reduce((s, d) => s + d.Act_Present, 0);
    const sumLate = trendData.reduce((s, d) => s + d.Act_Late, 0);
    const sumAbsent = trendData.reduce((s, d) => s + d.Act_Absent, 0);
    const sumLeave = trendData.reduce((s, d) => s + d.Act_Leave, 0);
    const total = sumPresent + sumLate + sumAbsent + sumLeave;
    const rate = total > 0 ? (((sumPresent + sumLate) / total) * 100).toFixed(1) : '0.0';
    return {
      rate,
      slices: [
        { name: 'Present', value: sumPresent, color: '#10b981' },
        { name: 'Late', value: sumLate, color: '#f59e0b' },
        { name: 'Absent', value: sumAbsent, color: '#ef4444' },
        { name: 'Leave', value: sumLeave, color: '#06b6d4' },
      ].filter((x) => x.value > 0),
    };
  }, [trendData]);

  const financialData = useMemo(() => {
    const rows = financialsRaw.map((f) => {
      const std = Number(f.cost_standard || 0);
      const act = Number(f.cost_actual || 0);
      const dl = Number(f.actual_dl || 0);
      const ot = Number(f.actual_ot || 0);
      const diff = act - std;
      const pct = std > 0 ? (diff / std) * 100 : 0;
      return {
        section_name: f.section_name || '-',
        cost_standard: std,
        cost_actual: act,
        actual_dl: dl,
        actual_ot: ot,
        diff,
        pct,
      };
    });
    const totals = rows.reduce((acc, r) => ({
      std: acc.std + r.cost_standard,
      act: acc.act + r.cost_actual,
      dl: acc.dl + r.actual_dl,
      ot: acc.ot + r.actual_ot,
      diff: acc.diff + r.diff,
    }), { std: 0, act: 0, dl: 0, ot: 0, diff: 0 });
    const totalPct = totals.std > 0 ? (totals.diff / totals.std) * 100 : 0;
    return { rows, totals, totalPct };
  }, [financialsRaw]);

  const filteredKpiRows = useMemo(() => {
    const q = kpiSearch.trim().toLowerCase();
    const cmpLine = line.trim().toUpperCase();
    return kpiRows.filter((r) => {
      if (cmpLine !== 'ALL' && String(r.line || '').trim().toUpperCase() !== cmpLine) {
        return false;
      }
      if (q) {
        const hay = `${r.emp_id || ''} ${r.name_th || ''} ${r.line || ''} ${r.team_group || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).map((r) => {
      const total = Number(r.total_working_days || 0);
      const present = Number(r.count_present || 0);
      const late = Number(r.count_late || 0);
      const sick = Number(r.count_sick || 0);
      const business = Number(r.count_business || 0);
      const vacation = Number(r.count_vacation || 0);
      const leave = sick + business + vacation;
      const absent = Number(r.count_absent || 0);
      const holidayWork = Number(r.count_holiday_work || 0);
      const rate = total > 0 ? ((present + late) / total) * 100 : 0;
      return {
        ...r,
        total,
        present,
        late,
        leave,
        absent,
        holidayWork,
        rate,
      };
    });
  }, [kpiRows, line, kpiSearch]);

  const handleExportExcel = () => {
    if (!analysisData) {
      showToast('ไม่มีข้อมูลสำหรับส่งออก Excel', 'warning');
      return;
    }
    const wb = XLSX.utils.book_new();

    if (financialData.rows.length > 0) {
      const finSheet = financialData.rows.map((r) => ({
        'Section / Line': r.section_name,
        'Old Logic (Std)': Number(r.cost_standard.toFixed(2)),
        'New Logic (Act)': Number(r.cost_actual.toFixed(2)),
        'Diff Amount': Number(r.diff.toFixed(2)),
        '% Variance': `${r.pct.toFixed(2)}%`,
        'Actual DL Cost': Number(r.actual_dl.toFixed(2)),
        'Actual OT Cost': Number(r.actual_ot.toFixed(2)),
      }));
      const wsFin = XLSX.utils.json_to_sheet(finSheet);
      wsFin['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 15 }, { wch: 12 }, { wch: 15 }, { wch: 15 }];
      XLSX.utils.book_append_sheet(wb, wsFin, 'Financial Impact');
    }

    if (trendData.length > 0) {
      const trendSheet = trendData.map((t) => ({
        Date: t.dateKey,
        'Total HC': t.Daily_HC,
        Present: t.Act_Present,
        Late: t.Act_Late,
        Absent: t.Act_Absent,
        Leave: t.Act_Leave,
        'Is Work Day': t.Is_Work_Day,
      }));
      const wsTrend = XLSX.utils.json_to_sheet(trendSheet);
      wsTrend['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, wsTrend, 'Daily Trend');
    }

    if (filteredKpiRows.length > 0) {
      const kpiSheet = filteredKpiRows.map((r) => ({
        EmpID: r.emp_id,
        Name: r.name_th,
        Line: r.line || '',
        Team: r.team_group || '',
        'Total Working Days': r.total,
        Present: r.present,
        Late: r.late,
        Leave: r.leave,
        Absent: r.absent,
        Holiday_OT: r.holidayWork,
        'Attendance Rate (%)': Number(r.rate.toFixed(1)),
      }));
      const wsKpi = XLSX.utils.json_to_sheet(kpiSheet);
      wsKpi['!cols'] = [{ wch: 12 }, { wch: 26 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, wsKpi, 'Employee KPIs');
    }

    XLSX.writeFile(wb, `Integrated_Manpower_Analysis_${startDate}_to_${endDate}.xlsx`);
    showToast('ส่งออกรายงาน Excel เรียบร้อยแล้ว', 'success');
  };

  const handleSaveImage = async () => {
    if (!captureRef.current || capturing) return;
    setCapturing(true);
    try {
      const isDark = document.documentElement.classList.contains('dark');
      const dataUrl = await toJpeg(captureRef.current, {
        quality: 0.92,
        pixelRatio: 2,
        backgroundColor: isDark ? '#020617' : '#f8fafc',
      });
      const link = document.createElement('a');
      link.download = `Manpower_Analysis_${startDate}_to_${endDate}.jpg`;
      link.href = dataUrl;
      link.click();
      showToast('บันทึกรูปภาพรายงานเรียบร้อยแล้ว', 'success');
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถบันทึกรูปภาพรายงานได้', 'error');
    } finally {
      setCapturing(false);
    }
  };

  if (!open) return null;

  const newJoin = Number(summary.New_Joiners || 0);
  const resigned = Number(summary.Resigned || 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="Integrated Manpower Analysis"
    >
      {/* Top Dark Header Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-2.5 text-white shadow-md">
        <div className="flex items-center gap-2.5">
          <Activity className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-extrabold uppercase tracking-wider">
            Integrated Manpower Analysis
          </h2>
          {loading && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-cyan-200">
              <RefreshCw className="h-3 w-3 animate-spin" /> กำลังประมวลผล...
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={loading || !analysisData}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-600/20 px-3 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-600 hover:text-white disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Full Report
          </button>
          <button
            type="button"
            onClick={handleSaveImage}
            disabled={loading || capturing || !analysisData}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500 hover:text-slate-900 disabled:opacity-50"
          >
            <ImageDown className="h-3.5 w-3.5" />
            {capturing ? 'กำลังบันทึก...' : 'Save as Image (JPG)'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างวิเคราะห์"
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 4-Filter Control Bar */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.8fr_1.3fr]">
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Range Start
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Range End
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Team / Group
            </label>
            <select
              value={hcGroup}
              onChange={(e) => setHcGroup(e.target.value)}
              className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {hcOptions.map((g) => (
                <option key={g} value={g}>{g === 'ALL' ? 'All Teams' : g}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Focus Line
              </label>
              <select
                value={line}
                onChange={(e) => setLine(e.target.value)}
                className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Lines (Overview)</option>
                {lineOptions.map((ln) => (
                  <option key={ln} value={ln}>{ln}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={fetchAnalysis}
              disabled={loading}
              className="min-h-[36px] min-w-[38px] shrink-0 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
              title="ประมวลผลใหม่"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'operations', label: 'Operations & Trends', icon: TrendingUp, color: 'text-emerald-600' },
          { id: 'kpi', label: 'Employee KPIs', icon: Users, color: 'text-indigo-600' },
          { id: 'financial', label: 'Financial Analysis', icon: Coins, color: 'text-amber-600' },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-indigo-600 text-slate-900 dark:border-indigo-400 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${t.color}`} />
              {t.label}
              {t.id === 'kpi' && filteredKpiRows.length > 0 && (
                <span className="ml-0.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {filteredKpiRows.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto">
        <div ref={captureRef} className="space-y-3 bg-slate-50 p-4 dark:bg-slate-950">
          {/* TAB 1: OPERATIONS & TRENDS */}
          {activeTab === 'operations' && loading && !analysisData && (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 py-3 text-xs font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300">
                <RefreshCw className="h-4 w-4 animate-spin" />
                กำลังประมวลผลข้อมูลวิเคราะห์กำลังคนและต้นทุน...
              </div>
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-6">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/80" />
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="h-[280px] animate-pulse rounded-xl bg-slate-200/70 lg:col-span-8 dark:bg-slate-800/70" />
                <div className="h-[280px] animate-pulse rounded-xl bg-slate-200/70 lg:col-span-4 dark:bg-slate-800/70" />
              </div>
            </div>
          )}
          {activeTab === 'operations' && (!loading || analysisData) && (
            <>
              {/* 6 KPI Gradient Cards */}
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-6">
                <KpiGradientCard
                  label="Total HC"
                  total={summary.Total_Unique_HC || 0}
                  stats={hcStats}
                  gradientClass="bg-gradient-to-br from-blue-600 to-indigo-700"
                  Icon={Users}
                  badge={(
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 shadow-xs">
                      <span className="text-emerald-600">+{newJoin}</span>
                      <span className="mx-1 text-slate-300">|</span>
                      <span className="text-rose-600">-{resigned}</span>
                    </span>
                  )}
                />
                <KpiGradientCard
                  label="Actual Present"
                  total={summary.Total_Present_ManDays || 0}
                  stats={presentStats}
                  gradientClass="bg-gradient-to-br from-emerald-500 to-teal-700"
                  Icon={UserCheck}
                />
                <KpiGradientCard
                  label="Total Absent"
                  total={summary.Total_Absent_ManDays || 0}
                  stats={absentStats}
                  gradientClass="bg-gradient-to-br from-rose-500 to-red-700"
                  Icon={UserX}
                />
                <KpiGradientCard
                  label="Total Leave"
                  total={summary.Total_Leave_ManDays || 0}
                  stats={leaveStats}
                  gradientClass="bg-gradient-to-br from-cyan-500 to-sky-700"
                  Icon={CalendarOff}
                />
                <MovementCard
                  label="New Joiners"
                  value={newJoin}
                  variant="emerald"
                  badgeText="เข้าใหม่"
                  Icon={UserPlus}
                />
                <MovementCard
                  label="Resigned"
                  value={resigned}
                  variant="rose"
                  badgeText="ลาออก"
                  Icon={UserMinus}
                />
              </div>

              {/* Row 1 Charts: Performance Trend + Workforce Structure */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
                      Performance Trend (Plan vs Actual)
                    </span>
                  </div>
                  <div className="h-[240px] w-full min-w-0 p-2.5">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <LineChart data={trendData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="dateKey" tickFormatter={formatThaiShortDate} tick={{ fontSize: 10, fill: '#64748b' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          labelFormatter={(val) => formatThaiShortDate(val)}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Line type="monotone" dataKey="Daily_HC" name="Total HC (Plan)" stroke="#3b82f6" strokeWidth={2.2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                        <Line type="monotone" dataKey="Act_Present" name="Actual Present" stroke="#10b981" strokeWidth={2.2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      <Users className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
                      Workforce Structure
                    </span>
                  </div>
                  <div className="grid h-[240px] grid-cols-12 items-center gap-1 p-2.5">
                    <div className="relative col-span-7 h-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <PieChart>
                          <Pie
                            data={structureData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius="58%"
                            outerRadius="86%"
                            paddingAngle={1.5}
                            isAnimationActive={false}
                          >
                            {structureData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} stroke="#ffffff" strokeWidth={1.5} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-[10px] font-semibold text-slate-400">Total HC</span>
                        <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {formatNumber(structureTotal || summary.Total_Unique_HC || 0)}
                        </span>
                      </div>
                    </div>
                    <div className="col-span-5 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                      {structureData.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-1.5">
                          <span className="flex items-center gap-1.5 truncate text-slate-600 dark:text-slate-300">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="shrink-0 font-bold text-slate-800 dark:text-white tabular-nums">{item.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2 Charts: Daily Breakdown & Capacity + Attendance Ratio */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      Daily Breakdown &amp; Capacity
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Combo Chart
                    </span>
                  </div>
                  <div className="h-[260px] w-full min-w-0 p-2.5">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <ComposedChart data={trendData} margin={{ top: 8, right: 16, left: -8, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="dateKey"
                          tick={(props) => <ComboXAxisTick {...props} workDayMap={workDayMap} />}
                          interval={0}
                          height={28}
                        />
                        <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          labelFormatter={(val) => {
                            const wd = workDayMap.get(val);
                            return `${formatThaiShortDate(val)}${wd === 0 ? ' (วันหยุด)' : ''}`;
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Act_Present" name="Present" stackId="a" fill="#10b981" />
                        <Bar dataKey="Act_Late" name="Late" stackId="a" fill="#f59e0b" />
                        <Bar dataKey="Act_Leave" name="Leave" stackId="a" fill="#06b6d4" />
                        <Bar dataKey="Act_Absent" name="Absent" stackId="a" fill="#ef4444" />
                        <Line type="monotone" dataKey="Daily_HC" name="Capacity (HC)" stroke="#475569" strokeWidth={1.8} strokeDasharray="5 4" dot={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2 dark:border-slate-800">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      Attendance Ratio
                    </span>
                  </div>
                  <div className="grid h-[260px] grid-cols-12 items-center gap-1 p-2.5">
                    <div className="relative col-span-8 h-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <PieChart>
                          <Pie
                            data={attendanceDonut.slices}
                            dataKey="value"
                            nameKey="name"
                            innerRadius="62%"
                            outerRadius="88%"
                            paddingAngle={1.5}
                            isAnimationActive={false}
                          >
                            {attendanceDonut.slices.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} stroke="#ffffff" strokeWidth={1.5} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-[10px] font-semibold text-slate-400">Working Rate</span>
                        <span className="text-2xl font-black text-amber-500 tabular-nums">
                          {attendanceDonut.rate}%
                        </span>
                      </div>
                    </div>
                    <div className="col-span-4 space-y-2 pr-1 text-[11px]">
                      {[
                        { label: 'Present', color: '#10b981' },
                        { label: 'Late', color: '#f59e0b' },
                        { label: 'Absent', color: '#ef4444' },
                        { label: 'Leave', color: '#06b6d4' },
                      ].map((leg) => {
                        const found = attendanceDonut.slices.find((s) => s.name === leg.label);
                        return (
                          <div key={leg.label} className="flex items-center justify-between gap-1">
                            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: leg.color }} />
                              {leg.label}
                            </span>
                            <span className="font-bold text-slate-800 dark:text-white tabular-nums">
                              {formatNumber(found?.value || 0)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: EMPLOYEE KPIs */}
          {activeTab === 'kpi' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Individual Employee KPIs
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {filteredKpiRows.length} คน
                  </span>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={kpiSearch}
                    onChange={(e) => setKpiSearch(e.target.value)}
                    placeholder="ค้นหารหัสหรือชื่อพนักงาน..."
                    className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-2.5">Employee</th>
                      <th className="px-3 py-2.5 text-center">Line</th>
                      <th className="px-3 py-2.5 text-center">Team</th>
                      <th className="px-3 py-2.5 text-center">Total Work Days</th>
                      <th className="px-3 py-2.5 text-center">Present</th>
                      <th className="px-3 py-2.5 text-center">Late</th>
                      <th className="px-3 py-2.5 text-center">Leave</th>
                      <th className="px-3 py-2.5 text-center">Absent</th>
                      <th className="px-3 py-2.5 text-center text-violet-700 dark:text-violet-300">Holiday OT</th>
                      <th className="px-3 py-2.5 text-center">Attendance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {loading && kpiRows.length === 0 ? (
                      <>
                        <tr>
                          <td colSpan={10} className="px-4 py-4 text-center">
                            <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              กำลังโหลดข้อมูล KPI พนักงาน...
                            </span>
                          </td>
                        </tr>
                        {[0, 1, 2, 3, 4, 5].map((idx) => (
                          <tr key={`ia-kpi-sk-${idx}`}>
                            <td colSpan={10} className="px-4 py-2">
                              <div className="h-7 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                            </td>
                          </tr>
                        ))}
                      </>
                    ) : filteredKpiRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                          ไม่พบข้อมูลพนักงานตามเงื่อนไขที่เลือก
                        </td>
                      </tr>
                    ) : (
                      filteredKpiRows.map((r) => {
                        const badgeCls = r.rate >= 95
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : r.rate >= 85
                            ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
                        return (
                          <tr key={r.emp_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                onClick={() => setSelectedKpiEmp({ empId: r.emp_id, empName: r.name_th })}
                                className="text-left font-bold text-indigo-700 hover:underline dark:text-indigo-400 cursor-pointer"
                                title="คลิกดูประวัติมาสาย / ลา / ทำวันหยุด รายวัน"
                              >
                                {r.name_th || '-'}
                              </button>
                              <div className="font-mono text-[11px] text-slate-400">{r.emp_id}</div>
                            </td>
                            <td className="px-3 py-2 text-center font-semibold text-slate-600 dark:text-slate-300">{r.line || '-'}</td>
                            <td className="px-3 py-2 text-center text-slate-500">{r.team_group || '-'}</td>
                            <td className="px-3 py-2 text-center font-mono font-semibold tabular-nums">{r.total}</td>
                            <td className="px-3 py-2 text-center font-mono font-bold text-emerald-600 tabular-nums">{r.present}</td>
                            <td className="px-3 py-2 text-center font-mono font-bold text-amber-600 tabular-nums">{r.late}</td>
                            <td className="px-3 py-2 text-center font-mono font-bold text-cyan-600 tabular-nums">{r.leave}</td>
                            <td className="px-3 py-2 text-center font-mono font-bold text-rose-600 tabular-nums">{r.absent}</td>
                            <td className="px-3 py-2 text-center font-mono tabular-nums">
                              {r.holidayWork > 0 ? (
                                <span className="inline-flex rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                                  +{r.holidayWork}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${badgeCls}`}>
                                {r.rate.toFixed(1)}%
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: FINANCIAL ANALYSIS */}
          {activeTab === 'financial' && (
            <div className="space-y-3">
              {/* 3 Summary Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    Current Logic (สูตรเดิม)
                  </div>
                  <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    ฿{formatMoney(financialData.totals.std)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Standard Calculation</div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    New Logic (สูตรใหม่)
                  </div>
                  <div className="mt-1.5 text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                    ฿{formatMoney(financialData.totals.act)}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-700/70 dark:text-emerald-300/70">
                    Adj. Sat/Sun &amp; Holiday (DL ฿{formatMoney(financialData.totals.dl)} · OT ฿{formatMoney(financialData.totals.ot)})
                  </div>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-800 dark:bg-sky-950/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                      Net Impact (ผลต่าง)
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      financialData.totalPct > 0
                        ? 'bg-rose-100 text-rose-700'
                        : financialData.totalPct < 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-700'
                    }`}>
                      {financialData.totalPct >= 0 ? '+' : ''}{financialData.totalPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className={`mt-1.5 text-2xl font-black tabular-nums ${
                    financialData.totals.diff > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : financialData.totals.diff < 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                  }`}>
                    {financialData.totals.diff >= 0 ? '+' : ''}฿{formatMoney(financialData.totals.diff)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Variance Analysis (Actual - Standard)</div>
                </div>
              </div>

              {/* Grouped Bar Chart */}
              <div className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:border-slate-800 dark:text-slate-200">
                  Cost Impact by Line
                </div>
                <div className="h-[280px] w-full min-w-0 p-3">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={financialData.rows} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="section_name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(val) => `฿${formatMoney(val)}`}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="cost_standard" name="Old (Std)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="cost_actual" name="New (Act)" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Detailed Breakdown Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="border-b border-slate-100 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:border-slate-800 dark:text-slate-200">
                  Detailed Breakdown
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-indigo-600 text-[11px] font-bold uppercase text-white">
                      <tr>
                        <th className="px-4 py-2.5">Line</th>
                        <th className="px-3 py-2.5 text-right">Old (Std)</th>
                        <th className="px-3 py-2.5 text-right">New (Act)</th>
                        <th className="px-3 py-2.5 text-right">Diff</th>
                        <th className="px-3 py-2.5 text-center">% Var</th>
                        <th className="px-3 py-2.5 text-right">New DL</th>
                        <th className="px-3 py-2.5 text-right">New OT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {financialData.rows.map((r) => (
                        <tr key={r.section_name} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2 font-bold text-slate-800 dark:text-white">{r.section_name}</td>
                          <td className="px-3 py-2 text-right font-mono">{formatMoney(r.cost_standard)}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatMoney(r.cost_actual)}</td>
                          <td className={`px-3 py-2 text-right font-mono font-bold ${r.diff > 0 ? 'text-rose-600' : r.diff < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                            {r.diff >= 0 ? '+' : ''}{formatMoney(r.diff)}
                          </td>
                          <td className="px-3 py-2 text-center font-mono text-[11px]">
                            {r.pct >= 0 ? '+' : ''}{r.pct.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-500">{formatMoney(r.actual_dl)}</td>
                          <td className="px-3 py-2 text-right font-mono text-slate-500">{formatMoney(r.actual_ot)}</td>
                        </tr>
                      ))}
                      {financialData.rows.length > 0 && (
                        <tr className="bg-slate-100 font-bold text-slate-900 dark:bg-slate-800 dark:text-white">
                          <td className="px-4 py-2.5">GRAND TOTAL</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatMoney(financialData.totals.std)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatMoney(financialData.totals.act)}</td>
                          <td className={`px-3 py-2.5 text-right font-mono ${financialData.totals.diff > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {financialData.totals.diff >= 0 ? '+' : ''}฿{formatMoney(financialData.totals.diff)}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono text-[11px]">
                            {financialData.totalPct >= 0 ? '+' : ''}{financialData.totalPct.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatMoney(financialData.totals.dl)}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatMoney(financialData.totals.ot)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {/* Single-Employee Instant YTD KPI Modal */}
      {selectedKpiEmp && (
        <EmployeeKpiModal
          empId={selectedKpiEmp.empId}
          empName={selectedKpiEmp.empName}
          defaultStartDate={startDate}
          defaultEndDate={endDate}
          onClose={() => setSelectedKpiEmp(null)}
        />
      )}
    </div>,
    document.body,
  );
}
