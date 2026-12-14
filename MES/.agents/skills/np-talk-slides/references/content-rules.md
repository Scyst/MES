# Content rules for external talks

These come from the speaker's own corrections while building the SME talk (Nov 2026). Each rule has
the reason, so you can apply it to talks on other topics.

## 1. Audience and tone

- The audience is not a class: business owners, staff, officials, the public at an open house or
  seminar. They came for ideas they can use on Monday. They did not come to be tested.
- **No questions to the audience** on slides or in the script: no "ยกมือ", no quiz, no "ลองคิดดูว่า…".
  The speaker found them unsuitable for this kind of event. Rhetorical set-ups are fine when the
  speaker answers them at once ("ทำไมใช้แล้วไม่ได้ผล → หน้าถัดไป").
- Stay at the level of *what it does for the business*. Name tools as examples, but do not explain
  settings, prompts syntax, APIs or model internals. A 1-line "how to start" is enough.
- Examples must be the audience's size and kind: SME examples for an SME talk. A big-company case is
  allowed only when nothing smaller exists, and then its scope is said in a few words ("บริษัทใหญ่").
- Leave out what the organiser gave to other speakers (e.g. funding schemes, when another session
  covers them). Ask for the programme.

## 2. Headlines

- Write the sentence the speaker would actually say, in plain spoken Thai. One `<em>` phrase carries
  the point. Good: "บิลหนึ่งใบต้องผ่านมือคน <em>ถึงหกรอบ</em>", "งบเท่าไร <em>ทำอะไรได้</em>".
- Avoid words that sound machine-written or like marketing: ปลดล็อก, พลิกโฉม, ยกระดับสู่, ขับเคลื่อน,
  ทรานส์ฟอร์ม, ครบวงจร, อย่างไร้รอยต่อ, "X: Y" colon titles, English buzzwords where Thai works.
- Takeaway bar (`.mech`, the grey strip with an accent edge under the content): **not on every slide.**
  Use it on about 1 slide in 8, only where that one sentence is the point the audience must leave with:
  the problem the whole talk solves, a principle they must not break, the deliverable of an activity.
  On every other slide the headline already carries the point; put the summary sentence in the speaker
  notes as "ประโยคสรุปให้พูด: …" so the speaker says it instead of the slide showing it twice.
  `check_talk.py` warns when the deck has more than that.
- **No sub-heading.** The page has the headline only (one line, ≤ ~40 Thai characters with the
  `<em>` part), so it reads at a glance. What a kicker used to say goes elsewhere: a key term
  (a standard, a metric, a method name) into the headline itself; "เรื่องจริง", "ข้อมูลตัวอย่าง",
  "ภาพแนวคิด" into `concept=`; "ข้อมูล ณ <date>" into `src=`; the kind of page into the notes.

## 3. Numbers and sources

- Every number on a slide has a source you have read: publisher + date. Never invent a number, a
  date or a case result. If a number is needed and none is found, say so to the speaker.
- Put the source line in `src=` and keep it short: **publisher (date)**, one line in the footnote zone (the "ที่มา" label is added by the CSS; do not write it). The full citation, the
  exact quote, who estimated it and any caveat go in the speaker notes, which only the speaker sees.
- An estimate is said as an estimate **once**, in the natural sentence ("ประมาณการไว้ราว 185,400 บาทต่อปี"),
  not repeated in a second sentence and not in the source line too.
- Do not pile meta-caveats onto real stories. The speaker removed lines like "ตัวเลขนี้เป็นการประเมิน
  ของผู้เล่า และข่าวไม่ได้ระบุชื่อร้าน", "ข้อมูลจาก <X> ฉบับวันที่ …", "ตัวเลขนี้เป็นของ Grab",
  "เผยแพร่โดยผู้ขายเครื่องมือ" as *over-information*. Keep a scope note only when leaving it out
  would mislead (e.g. survey of 7 countries without Thailand → "OECD (2025) · 7 ประเทศ ไม่มีไทย").
- Prefer Thai cases, then ASEAN, then elsewhere. Recent (last 2–3 years) beats famous.
- Prices: from the official pricing page, with "ข้อมูล ณ <date>" in the source line; say a dollar price may
  differ in Thailand.

## 4. Invented content and real projects

