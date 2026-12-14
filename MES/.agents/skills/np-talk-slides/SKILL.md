---
name: np-talk-slides
description: Slides for EXTERNAL talks by อ.ดร.ณัฐวัฒน์ พิณรัตน์ - an invited talk, keynote, seminar, open house, training or panel for business owners, SMEs, government agencies, industry or the public (not his own university classes). Builds one offline HTML deck in the dark-cover / white-page keynote style of the SME talk "ประยุกต์ใช้ AI ยกระดับการแข่งขันสำหรับ SMEs" (Nov 2026) - real-story opening, one running example, explainer animations, sourced numbers, QR handout - plus the speaker script and handout when wanted. Use it whenever he asks for slides for a talk outside class - "ทำสไลด์บรรยาย", "ได้รับเชิญเป็นวิทยากร", "สไลด์งานสัมมนา", "บรรยายพิเศษ", "keynote", "สไลด์ไปพูดที่ …", "สไลด์ให้ผู้ประกอบการ", "สไลด์อบรม SME", "งาน open house" - or revises such a deck or its script (including "ใส่ animation", "เลื่อนอธิบายให้เห็นภาพ", "ทำเป็นภาพเคลื่อนไหว"), even if he only says "ทำ slide" for an event. Course lectures go to np-lecture-slides or mecha-slides; executive/data reports go to np-lecture-slides briefing mode.
---

# NP Talk Slides

An external talk is won or lost in the first minute and remembered for one sentence. This skill
builds decks that open with a real story, follow one example place through the whole talk, prove
every number, and end with something the audience can do tomorrow. The style, the layouts and the
rules come from the SME talk delivered on 13 Nov 2026 and the speaker's corrections to it.

Paths are relative to this skill's base directory.

## What is in the skill

| File | Use |
|---|---|
| `scripts/talkkit.py` | Python builder: `Talk` (cover, slide, divider, statement, closing, build), icons, QR, CSS-3D helpers |
| `scripts/example_talk.py` | A 7-slide talk that builds and passes the check; copy it to start |
| `scripts/check_talk.py` | Screenshots every slide, reports overflow / JS errors / forbidden words, writes `contact.png` |
| `references/content-rules.md` | Audience, headlines, sources, privacy, story shape. **Read before writing any slide.** |
| `references/layouts.md` | 18 real layouts with HTML (hook, hero number, myths, criteria, cases, own project, budget, start + QR…) |
| `references/scenes-3d.md` | CSS-3D cover models, the shared Three.js story world, auto-playing screens |
| `references/explainer-animation.md` | Flat SVG pictures that move, one idea per click: storyboard, drawing style, motion vocabulary, pitfalls |
| `scripts/scene_examples.py` | Explainer-scene builders for stories, places and methods (problem story, era cards, zone flow, request/response, levels by scale, ladder, analogy tiers, responsibility grid, event scene, metric waterfall, bucket sort, artefact build, priority columns, principle examples, problem→fix pairs); also `ds()` and the shared outline CSS |
| `scripts/scenes_flow.py` · `scenes_structure.py` · `scenes_decide.py` | More builders by content shape: flows (round trip, layer build, tree propagation, gate filter, execution order, lanes compare, `note` strip) · structures and exchanges (linked tables, entity diagram, table split, all-or-nothing, sequence flow, pull vs push, retry lanes, hub routing, number line) · choices and artefacts (station journey, score matrix, time budget, gates open, summary sheet, task board, scored rubric) |
| `references/scene-calls.md` | One demo call of every builder (a neutral online-shop example), to see the shape of the arguments |
| `scripts/capture_steps.py` | Screenshots one slide after every click and at set times, plus a montage, to check motion |
| `references/script-and-handout.md` | Speaker script document, handout page + QR, pre-talk checklist |
| `assets/` | `talk.css`, `fonts.css` (IBM Plex Sans Thai, embedded), `runtime.js`, `three.r149.min.js`, `icons.json`, `scenes/*.example.js` |

## 1. Collect the brief (one round of questions)

Ask only for what the request does not already give:
- Event name, date, time slot and venue; who the audience is; the title the organiser announced
- Length (default 60 min = ~50 speaking + 10 Q&A) and what the speakers before and after cover
- What the audience should do after the talk (the "start tomorrow" slide is built from it)
- The speaker's own projects or data to feature, and anything that must stay confidential
  (client names → the `forbid` list, see content-rules §4)
- Anything the organiser does not want (topics, live demos, audience participation)

