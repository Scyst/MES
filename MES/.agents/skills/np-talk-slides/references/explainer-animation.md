# Illustrated explainer animation (flat SVG pictures that move, one idea per click)

For slides the speaker wants to "เลื่อนอธิบายให้เห็นภาพ" instead of text cards. The test of a good
one: with the sound off, someone watching the clicks can retell the story. Working builders are in
`scripts/scene_examples.py`, `scripts/scenes_flow.py`, `scripts/scenes_structure.py` and
`scripts/scenes_decide.py`; one demo call of each is in `references/scene-calls.md`.

## 1. Which slides get one

Decide per slide while writing the outline (SKILL.md step 3), not after the build. Ask three questions
about what the slide has to make the audience understand:

1. **Does something happen in time or move in space?** A document passes from person to person, a
   request goes to a server and back, data rises through levels, eras follow each other.
2. **Must they follow reasoning step by step, or be able to do it afterwards?** A metric is computed
   from raw numbers, a requirement is written and then tested, a list is prioritised, options are scored.
3. **Is the idea abstract, with no object to point at?** Layered architecture, service models, a
   protocol: draw an everyday place or object that behaves the same way.

Yes to any → an explainer scene, in the pattern from the table below. No to all → the slide stays
static: definitions, glossaries, comparison tables, learning outcomes, references, a page whose point
is one number.

**A list of principles the audience must apply is not a static list.** Design heuristics, safety
rules, coding conventions, quality criteria: titles alone are forgotten and cannot be used. Each item
gets one concrete example on the talk's own running example (a mini screen, a form, a photo-like
drawing of the situation) and one line on what goes wrong without it, one item per click, at most 5–6
per slide. Rough share in a training deck: a third to a half of the content slides; fewer in a
keynote (the opening story, one flow picture, the payoff).

## 2. Pattern catalogue: what kind of slide → what picture

