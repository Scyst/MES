-- ============================================================================
-- Phase 2 Stored Procedures (P2-02 & P2-03):
--   1. dbo.sp_ExecuteProduction:
--      - Preserves Phase 0/1 SAVE TRANSACTION nested safety, Period Lock (50010),
--        and LOTO/BREAKDOWN Guardrails (50011/50012).
--      - Adds @sap_order_no, @operation_seq, @backflush_mode, @out_cogi_count OUTPUT.
--      - Auto-resolves sap_order_no & operation_seq from PRODUCTION_JOBS when @job_id is passed.
--      - Resolves RM issue_location_id from MANUFACTURING_ROUTES (fallback @location_id).
--      - Anti-Negative Stock: checks UNRESTRICTED INVENTORY_ONHAND with UPDLOCK, HOLDLOCK.
--        * COGI_QUEUE (default): prevents negative RM stock, queues shortage to MES_BACKFLUSH_ERROR_QUEUE.
--        * STRICT_BLOCK: throws 50020 and rolls back entire production transaction.
--        * ALLOW_LEGACY: legacy behavior.
--      - Stamps parent_tx_id on CONSUMPTION rows for deterministic reversal.
--   2. dbo.sp_ReverseProductionTransaction:
--      - Preserves SAVE TRANSACTION safety & Period Lock.
--      - Matches child CONSUMPTION rows via parent_tx_id OR legacy notes pattern.
--      - Cancels any OPEN MES_BACKFLUSH_ERROR_QUEUE rows tied to reversed @txn_id.
--   3. dbo.sp_ReprocessCogiItem:
--      - Re-attempts RM backflush for an OPEN COGI row with UPDLOCK, HOLDLOCK.
--      - Deducts UNRESTRICTED INVENTORY_ONHAND, inserts CONSUMPTION (261), marks RESOLVED.
-- ============================================================================

