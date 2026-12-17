"""Build the SNC B9 MES & LocalLLM 10-Slide Formal Light Keynote Deck & System Map."""
import os
import sys

SKILL_SCRIPTS = r"e:\MES\MES\MES\.agents\skills\np-talk-slides\scripts"
sys.path.insert(0, SKILL_SCRIPTS)

from talkkit import Talk, box, floor, label3d, model, plane  # noqa: E402

t = Talk(
    title="ระบบโรงงาน B9 (MES / TOOLBOX OS) และ Local AI ในบริษัท",
    event="SNC Former (B9) · System Blueprint",
    date="17 ธ.ค. 2569",
    speaker="ทีมพัฒนาระบบ B9",
    affiliation="TOOLBOX OS & LocalLLM (PoC)",
    accent="#F5A524",
)

t.css(r"""
/* Custom compact classes (strict bp- prefix to avoid collisions with talk.css) */
/* Slide 1: Formal Light Executive Cover */
.bp-cov{display:flex;flex-direction:column;justify-content:space-between;height:660px;padding-top:18px}
.bp-cov-top{display:flex;align-items:center;gap:12px}
.bp-cov-badge{background:#111214;color:#F5A524;font-size:15px;font-weight:700;padding:6px 14px;border-radius:999px;letter-spacing:.02em}
.bp-cov-org{font-size:18px;font-weight:600;color:var(--muted)}
.bp-cov-hero{margin:12px 0 8px}
.bp-cov-hero h1{margin:0;font-size:66px;line-height:1.22;font-weight:700;color:var(--ink);letter-spacing:-.5px}
.bp-cov-hero h1 em{font-style:normal;color:color-mix(in srgb,var(--pc) 75%,#000)}
.bp-cov-sub{margin:18px 0 0;font-size:25px;line-height:1.45;color:var(--muted);max-width:1180px}
.bp-cov-pills{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:24px}
.bp-cov-p{background:var(--soft);border-radius:16px;padding:18px 20px;border-left:5px solid var(--pc)}
.bp-cov-p b{display:block;font-size:21px;color:var(--ink)}
.bp-cov-p span{display:block;font-size:15.5px;color:var(--muted);margin-top:4px;line-height:1.4}
.bp-cov-meta{display:flex;justify-content:space-between;align-items:center;padding-top:18px;border-top:1.5px solid var(--line);font-size:17px;color:var(--muted)}
.bp-cov-meta b{color:var(--ink)}

/* Slide 2: End-to-End 6-Stage Flow + 4 Parallel Loops */
.bp-flow{display:grid;grid-template-columns:repeat(6,1fr);gap:13px;margin-top:20px}
.bp-fc{background:var(--soft);border-radius:16px;padding:16px 13px;border-top:4px solid var(--pc);display:flex;flex-direction:column;gap:7px;min-width:0}
.bp-fc .bp-n{display:flex;align-items:center;gap:7px;font-size:14.5px;font-weight:700;color:var(--ink)}
.bp-fc .bp-n i{font-style:normal;width:25px;height:25px;border-radius:50%;background:#111214;color:#fff;display:grid;place-items:center;font-size:12.5px;flex-shrink:0}
.bp-fc .bp-n .ico{width:19px;height:19px;flex-shrink:0;color:color-mix(in srgb,var(--pc) 75%,#000)}
.bp-fc b{font-size:19px;line-height:1.3;color:var(--ink)}
.bp-fc span{font-size:14.5px;line-height:1.4;color:var(--muted)}
.bp-fc code{font:600 12.5px/1.35 ui-monospace,Consolas,monospace;background:#fff;border:1px solid var(--line);padding:4px 7px;border-radius:8px;color:#111214;margin-top:auto;word-break:break-word}
.bp-loops-hd{margin:20px 0 10px;font-size:16px;font-weight:700;color:var(--ink);display:flex;align-items:center;gap:10px}
.bp-loops-hd span{font-size:13.5px;font-weight:600;color:var(--muted)}
.bp-loops{display:grid;grid-template-columns:repeat(4,1fr);gap:13px}
.bp-lp{background:#F8F8FA;border:1.5px solid var(--line);border-radius:14px;padding:13px 15px}
.bp-lp.hi{background:#111214;color:#fff;border-color:#111214}
.bp-lp small{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:#E6E7EC;color:#111214;margin-bottom:5px}
.bp-lp.hi small{background:var(--pc);color:#111214}
.bp-lp b{display:block;font-size:16.5px;line-height:1.3}
.bp-lp span{display:block;font-size:13.5px;line-height:1.4;opacity:.82;margin-top:4px}

/* Slide 3: 3D Stage & Billboard fix */
.bp-3dwrap{display:grid;grid-template-columns:760px 1fr;gap:32px;align-items:center;margin-top:26px}
.bp-3dstage{position:relative;overflow:hidden;border-radius:18px}
.bp-3dstage .m3{overflow:hidden}
.bp-3dcards{display:flex;flex-direction:column;gap:16px}
.bp-3dc{background:var(--soft);border-radius:18px;padding:18px 22px;border-left:6px solid var(--c,var(--pc))}
.bp-3dc b{display:block;font-size:20.5px;line-height:1.3;color:var(--ink)}
.bp-3dc span{display:block;font-size:16px;line-height:1.45;color:var(--muted);margin-top:5px}
.m3 .bb[data-s]{opacity:0;visibility:hidden;transform:var(--p) rotateZ(calc(var(--rz) * -1)) rotateX(calc(var(--rx) * -1)) translate(-50%,-100%);transition:opacity .5s ease,visibility 0s}
.m3 .bb[data-s].in,.static .m3 .bb[data-s]{opacity:1;visibility:visible;transform:var(--p) rotateZ(calc(var(--rz) * -1)) rotateX(calc(var(--rx) * -1)) translate(-50%,-100%)}
.bp-tag3{font-size:17px;padding:7px 13px;border-radius:12px;margin-bottom:6px;line-height:1.25}
.bp-tag3 small{font-size:13.5px}

/* Slide 4: 2-Tier Executive Workflow */
.bp-wf-sec{margin-top:16px}
.bp-wf-lbl{font-size:16px;font-weight:700;color:var(--ink);margin-bottom:8px;display:flex;align-items:center;gap:9px}
.bp-wf-lbl i{font-style:normal;width:24px;height:24px;border-radius:50%;border:2px solid #D97706;color:#D97706;display:grid;place-items:center;font-size:13px;font-weight:800}
.bp-wf-top{display:grid;grid-template-columns:1fr 26px 1.1fr 26px 1fr 26px 1fr 26px .9fr;align-items:center;gap:4px}
.bp-wf-bot{display:grid;grid-template-columns:1fr 26px 1.05fr 26px 1.15fr 26px 1.2fr 26px .95fr;align-items:center;gap:4px}
.bp-box{background:var(--soft);border:1.5px solid var(--line);border-radius:14px;padding:13px 12px;text-align:center;min-width:0}
.bp-box-dark{background:#111214;color:#fff;border-color:#111214}
.bp-box-slate{background:#2C3E55;color:#fff;border-color:#2C3E55}
.bp-box-amber{background:var(--pc);color:#111214;border-color:var(--pc)}
.bp-box b{display:block;font-size:17.5px;line-height:1.3}
.bp-box span{display:block;font-size:13.5px;line-height:1.35;opacity:.88;margin-top:4px}
.bp-arr{text-align:center;font-size:21px;color:var(--muted);font-weight:700}
.bp-pills{display:flex;flex-direction:column;gap:7px}
.bp-pill{background:#D8EAE7;color:#111214;border-radius:10px;padding:8px 10px;font-size:14.5px;font-weight:700;text-align:center}
.bp-pill-warm{background:#FCE4C8}
.bp-wf-note{margin:10px 0 14px;background:#F4F4F6;border:1px solid var(--line);border-radius:10px;padding:7px 14px;font-size:14px;color:var(--muted);text-align:center;font-weight:600}
.bp-wf-banner{margin-top:16px;background:var(--pc);border-radius:14px;padding:14px 20px;display:flex;align-items:center;gap:14px;color:#111214}
.bp-wf-banner i{font-style:normal;width:30px;height:30px;border-radius:50%;border:2.5px solid #111214;display:grid;place-items:center;font-weight:800;font-size:15px;flex-shrink:0}
.bp-wf-banner b{display:block;font-size:17.5px}
.bp-wf-banner span{display:block;font-size:14.5px;font-weight:600;margin-top:2px}

/* Slide 5: Input -> LocalLLM -> Output */
.bp-io{display:grid;grid-template-columns:1.15fr 28px .9fr 28px 1.15fr;gap:8px;align-items:stretch;margin-top:22px}
.bp-col{background:var(--soft);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px;min-width:0}
.bp-col-center{background:#111214;color:#fff;justify-content:center;text-align:center}
.bp-col h3{margin:0 0 4px;font-size:19px;padding-bottom:8px;border-bottom:2px solid var(--pc)}
.bp-col-center h3{border-color:rgba(255,255,255,.2);color:var(--pc);font-size:23px;line-height:1.35}
.bp-it{background:#fff;border-radius:12px;padding:12px 14px}
.bp-it b{display:block;font-size:16.5px;color:var(--ink);line-height:1.3}
.bp-it span{display:block;font-size:14.5px;color:var(--muted);line-height:1.4;margin-top:4px}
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

/* Slide 8 & 9: Balanced full-height grids */
.bp-2x2{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:24px}
.bp-sc{background:var(--soft);border-radius:18px;padding:28px 28px;border-left:6px solid var(--pc)}
.bp-sc b{display:block;font-size:22px;color:var(--ink);margin-bottom:8px}
.bp-sc span{display:block;font-size:17.5px;line-height:1.55;color:var(--muted)}

.bp-rm{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:20px}
.bp-rmc{background:var(--soft);border-radius:20px;padding:22px 24px;display:flex;flex-direction:column;gap:14px;min-width:0}
.bp-rmc h3{margin:0;font-size:20px;padding-bottom:10px;border-bottom:2px solid var(--pc);white-space:nowrap}
.bp-rmi{background:#fff;border-radius:14px;padding:15px 18px}
.bp-rmi b{display:block;font-size:17.5px;color:var(--ink)}
.bp-rmi span{display:block;font-size:15px;color:var(--muted);line-height:1.45;margin-top:4px}
.bp-std-bar{margin-top:16px;background:#111214;color:#fff;border-radius:14px;padding:13px 22px;display:flex;justify-content:space-between;align-items:center;font-size:15.5px}
.bp-std-bar b{color:var(--pc)}

/* Slide 10: Full-System Connected SVG Map */
.bp-map{margin-top:12px}
.bp-map svg{display:block;width:100%;height:auto;font-family:inherit}

/* Print / PDF exact 1:1 preservation */
@media print{
  .s:last-of-type{break-after:auto!important;page-break-after:auto!important}
  .m3 .bb[data-s]{opacity:1!important;visibility:visible!important;transform:var(--p) rotateZ(calc(var(--rz) * -1)) rotateX(calc(var(--rx) * -1)) translate(-50%,-100%)!important}
  .bp-rag-lane[data-s]{opacity:1!important;transform:none!important}
}
""")

