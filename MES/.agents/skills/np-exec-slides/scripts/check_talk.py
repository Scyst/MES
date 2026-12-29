"""check_talk.py - render every slide of an executive/talk deck in screen & print modes.

    python check_talk.py deck.html --out shots/ [--forbid words.txt] [--pdf]

Writes shots/k01.png ... and shots/contact.png (screen mode), verifies @media print visibility
and page bounds (optionally writing shots/deck_print.pdf when --pdf is passed), and prints:
  ERROR  JS errors (including sandboxed about:srcdoc iframe),
         content outside the 1600x900 stage, text cut off inside a box,
         content running into the source line / footer, forbidden words,
         a source line too long for its one line in the footnote zone,
         print-mode hidden or overflowing slides
  WARN   Thai tone-mark clipping risk (line-height/font-size < 1.25 on Thai text),
         takeaway bar (.mech) on more than ~1 slide in 8, headline wraps to 2+ lines,
         a sub-heading (.kk), dense slide text (> 950 chars), unexpected data-s steps
Exit code 1 when any ERROR is found. Needs Playwright + Chromium.
"""
import argparse
import os
import sys

from playwright.sync_api import sync_playwright

BUZZ = [
    "ปลดล็อก", "พลิกโฉม", "ยกระดับสู่", "ขับเคลื่อน", "ทรานส์ฟอร์ม", "ครบวงจร", "ไร้รอยต่อ",
    "ไม่เปิดชื่อ", "ไม่ระบุชื่อ", "ไม่เปิดเผยชื่อ", "เป็นการประเมินของผู้เล่า",
]

PROBE = r"""
(i) => {
  const s = document.querySelectorAll('.s')[i];
  const st = document.getElementById('stage').getBoundingClientRect();
  const k = st.width / 1600;
  const R = e => {
    const r = e.getBoundingClientRect();
    return {
      l: (r.left - st.left) / k, t: (r.top - st.top) / k,
      r: (r.right - st.left) / k, b: (r.bottom - st.top) / k,
      w: r.width / k, h: r.height / k
    };
  };
  const out = [], warn = [];
  const skip = e => e.closest('.m3,.w3,canvas,aside,.cover-bg,.gridbg,.glow,.cv-3d,.dv-art,.stm-art,svg');
  const text = s.innerText.replace(/\s+/g, ' ');
  const lim = [...s.querySelectorAll('.src,.ft,.concept,.ftl')].map(R);
  const floorY = Math.min(900, ...lim.map(r => r.t));
  const thaiRe = /[\u0E00-\u0E7F]/;

  for (const e of s.querySelectorAll('*')) {
    if (skip(e)) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    const r = R(e);
    if (r.w < 2 || r.h < 2) continue;
    const name = (e.className && e.className.baseVal === undefined
      ? '.' + String(e.className).split(' ')[0] : e.tagName.toLowerCase());
    const snippet = (e.innerText || '').trim().slice(0, 40);
    if (r.l < -2 || r.t < -2 || r.r > 1602 || r.b > 902)
      out.push(`outside stage: ${name} "${snippet}"`);
    if ((cs.overflow.includes('hidden') || cs.textOverflow === 'ellipsis')
        && e.scrollHeight > e.clientHeight + 3 && e.children.length < 40)
      out.push(`text cut off in ${name} "${snippet}"`);
    const inFoot = e.closest('.src,.ft,.concept,.ftl');
    if (!inFoot && e.children.length === 0 && (e.innerText || '').trim()
        && r.b > floorY + 2 && r.t < floorY)
      out.push(`runs into source/footer: ${name} "${snippet}"`);

    // Thai tone-mark clipping check on leaf text nodes
    if (e.children.length === 0 && thaiRe.test(e.innerText || '')) {
      const fs = parseFloat(cs.fontSize);
      const lh = cs.lineHeight === 'normal' ? fs * 1.2 : parseFloat(cs.lineHeight);
      if (fs > 0 && lh / fs < 1.25) {
        warn.push(`tight Thai line-height (${(lh / fs).toFixed(2)}x) on ${name} "${snippet}" — recommend >= 1.25x`);
      }
      if (cs.overflowY === 'hidden' && r.h < fs * 1.28) {
        warn.push(`possible Thai tone-mark clip (overflow-y:hidden, tight box) on ${name} "${snippet}"`);
      }
    }
  }

  const h = s.querySelector('.hd h2');
  if (h) {
    const lh = parseFloat(getComputedStyle(h).lineHeight) || 54;
    const n = Math.round(R(h).h / lh);
    if (n >= 2) warn.push(`headline wraps to ${n} lines: shorten it to one line`);
  }
  if (s.querySelector('.hd .kk'))
    warn.push('sub-heading (.kk) found: house style is headline only; fold its key term into the headline');
  const body = [...s.querySelectorAll(':scope > *:not(.src):not(.ft):not(aside):not(.concept)')]
    .map(e => e.innerText).join(' ').replace(/\s+/g, ' ');
  if (body.length > 950) warn.push(`dense: ${body.length} characters`);
  if (s.querySelector('[data-s]') && !s.querySelector('.m3,.w3,canvas,[data-scene]'))
    warn.push('click steps on a slide without a 3D/scene element (avoid steps in formal decks)');
  const src = s.querySelector('.src');
  if (src && src.innerText.length > 140)
    warn.push(`long source line (${src.innerText.length} chars): keep publisher + date, move the rest to notes`);
  if (src && src.scrollWidth > src.clientWidth + 2)
    out.push(`source line cut off (one line, left of the label): "${src.innerText.slice(0, 50)}" - shorten it`);
  const mech = !!s.querySelector('.mech');
  return {out: [...new Set(out)].slice(0, 8), warn: [...new Set(warn)].slice(0, 8), text, mech};
}
"""

