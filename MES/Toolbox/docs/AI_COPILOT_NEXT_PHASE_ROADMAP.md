# MES AI Copilot (Local LLM) — Next-Phase Engineering Roadmap

- **Last Updated:** 2026-12-12
- **Author / Context:** บันทึกแผนพัฒนาต่อจากผลการทดสอบระบบ Local LLM บน PoC (`http://10.1.8.207:11434`, Dell Pro Max Tower T2 • RTX A1000 8 GB VRAM)

---

## Baseline สถานะปัจจุบัน (Verified Live as of 2026-12-09)
- **Inference & Embedding:** Ollama On-Premise `qwen3.5:4b` (Chat + Vision + Tool Calling, `num_ctx: 8192`) + `bge-m3:567m` (`1024-dim` Hybrid RAG)
- **Security Hard Lock:** `AI_ALLOW_CLOUD_API = false` ใน `morningBriefAi.php`, คอมเมนต์ `GEMINI_API_KEY` ใน `.env`, ปุ่ม `🌐 ท่องเน็ต` ปิดเป็นค่าเริ่มต้น (`100% On-Premise`)
- **Knowledge Corpus:** `168` เอกสาร / `2,252 chunks` (`19.97 MB` ใน `Toolbox/public/api/ai/data/factory_knowledge_1024.json`) ครอบคลุม Paint Shop, MES Blueprint, ISO 9001/14001/17025/45001, PPAP, CTPAT 114 หน้า, รง.4 16 อาคาร, มาตรฐาน QA Incoming & Foam
- **UI/UX:** `AiMarkdownContent.jsx` (XSS-safe Markdown & Table Renderer), แสดง Model Badge จริง (`Local: qwen3.5:4b`), จัดลำดับ Quick Prompt ตามความถี่รายวัน, History `10` ข้อความ (`5` รอบ)

---

## Phase A — แก้ปัญหาคุณภาพคำตอบ 4 จุดที่พบจากบทสนทนาทดสอบจริง (✅ Completed & Deployed 2026-12-12)

### A1. รองรับคำถามแนวโน้มครึ่งปี / รายเดือนย้อนหลัง (`"ขอดูแนวโน้มของครึ่งปีที่ผ่านมาหน่อย"`)
- **สาเหตุที่พบ:**
  1. `classifyPromptIntent()` (`morningBriefAi.php`) ใน regex `$isProd` ยังขาดคำว่า `ครึ่งปี|ไตรมาส|ปีนี้|ย้อนหลัง|แนวโน้ม|trend|quarter|q[1-4]|6\s*เดือน|3\s*เดือน|ที่ผ่านมา` ทำให้คำถามตกไปเป็น `general_chat` (`ToolsSent = 0`) และโมเดล `4B` ตอบมั่วว่า *"ระบบแสดงได้แค่วันปัจจุบัน 2026-12-09 / กดเปิดปุ่มท่องเน็ต / ข้อมูลเป็นการจำลองสถานการณ์"*
  2. `AI_TOOL_MAX_RANGE_DAYS = 92` (`morningBriefTools.php`) จำกัด `get_range_report` ให้ดึงได้ไม่เกิน ~3 เดือน (92 วัน) จึงดึงครึ่งปี (180 วัน) ใน Tool เดียวไม่ได้
- **แนวทางแก้ไข:**
  1. เพิ่มคำสำคัญ `ครึ่งปี|ไตรมาส|ปีนี้|ย้อนหลัง|แนวโน้ม|trend|quarter|q[1-4]|\d+\s*เดือน|ที่ผ่านมา` ใน `$isProd` ของ `classifyPromptIntent()`
  2. เพิ่ม Tool ใหม่ `get_monthly_trend_report(months: 3..12)` ใน `morningBriefTools.php` ใช้ SQL Server `GROUP BY FORMAT(ProductionDate, 'yyyy-MM')` คืนตารางสรุปรายเดือน (ยอดขาย, FG Qty, ค่าแรง, พลังงาน, EBITDA Proxy, Gross Margin %, เทียบเป้าเดือนละ ~52M) เพื่อประหยัด Token และให้โมเดลตอบแนวโน้ม 6–12 เดือนได้แม่นยำใน 1 Call