# 1. Formal Light-Theme Cover
t.slide(
    """
<div class="bp-cov">
  <div>
    <div class="bp-cov-top">
      <span class="bp-cov-badge">EXECUTIVE SYSTEM BLUEPRINT</span>
      <span class="bp-cov-org">บริษัท เอส เอ็น ซี ฟอร์เมอร์ จำกัด (มหาชน) · โรงงาน B9</span>
    </div>
    <div class="bp-cov-hero">
      <h1>ภาพรวมระบบโรงงาน B9<br><em>และ Local AI ในบริษัท</em></h1>
      <p class="bp-cov-sub">สรุปเส้นทางการทำงานตั้งแต่รับของเข้าถึงปิดงบ โครงสร้างเซิร์ฟเวอร์ ขอบเขต SAP<br>วิธีสอน AI ในปัจจุบัน ข้อจำกัดเครื่อง PoC และแผนพัฒนาในอนาคต</p>
    </div>
    <div class="bp-cov-pills">
      <div class="bp-cov-p"><b>1. เส้นทางงาน 10 ขั้น</b><span>รับ PO → สโตร์ → ผลิต → QC → ส่งออก → ปิดงบ</span></div>
      <div class="bp-cov-p"><b>2. สถาปัตยกรรม Server</b><span>แยกชัด Server กลาง (IT) · เครื่อง B9 · SAP Read-Only</span></div>
      <div class="bp-cov-p"><b>3. Local AI (PoC)</b><span>หลักการทำงาน Input/Output · สอนผ่าน RAG 168 ไฟล์</span></div>
      <div class="bp-cov-p"><b>4. แผนพัฒนาต่อ</b><span>งานที่กำลังพัฒนา และเป้าหมาย ISA-95 / IATF 16949</span></div>
    </div>
  </div>
  <div class="bp-cov-meta">
    <span>นำเสนอโดย: <b>ทีมพัฒนาระบบ B9 (TOOLBOX OS &amp; LocalLLM)</b></span>
    <span>อัปเดตข้อมูล: <b>17 ธันวาคม 2569</b></span>
  </div>
</div>""",
    cls="static",
    notes="หน้าปกทางการโทนสว่าง อธิบายหัวข้อและขอบเขต 4 เรื่องที่จะนำเสนอ",
)

