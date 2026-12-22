# DB Changes Log

All schema changes to the production database must be documented here.

---

## 2026-12-22 — Pack-to-Base UOM Conversion (`pack_unit`, `conversion_rate`) on `ITEMS`

**Agent:** Antigravity  
**Feature:** เพิ่มฟิลด์หน่วยรับเข้า/บรรจุ (`pack_unit`) และตัวคูณแปลงหน่วยเป็นหน่วยฐาน (`conversion_rate`) ใน `dbo.ITEMS` เพื่อรองรับการแสดงผลและเตรียมแปลงหน่วยรับเข้าคลัง (เช่น `1 BOX = 25 KG`, `1 DRUM = 20000 G`), แก้หน่วยตกหล่น 3 รายการ (`10033352`, `10033355` → `G`, `20004087` → `M`), และอัปเดต `dbo.sp_ImportMasterAndCosting_Batch`

### Schema Alterations
```sql
IF COL_LENGTH('dbo.ITEMS', 'pack_unit') IS NULL
    ALTER TABLE dbo.ITEMS ADD pack_unit NVARCHAR(20) NULL;
IF COL_LENGTH('dbo.ITEMS', 'conversion_rate') IS NULL
    ALTER TABLE dbo.ITEMS ADD conversion_rate DECIMAL(18,4) NOT NULL CONSTRAINT DF_ITEMS_conversion_rate DEFAULT (1);
```
- Fixed missed UOMs: `10033352` (`FINE CLEANER T5008`) → `G`, `10033355` (`PALBOND LT5103RF-1`) → `G`, `20004087` (`M00012 Tape OPP 45Y`) → `M`.
- Updated `dbo.sp_ImportMasterAndCosting_Batch` to include `pack_unit` and `conversion_rate` in `OPENJSON`, `UPDATE`, and `INSERT`.

---

## 2026-12-21 — Add Standard UOM Column (`unit`) on `ITEMS` & Update `sp_ImportMasterAndCosting_Batch`

**Agent:** Antigravity  
**Feature:** เพิ่มคอลัมน์หน่วยนับมาตรฐาน (`unit`) ใน `dbo.ITEMS` เพื่อรองรับหลายหน่วย (`PCS`, `KG`, `G`, `CAN`, `SHEET`, `M`, `PACK`, `BOX`, ฯลฯ) แทนการใช้ `sku` หรือ hardcode `'PCS'` พร้อม Backfill หน่วยจริงจาก `dbo.SAP_STG_ALL_STOCK.Unit` และรองรับการ Import/Export + เทียบหน่วย MES ↔ SAP

### Schema Alterations
```sql
IF COL_LENGTH('dbo.ITEMS', 'unit') IS NULL
    ALTER TABLE dbo.ITEMS
    ADD unit NVARCHAR(20) NOT NULL CONSTRAINT DF_ITEMS_unit DEFAULT ('PCS');
```
- Backfilled `unit` from `dbo.SAP_STG_ALL_STOCK.Unit` (normalizing `PC` → `PCS`, uppercase standard UOM).
- Updated stored procedure `dbo.sp_ImportMasterAndCosting_Batch` to include `unit` in `OPENJSON`, `UPDATE`, and `INSERT`.

---

## 2026-12-21 — Workforce Profile Columns on `MANPOWER_EMPLOYEES`

**Agent:** Antigravity  
**Feature:** เพิ่มข้อมูลโครงสร้างกำลังพล (`Level`, `วุฒิการศึกษา`, `หน้าที่หลักตาม JD`) สำหรับ 3 Pie Charts แบบ Cross-Filter และตารางข้อมูลในแท็บ `ภาพรวม & ต้นทุน` (Slide 2) พร้อมนำเข้าข้อมูล 120 คนกลุ่ม `TEAM 1`

### Schema Alterations
```sql
IF COL_LENGTH('dbo.MANPOWER_EMPLOYEES', 'emp_level') IS NULL
    ALTER TABLE dbo.MANPOWER_EMPLOYEES ADD emp_level NVARCHAR(20) NULL;
IF COL_LENGTH('dbo.MANPOWER_EMPLOYEES', 'education_level') IS NULL
    ALTER TABLE dbo.MANPOWER_EMPLOYEES ADD education_level NVARCHAR(50) NULL;
IF COL_LENGTH('dbo.MANPOWER_EMPLOYEES', 'jd_role') IS NULL
    ALTER TABLE dbo.MANPOWER_EMPLOYEES ADD jd_role NVARCHAR(100) NULL;
```
- Normalizes row 112 (`1093210036`) `"มัธยมต้น"` → `"ม.3"`.
- Does **not** overwrite `position` so `MANPOWER_CATEGORY_MAPPING` wage-rate lookups remain untouched.

---

## 2026-12-18 — IQS Sampling Modes (`LOT_11`, `PAINT_12`), CTQ Flag & First Piece Header (`IQS_PROC_*`)

**Agent:** Antigravity  
**Feature:** รองรับรูปแบบการตรวจตามเอกสารจริงของไลน์ `Paint` (`PAINT_12` + First Piece Lab), `Bending`/`Press` (`LOT_11` + จุดดาวแดง CTQ) และเพิ่มแม่แบบไลน์พ่นสี 43 ชิ้นส่วนจากข้อมูลจริง 6 Model (`CH-4208`, `TC-4210`, `CH-5608`, `CH-2607`, `TC-2707`, `TC-5608`)

### Modified Tables
- `dbo.IQS_PROC_TEMPLATES` — เพิ่ม `sampling_mode VARCHAR(20) NOT NULL DEFAULT 'HOURLY_13'` (`HOURLY_13`, `LOT_11`, `PAINT_12`)
- `dbo.IQS_PROC_SPEC_ITEMS` — เพิ่ม `is_ctq BIT NOT NULL DEFAULT 0` (จุดตรวจสอบสำคัญ CTQ)
- `dbo.IQS_PROC_SHEETS` — เพิ่ม `extra_header_json NVARCHAR(MAX) NULL` (เก็บผล First Piece Lab: Code Color, Gloss, Cross Cut, Lab ΔE, Lot No.)

---

## 2026-12-18 — Document Center ISO Revision Control (`DOCUMENTS`)

**Agent:** Antigravity  
**Feature:** อัปเกรดระบบควบคุมเอกสาร (`Document Center`) เป็นมาตรฐาน **ISO 9001:2015 Non-Destructive Revision Control** เก็บเอกสารฉบับเก่าไว้ใน Version History (`OBSOLETE`) แทนการลบไฟล์ทิ้ง, ซ่อนเอกสารยกเลิกจากพนักงานหน้างาน, และรองรับ Batch Smart Upload สำหรับDrawing หลายไฟล์

### Schema Alterations
```sql
ALTER TABLE dbo.DOCUMENTS ADD doc_group_id INT NULL;
ALTER TABLE dbo.DOCUMENTS ADD revision_no NVARCHAR(30) NOT NULL CONSTRAINT DF_DOCUMENTS_REV DEFAULT 'Rev.00';
ALTER TABLE dbo.DOCUMENTS ADD status VARCHAR(20) NOT NULL CONSTRAINT DF_DOCUMENTS_STATUS DEFAULT 'ACTIVE';
ALTER TABLE dbo.DOCUMENTS ADD revision_note NVARCHAR(500) NULL;
ALTER TABLE dbo.DOCUMENTS ADD superseded_at DATETIME NULL;
ALTER TABLE dbo.DOCUMENTS ADD superseded_by_user_id INT NULL;

UPDATE dbo.DOCUMENTS SET doc_group_id = id WHERE doc_group_id IS NULL AND (file_type != 'folder' OR file_type IS NULL);

CREATE NONCLUSTERED INDEX IX_DOCUMENTS_CAT_STATUS_CREATED ON dbo.DOCUMENTS (category, status, created_at DESC);
CREATE NONCLUSTERED INDEX IX_DOCUMENTS_GROUP_ID ON dbo.DOCUMENTS (doc_group_id);
```

---

## 2026-12-16 — Add `po_no` to IQS Tally & Process Sheets

**Agent:** Antigravity  
**Feature:** เพิ่มช่องเลขที่ใบสั่งซื้อ (`po_no`) ในหัวใบตรวจสอบ IQS ทั้งระบบนับ Defect (`ASSEMBLY`, `PAINT`) และระบบ Inprocess (`SPOT`, `BENDING`, `PRESS`) ตามคำขอลูกค้า

### Modified Tables
- `dbo.IQS_TALLY_SHEETS` — เพิ่มคอลัมน์ `po_no NVARCHAR(100) NULL`
- `dbo.IQS_PROC_SHEETS` — เพิ่มคอลัมน์ `po_no NVARCHAR(100) NULL`

---

## 2026-12-15 — IQS Process Inspection (SPOT / BENDING / PRESS) (`IQS_PROC_*`)

