# MES Project Memory (Durable Engineering Knowledge)
> Last Pruned: 2026-12-24 | Cap: <= 150 lines | Do not duplicate `AGENTS.md` rules or ephemeral `handoff.md` state.

## 1. SQL Server 2016 & Database Invariants
- **`dbo.ITEMS` Costing & UOM:** `Cost_Total` is a computed column (`Cost_RM + Cost_PKG + ...`). Store raw/consumable prices (`RM`, `PKG`, `CON`, `TOOL`) in `Cost_*` (not `StandardPrice`, which is for `FG`/`SEMI` sales prices); never leave `Cost_RM` populated on `PKG` items (causes double counting). Always query `unit`, `pack_unit`, and `conversion_rate` (`DECIMAL(18,4) DEFAULT 1`) — never hardcode `'PCS'` or fall back to `i.sku` as unit.
- **Cost Fallback Order:** `productionApi.php` uses `COALESCE(NULLIF(Cost_Total,0), NULLIF(StandardPrice,0), 0)` for `FG`/`SEMI`/`WIP`; `storeApi.php` prioritizes `StandardPrice` first for raw materials.
- **SQL 2,100-Param Limit & Bulk Import:** Chunk bulk queries to `<= 500` items (`itemMasterManage.php`). `sp_ImportMasterAndCosting_Batch` `OPENJSON` expects lowercase `'ctn'` (not `'CTN'`). Unwrap `$input['items']`, strip commas before numeric casts, and throw if 0 valid `sap_no` (prevents silent `Merged 0 records`).
- **Deadlock Prevention (`SQLSTATE[40001]`):** Never fire parallel `Promise.all` writes against the same sheet/header (`PaintChem`). Batch into one transaction with `WITH (UPDLOCK, HOLDLOCK)` + retry loop (max 3 retries, `80ms`/`160ms` backoff).
- **Query Performance & Collation:** Avoid `OUTER APPLY` on `MANPOWER_DAILY_LOGS` (no leading `emp_id` index; caused `>16.8s` timeouts). Use 3-query covering-index aggregation + PHP prefix sums (`~1.5s`). Joining `USERS` with `MANPOWER_*` requires `COLLATE Thai_CI_AS`.
- **Manpower Schema Quirks:** `MANPOWER_SHIFTS` has no OT column — compute via `DATEDIFF`. Actual `TEAM 1` headcount requires `COALESCE(lt.actual_hc_group, TS.hc_group, 'UNASSIGNED') = 'TEAM 1'` and DB `status = 'LATE'` (do not infer lateness from `>08:00`).
- **COGI `shortage_qty` Metric Trap:** `MES_BACKFLUSH_ERROR_QUEUE.shortage_qty` stores `required_qty - available_qty_at_fail` (cumulative deficit); never `SUM(shortage_qty)` across jobs — aggregate `SUM(required_qty)` + `MIN(available_qty_at_fail)` instead.

## 2. Domain & Business Logic Rules
- **Workday & Payroll Cutoffs:** Factory production day is `08:00–07:59` next day (`CAST(DATEADD(HOUR, -8, ts) AS DATE)`), not midnight (`PaintChem`, `get_oven_telemetry.php`). OT payroll cycle is `18th–17th`.
- **Attendance YTD vs. Profile OT Isolation:**
  - `dailyOperationsApi.php` / `employeeGradingApi.php`: Exclude Holiday/Offday OT from normal working-day denominator (`holiday_work_days` tracked separately) and clamp `effective_start_date = MAX(start_date, first_log_date)` to avoid fake absences on new hires / pre-system transfers.
  - `api_profile.php` (`fetchProfileOtSummary`): Self-view only — uses `16h` daily cap, splits day-shift hours past `00:00` (`>6.5h` OT) into `ot_2_0_hours`, and omits default `8h` when holiday `scan_out` is null. **Never propagate self-view OT rules into `dailyOperationsApi.php` or cost tables.**
  - Profile salary/OT estimator must stay strictly client-side in React state (0 POST, 0 `localStorage`).
- **Store `confirm_issue` & Cycle Count:**
  - When `RM_SERIAL_TAGS` lacks tags/qty, `api_store.php` & `storeApi.php` must fall back to `INVENTORY_ONHAND` (`STORE` type, creating default `1008` row if absent) so `sp_Store_ConfirmIssueBatch` logs `ISSUE_STORE` and deducts stock.
  - Cycle count supports `filter_material_type` / `filter_sub_type`; `cc_scan_tag` flags `out_of_scope` tags, and backing out at 0 items must invoke `cc_cancel_empty_session` to avoid orphan `PENDING` sessions.
- **IQS Dual-Engine & Spec Data:**
  - `ASSEMBLY` (+ `PAINT` mode 1) = Defect Tally (`IQS_TALLY_*`, 11 slots); `SPOT`/`BENDING`/`PRESS` (+ `PAINT` mode 2) = In-Process Spec (`IQS_PROC_*`, modes `HOURLY_13`, `LOT_11`, `PAINT_12` with `★ CTQ` line-stop alerts).
  - Legacy/imported spec rows may use `input_type = 'OK_NG'` instead of `'PASS_FAIL'` — support both.
- **PaintChem Canonical Specs:** `F.Al` = `10.0–14.0 pt`, `TA` = `23.0–27.0 pt`, `FA` = `0.3–0.5 pt` (synced across `paintChemConfig.js`, analytics, `save_slot.php`, `get_analytics.php`, `export_pdf.php`).

