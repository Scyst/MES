export const FACTORY_CORE_FLOW = [
  {
    step: 1,
    phase: "PLAN & ORDER",
    titleTh: "รับ PO ลูกค้า & อ่านข้อมูลอ้างอิงจาก SAP",
    titleEn: "Sales PO & SAP Read-Only Reference",
    screenName: "Sales & Shipping Schedule",
    route: "#/sales",
    secondaryRoutes: [
      { label: "ตั้งค่า BOM / Item Master", route: "#/system-settings" }
    ],
    actorRole: "ฝ่ายขาย / วางแผน (Sales & Planner)",
    inputs: [
      "ใบสั่งซื้อลูกค้า (Customer PO / Forecast)",
      "Item Master, สูตร BOM และต้นทุนมาตรฐานที่อ่านมาจาก SAP (Read-Only)"
    ],
    actions: [
      "บันทึกและติดตามคำสั่งซื้อ (PO Tracking) บนหน้า #/sales (ผู้ใช้อัปเดตข้อมูลใน SAP เอง ระบบไม่เขียนกลับลง SAP)",
      "ระบบคำนวณความต้องการใช้วัตถุดิบ (RM Shortage Forecast) จาก PRODUCT_BOM อัตโนมัติ"
    ],
    outputs: [
      "รายการ PO ที่ต้องส่งมอบ (SALES_ORDERS)",
      "รายงานความต้องการวัตถุดิบล่วงหน้าสำหรับเตรียมสั่งซื้อและรับเข้า"
    ],
    handoffTo: "ส่งต่อแผนความต้องการวัตถุดิบไปยังจุดรับเข้า (#/inbound-hub & #/store) และส่งยอด PO เข้าวางแผนผลิต (#/planning)",
    tables: ["SALES_ORDERS", "ITEMS", "PRODUCT_BOM", "sap_staging_costs"],
    color: "blue"
  },
  {
    step: 2,
    phase: "INBOUND",
    titleTh: "นัดรับของเข้า & ออกป้ายแท็กวัตถุดิบ",
    titleEn: "Inbound Hub & RM Receiving",
    screenName: "Store Management (แท็บ RM Receiving)",
    route: "#/store",
    secondaryRoutes: [
      { label: "Inbound Hub (SCM)", route: "#/inbound-hub" },
      { label: "Partner Portal คู่ค้า", route: "#/partner-portal" },
      { label: "บันทึกเที่ยวรถขนส่ง", route: "#/fleet-log" }
    ],
    actorRole: "เจ้าหน้าที่คลังสินค้า (Store / WH) & SCM",
    inputs: [
      "เอกสาร Invoice / Packing List ขาเข้า (จากคู่ค้า #/partner-portal หรือหน้างาน)",
      "รถขนส่งวัตถุดิบเข้าโรงงาน (บันทึกเที่ยวรถที่ #/fleet-log)"
    ],
    actions: [
      "SCM ตรวจสอบราคา Invoice เทียบราคา SAP/ตลาดโลกที่ #/inbound-hub (ซ่อนราคาจากสโตร์ 100%)",
      "สโตร์เปิดหน้า #/store แท็บ RM Receiving ตรวจนับจำนวนจริง ยืนยันรับเข้าแบบ Bulk และสั่งพิมพ์ป้าย QR Tag (RM_SERIAL_TAGS)"
    ],
    outputs: [
      "ป้าย QR Tag ชี้บ่งวัตถุดิบ (Printed / Pending)",
      "บันทึกประวัติการรับเข้าเบื้องต้น พร้อมรหัสติดตาม Tag Genealogy"
    ],
    handoffTo: "ส่งต่อวัตถุดิบที่ติดป้ายแล้วไปตรวจคุณภาพรับเข้า (#/iqs) หรือจัดเก็บลงพิกัดคลัง (#/store + #/forklift)",
    tables: ["RM_SERIAL_TAGS", "INBOUND_INVOICES", "INBOUND_CONTAINERS", "FLEET_LOGS"],
    color: "amber"
  },
  {
    step: 3,
    phase: "WAREHOUSE",
    titleTh: "ตรวจคุณภาพรับเข้า & จัดเก็บลงพิกัดคลัง",
    titleEn: "Incoming QC, Put-away & Cycle Count",
    screenName: "IQS & Store Visual Warehouse Map",
    route: "#/store",
    secondaryRoutes: [
      { label: "ตรวจสอบคุณภาพ IQS", route: "#/iqs" },
      { label: "เปิดเคสของเสีย iQMS", route: "#/qms" },
      { label: "เรียกรถยก Forklift", route: "#/forklift" }
    ],
    actorRole: "คลังสินค้า (Store), QC & คนขับรถโฟล์คลิฟต์",
    inputs: [
      "พาเลทวัตถุดิบที่ติดป้าย QR Tag แล้ว",
      "ใบสั่งงานจัดเก็บและเกณฑ์ตรวจสอบ IQS"
    ],
    actions: [
      "QC ตรวจรับวัตถุดิบตามมาตรฐานที่ #/iqs (หากพบของเสียเปิด NCR/Claim ที่ #/qms ทันที)",
      "เรียกรถโฟล์คลิฟต์ผ่าน QR (#/forklift) นำไปวางตามโซนบนแผนผังคลัง Visual Warehouse Map (#/store)",
      "ตรวจนับสต็อกแบบ Blind Count บนมือถือ (รองรับออฟไลน์ IndexedDB) พร้อมให้หัวหน้าอนุมัติยอดดิฟ (Strict Manual Approve)"
    ],
    outputs: [
      "ยอดสต็อกคงคลังเรียลไทม์แยกพิกัด (INVENTORY_ONHAND)",
      "สมุดบัญชีสต็อก (Stock Ledger) และใบรับรองตรวจนับ ISO/IATF (FM-WH-CC-01)"
    ],
    handoffTo: "พร้อมให้หน้าไลน์ผลิตกดเบิกจ่ายวัตถุดิบตามแผนในขั้นตอนที่ 5 (#/requisition)",
    tables: ["INVENTORY_ONHAND", "STOCK_TRANSACTIONS", "LOCATIONS", "INVENTORY_CYCLE_COUNTS", "FORKLIFTS"],
    color: "amber"
  },
  {
    step: 4,
    phase: "PLANNING",
    titleTh: "วางแผนผลิต & จัดกำลังคนลงไลน์",
    titleEn: "Daily Planning, APS & Manpower",
    screenName: "Daily Command Center & Manpower",
    route: "#/planning",
    secondaryRoutes: [
      { label: "Management & APS", route: "#/management" },
      { label: "จัดคนลงไลน์ & AI Balancing", route: "#/manpower" }
    ],
    actorRole: "หัวหน้างานผลิต / Planner",
    inputs: [
      "ยอด PO ลูกค้า (#/sales) และยอดสต็อกวัตถุดิบพร้อมใช้ (#/store)",
      "ข้อมูลเวลาสแกนนิ้วเข้างานของพนักงาน (HR Sync) และทักษะพนักงาน (Skill Matrix)"
    ],
    actions: [
      "สรุปแผนผลิตประจำวัน Plan vs Actual และดูแจ้งเตือนวัตถุดิบขาดแคลนที่ #/planning",
      "จัดกำลังพลลงสายการผลิต (Press, Bend, Spot, Paint, Assembly, ST/WH) ที่ #/manpower (มีโครงการ AI Line Balancing ช่วยคำนวณ อยู่ระหว่างการพัฒนา)"
    ],
    outputs: [
      "ตารางคิวงานผลิตประจำวัน (PRODUCTION_PLANS / JOB_ORDERS)",
      "ผังกำลังพลประจำกะ Day/Night พร้อมใช้งาน"
    ],
    handoffTo: "ส่งคิวงานเข้าหน้าจอ KDS ของสโตร์ (#/store) และหน้าจอไลน์ผลิต (#/production)",
    tables: ["PRODUCTION_PLANS", "LINE_SCHEDULES", "MANPOWER_DAILY_LOGS", "EMP_SKILLS"],
    color: "indigo"
  },
  {
    step: 5,
    phase: "ISSUE",
    titleTh: "หน้าไลน์กดเบิกพัสดุ & สโตร์จัดจ่าย FIFO",
    titleEn: "Material Requisition & Store KDS",
    screenName: "Material Requisition & Store KDS Queue",
    route: "#/requisition",
    secondaryRoutes: [
      { label: "Store KDS Queue", route: "#/store" }
    ],
    actorRole: "พนักงานหน้าไลน์ & เจ้าหน้าที่สโตร์",
    inputs: [
      "แผนผลิตและคิวงาน (Internal Job)",
      "รายการวัตถุดิบคงเหลือพร้อม Lot/Tag ในคลัง"
    ],
    actions: [
      "หน้าไลน์เข้าหน้า #/requisition เลือกวัตถุดิบแบบ E-Commerce Cart ผูกคลังปลายทาง WIP/Job (หรือเปิดคำขอ K2 PR)",
      "สโตร์เปิดแท็บ Store KDS Queue บน #/store จัดจ่ายแท็กตามหลัก FIFO พร้อมรองรับรับคืนวัตถุดิบ (PRD Return) และเบิกทดแทนของเสีย (Scrap & Replacement)"
    ],
    outputs: [
      "รายการโอนย้ายสต็อกจากคลัง RM ไปยังจุดใช้งานหน้าไลน์ WIP (STOCK_TRANSFER_ORDERS)",
      "ประวัติตัดจ่ายเชื่อมโยงรหัสแท็ก (Tag Genealogy)"
    ],
    handoffTo: "วัตถุดิบพร้อมที่หน้าไลน์ เข้าสู่กระบวนการผลิตและบันทึกผลผลิต (#/production)",
    tables: ["STOCK_TRANSFER_ORDERS", "STOCK_TRANSACTIONS", "INVENTORY_ONHAND"],
    color: "blue"
  },
  {
    step: 6,
    phase: "PRODUCE",
    titleTh: "ปฏิบัติการผลิตหน้าไลน์ & ตัด BOM อัตโนมัติ",
    titleEn: "Production Execution, Barcode & PaintChem",
    screenName: "Production Execution (KDS)",
    route: "#/production",
    secondaryRoutes: [
      { label: "สแกนบาร์โค้ดหน้างาน", route: "#/scan-barcode" },
      { label: "คุมบ่อเคมีสี & SPC", route: "#/paint-chem" },
      { label: "ประสิทธิภาพเครื่องจักร OEE", route: "#/oee" }
    ],
    actorRole: "พนักงานผลิต / หัวหน้าไลน์ / เจ้าหน้าที่บ่อสี",
    inputs: [
      "คิวงานหน้าไลน์ (Live Job Queue / KDS) และวัตถุดิบที่เบิกมา",
      "ค่าพารามิเตอร์บ่อเคมีสี (สำหรับสายพ่นสี)"
    ],
    actions: [
      "สแกนรับงานและยิงยอดผลิต FG / WIP / Hold / Scrap ผ่าน #/production หรือ #/scan-barcode",
      "ระบบรัน Stored Procedure (sp_ExecuteProduction) ตัดวัตถุดิบตามสูตร BOM อัตโนมัติ ผูกชื่อพนักงานคำนวณ IPH และส่งรายการผิดพลาดเข้าคิว COGI",
      "พิมพ์ป้ายแท็กชิ้นงาน 4×2 นิ้ว สำหรับพาเลท WIP/FG และบันทึกค่าเคมีสี SPC ที่ #/paint-chem"
    ],
    outputs: [
      "ยอดผลิต FG/WIP/Hold/Scrap แบบเรียลไทม์ (PRODUCTION_GENEALOGY)",
      "ข้อมูลประสิทธิภาพเครื่องจักร OEE (#/oee) และคะแนนผลงานรายบุคคล IPH"
    ],
    handoffTo: "ส่งชิ้นงานที่ผลิตเสร็จ (FG) ไปตรวจสอบคุณภาพขั้นสุดท้าย (#/iqs & #/accessories-inspection)",
    tables: ["JOB_ORDERS", "STOCK_TRANSACTIONS", "PRODUCTION_GENEALOGY", "MES_BACKFLUSH_ERROR_QUEUE", "PAINT_CHEM_LOG"],
    color: "blue"
  },
  {
    step: 7,
    phase: "QUALITY",
    titleTh: "ตรวจคุณภาพ 100% กล้อง AI & บริหารของเสีย",
    titleEn: "Final QC, AI Vision & iQMS",
    screenName: "IQS, Accessories AI & iQMS",
    route: "#/iqs",
    secondaryRoutes: [
      { label: "ตรวจอุปกรณ์เสริม AI Vision", route: "#/accessories-inspection" },
      { label: "จัดการ NCR / CAR / Concession", route: "#/qms" }
    ],
    actorRole: "QC / QA / วิศวกรคุณภาพ",
    inputs: [
      "ชิ้นงานสำเร็จรูป FG พร้อมป้ายแท็กจากไลน์ผลิต",
      "ภาพถ่ายชิ้นส่วนอุปกรณ์เสริมจากกล้อง IP Camera หน้าจุดแพ็ค"
    ],
    actions: [
      "ตรวจเช็คคุณภาพ 100% ตามใบมาตรฐานสถานีงานที่ #/iqs",
      "ตรวจสอบความครบถ้วนของชุดอุปกรณ์เสริมก่อนปิดกล่องด้วยกล้อง AI ที่ #/accessories-inspection (เก็บภาพหลักฐาน OK/Alarm อัตโนมัติ)",
      "หากพบงานไม่เป็นไปตามข้อกำหนด เปิดใบ NCR / วิเคราะห์ CAR 8D / ขออนุมัติใช้งานพิเศษ 4 ขั้นตอน (Concession) หรือจัดการเคลมที่ #/qms"
    ],
    outputs: [
      "สินค้า FG ที่ผ่านการรับรองคุณภาพพร้อมส่งมอบ",
      "บันทึกหลักฐานภาพถ่ายและประวัติเคสคุณภาพ (QMS_CASES / QMS_NCR / QMS_CAR)"
    ],
    handoffTo: "สินค้า FG พร้อมจัดเรียงขึ้นตู้คอนเทนเนอร์ในขั้นตอนจัดส่ง (#/sales?tab=shipping & #/loading-report)",
    tables: ["IQS_INSPECTIONS", "QMS_CASES", "QMS_NCR", "QMS_CAR", "QMS_CLAIM"],
    color: "rose"
  },
  {
    step: 8,
    phase: "SHIPPING",
    titleTh: "จัดตารางส่ง & ตรวจสภาพตู้ C-TPAT",
    titleEn: "Shipping Schedule & Loading Report",
    screenName: "Loading Report (C-TPAT)",
    route: "#/loading-report",
    secondaryRoutes: [
      { label: "ตารางปล่อยรถ Shipping", route: "#/sales?tab=shipping" },
      { label: "บัญชีเที่ยวรถ FleetLog", route: "#/fleet-log" }
    ],
    actorRole: "คลังสินค้าสำเร็จรูป / เจ้าหน้าที่จัดส่ง",
    inputs: [
      "ตารางนัดรถและ PO ที่ครบกำหนดส่งมอบ (#/sales?tab=shipping)",
      "สินค้า FG ที่ผ่าน QC และพาหนะขนส่ง"
    ],
    actions: [
      "ตรวจสอบสภาพตู้คอนเทนเนอร์และรถบรรทุกตามมาตรฐานความปลอดภัย C-TPAT 10 หมวด พร้อมถ่ายภาพ 16 จุด บนหน้า #/loading-report",
      "พิมพ์รายงานตรวจโหลดขนาด A4 และซิงค์ข้อมูลเที่ยวรถขนส่งเข้าสู่ #/fleet-log อัตโนมัติ"
    ],
    outputs: [
      "รายงานการโหลดสินค้า C-TPAT พร้อมภาพหลักฐาน (LOADING_REPORTS)",
      "สถานะเอกสารการจัดส่ง (Doc Tracking) และบันทึกค่าขนส่ง (FLEET_LOGS)"
    ],
    handoffTo: "ส่งข้อมูลยอดโหลดจริงไปยังฝ่ายบัญชี/เอกสารเพื่อออกใบแจ้งหนี้ (#/auto-invoice)",
    tables: ["LOADING_REPORTS", "LOADING_PHOTOS", "FLEET_LOGS", "SALES_ORDERS"],
    color: "amber"
  },
  {
    step: 9,
    phase: "FINANCE",
    titleTh: "ออกเอกสาร Invoice & ปิดงบกำไรขาดทุนรายวัน",
    titleEn: "Auto Invoice & Daily P&L",
    screenName: "Auto Invoice & Daily P&L",
    route: "#/auto-invoice",
    secondaryRoutes: [
      { label: "งบกำไรขาดทุนรายวัน Daily P&L", route: "#/daily-pl" }
    ],
    actorRole: "ฝ่ายบัญชี / การเงิน / เอกสารส่งออก",
    inputs: [
      "ยอดสินค้าที่โหลดส่งออกจริง (#/loading-report & #/sales)",
      "ต้นทุนวัตถุดิบมาตรฐาน SAP, ค่าแรง OT (#/manpower) และค่าไฟ/ก๊าซ LPG (#/utility)"
    ],
    actions: [
      "สร้างเอกสาร Commercial Invoice และ Packing List ที่ #/auto-invoice (รองรับ Version Control, Excel 30 คอลัมน์, ทศนิยม 0–6 หลัก)",
      "ระบบคำนวณงบกำไรขาดทุนรายวัน (Daily P&L) บนหน้า #/daily-pl แสดงรายได้ ต้นทุนขาย กำไรขั้นต้น และ EBITDA Proxy"
    ],
    outputs: [
      "เอกสารใบแจ้งหนี้ Commercial Invoice & Packing List (FINANCE_INVOICES)",
      "รายงานงบการเงินรายวันและเปรียบเทียบเป้าหมายรายเดือน (DAILY_PL_ENTRIES)"
    ],
    handoffTo: "ส่งตัวเลขทางการเงินและการผลิตขึ้นแดชบอร์ดผู้บริหารและ LocalLLM (#/management)",
    tables: ["FINANCE_INVOICES", "DAILY_PL_ENTRIES", "PL_STRUCTURE", "MONTHLY_PL_TARGETS"],
    color: "emerald"
  },
  {
    step: 10,
    phase: "EXECUTIVE",
    titleTh: "ติดตามภาพรวมผู้บริหาร & พัฒนาองค์กร 4D",
    titleEn: "Executive Command, 4D & Continuous Improvement",
    screenName: "Management Dashboard & 4D People",
    route: "#/management",
    secondaryRoutes: [
      { label: "ประเมินเกรดพนักงาน 4 มิติ", route: "#/manpower/grading" },
      { label: "ตรวจประเมิน 5ส", route: "#/audit-5s" },
      { label: "ศูนย์เรียนรู้ Learning Hub", route: "#/learning" },
      { label: "กระดานงานทีม Team Planner", route: "#/planner" }
    ],
    actorRole: "ผู้บริหาร / ผู้จัดการโรงงาน / หัวหน้าแผนก",
    inputs: [
      "ตัวเลขรวมจากทุกโมดูล (Sales, Production, OEE, QMS, Utility, Daily P&L)",
      "ผลการทำงานรายบุคคล (IPH), การเข้างาน, กิจกรรม 5ส และผลสอบ Learning Hub"
    ],
    actions: [
      "ติดตามภาพรวม QCDSS, Margin และแผนผลิต APS บน #/management และสั่งการผ่าน #/planner",
      "สรุปคะแนนประเมินพนักงาน 4 มิติ (#/manpower/grading & #/profile) เพื่อพัฒนาทักษะต่อเนื่อง"
    ],
    outputs: [
      "การตัดสินใจเชิงกลยุทธ์และ Action Items ประจำวัน/สัปดาห์",
      "เกรดและแผนพัฒนาทักษะพนักงานครบทั้ง 4 มิติ"
    ],
    handoffTo: "วนกลับไปปรับปรุงแผนผลิต มาตรฐานคลังความรู้ AI และรอบการทำงานวันถัดไป (Continuous Loop)",
    tables: ["DAILY_PL_ENTRIES", "EMPLOYEE_GRADES", "LEARNING_RECORDS", "TeamPlanner_Tasks"],
    color: "emerald"
  }
];