Pick the row whose **content shape** matches; the builder is starting code (copy it into the talk's
script, redraw the objects for the talk's own example, change every word). Module: `SE` =
`scene_examples.py`, `FL` = `scenes_flow.py`, `ST` = `scenes_structure.py`, `DE` = `scenes_decide.py`.

**Stories and places**

| Content shape (signs in the outline) | Picture format | Clicks | Builder |
|---|---|---|---|
| **Problem story**: a document / order / request passes through people and takes too long | 3 scenes side by side, a traveller flies between them, a time bar under them; last click = the contrast (one arc, the middle scene greys out) | 4 | SE `problem_story` |
| **Eras / generations / versions** | one picture card per era, each with its own small loop | 3–5 | SE `era_cards` |
| **Flow across zones**: source → transport → store → display | full-width band, tinted zone panels with pill labels, one packet travelling that changes form on its way | 5 | SE `zone_flow` |
| **Levels that differ in scale**: org levels, time horizons, planning levels | cross-section, one row per level with its own scene and a clock turning at that level's speed; last click data rises (fewer, bigger dots higher up) | 4–6 | SE `levels_scale` |
| **Transformation ladder**: data → information → knowledge → decision, raw → refined | cards as a staircase, each with a small working picture | 4 | SE `ladder` |
| **Abstract architecture** with layers that hand work to each other | an everyday place (restaurant: front room / kitchen / store room), an order runs through; last click new channels reuse the same kitchen | 4 | SE `analogy_tiers` |
| **Who-does-what split**: service models, RACI, outsourcing levels | pictures above a responsibility grid, one column per click, a row of real examples under it | 4 | SE `responsibility_grid` |
| **A system's behaviour in operation**: deploy, fail, recover, scale | one scene, one event per click with a caption list | 5 | SE `event_scene` |
| **One item through the whole system** (a review, a recap) | a strip of stations, each showing the real artefact at that stop, a token carrying the item | 4–6 | DE `station_journey` |

**Flows and exchanges**

| Content shape | Picture format | Clicks | Builder |
|---|---|---|---|
| **Request / response** between two parties | device left, server right, request pill out, server blinks, response back, list fills; one loop | 4 | SE `request_response` |
| **A round trip with several hops**: page load, a lookup then a request | parties in one strip; click by click each hop's pill travels; step cards under it with real values and the target | 4–5 | FL `round_trip` |
| **A message exchange over time**: login → token → use → expiry, handshake, approval | sequence diagram (two lifelines), messages one per click, the artefact decoded beside it | 4 | ST `sequence_flow` |
| **Checks at several gates**: validation layers, defence in depth, QC stations | gates on a lane; several items travel, each stopped at a different gate with the real error text, the good one passes | 4 | FL `gate_filter` |
| **Something propagating through a tree**: event bubbling, an approval chain, inheritance | a small tree; a token climbs from the leaf to the one handler; a node added later still works | 4 | FL `tree_propagation` |
| **Order of execution / scheduling**: queues, priorities, a scheduler | a puzzle on the left ("what happens first?"), tokens move between areas and queues; the output fills line by line | 5 | FL `execution_order` |
| **Alternatives compared over time**: pull vs push, batch vs stream, policies | one lane per option on a shared time axis, the same event happening; delay and counts at the end of each lane | 3 | FL `lanes_compare` · ST `pull_vs_push` |
| **Failures handled safely**: timeout, retry, backoff, duplicate protection | two lanes: without protection the retry makes a duplicate; with it the first result comes back; rule cards | 3 | ST `retry_lanes` |
| **All-or-nothing work**: a transaction, a multi-step order, a saga | two lanes of the same steps: one completes, the other fails mid-way and rolls back; the result under each | 4 | ST `all_or_nothing` |
| **Publish / subscribe, a hub in the middle**: message broker, dispatcher, mailing list | sender → hub → receivers; a filter decides who receives (✓ / greyed out); rule cards | 4 | ST `hub_routing` |

**Structures and numbers**

| Content shape | Picture format | Clicks | Builder |
|---|---|---|---|
| **A layered size or box**: box model, an envelope, packaging layers | one real object built layer by layer, then the size worked out two ways | 4–5 | FL `layer_build` |
| **Rows linked by keys**: references between tables or lists | two real tables; a row's key draws a line to its parent row; an orphan key turns red and is refused | 3 | ST `linked_tables` · `entity_diagram` (static) |
| **One table becoming several**: normalising, splitting a spreadsheet | the messy table with repeated values highlighted, splitting into tables one step per click | 3 | ST `table_split` |
| **Values on a range**: limits, thresholds, boundary tests, grades | a number line with the valid range, points dropping in, a table filling with pass/fail | 3 | ST `number_line` |
| **Computing a metric**: yield, lead time, availability, ROI, cost per unit | input chips + waterfall rows on one scale: each click removes one loss; last click the formula, the result and a check the other way | 4 | SE `metric_waterfall` |
| **Classifying causes into buckets**: loss categories, Pareto groups | one bin per bucket with its causes, tiles falling in; last click where each bucket's data comes from | 4 | SE `bucket_sort` |

**Methods, choices and artefacts**

| Content shape | Picture format | Clicks | Builder |
|---|---|---|---|
| **A method producing an artefact**: user story, test case, SOP step, brief | the artefact on a card that writes itself, a conversation, the second artefact flips in beside it, the edge case, the quality check | 4 | SE `artefact_build` |
| **Prioritising / sorting**: must/should/could, impact–effort, triage | labelled columns; cards drop in one column per click; a stacked effort bar grows with a limit line | 4 | SE `priority_columns` |
| **Choosing among candidates by criteria**: problems, vendors, options | a scoring matrix; scores fill one criterion per click, totals count up, the winner is marked with the selection rule | 4 | DE `score_matrix` |
| **A time budget**: a pitch, a meeting, a session | a timeline bar filling part by part with minutes, what to say in each part under it | 4–5 | DE `time_budget` |
| **Approval / release gates**: stage-gate, go-live, sign-off | barriers that open one per click, each with owner and checks; the item passes | 4–5 | DE `gates_open` |
| **Principles / heuristics / rules to apply** | one card per principle: a mini screen of the running example doing it with one small one-shot, a red "ถ้าไม่มี …" line, a green line with the buildable rule and its number. `cols=5`: 5 per slide; `cols=3`: 6 per slide, screen left, text right; any other `cols` sets the grid (e.g. 4 screen states) | 4–6 | SE `principle_examples` |
| **Screen or process states**: loading / empty / error / success, order statuses | `principle_examples(items, cols=4)`, one mini screen per state | 4 | SE `principle_examples` |
| **Quality dimensions / failure modes with fixes** | grid of pairs: the problem on today's paper or screen gets circled, the fix slides in with ✓ | 4–6 | SE `problem_fix_pairs` |
| **A filled artefact to copy**: one-page summary, scored rubric, task board | static or step-revealed: `summary_sheet`, `scored_rubric` (criteria × levels, weights summing to 100, pass line), `task_board` (columns with a WIP limit) | 0–3 | DE |
| **A detail line under any body** | slim strip `note(label, text, tone)`: tone `miss` = ถ้าไม่มี, `num` = the number to meet, `do` = how our example does it | – | FL `note` |

Pictures: every builder that draws takes its pictures as a parameter (`pics=`, an SVG/HTML string
per item); `icon_tile(icon, caption)` in `scene_examples.py` is the neutral default (an icon on a tile).
Redraw real objects for the talk whenever one exists.

Not in the table? Combine the moves in §7 for the shape you have, and keep the format rules in §3.

## 3. Output format

- Part of the same single, offline HTML deck: no video, GIF, Lottie, canvas library, web font or
  external image. Pictures are **inline SVG** drawn by hand in the builder; captions, cards and
  numbers are **HTML** under or beside the picture; motion is **CSS** (`@keyframes`, plus
  `<animateMotion>` inside SVG). Three.js 3D scenes are a different kind, see `scenes-3d.md`.
- One builder function per pattern returns the slide body:
  `<div class="PFX…" data-scene="name">` … `</div>`. Its CSS goes in once with `t.css(CSS)`; every
  class carries a short prefix unique to that scene module.
- Clicks: `data-s="n"` on **wrappers** (scene, row, card slot); the slide is added with
  `t.slide(t.head(headline) + body, src=…, concept=…, notes=…, steps=True)`.
- Speaker notes: "คลิก 1 … · คลิก 2 …", what to say at each click, the question to ask the room,
  "ประโยคสรุปให้พูด: …".
- Sizes: one `viewBox` per scene (≈ 400×200 for a third of the width, 320×190 a quarter, 240×150 a
  fifth, 1420×330 full width), `width:100%`; the per-slide zoom then fills the space above the
  footnote zone.
- `?all` (print, screenshots) shows the final state of every click: the last frame must tell the
  whole story on its own.

## 4. Workflow

1. Outline table (SKILL.md step 3): add a column **ภาพเคลื่อนไหว** with the pattern name from §2 or
   "static", so the speaker sees and approves which slides move before anything is built.
2. Storyboard each moving slide (§5): one row per click.
3. Copy the builder, redraw the objects for this talk's example, keep the class prefix unique.
4. Build, run `check_talk.py`, then `capture_steps.py deck.html N --times 0.8 3` for every moving
   slide and look at the montage (§8, last rule).

## 5. Storyboard first (before any drawing)

Write a small table for the slide, and put it, shortened, in `notes=` as "คลิก 1 … · คลิก 2 …".
Example for a problem story about an order that is handled on paper:

| Click | What appears | What moves | What the speaker says |
|---|---|---|---|
| 1 | Scene 1: the customer's chat | a message pops, the staff member writes the order on paper | "ลูกค้าสั่งทางแชต 10:42 พนักงานจดลงกระดาษ" |
| 2 | Scene 2: the back office | the paper flies over, cells fill, two turn red | "ตอนเย็นอีกคนคีย์ซ้ำลงไฟล์" |
| 3 | Scene 3: the owner | the report flies over, bars grow, the calendar flips to Friday | "เจ้าของเห็นยอดวันศุกร์" |
| 4 | The contrast | one arc customer → owner, scene 2 greys out, "ไม่ต้องคีย์ซ้ำ" | "ถ้ามีระบบ" |

Rules: 3–6 clicks. One click = one idea the speaker says in one breath. The **last click is the
payoff** (the contrast, the fix, the principle). Real objects the audience recognises (paper slip,
phone, laptop, server, calendar, shelf), never abstract boxes, when a real object exists.
Keep a time bar or caption cards under the picture if they carry the numbers; cut the prose in the
cards to one short line, because the picture now tells the story.

Two more kinds of picture work well:

- **An everyday analogy drawn as a place** when the idea is abstract: layered architecture as a
  restaurant (front room = screen, kitchen = rules, store room = data); service models as pizza made
  at home / take-and-bake / delivery / dine-out over a responsibility grid. Credit a known analogy in
  the source line.
- **A cross-section with a clock per level** when levels differ by time scale (the clock on the
  lowest level turns in half a second, the top level barely moves), and a last click that sends data
  up (fewer, bigger dots higher up = summarised).

## 6. Drawing style

- Flat SVG, one `viewBox` per scene. Width `100%`, height auto.
- Outline `#111214` 2.5 px, round joins (a shared outline class). Fills: soft greys
  `#E3E5EA #F1F2F4 #A5A6AD`, skin `#F2C9A0`, paper `#fff`. The Part accent `var(--pc)` only on the
  thing that matters (the item travelling, the new system). Red `#E03131` = problem / stopped,
  green `#2F9E44` = OK / running. `fill="var(--pc)"` works as an SVG attribute.
- People: a circle head and a rounded-rectangle body, no faces. A hat, apron or tie says the role.
- Text inside the picture only for labels that are part of the scene (a time, a file name, a short
  question), ≥ 13 px in viewBox units. Explanations go in HTML under the picture.
- A scene band can say where it happens: tinted background panels with a pill label and a dashed
  pill on the boundary.

## 7. Motion vocabulary

All CSS goes into `t.css(...)` with a unique class prefix. Three timing families:

| Family | Selector | Use |
|---|---|---|
| Reveal | `data-s="n"` on a **wrapper** (runtime adds `.in`) | a scene, a lane, a caption appears |
| One-shot | `.s.on .X.in .part{animation:… forwards}` | something happens once when its click comes (paper flies, a light goes red, bars grow) |
| Loop | `.s.on .part{animation:… infinite}` | something that keeps going (a conveyor, LEDs, a request/response cycle) |

Keying loops on `.s.on` (slide shown), not on `.in`, keeps parts revealed at different clicks in
step with each other: in a request/response cycle the request, the server's blinking and the
response all share one 4.8 s timeline, phased with percentages (request 6–31 %, server 31–56 %,
response 56–81 %, list fills 81–96 %).

| Move | How |
|---|---|
| Object travels between scenes | absolute `div` at the start point, inner element animates `translate(var(--dx),var(--dy))` through a raised midpoint (arc), fades at the end |
| Line draws itself | `stroke-dasharray:L; stroke-dashoffset:L` → `0` |
| Dot runs along a curve | HTML: `offset-path:path('…')` + `offset-distance` 0→100 %; inside SVG: `<animateMotion path="…" repeatCount="indefinite"/>` |
| Rotation (wheel, gear, spinner) | `transform-box:fill-box; transform-origin:center` + rotate; slowing to a stop = one-shot with ease-out |
| Jointed arm | nested `<g>`s, `transform-box:view-box`, `transform-origin` at each joint in viewBox px |
| Light / LED / alarm | animate `fill` or opacity, stagger with `--i` delays |
| Bars grow | `transform-box:fill-box; transform-origin:bottom; scaleY(0→1)` |
| Counter, calendar flipping | stacked `<text>`s, each visible in its own time window; the last one stays |
| Item changes form on its way | one pill, several labels, each visible in its own window of the cycle |
| Something becomes unnecessary | overlay with `data-s` placed **before** the grid; `.overlay.in ~ .grid .c2{opacity:.28;filter:grayscale(1)}` and a stamp |
| Waiting | spinner on the client while the request is away; disappears when the answer lands |
| Waterfall of a quantity (time, money) | one row per click, bars on one scale: the good part grows from the left, then the loss chunk fades in after it; each row's total is the previous row's good part |
| Bin that fills | trapezoid bin, a level `path` growing once, small tiles falling into it in a loop (staggered `--i`) |
| Card writes itself | each line `clip-path:inset(0 100% 0 0)` → `inset(0)`, `steps(18)` so it looks typed, delays `--i × .7s` |
| Second card flips in | wrapper with `perspective`, card `rotateY(-80deg)`, origin left, → `none`; keep both cards visible (a flip that hides the first card loses it in `?all` and in print) |
| Cards sorted into columns | column headers always visible, each column's slot gets `data-s`, its cards drop in with a slight overshoot; a stacked bar grows one segment per click with a dashed limit line |
| Problem → fix pair | the problem is circled (`::after` ellipse scaling in), then the fix slides in and a green ✓ pops |
| Scores fill a matrix | one criterion column per click, the cells pop in, a total counts up; the winner row gets the accent |
| Gate opens | a barrier arm rotates up around its hinge (`transform-box:fill-box; transform-origin:left center`) when its click comes, the item passes |

## 8. Rules that bite

- The runtime gives `[data-s]` `opacity` and `transform`. Put `data-s` on a wrapper and animate a
  child, or the reveal transform and your animation fight.
- A CSS rule beats an SVG `fill="…"` attribute. A shared outline class must not set `fill`; use
  `.ln:not([fill]){fill:none}` (prefixed), or every coloured shape that carries the class renders white.
- `talk.css` already uses short generic class names (`.ln`, `.bar`, `.lim`, `.chip`, `.tag3`, `.menu`, …).
  Scoping does not protect you: `.xxhs .chip` still picks up every property the global `.chip` sets
  that you did not override. A scene class called `.ln` silently picked up a grid layout, `.bar` got
  a 26 px gap, a `.bar>div` rule caught the limit line too. Prefix **every** class, the short inner
  ones too (`ok`, `no`, `g`, `on` → `xx_ok`), and exclude overlays from child rules
  (`.xxbar>div:not(.xxlim)`). Each scene module gets its own 2-letter prefix.
- Anything that hangs below its box (a label under a bar) is not counted by the per-slide auto-fit:
  put it above the bar, or the zoom pushes it into the footnote zone.
- SVG elements need `transform-box` (`fill-box` for self-centred spins, `view-box` for joints).
- `?all` (screenshots, printing) shows every step at once and one-shots play immediately: a one-shot
  must end in its meaningful state, and travellers must end invisible.
- A looping traveller from an earlier click keeps looping after the next click, so by the last click
  every lane loops at once and `?all` freezes them on top of each other. Stop a layer's loop once a
  later layer is in: `.xxly.in:has(~ .xxly.in .xxtv) .xxtv{animation:none!important;opacity:0!important}`.
- The per-slide zoom scales HTML text but an SVG scales with its box, so text inside a full-width
  scene ends up too small or too big. Put scene text in HTML over the SVG, sized in `cqw` on a
  wrapper with `container-type:inline-size` (`font-size:.76cqw`), so it keeps its ratio to the drawing.
- Calm: loops 1.5–5 s, nothing flashes faster than ~2 per second, nothing makes the speaker wait more
  than ~3 s after a click before the point is visible.
- Mark the wrapper with `data-scene="name"` so `check_talk.py` knows the click steps are intended.
- The deck runs in a sandboxed iframe in the Claude preview: no `history`, storage or fullscreen
  calls in scene code without `try`.
- Check the motion, not only the end frame: `scripts/capture_steps.py deck.html 4 --clicks 4
  --times 0.8 2.5 5` saves a PNG per click and per time point plus a montage; look at it before
  sending. Look for: labels hidden under a moving part, an arc crossing text, travellers stopping on
  top of another drawing, a scene that is too small for its card.
