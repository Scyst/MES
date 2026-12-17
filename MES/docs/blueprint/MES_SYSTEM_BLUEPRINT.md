# พิมพ์เขียวสถาปัตยกรรมระบบโรงงาน (MES & TOOLBOX OS Master Blueprint)
**บริษัท เอส เอ็น ซี ฟอร์เมอร์ จำกัด (มหาชน) — SNC Former Public Company Limited (B9)**  
**รหัสเอกสาร:** `SNC-B9-MES-BLUEPRINT-V3`  
**อัปเดตล่าสุด:** 17 ธันวาคม 2026  
**วัตถุประสงค์:** เอกสารพิมพ์เขียวแม่บทสำหรับผู้บริหาร ทีมพัฒนา และผู้รับช่วงต่อ ครอบคลุมโครงสร้างสถาปัตยกรรม 5 ชั้น เส้นทางการไหลของงานตั้งแต่รับวัตถุดิบเข้าจนถึงส่งมอบและปิดงบ (End-to-End Factory Flow), สถาปัตยกรรม **LocalLLM ที่เครื่อง B9**, สารบัญโมดูล **TOOLBOX OS** กว่า 30 โมดูล และแผนพัฒนาในอนาคต

---

## 1. ภาพรวมสถาปัตยกรรมระบบ 5 ชั้น และโครงสร้าง Server

ระบบของโรงงาน B9 แบ่งการติดตั้งโครงสร้างพื้นฐานชัดเจนดังนี้:
- **Server ส่วนกลาง (ดูแลโดย IT ส่วนกลาง):** รัน **Web Server (`TOOLBOX OS`)** และ **Database Server (`SQL Server 2016 : IIOT_TOOLBOX`)**
- **เครื่องคอมพิวเตอร์ที่โรงงาน B9:** รันเฉพาะ **LocalLLM (`Ollama`)** ซึ่งเป็น **เครื่อง PoC ชั่วคราว (RTX A1000 8 GB VRAM)** ระหว่างรอเครื่องส่วนกลางของ IT และจัดเก็บ **ไฟล์วิดีโอ (CCTV / กล้องหน้างาน)**
- **ระบบ SAP ERP:** เชื่อมต่อแบบ **อ่านได้อย่างเดียว (One-Way Read-Only)** ดึงข้อมูลบางส่วน (สต็อกและต้นทุนมาตรฐาน) มาอ้างอิงเท่านั้น **ไม่สามารถเขียนกลับลง SAP ได้** (ผู้ใช้งานต้องอัปเดตใน SAP เอง)

