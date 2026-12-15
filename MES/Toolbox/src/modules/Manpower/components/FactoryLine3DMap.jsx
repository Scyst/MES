import React from 'react';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import Css3DStage, {
  Css3DBox,
  Css3DFloorGrid,
  MES_3D_STATUS_COLORS,
} from '../../../shared/components/Css3DStage';

const STATION_COORDS = {
  PRESS: { x: 24, y: 28 },
  BEND: { x: 204, y: 28 },
  SPOT: { x: 384, y: 28 },
  PAINT: { x: 24, y: 186 },
  ASSEMBLY: { x: 204, y: 186 },
  'ST/WH': { x: 384, y: 186 },
};

function getStationColor(card) {
  if (card.diff < -5) return MES_3D_STATUS_COLORS.alarm;
  if (card.diff < 0) return MES_3D_STATUS_COLORS.warning;
  return MES_3D_STATUS_COLORS.running;
}

function getStationHeight(card) {
  const hc = Number(card.assigned_hc || 0);
  return Math.max(36, Math.min(84, 34 + hc * 1.4));
}

function MobileLineFallback({ lineCards, selectedCode, onSelectLine }) {
  return (
    <div className="grid grid-cols-2 gap-2 p-3">
      {lineCards.map((lc) => {
        const selected = selectedCode === lc.code;
        const isShort = lc.diff < 0;
        const borderCls = selected
          ? 'border-blue-500 ring-2 ring-blue-500/20'
          : 'border-slate-200 dark:border-slate-700';
        return (
          <button
            key={lc.code}
            type="button"
            onClick={() => onSelectLine(lc.code)}
            className={`rounded-lg border bg-white p-2.5 text-left transition-all dark:bg-slate-800 ${borderCls}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">{lc.code}</span>
              <span className={`text-[11px] font-bold tabular-nums ${isShort ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {lc.assigned_hc}/{lc.target_hc}
              </span>
            </div>
            <div className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">{lc.name}</div>
          </button>
        );
      })}
    </div>
  );
}

export default function FactoryLine3DMap({ lineCards = [], selectedCode, onSelectLine }) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h4 className="text-xs font-extrabold text-slate-800 dark:text-white">
            ผังจำลองสายการผลิต 3 มิติ — SCAN Toolbox (อาคาร B9)
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            คลิกที่แต่ละสถานีเพื่อดูรายชื่อพนักงาน ปรับเป้าหมาย หรือสั่งโยกย้ายคน
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> ครบเป้าหมาย
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" /> ขาดเล็กน้อย (1–5)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> ขาดวิกฤต (&gt;5)
          </span>
        </div>
      </div>

      <Css3DStage
        showControls
        enableZoom
        enablePan
        sway={2}
        initialRx={52}
        initialRz={-26}
        initialZoom={0.92}
        className="h-[390px] w-full rounded-xl border border-slate-200 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200 overflow-hidden dark:border-slate-700 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900"
        mobileFallback={
          <MobileLineFallback
            lineCards={lineCards}
            selectedCode={selectedCode}
            onSelectLine={onSelectLine}
          />
        }
      >
        <div className="relative w-[560px] h-[340px]" style={{ transformStyle: 'preserve-3d' }}>
          <Css3DFloorGrid
            width={560}
            depth={340}
            gridSize={36}
            label="SCAN TOOLBOX B9 · PLANT FLOOR FLOW"
            className="!absolute inset-0 !bg-slate-200/85 !border-slate-300 dark:!bg-slate-900/80 dark:!border-slate-700"
          />

          {/* Subtle process flow markers on floor */}
          <div
            className="pointer-events-none absolute left-[178px] top-[78px] flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-slate-600 shadow-xs dark:bg-slate-800/80 dark:text-slate-300"
            style={{ transform: 'translateZ(2px)' }}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
          <div
            className="pointer-events-none absolute left-[358px] top-[78px] flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-slate-600 shadow-xs dark:bg-slate-800/80 dark:text-slate-300"
            style={{ transform: 'translateZ(2px)' }}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
          <div
            className="pointer-events-none absolute left-[178px] top-[236px] flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-slate-600 shadow-xs dark:bg-slate-800/80 dark:text-slate-300"
            style={{ transform: 'translateZ(2px)' }}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
          <div
            className="pointer-events-none absolute left-[358px] top-[236px] flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-slate-600 shadow-xs dark:bg-slate-800/80 dark:text-slate-300"
            style={{ transform: 'translateZ(2px)' }}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>

          {lineCards.map((lc) => {
            const pos = STATION_COORDS[lc.code] || { x: 24, y: 28 };
            const color = getStationColor(lc);
            const h = getStationHeight(lc);
            const selected = selectedCode === lc.code;
            const statusText = lc.diff === 0 ? 'ครบพอดี' : lc.diff < 0 ? `ขาด ${Math.abs(lc.diff)}` : `+${lc.diff}`;

            return (
              <Css3DBox
                key={lc.code}
                x={pos.x}
                y={pos.y}
                z={0}
                w={150}
                d={118}
                h={h}
                color={color}
                glow={lc.diff < -5}
                onClick={() => onSelectLine(lc.code)}
                className="top-0 left-0"
                topClassName={`flex-col justify-between p-2.5 text-white select-none transition-all ${
                  selected ? 'ring-3 ring-white shadow-xl' : 'hover:brightness-110'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-xs font-black tracking-wide">{lc.code}</span>
                  {lc.hazard && (
                    <ShieldCheck className="h-3.5 w-3.5 text-white/90" title="จุดอันตราย: ล็อก Skill ≥ Lv.2" />
                  )}
                </div>
                <div className="my-auto text-center">
                  <div className="text-lg font-black leading-none tabular-nums">
                    {lc.assigned_hc}
                    <span className="text-xs font-semibold text-white/80">/{lc.target_hc}</span>
                  </div>
                </div>
                <div className="flex w-full items-center justify-between text-[10px] font-bold">
                  <span className="rounded bg-black/25 px-1.5 py-0.5">{statusText}</span>
                  {lc.incoming_count > 0 && (
                    <span className="rounded bg-blue-950/60 px-1.5 py-0.5">+{lc.incoming_count} ย้ายเข้า</span>
                  )}
                </div>
              </Css3DBox>
            );
          })}
        </div>
      </Css3DStage>

      {/* Quick clickable 6-station strip directly below 3D stage */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {lineCards.map((lc) => {
          const selected = selectedCode === lc.code;
          const isShort = lc.diff < 0;
          return (
            <button
              key={lc.code}
              type="button"
              onClick={() => onSelectLine(lc.code)}
              className={`flex flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-all ${
                selected
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600 dark:border-blue-400 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/60'
              }`}
            >
              <span className="text-[11px] font-extrabold text-slate-900 dark:text-white">{lc.code}</span>
              <span className={`text-xs font-bold tabular-nums ${
                isShort ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}>
                {lc.assigned_hc}/{lc.target_hc}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
