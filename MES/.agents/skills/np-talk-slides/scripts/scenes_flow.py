"""scenes_flow.py - things that move along a path: a round trip, a tree, gates, queues, timelines · prefix ka.

Same contract as scene_examples.py: copy a builder into the talk script, then change the drawing and the words.
Add the CSS once with t.css(CSS). One sample call of each builder is in references/scene-calls.md.

  round_trip(cards, ...)          client -> lookup -> server -> response -> result appears; 5 step cards
  layer_build(css_line, rows, calc, ...)   one element built layer by layer, then its size worked out
  tree_propagation(steps, ...)    an event or request climbs a tree to the one node that handles it
  gate_filter(gates, items, ...)  several items travel through 3 gates; each wrong one is stopped at a different gate
  execution_order(code, lines, takeaway, ...)   tokens move between a stack, a waiting area and two queues
  lanes_compare(lanes, notes3, ...)   2-3 ways of doing the same thing on one time axis
  note(label, text, tone)         a slim detail strip under a slide body (miss / num / do)

Every class and keyframe uses the prefix `ka`. The rule that stops an earlier layer's loop once a later
layer is in (.kaly.in:has(~ .kaly.in ...)) keeps ?all screenshots clean.
"""
from scene_examples import ds

MONO = 'ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace'

CSS = r"""
@keyframes kafade{to{opacity:1}}
@keyframes kagone{to{opacity:0}}
@keyframes kapop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}
@keyframes katype{to{clip-path:inset(0 0 0 0)}}
@keyframes kablk{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes kaspin{to{transform:rotate(360deg)}}
@keyframes kashim{0%{background-position:200% 0}100%{background-position:-200% 0}}
/* a traveller: 3 waypoints as % of its layer; kaL loops, kaO ends invisible, kaS stops and stays */
@keyframes kamv{0%{left:var(--x0);top:var(--y0);opacity:0}8%{opacity:1}45%{left:var(--x1);top:var(--y1)}88%{opacity:1}100%{left:var(--x2);top:var(--y2);opacity:0}}
@keyframes kamvs{0%{left:var(--x0);top:var(--y0);opacity:0}10%{opacity:1}50%{left:var(--x1);top:var(--y1)}100%{left:var(--x2);top:var(--y2);opacity:1}}
.kaly{position:absolute;inset:0;pointer-events:none}
.katv{position:absolute;left:var(--x0);top:var(--y0);transform:translate(-50%,-50%);white-space:nowrap;font:700 14px/1.2 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:var(--pc);color:#111;border-radius:999px;padding:6px 12px;opacity:0;z-index:4;box-shadow:0 2px 0 #111214}
.katv.kaw{background:#fff;border:2px solid #111214;box-shadow:none}
.katv.kak{background:#111214;color:#fff;box-shadow:none}
.s.on .kaly.in .katv.kaL{animation:kamv var(--d,3s) var(--t,0s) ease-in-out infinite}
.kaly.in:has(~ .kaly.in .katv) .katv{animation:none!important;opacity:0!important}
.s.on .kaly.in .katv.kaO{animation:kamv var(--d,1.6s) var(--t,.2s) ease-in-out forwards}
.s.on .kaly.in .katv.kaS{animation:kamvs var(--d,1.4s) var(--t,.2s) ease-out forwards}
.kaaf{opacity:0}
.s.on .kaly.in .kaaf,.s.on .in>.kaaf,.s.on .in .kaaf{animation:kafade .4s var(--t,1.6s) forwards}
.kapp{opacity:0}
.s.on .in .kapp{animation:kapop .45s var(--t,.4s) cubic-bezier(.2,.8,.3,1.3) forwards}
.kaln{fill:none;stroke:#111214;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
.kadsh{fill:none;stroke:#9C9DA4;stroke-width:2.5;stroke-dasharray:7 7}

/* ---------- round_trip ---------- */
.kaj{display:flex;flex-direction:column;gap:14px}
.kajp{position:relative;container-type:inline-size}
.kajp>svg{display:block;width:100%;height:auto}
.kajp text{font-family:inherit}
.kajurl{position:absolute;left:4.9%;top:22%;transform:translateY(-50%);font:600 .76cqw/1 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;color:#111214;clip-path:inset(0 100% 0 0)}
.s.on .kaly.in .kajurl{animation:katype 1.4s .3s steps(28) forwards}
.kajpg{position:absolute;left:4.6%;top:31%;width:13.3%;height:46%;display:flex;flex-direction:column;gap:7%}
.kajpg>i{display:block;border-radius:6px;background:#F1F2F4;border:2px solid #9C9DA4;height:16%;opacity:0}
.kajpg>i.kabtn{background:#111214;border-color:#111214;height:20%}
.kajpg>i.kahd2{border:0;background:transparent;height:12%;font-size:.95cqw;font-weight:700;line-height:1;font-style:normal;color:#111214}
.s.on .kaly.in .kajpg>i{animation:kafade .35s calc(.25s + var(--i)*.25s) forwards}
.kaled{animation:none}
.s.on .kaled{animation:kablk 1.6s calc(var(--i)*.4s) infinite}
.kajc{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
.kajc>div{background:var(--soft);border-radius:18px;padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px}
.kajc header{display:flex;gap:10px;align-items:center}
.kajc header i{font-style:normal;width:30px;height:30px;border-radius:50%;background:#111214;color:#fff;font-weight:700;font-size:15px;display:grid;place-items:center;flex:none}
.kajc header b{font-size:20px;line-height:1.25}
.kajc code{display:block;font:600 14px/1.45 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:#fff;border-radius:8px;padding:5px 8px;color:#111214;white-space:nowrap}
.kajc span{font-size:16px;line-height:1.4;color:#3A3B42}
.kajc em{font-style:normal;font-size:14px;font-weight:700;background:var(--pc);color:#111!important;border-radius:999px;padding:3px 10px;align-self:flex-start}

/* ---------- layer_build ---------- */
.kabm{display:grid;grid-template-columns:540px 1fr;gap:34px;align-items:center}
.kabv{position:relative;height:330px}
.kabv>div{position:absolute;left:50%;top:50%;box-sizing:border-box}
.kabv .kamg{width:530px;height:250px;margin:-125px 0 0 -265px;background:#FFE9C7;border:2px dashed #B7791F;border-radius:14px;z-index:1}
.kabv .kabd{width:456px;height:176px;margin:-88px 0 0 -228px;background:#111214;border-radius:12px;z-index:2}
.kabv .kapd{width:440px;height:160px;margin:-80px 0 0 -220px;background:#CDEBD8;border-radius:8px;z-index:3}
.kabv .kact{width:320px;height:60px;margin:-30px 0 0 -160px;background:#fff;border:2px dashed #2F9E44;border-radius:6px;z-index:4;display:grid;place-items:center;font-size:22px;font-weight:700}
.kabv small{position:absolute;left:12px;top:6px;font-size:15px;font-weight:700;color:#7A4B00}
.kabv .kabd small{color:#111214;top:-24px;left:auto;right:2px}
.kabv .kapd small{color:#1B5E20;left:12px;top:6px}
.kabv .kact small{color:#2F9E44;left:auto;right:4px;top:-22px}
.kabr{display:flex;flex-direction:column;gap:9px}
.kabr>pre{margin:0;background:#111214;color:#E8E8EC;border-radius:14px;padding:10px 16px;font:600 16px/1.45 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;white-space:pre}
.kabr>pre u{text-decoration:none;color:var(--pc)}
.kabr .karow{display:grid;grid-template-columns:110px 1fr;gap:14px;align-items:center;background:var(--soft);border-radius:14px;padding:8px 16px;box-shadow:inset 6px 0 0 var(--c)}
.kabr .karow b{font-size:20px}.kabr .karow span{font-size:17px;color:#3A3B42;line-height:1.4}
.kabr .kacalc{background:#111214;color:#fff;border-radius:16px;padding:12px 18px;display:grid;grid-template-columns:1fr 1fr;gap:6px 18px}
.kabr .kacalc div{font-size:16px;line-height:1.4;color:#C9CAD1}
.kabr .kacalc b{display:block;font-size:21px;color:#fff}.kabr .kacalc b u{text-decoration:none;color:var(--pc)}
.kabr .kacalc p{grid-column:1/-1;margin:2px 0 0;font-size:16px;color:#C9CAD1;border-top:1px solid #3A3B42;padding-top:6px}
.kabr .kacalc p b{display:inline;font-size:16px;color:#fff}

/* ---------- tree_propagation ---------- */
.kaeb{display:grid;grid-template-columns:560px 1fr;gap:30px;align-items:center}
.kaeb>svg{width:100%;height:auto;display:block}
.kaeb text{font-family:inherit}
.kaeb .kanode rect{fill:#fff;stroke:#111214;stroke-width:2.5}
.kaeb .kanode text{font:600 17px ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;fill:#111214}
.kaeb .kaon rect{fill:var(--pc)}
.kaeb .kadot{fill:#E03131;opacity:0}
.s.on .kaeb .in .kadot{animation:kaup 2.4s var(--t,0s) ease-in-out infinite}
@keyframes kaup{0%{opacity:0;transform:translateY(0)}10%{opacity:1}85%{opacity:1;transform:translateY(var(--dy))}100%{opacity:0;transform:translateY(var(--dy))}}
.kaeb .karip{fill:none;stroke:#E03131;stroke-width:3;transform-box:fill-box;transform-origin:center;opacity:0}
.s.on .kaeb .in .karip{animation:karip 1.6s infinite}
@keyframes karip{0%{opacity:.9;transform:scale(.4)}100%{opacity:0;transform:scale(1.6)}}
.kaebr{display:flex;flex-direction:column;gap:10px}
.kaebr>div{background:var(--soft);border-radius:16px;padding:10px 16px;display:grid;grid-template-columns:30px 1fr;gap:12px;align-items:start}
.kaebr i{font-style:normal;width:30px;height:30px;border-radius:50%;background:#111214;color:#fff;font-weight:700;font-size:15px;display:grid;place-items:center;margin-top:2px}
.kaebr b{display:block;font-size:20px;line-height:1.35}.kaebr span{display:block;font-size:17px;color:#3A3B42;line-height:1.45}
.kaebr code{font:600 .9em ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:#E9E9EC;border-radius:6px;padding:1px 6px}
.kaebr .kadark{background:#111214;color:#fff}.kaebr .kadark span{color:#C9CAD1}.kaebr .kadark i{background:var(--pc);color:#111}
.kaebr .kadark code{background:#2A2B30;color:#fff}

/* ---------- gate_filter ---------- */
.kav{display:flex;flex-direction:column;gap:14px}
.kavp{position:relative;height:250px;background:var(--soft);border-radius:20px}
.kavg{position:absolute;top:34px;bottom:12px;width:10px;margin-left:-5px;background:#111214;border-radius:6px}
.kavg>b{position:absolute;top:-28px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:15px;background:#111214;color:#fff;border-radius:999px;padding:3px 12px}
.kavsrc{position:absolute;font-size:14px;font-weight:700;color:#5F6068;display:flex;align-items:center;gap:6px}
.kavsrc .ico{width:22px;height:22px}
.kavdb{position:absolute;right:16px;top:14%;width:88px;text-align:center;font-size:14px;font-weight:700}
.kavdb .ico{width:44px;height:44px;color:color-mix(in srgb,var(--pc) 75%,#000)}
.kavm{position:absolute;transform:translateY(-50%);font-size:15px;font-weight:700;border-radius:10px;padding:5px 10px;white-space:nowrap;background:#FFE3E3;color:#B42318;border:1.5px solid #F1A5A5;opacity:0}
.kavm.kaok{background:#E6F4EA;color:#1B5E20;border-color:#9BD3AE}
.kavc{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.kavc>div{background:var(--soft);border-radius:18px;padding:12px 16px;display:flex;flex-direction:column;gap:6px}
.kavc header{display:flex;justify-content:space-between;align-items:center;gap:10px}
.kavc header b{font-size:20px}.kavc header em{font-style:normal;font-size:14px;font-weight:700;background:#111214;color:#fff!important;border-radius:999px;padding:3px 10px;white-space:nowrap}
.kavc code{display:block;font:600 14.5px/1.45 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:#fff;border-radius:8px;padding:6px 9px;white-space:pre-wrap}
.kavc span{font-size:16px;line-height:1.4;color:#3A3B42}.kavc span b{color:#111214}

/* ---------- execution_order ---------- */
.kael{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px;align-items:stretch}
.kael .kalft{display:flex;flex-direction:column;gap:12px}
.kael pre{margin:0;background:#111214;color:#E8E8EC;border-radius:18px;padding:14px 18px;font:500 15px/1.55 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;white-space:pre}
.kael pre u{text-decoration:none;color:var(--pc);font-weight:700}
.kaco{background:#fff;border:2.5px solid #111214;border-radius:16px;padding:8px 14px;font:600 15.5px/1.5 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;min-height:160px}
.kaco>small{display:block;font-size:13px;font-weight:700;line-height:1.4;color:#6B6C74;margin-bottom:2px}
.kaco>div>span{opacity:0}
.s.on .kaco>div.in>span{animation:kafade .35s var(--t,1.5s) forwards}
.kaed{position:relative;min-height:390px}
.kabx{position:absolute;border-radius:16px;background:var(--soft);padding:8px 12px;box-sizing:border-box}
.kabx>b{display:block;font-size:18px;line-height:1.3}.kabx>span{display:block;font-size:14.5px;color:#5F6068;line-height:1.35}
.kabx.kasb{border:2.5px solid #111214;background:#fff}
.kaed .katv{font-size:13.5px;padding:5px 10px}
.kaed .kast{position:absolute;left:16%;top:84%;transform:translate(-50%,-50%);font:700 14px/1 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:#111214;color:#fff;border-radius:8px;padding:7px 12px;opacity:0}
.s.on .kaly.in .kast{animation:kastk 2.2s .1s forwards}
@keyframes kastk{0%{opacity:0}10%,80%{opacity:1}100%{opacity:0}}
.kaed .kalp{position:absolute;left:34.2%;top:44%;width:30px;height:30px;color:#6B6C74}
.s.on .kaed .kalp{animation:kaspin 3s linear infinite}
.kael .kaeq{grid-column:1/-1;background:#111214;color:#fff;border-radius:16px;padding:10px 18px;font-size:17px;line-height:1.45}
.kael .kaeq b{color:var(--pc)}

/* ---------- lanes_compare ---------- */
.kart{display:flex;flex-direction:column;gap:10px}
.kartr{display:grid;grid-template-columns:190px 1fr 250px;gap:18px;align-items:center}
.kartr.kahd{margin-bottom:-4px}
.kartr.kahd .kaax{position:relative;height:22px;font-size:14px;color:#6B6C74;font-weight:600}
.kartr.kahd .kaax span{position:absolute;transform:translateX(-50%)}
.kartr.kahd .kaax span:first-child{transform:none}.kartr.kahd .kaax span:last-child{transform:translateX(-100%)}
.kartr>.kalb b{display:block;font-size:21px;line-height:1.3}.kartr>.kalb span{display:block;font-size:15px;color:#5F6068;line-height:1.35}
.kartk{position:relative;height:82px;background:var(--soft);border-radius:14px}
.kartk .kasv,.kartk .kacl{position:absolute;left:10px;font-size:12px;font-weight:700;color:#6B6C74}
.kartk .kasv{top:5px}.kartk .kacl{bottom:5px}
.kartk .kaev{position:absolute;left:23.3%;top:-6px;bottom:-6px;border-left:2.5px dashed #E03131;z-index:1}
.kartk .kaar{position:absolute;width:3px;background:#111214;top:22px;bottom:22px;margin-left:-1.5px;opacity:0}
.kartk .kaar::after{content:"";position:absolute;left:-5px;width:0;height:0;border:6.5px solid transparent}
.kartk .kaar.kau::after{top:-9px;border-bottom:9px solid #111214;border-top:0}
.kartk .kaar.kad::after{bottom:-9px;border-top:9px solid #111214;border-bottom:0}
.kartk .kaar.kahot{background:#E03131}.kartk .kaar.kahot.kad::after{border-top-color:#E03131}.kartk .kaar.kahot.kau::after{border-bottom-color:#E03131}
.kartk .kaar.kagr{background:#2F9E44}.kartk .kaar.kagr.kau::after{border-bottom-color:#2F9E44}
.kartk .katg{position:absolute;top:50%;transform:translate(6px,-50%);font-size:13px;font-weight:700;white-space:nowrap;background:#fff;border-radius:8px;padding:2px 7px;opacity:0;z-index:2}
.kartk .katg.kahot{color:#B42318}.kartk .katg.kagr{color:#1B5E20}.kartk .katg.kamu{color:#8E8F97}
.kartk .kapip{position:absolute;left:0;right:0;top:50%;height:10px;margin-top:-5px;background:color-mix(in srgb,var(--pc) 35%,#fff);border:2px solid color-mix(in srgb,var(--pc) 70%,#000);border-radius:999px;transform-origin:left;transform:scaleX(0)}
.s.on .kartr.in .kartk .kaar,.s.on .kartr.in .kartk .katg{animation:kafade .3s calc(.2s + var(--i)*.35s) forwards}
.s.on .kartr.in .kartk .kapip{animation:kapipe 1s .1s ease-out forwards}
@keyframes kapipe{to{transform:none}}
.kartk .kaphd{position:absolute;top:0;bottom:0;width:2px;background:var(--pc);left:0;opacity:0;z-index:3}
.s.on .kartr.in .kartk .kaphd{animation:kaph 6s linear infinite}
@keyframes kaph{0%{left:0;opacity:0}3%{opacity:1}97%{opacity:1}100%{left:100%;opacity:0}}
.kartr>.kars{background:var(--soft);border-radius:14px;padding:8px 14px;font-size:15px;color:#3A3B42;line-height:1.4}
.kartr>.kars b{display:block;font-size:20px;color:#111214}
.kartr>.kars b.kahot{color:#B42318}.kartr>.kars b.kagr{color:#1B5E20}
.karto{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:4px}
.karto>div{background:#111214;color:#C9CAD1;border-radius:14px;padding:9px 16px;font-size:16px;line-height:1.4}
.karto>div b{color:#fff;display:block;font-size:18px}

/* ---------- extras for principle_examples mini screens (empty state, list rows) ---------- */
.kask{display:block;height:20px;border-radius:6px;margin:0 0 7px;background:linear-gradient(90deg,#ECEDF0 25%,#F7F7F9 50%,#ECEDF0 75%);background-size:200% 100%}
.s.on .in .kask{animation:kashim 1.4s linear infinite}
.kaspn{display:block;width:26px;height:26px;margin:10px auto 0;border-radius:50%;border:3.5px solid #E3E5EA;border-top-color:#111214}
.s.on .in .kaspn{animation:kaspin .9s linear infinite}
.kaemp{text-align:center;padding-top:10px}
.kaemp i{display:block;font-style:normal;font-size:28px;line-height:1.2}
.kaemp b{display:block;font-size:14px;margin:4px 0 2px}
.kaemp small{display:block;font-size:12px;color:#6B6C74;margin-bottom:8px}
.karw{display:flex;justify-content:space-between;border-radius:8px;padding:4px 8px;margin-bottom:5px;background:#F1F2F4;font-size:13px}
.karw.kaal{background:#FFE3E3;color:#B42318;font-weight:700}
"""


