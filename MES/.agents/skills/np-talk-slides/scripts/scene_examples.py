"""scene_examples.py - working builders for illustrated explainer scenes (see references/explainer-animation.md).

Each builder draws one content shape. Every visible word comes from the arguments (or a neutral default
in `words`), so the same builder serves any topic: copy it into the talk's own script, pass the talk's
running example, change the drawing if the topic needs another picture. Each returns slide-body HTML for
t.slide(..., steps=True); add the CSS once with t.css(CSS). Pictures given as `pics` may be inline SVG or
HTML (an icon is {{ic:name}}); without them a neutral icon tile is drawn (icon_tile).

  problem_story(texts, bars, app, words)   one paper item travels through 3 scenes + a time bar; last click:
                                           the better way is one arc, the middle step greys out
  era_cards(eras, pics, hot)               generations / versions / history: one picture card per click
  zone_flow(zones, forms, bands, seam)     stations left to right (optionally inside two zones), a packet travels
                                           and changes its label at each station
  request_response(req, res, client_label, server_label, captions, words)
                                           tap -> request -> server checks/reads -> response -> list fills, 4.8 s loop
  ladder(levels, pics, data)               4 cards as a staircase (data -> information -> knowledge -> action)
  levels_scale(levels, pics, marker)       rows top-down, each with its own tempo (clock + ticking strip); last
                                           click data rises (fewer, bigger dots higher up)
  analogy_tiers(captions, payoff, words)   layers shown as an everyday place (front room / kitchen / store room)
  responsibility_grid(rows, cols, pics_labels, examples, pics, legend)
                                           who-does-what grid under one picture per column (pizza analogy)
  event_scene(items, words)                a system in operation: ship, crash + restart, config, v1 -> v2, scale
  metric_waterfall(inputs, rows, result, total, inputs_label)
                                           compute a metric: each click removes one loss from a bar, then the formula
  bucket_sort(buckets, tile_label)         causes sorted into labelled bins, tiles fall in; last click: data sources
  artefact_build(card, sid, scenarios, invest, go, talk, tags)
                                           an artefact writes itself on a card -> conversation -> second artefact
                                           flips in -> edge case -> quality checklist
  priority_columns(cols, unit, limit, bar_label, limit_label)
                                           cards drop into labelled columns, an effort bar grows to a limit line
  problem_fix_pairs(items, per, before, after)
                                           the problem on today's form is circled, the fix slides in with a tick
  principle_examples(items, start, cols, miss_label, spec_label)
                                           principles / rules / screen states: per card a mini screen doing it,
                                           a red "without it" line and an optional green "how we build it" line
  icon_tile(icon, caption)                 the neutral default picture
"""
MONO = 'ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace'


def ds(n):
    return f' data-s="{n}"' if n is not None else ""


CSS = r"""
/* ---------- shared ---------- */
.ayln:not([fill]){fill:none}
.ayln{stroke:#111214;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
svg .ayk{stroke:#111214;stroke-width:2.5;stroke-linejoin:round}
.aysp{transform-box:fill-box;transform-origin:center}
.s.on .aysp{animation:ayspin 2.4s linear infinite}
.s.on .aysp.f{animation-duration:1.1s}
@keyframes ayspin{to{transform:rotate(360deg)}}
@keyframes aywin{0%,19%{opacity:1}20%,100%{opacity:0}}
.ayblk{animation:ayblk 1.2s calc(var(--i,0)*.3s) infinite}
@keyframes ayblk{0%,100%{opacity:1}50%{opacity:.15}}
@keyframes aypuff{0%{opacity:.9;transform:translate(0,0) scale(.6)}100%{opacity:0;transform:translate(14px,-46px) scale(1.7)}}

/* ---------- neutral picture: an icon tile ---------- */
.aytile{position:relative;height:150px;border-radius:18px;background:#fff;box-shadow:inset 0 0 0 2.5px #111214;display:grid;place-items:center;overflow:hidden}
.aytile>.ico{width:68px;height:68px;color:color-mix(in srgb,var(--pc) 70%,#000);position:relative;z-index:1}
.aytile::before{content:"";position:absolute;left:50%;top:50%;width:110px;height:110px;margin:-55px 0 0 -55px;border-radius:50%;background:color-mix(in srgb,var(--pc) 22%,#fff)}
.aytile::after{content:"";position:absolute;left:50%;top:50%;width:110px;height:110px;margin:-55px 0 0 -55px;border-radius:50%;outline:3px solid var(--pc);outline-offset:0;opacity:0}
.s.on .in .aytile::after,.s.on .aytile.in::after{animation:ayring 2.4s .4s infinite ease-out}
.aytile>em{position:absolute;left:10px;bottom:8px;font-style:normal;font-size:14px;font-weight:700;color:#5F6068;z-index:1}
@keyframes ayring{0%{opacity:.8;outline-offset:0}100%{opacity:0;outline-offset:46px}}

/* ---------- era cards ---------- */
.ayi{display:grid;grid-template-columns:repeat(var(--n,4),1fr);gap:22px}
.ayic{background:var(--soft);border-radius:22px;padding:14px 16px 18px;display:flex;flex-direction:column;gap:4px;position:relative}
.ayic>svg{width:100%;height:auto;display:block;margin-bottom:8px;overflow:visible}
.ayic>.aytile{height:200px;margin-bottom:8px}
.ayic small{font-size:16px;font-weight:700;color:color-mix(in srgb,var(--pc) 70%,#000)}
.ayic b{font-size:24px;line-height:1.3}
.ayic>span{font-size:18px;color:#3A3B42;line-height:1.4}
.ayic:not(:last-child)::after{content:"";position:absolute;right:-17px;top:110px;width:11px;height:11px;border-top:3px solid #9C9DA4;border-right:3px solid #9C9DA4;transform:rotate(45deg)}
.ayic.hot{background:color-mix(in srgb,var(--pc) 13%,#fff);box-shadow:inset 0 0 0 3px var(--pc)}
.s.on .ayic.hot.in{animation:aygl 2.2s 1s infinite}
@keyframes aygl{0%{box-shadow:inset 0 0 0 3px var(--pc),0 0 0 0 color-mix(in srgb,var(--pc) 55%,transparent)}100%{box-shadow:inset 0 0 0 3px var(--pc),0 0 0 22px transparent}}
@keyframes aysig{to{stroke-dashoffset:-14}}

/* ---------- zone flow: stations, optional two zones, a travelling packet ---------- */
.ayf{position:relative;padding:14px 14px 16px}
.ayf.bz{padding-top:50px}
.ayfb{position:absolute;top:0;bottom:0;border-radius:24px}
.ayf .ayfb>em{position:absolute;left:18px;top:10px;font-style:normal;font-size:17px;font-weight:700;border-radius:999px;padding:3px 14px;color:#fff!important}
.ayf .ayfb.z2>em{left:auto;right:18px}
.ayfb.z1{left:0;background:#F1ECE4}.ayfb.z1>em{background:#7A6A58}
.ayfb.z2{right:0;background:#EAF1F9}.ayfb.z2>em{background:#3B6E9E}
.ayfb.z2>.seam{position:absolute;left:-8px;top:12px;transform:translateX(-50%);font-size:14px;font-weight:700;color:#5F6068;background:#fff;border:2px dashed #9C9DA4;border-radius:999px;padding:2px 10px;white-space:nowrap;z-index:1}
.ayfg{position:relative;display:grid;grid-template-columns:repeat(var(--n,5),1fr);gap:16px}
.ayfg>div>svg{width:100%;height:auto;display:block;overflow:visible}
.ayfg>div>.aytile{height:140px}
.ayft>div{display:flex;flex-direction:column;gap:3px;padding:0 6px}
.ayft small{font-size:16px;font-weight:700;color:color-mix(in srgb,var(--pc) 70%,#000)}
.ayft b{font-size:22px;line-height:1.3}
.ayft span{font-size:17px;color:#3A3B42;line-height:1.4}
.ayfp{position:relative;height:56px;margin:8px 0 12px}
.ayfp>.tr{position:absolute;left:2%;right:2%;top:50%;height:8px;margin-top:-4px;display:flex;gap:0}
.ayfp>.tr>i{flex:1;background:#9C9DA4;opacity:0;transition:opacity .5s}
.ayfp>.tr>i.in{opacity:1}
.ayfp>.tr>i:first-child{border-radius:4px 0 0 4px}.ayfp>.tr>i:last-child{border-radius:0 4px 4px 0}
.ayfk{position:absolute;inset:0}
.ayfk>.pkt{position:absolute;left:0;top:50%;height:40px;margin-top:-20px;opacity:0}
.s.on .ayfk.in>.pkt{animation:aypk var(--dur) linear infinite}
@keyframes aypk{0%{opacity:0;transform:translateX(0)}3%,96%{opacity:1}100%{opacity:0;transform:translateX(1390px)}}
.ayfk em{position:absolute;left:0;top:0;transform:translateX(-50%);white-space:nowrap;font-style:normal;font-family:MONO;font-size:17px;font-weight:700;
  background:#111214;color:#fff;border-radius:999px;padding:8px 16px;box-shadow:0 0 0 5px color-mix(in srgb,var(--pc) 45%,transparent);opacity:0}
.s.on .ayfk.in em{animation:var(--an) var(--dur) calc(var(--i)*2s) infinite}

/* ---------- Client and Server ---------- */
.ayc>svg{width:100%;height:auto;display:block;overflow:visible}
.ayc text{font-weight:700}
.ayc .mono{font-family:MONO}
.ayc .rip{transform-box:fill-box;transform-origin:center;opacity:0}
.s.on .ayc .rip{animation:ayrip 4.8s infinite}
@keyframes ayrip{0%{opacity:.9;transform:scale(.5)}9%{opacity:0;transform:scale(2.2)}100%{opacity:0}}
.ayc .req{opacity:0}
.s.on .ayc .req{animation:ayreq 4.8s infinite cubic-bezier(.45,0,.3,1)}
@keyframes ayreq{0%,5%{opacity:0;transform:translateX(0)}8%{opacity:1;transform:translateX(0)}30%{opacity:1;transform:translateX(410px)}33%,100%{opacity:0;transform:translateX(410px)}}
.ayc .rsp{opacity:0}
.s.on .ayc .rsp{animation:ayres 4.8s infinite cubic-bezier(.45,0,.3,1)}
@keyframes ayres{0%,55%{opacity:0;transform:translateX(0)}58%{opacity:1;transform:translateX(0)}80%{opacity:1;transform:translateX(-400px)}83%,100%{opacity:0;transform:translateX(-400px)}}
.s.on .ayc .busy{animation:aybusy 4.8s infinite}
@keyframes aybusy{0%,31%{fill:#3A3B42}33%,37%,41%,45%,49%{fill:#69DB7C}35%,39%,43%,47%{fill:#2B2D33}56%,100%{fill:#3A3B42}}
.ayc .dbh{opacity:0}
.s.on .ayc .dbh{animation:aydbh 4.8s infinite}
@keyframes aydbh{0%,38%{opacity:0}42%,54%{opacity:1}58%,100%{opacity:0}}
.ayc .chk{opacity:0;transform-box:fill-box;transform-origin:center}
.s.on .ayc .chk{animation:aychk 4.8s infinite}
@keyframes aychk{0%,33%{opacity:0;transform:scale(.4)}37%,54%{opacity:1;transform:none}58%,100%{opacity:0}}
.ayc .lst{opacity:0}
.s.on .ayc .lst{animation:aylst 4.8s calc(var(--i)*.12s) infinite}
@keyframes aylst{0%,81%{opacity:0}84%,97%{opacity:1}100%{opacity:0}}
.ayc .spin{opacity:0}
.s.on .ayc .spin{animation:ayspn 4.8s infinite}
@keyframes ayspn{0%,7%{opacity:0}9%,79%{opacity:1}81%,100%{opacity:0}}
.ayc .lane{stroke-dasharray:10 9}
.s.on .ayc .lane{animation:aysig 1s linear infinite}
.ayc .lane.b{animation-direction:reverse}
.aycc{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:12px}
.aycc>div{display:grid;grid-template-columns:40px 1fr;gap:12px;align-items:start;background:var(--soft);border-radius:16px;padding:14px 16px}
.aycc i{font-style:normal;width:36px;height:36px;border-radius:50%;background:#111214;color:#fff;display:grid;place-items:center;font-size:17px;font-weight:700}
.aycc b{display:block;font-size:20px}.aycc span{display:block;font-size:17px;color:#3A3B42;line-height:1.4}
""".replace("MONO", MONO)


# ---------------------------------------------------------------- neutral picture
def _fit(text, width, per_char=6):
    """SVG text attribute that squeezes a label longer than `width` user units (rough Thai width estimate)."""
    bare = sum(1 for ch in text if not ("\u0e31" <= ch <= "\u0e3a" or "\u0e47" <= ch <= "\u0e4e" or ch == "\u0e34"))
    return f' textLength="{width}" lengthAdjust="spacingAndGlyphs"' if bare * per_char > width else ""


def icon_tile(icon, caption=""):
    """The default picture when a builder gets no drawing: an icon on a soft disc, a ring pulses when shown."""
    cap = f"<em>{caption}</em>" if caption else ""
    return f'<div class="aytile">{{{{ic:{icon}}}}}{cap}</div>'


# ---------------------------------------------------------------- era cards
def era_cards(eras, pics=None, hot=None):
    """Generations, versions, history. eras: (kicker, title, line[, icon]) x N, one card per click.
    pics: optional list of N pictures (inline SVG/HTML) that replace the icon tiles.
    hot: index of the highlighted card (default the last one = today)."""
    n = len(eras)
    hot = n - 1 if hot is None else hot
    out = []
    for i, e in enumerate(eras):
        k, b, t = e[:3]
        pic = pics[i] if pics else icon_tile(e[3] if len(e) > 3 else "sparkles")
        h = " hot" if i == hot else ""
        out.append(f'<div class="ayic{h}"{ds(i + 1)}>{pic}<small>{k}</small><b>{b}</b><span>{t}</span></div>')
    return f'<div class="ayi" style="--n:{n}" data-scene="eras">{"".join(out)}</div>'


