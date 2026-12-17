"""Build the SNC B9 MES & LocalLLM 3D Animated Keynote Deck using np-talk-slides."""
import os
import sys

SKILL_SCRIPTS = r"e:\MES\MES\MES\.agents\skills\np-talk-slides\scripts"
sys.path.insert(0, SKILL_SCRIPTS)

from talkkit import Talk, box, floor, label3d, model, plane  # noqa: E402
from scenes_flow import CSS as FLOW_CSS, gate_filter  # noqa: E402

t = Talk(
    title="ระบบโรงงาน B9 และ Local AI ในบริษัท",
    event="SNC Former (B9) · System Blueprint",
    date="17 ธ.ค. 2569",
    speaker="ทีมพัฒนาระบบ B9",
    affiliation="TOOLBOX OS & LocalLLM (PoC)",
    accent="#F5A524",
)

t.css(FLOW_CSS)
t.css(r"""
/* Custom compact classes (prefix bp) */
.bp-flow{display:grid;grid-template-columns:repeat(6,1fr);gap:14px;margin-top:26px}
.bp-fc{background:var(--soft);border-radius:18px;padding:18px 14px;border-top:4px solid var(--pc);display:flex;flex-direction:column;gap:8px}
.bp-fc .bp-n{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:var(--ink)}
.bp-fc .bp-n i{font-style:normal;width:28px;height:28px;border-radius:50%;background:#111214;color:#fff;display:grid;place-items:center;font-size:14px}
.bp-fc b{font-size:21px;line-height:1.3;color:var(--ink)}
.bp-fc span{font-size:16px;line-height:1.45;color:var(--muted)}
.bp-fc code{font:600 13.5px/1.3 ui-monospace,Consolas,monospace;background:#fff;border:1px solid var(--line);padding:4px 8px;border-radius:8px;color:#111214;margin-top:auto}

.bp-3dwrap{display:grid;grid-template-columns:760px 1fr;gap:32px;align-items:center;margin-top:10px}
.bp-3dcards{display:flex;flex-direction:column;gap:14px}
.bp-3dc{background:var(--soft);border-radius:18px;padding:16px 20px;border-left:6px solid var(--c,var(--pc))}
.bp-3dc b{display:block;font-size:21px;line-height:1.3;color:var(--ink)}
.bp-3dc span{display:block;font-size:16.5px;line-height:1.45;color:var(--muted);margin-top:4px}

.bp-wf{display:grid;grid-template-columns:1fr 28px 1.15fr 28px 1.1fr 28px 1.2fr 28px .95fr;align-items:center;gap:6px;margin-top:24px}
.bp-box{background:var(--soft);border:1.5px solid var(--line);border-radius:16px;padding:18px 14px;text-align:center}
.bp-box.dk{background:#111214;color:#fff;border-color:#111214}
.bp-box.am{background:var(--pc);color:#111214;border-color:var(--pc)}
.bp-box b{display:block;font-size:19px;line-height:1.3}
.bp-box span{display:block;font-size:15px;line-height:1.4;opacity:.85;margin-top:5px}
.bp-arr{text-align:center;font-size:24px;color:var(--muted);font-weight:700}
.bp-pills{display:flex;flex-direction:column;gap:10px}
.bp-pill{background:#D8EAE7;color:#111214;border-radius:12px;padding:11px 12px;font-size:16px;font-weight:700;text-align:center}
.bp-pill.p2{background:#FCE4C8}
.bp-sap{margin-top:22px;background:#F4F4F6;border:1.5px solid var(--line);border-radius:14px;padding:12px 18px;display:flex;align-items:center;gap:14px;font-size:17px;color:var(--ink)}
.bp-sap b{background:#111214;color:#fff;font-size:14px;padding:4px 10px;border-radius:8px}

.bp-io{display:grid;grid-template-columns:1.1fr 28px .95fr 28px 1.1fr;gap:10px;align-items:stretch;margin-top:18px}
.bp-col{background:var(--soft);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px}
.bp-col.mid{background:#111214;color:#fff;justify-content:center;text-align:center}
.bp-col h3{margin:0 0 4px;font-size:19px;padding-bottom:8px;border-bottom:2px solid var(--pc)}
.bp-col.mid h3{border-color:rgba(255,255,255,.2);color:var(--pc);font-size:23px}
.bp-it{background:#fff;border-radius:12px;padding:10px 12px}
.bp-it b{display:block;font-size:17px;color:var(--ink)}
.bp-it span{display:block;font-size:15px;color:var(--muted);line-height:1.4;margin-top:3px}
.bp-tag{display:inline-block;background:#111214;color:#F5A524;font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px;margin-left:6px}

.bp-2x2{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:22px}
.bp-sc{background:var(--soft);border-radius:18px;padding:22px 24px;border-left:6px solid var(--pc)}
.bp-sc b{display:block;font-size:22px;color:var(--ink);margin-bottom:6px}
.bp-sc span{display:block;font-size:17.5px;line-height:1.5;color:var(--muted)}

.bp-rm{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:18px}
.bp-rmc{background:var(--soft);border-radius:20px;padding:20px 22px;display:flex;flex-direction:column;gap:11px}
.bp-rmc h3{margin:0;font-size:21px;padding-bottom:8px;border-bottom:2px solid var(--pc);white-space:nowrap}
.bp-rmi{background:#fff;border-radius:12px;padding:11px 14px}
.bp-rmi b{display:block;font-size:17.5px;color:var(--ink)}
.bp-rmi span{display:block;font-size:15.5px;color:var(--muted);line-height:1.4;margin-top:3px}
""")

