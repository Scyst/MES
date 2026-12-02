-- Patch 5 OEE SPs to exclude reversed transactions (ISNULL(t.is_reversed, 0) = 0)
-- === sp_CalculateOEE_Dashboard_LineChart ===
ALTER PROCEDURE [dbo].[sp_CalculateOEE_Dashboard_LineChart]
    @StartDate DATE,
    @EndDate DATE,
    @Line NVARCHAR(50) = NULL,
    @Model NVARCHAR(100) = NULL,
    @MachineId INT = NULL,
    @Team NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @CurrentDateTime DATETIME = GETDATE();
    DECLARE @IsToday BIT = 0;
    IF @StartDate <= CAST(@CurrentDateTime AS DATE) AND @EndDate >= CAST(@CurrentDateTime AS DATE)
    BEGIN
        SET @IsToday = 1;
    END
    DECLARE @ProductionDayStartToday DATETIME = DATEADD(HOUR, 8, CAST( CAST(DATEADD(HOUR, -8, @CurrentDateTime) AS DATE) AS DATETIME) );
    
    WITH 
    DailyMetrics AS (
        SELECT 
            c.calendar_date AS LogDate, 
            ISNULL(SUM(
                CASE WHEN s.end_time >= s.start_time THEN DATEDIFF(MINUTE, s.start_time, s.end_time) 
                ELSE DATEDIFF(MINUTE, s.start_time, s.end_time) + 1440 END 
                - s.planned_break_minutes
            ), 0) AS PlannedMinutes
        FROM dbo.MANPOWER_CALENDAR c WITH (NOLOCK)
        LEFT JOIN dbo.LINE_SCHEDULES s WITH (NOLOCK) ON s.is_active = 1 AND (@Line IS NULL OR s.line = @Line)
        WHERE c.calendar_date BETWEEN @StartDate AND @EndDate
        GROUP BY c.calendar_date
    ),
    DailyDowntime AS (
        SELECT
            CAST(DATEADD(HOUR, -8, stop_begin) AS DATE) as log_date, 
            ISNULL(SUM(duration), 0) AS DowntimeMinutes
        FROM dbo.STOP_CAUSES WITH (NOLOCK)
        WHERE CAST(DATEADD(HOUR, -8, stop_begin) AS DATE) BETWEEN @StartDate AND @EndDate 
          AND (@Line IS NULL OR line = @Line)
        GROUP BY CAST(DATEADD(HOUR, -8, stop_begin) AS DATE)
    ),
    DailyProduction AS (
        SELECT
            CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) as LogDate, 
            SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END) AS GoodCount,
            SUM(t.quantity) AS TotalCount,
            SUM(t.quantity * (60.0 / NULLIF(r.planned_output, 0))) AS IdealRunTimeMinutes
        FROM dbo.STOCK_TRANSACTIONS t WITH (NOLOCK)
        JOIN dbo.LOCATIONS l WITH (NOLOCK) ON t.to_location_id = l.location_id 
        CROSS APPLY (
            SELECT TOP 1 r2.planned_output
            FROM dbo.MANUFACTURING_ROUTES r2 WITH (NOLOCK)
            WHERE r2.item_id = t.parameter_id AND r2.line = l.production_line
              AND (@Model IS NULL OR r2.model = @Model)
        ) r
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE
            CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) BETWEEN @StartDate AND @EndDate 
            AND t.transaction_type LIKE 'PRODUCTION_%' AND ISNULL(t.is_reversed, 0) = 0 AND r.planned_output > 0
            AND (@Line IS NULL OR l.production_line = @Line) AND (@MachineId IS NULL OR t.machine_id = @MachineId)
            AND (@Team IS NULL OR u.team_group = @Team OR t.notes LIKE '%[[]TEAM_OVERRIDE: ' + @Team + ']%')
        GROUP BY CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE) 
    )
    SELECT
        c.calendar_date AS [date], 
        ISNULL(dm.PlannedMinutes, 0) AS PlannedMinutes, 
        ISNULL(dd.DowntimeMinutes, 0) AS DowntimeMinutes, 
        ISNULL(dp.IdealRunTimeMinutes, 0) AS IdealRunTimeMinutes, 
        ISNULL(dp.GoodCount, 0) AS GoodCount, 
        ISNULL(dp.TotalCount, 0) AS TotalCount,
        CAST(ISNULL(a.Availability, 0) AS DECIMAL(5, 1)) AS availability,
        CAST(ISNULL(p.Performance, 0) AS DECIMAL(5, 1)) AS performance,
        CAST(ISNULL(q.Quality, 0) AS DECIMAL(5, 1)) AS quality,
        CAST(ISNULL(a.Availability / 100.0 * p.Performance / 100.0 * q.Quality / 100.0 * 100.0, 0) AS DECIMAL(5, 1)) AS oee
    INTO #Results_Prod
    FROM dbo.MANPOWER_CALENDAR c WITH (NOLOCK)
    LEFT JOIN DailyMetrics dm ON c.calendar_date = dm.LogDate
    LEFT JOIN DailyDowntime dd ON c.calendar_date = dd.log_date
    LEFT JOIN DailyProduction dp ON c.calendar_date = dp.LogDate
    CROSS APPLY (SELECT CASE WHEN dm.PlannedMinutes > 0 THEN (dm.PlannedMinutes - ISNULL(dd.DowntimeMinutes, 0)) / dm.PlannedMinutes * 100.0 ELSE 0 END AS Availability) a
    CROSS APPLY (SELECT CASE WHEN (dm.PlannedMinutes - ISNULL(dd.DowntimeMinutes, 0)) > 0 THEN CASE WHEN (dp.IdealRunTimeMinutes / (dm.PlannedMinutes - ISNULL(dd.DowntimeMinutes, 0))) * 100.0 > 100.0 THEN 100.0 ELSE (dp.IdealRunTimeMinutes / (dm.PlannedMinutes - ISNULL(dd.DowntimeMinutes, 0))) * 100.0 END ELSE 0 END AS Performance) p
    CROSS APPLY (SELECT CASE WHEN dp.TotalCount > 0 THEN (dp.GoodCount / dp.TotalCount) * 100.0 ELSE 0 END AS Quality) q
    WHERE c.calendar_date BETWEEN @StartDate AND @EndDate;

    IF @IsToday = 1
    BEGIN
        DECLARE @TotalPlannedMinutesToday FLOAT;
        DECLARE @TotalGrossMinutesToday FLOAT;
        SELECT 
            @TotalPlannedMinutesToday = ISNULL(SUM(CASE WHEN s.end_time >= s.start_time THEN DATEDIFF(MINUTE, s.start_time, s.end_time) ELSE DATEDIFF(MINUTE, s.start_time, s.end_time) + 1440 END - s.planned_break_minutes), 0),
            @TotalGrossMinutesToday = ISNULL(SUM(CASE WHEN s.end_time >= s.start_time THEN DATEDIFF(MINUTE, s.start_time, s.end_time) ELSE DATEDIFF(MINUTE, s.start_time, s.end_time) + 1440 END), 1)
        FROM dbo.LINE_SCHEDULES s WITH (NOLOCK) WHERE s.is_active = 1 AND (@Line IS NULL OR s.line = @Line);

        DECLARE @ElapsedMinutesSinceStart FLOAT = DATEDIFF(MINUTE, @ProductionDayStartToday, @CurrentDateTime);
        IF @ElapsedMinutesSinceStart < 0 SET @ElapsedMinutesSinceStart = 0;
        
        DECLARE @ElapsedFraction FLOAT = @ElapsedMinutesSinceStart / 1440.0; -- [FIXED] Changed from @TotalGrossMinutesToday to 1440.0
        IF @ElapsedFraction > 1.0 SET @ElapsedFraction = 1.0;
        
        DECLARE @RT_PlannedMinutes FLOAT = @TotalPlannedMinutesToday * @ElapsedFraction;
        
        DECLARE @RT_DowntimeMinutes FLOAT;
        SELECT @RT_DowntimeMinutes = ISNULL(SUM(duration), 0)
        FROM dbo.STOP_CAUSES WITH (NOLOCK)
        WHERE stop_end <= @CurrentDateTime AND CAST(DATEADD(HOUR, -8, stop_begin) AS DATE) = CAST(@CurrentDateTime AS DATE) AND (@Line IS NULL OR line = @Line);

        DECLARE @RT_RunTimeMinutes FLOAT = @RT_PlannedMinutes - @RT_DowntimeMinutes;
        IF @RT_RunTimeMinutes < 0 SET @RT_RunTimeMinutes = 0;
        
        DECLARE @RT_GoodCount FLOAT, @RT_TotalCount FLOAT, @RT_IdealRunTimeMinutes FLOAT;
        SELECT
            @RT_GoodCount = ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END), 0),
            @RT_TotalCount = ISNULL(SUM(t.quantity), 0),
            @RT_IdealRunTimeMinutes = ISNULL(SUM(t.quantity * (60.0 / NULLIF(r.planned_output, 0))), 0)
        FROM dbo.STOCK_TRANSACTIONS t WITH (NOLOCK)
        JOIN dbo.LOCATIONS l WITH (NOLOCK) ON t.to_location_id = l.location_id
        CROSS APPLY (
            SELECT TOP 1 r2.planned_output
            FROM dbo.MANUFACTURING_ROUTES r2 WITH (NOLOCK)
            WHERE r2.item_id = t.parameter_id AND r2.line = l.production_line
              AND (@Model IS NULL OR r2.model = @Model)
        ) r
        LEFT JOIN dbo.USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
        WHERE t.transaction_timestamp >= @ProductionDayStartToday AND t.transaction_timestamp < @CurrentDateTime AND t.transaction_type LIKE 'PRODUCTION_%' AND ISNULL(t.is_reversed, 0) = 0 AND r.planned_output > 0 AND (@Line IS NULL OR l.production_line = @Line) AND (@MachineId IS NULL OR t.machine_id = @MachineId)
        AND (@Team IS NULL OR u.team_group = @Team OR t.notes LIKE '%[[]TEAM_OVERRIDE: ' + @Team + ']%');
            
        DECLARE @RT_Availability FLOAT = CASE WHEN @RT_PlannedMinutes > 0 THEN (@RT_RunTimeMinutes / @RT_PlannedMinutes) * 100.0 ELSE 0 END;
        DECLARE @RT_Performance FLOAT = CASE WHEN @RT_RunTimeMinutes > 0 THEN (@RT_IdealRunTimeMinutes / @RT_RunTimeMinutes) * 100.0 ELSE 0 END;
        DECLARE @RT_Quality FLOAT = CASE WHEN @RT_TotalCount > 0 THEN (@RT_GoodCount / @RT_TotalCount) * 100.0 ELSE 0 END;
        IF @RT_Performance > 100 SET @RT_Performance = 100;
        DECLARE @RT_OEE FLOAT = (@RT_Availability / 100.0) * (@RT_Performance / 100.0) * (@RT_Quality / 100.0) * 100.0;
        
        UPDATE #Results_Prod
        SET availability = @RT_Availability, performance = @RT_Performance, quality = @RT_Quality, oee = @RT_OEE
        WHERE [date] = CAST(@CurrentDateTime AS DATE);
    END
    
    SELECT [date], availability, performance, quality, oee FROM #Results_Prod ORDER BY [date];
    DROP TABLE #Results_Prod;
