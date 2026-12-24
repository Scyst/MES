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


> Older migrations (2026-11 and earlier) archived to .agents/archive/db_changes_2026_11_and_older.md.