# 2. End-to-End Flow (6 core stages + 4 parallel loops)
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
</div>
<div class="bp-loops-hd">ระบบคู่ขนานที่ทำงานต่อเนื่อง <span>(เชื่อมเข้าฐานข้อมูลกลางตลอด 24 ชม.)</span></div>
<div class="bp-loops">
  <div class="bp-lp hi"><small>LOCAL AI (เครื่อง PoC B9)</small><b>ถาม-ตอบและแจ้งเตือน</b><span>อ่านข้อมูลกลาง + คู่มือ RAG · AI Line Balancing กำลังพัฒนา</span></div>
  <div class="bp-lp"><small>MAINTENANCE (PE)</small><b>แจ้งซ่อมและคลังอะไหล่</b><span>#/pe/request → มือถือช่าง #/pe/tech → ส่ง Downtime เข้า #/oee</span></div>
  <div class="bp-lp"><small>ENERGY IOT (MQTT)</small><b>ค่าไฟ MDB และแก๊ส LPG</b><span>ส่งข้อมูลรายชั่วโมงเข้า #/utility คำนวณต้นทุนเข้า #/daily-pl</span></div>
  <div class="bp-lp"><small>GOVERNANCE &amp; HR</small><b>ส่งกะ พื้นที่ คู่มือ และรถรับส่ง</b><span>#/daily-log · #/area-access · วิดีโอ CCTV (B9) · #/documents · #/transport</span></div>
</div>""",
    src="โครงสร้างการทำงานจริงใน TOOLBOX OS (17 ธ.ค. 2569)",
    steps=True,
    notes="คลิก 1–6 เพื่อไล่สายงานหลัก พร้อมชี้ให้เห็น 4 วงจรคู่ขนานด้านล่าง",
)

# 3. Server Split + SAP Read-Only in Interactive CSS-3D Hub-and-Spoke Triangle Model
infra_3d = model(
    floor(820, 620)
    + plane(45, -72, 2, 235, 8, -1, cls="wire3", style="--c:#3B9EFF;")
    + plane(45, -70, 2, 355, 8, 134, cls="wire3", style="--c:#F5A524;")
    + box(-40, -150, 170, 160, 170, color="#1D4ED8", icon="database")
    + box(-280, 110, 155, 150, 115, color="#F5A524", icon="brain-circuit", cls="glow")
    + box(200, -150, 155, 150, 125, color="#2C3E55", icon="sheet")
    + label3d(45, -70, 200, '<div class="tag3 bp-tag3"><div><b>Server ส่วนกลาง</b><small>Web + SQL Server (IT ดูแล)</small></div></div>', step=1)
    + label3d(-202, 185, 145, '<div class="tag3 bp-tag3"><div><b>เครื่อง PoC ที่ B9</b><small>เชื่อม Server กลาง (LocalLLM + วิดีโอ)</small></div></div>', step=2)
    + label3d(278, -75, 160, '<div class="tag3 bp-tag3"><div><b>SAP ERP</b><small>ส่งข้อมูลเข้า Server กลางทางเดียว</small></div></div>', step=3),
    height=480,
    rx=58,
    rz=-22,
    sway=6,
    k=0.68,
    cy="52%",
)
t.slide(
    t.head("แยกหน้าที่ชัดระหว่าง <em>Server ส่วนกลาง เครื่อง B9 และ SAP</em>")
    + f"""