export const FACTORY_PARALLEL_LOOPS = [
  {
    id: "loop_localllm",
    badge: "LOCAL AI (เครื่อง PoC ที่ B9)",
    titleTh: "วงจร LocalLLM (PoC 8 GB VRAM · โมเดล 4B · สอนด้วย RAG เท่านั้น)",
    titleEn: "B9 PoC LocalLLM (Waiting for IT 98 GB Server) -> Reads Central Server DB (Read-Only)",
    highlight: true,
    steps: [
      { label: "วิธีสอน AI: นำเข้า RAG", route: "#/ai-knowledge-center", desc: "ยังไม่ได้ Fine-Tune โมเดล ใช้การนำ SOP/WI เข้าคลัง RAG (168 เอกสาร / 2,252 ย่อหน้า) ผ่าน DLP + Admin อนุมัติ" },
      { label: "เครื่อง PoC ที่ B9 (โมเดลเล็ก)", route: "#/blueprint", desc: "รัน qwen3.5:4b (8 GB VRAM) ระหว่างรอเครื่องส่วนกลาง IT จึงวิเคราะห์ซับซ้อนได้จำกัด (Read-Only 100%)" },
      { label: "ตอบแชต & แจ้งเตือน", route: "#/", desc: "ถามยอด/สาเหตุผ่าน Global AI Chat, Morning Red Flags และ AI Line Balancing (อยู่ระหว่างการพัฒนา)" }
    ],
    guardrails: [
      "อ่านข้อมูลอย่างเดียว ไม่สั่งเครื่องจักรและไม่เขียนลง SAP",
      "เครื่อง PoC ที่ B9 ข้อมูลไม่ออกนอกบริษัท (รออัปเกรดขึ้น Server IT)",
      "สอน AI ผ่าน RAG + สแกนความลับ DLP + Admin อนุมัติก่อนทุกฉบับ"
    ]
  },
  {
    id: "loop_pe",
    badge: "MAINTENANCE",
    titleTh: "วงจรซ่อมบำรุงเครื่องจักร (PE Maintenance Loop)",
    titleEn: "Breakdown Request -> Tech Mobile -> MRO Spare Parts -> OEE",
    highlight: false,
    steps: [
      { label: "แจ้งซ่อม / เครื่องหยุด", route: "#/pe/request", desc: "หน้าไลน์แจ้งเครื่องจักรขัดข้องพร้อมระบุรหัสเครื่อง" },
      { label: "ช่างเทคนิคซ่อมหน้างาน", route: "#/pe/tech", desc: "ช่าง PE รับงานผ่านมือถือ ปิดงาน และเบิกอะไหล่ MRO" },
      { label: "วิเคราะห์ MTBF/MTTR", route: "#/pe", desc: "สรุป Downtime ส่งเข้าคำนวณ Availability ใน #/oee" }
    ]
  },
  {
    id: "loop_utility",
    badge: "ENERGY IOT",
    titleTh: "วงจรพลังงานไฟฟ้าและแก๊ส LPG (IoT Metering Loop)",
    titleEn: "MQTT Meters -> Node-RED/Python -> Utility TOU -> Daily P&L",
    highlight: false,
    steps: [
      { label: "มิเตอร์ MDB & LPG", route: "#/utility", desc: "ส่งค่าไฟ kWh/kW และแก๊สทุก 5-10 วินาทีผ่าน MQTT" },
      { label: "คำนวณเรท TOU", route: "#/utility", desc: "แยกช่วง On-Peak / Off-Peak และกันนับซ้ำมิเตอร์หลัก" },
      { label: "ส่งเข้าต้นทุนรายวัน", route: "#/daily-pl", desc: "หักค่าพลังงานเป็นต้นทุนจริงในงบ Daily P&L" }
    ]
  },
  {
    id: "loop_governance",
    badge: "GOVERNANCE & HR",
    titleTh: "วงจรส่งกะ ความปลอดภัย และบริการพนักงาน",
    titleEn: "Shift Handover, Mood, Security, Documents & Shuttle",
    highlight: false,
    steps: [
      { label: "ส่งต่อกะ & Mood", route: "#/daily-log", desc: "บันทึกเหตุการณ์กะ Day/Night และรายงานสุขภาพใจ (#/mood-report)" },
      { label: "พื้นที่ & CCTV & คู่มือ", route: "#/area-access", desc: "คุมเข้า-ออกพื้นที่ (#/area-access), คลิปวิดีโอเก็บที่ B9 (#/cctv-downloader), แบบ 3D (#/documents)" },
      { label: "รถรับส่ง & สิทธิ์ระบบ", route: "#/transport", desc: "จองรถพนักงาน (#/transport) และคุมสิทธิ์ PBAC (#/admin/users)" }
    ]
  }
];