# ---------------------------------------------------------------- helpers
def _tv(text, a, b, c=None, kind="kaO", d=None, t=None, cls=""):
    """Traveller pill. a, b, c: (x%, y%) waypoints of its layer (c defaults to b, the middle to a↔b)."""
    if c is None:
        a, b, c = a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), b
    st = (f"--x0:{a[0]}%;--y0:{a[1]}%;--x1:{b[0]}%;--y1:{b[1]}%;--x2:{c[0]}%;--y2:{c[1]}%"
          + (f";--d:{d}s" if d else "") + (f";--t:{t}s" if t is not None else ""))
    return f'<span class="katv {kind} {cls}" style="{st}">{text}</span>'


def _layer(n, inner, cls=""):
    return f'<div class="kaly {cls}"{ds(n)}>{inner}</div>'


# ================================================================ 1 · round trip
def round_trip(cards, client="อุปกรณ์ผู้ใช้", server="Server", lookup=("DNS Server", "ชื่อ → หมายเลข IP"),
               typed="example.com/", ask="example.com ?", answer="203.0.113.10", request="GET /",
               response="200 OK · index.html", page="หน้าแรก"):
    """A request leaves a client, asks a lookup service on the way, reaches a server and the answer comes back.
    cards: 5 × (title, code, text, chip-or-""). Click n reveals card n and its part of the picture:
    1 the address is typed · 2 lookup ping-pong (ask -> answer) · 3 request lane · 4 response lane ·
    5 the result paints on the client (page = its title). All labels are parameters."""
    leds = "".join(f'<circle class="kaled" style="--i:{i}" cx="1330" cy="{70 + 50 * i}" r="7" fill="#2F9E44"/>' for i in range(3))
    svg = (
        '<svg viewBox="0 0 1420 250">'
        # tablet
        '<rect class="kaln" x="40" y="18" width="240" height="200" rx="20" fill="#E3E5EA"/>'
        '<rect x="54" y="32" width="212" height="172" rx="8" fill="#fff"/>'
        '<rect x="64" y="42" width="192" height="26" rx="13" fill="#F1F2F4"/>'
        '<text x="160" y="243" font-size="17" font-weight="700" text-anchor="middle">' + client + '</text>'
        # DNS
        '<rect class="kaln" x="600" y="8" width="220" height="72" rx="14" fill="#F1F2F4"/>'
        '<text x="710" y="38" font-size="19" font-weight="700" text-anchor="middle">' + lookup[0] + '</text>'
        '<text x="710" y="63" font-size="15" text-anchor="middle" fill="#5F6068">' + lookup[1] + '</text>'
        # server
        '<rect class="kaln" x="1170" y="30" width="190" height="180" rx="14" fill="#fff"/>'
        + "".join(f'<rect x="1186" y="{48 + 50 * i}" width="158" height="40" rx="6" fill="#F1F2F4"/>'
                  f'<rect x="1198" y="{64 + 50 * i}" width="90" height="8" rx="4" fill="#C9CAD1"/>' for i in range(3))
        + leds +
        '<text x="1265" y="243" font-size="17" font-weight="700" text-anchor="middle">' + server + '</text>'
        # lanes
        '<path class="kadsh" d="M292 60 Q 440 14 592 40"/>'
        '<path class="kadsh" d="M292 112 H 1160"/><path d="M1150 104 l12 8 -12 8" class="kaln"/>'
        '<path class="kadsh" d="M1160 160 H 292"/><path d="M302 152 l-12 8 12 8" class="kaln"/>'
        '<text x="726" y="104" font-size="15" text-anchor="middle" fill="#6B6C74">Request</text>'
        '<text x="726" y="186" font-size="15" text-anchor="middle" fill="#6B6C74">Response</text>'
        '</svg>')
    paint = ('<div class="kajpg"><i class="kahd2" style="--i:0">' + page + '</i><i style="--i:1"></i>'
             '<i style="--i:2"></i><i style="--i:3"></i><i class="kabtn" style="--i:4"></i></div>')
    layers = (
        _layer(1, f'<span class="kajurl">{typed}</span>')
        + _layer(2, _tv(ask, (22, 26), (29, 8), (35, 12), "kaL", 3.2, 0, "kaw")
                 + _tv(answer, (36, 22), (31, 31), (25, 30), "kaL", 3.2, 1.6))
        + _layer(3, _tv(request, (22, 44.8), (52, 44.8), (80, 44.8), "kaL", 3.2, 0, "kaw"))
        + _layer(4, _tv(response, (80, 64), (54, 64), (28, 64), "kaL", 3.2, 0))
        + _layer(5, paint))
    cs = "".join(f'<div{ds(i + 1)}><header><i>{i + 1}</i><b>{t}</b></header><code>{c}</code><span>{x}</span>'
                 + (f"<em>{ch}</em>" if ch else "") + "</div>" for i, (t, c, x, ch) in enumerate(cards))
    return f'<div class="kaj" data-scene="round-trip"><div class="kajp">{svg}{layers}</div><div class="kajc">{cs}</div></div>'


