"""Build the SNC B9 MES & LocalLLM 3D Animated Keynote Deck using np-talk-slides."""
import os
import sys

SKILL_SCRIPTS = r"e:\MES\MES\MES\.agents\skills\np-talk-slides\scripts"
sys.path.insert(0, SKILL_SCRIPTS)

from talkkit import Talk, box, floor, label3d, model, plane  # noqa: E402

t = Talk(
    title="ระบบโรงงาน B9 และ Local AI ในบริษัท",
    event="SNC Former (B9) · System Blueprint",
    date="17 ธ.ค. 2569",
    speaker="ทีมพัฒนาระบบ B9",
    affiliation="TOOLBOX OS & LocalLLM (PoC)",
    accent="#F5A524",
)

t.css(r"""
/* Custom compact classes (strict bp- prefix to avoid collisions with talk.css) */
.bp-flow{display:grid;grid-template-columns:repeat(6,1fr);gap:14px;margin-top:26px}
.bp-fc{background:var(--soft);border-radius:18px;padding:18px 14px;border-top:4px solid var(--pc);display:flex;flex-direction:column;gap:8px;min-width:0}
.bp-fc .bp-n{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700;color:var(--ink)}
.bp-fc .bp-n i{font-style:normal;width:26px;height:26px;border-radius:50%;background:#111214;color:#fff;display:grid;place-items:center;font-size:13px;flex-shrink:0}
.bp-fc .bp-n .ico{width:20px;height:20px;flex-shrink:0;color:color-mix(in srgb,var(--pc) 75%,#000)}
.bp-fc b{font-size:20px;line-height:1.3;color:var(--ink)}
.bp-fc span{font-size:15.5px;line-height:1.45;color:var(--muted)}
.bp-fc code{font:600 13px/1.35 ui-monospace,Consolas,monospace;background:#fff;border:1px solid var(--line);padding:5px 8px;border-radius:8px;color:#111214;margin-top:auto;word-break:break-word}

/* Slide 3: 3D Stage & Billboard fix so label3d stays upright above boxes */
.bp-3dwrap{display:grid;grid-template-columns:760px 1fr;gap:32px;align-items:center;margin-top:16px}
.bp-3dstage{position:relative}
.bp-3dcards{display:flex;flex-direction:column;gap:14px}
.bp-3dc{background:var(--soft);border-radius:18px;padding:16px 20px;border-left:6px solid var(--c,var(--pc))}
.bp-3dc b{display:block;font-size:20px;line-height:1.3;color:var(--ink)}
.bp-3dc span{display:block;font-size:16px;line-height:1.45;color:var(--muted);margin-top:4px}
.m3 .bb[data-s]{opacity:0;visibility:hidden;transform:var(--p) rotateZ(calc(var(--rz) * -1)) rotateX(calc(var(--rx) * -1)) translate(-50%,-100%);transition:opacity .5s ease,visibility 0s}
.m3 .bb[data-s].in,.static .m3 .bb[data-s]{opacity:1;visibility:visible;transform:var(--p) rotateZ(calc(var(--rz) * -1)) rotateX(calc(var(--rx) * -1)) translate(-50%,-100%)}
.bp-tag3{font-size:17px;padding:7px 13px;border-radius:12px;margin-bottom:6px;line-height:1.25}
.bp-tag3 small{font-size:13.5px}

/* Slide 4: Workflow (strictly bp- prefixed classes) */
.bp-wf{display:grid;grid-template-columns:1fr 24px 1.15fr 24px 1.1fr 24px 1.25fr 24px .9fr;align-items:center;gap:4px;margin-top:34px}
.bp-box{background:var(--soft);border:1.5px solid var(--line);border-radius:16px;padding:18px 14px;text-align:center;min-width:0}
.bp-box-dark{background:#111214;color:#fff;border-color:#111214}
.bp-box-amber{background:var(--pc);color:#111214;border-color:var(--pc)}
.bp-box b{display:block;font-size:18.5px;line-height:1.35}
.bp-box span{display:block;font-size:14.5px;line-height:1.4;opacity:.88;margin-top:6px}
.bp-arr{text-align:center;font-size:22px;color:var(--muted);font-weight:700}
.bp-pills{display:flex;flex-direction:column;gap:10px}
.bp-pill{background:#D8EAE7;color:#111214;border-radius:12px;padding:11px 12px;font-size:15.5px;font-weight:700;text-align:center}
.bp-pill-warm{background:#FCE4C8}
.bp-sap{margin-top:28px;background:#F4F4F6;border:1.5px solid var(--line);border-radius:14px;padding:14px 18px;display:flex;align-items:center;gap:14px;font-size:16.5px;color:var(--ink)}
.bp-sap b{background:#111214;color:#fff;font-size:14px;padding:4px 10px;border-radius:8px;flex-shrink:0}

/* Slide 5: Input -> LocalLLM -> Output (strictly bp- prefixed classes) */
.bp-io{display:grid;grid-template-columns:1.15fr 28px .9fr 28px 1.15fr;gap:8px;align-items:stretch;margin-top:22px}
.bp-col{background:var(--soft);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px;min-width:0}
.bp-col-center{background:#111214;color:#fff;justify-content:center;text-align:center}
.bp-col h3{margin:0 0 4px;font-size:19px;padding-bottom:8px;border-bottom:2px solid var(--pc)}
.bp-col-center h3{border-color:rgba(255,255,255,.2);color:var(--pc);font-size:23px;line-height:1.35}
.bp-it{background:#fff;border-radius:12px;padding:10px 13px}
.bp-it b{display:block;font-size:16.5px;color:var(--ink);line-height:1.3}
.bp-it span{display:block;font-size:14.5px;color:var(--muted);line-height:1.4;margin-top:3px}
.bp-it .bp-tag{display:inline-block;background:#111214;color:#F5A524!important;font-style:normal;font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px;margin-left:6px;vertical-align:middle}

/* Slide 6: Animated 3-Gate RAG Pipeline */
.bp-rag{display:flex;flex-direction:column;gap:18px;margin-top:24px}
.bp-rag-track{position:relative;height:310px;background:var(--soft);border-radius:22px;padding:58px 24px 18px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}
.bp-rag-gate{position:absolute;top:44px;bottom:14px;width:6px;background:#111214;border-radius:4px;z-index:1}
.bp-rag-gate b{position:absolute;top:-32px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:14px;background:#111214;color:#fff;padding:3px 12px;border-radius:999px}
.bp-rag-sink{position:absolute;right:20px;top:50%;transform:translateY(-50%);width:155px;background:#fff;border:2px solid color-mix(in srgb,var(--pc) 75%,#000);border-radius:16px;padding:14px 10px;text-align:center;z-index:2;box-shadow:0 6px 18px rgba(0,0,0,.06)}
.bp-rag-sink .ico{width:34px;height:34px;margin:0 auto 6px;color:color-mix(in srgb,var(--pc) 75%,#000)}
.bp-rag-sink b{display:block;font-size:16px;color:var(--ink);white-space:nowrap}
.bp-rag-sink span{display:block;font-size:13.5px;color:var(--muted);margin-top:2px}
.bp-rag-lane{position:relative;height:50px;display:flex;align-items:center;z-index:3}
.bp-rag-lane[data-s]{opacity:0;transform:translateX(-90px);transition:opacity .5s ease,transform .7s cubic-bezier(.2,.8,.2,1)}
.bp-rag-lane[data-s].in,.static .bp-rag-lane[data-s]{opacity:1;transform:none}
.bp-rag-line{position:absolute;left:0;top:50%;height:3px;background:#CBD5E1;transform:translateY(-50%);border-radius:2px}
.bp-rag-line.ok{background:color-mix(in srgb,var(--pc) 75%,#000)}
.bp-rag-doc{position:relative;background:#fff;border:1.5px solid #CBD5E1;border-radius:10px;padding:6px 12px;font-size:14.5px;font-weight:700;color:var(--ink);display:inline-flex;align-items:center;gap:6px;white-space:nowrap;z-index:2}
.bp-rag-doc .ico{width:16px;height:16px;flex-shrink:0}
.bp-rag-res{position:absolute;transform:translateX(-50%);font-size:14px;font-weight:700;padding:5px 11px;border-radius:10px;white-space:nowrap;background:#FFE3E3;color:#B42318;border:1.5px solid #F1A5A5;z-index:4}
.bp-rag-res.ok{background:#E6F4EA;color:#1B5E20;border-color:#9BD3AE}
.bp-rag-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.bp-rag-card{background:var(--soft);border-radius:18px;padding:14px 18px;display:flex;flex-direction:column;gap:6px}
.bp-rag-card header{display:flex;justify-content:space-between;align-items:center;gap:10px}
.bp-rag-card header b{font-size:18.5px;color:var(--ink)}
.bp-rag-card header em{font-style:normal;font-size:13px;font-weight:700;background:#111214;color:#fff!important;border-radius:999px;padding:3px 10px;white-space:nowrap}
.bp-rag-card code{display:block;font:600 13.5px/1.4 ui-monospace,Consolas,monospace;background:#fff;border-radius:8px;padding:5px 9px;color:#111214}
.bp-rag-card span{font-size:15.5px;line-height:1.4;color:var(--muted)}

/* Slide 8 & 9 */
.bp-2x2{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:24px}
.bp-sc{background:var(--soft);border-radius:18px;padding:22px 24px;border-left:6px solid var(--pc)}
.bp-sc b{display:block;font-size:21px;color:var(--ink);margin-bottom:6px}
.bp-sc span{display:block;font-size:17px;line-height:1.5;color:var(--muted)}

.bp-rm{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:20px}
.bp-rmc{background:var(--soft);border-radius:20px;padding:20px 22px;display:flex;flex-direction:column;gap:11px;min-width:0}
.bp-rmc h3{margin:0;font-size:20px;padding-bottom:8px;border-bottom:2px solid var(--pc);white-space:nowrap}
.bp-rmi{background:#fff;border-radius:12px;padding:11px 14px}
.bp-rmi b{display:block;font-size:17px;color:var(--ink)}
.bp-rmi span{display:block;font-size:15px;color:var(--muted);line-height:1.4;margin-top:3px}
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
  <div class="bp-fc" data-s="3"><div class="bp-n"><i>3</i>{{ic:users}}วางแผน/เบิก</div><b>จัดคนและจ่าย FIFO</b><span>จัดคนลงไลน์และเบิกจ่ายหน้าไลน์</span><code>#/planning<br>#/requisition</code></div>
  <div class="bp-fc" data-s="4"><div class="bp-n"><i>4</i>{{ic:factory}}ผลิต</div><b>ยิงยอดผลิตและ OEE</b><span>ตัดสต็อก BOM อัตโนมัติ พิมพ์ป้าย FG</span><code>#/production<br>#/oee</code></div>
  <div class="bp-fc" data-s="5"><div class="bp-n"><i>5</i>{{ic:scan-eye}}QC 100%</div><b>ตรวจมาตรฐานและกล้อง AI</b><span>ตรวจ IQS กล้องอุปกรณ์เสริม และ NCR</span><code>#/iqs · #/qms</code></div>
  <div class="bp-fc" data-s="6"><div class="bp-n"><i>6</i>{{ic:banknote}}ส่งออก/งบ</div><b>ตรวจตู้และปิด Daily P&amp;L</b><span>ตรวจตู้ C-TPAT ออก Invoice ปิดงบ</span><code>#/loading-report<br>#/daily-pl</code></div>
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
    + label3d(-245, -10, 210, '<div class="tag3 bp-tag3"><div><b>Server ส่วนกลาง</b><small>Web + SQL Server (IT ดูแล)</small></div></div>', step=1)
    + label3d(0, 40, 155, '<div class="tag3 bp-tag3"><div><b>เครื่อง PoC ที่ B9</b><small>LocalLLM + ไฟล์วิดีโอ</small></div></div>', step=2)
    + label3d(260, -10, 175, '<div class="tag3 bp-tag3"><div><b>SAP ERP</b><small>อ่านอย่างเดียว ไม่เขียนกลับ</small></div></div>', step=3),
    height=460,
    rx=58,
    rz=-20,
    sway=6,
    k=0.72,
    cy="58%",
)
t.slide(
    t.head("แยกหน้าที่ชัดระหว่าง <em>Server ส่วนกลาง เครื่อง B9 และ SAP</em>")
    + f"""
<div class="bp-3dwrap">
  <div class="bp-3dstage">
    {infra_3d}
    <div class="hint3">{{{{ic:rotate-3d}}}} ลากเพื่อหมุนดูตำแหน่งเซิร์ฟเวอร์</div>
  </div>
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
  <div class="bp-box bp-box-dark" data-s="1"><b>Server ส่วนกลาง (IT ดูแล)</b><span>รวมตัวเลขทั้งหมดเข้า SQL Server</span></div>
  <div class="bp-arr" data-s="2">→</div>
  <div class="bp-box bp-box-dark" data-s="2"><b>Local AI เครื่อง PoC B9</b><span>อ่านข้อมูลกลาง + คลังคู่มือ SOP</span></div>
  <div class="bp-arr" data-s="3">→</div>
  <div class="bp-pills" data-s="3">
    <div class="bp-pill">ถามยอด → ตอบทันทีพร้อมที่มา</div>
    <div class="bp-pill bp-pill-warm">ถามทำไม → ชี้สาเหตุ</div>
    <div class="bp-pill">ถามวิธีทำ → ค้นคู่มือ SOP/WI</div>
  </div>
  <div class="bp-arr" data-s="4">→</div>
  <div class="bp-box bp-box-amber" data-s="4"><b>สั่งแก้ได้ทันที</b><span>ไม่ต้องรอสรุปรายงาน</span></div>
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
  <div class="bp-col bp-col-center">
    <h3>LocalLLM<br>เครื่อง PoC ที่ B9</h3>
    <p style="font-size:16px;color:#D4D4DC;margin:6px 0;line-height:1.45">โมเดลเล็ก 4B (8 GB VRAM)<br>ระหว่างรอ Server ส่วนกลาง IT</p>
    <p style="font-size:15px;color:#F5A524;margin:8px 0 0;line-height:1.45">สอนด้วย RAG เท่านั้น<br>(ยังไม่ Fine-Tune โมเดล)</p>
  </div>
  <div class="bp-arr" style="align-self:center">→</div>
  <div class="bp-col">
    <h3>2. ผลลัพธ์ (Output)</h3>
    <div class="bp-it"><b>ตอบตัวเลข KPI พร้อมที่มา</b><span>ระบุวันที่ ไลน์ และตารางอ้างอิง</span></div>
    <div class="bp-it"><b>ชี้สาเหตุและแจ้งเตือนยามเช้า</b><span>สรุปจุดเสี่ยงและงานค้างตั้งแต่เช้า</span></div>
    <div class="bp-it"><b>ค้นขั้นตอนตามมาตรฐาน SOP/WI</b><span>ค่าเคมีบ่อสี เกณฑ์ตรวจ ISO และวิธีแก้</span></div>
    <div class="bp-it"><b>แนะนำจัดสมดุลกำลังคน <em class="bp-tag">กำลังพัฒนา</em></b><span>เกลี่ยคน 6 สายผลิต โดยรอหัวหน้ากดอนุมัติ</span></div>
  </div>
</div>""",
    src="Toolbox/public/api/ai/morningBriefTools.php · knowledgeCenterApi.php",
    notes="ย้ำว่า AI Line Balancing อยู่ระหว่างการพัฒนา และเครื่อง B9 ใช้โมเดลเล็ก 4B ชั่วคราว",
)

# 6. Animated 3-Gate RAG Pipeline (custom clean animation working in both step mode & ?all)
t.slide(
    t.head("วิธีสอน AI ตอนนี้คือ <em>นำเอกสารเข้าคลัง RAG</em> ผ่าน 3 ด่านตรวจ")
    + """
<div class="bp-rag">
  <div class="bp-rag-track">
    <div class="bp-rag-gate" style="left:28%"><b>ด่าน 1 · อัปโหลด</b></div>
    <div class="bp-rag-gate" style="left:50%"><b>ด่าน 2 · สแกน DLP</b></div>
    <div class="bp-rag-gate" style="left:72%"><b>ด่าน 3 · Admin อนุมัติ</b></div>
    <div class="bp-rag-sink">{{ic:database}}<b>คลัง RAG</b><span>168 ไฟล์ · 2,252 ย่อหน้า</span></div>

    <div class="bp-rag-lane" data-s="1">
      <div class="bp-rag-line" style="width:28%"></div>
      <div class="bp-rag-doc">{{ic:file-text}} ไฟล์ผิดสกุล / ใหญ่เกิน 15 MB</div>
      <div class="bp-rag-res" style="left:28%">✕ หยุดที่ด่าน 1 · ไม่รับเข้าคิว</div>
    </div>

    <div class="bp-rag-lane" data-s="2">
      <div class="bp-rag-line" style="width:50%"></div>
      <div class="bp-rag-doc">{{ic:file-text}} เอกสารมีเลขบัตร ปชช. / รหัสผ่าน / ราคา</div>
      <div class="bp-rag-res" style="left:50%">✕ แจ้งเตือน DLP · กักไว้ตรวจ</div>
    </div>

    <div class="bp-rag-lane" data-s="3">
      <div class="bp-rag-line" style="width:72%"></div>
      <div class="bp-rag-doc">{{ic:file-text}} คู่มือที่ Admin ยังไม่กดอนุมัติ</div>
      <div class="bp-rag-res" style="left:72%">✕ ค้างรออนุมัติ · AI ยังค้นไม่เห็น</div>
    </div>

    <div class="bp-rag-lane" data-s="4">
      <div class="bp-rag-line ok" style="width:84%"></div>
      <div class="bp-rag-doc" style="border-color:#2F9E44">{{ic:circle-check}} SOP / WI / ISO ที่ผ่านอนุมัติ</div>
      <div class="bp-rag-res ok" style="left:72%">✓ แปลงเข้า Vector Index พร้อมใช้งาน</div>
    </div>
  </div>

  <div class="bp-rag-cards">
    <div class="bp-rag-card">
      <header><b>ด่าน 1 · อัปโหลดเอกสาร</b><em>PENDING</em></header>
      <code>#/ai-knowledge-center</code>
      <span>ส่งไฟล์ PDF/Word/Excel เข้าคิวพัก ยังไม่เปิดให้ AI ค้นเห็น</span>
    </div>
    <div class="bp-rag-card">
      <header><b>ด่าน 2 · สแกนความลับ</b><em>DLP Scan</em></header>
      <code>runDlpPreScan()</code>
      <span>ตรวจจับบัตรประชาชน รหัสผ่าน ใบเสนอราคา และข้อมูลเงินเดือน</span>
    </div>
    <div class="bp-rag-card">
      <header><b>ด่าน 3 · คนกดอนุมัติ</b><em>Admin HITL</em></header>
      <code>approve_and_index</code>
      <span>Admin ตรวจทานแล้วกดอนุมัติก่อนแปลงเข้าคลังค้นหา RAG</span>
    </div>
  </div>
</div>""",
    src="Toolbox/public/api/ai/knowledgeCenterApi.php (168 เอกสาร · 2,252 ย่อหน้า)",
    steps=True,
    accent="#17C3A5",
    notes="คลิก 1–4 เพื่อดูเอกสารแต่ละแบบผ่าน 3 ด่านตรวจ · ย้ำว่าตอนนี้สอน AI ด้วย RAG เท่านั้น ยังไม่ได้ Fine-Tune โมเดล",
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
    title="พร้อมใช้งานจริง<br><em>รอขึ้น Server กลาง IT</em>",
    art=cover_art,
    notes="ขอบคุณผู้บริหาร · หากต้องการเปิดดูแบบพิมพ์ PDF ให้ต่อท้าย URL ด้วย ?all แล้วกด Ctrl+P",
)

if __name__ == "__main__":
    out_path = sys.argv[1] if len(sys.argv) > 1 else r"e:\MES\MES\MES\docs\blueprint\SNC_B9_MES_LocalLLM_Keynote_3D_2026.html"
    t.build(out_path)
