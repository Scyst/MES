import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Css3DFloorGrid,
  Css3DRack,
  Css3DTank,
  Css3DCallout,
} from './css3d/Css3DPrimitives';
import { MES_3D_STATUS_COLORS } from './css3d/css3dConstants';

export {
  Css3DFloorGrid,
  Css3DRack,
  Css3DTank,
  Css3DCallout,
  MES_3D_STATUS_COLORS,
};

const PAN_LIMIT = 220;
const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

function CameraControlsBar({ onPreset, onZoomStep, onReset, enableZoom }) {
  const btnClass =
    'min-h-[36px] px-2.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/70 text-[11px] font-semibold transition-colors cursor-pointer';

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="absolute top-2.5 right-2.5 z-10 flex flex-wrap items-center gap-1"
    >
      <button type="button" onClick={() => onPreset('iso')} className={btnClass}>
        Isometric
      </button>
      <button type="button" onClick={() => onPreset('top')} className={btnClass}>
        Top
      </button>
      <button type="button" onClick={() => onPreset('front')} className={btnClass}>
        Front
      </button>
      {enableZoom && (
        <>
          <button
            type="button"
            onClick={() => onZoomStep(0.15)}
            className={`${btnClass} px-2 tabular-nums`}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => onZoomStep(-0.15)}
            className={`${btnClass} px-2 tabular-nums`}
            aria-label="Zoom out"
          >
            -
          </button>
        </>
      )}
      <button type="button" onClick={onReset} className={btnClass}>
        Reset
      </button>
    </div>
  );
}

/**
 * Css3DStage
 * Lightweight, zero-dependency Pure CSS 3D interactive viewport with pointer-drag
 * orbit, optional zoom/pan, camera presets, and battery-aware visibility pausing.
 */