**Agent:** Antigravity  
**Feature:** เพิ่มตารางสำหรับระบบใบตรวจสอบหน้างานรายพาร์ท (`SPOT`, `BENDING`, `PRESS`) บน Toolbox OS โดยผูกตรงกับ Master Data ใน `ITEMS`, `PRODUCT_BOM`, `PE_MACHINES`, และ `DOCUMENTS` พร้อมรองรับ Spec `PASS_FAIL` / `NUMBER` (`Min–Max`) และข้อมูล 13 ช่วงเวลา/กะ

### New Tables
- `dbo.IQS_PROC_TEMPLATES` — เทมเพลตใบตรวจรายพาร์ท (`process_code`, `doc_no`, `fg_item_id`, `model_no`, `part_item_id`, `part_code`, `part_name`, `part_nos`, `dwg_no`, `document_id`, `drawing_image_path`, `drawing_note`, `default_machine_id`)
- `dbo.IQS_PROC_SPEC_ITEMS` — รายการหัวข้อตรวจสอบและ Spec Min/Max ของแต่ละเทมเพลต (`group_name`, `item_no`, `spec_label`, `limit_text`, `tool_name`, `input_type`, `min_val`, `max_val`, `pin_x`, `pin_y`, `sort_order`)
- `dbo.IQS_PROC_SHEETS` — หัวใบตรวจรายวัน/กะ/หน้า (`template_id`, `process_code`, `prod_date`, `shift`, `page_no`, `work_order_no`, `qty_total`, `qty_ok`, `qty_ng`, `machine_id`, `machine_name`, `operator_name`, `qc_name`, `qc_approved_by`, `sup_approved_by`, `checked_slots`, `ok_slots`, `ng_slots`, `overall_result`)
- `dbo.IQS_PROC_SLOT_LOGS` — ผลตรวจรายช่วงเวลา 13 ช่วง (`START 1`, `START 2` + รายชั่วโมง 11 ช่วง, เก็บค่าตรวจใน `values_json`, `slot_result`, `inspector_name`, `first_saved_at`)

---

## 2026-12-15 — IQS 100% Inspection Tally (Assembly & Paint) (`IQS_TALLY_*`)

**Agent:** Antigravity  
**Feature:** เพิ่มตารางสำหรับระบบใบตรวจสอบ 100% (`IQS Assembly & Paint`) บน Toolbox OS รองรับ 3 ภาษา (ไทย / จีน / อังกฤษ), รหัส Defect มาตรฐาน (`01–46`, `48–55` + เพิ่มได้เอง), 11 ช่วงเวลา/กะ, ข้อมูลอื่นๆ และส่งออก Excel `Detail`

### New Tables
- `dbo.IQS_TALLY_DEFECT_CODES` — มาสเตอร์รหัส Defect รายไลน์ (`ASSEMBLY`, `PAINT`) 3 ภาษา (`name_th`, `name_zh`, `name_en`) พร้อม Unique Key `(line_code, defect_code)`
- `dbo.IQS_TALLY_SHEETS` — หัวใบตรวจรายวัน/กะ/ใบที่ (`line_code`, `doc_no`, `prod_date`, `shift`, `sheet_no`, `model_no`, `inspectors`, `warn_pct`, `other_notes_json`, `total_inspected`, `total_defects`, `defect_pct`) พร้อม Index `IX_IQS_TALLY_SHEETS_LINE_DATE`
- `dbo.IQS_TALLY_SLOTS` — ข้อมูลรายชั่วโมง 11 ช่วงเวลา (`slot_index`, `slot_label`, `qty_inspected`, `defect_total`, `defects_json`, `loc_03`, `loc_04`) ผูก Foreign Key `ON DELETE CASCADE` กับ `dbo.IQS_TALLY_SHEETS`

---

## 2026-12-14 — Cycle Count Type/Sub-Type Scope Filter (`CYCLE_COUNT_SESSIONS`)

**Agent:** Antigravity  
**Feature:** เพิ่มคอลัมน์ `filter_material_type` และ `filter_sub_type` ในตาราง `dbo.CYCLE_COUNT_SESSIONS` เพื่อรองรับการเลือกตรวจนับสต๊อกเฉพาะหมวดหมู่สินค้า (เช่น `RM -> STEEL`, `PKG -> CASTER`) โดยค่า `NULL` หมายถึงตรวจนับทุกหมวดตามปกติ

### Schema Alterations
```sql
ALTER TABLE dbo.CYCLE_COUNT_SESSIONS ADD filter_material_type VARCHAR(50) NULL;
ALTER TABLE dbo.CYCLE_COUNT_SESSIONS ADD filter_sub_type NVARCHAR(100) NULL;
```

---

## 2026-12-12 — AI Knowledge Center HITL Approval Queue (`AI_KNOWLEDGE_DOCS`)

**Agent:** Antigravity  
**Feature:** เพิ่มตาราง `dbo.AI_KNOWLEDGE_DOCS` สำหรับระบบ Self-Service AI Knowledge Center (Phase B) รองรับการอัปโหลดเอกสารจากแผนกเข้าพื้นที่ Staging Quarantine (`PENDING_REVIEW`), ผลสแกน DLP Pre-Scan, การตรวจสอบ/แก้ไขและอนุมัติโดย Admin เพื่อทำ Incremental RAG Indexing เข้า `factory_knowledge_1024.json` พร้อมรองรับ Version Supersede และ Audit Trail

### Schema Alterations
- Migration file: `Toolbox/database/migrations/ai/02_ai_knowledge_docs.sql`
- Table: `dbo.AI_KNOWLEDGE_DOCS` (24 columns: `doc_id`, `title`, `category`, `revision`, `access_scope`, `status`, `source_key`, `file_name`, `file_ext`, `file_size_bytes`, `file_hash_sha256`, `raw_file_path`, `extracted_md_path`, `extracted_markdown`, `dlp_warnings_json`, `chunk_count`, `uploader_user_id`, `uploader_name`, `reviewer_user_id`, `reviewer_name`, `review_note`, `superseded_by_doc_id`, `created_at`, `reviewed_at`)
- Indexes: `IX_AI_KNOWLEDGE_DOCS_STATUS_CREATED`, `IX_AI_KNOWLEDGE_DOCS_HASH`

---

## 2026-11-24 — Sales Orders Auto-SHIPPED FG Stock Deduction Guard (`SALES_ORDERS`)

**Agent:** Antigravity  
**Feature:** เพิ่มคอลัมน์ป้องกันการตัดสต็อกซ้ำ (`is_stock_deducted`, `stock_deducted_at`) ในตาราง `dbo.SALES_ORDERS` เพื่อให้เมื่อปิดโหลดตู้ (`is_loading_done = 1`) ใน `Toolbox/public/api/sales/salesOrdersApi.php` ระบบตัดยอด `SHIPPED` ออกจาก `dbo.INVENTORY_ONHAND` และบันทึกลง `dbo.STOCK_TRANSACTIONS` อัตโนมัติ (จับคู่ผ่าน `ITEMS.sku`)

### Schema Alterations
```sql
ALTER TABLE dbo.SALES_ORDERS ADD is_stock_deducted BIT NOT NULL CONSTRAINT DF_SALES_ORDERS_STOCK_DEDUCTED DEFAULT 0;
ALTER TABLE dbo.SALES_ORDERS ADD stock_deducted_at DATETIME NULL;

-- Backfill legacy already-loaded orders (1,594 rows) to prevent retroactive over-deduction
UPDATE dbo.SALES_ORDERS SET is_stock_deducted = 1 WHERE is_loading_done = 1 AND is_stock_deducted = 0;
```

---

## 2026-11-14 — QMS Multi-Round PO Inspection History & Data Recovery (`QMS_PO_INSPECTION_HISTORY`)

**Agent:** Antigravity  
**Feature:** เพิ่มตาราง `dbo.QMS_PO_INSPECTION_HISTORY` เพื่อเก็บประวัติการนัดตรวจและผลการตรวจ QA ครบทุกรอบ (Round 1, 2, ...) โดยไม่ให้การเปิดตรวจซ้ำหรือการอัปเดตสถานะในตาราง `dbo.SALES_ORDERS` ทับข้อมูลรอบเดิมจนสูญหาย พร้อมกู้คืนข้อมูล PO จำนวน 63 รายการที่ถูก Sales CSV Import ลบ `inspection_date` และเปลี่ยน `inspection_status` เป็น `'Pass'`

### Schema Alterations

