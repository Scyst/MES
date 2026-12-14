# 3D and moving scenes

Three kinds of moving picture were used in the SME talk. A fourth, flat illustrated explainer
scenes (SVG drawings that move, one idea per click), is described in `explainer-animation.md`; it is
lighter than 3D and the first choice for stories, flows and before/after. Everything else on the
deck is static.

| Kind | Use for | Clicks? | Code |
|---|---|---|---|
| CSS-3D model (`.m3`) | cover / closing art, a small machine or flow seen from above | optional (`data-s` on boxes drop them in) | `talkkit.box/plane/floor/model` |
| Shared Three.js world (`.w3`) | ONE story place (the example shop/factory) that comes back in several Parts; each slide flies the camera to a view and the place changes with the clicks | yes, `data-s` steps | `assets/scenes/shared-world.example.js` |
| Auto-playing screen (`#botscreen`, `#visionscene`) | a process the audience should *watch* (a bot filling a form, a phone photographing a crate) | no, loops by itself; the list beside it highlights the current stage | `assets/scenes/screen-and-vision.example.js` |

Add the slide with `steps=True` whenever it uses `data-s`; `talkkit` strips click steps from all other
slides. Every 3D slide carries a label: `concept="ภาพแนวคิด"`, or for the shared world
`concept="สถานการณ์ตัวอย่าง"` when the shop is invented. Put a `.hint3` line
(`{{ic:rotate-3d}} ลากเพื่อหมุน`) on slides the audience can drag.

The runtime (`assets/runtime.js`) supports `?all` in the URL (final state of every slide, used by
`check_talk.py` and printing) and `?still` (no sway). Scene scripts must honour both:
render the final frame when `/[?&](all|still)/` matches and create the WebGL renderer with
`preserveDrawingBuffer: ALL`, or the screenshots come out blank.

## CSS-3D model (cover art)

```python
from talkkit import box, plane, floor, model
art = model(
    floor(900, 900)
    + "".join(plane(0, 0, 2, 372, 8, d, cls="wire3", style="--c:#F5A524;") for d in (-143.75, -36.25, 143.75, 36.25))
    + box(-365, -285, 130, 130, 90, icon="message-circle")      # four grey blocks = departments
    + box(235, -285, 130, 130, 120, icon="receipt")
    + box(-365, 155, 130, 130, 110, icon="scan-eye")
    + box(235, 155, 130, 130, 80, icon="truck")
    + '<div class="g3 bob">' + box(-110, -110, 220, 220, 220, color="#F5A524", icon="brain-circuit", cls="glow") + '</div>',
    height=900, rx=60, rz=-28, sway=14, k=0.78, cy="52%")
t.cover(kicker="...", title="...", art=art)
```
`box(x, y, w, d, h)`: footprint `w x d` px at floor position `(x, y)` (0,0 = centre), height `h`.
Colours: dark blocks `#2A2A2F`, the "AI" block in the accent with `cls="glow"`. `label3d(x,y,z, '<div class="tag3">…</div>', step=n)`
puts an upright label on the model. Keep the model to under ~12 boxes: it is decoration and a
quick picture of the idea, not a diagram to read.

## Shared Three.js world (one story place, many slides)

Host markup (inside the slide body):
```html
<div class="zoom3">
  <div class="t3wrap w3" data-view="overview" data-w="900" data-h="520">
    <div class="t3shop">{{ic:factory}}<div><b>โรงงานแปรรูปผลไม้</b><span>พนักงานราว 25 คน</span></div></div>
    <div class="t3l keng" data-s="1" data-at="-0.4,3.0,0.9"><b>พี่เก่ง</b><span>อยู่มา 15 ปี</span></div>
    <div class="t3n" data-s="2" data-at="2.4,3.4,2.9">1</div>
    <div class="hint3">{{ic:rotate-3d}} ลากเพื่อหมุน · ดับเบิลคลิกเพื่อคืนมุม</div>
  </div>
  <div class="zscenes">…the list that appears with the same data-s steps…</div>
</div>
```
- `data-view` names a camera view in the script's `V` table (`{t:[x,y,z] target, az, el, r}`); moving to
  the next slide flies the camera there.
- `data-at="x,y,z"` pins an HTML label to a 3D point (re-projected every frame).
- `flags(view, step)` in the script decides what the place shows at each click (problem state → solved
  state). Write a new world by copying `shared-world.example.js` and replacing the props (`rbox`,
  `person`, `doc`, crates…), the `V` views and `flags`. Keep low-poly, soft shadows, the palette `C`.
- Add the script once: `t.script(open(".../my-world.js").read(), three=True)`.

## Auto-playing screen

```html
<div class="bsw"><div class="bsh" id="botscreen"></div>
  <ol class="bsl"><li data-bs="0">{{ic:mail}}<div><b>ดึงบิลจากอีเมล</b><span>บอต</span></div></li> … </ol></div>
```
The script draws the screen into a canvas texture on a 3D monitor and loops (`LOOP` seconds);
`stepOf(t)` decides which `li[data-bs]` gets `.cur`. Source line: "ภาพจำลอง · ข้อมูลบนหน้าจอเป็นข้อมูลตัวอย่าง".
`#visionscene` is the same pattern with a phone over a crate and pass / fail / unsure rings
(`data-vz` tags). Copy the relevant function from `screen-and-vision.example.js`; both start with an
early `return` when their host id is missing, so the whole file can be added as is.
