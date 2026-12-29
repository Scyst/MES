# Static SVG Diagrams (`np-exec-slides`)

Executive decks use **static, print-safe SVG diagrams** with zero click-step dependencies and zero
external JavaScript libraries. All three helpers live directly in `scripts/talkkit.py`.

Wrap any helper output in `<div class="ex-diag-wrap">...</div>` so it renders with a crisp border
and scales cleanly to `1600x900` both on screen and in PDF export.

---

## 1. `svg_flow(nodes, width=1420, height=280, accent="#1E3A8A")`
Use for operational workflows, approval processes, or end-to-end data pipelines (3–5 steps).

```python
from talkkit import svg_flow

flow = svg_flow(
    [
        {"step": "01", "title": "รับใบสั่งผลิต", "sub": "ดึงข้อมูลจาก ERP", "meta": "อัตโนมัติทุก 15 นาที"},
        {"step": "02", "title": "สแกนหน้าไลน์", "sub": "ยืนยันรุ่นและล็อตงาน", "meta": "ป้องกันประกอบผิดรุ่น", "highlight": True},
        {"step": "03", "title": "ตรวจคุณภาพ", "sub": "บันทึกของเสียทันที", "meta": "แจ้งเตือนเมื่อ > 2.5%"},
        {"step": "04", "title": "สรุปต้นทุนจริง", "sub": "ส่งผ่าน Staging Table", "meta": "รายงานรายวัน"},
    ],
    width=1420,
    height=260,
    accent="#1E3A8A",
)
```

---

## 2. `svg_arch_layers(layers, width=1420, height=440, accent="#1E3A8A")`
Use for IT/OT system architecture, governance layers, or integration boundaries (3–5 stacked layers).

```python
from talkkit import svg_arch_layers

arch = svg_arch_layers(
    [
        {"label": "1. Presentation", "sub": "หน้าจอผู้ใช้งาน", "items": ["Executive Dashboard", "Supervisor Tablet", "Line Terminal"], "primary": True, "fill": "#EFF6FF"},
        {"label": "2. Application", "sub": "บริการหลัก", "items": ["RBAC Auth", "Production API", "Quality & Alert", "Audit Log"]},
        {"label": "3. Data & Staging", "sub": "ฐานข้อมูลภายใน", "items": ["SQL Server", "ERP Staging Table", "Daily Backup"]},
        {"label": "4. Enterprise", "sub": "ระบบองค์กร", "items": ["ERP / SAP", "CMMS", "Finance Reporting"], "fill": "#F1F5F9"},
    ],
    width=1420,
    height=460,
    accent="#1E3A8A",
)
```

---

## 3. `svg_waterfall(items, width=1420, height=380, unit="MB", accent="#1E3A8A")`
Use for cost bridges, budget reconciliations, or baseline-to-target financial impact.
- `type="total"` anchors the bar at `0`.
- `type="delta"` floats from the running total (positive = Teal `#0F766E`, negative = Crimson `#B91C1C`).

```python
from talkkit import svg_waterfall

wf = svg_waterfall(
    [
        {"label": "ต้นทุนของเสียเดิม", "value": 4.50, "type": "total"},
        {"label": "ลดประกอบผิดรุ่น", "value": -1.10, "type": "delta"},
        {"label": "ลดงานรอตรวจ", "value": -0.60, "type": "delta"},
        {"label": "ลดเวลาสรุปรายงาน", "value": -0.54, "type": "delta"},
        {"label": "OPEX ระบบใหม่", "value": 0.24, "type": "delta"},
        {"label": "ต้นทุนเป้าหมาย", "value": 2.50, "type": "total"},
    ],
    width=1420,
    height=380,
    unit="MB",
    accent="#1E3A8A",
)
```

Keep labels concise (<= 22 Thai characters per box/bar) so text never clips or overlaps.
