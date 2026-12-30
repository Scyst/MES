# Active Session Handoff
> Cap: <= 100 lines | Overwrite on phase change | Archive expired history to `.agents/archive/`.

## Current Objective
- **B9 Digital Twin 3D Phase 1 (`#/digital-twin`)** is implemented, aligned to the real `1920×660` PE 2D CAD floor plan (`peDashboard.php`), verified with `vite build` (`BUILD_EXIT=0`), and ready to commit/push on `main`. Production FTP deploy awaits company network access.

## Completed & Verified
- **B9 Digital Twin 3D (`Toolbox/src/modules/DigitalTwin/`):**
  - Engine: Three.js Orthographic (`three@^0.188.0`, lazy `vendor-three` chunk, 100% offline/air-gapped)
  - Separate menu/card (`Digital Twin 3D (Beta)`) alongside legacy `digitalTwin.html`
  - Toggleable **Clay Diorama ↔ Blueprint Cutaway**, Camera Fly-To, X-Ray layers (`All`/`Alerts`/`PaintChem`/`Forklift`/`Manpower`), Roof Cutaway, TV Auto-Orbit, 2D Fallback, Zone Inspector Drawer
  - Added automatic `webglcontextlost` / `webglcontextrestored` recovery + `document.hidden` render pause in `Factory3DCanvas.jsx`
  - Rebuilt 8-zone 3D layout to match real PE 2D CAD: `PAINT` (+3 exterior tanks/VDD), `STORE` (WIP/FG 120/Mold), `ASSEMBLY` (+FG Drop 100), `LASER` (7 large), `PRESS` (top-right, 7+4), `SPOT` (Spot Auto 3 + Main Spot 9+4), `BEND` (12 bays), `PUNCH` (3 large + 1 auto cell), 4 real forklift corridors, and overhead utility trusses (Assembly–Laser & Spot–Bend)
  - Production build verified (`BUILD_EXIT=0`, `module-DigitalTwinPage-CLWgvISp.js` `69.54 kB`, dev-only `/digital-twin-preview` gated by `import.meta.env.DEV`)
- **Prior Completed:** P2 `import_excel` fix & `mes-daily-triage` calibration; Agent Architecture Modernization Phases 1–3 (`15faea3c`, `79920493`, `0e6f1c18`, `a3640331`).

## Locked / Do Not Modify
- Legacy `page/digitalTwin/digitalTwin.html` (kept untouched alongside `Digital Twin 3D (Beta)`).

## Active Blockers
- **FTP Unreachable from Home PC:** `ftp_list_files` failed with `Error: (control socket)` — requires company network.

## Key Files
- `Toolbox/src/modules/DigitalTwin/data/b9ZonesConfig.js` — 8-zone B9 CAD coordinates & aliases
- `Toolbox/src/modules/DigitalTwin/hooks/useDigitalTwinData.js` — Live MES API aggregator + dev mock snapshot
- `Toolbox/src/modules/DigitalTwin/components/Factory3DCanvas.jsx` — Three.js scene, CAD geometry, WebGL recovery
- `Toolbox/src/modules/DigitalTwin/pages/DigitalTwinPage.jsx` — Slim workspace UI & controls
- `.agents/sync_board/2026-12-30.md` — Detailed Thai summary for this session

## Immediate Next Steps
1. **Company PC Deploy:** `git pull origin main`, run `npm run build` in `Toolbox/`, then FTP atomic cutover (`dist/assets/` → verify `200 OK` → `dist/index.html`) per `MES/.agents/AGENTS.md`.
2. **Digital Twin Phase 2 (Optional):** Pull real machine pins (`machineAPI.php`) & saved zone coords (`mapAPI.php?action=load_map`) directly into the 3D scene.
3. **Store / PC Operational Reconciliations (carried over):** `SNC-10033352` (`FINE CLEANER T5008`), `SNC-P000457`, and `PM040183`.