# ---------------------------------------------------------------- zone flow
def zone_flow(zones, forms, bands=None, seam="", pics=None):
    """Stations left to right; the data (or a part, a document) changes form at each one.
    zones: (kicker, title, line[, icon]) x N, one per click. forms: N labels the packet shows on its way
    (click N+1 starts the packet). bands: optional [(label, n_first), (label, n_rest)] - two tinted zones
    behind the stations (e.g. "หน้าร้าน" / "หลังบ้าน"); seam: a dashed pill on their border.
    pics: optional N pictures replacing the icon tiles."""
    n = len(zones)
    pics = pics or [icon_tile(z[3] if len(z) > 3 else "sparkles") for z in zones]
    cells = "".join(f'<div{ds(i + 1)}>{p}</div>' for i, p in enumerate(pics))
    txt = "".join(f'<div{ds(i + 1)}><small>{z[0]}</small><b>{z[1]}</b><span>{z[2]}</span></div>' for i, z in enumerate(zones))
    seg = "".join(f'<i{ds(i + 1)}></i>' for i in range(n))
    m = len(forms)
    ems = "".join(f'<em style="--i:{i}">{x}</em>' for i, x in enumerate(forms))
    key = f"ayw{m}"
    style = (f'<style>@keyframes {key}{{0%,{100 / m - 1:.2f}%{{opacity:1}}{100 / m:.2f}%,100%{{opacity:0}}}}</style>')
    bz = ""
    if bands:
        (l1, n1), (l2, _) = bands
        w1 = n1 / n * 100
        sm = f'<span class="seam">{seam}</span>' if seam else ""
        bz = (f'<div class="ayfb z1" style="width:calc({w1:.2f}% - 8px)"><em>{l1}</em></div>'
              f'<div class="ayfb z2" style="width:calc({100 - w1:.2f}% - 8px)"><em>{l2}</em>{sm}</div>')
    return (f'{style}<div class="ayf{" bz" if bands else ""}" style="--n:{n};--an:{key};--dur:{2 * m}s" data-scene="zone-flow">{bz}'
            f'<div class="ayfg">{cells}</div>'
            f'<div class="ayfp"><div class="tr">{seg}</div><div class="ayfk"{ds(n + 1)}><div class="pkt">{ems}</div></div></div>'
            f'<div class="ayfg ayft">{txt}</div></div>')


# ---------------------------------------------------------------- Client and server
RR_WORDS = dict(screen="รายการล่าสุด", button="โหลดข้อมูล", check="✓ ตรวจสิทธิ์แล้ว",
                req_lane="Request →", res_lane="← Response", client="Client", server="Server")


def request_response(req, res, client_label, server_label, captions, words=None):
    """One loop of 4.8 s: tap, request travels, server checks and reads, response returns, list fills.
    req / res: short text on the travelling pills (e.g. "GET /orders", "200 · 12 รายการ").
    captions: (bold, text) x4 under the picture. words: overrides of RR_WORDS (labels inside the drawing).
    Clicks: 1 client, 2 request lane, 3 server, 4 response lane."""
    w = {**RR_WORDS, **(words or {})}
    rows = "".join(f'<g class="lst" style="--i:{i}"><rect x="226" y="{108 + 34 * i}" width="166" height="26" rx="5" fill="#F1F2F4"/>'
                   f'<circle cx="240" cy="{121 + 34 * i}" r="6" fill="{c}"/>'
                   f'<rect x="254" y="{116 + 34 * i}" width="{w}" height="10" rx="3" fill="#A5A6AD"/></g>'
                   for i, (c, w) in enumerate([("#E03131", 100), ("#FFB347", 80), ("#2F9E44", 116), ("#E03131", 64)]))
    units = "".join(f'<rect x="1078" y="{48 + 46 * i}" width="150" height="36" rx="5" fill="#3A3B42"/>'
                    f'<circle class="busy" cx="1096" cy="{66 + 46 * i}" r="6" fill="#3A3B42" style="animation-delay:{0.08 * i}s"/>'
                    f'<rect x="1112" y="{62 + 46 * i}" width="94" height="7" rx="3" fill="#5F6068"/>' for i in range(4))
    return (
        f'<div class="ayc" data-scene="client-server"><svg viewBox="0 0 1420 330"><g transform="translate(-60 0)">'
        # client
        f'<g{ds(1)}>'
        '<rect x="200" y="20" width="210" height="276" rx="22" fill="#111214"/>'
        '<rect x="214" y="40" width="182" height="236" rx="6" fill="#fff"/>'
        '<rect x="214" y="40" width="182" height="34" rx="6" fill="var(--pc)"/><rect x="214" y="60" width="182" height="14" fill="var(--pc)"/>'
        f'<text x="305" y="63" text-anchor="middle" font-size="16" fill="#111214">{w["screen"]}</text>'
        '<g class="spin"><circle cx="305" cy="160" r="16" fill="none" stroke="#E3E5EA" stroke-width="5"/>'
        '<path class="aysp f" d="M305 144 a16 16 0 0 1 16 16" fill="none" stroke="var(--pc)" stroke-width="5" stroke-linecap="round"/></g>'
        f'{rows}'
        '<rect x="232" y="240" width="146" height="28" rx="8" fill="#111214"/>'
        f'<text x="305" y="259" text-anchor="middle" font-size="14" fill="#fff">{w["button"]}</text>'
        '<circle class="rip" cx="305" cy="254" r="16" fill="none" stroke="var(--pc)" stroke-width="5"/>'
        f'<text x="305" y="322" text-anchor="middle" font-size="20" fill="#111214">{w["client"]} · {client_label}</text></g>'
        # request lane
        f'<g{ds(2)}><line class="lane" x1="420" y1="110" x2="1040" y2="110" stroke="#5F6068" stroke-width="4"/>'
        '<path d="M1040 110 l-16 -9 v18 z" fill="#5F6068"/>'
        f'<text x="730" y="92" text-anchor="middle" font-size="18" fill="#5F6068">{w["req_lane"]}</text>'
        f'<g class="req"><rect x="430" y="88" width="200" height="44" rx="10" fill="#111214"/>'
        f'<text class="mono" x="530" y="116" text-anchor="middle" font-size="16" fill="#fff">{req}</text></g></g>'
        # response lane
        f'<g{ds(4)}><line class="lane b" x1="420" y1="214" x2="1040" y2="214" stroke="var(--pc)" stroke-width="4"/>'
        '<path d="M420 214 l16 -9 v18 z" fill="var(--pc)"/>'
        f'<text x="730" y="258" text-anchor="middle" font-size="18" fill="#5F6068">{w["res_lane"]}</text>'
        f'<g class="rsp"><rect x="830" y="192" width="200" height="44" rx="10" fill="var(--pc)" stroke="#111214" stroke-width="2.5"/>'
        f'<text class="mono" x="930" y="220" text-anchor="middle" font-size="16" fill="#111214">{res}</text></g></g>'
        # server
        f'<g{ds(3)}>'
        '<rect x="1064" y="30" width="178" height="236" rx="12" fill="#2B2D33"/>'
        f'{units}'
        '<ellipse class="dbh" cx="1316" cy="168" rx="62" ry="84" fill="color-mix(in srgb,var(--pc) 35%,transparent)"/>'
        '<path d="M1272 120 v92 a44 13 0 0 0 88 0 v-92" fill="#DDE6F0" class="ayln"/>'
        '<path d="M1272 150 a44 13 0 0 0 88 0 M1272 180 a44 13 0 0 0 88 0" class="ayln"/>'
        '<ellipse cx="1316" cy="120" rx="44" ry="13" fill="#fff" class="ayln"/>'
        '<line x1="1242" y1="170" x2="1272" y2="170" stroke="#5F6068" stroke-width="4"/>'
        '<g class="chk"><rect x="1090" y="6" width="126" height="32" rx="16" fill="#2F9E44"/>'
        f'<text x="1153" y="28" text-anchor="middle" font-size="15" fill="#fff">{w["check"]}</text></g>'
        f'<text x="1220" y="322" text-anchor="middle" font-size="20" fill="#111214">{w["server"]} · {server_label}</text></g>'
        '</g></svg></div>'
        '<div class="aycc">'
        + "".join(f'<div{ds(i + 1)}><i>{i + 1}</i><div><b>{b}</b><span>{s}</span></div></div>' for i, (b, s) in enumerate(captions))
        + '</div>')


# ---------- problem story (one paper item travels through three scenes) ----------
CSS += r"""
.axjt{margin-top:26px;display:grid;grid-template-columns:170px 1fr;gap:12px 20px;align-items:center}
.axjt>b{font-size:19px;line-height:1.3}
.axjb{display:flex;height:44px;border-radius:12px;background:#ECECEF;overflow:hidden}
.axjb>div{position:relative;height:100%;opacity:1!important;transform:none!important}
.axjb>div+div{border-left:2px solid #fff}
.axjb>div>i{position:absolute;left:0;top:0;bottom:0;width:0;background:#4E4F57;transition:width 1.1s cubic-bezier(.4,0,.2,1)}
.axjb>div.in>i{width:100%}
.axjb>div>span{position:absolute;left:12px;top:50%;transform:translateY(-50%);font-size:16px;font-weight:700;color:#fff;white-space:nowrap;opacity:0;transition:opacity .4s .7s}
.axjb>div.in>span{opacity:1}
.axjb.app{background:none;align-items:center;gap:14px;overflow:visible}
.axjb.app>div{flex:0 0 22px;border-radius:8px;overflow:hidden}
.axjb.app>div>i{background:var(--pc)}
.axjb.app>em{font-size:20px;font-weight:700}
.axk{position:relative}
.axk+.axjt{margin-top:30px}
.axk+.axjt .axjb{height:50px}
.axk+.axjt>b{font-size:20px}
.axk+.axjt .axjb>div>span{font-size:17px}
.axkg{display:grid;grid-template-columns:440px 50px 440px 50px 440px;align-items:stretch}
.axkc{background:var(--soft);border-radius:22px;padding:18px 18px 22px;display:flex;flex-direction:column;gap:6px;position:relative}
.axkc>svg{width:404px;height:202px;margin-bottom:6px;display:block;overflow:visible}
.axkc>.tx small{display:block;font-size:17px;font-weight:700;color:color-mix(in srgb,var(--pc) 70%,#000)}
.axkc>.tx b{display:block;font-size:27px;line-height:1.3}
.axkc>.tx span{display:block;font-size:20px;color:#3A3B42;line-height:1.4}
.axka{display:grid;place-items:center;color:#9C9DA4}.axka .ico{width:36px;height:36px}
.axk svg .ln:not([fill]){fill:none}
.axk svg .ln{stroke:#111214;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
/* scene 1: the event (alert badge blinks, status light goes off), hand-writing draws line by line */
.axk .alert{transform-box:fill-box;transform-origin:center}
.s.on .axkc.in .alert{animation:axkpopin .5s .3s cubic-bezier(.3,1.6,.5,1) both}
@keyframes axkpopin{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}
.axk .red{fill:#F4CACA}
.s.on .axkc.in .red{animation:axkblink .9s 2s infinite}
@keyframes axkblink{0%,100%{fill:#E03131}50%{fill:#F4CACA}}
.axk .grn{fill:#2F9E44}.s.on .axkc.in .grn{animation:axkoff .3s 1.9s both}
@keyframes axkoff{to{fill:#C9E7CF}}
.axk .hw{fill:none;stroke:#5F6068;stroke-width:2.6;stroke-linecap:round;stroke-dasharray:70;stroke-dashoffset:70}
.s.on .axkc.in .hw{animation:axkdraw .7s calc(2.4s + var(--i)*.75s) forwards}
@keyframes axkdraw{to{stroke-dashoffset:0}}
.axk .pen{transform-box:fill-box}
.s.on .axkc.in .pen{animation:axkpen .75s 2.4s 4 ease-in-out}
@keyframes axkpen{0%{transform:translate(0,0)}100%{transform:translate(46px,0)}}
/* scene 2: cells fill one by one, two red typos, version files pop */
.axk .cell{opacity:0}
.s.on .axkc.in .cell{animation:axkpop .25s calc(.5s + var(--i)*.11s) forwards}
.axk .ver{opacity:0;transform-box:fill-box;transform-origin:center}
.s.on .axkc.in .ver{animation:axkver .4s calc(2.6s + var(--i)*.45s) cubic-bezier(.3,1.6,.5,1) forwards}
@keyframes axkpop{to{opacity:1}}
@keyframes axkver{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}
/* scene 3: report bars grow, calendar flips Mon..Fri, bubble */
.axk .bar{transform-box:fill-box;transform-origin:bottom;transform:scaleY(0)}
.s.on .axkc.in .bar{animation:axkbar .6s calc(.4s + var(--i)*.15s) cubic-bezier(.2,.8,.2,1) forwards}
@keyframes axkbar{to{transform:none}}
.axk .day{opacity:0}
.s.on .axkc.in .day{animation:axkday .55s calc(.3s + var(--i)*.55s) both}
.s.on .axkc.in .day.last{animation-name:axkpop;animation-fill-mode:forwards}
@keyframes axkday{0%{opacity:0}10%,90%{opacity:1}100%{opacity:0}}
.axk .bub{opacity:0}
.s.on .axkc.in .bub{animation:axkpop .4s 3.2s forwards}
/* flying paper between scenes */
.axkf{position:absolute;width:0;height:0;z-index:3}
.axkf>i{position:absolute;left:0;top:0;width:36px;height:44px;background:#fff;border:2.5px solid #111214;border-radius:4px;opacity:0;
  background-image:repeating-linear-gradient(#fff 0 8px,#A5A6AD 8px 10px);background-size:24px 30px;background-position:4px 6px;background-repeat:no-repeat}
.s.on .axkf.in>i{animation:axkfly 1.5s .15s cubic-bezier(.45,0,.3,1) both}
@keyframes axkfly{0%{opacity:1;transform:translate(0,0) rotate(-8deg)}50%{opacity:1;transform:translate(calc(var(--dx)/2),-70px) rotate(14deg)}
  85%{opacity:1;transform:translate(var(--dx),var(--dy)) rotate(4deg)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) rotate(4deg)}}
/* step 4: the app path */
.axko{position:absolute;inset:0;pointer-events:none;z-index:4}
.axko>svg{position:absolute;left:0;top:0;overflow:visible}
.axko path{fill:none;stroke:var(--pc);stroke-width:6;stroke-linecap:round;stroke-dasharray:1000;stroke-dashoffset:1000}
.s.on .axko.in path{animation:axkarc 1s .1s cubic-bezier(.4,0,.2,1) forwards}
@keyframes axkarc{to{stroke-dashoffset:0}}
.axko .dot{position:absolute;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:var(--pc);box-shadow:0 0 0 6px color-mix(in srgb,var(--pc) 30%,transparent);
  offset-path:path('M 350 92 C 560 -10, 960 -10, 1190 34');offset-rotate:0deg;opacity:0}
.s.on .axko.in .dot{animation:axkzip 1.6s 1.1s infinite cubic-bezier(.5,0,.5,1)}
@keyframes axkzip{0%{offset-distance:0%;opacity:1}85%{offset-distance:100%;opacity:1}100%{offset-distance:100%;opacity:0}}
.axko .tag{position:absolute;left:760px;top:22px;transform:translate(-50%,-50%);background:#111214;color:#fff;font-size:19px;font-weight:700;border-radius:999px;padding:8px 20px;white-space:nowrap}
.axko .tag b{color:var(--pc)}
.axk .c2>svg,.axk .c2>.tx{transition:opacity .6s,filter .6s}
.axko.in~.axkg .c2>svg,.axko.in~.axkg .c2>.tx{opacity:.28;filter:grayscale(1)}
.axk .c2>.skip{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%) rotate(-6deg);background:#fff;border:3px solid #111214;border-radius:12px;padding:6px 16px;font-size:20px;font-weight:700;white-space:nowrap}
.axk .live{opacity:0}
"""