#### 1. `dbo.QMS_PO_INSPECTION_HISTORY` (New Table)
```sql
CREATE TABLE dbo.QMS_PO_INSPECTION_HISTORY (
    id INT IDENTITY(1,1) PRIMARY KEY,
    sales_order_id INT NOT NULL,
    po_number NVARCHAR(50) NOT NULL,
    round_no INT NOT NULL DEFAULT 1,
    ticket_number NVARCHAR(50) NULL,
    scheduled_date DATE NULL,
    actual_inspection_date DATE NULL,
    inspection_status NVARCHAR(50) NOT NULL,
    inspection_result NVARCHAR(50) NULL,
    inspect_type NVARCHAR(50) NULL,
    qa_inspector NVARCHAR(100) NULL,
    inspection_remark NVARCHAR(MAX) NULL,
    is_latest BIT NOT NULL DEFAULT 1,
    source_action NVARCHAR(50) NULL,
    created_by NVARCHAR(100) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE()
);

CREATE NONCLUSTERED INDEX IX_QMS_HIST_SO_ROUND
    ON dbo.QMS_PO_INSPECTION_HISTORY (sales_order_id, round_no DESC, is_latest);

CREATE NONCLUSTERED INDEX IX_QMS_HIST_SCHED_DATE
    ON dbo.QMS_PO_INSPECTION_HISTORY (scheduled_date, is_latest);

CREATE NONCLUSTERED INDEX IX_QMS_HIST_PO
    ON dbo.QMS_PO_INSPECTION_HISTORY (po_number);
```

### Data Recovery & Initial Backfill (`2026-11-14`)
1. **กู้คืน 63 PO ใน `dbo.SALES_ORDERS`** ที่ `inspection_date IS NULL AND actual_inspection_date IS NOT NULL`:
   - กู้ `inspection_date` จาก `COALESCE(sibling same-ticket non-null inspection_date, actual_inspection_date)`
   - ปรับ `inspection_status = 'DONE'` โดยคงค่า `inspection_result` เดิมไว้ครบถ้วน (รวม 8 PO ที่เป็น `'FAIL'` ใน Ticket `INSP-0416235` และ `INSP-0416241` เมื่อ `2026-10-21` และ 3 PO ใน `INSP-0422251` เมื่อ `2026-11-09`)
   - บันทึก Snapshot ก่อน/หลังลงใน `dbo.SYSTEM_LOGS` (`action = 'RECOVERY'`, `module = 'QMS_SCHEDULE'`, `ref_id = 'BULK_63_ROWS'`)
2. **Backfill `Round 1` (`is_latest = 1`)** จำนวน 1,324 รายการเข้า `dbo.QMS_PO_INSPECTION_HISTORY` จาก `dbo.SALES_ORDERS`

---

## 2026-11-07 — Dedicated TV Display Role & Control Room Users

**Agent:** Antigravity  
**Feature:** จัดตั้ง Role `display` (Read-Only) ในระบบ RBAC และสร้าง User สำหรับหน้าจอ Smart TV / Control Room (`tv_control_room`, `tv_dashboard`) พร้อมยกเว้น Inactivity Auto-Logout ตลอด 24 ชั่วโมง

### Schema / Role Permissions Alterations

#### 1. dbo.SYS_ROLES
- เพิ่ม Role `display` สำหรับจอแสดงผล Smart TV และ Control Room
  - `role_code`: 'display'
  - `role_name`: 'TV / Control Room Display'
  - `role_level`: 92

#### 2. dbo.SYS_ROLE_PERMISSIONS
- กำหนดสิทธิ์ให้ Role `display` มีสิทธิ์เฉพาะอ่าน/ดูอย่างเดียว (Read-Only 100%):
  - `view_dashboard`, `view_production`, `view_manpower`, `view_warehouse`, `view_transport`, `view_documents`, `view_qms`, `view_pl`, `view_planning`, `view_executive`
  - ไม่อนุญาตสิทธิ์ `add_*`, `manage_*`, `edit_*`, `delete_*` โดยเด็ดขาดเพื่อความปลอดภัย

#### 3. dbo.USERS
- สร้างผู้ใช้งานเฉพาะสำหรับแสดงผล:
  - `tv_control_room`: Control Room Multi-Screen Hub
  - `tv_dashboard`: Shopfloor Live TV Display
  - `account_type`: 'kiosk'
  - `approval_status`: 'approved'
  - `is_active`: 1

---

## 2026-11-06 — PE Spare Parts Auto-Cleanup Zero On-Hand Records

**Agent:** Antigravity  
**Feature:** ปรับปรุง Stored Procedure `dbo.sp_MT_ProcessTransaction` ให้ลบ Record ใน `dbo.MT_INVENTORY_ONHAND` อัตโนมัติเมื่อยอดคงคลังใน Location นั้นถูกเบิกจ่ายหรือปรับลดจนเหลือ `<= 0` เพื่อป้องกันไม่ให้เกิดการ์ดรายการอะไหล่ซ้ำ (Ghost 0-PCS Card) บนหน้า PE Enterprise Spare Parts

### Schema / Stored Procedure Alterations

#### 1. dbo.sp_MT_ProcessTransaction
- เพิ่มคำสั่ง `DELETE FROM dbo.MT_INVENTORY_ONHAND WHERE item_id = @item_id AND location_id = @location_id AND quantity <= 0;` หลังการ `MERGE` ยอดคงคลัง
- เพิ่มการตรวจสอบสต๊อกคงเหลือ (`WITH (UPDLOCK)`) เมื่อ `@transaction_type = 'ADJUST'` และ `@quantity < 0` เพื่อป้องกันการปรับลดสต๊อกติดลบ (`ISNULL(@adj_current_qty, 0) < ABS(@quantity)`)

---

## 2026-11-05 — OEE Dashboard Labor Cost Parity & Dual View Enhancement

**Agent:** Antigravity  
**Feature:** ปรับปรุง Stored Procedures สำหรับคำนวณค่าแรงใน OEE Dashboard ให้สอดคล้องกับระบบ Manpower และ Morning Brief (รองรับ 2 มุมมอง: Actual DL vs BOM Std DL) พร้อมแก้ปัญหา Parameter Whitespace / Trim

### Schema / Stored Procedure Alterations

#### 1. dbo.sp_CalculateActualCostSummary
- ปรับปรุงให้ดึงค่าแรงจริง (Actual DL + OT) จากฟังก์ชันหลัก `dbo.fn_GetManpowerSummary_V2` โดยตรงแบบ Dynamic Date Range
- รองรับการกรองตาม Line (แผนก) และ Team อย่างแม่นยำ พร้อมจัดการ Trim whitespace และแปลงค่า 'All' เป็น NULL

```sql
CREATE OR ALTER PROCEDURE [dbo].[sp_CalculateActualCostSummary]
    @StartDate DATE,
    @EndDate DATE,
    @Line NVARCHAR(50) = NULL,
    @Team NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    -- Clean and normalize inputs
    SET @Line = NULLIF(LTRIM(RTRIM(@Line)), '');
    IF @Line = 'All' SET @Line = NULL;

    SET @Team = NULLIF(LTRIM(RTRIM(@Team)), '');
    IF @Team = 'All' SET @Team = NULL;

    WITH DateRange AS (
        SELECT CAST(@StartDate AS DATE) AS SummaryDate
        UNION ALL
        SELECT DATEADD(DAY, 1, SummaryDate)
        FROM DateRange
        WHERE SummaryDate < CAST(@EndDate AS DATE)
    )
    SELECT 
        ISNULL(SUM(f.Normal_Cost), 0) AS TotalActualDL,
        ISNULL(SUM(f.OT_Cost), 0) AS TotalActualOT,
        ISNULL(SUM(f.Normal_Cost + f.OT_Cost), 0) AS TotalActualDLOT,
        ISNULL(SUM(f.Count_Actual), 0) AS TotalHeadcount,
        ISNULL(SUM(CASE WHEN f.rate_type = 'DAILY' THEN f.Normal_Cost ELSE 0 END), 0) AS DailyActualDL,
        ISNULL(SUM(CASE WHEN f.rate_type LIKE 'MONTHLY%' THEN f.Normal_Cost ELSE 0 END), 0) AS MonthlyActualDL
    FROM DateRange d
    CROSS APPLY dbo.fn_GetManpowerSummary_V2(d.SummaryDate) f
    WHERE (
        -- If Team is selected, match Team across all sections (matching Morning Brief & Manpower Team summary)
        (@Team IS NOT NULL AND (f.hc_group = @Team OR f.team_group = @Team))
        OR
        -- If Team is not selected, filter by Line (if specified) and exclude 'EXCLUDE'
        (@Team IS NULL AND (@Line IS NULL OR f.display_section = @Line) AND ISNULL(f.hc_group, '') != 'EXCLUDE')
    )
    OPTION (MAXRECURSION 366);
END
```

#### 2. dbo.sp_CalculateProductionCostSummary
- เพิ่มการ Sanitization / Trim ค่าพารามิเตอร์ `@Line`, `@Model`, `@Team` เพื่อป้องกันปัญหายอดผลิตและค่าแรงกลายเป็น 0 เมื่อ URL หรือ Client ส่งพารามิเตอร์ที่มีช่องว่างนำหน้า เช่น `' ASSEMBLY'`

---

## 2026-11-04 — Team Planner Filtered Index for Active Tasks (Industry Standard Scalability)