# ================================================================ 2 · layer build
def layer_build(css_line, rows, calc, center="ปุ่ม", labels=("content", "padding", "border", "margin")):
    """One element built from the inside out, one layer per click (box model, an envelope, wrapped packaging).
    css_line: the code or spec shown above the rows. rows: 4 × (name, text, colour), inside -> outside.
    labels: the 4 small tags on the picture. center: the word in the middle. calc: html for click 5
    (the size worked out, e.g. two ways)."""
    names = ["kact", "kapd", "kabd", "kamg"]
    pic = "".join(f'<div class="{n}"{ds(i + 1)}><small>{lb}</small>{center if n == "kact" else ""}</div>'
                  for i, (n, lb) in enumerate(zip(names, labels)))
    rr = "".join(f'<div class="karow" style="--c:{c}"{ds(i + 1)}><b>{n}</b><span>{t}</span></div>' for i, (n, t, c) in enumerate(rows))
    return (f'<div class="kabm" data-scene="layer-build"><div class="kabv">{pic}</div>'
            f'<div class="kabr"><pre>{css_line}</pre>{rr}<div class="kacalc"{ds(5)}>{calc}</div></div></div>')


# ================================================================ 3 · propagation up a tree
def tree_propagation(steps, nodes=("document", "form", "div.list"), leaves=("A", "B", "C"), catcher="ตัวฟัง 1 ตัว",
                     target="e.target", late=("D ใหม่", "เพิ่มทีหลัง"), no_handler="ไม่มีตัวฟัง", end="จบที่นี่"):
    """Something starts at a leaf and climbs a tree until the one node that handles it (event bubbling,
    escalation up an org chart, a request up a chain of approvers). nodes: 3 labels root -> parent of the
    leaves (the third is where the handler sits). leaves: 3 labels; the middle one is the one tapped.
    steps: 4 × (title, text). Click 1 the middle leaf is hit (target tag) · 2 it climbs, the handler on
    nodes[2] catches it · 3 it keeps climbing to the root (no_handler / end tags) · 4 a leaf added later
    (late = (label, note)) works with the same single handler."""
    def node(x, y, w, label, cls=""):
        return (f'<g class="kanode {cls}"><rect x="{x}" y="{y}" width="{w}" height="46" rx="10"/>'
                f'<text x="{x + w / 2}" y="{y + 29}" text-anchor="middle">{label}</text></g>')
    svg = ('<svg viewBox="0 0 560 450">'
           '<path class="kaln" d="M280 66 V 104 M280 150 V 188 M280 234 V 256 M75 256 H 355 M75 256 V 280 M215 256 V 280 M355 256 V 280"/>'
           + node(170, 20, 220, nodes[0])
           + node(120, 104, 320, nodes[1])
           + node(140, 188, 280, nodes[2])
           + node(10, 280, 130, leaves[0])
           + node(150, 280, 130, leaves[1], "kaon")
           + node(290, 280, 130, leaves[2])
           + f'<g{ds(2)}><g class="kapp" style="--t:.9s;transform-box:fill-box;transform-origin:center">'
           '<rect x="432" y="190" width="118" height="42" rx="21" fill="#111214"/>'
           '<text x="491" y="217" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">' + catcher + '</text></g></g>'
           '</svg>')
    extra = (f'<g{ds(1)}><circle class="karip" cx="215" cy="303" r="22"/>'
             '<rect x="153" y="336" width="124" height="30" rx="15" fill="#E03131"/>'
             '<text x="215" y="357" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">' + target + '</text></g>'
             f'<g{ds(2)}><circle class="kadot" style="--dy:-112px" cx="250" cy="296" r="9"/></g>'
             f'<g{ds(3)}><circle class="kadot" style="--dy:-280px;--t:.4s" cx="262" cy="296" r="9"/>'
             '<text x="58" y="132" font-size="15" fill="#6B6C74" text-anchor="middle">' + no_handler + '</text>'
             '<text x="80" y="48" font-size="15" fill="#6B6C74" text-anchor="middle">' + end + '</text></g>'
             f'<g{ds(4)}><rect x="430" y="280" width="125" height="46" rx="10" fill="#fff" stroke="#111214" stroke-width="2.5" stroke-dasharray="6 5"/>'
             '<text x="492" y="309" text-anchor="middle" font-size="16" font-weight="600" font-family="ui-monospace,Menlo,monospace">' + late[0] + '</text>'
             '<path class="kaln" d="M355 256 H 492 V 280" stroke-dasharray="6 5"/>'
             '<text x="492" y="350" text-anchor="middle" font-size="14" fill="#6B6C74">' + late[1] + '</text>'
             '<circle class="kadot" style="--dy:-118px;--t:.2s" cx="492" cy="296" r="9"/></g>')
    svg = svg.replace("</svg>", extra + "</svg>")
    rr = "".join(f'<div class="{"kadark" if i == 3 else ""}"{ds(i + 1)}><i>{i + 1}</i><div><b>{t}</b><span>{x}</span></div></div>'
                 for i, (t, x) in enumerate(steps))
    return f'<div class="kaeb" data-scene="tree-propagation">{svg}<div class="kaebr">{rr}</div></div>'


