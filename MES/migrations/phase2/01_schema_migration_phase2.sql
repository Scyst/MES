-- ============================================================================
-- Phase 2 Schema Migration (P2-01):
--   1. STOCK_TRANSACTIONS Metadata-Only NULL columns (sap_order_no, operation_seq, parent_tx_id)
--   2. PRODUCTION_JOBS extensions (SAP Operation Slip + FPI Gate)
--   3. MES_BACKFLUSH_ERROR_QUEUE (SAP COGI Equivalent)
--   4. PRODUCTION_GENEALOGY (IATF 16949 RM-to-FG Lot Traceability)
--   5. MACHINE_REQUIRED_SKILLS (Skill Matrix Interlock)
--   6. PRODUCTION_FPI_LOGS (First-Piece Inspection Gate)
--   7. MES_SYSTEM_CONFIG (Runtime Feature Flags & Thresholds)
-- Safe for SQL Server 2016 Standard (Idempotent, O(1) DDL on 600K+ rows)
-- ============================================================================
SET XACT_ABORT ON;

-- 1. STOCK_TRANSACTIONS (STRICTLY NULL — Metadata-Only Operation)
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'sap_order_no') IS NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS ADD sap_order_no VARCHAR(50) NULL;
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'operation_seq') IS NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS ADD operation_seq INT NULL;
IF COL_LENGTH('dbo.STOCK_TRANSACTIONS', 'parent_tx_id') IS NULL
    ALTER TABLE dbo.STOCK_TRANSACTIONS ADD parent_tx_id BIGINT NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_STOCK_TXN_SAP_ORDER' AND object_id = OBJECT_ID('dbo.STOCK_TRANSACTIONS'))
    CREATE NONCLUSTERED INDEX IX_STOCK_TXN_SAP_ORDER
    ON dbo.STOCK_TRANSACTIONS (sap_order_no, operation_seq)
    WHERE sap_order_no IS NOT NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_STOCK_TXN_PARENT_TX' AND object_id = OBJECT_ID('dbo.STOCK_TRANSACTIONS'))
    CREATE NONCLUSTERED INDEX IX_STOCK_TXN_PARENT_TX
    ON dbo.STOCK_TRANSACTIONS (parent_tx_id)
    WHERE parent_tx_id IS NOT NULL;

PRINT 'P2-01_STOCK_TXN_OK';

-- 2. PRODUCTION_JOBS extensions (SAP Operation Slip + FPI Gate)
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'operation_seq') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD operation_seq INT NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'sap_work_center') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD sap_work_center VARCHAR(30) NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'sap_status') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD sap_status VARCHAR(30) NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'sap_start_date') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD sap_start_date DATETIME NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'sap_finish_date') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD sap_finish_date DATETIME NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'fpi_status') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD fpi_status VARCHAR(20) NULL CONSTRAINT DF_PROD_JOBS_FPI_STATUS DEFAULT 'PENDING';
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'fpi_checked_by') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD fpi_checked_by INT NULL;
IF COL_LENGTH('dbo.PRODUCTION_JOBS', 'fpi_checked_at') IS NULL
    ALTER TABLE dbo.PRODUCTION_JOBS ADD fpi_checked_at DATETIME NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_PROD_JOBS_SAP_ORDER_OP' AND object_id = OBJECT_ID('dbo.PRODUCTION_JOBS'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_PROD_JOBS_SAP_ORDER_OP
    ON dbo.PRODUCTION_JOBS (sap_order_no, operation_seq)
    WHERE sap_order_no IS NOT NULL AND operation_seq IS NOT NULL;

PRINT 'P2-01_PROD_JOBS_OK';