<div class="bp-3dwrap">
  <div class="bp-3dstage">
    {infra_3d}
    <div class="hint3">{{{{ic:rotate-3d}}}} ลากเพื่อหมุนดูความสัมพันธ์</div>
  </div>
  <div class="bp-3dcards">
    <div class="bp-3dc" style="--c:#3B9EFF" data-s="1"><b>1. Server ส่วนกลาง — ศูนย์กลาง (IT ส่วนกลางดูแล)</b><span>รันหน้าเว็บ TOOLBOX OS และฐานข้อมูลกลาง SQL Server</span></div>
    <div class="bp-3dc" style="--c:#F5A524" data-s="2"><b>2. เครื่อง PoC ที่ B9 — ต่อเฉพาะ Server ส่วนกลาง</b><span>ไม่ได้ต่อ SAP ตรง · ใช้รัน LocalLLM ชั่วคราวและเก็บไฟล์วิดีโอ</span></div>
    <div class="bp-3dc" style="--c:#475569" data-s="3"><b>3. SAP ERP — ส่งเข้า Server ส่วนกลางทางเดียว</b><span>ระบบอ่านสต็อกและต้นทุนบางส่วนมาอ้างอิง ไม่เขียนกลับ (ผู้ใช้อัปเดต SAP เอง)</span></div>
  </div>
</div>""",
    src="สถาปัตยกรรมระบบ B9 (17 ธ.ค. 2569)",
    concept="ภาพแนวคิด",
    steps=True,
    accent="#3B9EFF",
    notes="คลิก 1 Server ส่วนกลางเป็นศูนย์กลาง · คลิก 2 เครื่อง PoC B9 ต่อเข้า Server กลาง · คลิก 3 SAP ส่งเข้า Server กลางทางเดียว",
)

# 4. Executive Workflow (2-Tier matching the executive reference image)
t.slide(
    t.head("ดูตัวเลขบนจอและ <em>ถาม Local AI ได้ตลอดเวลา</em>")
    + """
<div class="bp-wf-sec" data-s="1">
  <div class="bp-wf-lbl"><i>1</i> ข้อมูลอัปเดตเข้า Server ส่วนกลางตลอดเวลา</div>
  <div class="bp-wf-top">
    <div class="bp-box"><b>หน้างาน / สโตร์ / มิเตอร์ไฟ</b><span>ส่งยอดผลิต สต็อก ซ่อม พลังงาน</span></div>
    <div class="bp-arr">→</div>
    <div class="bp-box bp-box-dark"><b>Server ส่วนกลาง (IT ดูแล)</b><span>เก็บยอดงานดี งานเสีย สต็อก ซ่อม</span></div>
    <div class="bp-arr">→</div>
    <div class="bp-box"><b>Dashboard</b><span>ยอดผลิต OEE สต็อก ต้นทุน P&amp;L</span></div>
    <div class="bp-arr">→</div>
    <div class="bp-box"><b>หัวหน้าไลน์ / ผู้บริหาร</b><span>ดูจากหน้าจอได้ทันที</span></div>
    <div class="bp-arr">←</div>
    <div class="bp-box bp-box-slate"><b>SAP ERP</b><span>อ่านได้อย่างเดียว</span></div>
  </div>
  <div class="bp-wf-note">← ดึงข้อมูลบางส่วนจาก SAP (สต็อก · ต้นทุนมาตรฐาน) เข้า Server ส่วนกลางอย่างเดียว · ไม่เขียนกลับลง SAP (ผู้ใช้อัปเดต SAP เอง)</div>
</div>

<div class="bp-wf-sec" data-s="2">
  <div class="bp-wf-lbl"><i>2</i> อยากรู้ตัวเลขหรือวิธีแก้ → ถาม Local AI จากหน้าจอหรือมือถือ</div>
  <div class="bp-wf-bot">
    <div class="bp-box"><b>หัวหน้าไลน์ / ผู้บริหาร</b><span>สงสัยตัวเลขหรือปัญหาหน้างาน</span></div>
    <div class="bp-arr">→</div>
    <div class="bp-box"><b>ถาม AI ผ่านคอม / มือถือ</b><span>“ยอดผลิตวันนี้เท่าไหร่ / แก้ยังไง”</span></div>
    <div class="bp-arr">→</div>
    <div class="bp-box bp-box-dark"><b>Local AI เครื่อง PoC B9</b><span>อ่านข้อมูล Server กลาง + คู่มือ</span></div>
    <div class="bp-arr">→</div>
    <div class="bp-pills">
      <div class="bp-pill">ถามยอด → ตอบทันทีพร้อมที่มา</div>
      <div class="bp-pill bp-pill-warm">ถามทำไม → ชี้สาเหตุ</div>
      <div class="bp-pill">ถามวิธีทำ → ค้นคู่มือ SOP/WI</div>
    </div>
    <div class="bp-arr">→</div>
    <div class="bp-box bp-box-amber"><b>สั่งแก้ได้ทันที</b><span>ไม่ต้องรอสรุปรายงาน</span></div>
  </div>
</div>

<div class="bp-wf-banner" data-s="3">
  <i>3</i>
  <div>
    <b>AI อ่านข้อมูลอย่างเดียว ไม่สั่งเครื่องจักร และไม่แก้ไขข้อมูลใน SAP</b>
    <span>ทุกคำตอบบอกที่มาได้ (เครื่องไหน วันไหน กะไหน) · ผลหลังแก้ไขส่งวนกลับเข้า Server ส่วนกลางไว้เทียบรอบถัดไป · ข้อมูลประมวลผลในบริษัท</span>
  </div>