- Anything invented carries a small label (`concept=`): **ภาพแนวคิด** (a diagram or picture of an idea),
  **ข้อมูลตัวอย่าง** (numbers on a mock screen), **สถานการณ์ตัวอย่าง** (an invented shop or person).
- Real stories carry no such label and no apology. The speaker said "ไม่ต้องบอกเป็นสมมุติ" about a real
  project slide that announced it was anonymised.
- The speaker's own projects (e.g. IRTC, consulting) are the strongest material. Tell them as
  "เรื่องจริง · โครงการ <scheme> <year> ที่ผู้บรรยายทำ", with before/after measured numbers.
- **Privacy (PDPA):** never show or say the company's name, brand, staff names, address, phone,
  e-mail or registration number, and do not announce that you are hiding them ("ไม่เปิดชื่อกิจการ").
  Describe the business by kind and size ("SME อาหารแปรรูป พนักงานราว 130 คน") and drop details
  that identify it (a city plus a signature product can be enough to identify a firm). Put every
  identifying word in the `forbid=` list of `t.build()` and in `--forbid` of the checker, so a slip fails
  the build. Notes are inside the HTML file too, so they must be clean as well.
- Never put the speaker's e-mail or phone on slides unless asked.

## 5. Story shape (60-minute slot)

Speak about 50 minutes and leave about 10 for Q&A or a late start: roughly 35–40 slides.

1. Cover (dark, 3D art) · 2. A real story that opens the talk (before → after, big numbers)
2. The big picture in 1–2 numbers · why people try and fail (3–5 reasons with evidence) · common myths
3. One example place used through the whole talk (an invented shop/factory, labelled), with 3 everyday
   scenes = the problems. Each Part solves one scene and returns to the same place.
4. Per Part: divider → the idea → a moving 3D/scene slide → 1–2 real cases → how to start
5. The speaker's own real project
6. "AI ช่วยงานอื่นได้อีก" pages: same layout repeated (`topic` in the catalog)
7. Budget tiers · start tomorrow in 3 steps + QR to a handout · one-sentence statement · references · closing

No agenda slide and no learning-outcome slide: the first slide after the cover is the opening story.

**Shorter slots** (about 1 slide per 1.5–2 minutes of speaking):
- 30 min (~15–18 slides): cover, opening story, 1 big-picture number, the example place with 2 scenes,
  2 Parts (divider, idea, one case each), own project if relevant, start tomorrow + QR, closing.
- 20 min (~10–12 slides): cover, opening story, the example place, 2 short Parts, start tomorrow + QR,
  closing. Drop budget, myths, statement and the references slide; put the sources in one line on the
  closing slide and in full in the notes.
- 10 min or a panel opener (~5–6 slides): cover, opening story, one idea with one case, one action, closing.

**No own project on the topic:** leave that slide out; a strong Thai case told in the same before/after
form takes its place. Do not stretch an unrelated project to fit.

**No real case at the audience's size:** say so to the speaker. On the slide, show the idea as a mock
labelled ข้อมูลตัวอย่าง with no result numbers, or use the closest real case with its scope said in a
few words. Never fill the gap with an invented result.

## 6. Motion

- Click-to-reveal on 3D scenes and on illustrated explainer scenes (`references/explainer-animation.md`),
  where each click adds one part of a picture the speaker explains. Plain text (bullets, tables,
  definitions) appears all at once, so the speaker never has to remember a hidden bullet, unless the
  speaker asks for step reveals; then each click shows a whole card or row, never half a sentence.
- Every slide with clicks says in its notes what each click does ("คลิก 1 … · คลิก 2 …").
- Auto-playing scenes say so in the source line ("หน้าจอวนซ้ำเอง ไม่ต้องคลิก") so the speaker does not click.

## 7. Going deeper (training audiences)

When the audience must use the idea after the talk (trainers, engineers, staff in a training), one
definition slide is not enough. Add a worked example right after the concept, built on the talk's own
running example, and animate it so each click is one step of the reasoning:

- **A metric** (lead time, defect rate, availability, ROI, cost per order): start from the raw inputs
  as chips ("ข้อมูลตัวอย่าง 1 สัปดาห์: …"), remove one loss or add one factor per click, show the
  formula with the numbers, and check it back a second way. Make the result the same number that
  appears on another slide (a dashboard, the opening story), so the deck agrees with itself. If the
  metric has categories of causes, a following slide sorts the causes into them and says **where each
  category's data comes from**: that links the theory to the system or process being discussed.
