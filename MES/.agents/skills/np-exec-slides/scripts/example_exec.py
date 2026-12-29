"""Reference 10-slide executive board deck built with talkkit (theme="executive").

    python example_exec.py out.html

All figures below are illustrative placeholders tagged with [สมมติฐาน] or concept="ข้อมูลตัวอย่าง".
Replace every figure with audited numbers locked in work/facts.md before a real board meeting.
"""
import os
import sys

# When copied to work/talk.py, set SKILL_SCRIPTS to the skill's scripts/ folder (absolute path).
SKILL_SCRIPTS = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SKILL_SCRIPTS)
from talkkit import Talk, svg_arch_layers  # noqa: E402

t = Talk(
    title="ข้อเสนอโครงการปรับปรุงระบบติดตามการผลิตและคุณภาพ",
    event="การประชุมคณะกรรมการบริหาร",
    date="28 ธ.ค. 2569",
    speaker="ทีมบริหารโครงการ (PMO)",
    affiliation="ฝ่ายวิศวกรรมการผลิตและระบบสารสนเทศ",
    theme="executive",
    accent="#1E3A8A",
)

# 1. Cover
t.cover(
    kicker="Executive Proposal · PRJ-2027-01",
    title="โครงการขยายระบบติดตามการผลิต<br><em>และควบคุมคุณภาพสายการผลิตหลัก</em>",
    sub="ข้อเสนอขออนุมัติงบลงทุนระยะที่ 1 เพื่อลดของเสียและปิดช่องว่างข้อมูลหน้างาน",
    meta="กลุ่มเป้าหมาย: คณะกรรมการบริหาร · เวลา: 15 นาที + Q&A 15 นาที · เอกสารภายใน",
    notes="เปิดประชุมด้วยการระบุวัตถุประสงค์: ขออนุมัติงบประมาณ 2.40 ล้านบาท ระยะคืนทุนคาดการณ์ 14.4 เดือน [สมมติฐาน]",
    dark=False,
)

# 2. Executive Summary (BLUF)
t.slide(
    t.head("อนุมัติงบ <em>2.40 ล้านบาท</em> คาดลดต้นทุนของเสียได้ปีละ 2.00 ล้านบาท (คืนทุน 14.4 เดือน)")
    + """
<div class="ex-grid3">
  <div class="ex-card muted-top">
    <div class="ex-card-head">{{ic:triangle-alert}}<small>Situation · ปัญหาปัจจุบัน</small></div>
    <h3>ข้อมูลการผลิตล่าช้า 1 กะ และตามสาเหตุของเสียได้ไม่ครบ</h3>
    <ul>
      <li>บันทึกยอดผลิตด้วยกระดาษเฉลี่ย 18 ใบ/กะ</li>
      <li>พบอัตราของเสียสะสม 3.8% สูงกว่าเป้า 2.5%</li>
      <li>หัวหน้างานใช้เวลาสรุปรายงานประจำวัน 90 นาที/วัน</li>
    </ul>
  </div>
  <div class="ex-card">
    <div class="ex-card-head">{{ic:workflow}}<small>Proposal · ข้อเสนอ</small></div>
    <h3>ติดตั้งจุดสแกนและแดชบอร์ดติดตามผลแบบเรียลไทม์ 3 ไลน์</h3>
    <ul>
      <li>ครอบคลุมจุดรับเข้า–ประกอบ–ตรวจคุณภาพปลายไลน์</li>
      <li>เชื่อมต่อข้อมูลกับระบบ ERP ที่มีอยู่ผ่านตารางพักข้อมูล</li>
      <li>ดำเนินโครงการ 4 เดือน (เม.ย.–ก.ค. 2570)</li>
    </ul>
  </div>
  <div class="ex-card ok-top">
    <div class="ex-card-head">{{ic:chart-column}}<small>Financial Impact · ผลตอบแทน</small></div>
    <h3>ลดต้นทุนรวมคาดการณ์ 2.00 ล้านบาท/ปี <span class="ex-tag-est">สมมติฐาน</span></h3>
    <ul>
      <li>เงินลงทุนเริ่มต้น (CAPEX): <strong>2.40 ล้านบาท</strong></li>
      <li>ค่าดูแลระบบต่อปี (OPEX): <strong>0.24 ล้านบาท/ปี</strong></li>
      <li>คืนทุนสุทธิประมาณ <strong>14.4 เดือน</strong> (Base Case)</li>
    </ul>
  </div>
</div>
<div class="ex-banner">
  {{ic:clipboard-check}}
  <div class="ex-banner-body">
    <small>Decision Required · มติที่ขออนุมัติ</small>
    <b>อนุมัติกรอบงบประมาณระยะที่ 1 จำนวน 2.40 ล้านบาท และแต่งตั้งคณะทำงานข้ามสายงาน</b>
  </div>
  <div class="ex-banner-meta">กำหนดเริ่มโครงการ<strong>1 เม.ย. 2570</strong></div>
</div>""",
    src="ตัวอย่างรายงาน PMO และประมาณการฝ่ายบัญชี (ธ.ค. 2569)",
    concept="ข้อมูลตัวอย่าง",
    notes="BLUF: สรุปทั้งปัญหา ข้อเสนอ ผลตอบแทน และมติที่ขออนุมัติจบในหน้าเดียว ประโยคส่งต่อ: ขอแสดงข้อมูลฐานปัญหาในหน้าถัดไป",
)

