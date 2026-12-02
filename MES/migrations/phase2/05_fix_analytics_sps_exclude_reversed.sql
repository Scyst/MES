-- Patch 9 Analytics/P&L/Plan SPs to exclude reversed transactions
-- === sp_GetDailyPLSummary ===
-- =============================================
-- Author:      Senior MES Consultant
-- Updated:     26/01/2026 (Refactored to match exact Schema)
-- =============================================
ALTER PROCEDURE [dbo].[sp_GetDailyPLSummary]
    @TargetDate DATE,
    @Section    NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    -- 1. Revenue: เธ”เธถเธเธเธฒเธ STOCK_TRANSACTIONS (เนเธเน parameter_id เนเธฅเธฐ transaction_timestamp)
    ;WITH DailyRevenue AS (
        SELECT 
            SUM(st.quantity * i.StandardPrice) as TotalRevenue
        FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
        JOIN dbo.ITEMS i ON st.parameter_id = i.item_id
        WHERE CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) = @TargetDate
          AND st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0
    ),
    
    -- 2. Labor Cost: เธ”เธถเธเธเธฒเธ MES_MANUAL_DAILY_COSTS (เนเธเน entry_date, line, cost_value)
    ActualLabor AS (
        SELECT 
            SUM(cost_value) as TotalLaborCost
        FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK)
        WHERE entry_date = @TargetDate
          AND line = @Section
          AND cost_category = 'LABOR'
    ),

    -- 3. Manual Expenses: เธ”เธถเธเธเธฒเธ DAILY_PL_ENTRIES (เธ•เธฒเธกเธ—เธตเนเธเธธเธ“เธ—เธณเนเธงเน)
    ManualExpenses AS (
        SELECT 
            ps.item_name,
            ps.item_type,
            e.actual_amount
        FROM dbo.DAILY_PL_ENTRIES e WITH (NOLOCK)
        JOIN dbo.PL_STRUCTURE ps ON e.item_id = ps.id
        WHERE e.entry_date = @TargetDate
          AND e.section_name = @Section
    )

    -- Result Set 1: เธชเธฃเธธเธเธ เธฒเธเธฃเธงเธกเธขเธญเธ”เนเธซเธเน (เธชเธณเธซเธฃเธฑเธ Dashboard เธซเธฑเธงเธเธฃเธฐเธ”เธฒเธฉ)
    SELECT 
        ISNULL((SELECT TotalRevenue FROM DailyRevenue), 0) as Revenue_Actual,
        ISNULL((SELECT TotalLaborCost FROM ActualLabor), 0) as Labor_Actual,
        ISNULL((SELECT SUM(actual_amount) FROM ManualExpenses WHERE item_type = 'EXPENSE'), 0) as Other_Expense_Actual;
    
    -- Result Set 2: เธเนเธญเธกเธนเธฅเธฃเธฒเธขเธเธฃเธฃเธ—เธฑเธ” (เธชเธณเธซเธฃเธฑเธ Render เน€เธเนเธฒ Table)
    SELECT * FROM ManualExpenses;
END

GO

-- === sp_GetDashboardStats ===

-- =================================================================
-- 2. เนเธเนเนเธ sp_GetDashboardStats
-- =================================================================
ALTER PROCEDURE [dbo].[sp_GetDashboardStats]
    @StartDate DATE,
    @EndDate DATE,
    @Section NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH DateRange AS (
        SELECT @StartDate AS DateVal UNION ALL SELECT DATEADD(DAY, 1, DateVal) FROM DateRange WHERE DateVal < @EndDate
    ),
    WorkingDaysLog AS (
        SELECT dr.DateVal, YEAR(dr.DateVal) AS Y, MONTH(dr.DateVal) AS M, 
        CASE WHEN mc.day_type IN ('HOLIDAY', 'SUNDAY', 'OFFDAY') THEN 0 ELSE 1 END AS IsWorkDay
        FROM DateRange dr LEFT JOIN dbo.MANPOWER_CALENDAR mc WITH (NOLOCK) ON dr.DateVal = mc.calendar_date
    ),
    MonthlyStats AS (
        SELECT DISTINCT Y, M, DAY(EOMONTH(DATEFROMPARTS(Y, M, 1))) - (SELECT COUNT(*) FROM dbo.MANPOWER_CALENDAR WITH (NOLOCK) WHERE YEAR(calendar_date)=Y AND MONTH(calendar_date)=M AND day_type IN ('HOLIDAY', 'SUNDAY', 'OFFDAY')) AS TotalDays
        FROM WorkingDaysLog
    ),
    TargetCalc AS (
        SELECT t.item_id, SUM(CASE WHEN s.TotalDays > 0 THEN (t.target_amount / s.TotalDays) * wd.IsWorkDay ELSE 0 END) AS RangeTarget
        FROM WorkingDaysLog wd JOIN MonthlyStats s ON wd.Y = s.Y AND wd.M = s.M
        JOIN dbo.MONTHLY_PL_TARGETS t WITH (NOLOCK) ON t.year_val = wd.Y AND t.month_val = wd.M AND t.section_name = @Section
        GROUP BY t.item_id
    )

    SELECT 
        T.id AS item_id, T.item_name, T.item_type, T.account_code, T.row_order, T.parent_id,
        T.calculation_formula, 
        CAST(ISNULL(TG.RangeTarget, 0) AS FLOAT) AS target_monthly,
        CAST(
            CASE 
                WHEN T.data_source = 'AUTO_STOCK' THEN ISNULL(AutoStock.TotalRevenue, 0)
                WHEN T.data_source = 'AUTO_LOGISTICS' THEN ISNULL(AutoLogistics.TotalLogistics, 0)
                WHEN T.data_source = 'AUTO_LABOR' THEN ISNULL(AutoLabor.TotalLaborCost, 0)
                WHEN T.data_source = 'AUTO_LABOR_OT' THEN ISNULL(AutoLaborOT.TotalOTCost, 0)
                WHEN T.data_source = 'AUTO_MAT' THEN ISNULL(AutoMat.TotalMatCost, 0)
                WHEN T.data_source = 'AUTO_SCRAP' THEN ISNULL(AutoScrap.TotalScrapCost, 0)
                WHEN T.data_source = 'AUTO_OH_MACHINE' THEN ISNULL(AutoOH.TotalMachineOH, 0)
                WHEN T.data_source = 'AUTO_UTILITY_ACTUAL' THEN ISNULL(AutoUtil.TotalElec, 0)
                WHEN T.data_source = 'AUTO_UTILITY_LPG_ACTUAL' THEN ISNULL(AutoUtilLPG.TotalLPG, 0)
                ELSE ISNULL(ActualCalc.RangeActual, 0)
            END 
        AS FLOAT) AS actual_mtd
    INTO #RawStats
    FROM dbo.PL_STRUCTURE T WITH (NOLOCK)
    LEFT JOIN TargetCalc TG ON T.id = TG.item_id
    LEFT JOIN (SELECT item_id, SUM(actual_amount) AS RangeActual FROM dbo.DAILY_PL_ENTRIES WITH (NOLOCK) WHERE entry_date BETWEEN @StartDate AND @EndDate AND section_name = @Section GROUP BY item_id) ActualCalc ON T.id = ActualCalc.item_id
    
    -- ๐”ฅ เธเธทเธเธเนเธฒเธเธฅเธฑเธเนเธเนเธเน sap_no LIKE '40%' เน€เธเนเธเน€เธ”เธตเธขเธงเธเธฑเธ
    OUTER APPLY (SELECT SUM(st.quantity * CASE WHEN ISNULL(st.std_price_usd_snapshot, i.Price_USD) > 0 THEN (ISNULL(st.std_price_usd_snapshot, i.Price_USD) * ISNULL(cal.exchange_rate, 32.0)) ELSE ISNULL(st.std_price_snapshot, i.StandardPrice) END) AS TotalRevenue FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND i.sap_no LIKE '40%') AS AutoStock
    OUTER APPLY (SELECT SUM(CASE WHEN ISNULL(i.CTN, 0) > 0 THEN (st.quantity / i.CTN) * ISNULL(cal.container_rate, 15500) ELSE 0 END) AS TotalLogistics FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND i.sap_no LIKE '40%') AS AutoLogistics
    OUTER APPLY (SELECT SUM(st.quantity * ISNULL(st.std_cost_oh_machine_snapshot, i.Cost_OH_Machine)) AS TotalMachineOH FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND i.sap_no LIKE '40%') AS AutoOH
    
    OUTER APPLY (SELECT SUM(cost_value) AS TotalLaborCost FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK) WHERE entry_date BETWEEN @StartDate AND @EndDate AND cost_category='LABOR' AND cost_type='DIRECT_LABOR' AND (@Section='ALL' OR line=@Section)) AS AutoLabor
    OUTER APPLY (SELECT SUM(cost_value) AS TotalOTCost FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK) WHERE entry_date BETWEEN @StartDate AND @EndDate AND cost_category='LABOR' AND cost_type='OVERTIME' AND (@Section='ALL' OR line=@Section)) AS AutoLaborOT
    OUTER APPLY (SELECT ABS(SUM(st.quantity * ISNULL(st.std_cost_mat_snapshot, i.Cost_RM))) AS TotalMatCost FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id WHERE st.transaction_type = 'CONSUMPTION' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section)) AS AutoMat
    OUTER APPLY (SELECT ABS(SUM(st.quantity * ISNULL(NULLIF(st.total_cost_value, 0), i.Cost_Total))) AS TotalScrapCost FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id LEFT JOIN dbo.USERS u WITH (NOLOCK) ON st.created_by_user_id = u.id WHERE st.transaction_type = 'SCRAP' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND (u.line NOT LIKE '%Team2%' OR u.line IS NULL)) AS AutoScrap
    OUTER APPLY (SELECT SUM(s.calculated_cost) AS TotalElec FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE s.log_date BETWEEN @StartDate AND @EndDate AND m.utility_type = 'ELECTRIC' AND m.meter_name != 'MDB' AND (@Section='ALL' OR m.production_line=@Section)) AS AutoUtil
    OUTER APPLY (SELECT SUM(s.calculated_cost) AS TotalLPG FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE s.log_date BETWEEN @StartDate AND @EndDate AND m.utility_type = 'LPG' AND (@Section='ALL' OR m.production_line=@Section)) AS AutoUtilLPG
    
    WHERE T.is_active = 1
    OPTION (MAXRECURSION 3660);

    SELECT * FROM #RawStats ORDER BY row_order;
    DROP TABLE #RawStats;