# 1. Cover with interactive CSS-3D architecture block
cover_art = model(
    floor(900, 900)
    + "".join(
        plane(0, 0, 2, 372, 8, d, cls="wire3", style="--c:#F5A524;")
        for d in (-143.75, -36.25, 143.75, 36.25)
    )
    + box(-365, -285, 130, 130, 95, icon="store")
    + box(235, -285, 130, 130, 125, icon="factory")
    + box(-365, 155, 130, 130, 110, icon="scan-eye")
    + box(235, 155, 130, 130, 85, icon="receipt")
    + '<div class="g3 bob">'
    + box(-110, -110, 220, 220, 220, color="#F5A524", icon="brain-circuit", cls="glow")
    + "</div>",
    height=900,
    rx=60,
    rz=-28,
    sway=12,
    k=0.78,
    cy="52%",
)
t.cover(
    kicker="SNC Former (B9) · พิมพ์เขียวระบบโรงงาน",
    title="ระบบโรงงาน B9<br><em>และ Local AI ในบริษัท</em>",
    sub="เส้นทางงานรับของเข้าถึงปิดงบ · สถาปัตยกรรม Server · วิธีสอน AI",
    art=cover_art,
    notes="หน้าปก 3 มิติหมุนได้ · กดลูกศรขวาเพื่อเริ่มอธิบาย Flow ทั้งโรงงาน",
)

# 2. End-to-End Flow (6 core stages, click-to-reveal)
t.slide(
    t.head("ข้อมูลไหลต่อเนื่อง <em>ตั้งแต่รับของเข้าถึงปิดงบรายวัน</em>")
    + """
<div class="bp-flow">
  <div class="bp-fc" data-s="1"><div class="bp-n"><i>1</i>{{ic:clipboard-check}}รับ PO</div><b>รับคำสั่งซื้อลูกค้า</b><span>ดูความต้องการวัตถุดิบเทียบสต็อก</span><code>#/sales</code></div>
  <div class="bp-fc" data-s="2"><div class="bp-n"><i>2</i>{{ic:qr-code}}รับเข้า</div><b>สโตร์และติดป้าย QR</b><span>ตรวจนับรับเข้าและพิมพ์ป้ายแท็ก</span><code>#/store</code></div>
  <div class="bp-fc" data-s="3"><div class="bp-n"><i>3</i>{{ic:users}}วางแผน/เบิก</div><b>จัดคนและจ่าย FIFO</b><span>จัดคนลงไลน์และเบิกจ่ายหน้าไลน์</span><code>#/planning · #/requisition</code></div>
  <div class="bp-fc" data-s="4"><div class="bp-n"><i>4</i>{{ic:factory}}ผลิต</div><b>ยิงยอดผลิตและ OEE</b><span>ตัดสต็อก BOM อัตโนมัติ พิมพ์ป้าย FG</span><code>#/production · #/oee</code></div>
  <div class="bp-fc" data-s="5"><div class="bp-n"><i>5</i>{{ic:scan-eye}}QC 100%</div><b>ตรวจมาตรฐานและกล้อง AI</b><span>ตรวจ IQS กล้องอุปกรณ์เสริม และ NCR</span><code>#/iqs · #/qms</code></div>
  <div class="bp-fc" data-s="6"><div class="bp-n"><i>6</i>{{ic:banknote}}ส่งออก/งบ</div><b>ตรวจตู้และปิด Daily P&amp;L</b><span>ตรวจตู้ C-TPAT ออก Invoice ปิดงบ</span><code>#/loading-report · #/daily-pl</code></div>
</div>""",
    src="โครงสร้างการทำงานจริงใน TOOLBOX OS (17 ธ.ค. 2569)",
    steps=True,
    notes="คลิก 1–6 เพื่อไล่ทีละขั้นตั้งแต่รับ PO จนถึงปิดงบ Daily P&L",
)

