"""capture_steps.py - screenshot one slide after each click and at several moments, to check motion.

    python3 capture_steps.py deck.html SLIDE [--clicks N] [--times 0.8 2.5 5] [--out steps/]

For click k = 1..N it reloads the slide, presses → k times, then screenshots at every time point
(seconds after the last click): steps/s<SLIDE>_c<k>_t<time>.png, plus steps/s<SLIDE>_montage.png.
N defaults to the slide's largest data-s. Needs Playwright + Chromium (+ Pillow for the montage).
"""
import argparse
import os
from playwright.sync_api import sync_playwright


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("deck")
    ap.add_argument("slide", type=int)
    ap.add_argument("--clicks", type=int)
    ap.add_argument("--times", type=float, nargs="+", default=[0.8, 3.0])
    ap.add_argument("--out", default="steps")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    url = "file://" + os.path.abspath(a.deck) + f"#{a.slide}"
    shots = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1600, "height": 900})
        n = a.clicks
        if not n:
            pg.goto(url)
            pg.wait_for_timeout(500)
            n = pg.evaluate("i => Math.max(0, ...[...document.querySelectorAll('.s')[i].querySelectorAll('[data-s]')].map(e => +e.dataset.s))",
                            a.slide - 1)
        for k in range(1, n + 1):
            for t in a.times:
                pg.goto("about:blank")
                pg.goto(url)
                pg.wait_for_timeout(500)
                for _ in range(k):
                    pg.keyboard.press("ArrowRight")
                pg.wait_for_timeout(int(t * 1000))
                f = os.path.join(a.out, f"s{a.slide}_c{k}_t{t}.png")
                pg.screenshot(path=f)
                shots.append(f)
        b.close()
    try:
        from PIL import Image
        cols = len(a.times)
        ims = [Image.open(f).resize((640, 360)) for f in shots]
        rows = (len(ims) + cols - 1) // cols
        m = Image.new("RGB", (640 * cols, 360 * rows), "white")
        for i, im in enumerate(ims):
            m.paste(im, ((i % cols) * 640, (i // cols) * 360))
        mf = os.path.join(a.out, f"s{a.slide}_montage.png")
        m.save(mf)
        print("montage:", mf, f"(rows = clicks 1..{n}, columns = {a.times} s)")
    except ImportError:
        print("Pillow not installed: no montage; single shots are in", a.out)


if __name__ == "__main__":
    main()
