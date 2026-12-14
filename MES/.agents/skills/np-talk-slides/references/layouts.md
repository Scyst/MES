# Layout catalog

Real slides from the SME talk (13 Nov 2026), cleaned and moved to the current page anatomy (headline only, no sub-heading): the footnote zone, footer, notes and page number "n / N" are added by `talkkit`; icons are `{{ic:name}}` tokens. Copy the HTML into `t.slide(body, src=..., concept=..., notes=...)` and replace the text. The classes are already in `assets/talk.css`.

Each block shows the accent the slide used (`accent=`); one accent per Part is the norm, see SKILL.md.

Notes for reuse:
- A layout's classes share a 2–3 letter prefix (`hk*`, `tq*`, `cs*`…). `talk.css` holds variants not
  shown here (e.g. `.tqpost`, `.tqch .c/.a/.h` chat bubbles, `.tqm`, `.tqsh`, `.vzn2`): grep the prefix
  in `assets/talk.css` before writing new CSS.
- Big Thai words with descenders (ู ุ) need line-height ≥ 1.25; check the screenshot when a big number
  slot holds a word instead of a number.
- A card made for a real case with a big number (`.tpc`, `.csa`) looks half empty with only text: pick
  another layout or write a small new one.

> แถบ `<div class="mech">` ในตัวอย่างด้านล่างเป็นตัวเลือก ไม่ใช่ส่วนบังคับของ layout: ทั้งสไลด์ใส่ได้ราว 1 ใน 8 หน้า (content-rules §2) หน้าที่ไม่ใส่ให้ย้ายประโยคไปไว้ใน notes เป็น "ประโยคสรุปให้พูด: …"

## Contents