# 3. Problem Statement & Baseline Data
t.slide(
    t.head("อัตราของเสีย <em>3.8%</em> และเวลาสรุปข้อมูลที่ล่าช้าสร้างต้นทุนสูญเสียปีละ 4.50 ล้านบาท")
    + """
<div class="ex-kpi-strip">
  <div class="ex-kpi primary">
    <small>อัตราของเสียสะสม (Q1–Q4/2569)</small>
    <div class="val">3.8<span>%</span></div>
    <div class="delta">สูงกว่าเป้าหมาย 2.5% (+1.3 จุด)</div>
  </div>
  <div class="ex-kpi">
    <small>ต้นทุนของเสียและการทำซ้ำ</small>
    <div class="val">4.50<span>MB/ปี</span></div>
    <div class="delta bad">ข้อมูลฐานตัวอย่าง [สมมติฐาน]</div>
  </div>
  <div class="ex-kpi">
    <small>ความล่าช้าของรายงานหน้างาน</small>
    <div class="val">8<span>ชม.</span></div>
    <div class="delta">ทราบปัญหาหลังจบกะแล้ว</div>
  </div>
  <div class="ex-kpi">
    <small>เวลาคีย์และรวมรายงานรายวัน</small>
    <div class="val">90<span>นาที/วัน</span></div>
    <div class="delta">เฉลี่ย 3 สายการผลิตหลัก</div>
  </div>
</div>
<table class="ex-table">
  <thead>
    <tr>
      <th>หมวดปัญหาหลัก</th>
      <th>สาเหตุที่ตรวจพบ</th>
      <th class="num">สัดส่วนความสูญเสีย</th>
      <th class="num">มูลค่า/ปี (MB)</th>
      <th>ความถี่ในการเกิด</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>ประกอบชิ้นส่วนผิดรุ่น</strong></td>
      <td>ไม่มีระบบตรวจสอบบาร์โค้ดเทียบใบสั่งผลิตก่อนเริ่มงาน</td>
      <td class="num">42%</td>
      <td class="num">1.89</td>
      <td>ทุกสัปดาห์</td>
    </tr>
    <tr>
      <td><strong>เครื่องจักรหยุดโดยไม่ทราบล่วงหน้า</strong></td>
      <td>บันทึกสาเหตุ Downtime ไม่ครบ จึงวิเคราะห์จุดคอขวดไม่ได้</td>
      <td class="num">31%</td>
      <td class="num">1.40</td>
      <td>เฉลี่ย 4 ครั้ง/กะ</td>
    </tr>
    <tr>
      <td><strong>งานรอตรวจคุณภาพสะสม</strong></td>
      <td>ไม่เห็นคิวตรวจแบบเรียลไทม์ ทำให้พบงานเสียเป็นล็อตใหญ่</td>
      <td class="num">27%</td>
      <td class="num">1.21</td>
      <td>ช่วงเร่งส่งมอบ</td>
    </tr>
    <tr class="total">
      <td colspan="2">รวมต้นทุนสูญเสียฐานปัจจุบัน (Baseline) <span class="ex-tag-est">สมมติฐาน</span></td>
      <td class="num">100%</td>
      <td class="num">4.50</td>
      <td>ตรวจสอบซ้ำก่อนยื่นจริง</td>
    </tr>
  </tbody>
</table>""",
    src="ตัวอย่างข้อมูลสรุปสายการผลิต Q1–Q4/2569",
    concept="ข้อมูลตัวอย่าง",
    notes="แยกให้ชัดว่าตัวเลข 4.50 ล้านบาทเป็นตัวเลขตัวอย่างเพื่อแสดงโครงสร้างตาราง ก่อนนำเสนอจริงต้องผูกกับ work/facts.md",
)

