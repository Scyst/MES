---
name: mes-qa-testing
description: Unified MES Frontend (E2E UI) & Backend (API, SQL Database, Security) QA testing standard. Enforces Production safety (TEST_ prefix, No Hard Deletes / Soft Delete only), Black-Box UI checks, direct http_request / execute_sql_query verification, and strict Expected vs Actual assertions.
---

# MES QA Testing (Frontend E2E + Backend API & SQL)

Use this skill whenever performing end-to-end UI testing, API contract checks, security boundary tests, or SQL Server data integrity verification on MES / ToolBoxOS.

## Non-Negotiable Production Safety Rules (CRITICAL)

1. **Test Mode Verification:** Before running mutating tests (`POST`, `PUT`, form submit), verify whether the target is Sandbox/Dev (`IS_DEVELOPMENT` flag routing to `_TEST` tables, or DEV banner).
2. **Identifiable Dummy Data:** ALL test records created via UI or API MUST use clear prefixes (`TEST_`, `AUTO_AGENT_`) so business users and application logic never confuse them with real production data. (Read-only `GET` / dashboard views require no special prefix.)
3. **No Hard Deletes (CRITICAL):** NEVER run SQL `DELETE` or destructive UI/API hard-delete actions to clean up test data on Production. Use **Soft Deletes** (`UPDATE ... SET is_active = 0 WHERE ... LIKE 'TEST_%'`) or leave `TEST_` records for application filtering.
4. **Explicit Expected vs Actual Assertions (CRITICAL):** Never report vague results like "Confirmed" or "Verified". Every check MUST state exact conditions:
   - UI example: `Expected: Button X visible / URL = Y | Actual: Button X visible / URL = Y`
   - API/DB example: `Expected: HTTP 200 & Record Count = 1 | Actual: HTTP 200 & Record Count = 1`

## Mode A: Frontend E2E & UX Inspection (Black-Box UI)

- **Black-Box Discipline:** Verify behavior from the UI perspective rather than assuming implementation works from source code alone.
- **Browser Tools & Visual Evidence:** Use the `browser` subagent (or Puppeteer MCP) to navigate, click, type, test double-submit prevention (rapid clicks), blank required fields, and invalid formats. Capture screenshots to verify alignment, responsiveness, loading states, and feedback banners.

**Frontend Workflow:**
1. Confirm environment (avoid accidental mutating clicks on Production).
2. Navigate to target URL and perform end-user flow (login, filter, submit).
3. Test edge cases (double-click submit, invalid input, empty states).
4. Record screenshots and Explicit Assertions for every step.

## Mode B: Backend API, Security & SQL Integrity

- **Direct API & DB Verification:** Use `mes-custom-mcp/http_request` to test API endpoints directly with missing fields, wrong data types, invalid CSRF/auth, and numeric boundary values (`0`, negative, max).
- **SQL & Audit Trail Verification:** Use `mssql/execute_sql_query` to verify records mutated accurately and Audit Logs (`SYSTEM_LOGS` / `writeLog()`) were recorded.
- **API Contract Check:** Confirm responses adhere to `{"success": bool, "data": mixed, "message": string}` with clean error handling (no raw SQL/stack traces).

**Backend Workflow:**
1. Confirm environment (Sandbox vs Production) before any mutating API call.
2. Execute happy-path and edge-case `http_request` payloads.
3. Query SQL Server via `execute_sql_query` to confirm state and audit logs.
4. Report contract violations, validation gaps, or SQL errors in `Expected vs Actual` format.
