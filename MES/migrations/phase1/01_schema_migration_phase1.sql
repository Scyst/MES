-- ============================================================================
-- Phase 1 Migration (P1-01 & P1-03):
--   Cost Centers, 58 SAP Work Centers, Machine Mapping, Movement Types,
--   Accounting Period Lock, and Metadata-Only STOCK_TRANSACTIONS Columns.
-- Target DB: IIOT_TOOLBOX (SQL Server 2016 Compatible & Idempotent)
-- IMPORTANT: All columns added to STOCK_TRANSACTIONS are NULLABLE for instant
--            O(1) metadata-only DDL execution on 600K+ rows (zero lock timeout).
-- ============================================================================

-- 1. dbo.COST_CENTERS (SAP CO Cost Centers)
IF OBJECT_ID('dbo.COST_CENTERS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.COST_CENTERS (
        cost_center_id      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_COST_CENTERS PRIMARY KEY,
        cost_center_code    VARCHAR(30) NOT NULL CONSTRAINT UQ_COST_CENTERS_CODE UNIQUE,
        cost_center_name    NVARCHAR(150) NOT NULL,
        plant_code          VARCHAR(10) NOT NULL CONSTRAINT DF_COST_CENTERS_PLANT DEFAULT ('1820'),
        department          NVARCHAR(100) NULL,
        std_labor_rate_hr   DECIMAL(12,4) NOT NULL CONSTRAINT DF_CC_LABOR DEFAULT (0),
        std_machine_rate_hr DECIMAL(12,4) NOT NULL CONSTRAINT DF_CC_MACH DEFAULT (0),
        std_oh_rate_hr      DECIMAL(12,4) NOT NULL CONSTRAINT DF_CC_OH DEFAULT (0),
        responsible_user_id INT NULL,
        is_active           BIT NOT NULL CONSTRAINT DF_COST_CENTERS_ACTIVE DEFAULT (1),
        created_at          DATETIME NOT NULL CONSTRAINT DF_COST_CENTERS_CREATED DEFAULT (GETDATE()),
        updated_at          DATETIME NOT NULL CONSTRAINT DF_COST_CENTERS_UPDATED DEFAULT (GETDATE())
    );
END;
GO

-- 2. dbo.WORK_CENTERS (Aligned to 58 SAP_STG_OPERATION_SLIP WorkCenters)
IF OBJECT_ID('dbo.WORK_CENTERS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.WORK_CENTERS (
        work_center_id      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_WORK_CENTERS PRIMARY KEY,
        work_center_code    VARCHAR(30) NOT NULL CONSTRAINT UQ_WORK_CENTERS_CODE UNIQUE,
        work_center_name    NVARCHAR(150) NOT NULL,
        plant_code          VARCHAR(10) NOT NULL CONSTRAINT DF_WORK_CENTERS_PLANT DEFAULT ('1820'),
        cost_center_id      INT NULL CONSTRAINT FK_WORK_CENTERS_CC FOREIGN KEY REFERENCES dbo.COST_CENTERS(cost_center_id),
        default_location_id INT NULL CONSTRAINT FK_WORK_CENTERS_LOC FOREIGN KEY REFERENCES dbo.LOCATIONS(location_id),
        capacity_hrs_day    DECIMAL(6,2) NOT NULL CONSTRAINT DF_WORK_CENTERS_CAP DEFAULT (16.00),
        is_active           BIT NOT NULL CONSTRAINT DF_WORK_CENTERS_ACTIVE DEFAULT (1),
        created_at          DATETIME NOT NULL CONSTRAINT DF_WORK_CENTERS_CREATED DEFAULT (GETDATE()),
        updated_at          DATETIME NOT NULL CONSTRAINT DF_WORK_CENTERS_UPDATED DEFAULT (GETDATE())
    );
END;
GO