# 4. Proposed Solution & Scope
t.slide(
    t.head("ระยะที่ 1 มุ่งแก้จุดคอขวด <em>3 สายการผลิตหลัก</em> และแยกงานขยายผลไประยะถัดไป")
    + """
<div class="ex-matrix">
  <div class="ex-mbox">
    <div class="ex-mbox-head">{{ic:circle-check}}อยู่ในขอบเขตระยะที่ 1 (In-Scope)</div>
    <div class="ex-mbox-body">
      <div class="ex-mitem">{{ic:check}}<div><b>จุดบันทึกยอดและสแกนบาร์โค้ด 12 จุด</b><span>รองรับกะทำงานปกติและงานล่วงเวลา พร้อมตรวจสอบรุ่นสินค้าอัตโนมัติ</span></div></div>
      <div class="ex-mitem">{{ic:check}}<div><b>แดชบอร์ดติดตาม OEE และของเสียเรียลไทม์</b><span>แจ้งเตือนหัวหน้างานเมื่อของเสียเกินเกณฑ์ 2.5% หรือเครื่องหยุดเกิน 10 นาที</span></div></div>
      <div class="ex-mitem">{{ic:check}}<div><b>เชื่อมต่อ ERP แบบอ่านและส่งผ่าน Staging Table</b><span>ลดความเสี่ยงต่อระบบบัญชีหลักและตรวจสอบย้อนหลังได้ทุกคำสั่ง</span></div></div>
      <div class="ex-mitem">{{ic:check}}<div><b>อบรมพนักงานและหัวหน้างาน 45 คน</b><span>จัดทำคู่มือหน้างาน (SOP) และทดสอบคู่ขนาน 2 สัปดาห์ก่อนใช้งานจริง</span></div></div>
    </div>
  </div>
  <div class="ex-mbox">
    <div class="ex-mbox-head muted">{{ic:circle-x}}ยังไม่รวมในระยะที่ 1 (Out-of-Scope)</div>
    <div class="ex-mbox-body">
      <div class="ex-mitem out">{{ic:x}}<div><b>การเชื่อมต่อ PLC เครื่องจักรเก่าทุกรุ่น</b><span>จัดไว้ในระยะที่ 2 หลังประเมินต้นทุนเซนเซอร์รายเครื่องแล้ว</span></div></div>
      <div class="ex-mitem out">{{ic:x}}<div><b>การปรับแก้โครงสร้าง ERP หลักโดยตรง</b><span>ใช้เพียง API/Staging เพื่อไม่ให้กระทบการปิดงบรายเดือน</span></div></div>
      <div class="ex-mitem out">{{ic:x}}<div><b>คลังวัตถุดิบและระบบขนส่งภายนอก</b><span>แยกเป็นโครงการติดตามพัสดุในไตรมาส 4/2570</span></div></div>
      <div class="ex-mitem out">{{ic:x}}<div><b>สายการผลิตรองอีก 2 ไลน์</b><span>พิจารณาขยายผลเมื่อระยะที่ 1 บรรลุ KPI ต่อเนื่อง 3 เดือน</span></div></div>
    </div>
  </div>
</div>
<div class="ex-panel" style="margin-top:20px;flex-direction:row;align-items:center;justify-content:space-between;padding:16px 24px">
  <div><strong style="color:var(--pc);font-size:18px">เกณฑ์ความสำเร็จ (Exit Criteria):</strong> <span style="font-size:18px;color:var(--ink)">บันทึกยอดถูกต้อง ≥ 99.0% · ลดอัตราของเสียเหลือ ≤ 2.8% ภายใน 90 วันหลัง Go-Live</span></div>
  <div style="font-size:16px;color:var(--muted);white-space:nowrap">เจ้าของขอบเขต: ฝ่ายผลิต + IT</div>
</div>""",
    src="เอกสารขอบเขตโครงการ PRJ-2027-01 (ร่าง)",
    concept="ข้อมูลตัวอย่าง",
    notes="การระบุ Out-of-Scope ชัดเจนช่วยป้องกัน scope creep และตอบคำถามบอร์ดเรื่องความเสี่ยงต่อระบบ ERP ได้ทันที",
)

