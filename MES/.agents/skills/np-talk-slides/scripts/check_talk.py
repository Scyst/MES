"""check_talk.py - render every slide of a talk deck and report layout problems.

    python3 check_talk.py deck.html --out shots/ [--forbid words.txt] [--dark-ok]

Writes shots/k01.png ... and shots/contact.png (all slides on one sheet), and prints:
  ERROR  JS errors (also when loaded like the Claude preview: sandboxed about:srcdoc iframe),
         content outside the 1600x900 stage, text cut off inside a box,
         content running into the source line / footer, forbidden words (e.g. a client's name)
         a source line too long for its one line in the footnote zone
  WARN   takeaway bar (.mech) on more than ~1 slide in 8, headline wraps to 2+ lines, a sub-heading (.kk), slide text over ~520 characters, data-s on a slide
         without a 3D/scene element, long source lines
Exit code 1 when any ERROR is found. Needs Playwright + Chromium.
"""
import argparse
import os
import re
import sys

from playwright.sync_api import sync_playwright

BUZZ = ["ปลดล็อก", "พลิกโฉม", "ยกระดับสู่", "ขับเคลื่อน", "ทรานส์ฟอร์ม", "ครบวงจร", "ไร้รอยต่อ",
        "ไม่เปิดชื่อ", "ไม่ระบุชื่อ", "ไม่เปิดเผยชื่อ", "เป็นการประเมินของผู้เล่า"]

