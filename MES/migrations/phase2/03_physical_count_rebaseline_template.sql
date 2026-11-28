-- ============================================================================
-- Phase 2 (P2-03): Audit-Safe Physical Count Re-baseline Template
-- Purpose: Clear legacy negative UNRESTRICTED balances (~1,805 rows) by posting
--          proper Movement Type 701/702 Cycle Count Adjustments into
--          STOCK_TRANSACTIONS + sp_UpdateOnhandBalance (NEVER raw UPDATE!).
--
-- HOW TO USE:
--   1. Run Step 1 (Read-Only) to export all negative UNRESTRICTED rows for
--      Finance + Store physical count sign-off.
--   2. Populate #PHYSICAL_COUNT_STAGING with approved counted_qty (>= 0).
--   3. Keep @DRY_RUN = 1 to preview deltas; set @DRY_RUN = 0 only after sign-off.
-- ============================================================================

-- STEP 1: Read-Only Snapshot of Negative UNRESTRICTED Balances
SELECT
    oh.onhand_id,
    oh.parameter_id AS item_id,
    i.sap_no,
    i.part_no,
    i.part_description,
    oh.location_id,
    l.location_name,
    oh.quantity AS current_onhand_qty,
    CAST(0 AS DECIMAL(18, 6)) AS approved_counted_qty,
    (0 - oh.quantity) AS required_adjustment_701
FROM dbo.INVENTORY_ONHAND oh WITH (NOLOCK)
JOIN dbo.ITEMS i WITH (NOLOCK) ON oh.parameter_id = i.item_id
LEFT JOIN dbo.LOCATIONS l WITH (NOLOCK) ON oh.location_id = l.location_id
WHERE ISNULL(oh.stock_type, 'UNRESTRICTED') = 'UNRESTRICTED'
  AND oh.quantity < 0
ORDER BY oh.location_id, oh.quantity ASC;
GO

/*
-- ============================================================================
-- STEP 2 & 3: Execute Re-baseline (Uncomment ONLY after Finance/Store approval)
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @DRY_RUN BIT = 1; -- 1 = Preview only, 0 = Commit ledger adjustments
DECLARE @AUDIT_DOC_NO VARCHAR(100) = 'REBASE-2026-11-FINANCE-001';
DECLARE @APPROVED_BY_USER_ID INT = 1;

IF OBJECT_ID('tempdb..#PHYSICAL_COUNT_STAGING') IS NOT NULL DROP TABLE #PHYSICAL_COUNT_STAGING;
CREATE TABLE #PHYSICAL_COUNT_STAGING (
    parameter_id INT NOT NULL,
    location_id  INT NOT NULL,
    counted_qty  DECIMAL(18, 6) NOT NULL CHECK (counted_qty >= 0)
);

-- Example: Reset all negative UNRESTRICTED items to 0 (or load actual counted_qty from Excel)
INSERT INTO #PHYSICAL_COUNT_STAGING (parameter_id, location_id, counted_qty)
SELECT parameter_id, location_id, 0
FROM dbo.INVENTORY_ONHAND
WHERE stock_type = 'UNRESTRICTED' AND quantity < 0;

IF @DRY_RUN = 1
BEGIN
    SELECT
        COUNT(*) AS rows_to_adjust,
        SUM(s.counted_qty - oh.quantity) AS total_delta_qty
    FROM #PHYSICAL_COUNT_STAGING s
    JOIN dbo.INVENTORY_ONHAND oh ON oh.parameter_id = s.parameter_id AND oh.location_id = s.location_id AND oh.stock_type = 'UNRESTRICTED';
    RETURN;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @item_id INT, @loc_id INT, @counted DECIMAL(18,6), @curr DECIMAL(18,6), @delta DECIMAL(18,6), @mv VARCHAR(10);
    DECLARE cur_rebase CURSOR LOCAL FAST_FORWARD FOR
        SELECT s.parameter_id, s.location_id, s.counted_qty, oh.quantity
        FROM #PHYSICAL_COUNT_STAGING s
        JOIN dbo.INVENTORY_ONHAND oh WITH (UPDLOCK, HOLDLOCK)
          ON oh.parameter_id = s.parameter_id AND oh.location_id = s.location_id AND oh.stock_type = 'UNRESTRICTED'
        WHERE s.counted_qty <> oh.quantity;

    OPEN cur_rebase;
    FETCH NEXT FROM cur_rebase INTO @item_id, @loc_id, @counted, @curr;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @delta = @counted - @curr;
        SET @mv = CASE WHEN @delta > 0 THEN '701' ELSE '702' END;

        INSERT INTO dbo.STOCK_TRANSACTIONS
            (parameter_id, quantity, transaction_type, stock_type, movement_code,
             to_location_id, created_by_user_id, reference_id, notes, transaction_timestamp)
        VALUES
            (@item_id, @delta, 'PHYSICAL_COUNT_REBASELINE', 'UNRESTRICTED', @mv,
             @loc_id, @APPROVED_BY_USER_ID, @AUDIT_DOC_NO,
             N'Phase 2 Physical Count Re-baseline (Prev: ' + CAST(@curr AS NVARCHAR(30)) + N' -> Counted: ' + CAST(@counted AS NVARCHAR(30)) + N')',
             GETDATE());

        EXEC dbo.sp_UpdateOnhandBalance
            @item_id = @item_id,
            @location_id = @loc_id,
            @quantity_to_change = @delta,
            @stock_type = 'UNRESTRICTED';

        FETCH NEXT FROM cur_rebase INTO @item_id, @loc_id, @counted, @curr;
    END
    CLOSE cur_rebase;
    DEALLOCATE cur_rebase;

    COMMIT TRANSACTION;

    -- STEP 4: Verification (Must be 0)
    SELECT COUNT(*) AS remaining_negative_unrestricted_rows
    FROM dbo.INVENTORY_ONHAND
    WHERE stock_type = 'UNRESTRICTED' AND quantity < 0;
END TRY
BEGIN CATCH
    IF CURSOR_STATUS('local', 'cur_rebase') >= -1 BEGIN CLOSE cur_rebase; DEALLOCATE cur_rebase; END;
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
*/