- [hook](#hook) · เรื่องจริงเปิดเรื่อง (ก่อน → หลัง) (slide 2)
- [ratio](#ratio) · ภาพสัดส่วนด้วยไอคอน (slide 4)
- [hero](#hero) · ตัวเลขเดียวตัวใหญ่ (slide 5)
- [reasons](#reasons) · รายการสาเหตุ/ข้อสังเกต พร้อมป้ายหลักฐาน (slide 6)
- [myths](#myths) · เข้าใจผิด → ความจริง (slide 7)
- [matrix](#matrix) · ปัญหา → เครื่องมือที่ใช่ (slide 13)
- [criteria](#criteria) · เกณฑ์เลือก + ตัวอย่างผ่าน/ไม่ผ่าน (slide 14)
- [pipeline](#pipeline) · ขั้นตอน 4 ขั้นแนวนอน (slide 17)
- [swimlane](#swimlane) · แบ่งงานใหม่ คน / บอต / AI (slide 21)
- [cases](#cases) · เคสจริง 2 เคสเทียบกัน (slide 23)
- [dashboard](#dashboard) · ภาพจำลองหน้าจอ (ข้อมูลตัวอย่าง) (slide 25)
- [ownstory](#ownstory) · เรื่องจริงจากงานของผู้บรรยาย (slide 29)
- [topic](#topic) · หน้าเรื่องย่อย (เครื่องมือ + เคสจริง + ภาพจำลอง) (slide 30)
- [budget](#budget) · งบเท่าไร ทำอะไรได้ (slide 35)
- [start](#start) · เริ่มพรุ่งนี้ + QR (slide 36)
- [refs](#refs) · แหล่งอ้างอิง (slide 38)
- [screen](#screen) · ภาพจำลองหน้าจอที่วนเอง (slide 22)
- [vision](#vision) · ถ่ายรูปแล้วให้ AI คัด (slide 28)

## hook

**เรื่องจริงเปิดเรื่อง (ก่อน → หลัง)** · หน้าที่ 2 ของทุก talk: เรื่องจริงหนึ่งเรื่องที่ผู้ฟังเห็นตัวเองภายใน 10 วินาที ตัวเลขก่อน/หลังตัวใหญ่ แหล่งที่มาบรรทัดเดียว

```html
<div class="hd"><h2>จากนั่งคีย์บิลถึงตี 2 <em>เหลือค่า AI เดือนละ 700 บาท</em></h2></div>
<div class="hkw"><div class="hkb">{{ic:moon}}<small>ก่อน</small><b>ตี 1–ตี 2</b><span>นั่งคีย์ค่าใช้จ่ายข้ามคืน ทุกใบ ทุกเดือน</span></div>
<div class="hka">{{ic:arrow-right}}</div>
<div class="hkc">{{ic:sparkles}}<small>หลังให้ AI อ่านใบเสร็จ</small><b>700<i>บาท/เดือน</i></b><span>ช่วยงานได้เทียบเท่าคน 2–3 คน</span></div></div>
```

Call with: `src="Posttoday (18 ต.ค. 2569)"`

## ratio

**ภาพสัดส่วนด้วยไอคอน** · ตัวเลขสัดส่วนระดับประเทศ (2 ใน 3, 1 ใน 3) ให้เห็นเป็นภาพ แทนกราฟ

```html
<div class="hd"><h2>SME ใช้คน <em>2 ใน 3</em> ของประเทศ แต่สร้างมูลค่าราว <em>1 ใน 3</em></h2></div>
<div class="pg"><div class="pgr"><div class="pgl"><b>คนทำงาน</b><span>ทุก 3 คน</span></div><div class="pgt"><i class="on">{{ic:user-round}}<small>SME</small></i><i class="on">{{ic:user-round}}<small>SME</small></i><i class="">{{ic:user-round}}</i></div><div class="pgn"><b>2 ใน 3</b><span>ทำงานใน SME</span></div></div><div class="pgr hi"><div class="pgl"><b>มูลค่าเศรษฐกิจ</b><span>ทุก 3 บาท</span></div><div class="pgt"><i class="on">{{ic:coins}}<small>SME</small></i><i class="">{{ic:coins}}</i><i class="">{{ic:coins}}</i></div><div class="pgn"><b>1 ใน 3</b><span>มาจาก SME</span></div></div></div>
<div class="mech"><b>แปลว่า</b> งานใน SME ยังพึ่ง<b>แรงคนและความชำนาญของคนไม่กี่คน</b>มาก → ถ้าคนหนึ่งคนทำงานได้มากขึ้น ร้านก็โตได้ (ข้อสรุปของผู้บรรยาย)</div>
```

Call with: `src="ธปท. สรุปสถานการณ์ SME ไทย Q3/2568 (ข้อมูล สสว.) · สสว. (2 เม.ย. 2569)"` (put the exact figures and the rounding note in notes)

## hero

**ตัวเลขเดียวตัวใหญ่** · ตัวเลขที่ต้องการให้จำได้ตัวเดียว + ประโยคอธิบาย 1 ประโยค (แถบ mech ใส่เฉพาะเมื่อเป็นหน้าสรุปสำคัญ ดู content-rules §2)

```html
<div class="hd"><h2>ผู้ขายไทย<em>ใช้ AI จริงน้อยกว่าที่คิด</em></h2></div>
<div class="hero"><div class="hn a" style="--d:.15s">15<small>จุด</small></div><p class="hl a" style="--d:.3s">ช่องว่างระหว่างที่ผู้ขายออนไลน์ไทยคิดว่าใช้ AI (54% ของงาน) กับที่ใช้จริง (39%) มากที่สุดในอาเซียน</p></div><div class="mech"><b>คำถามคือ</b> ทำไมใช้แล้วยังไม่ได้ผล → หน้าถัดไป</div>
```

Call with: `src="Lazada × Kantar ผ่าน THE STANDARD (13 เม.ย. 2568)"`

## reasons

**รายการสาเหตุ/ข้อสังเกต พร้อมป้ายหลักฐาน** · 3–5 ข้อ ทุกข้อมีป้ายบอกว่าเป็น "หลักฐาน" (มีแหล่ง) หรือ "ข้อสังเกต" (ความเห็นผู้บรรยาย) และขอบเขตของหลักฐาน

```html
<div class="hd"><h2>สาเหตุที่พบบ่อย <em>5 ข้อ</em></h2></div>
<div class="fxw"><div class="fxr"><div class="fxn">1</div>{{ic:message-circle-dashed}}<div class="fxt"><b>ใช้แชตลอย ๆ ไม่ผูกกับงานที่เจ็บ</b><span>ถามเป็นครั้ง ๆ ไม่ได้เลือกงานที่เสียเวลาหรือเสียเงินจริง</span></div><div class="fxe"><i class="mo-idea">ข้อสังเกต</i><em>ต่อจากผลสำรวจ Lazada</em></div></div><div class="fxr"><div class="fxn">2</div>{{ic:ruler}}<div class="fxt"><b>ไม่วัดผลก่อน–หลัง</b><span>องค์กรไทยที่ใช้ AI แล้ว 86.4% ยังบอกไม่ได้ว่าได้ผลอะไร</span></div><div class="fxe"><i class="mo-real">หลักฐาน</i><em>NECTEC AI Readiness 2569 · ทุกขนาดองค์กร</em></div></div><div class="fxr"><div class="fxn">3</div>{{ic:book-x}}<div class="fxt"><b>ใช้คำแนะนำทั่วไป ไม่ใช่ความรู้ของร้าน</b><span>ร้านเล็กในเคนยาที่ยังอ่อน ได้คำแนะนำ AI แบบทั่วไปแล้วผลแย่ลงราว 10%</span></div><div class="fxe"><i class="mo-real">หลักฐาน</i><em>Otis et al. (2026) Management Science</em></div></div><div class="fxr"><div class="fxn">4</div>{{ic:users}}<div class="fxt"><b>คนในร้านยังใช้ไม่เป็น</b><span>SME ที่ยังไม่ใช้ Generative AI ราวครึ่งหนึ่ง ให้เหตุผลว่าพนักงานขาดทักษะ</span></div><div class="fxe"><i class="mo-real">หลักฐาน</i><em>OECD (2025) · 7 ประเทศ ไม่มีไทย</em></div></div><div class="fxr"><div class="fxn">5</div>{{ic:triangle-alert}}<div class="fxt"><b>เชื่อคำตอบ AI โดยไม่ตรวจ</b><span>แชตบอตของสายการบินให้ข้อมูลผิด ศาลให้บริษัทรับผิดเอง</span></div><div class="fxe"><i class="mo-real">หลักฐาน</i><em>Moffatt v. Air Canada (ก.พ. 2567) · บริษัทใหญ่</em></div></div></div>
<div class="mech"><b>ทางแก้</b> เลือกงานที่เจ็บจริง · ใส่ความรู้ของร้านให้ AI · จับเวลาก่อน–หลัง · ให้คนตรวจก่อนใช้ <span style="color:#7A7B83">(ทั้งหมดนี้อยู่ในหน้าถัด ๆ ไป)</span></div>
```

## myths

**เข้าใจผิด → ความจริง** · แก้ความเชื่อผิด 3 เรื่อง ทุก "ความจริง" มีแหล่งที่มาเล็ก ๆ ใต้การ์ด

```html
<div class="hd"><h2>3 เรื่องที่ <em>มักเข้าใจผิด</em> เกี่ยวกับ AI</h2></div>
<div class="myw"><div class="myc"><div class="myx">{{ic:circle-x}}<small>เข้าใจผิด</small><b>AI จะมาแทนคนในร้าน</b></div><div class="myo">{{ic:circle-check}}<small>ความจริง</small><span>SME ที่ใช้ Generative AI 83% บอกว่าไม่ได้เปลี่ยนจำนวนพนักงานที่ต้องการ</span><em>OECD (2025) · 7 ประเทศ ไม่มีไทย</em></div></div><div class="myc"><div class="myx">{{ic:circle-x}}<small>เข้าใจผิด</small><b>ต้องมีโปรแกรมเมอร์</b></div><div class="myo">{{ic:circle-check}}<small>ความจริง</small><span>ขั้นแรกใช้แชต AI ด้วยภาษาคน · Skill ของร้านก็เขียนเป็นภาษาคน</span><em>ข้อสังเกตของผู้บรรยาย</em></div></div><div class="myc"><div class="myx">{{ic:circle-x}}<small>เข้าใจผิด</small><b>ต้องลงทุนแพง</b></div><div class="myo">{{ic:circle-check}}<small>ความจริง</small><span>เริ่มได้ด้วยแผนฟรี · ร้านไทยในตัวอย่างใช้ราว 700 บาท/เดือน</span><em>Posttoday (18 ต.ค. 2569)</em></div></div></div>
```

## matrix

**ปัญหา → เครื่องมือที่ใช่** · จับคู่ปัญหาที่เล่ามากับประเภทเทคโนโลยี ให้เห็นว่าไม่ใช่ AI แบบเดียวแก้ทุกอย่าง

```html
<div class="hd"><h2>แต่ละปัญหา<em>ใช้ AI คนละแบบ</em></h2></div>
<div class="sm3"><div class="smc" style="--pc:#17C3A5"><div class="smk">ฉาก 1</div><div class="smp">{{ic:user-round-cog}}<b>ทุกคำถาม<br>วิ่งไปหาพี่เก่ง</b></div><div class="smd">{{ic:arrow-down}}</div><div class="sms">{{ic:brain}}<b>เก็บวิธีคิดพี่เก่ง<br>ไว้ให้ AI</b><span>มือใหม่ถาม AI ได้ทันที</span></div><div class="smf"><span>คลังความรู้ + Skill</span><em>Part 03</em></div></div><div class="smc" style="--pc:#7C6BFF"><div class="smk">ฉาก 2</div><div class="smp">{{ic:receipt}}<b>บิลหนึ่งใบ<br>ผ่านมือหกรอบ</b></div><div class="smd">{{ic:arrow-down}}</div><div class="sms">{{ic:bot}}<b>บอตกรอก<br>AI อ่านบิล</b><span>คนตรวจเฉพาะใบที่ผิดปกติ</span></div><div class="smf"><span>RPA + AI</span><em>Part 04</em></div></div><div class="smc" style="--pc:#3B9EFF"><div class="smk">ฉาก 3</div><div class="smp">{{ic:scan-eye}}<b>ตรวจด้วยตา<br>ได้แค่สุ่ม</b></div><div class="smd">{{ic:arrow-down}}</div><div class="sms">{{ic:scan-search}}<b>AI อ่านภาพ<br>ตรวจทุกชิ้น</b><span>คนดูเฉพาะชิ้นที่สงสัย</span></div><div class="smf"><span>Vision AI</span><em>Part 05</em></div></div></div>
<div class="smr">{{ic:shield-check}}<b>กติกาเดียวกันทุกฉาก</b><span>AI เสนอ · คนอนุมัติ · ข้อมูลลูกค้าไม่ออกนอกร้าน</span></div>
```

## criteria

**เกณฑ์เลือก + ตัวอย่างผ่าน/ไม่ผ่าน** · เกณฑ์ 4 ข้อด้านซ้าย ตัวอย่างงานที่ผ่านทุกข้อกับงานที่ไม่ผ่านด้านขวา

```html
<div class="hd"><h2>งานแรกที่ควรเริ่ม <em>ต้องผ่าน 4 ข้อนี้</em></h2></div>
<div class="fcw"><div class="fcl"><div class="fcr"><div class="fcn">1</div>{{ic:repeat}}<div><b>ทำซ้ำบ่อย</b><span>ทุกวันหรือทุกเดือน ยิ่งซ้ำยิ่งคุ้ม</span></div></div><div class="fcr"><div class="fcn">2</div>{{ic:user-round-cog}}<div><b>พึ่งคนเก่งคนเดียว</b><span>ถ้าคนนี้ลา 1 สัปดาห์ งานต้องรอ</span></div></div><div class="fcr"><div class="fcn">3</div>{{ic:shield-check}}<div><b>ผิดแล้วเสียหายไม่มาก</b><span>คนตรวจทันก่อนส่งถึงลูกค้า</span></div></div><div class="fcr"><div class="fcn">4</div>{{ic:timer}}<div><b>วัดผลได้</b><span>จับเวลาก่อน–หลัง ไม่ใช่ประเมินเอา</span></div></div></div><div class="fce"><div class="fck">ตัวอย่างจากร้านพี่เก่ง</div><div class="fcx ok"><b>{{ic:circle-check}}ใบเสนอราคาพิเศษ</b><ul><li>{{ic:check}}ทำทุกสัปดาห์</li><li>{{ic:check}}ตอนนี้มีแต่พี่เก่งทำได้</li><li>{{ic:check}}พี่เก่งตรวจก่อนส่งลูกค้า</li><li>{{ic:check}}จับเวลาต่อใบได้</li></ul><em>ผ่าน 4 ข้อ · เริ่มได้</em></div><div class="fcx ng"><b>{{ic:circle-x}}เลือกซัพพลายเออร์รายใหม่</b><ul><li class="x">{{ic:x}}ปีละไม่กี่ครั้ง</li><li class="">{{ic:check}}พึ่งเจ้าของร้าน</li><li class="x">{{ic:x}}ผิดแล้วเสียหายมาก</li><li class="x">{{ic:x}}วัดผลยาก</li></ul><em>ยังไม่ควรเป็นงานแรก</em></div></div></div>
```

Call with: `src="แนวทางของผู้บรรยาย สรุปจากหลักฐานในการบรรยายนี้ · ตัวอย่างงานเป็นสถานการณ์สมมติ"`

## pipeline

**ขั้นตอน 4 ขั้นแนวนอน** · กระบวนการสั้น ๆ ที่ผู้ฟังทำตามได้ แต่ละขั้น: ไอคอน · ชื่อขั้น · ทำอะไร · ได้อะไร

```html
<div class="hd"><h2>เก็บความรู้พี่เก่งได้ <em>ใน 4 ขั้น</em></h2></div>
<div class="pipe"><div class="pp">{{ic:mic}}<small>1 · อัดเสียง</small><b>พี่เก่งเล่างานใส่มือถือ</b><span>→ AI ถอดความ สรุปเป็นขั้นตอน</span></div><div class="parr"></div><div class="pp">{{ic:notebook-tabs}}<small>2 · รวมเป็นคลัง</small><b>คู่มือ ราคา รูปของดี–เสีย</b><span>→ ทีมถามได้ AI ตอบจากไฟล์ร้าน</span></div><div class="parr"></div><div class="pp">{{ic:brain}}<small>3 · ทำเป็น Skill</small><b>วิธีคิด ขั้นตอน ข้อห้าม</b><span>→ AI ทำงานตามแบบพี่เก่ง</span></div><div class="parr"></div><div class="pp">{{ic:smartphone}}<small>4 · ใช้จริงในทีม</small><b>มือใหม่ถาม AI ก่อน</b><span>→ พี่เก่งตรวจเฉพาะเคสยาก</span></div></div>
<div class="mech"><b>เริ่มเล็ก</b> งานเดียว พี่เก่งคนเดียว · ระวังอย่าใส่ข้อมูลลูกค้า</div>
```

Call with: `concept="ภาพแนวคิด", accent="#17C3A5"`

## swimlane

**แบ่งงานใหม่ คน / บอต / AI** · งานหนึ่งชิ้นแบ่งว่าส่วนไหนใครทำ เหมาะกับเรื่องระบบอัตโนมัติ

```html
<div class="hd"><h2>บิลหนึ่งใบ แบ่งงานใหม่ <em>ให้บอต AI และคน</em></h2></div>
<div class="bfw"><div class="bfl bot" style="top:6px"><b>บอต</b><span>มือ · ทำงานซ้ำตามกฎ</span></div><div class="bfl ai" style="top:138px"><b>AI</b><span>ตา · อ่านเอกสาร</span></div><div class="bfl hum" style="top:270px"><b>คน</b><span>ผู้ตัดสิน</span></div><svg class="bfa" viewBox="0 0 1420 396" width="1420" height="396"><defs><marker id="bfm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#8A8B93"/></marker></defs><path d="M356,66 H370" /><path d="M532,66 H541 V198 H545" /><path d="M707,198 H717 V66 H721" /><path d="M883,66 H897" /><path d="M1059,66 H1069 V330 H1072" /><path d="M1234,330 H1248" /></svg><div class="bfn bot" style="left:200px;top:24px"><i>1</i>{{ic:mail}}<b>ดึงบิลจากอีเมล / LINE</b></div><div class="bfn bot" style="left:376px;top:24px"><i>2</i>{{ic:folder-open}}<b>ตั้งชื่อ เก็บไฟล์</b></div><div class="bfn ai" style="left:551px;top:156px"><i>3</i>{{ic:scan-text}}<b>อ่านบิล</b></div><div class="bfn bot" style="left:727px;top:24px"><i>4</i>{{ic:keyboard}}<b>กรอกลงโปรแกรม</b></div><div class="bfn bot" style="left:903px;top:24px"><i>5</i>{{ic:scale}}<b>เทียบใบสั่งซื้อ</b></div><div class="bfn hum" style="left:1078px;top:288px"><i>6</i>{{ic:search-check}}<b>ตรวจใบที่ยอดไม่ตรง</b></div><div class="bfn hum" style="left:1254px;top:288px"><i>7</i>{{ic:stamp}}<b>อนุมัติ ยื่นภาษี</b></div></div>
<div class="mech"><b>ผลคือ</b> งานของคนเหลือแค่ <b>ใบที่ยอดไม่ตรง</b> กับ<b>การอนุมัติ</b> · ก่อนทำบอต จับเวลาจริง 1 สัปดาห์ไว้เทียบ</div>
```

Call with: `concept="ภาพแนวคิด", accent="#7C6BFF"`

## cases

**เคสจริง 2 เคสเทียบกัน** · สองเคสจริงต่างประเทศ/ต่างขนาด ก่อน → หลัง ตัวเลขตัวใหญ่ แหล่งที่มาใต้แต่ละการ์ด

```html
<div class="hd"><h2>ร้านเล็กก็ <em>ให้ AI อ่านเอกสารแทนการคีย์</em>ได้</h2></div>
<div class="csw"><div class="csx"><div class="csk">ไทย · ต.ค. 2569</div><div class="csn">ร้านค้าและขายออนไลน์ พนักงาน 4 คน</div><div class="csr"><div class="csb"><small>ก่อน</small><span>คีย์ค่าใช้จ่ายข้ามคืน ถึงตี 1–ตี 2</span></div>{{ic:arrow-right}}<div class="csa"><small>หลังใช้ AI</small><b>700</b><span>บาท/เดือน</span></div></div><p>ค่าใช้ AI อ่านใบเสร็จ · ช่วยงานได้เทียบเท่าคน 2–3 คน</p><em>Posttoday (18 ต.ค. 2569)</em></div><div class="csx"><div class="csk">สิงคโปร์ · ราวปี 2564</div><div class="csn">สำนักงานบัญชีขนาดเล็ก (Harvest Accounting)</div><div class="csr"><div class="csb"><small>ก่อน</small><span>ผู้ทำบัญชีที่คีย์เอง 1 คน ดูแลลูกค้าได้ราว 7–8 ราย</span></div>{{ic:arrow-right}}<div class="csa"><small>หลังใช้ AI</small><b>20–23</b><span>ราย ต่อผู้ทำบัญชี 1 คน</span></div></div><p>ให้ AI อ่านใบเสร็จแทนการคีย์ · ประหยัดราว 20 ชม./สัปดาห์</p><em>Dext</em></div></div>
<div class="mech"><b>สังเกต</b> ทั้งสองร้านเริ่มจาก<b>เอกสารชนิดเดียว</b> และยังมีคนตรวจก่อนลงบัญชี</div>
```

Call with: `accent="#7C6BFF"`

## dashboard

**ภาพจำลองหน้าจอ (ข้อมูลตัวอย่าง)** · ภาพหน้าจอจำลองให้เห็นว่าผลลัพธ์หน้าตาเป็นอย่างไร ต้องติดป้าย "ข้อมูลตัวอย่าง"

```html
<div class="hd"><h2>เปิดดูทุกเช้า แล้วรู้ว่า <em>ต้องตัดสินใจเรื่องอะไร</em></h2></div>
<div class="dsh v2" style="--pc:#7C6BFF"><div class="dbar"><span>{{ic:layout-dashboard}} โรงงานแปรรูปผลไม้ · สรุปประจำวันจันทร์</span><em>ข้อมูลตัวอย่าง</em></div>
<div class="dkps dz"><b class="dn">1</b><div class="dkp up"><small>ยอดขายเมื่อวาน</small><b>48,200<i>บาท</i></b><span>+6% จากสัปดาห์ก่อน</span></div><div class="dkp bad"><small>ของเสียรับเข้า</small><b>3.1<i>%</i></b><span>สูงกว่าเกณฑ์ 2%</span></div><div class="dkp warn"><small>บิลรออนุมัติ</small><b>7<i>ใบ</i></b><span>2 ใบยอดไม่ตรง</span></div><div class="dkp warn"><small>สต็อกใกล้หมด</small><b>2<i>รายการ</i></b><span>มะม่วงอบแห้ง · ถุงซิป</span></div></div>
<div class="dlow"><div class="dch dz"><b class="dn">2</b><small>ยอดขาย 7 วันล่าสุด</small><div class="dbars"><i style="--v:62%"><em>จ</em></i><i style="--v:70%"><em>อ</em></i><i style="--v:58%"><em>พ</em></i><i style="--v:75%"><em>พฤ</em></i><i style="--v:88%"><em>ศ</em></i><i style="--v:64%"><em>ส</em></i><i style="--v:80%"><em>อา</em></i></div></div>
<div class="dai dz"><b class="dn">3</b><small>{{ic:sparkles}} AI สรุปให้</small><ol><li>ยอดขายวันศุกร์สูงสุดของสัปดาห์ มาจากร้านค้าส่ง 3 ราย</li><li><mark>ของเสียล็อตสวนบีสูงกว่าเกณฑ์</mark> ควรคุยกับสวนก่อนรับล็อตถัดไป</li><li>มะม่วงอบแห้งเหลือขายได้ราว 4 วัน</li></ol><div class="dact dz"><b class="dn">4</b>{{ic:user-round-check}}<b>หัวหน้าตัดสินใจวันนี้</b><span>รับล็อตสวนบีต่อไหม · สั่งผลิตมะม่วงอบแห้งเพิ่ม</span></div></div></div></div>
<div class="dlg"><span><b class="dn">1</b>ตัวเลขหลักไม่เกิน 4 ตัว</span><span><b class="dn">2</b>แนวโน้มย้อนหลัง</span><span><b class="dn">3</b>AI สรุปเป็นภาษาคน</span><span><b class="dn">4</b>เรื่องที่ต้องตัดสินใจวันนี้</span></div>
```

Call with: `src="สถานการณ์ตัวอย่าง · ตัวเลขบนหน้าจอเป็นข้อมูลตัวอย่าง ไม่ใช่ข้อมูลจริง", accent="#7C6BFF"`

## ownstory

**เรื่องจริงจากงานของผู้บรรยาย** · โครงการที่ผู้บรรยายทำเอง: ก่อน/หลัง ผลวัดได้ 3 ตัว สิ่งที่ทำ บทเรียน และแถบตัวเลขเด่น ไม่ระบุชื่อกิจการ

```html
<div class="hd"><h2>โรงงานขนมไทย <em>เลิกจดสมุด เลิกคีย์ซ้ำ</em></h2></div>
<div class="irw2"><div class="irl"><div class="irk">SME อาหารแปรรูป พนักงานราว 130 คน</div>
<div class="irba"><div class="irb">{{ic:notebook-pen}}<small>ก่อน</small><b>5–9 ชม./วัน</b><span>QC และบัญชีจดสมุด 5–7 เล่ม แล้วคีย์ซ้ำลง Excel · ข้อมูลช้า 1–2 วัน</span></div>{{ic:arrow-right}}<div class="ira">{{ic:smartphone}}<small>หลัง</small><b>30–40 นาที/วัน</b><span>บันทึกครั้งเดียวผ่านมือถือหรือแท็บเล็ต ขึ้น Dashboard ทันที (ลดลงราว 91%)</span></div></div>
<div class="irr"><div><span>ผลิตเกินยอดสั่ง</span><b>15 → 2–3 ชิ้น/วัน</b></div><div><span>แผนผลิตรายวันคลาดเคลื่อน</span><b>20% → 12%</b></div><div><span>กล้องนับชิ้นในถาด</span><b>แม่นยำ 98%</b></div></div></div>
<div class="irs"><small>สิ่งที่ทำร่วมกัน</small><ul><li>{{ic:qr-code}}บันทึกครั้งเดียวที่หน้างาน ผ่านมือถือ (สแกน QR) เข้าฐานข้อมูลกลางบน Google Sheets</li><li>{{ic:layout-dashboard}}Dashboard ให้ผู้บริหารเห็นกำลังคนและยอดผลิตตั้งแต่เช้า</li><li>{{ic:scan-eye}}กล้องนับจำนวนชิ้นในถาดอัตโนมัติ</li><li>{{ic:tablet}}แท็บเล็ตจุดกลาง สำหรับพนักงานที่ไม่มีสมาร์ทโฟน</li></ul><div class="irn"><b>บทเรียน</b> เริ่มจากตัดงานคีย์ซ้ำ ไม่ต้องซื้อระบบใหญ่</div></div></div>
<div class="irf"><div><b>~185,400 บาท/ปี</b><span>ประมาณการผลประหยัด จาก OT + วัตถุดิบที่ผลิตเกิน + กระดาษ</span></div><div><b>120–130 คน</b><span>พนักงานใช้ระบบจริงภายในเดือนแรก</span></div><div><b>2 → 1 คน</b><span>เครื่องกวนไส้กึ่งอัตโนมัติ แทนการกวนมือ</span></div></div>
```

Call with: `src="รายงานฉบับสมบูรณ์ โครงการ IRTC 2569 (ผู้บรรยายเป็นหัวหน้าโครงการวิจัย) · ตัวเลขจากการวัดหลังติดตั้งช่วงแรก · ผลประหยัดรายปีเป็นประมาณการ", accent="#3B9EFF"`

## topic

**หน้าเรื่องย่อย (เครื่องมือ + เคสจริง + ภาพจำลอง)** · ใช้ซ้ำได้หลายหน้าติดกันสำหรับ "AI ช่วยอะไรได้อีก" ทุกหน้าโครงเดียวกัน

```html
<div class="hd"><h2>ให้ AI ช่วยคาดว่า <em>พรุ่งนี้ควรผลิตเท่าไร</em></h2></div>
<div class="tqw"><div class="tql"><div class="tqp"><small>ปัญหา</small><b>ผลิตมากไปของเหลือทิ้ง ผลิตน้อยไปของขาด</b></div>
<div class="tqs"><div class="tqb"><i></i><i></i><i></i><span>ตัวอย่างบนหน้าจอ · ข้อมูลตัวอย่าง</span></div><div class="tqg"><div class="tqc"><small>ข้อมูลที่ใส่</small><div class="tqk">ยอดขายขนมปัง 4 สัปดาห์</div><div class="tqbar"><u style="--v:55%"><em>จ</em></u><u style="--v:60%"><em>อ</em></u><u style="--v:58%"><em>พ</em></u><u style="--v:66%"><em>พฤ</em></u><u style="--v:92%"><em>ศ</em></u><u style="--v:80%"><em>ส</em></u><u style="--v:70%"><em>อา</em></u></div><div class="tqk">+ วันหยุด · โปรโมชัน · ของเหลือทิ้ง</div></div><div class="tqc"><small>AI คิดอย่างไร</small><ul class="tqu"><li>วันศุกร์ขายได้มากกว่าวันอื่นชัดเจน</li><li>ก่อนวันหยุดยาวยอดสูงขึ้น</li><li>โฮลวีทเหลือทิ้งบ่อยทุกวันจันทร์</li></ul></div><div class="tqc"><small>ผลลัพธ์</small><div class="tqk">แนะนำผลิตพรุ่งนี้ (ศุกร์)</div><div class="tqo"><span>ขนมปังนม</span><b>120</b></div><div class="tqo"><span>ครัวซองต์</span><b>45</b></div><div class="tqo"><span>โฮลวีท</span><b>30</b></div></div></div></div>
<div class="tqt">{{ic:wrench}}<span><b>ใช้อะไร</b> แนบไฟล์ยอดขายให้ ChatGPT / Gemini / Claude แล้วถามว่าพรุ่งนี้ควรผลิตเท่าไร · หรือใช้ Forecast Sheet ใน Excel</span></div></div>
<div class="tpc"><i class="mo-real">เคสจริง</i><span class="tpn">เบเกอรี่ครอบครัว 9 สาขา (เยอรมนี)</span><b>−35%</b><span class="tpb">ของเหลือทิ้ง · ข้อเสนอแนะราว 90% ใช้ได้โดยไม่ต้องแก้</span><em>เจ้าของร้านเล่า บนเว็บผู้ขาย (Foodforecast)</em></div></div>
```

## budget

**งบเท่าไร ทำอะไรได้** · 3 ระดับงบ ฟรี / หลักร้อย / หลักพัน ราคาจากหน้าราคาทางการ ระบุวันที่ดูราคา

```html
<div class="hd"><h2>งบเท่าไร <em>ทำอะไรได้</em></h2></div>
<div class="bgw"><div class="bgc">{{ic:gift}}<h3>ฟรี</h3><div class="bgi"><b>แชต AI แผนฟรี</b><span>ChatGPT · Gemini · Claude · เขียน แปล สรุป อ่านไฟล์ (มีโควตา)</span></div><div class="bgi"><b>คลังถามตอบจากเอกสารร้าน</b><span>Gemini Notebook · ฟรี 100 สมุด</span></div><div class="bgi"><b>บอตบนคอมพิวเตอร์</b><span>Power Automate Desktop · ฟรีบน Windows</span></div></div><div class="bgc">{{ic:coins}}<h3>หลักร้อยบาท / เดือน</h3><div class="bgi"><b>ให้ AI อ่านใบเสร็จ</b><span>เคสร้านไทย ราว 700 บาท/เดือน (Posttoday)</span></div><div class="bgi"><b>แอปจัดกะพนักงาน</b><span>Deputy · US$6.50/คน/เดือน มีจัดกะอัตโนมัติ</span></div></div><div class="bgc">{{ic:wallet}}<h3>หลักพันบาท / เดือน</h3><div class="bgi"><b>LINE OA แผน Basic</b><span>1,280 บาท/เดือน ไม่รวม VAT</span></div><div class="bgi"><b>Dashboard ที่แชร์ให้ทีม</b><span>Power BI Pro · US$14/คน/เดือน จ่ายรายปี</span></div><div class="bgi"><b>AI ใน Word / Excel</b><span>Copilot Business · US$21/คน/เดือน</span></div></div></div>
<div class="mech"><b>หลักคิด</b> เริ่มจากของฟรีกับงานเดียว จับเวลาก่อน–หลัง แล้วค่อยจ่ายเมื่อเห็นว่าคุ้ม</div>
```

Call with: `src="ราคาจากหน้าราคาทางการของแต่ละเครื่องมือ (12 พ.ย. 2569) · ราคาดอลลาร์ ราคาไทยอาจต่าง · ชื่อเครื่องมือเป็นตัวอย่าง ไม่ได้รับรอง"`

## start

**เริ่มพรุ่งนี้ + QR** · 3 ขั้นที่ทำได้ทันที + QR ไปหน้า handout (ต้องเปิดได้แบบสาธารณะ)

```html
<div class="hd"><h2>เริ่มพรุ่งนี้ <em>3 ขั้น</em></h2></div>
<div class="gtw"><div class="gts">
<div class="gtx"><i>1</i><div><b>เลือกงานที่เจ็บที่สุด 1 งาน</b><span>ทำซ้ำบ่อย · พึ่งคนเก่งคนเดียว · ผิดแล้วเสียหายไม่มาก · วัดผลได้</span></div></div>
<div class="gtx"><i>2</i><div><b>ลองแผนฟรีกับงานจริง 1 สัปดาห์</b><span>ไม่ใส่ชื่อ เบอร์ ที่อยู่ลูกค้าจริง</span></div></div>
<div class="gtx"><i>3</i><div><b>จับเวลาก่อน–หลัง แล้วค่อยตัดสินใจลงทุน</b><span>จดเวลาต่อชิ้นงาน และจำนวนที่ผิด</span></div></div></div>
<div class="gtq"><div class="qrb">{{qr:https://ลิงก์-handout}}
</div><b>สแกนรับ</b><span>เช็กลิสต์เลือกงานแรก + คำสั่ง AI พร้อมใช้ 5 แบบ</span></div></div>
```

## refs

**แหล่งอ้างอิง** · จัดกลุ่มตามหัวข้อ ชื่อผู้เผยแพร่ + ปี ไม่ใส่ URL ยาว

```html
<div class="hd"><h2>แหล่งอ้างอิง</h2></div>
<ol class="refs"><li><b>SME ไทยในภาพใหญ่</b><span>ธปท. สรุปสถานการณ์ SME ไทย Q3/2568, Q2/2569 (ข้อมูล สสว.)</span></li><li><b>ผู้ขายออนไลน์ไทยกับ AI</b><span>Lazada × Kantar ผ่าน THE STANDARD (13 เม.ย. 2568)</span></li><li><b>SME กับ Generative AI</b><span>OECD (2025) Generative AI and the SME Workforce</span></li><li><b>ที่ปรึกษา AI ผู้ประกอบการเคนยา</b><span>Otis et al. (2026) Management Science</span></li><li><b>เมนู AI ในร้าน</b><span>Katadata (2569); Philstar (2568); Marketeer (2569); Grab (2567); NSTDA (2566); กรมสรรพากร (2568)</span></li><li><b>Agent Skills</b><span>Anthropic (2568); agentskills.io</span></li><li><b>Gems / Notebook / Projects</b><span>Google (2568–69); Engadget (2568)</span></li><li><b>CT-scan ทุเรียน มทส.</b><span>เดลินิวส์ (11 มี.ค. 2568)</span></li><li><b>ระบุโรคข้าวจากรูปถ่าย</b><span>NSTDA (2 พ.ค. 2566)</span></li><li><b>เคส SME งานเอกสาร</b><span>Posttoday (18 ต.ค. 2569); Dext: Harvest Accounting case study (2564)</span></li><li><b>Power Automate / FlowAccount / PEAK</b><span>Microsoft Learn (2569); FlowAccount; PEAK (2569)</span></li><li><b>AI รวมข้อมูล · Dashboard</b><span>Marketing-Interactive (6 ก.ค. 2569); Microsoft, Google, OpenAI, Anthropic (2569)</span></li><li><b>AI ช่วยอะไรได้อีก</b><span>Foodforecast; วารสารพิกุล (2568); TJOR (2569); Meta (2569); NECTEC (2565); Fireflies (2569)</span></li></ol>
```

Call with: `src="ฉบับเต็มพร้อมลิงก์ขอได้จากผู้บรรยาย · ไอคอน: Lucide (ISC License) · โมเดล 3 มิติเป็นภาพแนวคิด", cls="static"`

## screen

**ภาพจำลองหน้าจอที่วนเอง (บอตทำงาน)** · watch a process happen; the list on the right highlights the current stage. Script: `screenFn` part of `assets/scenes/screen-and-vision.example.js`, added with `t.script(..., three=True)`. No clicks.

```html
<div class="hd"><h2>ดู <em>บอตทำงานแทนการคีย์</em> ทีละขั้น</h2></div>
<div class="bsw"><div class="bsh" id="botscreen"></div><ol class="bsl"><li data-bs="0">{{ic:mail}}<div><b>ดึงบิลจากอีเมล</b><span>บอต</span></div></li><li data-bs="1">{{ic:scan-text}}<div><b>AI อ่านบิล</b><span>AI</span></div></li><li data-bs="2">{{ic:keyboard}}<div><b>กรอกลงโปรแกรม</b><span>บอต</span></div></li><li data-bs="3">{{ic:scale}}<div><b>เทียบใบสั่งซื้อ</b><span>บอต</span></div></li><li data-bs="4">{{ic:user-round-check}}<div><b>ยอดไม่ตรง ส่งให้คนตรวจ</b><span>คน</span></div></li></ol></div>
```

Call with: `src="ภาพจำลอง · ข้อมูลบนหน้าจอเป็นข้อมูลตัวอย่าง · หน้าจอวนซ้ำเอง ไม่ต้องคลิก", accent="#7C6BFF"`

## vision

**ถ่ายรูปแล้วให้ AI คัด (ฉากวนเอง)** · phone over a crate → scan → pass / fail / unsure rings, plus two real cases below. Same script file (`#visionscene` part); change the fruit/crate meshes for other produce (leaves, parts, packages). No clicks.

```html
<div class="hd"><h2>เริ่มจากถ่ายรูปที่จุดรับของ <em>แล้วให้ AI ช่วยคัด</em></h2></div>
<div class="vzw"><div class="vzh" id="visionscene"><div class="vzt"><span data-vz="0">1 · ถ่ายรูปที่จุดรับของ</span><span data-vz="1">2 · AI ดูภาพทุกลูก</span><span data-vz="2">3 · คัดเป็น 3 กลุ่ม</span></div></div><div class="vzo"><div class="ok">{{ic:circle-check}}<b>ผ่าน</b><span>รับเข้า</span></div><div class="ng">{{ic:circle-x}}<b>ไม่ผ่าน</b><span>แยกออก</span></div><div class="hm">{{ic:circle-help}}<b>ไม่แน่ใจ</b><span>ส่งให้คนตรวจดู</span></div><p class="vzn2">{{ic:smartphone}} มือถือหรือกล้องตัวเดียว ไม่ต้องมีสายพาน · AI ดูตามเกณฑ์ที่คนตรวจสอนไว้</p></div></div>
<div class="vze"><div class="vzc"><i class="mo-real">ใช้ได้จริงแล้ว</i><b>ชาวนาถ่ายรูปใบข้าวส่งใน LINE</b><span>ระบบบอกโรคได้ 10 โรค ภายใน 3–5 วินาที · NECTEC ร่วมกับ ม.เกษตรศาสตร์</span><em>NSTDA (2 พ.ค. 2566)</em></div><div class="vzc"><i class="mo-idea">งานวิจัย · ยังเป็นต้นแบบ</i><b>เครื่องตรวจทุเรียนด้วย CT-scan ของ มทส.</b><span>แนวคิดเดียวกัน คือให้เครื่องดูแทนการสุ่มผ่า · ทีม รศ.ดร.ชาญชัย ทองโสภา</span><em>เดลินิวส์ (11 มี.ค. 2568)</em></div></div>
```

Call with: `accent="#3B9EFF"` and a label such as `concept="ภาพแนวคิด"` on the scene.