</div>""",
    src="Workflow การใช้งานจริงหน้างานและผู้บริหาร",
    steps=True,
    notes="คลิก 1 ข้อมูลเข้า Server กลาง + SAP อ่านอย่างเดียว · คลิก 2 ถาม Local AI และแตก 3 คำตอบ · คลิก 3 สรุปข้อจำกัด AI",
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

# 6. Animated 3-Gate RAG Pipeline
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

# 8. Security & Governance (Balanced full height)
t.slide(
    t.head("ขอบเขตและความปลอดภัย <em>4 ข้อ</em> ที่ระบบบังคับใช้")
    + """
<div class="bp-2x2">
  <div class="bp-sc"><b>1. ข้อมูลไม่ออกนอกบริษัท</b><span>LocalLLM ประมวลผลในเครื่อง B9 และปิดการส่งข้อมูลออก Cloud ภายนอกถาวร</span></div>
  <div class="bp-sc"><b>2. อ่านอย่างเดียว ไม่สั่งเครื่องจักร และไม่แก้ SAP</b><span>AI แก้สต็อก ลบข้อมูล สั่งเครื่องจักร หรือเขียนลง SAP ไม่ได้ (ผู้ใช้อัปเดต SAP เอง)</span></div>
  <div class="bp-sc"><b>3. สแกนความลับและคนอนุมัติก่อนเข้าคลัง</b><span>ตรวจจับข้อมูลอ่อนไหว DLP อัตโนมัติ และต้องให้ Admin กดอนุมัติทุกเอกสาร</span></div>
  <div class="bp-sc"><b>4. แยกสิทธิ์และตรวจย้อนหลังได้ทุกคำถาม</b><span>ตรวจสอบสิทธิ์ตามตำแหน่งงานก่อนใช้งาน พร้อมบันทึก Audit Log ทุกครั้ง</span></div>
</div>
<div class="mech" style="margin-top:26px"><b>สรุป</b> AI เป็นเครื่องมือช่วยค้นและสรุปข้อมูลเท่านั้น การแก้ไขสต็อก SAP และการสั่งงานหน้าไลน์ยังเป็นสิทธิ์ของคน 100%</div>""",
    src="morningBriefAi.php (AI_ALLOW_CLOUD_API = false) · knowledgeCenterApi.php",
    accent="#7C6BFF",
    notes="ย้ำเรื่อง Read-Only และไม่เขียนกลับลง SAP",
)

# 9. In Development & Future Roadmap (Balanced full height + standard bar)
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
</div>
<div class="bp-std-bar">
  <span>กรอบมาตรฐานอ้างอิง: <b>ISA-95 · IATF 16949 · ISO 27001 · OWASP LLM</b></span>
  <span>สถานะปัจจุบัน: <b>30+ โมดูล SPA ใช้งานจริงบน Server ส่วนกลาง</b></span>
</div>""",
    src="worldClassRoadmapData.js · AI_COPILOT_NEXT_PHASE_ROADMAP.md",
    accent="#7C6BFF",
    notes="สรุปงานที่ค้างอยู่และแผนระยะถัดไปตามมาตรฐาน ISA-95 / IATF 16949 / ISO 27001",
)