## 2. Find the material

Real, recent, close-to-home cases decide whether the audience believes the talk. Thai first, then
ASEAN, then elsewhere; the audience's size and sector. If the `use-case-finder` skill or subagents are
available, use them for the search and an independent fact-check; otherwise search and verify yourself.
Keep a facts file in `work/facts.md`: claim · number · source · date · exact quote · link. Files the
speaker points to (project reports on Drive, past decks) come first: his own project is the strongest
story in the talk.

## 3. Outline and get an OK

Follow the story shape in content-rules §5. Show a table: no · layout (from `layouts.md`) · headline
as he would say it · source or label · **ภาพเคลื่อนไหว** (the explainer pattern from
`explainer-animation.md` §2, e.g. "problem story", "computing a metric", or "static"). Wait for his OK when he is present; he corrects headlines and
order here, which is far cheaper than after the build. No agenda slide, no learning-outcome slide.

## 4. Build

Work in a `work/` folder next to where the deck will be saved. Copy `scripts/example_talk.py` to
`work/talk.py` and set `SKILL_SCRIPTS` at its top to the absolute path of this skill's `scripts/`
folder (the base directory shown when the skill loaded + `/scripts`). Then write the talk:

```python
t = Talk(title=..., event=..., date="13 พ.ย. 2569", speaker="ทีมวิทยากร SNC / MES",
         affiliation="SNC Former · Smart Factory & Digital Transformation",
         accent="#F5A524")
t.cover(kicker, title, sub=None, art="", notes="", steps=False)
t.slide(body_html, notes="", src=None, concept=None, steps=False, dark=False, cls="", accent=None)
#   body_html usually starts with t.head(headline); cls="static" for reference-only pages
t.divider(no, title, sub="", icon="sparkles", notes="", accent=None)
t.statement(label, quote, icon="quote", notes="", accent=None)
t.closing(kicker, title, art="", extra="", notes="", steps=False, accent=None)
t.css(".q7w{...}")            # extra CSS for new layouts
t.script(js, three=True)       # scene scripts (Three.js is embedded only when used)
t.build("../<Event>-talk_<short-title>.html", forbid=[...client names, e-mail...])
```
The build fails on a forbidden word, an unknown icon name or unbalanced CSS braces. It needs the
network once on a new machine: Lucide icons beyond the bundled set come from the npm registry, and
`{{qr:}}` installs the `segno` package (both cached under `~/.cache/np-talk`).
- Page anatomy (every content slide, built in): **headline only**, one line, with a rule and a short
  accent bar under it: no sub-heading / kicker (`t.head(kicker, title)` from old scripts drops the
  kicker, so fold the key term it carried into the headline: "Box Model ทุกอย่างบนหน้าเว็บคือกล่องสี่ชั้น",
  "MoSCoW ตัดสินว่า…"). At the foot, a hairline separates the content from the **footnote zone**:
  the source line with a "ที่มา" label on the left (one line), the `concept=` label as a pill on the
  right, and the small footer under it with the page number as **"n / N"** (also on dark pages).
  Content must end above the hairline; `check_talk.py` reports what runs into it, a source line that
  does not fit its one line, a headline that wraps and any leftover `.kk`.
- Pick layouts from `references/layouts.md` and change only the text. For a page none of them fits,
  write new HTML and add its CSS with `t.css("...")`, every class prefixed with a short unique code
  (`.q7w`, `.q7c`) so it cannot clash with `talk.css`. Reuse the tokens: `var(--pc)` accent,
  `var(--soft)`, `var(--muted)`, `var(--line)`, radius 20–26 px, body text 19–24 px, never below 16 px.
- Colour: one accent per Part (amber `#F5A524`, teal `#17C3A5`, violet `#7C6BFF`, blue `#3B9EFF`):
  pass the same `accent=` to the Part's divider and to each of its slides. Cover, dividers, statement
  and closing are dark.
- Colour theme: default is the SME-talk look above. `Talk(..., theme="electric")` gives Black #111111 ·
  Graphite #4A4A4A · Electric Yellow #FFD60A with one accent for the whole deck: yellow is used as a
  fill and as a highlighter behind black text on white slides, never as text on white (too faint).
  Red and green keep their meaning (wrong/right). Use it when he asks for this palette or a
  black-and-yellow look; in your own new CSS follow the same rule.