# 5. Architecture (Static SVG)
arch_svg = svg_arch_layers(
    [
        {
            "label": "1. Presentation",
            "sub": "หน้าจอผู้ใช้งาน",
            "items": ["แดชบอร์ดผู้บริหาร (Desktop)", "หน้าจอหัวหน้างาน (Tablet)", "จุดสแกนหน้าไลน์ (Touchscreen)"],
            "primary": True,
            "fill": "#EFF6FF",
        },
        {
            "label": "2. Application & API",
            "sub": "บริการและตรรกะระบบ",
            "items": ["ตรวจสอบสิทธิ์ (RBAC)", "บันทึกยอดผลิต & Downtime", "ตรวจคุณภาพ & แจ้งเตือน", "บันทึกประวัติแก้ไข (Audit Log)"],
            "primary": False,
            "fill": "#F8FAFC",
        },
        {
            "label": "3. Data & Staging",
            "sub": "ฐานข้อมูลภายใน (On-Premise)",
            "items": ["ฐานข้อมูลหลัก (SQL Server)", "ตารางพักข้อมูล (ERP Staging)", "สำรองข้อมูลรายวัน"],
            "primary": False,
            "fill": "#F8FAFC",
        },
        {
            "label": "4. Enterprise Systems",
            "sub": "ระบบองค์กรที่มีอยู่เดิม",
            "items": ["ERP / SAP (Master & PO)", "ระบบแจ้งซ่อมบำรุง", "รายงานบัญชีและการเงิน"],
            "primary": False,
            "fill": "#F1F5F9",
        },
    ],
    width=1420,
    height=460,
    accent="#1E3A8A",
)
t.slide(
    t.head("สถาปัตยกรรมแยกชั้นผ่าน <em>Staging Table</em> ทำงานในเครือข่ายภายในโดยไม่กระทบ ERP หลัก")
    + f"""
<div class="ex-diag-wrap">{arch_svg}</div>
<div class="ex-rm-kpis" style="margin-top:18px">
  <div class="ex-rm-kpi"><small>ความปลอดภัยข้อมูล</small><b>On-Premise 100% ไม่ออกอินเทอร์เน็ต</b></div>
  <div class="ex-rm-kpi"><small>การเชื่อมต่อ ERP</small><b>แยกตารางพักข้อมูล + ตรวจสอบซ้ำอัตโนมัติ</b></div>
  <div class="ex-rm-kpi"><small>ความพร้อมใช้งาน</small><b>สำรองฐานข้อมูลรายวัน + สิทธิ์ตามตำแหน่ง</b></div>
</div>""",
    src="แบบสถาปัตยกรรมเบื้องต้น ฝ่ายระบบสารสนเทศ (ธ.ค. 2569)",
    concept="ภาพแนวคิด",
    notes="แผนภาพเป็น SVG แบบ Static ไม่มี click step เพื่อให้พิมพ์ลง PDF Board Pack ได้ครบทุกองค์ประกอบในหน้าเดียว",
)