END
GO

-- === sp_CalculateOEE_Dashboard_PieChart ===
ALTER PROCEDURE [dbo].[sp_CalculateOEE_Dashboard_PieChart]
    @StartDate DATE,
    @EndDate DATE,
    @Line NVARCHAR(50) = NULL,
    @Model NVARCHAR(100) = NULL,
    @MachineId INT = NULL,
    @Team NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @CurrentDateTime DATETIME = GETDATE();
    DECLARE @Today DATE = CAST(@CurrentDateTime AS DATE);
    DECLARE @IsTodayIncluded BIT = 0;
    IF @EndDate = @Today AND @StartDate <= @Today SET @IsTodayIncluded = 1;
    DECLARE @ProductionDayStartToday DATETIME = DATEADD(HOUR, 8, CAST( CAST(DATEADD(HOUR, -8, @CurrentDateTime) AS DATE) AS DATETIME) );

    DECLARE @Agg_GoodCount FLOAT = 0, @Agg_HoldCount FLOAT = 0, @Agg_ScrapCount FLOAT = 0, @Agg_IdealRunTimeMinutes FLOAT = 0;
    
    SELECT
        @Agg_GoodCount = ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END), 0),
        @Agg_HoldCount = ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_HOLD' THEN t.quantity ELSE 0 END), 0),
        @Agg_ScrapCount = ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_SCRAP' THEN t.quantity ELSE 0 END), 0),
        @Agg_IdealRunTimeMinutes = ISNULL(SUM(CASE WHEN r.planned_output > 0 THEN t.quantity * (60.0 / r.planned_output) ELSE 0 END), 0)
    FROM dbo.STOCK_TRANSACTIONS t
    LEFT JOIN dbo.LOCATIONS l ON t.to_location_id = l.location_id
    OUTER APPLY (
        SELECT TOP 1 r2.planned_output
        FROM dbo.MANUFACTURING_ROUTES r2 WITH (NOLOCK)
        WHERE r2.item_id = t.parameter_id AND r2.line = l.production_line
          AND (@Model IS NULL OR r2.model = @Model)
    ) r
    LEFT JOIN dbo.USERS u ON t.created_by_user_id = u.id
    WHERE t.transaction_timestamp >= DATEADD(HOUR, 8, CAST(@StartDate AS DATETIME)) 
      AND t.transaction_timestamp < DATEADD(HOUR, 8, DATEADD(DAY, 1, CAST(@EndDate AS DATETIME)))
      AND (@IsTodayIncluded = 0 OR t.transaction_timestamp <= @CurrentDateTime) AND t.transaction_type LIKE 'PRODUCTION_%' AND ISNULL(t.is_reversed, 0) = 0
      AND (@Line IS NULL OR l.production_line = @Line) AND (@Model IS NULL OR r.planned_output IS NOT NULL) AND (@MachineId IS NULL OR t.machine_id = @MachineId)
      AND (@Team IS NULL OR u.team_group = @Team OR t.notes LIKE '%[[]TEAM_OVERRIDE: ' + @Team + ']%');

    DECLARE @TotalPlannedMinutes FLOAT = 0;
    DECLARE @TotalGrossMinutes FLOAT = 1;
    
    SELECT 
        @TotalPlannedMinutes = ISNULL(SUM(CASE WHEN s.end_time >= s.start_time THEN DATEDIFF(MINUTE, s.start_time, s.end_time) ELSE DATEDIFF(MINUTE, s.start_time, s.end_time) + 1440 END - s.planned_break_minutes), 0),
        @TotalGrossMinutes = ISNULL(SUM(CASE WHEN s.end_time >= s.start_time THEN DATEDIFF(MINUTE, s.start_time, s.end_time) ELSE DATEDIFF(MINUTE, s.start_time, s.end_time) + 1440 END), 1)
    FROM dbo.LINE_SCHEDULES s WHERE s.is_active = 1 AND (@Line IS NULL OR s.line = @Line);

    DECLARE @TotalDays FLOAT = 0;
    IF @IsTodayIncluded = 1
    BEGIN
        DECLARE @ElapsedMinutesSinceStart FLOAT = DATEDIFF(MINUTE, @ProductionDayStartToday, @CurrentDateTime);
        IF @ElapsedMinutesSinceStart < 0 SET @ElapsedMinutesSinceStart = 0;
        DECLARE @ElapsedFraction FLOAT = @ElapsedMinutesSinceStart / 1440.0; -- [FIXED] Changed from @TotalGrossMinutes to 1440.0
        IF @ElapsedFraction > 1.0 SET @ElapsedFraction = 1.0;
        
        SET @TotalDays = DATEDIFF(DAY, @StartDate, @Today) + @ElapsedFraction;
    END
    ELSE
    BEGIN
        SET @TotalDays = DATEDIFF(DAY, @StartDate, @EndDate) + 1.0;
    END
    
    IF @TotalDays < 0 SET @TotalDays = 0;
    SET @TotalPlannedMinutes = @TotalPlannedMinutes * @TotalDays;

    DECLARE @TotalDowntimeMinutes FLOAT = 0;
    SELECT @TotalDowntimeMinutes = ISNULL(SUM(duration), 0)
    FROM dbo.STOP_CAUSES
    WHERE stop_begin >= DATEADD(HOUR, 8, CAST(@StartDate AS DATETIME))
      AND stop_end <= (CASE WHEN @IsTodayIncluded=1 THEN @CurrentDateTime ELSE DATEADD(HOUR, 8, DATEADD(DAY, 1, CAST(@EndDate AS DATETIME))) END)
      AND (@Line IS NULL OR line = @Line);

    DECLARE @RunTimeMinutes FLOAT = @TotalPlannedMinutes - @TotalDowntimeMinutes;
    IF @RunTimeMinutes < 0 SET @RunTimeMinutes = 0;

    DECLARE @TotalDefects FLOAT = @Agg_HoldCount + @Agg_ScrapCount;
    DECLARE @TotalCount FLOAT = @Agg_GoodCount + @TotalDefects;

    DECLARE @Availability FLOAT = CASE WHEN @TotalPlannedMinutes > 0 THEN (@RunTimeMinutes / @TotalPlannedMinutes) * 100.0 ELSE 0 END;
    DECLARE @Performance FLOAT = CASE WHEN @RunTimeMinutes > 0 THEN (@Agg_IdealRunTimeMinutes / @RunTimeMinutes) * 100.0 ELSE 0 END;
    DECLARE @Quality FLOAT = CASE WHEN @TotalCount > 0 THEN (@Agg_GoodCount / @TotalCount) * 100.0 ELSE 0 END;
    
    IF @Performance > 100 SET @Performance = 100;
    DECLARE @OEE FLOAT = (@Availability / 100.0) * (@Performance / 100.0) * (@Quality / 100.0) * 100.0;

    DECLARE @TargetQty FLOAT = 0;
    IF @Agg_IdealRunTimeMinutes > 0
    BEGIN
        SET @TargetQty = @TotalCount * (@RunTimeMinutes / @Agg_IdealRunTimeMinutes);
    END

    SELECT 
        @Availability AS Availability, @Performance AS Performance, @Quality AS Quality, @OEE AS OEE,
        @TotalPlannedMinutes AS PlannedTime, @TotalDowntimeMinutes AS Downtime, @RunTimeMinutes AS Runtime,
        @Agg_GoodCount AS FG, @Agg_HoldCount AS Hold, @Agg_ScrapCount AS Scrap,
        @TotalDefects AS Defects, @TotalCount AS ActualOutput, 
        @TargetQty AS TargetQty,
        @Agg_IdealRunTimeMinutes AS TotalTheoreticalMinutes;
