-- ============================================================================
-- Full DDL Backup of 17 Empty Orphan/Test Tables (IIOT_TOOLBOX)
-- Captured: 2026-12-02 before Clean Core Housekeeping DROP
-- Verified: 0 rows in all 17 tables
-- ============================================================================

CREATE TABLE [dbo].[CRM_ACTIVITY_LOGS] (
    [id] INT IDENTITY(1,1) NOT NULL,
    [dealId] INT NOT NULL,
    [type] NVARCHAR(50) NOT NULL DEFAULT ('comment'),
    [note] NVARCHAR(MAX) NOT NULL,
    [createdAt] DATETIME NULL DEFAULT (getdate())
);
GO

CREATE TABLE [dbo].[CRM_DEALS] (
    [id] INT IDENTITY(1,1) NOT NULL,
    [title] NVARCHAR(255) NOT NULL,
    [clientName] NVARCHAR(255) NOT NULL,
    [status] NVARCHAR(50) NOT NULL DEFAULT ('lead'),
    [priority] NVARCHAR(50) NOT NULL DEFAULT ('low'),
    [createdAt] DATETIME NULL DEFAULT (getdate()),
    [updatedAt] DATETIME NULL DEFAULT (getdate()),
    [orderIndex] INT NOT NULL DEFAULT ((0)),
    [value] DECIMAL(18, 2) NULL DEFAULT ((0)),
    [clientId] INT NULL
);
GO

CREATE TABLE [dbo].[CRM_DOCUMENT_VERSIONS] (
    [id] INT IDENTITY(1,1) NOT NULL,
    [documentId] INT NOT NULL,
    [fileName] NVARCHAR(255) NOT NULL,
    [filePath] NVARCHAR(MAX) NOT NULL,
    [fileSize] INT NOT NULL,
    [fileType] NVARCHAR(100) NULL,
    [version] INT NOT NULL,
    [uploadedAt] DATETIME NULL DEFAULT (getdate())
);
GO

CREATE TABLE [dbo].[CRM_TASKS] (
    [id] INT IDENTITY(1,1) NOT NULL,
    [title] NVARCHAR(255) NOT NULL,
    [dealId] INT NOT NULL,
    [assignee] NVARCHAR(100) NULL,
    [createdAt] DATETIME NULL DEFAULT (getdate()),
    [updatedAt] DATETIME NULL DEFAULT (getdate()),
    [isCompleted] BIT NULL DEFAULT ((0))
);
GO

CREATE TABLE [dbo].[CUSTOMER_ACCESS_LOGS] (
    [log_id] BIGINT IDENTITY(1,1) NOT NULL,
    [ref_type] VARCHAR(50) NOT NULL,
    [ref_id] INT NOT NULL,
    [access_token] VARCHAR(64) NOT NULL,
    [ip_address] VARCHAR(45) NULL,
    [user_agent] NVARCHAR(255) NULL,
    [accessed_at] DATETIME NULL DEFAULT (getdate())
);
GO

CREATE TABLE [dbo].[FINANCE_IMPORT_LOGS] (
    [import_id] INT IDENTITY(1,1) NOT NULL,
    [file_name] NVARCHAR(255) NULL,
    [uploaded_at] DATETIME NULL DEFAULT (getdate()),
    [uploaded_by] INT NULL,
    [status] VARCHAR(20) NULL
);
GO

CREATE TABLE [dbo].[FORKLIFT_ALERTS] (
    [alert_id] BIGINT IDENTITY(1,1) NOT NULL,
    [forklift_id] INT NOT NULL,
    [alert_type] VARCHAR(50) NOT NULL,
    [alert_level] VARCHAR(20) NOT NULL,
    [message] NVARCHAR(500) NOT NULL,
    [is_resolved] BIT NOT NULL DEFAULT ((0)),
    [created_at] DATETIME NOT NULL DEFAULT (getdate()),
    [resolved_at] DATETIME NULL,
    [resolved_by] NVARCHAR(100) NULL
);
GO