def _sc1(w):
    hw = "".join(f'<path class="hw" style="--i:{i}" d="M292 {y} q6 -5 12 0 t12 0 t12 0 t12 -1 t8 1"/>' for i, y in enumerate([122, 138, 154, 170]))
    lines = "".join(f'<rect x="40" y="{150 + 12 * i}" width="{108 - 22 * i}" height="6" rx="3" fill="#B5B8C0"/>' for i in range(3))
    return (
        '<svg viewBox="0 0 400 200">'
        '<line x1="6" y1="190" x2="396" y2="190" stroke="#C9CAD0" stroke-width="3"/>'
        # the event: a panel with an alert badge and a status light
        '<rect x="18" y="40" width="152" height="150" rx="12" fill="#E3E5EA" class="ln"/>'
        '<rect x="34" y="56" width="120" height="78" rx="8" fill="#fff" class="ln"/>'
        '<g class="alert"><circle cx="94" cy="95" r="26" class="ln red"/>'
        '<rect x="90" y="80" width="8" height="20" rx="3" fill="#fff"/><circle cx="94" cy="108" r="4.5" fill="#fff"/></g>'
        f'{lines}'
        '<circle cx="152" cy="30" r="9" class="ln grn"/>'
        # worker
        '<rect x="222" y="104" width="58" height="86" rx="24" fill="#3B5B7A" class="ln"/>'
        '<circle cx="251" cy="80" r="20" fill="#F2C9A0" class="ln"/>'
        '<path d="M229 77 a22 22 0 0 1 44 0 z" fill="var(--pc)" class="ln"/>'
        '<path d="M262 132 L300 150" stroke="#3B5B7A" stroke-width="13" stroke-linecap="round"/>'
        # clipboard + writing
        '<rect x="282" y="100" width="76" height="90" rx="6" fill="#fff" class="ln"/>'
        '<rect x="306" y="93" width="28" height="12" rx="3" fill="#5F6068"/>'
        f'{hw}'
        '<g class="pen"><path d="M288 116 l14 -22 l6 4 l-14 22 z" fill="#FFD43B" class="ln"/></g>'
        # clock
        '<rect x="294" y="18" width="98" height="36" rx="18" fill="#111214"/>'
        f'<text x="343" y="43" text-anchor="middle" font-size="19" font-weight="700" fill="#fff">{w["time"]}</text>'
        # tablet (step 4)
        f'<g{ds(4)}><rect x="278" y="96" width="86" height="96" rx="10" fill="#111214"/>'
        '<rect x="285" y="104" width="72" height="72" rx="4" fill="#fff"/>'
        '<rect x="291" y="112" width="60" height="10" rx="3" fill="#E3E5EA"/><rect x="291" y="128" width="60" height="10" rx="3" fill="#E3E5EA"/>'
        '<rect x="291" y="150" width="60" height="18" rx="5" fill="var(--pc)"/>'
        f'<text x="321" y="164" text-anchor="middle" font-size="12" font-weight="700" fill="#111214">{w["save"]}</text></g>'
        '</svg>')


def _sc2(w):
    cells = []
    k = 0
    for r in range(4):
        for c in range(5):
            x, y = 130 + 36 * c, 50 + 22 * r
            cells.append(f'<rect x="{x}" y="{y}" width="34" height="20" fill="#EEF0F3"/>')
            col = "#FFA8A8" if (r, c) in [(1, 3), (3, 1)] else "#A5A6AD"
            cells.append(f'<rect class="cell" style="--i:{k}" x="{x + 4}" y="{y + 7}" width="{18 + (c * 7 + r * 5) % 10}" height="6" rx="2" fill="{col}"/>')
            k += 1
    stack = "".join(
        f'<g transform="rotate({a} {x + 26} {y + 30})"><rect x="{x}" y="{y}" width="52" height="62" rx="4" fill="#fff" class="ln"/>'
        f'<path d="M{x + 8} {y + 16} q5 -4 10 0 t10 0 t10 0 t8 0 M{x + 8} {y + 30} q5 -4 10 0 t10 0 t10 0 M{x + 8} {y + 44} q5 -4 10 0 t10 0 t12 0" fill="none" stroke="#8A8B93" stroke-width="2"/></g>'
        for x, y, a in [(14, 112, -10), (30, 118, 4), (46, 110, -3)])
    vers = "".join(
        f'<g class="ver" style="--i:{i}"><rect x="334" y="{y}" width="60" height="34" rx="5" fill="#fff" class="ln"/>'
        f'<text x="364" y="{y + 22}" text-anchor="middle" font-size="15" font-weight="700" fill="#3A3B42">{t}</text></g>'
        for i, (y, t) in enumerate([(20, "v2"), (62, "final"), (104, "final_2")]))
    return (
        '<svg viewBox="0 0 400 200">'
        '<rect x="6" y="176" width="388" height="10" rx="4" fill="#9C9DA4"/>'
        '<rect x="208" y="156" width="24" height="20" fill="#5F6068"/>'
        '<rect x="118" y="20" width="204" height="138" rx="8" fill="#fff" class="ln"/>'
        '<rect x="130" y="30" width="180" height="14" rx="2" fill="#2F9E44"/>'
        f'{"".join(cells)}{stack}{vers}'
        f'<text x="300" y="150" text-anchor="end" font-size="13" font-weight="700" fill="#E03131">{w["typos"]}</text>'
        '</svg>')


def _sc3(w):
    hs = [60, 34, 88, 46, 40]
    bars = "".join(f'<rect class="bar" style="--i:{i}" x="{44 + 38 * i}" y="{142 - h}" width="26" height="{h}" rx="3" fill="{"#E03131" if i == 2 else "#A5A6AD"}"/>'
                   for i, h in enumerate(hs))
    days = w["days"]
    dd = "".join(f'<text class="day{" last" if i == len(days[:5]) - 1 else ""}" style="--i:{i}" x="335" y="66" text-anchor="middle" font-size="26" font-weight="700" fill="#111214">{d}</text>'
                 for i, d in enumerate(days[:5]))
    return (
        '<svg viewBox="0 0 400 200">'
        '<rect x="18" y="14" width="236" height="146" rx="8" fill="#fff" class="ln"/>'
        '<line x1="136" y1="160" x2="136" y2="190" class="ln"/><line x1="110" y1="190" x2="162" y2="190" class="ln"/>'
        f'<text x="34" y="38" font-size="14" font-weight="700" fill="#3A3B42">{w["report"]}</text>'
        '<line x1="34" y1="142" x2="238" y2="142" stroke="#C9CAD0" stroke-width="2"/>'
        f'{bars}'
        # calendar
        '<rect x="298" y="10" width="74" height="72" rx="8" fill="#fff" class="ln"/>'
        '<rect x="298" y="10" width="74" height="20" rx="8" fill="#E03131"/><rect x="298" y="22" width="74" height="8" fill="#E03131"/>'
        f'{dd}'
        # manager
        '<rect x="306" y="140" width="60" height="50" rx="20" fill="#111214" class="ln"/>'
        '<path d="M330 142 h12 l-6 22 z" fill="var(--pc)"/>'
        '<circle cx="336" cy="116" r="19" fill="#F2C9A0" class="ln"/>'
        # bubble
        '<g class="bub"><rect x="166" y="164" width="124" height="32" rx="16" fill="#fff" class="ln"/>'
        '<path d="M288 176 l14 -4 l-12 12" fill="#fff" class="ln"/>'
        f'<text x="228" y="186" text-anchor="middle" font-size="15" font-weight="700" fill="#111214">{w["ask"]}</text></g>'
        # live badge (step 4)
        f'<g{ds(4)}><rect x="150" y="22" width="96" height="26" rx="13" fill="#2F9E44"/>'
        '<circle cx="166" cy="35" r="5" fill="#fff"/>'
        f'<text x="204" y="40" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">{w["live"]}</text></g>'
        '</svg>')


PS_WORDS = dict(time="10:42", save="บันทึก", typos="พิมพ์ผิด 2 ช่อง", report="รายงานสัปดาห์", ask="ทำไมเพิ่งรู้?",
                live="ทันที 10:42", days=["จ.", "อ.", "พ.", "พฤ.", "ศ."], skip="ไม่ต้องพิมพ์ซ้ำ",
                tag="ถ้ามีระบบ · <b>บันทึกครั้งเดียว ทุกคนเห็นทันที</b>", old="ข้อมูลเดินทาง<br>ด้วยกระดาษ", new="ถ้ามีระบบ")


def problem_story(texts, bars, app, words=None):
    """A slow paper process told as three scenes: something happens and is written down, it is typed again
    in the office, a report reaches the person who decides days later.
    texts: (kicker, title, line) x3. bars: (flex, label) x3 for the time bar. app: label of the short bar.
    words: overrides of PS_WORDS (clock, button, typo note, report title, question, weekday labels, …).
    Steps: 1 scene one · 2 the slip flies to scene two · 3 the report flies to scene three · 4 the better way:
    one arc from first to last scene, the middle step greys out, the short bar appears."""
    w = {**PS_WORDS, **(words or {})}
    scenes = [_sc1(w), _sc2(w), _sc3(w)]
    cells = []
    for i, ((k, b, t), svg) in enumerate(zip(texts, scenes)):
        if i:
            cells.append(f'<div class="axka"{ds(i + 1)}>{{{{ic:arrow-right}}}}</div>')
        skip = f'<div class="skip"{ds(4)}>{w["skip"]}</div>' if i == 1 else ""
        cells.append(f'<div class="axkc c{i + 1}"{ds(i + 1)}>{svg}<div class="tx"><small>{k}</small><b>{b}</b><span>{t}</span></div>{skip}</div>')
    fly = (f'<div class="axkf" style="left:318px;top:112px;--dx:226px;--dy:24px"{ds(2)}><i></i></div>'
           f'<div class="axkf" style="left:736px;top:70px;--dx:380px;--dy:10px"{ds(3)}><i></i></div>')
    over = (f'<div class="axko"{ds(4)}><svg width="1420" height="240"><path d="M 350 92 C 560 -10, 960 -10, 1190 34"/></svg>'
            f'<div class="dot"></div><div class="tag">{w["tag"]}</div></div>')
    segs = "".join(f'<div style="flex:{f}"{ds(i + 1)}><i></i><span>{lab}</span></div>' for i, (f, lab) in enumerate(bars))
    return (f'<div class="axk" data-scene="problem-story">{fly}{over}<div class="axkg">{"".join(cells)}</div></div>'
            f'<div class="axjt"><b>{w["old"]}</b><div class="axjb">{segs}</div>'
            f'<b{ds(4)}>{w["new"]}</b><div class="axjb app"{ds(4)}><div{ds(4)}><i></i></div><em>{app}</em></div></div>')