# 6. Financial Analysis & ROI
t.slide(
    t.head("กรณีฐานให้ผลตอบแทนสุทธิ <em>2.00 ล้านบาท/ปี</em> และคืนทุนภายใน 14.4 เดือน")
    + """
<div class="ex-split">
  <div>
    <table class="ex-table compact" style="margin-top:0">
      <thead>
        <tr>
          <th>รายการลงทุนและค่าใช้จ่าย</th>
          <th class="ctr">ประเภท</th>
          <th class="num">มูลค่า (MB)</th>
          <th>หมายเหตุ</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>อุปกรณ์หน้าไลน์และเครื่องสแกน (12 จุด)</td><td class="ctr">CAPEX</td><td class="num">0.95</td><td>รวมติดตั้งสายสัญญาณ</td></tr>
        <tr><td>พัฒนาและเชื่อมต่อระบบ (API / Staging)</td><td class="ctr">CAPEX</td><td class="num">1.10</td><td>พัฒนาภายใน + ที่ปรึกษา</td></tr>
        <tr><td>อบรม จัดทำ SOP และเงินสำรอง 10%</td><td class="ctr">CAPEX</td><td class="num">0.35</td><td>เบิกตามใช้จริง</td></tr>
        <tr class="total"><td colspan="2">รวมเงินลงทุนเริ่มต้น (Total CAPEX)</td><td class="num">2.40</td><td><span class="ex-tag-est">สมมติฐาน</span></td></tr>
        <tr><td>ค่าบำรุงรักษาและอะไหล่รายปี</td><td class="ctr">OPEX</td><td class="num">0.24</td><td>10% ของ CAPEX/ปี</td></tr>
        <tr><td>มูลค่าลดของเสียและลดเวลาซ้ำซ้อน/ปี</td><td class="ctr">Saving</td><td class="num">2.24</td><td>ลดของเสียจาก 3.8% → 2.8%</td></tr>
        <tr class="total"><td colspan="2">ผลประโยชน์สุทธิต่อปี (Net Benefit/Year)</td><td class="num">2.00</td><td>Saving − OPEX</td></tr>
      </tbody>
    </table>
  </div>
  <div>
    <table class="ex-table compact" style="margin-top:0">
      <thead>
        <tr>
          <th>การวิเคราะห์ความไว (Sensitivity)</th>
          <th class="num">Worst</th>
          <th class="num">Base</th>
          <th class="num">Best</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>สัดส่วนลดของเสียที่ทำได้</td><td class="num">60%</td><td class="num">100%</td><td class="num">125%</td></tr>
        <tr><td>ผลประโยชน์รวม/ปี (MB)</td><td class="num">1.34</td><td class="num">2.24</td><td class="num">2.80</td></tr>
        <tr><td>หัก OPEX รายปี (MB)</td><td class="num">0.24</td><td class="num">0.24</td><td class="num">0.24</td></tr>
        <tr class="total"><td>ผลประโยชน์สุทธิ/ปี (MB)</td><td class="num">1.10</td><td class="num">2.00</td><td class="num">2.56</td></tr>
        <tr class="total"><td>ระยะคืนทุน (เดือน)</td><td class="num">26.2</td><td class="num">14.4</td><td class="num">11.3</td></tr>
      </tbody>
    </table>
    <div class="ex-panel" style="margin-top:16px;padding:14px 18px">
      <h4>หมายเหตุการตรวจสอบตัวเลข</h4>
      <p style="margin:0;font-size:16px;line-height:1.45;color:var(--muted)">Payback = 2.40 ÷ 2.00 × 12 = 14.4 เดือน <span class="ex-tag-est">สมมติฐาน</span> — ก่อนเสนอจริงต้องให้ฝ่ายบัญชีรับรองต้นทุนหน่วยละชิ้นและอัตราค่าแรง</p>
    </div>
  </div>
</div>""",
    src="แบบจำลองการเงินตัวอย่างโดยฝ่ายโครงการและบัญชี",
    concept="ข้อมูลตัวอย่าง",
    notes="ตรวจสอบสูตร: CAPEX 0.95+1.10+0.35 = 2.40 MB · Base Net = 2.24-0.24 = 2.00 MB/ปี · Payback = 2.40/2.00*12 = 14.4 เดือน · Worst Net = 1.34-0.24 = 1.10 MB/ปี (26.2 เดือน) · Best Net = 2.80-0.24 = 2.56 MB/ปี (11.3 เดือน)",
)