- **A method** (a requirement format, a test design, prioritisation, a checklist): use it on the
  example in front of them, including the part people forget (the purpose clause, the edge case found
  by asking, what is left out this time, the effort limit), and say which later step consumes its
  output.
- **A quality list** (dimensions, failure modes): one click per item, the problem as it looks today
  (circled on the paper or screen) next to how the design prevents it.
- **A list of principles never stands alone.** Heuristics, design or safety rules: each item shows
  one example on the talk's own example and what goes wrong without it; at most 5–6 per slide. A slide
  with only the names is not finished.
- Cite the origin of each method or metric (author and year, or the standard and its number);
  invented numbers get `concept="ข้อมูลตัวอย่าง"`; the notes carry every click, the question to ask
  the room, and the exercise that applies it to their own workplace.

### Depth review: run it on every concept slide before delivering

"ลงรายละเอียด" means each concept slide answers these four, on the slide or in the notes. A slide
that answers none is a definition card: deepen it or cut it.

| Question | What it looks like on the slide | Example (a small online shop as the running example) |
|---|---|---|
| **Where is it in our example?** | a column or line "ในตัวอย่างเรา …" next to the general idea | buy / low-code / build: "a ready-made shop platform · a form + spreadsheet tool · our own web app" |
| **What is the number?** | a threshold, a target or a limit, with the standard or study it comes from | "เป้าแตะอย่างน้อย 44×44 px (WCAG 2.2, 2.5.5)", "คอนทราสต์ 4.5:1 (WCAG 1.4.3)", "เปิดหน้าภายใน 2.5 วินาที (Core Web Vitals, LCP)" |
| **What does the real artefact look like?** | the thing itself, not a description: the request and response text, the table columns, the form, the rule, the document | `POST /api/orders` + JSON + `201 Created`; `orders(id, customer_id, created_at, total, status)` |
| **What goes wrong without it?** | a red "ถ้าไม่มี …" line, or the failure told as a moment at work | "กดแล้วเงียบ ลูกค้ากดซ้ำ ได้คำสั่งซื้อซ้ำ" |

- A table of characteristics gets a third column that turns each row into the example ("ลักษณะ · ในตัวอย่างเราหมายถึง · คำที่ใช้").
- A layer or tier diagram gets one slide where each layer lists what it really holds in the example (the screen, the rules with their numbers, the tables).
- A model of options or vendors gets a row of real products under each column.
- Invented targets get `concept="ข้อมูลตัวอย่าง"`; standards are cited by number.
- When he says the deck is shallow ("มันต้องลงรายละเอียด"), audit every concept slide with this table, list the gaps, then fix them all in one round; do not just add more slides of definitions.
- Detail lines that are not takeaways ("ถ้าไม่มี …", "ตัวเลข …", "ในตัวอย่างเรา …") go in a slim strip under the body (`note(label, text, tone)` in `scripts/scenes_flow.py`), not in a takeaway bar.

### A series of decks (several sessions on one subject)

- **One running example, one set of names, across every deck.** Fix them in the first deck and
  reuse them verbatim: the example's ids, people, places, file / table / column names, rules and the
  headline numbers. After building each deck, search all scripts for old or variant spellings and
  fix them, so no two decks disagree.
- Each deck opens with where it sits in the whole (a strip of the parts) and ends with the bridge to
  the next one; a closing review follows one item of the example through every part with the real
  artefact at each stop.
- Practice blocks state "ผ่านเมื่อ …" for every task (what the trainer checks) and the learning
  outcome it serves.

### Assessment, workshop or project session

Make everything a facilitator can use as is: a timetable with real times and the output due at each
block; the choice of a topic shown as a worked, scored example (candidates × criteria, a selection
rule); deliverables as a Definition of Done (file, format, minimum content); the rubric as criteria ×
4 levels with descriptors and weights that sum to 100 and a pass line, plus one sample scored with
it; a presentation as minutes per part; teamwork as a real board (with a work-in-progress limit);
anything that goes live afterwards as gates with owners and checks.

## 8. After any change

When slides move, are cut or renamed, update: the speaker-note bridges ("ประโยคส่งต่อ") of the slides
before and after, the script document, the references slide, and any "หน้าถัดไป" pointers.
Search the notes for content that no longer exists (an old Part, a removed case, an old time slot).