### A2. ป้องกันคำว่า `"สูงกว่าเป้า"` สลับกับ `"ต่ำกว่าเป้า"`
- **สาเหตุที่พบ:** ในแชทวันที่ `2026-12-08` AI ตอบว่า *"ยอดขาย: 1,995,738 บาท (สูงกว่าเป้า ได้ 99.8% ขาดเพียง 4,262 บาท)"* — ขัดแย้งในประโยคเดียวเพราะโมเดล `4B` เรียบเรียงคำเองเวลาตัวเลขเกือบถึง 2M
- **แนวทางแก้ไข:**
  1. สร้างฟิลด์ `revenue_headline_th` ที่ประกอบประโยคสำเร็จรูปจาก PHP ใน `queryDailyReport()` และ `queryRangeReport()` เช่น:
     `"ยอดขาย 1,995,738 บาท — ต่ำกว่าเป้า 2,000,000 บาท (ทำได้ 99.8%, ขาด 4,262 บาท)"`
  2. สั่งใน System Prompt ให้โมเดล **คัดลอกข้อความใน `revenue_headline_th` มาใช้ตรงๆ ห้ามเรียบเรียงสถานะเป้าใหม่**

### A3. ป้องกันการตื่นตระหนกกับตัวเลขระหว่างวัน (`13:34 น.`)
- **สาเหตุที่พบ:** เวลาถาม `"สรุปข้อมูลประจำวัน"` ตอน `13:34 น.` (เพิ่งเดินกะเช้าได้ครึ่งวัน, กะดึกยังไม่เข้า) AI ตีความว่า *"ทำได้เพียง 8.8% / IpH ต่ำกว่าเกณฑ์อย่างมหาศาล"* ราวกับปิดวันแล้ว
- **แนวทางแก้ไข:**
  1. ใน `queryDailyReport()` เมื่อ `$targetDate === getProductionToday()` ให้ส่งฟิลด์ `is_partial_day: true` และ `partial_day_note_th: "ข้อมูลสะสมระหว่างวัน ณ เวลา HH:MM น. (รอบวันผลิต 08:00–08:00 น. ยังไม่ปิดวัน และกะดึกยังไม่เริ่มงาน)"`
  2. ให้โมเดลขึ้นหัวข้อว่า `(ข้อมูลระหว่างวัน ณ เวลา ... ยังไม่ปิดยอดวัน)` แทนการฟันธงว่าต่ำกว่าเป้าตลอดวัน

### A4. แก้อาการย้อนแย้งในรายงานซ่อมบำรุง (`PE Backlog`)
- **สาเหตุที่พบ:** AI ตอบบรรทัดแรกว่า *"ใบงานใหม่วันนี้: 2 ใบ"* แต่บรรทัดสุดท้ายกลับเขียนว่า *"สถานะปัจจุบัน: ไม่มีใบงานใหม่เปิดเพิ่ม"* เพราะใน System Prompt (`morningBriefAi.php`) มีตัวอย่างประโยคว่า *"ห้ามตอบว่าไม่พบรายการเพียงเพราะวันนี้ไม่มีการเปิดใบงานใหม่"* ซึ่งโมเดล `4B` จำแพตเทิร์นคำนี้ไปตอบซ้ำแม้มีใบงานใหม่ 2 ใบ
- **แนวทางแก้ไข:**
  1. ปรับประโยค Prompt ส่วน PE Backlog ให้สั้นลง และลบประโยคตัวอย่างที่ทำให้โมเดลเข้าใจผิด
  2. เพิ่มฟิลด์ `pe_summary_th` ใน `queryMaintenanceReport()` ที่คำนวณจาก PHP ตรงตัว (`"วันนี้เปิดใบงานใหม่ X ใบ | ค้างสะสมทั้งหมด Y ใบ (Critical A, High B)"`)

---

## Phase B — AI Knowledge Center (Self-Service Upload + Admin Approval HITL Pipeline) (✅ Completed & Deployed 2026-12-12)

ออกแบบตามมาตรฐาน **Enterprise Knowledge Governance / Human-in-the-Loop (HITL) RAG Ingestion**:

