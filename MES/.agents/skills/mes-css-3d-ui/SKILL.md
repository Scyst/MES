---
name: mes-css-3d-ui
description: Lightweight Pure CSS 3D UI & Interactive Isometric Visualization Standard for MES / Toolbox OS using Css3DStage and Css3DLayer. Use when building 3D warehouse racks, exploded system architecture blueprints, isometric machine/tank status cards, or interactive 3D SOP training visuals without heavy WebGL/Three.js overhead.
---

# MES CSS 3D UI Standard (`Css3DStage` + `Css3DLayer`)

Use this skill whenever building **interactive 3D UI visuals** inside `Toolbox` (`React + Vite + Tailwind`) or standalone HTML demos where **speed, zero dependencies, and 60fps performance on factory tablets** matter.

---

## 1. When to Use Pure CSS 3D vs. Three.js / WebGL

| Use Case | Recommended Engine | Why |
| :--- | :--- | :--- |
| Warehouse Racks, Bin Maps, Shelf Layers | **Pure CSS 3D (`Css3DStage`)** | Ultra-light (0 KB library), crisp DOM text/badges, instant click events |
| System Architecture Exploded Layers (`PLC -> Node-RED -> API -> SQL`) | **Pure CSS 3D (`Css3DStage` + `Css3DLayer`)** | Interactive drag-to-orbit + layer separation (`exploded` prop) |
| Isometric Equipment / Chemical Tank / Line Cards | **Pure CSS 3D (`Css3DStage`)** | Easy Tailwind styling + live telemetry state without WebGL context limits |
| Complex CAD Meshes (`.glb`, `.stl`, CNC parts) | Three.js / React Three Fiber | Requires polygon mesh rendering |

---

## 2. Reusable React Component (`Css3DStage.jsx`)

Import from [`Toolbox/src/shared/components/Css3DStage.jsx`](../../../Toolbox/src/shared/components/Css3DStage.jsx):

```jsx
import Css3DStage, { Css3DLayer, Css3DBox } from '../../../shared/components/Css3DStage';
```

### Props Reference
- **`Css3DStage`**
  - `initialRx` (number, default `58`): Initial X-axis pitch angle (deg).
  - `initialRz` (number, default `-32`): Initial Z-axis yaw/isometric angle (deg).
  - `sway` (number, default `5`): Gentle idle sine-wave sway amplitude (deg). Set `0` for static inspection views.
  - `perspective` (number, default `2600`): CSS `perspective` depth in `px`.
  - `minPitchOffset` / `maxPitchOffset` (default `-28` / `22`): Clamps drag pitch so the model never flips upside down.
  - `showHint` (boolean, default `true`): Shows `ลากเพื่อหมุน 3D · ดับเบิลคลิกรีเซ็ต`.
- **`Css3DLayer`**
  - `z` (number, default `0`): Base `translateZ` elevation in `px`.
  - `exploded` (boolean, default `false`): Adds `explodeOffset` (default `120px`) to separate stacked layers smoothly.
  - `revealed` (boolean, default `true`): Progressive reveal animation (flies in from `z + 260px`).
- **`Css3DBox`**
  - `x`, `y`, `z` (number, default `0`): Floor position & elevation in `px`.
  - `w`, `d`, `h` (number, default `120`, `120`, `80`): Width, depth, and vertical height in `px`.
  - `color` (string, default `'#2A2A2F'`): Base color (side walls auto-shade at `0.82` / `0.76` / `0.68` / `0.62` brightness).
  - `glow` (boolean, default `false`): Adds accent glow shadow on the top face (ideal for active machines / AI hub / alert racks).
  - `onClick` (function): Makes the 3D block clickable without misfiring after drag-orbit.
  - `children`: Content rendered on the top face (icons, zone code, KPI badge).

> **Skill Boundary:** Use `mes-css-3d-ui` for **live React UI inside `Toolbox` OS**. For **standalone HTML presentation slides** with Three.js worlds or SVG explainer animations, use `np-talk-slides` instead.

---

## 3. Production Example: 3-Layer MES Exploded Blueprint

```jsx
const [exploded, setExploded] = useState(false);

<div className="space-y-3">
  <button
    type="button"
    onClick={() => setExploded((v) => !v)}
    className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold"
  >
    {exploded ? 'รวมชั้นสถาปัตยกรรม' : 'แยกชั้น 3D (Exploded View)'}
  </button>

  <Css3DStage className="h-[380px] w-full rounded-2xl bg-slate-950 border border-slate-800 p-8">
    <div className="relative mx-auto h-56 w-80" style={{ transformStyle: 'preserve-3d' }}>
      <Css3DLayer z={0} exploded={exploded} explodeOffset={0} className="absolute inset-0">
        <div className="h-full w-full rounded-2xl bg-slate-900 border-2 border-emerald-500/70 p-4 text-white shadow-2xl">
          SQL Server 2016 (Data Layer)
        </div>
      </Css3DLayer>

      <Css3DLayer z={36} exploded={exploded} explodeOffset={80} className="absolute inset-0">
        <div className="h-full w-full rounded-2xl bg-slate-800/95 border-2 border-amber-400/80 p-4 text-white shadow-2xl">
          PHP 8.2 / Node-RED (API & IIoT Layer)
        </div>
      </Css3DLayer>

      <Css3DLayer z={72} exploded={exploded} explodeOffset={160} className="absolute inset-0">
        <div className="h-full w-full rounded-2xl bg-indigo-950/95 border-2 border-cyan-400 p-4 text-white shadow-2xl">
          React + Vite Toolbox OS (UI Layer)
        </div>
      </Css3DLayer>
    </div>
  </Css3DStage>
</div>
```

---

## 4. Factory Performance & UX Guardrails

1. **Battery & CPU Protection:** `Css3DStage` automatically pauses `requestAnimationFrame` whenever `document.visibilityState !== 'visible'` or `prefers-reduced-motion: reduce` is enabled. Avoid mounting >3 animated `sway > 0` stages simultaneously inside dense tables; set `sway={0}` on secondary cards.
2. **Touch & Tablet Ergonomics:** Always preserve `touch-action: none` on `Css3DStage` so dragging on shop-floor tablets rotates the 3D scene instead of scrolling the page, and ensure surrounding action buttons stay `>= 44×44px`.
3. **Click vs. Drag Separation:** `Css3DStage` intercepts `onClickCapture` when pointer movement exceeds `4px`, so interactive buttons/cards inside 3D layers can still be clicked cleanly without accidental triggers after orbiting.