```mermaid
flowchart TB
    subgraph L1["ชั้นที่ 1: ฮาร์ดแวร์หน้างาน เครื่องจักร และ IoT (โรงงาน B9)"]
        MQTT["มิเตอร์ไฟฟ้า MDB / รายไลน์ & แก๊ส LPG\n(MQTT / Node-RED / Python Daemon)"]
        CAM["กล้อง AI Vision & กล้อง CCTV\n(จัดเก็บไฟล์วิดีโอไว้ที่เครื่องคอมพิวเตอร์ B9)"]
        SCAN["สแกนบาร์โค้ด / พิมพ์ ZPL / ESP32 Forklift\n(QR Tag / Blind Cycle Count / Wi-Fi AP)"]
    end

    subgraph L2["ชั้นที่ 2: ระบบองค์กรภายนอก & คู่ค้า"]
        SAP["ระบบ SAP ERP (Read-Only)\nดึงข้อมูลบางส่วนมาอ้างอิงเท่านั้น (ไม่เขียนกลับ SAP)"]
        HR["ระบบสแกนนิ้ว & ฐานข้อมูล HR\n(MANPOWER_EMPLOYEES / DAILY_LOGS)"]
        PARTNER["External Partner Portal\n(#/partner-portal : Invoice & Packing List)"]
    end

    subgraph L3["ชั้นที่ 3: ฐานข้อมูลกลาง (Server ส่วนกลาง — IT ส่วนกลางดูแล)"]
        DB_MASTER["Master Data\n(ITEMS, PRODUCT_BOM, LOCATIONS, LINE_SCHEDULES)"]
        DB_OPS["Operations & Warehouse\n(SALES_ORDERS, RM_SERIAL_TAGS, STOCK_TRANSACTIONS, INVENTORY_ONHAND, JOB_ORDERS)"]
        DB_QMS_PE["Quality, PE & Utility\n(IQS_INSPECTIONS, QMS_*, PE_WORK_ORDERS, UTILITY_HOURLY_SUMMARY)"]
        DB_FIN_HR["Finance, P&L & 4D Grading\n(FINANCE_INVOICES, DAILY_PL_ENTRIES, EMPLOYEE_GRADES, LEARNING_RECORDS)"]
        DB_RAG["Local Vector RAG Index\n(factory_knowledge_1024.json - 1024-dim L2)"]
    end

    subgraph L4["ชั้นที่ 4: เกตเวย์ความปลอดภัย (Server ส่วนกลาง) & LocalLLM (เครื่อง B9)"]
        AUTH_GW["Unified Session SSO + CSRF + Hybrid RBAC/PBAC\n(check_auth.php + BroadcastChannel 'mes_auth_channel')"]
        SP_ENG["Stored Procedures Engine\n(sp_ExecuteProduction, sp_UpdateOnhandBalance, sp_GetPLReport_Range)"]
        LOCAL_LLM["LocalLLM ที่เครื่อง B9 (AI_ALLOW_CLOUD_API = false)\n(Ollama qwen3.5:4b + bge-m3:567m + 12 Read-Only SQL Tools)"]
    end

    subgraph L5["ชั้นที่ 5: แอปพลิเคชัน TOOLBOX OS (Web Server ส่วนกลาง — IT ส่วนกลางดูแล)"]
        APP_INBOUND["1. Inbound & Store\n(#/sales, #/inbound-hub, #/store, #/requisition, #/forklift)"]
        APP_PROD["2. Planning & Production\n(#/planning, #/manpower, #/production, #/scan-barcode, #/paint-chem, #/oee)"]
        APP_QC_PE["3. Quality & Maintenance\n(#/iqs, #/accessories-inspection, #/qms, #/pe, #/pe/tech)"]
        APP_SHIP_FIN["4. Shipping, Invoice & Exec\n(#/loading-report, #/fleet-log, #/auto-invoice, #/daily-pl, #/management, #/utility)"]
        APP_AI_GOV["5. AI, Knowledge, HR & Admin\n(#/ai-knowledge-center, #/blueprint, #/learning, #/planner, #/daily-log, #/admin/users)"]
    end

    L1 --> L3
    L2 --> L3
    L2 --> APP_INBOUND
    L3 <--> L4
    L4 <--> L5
```

---

## 2. เส้นทางการทำงานตั้งแต่รับของเข้าถึงส่งออก (End-to-End Factory Flow)

ส่วนนี้อธิบายการไหลของงานจริงในโรงงานทีละขั้นตอน ว่าเริ่มต้นที่หน้าจอใด ใครเป็นผู้ใช้งาน รับ-ส่งข้อมูลอะไร และเชื่อมต่อไปยังระบบใดต่อ (ดูแบบ Interactive ได้ที่เมนู `#/blueprint` แท็บ **End-to-End Flow**):

```mermaid
flowchart LR
    S1["1. รับ PO & อ่านข้อมูล SAP\n#/sales + #/system-settings"] --> S2["2. นัดรับเข้า & ออก QR Tag\n#/inbound-hub -> #/store"]
    S2 --> S3["3. QC รับเข้า & จัดเก็บคลัง\n#/iqs + #/store + #/forklift"]
    S3 --> S4["4. วางแผน & จัดคนลงไลน์\n#/planning + #/manpower"]
    S4 --> S5["5. หน้าไลน์เบิก & สโตร์จ่าย FIFO\n#/requisition -> #/store"]
    S5 --> S6["6. ผลิตหน้าไลน์ & ตัด BOM\n#/production + #/paint-chem"]
    S6 --> S7["7. QC 100% & กล้อง AI & iQMS\n#/iqs + #/accessories-inspection + #/qms"]
    S7 --> S8["8. ตรวจตู้ C-TPAT & ปล่อยรถ\n#/sales?tab=shipping -> #/loading-report"]
    S8 --> S9["9. ออก CI/PL & ปิด Daily P&L\n#/auto-invoice -> #/daily-pl"]
    S9 --> S10["10. ผู้บริหาร & เกรด 4D\n#/management + #/manpower/grading"]

    subgraph PARALLEL["ระบบคู่ขนานตลอดเวลา (Parallel Loops)"]
        P1["ซ่อมบำรุง PE: #/pe/request -> #/pe/tech -> #/pe -> #/oee"]
        P2["พลังงาน IoT: MQTT MDB/LPG -> #/utility -> #/daily-pl"]
        P3["LocalLLM (เครื่อง B9): 12 SQL Tools + #/ai-knowledge-center -> Ollama -> Global AI Chat"]
        P4["ส่งกะ/ความปลอดภัย: #/daily-log + #/area-access + #/cctv-downloader (วิดีโอที่ B9) + #/documents"]
    end

    S6 -.-> P1
    S1 -.-> P3
    S9 -.-> P3
    S10 -.-> P3
```