export default function Css3DStage({
  children,
  initialRx = 58,
  initialRz = -32,
  sway = 5,
  perspective = 2600,
  perspectiveOrigin = '50% 40%',
  minPitchOffset = -28,
  maxPitchOffset = 22,
  enableZoom = false,
  minZoom = 0.6,
  maxZoom = 1.6,
  initialZoom = 1,
  enablePan = false,
  showControls = false,
  mobileFallback = null,
  showHint = true,
  hintText = 'ลากเพื่อหมุน 3D · ดับเบิลคลิกรีเซ็ต',
  className = '',
  stageClassName = '',
  style = {},
}) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const inViewRef = useRef(true);
  const pointersRef = useRef(new Map());
  const pinchStartRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    moved: false,
    mode: 'orbit',
    startX: 0,
    startY: 0,
    drx: 0,
    drz: 0,
    panX: 0,
    panY: 0,
    zoom: clamp(initialZoom, minZoom, maxZoom),
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isNarrowScreen, setIsNarrowScreen] = useState(false);
  const [force3DOnMobile, setForce3DOnMobile] = useState(false);

  const applyTransform = useCallback(
    (swayDeg = 0) => {
      const sceneEl = sceneRef.current;
      if (!sceneEl) return;
      const { drx, drz, panX, panY, zoom } = dragStateRef.current;
      const rx = initialRx + drx;
      const rz = initialRz + drz + swayDeg;
      sceneEl.style.transform = `translate3d(${panX}px, ${panY}px, 0px) scale(${zoom}) rotateX(${rx}deg) rotateZ(${rz}deg)`;
    },
    [initialRx, initialRz]
  );

  useEffect(() => {
    dragStateRef.current.zoom = clamp(initialZoom, minZoom, maxZoom);
    applyTransform(0);
  }, [initialZoom, minZoom, maxZoom, applyTransform]);

  useEffect(() => {
    if (!mobileFallback || typeof window === 'undefined' || !window.matchMedia) {
      return undefined;
    }
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsNarrowScreen(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [mobileFallback]);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        inViewRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [isNarrowScreen, force3DOnMobile]);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl || !enableZoom) return undefined;

    const handleWheel = (e) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      dragStateRef.current.zoom = clamp(
        Number((dragStateRef.current.zoom + step).toFixed(2)),
        minZoom,
        maxZoom
      );
      applyTransform(0);
    };

    containerEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => containerEl.removeEventListener('wheel', handleWheel);
  }, [enableZoom, minZoom, maxZoom, applyTransform, isNarrowScreen, force3DOnMobile]);

  useEffect(() => {
    if (!sceneRef.current) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    applyTransform(0);

    if (prefersReducedMotion || sway === 0) {
      return undefined;
    }

    const tick = (t) => {
      if (
        inViewRef.current &&
        document.visibilityState === 'visible' &&
        !dragStateRef.current.active
      ) {
        const swayDeg = sway * Math.sin(t / 2600);
        applyTransform(swayDeg);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sway, applyTransform, isNarrowScreen, force3DOnMobile]);

  const resetCamera = useCallback(() => {
    const state = dragStateRef.current;
    state.drx = 0;
    state.drz = 0;
    state.panX = 0;
    state.panY = 0;
    state.zoom = clamp(initialZoom, minZoom, maxZoom);
    applyTransform(0);
  }, [initialZoom, minZoom, maxZoom, applyTransform]);

  const handlePreset = (preset) => {
    const state = dragStateRef.current;
    state.panX = 0;
    state.panY = 0;
    if (preset === 'iso') {
      state.drx = 0;
      state.drz = 0;
    } else if (preset === 'top') {
      state.drx = clamp(0 - initialRx, minPitchOffset, maxPitchOffset);
      state.drz = 0 - initialRz;
    } else if (preset === 'front') {
      state.drx = clamp(82 - initialRx, minPitchOffset, maxPitchOffset);
      state.drz = 0 - initialRz;
    }
    applyTransform(0);
  };

  const handleZoomStep = (delta) => {
    dragStateRef.current.zoom = clamp(
      Number((dragStateRef.current.zoom + delta).toFixed(2)),
      minZoom,
      maxZoom
    );
    applyTransform(0);
  };

  const handlePointerDown = (e) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (enableZoom && pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      pinchStartRef.current = {
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        zoom: dragStateRef.current.zoom,
      };
      return;
    }

    const state = dragStateRef.current;
    state.active = true;
    state.moved = false;
    state.mode = enablePan && (e.shiftKey || e.button === 1) ? 'pan' : 'orbit';
    state.startX = e.clientX;
    state.startY = e.clientY;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
    }
  };

  const handlePointerMove = (e) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (enableZoom && pointersRef.current.size === 2 && pinchStartRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (pinchStartRef.current.dist > 0) {
        const scale = dist / pinchStartRef.current.dist;
        dragStateRef.current.zoom = clamp(
          pinchStartRef.current.zoom * scale,
          minZoom,
          maxZoom
        );
        applyTransform(0);
      }
      return;
    }

    const state = dragStateRef.current;
    if (!state.active || !sceneRef.current) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      state.moved = true;
    }

    if (state.mode === 'pan') {
      state.panX = clamp(state.panX + dx, -PAN_LIMIT, PAN_LIMIT);
      state.panY = clamp(state.panY + dy, -PAN_LIMIT, PAN_LIMIT);
    } else {
      state.drz += dx * 0.35;
      state.drx = clamp(state.drx - dy * 0.25, minPitchOffset, maxPitchOffset);
    }

    state.startX = e.clientX;
    state.startY = e.clientY;
    applyTransform(0);
  };

  const handlePointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const handleDoubleClick = (e) => {
    e.stopPropagation();
    resetCamera();
  };

  const handleClickCapture = (e) => {
    if (dragStateRef.current.moved) {
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  if (mobileFallback && isNarrowScreen && !force3DOnMobile) {
    return (
      <div className="space-y-2.5">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setForce3DOnMobile(true)}
            className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            แสดงมุมมอง 3D
          </button>
        </div>
        {mobileFallback}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onClickCapture={handleClickCapture}
      className={`relative select-none touch-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
      style={{
        perspective: `${perspective}px`,
        perspectiveOrigin,
        ...style,
      }}
    >
      {mobileFallback && isNarrowScreen && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setForce3DOnMobile(false)}
          className="absolute top-2.5 left-2.5 z-10 min-h-[36px] px-2.5 rounded-lg bg-slate-900/80 text-slate-200 border border-slate-700/70 text-[11px] font-semibold"
        >
          มุมมอง 2D
        </button>
      )}

      {showControls && (
        <CameraControlsBar
          onPreset={handlePreset}
          onZoomStep={handleZoomStep}
          onReset={resetCamera}
          enableZoom={enableZoom}
        />
      )}

      <div
        ref={sceneRef}
        className={`w-full h-full ${stageClassName}`}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {children}
      </div>

      {showHint && (
        <div className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-xs border border-slate-700/60">
          {hintText}
        </div>
      )}
    </div>
  );
}

/**
 * Css3DLayer
 * Individual Z-depth plane inside Css3DStage. Supports exploded-view transitions.
 */
export function Css3DLayer({
  children,
  z = 0,
  exploded = false,
  explodeOffset = 120,
  revealed = true,
  className = '',
  style = {},
}) {
  const targetZ = revealed ? (exploded ? z + explodeOffset : z) : z + 260;

  return (
    <div
      className={`transition-all duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${
        revealed ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
      } ${className}`}
      style={{
        transformStyle: 'preserve-3d',
        transform: `translateZ(${targetZ}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/**
 * Css3DBox
 * Pure CSS 3D solid block (footprint w x d at floor x, y, z with height h)
 * with automatic directional shading for racks, pallets, machines, and hubs.
 */
export function Css3DBox({
  children,
  x = 0,
  y = 0,
  z = 0,
  w = 120,
  d = 120,
  h = 80,
  color = '#2A2A2F',
  glow = false,
  onClick,
  className = '',
  topClassName = '',
  style = {},
}) {
  const faceBase = {
    position: 'absolute',
    backgroundColor: color,
    border: '1px solid rgba(255,255,255,0.12)',
    backfaceVisibility: 'hidden',
  };

  return (
    <div
      onClick={onClick}
      className={`absolute ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{
        width: `${w}px`,
        height: `${d}px`,
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x}px, ${y}px, ${z}px)`,
        ...style,
      }}
    >
      {/* Top face */}
      <div
        className={`flex items-center justify-center ${topClassName}`}
        style={{
          ...faceBase,
          left: 0,
          top: 0,
          width: `${w}px`,
          height: `${d}px`,
          transform: `translateZ(${h}px)`,
          boxShadow: glow ? `0 0 28px ${color}88` : undefined,
        }}
      >
        {children}
      </div>

      {/* Back & Front faces (Y-axis walls) */}
      <div
        style={{
          ...faceBase,
          left: 0,
          top: `-${h}px`,
          width: `${w}px`,
          height: `${h}px`,
          transformOrigin: '50% 100%',
          transform: 'rotateX(-90deg)',
          filter: 'brightness(0.82)',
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

      {/* Left & Right faces (X-axis walls) */}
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
    </div>
  );
}