PROBE = r"""
(i) => {
  const s = document.querySelectorAll('.s')[i];
  const st = document.getElementById('stage').getBoundingClientRect();
  const k = st.width / 1600;
  const R = e => { const r = e.getBoundingClientRect();
    return {l:(r.left-st.left)/k, t:(r.top-st.top)/k, r:(r.right-st.left)/k, b:(r.bottom-st.top)/k, w:r.width/k, h:r.height/k}; };
  const out = [], warn = [];
  const skip = e => e.closest('.m3,.w3,canvas,aside,.cover-bg,.gridbg,.glow,.cv-3d,.dv-art,.stm-art,svg');
  const text = s.innerText.replace(/\s+/g,' ');
  const lim = [...s.querySelectorAll('.src,.ft,.concept,.ftl')].map(R);
  const floorY = Math.min(900, ...lim.map(r => r.t));
  for (const e of s.querySelectorAll('*')) {
    if (skip(e)) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    const r = R(e); if (r.w < 2 || r.h < 2) continue;
    const name = (e.className && e.className.baseVal === undefined ? '.' + String(e.className).split(' ')[0] : e.tagName.toLowerCase());
    const snippet = (e.innerText || '').trim().slice(0, 40);
    if (r.l < -2 || r.t < -2 || r.r > 1602 || r.b > 902) out.push(`outside stage: ${name} "${snippet}"`);
    if ((cs.overflow.includes('hidden') || cs.textOverflow === 'ellipsis') && e.scrollHeight > e.clientHeight + 3 && e.children.length < 40)
      out.push(`text cut off in ${name} "${snippet}"`);
    const inFoot = e.closest('.src,.ft,.concept,.ftl');
    if (!inFoot && e.children.length === 0 && (e.innerText||'').trim() && r.b > floorY + 2 && r.t < floorY)
      out.push(`runs into source/footer: ${name} "${snippet}"`);
  }
  const h = s.querySelector('.hd h2');
  if (h) { const lh = parseFloat(getComputedStyle(h).lineHeight) || 60; const n = Math.round(R(h).h / lh);
    if (n >= 2) warn.push(`headline wraps to ${n} lines: shorten it to one line`); }
  if (s.querySelector('.hd .kk')) warn.push('sub-heading (.kk) found: house style is headline only; fold its key term into the headline');
  const body = [...s.querySelectorAll(':scope > *:not(.src):not(.ft):not(aside):not(.concept)')].map(e => e.innerText).join(' ').replace(/\s+/g,' ');
  if (body.length > 850) warn.push(`dense: ${body.length} characters`);
  if (s.querySelector('[data-s]') && !s.querySelector('.m3,.w3,canvas,[data-scene]')) warn.push('click steps on a slide without a 3D/scene element (mark an explainer scene with data-scene)');
  const src = s.querySelector('.src'); if (src && src.innerText.length > 140) warn.push(`long source line (${src.innerText.length} chars): keep publisher + date, move the rest to notes`);
  if (src && src.scrollWidth > src.clientWidth + 2) out.push(`source line cut off (one line, left of the label): "${src.innerText.slice(0, 50)}" - shorten it, move the rest to notes`);
  const mech = !!s.querySelector('.mech');
  return {out:[...new Set(out)].slice(0, 8), warn, text, mech};
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("deck")
    ap.add_argument("--out", default="shots")
    ap.add_argument("--forbid", help="text file, one forbidden word/phrase per line")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    forbid = []
    if a.forbid:
        forbid = [w.strip() for w in open(a.forbid, encoding="utf-8") if w.strip()]
    raw = open(a.deck, encoding="utf-8").read()
    errors = 0
    for w in forbid:
        if w.lower() in raw.lower():
            print(f"ERROR forbidden word in file (slides or notes): {w}")
            errors += 1
    url = "file://" + os.path.abspath(a.deck) + "?all"
    js_err = []
    shots = []
    mech = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        pg = b.new_page(viewport={"width": 1600, "height": 900})
        pg.on("pageerror", lambda e: js_err.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and js_err.append(m.text))
        pg.goto(url)
        pg.wait_for_timeout(1200)
        n = pg.evaluate("deck.count")
        for i in range(n):
            pg.evaluate("i => deck.go(i, true)", i)
            pg.wait_for_timeout(700)          # slides fade in over .5s; measure only once visible
            r = pg.evaluate(PROBE, i)
            if r.get("mech"):
                mech.append(i + 1)
            f = os.path.join(a.out, f"k{i + 1:02d}.png")
            pg.screenshot(path=f)
            shots.append(f)
            for o in r["out"]:
                print(f"ERROR slide {i + 1}: {o}")
                errors += 1
            for w in r["warn"]:
                print(f"WARN  slide {i + 1}: {w}")
            for w in BUZZ:
                if w in r["text"]:
                    print(f"WARN  slide {i + 1}: wording '{w}' sounds machine-written (content-rules §2)")
            print(f"  slide {i + 1}/{n} done", flush=True)
        # The Claude preview runs the deck in a sandboxed about:srcdoc iframe, where history.replaceState,
        # localStorage and fullscreen throw. Load it the same way and step through a few slides.
        sb = b.new_page(viewport={"width": 1600, "height": 900})
        sb.on("pageerror", lambda e: js_err.append("[sandboxed preview] " + str(e)))
        sb.on("console", lambda m: m.type == "error" and js_err.append("[sandboxed preview] " + m.text))
        sb.set_content('<iframe id="f" sandbox="allow-scripts" style="border:0;width:1600px;height:900px"></iframe>')
        sb.eval_on_selector("#f", "(f, h) => f.srcdoc = h", raw)
        sb.wait_for_timeout(1500)
        fr = sb.frames[-1]
        for k in ["ArrowRight", "ArrowRight", "ArrowLeft", "End", "Home", "n", "n"]:
            try:
                fr.locator("body").press(k)
            except Exception as e:
                js_err.append("[sandboxed preview] " + str(e))
        sb.wait_for_timeout(400)
        if len(mech) > max(3, n // 8):
            print(f"WARN  takeaway bar (.mech) on {len(mech)} slides {mech}: keep it to about 1 slide in 8, "
                  "move the rest into the notes as 'ประโยคสรุปให้พูด: …' (content-rules §2)")
        for e in dict.fromkeys(js_err):
            print("ERROR js:", e[:200])
            errors += 1
        # contact sheet: a grid page of the screenshots, screenshotted
        cols = 4
        cells = "".join(f'<figure><img src="{os.path.basename(s)}"><figcaption>{k + 1}</figcaption></figure>'
                        for k, s in enumerate(shots))
        sheet = os.path.join(a.out, "contact.html")
        open(sheet, "w").write(
            "<style>body{margin:0;background:#ddd;font:14px sans-serif}div{display:grid;grid-template-columns:repeat(%d,400px);gap:8px;padding:8px}"
            "figure{margin:0;position:relative}img{width:400px;height:225px;display:block}"
            "figcaption{position:absolute;left:4px;top:4px;background:#000;color:#fff;padding:1px 6px}</style><div>%s</div>" % (cols, cells))
        pg2 = b.new_page(viewport={"width": cols * 408 + 8, "height": 400})
        pg2.goto("file://" + os.path.abspath(sheet))
        pg2.wait_for_timeout(500)
        pg2.screenshot(path=os.path.join(a.out, "contact.png"), full_page=True)
        b.close()
    print(f"slides {n} · errors {errors} · shots in {a.out} (contact.png = all slides)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
