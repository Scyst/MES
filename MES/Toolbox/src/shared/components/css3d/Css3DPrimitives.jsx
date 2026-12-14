import React from 'react';
import { MES_3D_STATUS_COLORS } from './css3dConstants';

const RACK_SLOT_COLORS = {
  empty: '#334155',
  normal: '#10b981',
  high: '#f59e0b',
  alert: '#f43f5e',
};

function resolveSlotColor(slot) {
  if (!slot) return RACK_SLOT_COLORS.empty;
  if (slot.status && RACK_SLOT_COLORS[slot.status]) {
    return RACK_SLOT_COLORS[slot.status];
  }
  const pct = Number(slot.fillPercent ?? 0);
  if (pct >= 90) return RACK_SLOT_COLORS.alert;
  if (pct >= 70) return RACK_SLOT_COLORS.high;
  if (pct > 0) return RACK_SLOT_COLORS.normal;
  return RACK_SLOT_COLORS.empty;
}

/**
 * Shared 5-face isometric box geometry used by 3D industrial primitives.
 */
function PrimitiveBoxFaces({
  w,
  d,
  h,
  color,
  border = '1px solid rgba(255,255,255,0.14)',
  glow = false,
  topContent = null,
  topClassName = '',
}) {
  const faceBase = {
    position: 'absolute',
    backgroundColor: color,
    border,
    backfaceVisibility: 'hidden',
  };

  return (
    <>
      <div
        className={`flex items-center justify-center ${topClassName}`}
        style={{
          ...faceBase,
          left: 0,
          top: 0,
          width: `${w}px`,
          height: `${d}px`,
          transform: `translateZ(${h}px)`,
          boxShadow: glow ? `0 0 24px ${color}88` : undefined,
        }}
      >
        {topContent}
      </div>
      <div
        style={{
          ...faceBase,
          left: 0,
          top: `-${h}px`,
          width: `${w}px`,
          height: `${h}px`,
          transformOrigin: '50% 100%',
          transform: 'rotateX(-90deg)',
          filter: 'brightness(0.84)',
        }}
      />
      <div
        style={{
          ...faceBase,
          left: 0,
          top: `${d - h}px`,
          width: `${w}px`,
          height: `${h}px`,
          transformOrigin: '50% 100%',
          transform: 'rotateX(-90deg)',
          filter: 'brightness(0.76)',
        }}
      />
      <div
        style={{
          ...faceBase,
          left: `-${h}px`,
          top: 0,
          width: `${h}px`,
          height: `${d}px`,
          transformOrigin: '100% 50%',
          transform: 'rotateY(90deg)',
          filter: 'brightness(0.68)',
        }}
      />
      <div
        style={{
          ...faceBase,
          left: `${w - h}px`,
          top: 0,
          width: `${h}px`,
          height: `${d}px`,
          transformOrigin: '100% 50%',
          transform: 'rotateY(90deg)',
          filter: 'brightness(0.62)',
        }}
      />
    </>
  );
}

/**
 * Css3DFloorGrid
 * Isometric factory floor plane with blueprint grid lines and optional zone label.
 */
export function Css3DFloorGrid({
  width = 480,
  depth = 360,
  gridSize = 40,
  label = '',
  className = '',
  style = {},
}) {
  return (
    <div
      className={`relative rounded-xl border border-slate-700/70 bg-slate-900/75 shadow-inner ${className}`}
      style={{
        width: `${width}px`,
        height: `${depth}px`,
        transformStyle: 'preserve-3d',
        backgroundImage:
          'linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)',
        backgroundSize: `${gridSize}px ${gridSize}px`,
        ...style,
      }}
    >
      {label && (
        <div className="pointer-events-none absolute bottom-2.5 left-3 rounded bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-slate-300 uppercase border border-slate-700/70">
          {label}
        </div>
      )}
    </div>
  );
}

/**
 * Css3DRack
 * Multi-bay, multi-level 3D warehouse rack with status coloring and slot click events.
 */