CSS += r"""
.axq{display:grid;grid-template-columns:200px repeat(4,1fr);gap:7px 14px}
.axqh{display:flex;flex-direction:column;justify-content:flex-end;gap:6px;padding-bottom:6px}
.axqh span{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:600}
.axqh span::before{content:"";width:18px;height:18px;border-radius:5px;background:var(--c)}
.axqc{text-align:center;padding-bottom:6px}
.axqc b{display:block;font-size:26px}.axqc span{display:block;font-size:16px;color:#3A3B42}
.axqr{font-size:18px;font-weight:600;color:#3A3B42;display:flex;align-items:center}
.axqx{height:40px;border-radius:9px;opacity:0;transform:translateY(-14px);transition:opacity .35s,transform .45s cubic-bezier(.2,.8,.2,1);transition-delay:calc(var(--r) * 70ms)}
.axqx.me{background:var(--pc)}.axqx.pv{background:#D9DADF}
.axqx.in{opacity:1;transform:none}
.azt{font-family:MONO}
/* ---------- ladder ---------- */
.azd{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;align-items:start}
.azdc{background:var(--soft);border-radius:22px;padding:14px 16px 18px;display:flex;flex-direction:column;gap:4px;position:relative}
.azdc>svg{width:100%;height:auto;display:block;margin-bottom:6px;overflow:visible}
.azdc small{font-size:16px;font-weight:700;color:color-mix(in srgb,var(--pc) 70%,#000)}
.azdc b{font-size:22px;line-height:1.3}.azdc span{font-size:17px;color:#3A3B42;line-height:1.4}
.azdc .q{position:absolute;right:14px;top:-14px;background:#111214;color:#fff;font-size:15px;font-weight:700;border-radius:999px;padding:4px 12px}
.azdc:not(:last-child)::after{content:"";position:absolute;right:-19px;top:40px;width:14px;height:14px;border-top:3px solid #9C9DA4;border-right:3px solid #9C9DA4}
.azd .scroll{animation:azscroll 5s linear infinite}
@keyframes azscroll{to{transform:translateY(-110px)}}
.azd .hb{transform-box:fill-box;transform-origin:left;transform:scaleX(0)}
.s.on .azdc.in .hb{animation:azgrowx .7s calc(.3s + var(--i)*.15s) cubic-bezier(.2,.8,.2,1) forwards}
@keyframes azgrowx{to{transform:none}}
.azd .pt{opacity:0}
.s.on .azdc.in .pt{animation:azpop .3s calc(.3s + var(--i)*.08s) forwards}
@keyframes azpop{to{opacity:1}}
.azd .curve{stroke-dasharray:320;stroke-dashoffset:320}
.s.on .azdc.in .curve{animation:azdraw 1.2s 1.3s forwards}
@keyframes azdraw{to{stroke-dashoffset:0}}
.azd .late{opacity:0}
.s.on .azdc.in .late{animation:azpop .4s 2.4s forwards}
.azd .cnt{opacity:0}
.s.on .azdc.in .cnt{animation:aywin 2.5s calc(.3s + var(--i)*.5s) both}
.s.on .azdc.in .cnt.last{animation:azpop .2s calc(.3s + var(--i)*.5s) forwards}
.azd .wr{transform-box:fill-box;transform-origin:50% 0}
.s.on .azdc.in .wr{animation:azwr .5s 2.5s infinite ease-in-out alternate}
@keyframes azwr{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}

/* ---------- levels with their own tempo ---------- */
.azb{position:relative;display:flex;flex-direction:column;gap:6px}
.azbr{display:grid;grid-template-columns:250px 1fr 150px;gap:16px;align-items:center;background:var(--soft);border-radius:16px;padding:6px 14px 6px 16px;position:relative}
.azbr:nth-child(odd){background:#ECEDF0}
.azbr>.lb small{display:inline-block;font-size:14px;font-weight:700;color:#fff;background:#111214;border-radius:999px;padding:1px 10px}
.azbr>.lb b{display:block;font-size:20px;line-height:1.25;margin-top:3px}.azbr>.lb span{display:block;font-size:15px;color:#3A3B42}
.azbr>svg{width:100%;height:auto;display:block;overflow:visible}
.azbr>.ck{display:flex;align-items:center;gap:10px}.azbr>.ck svg{width:54px;height:54px;flex:none}
.azbr>.ck span{font-size:15px;font-weight:700;line-height:1.3}
.azb .hand{transform-box:view-box;transform-origin:30px 30px;animation:ayspin var(--sp) linear infinite}
.azst{display:flex;align-items:center;gap:16px;padding-right:200px}
.azst>.ico{width:40px;height:40px;flex:none;color:color-mix(in srgb,var(--pc) 70%,#000)}
.azst .tk{flex:1;display:flex;gap:6px}
.azst .tk i{flex:1;height:22px;border-radius:5px;background:#D9DADF}
.s.on .azst:not(.still) .tk i{animation:azstk var(--sp) calc(var(--i) * var(--sp) / var(--k)) infinite}
@keyframes azstk{0%,12%{background:var(--pc)}30%,100%{background:#D9DADF}}
.azst.still .tk i:nth-child(-n+3){background:var(--pc)}
.azb .rise{position:absolute;top:8px;bottom:8px;right:184px;width:34px;pointer-events:none}
.azb .rise::before{content:"";position:absolute;left:15px;top:0;bottom:0;border-left:3px dashed color-mix(in srgb,var(--pc) 70%,#fff)}
.azb .rise i{position:absolute;left:17px;bottom:0;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:var(--pc);border:2px solid #111214;opacity:0}
.s.on .azb .rise.in i{animation:azup 3s calc(var(--i)*.37s) infinite linear}
.s.on .azb .rise.in i:nth-child(odd){animation-name:azup2}
@keyframes azup{0%{opacity:1;transform:translateY(0) scale(.6)}100%{opacity:1;transform:translateY(-420px) scale(1.9)}}
@keyframes azup2{0%{opacity:1;transform:translateY(0) scale(.6)}45%{opacity:0;transform:translateY(-190px) scale(.9)}100%{opacity:0}}
.azb .us{position:absolute;right:226px;top:50%;transform:translate(0,-50%);background:var(--pc);color:#111214;font-size:15px;font-weight:700;border-radius:999px;padding:4px 12px;white-space:nowrap;border:2px solid #111214}
@keyframes azglow{from{fill:#FF8A3D}to{fill:#FFD43B}}

/* ---------- restaurant = 3 tiers ---------- */
.azr>svg{width:100%;height:auto;display:block;overflow:visible}
.azr text{font-weight:700}
.s.on .azr .stm{animation:aypuff 2s calc(var(--i)*.6s) infinite ease-out}
.azr .stm{transform-box:fill-box;transform-origin:center;opacity:0}
.azr .mv{opacity:0}
.s.on .azr .o1{animation:azo1 6s infinite cubic-bezier(.45,0,.3,1)}
@keyframes azo1{0%{opacity:0;transform:none}3%{opacity:1;transform:none}18%{opacity:1;transform:translate(140px,-112px)}24%{opacity:1;transform:translate(140px,-112px)}27%,100%{opacity:0;transform:translate(140px,-112px)}}
.s.on .azr .o2{animation:azo2 6s infinite cubic-bezier(.45,0,.3,1)}
@keyframes azo2{0%,24%{opacity:0;transform:none}27%{opacity:1;transform:none}44%{opacity:1;transform:translate(-392px,0)}48%,100%{opacity:0;transform:translate(-392px,0)}}
.s.on .azr .o3{animation:azo3 6s infinite cubic-bezier(.45,0,.3,1)}
@keyframes azo3{0%,56%{opacity:0;transform:none}59%{opacity:1;transform:none}80%{opacity:1;transform:translate(-512px,22px)}96%{opacity:1;transform:translate(-512px,22px)}100%{opacity:0;transform:translate(-512px,22px)}}
.s.on .azr .fire{animation:azglow .4s infinite alternate}
.azrc{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:10px}
.azrc>div{background:var(--soft);border-radius:16px;padding:12px 18px}
.azrc small{font-size:16px;font-weight:700;color:color-mix(in srgb,var(--pc) 70%,#000)}
.azrc b{display:block;font-size:21px;line-height:1.3}.azrc span{display:block;font-size:17px;color:#3A3B42;line-height:1.4}
.azr5{margin-top:12px;display:flex;align-items:center;gap:12px;background:#111214;color:#fff;border-radius:14px;padding:10px 18px;font-size:19px;font-weight:600}
.azr5 b{color:var(--pc)}
.azr5 .ico{width:24px;height:24px;flex:none}

/* ---------- responsibility grid ---------- */
.azq{display:grid;grid-template-columns:200px repeat(4,1fr);gap:7px 14px}
.azq .pic>svg{width:100%;height:auto;display:block;overflow:visible}
.azq .pic>.aytile{height:140px}
.azq .pic{text-align:center}.azq .pic em{display:block;font-style:normal;font-size:16px;font-weight:700;color:#3A3B42;margin-top:2px}
.azq .axqx{height:28px;border-radius:7px}
.azq .axqr{font-size:16px}
.azq .axqc b{font-size:24px}.azq .axqc{padding-bottom:2px}
.s.on .azq .ride{animation:azride 3s infinite ease-in-out}
@keyframes azride{0%{transform:translateX(0)}60%,100%{transform:translateX(118px)}}
.s.on .azq .ovn{animation:azglow 1s infinite alternate}

/* ---------- a system in operation ---------- */
.azn{display:grid;grid-template-columns:860px 1fr;gap:26px;align-items:center}
.azn>svg{width:100%;height:auto;display:block;overflow:visible}
.azn text{font-weight:700}
.azn .ship{opacity:0}
.s.on .azn .in .ship,.s.on .azn .ship.in{animation:azship 1.6s .3s cubic-bezier(.45,0,.3,1) forwards}
@keyframes azship{0%{opacity:1;transform:none}50%{opacity:1;transform:translate(140px,-70px)}100%{opacity:1;transform:translate(272px,12px)}}
.azn .crash{transform-box:fill-box;transform-origin:center}
.s.on .azn .crash{animation:azcrash 5s 1s infinite}
@keyframes azcrash{0%,30%{fill:#fff}34%,50%{fill:#FFC9C9}55%,60%{fill:#fff;opacity:.2}70%,100%{fill:#fff;opacity:1}}
.azn .x{opacity:0}
.s.on .azn .x{animation:azx 5s 1s infinite}
@keyframes azx{0%,32%{opacity:0}35%,52%{opacity:1}55%,100%{opacity:0}}
.azn .wire,.azr .wire{stroke-dasharray:6 7}
.s.on .azn .wire,.s.on .azr .wire{animation:aysig 1s linear infinite}
.azn .tok{opacity:0}
.s.on .azn .tok{animation:aztok 4s infinite linear}
@keyframes aztok{0%{opacity:1;transform:translateX(0)}70%{opacity:1;transform:translateX(470px)}75%,100%{opacity:0;transform:translateX(470px)}}
.azn .v1{animation:azv1 4s infinite}.azn .v2{opacity:0;animation:azv2 4s infinite}
@keyframes azv1{0%,72%{opacity:1}76%,100%{opacity:0}}
@keyframes azv2{0%,72%{opacity:0}76%,100%{opacity:1}}
.azn .v1,.azn .v2{animation-delay:calc(var(--i)*.35s)}
.azn .spawn{opacity:0;transform-box:fill-box;transform-origin:center}
.s.on .azn .spawn.in{animation:azspawn .6s 1.6s cubic-bezier(.3,1.6,.5,1) forwards}
@keyframes azspawn{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}
.azn .gl{stroke-dasharray:300;stroke-dashoffset:300}
.s.on .azn .in .gl{animation:azdraw 1.4s .2s forwards}
.azn .ppl{opacity:0}
.s.on .azn .in .ppl{animation:azpop .3s calc(.2s + var(--i)*.2s) forwards}
""".replace("MONO", MONO)


# ================================================================ ladder: data -> information -> knowledge -> action
LADDER_DATA = dict(
    log=["A-12  10:42  ok", "B-07  10:51  ok", "A-12  13:05  ช้า", "C-01  13:40  ok", "A-12  15:12  ช้า"],
    log_tag="ทีละบรรทัด",
    bars=[("A-12", 14), ("B-07", 6), ("C-01", 4), ("D-05", 2)], bars_title="นับต่อสัปดาห์",
    curve_x="ปริมาณงาน →", curve_y="จำนวนครั้ง", mark="~45,000",
    counter="ตัวนับ", nums=["44,970", "44,980", "44,990", "45,000"], action="ถึงเกณฑ์ ลงมือทันที")


def _dk_data(d):
    t = ""
    for rep in range(2):
        for i, line in enumerate(d["log"]):
            y = 34 + 22 * (i + len(d["log"]) * rep)
            t += f'<text class="azt" x="26" y="{y}" font-size="15" fill="#E3E5EA" xml:space="preserve">{line}</text>'
    return ('<svg viewBox="0 0 300 150"><defs><clipPath id="azcD"><rect x="10" y="10" width="280" height="130" rx="10"/></clipPath></defs>'
            '<rect x="10" y="10" width="280" height="130" rx="10" fill="#111214"/>'
            f'<g clip-path="url(#azcD)"><g class="scroll">{t}</g></g>'
            '<rect x="206" y="20" width="74" height="22" rx="11" fill="#3A3B42"/>'
            f'<text x="243" y="36" text-anchor="middle" font-size="12" fill="#fff">{d["log_tag"]}</text></svg>')


def _dk_info(d):
    top = max(n for _, n in d["bars"]) or 1
    b = ""
    for i, (m, n) in enumerate(d["bars"][:4]):
        y = 36 + 26 * i
        wd = n / top * 196
        b += (f'<text x="16" y="{y + 13}" font-size="15" font-weight="700" fill="#111214">{m}</text>'
              f'<rect class="hb" style="--i:{i}" x="66" y="{y}" width="{wd:.0f}" height="18" rx="4" fill="{"#E03131" if i == 0 else "#A5A6AD"}"/>'
              f'<text class="pt" style="--i:{i + 6}" x="{72 + wd:.0f}" y="{y + 14}" font-size="14" font-weight="700" fill="#111214">{n}</text>')
    return ('<svg viewBox="0 0 300 150"><rect x="6" y="6" width="288" height="138" rx="10" fill="#fff" class="ayln"/>'
            f'<text x="16" y="26" font-size="13" font-weight="700" fill="#5F6068">{d["bars_title"]}</text>'
            f'{b}</svg>')


def _dk_know(d):
    pts = [(40, 112), (62, 110), (84, 113), (106, 108), (128, 109), (150, 104), (172, 100), (194, 90), (214, 74), (232, 56), (250, 40), (266, 28)]
    p = "".join(f'<circle class="pt" style="--i:{i}" cx="{x}" cy="{y}" r="4.5" fill="#5F6068"/>' for i, (x, y) in enumerate(pts))
    return ('<svg viewBox="0 0 300 150"><rect x="6" y="6" width="288" height="138" rx="10" fill="#fff" class="ayln"/>'
            '<line x1="30" y1="124" x2="282" y2="124" stroke="#9C9DA4" stroke-width="2"/><line x1="30" y1="20" x2="30" y2="124" stroke="#9C9DA4" stroke-width="2"/>'
            f'<text x="282" y="140" text-anchor="end" font-size="12" font-weight="700" fill="#5F6068">{d["curve_x"]}</text>'
            f'<text x="36" y="22" font-size="12" font-weight="700" fill="#5F6068">{d["curve_y"]}</text>'
            f'{p}'
            '<path class="curve" d="M40 112 C 120 110, 170 104, 196 88 S 250 40, 270 24" fill="none" stroke="#E03131" stroke-width="4" stroke-linecap="round"/>'
            '<g class="late"><line x1="184" y1="24" x2="184" y2="124" stroke="#111214" stroke-width="2" stroke-dasharray="5 4"/>'
            f'<rect x="112" y="30" width="68" height="22" rx="11" fill="#111214"/><text x="146" y="46" text-anchor="middle" font-size="13" fill="#fff">{d["mark"]}</text></g>'
            '</svg>')


def _dk_act(d):
    nums = d["nums"]
    c = "".join(f'<text class="azt cnt{" last" if i == len(nums) - 1 else ""}" style="--i:{i}" x="78" y="70" text-anchor="middle" font-size="26" font-weight="700" fill="{"#E03131" if i == len(nums) - 1 else "#69DB7C"}">{n}</text>'
                for i, n in enumerate(nums))
    return ('<svg viewBox="0 0 300 150">'
            '<rect x="12" y="20" width="132" height="76" rx="10" fill="#111214"/>'
            f'<text x="78" y="40" text-anchor="middle" font-size="12" fill="#A5A6AD">{d["counter"]}</text>'
            f'{c}'
            # a bell that rings once the threshold is reached
            '<g class="late"><g class="wr"><path d="M226 34 a22 22 0 0 1 22 22 v18 l8 10 h-60 l8 -10 v-18 a22 22 0 0 1 22 -22 z" fill="#FFD43B" class="ayln"/>'
            '<circle cx="226" cy="94" r="6" fill="#111214"/></g>'
            '<rect x="12" y="108" width="276" height="32" rx="16" fill="var(--pc)" stroke="#111214" stroke-width="2.5"/>'
            f'<text x="150" y="129" text-anchor="middle" font-size="14" fill="#111214">{d["action"]}</text></g>'
            '</svg>')


def ladder(levels, pics=None, data=None):
    """A transformation ladder (data -> information -> knowledge -> action/decision), bottom-up.
    levels: (en, th, example, question) x4, one card per click; the cards climb like stairs.
    pics: optional 4 pictures. Without them the default drawings use `data` (overrides of LADDER_DATA):
    a scrolling log, counted bars, a curve with a threshold, a counter that triggers an action."""
    d = {**LADDER_DATA, **(data or {})}
    svgs = pics or [_dk_data(d), _dk_info(d), _dk_know(d), _dk_act(d)]
    out = []
    for i, ((en, th, ex, q), svg) in enumerate(zip(levels, svgs)):
        out.append(f'<div class="azdc" style="margin-top:{(3 - i) * 62}px"{ds(i + 1)}><i class="q" style="font-style:normal">{q}</i>{svg}'
                   f'<small>{en} · {th}</small><span>{ex}</span></div>')
    return f'<div class="azd" data-scene="ladder">{"".join(out)}</div>'


# ================================================================ levels that differ in scale (tempo)
def _clock(sp):
    hand = f'<line class="hand" style="--sp:{sp}s" x1="30" y1="30" x2="30" y2="10" stroke="var(--pc)" stroke-width="4" stroke-linecap="round"/>' if sp else ""
    return ('<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="26" fill="#fff" class="ayln"/>'
            + "".join(f'<line x1="30" y1="7" x2="30" y2="11" stroke="#111214" stroke-width="2" transform="rotate({a} 30 30)"/>' for a in range(0, 360, 30))
            + hand + '<circle cx="30" cy="30" r="3.5" fill="#111214"/></svg>')


