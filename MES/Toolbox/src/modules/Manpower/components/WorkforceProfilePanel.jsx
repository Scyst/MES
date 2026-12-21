import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search, Download, FilterX, X, ArrowUpDown, ArrowUp, ArrowDown,
  Layers, GraduationCap, Briefcase, BarChart2, RefreshCw
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { manpowerOpsApi } from '../../../shared/services/manpowerApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import { MES_CHART_PALETTE } from '../../../shared/utils/chartTheme';
import { exportRowsToExcel, formatNumber, STATUS_BADGES } from '../utils/manpowerHelpers';
import EmployeeKpiModal from './EmployeeKpiModal';

const LEVEL_ORDER = ['L1', 'L2', 'L3', 'L4', 'L5', 'ไม่ระบุ'];
const EDU_ORDER = ['ปริญญาโท', 'ปริญญาตรี', 'ปวส.', 'ปวช.', 'ม.6', 'ม.3', 'ไม่ระบุ'];
const EMP_GROUP_ORDER = ['พนักงานประจำ', 'พนักงานสัญญาจ้าง', 'นักศึกษา', 'ไม่ระบุ'];
const EXTRA_COLORS = ['#0284c7', '#7c3aed', '#0d9488', '#ea580c', '#65a30d', '#db2777', '#64748b'];

const CHART_PALETTE = [...MES_CHART_PALETTE, ...EXTRA_COLORS];

const STATUS_OPTIONS = [
  { id: 'ALL', label: 'ทุกสถานะเข้างาน' },
  { id: 'PRESENT_AND_LATE', label: 'มาทำงาน (ตรงเวลา + สาย)' },
  { id: 'PRESENT', label: 'มาตรงเวลา (PRESENT)' },
  { id: 'LATE', label: 'มาสาย (LATE)' },
  { id: 'ABSENT', label: 'ขาดงาน (ABSENT)' },
  { id: 'LEAVE', label: 'ลางาน (ป่วย/กิจ/พักร้อน)' },
  { id: 'HOLIDAY_WAITING', label: 'วันหยุด / รอสแกน' },
];

const PIE_TOOLTIP_STYLE = {
  backgroundColor: 'rgba(15, 23, 42, 0.94)',
  border: '1px solid rgba(51, 65, 85, 0.8)',
  borderRadius: '10px',
  color: '#f8fafc',
  fontSize: '12px',
  padding: '8px 12px',
};

function normVal(raw) {
  const v = String(raw ?? '').trim();
  return v !== '' ? v : 'ไม่ระบุ';
}

function classifyEmpGroup(row) {
  const raw = `${row.position || ''} ${row.emp_type || ''}`.trim();
  if (/นักศึกษา|ฝึกงาน/i.test(raw)) return 'นักศึกษา';
  if (/สัญญาจ้าง|contract/i.test(raw)) return 'พนักงานสัญญาจ้าง';
  if (raw !== '') return 'พนักงานประจำ';
  return 'ไม่ระบุ';
}

function matchesStatusFilter(rowStatus, filter) {
  const st = String(rowStatus || '').toUpperCase();
  if (filter === 'ALL') return true;
  if (filter === 'PRESENT_AND_LATE') return st === 'PRESENT' || st === 'LATE';
  if (filter === 'LEAVE') return ['SICK', 'BUSINESS', 'VACATION', 'LEAVE'].includes(st);
  if (filter === 'HOLIDAY_WAITING') return ['HOLIDAY', 'WAITING', 'GHOST'].includes(st);
  return st === filter;
}