- Short slots (20–30 min) and talks without an own project: content-rules §5 says what to drop.
- Icons: `{{ic:name}}` with Lucide names (lucide.dev). One functional icon per card or step.
- Speaker notes (`notes=`) hold the full sources, exact quotes, caveats and the bridge sentence to the
  next slide ("ประโยคส่งต่อ: …"). The audience never sees them, so put the detail there, not on the slide.
- Takeaway bar `.mech`: on about 1 slide in 8 at most, never as a habit at the foot of every page
  (content-rules §2). The other slides' summary sentence goes in `notes=` as "ประโยคสรุปให้พูด: …".
- The deck must also run inside the Claude preview (a sandboxed `about:srcdoc` iframe), where
  `history`, `localStorage`, `sessionStorage`, the clipboard and fullscreen throw. `runtime.js` wraps
  these in `safe()`; scene scripts you write must do the same (`try{…}catch(e){}`) or skip them.
  `check_talk.py` loads the deck that way and reports any error as `ERROR js: [sandboxed preview]`.
- 3D and moving scenes: see `references/scenes-3d.md`; those slides use `steps=True`.
- Illustrated explainer animation (flat SVG drawings that move, one idea per click): for a story,
  flow, process or before/after that the audience should *see happen*, a metric they must be able to
  compute, a method they must apply, or an abstract idea that needs an everyday picture.
  `references/explainer-animation.md` says which slides get one (§1), which picture fits which kind
  of content (§2, a catalogue of patterns by content shape, each with a builder; a list of principles always gets an example per item) and the output format (§3); storyboard
  the clicks first, then build; working builders are in `scripts/scene_examples.py` and `scripts/scenes_*.py`
  and `scripts/capture_steps.py` screenshots every click to check the motion. Use it on the slides
  that move (the opening story, data flows, architecture, request/response), not on lists or tables.
  When he asks for "animation", "ภาพเคลื่อนไหว", "เลื่อนอธิบายให้เห็นภาพ" or "ทำเป็นภาพตัวอย่าง",
  this is what he means. Other text slides get no click steps unless he asks.
- Going deeper (training sessions, when he asks for "เนื้อหาเชิงลึก" or the audience must *do* the
  thing afterwards): add worked-example slides, not more definition cards. A metric is computed step
  by step on the talk's own example and lands on a number that already appears elsewhere in the deck
  (a waterfall ending at the dashboard's figure); a method is shown being used on that example (a
  requirement written, questioned, given acceptance criteria, then linked to the step that uses it).
  Every concept slide passes the depth review (content-rules §7): where it is in the running
  example, the number with its source, the real artefact (request text, table columns, form), and
  what goes wrong without it. Principle cards carry a line with the buildable rule and its number.
  See content-rules §7 and the deep-content builders in `scripts/scene_examples.py`.
- A series of decks on one subject: one running example and one set of names (ids, tables, columns,
  people, rules, headline numbers) across every deck; search for old spellings after each deck is
  built. An assessment or project session gets usable artefacts (timetable, scored example,
  Definition of Done, rubric summing to 100). See content-rules §7.
- Name the file `<Event>-talk_<short-english-title>.html` in the session's output folder.

## 5. Check (repeat until clean)

```bash
python3 scripts/check_talk.py <deck>.html --out work/check --forbid work/forbid.txt
```
Fix every ERROR. Then open `work/check/contact.png` and every slide whose layout is new: Thai tone
marks colliding, a card much taller than its neighbours, a half-empty page, labels on top of a 3D model.
Re-read content-rules §2–4 against the deck text: plain headlines, short source lines, one
"estimate" per estimate, labels on invented content, no anonymisation notes, no names from `forbid`.
Fix by shortening text or splitting the slide, never by shrinking the font.

## 6. Deliver

Send the HTML. Reply briefly in Thai: slide count and the Parts with their timing; which slides wait
for a click and which play by themselves; what is labelled as invented; anything still unsourced.
Then offer the speaker script and the handout (`references/script-and-handout.md`) and give the
pre-talk checklist from that file (share the handout publicly, test the QR logged out, run the deck
on the presentation machine).

## Revising

Keep `work/talk.py`, rebuild and re-check after each change. When he corrects wording on one slide,
look for the same pattern in every other slide, in the notes and in the script, and fix them all in
the same pass (content-rules §8); tell him how many places changed. If `work/talk.py` is lost but the
HTML exists, the slides are the `<section>` elements inside `#stage` and the talk's extra CSS is at the
end of the `<style>` block: recover them into a new `talk.py`.