def _strip(icon, sp, n=16):
    """Neutral activity strip: an icon and a row of ticks that light up at the level's tempo."""
    ticks = "".join(f'<i style="--i:{k}"></i>' for k in range(n))
    still = " still" if not sp else ""
    return f'<div class="azst{still}" style="--sp:{sp or 1}s;--k:{n}">{{{{ic:{icon}}}}}<div class="tk">{ticks}</div></div>'


def levels_scale(levels, pics=None, marker=None):
    """Levels that work at different time scales (org levels, planning horizons, layers of a system).
    levels top-down: (label, name, line, clock_label, seconds_per_turn or 0[, icon]).
    Clicks 1..N build from the bottom row up; click N+1 sends data up (fewer, bigger dots higher up).
    pics: optional N pictures (top-down) replacing the ticking strips.
    marker: optional (row_index, text) - a pill shown on that row with the last click ("เราอยู่ชั้นนี้")."""
    n = len(levels)
    out = []
    for k, lv in enumerate(levels):
        lab, name, line, cl, sp = lv[:5]
        pic = pics[k] if pics else _strip(lv[5] if len(lv) > 5 else "sparkles", sp)
        us = f'<span class="us"{ds(n + 1)}>{marker[1]}</span>' if marker and marker[0] == k else ""
        out.append(f'<div class="azbr"{ds(n - k)}><div class="lb"><small>{lab}</small><b>{name}</b><span>{line}</span></div>{pic}'
                   f'<div class="ck">{_clock(sp)}<span>{cl}</span></div>{us}</div>')
    dots = "".join(f'<i style="--i:{i}"></i>' for i in range(8))
    return f'<div class="azb" data-scene="levels">{"".join(out)}<div class="rise"{ds(n + 1)}>{dots}</div></div>'


# ================================================================ analogy: layers as an everyday place
AT_WORDS = dict(front="หน้าร้าน", kitchen="ครัว", store="ห้องเก็บของ", menu="เมนูใหม่", channel="สั่งออนไลน์",
                recipe="สูตร = กฎ", order="สั่งอาหาร = คำขอ", fetch="เบิกวัตถุดิบ = อ่านข้อมูล", serve="ส่งจาน = คำตอบ")


def analogy_tiers(captions, payoff, words=None):
    """Three layers that hand work to each other, drawn as a restaurant (front room / kitchen / store room).
    captions: (layer, room, line) x3. payoff: text of the last bar. words: overrides of AT_WORDS (room names
    and the labels that map the analogy to the real thing). Clicks: 1 front, 2 kitchen, 3 store room,
    4 an order runs through (6 s loop), 5 a new screen + a new channel reuse the same kitchen."""
    w = {**AT_WORDS, **(words or {})}
    steam = "".join(f'<circle class="stm" style="--i:{i}" cx="{830 + 12 * i}" cy="176" r="9" fill="#C9CAD0"/>' for i in range(3))
    shelf = ""
    for r, y in enumerate([110, 170, 230]):
        shelf += f'<line x1="990" y1="{y}" x2="1200" y2="{y}" stroke="#5F6068" stroke-width="5"/>'
        for c in range(4):
            x = 1000 + 50 * c
            if (r + c) % 2:
                shelf += f'<rect x="{x}" y="{y - 34}" width="38" height="34" rx="3" fill="#D9A066" class="ayln"/>'
            else:
                shelf += f'<path d="M{x + 4} {y} v-26 a6 6 0 0 1 6 -6 h18 a6 6 0 0 1 6 6 v26 z" fill="#C3D1DE" class="ayln"/>'
    return (
        f'<div class="azr" data-scene="analogy-tiers"><svg viewBox="0 0 1420 300">'
        # front
        f'<g{ds(1)}><rect x="0" y="0" width="470" height="300" rx="18" fill="#FFF4E2"/>'
        '<rect x="16" y="14" width="96" height="28" rx="14" fill="#111214"/>'
        f'<text x="64" y="34" text-anchor="middle" font-size="16" fill="#fff">{w["front"]}</text>'
        '<rect x="40" y="60" width="150" height="96" rx="8" fill="#2B2D33"/>'
        + "".join(f'<rect x="56" y="{76 + 18 * i}" width="{100 - 14 * (i % 2)}" height="7" rx="3" fill="#E3E5EA"/>' for i in range(4)) +
        f'<g{ds(5)}><rect x="40" y="60" width="150" height="96" rx="8" fill="var(--pc)" class="ayln"/>'
        f'<text x="115" y="96" text-anchor="middle" font-size="18" fill="#111214">{w["menu"]}</text>'
        '<rect x="62" y="110" width="106" height="10" rx="4" fill="#fff"/><rect x="62" y="128" width="80" height="10" rx="4" fill="#fff"/></g>'
        '<rect x="210" y="224" width="140" height="12" rx="4" fill="#9C9DA4"/><line x1="280" y1="236" x2="280" y2="290" stroke="#9C9DA4" stroke-width="6"/>'
        '<circle cx="236" cy="168" r="18" fill="#F2C9A0" class="ayln"/><rect x="214" y="188" width="44" height="58" rx="16" fill="#6E8CA8" class="ayln"/>'
        '<circle cx="400" cy="132" r="18" fill="#F2C9A0" class="ayln"/><rect x="378" y="152" width="44" height="100" rx="16" fill="#111214" class="ayln"/>'
        '<rect x="370" y="250" width="16" height="40" fill="#111214"/><rect x="414" y="250" width="16" height="40" fill="#111214"/>'
        '<rect x="414" y="168" width="26" height="32" rx="3" fill="#fff" class="ayln"/>'
        f'<g{ds(5)}><rect x="40" y="186" width="58" height="96" rx="10" fill="#111214"/><rect x="46" y="196" width="46" height="70" rx="3" fill="#fff"/>'
        '<rect x="52" y="246" width="34" height="12" rx="3" fill="var(--pc)"/>'
        f'<text x="69" y="232" text-anchor="middle" font-size="11" fill="#111214"{_fit(w["channel"], 40, 7)}>{w["channel"]}</text>'
        '<path class="wire" d="M98 230 C 200 120, 380 40, 520 64" fill="none" stroke="var(--pc)" stroke-width="3" stroke-dasharray="7 7"/></g>'
        '<rect x="468" y="0" width="14" height="300" fill="#C9CAD0"/><rect x="468" y="40" width="14" height="70" fill="#fff"/></g>'
        # kitchen
        f'<g{ds(2)}><rect x="490" y="0" width="460" height="300" rx="18" fill="#EAF5EF"/>'
        '<rect x="506" y="14" width="66" height="28" rx="14" fill="#111214"/>'
        f'<text x="539" y="34" text-anchor="middle" font-size="16" fill="#fff">{w["kitchen"]}</text>'
        '<line x1="510" y1="62" x2="680" y2="62" stroke="#5F6068" stroke-width="4"/>'
        '<rect x="520" y="104" width="128" height="92" rx="6" fill="#fff" class="ayln"/>'
        f'<text x="584" y="128" text-anchor="middle" font-size="15" fill="#111214">{w["recipe"]}</text>'
        + "".join(f'<rect x="534" y="{140 + 14 * i}" width="{96 - 18 * i}" height="6" rx="3" fill="#A5A6AD"/>' for i in range(4)) +
        '<path d="M686 114 a20 20 0 0 1 36 -10 a18 18 0 0 1 30 14 z" fill="#fff" class="ayln"/><rect x="694" y="114" width="52" height="16" fill="#fff" class="ayln"/>'
        '<circle cx="720" cy="146" r="18" fill="#F2C9A0" class="ayln"/><rect x="696" y="166" width="48" height="96" rx="16" fill="#fff" class="ayln"/>'
        '<rect x="696" y="262" width="16" height="28" fill="#5F6068"/><rect x="728" y="262" width="16" height="28" fill="#5F6068"/>'
        '<rect x="780" y="210" width="150" height="80" rx="6" fill="#5F6068" class="ayln"/>'
        '<rect class="fire" x="806" y="200" width="70" height="10" rx="3" fill="#FF8A3D"/>'
        '<path d="M796 196 h90 l-10 -14 h-70 z" fill="#3A3B42" class="ayln"/>'
        f'{steam}'
        '<rect x="948" y="0" width="14" height="300" fill="#C9CAD0"/><rect x="948" y="170" width="14" height="70" fill="#fff"/></g>'
        # store room
        f'<g{ds(3)}><rect x="970" y="0" width="450" height="300" rx="18" fill="#EAF0F8"/>'
        '<rect x="986" y="14" width="120" height="28" rx="14" fill="#111214"/>'
        f'<text x="1046" y="34" text-anchor="middle" font-size="16" fill="#fff">{w["store"]}</text>'
        f'{shelf}'
        '<rect x="1236" y="60" width="150" height="230" rx="12" fill="#fff" class="ayln"/><line x1="1236" y1="140" x2="1386" y2="140" class="ayln"/>'
        '<rect x="1250" y="84" width="8" height="34" rx="4" fill="#5F6068"/><rect x="1250" y="160" width="8" height="50" rx="4" fill="#5F6068"/></g>'
        # the order loop
        f'<g{ds(4)}>'
        '<g class="mv o1"><rect x="408" y="160" width="34" height="40" rx="3" fill="#fff" class="ayln"/><rect x="414" y="170" width="22" height="4" fill="#A5A6AD"/><rect x="414" y="180" width="16" height="4" fill="#A5A6AD"/></g>'
        '<g class="mv o2"><rect x="1250" y="200" width="44" height="34" rx="4" fill="#D9A066" class="ayln"/><path d="M1258 200 v-8 h28 v8" class="ayln"/></g>'
        '<g class="mv o3"><ellipse cx="830" cy="196" rx="34" ry="9" fill="#fff" class="ayln"/><path d="M806 192 a24 14 0 0 1 48 0 z" fill="#FFB347" class="ayln"/></g>'
        f'<text x="300" y="34" text-anchor="middle" font-size="16" fill="#5F6068">{w["order"]}</text>'
        f'<text x="1100" y="276" text-anchor="middle" font-size="16" fill="#5F6068">{w["fetch"]}</text>'
        f'<text x="600" y="290" text-anchor="middle" font-size="16" fill="#5F6068">{w["serve"]}</text></g>'
        '</svg></div>'
        '<div class="azrc">'
        + "".join(f'<div{ds(i + 1)}><small>{t}</small><b>{r}</b><span>{x}</span></div>' for i, (t, r, x) in enumerate(captions))
        + f'</div><div class="azr5"{ds(5)}>{{{{ic:refresh-cw}}}}<span>{payoff}</span></div>')


# ================================================================ responsibility grid (pizza analogy pictures)
def _pz_home():
    return ('<svg viewBox="0 0 260 120"><rect x="16" y="30" width="92" height="76" rx="8" fill="#5F6068" class="ayln"/>'
            '<rect class="ovn" x="28" y="52" width="68" height="40" rx="4" fill="#FF8A3D"/>'
            '<rect x="120" y="82" width="124" height="10" rx="3" fill="#9C9DA4"/>'
            '<circle cx="182" cy="70" r="22" fill="#FFD8A8" class="ayln"/><circle cx="176" cy="66" r="4" fill="#E03131"/><circle cx="190" cy="74" r="4" fill="#E03131"/>'
            '<circle cx="230" cy="40" r="11" fill="#F2C9A0" class="ayln"/><rect x="216" y="52" width="28" height="30" rx="10" fill="var(--pc)" class="ayln"/></svg>')


def _pz_bake(label="ร้านเตรียม"):
    return ('<svg viewBox="0 0 260 120"><rect x="140" y="30" width="92" height="76" rx="8" fill="#5F6068" class="ayln"/>'
            '<rect class="ovn" x="152" y="52" width="68" height="40" rx="4" fill="#FF8A3D"/>'
            '<path d="M20 70 h80 v34 h-80 z" fill="#D9A066" class="ayln"/><path d="M20 70 l10 -16 h80 l-10 16 z" fill="#E8B97E" class="ayln"/>'
            f'<text x="60" y="94" text-anchor="middle" font-size="12" font-weight="700" fill="#111214">{label}</text>'
            '<path d="M106 78 h24" stroke="#111214" stroke-width="3"/><path d="M126 72 l8 6 l-8 6" fill="none" stroke="#111214" stroke-width="3"/></svg>')


def _pz_deliv():
    return ('<svg viewBox="0 0 260 120"><path d="M190 106 v-46 l30 -22 l30 22 v46 z" fill="#fff" class="ayln"/><rect x="210" y="80" width="18" height="26" fill="var(--pc)"/>'
            '<line x1="0" y1="108" x2="190" y2="108" stroke="#C9CAD0" stroke-width="3"/>'
            '<g class="ride"><circle cx="24" cy="96" r="11" fill="#fff" class="ayln"/><circle cx="72" cy="96" r="11" fill="#fff" class="ayln"/>'
            '<path d="M24 96 h20 l10 -22 h18 l0 22" fill="none" class="ayln"/><rect x="18" y="58" width="32" height="24" rx="3" fill="#D9A066" class="ayln"/>'
            '<circle cx="62" cy="46" r="10" fill="#E03131" class="ayln"/></g></svg>')


def _pz_dine():
    return ('<svg viewBox="0 0 260 120"><rect x="40" y="76" width="130" height="10" rx="3" fill="#9C9DA4"/><line x1="105" y1="86" x2="105" y2="114" stroke="#9C9DA4" stroke-width="6"/>'
            '<ellipse cx="105" cy="72" rx="34" ry="8" fill="#FFD8A8" class="ayln"/>'
            + "".join(f'<circle class="stm" style="--i:{i}" cx="{92 + 13 * i}" cy="56" r="7" fill="#C9CAD0"/>' for i in range(3)) +
            '<circle cx="22" cy="54" r="11" fill="#F2C9A0" class="ayln"/><rect x="8" y="66" width="28" height="34" rx="10" fill="var(--pc)" class="ayln"/>'
            '<circle cx="214" cy="34" r="11" fill="#F2C9A0" class="ayln"/><rect x="200" y="46" width="28" height="60" rx="10" fill="#111214" class="ayln"/>'
            '<rect x="226" y="58" width="22" height="4" fill="#111214"/></svg>')