# 3. Server Split + SAP Read-Only in Interactive CSS-3D Model
infra_3d = model(
    floor(860, 620)
    + plane(-260, 0, 2, 520, 10, 0, cls="wire3", style="--c:#3B9EFF;")
    + plane(-60, 10, 2, 240, 8, 52, cls="wire3", style="--c:#F5A524;")
    + box(-330, -80, 170, 160, 165, color="#1D4ED8", icon="database")
    + box(-80, -80, 160, 160, 115, color="#F5A524", icon="brain-circuit", cls="glow")
    + box(180, -80, 160, 160, 130, color="#2C3E55", icon="sheet")
    + label3d(-245, 0, 200, '<div class="tag3">Server ส่วนกลาง (IT ดูแล)<br><small>Web + SQL Server</small></div>', step=1)
    + label3d(0, 0, 155, '<div class="tag3">เครื่อง PoC ที่ B9<br><small>LocalLLM + ไฟล์วิดีโอ</small></div>', step=2)
    + label3d(260, 0, 170, '<div class="tag3">SAP ERP (Read-Only)<br><small>อ่านอย่างเดียว ไม่เขียนกลับ</small></div>', step=3)
    + '<div class="hint3">{{ic:rotate-3d}} ลากเพื่อหมุนดูตำแหน่งเซิร์ฟเวอร์</div>',
    height=470,
    rx=58,
    rz=-20,
    sway=6,
    k=0.72,
    cy="56%",
)
t.slide(
    t.head("แยกหน้าที่ชัดระหว่าง <em>Server ส่วนกลาง เครื่อง B9 และ SAP</em>")
    + f"""
<div class="bp-3dwrap">
  <div>{infra_3d}</div>
  <div class="bp-3dcards">
    <div class="bp-3dc" style="--c:#3B9EFF" data-s="1"><b>1. Server ส่วนกลาง (IT ส่วนกลางดูแล)</b><span>รันหน้าเว็บ TOOLBOX OS และฐานข้อมูลกลาง SQL Server</span></div>
    <div class="bp-3dc" style="--c:#F5A524" data-s="2"><b>2. เครื่องคอมพิวเตอร์ PoC ที่ B9</b><span>รัน LocalLLM ชั่วคราวระหว่างรอ Server IT และเก็บไฟล์วิดีโอ CCTV</span></div>
    <div class="bp-3dc" style="--c:#475569" data-s="3"><b>3. SAP ERP เชื่อมแบบอ่านอย่างเดียว</b><span>ดึงสต็อกและต้นทุนบางส่วนมาอ้างอิง ไม่เขียนกลับ (ผู้ใช้อัปเดต SAP เอง)</span></div>
  </div>
</div>""",
    src="สถาปัตยกรรมระบบ B9 (17 ธ.ค. 2569)",
    concept="ภาพแนวคิด",
    steps=True,
    accent="#3B9EFF",
    notes="คลิก 1 เปิด Server ส่วนกลาง · คลิก 2 เปิดเครื่อง PoC B9 · คลิก 3 เปิด SAP Read-Only",
)