END

GO

-- === sp_GetMonthlyPLDashboard ===

-- ==================================================================================
-- 3. เนเธเนเนเธ SP: sp_GetMonthlyPLDashboard (เธเธฃเธฒเธเนเธ—เนเธเน€เธเธฃเธตเธขเธเน€เธ—เธตเธขเธเธฃเธฒเธขเน€เธ”เธทเธญเธ)
--    เน€เธเธฅเธตเนเธขเธเนเธเธ”เธถเธเธขเธญเธ” Manual Expense เธเธฒเธ DAILY_PL_ENTRIES
-- ==================================================================================
ALTER PROCEDURE [dbo].[sp_GetMonthlyPLDashboard]
    @Year INT,
    @Month INT,
    @Section NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    -- 1. เธชเธฃเธธเธเธขเธญเธ”เธชเธฐเธชเธก Actual (เธฃเธงเธกเธ—เธฑเนเธ Revenue เธเธฒเธ Stock เนเธฅเธฐ Manual Expense)
    ;WITH MonthlyActual AS (
        -- เธชเนเธงเธเธ—เธตเน 1: เธฃเธฒเธขเนเธ”เนเธญเธฑเธ•เนเธเธกเธฑเธ•เธด (Revenue)
        SELECT 
            'REVENUE' as category,
            SUM(st.quantity * i.StandardPrice) as amount
        FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
        JOIN dbo.ITEMS i ON st.parameter_id = i.item_id
        WHERE MONTH(DATEADD(HOUR, -8, st.transaction_timestamp)) = @Month
          AND YEAR(DATEADD(HOUR, -8, st.transaction_timestamp)) = @Year
          AND st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0
        
        UNION ALL

        -- เธชเนเธงเธเธ—เธตเน 2: เธเนเธฒเนเธเนเธเนเธฒเธขเธ—เธตเนเธเธตเธขเนเธกเธทเธญ (Manual Expense) -> โ… เนเธเนเธ•เธฒเธฃเธฒเธเนเธซเธกเน
        SELECT 
            ps.item_type,
            SUM(e.actual_amount) -- โ… actual_amount
        FROM dbo.DAILY_PL_ENTRIES e WITH (NOLOCK) -- โ… DAILY_PL_ENTRIES
        JOIN dbo.PL_STRUCTURE ps ON e.item_id = ps.id -- โ… item_id
        WHERE MONTH(e.entry_date) = @Month 
          AND YEAR(e.entry_date) = @Year
          AND e.section_name = @Section
        GROUP BY ps.item_type
    )

    -- 2. เธ”เธถเธเน€เธเนเธฒเธซเธกเธฒเธข (Target) เธกเธฒเน€เธ—เธตเธขเธ
    SELECT 
        S.item_name,
        S.account_code,
        ISNULL(T.target_amount, 0) as Target_Monthly,
        ISNULL(SUM(E.actual_amount), 0) as Actual_MTD, -- โ… actual_amount
        CASE 
            WHEN ISNULL(T.target_amount, 0) > 0 
            THEN (ISNULL(SUM(E.actual_amount), 0) / T.target_amount) * 100 
            ELSE 0 
        END as Progress_Percent
    FROM dbo.PL_STRUCTURE S WITH (NOLOCK)
    LEFT JOIN dbo.MONTHLY_PL_TARGETS T WITH (NOLOCK) 
        ON S.id = T.item_id AND T.month_val = @Month AND T.year_val = @Year AND T.section_name = @Section
    -- โ… JOIN เธ•เธฒเธฃเธฒเธเนเธซเธกเน
    LEFT JOIN dbo.DAILY_PL_ENTRIES E WITH (NOLOCK)
        ON S.id = E.item_id AND MONTH(E.entry_date) = @Month AND YEAR(E.entry_date) = @Year AND E.section_name = @Section
    WHERE S.is_active = 1
    GROUP BY S.item_name, S.account_code, T.target_amount, S.row_order
    ORDER BY S.row_order;
END

GO

