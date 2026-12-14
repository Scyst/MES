"""talkkit - build an external-talk deck as ONE offline HTML file (1600x900 stage).

Usage (in the talk's own build script, e.g. work/talk.py):

    import sys; sys.path.insert(0, "<skill>/scripts")
    from talkkit import Talk
    t = Talk(title="AI สำหรับ SMEs", event="Open House Technopolis", date="13 พ.ย. 2569",
             speaker="ทีมวิทยากร SNC / MES", affiliation="SNC Former · Smart Factory & Digital Transformation",
             accent="#F5A524")
    t.cover(kicker="...", title="บรรทัดแรก<br><em>คำเด่น</em>", notes="...")
    t.slide(t.head("หัวข้อพูดได้ <em>คำเด่น</em> ในบรรทัดเดียว") + "<div>...</div>",
            src="แหล่งที่มา (วันที่)", notes="...")
    t.divider("01", "ชื่อ Part", "ประโยคย่อย", icon="store")
    t.build("out.html")

Body HTML may use tokens:  {{ic:lucide-name}}  {{ic:name|extra-class}}  {{qr:https://...}}
Network: icons not in assets/icons.json are read from ~/.cache/np-talk (or ~/.cache/npkit) and, on
first use, downloaded from the npm registry (lucide-static); {{qr:}} pip-installs segno into
~/.cache/np-talk/pylib. Offline machines need both caches filled beforehand.
Click steps (data-s="1".."n") are kept only on slides added with steps=True (3D / scene slides);
everywhere else they are stripped, because the speaker should not have to click to reveal text.
"""
import html as _html
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), "assets")
LUCIDE_VER = "0.460.0"
CACHE = os.path.expanduser("~/.cache/np-talk")


def _read(name):
    with open(os.path.join(ASSETS, name), encoding="utf-8") as f:
        return f.read()


# ---------------------------------------------------------------- icons
_ICONS = json.loads(_read("icons.json"))


def _lucide_dirs():
    for d in (os.path.join(CACHE, "package", "icons"),
              os.path.expanduser("~/.cache/npkit/package/icons")):
        if os.path.isdir(d):
            yield d


def _fetch_lucide():
    """Download lucide-static once into ~/.cache/np-talk (npm registry)."""
    os.makedirs(CACHE, exist_ok=True)
    tgz = os.path.join(CACHE, f"lucide-static-{LUCIDE_VER}.tgz")
    if not os.path.exists(tgz):
        url = f"https://registry.npmjs.org/lucide-static/-/lucide-static-{LUCIDE_VER}.tgz"
        subprocess.run(["curl", "-sSfL", "-o", tgz, url], check=True)
    subprocess.run(["tar", "-xzf", tgz, "-C", CACHE, "package/icons"], check=True)


def icon_symbol(name):
    if name in _ICONS:
        return _ICONS[name]
    for attempt in (0, 1):
        for d in _lucide_dirs():
            p = os.path.join(d, name + ".svg")
            if os.path.exists(p):
                svg = open(p, encoding="utf-8").read()
                inner = re.sub(r"^.*?<svg[^>]*>|</svg>\s*$", "", svg, flags=re.S).strip()
                _ICONS[name] = inner
                return inner
        if attempt == 0:
            try:
                _fetch_lucide()
            except Exception as e:  # offline: report below
                print("! could not download Lucide icons:", e, file=sys.stderr)
                break
    return None


# ---------------------------------------------------------------- QR
def qr_svg(url, dark="#111214"):
    """Inline SVG QR code (segno). Installs segno into ~/.cache/np-talk/pylib if missing."""
    try:
        import segno
    except ImportError:
        lib = os.path.join(CACHE, "pylib")
        if lib not in sys.path:
            sys.path.insert(0, lib)
        try:
            import segno
        except ImportError:
            subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--target", lib, "segno"], check=True)
            import importlib
            importlib.invalidate_caches()
            import segno
    q = segno.make(url, error="m")
    import io
    buf = io.BytesIO()
    # class "segno" + path class "qrline" are what .qrb in talk.css expects; size comes from CSS
    q.save(buf, kind="svg", xmldecl=False, svgns=True, nl=False, border=2, scale=10, omitsize=True,
           dark=dark, light="#fff")
    return buf.getvalue().decode("utf-8")