PRINT_PROBE = r"""
() => {
  const slides = [...document.querySelectorAll('.s')];
  const issues = [];
  slides.forEach((s, idx) => {
    const cs = getComputedStyle(s);
    const r = s.getBoundingClientRect();
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.99)
      issues.push(`print slide ${idx + 1}: not fully visible (opacity=${cs.opacity}, visibility=${cs.visibility})`);
    if (Math.abs(r.width - 1600) > 4 || Math.abs(r.height - 900) > 4)
      issues.push(`print slide ${idx + 1}: unexpected print box ${Math.round(r.width)}x${Math.round(r.height)} (expected 1600x900)`);
    if (s.scrollHeight > s.clientHeight + 4)
      issues.push(`print slide ${idx + 1}: vertical overflow (${s.scrollHeight} > ${s.clientHeight})`);
  });
  return {count: slides.length, issues};
}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("deck")
    ap.add_argument("--out", default="shots")
    ap.add_argument("--forbid", help="text file, one forbidden word/phrase per line")
    ap.add_argument("--pdf", action="store_true", help="also export print-ready PDF to <out>/deck_print.pdf")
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
            pg.wait_for_timeout(450)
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
                    print(f"WARN  slide {i + 1}: wording '{w}' sounds machine-written (exec-rules)")
            print(f"  screen slide {i + 1}/{n} done", flush=True)

        # Print (@media print) check
        print_pg = b.new_page(viewport={"width": 1600, "height": 900})
        print_pg.goto("file://" + os.path.abspath(a.deck))
        print_pg.wait_for_timeout(600)
        print_pg.emulate_media(media="print")
        print_pg.wait_for_timeout(300)
        pr = print_pg.evaluate(PRINT_PROBE)
        for iss in pr["issues"]:
            print(f"ERROR {iss}")
            errors += 1
        print(f"  print check: {pr['count']} slides, {len(pr['issues'])} issues", flush=True)
        if a.pdf:
            pdf_path = os.path.join(a.out, "deck_print.pdf")
            print_pg.pdf(path=pdf_path, width="1600px", height="900px", print_background=True,
                         margin={"top": "0px", "right": "0px", "bottom": "0px", "left": "0px"})
            print(f"  PDF exported -> {pdf_path}", flush=True)

        # Sandboxed iframe check (Claude/embedded preview)
        sb = b.new_page(viewport={"width": 1600, "height": 900})
        sb.on("pageerror", lambda e: js_err.append("[sandboxed preview] " + str(e)))
        sb.on("console", lambda m: m.type == "error" and js_err.append("[sandboxed preview] " + m.text))
        sb.set_content('<iframe id="f" sandbox="allow-scripts" style="border:0;width:1600px;height:900px"></iframe>')
        sb.eval_on_selector("#f", "(f, h) => f.srcdoc = h", raw)
        sb.wait_for_timeout(1200)
        fr = sb.frames[-1]
        for k in ["ArrowRight", "ArrowRight", "ArrowLeft", "End", "Home", "n", "n"]:
            try:
                fr.locator("body").press(k)
            except Exception as e:
                js_err.append("[sandboxed preview] " + str(e))
        sb.wait_for_timeout(300)

        if len(mech) > max(3, n // 8):
            print(f"WARN  takeaway bar (.mech) on {len(mech)} slides {mech}: keep it sparing; put details in notes")
        for e in dict.fromkeys(js_err):
            print("ERROR js:", e[:200])
            errors += 1

        # Contact sheet
        cols = 4
        cells = "".join(
            f'<figure><img src="{os.path.basename(s)}"><figcaption>{k + 1}</figcaption></figure>'
            for k, s in enumerate(shots)
        )
        sheet = os.path.join(a.out, "contact.html")
        open(sheet, "w", encoding="utf-8").write(
            "<style>body{margin:0;background:#e2e8f0;font:14px sans-serif}"
            "div{display:grid;grid-template-columns:repeat(%d,400px);gap:8px;padding:8px}"
            "figure{margin:0;position:relative;border:1px solid #cbd5e1;background:#fff}"
            "img{width:400px;height:225px;display:block}"
            "figcaption{position:absolute;left:4px;top:4px;background:#0f172a;color:#fff;padding:1px 6px}</style>"
            "<div>%s</div>" % (cols, cells)
        )
        pg2 = b.new_page(viewport={"width": cols * 408 + 8, "height": 400})
        pg2.goto("file://" + os.path.abspath(sheet))
        pg2.wait_for_timeout(500)
        pg2.screenshot(path=os.path.join(a.out, "contact.png"), full_page=True)
        b.close()

    print(f"slides {n} · errors {errors} · shots in {a.out} (contact.png = all slides)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