# 7. Implementation Plan & Governance
t.slide(
    t.head("ดำเนินโครงการ <em>4 เดือน</em> พร้อมจุดตรวจสอบความพร้อม (Stage-Gate) ทุกสิ้นเดือน")
    + """
<div class="ex-roadmap">
  <div class="ex-rm-head">
    <div>ระยะดำเนินงาน / ผู้รับผิดชอบ</div>
    <div>เดือนที่ 1 (เม.ย. 70)</div>
    <div>เดือนที่ 2 (พ.ค. 70)</div>
    <div>เดือนที่ 3 (มิ.ย. 70)</div>
    <div>เดือนที่ 4 (ก.ค. 70)</div>
  </div>
  <div class="ex-rm-row">
    <div class="ex-rm-task"><b>1. ออกแบบ & จัดซื้ออุปกรณ์</b><span>PMO + จัดซื้อ · Gate 1</span></div>
    <div class="ex-rm-cell"><div class="ex-rm-bar">ล็อกสเปก & ออก PO</div></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"></div>
  </div>
  <div class="ex-rm-row">
    <div class="ex-rm-task"><b>2. พัฒนาระบบ & เชื่อมต่อ Staging</b><span>ฝ่าย IT · Gate 2</span></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"><div class="ex-rm-bar mid">พัฒนาและทดสอบ API</div></div>
    <div class="ex-rm-cell"><div class="ex-rm-bar mid">UAT & ปิดจุดบกพร่อง</div></div>
    <div class="ex-rm-cell"></div>
  </div>
  <div class="ex-rm-row">
    <div class="ex-rm-task"><b>3. ติดตั้งหน้าไลน์ & อบรมผู้ใช้งาน</b><span>วิศวกรรม + ผลิต · Gate 3</span></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"><div class="ex-rm-bar alt">ติดตั้ง 12 จุด & อบรม</div></div>
    <div class="ex-rm-cell"></div>
  </div>
  <div class="ex-rm-row">
    <div class="ex-rm-task"><b>4. ทดสอบคู่ขนาน & เปิดใช้งานจริง</b><span>หัวหน้าไลน์ + QA · Gate 4</span></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"></div>
    <div class="ex-rm-cell"><div class="ex-rm-bar gate">Go-Live & ส่งมอบ KPI</div></div>
  </div>
</div>
<div class="ex-rm-kpis">
  <div class="ex-rm-kpi"><small>โครงสร้างกำกับดูแล</small><b>Steering Committee ประชุมทุก 2 สัปดาห์</b></div>
  <div class="ex-rm-kpi"><small>ตัวชี้วัดหลัก (KPI)</small><b>ของเสีย ≤ 2.8% · ข้อมูลถูกต้อง ≥ 99%</b></div>
  <div class="ex-rm-kpi"><small>จุดเบิกจ่ายงวดงาน</small><b>ผูกกับผลผ่าน UAT และเปิดใช้จริง</b></div>
</div>""",
    src="แผนงานเบื้องต้น PRJ-2027-01 (ปรับตามวันอนุมัติจริง)",
    concept="ข้อมูลตัวอย่าง",
    notes="เน้นให้ผู้บริหารเห็นว่าความเสี่ยงเรื่องงบถูกคุมด้วย Stage-Gate และรายงานความคืบหน้าทุก 2 สัปดาห์",
)