# ---------------------------------------------------------------- CSS-3D model helpers
BOX_COLOR = "#2A2A2F"   # default block colour; theme "electric" sets graphite


def box(x, y, w, d, h, color=None, icon=None, cls="", ic_color=None, attrs=""):
    """A solid block on the floor of a .world: footprint w x d at (x, y), height h (px)."""
    ic = f'{{{{ic:{icon}}}}}' if icon else ""
    color = color or BOX_COLOR
    st = f"--c:{color};" + (f"--ic:{ic_color};" if ic_color else "")
    return (f'<div class="box {cls}" style="{st}width:{w}px;height:{d}px;transform:translate3d({x}px,{y}px,0px)" {attrs}>'
            f'<i class="t" style="left:0;top:0;width:{w}px;height:{d}px;transform:translateZ({h}px)">{ic}</i>'
            f'<i class="fy" style="left:0;top:-{h}px;width:{w}px;height:{h}px;transform-origin:50% 100%;transform:rotateX(-90deg)"></i>'
            f'<i class="fy" style="left:0;top:{d - h}px;width:{w}px;height:{h}px;transform-origin:50% 100%;transform:rotateX(-90deg)"></i>'
            f'<i class="fx" style="left:-{h}px;top:0;width:{h}px;height:{d}px;transform-origin:100% 50%;transform:rotateY(90deg)"></i>'
            f'<i class="fx" style="left:{w - h}px;top:0;width:{h}px;height:{d}px;transform-origin:100% 50%;transform:rotateY(90deg)"></i></div>')


def plane(x, y, z, w, h, deg=0, cls="", style=""):
    """A flat strip (belt, wire, path) lying on the floor, rotated deg around Z, starting at (x, y)."""
    return (f'<i class="plane {cls}" style="{style}width:{w}px;height:{h}px;margin-top:-{h / 2}px;'
            f'transform:translate3d({x}px,{y}px,{z}px) rotateZ({deg}deg)"></i>')


def floor(w=900, h=900):
    return f'<i class="plane floor" style="width:{w}px;height:{h}px;transform:translate3d({-w / 2}px,{-h / 2}px,0px)"></i>'


def label3d(x, y, z, inner, step=None):
    """A billboard label that stays upright while the model turns (class .bb + .tag3 inside)."""
    s = f' data-s="{step}"' if step else ""
    return f'<div class="bb"{s} style="--p:translate3d({x}px,{y}px,{z}px)">{inner}</div>'


def model(inner, height=600, rx=60, rz=-28, sway=6, k=1.0, cy="55%", cls="", style=""):
    """Wrap boxes/planes in a draggable CSS-3D stage (.m3). The runtime adds drag-to-orbit + sway."""
    return (f'<div class="m3 {cls}" data-rx="{rx}" data-rz="{rz}" data-sw="{sway}" '
            f'style="height:{height}px;--k:{k};--cy:{cy};{style}"><div class="world">{inner}</div></div>')