### ตารางส่งต่อข้อมูลทีละขั้นตอน (Step-by-Step Screen & System Handoff)

| ขั้น | ขั้นตอนการทำงาน | หน้าจอหลัก (Route) | ผู้รับผิดชอบ | รับข้อมูลเข้า (Input) | กิจกรรมหลักในระบบ | ส่งต่อไปที่ไหนต่อ (Next Handoff) |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **รับ PO & อ่านข้อมูล SAP** | `#/sales`<br>(`#/system-settings`) | ฝ่ายขาย / วางแผน | PO ลูกค้า, Item Master, BOM, ต้นทุนอ้างอิงจาก SAP (Read-Only) | บันทึก PO (`SALES_ORDERS`) และคำนวณ RM Shortage Forecast จาก `PRODUCT_BOM` *(ไม่เขียนกลับลง SAP ผู้ใช้อัปเดต SAP เอง)* | ส่งแผน RM ไปจุดรับเข้า (`#/inbound-hub`, `#/store`) และส่งยอด PO เข้า `#/planning` |
| **2** | **นัดรับเข้า & ออกป้ายแท็ก** | `#/store` *(RM Receiving)*<br>(`#/inbound-hub`, `#/partner-portal`, `#/fleet-log`) | Store / WH & SCM | Invoice/Packing List คู่ค้า, เที่ยวรถขาเข้า | SCM เทียบราคา SAP/ตลาดโลกที่ `#/inbound-hub` *(อยู่ระหว่างพัฒนา — ซ่อนราคาจาก Store)*; Store นับรับเข้าและพิมพ์ QR Tag (`RM_SERIAL_TAGS`) | ส่งวัตถุดิบติดแท็กไปตรวจคุณภาพรับเข้า (`#/iqs`) หรือจัดเก็บคลัง (`#/store`) |
| **3** | **ตรวจรับ & จัดเก็บเข้าคลัง** | `#/store` *(Visual Map / Onhand)*<br>(`#/iqs`, `#/qms`, `#/forklift`) | Store, QC & รถยก | พาเลทติด QR Tag, เกณฑ์ตรวจ IQS | QC ตรวจรับ (`#/iqs` / เปิดเคส `#/qms`), เรียกรถยก QR (`#/forklift`) วางลงพิกัดคลัง, ตรวจนับ Blind Count (รองรับ Offline + หัวหน้ากดอนุมัติ) | อัปเดต `INVENTORY_ONHAND` พร้อมให้หน้าไลน์เบิกใช้งานในขั้นที่ 5 |
| **4** | **วางแผนผลิต & จัดกำลังพล** | `#/planning`, `#/manpower`<br>(`#/management`) | Planner / หัวหน้าไลน์ | ยอด PO, สต็อกพร้อมใช้, สแกนนิ้ว HR, Skill Matrix | วางแผน Plan vs Actual รายวัน (`#/planning`) และจัดคนลง 6 สายการผลิต (`#/manpower`, มีโครงการ AI Line Balancing อยู่ระหว่างการพัฒนา) | ส่งคิวงานเข้าหน้าจอ KDS ของ Store (`#/store`) และไลน์ผลิต (`#/production`) |
| **5** | **เบิกวัตถุดิบ & จ่ายแบบ FIFO** | `#/requisition` → `#/store` *(KDS Queue)* | พนักงานหน้าไลน์ & Store | คิวงานผลิต / Internal Job | หน้าไลน์เลือกเบิกผ่าน `#/requisition`; Store จัดจ่ายแท็กแบบ FIFO ใน `#/store` (รองรับรับคืน `PRD Return` และเบิกทดแทนของเสีย) | โอนสต็อกเข้าจุดใช้งานหน้าไลน์ WIP (`STOCK_TRANSFER_ORDERS`) พร้อมผลิต |
| **6** | **ผลิตหน้าไลน์ & ตัด BOM** | `#/production`<br>(`#/scan-barcode`, `#/paint-chem`, `#/oee`) | พนักงานผลิต / หัวหน้าไลน์ | คิวงาน KDS, วัตถุดิบหน้าไลน์, ค่าเคมีบ่อสี | ยิงยอดผลิต FG/WIP/Hold/Scrap ตัด BOM ผ่าน `sp_ExecuteProduction`, ผูกคนคิด IPH, พิมพ์แท็ก 4×2 นิ้ว, บันทึกเคมีสี `#/paint-chem` | ส่ง FG ไปตรวจคุณภาพ 100% (`#/iqs`) และส่งค่าเวลาเข้า `#/oee` |
| **7** | **QC 100%, กล้อง AI & iQMS** | `#/iqs`, `#/accessories-inspection`, `#/qms` | QC / QA | ชิ้นงาน FG, ภาพจากกล้อง IP Camera | ตรวจ 100% ตามใบมาตรฐาน (`#/iqs`), ตรวจอุปกรณ์เสริมด้วยกล้อง AI (`#/accessories-inspection`), เปิด NCR/CAR 8D/Concession (`#/qms`) | ส่งสินค้าผ่าน QC ไปยังจุดจัดส่งและโหลดตู้ (`#/loading-report`) |
| **8** | **ตรวจตู้ C-TPAT & ปล่อยรถ** | `#/loading-report`<br>(`#/sales?tab=shipping`, `#/fleet-log`) | คลังสำเร็จรูป / จัดส่ง | ตารางนัดรถ (`#/sales?tab=shipping`), สินค้า FG | ตรวจสภาพตู้ 10 หมวด ถ่ายรูป 16 จุด พิมพ์รายงาน A4 และซิงค์บัญชีเที่ยวรถขนส่ง (`#/fleet-log`) | ส่งยอดโหลดจริงไปฝ่ายบัญชี/เอกสารเพื่อออกใบแจ้งหนี้ (`#/auto-invoice`) |
| **9** | **ออก Invoice & ปิด Daily P&L** | `#/auto-invoice` → `#/daily-pl` | ฝ่ายบัญชี / การเงิน | ยอดโหลดส่งออก, ต้นทุนอ้างอิง SAP, ค่าแรง OT, ค่าไฟ/แก๊ส | ออก Commercial Invoice & Packing List (`#/auto-invoice`) และสรุปงบกำไรขาดทุนรายวัน EBITDA Proxy (`#/daily-pl`) | ส่งตัวเลขการเงินขึ้นหน้าผู้บริหาร (`#/management`) และ LocalLLM (Read-Only) |
| **10** | **ภาพรวมผู้บริหาร & 4D People** | `#/management`<br>(`#/manpower/grading`, `#/audit-5s`, `#/learning`, `#/planner`) | ผู้บริหาร / หัวหน้าแผนก | KPI รวมทุกโมดูล, IPH, 5ส, การมาทำงาน, Learning | ติดตาม QCDSS/Margin/APS (`#/management`), สั่งงานทีม (`#/planner`), ประเมินเกรดพนักงาน 4 มิติ (`#/manpower/grading`) | วนกลับปรับปรุงแผนงานและฐานความรู้ AI สำหรับรอบการผลิตถัดไป |