ALTER PROCEDURE [dbo].[sp_ExecuteProduction]
    @item_id INT,
    @location_id INT,
    @quantity DECIMAL(18, 6),
    @count_type VARCHAR(50),
    @lot_no NVARCHAR(255),
    @notes NVARCHAR(500),
    @timestamp DATETIME,
    @start_time TIME,
    @end_time TIME,
    @user_id INT,
    @username NVARCHAR(100),
    @machine_id INT = NULL,
    @team_user_ids VARCHAR(MAX) = NULL,
    @job_id INT = NULL,
    @out_transaction_id BIGINT = NULL OUTPUT,
    @work_center_code VARCHAR(30) = NULL,
    @cost_center_code VARCHAR(30) = NULL,
    @sap_order_no VARCHAR(50) = NULL,
    @operation_seq INT = NULL,
    @backflush_mode VARCHAR(20) = NULL,
    @out_cogi_count INT = 0 OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @out_cogi_count = 0;

    DECLARE @normalized_count VARCHAR(50) = UPPER(LTRIM(RTRIM(ISNULL(@count_type, ''))));
    IF @normalized_count NOT IN ('FG', 'HOLD', 'SCRAP')
        THROW 50003, 'Invalid @count_type. Allowed values: FG, HOLD, SCRAP.', 1;

    IF @quantity IS NULL OR @quantity <= 0
        THROW 50004, 'Production @quantity must be greater than 0.', 1;

    -- Guardrail 1: Accounting Period Lock (block ONLY HARD_CLOSE; missing row = OPEN)
    DECLARE @post_year INT = YEAR(ISNULL(@timestamp, GETDATE()));
    DECLARE @post_month INT = MONTH(ISNULL(@timestamp, GETDATE()));
    IF EXISTS (
        SELECT 1 FROM dbo.ACCOUNTING_PERIODS WITH (NOLOCK)
        WHERE fiscal_year = @post_year AND fiscal_month = @post_month AND status = 'HARD_CLOSE'
    )
    BEGIN
        DECLARE @pErr NVARCHAR(300) = N'งวดบัญชีเดือน ' + RIGHT('0' + CAST(@post_month AS NVARCHAR(2)), 2) + N'/' + CAST(@post_year AS NVARCHAR(4)) + N' ถูกปิดงวดถาวรแล้ว (HARD_CLOSE) ไม่สามารถบันทึกผลผลิตย้อนหลังได้';
        THROW 50010, @pErr, 1;
    END;

    -- Resolve SAP Order No & Operation Seq from PRODUCTION_JOBS if @job_id is provided
    IF @job_id IS NOT NULL AND (@sap_order_no IS NULL OR @operation_seq IS NULL)
    BEGIN
        SELECT
            @sap_order_no = COALESCE(@sap_order_no, sap_order_no),
            @operation_seq = COALESCE(@operation_seq, operation_seq)
        FROM dbo.PRODUCTION_JOBS WITH (NOLOCK)
        WHERE job_id = @job_id;
    END;

    -- Guardrail 2: Machine LOTO / BREAKDOWN Block (ONLY when @machine_id IS NOT NULL)
    IF @machine_id IS NOT NULL
    BEGIN
        DECLARE @is_loto BIT, @m_status NVARCHAR(30), @m_code NVARCHAR(50), @m_loto_reason NVARCHAR(500);
        SELECT @is_loto = ISNULL(is_loto, 0), @m_status = UPPER(ISNULL(status, '')), @m_code = machine_code, @m_loto_reason = loto_reason
        FROM dbo.PE_MACHINES WITH (NOLOCK)
        WHERE machine_id = @machine_id;

        IF @is_loto = 1
        BEGIN
            DECLARE @lotoErr NVARCHAR(400) = N'เครื่องจักร ' + ISNULL(@m_code, CAST(@machine_id AS NVARCHAR(20))) + N' กำลังติดล็อกความปลอดภัย (LOTO)' + ISNULL(N': ' + @m_loto_reason, N'') + N' — ไม่อนุญาตให้บันทึกผลผลิต';
            THROW 50011, @lotoErr, 1;
        END;
        IF @m_status = 'BREAKDOWN'
        BEGIN
            DECLARE @bdErr NVARCHAR(400) = N'เครื่องจักร ' + ISNULL(@m_code, CAST(@machine_id AS NVARCHAR(20))) + N' อยู่ในสถานะเครื่องเสีย (BREAKDOWN) — กรุณาให้ทีม PE ปิดใบแจ้งซ่อมก่อนบันทึกผลผลิต';
            THROW 50012, @bdErr, 1;
        END;

        IF @work_center_code IS NULL OR @cost_center_code IS NULL
        BEGIN
            SELECT TOP 1
                @work_center_code = COALESCE(@work_center_code, wc.work_center_code),
                @cost_center_code = COALESCE(@cost_center_code, cc.cost_center_code)
            FROM dbo.WORK_CENTER_MACHINES wcm WITH (NOLOCK)
            JOIN dbo.WORK_CENTERS wc WITH (NOLOCK) ON wcm.work_center_id = wc.work_center_id AND wc.is_active = 1
            LEFT JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON wc.cost_center_id = cc.cost_center_id
            WHERE wcm.machine_id = @machine_id
            ORDER BY wcm.is_primary DESC, wcm.wc_machine_id ASC;
        END;

        IF @cost_center_code IS NULL
        BEGIN
            SELECT @cost_center_code = cc.cost_center_code
            FROM dbo.PE_MACHINES m WITH (NOLOCK)
            JOIN dbo.COST_CENTERS cc WITH (NOLOCK) ON m.cost_center_id = cc.cost_center_id
            WHERE m.machine_id = @machine_id;
        END;
    END;

    -- Resolve effective backflush shortage mode (COGI_QUEUE | STRICT_BLOCK | ALLOW_LEGACY)
    DECLARE @eff_bf_mode VARCHAR(20) = UPPER(LTRIM(RTRIM(ISNULL(@backflush_mode, ''))));
    IF @eff_bf_mode = ''
    BEGIN
        SELECT @eff_bf_mode = UPPER(LTRIM(RTRIM(config_value)))
        FROM dbo.MES_SYSTEM_CONFIG WITH (NOLOCK)
        WHERE config_key = 'BACKFLUSH_SHORTAGE_MODE';
    END;
    IF @eff_bf_mode NOT IN ('COGI_QUEUE', 'STRICT_BLOCK', 'ALLOW_LEGACY')
        SET @eff_bf_mode = 'COGI_QUEUE';

    -- Resolve Issue Location from MANUFACTURING_ROUTES if mapped, else fallback to @location_id
    DECLARE @issue_location_id INT = NULL;
    SELECT TOP 1 @issue_location_id = r.issue_location_id
    FROM dbo.MANUFACTURING_ROUTES r WITH (NOLOCK)
    WHERE r.item_id = @item_id
      AND r.issue_location_id IS NOT NULL
      AND (@machine_id IS NULL OR r.machine_id = @machine_id OR r.machine_id IS NULL)
    ORDER BY
        CASE WHEN @machine_id IS NOT NULL AND r.machine_id = @machine_id THEN 0 ELSE 1 END,
        r.operation_seq ASC;

    IF @issue_location_id IS NULL
        SET @issue_location_id = @location_id;

    DECLARE @prod_transaction_type VARCHAR(100) = 'PRODUCTION_' + @normalized_count;
    DECLARE @target_stock_type VARCHAR(20) = CASE
        WHEN @normalized_count = 'FG' THEN 'UNRESTRICTED'
        WHEN @normalized_count = 'HOLD' THEN 'QUALITY_INSPECTION'
        ELSE 'BLOCKED_SCRAP'
    END;
    DECLARE @prod_movement_code VARCHAR(10) = CASE
        WHEN @normalized_count = 'SCRAP' THEN '551'
        ELSE '101'
    END;

    DECLARE @ParentTransactionID BIGINT;
    DECLARE @LogDetail NVARCHAR(500);
    DECLARE @TranCount INT = @@TRANCOUNT;

    DECLARE @PriceTHB DECIMAL(18,6), @PriceUSD DECIMAL(18,6);
    DECLARE @CostMat DECIMAL(18,6), @CostDL DECIMAL(18,6), @CostOH DECIMAL(18,6);
    DECLARE @OH_Mach DECIMAL(18,6), @OH_Util DECIMAL(18,6), @OH_Ind DECIMAL(18,6),
            @OH_Staff DECIMAL(18,6), @OH_Acc DECIMAL(18,6), @OH_Oth DECIMAL(18,6);

    SELECT
        @PriceTHB = ISNULL(StandardPrice, 0),
        @PriceUSD = ISNULL(Price_USD, 0),
        @CostMat = ISNULL(Cost_RM, 0) + ISNULL(Cost_PKG, 0) + ISNULL(Cost_SUB, 0),
        @CostDL = ISNULL(Cost_DL, 0),
        @OH_Mach = ISNULL(Cost_OH_Machine, 0),
        @OH_Util = ISNULL(Cost_OH_Utilities, 0),
        @OH_Ind = ISNULL(Cost_OH_Indirect, 0),
        @OH_Staff = ISNULL(Cost_OH_Staff, 0),
        @OH_Acc = ISNULL(Cost_OH_Accessory, 0),
        @OH_Oth = ISNULL(Cost_OH_Others, 0),
        @CostOH = ISNULL(Cost_OH_Machine, 0) + ISNULL(Cost_OH_Utilities, 0) + ISNULL(Cost_OH_Indirect, 0) +
                  ISNULL(Cost_OH_Staff, 0) + ISNULL(Cost_OH_Accessory, 0) + ISNULL(Cost_OH_Others, 0)
    FROM dbo.ITEMS WITH (NOLOCK)
    WHERE item_id = @item_id;

    BEGIN TRY
        IF @TranCount = 0
            BEGIN TRANSACTION;
        ELSE
            SAVE TRANSACTION sp_ExecProd_Save;

        INSERT INTO dbo.STOCK_TRANSACTIONS
            (parameter_id, quantity, transaction_type, stock_type, movement_code, work_center_code, cost_center_code,
             sap_order_no, operation_seq,
             to_location_id, created_by_user_id, notes, reference_id,
             transaction_timestamp, start_time, end_time,
             std_price_snapshot, std_price_usd_snapshot, std_cost_mat_snapshot, std_cost_dl_snapshot, std_cost_oh_snapshot,
             std_cost_oh_machine_snapshot, std_cost_oh_util_snapshot, std_cost_oh_indirect_snapshot,
             std_cost_oh_staff_snapshot, std_cost_oh_acc_snapshot, std_cost_oh_other_snapshot,
             machine_id, job_id)
        VALUES
            (@item_id, @quantity, @prod_transaction_type, @target_stock_type, @prod_movement_code, @work_center_code, @cost_center_code,
             @sap_order_no, @operation_seq,
             @location_id, @user_id, @notes, @lot_no,
             @timestamp, @start_time, @end_time,
             @PriceTHB, @PriceUSD, @CostMat, @CostDL, @CostOH,
             @OH_Mach, @OH_Util, @OH_Ind, @OH_Staff, @OH_Acc, @OH_Oth,
             @machine_id, @job_id);

        SET @ParentTransactionID = SCOPE_IDENTITY();
        SET @out_transaction_id = @ParentTransactionID;

        IF @team_user_ids IS NOT NULL AND LTRIM(RTRIM(@team_user_ids)) != ''
        BEGIN
            DECLARE @TeamSize INT;
            SELECT @TeamSize = COUNT(*)
            FROM STRING_SPLIT(@team_user_ids, ',')
            WHERE LTRIM(RTRIM(value)) != '' AND TRY_CAST(LTRIM(RTRIM(value)) AS INT) IS NOT NULL;

            IF @TeamSize > 0
            BEGIN
                INSERT INTO dbo.STOCK_TRANSACTION_USERS (transaction_id, user_id, emp_id, head_count_ratio)
                SELECT @ParentTransactionID, u.id, u.emp_id, 1.0 / @TeamSize
                FROM STRING_SPLIT(@team_user_ids, ',') s
                INNER JOIN dbo.USERS u ON TRY_CAST(LTRIM(RTRIM(s.value)) AS INT) = u.id
                WHERE LTRIM(RTRIM(s.value)) != '';
            END
        END
        ELSE
        BEGIN
            INSERT INTO dbo.STOCK_TRANSACTION_USERS (transaction_id, user_id, emp_id, head_count_ratio)
            SELECT @ParentTransactionID, @user_id, u.emp_id, 1.0
            FROM dbo.USERS u WHERE u.id = @user_id;
        END

        EXEC dbo.sp_UpdateOnhandBalance
            @item_id = @item_id,
            @location_id = @location_id,
            @quantity_to_change = @quantity,
            @stock_type = @target_stock_type;

        -- BOM Backflush with Anti-Negative Stock & COGI Queue
        DECLARE @component_item_id INT, @quantity_required DECIMAL(18, 6), @req_qty DECIMAL(18, 6), @qty_to_consume DECIMAL(18, 6);
        DECLARE @avail_qty DECIMAL(18, 6);
        DECLARE @consume_note NVARCHAR(500) = 'Auto-consumed for production ID: ' + CAST(@ParentTransactionID AS VARCHAR(20));

        DECLARE comp_cursor CURSOR LOCAL FAST_FORWARD FOR
            SELECT component_item_id, quantity_required
            FROM dbo.PRODUCT_BOM WITH (NOLOCK)
            WHERE fg_item_id = @item_id
              AND ISNULL(bom_status, 'ACTIVE') = 'ACTIVE'
              AND ISNULL(quantity_required, 0) > 0;

        OPEN comp_cursor;
        FETCH NEXT FROM comp_cursor INTO @component_item_id, @quantity_required;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @req_qty = @quantity * @quantity_required;
            SET @qty_to_consume = -1.0 * @req_qty;

            SET @avail_qty = NULL;
            SELECT @avail_qty = ISNULL(quantity, 0)
            FROM dbo.INVENTORY_ONHAND WITH (UPDLOCK, HOLDLOCK)
            WHERE parameter_id = @component_item_id
              AND location_id = @issue_location_id
              AND stock_type = 'UNRESTRICTED';
            SET @avail_qty = ISNULL(@avail_qty, 0);

            IF @eff_bf_mode <> 'ALLOW_LEGACY' AND @avail_qty < @req_qty
            BEGIN
                IF @eff_bf_mode = 'STRICT_BLOCK'
                BEGIN
                    DECLARE @compSap VARCHAR(100);
                    SELECT @compSap = ISNULL(sap_no, CAST(@component_item_id AS VARCHAR(20)))
                    FROM dbo.ITEMS WITH (NOLOCK) WHERE item_id = @component_item_id;
                    DECLARE @shortErr NVARCHAR(400) = N'สต็อกวัตถุดิบไม่เพียงพอสำหรับ Backflush (RM: ' + ISNULL(@compSap, '') +
                        N', ต้องการ: ' + CAST(@req_qty AS NVARCHAR(30)) + N', คงเหลือ UNRESTRICTED: ' + CAST(@avail_qty AS NVARCHAR(30)) + N')';
                    THROW 50020, @shortErr, 1;
                END
                ELSE
                BEGIN
                    -- COGI_QUEUE mode: do NOT deduct RM into negative; enqueue for Store/Planner
                    INSERT INTO dbo.MES_BACKFLUSH_ERROR_QUEUE
                        (parent_transaction_id, job_id, sap_order_no, fg_item_id, component_item_id,
                         issue_location_id, required_qty, available_qty_at_fail, shortage_qty,
                         lot_no, machine_id, work_center_code, cost_center_code,
                         error_code, error_message, status, created_by_user_id)
                    VALUES
                        (@ParentTransactionID, @job_id, @sap_order_no, @item_id, @component_item_id,
                         @issue_location_id, @req_qty, @avail_qty, (@req_qty - @avail_qty),
                         @lot_no, @machine_id, @work_center_code, @cost_center_code,
                         'INSUFFICIENT_STOCK',
                         N'RM UNRESTRICTED stock insufficient at location #' + CAST(@issue_location_id AS NVARCHAR(20)) +
                         N' (need ' + CAST(@req_qty AS NVARCHAR(30)) + N', avail ' + CAST(@avail_qty AS NVARCHAR(30)) + N')',
                         'OPEN', @user_id);

                    SET @out_cogi_count = @out_cogi_count + 1;
                END
            END
            ELSE
            BEGIN
                DECLARE @CompCostMat DECIMAL(18,6), @CompCostTotal DECIMAL(18,6);
                SELECT @CompCostMat = ISNULL(Cost_RM, 0), @CompCostTotal = ISNULL(Cost_Total, 0)
                FROM dbo.ITEMS WITH (NOLOCK) WHERE item_id = @component_item_id;

                INSERT INTO dbo.STOCK_TRANSACTIONS
                    (parameter_id, quantity, transaction_type, stock_type, movement_code, work_center_code, cost_center_code,
                     sap_order_no, operation_seq, parent_tx_id,
                     from_location_id, created_by_user_id, notes, reference_id,
                     transaction_timestamp, start_time, end_time,
                     std_cost_mat_snapshot, std_cost_oh_snapshot, machine_id, job_id)
                VALUES
                    (@component_item_id, @qty_to_consume, 'CONSUMPTION', 'UNRESTRICTED', '261', @work_center_code, @cost_center_code,
                     @sap_order_no, @operation_seq, @ParentTransactionID,
                     @issue_location_id, @user_id, @consume_note, @lot_no,
                     @timestamp, @start_time, @end_time,
                     @CompCostMat, @CompCostTotal, @machine_id, @job_id);

                EXEC dbo.sp_UpdateOnhandBalance
                    @item_id = @component_item_id,
                    @location_id = @issue_location_id,
                    @quantity_to_change = @qty_to_consume,
                    @stock_type = 'UNRESTRICTED';
            END

            FETCH NEXT FROM comp_cursor INTO @component_item_id, @quantity_required;
        END
        CLOSE comp_cursor;
        DEALLOCATE comp_cursor;

        SET @LogDetail = 'Type: ' + @normalized_count + ' (' + @target_stock_type + '), Qty: ' + CAST(@quantity AS VARCHAR(20)) +
                         ', Loc: ' + CAST(@location_id AS VARCHAR(10)) + ', WC: ' + ISNULL(@work_center_code, '-') +
                         ', CC: ' + ISNULL(@cost_center_code, '-') + ', SAP: ' + ISNULL(@sap_order_no, '-') +
                         ', COGI: ' + CAST(@out_cogi_count AS VARCHAR(10));
        INSERT INTO dbo.USER_LOGS (action_by, action_type, detail) VALUES (@username, 'PRODUCTION LOG', @LogDetail);

        IF @TranCount = 0
            COMMIT TRANSACTION;

        SELECT @ParentTransactionID AS transaction_id, @out_cogi_count AS cogi_queued_count;
    END TRY
    BEGIN CATCH
        IF CURSOR_STATUS('local', 'comp_cursor') >= -1
        BEGIN
            CLOSE comp_cursor;
            DEALLOCATE comp_cursor;
        END

        IF XACT_STATE() = -1
        BEGIN
            IF @TranCount = 0 ROLLBACK TRANSACTION;
        END
        ELSE IF XACT_STATE() = 1
        BEGIN
            IF @TranCount = 0
                ROLLBACK TRANSACTION;
            ELSE
                ROLLBACK TRANSACTION sp_ExecProd_Save;
        END;

        THROW;
    END CATCH
