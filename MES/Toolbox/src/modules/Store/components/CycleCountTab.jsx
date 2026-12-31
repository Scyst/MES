import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import {
  Layers, Award, Search, Play, RefreshCw, CheckCircle2,
  Clock, MapPin, X, AlertTriangle, Check, ShieldCheck,
  TrendingUp, BarChart2, Settings, ArrowRight, Loader2, FileCheck2, Download, Box
} from 'lucide-react';
import { storeApi } from '../../../shared/services/storeApi';
import { buildAndDownloadLocationPalletExcel } from '../utils/exportLocationPalletExcel';
import CountingView from './CountingView';
import ZoneSettingsModal from './ZoneSettingsModal';
import ZoneHealthModal from './ZoneHealthModal';
import CycleCountAuditModal from './CycleCountAuditModal';

const StoreWarehouse3DCanvas = lazy(() => import('./StoreWarehouse3DCanvas'));

export default function CycleCountTab({ onNavigateTab }) {
  const [locations, setLocations] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedZone, setSelectedZone] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [viewMode, setViewMode] = useState('2d'); // '2d' | '3d'
  const [showMobileIraDetails, setShowMobileIraDetails] = useState(false);
  const [categoriesData, setCategoriesData] = useState({ categories: [], sub_types: {} });
  const [selectedMatType, setSelectedMatType] = useState('ALL');
  const [selectedSubType, setSelectedSubType] = useState('ALL');
  const [isExportingPallet, setIsExportingPallet] = useState(false);

  // Modals
  const [isZoneSettingsOpen, setIsZoneSettingsOpen] = useState(false);
  const [isHealthModalOpen, setIsHealthModalOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [healthData, setHealthData] = useState(null);
  const [loadingHealth, setLoadingHealth] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await storeApi.getLocationZones();
      if (res.success) {
        setLocations(res.locations || []);
        setZones(res.zones || []);
      }
    } catch (err) {
      console.error('Failed to load location zones:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchHealthMetrics = async () => {
    setLoadingHealth(true);
    try {
      const res = await storeApi.getZoneHealthMetrics();
      if (res.success) {
        setHealthData(res.data || res);
      }
    } catch (err) {
      console.error('Failed to load IRA health metrics:', err);
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    fetchData();
    fetchHealthMetrics();
    storeApi
      .getMaterialCategories()
      .then((res) => {
        if (res?.success) {
          const payload = res.data || res;
          setCategoriesData({
            categories: payload.categories || [],
            sub_types: payload.sub_types || {}
          });
        }
      })
      .catch((err) => console.warn('Failed to load material categories:', err));
  }, []);

  const handleStartSession = async (loc) => {
    if (!loc) return;
    try {
      const res = await storeApi.startCycleCountSession(loc.location_id, {
        materialType: selectedMatType,
        subType: selectedMatType === 'ALL' ? 'ALL' : selectedSubType
      });
      if (res.success) {
        const details = Array.isArray(res.details) ? res.details : [];
        const countedFromDetails = details.filter((d) => d.actual_qty !== null && d.actual_qty !== undefined);
        setActiveSession({
          session_id: res.session_id,
          location_id: loc.location_id,
          location_name: loc.location_name,
          zone_name: loc.zone_name,
          filter_material_type: res.filter_material_type || null,
          filter_sub_type: res.filter_sub_type || null,
          counted_items: res.counted_items || countedFromDetails,
          expected_items: res.expected_items || [],
          recount_items: Array.isArray(res.recount_items) ? res.recount_items : []
        });
      } else {
        alert(res.message || 'ไม่สามารถเริ่มเซสชั่นตรวจนับได้');
      }
    } catch (err) {
      alert(err.message || 'เกิดข้อผิดพลาดในการเริ่มเซสชั่น');
    }
  };

  const handleExportPalletReport = async () => {
    if (isExportingPallet) return;
    try {
      setIsExportingPallet(true);
      const locId = selectedLocation?.location_id || 'ALL';
      const locLabel = selectedLocation?.location_name || 'STORE_ALL';
      const res = await storeApi.getLocationPalletReport({
        locationType: 'STORE',
        locationId: locId,
        materialType: selectedMatType,
        subType: selectedMatType === 'ALL' ? 'ALL' : selectedSubType,
        hideZero: true
      });
      if (!res?.success || !res?.data) {
        alert(res?.message || 'ไม่สามารถดึงข้อมูลรายงานรายพาเลทได้');
        return;
      }
      const result = buildAndDownloadLocationPalletExcel(res.data, { locationLabel: locLabel });
      if (!result.exported) {
        alert('ไม่พบยอดสต๊อกหรือพาเลทตามเงื่อนไขที่เลือก');
      }
    } catch (err) {
      console.error('Export Pallet Report Error:', err);
      alert('เกิดข้อผิดพลาดในการส่งออก Excel: ' + err.message);
    } finally {
      setIsExportingPallet(false);
    }
  };

  // Status counts
  const statusCounts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let completed = 0;

    locations.forEach((loc) => {
      const st = loc.session_status || 'PENDING';
      if (st === 'COMPLETED') completed++;
      else if (st === 'IN_PROGRESS') inProgress++;
      else pending++;
    });

    return {
      all: locations.length,
      pending,
      inProgress,
      completed
    };
  }, [locations]);

  // Filter locations
  const filteredLocations = useMemo(() => {
    return locations.filter((loc) => {
      const st = loc.session_status || 'PENDING';
      const matchSearch = (loc.location_name || '').toLowerCase().includes(search.toLowerCase());
      const matchZone = selectedZone === 'ALL' || (loc.zone_name || '') === selectedZone;
      const matchStatus = statusFilter === 'ALL' || st === statusFilter;

      return matchSearch && matchZone && matchStatus;
    });
  }, [locations, search, selectedZone, statusFilter]);

  // Group locations by zone
  const groupedByZone = useMemo(() => {
    return filteredLocations.reduce((acc, loc) => {
      const zone = loc.zone_name || 'อื่น ๆ (Others)';
      if (!acc[zone]) acc[zone] = [];
      acc[zone].push(loc);
      return acc;
    }, {});
  }, [filteredLocations]);

  if (activeSession) {
    return (
      <CountingView
        session={activeSession}
        onBack={() => {
          setActiveSession(null);
          setSelectedLocation(null);
          fetchData();
        }}
        onSessionFinished={() => {
          setActiveSession(null);
          setSelectedLocation(null);
          fetchData();
          fetchHealthMetrics();
        }}
      />
    );
  }

  const overall = healthData?.overall || {};
  const completedLocationsCount = statusCounts.completed;
  const totalLocationsCount = statusCounts.all || 70;
  const progressPct = totalLocationsCount > 0 
    ? Math.round((completedLocationsCount / totalLocationsCount) * 100) 
    : 0;

  return (
    <div className="flex flex-col h-full space-y-3 animate-fadeIn relative pb-20">
      {/* 1. IRA Health & Metrics Header Card */}
      <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-gradient-to-br from-white to-slate-50/80 dark:from-slate-900 dark:to-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-xs flex-shrink-0">
        {/* Desktop Header */}
        <div className="hidden sm:flex flex-row items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                ดัชนีความแม่นยำสต็อก (IRA)
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {overall.cycle_label || 'รอบการตรวจนับปัจจุบัน'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportPalletReport}
              disabled={isExportingPallet}
              title={selectedLocation ? `Export รายพาเลทคลัง ${selectedLocation.location_name}` : 'Export รายงานสต๊อกราย Location แจกแจงรายพาเลท'}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-800 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingPallet ? 'กำลังส่งออก...' : 'Export รายพาเลท'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsHealthModalOpen(true);
                fetchHealthMetrics();
              }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors flex items-center gap-1.5 border border-blue-200 dark:border-blue-800 cursor-pointer"
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>รายงานสุขภาพคลัง (IRA)</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAuditModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>ใบรับรอง Audit (ISO/IATF)</span>
            </button>
            <button
              type="button"
              onClick={() => setIsZoneSettingsOpen(true)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>จัดการโซน</span>
            </button>
          </div>
        </div>

        {/* Mobile Mini Header (Single Sleek Row on Mobile) */}
        <div className="sm:hidden flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-bold">
              <Award className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <span>IRA {overall.ira_item_pct !== undefined && overall.ira_item_pct !== null ? `${Number(overall.ira_item_pct).toFixed(1)}%` : '-'}</span>
              <span className="text-[10px] text-emerald-600 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200 font-bold">{overall.grade || 'N/A'}</span>
              <span className="text-slate-300">·</span>
              <span className="text-[11px] text-blue-600 font-mono font-bold">{completedLocationsCount}/{totalLocationsCount}</span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleExportPalletReport}
              disabled={isExportingPallet}
              title="Export รายพาเลท"
              className="p-1 rounded-lg text-emerald-700 bg-emerald-50 border border-emerald-200 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsHealthModalOpen(true);
                fetchHealthMetrics();
              }}
              title="รายงาน IRA"
              className="p-1 rounded-lg text-blue-700 bg-blue-50 border border-blue-200"
            >
              <BarChart2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsZoneSettingsOpen(true)}
              title="จัดการโซน"
              className="p-1 rounded-lg text-slate-700 bg-slate-100 border border-slate-200"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowMobileIraDetails(!showMobileIraDetails)}
              className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-1 rounded-lg border border-slate-200 cursor-pointer"
            >
              {showMobileIraDetails ? 'ย่อ' : 'รายละเอียด'}
            </button>
          </div>
        </div>

        {/* 3 Metric Cards: Always visible on desktop, toggleable on mobile */}
        <div className={`${showMobileIraDetails ? 'grid' : 'hidden sm:grid'} grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 mt-2 sm:mt-0 border-t border-slate-100 dark:border-slate-800 sm:border-0`}>
          {/* 1. Item-Level IRA */}
          <div className="p-2.5 sm:p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/80 flex items-center justify-between shadow-2xs">
            <div>
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 block uppercase tracking-wider">
                แม่นยำรายชิ้น (Item IRA)
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="font-mono font-black text-xl sm:text-2xl text-slate-900 dark:text-slate-100">
                  {overall.ira_item_pct !== undefined && overall.ira_item_pct !== null ? `${Number(overall.ira_item_pct).toFixed(1)}%` : '-'}
                </span>
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                  {overall.grade ? `เกรด ${overall.grade}` : 'ยังไม่ตรวจ'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400">เกณฑ์เป้าหมาย ≥ 95.0%</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>

          {/* 2. Value-Weighted IRA */}
          <div className="p-2.5 sm:p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/80 flex items-center justify-between shadow-2xs">
            <div>
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 block uppercase tracking-wider">
                แม่นยำมูลค่า (Value IRA)
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="font-mono font-black text-xl sm:text-2xl text-emerald-600 dark:text-emerald-400">
                  {overall.ira_value_pct !== undefined && overall.ira_value_pct !== null ? `${Number(overall.ira_value_pct).toFixed(1)}%` : '-'}
                </span>
                <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                  {overall.grade_text || 'รอตรวจนับ'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400">ยอดเงินตรงกับระบบบัญชี SAP</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          {/* 3. Progress */}
          <div className="p-2.5 sm:p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-700/80 flex flex-col justify-between shadow-2xs">
            <div className="flex justify-between items-center">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                ความคืบหน้ารอบตรวจนับ
              </span>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                เหลือ {statusCounts.pending + statusCounts.inProgress} คลัง
              </span>
            </div>
            <div className="flex items-baseline justify-between mt-1 mb-1.5">
              <span className="font-mono font-black text-xl sm:text-2xl text-blue-600 dark:text-blue-400">
                {completedLocationsCount} / {totalLocationsCount}
                <span className="text-xs font-normal text-slate-400 ml-1">คลัง</span>
              </span>
              <span className="text-xs font-bold font-mono text-slate-600 dark:text-slate-300">
                {progressPct}%
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
              <div 
                className="bg-blue-600 h-full rounded-full transition-all duration-500" 
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Filter & Toolbar */}
      <div className="p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 flex-shrink-0">
        {/* Left: Search & Zone Dropdown */}
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาคลัง (เช่น A1, B1)..."
              className="w-full text-xs pl-8 pr-7 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="text-xs py-1.5 sm:py-2 px-2 sm:px-3 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer outline-none focus:ring-2 focus:ring-blue-500 max-w-[130px] sm:max-w-[160px] truncate flex-shrink-0"
          >
            <option value="ALL">ทุกโซน ({locations.length})</option>
            {zones.map((z, idx) => {
              const zoneVal = typeof z === 'string' ? z : (z?.zone_name || z?.name || String(z));
              return (
                <option key={idx} value={String(zoneVal)}>
                  {String(zoneVal)}
                </option>
              );
            })}
          </select>

          <select
            value={selectedMatType}
            onChange={(e) => {
              setSelectedMatType(e.target.value);
              setSelectedSubType('ALL');
            }}
            title="เลือกนับเฉพาะ Type หลัก"
            className="text-xs py-1.5 sm:py-2 px-2 sm:px-2.5 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer outline-none focus:ring-2 focus:ring-blue-500 max-w-[130px] truncate flex-shrink-0"
          >
            <option value="ALL">ทุก Type (นับทั้งหมด)</option>
            {(categoriesData.categories || []).map((c) => (
              <option key={c.type} value={c.type}>
                {c.type} · {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedSubType}
            onChange={(e) => setSelectedSubType(e.target.value)}
            disabled={selectedMatType === 'ALL'}
            title="เลือกนับเฉพาะ Sub-Type"
            className="text-xs py-1.5 sm:py-2 px-2 sm:px-2.5 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer outline-none focus:ring-2 focus:ring-blue-500 max-w-[140px] truncate flex-shrink-0 disabled:opacity-45"
          >
            <option value="ALL">ทุก Sub-Type</option>
            {((categoriesData.sub_types && categoriesData.sub_types[selectedMatType]) || []).map((s) => (
              <option key={s.val} value={s.val}>
                {s.text || s.name || s.val}
              </option>
            ))}
            {selectedMatType !== 'ALL' && (
              <option value="UNSPECIFIED">ยังไม่ระบุหมวดย่อย</option>
            )}
          </select>

          <button
            type="button"
            onClick={fetchData}
            title="รีเฟรชข้อมูลคลัง"
            className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg sm:rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 transition-colors cursor-pointer flex-shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Right: Status Filter Pills (Single-row horizontal scroll on mobile) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap flex-nowrap py-0.5 -mx-0.5 px-0.5 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            ทั้งหมด ({statusCounts.all})
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('PENDING')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              statusFilter === 'PENDING'
                ? 'bg-slate-700 text-white shadow-2xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            <span>รอตรวจ ({statusCounts.pending})</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('IN_PROGRESS')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              statusFilter === 'IN_PROGRESS'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            <span>กำลังเช็ค ({statusCounts.inProgress})</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('COMPLETED')}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
              statusFilter === 'COMPLETED'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            <Check className="w-3 h-3" />
            <span>เสร็จสิ้น ({statusCounts.completed})</span>
          </button>

          <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 shrink-0 mx-0.5" />

          <div className="flex items-center p-0.5 rounded-lg sm:rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-2 py-1 rounded-md sm:rounded-lg text-[11px] font-bold transition cursor-pointer ${
                viewMode === '2d'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              2D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-2 py-1 rounded-md sm:rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <Box className="w-3 h-3" />
              <span>3D Rack</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Visual Warehouse Map Area (Scrollable with Responsive Rack Slots or 3D Rack View) */}
      <div className={`flex-1 overflow-y-auto space-y-3 ${selectedLocation ? 'pb-28' : 'pb-6'}`}>
        {loading && locations.length === 0 ? (
          <div className="py-24 text-center text-slate-400">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin mx-auto mb-3" />
            <p className="text-sm font-semibold">กำลังโหลดแผนผังคลังสินค้า (Visual Map)...</p>
          </div>
        ) : Object.keys(groupedByZone).length === 0 ? (
          <div className="py-24 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <MapPin className="w-10 h-10 mx-auto mb-2 text-slate-300" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">ไม่พบคลังสินค้าตามเงื่อนไขที่เลือก</p>
            <p className="text-xs text-slate-400 mt-1">ลองเปลี่ยนสถานะตัวกรอง หรือค้นหาชื่อคลังอื่น</p>
          </div>
        ) : viewMode === '3d' ? (
          <Suspense
            fallback={
              <div className="h-[440px] sm:h-[520px] flex items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 text-xs font-semibold gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                <span>กำลังโหลดแผนผังคลัง 3D...</span>
              </div>
            }
          >
            <StoreWarehouse3DCanvas
              mode="cycle-count"
              locations={filteredLocations}
              selectedLocationId={selectedLocation?.location_id || null}
              onSelectLocation={(loc) => setSelectedLocation(loc && selectedLocation?.location_id === loc.location_id ? null : loc)}
              onPrimaryAction={(loc) => handleStartSession(loc)}
              primaryActionLabel="เริ่มตรวจนับคลังนี้"
              heightClass="h-[440px] sm:h-[520px]"
            />
          </Suspense>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {Object.entries(groupedByZone).map(([zoneName, locs]) => {
              const completedInZone = locs.filter(l => l.session_status === 'COMPLETED').length;
              const inProgressInZone = locs.filter(l => l.session_status === 'IN_PROGRESS').length;
              const isAllCompleted = completedInZone === locs.length && locs.length > 0;

              return (
                <div
                  key={zoneName}
                  className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs flex flex-col justify-start transition-all hover:border-slate-300 dark:hover:border-slate-700"
                >
                  {/* Zone Header Bar */}
                  <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <Layers className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wide truncate" title={zoneName}>
                          {zoneName}
                        </h3>
                      </div>
                    </div>

                    {/* Zone Completion Status Pill */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAllCompleted ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                          <Check className="w-2.5 h-2.5 text-emerald-600" />
                          <span>ครบ {locs.length}</span>
                        </span>
                      ) : inProgressInZone > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          <span>นับ ({completedInZone}/{locs.length})</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                          รอ ({locs.length})
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Warehouse Rack Grid (Compact 3-4 cols per Bay card) */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {locs.map((loc) => {
                      const isSelected = selectedLocation?.location_id === loc.location_id;
                      const status = loc.session_status || 'PENDING';
                      const hasRecount = (loc.recount_needed_count || 0) > 0;

                      let btnStyle = 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:border-slate-400 hover:bg-slate-50';
                      let statusLabel = 'รอตรวจ';
                      let statusColor = 'text-slate-400';

                      if (status === 'IN_PROGRESS') {
                        btnStyle = 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200 shadow-xs ring-1 ring-amber-300';
                        statusLabel = 'กำลังเช็ค';
                        statusColor = 'text-amber-700 font-bold';
                      } else if (status === 'COMPLETED') {
                        btnStyle = 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100';
                        statusLabel = 'เสร็จสิ้น';
                        statusColor = 'text-emerald-700 font-bold';
                      }

                      if (isSelected) {
                        btnStyle = 'bg-blue-50/90 dark:bg-blue-950/60 border-2 border-blue-600 dark:border-blue-500 text-blue-800 dark:text-blue-200 shadow-md ring-4 ring-blue-500/20 transform -translate-y-0.5';
                      }

                      return (
                        <button
                          key={loc.location_id}
                          type="button"
                          onClick={() => setSelectedLocation(isSelected ? null : loc)}
                          className={`h-13 sm:h-14 rounded-lg border flex flex-col items-center justify-center p-1 transition-all duration-150 active:scale-95 cursor-pointer touch-manipulation relative group ${btnStyle}`}
                        >
                          {/* Status Icon Indicator on Top-Left */}
                          {status === 'COMPLETED' ? (
                            <span className="absolute top-1 left-1 w-3 h-3 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[8px] shadow-2xs">
                              ✓
                            </span>
                          ) : status === 'IN_PROGRESS' ? (
                            <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                          ) : null}

                          {/* Recount Needed Badge on Top-Right */}
                          {hasRecount && (
                            <span 
                              className="absolute -top-1 -right-1 px-1 py-0.2 rounded-full bg-rose-600 text-white font-mono font-bold text-[8.5px] shadow-xs flex items-center gap-0.5"
                              title={`มี ${loc.recount_needed_count} รายการรอนับซ้ำรอบ 2`}
                            >
                              ! {loc.recount_needed_count}
                            </span>
                          )}

                          {/* Location Rack Name */}
                          <span className="text-xs sm:text-sm font-mono font-black tracking-tight truncate w-full text-center">
                            {loc.location_name}
                          </span>

                          {/* Status Label */}
                          <span className={`text-[8.5px] sm:text-[9px] truncate max-w-full text-center ${statusColor}`}>
                            {status === 'IN_PROGRESS' && loc.filter_material_type
                              ? `${loc.filter_material_type}${loc.filter_sub_type ? '/' + loc.filter_sub_type : ''}`
                              : statusLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Sticky Bottom Action Bar - ONLY show when a location is selected */}
      {selectedLocation && (
        <div className="fixed bottom-0 left-0 right-0 p-2.5 sm:p-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-[95] shadow-2xl animate-slideUp">
          <div className="max-w-xl mx-auto flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="hidden sm:inline">คลังที่เลือก:</span>
                <span className="font-mono font-black text-xs sm:text-sm text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md truncate">
                  {selectedLocation.location_name}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLocation(null)}
                  className="text-slate-400 hover:text-slate-600 p-0.5 text-xs cursor-pointer ml-1"
                  title="ยกเลิกการเลือก"
                >
                  ✕
                </button>
              </div>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate mt-0.5">
                {selectedLocation.zone_name} · {selectedLocation.session_status === 'COMPLETED' ? 'ตรวจเสร็จแล้ว' : selectedLocation.session_status === 'IN_PROGRESS' ? 'กำลังตรวจนับ' : 'ยังไม่ตรวจ'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleStartSession(selectedLocation)}
              className="py-2.5 px-4 sm:py-3 sm:px-5 rounded-xl font-bold text-xs sm:text-sm text-white bg-blue-600 hover:bg-blue-700 active:scale-98 transition-all flex items-center gap-1.5 sm:gap-2 shadow-lg shadow-blue-500/25 cursor-pointer touch-manipulation shrink-0"
            >
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
              <span>
                {selectedLocation.session_status === 'IN_PROGRESS' 
                  ? 'นับสต็อกต่อ' 
                  : selectedLocation.session_status === 'COMPLETED'
                  ? 'ตรวจนับซ้ำ'
                  : 'เริ่มตรวจนับคลังนี้'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ZoneSettingsModal
        isOpen={isZoneSettingsOpen}
        onClose={() => setIsZoneSettingsOpen(false)}
        locations={locations}
        zones={zones}
        onSaved={fetchData}
      />

      <ZoneHealthModal
        isOpen={isHealthModalOpen}
        onClose={() => setIsHealthModalOpen(false)}
        healthData={healthData}
        loading={loadingHealth}
      />

      <CycleCountAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        locations={locations}
      />
    </div>
  );
}