---

## 3. สถาปัตยกรรม LocalLLM ที่เครื่อง PoC โรงงาน B9 และวิธีสอนความรู้ (RAG)

ระบบ AI ปัจจุบันรันบน **เครื่อง PoC ชั่วคราวที่โรงงาน B9 (`RTX A1000 8 GB VRAM`)** ระหว่างรอจัดสรรเครื่อง Server ส่วนกลางจากฝ่าย IT (`98 GB VRAM`) จึงรันได้เฉพาะโมเดลขนาดเล็ก (`qwen3.5:4b`) ซึ่งส่งผลต่อความลึกในการวิเคราะห์คำถามซับซ้อน ส่วน Web Server และ Database อยู่ที่ **Server ส่วนกลางของ IT ส่วนกลาง**

- **วิธีสอนความรู้ให้ LocalLLM ปัจจุบัน (RAG Ingestion Only — ยังไม่ Fine-Tune):**
  - ยังไม่ได้ทำ Model Fine-Tuning แต่เพิ่มความรู้ให้ AI ผ่านการนำเอกสาร SOP / WI / ISO เข้าคลัง **RAG** บนหน้า `#/ai-knowledge-center` (อัปโหลด -> สแกนความลับ DLP -> Admin กดอนุมัติ -> แปลงเป็น Vector Index `168` เอกสาร / `2,252` chunks และปิดฉบับเก่าอัตโนมัติเมื่อมี Revision ใหม่)