# 10. Grand Full-System Connected Architecture Map (Closing Slide - Visual Blueprint)
t.slide(
    t.head("ภาพรวมโครงสร้างทั้งหมดของ <em>ระบบโรงงาน B9 (SNC Ecosystem)</em>")
    + """
<div class="bp-map">
<svg viewBox="0 0 1420 605" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="ma" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 z" fill="#475569"/>
    </marker>
    <marker id="mb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 z" fill="#1D4ED8"/>
    </marker>
    <marker id="mo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,1 L9,5 L0,9 z" fill="#D97706"/>
    </marker>
  </defs>

  <!-- COLUMN 1: HARDWARE & EXTERNAL (L1 & L2) -->
  <rect x="8" y="8" width="266" height="278" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5"/>
  <text x="22" y="30" font-size="13" font-weight="700" fill="#B45309">L1 · SHOPFLOOR &amp; IOT (โรงงาน B9)</text>

  <rect x="20" y="42" width="242" height="48" rx="10" fill="#FFFFFF" stroke="#F59E0B" stroke-width="1.5"/>
  <text x="141" y="64" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0F172A">MQTT Electric (MDB) &amp; LPG</text>
  <text x="141" y="81" text-anchor="middle" font-size="11.5" fill="#64748B">Node-RED / Python Telemetry</text>

  <rect x="20" y="100" width="242" height="48" rx="10" fill="#FFFFFF" stroke="#F59E0B" stroke-width="1.5"/>
  <text x="141" y="122" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0F172A">Barcode / QR / ZPL Printers</text>
  <text x="141" y="139" text-anchor="middle" font-size="11.5" fill="#64748B">RM Tags · Blind Count · KDS</text>

  <rect x="20" y="158" width="242" height="48" rx="10" fill="#FFFFFF" stroke="#F59E0B" stroke-width="1.5"/>
  <text x="141" y="180" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0F172A">ESP32 Forklift Wi-Fi Indoor</text>
  <text x="141" y="197" text-anchor="middle" font-size="11.5" fill="#64748B">40×30 Grid Tracking</text>

  <rect x="20" y="216" width="242" height="56" rx="10" fill="#FFFFFF" stroke="#F59E0B" stroke-width="1.5"/>
  <text x="141" y="239" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0F172A">AI Vision &amp; CCTV NVR</text>
  <text x="141" y="257" text-anchor="middle" font-size="11.5" fill="#64748B">ไฟล์วิดีโอจัดเก็บในเครื่อง B9</text>

  <rect x="8" y="302" width="266" height="292" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5"/>
  <text x="22" y="324" font-size="13" font-weight="700" fill="#5B21B6">L2 · EXTERNAL SYSTEMS</text>

  <rect x="20" y="340" width="242" height="72" rx="10" fill="#1E293B"/>
  <text x="141" y="366" text-anchor="middle" font-size="14.5" font-weight="700" fill="#FFFFFF">SAP ERP (Read-Only)</text>
  <text x="141" y="385" text-anchor="middle" font-size="11.5" fill="#CBD5E1">ZMM_GET_STOCK · ZCO_STD_COST</text>
  <text x="141" y="401" text-anchor="middle" font-size="11" fill="#FDE68A">อ่านอย่างเดียว · ไม่เขียนกลับ</text>

  <rect x="20" y="426" width="242" height="68" rx="10" fill="#FFFFFF" stroke="#8B5CF6" stroke-width="1.5"/>
  <text x="141" y="454" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0F172A">HR Time Attendance</text>
  <text x="141" y="474" text-anchor="middle" font-size="11.5" fill="#64748B">MANPOWER_EMPLOYEES · Logs</text>

  <rect x="20" y="508" width="242" height="68" rx="10" fill="#FFFFFF" stroke="#8B5CF6" stroke-width="1.5"/>
  <text x="141" y="536" text-anchor="middle" font-size="13.5" font-weight="700" fill="#0F172A">External Partner Portal</text>
  <text x="141" y="556" text-anchor="middle" font-size="11.5" fill="#64748B">#/partner-portal (Invoice / PL)</text>

  <!-- COLUMN 2: CENTRAL SERVER (IT) + LOCAL LLM (B9) -->
  <rect x="336" y="42" width="292" height="304" rx="16" fill="#0F172A" stroke="#1D4ED8" stroke-width="2.5"/>
  <text x="482" y="68" text-anchor="middle" font-size="14" font-weight="700" fill="#60A5FA">SERVER ส่วนกลาง (IT ส่วนกลางดูแล)</text>

  <rect x="354" y="84" width="256" height="122" rx="11" fill="#1E293B" stroke="#334155"/>
  <text x="482" y="110" text-anchor="middle" font-size="14.5" font-weight="700" fill="#34D399">SQL Server 2016 (IIOT_TOOLBOX)</text>
  <text x="482" y="132" text-anchor="middle" font-size="12" fill="#E2E8F0">50+ Core Tables · 15 Stored Procedures</text>
  <text x="482" y="152" text-anchor="middle" font-size="11.5" fill="#94A3B8">ITEMS · BOM · ONHAND · JOB_ORDERS</text>
  <text x="482" y="170" text-anchor="middle" font-size="11.5" fill="#94A3B8">QMS · PE · UTILITY · DAILY_PL · GRADES</text>
  <text x="482" y="190" text-anchor="middle" font-size="11.5" fill="#94A3B8">sap_staging_* · SYSTEM_LOGS</text>

  <rect x="354" y="220" width="256" height="108" rx="11" fill="#1E3A8A" stroke="#3B82F6"/>
  <text x="482" y="247" text-anchor="middle" font-size="14.5" font-weight="700" fill="#FFFFFF">TOOLBOX OS Web &amp; API Gateway</text>
  <text x="482" y="268" text-anchor="middle" font-size="12" fill="#DBEAFE">React 19 SPA + PHP 8 PDO APIs</text>
  <text x="482" y="288" text-anchor="middle" font-size="11.5" fill="#BFDBFE">SSO · CSRF · RBAC/PBAC Matrix</text>
  <text x="482" y="307" text-anchor="middle" font-size="11.5" fill="#BFDBFE">Cross-Tab BroadcastChannel</text>

  <rect x="336" y="406" width="292" height="156" rx="16" fill="#FFFBEB" stroke="#F59E0B" stroke-width="2.5"/>
  <text x="482" y="434" text-anchor="middle" font-size="14" font-weight="700" fill="#B45309">เครื่อง PoC ที่โรงงาน B9</text>
  <text x="482" y="458" text-anchor="middle" font-size="15.5" font-weight="700" fill="#0F172A">LocalLLM (Ollama 4B · 8 GB VRAM)</text>
  <text x="482" y="481" text-anchor="middle" font-size="12" fill="#475569">qwen3.5:4b + bge-m3:567m (On-Premise)</text>
  <text x="482" y="502" text-anchor="middle" font-size="12" fill="#475569">RAG 168 ไฟล์ (2,252 Chunks) · 12 Read-Only Tools</text>
  <text x="482" y="523" text-anchor="middle" font-size="11.5" font-weight="700" fill="#B45309">Read-Only · ปิด Cloud · ไม่เชื่อม SAP ตรง</text>
  <text x="482" y="544" text-anchor="middle" font-size="11.5" fill="#64748B">รออัปเกรดขึ้น Server IT (98 GB VRAM)</text>

  <!-- CONNECTIONS L1/L2 -> CENTRAL SERVER & B9 PoC -->
  <path d="M262,66 H300 V145 H334" fill="none" stroke="#475569" stroke-width="2" marker-end="url(#ma)"/>
  <path d="M262,124 H300 V145" fill="none" stroke="#475569" stroke-width="2"/>
  <path d="M262,182 H300 V145" fill="none" stroke="#475569" stroke-width="2"/>
  <path d="M262,244 H308 V484 H334" fill="none" stroke="#D97706" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#mo)"/>
  <path d="M262,376 H316 V185 H334" fill="none" stroke="#1D4ED8" stroke-width="2.5" marker-end="url(#mb)"/>
  <path d="M262,460 H316 V185" fill="none" stroke="#1D4ED8" stroke-width="2"/>
  <path d="M262,542 H324 V274 H334" fill="none" stroke="#475569" stroke-width="2" marker-end="url(#ma)"/>
  <!-- Hub-and-Spoke link: Central Server <-> B9 PoC ONLY -->
  <path d="M482,348 V404" fill="none" stroke="#D97706" stroke-width="3" marker-end="url(#mo)"/>

  <!-- CENTRAL DISTRIBUTION BUS TO 5 MODULE CLUSTERS -->
  <path d="M628,220 H668" fill="none" stroke="#1D4ED8" stroke-width="3"/>
  <path d="M668,62 V538" fill="none" stroke="#1D4ED8" stroke-width="3"/>
  <path d="M628,484 H684 V280 H696" fill="none" stroke="#D97706" stroke-width="2.2" stroke-dasharray="5 4"/>

  <!-- CLUSTER 1: INBOUND & STORE -->
  <path d="M668,62 H698" fill="none" stroke="#1D4ED8" stroke-width="2.5" marker-end="url(#mb)"/>
  <rect x="702" y="10" width="676" height="104" rx="14" fill="#FFFBEB" stroke="#F59E0B" stroke-width="1.8"/>
  <text x="720" y="34" font-size="13.5" font-weight="700" fill="#B45309">1. INBOUND, WAREHOUSE &amp; LOGISTICS (รับเข้า · คลัง · ขนส่ง)</text>
  <g font-size="12" font-weight="600" fill="#0F172A">
    <rect x="720" y="48" width="88" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="764" y="77" text-anchor="middle">Sales PO</text>
    <rect x="816" y="48" width="102" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="867" y="77" text-anchor="middle">Inbound Hub*</text>
    <rect x="926" y="48" width="108" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="980" y="77" text-anchor="middle">Store 8 Tabs</text>
    <rect x="1042" y="48" width="96" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="1090" y="77" text-anchor="middle">Requisition</text>
    <rect x="1146" y="48" width="82" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="1187" y="77" text-anchor="middle">Forklift</text>
    <rect x="1236" y="48" width="68" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="1270" y="77" text-anchor="middle">FleetLog</text>
    <rect x="1312" y="48" width="54" height="48" rx="8" fill="#FFF" stroke="#FCD34D"/><text x="1339" y="77" text-anchor="middle">Bus</text>
  </g>

  <!-- CLUSTER 2: PLANNING & PRODUCTION -->
  <path d="M668,181 H698" fill="none" stroke="#1D4ED8" stroke-width="2.5" marker-end="url(#mb)"/>
  <rect x="702" y="129" width="676" height="104" rx="14" fill="#EFF6FF" stroke="#3B82F6" stroke-width="1.8"/>
  <text x="720" y="153" font-size="13.5" font-weight="700" fill="#1D4ED8">2. PLANNING &amp; PRODUCTION EXECUTION (วางแผน · กำลังพล · ผลิต)</text>
  <g font-size="12" font-weight="600" fill="#0F172A">
    <rect x="720" y="167" width="106" height="48" rx="8" fill="#FFF" stroke="#93C5FD"/><text x="773" y="196" text-anchor="middle">Daily Planning</text>
    <rect x="836" y="167" width="118" height="48" rx="8" fill="#FFF" stroke="#93C5FD"/><text x="895" y="196" text-anchor="middle">Manpower (+AI*)</text>
    <rect x="964" y="167" width="124" height="48" rx="8" fill="#FFF" stroke="#93C5FD"/><text x="1026" y="196" text-anchor="middle">Production KDS</text>
    <rect x="1098" y="167" width="104" height="48" rx="8" fill="#FFF" stroke="#93C5FD"/><text x="1150" y="196" text-anchor="middle">Scan Barcode</text>
    <rect x="1212" y="167" width="94" height="48" rx="8" fill="#FFF" stroke="#93C5FD"/><text x="1259" y="196" text-anchor="middle">PaintChem</text>
    <rect x="1316" y="167" width="50" height="48" rx="8" fill="#FFF" stroke="#93C5FD"/><text x="1341" y="196" text-anchor="middle">OEE</text>
  </g>

  <!-- CLUSTER 3: QUALITY & PE -->
  <path d="M668,300 H698" fill="none" stroke="#1D4ED8" stroke-width="2.5" marker-end="url(#mb)"/>
  <rect x="702" y="248" width="676" height="104" rx="14" fill="#FFF1F2" stroke="#F43F5E" stroke-width="1.8"/>
  <text x="720" y="272" font-size="13.5" font-weight="700" fill="#BE123C">3. QUALITY, VISION &amp; MAINTENANCE (คุณภาพ · ซ่อมบำรุง · ความปลอดภัย)</text>
  <g font-size="12" font-weight="600" fill="#0F172A">
    <rect x="720" y="286" width="94" height="48" rx="8" fill="#FFF" stroke="#FDA4AF"/><text x="767" y="315" text-anchor="middle">IQS 100%</text>
    <rect x="824" y="286" width="114" height="48" rx="8" fill="#FFF" stroke="#FDA4AF"/><text x="881" y="315" text-anchor="middle">iQMS NCR/CAR</text>
    <rect x="948" y="286" width="116" height="48" rx="8" fill="#FFF" stroke="#FDA4AF"/><text x="1006" y="315" text-anchor="middle">Accessories AI</text>
    <rect x="1074" y="286" width="122" height="48" rx="8" fill="#FFF" stroke="#FDA4AF"/><text x="1135" y="315" text-anchor="middle">PE Maintenance</text>
    <rect x="1206" y="286" width="88" height="48" rx="8" fill="#FFF" stroke="#FDA4AF"/><text x="1250" y="315" text-anchor="middle">Area Access</text>
    <rect x="1304" y="286" width="62" height="48" rx="8" fill="#FFF" stroke="#FDA4AF"/><text x="1335" y="315" text-anchor="middle">CCTV</text>
  </g>

  <!-- CLUSTER 4: SHIPPING, FINANCE & EXEC -->
  <path d="M668,419 H698" fill="none" stroke="#1D4ED8" stroke-width="2.5" marker-end="url(#mb)"/>
  <rect x="702" y="367" width="676" height="104" rx="14" fill="#ECFDF5" stroke="#10B981" stroke-width="1.8"/>
  <text x="720" y="391" font-size="13.5" font-weight="700" fill="#047857">4. SHIPPING, FINANCE &amp; EXECUTIVE (ส่งออก · บัญชี · พลังงาน · ผู้บริหาร)</text>
  <g font-size="12" font-weight="600" fill="#0F172A">
    <rect x="720" y="405" width="124" height="48" rx="8" fill="#FFF" stroke="#6EE7B7"/><text x="782" y="434" text-anchor="middle">Loading C-TPAT</text>
    <rect x="854" y="405" width="116" height="48" rx="8" fill="#FFF" stroke="#6EE7B7"/><text x="912" y="434" text-anchor="middle">Auto Invoice</text>
    <rect x="980" y="405" width="114" height="48" rx="8" fill="#FFF" stroke="#6EE7B7"/><text x="1037" y="434" text-anchor="middle">Daily P&amp;L</text>
    <rect x="1104" y="405" width="140" height="48" rx="8" fill="#FFF" stroke="#6EE7B7"/><text x="1174" y="434" text-anchor="middle">Management APS</text>
    <rect x="1254" y="405" width="112" height="48" rx="8" fill="#FFF" stroke="#6EE7B7"/><text x="1310" y="434" text-anchor="middle">Utility TOU</text>
  </g>

  <!-- CLUSTER 5: AI, KNOWLEDGE, PEOPLE & ADMIN -->
  <path d="M668,538 H698" fill="none" stroke="#1D4ED8" stroke-width="2.5" marker-end="url(#mb)"/>
  <rect x="702" y="486" width="676" height="108" rx="14" fill="#EEF2FF" stroke="#6366F1" stroke-width="1.8"/>
  <text x="720" y="510" font-size="13.5" font-weight="700" fill="#4338CA">5. AI KNOWLEDGE, PEOPLE 4D &amp; GOVERNANCE (AI · บุคลากร · ผู้ดูแลระบบ)</text>
  <g font-size="11.5" font-weight="600" fill="#0F172A">
    <rect x="720" y="524" width="76" height="50" rx="8" fill="#111214"/><text x="758" y="553" text-anchor="middle" fill="#FDE68A">Global AI</text>
    <rect x="802" y="524" width="88" height="50" rx="8" fill="#111214"/><text x="846" y="553" text-anchor="middle" fill="#FDE68A">AI RAG</text>
    <rect x="896" y="524" width="76" height="50" rx="8" fill="#FFF" stroke="#A5B4FC"/><text x="934" y="553" text-anchor="middle">4D Grade</text>
    <rect x="978" y="524" width="66" height="50" rx="8" fill="#FFF" stroke="#A5B4FC"/><text x="1011" y="553" text-anchor="middle">Audit 5S</text>
    <rect x="1050" y="524" width="74" height="50" rx="8" fill="#FFF" stroke="#A5B4FC"/><text x="1087" y="553" text-anchor="middle">Daily Log</text>
    <rect x="1130" y="524" width="72" height="50" rx="8" fill="#FFF" stroke="#A5B4FC"/><text x="1166" y="553" text-anchor="middle">Learning</text>
    <rect x="1208" y="524" width="66" height="50" rx="8" fill="#FFF" stroke="#A5B4FC"/><text x="1241" y="553" text-anchor="middle">Planner</text>
    <rect x="1280" y="524" width="86" height="50" rx="8" fill="#FFF" stroke="#A5B4FC"/><text x="1323" y="553" text-anchor="middle">Admin/Doc</text>
  </g>

  <!-- RIGHT VALUE-CHAIN FLOW SPINE CONNECTING CLUSTERS 1 -> 2 -> 3 -> 4 -> 5 -->
  <path d="M1378,62 H1400 V538 H1382" fill="none" stroke="#0F172A" stroke-width="2" stroke-dasharray="4 3"/>
  <path d="M1378,181 H1400" fill="none" stroke="#0F172A" stroke-width="2"/>
  <path d="M1378,300 H1400" fill="none" stroke="#0F172A" stroke-width="2"/>
  <path d="M1378,419 H1400" fill="none" stroke="#0F172A" stroke-width="2"/>
</svg>
</div>""",
    src="SNC B9 Full-System Connected Architecture · *โมดูลที่อยู่ระหว่างการพัฒนา",
    cls="static",
    notes="หน้าปิดแสดงแผนผังโครงสร้างระบบทั้งหมดของ SNC B9 ที่เชื่อมโยงถึงกันทั้ง 5 ชั้นและ 30+ โมดูล",
)

if __name__ == "__main__":
    out_path = sys.argv[1] if len(sys.argv) > 1 else r"e:\MES\MES\MES\docs\blueprint\SNC_B9_MES_LocalLLM_Keynote_3D_2026.html"
    t.build(out_path)
