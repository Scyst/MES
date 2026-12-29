"""talkkit - build an executive or talk slide deck as ONE offline HTML file (1600x900 stage).

Usage (in the deck's own build script, e.g. work/talk.py):

    import sys; sys.path.insert(0, "<skill>/scripts")
    from talkkit import Talk, svg_flow, svg_arch_layers, svg_waterfall
    t = Talk(
        title="...",
        event="...",
        date="28 ธ.ค. 2569",
        speaker="...",
        affiliation="...",
        theme="executive",      # Light/white corporate canvas throughout
        accent="#1E3A8A",       # Single corporate primary accent (Deep Navy default)
    )
    t.cover(kicker, title, sub=None, meta="", notes="", dark=False)
    t.slide(t.head("Action Title") + "<div>...</div>", src="แหล่งที่มา", notes="...")
    t.divider("01", "ชื่อส่วน", "คำอธิบาย", icon="workflow", dark=False)
    t.closing("ขอบคุณ", "ข้อสรุปและคำขออนุมัติ", dark=False)
    t.build("../Project-exec_short-title.html", forbid=[...])

Body HTML may use tokens:  {{ic:lucide-name}}  {{ic:name|extra-class}}  {{qr:https://...}}
Static SVG diagram helpers (no click-step dependencies, print-safe):
  svg_flow(nodes, width=1420, height=280, accent="#1E3A8A")
  svg_arch_layers(layers, width=1420, height=440, accent="#1E3A8A")
  svg_waterfall(items, width=1420, height=380, unit="MB", accent="#1E3A8A")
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
    q.save(buf, kind="svg", xmldecl=False, svgns=True, nl=False, border=2, scale=10, omitsize=True,
           dark=dark, light="#fff")
    return buf.getvalue().decode("utf-8")


# ---------------------------------------------------------------- Static SVG diagram helpers
def _esc(s):
    return _html.escape(str(s), quote=True)


def svg_flow(nodes, width=1420, height=280, accent="#1E3A8A"):
    """Static horizontal process/pipeline flow diagram (print-safe, no click steps).

    nodes: list of dicts or tuples:
      {"step": "01", "title": "รับข้อมูล", "sub": "ERP / Shopfloor", "meta": "Real-time", "highlight": False}
      or (step, title, sub)
    """
    norm = []
    for i, n in enumerate(nodes, 1):
        if isinstance(n, dict):
            norm.append({
                "step": n.get("step", f"{i:02d}"),
                "title": n.get("title", ""),
                "sub": n.get("sub", ""),
                "meta": n.get("meta", ""),
                "highlight": bool(n.get("highlight", False)),
            })
        else:
            step = n[0] if len(n) > 0 else f"{i:02d}"
            title = n[1] if len(n) > 1 else ""
            sub = n[2] if len(n) > 2 else ""
            meta = n[3] if len(n) > 3 else ""
            norm.append({"step": step, "title": title, "sub": sub, "meta": meta, "highlight": False})

    count = max(len(norm), 1)
    pad_x = 16
    gap = 44
    box_w = (width - pad_x * 2 - gap * (count - 1)) / count
    box_h = min(190, height - 60)
    top_y = (height - box_h) / 2
    mid_y = top_y + box_h / 2

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" role="img" style="font-family:\'IBM Plex Sans Thai\',system-ui,sans-serif">'
    ]
    parts.append(
        f'<defs><marker id="exArrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">'
        f'<path d="M0,1 L9,5 L0,9 z" fill="{_esc(accent)}"/></marker></defs>'
    )

    for idx, item in enumerate(norm):
        x = pad_x + idx * (box_w + gap)
        hi = item["highlight"]
        fill = accent if hi else "#F8FAFC"
        stroke = accent if hi else "#CBD5E1"
        bar_fill = "#FFFFFF" if hi else accent
        step_bg = "rgba(255,255,255,0.2)" if hi else "#EFF6FF"
        step_fg = "#FFFFFF" if hi else accent
        title_fg = "#FFFFFF" if hi else "#0F172A"
        sub_fg = "rgba(255,255,255,0.88)" if hi else "#475569"
        meta_fg = "rgba(255,255,255,0.78)" if hi else "#64748B"

        parts.append(
            f'<rect x="{x:.1f}" y="{top_y:.1f}" width="{box_w:.1f}" height="{box_h:.1f}" '
            f'rx="12" fill="{fill}" stroke="{stroke}" stroke-width="1.8"/>'
        )
        parts.append(
            f'<rect x="{x:.1f}" y="{top_y:.1f}" width="{box_w:.1f}" height="6" rx="3" fill="{bar_fill}"/>'
        )
        parts.append(
            f'<rect x="{x + 18:.1f}" y="{top_y + 22:.1f}" width="46" height="28" rx="6" fill="{step_bg}"/>'
        )
        parts.append(
            f'<text x="{x + 41:.1f}" y="{top_y + 41:.1f}" text-anchor="middle" '
            f'font-size="14" font-weight="700" fill="{step_fg}">{_esc(item["step"])}</text>'
        )
        parts.append(
            f'<text x="{x + 18:.1f}" y="{top_y + 84:.1f}" font-size="20" font-weight="700" '
            f'fill="{title_fg}">{_esc(item["title"])}</text>'
        )
        if item["sub"]:
            parts.append(
                f'<text x="{x + 18:.1f}" y="{top_y + 116:.1f}" font-size="16" '
                f'fill="{sub_fg}">{_esc(item["sub"])}</text>'
            )
        if item["meta"]:
            parts.append(
                f'<text x="{x + 18:.1f}" y="{top_y + box_h - 20:.1f}" font-size="14" font-weight="600" '
                f'fill="{meta_fg}">{_esc(item["meta"])}</text>'
            )

        if idx < count - 1:
            ax1 = x + box_w + 6
            ax2 = x + box_w + gap - 8
            parts.append(
                f'<line x1="{ax1:.1f}" y1="{mid_y:.1f}" x2="{ax2:.1f}" y2="{mid_y:.1f}" '
                f'stroke="{_esc(accent)}" stroke-width="2.5" marker-end="url(#exArrow)"/>'
            )

    parts.append("</svg>")
    return "".join(parts)


def svg_arch_layers(layers, width=1420, height=440, accent="#1E3A8A"):
    """Static stacked horizontal architecture diagram (print-safe, no click steps).

    layers: list of dicts:
      {"label": "Presentation", "sub": "Web / Mobile", "items": ["Dashboard", "Shopfloor Tablet"], "fill": "#EFF6FF"}
    """
    count = max(len(layers), 1)
    pad_x = 12
    pad_y = 14
    gap_y = 24
    row_h = (height - pad_y * 2 - gap_y * (count - 1)) / count
    lbl_w = 260
    content_x = pad_x + lbl_w + 18
    content_w = width - content_x - pad_x

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" role="img" style="font-family:\'IBM Plex Sans Thai\',system-ui,sans-serif">'
    ]
    parts.append(
        f'<defs><marker id="exDown" markerWidth="9" markerHeight="9" refX="4.5" refY="7" orient="auto">'
        f'<path d="M1,1 L4.5,8 L8,1 z" fill="#64748B"/></marker></defs>'
    )

    for idx, layer in enumerate(layers):
        y = pad_y + idx * (row_h + gap_y)
        label = layer.get("label", "")
        sub = layer.get("sub", "")
        items = layer.get("items", [])
        is_primary = layer.get("primary", idx == 0)
        lbl_fill = accent if is_primary else "#1E293B"
        row_bg = layer.get("fill", "#F8FAFC")

        parts.append(
            f'<rect x="{pad_x}" y="{y:.1f}" width="{width - pad_x * 2}" height="{row_h:.1f}" '
            f'rx="12" fill="{row_bg}" stroke="#CBD5E1" stroke-width="1.5"/>'
        )
        parts.append(
            f'<rect x="{pad_x}" y="{y:.1f}" width="{lbl_w}" height="{row_h:.1f}" '
            f'rx="12" fill="{lbl_fill}"/>'
        )
        # Flatten right corners of label block visually
        parts.append(
            f'<rect x="{pad_x + lbl_w - 14}" y="{y:.1f}" width="14" height="{row_h:.1f}" fill="{lbl_fill}"/>'
        )
        parts.append(
            f'<text x="{pad_x + 20}" y="{y + row_h * 0.44:.1f}" font-size="18" font-weight="700" '
            f'fill="#FFFFFF">{_esc(label)}</text>'
        )
        if sub:
            parts.append(
                f'<text x="{pad_x + 20}" y="{y + row_h * 0.72:.1f}" font-size="14" '
                f'fill="rgba(255,255,255,0.82)">{_esc(sub)}</text>'
            )

        if items:
            m_count = len(items)
            m_gap = 14
            pill_w = (content_w - 20 - m_gap * (m_count - 1)) / m_count
            pill_h = row_h - 24
            py = y + 12
            for j, text in enumerate(items):
                px = content_x + j * (pill_w + m_gap)
                parts.append(
                    f'<rect x="{px:.1f}" y="{py:.1f}" width="{pill_w:.1f}" height="{pill_h:.1f}" '
                    f'rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>'
                )
                parts.append(
                    f'<text x="{px + pill_w / 2:.1f}" y="{py + pill_h / 2 + 6:.1f}" text-anchor="middle" '
                    f'font-size="16" font-weight="600" fill="#0F172A">{_esc(text)}</text>'
                )

        if idx < count - 1:
            ay1 = y + row_h + 2
            ay2 = y + row_h + gap_y - 4
            cx = content_x + (content_w - 20) / 2
            parts.append(
                f'<line x1="{cx:.1f}" y1="{ay1:.1f}" x2="{cx:.1f}" y2="{ay2:.1f}" '
                f'stroke="#64748B" stroke-width="2" marker-end="url(#exDown)"/>'
            )

    parts.append("</svg>")
    return "".join(parts)


def svg_waterfall(items, width=1420, height=380, unit="MB", accent="#1E3A8A"):
    """Static financial/metric waterfall chart (print-safe, no click steps).

    items: list of dicts:
      {"label": "ต้นทุนปัจจุบัน", "value": 12.0, "type": "total"}
      {"label": "ลดของเสีย", "value": -2.4, "type": "delta"}
      {"label": "ลด OT", "value": -1.1, "type": "delta"}
      {"label": "ต้นทุนเป้าหมาย", "value": 8.5, "type": "total"}
    """
    pad_l, pad_r, pad_t, pad_b = 76, 40, 44, 78
    plot_w = width - pad_l - pad_r
    plot_h = height - pad_t - pad_b

    running = 0.0
    bars = []
    min_v = 0.0
    max_v = 0.0
    for it in items:
        v = float(it.get("value", 0))
        t = it.get("type", "delta")
        if t == "total":
            y0, y1 = 0.0, v
            running = v
        else:
            y0, y1 = running, running + v
            running = y1
        bars.append({"label": it.get("label", ""), "val": v, "type": t, "y0": y0, "y1": y1})
        min_v = min(min_v, y0, y1)
        max_v = max(max_v, y0, y1)

    span = max(max_v - min_v, 1.0)
    top_v = max_v + span * 0.14
    bot_v = min_v if min_v < 0 else 0.0
    total_span = max(top_v - bot_v, 1.0)

    def sy(val):
        return pad_t + plot_h * (1 - (val - bot_v) / total_span)

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" role="img" style="font-family:\'IBM Plex Sans Thai\',system-ui,sans-serif">'
    ]

    # Subtle horizontal gridlines
    for step in range(5):
        gv = bot_v + total_span * step / 4
        gy = sy(gv)
        parts.append(
            f'<line x1="{pad_l}" y1="{gy:.1f}" x2="{width - pad_r}" y2="{gy:.1f}" '
            f'stroke="#E2E8F0" stroke-width="1"/>'
        )
        parts.append(
            f'<text x="{pad_l - 12}" y="{gy + 5:.1f}" text-anchor="end" font-size="13" '
            f'fill="#64748B">{gv:.1f}</text>'
        )

    zero_y = sy(0.0)
    parts.append(
        f'<line x1="{pad_l}" y1="{zero_y:.1f}" x2="{width - pad_r}" y2="{zero_y:.1f}" '
        f'stroke="#94A3B8" stroke-width="1.8"/>'
    )

    n = max(len(bars), 1)
    slot_w = plot_w / n
    bar_w = min(130, slot_w * 0.58)

    for i, b in enumerate(bars):
        cx = pad_l + i * slot_w + slot_w / 2
        x = cx - bar_w / 2
        yt = min(sy(b["y0"]), sy(b["y1"]))
        yb = max(sy(b["y0"]), sy(b["y1"]))
        bh = max(yb - yt, 3.0)

        if b["type"] == "total":
            fill = accent
        elif b["val"] >= 0:
            fill = "#0F766E"
        else:
            fill = "#B91C1C"

        parts.append(
            f'<rect x="{x:.1f}" y="{yt:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" rx="6" fill="{fill}"/>'
        )

        # Connector to next bar
        if i < n - 1:
            end_y = sy(b["y1"])
            next_x = pad_l + (i + 1) * slot_w + slot_w / 2 - bar_w / 2
            parts.append(
                f'<line x1="{x + bar_w:.1f}" y1="{end_y:.1f}" x2="{next_x:.1f}" y2="{end_y:.1f}" '
                f'stroke="#94A3B8" stroke-width="1.4" stroke-dasharray="5 4"/>'
            )

        sign = "+" if (b["type"] == "delta" and b["val"] > 0) else ""
        val_txt = f"{sign}{b['val']:.2f} {unit}".strip()
        parts.append(
            f'<text x="{cx:.1f}" y="{yt - 10:.1f}" text-anchor="middle" font-size="16" '
            f'font-weight="700" fill="{fill}">{_esc(val_txt)}</text>'
        )
        parts.append(
            f'<text x="{cx:.1f}" y="{height - 38}" text-anchor="middle" font-size="16" '
            f'font-weight="600" fill="#0F172A">{_esc(b["label"])}</text>'
        )

    parts.append("</svg>")
    return "".join(parts)


# ---------------------------------------------------------------- CSS-3D model helpers (optional)
BOX_COLOR = "#2A2A2F"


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
    return (f'<i class="plane {cls}" style="{style}width:{w}px;height:{h}px;margin-top:-{h / 2}px;'
            f'transform:translate3d({x}px,{y}px,{z}px) rotateZ({deg}deg)"></i>')


def floor(w=900, h=900):
    return f'<i class="plane floor" style="width:{w}px;height:{h}px;transform:translate3d({-w / 2}px,{-h / 2}px,0px)"></i>'


def label3d(x, y, z, inner, step=None):
    s = f' data-s="{step}"' if step else ""
    return f'<div class="bb"{s} style="--p:translate3d({x}px,{y}px,{z}px)">{inner}</div>'


def model(inner, height=600, rx=60, rz=-28, sway=6, k=1.0, cy="55%", cls="", style=""):
    return (f'<div class="m3 {cls}" data-rx="{rx}" data-rz="{rz}" data-sw="{sway}" '
            f'style="height:{height}px;--k:{k};--cy:{cy};{style}"><div class="world">{inner}</div></div>')


# ---------------------------------------------------------------- the deck
class Talk:
    THEMES = {
        "executive": "#1E3A8A",   # Deep Navy corporate default
        "electric": "#FFD60A",
    }

    def __init__(self, title, event, date, speaker, affiliation="", accent=None, lang="th", theme=None):
        """theme="executive": formal light/white corporate boardroom theme (Deep Navy default).
        theme="electric": Black / Graphite / Electric Yellow.
        theme=None: standard keynote look."""
        global BOX_COLOR
        if theme and theme not in self.THEMES:
            raise SystemExit(f"unknown theme {theme}; choose from {list(self.THEMES)}")
        self.theme = theme
        accent = accent or (self.THEMES[theme] if theme else "#F5A524")
        if theme == "electric":
            BOX_COLOR = "#4A4A4A"
        self.title, self.event, self.date = title, event, date
        self.speaker, self.affiliation, self.accent, self.lang = speaker, affiliation, accent, lang
        self.slides = []
        self.extra_css = []
        self.scripts = []
        self.three = False

    def _default_dark(self, dark):
        if dark is None:
            return self.theme != "executive"
        return bool(dark)

    # ---- small builders
    @staticmethod
    def icon(name, cls=""):
        return f'{{{{ic:{name}|{cls}}}}}' if cls else f'{{{{ic:{name}}}}}'

    @staticmethod
    def head(title, legacy_title=None):
        """Headline only (Action Title in executive mode): one line, clear takeaway."""
        if legacy_title is not None:
            title = legacy_title
        return f'<div class="hd"><h2>{title}</h2></div>'

    def css(self, text):
        self.extra_css.append(text)

    def script(self, js, three=False):
        self.scripts.append(js)
        self.three = self.three or three

    def _foot(self):
        return (f'<div class="ft"><span>{self.event} · {self.date}</span><span>{self.speaker}</span>'
                f'<b>{{{{pn}}}}</b></div>')

    # ---- slide types
    def slide(self, body, notes="", src=None, concept=None, steps=False, dark=False, cls=None, accent=None):
        """Standard content slide. In theme="executive", defaults to static (no entrance motion)."""
        if cls is None:
            cls = "static" if (self.theme == "executive" and not steps) else ""
        extra = ""
        if src:
            extra += f'<div class="src">{src}</div>'
        if concept:
            extra += f'<div class="concept">{concept}</div>'
        extra = '<div class="ftl"></div>' + extra
        k = ("s dark " if dark else "s ") + cls
        self._add(f'<section class="{k.strip()}" style="--pc:{accent or self.accent}">{body}\n{extra}{self._foot()}',
                  notes, steps, "content")

    def cover(self, kicker, title, sub=None, meta="", art="", notes="", steps=False, dark=None):
        """Cover slide. Defaults to light corporate cover (dark=False) in executive theme."""
        is_dark = self._default_dark(dark)
        who = (f'<div class="who a" style="--d:.6s"><b>{self.speaker}</b>'
               f'<span>{self.affiliation}</span></div>')
        sub_html = f'<p class="sub a" style="--d:.4s">{sub}</p>' if sub else ""
        meta_html = f'<div class="cover-meta a" style="--d:.5s">{meta}</div>' if meta else ""
        artw = f'<div class="cv-3d">{art}</div>' if art else ""
        cls = "s dark" if is_dark else "s static"
        self._add(f'<section class="{cls}" style="--pc:{self.accent}"><div class="cover-bg"></div><div class="gridbg"></div>\n'
                  f'<div class="cv"><div class="kick a" style="--d:.1s">{kicker}</div>'
                  f'<h1 class="a" style="--d:.25s">{title}</h1>{sub_html}{meta_html}{who}</div>{artw}',
                  notes, steps, "cover")

    def divider(self, no, title, sub="", icon="workflow", notes="", accent=None, dark=None):
        """Section opener. Defaults to light corporate divider (dark=False) in executive theme."""
        is_dark = self._default_dark(dark)
        cls = "s part dark" if is_dark else "s part static"
        self._add(f'<section class="{cls}" style="--pc:{accent or self.accent}"><div class="dv">'
                  f'<div class="no a" style="--d:.05s">{no}</div><h2 class="a" style="--d:.2s">{title}</h2>'
                  f'<p class="a" style="--d:.35s">{sub}</p></div>'
                  f'<div class="dv-art a pop" style="--d:.5s">{{{{ic:{icon}}}}}</div><div class="pn">{{{{pn}}}}</div>',
                  notes, False, "divider")

    def statement(self, label, quote, icon="file-text", notes="", accent=None, dark=None):
        """Key executive takeaway statement slide."""
        is_dark = self._default_dark(dark)
        cls = "s dark static" if is_dark else "s static"
        self._add(f'<section class="{cls}" style="--pc:{accent or self.accent}"><div class="glow"></div>'
                  f'<div class="stm"><div class="lab">{label}</div><blockquote>{quote}</blockquote></div>'
                  f'<div class="stm-art">{{{{ic:{icon}}}}}</div><div class="pn">{{{{pn}}}}</div>',
                  notes, False, "statement")

    def closing(self, kicker, title, art="", extra="", notes="", steps=False, accent=None, dark=None):
        is_dark = self._default_dark(dark)
        cls = "s dark" if is_dark else "s static"
        who = (f'<div class="who a" style="--d:.5s"><b>{self.speaker}</b><span>{self.affiliation}</span></div>')
        artw = f'<div class="cv-3d">{art}</div>' if art else ""
        self._add(f'<section class="{cls}" style="--pc:{accent or self.accent}"><div class="cover-bg"></div><div class="gridbg"></div>\n'
                  f'<div class="cv end"><div class="kick a" style="--d:.1s">{kicker}</div>'
                  f'<h1 class="a" style="--d:.25s">{title}</h1>{who}{extra}</div>{artw}',
                  notes, steps, "closing")

    def _add(self, opened_html, notes, steps, kind):
        self.slides.append({"html": opened_html, "notes": notes or "", "steps": steps, "kind": kind})

    # ---- assemble
    def build(self, out, forbid=()):
        """Write the deck. forbid = words that must never appear (e.g. confidential client names)."""
        used, missing, warns = set(), set(), []
        parts = []
        for i, s in enumerate(self.slides, 1):
            h = s["html"]
            if not s["steps"] and "data-s=" in h:
                warns.append(f"slide {i}: data-s removed (click steps only on steps=True slides)")
                h = re.sub(r'\sdata-s="\d+"', "", h)
            h = h.replace("{{pn}}", f"{i} / {len(self.slides)}")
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