**Agent:** Antigravity  
**Feature:** เพิ่ม Filtered Non-clustered Index บนตาราง `dbo.TeamPlanner_Tasks` โดยคัดกรองเฉพาะงานที่ยังไม่เสร็จสิ้น (`Status <> 'done'`) ซึ่งเป็นชุดข้อมูลร้อน (Hot Data) ที่ใช้งานประจำวัน เพื่อให้การคิวรีเข้ากระดานงานเร็วระดับ Microseconds และลดขนาดดัชนีในหน่วยความจำ RAM ของ SQL Server

### Schema Alterations

#### 1. dbo.TeamPlanner_Tasks
- สร้าง Filtered Index สำหรับ Active Tasks:
```sql
CREATE NONCLUSTERED INDEX IX_TeamPlanner_Tasks_Active
ON dbo.TeamPlanner_Tasks (Visibility, CreatedAt DESC)
INCLUDE (Id, Title, Status, Assignee, StartDate, DueDate, StartTime, EndTime, Priority, ProjectId, SpaceId, CreatedBy)
WHERE Status <> 'done';
```

---

## 2026-11-03 — Team Planner Index Optimization (4,684 Tasks Query Bottleneck Fix)

**Agent:** Antigravity  
**Feature:** เพิ่ม Non-clustered Index บนตาราง `dbo.TeamPlanner_Tasks` เพื่อลดปัญหา Full Table Scan และ Disk Sort ในการดึงข้อมูลงานสาธารณะ (`Visibility = 'public'`) จัดเรียงตาม `CreatedAt DESC` สำหรับหน้ากระดานแผนงาน Team Planner และการ Polling พื้นหลัง

### Schema Alterations

#### 1. dbo.TeamPlanner_Tasks
- สร้างดัชนี (Non-clustered Index) พร้อม Included Columns:
```sql
CREATE NONCLUSTERED INDEX IX_TeamPlanner_Tasks_Vis_Created 
ON dbo.TeamPlanner_Tasks (Visibility, CreatedAt DESC) 
INCLUDE (Id, Title, Status, Assignee, StartDate, DueDate, StartTime, EndTime, Priority, ProjectId, SpaceId, CreatedBy);
```

#### 2. dbo.TeamPlanner_Activities
- สร้างดัชนี (Non-clustered Index) สำหรับเร่งความเร็วการดึง 50 กิจกรรมล่าสุด (`ORDER BY CreatedAt DESC`) ป้องกันการทำ TempDB Sort:
```sql
CREATE NONCLUSTERED INDEX IX_TeamPlanner_Activities_CreatedAt 
ON dbo.TeamPlanner_Activities (CreatedAt DESC);
```

---

## 2026-11-02 — Self-Service Registration, Account Lifecycle & Hybrid PBAC Schema

**Agent:** Antigravity  
**Feature:** ปรับปรุงโครงสร้างฐานข้อมูลรองรับระบบสมัครสมาชิก (Self-Service Registration), การอนุมัติเปิดใช้งาน (Approval Gate), บัญชีชั่วคราวพร้อมวันหมดอายุ (Temporary / Expiring Accounts), และระบบสิทธิ์ผสมผสาน Hybrid RBAC/PBAC ครอบคลุมทั้งบุคคลภายในและภายนอกโรงงาน (Trainees, Contractors, Customers, HQ Executives)

### Schema Alterations

#### 1. dbo.USERS
- เพิ่มคอลัมน์รองรับประเภทบัญชีและวงจรการอนุมัติ:
  - account_type VARCHAR(20) NOT NULL DEFAULT 'employee' (employee, trainee, contractor, customer, executive)
  - approval_status VARCHAR(20) NOT NULL DEFAULT 'approved' (approved, pending, rejected)
  - expires_at DATETIME NULL (วันหมดอายุสำหรับบัญชีชั่วคราว)
  - company_name NVARCHAR(200) NULL (ชื่อบริษัท / สังกัดภายนอก / รหัสคลาส)
  - request_reason NVARCHAR(500) NULL (เหตุผลและวัตถุประสงค์ในการขอเข้าใช้งาน)
  - approved_by VARCHAR(100) NULL (ชื่อผู้กดยืนยันอนุมัติคำขอ)
  - approved_at DATETIME NULL (วันเวลาที่ได้รับการอนุมัติ)

#### 2. dbo.SYS_ROLES
- เพิ่ม Role ใหม่ 4 กลุ่ม:
  - executive (HQ Executive - ผู้บริหารส่วนกลาง / Read-Only Dashboard)
  - contractor (Contractor - ทีมงานภายนอก / ช่างสัญญาจ้างเฉพาะกิจ)
  - customer (Customer - ลูกค้าภายนอก / ตรวจรับสินค้าและรายงานตู้)
  - trainee (Trainee - ผู้เข้าอบรม / ศูนย์การเรียนรู้ Learning Hub)

#### 3. dbo.SYS_PERMISSIONS
- เพิ่มสิทธิ์การเข้าถึงสำหรับโมดูลใหม่:
  - view_learning_hub (module: ACADEMY - เข้าดูบทเรียนใน Learning Hub)
  - take_exam_learning_hub (module: ACADEMY - ทำแบบทดสอบและข้อสอบใบรับรอง)
  - view_transport (module: TRANSPORT - ดูตารางและสายรถรับส่งพนักงาน)
  - book_transport (module: TRANSPORT - จองที่นั่งรถรับส่ง)
  - view_planner (module: PLANNING - ดูแดชบอร์ดแผนงาน Team Planner)
  - manage_planner (module: PLANNING - สร้างและแก้ไขแผนงาน Team Planner)

#### 4. dbo.SYS_ROLE_PERMISSIONS
- ผูกสิทธิ์เริ่มต้น (Baseline Templates) ให้กับ Role ใหม่ทั้งหมด รวมถึงสิทธิ์บริการส่วนกลาง (Transport / Learning Hub / Planner) ให้กับ Operator และ Supervisor

---


## 2026-10-27 — Paint Chem Clear False Out-of-Range on Rinse Water pH (Conta_WR1..4)

**Agent:** Antigravity  
**Feature:** ปรับแก้ค่า is_out_of_range ใน dbo.PAINT_CHEM_LOG สำหรับพารามิเตอร์ Conta_WR1..4 ให้เป็น 0 เนื่องจากเดิมระบบตรวจสอบเทียบกับค่าการปนเปื้อน (pt) ทำให้ค่า pH ของน้ำล้าง (6-8) ถูกตรวจจับเป็นหลุดสเปก (OOR) โดยไม่ถูกต้อง รวม 85 รายการ พร้อมเพิ่มการรองรับ pH_DI สำหรับสถานี 9 (Deionized Water Rinse)

### Data Migration
```sql
UPDATE dbo.PAINT_CHEM_LOG 
SET is_out_of_range = 0 
WHERE parameter_key IN ('Conta_WR1', 'Conta_WR2', 'Conta_WR3', 'Conta_WR4') AND is_out_of_range = 1;
```

---

## 2026-10-27 — Paint Chem Water Level Station Realignment (WR3 -> WR4)

**Agent:** Antigravity  
**Feature:** ปรับย้ายพารามิเตอร์ Water Level จากสถานี 7 (Water Rinse 3) ไปยังสถานี 8 (Water Rinse 4) ให้ตรงตามเอกสารตรวจสอบจริง พร้อมย้ายประวัติข้อมูลที่เคยบันทึกไว้ใน dbo.PAINT_CHEM_LOG จาก WaterLevel_WR3 (station 7) ไปเป็น WaterLevel_WR4 (station 8) จำนวน 121 แถว

### Data Migration
```sql
UPDATE dbo.PAINT_CHEM_LOG
SET station_no = 8, parameter_key = 'WaterLevel_WR4'
WHERE station_no = 7 AND parameter_key = 'WaterLevel_WR3';
```

---

## 2026-10-24 — IQS Multi-Line Expansion (SPOT, BEND, PRESS) & Adaptive Criteria

**Agent:** Antigravity  
**Feature:** ขยายสถาปัตยกรรมระบบ IQS เพื่อรองรับการตรวจเครื่องจักรแบบ Machine-First ครอบคลุมสายการผลิต SPOT, BEND, และ PRESS พร้อมระบบผูกรอบเวลาอัตโนมัติ (Auto-Round)

### Schema Alterations

#### 1. `dbo.IQS_ROUNDS`
- เพิ่มคอลัมน์ `line VARCHAR(30) NOT NULL DEFAULT 'SPOT'` เพื่อระบุสายการผลิตประจำรอบการทดสอบ (`SPOT`, `BEND`, `PRESS`)