-- 3. MES_BACKFLUSH_ERROR_QUEUE (SAP COGI Equivalent)
IF OBJECT_ID('dbo.MES_BACKFLUSH_ERROR_QUEUE', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.MES_BACKFLUSH_ERROR_QUEUE (
        cogi_id                 BIGINT IDENTITY(1,1) PRIMARY KEY,
        parent_transaction_id   BIGINT NOT NULL,
        job_id                  INT NULL,
        sap_order_no            VARCHAR(50) NULL,
        fg_item_id              INT NOT NULL,
        component_item_id       INT NOT NULL,
        issue_location_id       INT NOT NULL,
        required_qty            DECIMAL(18, 6) NOT NULL,
        available_qty_at_fail   DECIMAL(18, 6) NOT NULL,
        shortage_qty            DECIMAL(18, 6) NOT NULL,
        lot_no                  NVARCHAR(255) NULL,
        machine_id              INT NULL,
        work_center_code        VARCHAR(30) NULL,
        cost_center_code        VARCHAR(30) NULL,
        error_code              VARCHAR(30) NOT NULL CONSTRAINT DF_COGI_ERR_CODE DEFAULT 'INSUFFICIENT_STOCK',
        error_message           NVARCHAR(500) NOT NULL,
        status                  VARCHAR(20) NOT NULL CONSTRAINT DF_COGI_STATUS DEFAULT 'OPEN',
        retry_count             INT NOT NULL CONSTRAINT DF_COGI_RETRY DEFAULT 0,
        resolved_transaction_id BIGINT NULL,
        resolved_by_user_id     INT NULL,
        resolved_at             DATETIME NULL,
        resolution_note         NVARCHAR(500) NULL,
        created_by_user_id      INT NOT NULL,
        created_at              DATETIME NOT NULL CONSTRAINT DF_COGI_CREATED_AT DEFAULT GETDATE()
    );
    CREATE NONCLUSTERED INDEX IX_COGI_STATUS_LOC
        ON dbo.MES_BACKFLUSH_ERROR_QUEUE (status, issue_location_id, created_at DESC);
    CREATE NONCLUSTERED INDEX IX_COGI_PARENT_TXN
        ON dbo.MES_BACKFLUSH_ERROR_QUEUE (parent_transaction_id);
END;

-- 4. PRODUCTION_GENEALOGY (IATF 16949 RM-to-FG Lot Traceability)
IF OBJECT_ID('dbo.PRODUCTION_GENEALOGY', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PRODUCTION_GENEALOGY (
        genealogy_id            BIGINT IDENTITY(1,1) PRIMARY KEY,
        fg_transaction_id       BIGINT NULL,
        job_id                  INT NULL,
        sap_order_no            VARCHAR(50) NULL,
        fg_item_id              INT NOT NULL,
        fg_lot_no               NVARCHAR(100) NOT NULL,
        rm_item_id              INT NOT NULL,
        rm_lot_no               NVARCHAR(100) NULL,
        rm_serial_tag           VARCHAR(50) NULL,
        rm_tag_id               BIGINT NULL,
        consumed_qty            DECIMAL(18, 6) NOT NULL,
        location_id             INT NOT NULL,
        machine_id              INT NULL,
        work_center_code        VARCHAR(30) NULL,
        operator_id             INT NOT NULL,
        staged_at               DATETIME NULL,
        created_at              DATETIME NOT NULL CONSTRAINT DF_GEN_CREATED_AT DEFAULT GETDATE()
    );
    CREATE NONCLUSTERED INDEX IX_GEN_FG_LOT
        ON dbo.PRODUCTION_GENEALOGY (fg_lot_no)
        INCLUDE (rm_serial_tag, rm_lot_no, rm_item_id, machine_id);
    CREATE NONCLUSTERED INDEX IX_GEN_RM_TAG
        ON dbo.PRODUCTION_GENEALOGY (rm_serial_tag)
        WHERE rm_serial_tag IS NOT NULL;
    CREATE NONCLUSTERED INDEX IX_GEN_RM_LOT
        ON dbo.PRODUCTION_GENEALOGY (rm_lot_no)
        WHERE rm_lot_no IS NOT NULL;
    CREATE NONCLUSTERED INDEX IX_GEN_JOB
        ON dbo.PRODUCTION_GENEALOGY (job_id)
        WHERE job_id IS NOT NULL;
END;

-- 5. MACHINE_REQUIRED_SKILLS (Skill Matrix <-> Machine Interlock)
IF OBJECT_ID('dbo.MACHINE_REQUIRED_SKILLS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.MACHINE_REQUIRED_SKILLS (
        id              INT IDENTITY(1,1) PRIMARY KEY,
        machine_id      INT NOT NULL,
        skill_id        INT NOT NULL,
        min_level       INT NOT NULL CONSTRAINT DF_MRS_MIN_LVL DEFAULT 1,
        enforcement     VARCHAR(20) NOT NULL CONSTRAINT DF_MRS_ENF DEFAULT 'WARN',
        is_active       BIT NOT NULL CONSTRAINT DF_MRS_ACTIVE DEFAULT 1,
        created_at      DATETIME NOT NULL CONSTRAINT DF_MRS_CREATED DEFAULT GETDATE(),
        CONSTRAINT UQ_MACHINE_SKILL UNIQUE (machine_id, skill_id)
    );
END;

-- 6. PRODUCTION_FPI_LOGS (First-Piece Inspection Gate)
IF OBJECT_ID('dbo.PRODUCTION_FPI_LOGS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PRODUCTION_FPI_LOGS (
        fpi_id              BIGINT IDENTITY(1,1) PRIMARY KEY,
        job_id              INT NOT NULL,
        sap_order_no        VARCHAR(50) NULL,
        item_id             INT NOT NULL,
        machine_id          INT NULL,
        lot_no              NVARCHAR(100) NULL,
        result              VARCHAR(20) NOT NULL, -- PASS | FAIL
        checklist_json      NVARCHAR(MAX) NULL,
        remark              NVARCHAR(500) NULL,
        inspector_user_id   INT NOT NULL,
        inspector_name      NVARCHAR(100) NULL,
        inspected_at        DATETIME NOT NULL CONSTRAINT DF_FPI_TIME DEFAULT GETDATE()
    );
    CREATE NONCLUSTERED INDEX IX_FPI_JOB ON dbo.PRODUCTION_FPI_LOGS (job_id, inspected_at DESC);
END;

-- 7. MES_SYSTEM_CONFIG (Runtime Feature Flags & Thresholds)
IF OBJECT_ID('dbo.MES_SYSTEM_CONFIG', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.MES_SYSTEM_CONFIG (
        config_key      VARCHAR(80) PRIMARY KEY,
        config_value    NVARCHAR(255) NOT NULL,
        description     NVARCHAR(500) NULL,
        updated_by      INT NULL,
        updated_at      DATETIME NOT NULL CONSTRAINT DF_MES_CFG_UPD DEFAULT GETDATE()
    );
END;

-- Seed default Phase 2 Feature Flags (idempotent)
MERGE dbo.MES_SYSTEM_CONFIG AS tgt
USING (VALUES
    ('BACKFLUSH_SHORTAGE_MODE', 'COGI_QUEUE',    N'COGI_QUEUE | STRICT_BLOCK | ALLOW_LEGACY'),
    ('SKILL_CHECK_MODE',        'WARN',          N'WARN | BLOCK | OFF'),
    ('FPI_GATE_MODE',           'WARN',          N'WARN | BLOCK | OFF'),
    ('AUTO_NCR_HOLD_SCRAP_QTY', '5',             N'Auto-draft QMS_NCR when HOLD or SCRAP qty >= threshold'),
    ('AUTO_NCR_HOLD_SCRAP_PCT', '2.0',           N'Auto-draft QMS_NCR when cumulative HOLD+SCRAP % >= threshold of target_qty'),
    ('REQUIRE_JOB_ON_SCAN',     'SOFT_REQUIRED', N'SOFT_REQUIRED | STRICT_REQUIRED')
) AS src (config_key, config_value, description)
ON tgt.config_key = src.config_key
WHEN NOT MATCHED THEN
    INSERT (config_key, config_value, description)
    VALUES (src.config_key, src.config_value, src.description);

PRINT 'P2-01_TABLES_OK';
GO