# 8. Risks & Mitigation
t.slide(
    t.head("ความเสี่ยงหลัก <em>4 ด้าน</em> มีมาตรการควบคุมและผู้รับผิดชอบชัดเจนก่อนเริ่มงาน")
    + """
<table class="ex-risk">
  <thead>
    <tr>
      <th style="width:22%">ความเสี่ยง</th>
      <th class="ctr" style="width:12%">ระดับ</th>
      <th style="width:22%">ผลกระทบที่อาจเกิด</th>
      <th style="width:30%">มาตรการป้องกันและแก้ไข</th>
      <th style="width:14%">ผู้รับผิดชอบ</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>พนักงานหน้างานบันทึกข้อมูลไม่ต่อเนื่อง</strong></td>
      <td class="ctr"><span class="sev-hi">สูง</span></td>
      <td>ข้อมูลไม่ครบและคำนวณ KPI คลาดเคลื่อน</td>
      <td>ออกแบบปุ่มสแกนไม่เกิน 3 ขั้นตอน รันคู่ขนาน 2 สัปดาห์ และตั้งหัวหน้าไลน์เป็นพี่เลี้ยง</td>
      <td>ผจก.ฝ่ายผลิต</td>
    </tr>
    <tr>
      <td><strong>ข้อมูลซิงค์กับ ERP ล่าช้าหรือซ้ำซ้อน</strong></td>
      <td class="ctr"><span class="sev-hi">สูง</span></td>
      <td>ยอดคงคลังและต้นทุนไม่ตรงกับฝ่ายบัญชี</td>
      <td>ใช้ตารางพักข้อมูล (Staging) พร้อมรหัสกันซ้ำ และรายงานความผิดปกติอัตโนมัติทุกชั่วโมง</td>
      <td>หัวหน้าฝ่าย IT</td>
    </tr>
    <tr>
      <td><strong>อุปกรณ์จัดซื้อส่งมอบล่าช้ากว่าแผน</strong></td>
      <td class="ctr"><span class="sev-md">กลาง</span></td>
      <td>เลื่อนกำหนดเปิดใช้งานจริง 2–4 สัปดาห์</td>
      <td>คัดเลือกรุ่นมาตรฐานที่มีสต็อกในประเทศ และเปิด PO ภายใน 10 วันหลังได้รับอนุมัติ</td>
      <td>ผจก.จัดซื้อ</td>
    </tr>
    <tr>
      <td><strong>ขอเพิ่มฟังก์ชันนอกขอบเขตระหว่างพัฒนา</strong></td>
      <td class="ctr"><span class="sev-lo">ต่ำ</span></td>
      <td>งบประมาณและระยะเวลาเกินแผนที่อนุมัติ</td>
      <td>ล็อกขอบเขตด้วย Change Request ผ่านคณะกรรมการโครงการ และเก็บงานเสริมไประยะที่ 2</td>
      <td>PMO</td>
    </tr>
  </tbody>
</table>""",
    src="ทะเบียนความเสี่ยงเบื้องต้นโครงการ PRJ-2027-01",
    concept="ข้อมูลตัวอย่าง",
    notes="แสดงความเสี่ยงที่บอร์ดมักถามก่อนเสมอ โดยเฉพาะการยอมรับของหน้างานและความปลอดภัยของ ERP",
)

# 9. Summary & Decision Ask
t.slide(
    t.head("ข้อสรุปและรายการขออนุมัติ <em>3 ข้อ</em> เพื่อเริ่มดำเนินการวันที่ 1 เมษายน 2570")
    + """
<div class="ex-ask">
  <div class="ex-ask-grid">
    <div class="ex-ask-card">
      <div class="ex-ask-num">1</div>
      <h3>อนุมัติกรอบงบประมาณระยะที่ 1</h3>
      <p>วงเงินลงทุนรวม 2.40 ล้านบาท (CAPEX) และงบดูแลระบบคาดการณ์ 0.24 ล้านบาท/ปี โดยเบิกจ่ายตามจุดตรวจ Stage-Gate</p>
      <div class="meta">ผู้อนุมัติ: คณะกรรมการบริหาร</div>
    </div>
    <div class="ex-ask-card">
      <div class="ex-ask-num">2</div>
      <h3>อนุมัติขอบเขต 3 สายการผลิตนำร่อง</h3>
      <p>ดำเนินการเฉพาะจุดสแกน 12 จุดและเชื่อมต่อผ่าน Staging Table ส่วนสายการผลิตรองและการต่อ PLC เก็บไว้ระยะที่ 2</p>
      <div class="meta">ผู้อนุมัติ: ผู้อำนวยการฝ่ายผลิต</div>
    </div>
    <div class="ex-ask-card">
      <div class="ex-ask-num">3</div>
      <h3>แต่งตั้งคณะทำงานข้ามสายงาน</h3>
      <p>มอบหมายตัวแทนจากฝ่ายผลิต, QA, IT, บัญชี และจัดซื้อ เพื่อล็อกข้อกำหนดและติดตาม KPI ทุก 2 สัปดาห์</p>
      <div class="meta">ผู้อนุมัติ: ประธานคณะกรรมการ</div>
    </div>
  </div>
  <div class="ex-next-strip">
    <div class="ex-next-step"><small>สัปดาห์ที่ 1</small><b>ยืนยันมติและจัดตั้งทีม</b><span>PMO · 2 เม.ย. 70</span></div>
    <div class="ex-next-step"><small>สัปดาห์ที่ 2</small><b>ล็อกสเปกและเปิด PO</b><span>จัดซื้อ + IT · 9 เม.ย. 70</span></div>
    <div class="ex-next-step"><small>สัปดาห์ที่ 8</small><b>รายงานผล Gate 2</b><span>Steering Committee</span></div>
    <div class="ex-next-step"><small>สัปดาห์ที่ 16</small><b>Go-Live & ทบทวน ROI</b><span>รายงานผลต่อบอร์ด</span></div>
  </div>
</div>""",
    src="เอกสารขออนุมัติ PRJ-2027-01",
    concept="ข้อมูลตัวอย่าง",
    notes="จบด้วยการขอตัดสินใจที่ชัดเจนเป็นข้อ ๆ พร้อมชื่อผู้อนุมัติและวันที่ลงมือทำขั้นถัดไป",
)