#### 2. `dbo.IQS_TEST_RECORDS`
- เพิ่มคอลัมน์รองรับเกณฑ์การตรวจสอบเฉพาะของไลน์ BEND และ PRESS:
  - `custom_check_val_1 DECIMAL(10,3) NULL` (องศาพับ Bending Angle / ความสูงเสี้ยน Burr Height)
  - `custom_check_val_2 DECIMAL(10,3) NULL` (ความยาวปีกพับ Flange Length)
  - `custom_check_text NVARCHAR(100) NULL` (หมายเลขแม่พิมพ์ Die No. / Tooling Code)

---

## 2026-10-24 — Industry 4.0 Skills in SKILL_DEFINITIONS

**Agent:** Antigravity  
**Feature:** ลงทะเบียนทักษะหลักสูตร Industry 4.0 จำนวน 7 หลักสูตร เข้าสู่ตาราง `dbo.SKILL_DEFINITIONS`

### Data Inserted: `dbo.SKILL_DEFINITIONS`

| skill_id | skill_code | skill_name | category | line | display_order | is_active |
|---|---|---|---|---|---|---|
| 15 | `SKILL_ENTERPRISE_APP` | Enterprise Application Design & Development | โปรแกรมและระบบดิจิทัล | ALL | 15 | 1 |
| 16 | `SKILL_MACHINE_VISION` | Machine Vision & Image Processing | เครื่องจักรและวิศวกรรมการผลิต | ALL | 16 | 1 |
| 17 | `SKILL_CAD_CAM` | Advanced CAD/CAM & Mold Engineering | เครื่องจักรและวิศวกรรมการผลิต | ALL | 17 | 1 |
| 18 | `SKILL_CNC_MACHINING` | CNC 4.0 & High Precision Machining | เครื่องจักรและวิศวกรรมการผลิต | ALL | 18 | 1 |
| 19 | `SKILL_EV_BATTERY` | EV Conversion & Battery Technology | เครื่องจักรและวิศวกรรมการผลิต | ALL | 19 | 1 |
| 20 | `SKILL_PLC_AUTOMATION` | PLC Automation & Industrial IoT | เครื่องจักรและวิศวกรรมการผลิต | ALL | 20 | 1 |
| 21 | `SKILL_ROBOTICS` | Industrial Robot & Cobot Automation | เครื่องจักรและวิศวกรรมการผลิต | ALL | 21 | 1 |

---

## 2026-10-19 — MES Learning Hub & Employee Grading Integration

**Agent:** Antigravity  
**Feature:** เชื่อมต่อผลการอบรม MES Learning Hub เข้ากับระบบประเมินเกรดพนักงาน (Employee Grading Dimension 4: Learning / Multi-skill)

### Tables Created

#### `dbo.LEARNING_RECORDS`
บันทึกประวัติการอบรม การสอบวัดผล (Post-Test) และใบรับรองสมรรถนะ (Certificate) รายบุคคลตามมาตรฐาน ISO 9001:2015 Clause 7.2

| Column | Type | Notes |
|---|---|---|
| id | INT IDENTITY PK | |
| emp_id | VARCHAR(50) NOT NULL | รหัสพนักงาน (FK to MANPOWER_EMPLOYEES) |
| course_id | VARCHAR(100) NOT NULL | รหัสหลักสูตร e.g. 'c-ppap', 'c-iso-9001' |
| course_title | NVARCHAR(255) NOT NULL | ชื่อหลักสูตร |
| category | NVARCHAR(100) NULL | หมวดหมู่หลักสูตร |
| status | VARCHAR(30) NOT NULL | 'in_progress', 'completed', 'failed' |
| quiz_score | INT DEFAULT 0 | คะแนนสอบที่ทำได้ |
| quiz_total | INT DEFAULT 0 | จำนวนข้อสอบทั้งหมด |
| quiz_percentage | INT DEFAULT 0 | เปอร์เซ็นต์คะแนนสอบ |
| passed | BIT DEFAULT 0 | 1 = ผ่านเกณฑ์ (≥ 80%), 0 = ไม่ผ่าน |
| certificate_id | VARCHAR(50) NULL | รหัสใบรับรอง เช่น 'SNC-CERT-2026-4115' |
| completed_at | DATETIME NULL | วันที่และเวลาที่สอบผ่านการอบรม |
| created_at | DATETIME DEFAULT GETDATE() | |
| updated_at | DATETIME DEFAULT GETDATE() | |
| CONSTRAINT UQ_Emp_Course | UNIQUE (emp_id, course_id) | พนักงาน 1 คน มี 1 record ต่อหลักสูตร |

**Business Integration Logic:**
- เมื่อพนักงานสอบผ่านแบบทดสอบ Post-Test (≥ 80%) ข้อมูลจะถูกบันทึกลง `dbo.LEARNING_RECORDS`
- ข้อมูลจะถูกนำไปอัปเดตลง `dbo.EMP_SKILLS` ให้มีระดับทักษะ `level = 3` (ชำนาญ/Certified)
- ใน `api_employee_grading.php`: `skill_count` (นับจาก `dbo.EMP_SKILLS WHERE level >= 2`) จะเพิ่มขึ้น ส่งผลให้ `grade_learning` ปรับเป็น A (≥5 ทักษะ), B (≥3), C (≥1), D (0)

---

## 2026-09-07 — Employee Grading Phase 2

**Agent:** Antigravity (Phase 2 Feature Agent)  
**Commit:** `38d10eb`

### Tables Created

#### `dbo.AUDIT_5S`
Stores 5S cross-audit results per production line.

| Column | Type | Notes |
|---|---|---|
| audit_id | INT IDENTITY PK | |
| line | VARCHAR(100) | Production line name |
| audit_date | DATE | Date of audit |
| auditor_emp_id | VARCHAR(50) | Who did the audit (cross-audit) |
| score_seiri/seiton/seiso/seiketsu/shitsuke | INT (0-20 each) | 5 S scores |
| total_score | Computed PERSISTED | Sum of 5 scores |
| grade | Computed PERSISTED | A>=85, B>=70, C>=55, D<55 |
| remarks | NVARCHAR(500) | Optional notes |
| created_at | DATETIME | |

#### `dbo.SKILL_DEFINITIONS`
Master table for skill catalog.

| Column | Type | Notes |
|---|---|---|
| skill_id | INT IDENTITY PK | |
| skill_code | VARCHAR(50) UNIQUE | e.g. WELD_MIG |
| skill_name | NVARCHAR(200) | Thai/English skill name |
| category | NVARCHAR(100) | e.g. Machine, Process, Quality |
| line | VARCHAR(100) NULL | NULL = all lines |
| display_order | INT | Sort order in matrix |
| is_active | BIT | Soft delete |
| created_at | DATETIME | |

#### `dbo.EMP_SKILLS`
Employee skill assessments with level tracking.

| Column | Type | Notes |
|---|---|---|
| id | INT IDENTITY PK | |
| emp_id | VARCHAR(50) | FK to MANPOWER_EMPLOYEES |
| skill_id | INT FK | FK to SKILL_DEFINITIONS |
| level | INT (1-4) | 1=รู้จัก, 2=ทำได้, 3=ชำนาญ, 4=สอนได้ |
| certified_at | DATE NULL | Auto-set when level >= 3 first time |
| certified_by | VARCHAR(50) NULL | emp_id of assessor |
| notes | NVARCHAR(500) | |
| updated_at | DATETIME | |
| updated_by | INT NULL | user_id |
| UNIQUE (emp_id, skill_id) | Constraint | One record per employee per skill |

**Business Logic:**
- `system_grade_learning` = A if skill_count>=5, B>=3, C>=1, D=0 (where skill_count = level>=2 skills)
- `system_grade_5s` = latest AUDIT_5S.grade for the employee's line within the current period

---

## 2026-09-16 — PAINT Line Chemical Control Check Sheet

**Agent:** Antigravity
**Feature:** ระบบบันทึกเคมีสีไลน์ PAINT (Parameter & Chemicals Control Check Sheet)

### Tables Created

#### `dbo.PAINT_CHEM_SHEET_HEADER`
Header สำหรับใบบันทึกแต่ละวัน/กะ

| Column | Type | Notes |
|---|---|---|
| header_id | INT IDENTITY PK | |
| log_date | DATE NOT NULL | วันที่บันทึก |
| shift | VARCHAR(10) NOT NULL | 'DAY' หรือ 'NIGHT' |
| conveyor_speed | DECIMAL(5,2) | Speed Conveyor (m/min) — Painting Condition |
| bake_oven_temp | DECIMAL(6,2) | Bake Oven Temp (°C) |
| dry_oven_temp | DECIMAL(6,2) | Dry Oven Temp (°C) |
| note | NVARCHAR(1000) | หมายเหตุ |
| prepared_by | INT FK → USERS.id | ผู้เตรียม |
| checked_by | INT FK → USERS.id | ผู้ตรวจสอบ |
| approved_by | INT FK → USERS.id | ผู้อนุมัติ |
| status | VARCHAR(20) | 'DRAFT' / 'SUBMITTED' / 'APPROVED' |
| created_at | DATETIME | |
| updated_at | DATETIME | |
| UNIQUE(log_date, shift) | Constraint | 1 ใบต่อวัน/กะ |

