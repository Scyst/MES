# Active Session Handoff
> Cap: <= 100 lines | Overwrite on phase change | Archive expired history to `.agents/archive/`.

## Current Objective
- **Building B10 Store 3D Rack Map** is complete and integrated into `CycleCountTab` & `InventoryDashboardTab` (with right-side slide-over drawer), and **Building B9 Digital Twin 3D** is synced 100% with B10 (door widths/positions, 18-bay toggleable columns, full camera panning, and edge-to-edge canvas CSS fix). Ready to commit/push on `main` and proceed to unified **B9 + B10 side-by-side Campus 3D view**.

## Completed & Verified
- **Store 3D (Building B10 — `Toolbox/src/modules/Store/components/`):**
  - `StoreWarehouse3DCanvas.jsx`: Real B10 CAD scale (`120×26`, 18-bay ~180m grid), double-deep racks `A–G` (`6 bays × 3 tiers × 4 pallets/tier`), `~3.27m` Reach-Truck aisles, hand-reach shelves `R-8..R-10`, Office B10 mezzanine (west glass door, ~2.5m open balcony, steeper open-underneath 2-flight steel staircase w/ mid-landing & dual handrails, ground shoe rack, east-facing IPC area underneath), Bend dividing fences & Punch black feed tables w/ side-aligned steel-sheet pallets, wire-mesh partitions (`Spare ↔ Foam/Pallet` and `Store ↔ Warehouse`), unobstructed Warehouse forklift aisle, real sloped 3D loading ramp w/ low safety curb & climbing forklift, WebGL recovery, Pan+Orbit, toggleable `เสา`, and right-side slide-over Inspector Drawer.
  - Integrated into `CycleCountTab.jsx` (`2D | 3D Rack` toggle + `handleStartSession`) and `InventoryDashboardTab.jsx` (`3D คลัง` collapsible map + `locationId` filter).
  - Dev-only preview `/store-3d-preview` (`StoreWarehouse3DPreview.jsx`, gated by `import.meta.env.DEV`).
- **Digital Twin 3D (Building B9 — `Toolbox/src/modules/DigitalTwin/`):**
  - Synced door widths (`3.6`), North Door 1 alignment (`-28.5`, `+9.4`, `+35.0`), 18-bay toggleable perimeter columns (`เสา`), full camera Panning (`หมุน | เลื่อน`, right-click/`Shift+drag`), and `<canvas>` 100% CSS sizing fix.
- **Prior Completed:** B9 8-zone 2D CAD rebuild (`2e67403e`).

## Locked / Do Not Modify
- Legacy `page/digitalTwin/digitalTwin.html` (kept untouched).
- Store 2D Cycle Count map & Onhand table remain defaults (3D is toggleable & lazy-loaded).

## Active Blockers
- **FTP Unreachable from Home PC:** Production deploy requires company network.

## Key Files
- `Toolbox/src/modules/Store/components/StoreWarehouse3DCanvas.jsx` — B10 Store/Warehouse 3D engine
- `Toolbox/src/modules/DigitalTwin/components/Factory3DCanvas.jsx` — B9 Factory 3D engine
- `Toolbox/src/modules/DigitalTwin/pages/DigitalTwinPage.jsx` — B9 UI & camera controls
- `.agents/sync_board/2026-12-31.md` — Detailed Thai summary for this session

## Immediate Next Steps
1. **Unified B9 + B10 Campus View:** Mount B9 and B10 side-by-side aligned by the 3 matching doors (`-28.5`, `+9.4`, `+35.0`) and connecting transfer road.
2. **Company PC Deploy:** `git pull origin main` → `npm run build` in `Toolbox/` → Atomic Vite Cutover (`dist/assets/` → verify `200 OK` → `dist/index.html`).
3. **Store 3D Phase 2:** Bind real `Bend/Punch B10` IIoT status, `Forklift` positions, and per-pallet tag breakdown inside the right-side Drawer.