END
GO

ALTER PROCEDURE [dbo].[sp_ReverseProductionTransaction]
    @txn_id BIGINT,
    @job_id INT = NULL,
    @user_id INT,
    @reason NVARCHAR(500) = N'Manual Reversal',
    @out_reversal_tx_id BIGINT = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @item_id INT, @qty DECIMAL(18,6), @loc_id_from INT, @loc_id_to INT,
            @type VARCHAR(50), @stock_type VARCHAR(20), @orig_job_id INT, @machine_id INT,
            @ref_id VARCHAR(255), @is_reversed BIT, @reversal_of BIGINT,
            @orig_ts DATETIME, @wc_code VARCHAR(30), @cc_code VARCHAR(30),
            @sap_order_no VARCHAR(50), @op_seq INT;
    DECLARE @neg_qty DECIMAL(18,6);
    DECLARE @effective_job_id INT;
    DECLARE @ReversalTxnID BIGINT;
    DECLARE @TranCount INT = @@TRANCOUNT;
    DECLARE @clean_reason NVARCHAR(500) = CASE
        WHEN @reason IS NULL OR LTRIM(RTRIM(@reason)) = '' THEN N'Manual Reversal'
        ELSE LTRIM(RTRIM(@reason))
    END;

    BEGIN TRY
        IF @TranCount = 0
            BEGIN TRANSACTION;
        ELSE
            SAVE TRANSACTION sp_RevProd_Save;

        SELECT
            @item_id = parameter_id,
            @qty = quantity,
            @loc_id_from = from_location_id,
            @loc_id_to = to_location_id,
            @type = transaction_type,
            @stock_type = ISNULL(stock_type, 'UNRESTRICTED'),
            @orig_job_id = job_id,
            @machine_id = machine_id,
            @ref_id = reference_id,
            @is_reversed = ISNULL(is_reversed, 0),
            @reversal_of = reversal_of_tx_id,
            @orig_ts = transaction_timestamp,
            @wc_code = work_center_code,
            @cc_code = cost_center_code,
            @sap_order_no = sap_order_no,
            @op_seq = operation_seq
        FROM dbo.STOCK_TRANSACTIONS WITH (UPDLOCK, HOLDLOCK)
        WHERE transaction_id = @txn_id;

        IF @item_id IS NULL
            THROW 50001, 'Transaction not found.', 1;

        IF @is_reversed = 1
            THROW 50005, 'Transaction has already been reversed.', 1;

        IF @reversal_of IS NOT NULL OR @type LIKE 'REVERSAL_%'
            THROW 50006, 'Cannot reverse a reversal transaction.', 1;

        IF @orig_ts IS NOT NULL AND EXISTS (
            SELECT 1 FROM dbo.ACCOUNTING_PERIODS WITH (NOLOCK)
            WHERE fiscal_year = YEAR(@orig_ts) AND fiscal_month = MONTH(@orig_ts) AND status = 'HARD_CLOSE'
        )
        BEGIN
            DECLARE @revPeriodErr NVARCHAR(300) = N'งวดบัญชีของรายการนี้ถูกปิดงวดถาวรแล้ว (HARD_CLOSE) ไม่สามารถกลับรายการข้ามงวดที่ปิดแล้วได้';
            THROW 50010, @revPeriodErr, 1;
        END;

        UPDATE dbo.STOCK_TRANSACTIONS
        SET is_reversed = 1,
            reversed_by_user_id = @user_id,
            reversed_at = GETDATE(),
            reversal_reason = @clean_reason
        WHERE transaction_id = @txn_id;

        SET @neg_qty = -1.0 * @qty;
        SET @effective_job_id = COALESCE(@job_id, @orig_job_id);
        DECLARE @rev_mv_code VARCHAR(10) = CASE
            WHEN @type = 'PRODUCTION_SCRAP' THEN '552'
            ELSE '102'
        END;

        INSERT INTO dbo.STOCK_TRANSACTIONS
            (parameter_id, quantity, transaction_type, stock_type, movement_code, work_center_code, cost_center_code,
             sap_order_no, operation_seq,
             from_location_id, to_location_id, reference_id, created_by_user_id, notes, transaction_timestamp,
             reversal_of_tx_id, reversal_reason, machine_id, job_id)
        VALUES
            (@item_id, @neg_qty, 'REVERSAL_' + LEFT(@type, 40), @stock_type, @rev_mv_code, @wc_code, @cc_code,
             @sap_order_no, @op_seq,
             @loc_id_from, @loc_id_to, @ref_id, @user_id, N'Reversal of TXN #' + CAST(@txn_id AS NVARCHAR(20)) + N': ' + @clean_reason, GETDATE(),
             @txn_id, @clean_reason, @machine_id, @effective_job_id);

        SET @ReversalTxnID = SCOPE_IDENTITY();
        SET @out_reversal_tx_id = @ReversalTxnID;

        IF @effective_job_id IS NOT NULL
        BEGIN
            IF @type = 'PRODUCTION_FG'
                UPDATE dbo.PRODUCTION_JOBS SET actual_qty = ISNULL(actual_qty, 0) - @qty WHERE job_id = @effective_job_id;
            ELSE IF @type = 'PRODUCTION_HOLD'
                UPDATE dbo.PRODUCTION_JOBS SET hold_qty = ISNULL(hold_qty, 0) - @qty WHERE job_id = @effective_job_id;
            ELSE IF @type = 'PRODUCTION_SCRAP'
                UPDATE dbo.PRODUCTION_JOBS SET scrap_qty = ISNULL(scrap_qty, 0) - @qty WHERE job_id = @effective_job_id;
        END

        IF @loc_id_to IS NOT NULL
        BEGIN
            EXEC dbo.sp_UpdateOnhandBalance
                @item_id = @item_id,
                @location_id = @loc_id_to,
                @quantity_to_change = @neg_qty,
                @stock_type = @stock_type;
        END

        IF @loc_id_from IS NOT NULL
        BEGIN
            DECLARE @restore_from_qty DECIMAL(18,6) = ABS(@qty);
            EXEC dbo.sp_UpdateOnhandBalance
                @item_id = @item_id,
                @location_id = @loc_id_from,
                @quantity_to_change = @restore_from_qty,
                @stock_type = @stock_type;
        END

        -- Cancel any OPEN COGI items linked to this reversed parent production txn
        IF OBJECT_ID('dbo.MES_BACKFLUSH_ERROR_QUEUE', 'U') IS NOT NULL
        BEGIN
            UPDATE dbo.MES_BACKFLUSH_ERROR_QUEUE
            SET status = 'CANCELLED',
                resolved_by_user_id = @user_id,
                resolved_at = GETDATE(),
                resolution_note = N'Auto-cancelled due to reversal of Parent TXN #' + CAST(@txn_id AS NVARCHAR(20))
            WHERE parent_transaction_id = @txn_id
              AND status = 'OPEN';
        END;

        -- Reverse child CONSUMPTION rows (matched by parent_tx_id OR legacy notes)
        DECLARE @consume_note NVARCHAR(500) = 'Auto-consumed for production ID: ' + CAST(@txn_id AS VARCHAR(20));
        DECLARE @c_txn_id BIGINT, @c_item_id INT, @c_qty DECIMAL(18,6), @c_loc INT, @c_stock_type VARCHAR(20);

        DECLARE cur_consumption CURSOR LOCAL FAST_FORWARD FOR
            SELECT transaction_id, parameter_id, quantity, from_location_id, ISNULL(stock_type, 'UNRESTRICTED')
            FROM dbo.STOCK_TRANSACTIONS WITH (UPDLOCK, HOLDLOCK)
            WHERE (parent_tx_id = @txn_id OR notes = @consume_note)
              AND transaction_type = 'CONSUMPTION'
              AND ISNULL(is_reversed, 0) = 0;

        OPEN cur_consumption;
        FETCH NEXT FROM cur_consumption INTO @c_txn_id, @c_item_id, @c_qty, @c_loc, @c_stock_type;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            DECLARE @restore_rm_qty DECIMAL(18,6) = ABS(@c_qty);

            UPDATE dbo.STOCK_TRANSACTIONS
            SET is_reversed = 1,
                reversed_by_user_id = @user_id,
                reversed_at = GETDATE(),
                reversal_reason = @clean_reason
            WHERE transaction_id = @c_txn_id;

            INSERT INTO dbo.STOCK_TRANSACTIONS
                (parameter_id, quantity, transaction_type, stock_type, movement_code, work_center_code, cost_center_code,
                 sap_order_no, operation_seq, parent_tx_id,
                 from_location_id, reference_id, created_by_user_id, notes, transaction_timestamp,
                 reversal_of_tx_id, reversal_reason, machine_id, job_id)
            VALUES
                (@c_item_id, @restore_rm_qty, 'REVERSAL_CONSUMPTION', @c_stock_type, '262', @wc_code, @cc_code,
                 @sap_order_no, @op_seq, @ReversalTxnID,
                 @c_loc, @ref_id, @user_id, N'Reversal of CONSUMPTION #' + CAST(@c_txn_id AS NVARCHAR(20)) + N' (Parent #' + CAST(@txn_id AS NVARCHAR(20)) + N')', GETDATE(),
                 @c_txn_id, @clean_reason, @machine_id, @effective_job_id);

            IF @c_loc IS NOT NULL
            BEGIN
                EXEC dbo.sp_UpdateOnhandBalance
                    @item_id = @c_item_id,
                    @location_id = @c_loc,
                    @quantity_to_change = @restore_rm_qty,
                    @stock_type = @c_stock_type;
            END

            FETCH NEXT FROM cur_consumption INTO @c_txn_id, @c_item_id, @c_qty, @c_loc, @c_stock_type;
        END
        CLOSE cur_consumption;
        DEALLOCATE cur_consumption;

        INSERT INTO dbo.USER_LOGS (action_by, action_type, detail, created_at)
        VALUES (
            CAST(@user_id AS VARCHAR(50)),
            'REVERSE_TXN',
            'Reversed Txn ID: ' + CAST(@txn_id AS VARCHAR(20)) + ' -> Rev ID: ' + CAST(@ReversalTxnID AS VARCHAR(20)) + ' | Reason: ' + LEFT(@clean_reason, 200),
            GETDATE()
        );

        IF @TranCount = 0
            COMMIT TRANSACTION;

        SELECT @ReversalTxnID AS reversal_transaction_id;
    END TRY
    BEGIN CATCH
        IF CURSOR_STATUS('local', 'cur_consumption') >= -1
        BEGIN
            CLOSE cur_consumption;
            DEALLOCATE cur_consumption;
        END

        IF XACT_STATE() = -1
        BEGIN
            IF @TranCount = 0 ROLLBACK TRANSACTION;
        END
        ELSE IF XACT_STATE() = 1
        BEGIN
            IF @TranCount = 0
                ROLLBACK TRANSACTION;
            ELSE
                ROLLBACK TRANSACTION sp_RevProd_Save;
        END;

        THROW;
    END CATCH