#### `dbo.PAINT_CHEM_LOG`
Log ค่าพารามิเตอร์แต่ละ Station × Time Slot

| Column | Type | Notes |
|---|---|---|
| log_id | INT IDENTITY PK | |
| header_id | INT FK → PAINT_CHEM_SHEET_HEADER | |
| time_slot | VARCHAR(20) | เช่น '08:00-09:00', '20:00-22:00' |
| station_no | TINYINT (1–9) | หมายเลข Station |
| parameter_key | VARCHAR(50) | เช่น 'F_Al', 'Temperature', 'Pressure' |
| before_value | DECIMAL(10,3) | ค่าก่อนปรับ |
| after_value | DECIMAL(10,3) | ค่าหลังปรับ |
| chemical_added_kg | DECIMAL(10,3) | กก. ที่เติม (เฉพาะบาง parameter) |
| is_overflow | BIT | สำหรับ Water level / Flow check |
| is_out_of_range | BIT DEFAULT 0 | คำนวณ server-side |
| recorded_by | INT FK → USERS.id | |
| recorded_at | DATETIME | |
| note | NVARCHAR(500) | |
| UNIQUE(header_id, time_slot, station_no, parameter_key) | Constraint | UPSERT safe |

**Indexes:** `IX_PCL_HEADER(header_id)`, `IX_PCL_DATE_SLOT(header_id, time_slot)`

### 2026-10-05 — PAINT_CHEM_LOG: station 10 (Ovens) and slot-level extras
- `CK_PCL_STATION` now allows `station_no` 1-10 (was 1-9). Station 10 = Ovens.
- Station 10 `parameter_key` values: `BakeOvenTemp`, `DryOvenTemp`, `ConveyorSpeed` (value in `before_value`), `SlotNote` (text in `note`, max 500 chars, one row per time slot).
- `PAINT_CHEM_SHEET_HEADER.conveyor_speed / bake_oven_temp / dry_oven_temp` are no longer written by the application (legacy columns kept; `note` kept as legacy read-only text shown first in the PDF Note box).

---

## 2026-10-12 — Store Management: Warehouse Zone Mapping for Cycle Count

**Agent:** Antigravity  
**Feature:** จัดการโซนคลังสินค้า (Dynamic Zone Mapping for Cycle Count)

### Column Added to `dbo.LOCATIONS`

| Column | Type | Notes |
|---|---|---|
| `zone_name` | NVARCHAR(50) NULL | ชื่อโซนสำหรับจัดกลุ่มคลังสินค้า เช่น 'โซน A (Zone A)', 'โซน B (ย่อย)' เพื่อแสดงใน Visual Map |

```sql
ALTER TABLE dbo.LOCATIONS ADD zone_name NVARCHAR(50) NULL;
```

---

## 2026-10-14 — Store Management: Cycle Count Manual Approval Stored Procedure Update

**Agent:** Antigravity  
**Feature:** Phase 1.2 End-to-End Manual Approval & Location Synchronization

### Stored Procedure Updated: `dbo.sp_Store_ApproveCycleCount`
- **Location Synchronization:** When approving a count for a specific pallet/tag (`@serial_no IS NOT NULL`), synchronizes `RM_SERIAL_TAGS.location_id = @location_id` so that pallets discovered in wrong locations (ของหลงคลัง) correctly transfer to their counted location upon approval.
- **Negative Variance Safety:** Protects against negative variance underflow with `CASE WHEN current_qty + @diff_qty < 0 THEN 0 ELSE current_qty + @diff_qty END`.
- **Ledger Auditability:** Preserves `STOCK_TRANSACTIONS` logging with `reference_id = 'CC-' + CAST(@count_id AS VARCHAR)` and transaction types `ADJ_IN` / `ADJ_OUT`.

---

## 2026-10-14 — Store Management: Two-Tier Blind Recount Protocol (Phase 3.2)

**Agent:** Antigravity  
**Feature:** Phase 3.2 Two-Tier Blind Recount Protocol & Strict Manual Decision

### Columns Added to `dbo.INVENTORY_CYCLE_COUNTS`

| Column | Type | Notes |
|---|---|---|
| `is_flagged_recount` | BIT NOT NULL DEFAULT 0 | 1 = ตรวจพบยอดดิฟสูง เข้าเกณฑ์ต้องนับซ้ำรอบที่ 2 (Tier 2 Blind Recount) |
| `count1_qty` | DECIMAL(18,4) NULL | ยอดที่ตรวจนับได้ในรอบแรก |
| `count1_user_id` | INT NULL | รหัสพนักงานที่ตรวจนับรอบแรก |
| `count1_at` | DATETIME NULL | เวลาที่ตรวจนับรอบแรก |
| `recount_qty` | DECIMAL(18,4) NULL | ยอดที่ตรวจนับได้ในรอบที่ 2 (Blind Recount) |
| `recount_user_id` | INT NULL | รหัสพนักงานที่ตรวจนับรอบที่ 2 |
| `recount_at` | DATETIME NULL | เวลาที่ตรวจนับรอบที่ 2 |
| `manager_choice` | VARCHAR(30) NULL | ทางเลือกที่ผู้จัดการตัดสินใจ ('USE_COUNT_1', 'USE_RECOUNT', 'KEEP_SYSTEM') |
| `decision_reason` | NVARCHAR(255) NULL | เหตุผลกำกับการตัดสินใจของผู้จัดการ |

---

## 2026-10-15 — Store Management: Wrong Location Pallet Relocation & Approval Fix

**Agent:** Antigravity  
**Feature:** Automatic Relocation Synchronization for Wrong Location Pallets

### Stored Procedure Updated: `dbo.sp_Store_ApproveCycleCount`
- **Physical Tag Relocation:** When `@final_actual > 0` (e.g., pallet found in wrong location B with physical count), updates `RM_SERIAL_TAGS.location_id = @location_id` and sets `current_qty = @final_actual` directly to match the counted quantity on the pallet.
- **Relocation Preservation on Missing Tag Approval:** When `@final_actual = 0` (e.g., location A writes off missing tag), only sets `current_qty = 0` if `RM_SERIAL_TAGS.location_id == @location_id`. If the tag has already been discovered and transferred to another location, preserves the tag's new location and quantity intact.
---

## 2026-10-16 — Store Management: Two-Sided Atomic Relocation & Status Revive

**Agent:** Antigravity  
**Feature:** Single-Click Two-Sided Atomic Relocation in Cycle Count Approval & Tag Revival

### Stored Procedure Updated: `dbo.sp_Store_ApproveCycleCount`
- **Two-Sided Atomic Stock Relocation:** When a tag is discovered at location B but recorded at location A (`@tag_current_loc != @location_id`), approving location B executes an atomic relocation:
  1. Deducts `@final_actual` from location A (`sp_UpdateOnhandBalance -@final_actual`, logged as `RELOC_OUT`).
  2. Adds `@final_actual` to location B (`sp_UpdateOnhandBalance +@final_actual`, logged as `RELOC_IN`).
  3. Updates `RM_SERIAL_TAGS`: `location_id = @location_id`, `current_qty = @final_actual`, `status = 'AVAILABLE'`.
  4. Automatically resolves pending cycle count records for this tag at location A (`status = 'APPROVED'`, `manager_choice = 'AUTO_RELOCATED'`), eliminating double-approvals and zeroing total warehouse stock impact (net stock change = 0).
  5. Includes safety guard against double-deduction if location A was already previously approved.
- **Tag Status Revival (`status = 'AVAILABLE'`):** Whenever a tag is approved with `@final_actual > 0` (including PRD returned tags or normal counts), its status is restored to `'AVAILABLE'`, making it immediately visible and eligible for Material Requisition.

---

## 2026-10-22 — In-process Quality System (IQS) Phase 1: Pull Test & Spot Weld Inspection

**Agent:** Antigravity  
**Feature:** ระบบบันทึกผลการทดสอบแรงดึง (Pull Test), เช็คเคาะ, เช็คระยะ และพารามิเตอร์ตู้คอนโทรลสำหรับไลน์เครื่องจักร Spot Welding แทนการส่งใน Line / ใบกระดาษ เพื่อรองรับการ Audit ตามมาตรฐานสากล

### Tables Created