# 4. Executive Workflow (Ask AI from Dashboard)
t.slide(
    t.head("ดูตัวเลขบนจอและ <em>ถาม Local AI ได้ตลอดเวลา</em>")
    + """
<div class="bp-wf">
  <div class="bp-box" data-s="1"><b>หน้างาน / สโตร์ / มิเตอร์ไฟ</b><span>ส่งยอดผลิต สต็อก ซ่อม พลังงาน</span></div>
  <div class="bp-arr" data-s="1">→</div>
  <div class="bp-box dk" data-s="1"><b>Server ส่วนกลาง (IT ดูแล)</b><span>รวมตัวเลขทั้งหมดเข้า SQL Server</span></div>
  <div class="bp-arr" data-s="2">→</div>
  <div class="bp-box dk" data-s="2"><b>Local AI เครื่อง PoC B9</b><span>อ่านข้อมูลกลาง + คลังคู่มือ SOP</span></div>
  <div class="bp-arr" data-s="3">→</div>
  <div class="bp-pills" data-s="3">
    <div class="bp-pill">ถามยอด → ตอบทันทีพร้อมที่มา</div>
    <div class="bp-pill p2">ถามทำไม → ชี้สาเหตุ</div>
    <div class="bp-pill">ถามวิธีทำ → ค้นคู่มือ SOP/WI</div>
  </div>
  <div class="bp-arr" data-s="4">→</div>
  <div class="bp-box am" data-s="4"><b>สั่งแก้ได้ทันที</b><span>ไม่ต้องรอสรุปรายงาน</span></div>
</div>
<div class="bp-sap" data-s="1"><b>SAP (Read-Only)</b><span>ดึงข้อมูลบางส่วนจาก SAP เข้า Server ส่วนกลางอย่างเดียว ไม่เขียนกลับลง SAP • AI อ่านอย่างเดียว ไม่สั่งเครื่องจักร</span></div>""",
    src="Workflow การใช้งานจริงหน้างานและผู้บริหาร",
    steps=True,
    notes="คลิก 1 ข้อมูลเข้า Server กลาง + SAP อ่านอย่างเดียว · คลิก 2 Local AI ดึงข้อมูล · คลิก 3 แตก 3 คำตอบ · คลิก 4 สั่งแก้ทันที",
)

# 5. Input -> LocalLLM -> Output
t.slide(
    t.head("AI อ่านข้อมูล <em>3 แหล่ง</em> และตอบช่วยงาน <em>4 ด้าน</em>")
    + """
<div class="bp-io">
  <div class="bp-col">
    <h3>1. ข้อมูลนำเข้า (Input)</h3>
    <div class="bp-it"><b>ข้อมูลสด 12 หมวด (Read-Only)</b><span>ยอดผลิต, P&amp;L, แนวโน้ม 12 เดือน, รายโมเดล, ซ่อม PE, สต็อก, WSM, QMS, OEE</span></div>
    <div class="bp-it"><b>คลังคู่มือ SOP / WI / ISO</b><span>ผ่านสแกนความลับ DLP และ Admin กดอนุมัติแล้ว</span></div>
    <div class="bp-it"><b>คำถามและรูปถ่ายหน้างาน</b><span>ถามภาษาไทย-อังกฤษผ่านแชตบนหน้าจอ</span></div>
  </div>
  <div class="bp-arr" style="align-self:center">→</div>
  <div class="bp-col mid">
    <h3>LocalLLM<br>เครื่อง PoC ที่ B9</h3>
    <p style="font-size:16px;color:#D4D4DC;margin:6px 0">โมเดลเล็ก 4B (8 GB VRAM)<br>ระหว่างรอ Server ส่วนกลาง IT</p>
    <p style="font-size:15px;color:#F5A524;margin:6px 0 0">สอนด้วย RAG เท่านั้น (ยังไม่ Fine-Tune)</p>
  </div>
  <div class="bp-arr" style="align-self:center">→</div>
  <div class="bp-col">
    <h3>2. ผลลัพธ์ (Output)</h3>
    <div class="bp-it"><b>ตอบตัวเลข KPI พร้อมที่มา</b><span>ระบุวันที่ ไลน์ และตารางอ้างอิง</span></div>
    <div class="bp-it"><b>ชี้สาเหตุและแจ้งเตือนยามเช้า</b><span>สรุปจุดเสี่ยงและงานค้างตั้งแต่เช้า</span></div>
    <div class="bp-it"><b>ค้นขั้นตอนตามมาตรฐาน SOP/WI</b><span>ค่าเคมีบ่อสี เกณฑ์ตรวจ ISO และวิธีแก้</span></div>
    <div class="bp-it"><b>แนะนำจัดสมดุลกำลังคน <span class="bp-tag">กำลังพัฒนา</span></b><span>เกลี่ยคน 6 สายผลิต โดยรอหัวหน้ากดอนุมัติ</span></div>
  </div>
</div>""",
    src="Toolbox/public/api/ai/morningBriefTools.php · knowledgeCenterApi.php",
    notes="ย้ำว่า AI Line Balancing อยู่ระหว่างการพัฒนา และเครื่อง B9 ใช้โมเดลเล็ก 4B ชั่วคราว",
)

