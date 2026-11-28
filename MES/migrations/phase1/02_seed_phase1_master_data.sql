-- ============================================================================
-- Phase 1 Seed Script (P1-02):
--   1. Default Plant 1820 Cost Centers (grouped by SAP WorkCenter process prefix)
--   2. Sync all 58 distinct SAP WorkCenters from dbo.SAP_STG_OPERATION_SLIP
--   3. Standard SAP Movement Types (101/102, 261/262, 311/312, 321, 551/552, 701/702)
--   4. Accounting Periods for Fiscal Year 2026 (Months 1-12, status OPEN)
-- Safe to re-run (100% Idempotent).
-- ============================================================================

-- 1. Seed Plant 1820 Cost Centers
MERGE dbo.COST_CENTERS AS T
USING (VALUES
    ('CC-1820-PRESS', N'Stamping & Press Shop (Plant 1820)',       '1820', N'PRESS'),
    ('CC-1820-BEND',  N'Bending & Forming Shop (Plant 1820)',      '1820', N'BEND'),
    ('CC-1820-SPOT',  N'Spot Welding & Sub-Assy (Plant 1820)',     '1820', N'SPOT'),
    ('CC-1820-WELD',  N'Arc & Gas Welding Shop (Plant 1820)',      '1820', N'WELD'),
    ('CC-1820-PAINT', N'Powder Coating & Hanging (Plant 1820)',    '1820', N'PAINT'),
    ('CC-1820-ASSY',  N'Final Assembly Line (Plant 1820)',         '1820', N'ASSEMBLY'),
    ('CC-1820-INJ',   N'Plastic Injection Shop (Plant 1820)',      '1820', N'INJECTION'),
    ('CC-1820-OTHER', N'Shared Production / Other (Plant 1820)',   '1820', N'PRODUCTION')
) AS S (cost_center_code, cost_center_name, plant_code, department)
ON T.cost_center_code = S.cost_center_code
WHEN NOT MATCHED THEN
    INSERT (cost_center_code, cost_center_name, plant_code, department, is_active)
    VALUES (S.cost_center_code, S.cost_center_name, S.plant_code, S.department, 1);
GO

-- 2. Seed all 58 distinct SAP Work Centers from dbo.SAP_STG_OPERATION_SLIP
;WITH SapWCs AS (
    SELECT
        LTRIM(RTRIM(WorkCenter)) AS wc_code,
        COALESCE(NULLIF(LTRIM(RTRIM(MIN(OptShortText))), ''), LTRIM(RTRIM(WorkCenter))) AS wc_name,
        COALESCE(NULLIF(LTRIM(RTRIM(MIN(Plant))), ''), '1820') AS plant_code
    FROM dbo.SAP_STG_OPERATION_SLIP WITH (NOLOCK)
    WHERE WorkCenter IS NOT NULL AND LTRIM(RTRIM(WorkCenter)) != ''
    GROUP BY LTRIM(RTRIM(WorkCenter))
),
MappedWCs AS (
    SELECT
        s.wc_code,
        s.wc_name,
        s.plant_code,
        CASE
            WHEN s.wc_code LIKE 'SCESBA%' THEN 'CC-1820-PRESS'
            WHEN s.wc_code LIKE 'SCEBEA%' OR s.wc_code LIKE 'SCEPBA%' OR s.wc_code LIKE 'SCEROA%' THEN 'CC-1820-BEND'
            WHEN s.wc_code LIKE 'SCESGA%' OR s.wc_code LIKE 'SCEOAS%' THEN 'CC-1820-SPOT'
            WHEN s.wc_code LIKE 'SCEGWA%' THEN 'CC-1820-WELD'
            WHEN s.wc_code LIKE 'SCECOA%' OR s.wc_code LIKE 'SCEHGA%' THEN 'CC-1820-PAINT'
            WHEN s.wc_code LIKE 'SCEASA%' THEN 'CC-1820-ASSY'
            WHEN s.wc_code LIKE 'SCB1F%'  THEN 'CC-1820-INJ'
            ELSE 'CC-1820-OTHER'
        END AS target_cc_code
    FROM SapWCs s
)
MERGE dbo.WORK_CENTERS AS T
USING (
    SELECT m.wc_code, m.wc_name, m.plant_code, cc.cost_center_id
    FROM MappedWCs m
    LEFT JOIN dbo.COST_CENTERS cc ON cc.cost_center_code = m.target_cc_code
) AS S
ON T.work_center_code = S.wc_code
WHEN NOT MATCHED THEN
    INSERT (work_center_code, work_center_name, plant_code, cost_center_id, is_active)
    VALUES (S.wc_code, S.wc_name, S.plant_code, S.cost_center_id, 1);
GO

-- 3. Seed Standard SAP Movement Types
MERGE dbo.MOVEMENT_TYPES AS T
USING (VALUES
    ('101', N'Goods Receipt from Production (FG / QI Hold)', 'PRODUCTION_FG',             1, '102'),
    ('102', N'Reversal of Goods Receipt from Production',    'REVERSAL_PRODUCTION_FG',   -1, NULL),
    ('261', N'Goods Issue for Production Order (Backflush)', 'CONSUMPTION',              -1, '262'),
    ('262', N'Reversal of Goods Issue for Production Order', 'REVERSAL_CONSUMPTION',      1, NULL),
    ('311', N'Transfer Posting Storage Location to Location','INTERNAL_TRANSFER',         0, '312'),
    ('312', N'Reversal of Transfer Posting',                 'TRANSFER_REVERSAL',         0, NULL),
    ('321', N'Transfer Posting QI Hold to Unrestricted',     'QI_RELEASE',                0, '322'),
    ('551', N'Withdrawal for Scrapping (Production Scrap)',  'PRODUCTION_SCRAP',         -1, '552'),
    ('552', N'Reversal of Scrapping',                        'REVERSAL_PRODUCTION_SCRAP', 1, NULL),
    ('701', N'Inventory Difference Gain (Cycle Count +)',    'ADJ_IN',                    1, '702'),
    ('702', N'Inventory Difference Loss (Cycle Count -)',    'ADJ_OUT',                  -1, '701')
) AS S (movement_code, movement_name, legacy_txn_type, stock_direction, reversal_code)
ON T.movement_code = S.movement_code
WHEN NOT MATCHED THEN
    INSERT (movement_code, movement_name, legacy_txn_type, stock_direction, reversal_code, is_active)
    VALUES (S.movement_code, S.movement_name, S.legacy_txn_type, S.stock_direction, S.reversal_code, 1);
GO

-- 4. Seed Fiscal Year 2026 Accounting Periods (Months 1-12, status OPEN)
;WITH Months AS (
    SELECT 1 AS m UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8
    UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12
)
INSERT INTO dbo.ACCOUNTING_PERIODS (fiscal_year, fiscal_month, period_start_date, period_end_date, status, notes)
SELECT
    2026 AS fiscal_year,
    m AS fiscal_month,
    DATEFROMPARTS(2026, m, 1) AS period_start_date,
    EOMONTH(DATEFROMPARTS(2026, m, 1)) AS period_end_date,
    'OPEN' AS status,
    N'Initial seed FY2026'
FROM Months
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.ACCOUNTING_PERIODS ap
    WHERE ap.fiscal_year = 2026 AND ap.fiscal_month = Months.m
);
GO

PRINT 'Phase 1 P1-02 master data seed completed successfully.';
GO