#### 1. `dbo.IQS_ROUND_TEMPLATES`
ตารางแม่แบบช่วงเวลาการทดสอบมาตรฐาน (Configurable Standard Time Slots)
| Column | Type | Notes |
|---|---|---|
| `template_id` | INT IDENTITY PRIMARY KEY | รหัสแม่แบบ |
| `template_code` | VARCHAR(50) NOT NULL | เช่น 'ROUND_0830', 'ROUND_1030', 'ROUND_1300' |
| `template_name` | NVARCHAR(100) NOT NULL | เช่น N'รอบเช้า (08:30)', N'รอบสาย (10:30)' |
| `std_time` | TIME(0) NULL | เวลามาตรฐาน เช่น '08:30:00' |
| `shift` | VARCHAR(20) DEFAULT 'Day' | กะทำงาน ('Day', 'Night', 'OT') |
| `sort_order` | INT DEFAULT 1 | ลำดับการแสดงผล |
| `is_active` | BIT DEFAULT 1 | 1 = ใช้งาน, 0 = ปิดใช้งาน |
| `created_at` | DATETIME DEFAULT GETDATE() | |

#### 2. `dbo.IQS_ROUNDS`
ตารางบันทึกหัวรอบการทดสอบ (Inspection Round Header)
| Column | Type | Notes |
|---|---|---|
| `round_id` | INT IDENTITY PRIMARY KEY | รหัสรอบ |
| `round_number` | VARCHAR(50) NOT NULL UNIQUE | รหัสอ้างอิง เช่น 'IQS-20261022-R01' |
| `plan_date` | DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE) | วันที่ทดสอบ |
| `template_id` | INT NULL | FK to IQS_ROUND_TEMPLATES (NULL ถ้าเป็นรอบเปิดเองพิเศษ) |
| `round_name` | NVARCHAR(100) NOT NULL | ชื่อรอบ |
| `shift` | VARCHAR(20) DEFAULT 'Day' | |
| `primary_tester_id` | INT NOT NULL | FK to USERS.id (ผู้ล็อกอินหลัก) |
| `co_tester_id_1` | INT NULL | FK to USERS.id (ผู้ร่วมทดสอบคนที่ 2) |
| `co_tester_id_2` | INT NULL | FK to USERS.id (ผู้ร่วมทดสอบคนที่ 3) |
| `status` | VARCHAR(30) NOT NULL DEFAULT 'OPEN' | 'OPEN', 'SUBMITTED', 'COMPLETED_WITH_NG', 'VOID' |
| `started_at` | DATETIME NOT NULL DEFAULT GETDATE() | เวลาเริ่มรอบ (จาก Server ห้ามย้อนหลัง) |
| `submitted_at` | DATETIME NULL | เวลาส่ง/ปิดรอบ |
| `notes` | NVARCHAR(500) NULL | หมายเหตุเพิ่มเติม |
| `created_at` | DATETIME DEFAULT GETDATE() | |

#### 3. `dbo.IQS_TEST_RECORDS`
ตารางบันทึกผลการทดสอบแยกตามเครื่องจักร (Per Machine Inspection Record)
| Column | Type | Notes |
|---|---|---|
| `record_id` | INT IDENTITY PRIMARY KEY | รหัสบันทึก |
| `round_id` | INT NOT NULL | FK to IQS_ROUNDS.round_id |
| `machine_id` | INT NOT NULL | FK to PE_MACHINES.machine_id |
| `machine_code` | NVARCHAR(50) NOT NULL | รหัสเครื่องจักร เช่น 'ROB-SPOT-001', 'SPOT-35K-001' |
| `sku` | NVARCHAR(100) NULL | รุ่นสินค้า / Part SKU (กรอกเอง เช่น '56 TC') |
| `po_no` | NVARCHAR(100) NULL | เลขที่ PO (กรอกเอง) |
| `thickness` | DECIMAL(10,3) NULL | ความหนาวัสดุ T (มม.) |
| `pull_result` | VARCHAR(10) NOT NULL | ผลทดสอบแรงดึง: 'OK', 'NG', 'SKIP' |
| `knock_check_val` | DECIMAL(10,3) NULL | ผลเช็คเคาะ (กรอกตัวเลขมม./ค่าตรวจวัด) |
| `distance_check_val` | DECIMAL(10,3) NULL | ผลเช็คระยะ (กรอกตัวเลขมม./ระยะ Pitch) |
| `recorded_at` | DATETIME NOT NULL DEFAULT GETDATE() | เวลาบันทึกจริงจาก Server (Real-time Audit Timestamp) |
| `is_skipped` | BIT DEFAULT 0 | 1 = เครื่องหยุดงาน/ไม่มีงานในรอบนี้ |
| `skip_reason` | NVARCHAR(255) NULL | เหตุผลที่ข้ามเครื่อง |
| `ng_status` | VARCHAR(30) NULL | 'PENDING_APPROVAL', 'APPROVED', 'RETESTED' |
| `ng_remark` | NVARCHAR(500) NULL | อาการ NG / รายละเอียด |
| `approved_by` | INT NULL | FK to USERS.id (หัวหน้างานที่อนุมัติผล NG) |
| `approved_at` | DATETIME NULL | เวลาที่อนุมัติ |
| `created_at` | DATETIME DEFAULT GETDATE() | |

#### 4. `dbo.IQS_ATTACHMENTS`
ตารางจัดเก็บไฟล์รูปถ่ายหลักฐานการทดสอบ (Photos Audit Proof)
| Column | Type | Notes |
|---|---|---|
| `attach_id` | INT IDENTITY PRIMARY KEY | รหัสไฟล์แนบ |
| `record_id` | INT NOT NULL | FK to IQS_TEST_RECORDS.record_id |
| `attach_type` | VARCHAR(30) NOT NULL | 'PULL_TEST' (รูปชิ้นงานดึง), 'CONTROL_PANEL' (รูปหน้าตู้คอนโทรล), 'OTHER' |
| `file_path` | NVARCHAR(500) NOT NULL | ที่อยู่ไฟล์ (uploads/iqs/YYYY-MM/...) |
| `file_name` | NVARCHAR(255) NOT NULL | ชื่อไฟล์เดิม |
| `file_size` | INT NOT NULL | ขนาดไฟล์ (bytes) |
| `sha256_hash` | CHAR(64) NOT NULL | ลายพิมพ์ดิจิทัล SHA-256 ป้องกันการปลอมแปลง |
| `uploaded_at` | DATETIME DEFAULT GETDATE() | วันเวลาที่อัปโหลด |

#### 5. `dbo.IQS_AUDIT_LOGS`
ตารางบันทึก Audit Trail ของระบบ IQS
| Column | Type | Notes |
|---|---|---|
| `log_id` | INT IDENTITY PRIMARY KEY | รหัสบันทึก |
| `record_id` | INT NULL | FK to IQS_TEST_RECORDS |
| `round_id` | INT NULL | FK to IQS_ROUNDS |
| `action_type` | VARCHAR(50) NOT NULL | 'CREATE_ROUND', 'SUBMIT_RECORD', 'SUBMIT_ROUND', 'NG_ACTION', 'UPDATE_RECORD' |
| `user_id` | INT NOT NULL | FK to USERS.id |
| `user_fullname` | NVARCHAR(200) NULL | |
| `old_data` | NVARCHAR(MAX) NULL | JSON ข้อมูลเดิมก่อนแก้ไข |
| `new_data` | NVARCHAR(MAX) NULL | JSON ข้อมูลใหม่ |
| `ip_address` | VARCHAR(50) NULL | |
| `logged_at` | DATETIME DEFAULT GETDATE() | |

---

## 2026-11-20: 4D Grading Upgrade (5S Multi-Auditor Committee & Learning Mandatory Cycles)

### `dbo.AUDIT_5S_ROUNDS` (New Table)
| Column | Type | Notes |
|---|---|---|
| `round_id` | INT IDENTITY(1,1) PRIMARY KEY | รหัสรอบการตรวจประเมิน 5ส |
| `eval_period` | VARCHAR(10) NOT NULL | งวดประเมิน (`YYYY-MM`) |
| `line` | VARCHAR(100) NOT NULL | สายการผลิต/แผนก |
| `round_name` | NVARCHAR(150) NOT NULL | ชื่อรอบตรวจ 5ส |
| `audit_date` | DATE NOT NULL | วันที่ตรวจประเมิน |
| `required_auditors` | INT NOT NULL DEFAULT 3 | จำนวนกรรมการ 3–5 คน (`CHECK BETWEEN 3 AND 5`) |
| `submitted_count` | INT NOT NULL DEFAULT 0 | จำนวนกรรมการที่ส่งผลแล้ว |
| `status` | VARCHAR(20) NOT NULL DEFAULT 'OPEN' | `OPEN` / `COMPLETED` / `LOCKED` |
| `weighted_score` | DECIMAL(6,2) NULL | คะแนนเฉลี่ยรวมแบบหารเท่า (`1/N`) จากกรรมการที่ส่ง |
| `final_grade` | VARCHAR(1) NULL | เกรดรวม 5ส (`>=85 A`, `>=70 B`, `>=55 C`, `<55 D`) |
| `notes` | NVARCHAR(500) NULL | หมายเหตุรอบตรวจ |
| `created_by` | VARCHAR(50) NULL | ผู้สร้างรอบ |
| `created_at` | DATETIME NOT NULL DEFAULT GETDATE() | |
| `updated_at` | DATETIME NOT NULL DEFAULT GETDATE() | |