# ================================================================ 4 · gate filter
GATE_ITEMS = [("ช่องว่าง", "✕ กรอกให้ครบ"), ("ค่าขัดกัน", "✕ ค่าไม่ถูกต้อง"),
              ("ข้ามด่านแรกมา", "✕ 400 Bad Request"), ("ข้อมูลถูกต้อง", "✓ บันทึกแล้ว")]


def gate_filter(gates, items=GATE_ITEMS, sources=(("tablet-smartphone", "หน้าจอผู้ใช้"), ("terminal", "สคริปต์ / เครื่องมือ")),
                sink=("database", "ที่เก็บข้อมูล"), gate="ด่าน"):
    """Defence in depth: three gates on one lane, several items travel, each wrong one is stopped at a
    different gate and the good one passes to the sink. gates: 3 × (title, tag, code, text) cards under
    the picture. items: 4 × (label, message): item 1 stopped at gate 1, item 2 at gate 2, item 3 comes
    from the second source (skipping gates 1-2) and is stopped at gate 3, item 4 passes. One item per
    click; keep item labels short (≤ ~16 characters). sources: 2 × (lucide icon, label). sink: (icon, label)."""
    gx = [27, 51, 75]
    pic = ['<div class="kavp">',
           f'<div class="kavsrc" style="left:14px;top:12px">{{{{ic:{sources[0][0]}}}}} {sources[0][1]}</div>',
           f'<div class="kavsrc" style="left:54%;bottom:8px">{{{{ic:{sources[1][0]}}}}} {sources[1][1]}</div>',
           f'<div class="kavdb">{{{{ic:{sink[0]}}}}}<br>{sink[1]}</div>']
    pic += [f'<div class="kavg" style="left:{x}%"><b>{gate} {i + 1}</b></div>' for i, x in enumerate(gx)]
    geo = [((9, 26), (20, 26), 28.5), ((10, 46), (39.5, 46), 52.5), (None, (68, 66), 76.5), ((10, 86), (83, 86), 93)]
    lanes = [(n + 1, txt, a, b, msg, mx, "kaok" if n == 3 else "") for n, ((txt, msg), (a, b, mx)) in enumerate(zip(items, geo))]
    for n, txt, a, b, msg, mx, ok in lanes:
        if a is None:
            tv = _tv(txt, (59, 104), (60, 66), (65.5, 66), "kaS", 1.6, .2)
            y = 66
        else:
            tv = _tv(txt, a, b, kind="kaS", d=1.2 + .25 * n, t=.2)
            y = a[1]
        dly = (1.6 if a is None else 1.2 + .25 * n) + .3
        pic.append(_layer(n, tv + f'<span class="kavm kaaf {ok}" style="left:{mx}%;top:{y}%;--t:{dly:.2f}s">{msg}</span>'))
    pic.append("</div>")
    cards = "".join(f'<div><header><b>{t}</b><em>{tag}</em></header><code>{c}</code><span>{x}</span></div>' for t, tag, c, x in gates)
    return f'<div class="kav" data-scene="gate-filter">{"".join(pic)}<div class="kavc">{cards}</div></div>'


