import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Box,
  ExternalLink,
  Layers,
  Moon,
  Package,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sun,
  Tv,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useDigitalTwinData } from '../hooks/useDigitalTwinData';
import Factory3DCanvas from '../components/Factory3DCanvas';
import Factory2DFallback from '../components/Factory2DFallback';
import ZoneInspectorDrawer from '../components/ZoneInspectorDrawer';

const LEGACY_TWIN_URL = '/iot-toolbox/sandbox-b9/MES/MES/page/digitalTwin/digitalTwin.html';

const LAYER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'paintchem', label: 'PaintChem' },
  { id: 'forklift', label: 'Forklift' },
  { id: 'manpower', label: 'Manpower' },
];

export default function DigitalTwinPage({ demoMode = false }) {
  const navigate = useNavigate();
  const {
    zones,
    plantSummary,
    sourcesConnected,
    context,
    lastUpdated,
    loading,
    refreshing,
    refresh,
  } = useDigitalTwinData({ autoRefresh: !demoMode, demoMode });

  const [visualStyle, setVisualStyle] = useState('clay'); // 'clay' | 'blueprint'
  const [isDark, setIsDark] = useState(false);
  const [layer, setLayer] = useState('all');
  const [motion, setMotion] = useState(true);
  const [roofCutaway, setRoofCutaway] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [showWalls, setShowWalls] = useState(true);
  const [campusMode, setCampusMode] = useState(true);
  const [navMode, setNavMode] = useState('orbit'); // 'orbit' | 'pan'
  const [tvOrbit, setTvOrbit] = useState(false);
  const [viewMode, setViewMode] = useState('3d'); // '3d' | '2d'
  const [webglFailed, setWebglFailed] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [selectedB10Slot, setSelectedB10Slot] = useState(null);
  const [cameraCommand, setCameraCommand] = useState(null);

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) || null,
    [zones, selectedZoneId]
  );

  const connectedCount = useMemo(
    () => Object.values(sourcesConnected).filter(Boolean).length,
    [sourcesConnected]
  );

  const handleStyleChange = (nextStyle) => {
    setVisualStyle(nextStyle);
    setIsDark(nextStyle === 'blueprint');
  };

  const handleSelectZone = useCallback((id) => {
    setSelectedZoneId(id);
    if (id) {
      setSelectedB10Slot(null);
      setTvOrbit(false);
    }
  }, []);

  const handleSelectB10Slot = useCallback((slot) => {
    setSelectedB10Slot(slot);
    if (slot) {
      setSelectedZoneId(null);
      setTvOrbit(false);
    }
  }, []);

  const handlePreset = (preset) => {
    setTvOrbit(false);
    if (preset === 'reset' || preset === 'campus' || preset === 'b10' || preset === 'b9') {
      setSelectedZoneId(null);
      setSelectedB10Slot(null);
    }
    if (preset === 'campus' || preset === 'b10') {
      setCampusMode(true);
    }
    setCameraCommand({ preset, seq: Date.now() });
  };

  const handleWebglError = useCallback(() => {
    setWebglFailed(true);
    setViewMode('2d');
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '1') handleStyleChange('clay');
      else if (e.key === '2') handleStyleChange('blueprint');
      else if (e.key === 'Escape') {
        setSelectedZoneId(null);
        setSelectedB10Slot(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const formattedTime = lastUpdated
    ? lastUpdated.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '--:--:--';

  return (
    <div
      className={`relative flex ${demoMode ? 'h-screen' : 'h-[calc(100vh-4.25rem)]'} w-full flex-col overflow-hidden ${
        isDark
          ? 'bg-gradient-to-br from-[#0c1d36] via-[#06101e] to-[#050b16] text-slate-100'
          : 'bg-gradient-to-br from-slate-50 via-[#edf2f7] to-[#dce5ef] text-slate-900'
      }`}
    >
      {/* Compact Slim Top Control Bar */}
      <header
        className={`relative z-20 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 backdrop-blur-md ${
          isDark
            ? 'border-sky-400/20 bg-slate-950/75'
            : 'border-slate-200/90 bg-white/85'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-sky-700 px-1.5 text-[11px] font-extrabold text-white shadow-sm">
            {campusMode ? 'B9+10' : 'B9'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-extrabold">
                {campusMode ? 'Campus 3D · B9 + B10 (Beta)' : 'Digital Twin 3D (Beta)'}
              </h1>
              {demoMode ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  DEV PREVIEW · Mock Data
                </span>
              ) : (
                <span
                  className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums sm:inline-flex ${
                    isDark ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live {connectedCount}/6 API
                </span>
              )}
            </div>
            <div className={`truncate text-[10.5px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              กะ {context.shift} ({context.date}) · อัปเดต {formattedTime}
              {plantSummary.oee !== null ? ` · OEE ${plantSummary.oee.toFixed(1)}%` : ''}
            </div>
          </div>
        </div>

        {/* Style Switcher + Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {viewMode === '3d' && !webglFailed && (
            <div
              className={`inline-flex rounded-lg border p-0.5 ${
                isDark ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => handleStyleChange('clay')}
                className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-bold transition ${
                  visualStyle === 'clay'
                    ? isDark
                      ? 'bg-sky-600 text-white'
                      : 'bg-white text-sky-700 shadow-xs'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Clay Diorama
              </button>
              <button
                type="button"
                onClick={() => handleStyleChange('blueprint')}
                className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-bold transition ${
                  visualStyle === 'blueprint'
                    ? isDark
                      ? 'bg-sky-600 text-white'
                      : 'bg-white text-sky-700 shadow-xs'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Blueprint Cutaway
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsDark((v) => !v)}
            title="สลับธีม Light / Dark"
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border text-xs font-bold transition ${
              isDark
                ? 'border-slate-700 bg-slate-900 text-amber-300 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {viewMode === '3d' && !webglFailed && (
            <button
              type="button"
              onClick={() => setMotion((v) => !v)}
              className={`inline-flex h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                motion
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                  : isDark
                    ? 'border-slate-700 bg-slate-900 text-slate-400'
                    : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {motion ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span className="hidden sm:inline">{motion ? 'Live Motion' : 'On-Demand'}</span>
            </button>
          )}

          {!webglFailed && (
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
              className={`inline-flex h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                isDark
                  ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              {viewMode === '3d' ? '2D' : '3D'}
            </button>
          )}

          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            title="รีเฟรชข้อมูลล่าสุด"
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border transition disabled:opacity-60 ${
              isDark
                ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <a
            href={LEGACY_TWIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition lg:inline-flex ${
              isDark
                ? 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            เวอร์ชันเดิม <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </header>

      {/* Secondary Mini Layer Bar + Live KPI Pills */}
      <div
        className={`relative z-10 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] ${
          isDark
            ? 'border-sky-400/15 bg-slate-950/45'
            : 'border-slate-200/70 bg-white/55'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {LAYER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLayer(opt.id)}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                layer === opt.id
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : isDark
                    ? 'border-slate-700/80 text-slate-400 hover:text-slate-200'
                    : 'border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-3 font-semibold tabular-nums md:flex">
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <Activity className="h-3 w-3" />
            Run {plantSummary.runningMachines}/{plantSummary.totalMachines}
          </span>
          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-3 w-3" />
            WO {plantSummary.openWos}
          </span>
          <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
            FL {plantSummary.activeForklifts}/{plantSummary.totalForklifts}
          </span>
        </div>
      </div>

      {/* Main Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {loading && (
          <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[11px] font-bold text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
            <RefreshCw className="h-3 w-3 animate-spin" /> กำลังดึงข้อมูลสดจากระบบ MES...
          </div>
        )}

        {viewMode === '3d' && !webglFailed ? (
          <Factory3DCanvas
            zones={zones}
            visualStyle={visualStyle}
            isDark={isDark}
            layer={layer}
            motion={motion}
            roofCutaway={roofCutaway}
            showColumns={showColumns}
            showWalls={showWalls}
            campusMode={campusMode}
            navMode={navMode}
            tvOrbit={tvOrbit}
            cameraCommand={cameraCommand}
            selectedZoneId={selectedZoneId}
            selectedB10SlotId={selectedB10Slot?.slotId || null}
            onSelectZone={handleSelectZone}
            onSelectB10Slot={handleSelectB10Slot}
            onStopTvOrbit={() => setTvOrbit(false)}
            onWebglError={handleWebglError}
          />
        ) : (
          <Factory2DFallback
            zones={zones}
            selectedZoneId={selectedZoneId}
            onSelectZone={handleSelectZone}
            webglFailed={webglFailed}
          />
        )}

        {/* Bottom Floating Camera Preset Bar (3D mode only) */}
        {viewMode === '3d' && !webglFailed && (
          <div
            className={`absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-2xl border p-1 shadow-xl backdrop-blur-md ${
              isDark
                ? 'border-sky-400/25 bg-slate-950/80 text-slate-200'
                : 'border-slate-300/90 bg-white/90 text-slate-700'
            }`}
            title="คลิกขวาหรือ Shift+ลาก เพื่อเลื่อนซ้าย-ขวาได้ทุกเวลา"
          >
            <button
              type="button"
              onClick={() => setNavMode('orbit')}
              className={`min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                navMode === 'orbit'
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              หมุน
            </button>
            <button
              type="button"
              onClick={() => setNavMode('pan')}
              className={`min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                navMode === 'pan'
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              เลื่อน
            </button>
            <span className={`mx-0.5 h-5 w-px shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <button
              type="button"
              onClick={() => handlePreset('campus')}
              className="min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 cursor-pointer"
            >
              B9 + B10
            </button>
            <button
              type="button"
              onClick={() => handlePreset('b9')}
              className="min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 cursor-pointer"
            >
              โฟกัส B9
            </button>
            <button
              type="button"
              onClick={() => handlePreset('b10')}
              className="min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 cursor-pointer"
            >
              โฟกัส B10
            </button>
            <button
              type="button"
              onClick={() => {
                setCampusMode((prev) => {
                  const next = !prev;
                  setCameraCommand({ preset: next ? 'campus' : 'b9', seq: Date.now() });
                  return next;
                });
              }}
              className={`min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                campusMode
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              {campusMode ? 'ซ่อน B10' : 'แสดง B10'}
            </button>
            <span className={`mx-0.5 h-5 w-px shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <button
              type="button"
              onClick={() => handlePreset('top')}
              className="min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
            >
              Top
            </button>
            <button
              type="button"
              onClick={() => handlePreset('front')}
              className="min-h-[34px] whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
            >
              Front
            </button>
            <span className={`mx-0.5 h-5 w-px shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <button
              type="button"
              onClick={() => setRoofCutaway((v) => !v)}
              className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition ${
                roofCutaway
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Roof
            </button>
            <button
              type="button"
              onClick={() => setShowColumns((v) => !v)}
              title="แสดง/ซ่อนเสาริมกำแพง"
              className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                showColumns
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              เสา
            </button>
            <button
              type="button"
              onClick={() => setShowWalls((v) => !v)}
              title="แสดง/ซ่อนกำแพงโรงงานแบบโปร่งแสง"
              className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                showWalls
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              กำแพง
            </button>
            <button
              type="button"
              onClick={() => {
                setTvOrbit((prev) => {
                  const next = !prev;
                  if (next) {
                    setSelectedZoneId(null);
                    setCameraCommand({ preset: campusMode ? 'campus' : 'b9', seq: Date.now() });
                  }
                  return next;
                });
              }}
              className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition ${
                tvOrbit
                  ? 'bg-sky-600 text-white'
                  : 'hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300'
              }`}
            >
              <Tv className="h-3.5 w-3.5" /> TV Orbit
            </button>
            <button
              type="button"
              onClick={() => handlePreset('reset')}
              title="รีเซ็ตมุมกล้อง"
              className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-[11px] font-bold transition hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right Slide-Over Inspector Drawer (B9 Zone) */}
      <ZoneInspectorDrawer
        zone={selectedZone}
        onClose={() => setSelectedZoneId(null)}
      />

      {/* Right Slide-Over Quick-Inspector Drawer (B10 Store Rack) */}
      <aside
        aria-label="รายละเอียดชั้นวาง B10"
        className={`fixed inset-y-0 right-0 z-50 flex w-[330px] max-w-[90vw] flex-col border-l border-slate-200 bg-white/95 shadow-2xl backdrop-blur-md transition-transform duration-300 ease-out dark:border-slate-700 dark:bg-slate-900/95 ${
          selectedB10Slot ? 'translate-x-0' : 'pointer-events-none translate-x-full'
        }`}
      >
        {selectedB10Slot && (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  <Package className="h-3 w-3" /> Building B10 · Store
                </span>
                <h2 className="mt-1.5 text-xl font-extrabold leading-tight text-slate-900 dark:text-white">
                  {selectedB10Slot.label}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{selectedB10Slot.zone}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedB10Slot(null)}
                aria-label="ปิดแผงข้อมูลชั้นวาง"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-3 p-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">ประเภทชั้นวาง</div>
                <div className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">
                  {selectedB10Slot.type === 'double-rack' ? 'Double-Deep Pallet Rack' : 'Hand-Reach Shelf'}
                </div>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {selectedB10Slot.type === 'double-rack'
                    ? '3 ชั้น × 4 พาเลท/ชั้น (หน้า-หลัง 2×2) = 12 พาเลท'
                    : 'ชั้นวางมือเอื้อมถึง 3 ชั้น (กระป๋องสี / อุปกรณ์เบ็ดเตล็ด)'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/store')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 cursor-pointer"
              >
                เปิดระบบ Store 3D / ดูสต็อกจริง
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                หากต้องการตรวจนับ Cycle Count หรือเช็กสต็อก Onhand แบบละเอียดของช่อง {selectedB10Slot.label} สามารถกดเปิดหน้า Store ด้านบนได้เลยครับ
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