function aggregateSeries(rows, getter, orderList = null) {
  const counts = new Map();
  for (const r of rows) {
    const key = getter(r);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const entries = Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  if (orderList) {
    entries.sort((a, b) => {
      const ia = orderList.indexOf(a.name);
      const ib = orderList.indexOf(b.name);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.value - a.value;
    });
  } else {
    entries.sort((a, b) => {
      if (a.name === 'ไม่ระบุ') return 1;
      if (b.name === 'ไม่ระบุ') return -1;
      return b.value - a.value;
    });
  }
  return entries.map((item, idx) => ({
    ...item,
    color: item.name === 'ไม่ระบุ' ? '#94a3b8' : CHART_PALETTE[idx % CHART_PALETTE.length],
  }));
}

function DonutCard({ title, Icon, iconColor, data, activeValue, onSelect, headerExtra, loading }) {
  const total = useMemo(() => data.reduce((s, d) => s + d.value, 0), [data]);

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
          <h4 className="truncate text-xs font-bold text-slate-800 dark:text-white">{title}</h4>
        </div>
        {headerExtra}
      </div>

      {loading && total === 0 ? (
        <div className="flex h-[200px] items-center justify-center">
          <div className="h-32 w-32 animate-pulse rounded-full border-[18px] border-slate-200 dark:border-slate-700" />
        </div>
      ) : total === 0 ? (
        <div className="flex h-[200px] items-center justify-center text-xs text-slate-400">
          ไม่มีข้อมูลตามตัวกรองที่เลือก
        </div>
      ) : (
        <div className="grid h-[200px] grid-cols-12 items-center gap-2">
          <div className="relative col-span-6 h-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="56%"
                  outerRadius="86%"
                  paddingAngle={1.5}
                  isAnimationActive={false}
                  className="cursor-pointer focus:outline-none"
                  onClick={(entry) => {
                    if (entry?.name) onSelect(entry.name);
                  }}
                >
                  {data.map((entry) => {
                    const isActive = activeValue === 'ALL' || activeValue === entry.name;
                    return (
                      <Cell
                        key={entry.name}
                        fill={entry.color}
                        fillOpacity={isActive ? 1 : 0.28}
                        stroke={activeValue === entry.name ? '#0f172a' : '#ffffff'}
                        strokeWidth={activeValue === entry.name ? 2.5 : 1.5}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  contentStyle={PIE_TOOLTIP_STYLE}
                  formatter={(val, name) => {
                    const pct = total > 0 ? ((Number(val) / total) * 100).toFixed(1) : '0.0';
                    return [`${val} คน (${pct}%)`, name];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] font-semibold text-slate-400">
                {activeValue !== 'ALL' ? 'กรองอยู่' : 'ทั้งหมด'}
              </span>
              <span className="text-xl font-black text-slate-800 dark:text-white tabular-nums">
                {formatNumber(total)}
              </span>
            </div>
          </div>

          <div className="col-span-6 max-h-[190px] space-y-1 overflow-y-auto pr-1 text-[11px] custom-scrollbar">
            {data.map((item) => {
              const selected = activeValue === item.name;
              const dimmed = activeValue !== 'ALL' && !selected;
              const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0.0';
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => onSelect(item.name)}
                  className={`flex w-full items-center justify-between gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors ${
                    selected
                      ? 'bg-indigo-50 ring-1 ring-indigo-400 dark:bg-indigo-950/60 dark:ring-indigo-500'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-700/60'
                  } ${dimmed ? 'opacity-45' : 'opacity-100'}`}
                  title={`คลิกเพื่อกรอง ${item.name}`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">{item.name}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                    {item.value} ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function SortIcon({ active, dir }) {
  if (!active) return <ArrowUpDown className="h-3 w-3 opacity-35" />;
  return dir === 'asc' ? <ArrowUp className="h-3 w-3 text-indigo-600 dark:text-indigo-400" /> : <ArrowDown className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />;
}

export default function WorkforceProfilePanel({
  date,
  hcGroup,
  structure,
  refreshSignal = 0,
  canEdit = false,
  onOpenMaster,
}) {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [selectedKpiEmp, setSelectedKpiEmp] = useState(null);

  const [lineFilter, setLineFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [eduFilter, setEduFilter] = useState('ALL');
  const [posFilter, setPosFilter] = useState('ALL');
  const [posMode, setPosMode] = useState('group'); // group | position | jd_role
  const [search, setSearch] = useState('');
  const [sortCfg, setSortCfg] = useState({ col: 'emp_level', dir: 'asc' });

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manpowerOpsApi.readDaily({ date, hcGroup });
      setRows(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      showToast(err?.message || 'ไม่สามารถโหลดข้อมูลโครงสร้างกำลังพลได้', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, hcGroup, showToast]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows, refreshSignal]);

  const lineOptions = useMemo(() => {
    const fromRows = rows.map((r) => String(r.line || '').trim()).filter(Boolean);
    const fromStruct = Array.isArray(structure?.lines) ? structure.lines : [];
    return Array.from(new Set([...fromRows, ...fromStruct])).sort();
  }, [rows, structure]);

  const baseRows = useMemo(() => rows.filter((r) => {
    if (lineFilter !== 'ALL' && String(r.line || '').trim() !== lineFilter) return false;
    if (!matchesStatusFilter(r.status, statusFilter)) return false;
    return true;
  }), [rows, lineFilter, statusFilter]);

  const getPosValue = useCallback(
    (r) => {
      if (posMode === 'group') return classifyEmpGroup(r);
      if (posMode === 'jd_role') return normVal(r.jd_role);
      return normVal(r.position);
    },
    [posMode],
  );

  // Power BI-style cross-filtering: each chart filters by the other 2 charts + base filters
  const levelData = useMemo(() => {
    const subset = baseRows.filter((r) => {
      if (eduFilter !== 'ALL' && normVal(r.education_level) !== eduFilter) return false;
      if (posFilter !== 'ALL' && getPosValue(r) !== posFilter) return false;
      return true;
    });
    return aggregateSeries(subset, (r) => normVal(r.emp_level), LEVEL_ORDER);
  }, [baseRows, eduFilter, posFilter, getPosValue]);

  const eduData = useMemo(() => {
    const subset = baseRows.filter((r) => {
      if (levelFilter !== 'ALL' && normVal(r.emp_level) !== levelFilter) return false;
      if (posFilter !== 'ALL' && getPosValue(r) !== posFilter) return false;
      return true;
    });
    return aggregateSeries(subset, (r) => normVal(r.education_level), EDU_ORDER);
  }, [baseRows, levelFilter, posFilter, getPosValue]);

  const posData = useMemo(() => {
    const subset = baseRows.filter((r) => {
      if (levelFilter !== 'ALL' && normVal(r.emp_level) !== levelFilter) return false;
      if (eduFilter !== 'ALL' && normVal(r.education_level) !== eduFilter) return false;
      return true;
    });
    return aggregateSeries(subset, getPosValue, posMode === 'group' ? EMP_GROUP_ORDER : null);
  }, [baseRows, levelFilter, eduFilter, getPosValue, posMode]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = baseRows.filter((r) => {
      if (levelFilter !== 'ALL' && normVal(r.emp_level) !== levelFilter) return false;
      if (eduFilter !== 'ALL' && normVal(r.education_level) !== eduFilter) return false;
      if (posFilter !== 'ALL' && getPosValue(r) !== posFilter) return false;
      if (q) {
        const hay = `${r.emp_id || ''} ${r.name_th || ''} ${r.line || ''} ${r.position || ''} ${r.jd_role || ''} ${r.education_level || ''} ${r.emp_level || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dirMul = sortCfg.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      const col = sortCfg.col;
      if (col === 'emp_level') {
        const va = LEVEL_ORDER.indexOf(normVal(a.emp_level));
        const vb = LEVEL_ORDER.indexOf(normVal(b.emp_level));
        const ra = va === -1 ? 99 : va;
        const rb = vb === -1 ? 99 : vb;
        if (ra !== rb) return (ra - rb) * dirMul;
        return String(a.emp_id || '').localeCompare(String(b.emp_id || ''));
      }
      if (col === 'education_level') {
        const va = EDU_ORDER.indexOf(normVal(a.education_level));
        const vb = EDU_ORDER.indexOf(normVal(b.education_level));
        const ra = va === -1 ? 99 : va;
        const rb = vb === -1 ? 99 : vb;
        if (ra !== rb) return (ra - rb) * dirMul;
        return String(a.emp_id || '').localeCompare(String(b.emp_id || ''));
      }
      const sa = String(a[col] || '');
      const sb = String(b[col] || '');
      return sa.localeCompare(sb, 'th') * dirMul;
    });
    return list;
  }, [baseRows, levelFilter, eduFilter, posFilter, getPosValue, search, sortCfg]);

  const toggleSort = (col) => {
    setSortCfg((prev) => (prev.col === col
      ? { col, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
      : { col, dir: 'asc' }));
  };

  const hasActiveFilters = lineFilter !== 'ALL'
    || statusFilter !== 'ALL'
    || levelFilter !== 'ALL'
    || eduFilter !== 'ALL'
    || posFilter !== 'ALL'
    || search.trim() !== '';

  const clearAllFilters = () => {
    setLineFilter('ALL');
    setStatusFilter('ALL');
    setLevelFilter('ALL');
    setEduFilter('ALL');
    setPosFilter('ALL');
    setSearch('');
  };

  const handleExport = () => {
    if (!filteredRows.length) {
      showToast('ไม่มีข้อมูลสำหรับส่งออก Excel', 'warning');
      return;
    }
    const exportData = filteredRows.map((r) => ({
      รหัสพนักงาน: r.emp_id,
      'ชื่อ-สกุล': r.name_th || '-',
      สายงาน: r.line || '-',
      ประเภทพนักงาน: classifyEmpGroup(r),
      ตำแหน่ง: r.position || '-',
      'หน้าที่หลักตาม JD': r.jd_role || '-',
      วุฒิการศึกษา: r.education_level || '-',
      Level: r.emp_level || '-',
      สถานะวันนี้: STATUS_BADGES[String(r.status || '').toUpperCase()]?.label || r.status || '-',
    }));
    exportRowsToExcel(exportData, 'Workforce_Profile', `Manpower_Profile_${hcGroup}_${date}.xlsx`);
    showToast('ส่งออกข้อมูลโครงสร้างกำลังพลเรียบร้อยแล้ว', 'success');
  };

  return (
    <div className="space-y-3">
      {/* Slim Filter Toolbar */}
      <div className="sticky top-[58px] z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 backdrop-blur-sm px-3.5 py-2 shadow-2xs dark:border-slate-700 dark:bg-slate-800/95">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lineFilter}
            onChange={(e) => setLineFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
          >
            <option value="ALL">ทุกสายผลิต (All Lines)</option>
            {lineOptions.map((ln) => (
              <option key={ln} value={ln}>สาย: {ln}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัส, ชื่อ, JD, วุฒิ..."
              className="min-h-[38px] w-48 sm:w-56 rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <FilterX className="h-3.5 w-3.5" />
              ล้างตัวกรอง
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredRows.length === 0}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            ส่งออก Excel
          </button>
        </div>
      </div>

      {/* Active Cross-Filter Chips */}
      {(levelFilter !== 'ALL' || eduFilter !== 'ALL' || posFilter !== 'ALL') && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-slate-500">ตัวกรองจากกราฟ:</span>
          {levelFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setLevelFilter('ALL')}
              className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5 font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
            >
              Level: {levelFilter} <X className="h-3 w-3" />
            </button>
          )}
          {eduFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setEduFilter('ALL')}
              className="inline-flex items-center gap-1 rounded-full border border-cyan-300 bg-cyan-50 px-2.5 py-0.5 font-bold text-cyan-700 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-300"
            >
              วุฒิ: {eduFilter} <X className="h-3 w-3" />
            </button>
          )}
          {posFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setPosFilter('ALL')}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              {posMode === 'group' ? 'ประเภท' : posMode === 'jd_role' ? 'JD' : 'ตำแหน่ง'}: {posFilter} <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* 3 Cross-Filtering Donut Charts */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <DonutCard
          title="Level พนักงาน"
          Icon={Layers}
          iconColor="text-blue-600 dark:text-blue-400"
          data={levelData}
          activeValue={levelFilter}
          loading={loading}
          onSelect={(val) => setLevelFilter((cur) => (cur === val ? 'ALL' : val))}
        />
        <DonutCard
          title="วุฒิการศึกษา"
          Icon={GraduationCap}
          iconColor="text-cyan-600 dark:text-cyan-400"
          data={eduData}
          activeValue={eduFilter}
          loading={loading}
          onSelect={(val) => setEduFilter((cur) => (cur === val ? 'ALL' : val))}
        />
        <DonutCard
          title={posMode === 'group' ? 'สัดส่วนประเภทพนักงาน' : posMode === 'jd_role' ? 'หน้าที่หลักตาม JD' : 'สัดส่วนพนักงานตามตำแหน่ง'}
          Icon={Briefcase}
          iconColor="text-indigo-600 dark:text-indigo-400"
          data={posData}
          activeValue={posFilter}
          loading={loading}
          onSelect={(val) => setPosFilter((cur) => (cur === val ? 'ALL' : val))}
          headerExtra={(
            <div className="inline-flex shrink-0 rounded-md bg-slate-100 p-0.5 text-[10px] font-bold dark:bg-slate-900">
              {[
                { id: 'group', label: 'กลุ่ม' },
                { id: 'position', label: 'ตำแหน่ง' },
                { id: 'jd_role', label: 'JD' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPosMode(opt.id);
                    setPosFilter('ALL');
                  }}
                  className={`rounded px-2 py-0.5 transition-colors ${
                    posMode === opt.id
                      ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        />
      </div>

      {/* Workforce Profile Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold text-slate-800 dark:text-white">
              ตารางข้อมูลโครงสร้างกำลังพล
            </h4>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 tabular-nums">
              {filteredRows.length} / {rows.length} คน
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            คลิกชิ้นกราฟหรือรายการด้านข้างเพื่อกรองผสมได้หลายมิติ (เช่น L5 + ปวช. + สายผลิต)
          </span>
        </div>

        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-bold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              <tr>
                {[
                  { id: 'emp_id', label: 'รหัส' },
                  { id: 'name_th', label: 'ชื่อ-สกุล' },
                  { id: 'line', label: 'สายงาน' },
                  { id: 'position', label: 'ตำแหน่ง' },
                  { id: 'jd_role', label: 'หน้าที่หลักตาม JD' },
                  { id: 'education_level', label: 'วุฒิการศึกษา' },
                  { id: 'emp_level', label: 'Level', center: true },
                  { id: 'status', label: 'สถานะวันนี้', center: true },
                ].map((col) => (
                  <th
                    key={col.id}
                    onClick={() => toggleSort(col.id)}
                    className={`cursor-pointer select-none whitespace-nowrap px-3 py-2.5 hover:text-slate-900 dark:hover:text-white ${col.center ? 'text-center' : ''}`}
                  >
                    <span className={`inline-flex items-center gap-1 ${col.center ? 'justify-center' : ''}`}>
                      {col.label}
                      <SortIcon active={sortCfg.col === col.id} dir={sortCfg.dir} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
              {loading && rows.length === 0 ? (
                <>
                  <tr>
                    <td colSpan={8} className="px-4 py-4 text-center">
                      <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        กำลังโหลดและประมวลผลข้อมูลโครงสร้างกำลังพล...
                      </span>
                    </td>
                  </tr>
                  {[0, 1, 2, 3, 4, 5].map((idx) => (
                    <tr key={`wp-sk-${idx}`}>
                      <td colSpan={8} className="px-4 py-2">
                        <div className="h-7 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-700/60" />
                      </td>
                    </tr>
                  ))}
                </>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    ไม่พบข้อมูลพนักงานตามตัวกรองที่เลือก
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const stKey = String(r.status || '').toUpperCase();
                  const stMeta = STATUS_BADGES[stKey] || { label: stKey || '-', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200' };
                  const levelText = r.emp_level || '-';
                  return (
                    <tr key={r.emp_id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/40">
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {canEdit && onOpenMaster ? (
                          <button
                            type="button"
                            onClick={() => onOpenMaster(r.emp_id)}
                            className="hover:underline"
                            title="คลิกเพื่อแก้ไขข้อมูลพนักงาน"
                          >
                            {r.emp_id}
                          </button>
                        ) : (
                          r.emp_id
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-800 dark:text-white">
                        <button
                          type="button"
                          onClick={() => setSelectedKpiEmp({ empId: r.emp_id, empName: r.name_th })}
                          className="inline-flex items-center gap-1.5 text-left hover:text-indigo-600 hover:underline dark:hover:text-indigo-400 cursor-pointer"
                          title="คลิกดูสถิติ YTD KPI รายบุคคล"
                        >
                          <span>{r.name_th || '-'}</span>
                          <BarChart2 className="h-3.5 w-3.5 shrink-0 text-indigo-500/80" />
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">{r.line || '-'}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">{r.position || '-'}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">{r.jd_role || '-'}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700 dark:text-slate-200">{r.education_level || '-'}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-center">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          levelText === 'L2'
                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300'
                            : levelText === 'L3'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                              : levelText === 'L4'
                                ? 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300'
                                : levelText === 'L5'
                                  ? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                  : 'bg-slate-50 text-slate-400 dark:bg-slate-800'
                        }`}>
                          {levelText}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-center">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${stMeta.cls}`}>
                          {stMeta.label}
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

      {selectedKpiEmp && (
        <EmployeeKpiModal
          empId={selectedKpiEmp.empId}
          empName={selectedKpiEmp.empName}
          defaultStartDate={`${date.slice(0, 4)}-01-01`}
          defaultEndDate={date}
          onClose={() => setSelectedKpiEmp(null)}
        />
      )}
    </div>
  );
}
