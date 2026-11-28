-- ============================================================================
-- Phase 1 Backup: Phase 0 Stored Procedure Definitions (Pre-Phase 1 Snapshot)
-- Target DB: IIOT_TOOLBOX (SQL Server 2016)
-- Purpose: Restore Phase 0 SP logic cleanly if Phase 1 needs rollback.
-- Note: Exact Phase 0 definitions are preserved in migrations/phase0/03 & 04.
--       Run migrations/phase0/03_sp_execute_production.sql and
--       migrations/phase0/04_sp_reverse_production_transaction.sql to restore.
-- ============================================================================
PRINT 'To restore Pre-Phase 1 SPs, execute:';
PRINT '  1) migrations/phase0/03_sp_execute_production.sql';
PRINT '  2) migrations/phase0/04_sp_reverse_production_transaction.sql';
GO