-- === sp_GetPLEntryData_WithTargets ===
ALTER PROCEDURE [dbo].[sp_GetPLEntryData_WithTargets] 
    @EntryDate DATE,
    @Section NVARCHAR(50),
    @TeamGroup NVARCHAR(50) = 'ALL'
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_CalculateDailyCost @EntryDate, @EntryDate;

    DECLARE @Year INT = YEAR(@EntryDate);
    DECLARE @Month INT = MONTH(@EntryDate);
    DECLARE @IsHoliday BIT = 0;
    
    DECLARE @DailyExRate DECIMAL(10,4);
    DECLARE @DailyContainerRate DECIMAL(18,2);

    SELECT 
        @IsHoliday = CASE WHEN day_type IN ('HOLIDAY', 'SUNDAY', 'OFFDAY') OR DATENAME(weekday, calendar_date) = 'Saturday' THEN 1 ELSE 0 END, -- [PL Feature]
        @DailyExRate = exchange_rate,
        @DailyContainerRate = container_rate
    FROM dbo.MANPOWER_CALENDAR 
    WHERE calendar_date = @EntryDate;

    IF @DailyExRate IS NULL
    BEGIN
        SELECT TOP 1 @DailyExRate = exchange_rate FROM dbo.MANPOWER_CALENDAR
        WHERE calendar_date < @EntryDate AND exchange_rate IS NOT NULL ORDER BY calendar_date DESC;
    END

    IF @DailyContainerRate IS NULL
    BEGIN
        SELECT TOP 1 @DailyContainerRate = container_rate FROM dbo.MANPOWER_CALENDAR
        WHERE calendar_date < @EntryDate AND container_rate IS NOT NULL ORDER BY calendar_date DESC;
    END

    -- Default Fallback
    IF @DailyExRate IS NULL SET @DailyExRate = 32.0; 
    IF @DailyContainerRate IS NULL SET @DailyContainerRate = 15500.00;

    -- 3. Calculate Auto Values
    DECLARE @Val_Revenue FLOAT = 0;
    DECLARE @Val_Logistics FLOAT = 0;
    DECLARE @Val_Labor_Base FLOAT = 0, @Val_Labor_OT FLOAT = 0;
    
    DECLARE @Val_Mat_Std FLOAT = 0, @Val_Mat_Act FLOAT = 0, @Val_Scrap FLOAT = 0;
    DECLARE @Val_Std_DL FLOAT = 0, @Val_OH_Machine FLOAT = 0, @Val_OH_Utility FLOAT = 0; 
    DECLARE @Val_OH_Indirect FLOAT = 0, @Val_OH_Staff FLOAT = 0, @Val_OH_Accessory FLOAT = 0, @Val_OH_Other FLOAT = 0;

    -- ==================================================================================
    -- [A] Revenue & Standard Costs (FG Only)
    -- ==================================================================================
    SELECT 
        @Val_Revenue      = SUM(st.quantity * CASE WHEN i.Price_USD > 0 THEN (i.Price_USD * @DailyExRate) ELSE i.StandardPrice END),
        @Val_Logistics    = SUM(CASE WHEN ISNULL(i.CTN, 0) > 0 THEN (st.quantity / i.CTN) * @DailyContainerRate ELSE 0 END),
        
        -- Standard BOM Costs (Backflush Logic based on FG Output)
        @Val_Mat_Std      = SUM(st.quantity * (ISNULL(i.Cost_RM, 0) + ISNULL(i.Cost_PKG, 0) + ISNULL(i.Cost_SUB, 0))),
        @Val_Std_DL       = SUM(st.quantity * ISNULL(i.Cost_DL, 0)),
        @Val_OH_Machine   = SUM(st.quantity * ISNULL(i.Cost_OH_Machine, 0)),
        @Val_OH_Utility   = SUM(st.quantity * ISNULL(i.Cost_OH_Utilities, 0)),
        @Val_OH_Indirect  = SUM(st.quantity * ISNULL(i.Cost_OH_Indirect, 0)),
        @Val_OH_Staff     = SUM(st.quantity * ISNULL(i.Cost_OH_Staff, 0)),
        @Val_OH_Accessory = SUM(st.quantity * ISNULL(i.Cost_OH_Accessory, 0)),
        @Val_OH_Other     = SUM(st.quantity * ISNULL(i.Cost_OH_Others, 0))

    FROM dbo.STOCK_TRANSACTIONS st
    JOIN dbo.ITEMS i ON st.parameter_id = i.item_id 
    LEFT JOIN dbo.LOCATIONS l ON st.to_location_id = l.location_id
    LEFT JOIN dbo.USERS u ON st.created_by_user_id = u.id
    WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 
      AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) = @EntryDate 
      AND (@Section = 'ALL' OR l.production_line = @Section)
      AND (@TeamGroup = 'ALL' OR u.team_group = @TeamGroup)
      AND i.material_type = 'FG'; 

    -- [D] Consumption & Scrap (Actuals)
    SELECT @Val_Mat_Act = ABS(SUM(st.quantity * i.Cost_RM)) 
    FROM dbo.STOCK_TRANSACTIONS st
    JOIN dbo.ITEMS i ON st.parameter_id = i.item_id 
    LEFT JOIN dbo.LOCATIONS l ON st.from_location_id = l.location_id 
    LEFT JOIN dbo.USERS u ON st.created_by_user_id = u.id 
    WHERE st.transaction_type = 'CONSUMPTION' AND ISNULL(st.is_reversed, 0) = 0 
      AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) = @EntryDate 
      AND (@Section = 'ALL' OR l.production_line = @Section)
      AND (@TeamGroup = 'ALL' OR u.team_group = @TeamGroup);

    SELECT @Val_Scrap = ABS(SUM(st.quantity * i.Cost_Total)) 
    FROM dbo.STOCK_TRANSACTIONS st
    JOIN dbo.ITEMS i ON st.parameter_id = i.item_id 
    LEFT JOIN dbo.LOCATIONS l ON st.from_location_id = l.location_id 
    LEFT JOIN dbo.USERS u ON st.created_by_user_id = u.id
    WHERE st.transaction_type = 'SCRAP' AND ISNULL(st.is_reversed, 0) = 0 
      AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) = @EntryDate 
      AND (@Section = 'ALL' OR l.production_line = @Section)
      AND (@TeamGroup = 'ALL' OR u.team_group = @TeamGroup);

        -- [E] Labor (Dynamic via fn_GetManpowerSummary_V2)
    SELECT 
        @Val_Labor_Base = ISNULL(SUM(CASE WHEN rate_type = 'DAILY' THEN Normal_Cost ELSE 0 END), 0),
        @Val_Labor_OT   = ISNULL(SUM(OT_Cost), 0)
    FROM dbo.fn_GetManpowerSummary_V2(@EntryDate)
    WHERE (@Section = 'ALL' OR display_section = @Section)
      AND (@TeamGroup = 'ALL' OR hc_group = @TeamGroup);

    

    -- 4. Mapping & Return
    ;WITH PL_Tree AS (
        SELECT id, item_name, account_code, item_type, data_source, calculation_formula, parent_id, row_order, 0 AS item_level, CAST(RIGHT('00000' + CAST(row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX)) AS SortPath
        FROM dbo.PL_STRUCTURE WHERE parent_id IS NULL AND is_active = 1
        UNION ALL
        SELECT c.id, c.item_name, c.account_code, c.item_type, c.data_source, c.calculation_formula, c.parent_id, c.row_order, p.item_level + 1, p.SortPath + '.' + CAST(RIGHT('00000' + CAST(c.row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX))
        FROM dbo.PL_STRUCTURE c INNER JOIN PL_Tree p ON c.parent_id = p.id WHERE c.is_active = 1
    )
    SELECT 
        T.id AS item_id, T.account_code, T.item_name, T.item_type, T.data_source, T.calculation_formula, T.item_level, T.parent_id,
        CAST(CASE 
            WHEN T.data_source = 'AUTO_STOCK' THEN ISNULL(@Val_Revenue, 0)
            WHEN T.data_source = 'AUTO_LABOR' THEN ISNULL(@Val_Labor_Base, 0)
            WHEN T.data_source = 'AUTO_LABOR_OT' THEN ISNULL(@Val_Labor_OT, 0)
            WHEN T.data_source = 'AUTO_MAT'        THEN ISNULL(@Val_Mat_Std, 0)
            WHEN T.data_source = 'AUTO_MAT_ACTUAL' THEN ISNULL(@Val_Mat_Act, 0)
            WHEN T.data_source = 'AUTO_SCRAP'      THEN ISNULL(@Val_Scrap, 0)
            WHEN T.data_source = 'AUTO_STD_LABOR'       THEN ISNULL(@Val_Std_DL, 0)
            WHEN T.data_source = 'AUTO_OH_MACHINE'      THEN ISNULL(@Val_OH_Machine, 0)
            WHEN T.data_source = 'AUTO_OH_UTILITY'      THEN ISNULL(@Val_OH_Utility, 0)
            WHEN T.data_source = 'AUTO_OH_INDIRECT_STD' THEN ISNULL(@Val_OH_Indirect, 0)
            WHEN T.data_source = 'AUTO_OH_STAFF'        THEN ISNULL(@Val_OH_Staff, 0)
            WHEN T.data_source = 'AUTO_OH_ACCESSORY'    THEN ISNULL(@Val_OH_Accessory, 0)
            WHEN T.data_source = 'AUTO_OH_OTHER'        THEN ISNULL(@Val_OH_Other, 0)
            WHEN T.data_source = 'AUTO_LOGISTICS' THEN ISNULL(@Val_Logistics, 0)
            ELSE ISNULL(E.actual_amount, 0)
        END AS FLOAT) AS actual_amount,
        
        ISNULL(E.input_by, '') AS remark,
        @DailyExRate as current_ex_rate,
        CASE WHEN @IsHoliday = 1 THEN 0 WHEN M.target_amount IS NOT NULL AND M.working_days > 0 THEN CAST((M.target_amount / M.working_days) AS FLOAT) ELSE 0 END AS daily_target,
        CAST(ISNULL(M.target_amount, 0) AS FLOAT) as monthly_budget

    FROM PL_Tree T
    LEFT JOIN dbo.DAILY_PL_ENTRIES E ON T.id = E.item_id AND E.entry_date = @EntryDate AND E.section_name = @Section
    LEFT JOIN dbo.MONTHLY_PL_TARGETS M ON T.id = M.item_id AND M.year_val = @Year AND M.month_val = @Month AND M.section_name = @Section
    ORDER BY T.SortPath;
END

GO

-- === sp_GetPLReport_Range ===

-- =================================================================
-- 1. เนเธเนเนเธ sp_GetPLReport_Range
-- =================================================================
ALTER PROCEDURE [dbo].[sp_GetPLReport_Range]
    @StartDate DATE,
    @EndDate DATE,
    @Section NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH DateRange AS (
        SELECT @StartDate AS DateVal UNION ALL SELECT DATEADD(DAY, 1, DateVal) FROM DateRange WHERE DateVal < @EndDate
    ),
    WorkingDaysLog AS (
        SELECT dr.DateVal, YEAR(dr.DateVal) AS Y, MONTH(dr.DateVal) AS M, 
        CASE WHEN mc.day_type IN ('HOLIDAY', 'SUNDAY', 'OFFDAY') THEN 0 ELSE 1 END AS IsWorkDay
        FROM DateRange dr LEFT JOIN dbo.MANPOWER_CALENDAR mc WITH (NOLOCK) ON dr.DateVal = mc.calendar_date
    ),
    MonthlyStats AS (
        SELECT DISTINCT Y, M, DAY(EOMONTH(DATEFROMPARTS(Y, M, 1))) - (SELECT COUNT(*) FROM dbo.MANPOWER_CALENDAR WITH (NOLOCK) WHERE YEAR(calendar_date)=Y AND MONTH(calendar_date)=M AND day_type IN ('HOLIDAY', 'SUNDAY', 'OFFDAY')) AS TotalDays
        FROM WorkingDaysLog
    ),
    TargetCalc AS (
        SELECT t.item_id, SUM(CASE WHEN s.TotalDays > 0 THEN (t.target_amount / s.TotalDays) * wd.IsWorkDay ELSE 0 END) AS RangeTarget
        FROM WorkingDaysLog wd JOIN MonthlyStats s ON wd.Y = s.Y AND wd.M = s.M
        JOIN dbo.MONTHLY_PL_TARGETS t WITH (NOLOCK) ON t.year_val = wd.Y AND t.month_val = wd.M AND t.section_name = @Section
        GROUP BY t.item_id
    ),
    PL_Tree AS (
        SELECT id, item_name, account_code, item_type, data_source, calculation_formula, parent_id, row_order, 0 AS item_level, CAST(RIGHT('00000'+CAST(row_order AS VARCHAR(20)),5) AS VARCHAR(MAX)) AS SortPath
        FROM PL_STRUCTURE WITH (NOLOCK) WHERE parent_id IS NULL AND is_active = 1
        UNION ALL
        SELECT c.id, c.item_name, c.account_code, c.item_type, c.data_source, c.calculation_formula, c.parent_id, c.row_order, p.item_level+1, p.SortPath+'.'+CAST(RIGHT('00000'+CAST(c.row_order AS VARCHAR(20)),5) AS VARCHAR(MAX))
        FROM PL_STRUCTURE c WITH (NOLOCK) INNER JOIN PL_Tree p ON c.parent_id = p.id WHERE c.is_active = 1
    )

    SELECT 
        T.id AS item_id, T.account_code, T.item_name, T.item_type, T.data_source, T.item_level,
        T.parent_id, T.calculation_formula,
        CAST(
            CASE 
                WHEN T.data_source = 'AUTO_STOCK' THEN ISNULL(AutoStock.TotalRevenue, 0)
                WHEN T.data_source = 'AUTO_LOGISTICS' THEN ISNULL(AutoLogistics.TotalLogistics, 0)
                WHEN T.data_source = 'AUTO_LABOR' THEN ISNULL(AutoLabor.TotalLaborCost, 0)
                WHEN T.data_source = 'AUTO_LABOR_OT' THEN ISNULL(AutoLaborOT.TotalOTCost, 0)
                WHEN T.data_source = 'AUTO_MAT' THEN ISNULL(AutoMat.TotalMatCost, 0)
                WHEN T.data_source = 'AUTO_SCRAP' THEN ISNULL(AutoScrap.TotalScrapCost, 0)
                WHEN T.data_source = 'AUTO_OH_MACHINE' THEN ISNULL(AutoOH.TotalMachineOH, 0)
                WHEN T.data_source = 'AUTO_UTILITY_ACTUAL' THEN ISNULL(AutoUtil.TotalElec, 0)
                WHEN T.data_source = 'AUTO_UTILITY_LPG_ACTUAL' THEN ISNULL(AutoUtilLPG.TotalLPG, 0)
                ELSE ISNULL(ActualCalc.RangeActual, 0)
            END 
        AS FLOAT) AS actual_amount,
        CAST(ISNULL(TG.RangeTarget, 0) AS FLOAT) AS daily_target,
        '' as remark
    FROM PL_Tree T
    LEFT JOIN TargetCalc TG ON T.id = TG.item_id
    LEFT JOIN (SELECT item_id, SUM(actual_amount) AS RangeActual FROM dbo.DAILY_PL_ENTRIES WITH (NOLOCK) WHERE entry_date BETWEEN @StartDate AND @EndDate AND section_name = @Section GROUP BY item_id) ActualCalc ON T.id = ActualCalc.item_id

    -- ๐”ฅ เธเธทเธเธเนเธฒเธเธฅเธฑเธเนเธเนเธเน sap_no LIKE '40%' เน€เธเธทเนเธญเธ”เธถเธ FG เธ•เธฒเธกเนเธเธฃเธเธชเธฃเนเธฒเธเน€เธ”เธดเธก
    OUTER APPLY (SELECT SUM(st.quantity * CASE WHEN ISNULL(st.std_price_usd_snapshot, i.Price_USD) > 0 THEN (ISNULL(st.std_price_usd_snapshot, i.Price_USD) * ISNULL(cal.exchange_rate, 32.0)) ELSE ISNULL(st.std_price_snapshot, i.StandardPrice) END) AS TotalRevenue FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND i.sap_no LIKE '40%') AS AutoStock
    OUTER APPLY (SELECT SUM(CASE WHEN ISNULL(i.CTN, 0) > 0 THEN (st.quantity / i.CTN) * ISNULL(cal.container_rate, 15500) ELSE 0 END) AS TotalLogistics FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND i.sap_no LIKE '40%') AS AutoLogistics
    OUTER APPLY (SELECT SUM(st.quantity * ISNULL(st.std_cost_oh_machine_snapshot, i.Cost_OH_Machine)) AS TotalMachineOH FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND i.sap_no LIKE '40%') AS AutoOH
    
    OUTER APPLY (SELECT SUM(cost_value) AS TotalLaborCost FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK) WHERE entry_date BETWEEN @StartDate AND @EndDate AND cost_category='LABOR' AND cost_type='DIRECT_LABOR' AND (@Section='ALL' OR line=@Section)) AS AutoLabor
    OUTER APPLY (SELECT SUM(cost_value) AS TotalOTCost FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK) WHERE entry_date BETWEEN @StartDate AND @EndDate AND cost_category='LABOR' AND cost_type='OVERTIME' AND (@Section='ALL' OR line=@Section)) AS AutoLaborOT
    OUTER APPLY (SELECT ABS(SUM(st.quantity * ISNULL(st.std_cost_mat_snapshot, i.Cost_RM))) AS TotalMatCost FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id WHERE st.transaction_type = 'CONSUMPTION' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section)) AS AutoMat
    OUTER APPLY (SELECT ABS(SUM(st.quantity * ISNULL(NULLIF(st.total_cost_value, 0), i.Cost_Total))) AS TotalScrapCost FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id LEFT JOIN dbo.USERS u WITH (NOLOCK) ON st.created_by_user_id = u.id WHERE st.transaction_type = 'SCRAP' AND ISNULL(st.is_reversed, 0) = 0 AND CAST(DATEADD(HOUR, -8, st.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate AND (@Section='ALL' OR l.production_line=@Section) AND (u.line NOT LIKE '%Team2%' OR u.line IS NULL)) AS AutoScrap
    OUTER APPLY (SELECT SUM(s.calculated_cost) AS TotalElec FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE s.log_date BETWEEN @StartDate AND @EndDate AND m.utility_type = 'ELECTRIC' AND m.meter_name != 'MDB' AND (@Section='ALL' OR m.production_line=@Section)) AS AutoUtil
    OUTER APPLY (SELECT SUM(s.calculated_cost) AS TotalLPG FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE s.log_date BETWEEN @StartDate AND @EndDate AND m.utility_type = 'LPG' AND (@Section='ALL' OR m.production_line=@Section)) AS AutoUtilLPG
    
    ORDER BY T.SortPath
    OPTION (MAXRECURSION 3660);
END

GO

-- === sp_GetPLReportRange ===
ALTER PROCEDURE [dbo].[sp_GetPLReportRange]
    @StartDate DATE,
    @EndDate DATE,
    @Section NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TbLiveCalc TABLE (EntryDate DATE, ItemID INT, Amount DECIMAL(18,4));
    
    -- 1.1 Revenue (AUTO_STOCK) - ๐ข เนเธเน Snapshot Only
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        st.ProductionDate,
        (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_STOCK'),
        SUM(st.quantity * CASE 
                WHEN ISNULL(st.std_price_usd_snapshot, 0) > 0 THEN (st.std_price_usd_snapshot * ISNULL(cal.exchange_rate, 32.0)) 
                ELSE st.std_price_snapshot 
            END
        )
    FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
    JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id
    LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id
    LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = st.ProductionDate
    WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0
      AND st.ProductionDate BETWEEN @StartDate AND @EndDate
      AND (@Section = 'ALL' OR l.production_line = @Section)
      AND i.material_type = 'FG' 
      AND (l.production_line NOT LIKE '%Team2%' OR l.production_line IS NULL)
    GROUP BY st.ProductionDate;

    -- 1.2 Logistics (AUTO_LOGISTICS)
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        st.ProductionDate,
        (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_LOGISTICS'),
        SUM(CASE WHEN ISNULL(i.CTN, 0) > 0 THEN (st.quantity / i.CTN) * ISNULL(cal.container_rate, 15500) ELSE 0 END)
    FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
    JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id 
    LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id 
    LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = st.ProductionDate
    WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 
      AND st.ProductionDate BETWEEN @StartDate AND @EndDate
      AND (@Section = 'ALL' OR l.production_line = @Section) 
      AND i.material_type = 'FG' 
      AND (l.production_line NOT LIKE '%Team2%' OR l.production_line IS NULL)
    GROUP BY st.ProductionDate;

    -- 1.3 Material Cost Std (AUTO_MAT) - ๐ข เนเธเน Snapshot
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        st.ProductionDate,
        (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_MAT'),
        SUM(st.quantity * st.std_cost_mat_snapshot)
    FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
    JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id 
    LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id
    WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 
      AND st.ProductionDate BETWEEN @StartDate AND @EndDate
      AND (@Section = 'ALL' OR l.production_line = @Section) 
      AND i.material_type = 'FG' 
      AND (l.production_line NOT LIKE '%Team2%' OR l.production_line IS NULL)
    GROUP BY st.ProductionDate;

    -- 1.4 Scrap (AUTO_SCRAP) - ๐ข เนเธเน Snapshot เธฃเธงเธกเธเนเธญเธ
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        st.ProductionDate,
        (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_SCRAP'),
        ISNULL(ABS(SUM(st.quantity * (ISNULL(st.std_cost_mat_snapshot,0) + ISNULL(st.std_cost_dl_snapshot,0) + ISNULL(st.std_cost_oh_snapshot,0)))), 0)
    FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
    LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id 
    LEFT JOIN dbo.USERS u WITH (NOLOCK) ON st.created_by_user_id = u.id
    WHERE st.transaction_type = 'SCRAP' AND ISNULL(st.is_reversed, 0) = 0 
      AND st.ProductionDate BETWEEN @StartDate AND @EndDate
      AND (@Section = 'ALL' OR l.production_line = @Section) 
      AND (u.line NOT LIKE '%Team2%' OR u.line IS NULL) 
      AND (u.username NOT LIKE '%Team2%' OR u.username IS NULL)
    GROUP BY st.ProductionDate;

    -- 1.5 Labor (AUTO_LABOR / AUTO_LABOR_OT)
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        entry_date,
        CASE 
            WHEN cost_type = 'DIRECT_LABOR' THEN (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_LABOR')
            WHEN cost_type = 'OVERTIME' THEN (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_LABOR_OT') 
        END,
        SUM(cost_value)
    FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK)
    WHERE entry_date BETWEEN @StartDate AND @EndDate 
      AND cost_category = 'LABOR' 
      AND cost_type IN ('DIRECT_LABOR', 'OVERTIME')
      AND (@Section = 'ALL' OR line = @Section)
    GROUP BY entry_date, cost_type;

    -- 1.6 Overheads (AUTO_OH_MACHINE) - ๐ข เนเธเน Snapshot
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        st.ProductionDate,
        (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_OH_MACHINE'),
        SUM(st.quantity * st.std_cost_oh_machine_snapshot)
    FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK)
    JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id 
    LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id
    WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 
      AND st.ProductionDate BETWEEN @StartDate AND @EndDate
      AND (@Section = 'ALL' OR l.production_line = @Section) 
      AND i.material_type = 'FG' 
    GROUP BY st.ProductionDate;

    -- 1.7 Actual Utilities (Electric)
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        s.log_date, (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_UTILITY_ACTUAL'), SUM(s.calculated_cost)
    FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
    WHERE s.log_date BETWEEN @StartDate AND @EndDate AND m.is_active = 1 AND m.utility_type = 'ELECTRIC' AND m.meter_name != 'MDB' 
      AND ((@Section = 'ALL' AND (m.production_line = 'ALL' OR m.production_line IS NULL)) OR (@Section != 'ALL' AND m.production_line = @Section))
    GROUP BY s.log_date;

    -- 1.8 Actual Utilities (LPG)
    INSERT INTO @TbLiveCalc (EntryDate, ItemID, Amount)
    SELECT 
        s.log_date, (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE data_source = 'AUTO_UTILITY_LPG_ACTUAL'), SUM(s.calculated_cost)
    FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id
    WHERE s.log_date BETWEEN @StartDate AND @EndDate AND m.is_active = 1 AND m.utility_type = 'LPG' 
      AND ((@Section = 'ALL' AND (m.production_line = 'ALL' OR m.production_line IS NULL)) OR (@Section != 'ALL' AND m.production_line = @Section))
    GROUP BY s.log_date;

    -- 2. Snapshot Data (เธ—เธตเน User เธเธ” Lock เนเธเนเธฅเนเธง)
    DECLARE @TbSnapshot TABLE (EntryDate DATE, ItemID INT, Amount DECIMAL(18,4));
    INSERT INTO @TbSnapshot (EntryDate, ItemID, Amount) 
    SELECT entry_date, item_id, actual_amount 
    FROM dbo.DAILY_PL_ENTRIES WITH (NOLOCK) 
    WHERE entry_date BETWEEN @StartDate AND @EndDate AND (@Section = 'ALL' OR section_name = @Section);

    -- 3. Merge Data (เธ–เนเธฒเธกเธต Snapshot เธเธฒเธ User เนเธซเนเธขเธถเธ” Snapshot เน€เธเนเธเธซเธฅเธฑเธ)
    DECLARE @FinalResult TABLE (ItemID INT, Amount FLOAT);
    INSERT INTO @FinalResult (ItemID, Amount) 
    SELECT 
        COALESCE(Snap.ItemID, Live.ItemID) as ItemID, 
        SUM(CASE WHEN Snap.Amount IS NOT NULL THEN Snap.Amount ELSE ISNULL(Live.Amount, 0) END) as TotalAmount 
    FROM @TbLiveCalc Live 
    FULL OUTER JOIN @TbSnapshot Snap ON Live.EntryDate = Snap.EntryDate AND Live.ItemID = Snap.ItemID 
    GROUP BY COALESCE(Snap.ItemID, Live.ItemID);

    -- 4. Final Output (Render Tree)
    ;WITH PL_Tree AS (
        SELECT id, item_name, account_code, item_type, data_source, row_order, 0 AS item_level, 
               CAST(RIGHT('00000' + CAST(row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX)) AS SortPath
        FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE parent_id IS NULL AND is_active = 1
        UNION ALL
        SELECT c.id, c.item_name, c.account_code, c.item_type, c.data_source, c.row_order, p.item_level + 1, 
               p.SortPath + '.' + CAST(RIGHT('00000' + CAST(c.row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX))
        FROM dbo.PL_STRUCTURE c WITH (NOLOCK) INNER JOIN PL_Tree p ON c.parent_id = p.id WHERE c.is_active = 1
    )
    SELECT 
        T.id AS item_id, T.account_code, T.item_name, T.item_type, T.data_source, T.item_level, 
        CAST(ISNULL((SELECT Amount FROM @FinalResult R WHERE R.ItemID = T.id), 0) AS FLOAT) AS actual_amount, 
        '' AS remark, 
        ISNULL((
            SELECT SUM(CAST(M.target_amount / NULLIF(M.working_days,0) AS FLOAT)) 
            FROM dbo.MONTHLY_PL_TARGETS M WITH (NOLOCK) 
            WHERE M.item_id = T.id AND M.section_name = @Section 
              AND DATEFROMPARTS(M.year_val, M.month_val, 1) >= DATEFROMPARTS(YEAR(@StartDate), MONTH(@StartDate), 1) 
              AND DATEFROMPARTS(M.year_val, M.month_val, 1) <= DATEFROMPARTS(YEAR(@EndDate), MONTH(@EndDate), 1)
        ) * (DATEDIFF(DAY, @StartDate, @EndDate) + 1), 0) AS daily_target
    FROM PL_Tree T 
    ORDER BY T.SortPath;
END

GO

-- === sp_GetPLStatement_Daily ===

-- 1. เนเธเนเนเธเธซเธเนเธฒ Statement เธฃเธฒเธขเธงเธฑเธ (sp_GetPLStatement_Daily)
ALTER PROCEDURE [dbo].[sp_GetPLStatement_Daily]
    @Year INT,
    @Month INT,
    @Section NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @DailyData TABLE ( DayVal INT, ItemID INT, ActualAmount FLOAT, TargetAmount FLOAT );

    INSERT INTO @DailyData (DayVal, ItemID, TargetAmount, ActualAmount)
    SELECT DAY(calendar_date), t.item_id, CASE WHEN t.working_days > 0 THEN (t.target_amount / t.working_days) ELSE 0 END, 0 FROM dbo.MONTHLY_PL_TARGETS t WITH (NOLOCK) JOIN dbo.MANPOWER_CALENDAR mc WITH (NOLOCK) ON mc.calendar_date BETWEEN DATEFROMPARTS(@Year, @Month, 1) AND EOMONTH(DATEFROMPARTS(@Year, @Month, 1)) AND mc.day_type NOT IN ('HOLIDAY', 'SUNDAY') WHERE t.year_val = @Year AND t.month_val = @Month AND (@Section = 'ALL' OR t.section_name = @Section);

    -- ๐”ฅ [FIXED] เธ”เธถเธเน€เธเธเธฒเธฐเธฃเธฒเธขเธเธฒเธฃ MANUAL เธเธฒเธเธ•เธฒเธฃเธฒเธ ENTRY เน€เธเธทเนเธญเธเนเธญเธเธเธฑเธเธขเธญเธ”เน€เธเธดเนเธฅ
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount)
    SELECT DAY(e.entry_date), e.item_id, SUM(e.actual_amount), 0 
    FROM dbo.DAILY_PL_ENTRIES e WITH (NOLOCK) 
    JOIN dbo.PL_STRUCTURE ps WITH (NOLOCK) ON e.item_id = ps.id
    WHERE YEAR(e.entry_date) = @Year AND MONTH(e.entry_date) = @Month AND (@Section = 'ALL' OR e.section_name = @Section)
      AND ps.data_source = 'MANUAL' 
    GROUP BY DAY(e.entry_date), e.item_id;

    -- [AUTO Queries]
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_STOCK'), SUM(st.quantity * CASE WHEN ISNULL(st.std_price_usd_snapshot, i.Price_USD) > 0 THEN (ISNULL(st.std_price_usd_snapshot, i.Price_USD) * ISNULL(cal.exchange_rate, 32.0)) ELSE ISNULL(st.std_price_snapshot, i.StandardPrice) END), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = st.ProductionDate WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND MONTH(st.ProductionDate) = @Month AND (@Section = 'ALL' OR l.production_line = @Section) AND i.sap_no LIKE '40%' GROUP BY DAY(st.ProductionDate);
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_LOGISTICS'), SUM(CASE WHEN ISNULL(i.CTN, 0) > 0 THEN (st.quantity / i.CTN) * ISNULL(cal.container_rate, 15500) ELSE 0 END), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = st.ProductionDate WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND MONTH(st.ProductionDate) = @Month AND (@Section = 'ALL' OR l.production_line = @Section) AND i.sap_no LIKE '40%' GROUP BY DAY(st.ProductionDate);
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_MAT'), ABS(SUM(st.quantity * ISNULL(st.std_cost_mat_snapshot, i.Cost_RM))), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id WHERE st.transaction_type = 'CONSUMPTION' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND MONTH(st.ProductionDate) = @Month AND (@Section = 'ALL' OR l.production_line = @Section) GROUP BY DAY(st.ProductionDate);
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_SCRAP'), ISNULL(ABS(SUM(st.quantity * ISNULL(NULLIF(st.total_cost_value, 0), i.Cost_Total))), 0), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id LEFT JOIN dbo.USERS u WITH (NOLOCK) ON st.created_by_user_id = u.id WHERE st.transaction_type = 'SCRAP' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND MONTH(st.ProductionDate) = @Month AND (@Section = 'ALL' OR l.production_line = @Section) AND (u.line NOT LIKE '%Team2%' OR u.line IS NULL) GROUP BY DAY(st.ProductionDate);
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(entry_date), CASE WHEN cost_type = 'DIRECT_LABOR' THEN (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_LABOR') WHEN cost_type = 'OVERTIME' THEN (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_LABOR_OT') END, SUM(cost_value), 0 FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK) WHERE YEAR(entry_date) = @Year AND MONTH(entry_date) = @Month AND cost_category = 'LABOR' AND cost_type IN ('DIRECT_LABOR', 'OVERTIME') AND (@Section = 'ALL' OR line = @Section) GROUP BY DAY(entry_date), cost_type;
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_OH_MACHINE'), SUM(st.quantity * ISNULL(st.std_cost_oh_machine_snapshot, i.Cost_OH_Machine)), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND MONTH(st.ProductionDate) = @Month AND (@Section = 'ALL' OR l.production_line = @Section) AND i.sap_no LIKE '40%' GROUP BY DAY(st.ProductionDate);
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(s.log_date), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_UTILITY_ACTUAL'), SUM(s.calculated_cost), 0 FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE YEAR(s.log_date) = @Year AND MONTH(s.log_date) = @Month AND m.is_active = 1 AND m.utility_type = 'ELECTRIC' AND m.meter_name != 'MDB' AND ((@Section = 'ALL' AND (m.production_line = 'ALL' OR m.production_line IS NULL)) OR (@Section != 'ALL' AND m.production_line = @Section)) GROUP BY DAY(s.log_date);
    INSERT INTO @DailyData (DayVal, ItemID, ActualAmount, TargetAmount) SELECT DAY(s.log_date), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_UTILITY_LPG_ACTUAL'), SUM(s.calculated_cost), 0 FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE YEAR(s.log_date) = @Year AND MONTH(s.log_date) = @Month AND m.is_active = 1 AND m.utility_type = 'LPG' AND ((@Section = 'ALL' AND (m.production_line = 'ALL' OR m.production_line IS NULL)) OR (@Section != 'ALL' AND m.production_line = @Section)) GROUP BY DAY(s.log_date);

    DECLARE @FinalAgg TABLE ( ItemID INT, D1_Act FLOAT, D1_Tgt FLOAT, D2_Act FLOAT, D2_Tgt FLOAT, D3_Act FLOAT, D3_Tgt FLOAT, D4_Act FLOAT, D4_Tgt FLOAT, D5_Act FLOAT, D5_Tgt FLOAT, D6_Act FLOAT, D6_Tgt FLOAT, D7_Act FLOAT, D7_Tgt FLOAT, D8_Act FLOAT, D8_Tgt FLOAT, D9_Act FLOAT, D9_Tgt FLOAT, D10_Act FLOAT, D10_Tgt FLOAT, D11_Act FLOAT, D11_Tgt FLOAT, D12_Act FLOAT, D12_Tgt FLOAT, D13_Act FLOAT, D13_Tgt FLOAT, D14_Act FLOAT, D14_Tgt FLOAT, D15_Act FLOAT, D15_Tgt FLOAT, D16_Act FLOAT, D16_Tgt FLOAT, D17_Act FLOAT, D17_Tgt FLOAT, D18_Act FLOAT, D18_Tgt FLOAT, D19_Act FLOAT, D19_Tgt FLOAT, D20_Act FLOAT, D20_Tgt FLOAT, D21_Act FLOAT, D21_Tgt FLOAT, D22_Act FLOAT, D22_Tgt FLOAT, D23_Act FLOAT, D23_Tgt FLOAT, D24_Act FLOAT, D24_Tgt FLOAT, D25_Act FLOAT, D25_Tgt FLOAT, D26_Act FLOAT, D26_Tgt FLOAT, D27_Act FLOAT, D27_Tgt FLOAT, D28_Act FLOAT, D28_Tgt FLOAT, D29_Act FLOAT, D29_Tgt FLOAT, D30_Act FLOAT, D30_Tgt FLOAT, D31_Act FLOAT, D31_Tgt FLOAT );
    INSERT INTO @FinalAgg SELECT ItemID, SUM(CASE WHEN DayVal=1 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=1 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=2 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=2 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=3 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=3 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=4 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=4 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=5 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=5 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=6 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=6 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=7 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=7 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=8 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=8 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=9 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=9 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=10 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=10 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=11 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=11 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=12 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=12 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=13 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=13 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=14 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=14 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=15 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=15 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=16 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=16 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=17 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=17 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=18 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=18 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=19 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=19 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=20 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=20 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=21 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=21 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=22 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=22 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=23 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=23 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=24 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=24 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=25 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=25 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=26 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=26 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=27 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=27 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=28 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=28 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=29 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=29 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=30 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=30 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN DayVal=31 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN DayVal=31 THEN TargetAmount ELSE 0 END) FROM @DailyData GROUP BY ItemID;

    ;WITH PL_Tree AS ( SELECT id, item_name, account_code, item_type, data_source, calculation_formula, parent_id, row_order, 0 AS item_level, CAST(RIGHT('00000' + CAST(row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX)) AS SortPath FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE parent_id IS NULL AND is_active = 1 UNION ALL SELECT c.id, c.item_name, c.account_code, c.item_type, c.data_source, c.calculation_formula, c.parent_id, c.row_order, p.item_level + 1, p.SortPath + '.' + CAST(RIGHT('00000' + CAST(c.row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX)) FROM dbo.PL_STRUCTURE c WITH (NOLOCK) INNER JOIN PL_Tree p ON c.parent_id = p.id WHERE c.is_active = 1 )
    SELECT T.id AS item_id, T.account_code, T.item_name, T.item_type, T.data_source, T.calculation_formula, T.item_level, T.parent_id, ISNULL(F.D1_Act, 0) AS d1_act, ISNULL(F.D1_Tgt, 0) AS d1_tgt, ISNULL(F.D2_Act, 0) AS d2_act, ISNULL(F.D2_Tgt, 0) AS d2_tgt, ISNULL(F.D3_Act, 0) AS d3_act, ISNULL(F.D3_Tgt, 0) AS d3_tgt, ISNULL(F.D4_Act, 0) AS d4_act, ISNULL(F.D4_Tgt, 0) AS d4_tgt, ISNULL(F.D5_Act, 0) AS d5_act, ISNULL(F.D5_Tgt, 0) AS d5_tgt, ISNULL(F.D6_Act, 0) AS d6_act, ISNULL(F.D6_Tgt, 0) AS d6_tgt, ISNULL(F.D7_Act, 0) AS d7_act, ISNULL(F.D7_Tgt, 0) AS d7_tgt, ISNULL(F.D8_Act, 0) AS d8_act, ISNULL(F.D8_Tgt, 0) AS d8_tgt, ISNULL(F.D9_Act, 0) AS d9_act, ISNULL(F.D9_Tgt, 0) AS d9_tgt, ISNULL(F.D10_Act, 0) AS d10_act, ISNULL(F.D10_Tgt, 0) AS d10_tgt, ISNULL(F.D11_Act, 0) AS d11_act, ISNULL(F.D11_Tgt, 0) AS d11_tgt, ISNULL(F.D12_Act, 0) AS d12_act, ISNULL(F.D12_Tgt, 0) AS d12_tgt, ISNULL(F.D13_Act, 0) AS d13_act, ISNULL(F.D13_Tgt, 0) AS d13_tgt, ISNULL(F.D14_Act, 0) AS d14_act, ISNULL(F.D14_Tgt, 0) AS d14_tgt, ISNULL(F.D15_Act, 0) AS d15_act, ISNULL(F.D15_Tgt, 0) AS d15_tgt, ISNULL(F.D16_Act, 0) AS d16_act, ISNULL(F.D16_Tgt, 0) AS d16_tgt, ISNULL(F.D17_Act, 0) AS d17_act, ISNULL(F.D17_Tgt, 0) AS d17_tgt, ISNULL(F.D18_Act, 0) AS d18_act, ISNULL(F.D18_Tgt, 0) AS d18_tgt, ISNULL(F.D19_Act, 0) AS d19_act, ISNULL(F.D19_Tgt, 0) AS d19_tgt, ISNULL(F.D20_Act, 0) AS d20_act, ISNULL(F.D20_Tgt, 0) AS d20_tgt, ISNULL(F.D21_Act, 0) AS d21_act, ISNULL(F.D21_Tgt, 0) AS d21_tgt, ISNULL(F.D22_Act, 0) AS d22_act, ISNULL(F.D22_Tgt, 0) AS d22_tgt, ISNULL(F.D23_Act, 0) AS d23_act, ISNULL(F.D23_Tgt, 0) AS d23_tgt, ISNULL(F.D24_Act, 0) AS d24_act, ISNULL(F.D24_Tgt, 0) AS d24_tgt, ISNULL(F.D25_Act, 0) AS d25_act, ISNULL(F.D25_Tgt, 0) AS d25_tgt, ISNULL(F.D26_Act, 0) AS d26_act, ISNULL(F.D26_Tgt, 0) AS d26_tgt, ISNULL(F.D27_Act, 0) AS d27_act, ISNULL(F.D27_Tgt, 0) AS d27_tgt, ISNULL(F.D28_Act, 0) AS d28_act, ISNULL(F.D28_Tgt, 0) AS d28_tgt, ISNULL(F.D29_Act, 0) AS d29_act, ISNULL(F.D29_Tgt, 0) AS d29_tgt, ISNULL(F.D30_Act, 0) AS d30_act, ISNULL(F.D30_Tgt, 0) AS d30_tgt, ISNULL(F.D31_Act, 0) AS d31_act, ISNULL(F.D31_Tgt, 0) AS d31_tgt FROM PL_Tree T LEFT JOIN @FinalAgg F ON T.id = F.ItemID ORDER BY T.SortPath;
END

GO

-- === sp_GetPLStatement_Yearly ===

-- 2. เนเธเนเนเธเธซเธเนเธฒ Statement เธฃเธฒเธขเธเธต (sp_GetPLStatement_Yearly)
ALTER PROCEDURE [dbo].[sp_GetPLStatement_Yearly]
    @Year INT,
    @Section NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MonthlyData TABLE ( MonthVal INT, ItemID INT, ActualAmount FLOAT, TargetAmount FLOAT );

    INSERT INTO @MonthlyData (MonthVal, ItemID, TargetAmount, ActualAmount)
    SELECT month_val, item_id, SUM(target_amount), 0 FROM dbo.MONTHLY_PL_TARGETS WITH (NOLOCK) WHERE year_val = @Year AND (@Section = 'ALL' OR section_name = @Section) GROUP BY month_val, item_id;

    -- ๐”ฅ [FIXED] เธ”เธถเธเน€เธเธเธฒเธฐเธฃเธฒเธขเธเธฒเธฃ MANUAL เธเธฒเธเธ•เธฒเธฃเธฒเธ ENTRY เน€เธเธทเนเธญเธเนเธญเธเธเธฑเธเธขเธญเธ”เน€เธเธดเนเธฅ
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount)
    SELECT MONTH(e.entry_date), e.item_id, SUM(e.actual_amount), 0 
    FROM dbo.DAILY_PL_ENTRIES e WITH (NOLOCK) 
    JOIN dbo.PL_STRUCTURE ps WITH (NOLOCK) ON e.item_id = ps.id
    WHERE YEAR(e.entry_date) = @Year AND (@Section = 'ALL' OR e.section_name = @Section)
      AND ps.data_source = 'MANUAL'
    GROUP BY MONTH(e.entry_date), e.item_id;

    -- [AUTO Queries]
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_STOCK'), SUM(st.quantity * CASE WHEN ISNULL(st.std_price_usd_snapshot, i.Price_USD) > 0 THEN (ISNULL(st.std_price_usd_snapshot, i.Price_USD) * ISNULL(cal.exchange_rate, 32.0)) ELSE ISNULL(st.std_price_snapshot, i.StandardPrice) END), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = st.ProductionDate WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND (@Section = 'ALL' OR l.production_line = @Section) AND i.sap_no LIKE '40%' GROUP BY MONTH(st.ProductionDate);
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_LOGISTICS'), SUM(CASE WHEN ISNULL(i.CTN, 0) > 0 THEN (st.quantity / i.CTN) * ISNULL(cal.container_rate, 15500) ELSE 0 END), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = st.ProductionDate WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND (@Section = 'ALL' OR l.production_line = @Section) AND i.sap_no LIKE '40%' GROUP BY MONTH(st.ProductionDate);
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_MAT'), ABS(SUM(st.quantity * ISNULL(st.std_cost_mat_snapshot, (ISNULL(i.Cost_RM,0)+ISNULL(i.Cost_PKG,0)+ISNULL(i.Cost_SUB,0))))), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id WHERE st.transaction_type = 'CONSUMPTION' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND (@Section = 'ALL' OR l.production_line = @Section) GROUP BY MONTH(st.ProductionDate);
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_SCRAP'), ISNULL(ABS(SUM(st.quantity * ISNULL(NULLIF(st.total_cost_value, 0), i.Cost_Total))), 0), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.from_location_id = l.location_id LEFT JOIN dbo.USERS u WITH (NOLOCK) ON st.created_by_user_id = u.id WHERE st.transaction_type = 'SCRAP' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND (@Section = 'ALL' OR l.production_line = @Section) AND (u.line NOT LIKE '%Team2%' OR u.line IS NULL) GROUP BY MONTH(st.ProductionDate);
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(entry_date), CASE WHEN cost_type = 'DIRECT_LABOR' THEN (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_LABOR') WHEN cost_type = 'OVERTIME' THEN (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_LABOR_OT') END, SUM(cost_value), 0 FROM dbo.MES_MANUAL_DAILY_COSTS WITH (NOLOCK) WHERE YEAR(entry_date) = @Year AND cost_category = 'LABOR' AND cost_type IN ('DIRECT_LABOR', 'OVERTIME') AND (@Section = 'ALL' OR line = @Section) GROUP BY MONTH(entry_date), cost_type;
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(st.ProductionDate), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_OH_MACHINE'), SUM(st.quantity * ISNULL(st.std_cost_oh_machine_snapshot, i.Cost_OH_Machine)), 0 FROM dbo.STOCK_TRANSACTIONS st WITH (NOLOCK) JOIN dbo.ITEMS i WITH (NOLOCK) ON st.parameter_id = i.item_id LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON st.to_location_id = l.location_id WHERE st.transaction_type = 'PRODUCTION_FG' AND ISNULL(st.is_reversed, 0) = 0 AND YEAR(st.ProductionDate) = @Year AND (@Section = 'ALL' OR l.production_line = @Section) AND i.sap_no LIKE '40%' GROUP BY MONTH(st.ProductionDate);
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(s.log_date), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_UTILITY_ACTUAL'), SUM(s.calculated_cost), 0 FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE YEAR(s.log_date) = @Year AND m.is_active = 1 AND m.utility_type = 'ELECTRIC' AND m.meter_name != 'MDB' AND ((@Section = 'ALL' AND (m.production_line = 'ALL' OR m.production_line IS NULL)) OR (@Section != 'ALL' AND m.production_line = @Section)) GROUP BY MONTH(s.log_date);
    INSERT INTO @MonthlyData (MonthVal, ItemID, ActualAmount, TargetAmount) SELECT MONTH(s.log_date), (SELECT TOP 1 id FROM dbo.PL_STRUCTURE WHERE data_source = 'AUTO_UTILITY_LPG_ACTUAL'), SUM(s.calculated_cost), 0 FROM dbo.UTILITY_HOURLY_SUMMARY s WITH (NOLOCK) JOIN dbo.UTILITY_METERS m WITH (NOLOCK) ON s.meter_id = m.meter_id WHERE YEAR(s.log_date) = @Year AND m.is_active = 1 AND m.utility_type = 'LPG' AND ((@Section = 'ALL' AND (m.production_line = 'ALL' OR m.production_line IS NULL)) OR (@Section != 'ALL' AND m.production_line = @Section)) GROUP BY MONTH(s.log_date);

    DECLARE @FinalAgg TABLE ( ItemID INT, M1_Act FLOAT, M1_Tgt FLOAT, M2_Act FLOAT, M2_Tgt FLOAT, M3_Act FLOAT, M3_Tgt FLOAT, M4_Act FLOAT, M4_Tgt FLOAT, M5_Act FLOAT, M5_Tgt FLOAT, M6_Act FLOAT, M6_Tgt FLOAT, M7_Act FLOAT, M7_Tgt FLOAT, M8_Act FLOAT, M8_Tgt FLOAT, M9_Act FLOAT, M9_Tgt FLOAT, M10_Act FLOAT, M10_Tgt FLOAT, M11_Act FLOAT, M11_Tgt FLOAT, M12_Act FLOAT, M12_Tgt FLOAT );
    INSERT INTO @FinalAgg SELECT ItemID, SUM(CASE WHEN MonthVal = 1 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 1 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 2 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 2 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 3 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 3 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 4 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 4 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 5 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 5 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 6 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 6 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 7 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 7 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 8 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 8 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 9 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 9 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 10 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 10 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 11 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 11 THEN TargetAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 12 THEN ActualAmount ELSE 0 END), SUM(CASE WHEN MonthVal = 12 THEN TargetAmount ELSE 0 END) FROM @MonthlyData GROUP BY ItemID;

    ;WITH PL_Tree AS ( SELECT id, item_name, account_code, item_type, data_source, calculation_formula, parent_id, row_order, 0 AS item_level, CAST(RIGHT('00000' + CAST(row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX)) AS SortPath FROM dbo.PL_STRUCTURE WITH (NOLOCK) WHERE parent_id IS NULL AND is_active = 1 UNION ALL SELECT c.id, c.item_name, c.account_code, c.item_type, c.data_source, c.calculation_formula, c.parent_id, c.row_order, p.item_level + 1, p.SortPath + '.' + CAST(RIGHT('00000' + CAST(c.row_order AS VARCHAR(20)), 5) AS VARCHAR(MAX)) FROM dbo.PL_STRUCTURE c WITH (NOLOCK) INNER JOIN PL_Tree p ON c.parent_id = p.id WHERE c.is_active = 1 )
    SELECT T.id AS item_id, T.account_code, T.item_name, T.item_type, T.data_source, T.calculation_formula, T.item_level, T.parent_id, ISNULL(F.M1_Act, 0) AS m1_act, ISNULL(F.M1_Tgt, 0) AS m1_tgt, ISNULL(F.M2_Act, 0) AS m2_act, ISNULL(F.M2_Tgt, 0) AS m2_tgt, ISNULL(F.M3_Act, 0) AS m3_act, ISNULL(F.M3_Tgt, 0) AS m3_tgt, ISNULL(F.M4_Act, 0) AS m4_act, ISNULL(F.M4_Tgt, 0) AS m4_tgt, ISNULL(F.M5_Act, 0) AS m5_act, ISNULL(F.M5_Tgt, 0) AS m5_tgt, ISNULL(F.M6_Act, 0) AS m6_act, ISNULL(F.M6_Tgt, 0) AS m6_tgt, ISNULL(F.M7_Act, 0) AS m7_act, ISNULL(F.M7_Tgt, 0) AS m7_tgt, ISNULL(F.M8_Act, 0) AS m8_act, ISNULL(F.M8_Tgt, 0) AS m8_tgt, ISNULL(F.M9_Act, 0) AS m9_act, ISNULL(F.M9_Tgt, 0) AS m9_tgt, ISNULL(F.M10_Act, 0) AS m10_act, ISNULL(F.M10_Tgt, 0) AS m10_tgt, ISNULL(F.M11_Act, 0) AS m11_act, ISNULL(F.M11_Tgt, 0) AS m11_tgt, ISNULL(F.M12_Act, 0) AS m12_act, ISNULL(F.M12_Tgt, 0) AS m12_tgt FROM PL_Tree T LEFT JOIN @FinalAgg F ON T.id = F.ItemID ORDER BY T.SortPath;
END

GO

-- === sp_UpdatePlanCarryOver ===
ALTER PROCEDURE [dbo].[sp_UpdatePlanCarryOver]
    @StartDate DATE,
    @EndDate DATE
AS
BEGIN
    SET NOCOUNT ON;

    SELECT 
        CAST(DATEADD(HOUR, -8, transaction_timestamp) AS DATE) AS ActualDate,
        l.production_line AS ActualLine,
        CASE WHEN DATEPART(HOUR, DATEADD(HOUR, -8, transaction_timestamp)) < 12 THEN 'DAY' ELSE 'NIGHT' END AS ActualShift,
        parameter_id AS ActualItemId,
        SUM(quantity) as ActualQty
    INTO #ActualSummary
    FROM dbo.STOCK_TRANSACTIONS t WITH (NOLOCK)
    JOIN dbo.LOCATIONS l WITH (NOLOCK) ON t.to_location_id = l.location_id
    WHERE t.transaction_type = 'PRODUCTION_FG' AND ISNULL(t.is_reversed, 0) = 0
      AND t.transaction_timestamp >= DATEADD(DAY, -2, @StartDate)
    GROUP BY CAST(DATEADD(HOUR, -8, transaction_timestamp) AS DATE), l.production_line, 
             CASE WHEN DATEPART(HOUR, DATEADD(HOUR, -8, transaction_timestamp)) < 12 THEN 'DAY' ELSE 'NIGHT' END, parameter_id;

    SELECT DISTINCT item_id, line 
    INTO #ActiveItems
    FROM (
        SELECT item_id, line FROM dbo.PRODUCTION_PLANS WITH (NOLOCK) WHERE plan_date BETWEEN @StartDate AND @EndDate
        UNION
        SELECT ActualItemId, ActualLine FROM #ActualSummary WHERE ActualDate BETWEEN @StartDate AND @EndDate
    ) x;

    SELECT 
        c.calendar_date as p_date,
        s.ShiftName as p_shift,
        ai.line as p_line,
        ai.item_id as p_item,
        CASE WHEN s.ShiftName = 'DAY' THEN 1 ELSE 2 END as shift_order
    INTO #FullSchedule
    FROM dbo.MANPOWER_CALENDAR c WITH (NOLOCK)
    CROSS JOIN (SELECT 'DAY' as ShiftName UNION SELECT 'NIGHT') s
    CROSS JOIN #ActiveItems ai
    WHERE c.calendar_date >= @StartDate AND c.calendar_date <= @EndDate;

    SELECT 
        fs.p_date, fs.p_shift, fs.p_line, fs.p_item, fs.shift_order,
        ISNULL(p.plan_id, 0) as plan_id,
        ISNULL(p.original_planned_quantity, 0) as original_qty,
        ISNULL(a.ActualQty, 0) as actual_qty
    INTO #CalcQueue
    FROM #FullSchedule fs
    LEFT JOIN dbo.PRODUCTION_PLANS p WITH (NOLOCK) ON fs.p_date = p.plan_date AND fs.p_line = p.line AND fs.p_shift = p.shift AND fs.p_item = p.item_id
    LEFT JOIN #ActualSummary a ON fs.p_date = a.ActualDate AND fs.p_line = a.ActualLine AND fs.p_shift = a.ActualShift AND fs.p_item = a.ActualItemId;

    SELECT 
        p_date, p_shift, p_line, p_item, shift_order, plan_id, original_qty, actual_qty,
        ISNULL(SUM(original_qty - actual_qty) OVER (
            PARTITION BY p_line, p_item 
            ORDER BY p_date, shift_order 
            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
        ), 0) AS carry_over_quantity
    INTO #CalcQueue_WithBacklog
    FROM #CalcQueue;
    
    UPDATE p
    SET carry_over_quantity = q.carry_over_quantity,
        updated_at = GETDATE(),
        updated_by = 'System_RunningBalance_WF'
    FROM dbo.PRODUCTION_PLANS p
    JOIN #CalcQueue_WithBacklog q ON p.plan_id = q.plan_id
    WHERE q.plan_id > 0;

    INSERT INTO dbo.PRODUCTION_PLANS (plan_date, line, shift, item_id, original_planned_quantity, carry_over_quantity, note, created_at, updated_by)
    SELECT p_date, p_line, p_shift, p_item, 0, carry_over_quantity, 'Auto C/O (Bridge)', GETDATE(), 'System_RunningBalance_WF'
    FROM #CalcQueue_WithBacklog
    WHERE plan_id = 0 AND (carry_over_quantity <> 0 OR actual_qty > 0);

    DROP TABLE #ActualSummary;
    DROP TABLE #ActiveItems;
    DROP TABLE #FullSchedule;
    DROP TABLE #CalcQueue;
    DROP TABLE #CalcQueue_WithBacklog;
END
GO