END
GO

-- === sp_CalculateOEE_Hourly_Trend ===
ALTER PROCEDURE [dbo].[sp_CalculateOEE_Hourly_Trend]
    @TargetDate DATE, -- เนเธเนเธงเธฑเธเธ—เธตเน endDate เธเธฒเธ Filter
    @Line NVARCHAR(50) = NULL,
    @Model NVARCHAR(100) = NULL,
    @MachineId INT = NULL,
    @Team NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- === [NEW] Logic เธ•เธฃเธงเธเธชเธญเธ Anchor Time ===
    DECLARE @AnchorTime DATETIME;
    DECLARE @IsToday BIT = 0;
    -- [FIXED] เธเธฑเธเธเธณเธเธงเธเนเธฅเธเนเธ—เธตเน Active เน€เธเธทเนเธญเนเธเธเธนเธ“เธเธฑเธเน€เธงเธฅเธฒ Planned (เธเธฃเธ“เธตเน€เธฅเธทเธญเธ All Lines เธซเธฃเธทเธญเธซเธฅเธฒเธขเน€เธเธฃเธทเนเธญเธ)
    DECLARE @ActiveLineCount INT;
    SELECT @ActiveLineCount = COUNT(DISTINCT line) FROM dbo.LINE_SCHEDULES WHERE is_active = 1 AND (@Line IS NULL OR line = @Line);
    IF @ActiveLineCount = 0 SET @ActiveLineCount = 1;


    IF @TargetDate = CAST(GETDATE() AS DATE)
    BEGIN
        -- เธ–เนเธฒเน€เธฅเธทเธญเธ "เธงเธฑเธเธเธตเน" เนเธซเนเนเธเนเน€เธงเธฅเธฒเธเธฑเธเธเธธเธเธฑเธเน€เธเนเธเธ•เธฑเธงเธ•เธฑเนเธ (Rolling 24h)
        SET @AnchorTime = GETDATE();
        SET @IsToday = 1;
    END
    ELSE
    BEGIN
        -- เธ–เนเธฒเน€เธฅเธทเธญเธ "เธงเธฑเธเนเธเธญเธ”เธตเธ•" เนเธซเนเนเธเนเน€เธงเธฅเธฒ 8 เนเธกเธเน€เธเนเธฒเธเธญเธเธงเธฑเธเธ–เธฑเธ”เนเธเน€เธเนเธเธ•เธฑเธงเธ•เธฑเนเธ (Full Day)
        SET @AnchorTime = DATEADD(HOUR, 8, DATEADD(DAY, 1, CAST(@TargetDate AS DATETIME)));
    END

    -- 2. เธชเธฃเนเธฒเธเธ•เธฒเธฃเธฒเธเธเธฑเนเธงเธเธฃเธฒเธงเธชเธณเธซเธฃเธฑเธ 24 เธเธฑเนเธงเนเธกเธ
    DECLARE @HourSeries TABLE (
        HourStart DATETIME PRIMARY KEY,
        HourEnd DATETIME,
        HourLabel NVARCHAR(10)
    );
    DECLARE @k INT = 0;
    WHILE @k < 24
    BEGIN
        -- [NEW] เธชเธฃเนเธฒเธเธเธฑเนเธงเนเธกเธเธขเนเธญเธเธซเธฅเธฑเธ 24 เธเธฑเนเธงเนเธกเธเธเธฒเธ @AnchorTime
        DECLARE @CurrentHourEnd DATETIME = DATEADD(HOUR, -@k, @AnchorTime);
        DECLARE @CurrentHourStart DATETIME = DATEADD(HOUR, -1, @CurrentHourEnd);
        
        INSERT INTO @HourSeries (HourStart, HourEnd, HourLabel)
        VALUES (
            @CurrentHourStart,
            @CurrentHourEnd,
            FORMAT(@CurrentHourStart, 'HH:mm') 
        );
        SET @k = @k + 1;
    END; -- (;)

    -- 3. เธฃเธงเธเธฃเธงเธกเธเนเธญเธกเธนเธฅ Transaction เธฃเธฒเธขเธเธฑเนเธงเนเธกเธ
    WITH 
    HourlyPlanned AS (
        SELECT
            h.HourStart,
            -- [NEW] เธ–เนเธฒเน€เธเนเธ "เธงเธฑเธเธเธตเน" เนเธฅเธฐเน€เธเนเธ "เธเธฑเนเธงเนเธกเธเธเธฑเธเธเธธเธเธฑเธ" เนเธซเน Prorate เน€เธงเธฅเธฒ
            CASE 
                WHEN @IsToday = 1 AND h.HourEnd > @AnchorTime THEN DATEDIFF(MINUTE, h.HourStart, @AnchorTime) * @ActiveLineCount
                ELSE 60.0 * @ActiveLineCount
            END AS PlannedMinutes -- [FIXED] Multiply by @ActiveLineCount
        FROM @HourSeries h
    ),
    HourlyDowntime AS (
        SELECT
            h.HourStart,
            ISNULL(SUM(sc.duration), 0) AS DowntimeMinutes 
        FROM @HourSeries h
        LEFT JOIN dbo.STOP_CAUSES sc -- (เนเธเนเธ•เธฒเธฃเธฒเธเธเธฃเธดเธ)
            ON sc.stop_begin >= h.HourStart AND sc.stop_begin < h.HourEnd 
            -- [NEW] เธ–เนเธฒเน€เธเนเธ "เธงเธฑเธเธเธตเน" เนเธซเนเธเธฑเธเน€เธเธเธฒเธฐ Downtime เธ—เธตเนเธเธเนเธฅเนเธง
            AND (@IsToday = 0 OR sc.stop_end <= @AnchorTime)
            AND (@Line IS NULL OR sc.line = @Line)
        GROUP BY h.HourStart
    ),
    HourlyProduction AS (
        SELECT 
            h.HourStart,
            ISNULL(SUM(CASE WHEN t.transaction_type = 'PRODUCTION_FG' THEN t.quantity ELSE 0 END), 0) AS GoodCount,
            ISNULL(SUM(t.quantity), 0) AS TotalCount,
            ISNULL(SUM(t.quantity * (60.0 / NULLIF(r.planned_output, 0))), 0) AS IdealRunTimeMinutes
        FROM @HourSeries h
        LEFT JOIN (
            dbo.STOCK_TRANSACTIONS t -- (เนเธเนเธ•เธฒเธฃเธฒเธเธเธฃเธดเธ)
            JOIN dbo.LOCATIONS l ON t.to_location_id = l.location_id
            CROSS APPLY (
                SELECT TOP 1 r2.planned_output
                FROM dbo.MANUFACTURING_ROUTES r2 WITH (NOLOCK)
                WHERE r2.item_id = t.parameter_id AND r2.line = l.production_line
                  AND (@Model IS NULL OR r2.model = @Model)
            ) r
            LEFT JOIN dbo.USERS u ON t.created_by_user_id = u.id
        ) 
        -- [NEW] เนเธเน @AnchorTime เน€เธเนเธเธ•เธฑเธงเธเธฃเธญเธเน€เธงเธฅเธฒเธชเธนเธเธชเธธเธ”
        ON t.transaction_timestamp >= h.HourStart AND t.transaction_timestamp < h.HourEnd
        AND t.transaction_timestamp <= @AnchorTime 
        AND t.transaction_type LIKE 'PRODUCTION_%' AND ISNULL(t.is_reversed, 0) = 0 AND r.planned_output > 0
        AND (@Line IS NULL OR l.production_line = @Line)
        AND (@MachineId IS NULL OR t.machine_id = @MachineId)
        AND (@Team IS NULL OR u.team_group = @Team OR t.notes LIKE '%[[]TEAM_OVERRIDE: ' + @Team + ']%')
        GROUP BY h.HourStart
    )
    -- 4. SELECT เธเนเธญเธกเธนเธฅเธชเธธเธ”เธ—เนเธฒเธข
    SELECT
        h.HourLabel AS [hour], 
        CAST(ISNULL(a.Availability, 0) AS DECIMAL(5, 1)) AS availability,
        CAST(ISNULL(p.Performance, 0) AS DECIMAL(5, 1)) AS performance,
        CAST(ISNULL(q.Quality, 0) AS DECIMAL(5, 1)) AS quality,
        CAST(ISNULL(a.Availability / 100.0 * p.Performance / 100.0 * q.Quality / 100.0 * 100.0, 0) AS DECIMAL(5, 1)) AS oee
    FROM @HourSeries h
    LEFT JOIN HourlyPlanned hp ON h.HourStart = hp.HourStart
    LEFT JOIN HourlyDowntime hd ON h.HourStart = hd.HourStart
    LEFT JOIN HourlyProduction hprod ON h.HourStart = hprod.HourStart
    CROSS APPLY (
        SELECT 
            (hp.PlannedMinutes - ISNULL(hd.DowntimeMinutes, 0)) AS RunTimeMinutes
    ) rt
    CROSS APPLY (
        SELECT 
            CASE WHEN hp.PlannedMinutes > 0 THEN (rt.RunTimeMinutes / hp.PlannedMinutes) * 100.0 ELSE 0 END AS Availability
    ) a
    CROSS APPLY (
        SELECT 
            CASE WHEN rt.RunTimeMinutes > 0 THEN 
                CASE WHEN (hprod.IdealRunTimeMinutes / rt.RunTimeMinutes) * 100.0 > 100.0 THEN 100.0 
                ELSE (hprod.IdealRunTimeMinutes / rt.RunTimeMinutes) * 100.0 END
            ELSE 0 END AS Performance
    ) p
    CROSS APPLY (
        SELECT 
            CASE WHEN hprod.TotalCount > 0 THEN (hprod.GoodCount / hprod.TotalCount) * 100.0 ELSE 0 END AS Quality
    ) q
    ORDER BY
        h.HourStart ASC; -- เน€เธฃเธตเธขเธเธเธฒเธเน€เธเนเธฒเธชเธธเธ” (24 เธเธก.เธ—เธตเนเนเธฅเนเธง) เนเธเธซเธฒเนเธซเธกเนเธชเธธเธ” (เธเธฑเนเธงเนเธกเธเธเธตเน)