-- 3. dbo.WORK_CENTER_MACHINES (1:1 or 1:N mapping between Work Centers & PE_MACHINES)
IF OBJECT_ID('dbo.WORK_CENTER_MACHINES', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.WORK_CENTER_MACHINES (
        wc_machine_id       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_WORK_CENTER_MACHINES PRIMARY KEY,
        work_center_id      INT NOT NULL CONSTRAINT FK_WCM_WC FOREIGN KEY REFERENCES dbo.WORK_CENTERS(work_center_id),
        machine_id          INT NOT NULL CONSTRAINT FK_WCM_MACHINE FOREIGN KEY REFERENCES dbo.PE_MACHINES(machine_id),
        is_primary          BIT NOT NULL CONSTRAINT DF_WCM_PRIMARY DEFAULT (1),
        created_at          DATETIME NOT NULL CONSTRAINT DF_WCM_CREATED DEFAULT (GETDATE()),
        CONSTRAINT UQ_WC_MACHINE UNIQUE (work_center_id, machine_id)
    );
END;
GO

-- 4. dbo.MOVEMENT_TYPES (Standardized SAP Movement Types)
IF OBJECT_ID('dbo.MOVEMENT_TYPES', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.MOVEMENT_TYPES (
        movement_code       VARCHAR(10) NOT NULL CONSTRAINT PK_MOVEMENT_TYPES PRIMARY KEY,
        movement_name       NVARCHAR(120) NOT NULL,
        legacy_txn_type     VARCHAR(50) NULL,
        stock_direction     SMALLINT NOT NULL, -- +1 = IN, -1 = OUT, 0 = TRANSFER
        reversal_code       VARCHAR(10) NULL,
        is_active           BIT NOT NULL CONSTRAINT DF_MOVEMENT_TYPES_ACTIVE DEFAULT (1)
    );
END;
GO

-- 5. dbo.ACCOUNTING_PERIODS (Period Closing Lock: OPEN | SOFT_CLOSE | HARD_CLOSE)
IF OBJECT_ID('dbo.ACCOUNTING_PERIODS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ACCOUNTING_PERIODS (
        period_id           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ACCOUNTING_PERIODS PRIMARY KEY,
        fiscal_year         INT NOT NULL,
        fiscal_month        INT NOT NULL CONSTRAINT CK_AP_MONTH CHECK (fiscal_month BETWEEN 1 AND 12),
        period_start_date   DATE NOT NULL,
        period_end_date     DATE NOT NULL,
        status              VARCHAR(20) NOT NULL CONSTRAINT DF_AP_STATUS DEFAULT ('OPEN')
                            CONSTRAINT CK_AP_STATUS CHECK (status IN ('OPEN', 'SOFT_CLOSE', 'HARD_CLOSE')),
        closed_by_user_id   INT NULL,
        closed_at           DATETIME NULL,
        notes               NVARCHAR(300) NULL,
        CONSTRAINT UQ_ACCOUNTING_PERIOD UNIQUE (fiscal_year, fiscal_month)
    );
END;
GO

-- 6. Extend dbo.MANUFACTURING_ROUTES for Multi-Step Routing & Work Center binding
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'operation_seq') IS NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES ADD operation_seq INT NOT NULL CONSTRAINT DF_ROUTE_OP_SEQ DEFAULT (10);
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'work_center_id') IS NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES ADD work_center_id INT NULL CONSTRAINT FK_ROUTE_WC FOREIGN KEY REFERENCES dbo.WORK_CENTERS(work_center_id);
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'issue_location_id') IS NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES ADD issue_location_id INT NULL;
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'setup_time_min') IS NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES ADD setup_time_min DECIMAL(10,2) NULL;
IF COL_LENGTH('dbo.MANUFACTURING_ROUTES', 'cycle_time_sec') IS NULL
    ALTER TABLE dbo.MANUFACTURING_ROUTES ADD cycle_time_sec DECIMAL(10,2) NULL;
GO

IF EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE name = 'UQ_route_item_line_model' AND parent_object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES')
)
    ALTER TABLE dbo.MANUFACTURING_ROUTES DROP CONSTRAINT UQ_route_item_line_model;
ELSE IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_route_item_line_model' AND object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES')
)
    DROP INDEX UQ_route_item_line_model ON dbo.MANUFACTURING_ROUTES;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UQ_route_item_line_model_op' AND object_id = OBJECT_ID('dbo.MANUFACTURING_ROUTES')
)
    ALTER TABLE dbo.MANUFACTURING_ROUTES
    ADD CONSTRAINT UQ_route_item_line_model_op UNIQUE (item_id, line, model, operation_seq);
GO

-- 7. Extend dbo.PRODUCTION_JOBS for Machine, Work Center, and SAP Order linkage
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'machine_id') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD machine_id INT NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'work_center_id') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD work_center_id INT NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'sap_order_no') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD sap_order_no VARCHAR(50) NULL;
GO

-- 8. Extend dbo.STOCK_TRANSACTIONS (ALL NULLABLE = instant O(1) metadata-only DDL!)
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'movement_code') IS NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS ADD movement_code VARCHAR(10) NULL;
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'work_center_code') IS NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS ADD work_center_code VARCHAR(30) NULL;
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'cost_center_code') IS NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS ADD cost_center_code VARCHAR(30) NULL;
GO

-- 9. Extend dbo.PE_MACHINES & dbo.UTILITY_METERS with Cost Center linkage
IF COL_LENGTH('dbo.PE_MACHINES', 'cost_center_id') IS NULL
    ALTER TABLE dbo.PE_MACHINES ADD cost_center_id INT NULL;
IF COL_LENGTH('dbo.UTILITY_METERS', 'cost_center_id') IS NULL
    ALTER TABLE dbo.UTILITY_METERS ADD cost_center_id INT NULL;
GO

PRINT 'Phase 1 P1-01 & P1-03 schema migration completed successfully.';
GO
