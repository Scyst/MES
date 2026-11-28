# Phase 1 SQL Migrations (`IIOT_TOOLBOX`)

> **Status:** Prepared & Ready for Approval (NOT yet executed on Production DB).

## Execution Order
1. `01_schema_migration_phase1.sql` — Creates `COST_CENTERS`, `WORK_CENTERS`, `WORK_CENTER_MACHINES`, `MOVEMENT_TYPES`, `ACCOUNTING_PERIODS`, and extends `MANUFACTURING_ROUTES`, `PRODUCTION_JOBS`, `STOCK_TRANSACTIONS` (metadata-only `NULL`), `PE_MACHINES`, `UTILITY_METERS`.
2. `02_seed_phase1_master_data.sql` — Seeds Plant 1820 Cost Centers, pulls all 58 SAP Work Centers from `SAP_STG_OPERATION_SLIP`, seeds SAP Movement Types (`101..702`), and seeds FY2026 Accounting Periods (`OPEN`).
3. `03_sp_phase1_guardrails.sql` — Upgrades `sp_ExecuteProduction` and `sp_ReverseProductionTransaction` with Accounting Period Lock (`HARD_CLOSE`), Machine LOTO/Breakdown guard (when `@machine_id IS NOT NULL`), and automatic `movement_code` / `work_center_code` / `cost_center_code` stamping.

## Post-Migration Verification Query
```sql
SELECT
  (SELECT COUNT(*) FROM dbo.COST_CENTERS) AS cost_centers_cnt,
  (SELECT COUNT(*) FROM dbo.WORK_CENTERS) AS work_centers_cnt,
  (SELECT COUNT(*) FROM dbo.MOVEMENT_TYPES) AS movement_types_cnt,
  (SELECT COUNT(*) FROM dbo.ACCOUNTING_PERIODS WHERE fiscal_year = 2026) AS periods_2026_cnt,
  COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'cost_center_code') AS txn_cc_len;
```

## Emergency Rollback
1. Run `migrations/phase0/03_sp_execute_production.sql` and `04_sp_reverse_production_transaction.sql` to restore Phase 0 SPs.
2. Run `migrations/phase1/99_rollback_phase1.sql`.