END
GO

-- === sp_CalculateProductionCostSummary ===
ALTER PROCEDURE [dbo].[sp_CalculateProductionCostSummary]
    @StartDate DATE,
    @EndDate DATE,
    @Line NVARCHAR(50) = NULL,
    @Model NVARCHAR(100) = NULL,
    @Team NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Clean and normalize inputs
    SET @Line = NULLIF(LTRIM(RTRIM(@Line)), '');
    IF @Line = 'All' SET @Line = NULL;

    SET @Model = NULLIF(LTRIM(RTRIM(@Model)), '');
    IF @Model = 'All' SET @Model = NULL;

    SET @Team = NULLIF(LTRIM(RTRIM(@Team)), '');
    IF @Team = 'All' SET @Team = NULL;

    DECLARE @ActualEndDate DATETIME = DATEADD(DAY, 1, @EndDate);

    SELECT
        -- เธเธฅเธฑเธเธกเธฒเนเธเน Snapshot เธ—เธฑเนเธเธซเธกเธ” 100% 
        ISNULL(SUM(t.quantity * ISNULL(t.std_cost_mat_snapshot, 0)), 0) AS TotalMatCost,
        ISNULL(SUM(t.quantity * ISNULL(t.std_cost_dl_snapshot, 0)), 0) AS TotalDLCost,
        ISNULL(SUM(t.quantity * ISNULL(t.std_cost_oh_snapshot, 0)), 0) AS TotalOHCost,
        
        ISNULL(SUM(t.quantity * (
            ISNULL(t.std_cost_mat_snapshot, 0) +
            ISNULL(t.std_cost_dl_snapshot, 0) +
            ISNULL(t.std_cost_oh_snapshot, 0)
        )), 0) AS TotalStdCost,

        -- Revenue เธขเธถเธ”เธ•เธฒเธก Snapshot เธเธญเธ THB เธเนเธญเธ เธ–เนเธฒเน€เธเนเธ 0 เธซเธฃเธทเธญ NULL เธเนเธญเธขเนเธเน USD
        ISNULL(SUM(t.quantity * CASE 
            WHEN ISNULL(t.std_price_snapshot, 0) > 0 THEN t.std_price_snapshot
            WHEN ISNULL(t.std_price_usd_snapshot, 0) > 0 THEN (t.std_price_usd_snapshot * ISNULL(cal.exchange_rate, 32.0))
            ELSE 0
        END), 0) AS TotalStdRevenue
        
    INTO #TempSummary
    FROM dbo.STOCK_TRANSACTIONS t WITH (NOLOCK)
    LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON t.to_location_id = l.location_id
    LEFT JOIN dbo.MANPOWER_CALENDAR cal WITH (NOLOCK) ON cal.calendar_date = CAST(DATEADD(HOUR, -8, t.transaction_timestamp) AS DATE)
    LEFT JOIN dbo.USERS u WITH (NOLOCK) ON t.created_by_user_id = u.id
    WHERE t.transaction_type = 'PRODUCTION_FG' AND ISNULL(t.is_reversed, 0) = 0
      AND DATEADD(HOUR, -8, t.transaction_timestamp) >= @StartDate 
      AND DATEADD(HOUR, -8, t.transaction_timestamp) < @ActualEndDate 
      AND (@Line IS NULL OR l.production_line = @Line)
      AND (@Model IS NULL OR EXISTS (
          SELECT 1 FROM dbo.MANUFACTURING_ROUTES r WITH (NOLOCK)
          WHERE r.item_id = t.parameter_id AND r.model = @Model AND (@Line IS NULL OR r.line = l.production_line)
      ))
      AND (@Team IS NULL OR u.team_group = @Team OR t.notes LIKE '%[[]TEAM_OVERRIDE: ' + @Team + ']%');

    SELECT 
        TotalMatCost, TotalDLCost, TotalOHCost, TotalStdCost, TotalStdRevenue,
        CASE WHEN TotalStdRevenue = 0 THEN 0 ELSE (TotalMatCost / TotalStdRevenue) * 100.0 END AS PercentRM,
        CASE WHEN TotalStdRevenue = 0 THEN 0 ELSE (TotalDLCost / TotalStdRevenue) * 100.0 END AS PercentDL,
        CASE WHEN TotalStdRevenue = 0 THEN 0 ELSE (TotalOHCost / TotalStdRevenue) * 100.0 END AS PercentOH,
        CASE WHEN TotalStdRevenue = 0 THEN 0 ELSE ((TotalStdRevenue - TotalStdCost) / TotalStdRevenue) * 100.0 END AS PercentGPStd
    FROM #TempSummary;

    DROP TABLE #TempSummary;