- **ไฟล์ควบคุมหลัก:** `Toolbox/public/api/ai/morningBriefAi.php` (`const AI_ALLOW_CLOUD_API = false;`), `morningBriefTools.php`, `ragHelper.php`, `knowledgeCenterApi.php`, `lineBalancingApi.php`
- **โมเดลที่รันบนเครื่อง PoC B9 (Ollama):**
  - **Chat & Reasoning:** `qwen3.5:4b` (ขนาดเล็ก 4B ตามข้อจำกัด 8 GB VRAM — เชื่อม Tool Calling อ่านข้อมูลจาก SQL Server ส่วนกลาง)
  - **Vector Embeddings:** `bge-m3:567m` (`1024-dim` L2-normalized เก็บใน `Toolbox/public/api/ai/data/factory_knowledge_1024.json`)

```mermaid
flowchart LR
    subgraph INPUT["1. ข้อมูลนำเข้า (Inputs)"]
        I1["12 Read-Only SQL Tools (Server ส่วนกลาง)\n(ยอดผลิต, P&L, แนวโน้ม 12 เดือน, รายโมเดล,\nPE Backlog, Audit Logs, สต็อก/เงินจม,\nWSM Tasks, QMS Claims, OEE, Red Flags)"]
        I2["AI Knowledge Center (#/ai-knowledge-center)\nเอกสาร SOP/WI/ISO -> สแกนความลับ DLP\n-> Admin กดอนุมัติ (HITL) -> Vector Index"]
        I3["คำถาม / รูปถ่ายหน้างาน\nจาก Global AI Assistant หรือมือถือ"]
    end

    subgraph ENGINE["2. LocalLLM เครื่องคอมพิวเตอร์ที่ B9 (On-Premise Ollama)"]
        E1["Intent Classifier & Tool Pruning\n(morningBriefAi.php)"]
        E2["Ollama Chat: qwen3.5:4b\nOllama Embed: bge-m3:567m\n(AI_ALLOW_CLOUD_API = false)"]
        E1 <--> E2
    end

    subgraph OUTPUT["3. ผลลัพธ์ (Outputs)"]
        O1["ตอบตัวเลข KPI ทันทีพร้อมระบุที่มา"]
        O2["วิเคราะห์สาเหตุ (Why Analysis)"]
        O3["ค้นมาตรฐาน SOP/WI & แจ้งเตือน Red Flags ยามเช้า"]
        O4["แนะนำจัดสมดุลกำลังคน (อยู่ระหว่างการพัฒนา — รอคนอนุมัติ)"]
    end

    I1 --> E1
    I2 --> E2
    I3 --> E1
    E2 --> OUTPUT
```

### มาตรการควบคุมความปลอดภัย (4 Guardrails)
1. **On-Premise Lock (`AI_ALLOW_CLOUD_API = false`):** LocalLLM รันที่เครื่อง B9 และปิดการส่งข้อมูลออก Cloud ภายนอกถาวร
2. **Read-Only (ไม่ออกคำสั่งเครื่องจักร และไม่เขียนลง SAP):** AI ไม่มีสิทธิ์ `INSERT`/`UPDATE`/`DELETE` ข้อมูลการผลิต/สต็อก สั่งเครื่องจักร หรือเขียนข้อมูลลง SAP
3. **DLP Pre-Scan + Admin HITL Gate (`knowledgeCenterApi.php`):** ก่อนนำเอกสารเข้า RAG ระบบจะสแกนหาเลขบัตรประชาชน 13 หลัก (PDPA), API Key/Password, ข้อมูลเงินเดือน/ใบเสนอราคา และบังคับให้ `admin`/`creator` กดอนุมัติก่อนทุกฉบับ
4. **RBAC + Audit Trail (`SYSTEM_LOGS`):** ตรวจสอบสิทธิ์ตามตำแหน่งงานก่อนเรียกใช้ และบันทึกประวัติการถาม-ตอบทุกครั้ง

---

## 4. ตำแหน่งการติดตั้ง Server และการเชื่อมต่อ (Server & Deployment Topology)