def responsibility_grid(rows_, cols, pics_labels, examples=None, pics=None, legend=("เราดูแล", "ผู้ให้บริการดูแล"),
                        examples_label="ตัวอย่าง"):
    """Who does what (make / assemble / buy / rent, RACI, in-house vs outsourced): a grid of rows (the things
    to look after) x columns (the options); a cell is filled when "we" look after it.
    cols: (name, sub, rows_we_manage) - we manage the first rows_we_manage rows. One column per click.
    pics_labels: caption under each picture. pics: pictures above the columns (default: the pizza analogy -
    home-made / take-and-bake / delivery / dine-out, for exactly 4 columns; else icon tiles).
    examples: optional row of real products under each column (examples_label heads it). legend: (ours, theirs)."""
    n = len(cols)
    if pics is None:
        pics = [_pz_home(), _pz_bake(), _pz_deliv(), _pz_dine()] if n == 4 else [icon_tile("sparkles") for _ in cols]
    gt = f' style="grid-template-columns:200px repeat({n},1fr)"'
    out = [f'<div class="azq azr"{gt} data-scene="responsibility-grid"><div></div>']
    for k, (pc, lab) in enumerate(zip(pics, pics_labels)):
        out.append(f'<div class="pic"{ds(k + 1)}>{pc}<em>{lab}</em></div>')
    out.append(f'<div class="axqh"><span style="--c:var(--pc)">{legend[0]}</span><span style="--c:#D9DADF">{legend[1]}</span></div>')
    for k, (name, sub, _) in enumerate(cols):
        out.append(f'<div class="axqc"{ds(k + 1)}><b>{name}</b><span>{sub}</span></div>')
    for r, lab in enumerate(rows_):
        out.append(f'<div class="axqr">{lab}</div>')
        for k, (_, _, mine) in enumerate(cols):
            out.append(f'<div class="axqx {"me" if r < mine else "pv"}" style="--r:{r}"{ds(k + 1)}></div>')
    if examples:
        out.append(f'<div class="axqr"><b>{examples_label}</b></div>')
        out += [f'<div class="azqe"{ds(k + 1)}>{e}</div>' for k, e in enumerate(examples)]
    return "".join(out) + "</div>"


# ================================================================ a system in operation
ES_WORDS = dict(cluster="Cloud · Cluster", node="เครื่องที่", dev="เครื่องนักพัฒนา", package="app + lib",
                services=("รายงาน", "แจ้งเตือน", "ผู้ใช้"), config=("DB_URL=…", "TOKEN=…"),
                pipeline=("Git push", "ทดสอบ ✓", "ติดตั้ง"), users="ผู้ใช้เพิ่ม", graph="ผู้ใช้งาน · CPU")


def event_scene(items, words=None):
    """A system's behaviour in operation, one event per click (deploy, crash and restart, configuration,
    a new version rolls out, load grows and it scales). items: (icon, bold, text, tag) x5 listed on the right.
    words: overrides of ES_WORDS (labels inside the picture). The picture grows with the clicks:
    1 a package travels to the cluster, 2 services (one crashes and restarts), 3 a config card is wired in,
    4 a pipeline rolls v1 -> v2, 5 users rise, a graph draws, one more copy spawns."""
    w = {**ES_WORDS, **(words or {})}
    s1, s2, s3 = w["services"]

    def box(x, y, label, fill="#fff", cls=""):
        return (f'<g class="{cls}"><rect x="{x}" y="{y}" width="120" height="58" rx="6" fill="{fill}" class="ayln"/>'
                + "".join(f'<line x1="{x + 14 + 18 * k}" y1="{y + 8}" x2="{x + 14 + 18 * k}" y2="{y + 50}" stroke="#C9CAD0" stroke-width="2"/>' for k in range(6))
                + f'<text x="{x + 60}" y="{y + 35}" text-anchor="middle" font-size="16" fill="#111214">{label}</text></g>')

    vers = "".join(f'<text class="v1" style="--i:{i}" x="{x + 104}" y="{y - 6}" text-anchor="middle" font-size="13" fill="#5F6068">v1</text>'
                   f'<text class="v2" style="--i:{i}" x="{x + 104}" y="{y - 6}" text-anchor="middle" font-size="13" fill="#2F9E44">v2</text>'
                   for i, (x, y) in enumerate([(330, 120), (500, 120), (670, 120)]))
    ppl = (f'<text x="604" y="34" text-anchor="end" font-size="14" fill="#5F6068">{w["users"]}</text>'
           + "".join(f'<g class="ppl" style="--i:{i}"><circle cx="{624 + 30 * i}" cy="16" r="8" fill="#F2C9A0" class="ayln"/>'
                     f'<rect x="{614 + 30 * i}" y="26" width="20" height="14" rx="6" fill="#6E8CA8" class="ayln"/></g>' for i in range(6)))
    svg = (
        '<svg viewBox="0 0 860 470">'
        '<rect x="300" y="40" width="540" height="300" rx="22" fill="#EAF1F9"/>'
        f'<text x="320" y="72" font-size="18" fill="#3B6E9E">{w["cluster"]}</text>'
        + "".join(f'<rect x="{316 + 170 * k}" y="90" width="150" height="230" rx="12" fill="#fff" stroke="#C9CAD0" stroke-width="2.5"/>'
                  f'<text x="{391 + 170 * k}" y="312" text-anchor="middle" font-size="13" fill="#9C9DA4">{w["node"]} {k + 1}</text>' for k in range(3)) +
        # laptop
        '<rect x="20" y="120" width="220" height="140" rx="10" fill="#111214"/><rect x="30" y="130" width="200" height="120" rx="4" fill="#fff"/>'
        '<path d="M4 262 h252 l-14 14 h-224 z" fill="#5F6068"/>'
        f'<text x="130" y="296" text-anchor="middle" font-size="15" fill="#5F6068">{w["dev"]}</text>'
        # 1 container
        f'<g{ds(1)}>{box(70, 160, w["package"])}<g class="ship">{box(70, 160, w["package"])}</g></g>'
        # 2 services
        f'<g{ds(2)}>{box(500, 130, s1, cls="crash")}'
        '<g class="x"><circle cx="612" cy="132" r="14" fill="#E03131"/><path d="M606 126 l12 12 M618 126 l-12 12" stroke="#fff" stroke-width="3"/></g>'
        f'{box(670, 130, s2)}{box(500, 220, s3)}</g>'
        # 3 config
        f'<g{ds(3)}><rect x="20" y="330" width="220" height="56" rx="10" fill="#FFF4D6" class="ayln"/>'
        '<path d="M44 358 a10 10 0 1 1 10 10 l18 0 l0 8 m-6 -8 l0 6" fill="none" stroke="#111214" stroke-width="2.5"/>'
        f'<text x="150" y="354" text-anchor="middle" font-size="14" fill="#111214" class="azt">{w["config"][0]}</text>'
        f'<text x="150" y="374" text-anchor="middle" font-size="14" fill="#111214" class="azt">{w["config"][1]}</text>'
        '<path class="wire" d="M240 356 C 300 356, 300 250, 330 250 M240 356 C 420 356, 520 300, 560 278" fill="none" stroke="#B08900" stroke-width="3"/></g>'
        # 4 pipeline
        f'<g{ds(4)}><rect x="300" y="380" width="540" height="64" rx="14" fill="#F1F2F4"/>'
        + "".join(f'<rect x="{316 + 180 * k}" y="394" width="140" height="36" rx="18" fill="#fff" class="ayln"/>'
                  f'<text x="{386 + 180 * k}" y="418" text-anchor="middle" font-size="15" fill="#111214">{t}</text>' for k, t in enumerate(w["pipeline"])) +
        '<circle class="tok" cx="330" cy="412" r="8" fill="var(--pc)" stroke="#111214" stroke-width="2"/>'
        f'{vers}</g>'
        # 5 observe + scale
        f'<g{ds(5)}>{ppl}'
        '<rect x="20" y="20" width="220" height="80" rx="10" fill="#fff" class="ayln"/>'
        f'<text x="34" y="42" font-size="13" fill="#5F6068">{w["graph"]}</text>'
        '<polyline class="gl" points="34,86 70,80 100,82 130,66 160,58 190,40 224,30" fill="none" stroke="var(--pc)" stroke-width="4" stroke-linecap="round"/>'
        f'<g class="spawn"{ds(5)}>{box(670, 220, s1)}</g></g>'
        '</svg>')
    return f'<div class="azn" data-scene="event-scene">{svg}{_list(items)}</div>'


def _list(items):
    """A caption list beside a picture: (icon, bold, text, tag), one row per click."""
    return '<div class="azl">' + "".join(
        f'<div{ds(i + 1)}>{{{{ic:{ic}}}}}<div><b>{b}</b><span>{t}</span></div><i>{tag}</i></div>' for i, (ic, b, t, tag) in enumerate(items)) + "</div>"


CSS += r"""
.azqe{font-size:15px;line-height:1.35;color:#3A3B42;text-align:center;padding:6px 4px 0;font-weight:600}
.azl{display:flex;flex-direction:column;gap:10px}
.azl>div{display:grid;grid-template-columns:34px 1fr auto;gap:12px;align-items:center;background:var(--soft);border-radius:14px;padding:10px 14px}
.azl .ico{width:28px;height:28px;color:color-mix(in srgb,var(--pc) 75%,#000)}
.azl b{display:block;font-size:19px}.azl span{display:block;font-size:15px;color:#3A3B42;line-height:1.35}
.azl i{font-style:normal;background:#111214;color:#fff;font-size:13px;font-weight:700;border-radius:999px;padding:3px 10px}
"""


# ======================================================================== worked-example scenes (compute, sort, write, prioritise, check)

RED, AMB, VIO, GRN = "#E03131", "#F59F00", "#7C6BFF", "#2F9E44"

