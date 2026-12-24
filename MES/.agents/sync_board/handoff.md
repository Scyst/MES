# Active Session Handoff
> Cap: <= 100 lines | Overwrite on phase change | Archive expired history to `.agents/archive/`.

## Current Objective
- Phase 1 (Memory & Archive Hygiene) and Phase 2 (`always_on` Rules Slimming + Handoff Reset) completed. Next: user applies slimmed `user_global`, disables unused MCP servers, and scopes Phase 3 (Read-Only Automated Triage).

## Completed & Verified
- Phase 1 committed (`15faea3c`): archived 94 files via `git mv`, split `db_changes.md` (59 KB -> 12 KB), created `.agents/MEMORY.md` (53 lines)
- Phase 2 completed & committed: archived `handoff_2026_11_17.md` (18.7 KB), slimmed all 3 `AGENTS.md` files (9.12 KB -> ~4.3 KB), merged `owasp-ai-security.md` (`git rm`, 0 broken refs), added `Model Tiering` + `MES Stack & Security Invariants` (incl. `DB & PHP Contract`)

## Locked / Do Not Modify
- Unrelated dirty working tree items: `.agents/skills/`, `.agents/skills_archive/`, `downtime-form.html`, `reports/` (defer `.agents/skills_archive/` move until `.agents/skills/` is cleaned up)

## Active Blockers
- None

## Key Files
- `.agents/AGENTS.md` — Consolidated MES project rules (<= 60 lines)
- `.agents/MEMORY.md` — Durable gotchas & invariants (<= 150 lines)
- `.agents/sync_board/2026-12-24.md` — Today's sync log

## Immediate Next Steps
1. User updates `user_global` with cross-project slim version (~1.5 KB)
2. Disable unused MCP servers (`gemini-api-docs`, `filesystem`, `memory`)
3. Scope Phase 3: 1 low-risk Read-Only Automated Triage job (e.g. error log / slow query digest)
