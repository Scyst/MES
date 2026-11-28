-- ============================================================================
-- Phase 2 Rollback Script (99_rollback_phase2.sql)
-- 1. Drop Phase 2 SP (sp_ReprocessCogiItem)
-- 2. Run 00_backup_sps_before_phase2.sql afterwards to restore Phase 1 SPs
-- 3. Drop Phase 2 indexes & new tables (preserving historical data on STOCK_TRANSACTIONS)
-- ============================================================================
SET XACT_ABORT ON;

IF OBJECT_ID('dbo.sp_ReprocessCogiItem', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReprocessCogiItem;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_STOCK_TXN_SAP_ORDER' AND object_id = OBJECT_ID('dbo.STOCK_TRANSACTIONS'))
    DROP INDEX IX_STOCK_TXN_SAP_ORDER ON dbo.STOCK_TRANSACTIONS;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_STOCK_TXN_PARENT_TX' AND object_id = OBJECT_ID('dbo.STOCK_TRANSACTIONS'))
    DROP INDEX IX_STOCK_TXN_PARENT_TX ON dbo.STOCK_TRANSACTIONS;
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_PROD_JOBS_SAP_ORDER_OP' AND object_id = OBJECT_ID('dbo.PRODUCTION_JOBS'))
    DROP INDEX UX_PROD_JOBS_SAP_ORDER_OP ON dbo.PRODUCTION_JOBS;

-- Drop Phase 2 tables only if rolling back completely
IF OBJECT_ID('dbo.MES_BACKFLUSH_ERROR_QUEUE', 'U') IS NOT NULL DROP TABLE dbo.MES_BACKFLUSH_ERROR_QUEUE;
IF OBJECT_ID('dbo.PRODUCTION_GENEALOGY', 'U') IS NOT NULL DROP TABLE dbo.PRODUCTION_GENEALOGY;
IF OBJECT_ID('dbo.MACHINE_REQUIRED_SKILLS', 'U') IS NOT NULL DROP TABLE dbo.MACHINE_REQUIRED_SKILLS;
IF OBJECT_ID('dbo.PRODUCTION_FPI_LOGS', 'U') IS NOT NULL DROP TABLE dbo.PRODUCTION_FPI_LOGS;
IF OBJECT_ID('dbo.MES_SYSTEM_CONFIG', 'U') IS NOT NULL DROP TABLE dbo.MES_SYSTEM_CONFIG;

-- Note: Nullable columns on STOCK_TRANSACTIONS & PRODUCTION_JOBS are backward-compatible.
-- After running this script, execute migrations/phase2/00_backup_sps_before_phase2.sql
-- to restore sp_ExecuteProduction and sp_ReverseProductionTransaction to Phase 1.
PRINT 'Phase 2 rollback completed. Now run 00_backup_sps_before_phase2.sql to restore Phase 1 SPs.';
GO
