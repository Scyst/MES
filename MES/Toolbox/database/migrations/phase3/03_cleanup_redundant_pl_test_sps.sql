-- ============================================================================
-- Phase 3 Clean Core: Drop Confirmed Zero-Caller Test & Duplicate P&L SPs
-- Verified via full codebase scan (Toolbox/public + page/) on 2026-12-07:
--   - Active range SP in Toolbox: sp_GetPLReport_Range (config.php SP_GET_PL_REPORT_RANGE)
--   - Legacy/Orphan duplicate with 0 PHP callers: sp_GetPLReportRange, sp_GetDailyPLReport
--   - Unreferenced _TEST procedures: *_TEST
-- ============================================================================

IF OBJECT_ID('dbo.sp_AutoGenerateProductionPlan_TEST', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_AutoGenerateProductionPlan_TEST;
GO

IF OBJECT_ID('dbo.sp_CalculateDailyCost_TEST', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CalculateDailyCost_TEST;
GO

IF OBJECT_ID('dbo.sp_CompareLaborCost_Logic_TEST', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CompareLaborCost_Logic_TEST;
GO

IF OBJECT_ID('dbo.sp_UpdatePlanCarryOver_TEST', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_UpdatePlanCarryOver_TEST;
GO

IF OBJECT_ID('dbo.sp_GetDailyPLReport', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetDailyPLReport;
GO

IF OBJECT_ID('dbo.sp_GetPLReportRange', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_GetPLReportRange;
GO