export const FACTORY_ROADMAP_SUMMARY = [
  {
    group: "อยู่ระหว่างการพัฒนา (In Development)",
    items: [
      { title: "AI Line Balancing (#/manpower)", desc: "ช่วยคำนวณแนะนำการจัดสมดุลกำลังคนลง 6 สายการผลิตโดยให้หัวหน้ากดอนุมัติก่อนใช้งานจริง" },
      { title: "Inbound Hub (#/inbound-hub)", desc: "ศูนย์รับเอกสาร Invoice/Packing List คู่ค้าและเทียบราคา 2 ชั้นกับ SAP/ตลาดโลก (รอเอกสารจริงจากผู้บริหาร)" },
      { title: "Physical Count Re-baseline & Master Binding", desc: "ล้างยอดสต็อกติดลบเดิมและนำเข้าข้อมูลผูกเครื่องจักร 127 เครื่องกับ 774 Routing ให้ครบ" }
    ]
  },
  {
    group: "แผนพัฒนาในอนาคต (ISA-95 / IATF 16949 / ISO 27001)",
    items: [
      { title: "ขยายสิทธิ์ LocalLLM สู่ Engineer / QC / Supervisor", desc: "เปิดให้ถามคู่มือ SOP/WI งานซ่อมบำรุง PE และคุณภาพ QMS โดยจำกัดไม่ให้เห็นข้อมูลการเงิน" },
      { title: "อัปเกรดเครื่อง Server LocalLLM (98 GB VRAM + pgvector)", desc: "รองรับโมเดลขนาดใหญ่ขึ้นเพื่อเพิ่มความแม่นยำและรองรับผู้ใช้งานพร้อมกันทั้งโรงงาน" },
      { title: "กระทบยอดสต็อก MES vs SAP (MB52) รายวัน", desc: "แจ้งเตือนส่วนต่างสต็อกระหว่าง MES กับ SAP อัตโนมัติ (ยังคงให้ผู้ใช้อัปเดต SAP ตามสิทธิ์)" },
      { title: "Actual Costing ราย Cost Center & Finite Capacity APS", desc: "ปันส่วนค่าไฟ MQTT แรงงาน และอะไหล่ PE เข้าต้นทุนจริง พร้อมจัดคิวผลิตตามกำลังเครื่องจักรจริง" }
    ]
  }
];