CREATE TABLE [dbo].[FORKLIFT_GEOFENCE] (
    [zone_id] INT IDENTITY(1,1) NOT NULL,
    [zone_name] NVARCHAR(100) NOT NULL,
    [zone_type] VARCHAR(20) NOT NULL,
    [coordinates_json] NVARCHAR(MAX) NOT NULL,
    [is_active] BIT NOT NULL DEFAULT ((1)),
    [created_at] DATETIME NOT NULL DEFAULT (getdate()),
    [updated_at] DATETIME NULL
);
GO

CREATE TABLE [dbo].[FORKLIFT_LOCATION_LOGS] (
    [log_id] BIGINT IDENTITY(1,1) NOT NULL,
    [forklift_id] INT NOT NULL,
    [location_type] VARCHAR(20) NOT NULL,
    [location_name] NVARCHAR(100) NULL,
    [lat] DECIMAL(10, 7) NULL,
    [lng] DECIMAL(10, 7) NULL,
    [indoor_x] INT NULL,
    [indoor_y] INT NULL,
    [battery_level] INT NULL,
    [log_timestamp] DATETIME NULL DEFAULT (getdate())
);
GO

CREATE TABLE [dbo].[INVENTORY_ONHAND_TEST] (
    [onhand_id] INT IDENTITY(1,1) NOT NULL,
    [parameter_id] INT NOT NULL,
    [location_id] INT NOT NULL,
    [quantity] DECIMAL(18, 6) NULL DEFAULT ((0)),
    [last_updated] DATETIME NOT NULL DEFAULT (getdate())
);
GO

CREATE TABLE [dbo].[MACHINE_SCHEDULES] (
    [schedule_id] INT IDENTITY(1,1) NOT NULL,
    [line_schedule_id] INT NOT NULL,
    [machine_id] INT NOT NULL,
    [production_date] DATE NOT NULL,
    [shift] NVARCHAR(50) NOT NULL,
    [planned_time_mins] FLOAT NOT NULL DEFAULT ((0)),
    [actual_time_mins] FLOAT NOT NULL DEFAULT ((0)),
    [status] NVARCHAR(50) NULL DEFAULT ('Scheduled'),
    [created_at] DATETIME NULL DEFAULT (getdate()),
    [updated_at] DATETIME NULL DEFAULT (getdate())
);
GO

CREATE TABLE [dbo].[MES_MANUAL_DAILY_COSTS_TEST] (
    [id] INT IDENTITY(1,1) NOT NULL,
    [entry_date] DATE NOT NULL,
    [line] NVARCHAR(50) NOT NULL DEFAULT ('ALL'),
    [cost_category] NVARCHAR(100) NOT NULL,
    [cost_type] NVARCHAR(100) NOT NULL,
    [cost_value] DECIMAL(18, 2) NOT NULL,
    [unit] NVARCHAR(20) NOT NULL,
    [updated_at] DATETIME NULL DEFAULT (getdate()),
    [updated_by] NVARCHAR(100) NULL,
    [shift] NVARCHAR(20) NULL
);
GO

CREATE TABLE [dbo].[PL_PARAMETERS] (
    [param_code] NVARCHAR(50) NOT NULL,
    [param_value] DECIMAL(18, 6) NULL,
    [description] NVARCHAR(255) NULL
);
GO

CREATE TABLE [dbo].[PRODUCTION_PLANS_TEST] (
    [plan_id] INT IDENTITY(1,1) NOT NULL,
    [plan_date] DATE NOT NULL,
    [line] NVARCHAR(50) NOT NULL,
    [shift] NVARCHAR(50) NOT NULL,
    [item_id] INT NOT NULL,
    [original_planned_quantity] DECIMAL(18, 2) NOT NULL DEFAULT ((0)),
    [carry_over_quantity] DECIMAL(18, 2) NOT NULL DEFAULT ((0)),
    [adjusted_planned_quantity] DECIMAL(19, 2) NULL,
    [note] NVARCHAR(255) NULL,
    [created_at] DATETIME NULL DEFAULT (getdate()),
    [updated_at] DATETIME NULL DEFAULT (getdate()),
    [updated_by] NVARCHAR(100) NULL,
    [manpower_num] INT NULL DEFAULT ((0)),
    [ot_hours] DECIMAL(18, 2) NULL DEFAULT ((0)),
    [total_labor_cost] DECIMAL(18, 2) NULL DEFAULT ((0))
);
GO