# ================================================================ 5 · execution order
EXEC_BOXES = (("Call Stack", "ทำทีละงาน จนกองว่าง"), ("Web APIs", "รับงานที่ต้องรอไปทำแทน: ตัวจับเวลา เครือข่าย"),
              ("Microtask Queue", "คิวด่วน: ผลของ Promise"), ("Task Queue", "คิวปกติ: setTimeout · คลิก"))
EXEC_TOKENS = ("main()", "⏱ timer 0 ms", "🌐 fetch", "then → 3", "timer → 4", "then → 5")


def execution_order(code_html, lines, takeaway, boxes=EXEC_BOXES, tokens=EXEC_TOKENS):
    """Order of execution with waiting work handed off: a code puzzle ("what prints first?") on the left,
    tokens move between a stack, a waiting area and two queues (urgent / normal); the output fills.
    The defaults are the JavaScript event loop; rename boxes/tokens for any scheduler or job queue.
    boxes: 4 × (title, text): stack, waiting area, urgent queue, normal queue.
    tokens: 6 labels: the running main task, two jobs handed off (timer, network), the urgent follow-up,
    the timer's callback, the network's callback. lines: 5 output lines; 1-2 at click 1, then 3, 4, 5."""
    S, WA, WB, MQ, MQB, TQ = (16, 50), (56, 21), (84, 21), (62, 57), (86, 57), (62, 89)
    geo = ("left:0;top:0;width:31%;height:100%", "left:38%;top:0;width:62%;height:31%",
           "left:38%;top:36%;width:62%;height:29%", "left:38%;top:70%;width:62%;height:30%")
    boxes = "".join(f'<div class="kabx{" kasb" if i == 0 else ""}" style="{g}"><b>{b}</b><span>{x}</span></div>'
                    for i, ((b, x), g) in enumerate(zip(boxes, geo))) + '<span class="kalp">{{ic:refresh-cw}}</span>'
    l1 = _layer(1, f'<span class="kast">{tokens[0]}</span>'
                + _tv(tokens[1], S, WA, kind="kaS", d=1.1, t=.3, cls="kaw kac1t")
                + _tv(tokens[2], S, WB, kind="kaS", d=1.1, t=.7, cls="kaw kac1f")
                + _tv(tokens[3], S, MQ, kind="kaS", d=1.1, t=1.1, cls="kac1m"), "kal1")
    l2 = _layer(2, _tv(tokens[3], MQ, S, kind="kaO", d=1.2, t=.2), "kal2")
    l3 = _layer(3, _tv(tokens[4], WA, TQ, S, kind="kaO", d=1.8, t=.2, cls="kak"), "kal3")
    l4 = _layer(4, _tv(tokens[5], WB, MQB, S, kind="kaO", d=1.8, t=.2), "kal4")
    hide = ('<style>.kaed:has(.kal2.in) .kac1m,.kaed:has(.kal3.in) .kac1t,.kaed:has(.kal4.in) .kac1f'
            '{visibility:hidden}</style>')
    steps = [1, 1, 2, 3, 4]
    delays = [.5, 1.6, 1.3, 1.9, 1.9]
    con = "".join(f'<div{ds(s)}><span style="--t:{d}s">{ln}</span></div>' for s, d, ln in zip(steps, delays, lines))
    return (f'<div class="kael" data-scene="execution-order">{hide}<div class="kalft"><pre>{code_html}</pre>'
            f'<div class="kaco"><small>Output</small>{con}</div></div>'
            f'<div class="kaed">{boxes}{l1}{l2}{l3}{l4}</div><div class="kaeq">{takeaway}</div></div>')