# ---------------------------------------------------------------- the deck
class Talk:
    THEMES = {"electric": "#FFD60A"}   # name -> its single accent

    def __init__(self, title, event, date, speaker, affiliation="", accent=None, lang="th", theme=None):
        """theme=None: the SME-talk look (amber/teal/violet/blue accents per Part).
        theme="electric": Black #111111 · Graphite #4A4A4A · Electric Yellow #FFD60A, one accent for the
        whole deck (per-slide accent= is overridden), yellow as highlighter on white slides."""
        global BOX_COLOR
        if theme and theme not in self.THEMES:
            raise SystemExit(f"unknown theme {theme}; choose from {list(self.THEMES)}")
        self.theme = theme
        accent = accent or (self.THEMES[theme] if theme else "#F5A524")
        if theme == "electric":
            BOX_COLOR = "#4A4A4A"
        self.title, self.event, self.date = title, event, date
        self.speaker, self.affiliation, self.accent, self.lang = speaker, affiliation, accent, lang
        self.slides = []          # dicts: html, notes, steps, kind
        self.extra_css = []
        self.scripts = []         # js source strings, added after the runtime
        self.three = False

    # ---- small builders
    @staticmethod
    def icon(name, cls=""):
        """Same as writing {{ic:name}} or {{ic:name|cls}} in the HTML."""
        return f'{{{{ic:{name}|{cls}}}}}' if cls else f'{{{{ic:{name}}}}}'

    @staticmethod
    def head(title, legacy_title=None):
        """Headline only: the sentence the speaker would say, one <em> phrase, one line.
        House style has no sub-heading (kicker). head(kicker, title) from older scripts still works:
        the kicker is dropped, so fold any key term it carried (a standard, a metric, a method name) into the title."""
        if legacy_title is not None:
            title = legacy_title
        return f'<div class="hd"><h2>{title}</h2></div>'

    def css(self, text):
        """Extra CSS for this talk's own layouts. Prefix every class with a short unique code (e.g. .q7w)."""
        self.extra_css.append(text)

    def script(self, js, three=False):
        self.scripts.append(js)
        self.three = self.three or three

    def _foot(self):
        return (f'<div class="ft"><span>{self.event} · {self.date}</span><span>{self.speaker}</span>'
                f'<b>{{{{pn}}}}</b></div>')

    # ---- slide types
    def slide(self, body, notes="", src=None, concept=None, steps=False, dark=False, cls="", accent=None):
        """Standard content slide: body usually starts with self.head(...).
        src = short source line (publisher + date only). concept = label such as 'ภาพแนวคิด' or 'ข้อมูลตัวอย่าง'."""
        extra = ""
        if src:
            extra += f'<div class="src">{src}</div>'
        if concept:
            extra += f'<div class="concept">{concept}</div>'
        extra = '<div class="ftl"></div>' + extra      # hairline that separates content from the footnote zone
        k = ("s dark " if dark else "s ") + cls
        self._add(f'<section class="{k}" style="--pc:{accent or self.accent}">{body}\n{extra}{self._foot()}',
                  notes, steps, "content")

    def cover(self, kicker, title, sub=None, art="", notes="", steps=False):
        """Dark cover. title may contain <br> and one <em>. art = right-side visual (e.g. model(...))."""
        who = (f'<div class="who a" style="--d:.6s"><b>{self.speaker}</b>'
               f'<span>{self.affiliation}</span></div>')
        sub = f'<p class="sub a" style="--d:.4s">{sub}</p>' if sub else ""
        artw = f'<div class="cv-3d">{art}</div>' if art else ""
        self._add(f'<section class="s dark" style="--pc:{self.accent}"><div class="cover-bg"></div><div class="gridbg"></div>\n'
                  f'<div class="cv"><div class="kick a" style="--d:.1s">{kicker}</div>'
                  f'<h1 class="a" style="--d:.25s">{title}</h1>{sub}{who}</div>{artw}',
                  notes, steps, "cover")

    def divider(self, no, title, sub="", icon="sparkles", notes="", accent=None):
        """Part opener. Pass the Part's accent here and to its slides."""
        self._add(f'<section class="s part dark" style="--pc:{accent or self.accent}"><div class="dv">'
                  f'<div class="no a" style="--d:.05s">{no}</div><h2 class="a" style="--d:.2s">{title}</h2>'
                  f'<p class="a" style="--d:.35s">{sub}</p></div>'
                  f'<div class="dv-art a pop" style="--d:.5s">{{{{ic:{icon}}}}}</div><div class="pn">{{{{pn}}}}</div>',
                  notes, False, "divider")

    def statement(self, label, quote, icon="quote", notes="", accent=None):
        """Big one-sentence take-away on dark background (use once or twice per talk)."""
        self._add(f'<section class="s dark static" style="--pc:{accent or self.accent}"><div class="glow"></div>'
                  f'<div class="stm"><div class="lab">{label}</div><blockquote>{quote}</blockquote></div>'
                  f'<div class="stm-art">{{{{ic:{icon}}}}}</div><div class="pn">{{{{pn}}}}</div>',
                  notes, False, "statement")

    def closing(self, kicker, title, art="", extra="", notes="", steps=False, accent=None):
        who = (f'<div class="who a" style="--d:.5s"><b>{self.speaker}</b><span>{self.affiliation}</span></div>')
        artw = f'<div class="cv-3d">{art}</div>' if art else ""
        self._add(f'<section class="s dark" style="--pc:{accent or self.accent}"><div class="cover-bg"></div><div class="gridbg"></div>\n'
                  f'<div class="cv end"><div class="kick a" style="--d:.1s">{kicker}</div>'
                  f'<h1 class="a" style="--d:.25s">{title}</h1>{who}{extra}</div>{artw}',
                  notes, steps, "closing")

    def _add(self, opened_html, notes, steps, kind):
        self.slides.append({"html": opened_html, "notes": notes or "", "steps": steps, "kind": kind})

    # ---- assemble
    def build(self, out, forbid=()):
        """Write the deck. forbid = words that must never appear (e.g. a client's name): build fails if found."""
        used, missing, warns = set(), set(), []
        parts = []
        for i, s in enumerate(self.slides, 1):
            h = s["html"]
            if not s["steps"] and "data-s=" in h:
                warns.append(f"slide {i}: data-s removed (click steps only on steps=True slides)")
                h = re.sub(r'\sdata-s="\d+"', "", h)
            h = h.replace("{{pn}}", f"{i} / {len(self.slides)}")     # page n / N
            h += f'<aside class="notes">{_html.escape(s["notes"])}</aside></section>'
            parts.append(h)
        body = "\n".join(parts)

        def qr(m):
            return qr_svg(m.group(1))
        body = re.sub(r"\{\{qr:([^}]+)\}\}", qr, body)

        def ic(m):
            name, _, cls = m.group(1).partition("|")
            used.add(name)
            return f'<span class="ico {cls}"><svg viewBox="0 0 24 24"><use href="#i-{name}"/></svg></span>'
        body = re.sub(r"\{\{ic:([a-z0-9-]+(?:\|[^}]*)?)\}\}", ic, body)
        for name in ("rotate-3d",):
            used.add(name)
        syms = []
        for n in sorted(used):
            inner = icon_symbol(n)
            if inner is None:
                missing.add(n)
                continue
            syms.append(f'<symbol id="i-{n}" viewBox="0 0 24 24">{inner}</symbol>')
        sprite = '<svg width="0" height="0" style="position:absolute">' + "".join(syms) + "</svg>"

        left = re.findall(r"\{\{[^}]{0,40}\}\}", body)
        if left:
            warns.append("unreplaced tokens: " + ", ".join(sorted(set(left))[:8]))
        low = (body + " ".join(s["notes"] for s in self.slides)).lower()
        hits = [w for w in forbid if w and w.lower() in low]
        if hits:
            raise SystemExit("FORBIDDEN words found in deck or notes: " + ", ".join(hits))
        if missing:
            raise SystemExit("unknown icons (check names on lucide.dev): " + ", ".join(sorted(missing)))

        for k, c in enumerate([_read("talk.css")] + self.extra_css):
            if c.count("{") != c.count("}"):
                raise SystemExit(("talk.css" if k == 0 else f"t.css() block {k}") + " has unbalanced braces: "
                                 "the rules after it would be ignored by the browser")
        theme_css = _read(f"themes/{self.theme}.css") if self.theme else ""
        css = _read("fonts.css") + "\n" + _read("talk.css") + "\n" + theme_css + "\n" + "\n".join(self.extra_css)
        js = "<script>" + _read("runtime.js") + "</script>"
        if self.three or any("THREE" in s for s in self.scripts):
            js += "<script>" + _read("three.r149.min.js") + "</script>"
        js += "".join(f"<script>{s}</script>" for s in self.scripts)
        doc = (f'<!doctype html><html lang="{self.lang}"><head><meta charset="utf-8">'
               f'<meta name="viewport" content="width=device-width,initial-scale=1">'
               f'<title>{_html.escape(self.title)}</title><style>{css}</style></head><body>{sprite}'
               f'<div id="vp"><div id="stage">{body}</div></div><div id="bar"><i></i></div>'
               f'<div id="notes"></div>{js}</body></html>')
        with open(out, "w", encoding="utf-8") as f:
            f.write(doc)
        for w in warns:
            print("!", w)
        print(f"{len(self.slides)} slides · {len(doc) // 1024} KB · {len(used)} icons -> {out}")
        return out