CREATE TABLE [dbo].[QR_SCAN_JOBS_TEST] (
    [scan_id] VARCHAR(20) NOT NULL,
    [job_data] NVARCHAR(MAX) NOT NULL,
    [created_at] DATETIME NOT NULL,
    [is_used] BIT NOT NULL
);
GO

CREATE TABLE [dbo].[SALES_ORDERS_TEST] (
    [id] INT IDENTITY(1,1) NOT NULL,
    [order_date] DATE NULL,
    [description] NVARCHAR(255) NULL,
    [color] NVARCHAR(50) NULL,
    [sku] NVARCHAR(50) NULL,
    [po_number] NVARCHAR(50) NOT NULL,
    [quantity] INT NULL,
    [dc_location] NVARCHAR(50) NULL,
    [loading_week] NVARCHAR(50) NULL,
    [shipping_week] NVARCHAR(50) NULL,
    [production_date] DATE NULL,
    [is_production_done] BIT NULL,
    [loading_date] DATE NULL,
    [is_loading_done] BIT NULL,
    [ticket_number] NVARCHAR(50) NULL,
    [inspection_date] DATE NULL,
    [inspection_status] NVARCHAR(50) NULL,
    [remark] NVARCHAR(500) NULL,
    [is_confirmed] BIT NULL,
    [updated_at] DATETIME NULL,
    [custom_order] INT NULL,
    [shipping_customer_status] NVARCHAR(50) NULL,
    [inspect_type] NVARCHAR(50) NULL,
    [inspection_result] NVARCHAR(50) NULL,
    [etd] DATE NULL,
    [booking_no] NVARCHAR(50) NULL,
    [invoice_no] NVARCHAR(50) NULL,
    [ctn_size] NVARCHAR(50) NULL,
    [container_no] NVARCHAR(50) NULL,
    [seal_no] NVARCHAR(50) NULL,
    [container_tare] DECIMAL(18, 2) NULL,
    [net_weight] DECIMAL(18, 2) NULL,
    [gross_weight] DECIMAL(18, 2) NULL,
    [cbm] DECIMAL(18, 2) NULL,
    [feeder_vessel] NVARCHAR(100) NULL,
    [mother_vessel] NVARCHAR(MAX) NULL,
    [snc_ci_no] NVARCHAR(50) NULL,
    [si_vgm_cut_off] DATE NULL,
    [pickup_date] DATE NULL,
    [return_date] DATE NULL,
    [cutoff_date] DATE NULL,
    [cutoff_time] TIME NULL,
    [production_status] NVARCHAR(50) NULL,
    [loading_status] NVARCHAR(50) NULL,
    [created_at] DATETIME NULL,
    [load_time] TIME NULL,
    [team] NVARCHAR(50) NULL,
    [production_end_date] DATE NULL
);
GO

CREATE TABLE [dbo].[STOCK_TRANSACTIONS_TEST] (
    [transaction_id] BIGINT IDENTITY(1,1) NOT NULL,
    [parameter_id] INT NOT NULL,
    [quantity] DECIMAL(18, 6) NULL,
    [transaction_type] VARCHAR(50) NOT NULL,
    [transaction_timestamp] DATETIME NOT NULL DEFAULT (getdate()),
    [from_location_id] INT NULL,
    [to_location_id] INT NULL,
    [reference_id] VARCHAR(255) NULL,
    [created_by_user_id] INT NULL,
    [notes] NVARCHAR(500) NULL,
    [start_time] TIME NULL,
    [end_time] TIME NULL,
    [ProductionDate] DATE NULL,
    [unit_price_snapshot] DECIMAL(18, 6) NULL,
    [unit_cost_snapshot] DECIMAL(18, 6) NULL,
    [total_sales_value] DECIMAL(37, 12) NULL,
    [total_cost_value] DECIMAL(37, 12) NULL,
    [std_price_snapshot] DECIMAL(18, 6) NULL,
    [std_cost_mat_snapshot] DECIMAL(18, 6) NULL,
    [std_cost_dl_snapshot] DECIMAL(18, 6) NULL,
    [std_cost_oh_snapshot] DECIMAL(18, 6) NULL
);
GO

