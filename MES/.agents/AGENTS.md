# MES Project Rules
> Cap: <= 60 lines | Hard constraints only. Durable gotchas live in `.agents/MEMORY.md`.

## Safety & Archive Discipline
- **Delete Safety:** List exact targets (`Get-ChildItem`/`ls`/`ftp_list_files`) before deleting local/FTP files; never run blind recursive/wildcard deletes.
- **Archive Exclusion:** Never scan or read `.agents/archive/` automatically unless explicitly requested; exclude `.agents/archive/` in all Search/Grep tool calls and subagent prompts.
- **Memory & Handoff:** Read `.agents/MEMORY.md` before designing/editing core modules (update durable gotchas only, `<= 150 lines`). Read `.agents/sync_board/handoff.md` when resuming work (`<= 100 lines`, overwrite on phase change).
- **Tracking Files:** Use `write_file` only for missing/empty tracking files; use `edit_file` to append/check off without destroying history.

## Git & Multi-Agent Workflow
- **Direct on `main`:** Never create/switch branches (`git checkout`/`git switch`) — parallel agents share disk state.
- **Specific Commits:** Run `git status` first; never `git add .`/`-A`. Commit only task files with duration & date: `<msg> <HH:MM> - <HH:MM> <DD/MM/YY>`.
- **Sync Safely:** Always `git pull origin main --rebase` before push; never force-push or use `git reset --hard` / `git clean -fd`.
- **Shared Records:** Log DB DDL in `db_changes.md`, dummy keys in `.env.example`, and completed work/blockers in `.agents/sync_board/<YYYY-MM-DD>.md` (Thai preferred).

## FTP & Deployment (MES)
- **No Deploy Scripts:** Always use `mes-custom-mcp/ftp_upload_file` or `ftp_upload_directory`. Read/update `.agents/ftp_structure.md` for remote path changes.
- **Atomic Vite Cutover:** Upload `Toolbox/dist/assets/` first, verify HTTP `HEAD` returns `200 OK` (`MISSING = 0`) on `https://oem.sncformer.com/iot-toolbox/sandbox-b9/Toolbox/assets/`, and ONLY THEN upload `index.html`. On FTP `421`, upload only missing files in batches (`<= 8`) and re-verify `MISSING = 0`.

## Model Tiering (`invoke_subagent`)
- `flash_lite`: Trivial lookups, single-file checks, formatting, or simple batch transforms.
- `flash`: Log/doc summarization, broad codebase search (`research`), and `browser` subagent tasks (default).
- `pro`: Complex multi-module architecture, subtle race/deadlock debugging, or high-risk security review.
- Keep main session focused on decisions, targeted edits, and final verification; delegate bulk reads to `flash`.

## AI & OWASP Guardrails (LLM01 / LLM06)
- **Untrusted Input (LLM01):** Delimit external/DB/webhook text in `<untrusted_data>...</untrusted_data>`; never concatenate raw LLM output into SQL, shell, `eval()`, or HTML DOM.
- **Least Privilege & HITL (LLM06):** Default AI tools/DB accounts to Read-Only; require explicit human approval before autonomous writes, deletes, ERP updates, outbound messages, or prod deploys.
- **Circuit Breakers:** Bound all loops/cron agents (`max_retries <= 5`, timeouts, rate limits, token/cost caps); filter routine events deterministically before invoking an LLM.
- **Isolation & Audit:** Keep secrets server-side (`.env`), use staging tables for external ERP syncs, and log agent tool calls/outcomes to `SYSTEM_LOGS`.

## MES Stack & Security Invariants
- **Air-Gapped Runtime:** No external CDN or internet dependencies at runtime in production.
- **SQL Server 2016:** Avoid SQL 2017+ syntax (`STRING_AGG`, `TRIM()`, etc.).
- **DB & PHP Contract:** Verify live schema via `mssql` `describe_table` before DB edits; wrap PHP endpoints in `try...catch` with rollback, structured JSON errors (`{"success": bool, "data": mixed, "message": string}`), and `oldData`/`newData` audit logging on core `UPDATE`/`DELETE`.
- **Data Safety & RBAC:** Soft delete only (no hard deletes on production data), `TEST_` prefix for test records/tables, and enforce server-side RBAC.
- **UI & Tone:** Formal Thai/English industrial labels. Fluid `w-full` dashboards/grids; `max-w-md`/`max-w-lg mx-auto` forms/settings; touch targets `>= 44x44px` (`375px+`).
- **Team Planner:** Log full lifecycle blocks (1.5–3h with subtasks); chain sequential same-module tasks (`StartTime = prev.EndTime`, skip 12:00–13:00 lunch).
