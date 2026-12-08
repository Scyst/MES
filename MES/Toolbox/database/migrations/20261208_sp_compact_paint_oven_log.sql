-- Migration: Auto-compact PAINT_OVEN_LOG rows older than @KeepDays into 5-minute averages (30x row reduction)
CREATE OR ALTER PROCEDURE dbo.sp_CompactPaintOvenLog
    @KeepDays INT = 1,
    @BucketMinutes INT = 5
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Cutoff DATETIME2 = DATEADD(DAY, -@KeepDays, CAST(GETDATE() AS DATE));

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
        WHERE ts < @Cutoff
        GROUP BY device_id, CAST(ts AS DATE)
        HAVING COUNT(*) > (1440 / @BucketMinutes) + 20
    )
    BEGIN
        RETURN;
    END

    SELECT
        device_id,
        DATEADD(MINUTE, (DATEDIFF(MINUTE, '2026-01-01', ts) / @BucketMinutes) * @BucketMinutes, '2026-01-01') AS bucket_ts,
        CAST(ROUND(AVG(CASE WHEN baking_oven_room_pv BETWEEN 20 AND 400 THEN CAST(baking_oven_room_pv AS FLOAT) END), 0) AS SMALLINT) AS baking_oven_room_pv,
        CAST(ROUND(AVG(CASE WHEN baking_oven_room_sv BETWEEN 20 AND 400 THEN CAST(baking_oven_room_sv AS FLOAT) END), 0) AS SMALLINT) AS baking_oven_room_sv,
        CAST(ROUND(AVG(CASE WHEN baking_exchanger_room_pv BETWEEN 20 AND 650 THEN CAST(baking_exchanger_room_pv AS FLOAT) END), 0) AS SMALLINT) AS baking_exchanger_room_pv,
        CAST(ROUND(AVG(CASE WHEN baking_exchanger_room_sv BETWEEN 20 AND 650 THEN CAST(baking_exchanger_room_sv AS FLOAT) END), 0) AS SMALLINT) AS baking_exchanger_room_sv,
        CASE
            WHEN SUM(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN 1 ELSE 0 END) * 2 >= COUNT(*)
                THEN CAST(ROUND(AVG(CASE WHEN line_speed BETWEEN 0.1 AND 10.0 THEN CAST(line_speed AS FLOAT) END), 2) AS DECIMAL(5,2))
            ELSE CAST(0.00 AS DECIMAL(5,2))
        END AS line_speed,
        CAST(ROUND(AVG(CASE WHEN dryoff_oven_room_pv BETWEEN 20 AND 400 THEN CAST(dryoff_oven_room_pv AS FLOAT) END), 0) AS SMALLINT) AS dryoff_oven_room_pv,
        CAST(ROUND(AVG(CASE WHEN dryoff_oven_room_sv BETWEEN 20 AND 400 THEN CAST(dryoff_oven_room_sv AS FLOAT) END), 0) AS SMALLINT) AS dryoff_oven_room_sv,
        CAST(ROUND(AVG(CASE WHEN dryoff_exchanger_room_pv BETWEEN 20 AND 650 THEN CAST(dryoff_exchanger_room_pv AS FLOAT) END), 0) AS SMALLINT) AS dryoff_exchanger_room_pv,
        CAST(ROUND(AVG(CASE WHEN dryoff_exchanger_room_sv BETWEEN 20 AND 650 THEN CAST(dryoff_exchanger_room_sv AS FLOAT) END), 0) AS SMALLINT) AS dryoff_exchanger_room_sv,
        MAX(inserted_at) AS inserted_at
    INTO #Compacted
    FROM dbo.PAINT_OVEN_LOG WITH (NOLOCK)
    WHERE ts < @Cutoff
    GROUP BY
        device_id,
        DATEADD(MINUTE, (DATEDIFF(MINUTE, '2026-01-01', ts) / @BucketMinutes) * @BucketMinutes, '2026-01-01');

    BEGIN TRANSACTION;
    BEGIN TRY
        DELETE FROM dbo.PAINT_OVEN_LOG WHERE ts < @Cutoff;

        INSERT INTO dbo.PAINT_OVEN_LOG (
            device_id, ts,
            baking_oven_room_pv, baking_oven_room_sv,
            baking_exchanger_room_pv, baking_exchanger_room_sv,
            line_speed,
            dryoff_oven_room_pv, dryoff_oven_room_sv,
            dryoff_exchanger_room_pv, dryoff_exchanger_room_sv,
            inserted_at
        )
        SELECT
            device_id, bucket_ts,
            baking_oven_room_pv, baking_oven_room_sv,
            baking_exchanger_room_pv, baking_exchanger_room_sv,
            line_speed,
            dryoff_oven_room_pv, dryoff_oven_room_sv,
            dryoff_exchanger_room_pv, dryoff_exchanger_room_sv,
            inserted_at
        FROM #Compacted;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        DROP TABLE #Compacted;
        THROW;
    END CATCH

    DROP TABLE #Compacted;
END;
GO