END
GO

-- 3. sp_ReprocessCogiItem (Reprocess an OPEN COGI backflush shortage safely)
IF OBJECT_ID('dbo.sp_ReprocessCogiItem', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReprocessCogiItem;
GO

CREATE PROCEDURE [dbo].[sp_ReprocessCogiItem]
    @cogi_id BIGINT,
    @user_id INT,
    @override_location_id INT = NULL,
    @note NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @TranCount INT = @@TRANCOUNT;
    DECLARE @parent_tx BIGINT, @job_id INT, @sap_order_no VARCHAR(50), @comp_id INT,
            @loc_id INT, @req_qty DECIMAL(18,6), @lot_no NVARCHAR(255),
            @machine_id INT, @wc_code VARCHAR(30), @cc_code VARCHAR(30), @status VARCHAR(20);
    DECLARE @avail_qty DECIMAL(18,6), @new_tx_id BIGINT;

    -- Period Lock check on current posting date
    IF EXISTS (
        SELECT 1 FROM dbo.ACCOUNTING_PERIODS WITH (NOLOCK)
        WHERE fiscal_year = YEAR(GETDATE()) AND fiscal_month = MONTH(GETDATE()) AND status = 'HARD_CLOSE'
    )
    BEGIN
        THROW 50010, N'งวดบัญชีปัจจุบันถูกปิดถาวร (HARD_CLOSE) ไม่สามารถ Reprocess COGI ได้', 1;
    END;

    BEGIN TRY
        IF @TranCount = 0
            BEGIN TRANSACTION;
        ELSE
            SAVE TRANSACTION sp_ReprocCogi_Save;

        SELECT
            @parent_tx = parent_transaction_id,
            @job_id = job_id,
            @sap_order_no = sap_order_no,
            @comp_id = component_item_id,
            @loc_id = COALESCE(@override_location_id, issue_location_id),
            @req_qty = required_qty,
            @lot_no = lot_no,
            @machine_id = machine_id,
            @wc_code = work_center_code,
            @cc_code = cost_center_code,
            @status = status
        FROM dbo.MES_BACKFLUSH_ERROR_QUEUE WITH (UPDLOCK, HOLDLOCK)
        WHERE cogi_id = @cogi_id;

        IF @parent_tx IS NULL
            THROW 50021, N'ไม่พบรายการ COGI ที่ระบุ', 1;

        IF @status <> 'OPEN'
            THROW 50022, N'รายการ COGI นี้ไม่ได้อยู่ในสถานะ OPEN แล้ว', 1;

        SELECT @avail_qty = ISNULL(quantity, 0)
        FROM dbo.INVENTORY_ONHAND WITH (UPDLOCK, HOLDLOCK)
        WHERE parameter_id = @comp_id
          AND location_id = @loc_id
          AND stock_type = 'UNRESTRICTED';
        SET @avail_qty = ISNULL(@avail_qty, 0);

        IF @avail_qty < @req_qty
        BEGIN
            UPDATE dbo.MES_BACKFLUSH_ERROR_QUEUE
            SET retry_count = retry_count + 1,
                available_qty_at_fail = @avail_qty,
                shortage_qty = @req_qty - @avail_qty
            WHERE cogi_id = @cogi_id;

            DECLARE @reprocErr NVARCHAR(400) = N'สต็อก UNRESTRICTED ยังไม่เพียงพอ (ต้องการ ' +
                CAST(@req_qty AS NVARCHAR(30)) + N', คงเหลือ ' + CAST(@avail_qty AS NVARCHAR(30)) + N')';
            THROW 50020, @reprocErr, 1;
        END;

        DECLARE @CompCostMat DECIMAL(18,6), @CompCostTotal DECIMAL(18,6);
        SELECT @CompCostMat = ISNULL(Cost_RM, 0), @CompCostTotal = ISNULL(Cost_Total, 0)
        FROM dbo.ITEMS WITH (NOLOCK) WHERE item_id = @comp_id;

        DECLARE @neg_qty DECIMAL(18,6) = -1.0 * @req_qty;

        INSERT INTO dbo.STOCK_TRANSACTIONS
            (parameter_id, quantity, transaction_type, stock_type, movement_code, work_center_code, cost_center_code,
             sap_order_no, parent_tx_id,
             from_location_id, created_by_user_id, notes, reference_id, transaction_timestamp,
             std_cost_mat_snapshot, std_cost_oh_snapshot, machine_id, job_id)
        VALUES
            (@comp_id, @neg_qty, 'CONSUMPTION', 'UNRESTRICTED', '261', @wc_code, @cc_code,
             @sap_order_no, @parent_tx,
             @loc_id, @user_id, N'COGI Reprocessed #' + CAST(@cogi_id AS NVARCHAR(20)) + N' (Parent TXN #' + CAST(@parent_tx AS NVARCHAR(20)) + N')',
             @lot_no, GETDATE(),
             @CompCostMat, @CompCostTotal, @machine_id, @job_id);

        SET @new_tx_id = SCOPE_IDENTITY();

        EXEC dbo.sp_UpdateOnhandBalance
            @item_id = @comp_id,
            @location_id = @loc_id,
            @quantity_to_change = @neg_qty,
            @stock_type = 'UNRESTRICTED';

        UPDATE dbo.MES_BACKFLUSH_ERROR_QUEUE
        SET status = 'RESOLVED',
            issue_location_id = @loc_id,
            retry_count = retry_count + 1,
            resolved_transaction_id = @new_tx_id,
            resolved_by_user_id = @user_id,
            resolved_at = GETDATE(),
            resolution_note = ISNULL(@note, N'Reprocessed successfully')
        WHERE cogi_id = @cogi_id;

        IF @TranCount = 0
            COMMIT TRANSACTION;

        SELECT @new_tx_id AS resolved_transaction_id, @cogi_id AS cogi_id;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() = -1
        BEGIN
            IF @TranCount = 0 ROLLBACK TRANSACTION;
        END
        ELSE IF XACT_STATE() = 1
        BEGIN
            IF @TranCount = 0
                ROLLBACK TRANSACTION;
            ELSE
                ROLLBACK TRANSACTION sp_ReprocCogi_Save;
        END;

        THROW;
    END CATCH
END
GO
PRINT 'Phase 2 P2-02/P2-03 SPs deployed successfully.';
GO