# ================================================================ 6 · lanes on one time axis
KIND = {"up": "kau", "dn": "kad"}
TONE = {"hot": "kahot", "gr": "kagr", "mu": "kamu", "": ""}


def lanes_compare(lanes, notes3, axis=("0 วิ", "10 วิ", "20 วิ", "30 วิ"), ends=("Server", "Client")):
    """Two or three ways of doing the same job on one shared time axis (polling / server push / open
    connection, batch vs stream, phone vs chat). Each lane has two tracks, ends[0] above and ends[1] below.
    lanes: 2-3 × (name, sub, events, result_b, result_text, cls); events: (kind, pos%, label, tone) with
    kind 'up' (lower -> upper), 'dn' (upper -> lower), 'pipe' (a connection that stays open); tone
    'hot' / 'gr' / 'mu' / ''. One lane per click; the next click adds the closing cards (notes3: 3 × (bold, text)).
    axis: 4 tick labels, evenly spaced."""
    ax = "".join(f'<span style="left:{p}%">{lab}</span>' for p, lab in zip((0, 33.3, 66.7, 100), axis))
    out = [f'<div class="kart" data-scene="lanes-compare"><div class="kartr kahd"><div></div><div class="kaax">{ax}</div><div></div></div>']
    for n, (name, sub, evs, rb, rt, rc) in enumerate(lanes):
        tk = [f'<div class="kartk"><span class="kasv">{ends[0]}</span><span class="kacl">{ends[1]}</span><i class="kaev"></i><i class="kaphd"></i>']
        i = 0
        for kind, pos, lab, tone in evs:
            if kind == "pipe":
                tk.append('<i class="kapip"></i>')
                continue
            tk.append(f'<i class="kaar {KIND[kind]} {TONE[tone]}" style="left:{pos}%;--i:{i}"></i>')
            if lab:
                tk.append(f'<span class="katg {TONE[tone]}" style="left:{pos}%;--i:{i}">{lab}</span>')
            i += 1
        tk.append("</div>")
        out.append(f'<div class="kartr"{ds(n + 1)}><div class="kalb"><b>{name}</b><span>{sub}</span></div>{"".join(tk)}'
                   f'<div class="kars"><b class="{TONE[rc]}">{rb}</b>{rt}</div></div>')
    out.append(f'<div class="karto"{ds(len(lanes) + 1)}>' + "".join(f"<div><b>{b}</b>{t}</div>" for b, t in notes3) + "</div>")
    return "".join(out) + "</div>"


