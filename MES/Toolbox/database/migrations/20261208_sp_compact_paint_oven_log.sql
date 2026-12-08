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
        CAST(ROUND(AVG(CAST(baking_oven_room_pv AS FLOAT)), 0) AS SMALLINT) AS baking_oven_room_pv,
        CAST(ROUND(AVG(CAST(baking_oven_room_sv AS FLOAT)), 0) AS SMALLINT) AS baking_oven_room_sv,
        CAST(ROUND(AVG(CAST(baking_exchanger_room_pv AS FLOAT)), 0) AS SMALLINT) AS baking_exchanger_room_pv,
        CAST(ROUND(AVG(CAST(baking_exchanger_room_sv AS FLOAT)), 0) AS SMALLINT) AS baking_exchanger_room_sv,
        CAST(ROUND(AVG(CAST(line_speed AS FLOAT)), 2) AS DECIMAL(5,2)) AS line_speed,
        CAST(ROUND(AVG(CAST(dryoff_oven_room_pv AS FLOAT)), 0) AS SMALLINT) AS dryoff_oven_room_pv,
        CAST(ROUND(AVG(CAST(dryoff_oven_room_sv AS FLOAT)), 0) AS SMALLINT) AS dryoff_oven_room_sv,
        CAST(ROUND(AVG(CAST(dryoff_exchanger_room_pv AS FLOAT)), 0) AS SMALLINT) AS dryoff_exchanger_room_pv,
        CAST(ROUND(AVG(CAST(dryoff_exchanger_room_sv AS FLOAT)), 0) AS SMALLINT) AS dryoff_exchanger_room_sv,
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
