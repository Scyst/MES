# Executive Layouts (`np-exec-slides`)

Copy-pasteable HTML templates matching `assets/talk.css` and `assets/themes/executive.css`.
All layouts are static, light-themed, Thai-safe, and print-ready (`1600x900`).

---

## 1. Executive Summary 3-Box + Decision Banner
Use on Slide 2 (BLUF overview).

```html
<div class="ex-grid3">
  <div class="ex-card muted-top">
    <div class="ex-card-head">{{ic:triangle-alert}}<small>Situation · ปัญหาปัจจุบัน</small></div>
    <h3>หัวข้อสรุปสถานการณ์</h3>
    <ul>
      <li>ประเด็นหลัก 1 พร้อมตัวเลขฐาน</li>
      <li>ประเด็นหลัก 2</li>
    </ul>
  </div>
  <div class="ex-card">
    <div class="ex-card-head">{{ic:workflow}}<small>Proposal · ข้อเสนอ</small></div>
    <h3>หัวข้อสรุปแนวทาง</h3>
    <ul>
      <li>ขอบเขตหลัก</li>
      <li>ระยะเวลาดำเนินงาน</li>
    </ul>
  </div>
  <div class="ex-card ok-top">
    <div class="ex-card-head">{{ic:chart-column}}<small>Financial Impact · ผลตอบแทน</small></div>
    <h3>ผลประโยชน์สุทธิต่อปี <span class="ex-tag-est">สมมติฐาน</span></h3>
    <ul>
      <li>CAPEX: <strong>X.XX ล้านบาท</strong></li>
      <li>Payback: <strong>XX.X เดือน</strong></li>
    </ul>
  </div>
</div>
<div class="ex-banner">
  {{ic:clipboard-check}}
  <div class="ex-banner-body">
    <small>Decision Required · มติที่ขออนุมัติ</small>
    <b>ระบุวงเงิน ขอบเขต และผู้รับผิดชอบที่ขออนุมัติอย่างชัดเจน</b>
  </div>
  <div class="ex-banner-meta">กำหนดเริ่มโครงการ<strong>1 เม.ย. 2570</strong></div>
</div>
```

---

## 2. KPI Strip (4-Column)
Place above a breakdown table or chart on Problem / Baseline or Results slides.

```html
<div class="ex-kpi-strip">
  <div class="ex-kpi primary">
    <small>ตัวชี้วัดหลัก</small>
    <div class="val">3.8<span>%</span></div>
    <div class="delta">เทียบเป้าหมาย 2.5%</div>
  </div>
  <div class="ex-kpi">
    <small>ต้นทุนสูญเสีย</small>
    <div class="val">4.50<span>MB/ปี</span></div>
    <div class="delta bad">เกินเกณฑ์มาตรฐาน</div>
  </div>
  <div class="ex-kpi">
    <small>ความล่าช้าข้อมูล</small>
    <div class="val">8<span>ชม.</span></div>
    <div class="delta">ทราบผลหลังจบกะ</div>
  </div>
  <div class="ex-kpi">
    <small>เวลาจัดทำรายงาน</small>
    <div class="val">90<span>นาที/วัน</span></div>
    <div class="delta good">เป้าหลังปรับปรุง: 15 นาที</div>
  </div>
</div>
```

---

## 3. Comparison Matrix (In-Scope / Out-of-Scope or Option A vs B)

```html
<div class="ex-matrix">
  <div class="ex-mbox">
    <div class="ex-mbox-head">{{ic:circle-check}}อยู่ในขอบเขต (In-Scope)</div>
    <div class="ex-mbox-body">
      <div class="ex-mitem">{{ic:check}}<div><b>หัวข้อ</b><span>คำอธิบายสั้นและวัดผลได้</span></div></div>
    </div>
  </div>
  <div class="ex-mbox">
    <div class="ex-mbox-head muted">{{ic:circle-x}}ยังไม่รวมในระยะนี้ (Out-of-Scope)</div>
    <div class="ex-mbox-body">
      <div class="ex-mitem out">{{ic:x}}<div><b>หัวข้อ</b><span>เหตุผลหรือระยะที่จัดไว้</span></div></div>
    </div>
  </div>
</div>
```