| ส่วนประกอบระบบ | ตำแหน่งที่ตั้ง / ผู้ดูแล | รายละเอียดทางเทคนิค |
| :--- | :--- | :--- |
| **Web Server (`TOOLBOX OS`)** | **Server ส่วนกลาง (IT ส่วนกลางดูแล)** | `https://oem.sncformer.com/iot-toolbox/sandbox-b9/Toolbox/` (Build จาก `MES/Toolbox/dist/`) |
| **Database Server (SQL Server)** | **Server ส่วนกลาง (IT ส่วนกลางดูแล)** | IP: `10.1.1.31` \| Database: `IIOT_TOOLBOX` |
| **LocalLLM Server (Ollama)** | **เครื่อง PoC ที่โรงงาน B9 (8 GB VRAM)** | รอเครื่องส่วนกลาง IT (98 GB VRAM); รันโมเดลเล็ก `qwen3.5:4b` + `bge-m3:567m`, สอนด้วย RAG เท่านั้น |
| **ไฟล์วิดีโอ (CCTV / คลิปหน้างาน)** | **เครื่องคอมพิวเตอร์ที่โรงงาน B9** | จัดเก็บไฟล์วิดีโอในพื้นที่โรงงาน B9 (ไม่เก็บลง Database ส่วนกลาง) |
| **SAP ERP Integration** | **องค์กร (Read-Only One-Way)** | อ่านข้อมูลสต็อกและต้นทุนมาตรฐานบางส่วนเข้า `sap_staging_*` เท่านั้น ผู้ใช้อัปเดต SAP เอง |
| **Git Repository** | `https://github.com/Scyst/MES.git` (`main`) | Commit เฉพาะไฟล์ที่แก้ไข พร้อม `git pull origin main --rebase` ก่อน Push |

---

## 5. สารบัญโมดูลทั้งหมดใน TOOLBOX OS (Complete 30+ Module Directory)

