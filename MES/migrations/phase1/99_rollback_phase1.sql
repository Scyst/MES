-- ============================================================================
-- Phase 1 Rollback Script: Reverts P1-01 through P1-04
-- Step 1: Restore Phase 0 SPs first by running:
--         migrations/phase0/03_sp_execute_production.sql
--         migrations/phase0/04_sp_reverse_production_transaction.sql
-- Step 2: Execute this script to drop Phase 1 columns and tables.
-- ============================================================================

IF COL_LENGTH('dbo.UTILITY_METERS', 'cost_center_id') IS NOT NULL
    ALTER TABLE dbo.UTILITY_METERS DROP COLUMN cost_center_id;
IF COL_LENGTH('dbo.PE_MACHINES', 'cost_center_id') IS NOT NULL
    ALTER TABLE dbo.PE_MACHINES DROP COLUMN cost_center_id;

IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'movement_code') IS NOT NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS DROP COLUMN movement_code;
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'work_center_code') IS NOT NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS DROP COLUMN work_center_code;
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'cost_center_code') IS NOT NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS DROP COLUMN cost_center_code;

IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'machine_id') IS NOT NULL
    ALTER TABLE dbo.PRODUCTION_JOBS DROP COLUMN machine_id;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'work_center_id') IS NOT NULL
    ALTER TABLE dbo.PRODUCTION_JOBS DROP COLUMN work_center_id;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'sap_order_no') IS NOT NULL
    ALTER TABLE dbo.PRODUCTION_JOBS DROP COLUMN sap_order_no;
GO

IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_route_item_line_model_op' AND parent_object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES'))
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP CONSTRAINT UQ_route_item_line_model_op;
IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_ROUTE_WC' AND parent_object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES'))
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP CONSTRAINT FK_ROUTE_WC;
IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = 'DF_ROUTE_OP_SEQ' AND parent_object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES'))
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP CONSTRAINT DF_ROUTE_OP_SEQ;

IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'operation_seq') IS NOT NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP COLUMN operation_seq;
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'work_center_id') IS NOT NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP COLUMN work_center_id;
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'issue_location_id') IS NOT NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP COLUMN issue_location_id;
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'setup_time_min') IS NOT NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP COLUMN setup_time_min;
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'cycle_time_sec') IS NOT NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP COLUMN cycle_time_sec;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UQ_route_item_line_model' AND object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES'))
    ALTER TABLE dbo.MANUFACTURING_ROUTES ADD CONSTRAINT UQ_route_item_line_model UNIQUE (item_id, line, model);
GO

IF OBJECT_ID('dbo.ACCOUNTING_PERIODS', 'U') IS NOT NULL DROP TABLE dbo.ACCOUNTING_PERIODS;
IF OBJECT_ID('dbo.MOVEMENT_TYPES', 'U') IS NOT NULL DROP TABLE dbo.MOVEMENT_TYPES;
IF OBJECT_ID('dbo.WORK_CENTER_MACHINES', 'U') IS NOT NULL DROP TABLE dbo.WORK_CENTER_MACHINES;
IF OBJECT_ID('dbo.WORK_CENTERS', 'U') IS NOT NULL DROP TABLE dbo.WORK_CENTERS;
IF OBJECT_ID('dbo.COST_CENTERS', 'U') IS NOT NULL DROP TABLE dbo.COST_CENTERS;
GO

PRINT 'Phase 1 rollback completed.';
GO
