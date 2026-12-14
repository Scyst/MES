// OvenTelemetryPanel.jsx — IIoT Oven & Conveyor Speed Dashboard (from dbo.PAINT_OVEN_LOG OCR Telemetry)
import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  ComposedChart, LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea
} from 'recharts';
import {
  Flame, Gauge, Activity, Camera, RefreshCw, Database,
  CheckCircle2, AlertTriangle, Clock, Thermometer, PauseCircle, Layers, LayoutGrid
} from 'lucide-react';
import {
  MES_CHART_SEMANTIC,
  MES_PROCESS_COLORS,
  MES_CHART_DEFAULTS,
} from '../../../shared/utils/chartTheme';

const API_BASE = `${import.meta.env.BASE_URL}api/paintChem`.replace(/\/$/, '');

function formatDurationMin(minutes) {
  const m = Number(minutes || 0);
  if (m < 60) return `${Math.round(m)} น.`;
  return `${(m / 60).toFixed(1)} ชม.`;
}

function OvenTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0]?.payload;
  const isStopped = pt?.line_speed !== null && pt?.line_speed !== undefined && Number(pt.line_speed) < 0.1;
  return (
    <div className="bg-gray-900/95 backdrop-blur-md border border-gray-700/80 rounded-xl shadow-2xl p-3 text-xs text-gray-100 min-w-[220px] z-50">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-gray-800">
        <span className="font-bold text-gray-200 flex items-center gap-1.5">
          <Clock size={12} className="text-orange-400" />
          {pt?.ts || label}
        </span>
        <div className="flex items-center gap-1.5">
          {isStopped && (
            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
              หยุดสายพาน
            </span>
          )}
          {pt?.samples && <span className="text-[10px] text-gray-400">{pt.samples} pts</span>}
        </div>
      </div>
      <div className="space-y-1">
        {payload.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
              <span className="text-gray-300">{item.name}:</span>
            </div>
            <span className="font-mono font-bold text-white tabular-nums">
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
  const [chartLayout, setChartLayout] = useState('overlay'); // 'overlay' | 'split'
  const [hiddenOverlay, setHiddenOverlay] = useState({
    bake_pv: false,
    dry_pv: false,
    line_speed: false,
    spec: false,
  });
  const [showExchanger, setShowExchanger] = useState(false);
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const toggleOverlaySeries = (key) => {
    setHiddenOverlay((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
  const dayCutLabels = series
    .filter((pt) => pt.ts && pt.ts.endsWith(' 08:00'))
    .map((pt) => pt.label);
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
            <div className="text-xs text-gray-600 dark:text-gray-300 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
              <span>อัปเดตล่าสุด: <strong className="font-mono text-gray-900 dark:text-gray-100">{latest.ts_str}</strong> ({latest.device_id})</span>
              <span>ความเร็ว: <strong className="font-mono" style={{ color: MES_PROCESS_COLORS.speed }}>{latest.line_speed ?? '—'} m/min</strong></span>
              <span>Bake PV: <strong className="font-mono" style={{ color: MES_PROCESS_COLORS.bakePv }}>{latest.baking_oven_room_pv ?? '—'}°C</strong></span>
              <span>Dryoff PV: <strong className="font-mono" style={{ color: MES_PROCESS_COLORS.dryPv }}>{latest.dryoff_oven_room_pv ?? '—'}°C</strong></span>
            </div>
          )}
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 tabular-nums"
            title={`อ่านไม่ออก (NULL): ${(kpi.ocrNullSamples ?? 0).toLocaleString()} ครั้ง`}
          >
            <Camera size={11} />
            OCR {kpi.ocrSuccessPct ?? 100}%
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setChartLayout('overlay')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                chartLayout === 'overlay'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers size={12} />
              เปรียบเทียบรวม (3-in-1)
            </button>
            <button
              type="button"
              onClick={() => setChartLayout('split')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                chartLayout === 'split'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid size={12} />
              แยก 3 กราฟ
            </button>
          </div>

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

          {chartLayout === 'split' && (
            <button
              type="button"
              onClick={() => setShowExchanger((p) => !p)}
              className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                showExchanger
                  ? 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800'
                  : 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300'
              }`}
            >
              {showExchanger ? 'แสดงห้องเผา Exchanger' : 'ซ่อนห้องเผา Exchanger'}
            </button>
          )}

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
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">เวลาเดินไลน์ (Run Time)</span>
            <span className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              <Activity size={14} />
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">{kpi.runningPct ?? 0}%</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">({kpi.runningHours ?? 0} ชม.)</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            จากเวลาทั้งหมด {kpi.totalHours ?? 0} ชม. ({(kpi.totalBuckets ?? 0).toLocaleString()} ช่วง 5 นาที)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">การจอดไลน์ (Line Stoppages)</span>
            <span className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
              <PauseCircle size={14} />
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">{kpi.stopCount ?? 0}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">ครั้ง</span>
            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              (รวม {formatDurationMin(kpi.totalStopMinutes ?? 0)})
            </span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            เฉลี่ย {formatDurationMin(kpi.avgStopMinutes ?? 0)}/ครั้ง · {(kpi.totalStopMinutes ?? 0).toLocaleString()} นาที
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">ความเร็วสายพานเฉลี่ย</span>
            <span className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-blue-600 dark:text-blue-400">
              <Gauge size={14} />
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">{kpi.avgSpeed ?? '—'}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">m/min</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Min {kpi.minSpeed ?? '—'} · Max {kpi.maxSpeed ?? '—'} m/min
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">อุณหภูมิเตาเฉลี่ย (ขณะเดิน)</span>
            <span className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-orange-600 dark:text-orange-400">
              <Flame size={14} />
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-lg font-extrabold" style={{ color: MES_PROCESS_COLORS.bakePv }}>{kpi.avgBakePv ?? '—'}°C</span>
            <span className="text-xs text-slate-400">/</span>
            <span className="text-sm font-bold" style={{ color: MES_PROCESS_COLORS.dryPv }}>{kpi.avgDryPv ?? '—'}°C</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Exch Max: {kpi.maxBakeExch ?? '—'}° / {kpi.maxDryExch ?? '—'}°C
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
          {chartLayout === 'overlay' ? (
            /* Combined 3-in-1 Overlay Chart */
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 border border-gray-200 dark:border-gray-700 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                    <Layers size={16} className="text-blue-600 dark:text-blue-400" />
                    กราฟเปรียบเทียบรวม: เตาอบสี (Bake PV) · เตาอบแห้ง (Dryoff PV) · ความเร็วสายพาน
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    แกนซ้าย: อุณหภูมิ 0–250 °C (สเปก 175–220 °C) · แกนขวา: ความเร็วสายพาน 0–6 m/min · ตัดรอบวันทำงาน 08:00–07:59
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { key: 'bake_pv', label: 'Bake PV (°C)', color: MES_PROCESS_COLORS.bakePv },
                    { key: 'dry_pv', label: 'Dryoff PV (°C)', color: MES_PROCESS_COLORS.dryPv },
                    { key: 'line_speed', label: 'Line Speed (m/min)', color: MES_PROCESS_COLORS.speed },
                    { key: 'spec', label: 'เกณฑ์ 175–220°C', color: MES_CHART_SEMANTIC.specStroke },
                  ].map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleOverlaySeries(s.key)}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 cursor-pointer ${
                        hiddenOverlay[s.key]
                          ? 'bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 line-through'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600 font-medium'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={`w-full ${isMaximized ? 'h-[460px]' : 'h-80'}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid {...MES_CHART_DEFAULTS.gridProps} />
                    <XAxis dataKey="label" tick={MES_CHART_SEMANTIC.axisTickSmall} angle={-20} textAnchor="end" height={40} />
                    <YAxis yAxisId="temp" domain={[0, 250]} tick={MES_CHART_SEMANTIC.axisTick} unit="°" />
                    <YAxis yAxisId="speed" orientation="right" domain={[0, 6]} tick={MES_CHART_SEMANTIC.axisTick} unit=" m/m" />
                    <Tooltip content={<OvenTooltip />} />
                    {dayCutLabels.length > 1 && dayCutLabels.map((lbl) => (
                      <ReferenceLine
                        key={lbl}
                        x={lbl}
                        yAxisId="temp"
                        stroke="#94a3b8"
                        strokeDasharray="3 3"
                        strokeOpacity={0.55}
                        label={{ value: '08:00', fill: '#64748b', fontSize: 9, position: 'insideTopRight' }}
                      />
                    ))}
                    {!hiddenOverlay.spec && (
                      <>
                        <ReferenceArea yAxisId="temp" y1={175} y2={220} fill={MES_CHART_SEMANTIC.specFill} fillOpacity={MES_CHART_SEMANTIC.specFillOpacity} />
                        <ReferenceLine yAxisId="temp" y={175} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} />
                        <ReferenceLine yAxisId="temp" y={220} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} />
                      </>
                    )}
                    {!hiddenOverlay.line_speed && (
                      <Area
                        yAxisId="speed"
                        type="monotone"
                        dataKey="line_speed"
                        name="Line Speed (m/min)"
                        stroke={MES_PROCESS_COLORS.speed}
                        fill={MES_PROCESS_COLORS.speed}
                        fillOpacity={0.10}
                        strokeWidth={MES_CHART_DEFAULTS.secondaryLineWidth}
                      />
                    )}
                    {!hiddenOverlay.bake_pv && (
                      <Line
                        yAxisId="temp"
                        type="monotone"
                        dataKey="bake_pv"
                        name="Bake Room PV (°C)"
                        stroke={MES_PROCESS_COLORS.bakePv}
                        strokeWidth={MES_CHART_DEFAULTS.lineWidth}
                        dot={false}
                      />
                    )}
                    {!hiddenOverlay.dry_pv && (
                      <Line
                        yAxisId="temp"
                        type="monotone"
                        dataKey="dry_pv"
                        name="Dryoff Room PV (°C)"
                        stroke={MES_PROCESS_COLORS.dryPv}
                        strokeWidth={MES_CHART_DEFAULTS.lineWidth}
                        dot={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <>
              {/* Chart 1: Baking Oven + Exchanger */}
              <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 border border-gray-200 dark:border-gray-700 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                      <Flame size={16} style={{ color: MES_PROCESS_COLORS.bakePv }} />
                      1. เตาอบสี (Baking Oven Room PV / SV) {showExchanger && '& ห้องเผา (Exchanger)'}
                    </h3>
                    <p className="text-xs text-gray-500">สเปกห้องอบสี: 175 – 220 °C (SV มาตรฐาน 200 °C)</p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs border" style={{ backgroundColor: `${MES_CHART_SEMANTIC.specFill}22`, borderColor: MES_CHART_SEMANTIC.specStroke }} />
                      เกณฑ์ 175–220°C
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MES_PROCESS_COLORS.bakePv }} />
                      Room PV
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5" style={{ backgroundColor: MES_PROCESS_COLORS.setpoint }} />
                      Room SV
                    </span>
                    {showExchanger && (
                      <>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MES_PROCESS_COLORS.exchangerPv }} />
                          Exchanger PV
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-3 h-0.5" style={{ backgroundColor: MES_PROCESS_COLORS.exchangerSv }} />
                          Exchanger SV
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className={`w-full ${chartHeight}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                      <CartesianGrid {...MES_CHART_DEFAULTS.gridProps} />
                      <XAxis dataKey="label" tick={MES_CHART_SEMANTIC.axisTickSmall} angle={-20} textAnchor="end" height={40} />
                      <YAxis domain={[0, showExchanger ? 420 : 250]} tick={MES_CHART_SEMANTIC.axisTick} />
                      <Tooltip content={<OvenTooltip />} />
                      {dayCutLabels.length > 1 && dayCutLabels.map((lbl) => (
                        <ReferenceLine key={lbl} x={lbl} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.55} />
                      ))}
                      <ReferenceArea y1={175} y2={220} fill={MES_CHART_SEMANTIC.specFill} fillOpacity={MES_CHART_SEMANTIC.specFillOpacity} />
                      <ReferenceLine y={175} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} />
                      <ReferenceLine y={220} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} />
                      <Line type="monotone" dataKey="bake_pv" name="Bake Room PV (°C)" stroke={MES_PROCESS_COLORS.bakePv} strokeWidth={MES_CHART_DEFAULTS.lineWidth} dot={false} />
                      <Line type="monotone" dataKey="bake_sv" name="Bake Room SV (°C)" stroke={MES_PROCESS_COLORS.setpoint} strokeWidth={MES_CHART_DEFAULTS.setpointWidth} strokeDasharray={MES_CHART_DEFAULTS.setpointDash} dot={false} />
                      {showExchanger && (
                        <>
                          <Line type="monotone" dataKey="bake_exch_pv" name="Bake Exchanger PV (°C)" stroke={MES_PROCESS_COLORS.exchangerPv} strokeWidth={MES_CHART_DEFAULTS.secondaryLineWidth} dot={false} />
                          <Line type="monotone" dataKey="bake_exch_sv" name="Bake Exchanger SV (°C)" stroke={MES_PROCESS_COLORS.exchangerSv} strokeWidth={1.3} strokeDasharray={MES_CHART_DEFAULTS.limitDash} dot={false} />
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
                      <Thermometer size={16} style={{ color: MES_PROCESS_COLORS.dryPv }} />
                      2. เตาอบแห้ง (Dry-Off Oven Room PV / SV) {showExchanger && '& ห้องเผา (Exchanger)'}
                    </h3>
                    <p className="text-xs text-gray-500">สเปกห้องอบแห้ง: 175 – 220 °C (SV มาตรฐาน 200 °C)</p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs border" style={{ backgroundColor: `${MES_CHART_SEMANTIC.specFill}22`, borderColor: MES_CHART_SEMANTIC.specStroke }} />
                      เกณฑ์ 175–220°C
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MES_PROCESS_COLORS.dryPv }} />
                      Room PV
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5" style={{ backgroundColor: MES_PROCESS_COLORS.setpoint }} />
                      Room SV
                    </span>
                    {showExchanger && (
                      <>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MES_PROCESS_COLORS.dryExchangerPv }} />
                          Exchanger PV
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-3 h-0.5" style={{ backgroundColor: MES_PROCESS_COLORS.dryExchangerSv }} />
                          Exchanger SV
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className={`w-full ${chartHeight}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                      <CartesianGrid {...MES_CHART_DEFAULTS.gridProps} />
                      <XAxis dataKey="label" tick={MES_CHART_SEMANTIC.axisTickSmall} angle={-20} textAnchor="end" height={40} />
                      <YAxis domain={[0, showExchanger ? 550 : 250]} tick={MES_CHART_SEMANTIC.axisTick} />
                      <Tooltip content={<OvenTooltip />} />
                      {dayCutLabels.length > 1 && dayCutLabels.map((lbl) => (
                        <ReferenceLine key={lbl} x={lbl} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.55} />
                      ))}
                      <ReferenceArea y1={175} y2={220} fill={MES_CHART_SEMANTIC.specFill} fillOpacity={MES_CHART_SEMANTIC.specFillOpacity} />
                      <ReferenceLine y={175} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} />
                      <ReferenceLine y={220} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} />
                      <Line type="monotone" dataKey="dry_pv" name="Dryoff Room PV (°C)" stroke={MES_PROCESS_COLORS.dryPv} strokeWidth={MES_CHART_DEFAULTS.lineWidth} dot={false} />
                      <Line type="monotone" dataKey="dry_sv" name="Dryoff Room SV (°C)" stroke={MES_PROCESS_COLORS.setpoint} strokeWidth={MES_CHART_DEFAULTS.setpointWidth} strokeDasharray={MES_CHART_DEFAULTS.setpointDash} dot={false} />
                      {showExchanger && (
                        <>
                          <Line type="monotone" dataKey="dry_exch_pv" name="Dryoff Exchanger PV (°C)" stroke={MES_PROCESS_COLORS.dryExchangerPv} strokeWidth={MES_CHART_DEFAULTS.secondaryLineWidth} dot={false} />
                          <Line type="monotone" dataKey="dry_exch_sv" name="Dryoff Exchanger SV (°C)" stroke={MES_PROCESS_COLORS.dryExchangerSv} strokeWidth={1.3} strokeDasharray={MES_CHART_DEFAULTS.limitDash} dot={false} />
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
                      <Gauge size={16} style={{ color: MES_PROCESS_COLORS.speed }} />
                      3. ความเร็วสายพานลำเลียง (Conveyor Line Speed — m/min)
                    </h3>
                    <p className="text-xs text-gray-500">ช่วงควบคุมมาตรฐาน: 2.5 – 5.0 m/min (ค่า 0 คือช่วงหยุดสายพาน)</p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs border" style={{ backgroundColor: `${MES_CHART_SEMANTIC.specFill}22`, borderColor: MES_CHART_SEMANTIC.specStroke }} />
                      เกณฑ์ 2.5–5.0
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MES_PROCESS_COLORS.speed }} />
                      Line Speed
                    </span>
                  </div>
                </div>
                <div className={`w-full ${isMaximized ? 'h-[280px]' : 'h-56'}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                      <CartesianGrid {...MES_CHART_DEFAULTS.gridProps} />
                      <XAxis dataKey="label" tick={MES_CHART_SEMANTIC.axisTickSmall} angle={-20} textAnchor="end" height={40} />
                      <YAxis domain={[0, 6]} tick={MES_CHART_SEMANTIC.axisTick} />
                      <Tooltip content={<OvenTooltip />} />
                      {dayCutLabels.length > 1 && dayCutLabels.map((lbl) => (
                        <ReferenceLine key={lbl} x={lbl} stroke="#94a3b8" strokeDasharray="3 3" strokeOpacity={0.55} />
                      ))}
                      <ReferenceArea y1={2.5} y2={5.0} fill={MES_CHART_SEMANTIC.specFill} fillOpacity={MES_CHART_SEMANTIC.specFillOpacity} />
                      <ReferenceLine y={2.5} stroke={MES_CHART_SEMANTIC.specStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} label={{ value: 'Min 2.5', fill: MES_CHART_SEMANTIC.specStroke, fontSize: 10, position: 'insideTopLeft' }} />
                      <ReferenceLine y={5.0} stroke={MES_CHART_SEMANTIC.alarmLimitStroke} strokeDasharray={MES_CHART_DEFAULTS.limitDash} label={{ value: 'Max 5.0', fill: MES_CHART_SEMANTIC.alarmLimitStroke, fontSize: 10, position: 'insideBottomLeft' }} />
                      <Area type="monotone" dataKey="line_speed" name="Line Speed (m/min)" stroke={MES_PROCESS_COLORS.speed} fill={MES_PROCESS_COLORS.speed} fillOpacity={0.14} strokeWidth={MES_CHART_DEFAULTS.lineWidth} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {/* Daily Breakdown Table */}
          {dailySummary.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/40">
                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-200">สรุปสถิติเตาอบ &amp; สายพานรายวัน (วันทำงาน 08:00 – 07:59)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 bg-gray-50/40 dark:bg-gray-800">
                      <th className="py-2.5 px-3">วันที่</th>
                      <th className="py-2.5 px-2 text-right">เดินเครื่อง</th>
                      <th className="py-2.5 px-2 text-right">จอดไลน์ (ครั้ง / รวม / เฉลี่ย)</th>
                      <th className="py-2.5 px-2 text-right">Speed เฉลี่ย</th>
                      <th className="py-2.5 px-2 text-right">Bake PV (Min–Avg–Max)</th>
                      <th className="py-2.5 px-2 text-right">Dryoff PV (Min–Avg–Max)</th>
                      <th className="py-2.5 px-2 text-right">Exch Max (B / D)</th>
                      <th className="py-2.5 px-3 text-right">OCR NULL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700 tabular-nums">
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
                          <td className="py-2 px-2 text-right font-mono">
                            <span className="font-semibold text-rose-600 dark:text-rose-400">{d.stop_count ?? 0} ครั้ง</span>
                            {' · '}
                            {formatDurationMin(d.stop_minutes ?? 0)}
                            <span className="text-slate-400"> ({formatDurationMin(d.avg_stop_minutes ?? 0)})</span>
                          </td>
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