---

## 4. Financial / ROI Table (+ Sensitivity Split)

```html
<div class="ex-split">
  <table class="ex-table compact" style="margin-top:0">
    <thead>
      <tr><th>รายการ</th><th class="ctr">ประเภท</th><th class="num">มูลค่า (MB)</th><th>หมายเหตุ</th></tr>
    </thead>
    <tbody>
      <tr><td>รายการลงทุน 1</td><td class="ctr">CAPEX</td><td class="num">1.00</td><td>อ้างอิง BOQ</td></tr>
      <tr class="total"><td colspan="2">รวมลงทุน (Total CAPEX)</td><td class="num">1.00</td><td><span class="ex-tag-est">สมมติฐาน</span></td></tr>
    </tbody>
  </table>
  <table class="ex-table compact" style="margin-top:0">
    <thead>
      <tr><th>Sensitivity</th><th class="num">Worst</th><th class="num">Base</th><th class="num">Best</th></tr>
    </thead>
    <tbody>
      <tr class="total"><td>คืนทุน (เดือน)</td><td class="num">26.2</td><td class="num">14.4</td><td class="num">11.3</td></tr>
    </tbody>
  </table>
</div>
```

---

## 5. Gantt / Milestone Roadmap

```html
<div class="ex-roadmap">
  <div class="ex-rm-head">
    <div>ระยะดำเนินงาน / ผู้รับผิดชอบ</div>
    <div>เดือนที่ 1</div><div>เดือนที่ 2</div><div>เดือนที่ 3</div><div>เดือนที่ 4</div>
  </div>
  <div class="ex-rm-row">
    <div class="ex-rm-task"><b>1. ออกแบบ & จัดซื้อ</b><span>PMO · Gate 1</span></div>
    <div class="ex-rm-cell"><div class="ex-rm-bar">ล็อกสเปก</div></div>
    <div class="ex-rm-cell"></div><div class="ex-rm-cell"></div><div class="ex-rm-cell"></div>
  </div>
</div>
<div class="ex-rm-kpis">
  <div class="ex-rm-kpi"><small>กำกับดูแล</small><b>Steering Committee ทุก 2 สัปดาห์</b></div>
  <div class="ex-rm-kpi"><small>KPI</small><b>ของเสีย ≤ 2.8%</b></div>
  <div class="ex-rm-kpi"><small>เงื่อนไขเบิกจ่าย</small><b>ตามผลผ่าน UAT</b></div>
</div>
```
Bar color variants: default (Deep Navy), `.alt` (Teal `#0F766E`), `.mid` (Slate `#334155`), `.gate` (Amber `#B45309`).

---

## 6. Risk & Mitigation Table

```html
<table class="ex-risk">
  <thead>
    <tr><th>ความเสี่ยง</th><th class="ctr">ระดับ</th><th>ผลกระทบ</th><th>มาตรการป้องกัน</th><th>ผู้รับผิดชอบ</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>คำอธิบายความเสี่ยง</strong></td>
      <td class="ctr"><span class="sev-hi">สูง</span></td>
      <td>ผลกระทบเชิงธุรกิจ</td>
      <td>มาตรการที่ตรวจสอบได้</td>
      <td>ตำแหน่ง</td>
    </tr>
  </tbody>
</table>
```
Severity pills: `.sev-hi` (สูง), `.sev-md` (กลาง), `.sev-lo` (ต่ำ).

---

## 7. Decision Ask + Next Steps Strip

```html
<div class="ex-ask">
  <div class="ex-ask-grid">
    <div class="ex-ask-card">
      <div class="ex-ask-num">1</div>
      <h3>หัวข้อขออนุมัติ</h3>
      <p>รายละเอียดวงเงินหรือขอบเขต</p>
      <div class="meta">ผู้อนุมัติ: คณะกรรมการบริหาร</div>
    </div>
  </div>
  <div class="ex-next-strip">
    <div class="ex-next-step"><small>สัปดาห์ที่ 1</small><b>กิจกรรม</b><span>ผู้รับผิดชอบ · วันที่</span></div>
  </div>
</div>
```