| หมวดหมู่ | ชื่อโมดูล | Route (`#/`) | Frontend Path (`Toolbox/src/...`) | ตาราง DB / หมายเหตุ |
| :--- | :--- | :--- | :--- | :--- |
| **Core & AI** | Home & Morning Brief | `#/` | `modules/Home/pages/HomeDashboard.jsx` | `OPERATOR_DAILY_LOGS`, `UTILITY_HOURLY_SUMMARY` |
| **Core & AI** | Global AI Assistant | *(ทุกหน้า)* | `shared/components/GlobalAiAssistant.jsx` | เรียก LocalLLM เครื่อง B9 (`morningBriefTools.php` 12 Tools) |
| **Core & AI** | AI Knowledge Center | `#/ai-knowledge-center` | `modules/AiKnowledgeCenter/pages/KnowledgeCenterPage.jsx` | `knowledgeCenterApi.php`, `factory_knowledge_1024.json` |
| **Core & AI** | System Blueprint (5-Layer & Flow) | `#/blueprint` | `modules/SystemBlueprint/pages/SystemBlueprintPage.jsx` | `blueprintData.js`, `factoryFlowData.js` |
| **Inbound & Store** | Sales & Shipping Schedule | `#/sales`, `#/shipping` | `modules/Sales/pages/SalesPage.jsx` | `SALES_ORDERS`, `PRODUCT_BOM`, `ITEMS` (SAP Read-Only) |
| **Inbound & Store** | Inbound Hub & Partner Portal | `#/inbound-hub`, `#/partner-portal` | `modules/InboundHub/pages/InboundHubPage.jsx` | *(อยู่ระหว่างพัฒนา)* `INBOUND_PARTNERS`, `INBOUND_INVOICES` |
| **Inbound & Store** | Store & Warehouse (8 Tabs + Offline) | `#/store/*`, `#/requisition` | `modules/Store/StoreApp.jsx` | `INVENTORY_ONHAND`, `STOCK_TRANSACTIONS`, `INVENTORY_CYCLE_COUNTS` |
| **Inbound & Store** | Forklift Command & Live Map | `#/forklift`, `#/forklift/scan` | `modules/Forklift/pages/ForkliftPage.jsx` | `FORKLIFTS`, `FORKLIFT_BOOKINGS`, `WIFI_AP_ZONES` |
| **Inbound & Store** | Fleet Log & Shuttle Bus | `#/fleet-log`, `#/transport/*` | `modules/FleetLog/`, `modules/Transport/` | `FLEET_LOGS`, `MANPOWER_EMPLOYEES` |
| **Production** | Daily Command Center | `#/planning` | `modules/Planning/pages/DailyPlanningPage.jsx` | `PRODUCTION_PLANS`, `LINE_SCHEDULES` |
| **Production** | Production Execution & Scan | `#/production`, `#/scan-barcode` | `modules/Production/pages/ProductionPage.jsx` | `JOB_ORDERS`, `PRODUCTION_GENEALOGY`, `MES_BACKFLUSH_ERROR_QUEUE` |
| **Production** | Paint Line Chemical & SPC | `#/paint-chem` | `modules/PaintChem/pages/PaintChemEntryPage.jsx` | `PAINT_CHEM_SHEET_HEADER`, `PAINT_CHEM_LOG` |
| **Production** | OEE Executive & Shopfloor | `#/oee` | `modules/OEE/pages/OeeDashboardPage.jsx` | `STOP_CAUSES`, `STOCK_TRANSACTIONS`, `PE_DOWNTIME_LOG` |
| **Quality & PE** | IQS 100% Inspection | `#/iqs` | `modules/IQS/pages/IqsInspectionPage.jsx` | `IQS_INSPECTIONS`, `PRODUCTION_FPI_LOGS` |
| **Quality & PE** | iQMS (NCR / CAR / Concession / Claim) | `#/qms` | `modules/QMS/pages/QmsPage.jsx` | `QMS_CASES`, `QMS_NCR`, `QMS_CAR`, `QMS_CLAIM` |
| **Quality & PE** | Accessories Inspection AI Vision | `#/accessories-inspection` | `modules/AccessoriesInspection/pages/AccessoriesInspectionPage.jsx` | IP Camera Proxy + `/uploads/accessories_inspection/` |
| **Quality & PE** | PE Enterprise & Tech Mobile | `#/pe`, `#/pe/request`, `#/pe/tech` | `modules/PE/pages/PeEnterprisePage.jsx` | `PE_MACHINES`, `PE_WORK_ORDERS`, `MT_ITEMS` |
| **Quality & PE** | Area Access & CCTV Downloader | `#/area-access`, `#/cctv-downloader` | `modules/AreaAccess/`, `modules/CctvDownloader/` | ไฟล์วิดีโอจัดเก็บในเครื่องคอมพิวเตอร์ B9 |
| **Shipping & Finance** | Loading Report (C-TPAT) | `#/loading-report` | `modules/LoadingReport/pages/LoadingReportPage.jsx` | `LOADING_REPORTS`, `LOADING_PHOTOS` |
| **Shipping & Finance** | Auto Invoice & Packing List | `#/auto-invoice` | `modules/AutoInvoice/pages/AutoInvoicePage.jsx` | `FINANCE_INVOICES`, `SALES_ORDERS` |
| **Shipping & Finance** | Daily P&L & Financial Statements | `#/daily-pl` | `modules/DailyPL/pages/DailyPlPage.jsx` | `PL_STRUCTURE`, `DAILY_PL_ENTRIES`, `MONTHLY_PL_TARGETS` |
| **Shipping & Finance** | Executive Management & APS | `#/management` | `modules/Management/pages/ManagementPage.jsx` | `sp_GetDashboardStats`, `sp_CalculateActualCostSummary` |
| **Shipping & Finance** | Utility & Energy Cost Monitor | `#/utility` | `modules/Utility/pages/UtilityDashboardPage.jsx` | `UTILITY_METERS`, `UTILITY_HOURLY_SUMMARY` |
| **HR & Governance** | Manpower, 4D & 5S (+ AI Line Balancing) | `#/manpower`, `#/manpower/grading`, `#/audit-5s` | `modules/Manpower/pages/ManpowerPage.jsx` | AI Line Balancing **อยู่ระหว่างการพัฒนา** |
| **HR & Governance** | Daily Shift Log & Mood Report | `#/daily-log`, `#/mood-report` | `modules/DailyLog/pages/DailyLogPage.jsx` | `OPERATOR_DAILY_LOGS` |
| **HR & Governance** | Learning Hub & My Profile | `#/learning/*`, `#/profile` | `modules/LearningHub/`, `modules/Profile/` | `LEARNING_RECORDS`, `EMP_SKILLS`, `EMPLOYEE_GRADES` |
| **HR & Governance** | Team Planner & Document Center | `#/planner/*`, `#/documents` | `modules/TeamPlanner/`, `modules/DocumentCenter/` | `TeamPlanner_*`, 3D CAD WebGL Viewer |
| **Admin** | User Management & System Settings | `#/admin/users`, `#/system-settings` | `modules/Admin/`, `modules/SystemSettings/` | `USERS`, `SYS_ROLES`, `SYS_PERMISSIONS`, `ITEMS`, `PRODUCT_BOM` |

---

## 6. คู่มือการดูแลรักษาและการ Deploy ระบบ (Maintenance & Deployment Runbook)

1. **การ Build และอัปเดต TOOLBOX OS ขึ้น Server ส่วนกลาง:**
   - เข้าโฟลเดอร์ `MES/Toolbox` แล้วรัน `npm run build`
   - อัปโหลด `MES/Toolbox/dist/` ไปยัง `/Toolbox/` บน FTP Server ผ่านเครื่องมือ MCP (`mes-custom-mcp/ftp_upload_directory`) ตาม `.agents/ftp_structure.md`
