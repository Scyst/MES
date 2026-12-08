-- Migration: Stored Procedure for continuous rolling-average sync from PAINT_OVEN_LOG (OCR) to PAINT_CHEM_LOG
CREATE OR ALTER PROCEDURE dbo.sp_SyncPaintOvenToChem
    @LookbackDays INT = 1
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Now DATETIME2 = GETDATE();
    DECLARE @StartDate DATE = DATEADD(DAY, -@LookbackDays, CAST(@Now AS DATE));
    DECLARE @EndDate DATE = CAST(@Now AS DATE);

    ;WITH Dates AS (
        SELECT @StartDate AS log_date
        UNION ALL
        SELECT DATEADD(DAY, 1, log_date) FROM Dates WHERE log_date < @EndDate
    ),
    SlotDefs AS (
        SELECT 'DAY' AS shift, '08:00-09:00' AS time_slot, 0 AS d1, '08:00:00' AS t1, 0 AS d2, '09:00:00' AS t2 UNION ALL
        SELECT 'DAY',   '10:00-11:00', 0, '10:00:00', 0, '11:00:00' UNION ALL
        SELECT 'DAY',   '13:00-14:00', 0, '13:00:00', 0, '14:00:00' UNION ALL
        SELECT 'DAY',   '15:00-16:00', 0, '15:00:00', 0, '16:00:00' UNION ALL
        SELECT 'DAY',   '17:30-18:30', 0, '17:30:00', 0, '18:30:00' UNION ALL
        SELECT 'DAY',   '19:30-20:30', 0, '19:30:00', 0, '20:30:00' UNION ALL
        SELECT 'NIGHT', '20:00-22:00', 0, '20:00:00', 0, '22:00:00' UNION ALL
        SELECT 'NIGHT', '22:00-00:00', 0, '22:00:00', 1, '00:00:00' UNION ALL
        SELECT 'NIGHT', '01:00-03:00', 1, '01:00:00', 1, '03:00:00' UNION ALL
        SELECT 'NIGHT', '03:00-05:00', 1, '03:00:00', 1, '05:00:00' UNION ALL
        SELECT 'NIGHT', '05:30-07:00', 1, '05:30:00', 1, '07:00:00' UNION ALL
        SELECT 'NIGHT', '07:00-08:00', 1, '07:00:00', 1, '08:00:00'
    ),
    Windows AS (
        SELECT
            d.log_date,
            s.shift,
            s.time_slot,
            DATEADD(SECOND, DATEDIFF(SECOND, 0, CAST(s.t1 AS TIME)), CAST(DATEADD(DAY, s.d1, d.log_date) AS DATETIME2)) AS s_ts,
            DATEADD(SECOND, DATEDIFF(SECOND, 0, CAST(s.t2 AS TIME)), CAST(DATEADD(DAY, s.d2, d.log_date) AS DATETIME2)) AS e_ts
        FROM Dates d
        CROSS JOIN SlotDefs s
        WHERE DATEADD(SECOND, DATEDIFF(SECOND, 0, CAST(s.t1 AS TIME)), CAST(DATEADD(DAY, s.d1, d.log_date) AS DATETIME2)) <= @Now
    ),
    Agg AS (
        SELECT
            w.log_date,
            w.shift,
            w.time_slot,
            COALESCE(
                ROUND(AVG(CASE WHEN o.line_speed BETWEEN 0.1 AND 10.0 AND o.baking_oven_room_pv BETWEEN 20 AND 400 THEN CAST(o.baking_oven_room_pv AS FLOAT) END), 1),
                ROUND(AVG(CASE WHEN o.baking_oven_room_pv BETWEEN 20 AND 400 THEN CAST(o.baking_oven_room_pv AS FLOAT) END), 1)
            ) AS bake_val,
            COALESCE(
                ROUND(AVG(CASE WHEN o.line_speed BETWEEN 0.1 AND 10.0 AND o.dryoff_oven_room_pv BETWEEN 20 AND 400 THEN CAST(o.dryoff_oven_room_pv AS FLOAT) END), 1),
                ROUND(AVG(CASE WHEN o.dryoff_oven_room_pv BETWEEN 20 AND 400 THEN CAST(o.dryoff_oven_room_pv AS FLOAT) END), 1)
            ) AS dry_val,
            ROUND(AVG(CASE WHEN o.line_speed BETWEEN 0.1 AND 10.0 THEN CAST(o.line_speed AS FLOAT) END), 2) AS speed_val
        FROM Windows w
        INNER JOIN dbo.PAINT_OVEN_LOG o WITH (NOLOCK)
            ON o.ts >= w.s_ts AND o.ts <= w.e_ts
        GROUP BY w.log_date, w.shift, w.time_slot
    )
    SELECT * INTO #SlotAgg
    FROM Agg
    WHERE bake_val IS NOT NULL OR dry_val IS NOT NULL OR speed_val IS NOT NULL;

    IF NOT EXISTS (SELECT 1 FROM #SlotAgg)
    BEGIN
        DROP TABLE #SlotAgg;
        RETURN;
    END

    DECLARE @ActorId INT = COALESCE((SELECT TOP 1 id FROM dbo.USERS WITH (NOLOCK) ORDER BY id ASC), 1);

    MERGE dbo.PAINT_CHEM_SHEET_HEADER AS target
    USING (SELECT DISTINCT log_date, shift FROM #SlotAgg) AS src
       ON target.log_date = src.log_date AND target.shift = src.shift
    WHEN NOT MATCHED THEN
        INSERT (log_date, shift, status, prepared_by, created_at, updated_at)
        VALUES (src.log_date, src.shift, 'DRAFT', @ActorId, GETDATE(), GETDATE());

    ;WITH Targets AS (
        SELECT h.header_id, a.time_slot, CAST(10 AS TINYINT) AS station_no, 'BakeOvenTemp' AS parameter_key,
               CAST(a.bake_val AS DECIMAL(10,3)) AS val,
               CAST(CASE WHEN a.bake_val < 175.0 OR a.bake_val > 220.0 THEN 1 ELSE 0 END AS BIT) AS oor
        FROM #SlotAgg a
        JOIN dbo.PAINT_CHEM_SHEET_HEADER h ON h.log_date = a.log_date AND h.shift = a.shift
        WHERE a.bake_val IS NOT NULL AND h.status NOT IN ('SUBMITTED', 'APPROVED')
        UNION ALL
        SELECT h.header_id, a.time_slot, CAST(10 AS TINYINT), 'DryOvenTemp',
               CAST(a.dry_val AS DECIMAL(10,3)),
               CAST(CASE WHEN a.dry_val < 175.0 OR a.dry_val > 220.0 THEN 1 ELSE 0 END AS BIT)
        FROM #SlotAgg a
        JOIN dbo.PAINT_CHEM_SHEET_HEADER h ON h.log_date = a.log_date AND h.shift = a.shift
        WHERE a.dry_val IS NOT NULL AND h.status NOT IN ('SUBMITTED', 'APPROVED')
        UNION ALL
        SELECT h.header_id, a.time_slot, CAST(11 AS TINYINT), 'ConveyorSpeed',
               CAST(a.speed_val AS DECIMAL(10,3)),
               CAST(CASE WHEN a.speed_val < 2.5 OR a.speed_val > 5.0 THEN 1 ELSE 0 END AS BIT)
        FROM #SlotAgg a
        JOIN dbo.PAINT_CHEM_SHEET_HEADER h ON h.log_date = a.log_date AND h.shift = a.shift
        WHERE a.speed_val IS NOT NULL AND h.status NOT IN ('SUBMITTED', 'APPROVED')
    )
    MERGE dbo.PAINT_CHEM_LOG AS target
    USING Targets AS src
       ON target.header_id = src.header_id
      AND target.time_slot = src.time_slot
      AND target.station_no = src.station_no
      AND target.parameter_key = src.parameter_key
    WHEN MATCHED AND (target.before_value IS NULL OR target.note = 'AUTO_OCR_SYNC') THEN
        UPDATE SET
            before_value    = src.val,
            is_out_of_range = src.oor,
            recorded_by     = @ActorId,
            recorded_at     = GETDATE(),
            note            = 'AUTO_OCR_SYNC'
    WHEN NOT MATCHED THEN
        INSERT (header_id, time_slot, station_no, parameter_key, before_value, is_out_of_range, recorded_by, recorded_at, note)
        VALUES (src.header_id, src.time_slot, src.station_no, src.parameter_key, src.val, src.oor, @ActorId, GETDATE(), 'AUTO_OCR_SYNC');

    ;WITH HdrAvg AS (
        SELECT
            h.header_id,
            ROUND(AVG(a.bake_val), 1)  AS avg_bake,
            ROUND(AVG(a.dry_val), 1)   AS avg_dry,
            ROUND(AVG(a.speed_val), 2) AS avg_speed
        FROM #SlotAgg a
        JOIN dbo.PAINT_CHEM_SHEET_HEADER h ON h.log_date = a.log_date AND h.shift = a.shift
        WHERE h.status NOT IN ('SUBMITTED', 'APPROVED')
        GROUP BY h.header_id
    )
    UPDATE h
    SET h.bake_oven_temp = COALESCE(ha.avg_bake, h.bake_oven_temp),
        h.dry_oven_temp  = COALESCE(ha.avg_dry,  h.dry_oven_temp),
        h.conveyor_speed = COALESCE(ha.avg_speed, h.conveyor_speed),
        h.updated_at     = GETDATE()
    FROM dbo.PAINT_CHEM_SHEET_HEADER h
    JOIN HdrAvg ha ON ha.header_id = h.header_id;

    DROP TABLE #SlotAgg;
END;
GO

CREATE OR ALTER TRIGGER dbo.TR_PAINT_OVEN_LOG_AutoSyncChem
ON dbo.PAINT_OVEN_LOG
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- Throttle: run rolling-average sync at most once every 2 minutes
    IF NOT EXISTS (
        SELECT 1
        FROM dbo.PAINT_CHEM_LOG WITH (NOLOCK)
        WHERE note = 'AUTO_OCR_SYNC'
          AND recorded_at > DATEADD(MINUTE, -2, GETDATE())
    )
    BEGIN
        BEGIN TRY
            EXEC dbo.sp_SyncPaintOvenToChem @LookbackDays = 1;

            -- Run daily compaction check during minute 00-02 of the hour (exits in <2ms if already compacted)
            IF DATEPART(MINUTE, GETDATE()) < 3
            BEGIN
                EXEC dbo.sp_CompactPaintOvenLog @KeepDays = 1, @BucketMinutes = 5;
            END
        END TRY
        BEGIN CATCH
            -- Never block incoming IIoT OCR inserts if sync encounters a transient issue
        END CATCH
    END
END;
GO
