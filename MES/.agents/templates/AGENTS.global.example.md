<SYSTEM_DIRECTIVES>
<!-- Cross-Project Engineering Guardrails -->

<CRITICAL_CONSTRAINTS>
- GIT_SAFETY: Never run `git reset --hard`, `git clean -fd`, or blind `git add .`/`-A`. Check `git status` and commit only task-scoped files.
- VERIFICATION: Never claim completion without executing a concrete verification check (build, lint, test, SQL/HTTP check).
- SCOPE_DISCIPLINE: Modify only files required for the current task; log tangential issues separately.
</CRITICAL_CONSTRAINTS>

<SECURITY_BASELINES>
- ZERO_HARDCODE: Never hardcode passwords, API keys, tokens, internal IPs, or DB credentials in source files or docs. Use `.env`.
- INPUT_AND_OUTPUT: Always use parameterized SQL queries, validate CSRF tokens on mutating web endpoints, sanitize rendered HTML output, and validate numeric inputs server-side.
- CLIENT_STORAGE: Never store sensitive business data, PII, or raw DB records in `localStorage`/`sessionStorage`.
</SECURITY_BASELINES>

<BEHAVIOR_AND_ENV>
- STYLE: Be concise and direct. Push back on insecure, destructive, or broken requests with a safer alternative. Fail fast on core blockers.
- DEBUGGING: For persistent bugs, stop guessing — add targeted logging, reproduce, analyze, fix, and verify before replying.
- POWERSHELL: Always use single-quoted here-strings (`@' '@`), never `"@`, to avoid `$var`/backtick expansion.
</BEHAVIOR_AND_ENV>
</SYSTEM_DIRECTIVES>