CSS += r"""
@keyframes bqgx{to{transform:none}}
@keyframes bqfade{to{opacity:1}}
@keyframes bqpop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
@keyframes bqwrite{to{clip-path:inset(0 0 0 0)}}

/* ---------- metric waterfall ---------- */
.bqo{display:flex;flex-direction:column;gap:10px}
.bqoin{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:4px}
.bqoin small{font-size:15px;font-weight:700;color:#6B6C74;margin-right:4px}
.bqoin span{background:var(--soft);border-radius:999px;padding:4px 14px;font-size:17px;font-weight:600}
.bqor,.bqoax{display:grid;grid-template-columns:205px 1fr 250px 215px;gap:16px;align-items:center}
.bqor{background:var(--soft);border-radius:16px;padding:9px 16px}
.bqor .lb small{display:block;font-size:14px;font-weight:700;color:var(--c,#6B6C74)}
.bqor .lb b{display:block;font-size:19px;line-height:1.3}
.bqor .tr{position:relative;height:36px;border-left:2px solid #C9CAD1}
.bqor .tr i{position:absolute;top:0;bottom:0;border-radius:6px;transform-origin:left}
.bqor .g{left:0;width:var(--g);background:#111214;transform:scaleX(0);color:#fff;font-weight:700;font-size:16px;line-height:36px;text-align:right;padding-right:10px;box-sizing:border-box;white-space:nowrap}
.bqor .l{left:var(--g);width:var(--l);background:var(--c);opacity:0;border-radius:0 6px 6px 0}
.bqor.z .l{background:repeating-linear-gradient(45deg,#C9CAD1 0 5px,#E6E7EB 5px 10px)}
.bqor .ls{font-size:17px;font-weight:600;color:var(--c);line-height:1.35;opacity:0}
.bqor .ls em{display:inline-block;font-style:normal;font-size:14px;font-weight:700;background:var(--pc);color:#111!important;border-radius:999px;padding:2px 10px;margin-top:3px}
.bqor .ch{font-size:16px;color:#3A3B42;line-height:1.3;opacity:0;text-align:right}
.bqor .ch b{display:block;font-size:30px;color:var(--ink);line-height:1.15}
.s.on .bqor:not([data-s]) .g,.s.on .bqor.in .g{animation:bqgx .8s .15s cubic-bezier(.2,.8,.2,1) forwards}
.s.on .bqor:not([data-s]) .l,.s.on .bqor.in .l{animation:bqfade .4s .9s forwards}
.s.on .bqor:not([data-s]) .ls,.s.on .bqor.in .ls{animation:bqfade .4s 1.1s forwards}
.s.on .bqor:not([data-s]) .ch,.s.on .bqor.in .ch{animation:bqfade .4s 1.4s forwards}
.bqoax{padding:0 16px;margin-bottom:-6px}
.bqoax .tk{position:relative;height:20px;font-size:14px;color:#6B6C74}
.bqoax .tk span{position:absolute;transform:translateX(-50%)}
.bqoax .tk span:first-child{transform:none}.bqoax .tk span:last-child{transform:translateX(-100%)}
.bqores{display:grid;grid-template-columns:1fr auto;gap:24px;align-items:center;background:#111214;color:#fff;border-radius:18px;padding:14px 24px;margin-top:4px}
.bqores b{font-size:30px;line-height:1.3}.bqores b u{text-decoration:none;color:var(--pc);font-size:40px}
.bqores span{display:block;font-size:17px;color:#C9CAD1;line-height:1.45}
.bqores i{font-style:normal;font-size:16px;font-weight:700;border:2px solid #5F6068;border-radius:14px;padding:8px 14px;text-align:center;line-height:1.35}

/* ---------- bucket sort ---------- */
.bql{display:grid;grid-template-columns:repeat(var(--n,3),1fr);gap:22px}
.bqlb{display:flex;flex-direction:column;gap:8px}
.bqlc{background:var(--soft);border-radius:22px;padding:14px 18px 16px;display:flex;flex-direction:column;gap:8px;box-shadow:inset 0 6px 0 var(--c)}
.bqlc>header{display:flex;align-items:center;gap:12px;margin-top:4px}
.bqlc>header i{font-style:normal;width:42px;height:42px;border-radius:12px;background:var(--c);color:#fff;font-size:24px;font-weight:700;display:grid;place-items:center;flex:none}
.bqlc>header b{font-size:22px;line-height:1.2;display:block}.bqlc>header span{font-size:16px;color:#3A3B42;display:block}
.bqlc>svg{width:100%;height:auto;display:block}
.bqlc .it{display:grid;grid-template-columns:34px 1fr;gap:12px;align-items:center;background:#fff;border-radius:14px;padding:8px 12px}
.bqlc .it .ico{width:30px;height:30px;color:var(--c)}
.bqlc .it b{font-size:18px;display:block;line-height:1.3}.bqlc .it span{font-size:15px;color:#5F6068;display:block;line-height:1.35}
.bql .tile{opacity:0}
.s.on .bqlb.in .tile{animation:bqfall 2.4s calc(var(--i)*.8s) linear infinite}
@keyframes bqfall{0%{opacity:0;transform:translateY(-34px)}15%{opacity:1}70%{opacity:1;transform:translateY(34px)}85%,100%{opacity:0;transform:translateY(40px)}}
.bql .lvl{transform-box:fill-box;transform-origin:bottom;transform:scaleY(.2)}
.s.on .bqlb.in .lvl{animation:bqlvl 1.6s .3s ease-out forwards}
@keyframes bqlvl{to{transform:scaleY(1)}}
.bqls{display:flex;align-items:center;gap:10px;border:2px dashed var(--c);border-radius:14px;padding:7px 12px;background:#fff;position:relative}
.bqls .ico{width:28px;height:28px;color:var(--c);flex:none}
.bqls b{font-size:17px;line-height:1.3;display:block}.bqls span{font-size:14px;color:#5F6068;display:block}
.bqls::before{content:"";position:absolute;left:50%;top:-12px;height:10px;border-left:2px dashed var(--c)}
.bqls .up{position:absolute;left:50%;top:-6px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:var(--c);opacity:0}
.s.on .bqls.in .up{animation:bqup 1.4s calc(var(--i)*.45s) infinite}
@keyframes bqup{0%{opacity:0;transform:none}20%{opacity:1}100%{opacity:0;transform:translateY(-26px)}}

/* ---------- artefact build (card -> conversation -> second artefact -> checklist) ---------- */
.bqu{display:grid;grid-template-columns:520px 190px 1fr;gap:14px;align-items:start}
.bqu .tag{font-size:15px;font-weight:700;color:#6B6C74;letter-spacing:.04em;margin:0 0 8px 6px}
.bqu .tag b{color:var(--ink)}
.bquc{position:relative;background:#fff;border:2.5px solid #111214;border-radius:14px;padding:34px 24px 22px;
  background-image:repeating-linear-gradient(180deg,transparent 0 46px,#DCE8F5 46px 48px);background-position:0 34px;box-shadow:6px 8px 0 #E3E5EA}
.bquc.f{transform:rotate(-1.2deg)}
.bquc .pin{position:absolute;top:-12px;left:50%;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:var(--pc);border:2.5px solid #111214}
.bquc .id{position:absolute;top:10px;right:14px;font-size:14px;font-weight:700;color:#6B6C74}
.bquc .bqln{font-size:22px;line-height:48px;clip-path:inset(0 100% 0 0)}
.bquc .bqln i{font-style:normal;font-weight:700;color:var(--c);margin-right:8px}
.bquc .bqln small{display:inline-block;font-size:13px;font-weight:700;color:#fff;background:var(--c);border-radius:6px;padding:2px 7px;margin-right:8px;vertical-align:4px;line-height:18px}
.s.on .bqu .in .bqln{animation:bqwrite .8s calc(.2s + var(--i)*.7s) steps(18) forwards}
.bqu .ac{padding:16px 20px 14px;background-image:none;box-shadow:6px 8px 0 #E3E5EA}
.bqu .acw{perspective:900px}
.bqu .acw .ac{transform-origin:left center;transform:rotateY(-80deg);opacity:0}
.s.on .bqu .acw.in .ac{animation:bqflip .8s .15s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes bqflip{to{transform:none;opacity:1}}
.bqu .ac h4{margin:0 0 6px;font-size:18px}
.bqu .sc{border-radius:12px;padding:8px 12px;background:var(--soft);display:flex;flex-direction:column;gap:3px}
.bqu .sc+.sc{margin-top:10px}
.bqu .sc>b{font-size:16px;color:#3A3B42}
.bqu .sc p{margin:0;font-size:17px;line-height:1.4;display:grid;grid-template-columns:64px 1fr;gap:8px}
.bqu .sc p u{text-decoration:none;font:700 14px/24px ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;text-align:center;border-radius:6px;background:#111214;color:#fff;height:24px}
.bqu .sc.edge{background:color-mix(in srgb,var(--pc) 12%,#fff);box-shadow:inset 0 0 0 2.5px var(--pc)}
.bqu .sc.edge>b em{font-style:normal;font-size:13px;background:#111214;color:#fff!important;border-radius:999px;padding:1px 9px;margin-left:6px}
.bqu .talk{padding-top:70px}
.bqu .talk svg{width:100%;height:auto;display:block;overflow:visible}
.bqu .bqbb{opacity:0}
.s.on .bqu .talk.in .bqbb{animation:bqbub 6s calc(var(--i)*3s) infinite}
@keyframes bqbub{0%{opacity:0;transform:translateY(6px)}8%,42%{opacity:1;transform:none}50%,100%{opacity:0}}
.bqui{display:grid;grid-template-columns:repeat(var(--n,6),1fr) 270px;gap:10px;margin-top:22px;align-items:stretch}
.bqui>div{background:var(--soft);border-radius:14px;padding:8px 12px}
.bqui>div b{font-size:19px;display:block}.bqui>div b u{text-decoration:none;color:color-mix(in srgb,var(--pc) 70%,#000);font-size:24px}
.bqui>div span{font-size:15px;color:#3A3B42;display:block;line-height:1.35}
.bqui>.go{background:#111214;color:#fff;display:flex;flex-direction:column;justify-content:center}
.bqui>.go b{font-size:18px}.bqui>.go span{color:#C9CAD1}

/* ---------- priority columns ---------- */
.bqm{display:grid;grid-template-columns:repeat(var(--n,4),1fr);gap:18px}
.bqmh{display:flex;align-items:center;gap:12px;padding:0 4px 8px;border-bottom:4px solid var(--c)}
.bqmh i{font-style:normal;font-size:40px;font-weight:700;color:var(--c);line-height:1}
.bqmh b{font-size:20px;display:block;line-height:1.2}.bqmh span{font-size:15px;color:#5F6068;display:block}
.bqms{min-height:262px;border:2px dashed #D3D4DA;border-top:0;border-radius:0 0 18px 18px;padding:12px;display:flex;flex-direction:column;gap:10px}
.bqms .cd{background:#fff;border:2.5px solid #111214;border-radius:12px;padding:9px 12px;font-size:18px;line-height:1.35;display:flex;justify-content:space-between;gap:10px;align-items:flex-start;
  box-shadow:4px 5px 0 color-mix(in srgb,var(--c) 35%,#fff);opacity:0;transform:translateY(-50px) rotate(var(--r))}
.bqms .cd em{font-style:normal;flex:none;font-size:14px;font-weight:700;background:var(--c);color:#fff!important;border-radius:999px;padding:2px 9px;margin-top:2px}
.s.on .bqms.in .cd{animation:bqdrop .7s calc(.15s + var(--i)*.22s) cubic-bezier(.2,.9,.3,1.25) forwards}
@keyframes bqdrop{to{opacity:1;transform:rotate(calc(var(--r) / 3))}}
.bqms.w .cd{border-color:#9C9DA4;color:#6B6C74;box-shadow:none}
.bqms.w .cd em{background:#9C9DA4}
.bqms .stamp{align-self:center;margin-top:4px;font-size:16px;font-weight:700;color:#6B6C74;border:2.5px solid #9C9DA4;border-radius:8px;padding:3px 12px;transform:rotate(-4deg);opacity:0}
.s.on .bqms.in .stamp{animation:bqpop .4s .9s forwards}
.bqme{margin-top:44px;display:grid;grid-template-columns:190px 1fr;gap:18px;align-items:center}
.bqme>b{font-size:18px;line-height:1.3}.bqme>b small{display:block;font-size:14px;color:#6B6C74;font-weight:600}
.bqme .bqbar{position:relative;display:flex;height:44px;background:var(--soft);border-radius:12px}
.bqme .bqbar>div:not(.bqlim){position:relative;height:100%}
.bqme .bqbar>div:not(.bqlim)>i{position:absolute;inset:0;background:var(--c);transform:scaleX(0);transform-origin:left;color:#fff;font-weight:700;font-size:17px;line-height:44px;font-style:normal;padding-left:12px;white-space:nowrap;overflow:hidden}
.bqme .bqbar>div:first-child>i{border-radius:12px 0 0 12px}
.s.on .bqme .bqbar>div.in>i{animation:bqgx .7s .3s cubic-bezier(.2,.8,.2,1) forwards}
.bqme .bqlim{position:absolute;left:var(--lim,60%);top:-32px;bottom:-8px;border-left:3px dashed #111214}
.bqme .bqlim span{position:absolute;left:8px;top:-2px;font-size:14px;font-weight:700;white-space:nowrap}

/* ---------- problem -> fix pairs ---------- */
.bqd{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.bqdc{background:var(--soft);border-radius:20px;padding:12px 16px 14px;display:flex;flex-direction:column;gap:8px}
.bqdc>header b{font-size:21px}.bqdc>header b small{font-size:16px;color:#5F6068;margin-left:8px;font-weight:600}
.bqdc>header span{display:block;font-size:15px;color:#3A3B42}
.bqdp{display:grid;grid-template-columns:1fr 26px 1fr;gap:6px;align-items:stretch}
.bqdp .bqpp{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:8px;background:#FFF8E1;border:1.5px solid #D9C98F;border-radius:4px;padding:8px 10px;font-size:16px;line-height:1.45;color:#3A3B42;transform:rotate(-1deg);font-style:italic}
.bqdp .bqpp>.lbl{display:block;margin-bottom:4px;font-style:normal;font-size:12px;font-weight:700;color:#A08A40;letter-spacing:.04em}
.bqdp .bqpp mark{white-space:nowrap;background:none;color:#B42318;font-weight:700;position:relative;padding:0 3px}
.bqdp .bqpp mark.blank{display:inline-block;width:70px;border-bottom:2px dotted #B42318;height:1.1em;vertical-align:-3px}
.bqdp .bqpp mark::after{content:"";position:absolute;inset:-3px -7px;border:2.5px solid #E03131;border-radius:50%;opacity:0;transform:scale(1.5) rotate(-6deg)}
.s.on .bqdc.in .bqpp mark::after{animation:bqcirc .5s .4s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes bqcirc{to{opacity:1;transform:rotate(-6deg)}}
.bqdp .ar{display:grid;place-items:center;color:#9C9DA4;font-size:22px;font-weight:700}
.bqdp .bqap{background:#fff;border:2.5px solid #111214;border-radius:12px;padding:7px 10px;font-size:16px;line-height:1.4;position:relative;opacity:0;transform:translateX(-24px)}
.bqdp .bqap>.lbl{display:block;margin-bottom:6px;font-size:12px;font-weight:700;color:color-mix(in srgb,var(--pc) 70%,#000);letter-spacing:.04em}
.s.on .bqdc.in .bqap{animation:bqin .6s 1.1s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes bqin{to{opacity:1;transform:none}}
.bqdp .bqap .ok{position:absolute;right:-9px;top:-9px;width:24px;height:24px;border-radius:50%;background:#2F9E44;color:#fff;font-size:15px;font-weight:700;display:grid;place-items:center;opacity:0}
.s.on .bqdc.in .bqap .ok{animation:bqpop .35s 1.7s forwards}
.bqdp .bqap small{display:block;font-size:13px;color:#5F6068}
.bqdp .bqap b{font-family:ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace}
.bqdp .bqap .bqfl{display:flex;justify-content:space-between;border:1.5px solid #9C9DA4;border-radius:7px;padding:1px 8px;margin-top:2px}
.bqdp .bqap .rq{color:#E03131;font-weight:700}
.bqdp .bqap .chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.bqdp .bqap .chips span{font:700 13px/1 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;border:1.5px solid #9C9DA4;border-radius:6px;padding:3px 5px}
.bqdp .bqap .chips span.on{background:#111214;color:#fff;border-color:#111214}
.bqdp .bqap .warn{color:#B54708;font-weight:700}
"""


# ---------------------------------------------------------------- metric waterfall
def metric_waterfall(inputs, rows, result, total=100, inputs_label="ข้อมูลตัวอย่าง"):
    """Compute a metric step by step on one bar scale (yield, lead time, availability x performance x quality, ROI).
    inputs: chip strings (the raw numbers). rows: (small, bold, good, loss, loss_html, chip_html, colour, kind)
    - good/loss on the 0..total scale; the first row has no click; kind "plan" hatches the loss.
    result: (formula_html, check_html, side_html) shown with the last click."""
    ticks = "".join(f'<span style="left:{v / total * 100:.2f}%">{v:g}</span>' for v in [total * q / 4 for q in range(5)])
    out = ['<div class="bqo" data-scene="waterfall">',
           f'<div class="bqoin"><small>{inputs_label}</small>' + "".join(f"<span>{x}</span>" for x in inputs) + "</div>",
           f'<div class="bqoax"><u></u><div class="tk">{ticks}</div><u></u><u></u></div>']
    for n, (sm, b, good, loss, lh, ch, c, kind) in enumerate(rows):
        g, l = good / total * 100, loss / total * 100
        cls = "bqor" + (" z" if kind == "plan" else "")
        out.append(f'<div class="{cls}"{ds(n) if n else ""} style="--g:{g:.3f}%;--l:{l:.3f}%;--c:{c}">'
                   f'<div class="lb"><small>{sm}</small><b>{b}</b></div>'
                   f'<div class="tr"><i class="g">{good:g}</i><i class="l"></i></div>'
                   f'<div class="ls">{lh}</div><div class="ch">{ch}</div></div>')
    f, chk, side = result
    out.append(f'<div class="bqores"{ds(len(rows))}><div><b>{f}</b><span>{chk}</span></div><i>{side}</i></div>')
    return "".join(out) + "</div>"


# ---------------------------------------------------------------- bucket sort
def _bin(c, label):
    tiles = "".join(f'<g class="tile" style="--i:{i}"><rect x="{120 + i * 22}" y="0" width="20" height="16" rx="4" fill="{c}" class="ayln" stroke-width="2"/></g>'
                    for i in range(3))
    return ('<svg viewBox="0 0 320 96">'
            '<path d="M96 30 L112 92 H208 L224 30 Z" fill="#fff" class="ayln"/>'
            f'<path class="lvl" d="M107 70 L112 90 H208 L213 70 Z" fill="{c}" opacity=".85"/>'
            f'{tiles}'
            '<line x1="86" y1="30" x2="234" y2="30" class="ayln" stroke-width="4"/>'
            f'<text x="246" y="70" font-size="14" fill="#6B6C74">{label}</text></svg>')


def bucket_sort(buckets, tile_label="ที่หายไป"):
    """Causes sorted into labelled bins (loss categories, complaint types, cost groups).
    buckets: (letter, title, sub, colour, [(icon, name, text) ...], (src_icon, src_bold, src_text)), one per click;
    the last click shows under each bin where its data comes from. tile_label: caption beside the falling tiles."""
    n = len(buckets)
    out = [f'<div class="bql" style="--n:{n}" data-scene="buckets">']
    for k, (L, t, sub, c, items, _) in enumerate(buckets):
        its = "".join(f'<div class="it">{{{{ic:{ic}}}}}<div><b>{nm}</b><span>{tx}</span></div></div>' for ic, nm, tx in items)
        out.append(f'<div class="bqlb" style="--c:{c}"{ds(k + 1)}><div class="bqlc"><header><i>{L}</i><div><b>{t}</b><span>{sub}</span></div></header>'
                   f'{_bin(c, tile_label)}{its}</div></div>')
    out.append("</div>")
    out.append(f'<div class="bql" style="--n:{n};margin-top:16px">' + "".join(
        f'<div class="bqls" style="--c:{c};--i:{k}"{ds(n + 1)}><i class="up"></i>{{{{ic:{si}}}}}<div><b>{sb}</b><span>{st}</span></div></div>'
        for k, (_, _, _, c, _, (si, sb, st)) in enumerate(buckets)) + "</div>")
    return "".join(out)