END

GO

-- === sp_GetDailyProductionSummary ===
ALTER PROCEDURE [dbo].[sp_GetDailyProductionSummary]
    @StartDate DATE,
    @EndDate DATE,
    @Line NVARCHAR(50) = NULL,
    @Model NVARCHAR(100) = NULL,
    @MachineId INT = NULL,
    @Team NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @ActualEndDate DATETIME = DATEADD(DAY, 1, @EndDate);

    -- Apply BOTH EXISTS fix AND 8-hr shift fix
    WITH ActualProduction AS (
        SELECT
            t.transaction_id, t.parameter_id, t.quantity, t.transaction_timestamp, l.production_line
        FROM dbo.STOCK_TRANSACTIONS t
        LEFT JOIN dbo.LOCATIONS l ON t.to_location_id = l.location_id
        LEFT JOIN dbo.USERS u ON t.created_by_user_id = u.id
        WHERE
            t.transaction_type = 'PRODUCTION_FG' AND ISNULL(t.is_reversed, 0) = 0
            AND DATEADD(HOUR, -8, t.transaction_timestamp) >= @StartDate -- Apply 8-hr shift
            AND DATEADD(HOUR, -8, t.transaction_timestamp) < @ActualEndDate -- Apply 8-hr shift
            AND (@Line IS NULL OR l.production_line = @Line)
            AND (@MachineId IS NULL OR t.machine_id = @MachineId)
            AND (@Model IS NULL OR EXISTS ( -- Apply EXISTS fix
                SELECT 1
                FROM dbo.MANUFACTURING_ROUTES r
                WHERE r.item_id = t.parameter_id AND r.model = @Model AND (@Line IS NULL OR r.line = l.production_line)
            ))
            AND (@Team IS NULL OR u.team_group = @Team OR t.notes LIKE '%[[]TEAM_OVERRIDE: ' + @Team + ']%')
    )
    SELECT
        CAST(DATEADD(HOUR, -8, ap.transaction_timestamp) AS DATE) AS ProductionDate, -- Apply 8-hr shift
        ISNULL(i.part_no, i.sap_no) AS ItemIdentifier,
        SUM(ap.quantity) AS TotalQuantity
    FROM ActualProduction ap
    JOIN dbo.ITEMS i ON ap.parameter_id = i.item_id
    GROUP BY
        CAST(DATEADD(HOUR, -8, ap.transaction_timestamp) AS DATE), -- Apply 8-hr shift
        ISNULL(i.part_no, i.sap_no)
    ORDER BY
        ProductionDate ASC,
        ItemIdentifier ASC;
END
GO