# 6. Animated Gate Filter: How LocalLLM is taught right now (RAG Ingestion)
gates = [
    ("ด่าน 1 · อัปโหลดเอกสาร", "PENDING", "#/ai-knowledge-center", "ส่งไฟล์ PDF/Word/Excel เข้าคิวพัก ยังไม่เปิดให้ AI ค้นเห็น"),
    ("ด่าน 2 · สแกนความลับ", "DLP Scan", "runDlpPreScan()", "ตรวจจับบัตรประชาชน รหัสผ่าน ใบเสนอราคา และข้อมูลเงินเดือน"),
    ("ด่าน 3 · คนกดอนุมัติ", "Admin HITL", "approve_and_index", "Admin ตรวจทานแล้วกดอนุมัติก่อนแปลงเข้าคลังค้นหา RAG"),
]
rag_items = [
    ("ไฟล์มีเลขบัตร ปชช.", "✕ แจ้งเตือน DLP"),
    ("ไฟล์มีรหัสผ่าน/ราคา", "✕ คัดกรองออก"),
    ("อัปโหลดข้ามขั้นตอน", "✕ ต้องผ่าน Admin"),
    ("SOP/WI ที่อนุมัติแล้ว", "✓ เข้าคลัง RAG (168 ไฟล์)"),
]
t.slide(
    t.head("วิธีสอน AI ตอนนี้คือ <em>นำเอกสารเข้าคลัง RAG</em> ผ่าน 3 ด่านตรวจ")
    + gate_filter(
        gates,
        items=rag_items,
        sources=(("tablet", "แผนกอัปโหลดคู่มือ"), ("file-text", "สแกนความลับ DLP")),
        sink=("database", "คลัง RAG 168 ไฟล์"),
        gate="ด่าน",
    ),
    src="Toolbox/public/api/ai/knowledgeCenterApi.php (168 เอกสาร · 2,252 ย่อหน้า)",
    steps=True,
    accent="#17C3A5",
    notes="คลิก 1–4 เพื่อดูเอกสารแต่ละแบบผ่านด่านตรวจ · อธิบายว่าตอนนี้สอน AI ด้วย RAG เท่านั้น ยังไม่ได้ Fine-Tune ตัวโมเดล",
)

# 7. B9 PoC Limitation vs IT Central Server Target
t.slide(
    t.head("เครื่อง PoC ที่ B9 <em>จำกัดความฉลาด</em> ระหว่างรอ Server ส่วนกลาง IT")
    + """
<div class="hkw">
  <div class="hkb">{{ic:hourglass}}<small>ปัจจุบัน · เครื่อง PoC ที่ B9</small><b>8 GB VRAM</b><span>รันได้เฉพาะโมเดลเล็ก (4B) ทำให้วิเคราะห์คำถามซับซ้อนหลายขั้นตอนได้จำกัด</span></div>
  <div class="hka">{{ic:arrow-right}}</div>
  <div class="hkc">{{ic:database}}<small>เป้าหมาย · Server ส่วนกลาง IT</small><b>98<i>GB VRAM</i></b><span>ย้ายขึ้นโมเดลใหญ่ (32B–72B) + pgvector ได้ทันทีโดยไม่ต้องแก้โครงสร้างระบบ</span></div>
</div>""",
    src="AI_COPILOT_NEXT_PHASE_ROADMAP.md (12 ธ.ค. 2569)",
    accent="#17C3A5",
    notes="ชี้ให้ผู้บริหารเห็นตรงไปตรงมาว่าทำไมบางคำถามซับซ้อน AI ยังตอบไม่ลึก และจะดีขึ้นทันทีเมื่อได้เครื่องส่วนกลาง IT",
)