export function Css3DRack({
  x = 0,
  y = 0,
  z = 0,
  bays = 3,
  levels = 3,
  bayWidth = 48,
  bayDepth = 38,
  levelHeight = 30,
  slots = [],
  label = '',
  onSlotClick,
  className = '',
}) {
  const gapX = 6;
  const gapZ = 6;
  const totalWidth = bays * bayWidth + Math.max(0, bays - 1) * gapX;

  const cells = [];
  for (let level = 0; level < levels; level += 1) {
    for (let bay = 0; bay < bays; bay += 1) {
      const flatIndex = level * bays + bay;
      const matched =
        slots.find((s) => s.bay === bay && s.level === level) || slots[flatIndex] || null;
      const slotData = matched || { bay, level, status: 'empty' };
      const slotColor = resolveSlotColor(slotData);
      const isAlert = slotData.status === 'alert' || Number(slotData.fillPercent ?? 0) >= 90;

      cells.push(
        <div
          key={`${level}-${bay}`}
          onClick={onSlotClick ? () => onSlotClick(slotData) : undefined}
          className={`absolute ${onSlotClick ? 'cursor-pointer hover:brightness-110' : ''}`}
          style={{
            width: `${bayWidth}px`,
            height: `${bayDepth}px`,
            transformStyle: 'preserve-3d',
            transform: `translate3d(${bay * (bayWidth + gapX)}px, 0px, ${level * (levelHeight + gapZ)}px)`,
          }}
        >
          <PrimitiveBoxFaces
            w={bayWidth}
            d={bayDepth}
            h={levelHeight}
            color={slotColor}
            glow={isAlert}
            topContent={
              slotData.code ? (
                <span className="text-[9px] font-bold text-white tabular-nums drop-shadow-xs">
                  {slotData.code}
                </span>
              ) : null
            }
          />
        </div>
      );
    }
  }

  return (
    <div
      className={`absolute ${className}`}
      style={{
        width: `${totalWidth}px`,
        height: `${bayDepth}px`,
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x}px, ${y}px, ${z}px)`,
      }}
    >
      {cells}
      {label && (
        <div
          className="pointer-events-none absolute left-0 -bottom-6 rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 border border-slate-700/70 whitespace-nowrap"
          style={{ transform: 'translateZ(2px)' }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/**
 * Css3DTank
 * Isometric chemical/bath tank with proportional liquid fill column and status indicator.
 */
export function Css3DTank({
  x = 0,
  y = 0,
  z = 0,
  w = 84,
  d = 84,
  h = 110,
  fillPercent = 65,
  status = 'running',
  liquidColor,
  label = '',
  valueText = '',
  onClick,
  className = '',
}) {
  const clampedFill = Math.max(0, Math.min(100, Number(fillPercent) || 0));
  const resolvedColor =
    liquidColor || MES_3D_STATUS_COLORS[status] || MES_3D_STATUS_COLORS.running;
  const liquidHeight = Math.max(4, Math.round(((h - 8) * clampedFill) / 100));
  const isAlarm = status === 'alarm';

  return (
    <div
      onClick={onClick}
      className={`absolute ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{
        width: `${w}px`,
        height: `${d}px`,
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x}px, ${y}px, ${z}px)`,
      }}
    >
      {/* Inner liquid column */}
      {clampedFill > 0 && (
        <div
          style={{
            position: 'absolute',
            left: '5px',
            top: '5px',
            width: `${w - 10}px`,
            height: `${d - 10}px`,
            transformStyle: 'preserve-3d',
            transform: 'translateZ(2px)',
          }}
        >
          <PrimitiveBoxFaces
            w={w - 10}
            d={d - 10}
            h={liquidHeight}
            color={resolvedColor}
            border="1px solid rgba(255,255,255,0.22)"
            glow={isAlarm}
          />
        </div>
      )}

      {/* Translucent outer tank shell */}
      <PrimitiveBoxFaces
        w={w}
        d={d}
        h={h}
        color="rgba(148, 163, 184, 0.14)"
        border={isAlarm ? '1.5px solid rgba(244,63,94,0.85)' : '1px solid rgba(148,163,184,0.45)'}
        topClassName="flex-col gap-0.5 text-center px-1"
        topContent={
          <>
            {label && (
              <span className="text-[10px] font-bold text-slate-100 leading-tight truncate max-w-full">
                {label}
              </span>
            )}
            <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
              {valueText || `${clampedFill}%`}
            </span>
          </>
        }
      />
    </div>
  );
}

/**
 * Css3DCallout
 * Counter-rotated upright KPI/status badge inside a 3D scene.
 */
export function Css3DCallout({
  x = 0,
  y = 0,
  z = 0,
  rx = 58,
  rz = -32,
  children,
  className = '',
}) {
  return (
    <div
      className={`pointer-events-none absolute ${className}`}
      style={{
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x}px, ${y}px, ${z}px) rotateZ(${-rz}deg) rotateX(${-rx}deg)`,
      }}
    >
      <div className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-[11px] font-semibold text-slate-100 shadow-lg tabular-nums whitespace-nowrap">
        {children}
      </div>
    </div>
  );
}