2. **การตรวจสอบเมื่อระบบเชื่อมต่อฐานข้อมูลไม่ได้:**
   - ประสานงาน **IT ส่วนกลาง** ตรวจสอบ Server ส่วนกลาง (`10.1.1.31` / `IIOT_TOOLBOX`) และตรวจสอบ `.env` + `MES/Toolbox/public/db.php`
3. **การตรวจสอบเมื่อ LocalLLM ตอบไม่ได้:**
   - ตรวจสอบ **เครื่องคอมพิวเตอร์ที่โรงงาน B9** ว่าเปิดบริการ Ollama (`qwen3.5:4b` และ `bge-m3:567m`) และค่า `OLLAMA_BASE_URL` ใน `.env` ถูกต้อง
4. **เอกสารนำเสนอสำหรับผู้บริหารและส่งมอบงาน:**
   - พิมพ์เขียวฉบับส่งมอบงาน (Standalone Offline): `MES/docs/blueprint/SNC_B9_MES_System_Blueprint_Handover_2026.html`
   - สไลด์อธิบาย Workflow การเชื่อม LocalLLM (ฉบับผู้บริหาร): `MES/docs/blueprint/SNC_B9_LocalLLM_Executive_Workflow_2026.html`
   - กราฟโครงสร้างข้อมูล JSON: `MES/docs/blueprint/blueprint_graph.json`

---

## 7. งานที่กำลังพัฒนาและแผนพัฒนาในอนาคต (In Development & Future Roadmap)

อ้างอิงจาก `MES/Toolbox/docs/AI_COPILOT_NEXT_PHASE_ROADMAP.md`, `worldClassRoadmapData.js` และเกณฑ์มาตรฐานสากล (**ISA-95 / IATF 16949 / ISO 27001**):

### 7.1 อยู่ระหว่างการพัฒนา (In Development)
1. **ระบบแนะนำจัดสมดุลกำลังคน (AI Line Balancing — `#/manpower`):** ช่วยคำนวณแนะนำการเกลี่ยพนักงานลง 6 สายการผลิตเมื่อมีคนขาด/ลา โดยบังคับให้หัวหน้างานกดอนุมัติก่อนใช้งานจริง (HITL)
2. **ศูนย์รับเอกสารขาเข้าและเทียบราคา (`#/inbound-hub`):** รับเอกสาร Invoice/Packing List คู่ค้าและเทียบราคากับ SAP/ตลาดโลก (รอเอกสารตัวอย่างจริงจากผู้บริหาร)
3. **ล้างยอดสต็อกติดลบเดิม & ผูกข้อมูลเครื่องจักร/Routing:** ทำ Physical Count Re-baseline (Movement 701/702) และนำเข้าข้อมูลผูกเครื่องจักร 127 เครื่องกับ 774 Routing ให้ครบ 100%

### 7.2 แผนพัฒนาในอนาคต (Future Roadmap ตามมาตรฐานสากล)
1. **ขยายสิทธิ์ LocalLLM สู่ Engineer / QC / Supervisor (Role-Based Tool Scoping):** เปิดให้สอบถามคลังคู่มือ SOP/WI งานซ่อมบำรุง PE และคุณภาพ QMS โดยจำกัดสิทธิ์ไม่ให้เข้าถึงข้อมูลการเงินและเงินเดือน
2. **ย้าย LocalLLM ขึ้น Server (`98 GB VRAM`) + `PostgreSQL pgvector`:** รองรับโมเดลขนาดใหญ่ขึ้นเพื่อเพิ่มความแม่นยำในการวิเคราะห์และรองรับผู้ใช้งานพร้อมกันทั้งโรงงาน
3. **ระบบกระทบยอดสต็อก MES กับ SAP (`MB52`) รายวัน:** ตรวจจับส่วนต่างสต็อกระหว่าง MES และ SAP อัตโนมัติ ลดภาระการเช็กมือ (ยังคงอัปเดตใน SAP ตามสิทธิ์ผู้ใช้งาน)
4. **Actual Costing ราย Cost Center & Period Closing Cockpit:** ปันส่วนค่าไฟ MQTT แรงงาน และอะไหล่ PE เข้าต้นทุนจริง พร้อมเช็กเงื่อนไข COGI = 0 ก่อนปิดงวดบัญชี
5. **Finite Capacity Scheduling (APS) & ปลดระวางหน้า PHP เดิม:** จัดคิวผลิตตามกำลังเครื่องจักรจริงและปิดใช้งานโฟลเดอร์ `page/` เดิมเพื่อลดความซ้ำซ้อน