# 8. Security & Governance (4 Rules + 1 mech bar)
t.slide(
    t.head("ขอบเขตและความปลอดภัย <em>4 ข้อ</em> ที่ระบบบังคับใช้")
    + """
<div class="bp-2x2">
  <div class="bp-sc"><b>1. ข้อมูลไม่ออกนอกบริษัท</b><span>LocalLLM ประมวลผลในเครื่อง B9 และปิดการส่งข้อมูลออก Cloud ภายนอกถาวร</span></div>
  <div class="bp-sc"><b>2. อ่านอย่างเดียว ไม่สั่งเครื่องจักร และไม่แก้ SAP</b><span>AI แก้สต็อก ลบข้อมูล สั่งเครื่องจักร หรือเขียนลง SAP ไม่ได้ (ผู้ใช้อัปเดต SAP เอง)</span></div>
  <div class="bp-sc"><b>3. สแกนความลับและคนอนุมัติก่อนเข้าคลัง</b><span>ตรวจจับข้อมูลอ่อนไหว DLP อัตโนมัติ และต้องให้ Admin กดอนุมัติทุกเอกสาร</span></div>
  <div class="bp-sc"><b>4. แยกสิทธิ์และตรวจย้อนหลังได้ทุกคำถาม</b><span>ตรวจสอบสิทธิ์ตามตำแหน่งงานก่อนใช้งาน พร้อมบันทึก Audit Log ทุกครั้ง</span></div>
</div>
<div class="mech"><b>สรุป</b> AI เป็นเครื่องมือช่วยค้นและสรุปข้อมูลเท่านั้น การแก้ไขสต็อก SAP และการสั่งงานหน้าไลน์ยังเป็นสิทธิ์ของคน 100%</div>""",
    src="morningBriefAi.php (AI_ALLOW_CLOUD_API = false) · knowledgeCenterApi.php",
    accent="#7C6BFF",
    notes="ประโยคสรุปอยู่ในแถบด้านล่างแล้ว อธิบายย้ำเรื่อง Read-Only และไม่เขียนกลับลง SAP",
)

# 9. In Development & Future Roadmap (ISA-95 / IATF 16949)
t.slide(
    t.head("งานที่กำลังพัฒนา และ <em>แผนระยะถัดไป</em> ตามมาตรฐานสากล")
    + """
<div class="bp-rm">
  <div class="bp-rmc">
    <h3>อยู่ระหว่างการพัฒนา (In Development)</h3>
    <div class="bp-rmi"><b>1. ระบบแนะนำจัดสมดุลกำลังคน (AI Line Balancing)</b><span>ช่วยคำนวณเกลี่ยคน 6 สายผลิต โดยให้หัวหน้ากดอนุมัติก่อนใช้งาน</span></div>
    <div class="bp-rmi"><b>2. ศูนย์รับเอกสารขาเข้าและเทียบราคา (#/inbound-hub)</b><span>รับ Invoice คู่ค้าเทียบราคา SAP (รอเอกสารตัวอย่างจริงจากผู้บริหาร)</span></div>
    <div class="bp-rmi"><b>3. ล้างยอดสต็อกติดลบเดิม &amp; ผูกเครื่องจักร/Routing</b><span>ทำ Physical Count Re-baseline และผูก 127 เครื่องกับ 774 Routes</span></div>
  </div>
  <div class="bp-rmc">
    <h3>แผนพัฒนาในอนาคต (ISA-95 / IATF 16949)</h3>
    <div class="bp-rmi"><b>1. ขยายสิทธิ์ LocalLLM สู่ Engineer / QC / Supervisor</b><span>เปิดให้ถาม SOP งานซ่อมและคุณภาพ โดยปิดสิทธิ์ข้อมูลการเงิน</span></div>
    <div class="bp-rmi"><b>2. กระทบยอดสต็อก MES กับ SAP (MB52) รายวัน</b><span>แจ้งเตือนส่วนต่างสต็อกอัตโนมัติ (ผู้ใช้อัปเดต SAP ตามสิทธิ์เดิม)</span></div>
    <div class="bp-rmi"><b>3. ต้นทุนจริงราย Cost Center &amp; จัดคิวผลิต APS</b><span>รวมค่าไฟ MQTT แรงงาน และอะไหล่ PE พร้อมปิดหน้าเว็บ PHP เดิม</span></div>
  </div>
</div>""",
    src="worldClassRoadmapData.js · AI_COPILOT_NEXT_PHASE_ROADMAP.md",
    accent="#7C6BFF",
    notes="สรุปงานที่ค้างอยู่และแผนระยะถัดไปตามมาตรฐาน ISA-95 / IATF 16949 / ISO 27001",
)

# 10. Closing
t.closing(
    kicker="SNC Former (B9) · ก้าวถัดไป",
    title="พร้อมใช้งานจริง<br><em>และต่อยอดขึ้น Server ส่วนกลาง IT</em>",
    art=cover_art,
    notes="ขอบคุณผู้บริหาร · หากต้องการเปิดดูแบบพิมพ์ PDF ให้ต่อท้าย URL ด้วย ?all แล้วกด Ctrl+P",
)

if __name__ == "__main__":
    out_path = sys.argv[1] if len(sys.argv) > 1 else r"e:\MES\MES\MES\docs\blueprint\SNC_B9_MES_LocalLLM_Keynote_3D_2026.html"
    t.build(out_path)