1. **5 ขั้นตอนการทำงาน (Decoupled Upload vs. Live Index):**
   - **Stage 1 — Department Upload (`PENDING_REVIEW`):** ผู้ใช้แผนก QA/PE/DCC อัปโหลด `.pdf`, `.docx`, `.xlsx`, `.md` พร้อมระบุ Title, Category, Revision และ Access Scope (`ALL_STAFF`, `ENGINEER_QA`, `EXEC_ONLY`) ไฟล์เก็บใน Staging Quarantine (AI ยังค้นไม่เห็น)
   - **Stage 2 — Auto-Extraction / OCR & DLP Pre-Scan:** ระบบหลังบ้านสกัดข้อความ (Text หรือ Vision OCR ผ่าน `10.1.8.207:11434`) พร้อมสแกนหาคำเสี่ยง (เลขบัตรประชาชน/PDPA, ราคาวัตถุดิบ/ใบเสนอราคา, Confidential) เพื่อแจ้งเตือนแอดมิน
   - **Stage 3 — Admin / DCC Review Queue (UI):** แอดมินเปิดคิวตรวจ Preview ข้อความ Markdown + ดูผล DLP Warnings แล้วกด **`อนุมัติและนำเข้า RAG (Approve & Index)`** หรือ **`ปฏิเสธ (Reject + Reason)`**
   - **Stage 4 — Incremental Vector Indexing & Version Control:** เมื่อกด Approve จะทำ Chunk + Embed (`bge-m3:567m`) เพิ่มเข้าฐานข้อมูลทันที และหากอัปโหลด `Rev.7` เพื่อแทนที่ `Rev.6` ระบบจะ Deactivate ชunks ของ `Rev.6` อัตโนมัติ
   - **Stage 5 — Full Audit Trail:** บันทึกทุก Action (`UPLOAD`, `APPROVE`, `REJECT`, `SUPERSEDE`) ลง `SYSTEM_LOGS` ตามมาตรฐาน ISO 9001 + OWASP LLM06

2. **โครงสร้างฐานข้อมูล & ไฟล์เป้าหมาย (Proposed Artifacts):**
   - **SQL Table (`dbo.AI_KNOWLEDGE_DOCS`):** `doc_id`, `title`, `category`, `revision`, `access_scope`, `status` (`PENDING_REVIEW`/`APPROVED`/`REJECTED`/`SUPERSEDED`), `file_name`, `file_hash_sha256`, `extracted_md_path`, `dlp_warnings_json`, `chunk_count`, `uploader_user_id`, `reviewer_user_id`, `review_note`, `superseded_by_doc_id`, `created_at`, `reviewed_at`
   - **Backend API:** `Toolbox/public/api/ai/knowledgeCenterApi.php` (CSRF + Role-gated, `action=upload|list|preview|approve_and_index|reject|reindex_all`)
   - **Frontend Module:** `Toolbox/src/modules/AiKnowledgeCenter/KnowledgeCenterPage.jsx`

---

## Phase C — Role-Based Scope Expansion & Hardware Scale-Up (`98 GB VRAM`)

1. **เปิดสิทธิ์ระดับ Engineer / QC / Supervisor (Role-Based Tool Scoping):**
   - เปิดให้ตำแหน่งปฏิบัติการถาม **RAG คลังความรู้ (`168` เอกสาร)** + **PE Maintenance** + **QMS Quality** ได้ โดย `morningBriefAi.php` กรอง Tool ตาม `$_SESSION['user']['role']` ไม่ส่ง Tools การเงิน/EBITDA/กำลังพล/Audit Logs ให้สิทธิ์ทั่วไป
2. **เตรียมย้ายขึ้นเครื่อง Server จริง (`98 GB VRAM`):**
   - รันสคริปต์ migration `Toolbox/database/migrations/ai/01_local_rag_pgvector_1024.sql` ย้าย `2,252+ chunks` จากไฟล์ JSON ไปยัง `PostgreSQL + pgvector` (HNSW Index)
   - อัปเกรดโมเดลจาก `qwen3.5:4b` → `qwen3.5:32b` หรือ `qwen2.5:72b` / `qwen3:32b` (เปลี่ยนแค่ `OLLAMA_CHAT_MODEL` ใน `.env`) แล้ววัดผลเทียบกับชุด Benchmark 8 คำถามของ B9
   - **ข้อควรทำฝั่ง IT บนเครื่อง PoC ปัจจุบัน (`10.1.8.207`):** ล็อก Static IP ถาวรและปิด Sleep/Hibernate เพื่อรองรับการทำงานต่อเนื่อง 24/7
