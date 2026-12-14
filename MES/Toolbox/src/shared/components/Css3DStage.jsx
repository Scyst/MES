import React, { useEffect, useRef, useState } from 'react';

/**
 * Css3DStage
 * Lightweight, zero-dependency Pure CSS 3D interactive viewport with pointer-drag
 * orbit, gentle idle sway, and battery-aware visibility pausing for factory tablets.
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
  showHint = true,
  hintText = 'ลากเพื่อหมุน 3D · ดับเบิลคลิกรีเซ็ต',
  className = '',
  stageClassName = '',
  style = {},
}) {
  const containerRef = useRef(null);
  const sceneRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    drx: 0,
    drz: 0,
  });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const sceneEl = sceneRef.current;
    if (!sceneEl) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const applyTransform = (swayDeg = 0) => {
      const { drx, drz } = dragStateRef.current;
      const rx = initialRx + drx;
      const rz = initialRz + drz + swayDeg;
      sceneEl.style.transform = `rotateX(${rx}deg) rotateZ(${rz}deg)`;
    };

    applyTransform(0);

    if (prefersReducedMotion || sway === 0) {
      return undefined;
    }

    const tick = (t) => {
      if (document.visibilityState === 'visible' && !dragStateRef.current.active) {
        const swayDeg = sway * Math.sin(t / 2600);
        applyTransform(swayDeg);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [initialRx, initialRz, sway]);

  const handlePointerDown = (e) => {
    const state = dragStateRef.current;
    state.active = true;
    state.moved = false;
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
    const state = dragStateRef.current;
    if (!state.active || !sceneRef.current) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      state.moved = true;
    }

    state.drz += dx * 0.35;
    state.drx = Math.max(
      minPitchOffset,
      Math.min(maxPitchOffset, state.drx - dy * 0.25)
    );
    state.startX = e.clientX;
    state.startY = e.clientY;

    sceneRef.current.style.transform = `rotateX(${initialRx + state.drx}deg) rotateZ(${initialRz + state.drz}deg)`;
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const handleDoubleClick = (e) => {
    e.stopPropagation();
    dragStateRef.current.drx = 0;
    dragStateRef.current.drz = 0;
    if (sceneRef.current) {
      sceneRef.current.style.transform = `rotateX(${initialRx}deg) rotateZ(${initialRz}deg)`;
    }
  };

  const handleClickCapture = (e) => {
    if (dragStateRef.current.moved) {
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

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
      <div
        ref={sceneRef}
        className={`w-full h-full transition-transform duration-75 ease-out ${stageClassName}`}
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
