# Executive Rules (`np-exec-slides`)

Read this file before outlining or writing any boardroom slide.

## 1. Pyramid Principle (BLUF — Bottom Line Up Front)
- **Lead with the decision and financial impact.** Executive Summary (Slide 2) must state Situation, Proposal, Financial Impact/ROI, and Decision Required on one slide.
- **One idea per slide.** Support each recommendation with structured evidence, never chronological storytelling ("first we met, then we tested...").
- **Stop at the Decision Ask.** Close the main deck with explicit approval items (what amount, what scope, who approves, by when) before moving deep technical details to the Appendix.

## 2. Action Titles
Every content slide headline (`t.head(...)`) must be a **complete takeaway sentence**, not a topic label.
- **Bad (topic label):** `การวิเคราะห์การเงิน` / `ปัญหาปัจจุบัน` / `แผนงานโครงการ`
- **Good (Action Title):** `อนุมัติงบ 2.40 ล้านบาท คาดลดต้นทุนของเสียได้ปีละ 2.00 ล้านบาท (คืนทุน 14.4 เดือน)`
- **Good:** `อัตราของเสีย 3.8% และเวลาสรุปข้อมูลที่ล่าช้าสร้างต้นทุนสูญเสียปีละ 4.50 ล้านบาท`
- Keep Action Titles to **one line** (use `<em>` sparingly for 1 key metric or phrase).

## 3. Financial & KPI Rigor
- Lock every number in `work/facts.md` before building:
  `metric · exact value · unit · timeframe · baseline · source`
- **Cross-check totals:** CAPEX sums, OPEX, Net Benefit (`Saving - OPEX`), and Payback (`CAPEX / Net Benefit * 12`) must match across Executive Summary, Financial Table, Sensitivity Table, and Decision Ask.
- **Explicit labels for estimates:** Tag unverified estimates with `<span class="ex-tag-est">สมมติฐาน</span>` and pending quotes/data with `<span class="ex-tag-tbd">TBD</span>`. Never present estimates as audited actuals.
- **Consistent rounding & units:** Keep one convention per deck (e.g., `MB` or `ล้านบาท` to 2 decimal places, percentages to 1 decimal place).

## 4. Confidentiality & Privacy
- Maintain `work/forbid.txt` (one term per line) for restricted client names, internal IPs, credentials, personal emails, or confidential contract prices.
- Always pass `forbid=[...]` to `t.build(...)` and `--forbid work/forbid.txt` to `scripts/check_talk.py`.
- Never write placeholder disclaimers like `"ไม่เปิดชื่อลูกค้าจริง"` on slides — simply refer to standard business categories (e.g., `"ลูกค้ารายใหญ่กลุ่มอุตสาหกรรม"`).

## 5. Tone of Voice (Formal Corporate Thai/English)
- Write direct, factual, boardroom Thai with crisp English technical terms where standard (CAPEX, OPEX, ROI, Payback, UAT, Stage-Gate, SLA).
- **Avoid AI buzzwords:** Do not use `ปลดล็อก`, `พลิกโฉม`, `ยกระดับสู่`, `ขับเคลื่อน`, `ทรานส์ฟอร์ม`, `ครบวงจร`, `ไร้รอยต่อ` (flagged by `check_talk.py`).
- **Replace adjectives with numbers:** Instead of `"ลดเวลาได้มหาศาล"`, write `"ลดเวลาสรุปรายงานจาก 90 เหลือ 15 นาที/วัน"`.

## 6. Visual Restraint & Print Readiness
- Default canvas is **light/white** (`theme="executive"`, `accent="#1E3A8A"` Deep Navy).
- Use **static slides** (`cls="static"`) — no bounce/slide-in transitions or click-step reveals in formal presentations unless explicitly requested.
- Maintain Thai-safe line heights (`>= 1.38` on headings/body, never below `1.25`) so tone marks and vowels never clip on screen or in PDF export.
- Every slide must print cleanly on a `1600x900` PDF page with zero overflow into the footnote hairline (`.ftl`).
