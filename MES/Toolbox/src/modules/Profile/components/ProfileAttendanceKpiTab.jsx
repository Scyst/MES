import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  CalendarDays, RefreshCw, Download, CheckCircle2, Clock, UserX,
  CalendarOff, Sparkles, UserCheck, AlertTriangle, Calculator, Lock
} from 'lucide-react';
import { profileApi } from '../../../shared/services/profileApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import { exportRowsToExcel, getTodayIso } from '../../Manpower/utils/manpowerHelpers';

const EVENT_FILTERS = [
  { id: 'ALL', label: 'ทั้งหมด' },
  { id: 'LATE', label: 'มาสาย' },
  { id: 'LEAVE', label: 'ลางาน' },
  { id: 'ABSENT', label: 'ขาดงาน' },
  { id: 'HOLIDAY_WORK', label: 'ทำวันหยุด' },
];

const TIMECARD_FILTERS = [
  { id: 'ALL', label: 'ทั้งหมด' },
  { id: 'MISSING', label: 'สแกนไม่ครบ / ขาด' },
  { id: 'OT', label: 'มี OT / วันหยุด' },
  { id: 'ISSUE', label: 'มาสาย / ลา' },
];

const TIMECARD_STATUS_META = {
  PRESENT: {
    label: 'มาปกติ',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  LATE: {
    label: 'มาสาย',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  ABSENT: {
    label: 'ขาดงาน',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
  SICK: {
    label: 'ลาป่วย',
    cls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  LEAVE_SICK: {
    label: 'ลาป่วย',
    cls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  BUSINESS: {
    label: 'ลากิจ',
    cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  LEAVE_BUSINESS: {
    label: 'ลากิจ',
    cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  VACATION: {
    label: 'ลาพักร้อน',
    cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  },
  LEAVE_VACATION: {
    label: 'ลาพักร้อน',
    cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  },
  LEAVE: {
    label: 'ลางาน',
    cls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  HOLIDAY: {
    label: 'วันหยุด',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  HOLIDAY_WORK: {
    label: 'ทำวันหยุด (OT)',
    cls: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
};

function resolveDailyStatusMeta(row) {
  const status = row?.status ? String(row.status).toUpperCase() : '';
  const isWorkday = Number(row?.is_workday || 0) === 1;
  if (!isWorkday && (status === 'PRESENT' || status === 'LATE')) {
    return TIMECARD_STATUS_META.HOLIDAY_WORK;
  }
  if (status && TIMECARD_STATUS_META[status]) {
    return TIMECARD_STATUS_META[status];
  }
  if (!isWorkday) {
    return TIMECARD_STATUS_META.HOLIDAY;
  }
  return {
    label: status || 'ไม่มีบันทึก',
    cls: 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-slate-800/50 dark:text-slate-500 dark:border-slate-700',
  };
}

function isLeaveStatus(status) {
  return ['SICK', 'BUSINESS', 'VACATION', 'LEAVE', 'LEAVE_SICK', 'LEAVE_BUSINESS', 'LEAVE_VACATION'].includes(String(status || '').toUpperCase());
}

const EVENT_META = {
  LATE: {
    label: 'มาสาย',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  ABSENT: {
    label: 'ขาดงาน',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
  SICK: {
    label: 'ลาป่วย',
    cls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  BUSINESS: {
    label: 'ลากิจ',
    cls: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  VACATION: {
    label: 'ลาพักร้อน',
    cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  },
  LEAVE: {
    label: 'ลางาน',
    cls: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  HOLIDAY_WORK: {
    label: 'ทำวันหยุด (OT)',
    cls: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
};

const DAY_TYPE_LABELS = {
  NORMAL: 'วันทำงานปกติ',
  HOLIDAY: 'วันหยุดนักขัตฤกษ์',
  OFFDAY: 'วันหยุดประจำสัปดาห์',
  SUNDAY: 'วันอาทิตย์',
};

const DOW_LABELS = {
  Monday: 'จันทร์',
  Tuesday: 'อังคาร',
  Wednesday: 'พุธ',
  Thursday: 'พฤหัสบดี',
  Friday: 'ศุกร์',
  Saturday: 'เสาร์',
  Sunday: 'อาทิตย์',
};

function formatThaiDateShort(iso) {
  if (!iso || String(iso).length < 10) return iso || '-';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function formatThb(val) {
  return `฿${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getPayrollCycleRange(todayIso, offsetMonths = 0) {
  const [yStr, mStr, dStr] = String(todayIso).slice(0, 10).split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1; // 0-indexed month
  const d = Number(dStr);
  const baseStartMonth = d >= 18 ? m : m - 1;
  const startDt = new Date(y, baseStartMonth + offsetMonths, 18);
  const endDt = new Date(startDt.getFullYear(), startDt.getMonth() + 1, 17);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { startDate: fmt(startDt), endDate: fmt(endDt) };
}

export default function ProfileAttendanceKpiTab() {
  const { showToast } = useToast();
  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const todayIso = useMemo(() => getTodayIso(), []);
  const [startDate, setStartDate] = useState(() => `${todayIso.slice(0, 4)}-01-01`);
  const [endDate, setEndDate] = useState(todayIso);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [hasEmpId, setHasEmpId] = useState(true);
  const [empId, setEmpId] = useState('');
  const [summary, setSummary] = useState(null);
  const [events, setEvents] = useState([]);
  const [otSummary, setOtSummary] = useState({
    ot_1_5_hours: 0,
    ot_2_0_hours: 0,
    holiday_base_hours: 0,
    ot_3_0_hours: 0,
    total_ot_hours: 0,
    ot_days_count: 0,
  });
  const [eventFilter, setEventFilter] = useState('ALL');

  // Independent OT Payroll Cycle (18 - 17) state
  const currentCycle = useMemo(() => getPayrollCycleRange(todayIso, 0), [todayIso]);
  const prevCycle = useMemo(() => getPayrollCycleRange(todayIso, -1), [todayIso]);
  const ytdCycle = useMemo(() => ({ startDate: `${todayIso.slice(0, 4)}-01-01`, endDate: todayIso }), [todayIso]);

  const [otPreset, setOtPreset] = useState('CURRENT_CYCLE'); // CURRENT_CYCLE | PREV_CYCLE | YTD | CUSTOM
  const [otStartDate, setOtStartDate] = useState(() => getPayrollCycleRange(todayIso, 0).startDate);
  const [otEndDate, setOtEndDate] = useState(() => getPayrollCycleRange(todayIso, 0).endDate);
  const [otLoading, setOtLoading] = useState(false);

  // Bottom history card: Daily Timecard (default) vs YTD Events
  const [historyTab, setHistoryTab] = useState('TIMECARD'); // TIMECARD | EVENTS
  const [dailyLogs, setDailyLogs] = useState([]);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyFilter, setDailyFilter] = useState('ALL'); // ALL | MISSING | OT | ISSUE

  // Private client-side OT calculator state (NEVER saved to DB or localStorage)
  const [wageType, setWageType] = useState('DAILY'); // DAILY | MONTHLY
  const [wageInput, setWageInput] = useState('');

  const fetchDailyLogs = useCallback(async (sDate, eDate) => {
    setDailyLoading(true);
    try {
      const res = await profileApi.getMyDailyLogs({ startDate: sDate, endDate: eDate });
      const payload = res?.data || {};
      setDailyLogs(Array.isArray(payload.logs) ? payload.logs : []);
    } catch (err) {
      showToastRef.current?.(err?.message || 'ไม่สามารถโหลดบันทึกเวลาสแกนรายวันได้', 'error');
    } finally {
      setDailyLoading(false);
    }
  }, []);

  const fetchOtSummary = useCallback(async (sDate, eDate) => {
    setOtLoading(true);
    try {
      const res = await profileApi.getMyOtSummary({ startDate: sDate, endDate: eDate });
      const payload = res?.data || {};
      if (payload.ot_summary) {
        setOtSummary(payload.ot_summary);
      }
    } catch (err) {
      showToastRef.current?.(err?.message || 'ไม่สามารถคำนวณชั่วโมง OT รอบที่เลือกได้', 'error');
    } finally {
      setOtLoading(false);
    }
  }, []);

  const reloadOtAndTimecard = useCallback((sDate, eDate) => {
    fetchOtSummary(sDate, eDate);
    fetchDailyLogs(sDate, eDate);
  }, [fetchOtSummary, fetchDailyLogs]);

  const handleSelectOtPreset = (presetId) => {
    setOtPreset(presetId);
    if (presetId === 'CURRENT_CYCLE') {
      setOtStartDate(currentCycle.startDate);
      setOtEndDate(currentCycle.endDate);
      reloadOtAndTimecard(currentCycle.startDate, currentCycle.endDate);
    } else if (presetId === 'PREV_CYCLE') {
      setOtStartDate(prevCycle.startDate);
      setOtEndDate(prevCycle.endDate);
      reloadOtAndTimecard(prevCycle.startDate, prevCycle.endDate);
    } else if (presetId === 'YTD') {
      setOtStartDate(ytdCycle.startDate);
      setOtEndDate(ytdCycle.endDate);
      reloadOtAndTimecard(ytdCycle.startDate, ytdCycle.endDate);
    }
  };

  const fetchData = useCallback(async (sDate, eDate) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await profileApi.getMyAttendanceKpi({
        startDate: sDate,
        endDate: eDate,
      });
      const payload = res?.data || {};
      setHasEmpId(payload.has_emp_id !== false);
      setEmpId(payload.emp_id || '');
      setSummary(payload.summary || null);
      setEvents(Array.isArray(payload.events) ? payload.events : []);
    } catch (err) {
      const msg = err?.message || 'ไม่สามารถโหลดสถิติการมาทำงานได้';
      setErrorMsg(msg);
      showToastRef.current?.(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(startDate, endDate);
    reloadOtAndTimecard(currentCycle.startDate, currentCycle.endDate);
    // Initial load only; subsequent reloads triggered by explicit buttons
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const metrics = useMemo(() => {
    const workDays = Number(summary?.total_working_days || 0);
    const present = Number(summary?.count_present || 0);
    const late = Number(summary?.count_late || 0);
    const absent = Number(summary?.count_absent || 0);
    const sick = Number(summary?.count_sick || 0);
    const business = Number(summary?.count_business || 0);
    const vacation = Number(summary?.count_vacation || 0);
    const holidayWork = Number(summary?.count_holiday_work || 0);
    const totalLeave = sick + business + vacation;
    const attended = present + late;
    const rate = workDays > 0 ? Math.min(100, (attended / workDays) * 100) : 0;
    return {
      workDays,
      present,
      late,
      absent,
      sick,
      business,
      vacation,
      holidayWork,
      totalLeave,
      attended,
      rate,
    };
  }, [summary]);

  const filterCounts = useMemo(() => {
    const counts = { ALL: events.length, LATE: 0, LEAVE: 0, ABSENT: 0, HOLIDAY_WORK: 0 };
    for (const ev of events) {
      if (ev.event_type === 'LATE') counts.LATE += 1;
      else if (ev.event_type === 'ABSENT') counts.ABSENT += 1;
      else if (ev.event_type === 'HOLIDAY_WORK') counts.HOLIDAY_WORK += 1;
      else if (['SICK', 'BUSINESS', 'VACATION', 'LEAVE'].includes(ev.event_type)) counts.LEAVE += 1;
    }
    return counts;
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'ALL') return events;
    if (eventFilter === 'LEAVE') {
      return events.filter((ev) => ['SICK', 'BUSINESS', 'VACATION', 'LEAVE'].includes(ev.event_type));
    }
    return events.filter((ev) => ev.event_type === eventFilter);
  }, [events, eventFilter]);

  const dailyCounts = useMemo(() => {
    const counts = { ALL: dailyLogs.length, MISSING: 0, OT: 0, ISSUE: 0 };
    for (const row of dailyLogs) {
      const isMissing = Number(row.is_missing_in) === 1
        || Number(row.is_missing_out) === 1
        || (Number(row.is_workday) === 1 && String(row.status || '').toUpperCase() === 'ABSENT');
      if (isMissing) counts.MISSING += 1;
      if (Number(row.ot_hours || 0) > 0 || Number(row.holiday_base_hours || 0) > 0) counts.OT += 1;
      if (String(row.status || '').toUpperCase() === 'LATE' || isLeaveStatus(row.status)) counts.ISSUE += 1;
    }
    return counts;
  }, [dailyLogs]);

  const filteredDailyLogs = useMemo(() => {
    if (dailyFilter === 'ALL') return dailyLogs;
    if (dailyFilter === 'MISSING') {
      return dailyLogs.filter((row) => (
        Number(row.is_missing_in) === 1
        || Number(row.is_missing_out) === 1
        || (Number(row.is_workday) === 1 && String(row.status || '').toUpperCase() === 'ABSENT')
      ));
    }
    if (dailyFilter === 'OT') {
      return dailyLogs.filter((row) => Number(row.ot_hours || 0) > 0 || Number(row.holiday_base_hours || 0) > 0);
    }
    if (dailyFilter === 'ISSUE') {
      return dailyLogs.filter((row) => String(row.status || '').toUpperCase() === 'LATE' || isLeaveStatus(row.status));
    }
    return dailyLogs;
  }, [dailyLogs, dailyFilter]);

  const handleExportTimecard = () => {
    if (!filteredDailyLogs.length) {
      showToastRef.current?.('ไม่มีข้อมูลเวลาสแกนรายวันสำหรับส่งออก', 'warning');
      return;
    }
    const exportData = filteredDailyLogs.map((row) => ({
      รหัสพนักงาน: empId || summary?.emp_id || '',
      'ชื่อ-สกุล': summary?.name_th || '',
      วันที่: row.log_date,
      วันในสัปดาห์: DOW_LABELS[row.dow] || row.dow || '',
      ประเภทวัน: DAY_TYPE_LABELS[row.day_type] || row.day_type || '',
      กะ: row.shift_name || '-',
      เวลาเข้า: row.scan_in_time || (Number(row.is_missing_in) === 1 ? 'ไม่พบสแกนเข้า' : '-'),
      เวลาออก: row.scan_out_time
        ? `${row.scan_out_time}${Number(row.is_overnight_out) === 1 ? ' (+1 วัน)' : ''}`
        : (Number(row.is_missing_out) === 1 ? 'ลืมสแกนออก' : '-'),
      'วันหยุด (ชม.)': Number(row.holiday_base_hours || 0),
      'OT (ชม.)': Number(row.ot_hours || 0),
      สถานะ: resolveDailyStatusMeta(row).label,
      หมายเหตุ: row.remark || '',
    }));
    exportRowsToExcel(exportData, 'My_Daily_Timecard', `Timecard_${empId || 'profile'}_${otStartDate}_to_${otEndDate}.xlsx`);
  };

  const otEstimate = useMemo(() => {
    const raw = Number(wageInput);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const hourlyRate = wageType === 'MONTHLY' ? raw / 30 / 8 : raw / 8;
    const ot15Pay = hourlyRate * 1.5 * Number(otSummary.ot_1_5_hours || 0);
    const ot20Pay = hourlyRate * 2.0 * Number(otSummary.ot_2_0_hours || 0);
    const holBaseMult = wageType === 'MONTHLY' ? 1.0 : 2.0;
    const holBasePay = hourlyRate * holBaseMult * Number(otSummary.holiday_base_hours || 0);
    const ot30Pay = hourlyRate * 3.0 * Number(otSummary.ot_3_0_hours || 0);
    const totalPay = ot15Pay + ot20Pay + holBasePay + ot30Pay;
    return {
      baseAmount: raw,
      hourlyRate,
      holBaseMult,
      ot15Pay,
      ot20Pay,
      holBasePay,
      ot30Pay,
      totalPay,
      grandTotal: wageType === 'MONTHLY' ? raw + totalPay : totalPay,
    };
  }, [wageInput, wageType, otSummary]);

  const handleExport = () => {
    if (!events.length) {
      showToastRef.current?.('ไม่มีรายการเหตุการณ์สำหรับส่งออก', 'warning');
      return;
    }
    const exportData = filteredEvents.map((ev) => ({
      รหัสพนักงาน: empId || summary?.emp_id || '',
      'ชื่อ-สกุล': summary?.name_th || '',
      วันที่: ev.log_date,
      วันในสัปดาห์: DOW_LABELS[ev.dow] || ev.dow || '',
      ประเภทวัน: DAY_TYPE_LABELS[ev.day_type] || ev.day_type || '',
      เหตุการณ์: EVENT_META[ev.event_type]?.label || ev.event_type,
      เวลาเข้า: ev.scan_in_time || '-',
      เวลาออก: ev.scan_out_time || '-',
      'OT (ชม.)': Number(ev.ot_hours || 0),
      หมายเหตุ: ev.remark || '',
    }));
    exportRowsToExcel(exportData, 'My_Attendance_KPI', `My_Attendance_${empId || 'profile'}_${startDate}_to_${endDate}.xlsx`);
  };

  const rateBarColor = metrics.rate >= 95
    ? 'bg-emerald-500'
    : metrics.rate >= 85
      ? 'bg-amber-500'
      : 'bg-rose-500';
  const rateTextColor = metrics.rate >= 95
    ? 'text-emerald-600 dark:text-emerald-400'
    : metrics.rate >= 85
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  return (
    <div className="space-y-4">
      {/* Toolbar Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
            <UserCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            สถิติการมาทำงานของฉัน (My Attendance KPI — YTD)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            คำนวณเฉพาะวันทำงานปกติ · แยกวันหยุดที่มาทำงาน (OT) ออกต่างหากเพื่อให้ตัวเลขสะท้อนความจริง
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <span className="text-xs text-slate-400">ถึง</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => fetchData(startDate, endDate)}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            ดึงข้อมูล
          </button>
          <button
            type="button"
            disabled={loading || events.length === 0}
            onClick={handleExport}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 py-3 text-xs font-bold text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300">
            <RefreshCw className="h-4 w-4 animate-spin" />
            กำลังโหลดสถิติการมาทำงานของคุณ...
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        </div>
      ) : errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
          <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-rose-500" />
          <div className="text-sm font-bold text-rose-700 dark:text-rose-300">เกิดข้อผิดพลาดในการโหลดข้อมูล</div>
          <div className="mt-1 text-xs text-rose-600/90 dark:text-rose-300/80">{errorMsg}</div>
          <button
            type="button"
            onClick={() => fetchData(startDate, endDate)}
            className="mt-3 min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            ลองใหม่อีกครั้ง
          </button>
        </div>
      ) : !hasEmpId ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-amber-500" />
          <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
            บัญชีผู้ใช้งานนี้ยังไม่ได้ผูกกับรหัสพนักงาน
          </div>
          <p className="mt-1 text-xs text-slate-500">
            กรุณาติดต่อผู้ดูแลระบบหรือฝ่ายบุคคลเพื่อผูก `emp_id` เข้ากับบัญชีของคุณ
          </p>
        </div>
      ) : !summary ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          ไม่พบข้อมูลวันทำงานในช่วงวันที่เลือก ({formatThaiDateShort(startDate)} – {formatThaiDateShort(endDate)})
        </div>
      ) : (
        <>
          {/* Attendance Rate Progress Bar */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  อัตราการมาทำงาน (เฉพาะวันทำงานปกติ: {metrics.attended} / {metrics.workDays} วัน)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  รหัสพนักงาน <span className="font-mono font-semibold">{empId}</span>
                  {summary.line ? ` · ${summary.line}` : ''}
                  {(summary.effective_start_date || summary.start_date)
                    ? ` · เริ่มนับ ${formatThaiDateShort(summary.effective_start_date || summary.start_date)}${(summary.start_date_source === 'FIRST_LOG' || !summary.start_date) ? ' (วันที่มีข้อมูลแรกในระบบ)' : ''}`
                    : ''}
                </div>
              </div>
              <div className={`font-mono text-3xl font-black tabular-nums ${rateTextColor}`}>
                {metrics.rate.toFixed(1)}%
              </div>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={`h-full rounded-full transition-all duration-500 ${rateBarColor}`}
                style={{ width: `${Math.max(0, Math.min(100, metrics.rate))}%` }}
              />
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              ปกติ + สาย + ขาด + ลา = <strong className="font-mono text-slate-700 dark:text-slate-200">{metrics.present + metrics.late + metrics.absent + metrics.totalLeave}</strong> / <strong className="font-mono text-slate-700 dark:text-slate-200">{metrics.workDays}</strong> วันทำงานปกติ
            </div>
          </div>

          {/* 6 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>วันทำงานปกติ</span>
                <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-slate-800 dark:text-white tabular-nums">
                {metrics.workDays}
              </div>
              <div className="text-[10px] text-slate-400">ไม่รวมวันหยุด</div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <span>มาปกติ</span>
                <CheckCircle2 className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                {metrics.present}
              </div>
              <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">ตรงเวลา</div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <span>มาสาย</span>
                <Clock className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
                {metrics.late}
              </div>
              <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80">เฉพาะวันทำงาน</div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/30">
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-700 dark:text-rose-300">
                <span>ขาดงาน</span>
                <UserX className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-rose-700 dark:text-rose-300 tabular-nums">
                {metrics.absent}
              </div>
              <div className="text-[10px] text-rose-600/80 dark:text-rose-400/80">ไม่แจ้ง/ไม่มีสแกน</div>
            </div>

            <div className="rounded-xl border border-cyan-200 bg-cyan-50/50 p-3.5 dark:border-cyan-900/60 dark:bg-cyan-950/30">
              <div className="flex items-center justify-between text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                <span>ลารวม</span>
                <CalendarOff className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-cyan-700 dark:text-cyan-300 tabular-nums">
                {metrics.totalLeave}
              </div>
              <div className="text-[10px] text-cyan-700/80 dark:text-cyan-300/80">
                ป {metrics.sick} · ก {metrics.business} · พ {metrics.vacation}
              </div>
            </div>

            <div className="rounded-xl border-2 border-violet-300 bg-violet-50/70 p-3.5 shadow-2xs dark:border-violet-700 dark:bg-violet-950/40">
              <div className="flex items-center justify-between text-[11px] font-bold text-violet-700 dark:text-violet-300">
                <span>ทำวันหยุด (OT)</span>
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-black text-violet-700 dark:text-violet-300 tabular-nums">
                {metrics.holidayWork}
              </div>
              <div className="text-[10px] text-violet-600/90 dark:text-violet-300/80">แยกจากวันปกติ</div>
            </div>
          </div>

          {/* OT Hours Summary & Private Calculator */}
          <div className="overflow-hidden rounded-xl border border-indigo-200/80 bg-white shadow-2xs dark:border-indigo-900/60 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-indigo-50/50 px-4 py-3 dark:border-slate-800 dark:bg-indigo-950/30">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                  สรุปชั่วโมง OT และเครื่องคำนวณค่า OT ส่วนตัว
                </h4>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Lock className="h-3 w-3" />
                คำนวณเฉพาะบนหน้าจอ ไม่บันทึกข้อมูลเงินเดือนลงระบบ
              </span>
            </div>

            <div className="p-4 space-y-4">
              {/* Payroll Cycle (18 - 17) Selector Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'CURRENT_CYCLE', label: 'รอบปัจจุบัน (18–17)' },
                    { id: 'PREV_CYCLE', label: 'รอบเดือนที่แล้ว (18–17)' },
                    { id: 'YTD', label: 'ทั้งปี (YTD)' },
                    { id: 'CUSTOM', label: 'เลือกช่วงเอง' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={otLoading}
                      onClick={() => handleSelectOtPreset(p.id)}
                      className={`h-[34px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                        otPreset === p.id
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="date"
                    value={otStartDate}
                    onChange={(e) => {
                      setOtStartDate(e.target.value);
                      setOtPreset('CUSTOM');
                    }}
                    className="h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="text-xs text-slate-400">ถึง</span>
                  <input
                    type="date"
                    value={otEndDate}
                    onChange={(e) => {
                      setOtEndDate(e.target.value);
                      setOtPreset('CUSTOM');
                    }}
                    className="h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={otLoading || dailyLoading}
                    onClick={() => reloadOtAndTimecard(otStartDate, otEndDate)}
                    className="h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${(otLoading || dailyLoading) ? 'animate-spin' : ''}`} />
                    คำนวณรอบนี้
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  รอบที่คำนวณ:{' '}
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    {formatThaiDateShort(otStartDate)} – {formatThaiDateShort(otEndDate)}
                  </strong>
                </span>
                {otLoading && (
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                    <RefreshCw className="h-3 w-3 animate-spin" /> กำลังคำนวณชั่วโมง OT...
                  </span>
                )}
              </div>

              {/* Unified 5 OT Metric Cards (Ordered 1.0x -> 1.5x -> 2.0x -> 3.0x -> Total) */}
              <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 transition-opacity ${otLoading ? 'opacity-60' : 'opacity-100'}`}>
                <div className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-3.5 dark:border-violet-900/50 dark:bg-violet-950/20">
                  <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                    ทำงานวันหยุด ({otEstimate ? `${otEstimate.holBaseMult.toFixed(1)}x` : '1.0x / 2.0x'})
                  </div>
                  <div className="mt-1 font-mono text-2xl font-black text-violet-600 dark:text-violet-400 tabular-nums">
                    {Number(otSummary.holiday_base_hours || 0).toFixed(1)}{' '}
                    <span className="text-xs font-semibold text-violet-600/70 dark:text-violet-400/70">ชม.</span>
                  </div>
                  {otEstimate && (
                    <div className="mt-1.5 border-t border-violet-200/80 pt-1.5 font-mono text-xs font-bold text-slate-700 dark:border-violet-900/50 dark:text-slate-200 tabular-nums">
                      {formatThb(otEstimate.holBasePay)}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="text-[11px] font-semibold text-slate-500">OT วันปกติ (1.5x)</div>
                  <div className="mt-1 font-mono text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {Number(otSummary.ot_1_5_hours || 0).toFixed(1)}{' '}
                    <span className="text-xs font-semibold text-slate-500">ชม.</span>
                  </div>
                  {otEstimate && (
                    <div className="mt-1.5 border-t border-slate-200/80 pt-1.5 font-mono text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 tabular-nums">
                      {formatThb(otEstimate.ot15Pay)}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">OT หลังเที่ยงคืน (2.0x)</div>
                  <div className="mt-1 font-mono text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {Number(otSummary.ot_2_0_hours || 0).toFixed(1)}{' '}
                    <span className="text-xs font-semibold text-amber-600/80 dark:text-amber-400/80">ชม.</span>
                  </div>
                  {otEstimate && (
                    <div className="mt-1.5 border-t border-amber-200/80 pt-1.5 font-mono text-xs font-bold text-amber-800 dark:border-amber-900/50 dark:text-amber-200 tabular-nums">
                      {formatThb(otEstimate.ot20Pay)}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="text-[11px] font-semibold text-slate-500">OT วันหยุด (3.0x)</div>
                  <div className="mt-1 font-mono text-2xl font-black text-fuchsia-600 dark:text-fuchsia-400 tabular-nums">
                    {Number(otSummary.ot_3_0_hours || 0).toFixed(1)}{' '}
                    <span className="text-xs font-semibold text-slate-500">ชม.</span>
                  </div>
                  {otEstimate && (
                    <div className="mt-1.5 border-t border-slate-200/80 pt-1.5 font-mono text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 tabular-nums">
                      {formatThb(otEstimate.ot30Pay)}
                    </div>
                  )}
                </div>

                <div className="col-span-2 sm:col-span-1 rounded-xl border-2 border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-800 dark:bg-indigo-950/40">
                  <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">รวมชั่วโมงทั้งหมด</div>
                  <div className="mt-1 font-mono text-2xl font-black text-indigo-700 dark:text-indigo-200 tabular-nums">
                    {(
                      Number(otSummary.holiday_base_hours || 0)
                      + Number(otSummary.ot_1_5_hours || 0)
                      + Number(otSummary.ot_2_0_hours || 0)
                      + Number(otSummary.ot_3_0_hours || 0)
                    ).toFixed(1)}{' '}
                    <span className="text-xs font-semibold">ชม. ({otSummary.ot_days_count || 0} วัน)</span>
                  </div>
                  {otEstimate && (
                    <div className="mt-1.5 border-t border-indigo-200/80 pt-1.5 font-mono text-xs font-extrabold text-emerald-700 dark:border-indigo-800 dark:text-emerald-300 tabular-nums">
                      รวมค่า OT &amp; วันหยุด {formatThb(otEstimate.totalPay)}
                    </div>
                  )}
                </div>
              </div>

              {/* Tight, Balanced Calculator Input Row (42px Aligned) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">ประเภทค่าจ้าง</span>
                    <div className="inline-flex h-[42px] items-center rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setWageType('DAILY')}
                        className={`h-full rounded-md px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          wageType === 'DAILY'
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        รายวัน (÷ 8)
                      </button>
                      <button
                        type="button"
                        onClick={() => setWageType('MONTHLY')}
                        className={`h-full rounded-md px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          wageType === 'MONTHLY'
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        รายเดือน (÷ 30 ÷ 8)
                      </button>
                    </div>
                  </div>

                  <div className="w-full sm:w-56 space-y-1.5">
                    <label htmlFor="private-ot-wage" className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {wageType === 'MONTHLY' ? 'ฐานเงินเดือนของคุณ (บาท)' : 'ค่าแรงต่อวันของคุณ (บาท)'}
                    </label>
                    <input
                      id="private-ot-wage"
                      type="number"
                      min="0"
                      step="any"
                      autoComplete="off"
                      value={wageInput}
                      onChange={(e) => setWageInput(e.target.value)}
                      placeholder={wageType === 'MONTHLY' ? 'เช่น 20000' : 'เช่น 400'}
                      className="h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex h-[42px] items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 text-xs dark:border-indigo-800 dark:bg-indigo-950/40">
                    <span className="text-slate-600 dark:text-slate-300 whitespace-nowrap">ค่าแรงต่อชม.:</span>
                    <span className="font-mono font-black text-indigo-700 dark:text-indigo-300 tabular-nums whitespace-nowrap">
                      {otEstimate ? `${formatThb(otEstimate.hourlyRate)} / ชม.` : '-'}
                    </span>
                  </div>

                  {wageInput !== '' && (
                    <button
                      type="button"
                      onClick={() => setWageInput('')}
                      className="h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                    >
                      ล้างค่า
                    </button>
                  )}
                </div>

                {/* Prominent Grand Total Summary Bar */}
                {otEstimate && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50/70 px-4 py-3 dark:border-emerald-800 dark:from-emerald-950/50 dark:to-teal-950/30">
                    {wageType === 'MONTHLY' ? (
                      <>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-700 dark:text-slate-200">
                          <span>
                            ฐานเงินเดือน:{' '}
                            <strong className="font-mono tabular-nums">{formatThb(otEstimate.baseAmount)}</strong>
                          </span>
                          <span className="text-slate-400">+</span>
                          <span>
                            รวมค่า OT &amp; วันหยุด:{' '}
                            <strong className="font-mono text-indigo-700 dark:text-indigo-300 tabular-nums">
                              {formatThb(otEstimate.totalPay)}
                            </strong>
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            ประมาณการรายรับรวม (เงินเดือน + OT)
                          </span>
                          <span className="font-mono text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {formatThb(otEstimate.grandTotal)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs text-slate-700 dark:text-slate-200">
                          รวมค่า OT &amp; วันหยุด (วันหยุด 2.0x {formatThb(otEstimate.holBasePay)} + 1.5x {formatThb(otEstimate.ot15Pay)} + 2.0x {formatThb(otEstimate.ot20Pay)} + 3.0x {formatThb(otEstimate.ot30Pay)})
                        </div>
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            รวมยอด OT &amp; วันหยุดทั้งหมด
                          </span>
                          <span className="font-mono text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {formatThb(otEstimate.totalPay)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                * ช่วงเวลา OT คำนวณจากเวลาสแกนออกจริงเทียบเวลากะ (หัก 570 นาที, ปัดทุก 30 นาที, กะเช้าหลัง 00:00 นับเป็น 2.0x, เพดานป้องกันข้อมูลผิดพลาด 16 ชม./วัน, วันหยุดต้องมีเวลาสแกนเข้า-ออกครบ) — ใช้สำหรับประมาณการเบื้องต้นเท่านั้น ไม่มีผลกระทบต่อตารางเงินเดือนหรือเกรด กรุณาอ้างอิงสลิปเงินเดือนและ WebTime HR เป็นหลัก
              </p>
            </div>
          </div>

          {/* Bottom History Card: Daily Scan Timecard & YTD Important Events */}
          <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setHistoryTab('TIMECARD')}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    historyTab === 'TIMECARD'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  บันทึกเวลาสแกนรายวัน (Timecard) ({dailyLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab('EVENTS')}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    historyTab === 'EVENTS'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  เหตุการณ์สำคัญ (สาย / ลา / ขาด / ทำวันหยุด) ({events.length})
                </button>
              </div>

              {historyTab === 'TIMECARD' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {TIMECARD_FILTERS.map((f) => {
                    const active = dailyFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDailyFilter(f.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {f.label} ({dailyCounts[f.id] || 0})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={dailyLoading || filteredDailyLogs.length === 0}
                    onClick={handleExportTimecard}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    Export Timecard
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1">
                  {EVENT_FILTERS.map((f) => {
                    const active = eventFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEventFilter(f.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {f.label} ({filterCounts[f.id] || 0})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {historyTab === 'TIMECARD' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800">
                  <span>
                    แสดงข้อมูลช่วงเดียวกับรอบคำนวณ OT:{' '}
                    <strong className="font-mono text-slate-700 dark:text-slate-200">
                      {formatThaiDateShort(otStartDate)} – {formatThaiDateShort(otEndDate)}
                    </strong>
                  </span>
                  {dailyLoading && (
                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                      <RefreshCw className="h-3 w-3 animate-spin" /> กำลังโหลดเวลาสแกนรายวัน...
                    </span>
                  )}
                </div>

                {dailyCounts.MISSING > 0 && (
                  <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50/80 px-4 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      พบ {dailyCounts.MISSING} วันที่เวลาสแกนเข้า-ออกไม่ครบหรือขาดสแกน กรุณาตรวจสอบและแจ้งแก้ไขในระบบ WebTime HR
                    </span>
                  </div>
                )}

                <div className="max-h-[460px] overflow-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-4 py-2.5">วันที่</th>
                        <th className="px-3 py-2.5">ประเภทวัน</th>
                        <th className="px-3 py-2.5">กะ</th>
                        <th className="px-3 py-2.5">เวลาเข้า</th>
                        <th className="px-3 py-2.5">เวลาออก</th>
                        <th className="px-3 py-2.5 text-right">OT / วันหยุด (ชม.)</th>
                        <th className="px-3 py-2.5">สถานะ</th>
                        <th className="px-3 py-2.5">หมายเหตุ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {dailyLoading && dailyLogs.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                            <RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-indigo-500" />
                            กำลังโหลดบันทึกเวลาสแกนรายวัน...
                          </td>
                        </tr>
                      ) : filteredDailyLogs.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                            ไม่พบรายการบันทึกเวลาสแกนในช่วงวันที่หรือหมวดหมู่นี้
                          </td>
                        </tr>
                      ) : (
                        filteredDailyLogs.map((row) => {
                          const meta = resolveDailyStatusMeta(row);
                          const isMissingIn = Number(row.is_missing_in) === 1;
                          const isMissingOut = Number(row.is_missing_out) === 1;
                          const isOvernightOut = Number(row.is_overnight_out) === 1;
                          const isAbsentWorkday = Number(row.is_workday) === 1 && String(row.status || '').toUpperCase() === 'ABSENT';
                          const rowBg = isAbsentWorkday
                            ? 'bg-rose-50/50 hover:bg-rose-50/80 dark:bg-rose-950/20 dark:hover:bg-rose-950/30'
                            : (isMissingOut || isMissingIn)
                              ? 'bg-amber-50/50 hover:bg-amber-50/80 dark:bg-amber-950/20 dark:hover:bg-amber-950/30'
                              : Number(row.is_workday) === 0 && !row.status
                                ? 'bg-slate-50/50 hover:bg-slate-50 dark:bg-slate-900/40 dark:hover:bg-slate-800/40'
                                : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40';

                          return (
                            <tr key={row.log_date} className={rowBg}>
                              <td className="px-4 py-2 whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-800 dark:text-white">
                                  {formatThaiDateShort(row.log_date)}
                                </span>
                                <span className="ml-1.5 text-[11px] text-slate-400">
                                  ({DOW_LABELS[row.dow] || row.dow})
                                </span>
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {DAY_TYPE_LABELS[row.day_type] || row.day_type}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {row.shift_name || '-'}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                {isMissingIn ? (
                                  <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                    ไม่พบสแกนเข้า
                                  </span>
                                ) : (
                                  <span className="font-mono text-slate-700 dark:text-slate-200">
                                    {row.scan_in_time || '--:--'}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                {isMissingOut ? (
                                  <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    ลืมสแกนออก
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-200">
                                    <span>{row.scan_out_time || '--:--'}</span>
                                    {isOvernightOut && (
                                      <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-sans text-[10px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                                        +1 วัน
                                      </span>
                                    )}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-semibold whitespace-nowrap">
                                {(() => {
                                  const holBase = Number(row.holiday_base_hours || 0);
                                  const ot = Number(row.ot_hours || 0);
                                  if (holBase > 0 && ot > 0) {
                                    return (
                                      <span className="inline-flex items-center justify-end gap-1">
                                        <span className="text-violet-600 dark:text-violet-400">{holBase.toFixed(1)}</span>
                                        <span className="text-slate-400">+</span>
                                        <span className="text-indigo-600 dark:text-indigo-400">{ot.toFixed(1)}</span>
                                      </span>
                                    );
                                  }
                                  if (holBase > 0) {
                                    return (
                                      <span className="inline-flex items-center justify-end gap-1 text-violet-600 dark:text-violet-400">
                                        <span>{holBase.toFixed(1)}</span>
                                        <span className="rounded bg-violet-50 px-1 py-0.5 font-sans text-[10px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                                          วันหยุด
                                        </span>
                                      </span>
                                    );
                                  }
                                  if (ot > 0) {
                                    return <span className="text-indigo-600 dark:text-indigo-400">{ot.toFixed(1)}</span>;
                                  }
                                  return <span className="text-slate-400">-</span>;
                                })()}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                                  {meta.label}
                                </span>
                              </td>
                              <td className="px-3 py-2 max-w-[240px] truncate text-slate-500" title={row.remark || ''}>
                                {row.remark || '-'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-2.5">วันที่</th>
                      <th className="px-3 py-2.5">ประเภทวัน</th>
                      <th className="px-3 py-2.5">เหตุการณ์</th>
                      <th className="px-3 py-2.5">เวลาเข้า / ออก</th>
                      <th className="px-3 py-2.5 text-right">OT (ชม.)</th>
                      <th className="px-3 py-2.5">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                          ไม่มีประวัติรายการในหมวดหมู่นี้
                        </td>
                      </tr>
                    ) : (
                      filteredEvents.map((ev, idx) => {
                        const meta = EVENT_META[ev.event_type] || {
                          label: ev.event_type,
                          cls: 'bg-slate-100 text-slate-600 border-slate-200',
                        };
                        return (
                          <tr key={`${ev.log_date}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-2 whitespace-nowrap">
                              <span className="font-mono font-bold text-slate-800 dark:text-white">
                                {formatThaiDateShort(ev.log_date)}
                              </span>
                              <span className="ml-1.5 text-[11px] text-slate-400">
                                ({DOW_LABELS[ev.dow] || ev.dow})
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {DAY_TYPE_LABELS[ev.day_type] || ev.day_type}
                            </td>
                            <td className="px-3 py-2">
                              <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {ev.scan_in_time || '--:--'} / {ev.scan_out_time || '--:--'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                              {Number(ev.ot_hours || 0) > 0 ? Number(ev.ot_hours).toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-2 max-w-[240px] truncate text-slate-500" title={ev.remark || ''}>
                              {ev.remark || '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
            หมายเหตุ: ข้อมูลเวลาเข้า-ออกดึงจากเครื่องสแกนนิ้ว ส่วนสถานะการลา (`ป่วย / กิจ / พักร้อน`) บันทึกโดยหัวหน้างานในระบบ Manpower หากพบข้อมูลไม่ตรงกับใบลาใน WebTime HR กรุณาแจ้งหัวหน้างานเพื่อตรวจสอบและปรับปรุง
          </div>
        </>
      )}
    </div>
  );
}