# ================================================================ detail strip (not a takeaway bar)
CSS += r"""
.kant{margin-top:20px;border-radius:16px;padding:11px 20px;font-size:19px;line-height:1.45;display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:baseline}
.kant>b{font-size:16px;white-space:nowrap;border-radius:999px;padding:3px 12px}
.kant.kamiss{background:#FFF1F1;color:#5C1A16}.kant.kamiss>b{background:#E03131;color:#fff}
.kant.kanum{background:#F1F2F4;color:#3A3B42}.kant.kanum>b{background:#111214;color:#fff}
.kant.kado{background:#EAF6EC;color:#1B4D23}.kant.kado>b{background:#2F9E44;color:#fff}
.eac code.kacb{display:block;font:600 15.5px/1.5 ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:#111214;color:#E8E8EC;border-radius:10px;padding:8px 12px;margin:6px 0 8px;white-space:pre}
.kant code{font:600 .9em ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace;background:rgba(255,255,255,.75);border-radius:6px;padding:1px 6px}
"""


def note(label, text, tone="miss"):
    """A slim detail strip under a slide body. tone: miss = what goes wrong without it, num = the number
    to meet (with its source), do = how the talk's own example does it. Not a takeaway bar."""
    return f'<div class="kant ka{tone}"><b>{label}</b><span>{text}</span></div>'