# 10. Appendix
t.slide(
    t.head("ภาคผนวก: <em>สมมติฐานสำคัญ</em> และคำถามที่คาดว่าจะพบในที่ประชุม")
    + """
<div class="ex-split-eq">
  <div>
    <h4 style="margin:0 0 10px;font-size:20px;color:var(--pc)">รายการสมมติฐานที่ต้องยืนยันก่อนใช้งานจริง</h4>
    <table class="ex-table compact" style="margin-top:0">
      <thead>
        <tr><th>รายการ</th><th>สถานะ</th><th>ผู้ยืนยัน</th></tr>
      </thead>
      <tbody>
        <tr><td>ต้นทุนของเสียฐาน 4.50 MB/ปี</td><td><span class="ex-tag-est">สมมติฐาน</span></td><td>ฝ่ายบัญชี</td></tr>
        <tr><td>ราคาอุปกรณ์หน้าไลน์ 0.95 MB</td><td><span class="ex-tag-tbd">TBD</span></td><td>ฝ่ายจัดซื้อ</td></tr>
        <tr><td>สัดส่วนลดของเสีย 3.8% → 2.8%</td><td><span class="ex-tag-est">สมมติฐาน</span></td><td>ฝ่ายผลิต / QA</td></tr>
        <tr><td>ค่าดูแลระบบ 10% ของ CAPEX/ปี</td><td><span class="ex-tag-est">สมมติฐาน</span></td><td>ฝ่าย IT</td></tr>
      </tbody>
    </table>
  </div>
  <div>
    <h4 style="margin:0 0 6px;font-size:20px;color:var(--pc)">คำถามที่คาดว่าจะพบ (Anticipated Q&A)</h4>
    <div class="ex-qa-list">
      <div class="ex-qa"><b>Q: หากลดของเสียได้เพียง 60% ยังคุ้มลงทุนหรือไม่?</b><span>A: ยังคืนทุนได้ใน 26.2 เดือน (ผลประโยชน์สุทธิ 1.10 MB/ปี) โดยไม่ต้องขยายงบลงทุน</span></div>
      <div class="ex-qa"><b>Q: เหตุใดไม่ซื้อแพลตฟอร์มสำเร็จรูปจากภายนอก?</b><span>A: ระบบภายในเชื่อมกับขั้นตอนจริงได้เร็วกว่าและไม่ต้องจ่ายค่าสิทธิ์รายผู้ใช้ระยะยาว [เทียบราคาจริงก่อนประชุม]</span></div>
      <div class="ex-qa"><b>Q: หากระบบหยุดทำงาน สายการผลิตต้องหยุดหรือไม่?</b><span>A: มีแบบฟอร์มสำรองหน้าไลน์และขั้นตอนป้อนย้อนหลังภายใน 2 ชั่วโมงเมื่อระบบกลับมา</span></div>
    </div>
  </div>
</div>""",
    src="เอกสารแนบประกอบการพิจารณาคณะกรรมการบริหาร",
    concept="ข้อมูลตัวอย่าง",
    notes="ภาคผนวกเก็บไว้ตอบคำถามเชิงลึกโดยไม่ทำให้สไลด์หลักแน่นเกินไป",
)

if __name__ == "__main__":
    out_file = sys.argv[1] if len(sys.argv) > 1 else "example_exec.html"
    t.build(out_file, forbid=["CONFIDENTIAL_CLIENT_NAME"])
