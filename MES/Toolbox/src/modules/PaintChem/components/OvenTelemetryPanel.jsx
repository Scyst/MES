// OvenTelemetryPanel.jsx — IIoT Oven & Conveyor Speed Dashboard (from dbo.PAINT_OVEN_LOG OCR Telemetry)
import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea
} from 'recharts';
import {
  Flame, Gauge, Activity, Camera, RefreshCw, Database,
  CheckCircle2, AlertTriangle, Clock, Thermometer
} from 'lucide-react';

const API_BASE = `${import.meta.env.BASE_URL}api/paintChem`.replace(/\/$/, '');

function OvenTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0]?.payload;
  return (
    <div className="bg-gray-900/95 backdrop-blur-md border border-gray-700/80 rounded-xl shadow-2xl p-3 text-xs text-gray-100 min-w-[220px] z-50">
      <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-gray-800">
        <span className="font-bold text-gray-200 flex items-center gap-1.5">
          <Clock size={12} className="text-orange-400" />
          {pt?.ts || label}
        </span>
        {pt?.samples && <span className="text-[10px] text-gray-400">{pt.samples} pts</span>}
      </div>
      <div className="space-y-1">
        {payload.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
              <span className="text-gray-300">{item.name}:</span>
            </div>
            <span className="font-mono font-bold text-white">
              {item.value !== null && item.value !== undefined ? item.value : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OvenTelemetryPanel({ dateFrom, dateTo, shift = '', refreshTick = 0, isMaximized, onSynced, onStatsChange }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState(null);
  const [resolution, setResolution] = useState('0'); // '0' = auto, '2', '5', '15', '60'
  const [showExchanger, setShowExchanger] = useState(false);
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const fetchTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get(`${API_BASE}/get_oven_telemetry.php`, {
        params: { date_from: dateFrom, date_to: dateTo, shift, bucket_minutes: resolution },
      });
      if (res.data?.success) {
        setData(res.data.data);
        onStatsChangeRef.current?.(res.data.data?.kpi || null);
      } else {
        setError(res.data?.message || 'ไม่สามารถโหลดข้อมูล IIoT เตาอบได้');
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล IIoT เตาอบ');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, shift, resolution]);

  useEffect(() => {
    fetchTelemetry();
  }, [fetchTelemetry, refreshTick]);

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const formData = new FormData();
      formData.append('csrf_token', window.csrf_token || '');
      formData.append('date_from', dateFrom);
      formData.append('date_to', dateTo);
      const res = await axios.post(`${API_BASE}/sync_oven_logs.php`, formData);
      if (res.data?.success) {
        setSyncMsg({ type: 'ok', text: res.data.message });
        if (onSynced) onSynced();
      } else {
        setSyncMsg({ type: 'err', text: res.data?.message || 'ซิงค์ไม่สำเร็จ' });
      }
    } catch {
      setSyncMsg({ type: 'err', text: 'เกิดข้อผิดพลาดในการซิงค์ข้อมูล' });
    } finally {
      setSyncing(false);
    }
  };

  const latest = data?.latest;
  const kpi = data?.kpi || {};
  const series = data?.series || [];
  const dailySummary = data?.dailySummary || [];
  const ageMin = latest?.age_minutes !== null && latest?.age_minutes !== undefined ? Number(latest.age_minutes) : null;
  const isStale = ageMin !== null && ageMin > 10;
  const isLiveRunning = !isStale && Number(latest?.line_speed || 0) >= 0.1;
  const chartHeight = isMaximized ? 'h-[360px]' : 'h-64';

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 bg-gray-50/40 dark:bg-gray-900/10 space-y-5">
      {/* Top Action & Live Status Bar */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border ${
            isStale
              ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
              : isLiveRunning
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              isStale
                ? 'bg-amber-500'
                : isLiveRunning
                  ? 'bg-emerald-500 animate-ping'
                  : 'bg-slate-400'
            }`} />
            {isStale ? `OFFLINE / ข้อมูลค้าง (${ageMin} นาที)` : isLiveRunning ? 'LINE RUNNING' : 'LINE STOPPED'}
          </div>
          {latest && (
            <div className="text-xs text-gray-600 dark:text-gray-300 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>อัปเดตล่าสุด: <strong className="font-mono text-gray-900 dark:text-gray-100">{latest.ts_str}</strong> ({latest.device_id})</span>
              <span>ความเร็ว: <strong className="font-mono text-blue-600 dark:text-blue-400">{latest.line_speed ?? '—'} m/min</strong></span>
              <span>Bake PV: <strong className="font-mono text-orange-600 dark:text-orange-400">{latest.baking_oven_room_pv ?? '—'}°C</strong></span>
              <span>Dryoff PV: <strong className="font-mono text-sky-600 dark:text-sky-400">{latest.dryoff_oven_room_pv ?? '—'}°C</strong></span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
            className="text-xs border border-gray-300 dark:border-gray-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
            title="ความละเอียดการรวมกลุ่มข้อมูลกราฟ"
          >
            <option value="0">ความละเอียด: อัตโนมัติ ({kpi.bucketMinutes || 15} นาที)</option>
            <option value="2">ทุก 2 นาที</option>
            <option value="5">ทุก 5 นาที</option>
            <option value="15">ทุก 15 นาที</option>
            <option value="60">ทุก 1 ชั่วโมง</option>
          </select>

          <button
            type="button"
            onClick={() => setShowExchanger((p) => !p)}
            className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition-colors ${
              showExchanger
                ? 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800'
                : 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300'
            }`}
          >
            {showExchanger ? 'แสดงห้องเผา Exchanger' : 'ซ่อนห้องเผา Exchanger'}
          </button>

          <button
            type="button"
            onClick={fetchTelemetry}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            รีเฟรช
          </button>

          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm transition-colors disabled:opacity-50"
          >
            <Database size={13} className={syncing ? 'animate-pulse' : ''} />
            {syncing ? 'กำลังซิงค์...' : 'ซิงค์ลงใบตรวจ PaintChem'}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchTelemetry}
            className="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 dark:bg-red-900/50 dark:hover:bg-red-900 font-semibold transition-colors"
          >
            ลองใหม่
          </button>
        </div>
      )}

      {syncMsg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
          syncMsg.type === 'ok'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
            : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800'
        }`}>
          {syncMsg.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{syncMsg.text}</span>
        </div>
      )}

      {/* 4 IIoT KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/90 to-white dark:from-emerald-950/40 dark:to-gray-800 p-3.5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300">เวลาเดินไลน์ (Run Time)</span>
            <Activity size={15} className="text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400">{kpi.runningPct ?? 0}%</span>
            <span className="text-xs text-gray-500">({kpi.runningHours ?? 0} ชม.)</span>
          </div>
          <div className="text-[10px] text-gray-500 mt-1 font-mono">
            จากเวลาทั้งหมด {kpi.totalHours ?? 0} ชม. ({(kpi.totalBuckets ?? 0).toLocaleString()} ช่วง 5 นาที)
          </div>
        </div>

        <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/60 bg-gradient-to-br from-blue-50/90 to-white dark:from-blue-950/40 dark:to-gray-800 p-3.5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-blue-900 dark:text-blue-300">ความเร็วสายพานเฉลี่ย</span>
            <Gauge size={15} className="text-blue-600" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-blue-700 dark:text-blue-400">{kpi.avgSpeed ?? '—'}</span>
            <span className="text-xs text-gray-500">m/min</span>
          </div>
          <div className="text-[10px] text-gray-500 mt-1 font-mono">
            Min {kpi.minSpeed ?? '—'} · Max {kpi.maxSpeed ?? '—'} m/min
          </div>
        </div>

        <div className="rounded-xl border border-orange-200/80 dark:border-orange-800/60 bg-gradient-to-br from-orange-50/90 to-white dark:from-orange-950/40 dark:to-gray-800 p-3.5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-orange-900 dark:text-orange-300">อุณหภูมิเตาเฉลี่ย (ขณะเดิน)</span>
            <Flame size={15} className="text-orange-600" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-orange-600 dark:text-orange-400">{kpi.avgBakePv ?? '—'}°C</span>
            <span className="text-xs text-gray-400">/</span>
            <span className="text-sm font-bold text-sky-600 dark:text-sky-400">{kpi.avgDryPv ?? '—'}°C</span>
          </div>
          <div className="text-[10px] text-gray-500 mt-1 font-mono">
            Exch Max: {kpi.maxBakeExch ?? '—'}° / {kpi.maxDryExch ?? '—'}°C
          </div>
        </div>

        <div className="rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-gradient-to-br from-purple-50/90 to-white dark:from-purple-950/40 dark:to-gray-800 p-3.5 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-purple-900 dark:text-purple-300">ความสมบูรณ์กล้อง OCR</span>
            <Camera size={15} className="text-purple-600" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-purple-700 dark:text-purple-400">{kpi.ocrSuccessPct ?? 100}%</span>
            <span className="text-xs text-gray-500">อ่านสำเร็จ</span>
          </div>
          <div className="text-[10px] text-gray-500 mt-1 font-mono">
            อ่านไม่ออก (NULL): {(kpi.ocrNullSamples ?? 0).toLocaleString()} ครั้ง
          </div>
        </div>
      </div>

      {loading && series.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center text-gray-400">
          <RefreshCw size={28} className="animate-spin text-blue-600 mb-2" />
          <span className="text-sm">กำลังโหลดข้อมูล IIoT เตาอบ...</span>
        </div>
      ) : series.length === 0 ? (
        <div className="h-64 flex flex-col items-center justify-center text-gray-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <AlertTriangle size={32} className="text-amber-500 mb-2" />
          <span className="text-sm font-medium">ไม่พบข้อมูล PAINT_OVEN_LOG ในช่วงเวลาที่เลือก</span>
        </div>
      ) : (
        <>
          {/* Chart 1: Baking Oven + Exchanger */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 border border-gray-200 dark:border-gray-700 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                  <Flame size={16} className="text-orange-500" />
                  1. เตาอบสี (Baking Oven Room PV / SV) {showExchanger && '& ห้องเผา (Exchanger)'}
                </h3>
                <p className="text-xs text-gray-500">สเปกห้องอบสี: 175 – 220 °C (SV มาตรฐาน 200 °C)</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium flex-wrap">
                <span className="flex items-center gap-1 text-orange-600"><span className="w-2.5 h-2.5 rounded-full bg-orange-500" />Room PV</span>
                <span className="flex items-center gap-1 text-gray-500"><span className="w-2.5 h-0.5 bg-gray-400" />Room SV</span>
                {showExchanger && (
                  <>
                    <span className="flex items-center gap-1 text-rose-600"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" />Exchanger PV</span>
                    <span className="flex items-center gap-1 text-rose-300"><span className="w-2.5 h-0.5 bg-rose-300" />Exchanger SV</span>
                  </>
                )}
              </div>
            </div>
            <div className={`w-full ${chartHeight}`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={40} />
                  <YAxis domain={[0, showExchanger ? 420 : 250]} tick={{ fontSize: 11 }} />
                  <Tooltip content={<OvenTooltip />} />
                  <ReferenceArea y1={175} y2={220} fill="#f97316" fillOpacity={0.08} />
                  <ReferenceLine y={175} stroke="#f97316" strokeDasharray="3 3" />
                  <ReferenceLine y={220} stroke="#f97316" strokeDasharray="3 3" />
                  <Line type="monotone" dataKey="bake_pv" name="Bake Room PV (°C)" stroke="#f97316" strokeWidth={2.2} dot={false} />
                  <Line type="monotone" dataKey="bake_sv" name="Bake Room SV (°C)" stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                  {showExchanger && (
                    <>
                      <Line type="monotone" dataKey="bake_exch_pv" name="Bake Exchanger PV (°C)" stroke="#e11d48" strokeWidth={1.8} dot={false} />
                      <Line type="monotone" dataKey="bake_exch_sv" name="Bake Exchanger SV (°C)" stroke="#fda4af" strokeWidth={1.2} strokeDasharray="3 3" dot={false} />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Dryoff Oven + Exchanger */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 border border-gray-200 dark:border-gray-700 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                  <Thermometer size={16} className="text-sky-500" />
                  2. เตาอบแห้ง (Dry-Off Oven Room PV / SV) {showExchanger && '& ห้องเผา (Exchanger)'}
                </h3>
                <p className="text-xs text-gray-500">สเปกห้องอบแห้ง: 175 – 220 °C (SV มาตรฐาน 200 °C)</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium flex-wrap">
                <span className="flex items-center gap-1 text-sky-600"><span className="w-2.5 h-2.5 rounded-full bg-sky-500" />Room PV</span>
                <span className="flex items-center gap-1 text-gray-500"><span className="w-2.5 h-0.5 bg-gray-400" />Room SV</span>
                {showExchanger && (
                  <>
                    <span className="flex items-center gap-1 text-indigo-600"><span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />Exchanger PV</span>
                    <span className="flex items-center gap-1 text-indigo-300"><span className="w-2.5 h-0.5 bg-indigo-300" />Exchanger SV</span>
                  </>
                )}
              </div>
            </div>
            <div className={`w-full ${chartHeight}`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={40} />
                  <YAxis domain={[0, showExchanger ? 550 : 250]} tick={{ fontSize: 11 }} />
                  <Tooltip content={<OvenTooltip />} />
                  <ReferenceArea y1={175} y2={220} fill="#0ea5e9" fillOpacity={0.08} />
                  <ReferenceLine y={175} stroke="#0ea5e9" strokeDasharray="3 3" />
                  <ReferenceLine y={220} stroke="#0ea5e9" strokeDasharray="3 3" />
                  <Line type="monotone" dataKey="dry_pv" name="Dryoff Room PV (°C)" stroke="#0ea5e9" strokeWidth={2.2} dot={false} />
                  <Line type="monotone" dataKey="dry_sv" name="Dryoff Room SV (°C)" stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                  {showExchanger && (
                    <>
                      <Line type="monotone" dataKey="dry_exch_pv" name="Dryoff Exchanger PV (°C)" stroke="#6366f1" strokeWidth={1.8} dot={false} />
                      <Line type="monotone" dataKey="dry_exch_sv" name="Dryoff Exchanger SV (°C)" stroke="#a5b4fc" strokeWidth={1.2} strokeDasharray="3 3" dot={false} />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 3: Conveyor Line Speed */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 border border-gray-200 dark:border-gray-700 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                  <Gauge size={16} className="text-blue-600" />
                  3. ความเร็วสายพานลำเลียง (Conveyor Line Speed — m/min)
                </h3>
                <p className="text-xs text-gray-500">ช่วงควบคุมมาตรฐาน: 2.5 – 5.0 m/min (ค่า 0 คือช่วงหยุดสายพาน)</p>
              </div>
            </div>
            <div className={`w-full ${isMaximized ? 'h-[280px]' : 'h-56'}`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={40} />
                  <YAxis domain={[0, 6]} tick={{ fontSize: 11 }} />
                  <Tooltip content={<OvenTooltip />} />
                  <ReferenceArea y1={2.5} y2={5.0} fill="#10b981" fillOpacity={0.08} />
                  <ReferenceLine y={2.5} stroke="#10b981" strokeDasharray="3 3" label={{ value: 'Min 2.5', fill: '#059669', fontSize: 10, position: 'insideTopLeft' }} />
                  <ReferenceLine y={5.0} stroke="#ef4444" strokeDasharray="3 3" label={{ value: 'Max 5.0', fill: '#dc2626', fontSize: 10, position: 'insideBottomLeft' }} />
                  <Area type="monotone" dataKey="line_speed" name="Line Speed (m/min)" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.15} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Daily Breakdown Table */}
          {dailySummary.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/40">
                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-200">สรุปสถิติเตาอบ &amp; สายพานรายวัน (Daily IIoT Summary)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 bg-gray-50/40 dark:bg-gray-800">
                      <th className="py-2.5 px-3">วันที่</th>
                      <th className="py-2.5 px-2 text-right">เดินเครื่อง</th>
                      <th className="py-2.5 px-2 text-right">Speed เฉลี่ย</th>
                      <th className="py-2.5 px-2 text-right">Bake PV (Min–Avg–Max)</th>
                      <th className="py-2.5 px-2 text-right">Dryoff PV (Min–Avg–Max)</th>
                      <th className="py-2.5 px-2 text-right">Exch Max (B / D)</th>
                      <th className="py-2.5 px-3 text-right">OCR NULL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {dailySummary.map((d) => {
                      const runPct = d.running_pct !== undefined && d.running_pct !== null
                        ? Number(d.running_pct).toFixed(1)
                        : (d.total_samples > 0 ? ((d.running_samples / d.total_samples) * 100).toFixed(1) : '0.0');
                      const spanHrs = Number(d.span_hours || 24);
                      const runHrs = d.running_hours !== undefined && d.running_hours !== null
                        ? Number(d.running_hours).toFixed(1)
                        : (d.total_samples > 0 ? ((d.running_samples / d.total_samples) * spanHrs).toFixed(1) : '0.0');
                      return (
                        <tr key={d.log_date} className="hover:bg-blue-50/30 dark:hover:bg-blue-950/20 text-gray-700 dark:text-gray-200">
                          <td className="py-2 px-3 font-mono font-semibold">{d.log_date}</td>
                          <td className="py-2 px-2 text-right font-mono">{runPct}% ({runHrs} ชม.)</td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                            {d.avg_speed !== null && d.avg_speed !== undefined ? Number(d.avg_speed).toFixed(2) : '—'} m/min
                          </td>
                          <td className="py-2 px-2 text-right font-mono">
                            {d.min_bake_pv ?? '—'} / <strong>{d.avg_bake_pv !== null && d.avg_bake_pv !== undefined ? Number(d.avg_bake_pv).toFixed(1) : '—'}</strong> / {d.max_bake_pv ?? '—'} °C
                          </td>
                          <td className="py-2 px-2 text-right font-mono">
                            {d.min_dry_pv ?? '—'} / <strong>{d.avg_dry_pv !== null && d.avg_dry_pv !== undefined ? Number(d.avg_dry_pv).toFixed(1) : '—'}</strong> / {d.max_dry_pv ?? '—'} °C
                          </td>
                          <td className="py-2 px-2 text-right font-mono">{d.max_bake_exch ?? '—'} / {d.max_dry_exch ?? '—'} °C</td>
                          <td className="py-2 px-3 text-right font-mono text-gray-500">{d.null_samples} ({d.total_samples > 0 ? ((d.null_samples / d.total_samples) * 100).toFixed(1) : '0'}%)</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