## 3. Frontend, Legacy Android Tablets & Build Traps
- **Legacy Android Chrome/WebView (`<93` / `<111`) Compatibility:**
  - Tailwind v4 `@layer`, `oklch()`, `linear-gradient(... in oklab)`, and standalone `translate:` CSS break old factory tablets.
  - Keep `build.cssTarget: 'chrome87'` (`vite.config.js`), `postcss-cascade-layers` + `postcss-oklab-function ({ preserve: false })` + `postcss-legacy-compat.js` (`postcss.config.js`), and `browserCompat.js` imported **first** in `main.jsx`. Closed off-canvas drawers (e.g. `GlobalAiAssistant`) should include `hidden pointer-events-none` and a solid `bg-[#0f2027]` fallback before gradient utilities.
  - Never render PDFs in `<iframe>` on Android tablets (renders blank) — use `PdfCanvasViewer.jsx` with dynamic `import('pdfjs-dist')`.
- **`.htaccess` & Chunk Recovery:** `Toolbox/public/.htaccess` must exclude `/assets/` and static extensions from SPA `index.html` fallback (prevents `text/html` MIME crashes on missing chunks). `chunkRecovery.js` hooks `vite:preloadError` + `ErrorBoundary` with a 15s `sessionStorage` cooldown.
- **CSS Transform & Portal Traps:**
  - Container animations ending in `transform: translateY(0)` with `animation-fill-mode: both` trap `position: fixed` modals. Keep `.mes-panel-in` / `.mes-row-in` ending at `transform: none` with `backwards`, and wrap top-level modals in `createPortal(..., document.body)`.
  - `@media print` hiding `#root` produces blank PDFs — portal print roots (e.g. `#iqsProcessPrintRoot`) directly to `document.body`.
- **UI & Component Pitfalls:**
  - `useConfirm()` returns a function directly (`const confirm = useConfirm()`), NOT `{ confirm }`.
  - For `html-to-image` (`toJpeg`) capture, set `isAnimationActive={false}` on Recharts `PieChart` and capture the inner content wrapper inside scroll containers.
  - iOS date inputs overflow flex/grid cells without `min-w-0 max-w-full overflow-hidden`; use `toLocaleDateString('en-CA')` for local `YYYY-MM-DD`, and skip `get_sheet.php` fetches when date input is incomplete (`!/^\d{4}-\d{2}-\d{2}$/`).
  - Fixed screen toolbars in `export_pdf.php` require `@media screen { body { padding-top: 58px; } }`.
- **Charts, CSS 3D & Keynote Decks:**
  - Standardize chart/KPI colors via `Toolbox/src/shared/utils/chartTheme.js`; reserve red for alarms/limits.
  - In `Css3DStage.jsx`, never add `transition-transform` to `sceneRef`; `Css3DFloorGrid` requires `!absolute inset-0` and `Css3DBox` requires `top-0 left-0`.
  - In `np-talk-slides`, namespace custom classes (e.g. `bp-*`) to avoid `talk.css` collisions, and force `opacity: 1` when capturing slides via Puppeteer.

## 4. Infrastructure, AI / LocalLLM & Key Conventions
- **System Topology Invariant:** Central Web + SQL Server (IT) pulls from SAP **Read-Only** (never write back). B9 local PoC PC (`8 GB VRAM`, `qwen3.5:4b` + `bge-m3:567m`, RAG-only) connects only to Central Server, never directly to SAP.
- **Ollama Reverse Proxy & Telemetry:** `OLLAMA_BASE_URL` routes through Local LLM Monitor proxy `http://<LOCAL_LLM_PROXY>:11435` (not `11434`). `morningBriefAi.php` tags multi-round tool calls with `X-Trace-Id`, `X-Trace-Round`, `X-Client-App: ToolboxOS-Copilot`.
- **Small 4B LLM Guardrails:** Queries falling into `general_chat` (`tools: []`) cause hallucinated assertions, and `4B` models flip over/under-target phrasing. Keep broad intent regexes + server-precomputed strings (`revenue_headline_th`, `is_partial_day`, `pe_summary_th`). `get_system_audit_logs` strips passwords/PII.
- **Manpower Legacy Cutover:** Node-RED scan sync targets `Toolbox/api/manpower/syncScansApi.php` via `X-CRON-SECRET` (`CRON_SYNC_SECRET` in `.env`, `hash_equals()`). 5 legacy Manpower pages auto-redirect in 3s (`?legacy=1` / `?embedded=1`).
- **Key Module Paths Added/Updated:**
  - IQS: `Toolbox/src/modules/IQS/`, `Toolbox/public/api/iqs/{iqsTallyApi,iqsProcessApi}.php`, `/MES/MES/uploads/iqs_drawings`
  - AI Knowledge Center & Line Balancing: `Toolbox/src/modules/AiKnowledgeCenter/`, `Toolbox/public/api/ai/{knowledgeCenterApi,lineBalancingApi}.php`, `Toolbox/database/migrations/ai/02_ai_knowledge_docs.sql`
  - System Blueprint & 3D Primitives: `Toolbox/src/modules/SystemBlueprint/`, `Toolbox/src/shared/components/Css3DStage.jsx`, `Toolbox/src/shared/components/css3d/`
