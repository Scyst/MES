"""Minimal talk built with talkkit - copy to work/talk.py and replace the content.

    python3 example_talk.py out.html
The numbers below are placeholders marked as such; a real talk uses only sourced numbers.
"""
import os
import sys

# When this file is copied to work/talk.py, set this to the skill's scripts/ folder (absolute path).
SKILL_SCRIPTS = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SKILL_SCRIPTS)
from talkkit import Talk, box, floor, model, plane  # noqa: E402

t = Talk(title="ตัวอย่าง talk", event="ชื่องาน", date="1 ม.ค. 2570",
         speaker="ทีมวิทยากร SNC / MES",
         affiliation="SNC Former · Smart Factory & Digital Transformation")

art = model(floor(900, 900)
            + "".join(plane(0, 0, 2, 372, 8, d, cls="wire3", style=f"--c:{t.accent};") for d in (-143.75, -36.25, 143.75, 36.25))
            + box(-365, -285, 130, 130, 90, icon="message-circle") + box(235, -285, 130, 130, 120, icon="receipt")
            + box(-365, 155, 130, 130, 110, icon="scan-eye") + box(235, 155, 130, 130, 80, icon="truck")
            + '<div class="g3 bob">' + box(-110, -110, 220, 220, 220, color=t.accent, icon="brain-circuit", cls="glow") + "</div>",
            height=900, rx=60, rz=-28, sway=14, k=0.78, cy="52%")
t.cover(kicker="ชื่องาน · 1 มกราคม 2570", title="หัวข้อบรรยาย<br><em>คำที่อยากให้จำ</em><br>สำหรับใคร", art=art,
        notes="งาน วันเวลา สถานที่ · ผู้พูดก่อนหน้า/ถัดไป · แกนเรื่อง 2–3 ข้อ")

t.slide(t.head("จากนั่งคีย์บิลถึงตี 2 <em>เหลือค่า AI เดือนละ 700 บาท</em>") + """
<div class="hkw"><div class="hkb">{{ic:moon}}<small>ก่อน</small><b>ตี 1–ตี 2</b><span>นั่งคีย์ค่าใช้จ่ายข้ามคืน ทุกใบ ทุกเดือน</span></div>
<div class="hka">{{ic:arrow-right}}</div>
<div class="hkc">{{ic:sparkles}}<small>หลังให้ AI อ่านใบเสร็จ</small><b>700<i>บาท/เดือน</i></b><span>ช่วยงานได้เทียบเท่าคน 2–3 คน</span></div></div>""",
        src="Posttoday (18 ต.ค. 2569)",
        notes="เปิดด้วยเรื่องจริงที่ผู้ฟังเห็นตัวเองภายใน 10 วินาที\nที่มาเต็ม + คำพูดตรงจากข่าว\nประโยคส่งต่อ: \"...\"")

t.divider("01", "ปัญหาที่<br>ผู้ฟังเจอทุกวัน", "สามฉากที่เกิดซ้ำในร้าน", icon="store")

t.slide(t.head("ประโยคที่ผู้บรรยาย<em>พูดออกมาได้จริง</em>") + """
<div class="hero"><div class="hn">15<small>จุด</small></div><p class="hl">อธิบายตัวเลขหนึ่งประโยค ว่ามาจากอะไร เทียบกับอะไร</p></div>
<div class="mech"><b>คำถามคือ</b> ส่งต่อไปหน้าถัดไปในประโยคเดียว</div>""",
        concept="ข้อมูลตัวอย่าง", notes="ตัวเลขในไฟล์ตัวอย่างนี้เป็นตัวยึดตำแหน่ง")

t.slide(t.head("เริ่มพรุ่งนี้ <em>3 ขั้น</em>") + """
<div class="gtw"><div class="gts">
<div class="gtx"><i>1</i><div><b>เลือกงานที่เจ็บที่สุด 1 งาน</b><span>ทำซ้ำบ่อย · พึ่งคนเก่งคนเดียว</span></div></div>
<div class="gtx"><i>2</i><div><b>ลองแผนฟรีกับงานจริง 1 สัปดาห์</b><span>ไม่ใส่ข้อมูลลูกค้าจริง</span></div></div>
<div class="gtx"><i>3</i><div><b>จับเวลาก่อน–หลัง</b><span>แล้วค่อยตัดสินใจลงทุน</span></div></div></div>
<div class="gtq"><div class="qrb">{{qr:https://claude.ai/}}</div><b>สแกนรับ</b><span>เช็กลิสต์ + คำสั่ง AI พร้อมใช้</span></div></div>""",
        notes="QR ต้องชี้ไปหน้าที่เปิดได้แบบสาธารณะ ทดสอบด้วยมือถือที่ไม่ได้ล็อกอิน")

t.statement("สรุป", "ประโยคเดียว<br>ที่อยากให้<em>ผู้ฟังจำกลับบ้าน</em>", icon="trophy")
t.closing("ขอบคุณครับ", "เริ่มจาก<em>งานเดียว</em><br>ที่เจ็บที่สุด", art=art)

if __name__ == "__main__":
    t.build(sys.argv[1] if len(sys.argv) > 1 else "example_talk.html", forbid=["@sut.ac.th"])
