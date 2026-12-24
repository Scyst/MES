# Original User Request

## 2026-08-17T06:32:07Z

# Teamwork Project Prompt — Draft

> Status: Launched.
> Goal: Craft prompt → get user approval → delegate to teamwork_preview
> Requested team: [none — teamwork routes from the description]

Perform a comprehensive code review and bug hunt within the `mes-team-planner` directory, prioritizing logic errors and business rule violations. Identify, analyze, and document any issues in detail without modifying the source code.

Working directory: e:\MES\MES\MES\mes-team-planner
Integrity mode: benchmark

## Requirements

### R1. Logic and Business Rule Focus
Conduct a deep analysis of the codebase to identify logic errors, incorrect assumptions, and violations of business rules. You may use any approach (static analysis, dynamic testing, etc.) to discover these issues.

### R2. Detailed Documentation
Document all findings in a Markdown file (`bug_report.md`). Do not fix the bugs or modify any source code files. Each reported issue must include the file path, line numbers, a clear explanation of the defect, and a severity assessment.

## Acceptance Criteria

### Delivery and Format
- [ ] A file named `bug_report.md` is created in the working directory.
- [ ] Every reported issue in `bug_report.md` includes the exact file path and relevant line numbers.
- [ ] Every reported issue includes a clear, plausible explanation of the logic error or business rule violation.

### Code Integrity
- [ ] No source code files in the `mes-team-planner` directory have been modified.

## 2026-08-18T01:13:39Z

This is a single self-contained fix; keep it small and focused.

Fix the System Monitor backend status logic by converting `backup_server.cjs` into a long-running daemon and updating the status polling mechanism.

Working directory: `E:\MES\MES\MES`

## Requirements

### R1. Convert Backup Script to Daemon
Update `SystemMonitorBackend/backup_server.cjs` to run continuously using a scheduling approach (e.g., `node-cron` or `setInterval`), so that the process doesn't exit immediately after one run. The backup should run once a day automatically.

### R2. Maintain UI Status Compatibility
Ensure the Tauri UI's backend status checker (`check_backend_status` in `lib.rs`) correctly detects the `backup_server.cjs` process as active as long as the daemon is running.

## Acceptance Criteria

### Daemon Longevity
- [ ] The `backup_server.cjs` script does not terminate after completing a backup cycle.
- [ ] The backup script successfully triggers the FTP backup logic at a designated time.

