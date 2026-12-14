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

## 2. Reusable React Components (`Css3DStage.jsx` & `Css3DPrimitives.jsx`)

Import from [`Toolbox/src/shared/components/Css3DStage.jsx`](../../../Toolbox/src/shared/components/Css3DStage.jsx):

```jsx
import Css3DStage, {
  Css3DLayer,
  Css3DBox,
  Css3DFloorGrid,
  Css3DRack,
  Css3DTank,
  Css3DCallout,
  MES_3D_STATUS_COLORS,
} from '../../../shared/components/Css3DStage';
```

### Core Viewport & Layer Props
- **`Css3DStage`**
  - `initialRx` (number, default `58`): Initial X-axis pitch angle (deg).
  - `initialRz` (number, default `-32`): Initial Z-axis yaw/isometric angle (deg).
  - `sway` (number, default `5`): Gentle idle sine-wave sway amplitude (deg). Set `0` for static inspection views.
  - `perspective` (number, default `2600`): CSS `perspective` depth in `px`.
  - `minPitchOffset` / `maxPitchOffset` (default `-28` / `22`): Clamps drag pitch so the model never flips upside down.
  - `enableZoom` / `minZoom` / `maxZoom` / `initialZoom` (`false`, `0.6`, `1.6`, `1`): Enables mouse-wheel and 2-finger pinch zoom.
  - `enablePan` (`false`): Enables Shift+Drag or middle-mouse pan (clamped to ±220px).
  - `showControls` (`false`): Renders compact camera preset bar (`Isometric`, `Top`, `Front`, `+`, `-`, `Reset`) at top-right.
  - `mobileFallback` (`ReactNode`, default `null`): When provided, automatically switches `< 640px` screens to a 2D view with an on-demand 3D toggle button.
  - `showHint` (boolean, default `true`): Shows `ลากเพื่อหมุน 3D · ดับเบิลคลิกรีเซ็ต`.
- **`Css3DLayer`**
  - `z` (number, default `0`): Base `translateZ` elevation in `px`.
  - `exploded` (boolean, default `false`): Adds `explodeOffset` (default `120px`) to separate stacked layers smoothly.
  - `revealed` (boolean, default `true`): Progressive reveal animation (flies in from `z + 260px`).
- **`Css3DBox`**
  - `x`, `y`, `z` (number, default `0`): Floor position & elevation in `px`.
  - `w`, `d`, `h` (number, default `120`, `120`, `80`): Width, depth, and vertical height in `px`.
  - `color` (string, default `'#2A2A2F'`): Base color (side walls auto-shade at `0.82` / `0.76` / `0.68` / `0.62` brightness).
  - `glow` (boolean, default `false`): Adds accent glow shadow on the top face (reserve strictly for `alarm` or active hub states).
  - `onClick` (function): Makes the 3D block clickable without misfiring after drag-orbit.
  - `children`: Content rendered on the top face (icons, zone code, KPI badge).

### Industrial 3D Primitives (`css3d/Css3DPrimitives.jsx`)
- **`Css3DFloorGrid`** (`width`, `depth`, `gridSize`, `label`): Isometric factory floor plane with blueprint grid lines.
- **`Css3DRack`** (`x`, `y`, `z`, `bays`, `levels`, `bayWidth`, `bayDepth`, `levelHeight`, `slots`, `label`, `onSlotClick`): Multi-bay/level warehouse rack coloring each slot by `status` (`empty`, `normal`, `high`, `alert`) or `fillPercent`.
- **`Css3DTank`** (`x`, `y`, `z`, `w`, `d`, `h`, `fillPercent`, `status`, `liquidColor`, `label`, `valueText`, `onClick`): Chemical/bath tank with proportional inner liquid column and `tabular-nums` value readout (`glow` only when `status === 'alarm'`).
- **`Css3DCallout`** (`x`, `y`, `z`, `rx`, `rz`, `children`): Counter-rotated upright KPI/status badge (`tabular-nums`) so numbers stay legible inside 3D scenes.

### Standard Industrial 3D Status Palette (`MES_3D_STATUS_COLORS`)
| State | Token | Hex |
| :--- | :--- | :--- |
| Running / Normal | `running` | `#10b981` |
| Idle / Empty | `idle` | `#64748b` |
| Warning / Setup | `warning` | `#f59e0b` |
| Alarm / Critical | `alarm` | `#f43f5e` |
| Maintenance | `maintenance` | `#3b82f6` |

> **Skill Boundary:** Use `mes-css-3d-ui` for **live React UI inside `Toolbox` OS**. For **standalone HTML presentation slides** with Three.js worlds or SVG explainer animations, use `np-talk-slides` instead.

---

## 3. Production Reference: 5-Layer MES Exploded Blueprint

Live production implementation: [`Toolbox/src/modules/SystemBlueprint/components/Blueprint3DView.jsx`](../../../Toolbox/src/modules/SystemBlueprint/components/Blueprint3DView.jsx) (toggled via `เมทริกซ์ 2D` / `สถาปัตยกรรม 3D` in `SystemBlueprintPage.jsx`).

```jsx
const [exploded, setExploded] = useState(true);

<Css3DStage
  showControls
  enableZoom
  enablePan
  sway={3}
  initialRx={56}
  initialRz={-30}
  className="h-[520px] w-full rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden"
  mobileFallback={<MobileLayerStack />}
>
  <div className="relative w-[520px] h-[290px]" style={{ transformStyle: 'preserve-3d' }}>
    {layers.map((layer, idx) => (
      <Css3DLayer key={layer.id} z={idx * 24} exploded={exploded} explodeOffset={idx * 58} className="absolute inset-0">
        {/* Layer plate + clickable node buttons */}
      </Css3DLayer>
    ))}
  </div>
</Css3DStage>
```

---

## 4. Factory Performance & Visual Taste Guardrails

1. **Battery & CPU Protection:** `Css3DStage` uses both `document.visibilityState === 'visible'` and `IntersectionObserver` to pause `requestAnimationFrame` whenever the viewport is hidden or scrolled off-screen, and honors `prefers-reduced-motion: reduce`. Avoid mounting >3 animated `sway > 0` stages simultaneously; set `sway={0}` on secondary cards.
2. **Touch & Tablet Ergonomics:** Always preserve `touch-action: none` on `Css3DStage`, provide `mobileFallback` for `< 640px` screens, and keep surrounding action buttons `>= 44×44px` (`>= 36px` inside compact camera bar).
3. **Click vs. Drag Separation:** `Css3DStage` intercepts `onClickCapture` when pointer movement exceeds `4px`, so interactive buttons/cards inside 3D layers can still be clicked cleanly without accidental triggers after orbiting.
4. **Anti-AI Slop Visual Taste:** Avoid decorative neon gradients or glowing borders on idle 3D blocks. Reserve `glow` strictly for `alarm` or active hub highlights, and apply `tabular-nums` to all numeric KPI readouts.