# ---------------------------------------------------------------- artefact build
def _talk(talk):
    def person(x, c):
        return (f'<circle cx="{x}" cy="150" r="17" fill="#F2C9A0" class="ayln"/>'
                f'<rect x="{x - 24}" y="170" width="48" height="50" rx="16" fill="{c}" class="ayln"/>')

    def bubble(i, y, txt1, txt2, left=True):
        x = 6 if left else 34
        tail = f"M{x + 34} {y + 58} l-6 14 l18 -14" if left else f"M{x + 110} {y + 58} l6 14 l-18 -14"
        return (f'<g class="bqbb" style="--i:{i}"><rect x="{x}" y="{y}" width="150" height="58" rx="14" fill="#fff" class="ayln"/>'
                f'<path d="{tail}" fill="#fff" class="ayln"/>'
                f'<text x="{x + 75}" y="{y + 24}" font-size="14" text-anchor="middle" font-weight="700">{txt1}</text>'
                f'<text x="{x + 75}" y="{y + 44}" font-size="14" text-anchor="middle">{txt2}</text></g>')
    (a1, a2), (b1, b2) = talk
    return ('<svg viewBox="0 0 190 230">' + person(48, "var(--pc)") + person(142, "#A5A6AD")
            + '<path d="M70 196 h50" class="ayln" stroke-dasharray="4 6"/>'
            + bubble(0, 6, a1, a2, True) + bubble(1, 6, b1, b2, False)
            + '</svg>')


AB_TAGS = dict(card="<b>1 · Card</b> เขียนสั้นบนการ์ดหนึ่งใบ", talk="<b>2 · Conversation</b>",
               confirm="<b>3 · Confirmation</b> เกณฑ์การยอมรับ", ac="Acceptance Criteria · เขียนแบบ Given / When / Then",
               edge="กรณีขอบ")


def artefact_build(card, sid, scenarios, invest, go, talk=(("คำถามข้อแรก", "ของผู้พัฒนา?"), ("คำตอบหรือ", "คำถามกลับ?")), tags=None):
    """A method that produces an artefact (user story + acceptance criteria, a test case, an SOP step):
    the first artefact writes itself on a card, two people talk, the second artefact flips in, an edge case
    is added, then a quality checklist and the later step that uses it.
    card: [(label, colour, keyword, text) x3]; sid: id in the card corner; scenarios: [(title, is_edge,
    [(G/W/T, text)])]; invest: [(letter, word, meaning)] - the checklist; go: (bold, text) - where it is used next.
    talk: two speech bubbles ((line1, line2), (line1, line2)). tags: overrides of AB_TAGS (column titles)."""
    tg = {**AB_TAGS, **(tags or {})}
    lines = "".join(f'<div class="bqln" style="--i:{i};--c:{c}"><small>{lb}</small><i>{kw}</i>{tx}</div>'
                    for i, (lb, c, kw, tx) in enumerate(card))
    sc = []
    for n, (title, edge, gwt) in enumerate(scenarios):
        ps = "".join(f"<p><u>{k}</u><span>{t}</span></p>" for k, t in gwt)
        em = f"<em>{tg['edge']}</em>" if edge else ""
        sc.append(f'<div class="sc{" edge" if edge else ""}"{ds(n + 2) if n else ""}><b>{title}{em}</b>{ps}</div>')
    inv = "".join(f'<div><b><u>{L}</u>{w[1:]}</b><span>{th}</span></div>' for L, w, th in invest)
    return (f'<div class="bqu" data-scene="artefact-build">'
            f'<div><div class="tag">{tg["card"]}</div>'
            f'<div{ds(1)}><div class="bquc f"><i class="pin"></i><span class="id">{sid}</span>{lines}</div></div></div>'
            f'<div class="talk"{ds(2)}><div class="tag" style="text-align:center;margin:0 0 4px">{tg["talk"]}</div>{_talk(talk)}</div>'
            f'<div><div class="tag">{tg["confirm"]}</div>'
            f'<div class="acw"{ds(2)}><div class="bquc ac"><h4>{tg["ac"]}</h4>{"".join(sc)}</div></div></div>'
            f'</div><div class="bqui" style="--n:{len(invest)}"{ds(4)}>{inv}<div class="go"><b>{go[0]}</b><span>{go[1]}</span></div></div>')


# ---------------------------------------------------------------- priority columns
def priority_columns(cols, unit="แต้ม", limit=60, bar_label="งานในรอบแรก", limit_label=None):
    """Prioritising / sorting (MoSCoW, impact-effort, triage): cards drop into labelled columns one column per
    click, a stacked effort bar grows under them with a dashed limit line.
    cols: (letter, name, meaning, colour, [(text, effort)], stamp or None) - a column whose cards have no effort
    is drawn grey (the "not this time" column). limit: % of the bar where the line sits."""
    lim_txt = limit_label or f"กลุ่มแรกไม่เกินราว {limit}%"
    rots = [-3, 2.5, -1.5, 3]
    out = [f'<div class="bqm" style="--n:{len(cols)}" data-scene="priority">']
    for n, (L, nm, mean, c, cards_, stamp) in enumerate(cols):
        cds = "".join(f'<div class="cd" style="--i:{i};--r:{rots[(i + n) % 4]}deg"><span>{t}</span>{f"<em>{e} {unit}</em>" if e else ""}</div>'
                      for i, (t, e) in enumerate(cards_))
        st = f'<div class="stamp">{stamp}</div>' if stamp else ""
        out.append(f'<div style="--c:{c}"><div class="bqmh"><i>{L}</i><div><b>{nm}</b><span>{mean}</span></div></div>'
                   f'<div class="bqms{" w" if not any(e for _, e in cards_) else ""}"{ds(n + 1)}>{cds}{st}</div></div>')
    out.append("</div>")
    tot = sum(e for col in cols for _, e in col[4]) or 1
    segs = []
    for n, (L, nm, _, c, cards_, _) in enumerate(cols):
        e = sum(x for _, x in cards_)
        if e:
            segs.append(f'<div style="--c:{c};width:{e / tot * 100:.2f}%"{ds(n + 1)}><i>{L} {e} {unit} · {e / tot * 100:.0f}%</i></div>')
    out.append(f'<div class="bqme"><b>{bar_label}<small>รวม {tot} {unit}</small></b>'
               f'<div class="bqbar" style="--lim:{limit}%">{"".join(segs)}<div class="bqlim"><span>{lim_txt}</span></div></div></div>')
    return "".join(out)


# ---------------------------------------------------------------- problem -> fix pairs
def problem_fix_pairs(items, per=1, before="วันนี้", after="แก้แล้ว"):
    """Quality dimensions / failure modes with their fixes: the problem as it looks today (a paper slip, a
    spreadsheet cell) gets circled, the fix slides in with a tick. items: (english, thai, question, problem_html,
    fix_html); mark the faulty part of problem_html with <mark> (or <mark class="blank"></mark> for a missing
    value). Inside fix_html: <div class="bqfl"><span>label <span class="rq">*</span></span><span>value</span></div>
    (a form field), <div class="chips"><span>..</span><span class="on">..</span></div>, <span class="warn">, <small>.
    per: items revealed per click. before / after: the small labels on the two halves."""
    out = ['<div class="bqd" data-scene="problem-fix">']
    for n, (en, th, q, pp, ap) in enumerate(items):
        out.append(f'<div class="bqdc"{ds(1 + n // per)}><header><b>{en}<small>{th}</small></b><span>{q}</span></header>'
                   f'<div class="bqdp"><div class="bqpp"><span class="lbl">{before}</span>{pp}</div><div class="ar">→</div>'
                   f'<div class="bqap"><i class="ok">✓</i><span class="lbl">{after}</span>{ap}</div></div></div>')
    return "".join(out) + "</div>"


# ---------------------------------------------------------------- principles shown on a mini screen
CSS += r"""
.bqh{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}
.bqhc{background:var(--soft);border-radius:20px;padding:12px 14px 14px;display:flex;flex-direction:column;gap:9px}
.bqhc>header{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:start;min-height:58px}
.bqhc>header i{font-style:normal;width:34px;height:34px;border-radius:10px;background:#111214;color:#fff;font-weight:700;font-size:18px;display:grid;place-items:center}
.bqhc>header b{font-size:19px;line-height:1.3;white-space:nowrap}
.bqhs{position:relative;background:#fff;border:2.5px solid #111214;border-radius:18px;height:200px;padding:9px 9px 8px;font-size:13.5px;line-height:1.35;overflow:hidden}
.bqhs .bqt{font-size:11px;font-weight:700;color:#6B6C74;display:flex;justify-content:space-between;margin-bottom:6px}
.bqhs .bqb{display:block;text-align:center;border-radius:10px;padding:6px;font-size:13px;font-weight:700;background:#111214;color:#fff}
.bqhs .bqb.g{background:#2F9E44}.bqhs .bqb.r{background:#E03131}.bqhs .bqb.off{background:#C9CAD1;color:#fff}
.bqhs .bqf{border:1.5px solid #9C9DA4;border-radius:8px;padding:3px 7px;margin-bottom:5px;display:flex;justify-content:space-between;gap:6px}
.bqhs .bqf small{color:#6B6C74}
.bqhs .bqc{display:inline-block;border:1.5px solid #9C9DA4;border-radius:999px;padding:1px 8px;margin:0 3px 4px 0;font-size:12.5px}
.bqhs .bqc.on{background:var(--pc);border-color:#111214;font-weight:700}
.bqhs .bqn{font-size:12px;color:#5F6068}
.bqhs .bqx{color:#B42318;text-decoration:line-through;font-family:ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;font-size:13px}
.bqhs .bqok{color:#2F9E44;font-weight:700}
.bqhs .bqk{position:relative;height:40px}
.bqhs .bqk>*{position:absolute;left:0;right:0;top:0;opacity:0}
.bqh.h3{grid-template-columns:repeat(3,1fr);gap:16px 18px}
.bqh.h3 .bqhc{display:grid;grid-template-columns:210px 1fr;grid-template-rows:auto auto 1fr;gap:6px 14px;align-content:start}
.bqh.h3 .bqhs{grid-row:1 / span 3;grid-column:1}
.bqh.h3 .bqdo{grid-column:2}
.bqh.h3 .bqhc>header{grid-column:2;min-height:0}
.bqh.h3 .bqhc>header b{white-space:normal}
.bqhc>header b small{display:block;font-size:15px;font-weight:500;color:#3A3B42;white-space:normal;line-height:1.4;margin-top:2px}
.bqh.h3 .bqmiss{grid-column:2;border-top:0;padding-top:0}
.bqhc .bqmiss{font-size:15px;line-height:1.4;color:#B42318;border-top:1.5px dashed #E3B5B5;padding-top:7px}
.bqhc .bqmiss b{color:#111214}
.bqhc .bqdo{font-size:15px;line-height:1.4;color:#1B5E20;background:#EAF6EC;border-radius:10px;padding:6px 9px;align-self:start}
.bqhc .bqdo b{color:#111214}
/* one-shots, played when the card is revealed */
.s.on .bqhc.in .bqk1{animation:bqkk 1.2s .3s both}
.s.on .bqhc.in .bqk2{animation:bqkk 1.2s 1.5s both}
.s.on .bqhc.in .bqk3{animation:bqfade .3s 2.7s forwards}
@keyframes bqkk{0%{opacity:0}10%,85%{opacity:1}100%{opacity:0}}
.bqhs .bqpo{opacity:0;transform:scale(.7)}
.s.on .bqhc.in .bqpo{animation:bqpop .4s var(--t,1s) forwards}
.bqhs .bqfo{transition:none}
.s.on .bqhc.in .bqfo{animation:bqgone .6s var(--t,1.2s) forwards}
@keyframes bqgone{to{opacity:0;height:0;margin:0;padding:0;border-width:0}}
.s.on .bqhc.in .bqsh{animation:bqshake .5s var(--t,1s) both}
@keyframes bqshake{0%,100%{transform:none}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
/* loops */
.bqhs .bqcd{height:4px;border-radius:2px;background:var(--pc);transform-origin:left;margin-top:5px}
.s.on .bqhc.in .bqcd{animation:bqcd 5s linear infinite}
@keyframes bqcd{from{transform:scaleX(1)}to{transform:scaleX(0)}}
.s.on .bqhc.in .bqbl{animation:ayblk 1.2s infinite}
.bqhs .bqscan{position:absolute;left:12%;right:12%;height:3px;background:#E03131;top:20%;box-shadow:0 0 8px #E03131}
.s.on .bqhc.in .bqscan{animation:bqscan 1.6s ease-in-out infinite alternate}
@keyframes bqscan{to{top:72%}}
.bqhs .bqtoast{position:absolute;left:8px;right:8px;bottom:8px;background:#111214;color:#fff;border-radius:10px;padding:5px 9px;font-size:12px}
.bqhs .bqtoast u{text-decoration:none;color:var(--pc);font-weight:700;float:right}
.bqhs .bqqr{position:relative;height:70px;border:2px dashed #9C9DA4;border-radius:10px;display:grid;place-items:center;font-size:13px;color:#6B6C74;margin-bottom:6px}
.bqhs .bqmsg{border-radius:10px;background:#FFF4E5;border:1.5px solid #F59F00;padding:5px 8px;font-size:12px;margin-bottom:6px}
.bqhs .bqtip{position:absolute;left:10px;right:10px;bottom:8px;background:#111214;color:#fff;border-radius:10px;padding:6px 9px;font-size:12px;line-height:1.35}
.bqhs .bqtip::before{content:"";position:absolute;right:26px;top:-7px;border:7px solid transparent;border-top:0;border-bottom-color:#111214}
"""


def principle_examples(items, start=1, cols=5, miss_label="ถ้าไม่มี", spec_label="ทำให้เกิดจริง"):
    """Principles, heuristics, rules or screen states, each shown working: one card per click with a mini
    screen of the talk's own example doing it (a small one-shot: state change, toast + countdown, shake, scan,
    fields fading, tooltip), a red line "without it …" and, optionally, a green line with the buildable rule.
    items: (title, screen_html, miss_html[, spec_html]); title may hold <small>meaning</small>.
    cols: 5 (title only, 5 per slide), 3 (screen left, text right, 6 per slide), or any other count (e.g. 4).
    Inside screen_html use the bq* helpers: bqt (title row), bqf (field), bqb (button; g / r / off), bqc (chip; on),
    bqn (note), bqk + bqk1/2/3 (three states in sequence), bqpo (pop in at --t), bqfo (fade out at --t),
    bqsh (shake), bqcd (countdown bar), bqscan, bqtoast, bqqr, bqmsg, bqtip."""
    grid = f' style="grid-template-columns:repeat({cols},1fr)"' if cols not in (3, 5) else ""
    out = [f'<div class="bqh{" h3" if cols == 3 else ""}"{grid} data-scene="principles">']
    for n, it in enumerate(items):
        title, scr, miss = it[:3]
        spec = f'<div class="bqdo"><b>{spec_label}</b> {it[3]}</div>' if len(it) > 3 else ""
        out.append(f'<div class="bqhc"{ds(n + 1)}><header><i>{start + n}</i><b>{title}</b></header>'
                   f'<div class="bqhs">{scr}</div><div class="bqmiss"><b>{miss_label}</b> {miss}</div>{spec}</div>')
    return "".join(out) + "</div>"