### `dbo.AUDIT_5S_COMMITTEE` (New Table)
| Column | Type | Notes |
|---|---|---|
| `id` | INT IDENTITY(1,1) PRIMARY KEY | |
| `round_id` | INT NOT NULL | FK -> `dbo.AUDIT_5S_ROUNDS(round_id)` ON DELETE CASCADE |
| `auditor_emp_id` | VARCHAR(50) NOT NULL | รหัสพนักงานกรรมการผู้ตรวจ (`UQ_AUDIT_5S_COMMITTEE_ROUND_EMP`) |
| `auditor_name` | NVARCHAR(200) NULL | ชื่อกรรมการ |
| `assigned_role` | NVARCHAR(50) NOT NULL DEFAULT 'AUDITOR' | บทบาท (`CHAIR` / `AUDITOR`) — คิดน้ำหนักหารเท่า `1/N` |
| `weight_pct` | DECIMAL(6,2) NOT NULL DEFAULT 1.00 | สัดส่วนน้ำหนักกำกับ (Equal Weight) |
| `is_completed` | BIT NOT NULL DEFAULT 0 | สถานะส่งผลประเมินของกรรมการ |
| `audit_id` | INT NULL | FK อ้างอิง `dbo.AUDIT_5S(audit_id)` |
| `submitted_at` | DATETIME NULL | เวลาที่ส่งผลตรวจ |
| `assigned_by` | VARCHAR(50) NULL | |
| `created_at` | DATETIME NOT NULL DEFAULT GETDATE() | |

### `dbo.AUDIT_5S` (Alter Table)
| Column | Type | Notes |
|---|---|---|
| `round_id` | INT NULL | เชื่อมรอบตรวจ 5ส (`AUDIT_5S_ROUNDS`) พร้อม `UQ_AUDIT_5S_ROUND_AUDITOR` |
| `auditor_weight` | DECIMAL(6,2) NULL | น้ำหนักคะแนนของกรรมการในรอบนั้น |
| `status` | VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED' | สถานะใบตรวจ (`SUBMITTED` / `LOCKED`) |

### `dbo.AUDIT_5S_PHOTOS` (New Table)
| Column | Type | Notes |
|---|---|---|
| `photo_id` | INT IDENTITY(1,1) PRIMARY KEY | รหัสรูปหลักฐาน 5ส |
| `audit_id` | INT NOT NULL | FK -> `dbo.AUDIT_5S(audit_id)` ON DELETE CASCADE |
| `round_id` | INT NULL | รหัสรอบตรวจ 5ส |
| `category_5s` | VARCHAR(20) NOT NULL DEFAULT 'GENERAL' | หมวด `SEIRI` / `SEITON` / `SEISO` / `SEIKETSU` / `SHITSUKE` / `GENERAL` |
| `file_name` | VARCHAR(255) NOT NULL | ชื่อไฟล์ภาพที่จัดเก็บใน `/MES/MES/uploads/5s_audits/` (นอก `page/`) |
| `file_path` | VARCHAR(300) NOT NULL | Relative path (`uploads/5s_audits/<file>`) |
| `original_name` | NVARCHAR(255) NULL | ชื่อไฟล์ต้นฉบับ |
| `caption` | NVARCHAR(300) NULL | คำอธิบายจุดที่ตรวจพบ |
| `uploaded_by` | VARCHAR(50) NULL | รหัสผู้ตรวจผู้อัปโหลด |
| `uploaded_at` | DATETIME NOT NULL DEFAULT GETDATE() | |

### `dbo.LEARNING_CURRICULUM_RULES` (New Table)
| Column | Type | Notes |
|---|---|---|
| `rule_id` | INT IDENTITY(1,1) PRIMARY KEY | รหัสกฎหลักสูตรบังคับ/หน่วยกิต |
| `course_id` | VARCHAR(100) NOT NULL | รหัสหลักสูตร Learning Hub (เช่น `c-iso-45001`) |
| `course_title` | NVARCHAR(255) NOT NULL | ชื่อหลักสูตร |
| `hc_group_filter` | VARCHAR(50) NOT NULL DEFAULT 'ALL' | กรองกลุ่มกำลังคน (`ALL` / `TEAM 1` / `EXCLUDE`) |
| `department_filter` | NVARCHAR(100) NOT NULL DEFAULT 'ALL' | กรองตาม `department_api` หรือ `ALL` |
| `line_filter` | VARCHAR(100) NOT NULL DEFAULT 'ALL' | กรองตาม `line` หรือ `ALL` |
| `tier_filter` | VARCHAR(20) NOT NULL DEFAULT 'ALL' | กรองตามระดับตำแหน่ง (`ALL` / `TIER_1` / `TIER_2` / `TIER_3`) |
| `requirement_type` | VARCHAR(20) NOT NULL DEFAULT 'MANDATORY' | ประเภทหลักสูตร (`MANDATORY` / `ELECTIVE`) |
| `reset_cycle` | VARCHAR(20) NOT NULL DEFAULT 'MONTHLY' | รอบรีเซ็ท (`MONTHLY` 1 เดือน / `QUARTERLY` 3 เดือน / `NONE`) |
| `credits` | DECIMAL(4,1) NOT NULL DEFAULT 1.0 | หน่วยกิตที่ได้รับเมื่อสอบผ่าน |
| `pass_score_pct` | INT NOT NULL DEFAULT 80 | เกณฑ์คะแนนขั้นต่ำ (%) |
| `is_active` | BIT NOT NULL DEFAULT 1 | สถานะใช้งาน |
| `notes` | NVARCHAR(300) NULL | |
| `created_by` | VARCHAR(50) NULL | |
| `created_at` | DATETIME NOT NULL DEFAULT GETDATE() | |
| `updated_at` | DATETIME NOT NULL DEFAULT GETDATE() | |

### `dbo.LEARNING_RECORDS` (Alter Table)
| Column | Type | Notes |
|---|---|---|
| `cycle_key` | VARCHAR(20) NOT NULL DEFAULT 'PERM' | รหัสรอบ (`YYYY-MM`, `YYYY-QN`, หรือ `PERM` — แทน `UQ_Emp_Course` ด้วย `UQ_Emp_Course_Cycle(emp_id, course_id, cycle_key)`) |
| `rule_id` | INT NULL | รหัสกฎ `LEARNING_CURRICULUM_RULES` ที่ใช้รอบนั้น |
| `expires_at` | DATE NULL | วันหมดอายุของรอบทบทวน (`NULL` สำหรับถาวร) |

---

## 2026-11-23: 5S Persistent Default Committee Roster & Unlimited Auditors

### `dbo.AUDIT_5S_ROUNDS` (Alter Constraint)
- **Dropped Constraint:** `CK_AUDIT_5S_ROUNDS_REQ` (`required_auditors BETWEEN 3 AND 5`)
- **Added Constraint:** `CK_AUDIT_5S_ROUNDS_REQ_V2` (`required_auditors >= 1`) — ยกเลิกข้อจำกัดสูงสุด 5 คน รองรับคณะกรรมการตรวจ 5ส ทั้งแผนก/ออฟฟิศ (10+ คน) โดยยังคงคำนวณคะแนนหารเท่า (`1/N`) จากจำนวนผู้ส่งผลจริง

### `dbo.AUDIT_5S_DEFAULT_COMMITTEE` (New Table)
ตารางเก็บรายชื่อคณะกรรมการ 5ส ประจำถาวร (Persistent Default Roster — ตั้งค่าครั้งเดียวใช้ต่อเนื่องทุกรอบจนกว่า Admin จะเปลี่ยนแปลง)
| Column | Type | Notes |
|---|---|---|
| `id` | INT IDENTITY(1,1) PRIMARY KEY | รหัสลำดับ |
| `auditor_emp_id` | VARCHAR(50) NOT NULL UNIQUE | รหัสพนักงานกรรมการ (`UQ_AUDIT_5S_DEFAULT_EMP`) |
| `auditor_name` | NVARCHAR(200) NOT NULL | ชื่อ-สกุลกรรมการ |
| `assigned_role` | NVARCHAR(50) NOT NULL DEFAULT 'AUDITOR' | บทบาท (`CHAIR` / `AUDITOR`) |
| `assigned_lines` | NVARCHAR(MAX) NOT NULL DEFAULT 'ALL' | `'ALL'` (ตรวจได้ทุกสายเป็นค่าเริ่มต้น) หรือ JSON Array ของสายที่รับผิดชอบเฉพาะจุด |
| `is_active` | BIT NOT NULL DEFAULT 1 | สถานะใช้งาน |
| `created_by` | VARCHAR(50) NULL | ผู้บันทึก |
| `created_at` | DATETIME NOT NULL DEFAULT GETDATE() | |
| `updated_at` | DATETIME NOT NULL DEFAULT GETDATE() | |





