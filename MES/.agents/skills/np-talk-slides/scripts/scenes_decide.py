"""scenes_decide.py - choosing, planning and checking: a journey through stations, a scoring matrix, a time
budget, gates that open, and static filled-in artefacts (summary sheet, task board, scored rubric) · prefix kc.

Same contract as scene_examples.py: copy a builder into the talk script, then change the drawing and the words.
Add the CSS once with t.css(CSS). One sample call of each builder is in references/scene-calls.md.

  station_journey(item, stops, cover)        one item passes station by station; each shows its real artefact
  score_matrix(criteria, cands, verdict)     candidates scored 0-2 on each criterion, totals, the pick
  time_budget(parts, qa, total, tip)         a timeline bar fills part by part with minutes and what to say
  gates_open(token, gates)                   barriers lift one per click as their checks tick
  summary_sheet(title, meta, fields, notes)  a filled one-page form with numbered notes beside it
  task_board(cols, code, rules)              To do / Doing / Done with a WIP limit, a code panel, rules
  scored_rubric(rows_, total, verdict)       criteria × level 1-4 with evidence, points and the total

Classes and keyframes use the prefix `kc`.
"""
from scene_examples import ds, MONO

GRN, RED, AMB = "#2F9E44", "#E03131", "#F59F00"

CSS = r"""
@keyframes kcfade{to{opacity:1}}
@keyframes kcpop{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:none}}
@keyframes kcgrow{to{transform:none}}

/* ---------- station_journey ---------- */
.kcj{position:relative}
.kcjt{position:relative;height:64px;margin:4px 0 6px}
.kcjt::before{content:"";position:absolute;left:0;right:0;top:31px;border-top:3px dashed #C9CAD1}
.kcjrec{position:absolute;top:14px;left:0;z-index:2;background:#111214;color:#fff;border-radius:999px;padding:6px 13px;font:700 14px/1.2 MONO;white-space:nowrap;box-shadow:0 0 0 4px color-mix(in srgb,var(--pc) 40%,transparent);transition:left .9s cubic-bezier(.4,0,.2,1)}
.kcj:has(.kcjs[data-s="2"].in) .kcjrec{left:calc(100% / 6 + 2px)}
.kcj:has(.kcjs[data-s="3"].in) .kcjrec{left:calc(200% / 6 + 4px)}
.kcj:has(.kcjs[data-s="4"].in) .kcjrec{left:calc(300% / 6 + 6px)}
.kcj:has(.kcjs[data-s="5"].in) .kcjrec{left:calc(400% / 6 + 8px)}
.kcj:has(.kcjs[data-s="6"].in) .kcjrec{left:calc(500% / 6 + 10px)}
.kcjg{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
.kcjs{display:flex;flex-direction:column;gap:7px}
.kcjs>header{display:grid;grid-template-columns:34px 1fr;gap:4px 8px;align-items:center}
.kcjs>header .ico{width:34px;height:34px;padding:6px;border-radius:10px;background:var(--pc);color:#111;box-sizing:border-box}
.kcjs>header{grid-template-columns:34px minmax(0,1fr)!important}
.kcjs>header small{display:block;font-size:13.5px;font-weight:700;color:color-mix(in srgb,var(--pc) 65%,#000);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:clip}
.kcjs>header b{display:block;font-size:18px;line-height:1.25;white-space:nowrap}
.kcja{background:#111214;color:#E8E8EC;border-radius:14px;padding:10px 11px;font:500 12.5px/1.5 MONO;white-space:pre;overflow:hidden;height:150px;box-sizing:border-box}
.kcja u{text-decoration:none;color:var(--pc);font-weight:700}
.kcja s{text-decoration:none;color:#8E8F97}
.kcja.sc{background:#fff;color:#111214;border:2.5px solid #111214;font-size:13.5px;line-height:1.35;font-weight:500;font-family:inherit;white-space:normal;display:flex;flex-direction:column;gap:6px}
.kcja .kcff{border:1.5px solid #9C9DA4;border-radius:8px;padding:2px 8px;display:flex;justify-content:space-between;white-space:nowrap}
.kcja .kcbt{background:#111214;color:#fff;border-radius:9px;text-align:center;padding:3px;font-weight:700}
.kcja .kcmsg{background:#EAF2FF;border-radius:12px 12px 12px 3px;padding:6px 8px;font-size:13px;line-height:1.35}
.kcja .kcmsg b{display:block;font-size:12px;color:#3B6FD8}
.kcja .kcbar{height:16px;border-radius:5px;background:#E6E7EB;overflow:hidden}
.kcja .kcbar i{display:block;height:100%;width:var(--w,60%);background:var(--pc);transform-origin:left;transform:scaleX(0)}
.s.on .kcjs.in .kcbar i,.s.on .kcjs:not([data-s]) .kcbar i{animation:kcgrow 1s .5s forwards}
.kcjs>p{margin:0;font-size:15px;line-height:1.4;color:#3A3B42}
.kcjs>p b{color:#111214}
.kcjb{margin-top:16px;display:grid;grid-template-columns:auto repeat(3,1fr);gap:12px;align-items:stretch}
.kcjb>b{align-self:center;font-size:18px}
.kcjb>div{background:var(--soft);border-radius:14px;padding:9px 14px;font-size:15.5px;line-height:1.4;color:#3A3B42;box-shadow:inset 5px 0 0 var(--pc)}
.kcjb>div b{display:block;font-size:17px;color:#111214}

/* ---------- score_matrix ---------- */
.kcp{display:grid;grid-template-columns:270px repeat(4,1fr) 104px;gap:8px 10px;align-items:stretch}
.kcph{font-size:15px;color:#3A3B42;line-height:1.35;padding:4px 6px}
.kcph b{display:flex;align-items:center;gap:7px;font-size:18px;color:#111214;margin-bottom:2px}
.kcph b .ico{width:22px;height:22px;color:color-mix(in srgb,var(--pc) 75%,#000)}
.kcph.kct0{text-align:center;align-self:end}
.kcpr{display:contents}
.kcpr>div{background:var(--soft);border-radius:14px;padding:9px 12px;opacity:0;transform:translateY(16px);transition:opacity .5s,transform .6s}
.kcpr.in>div{opacity:1;transform:none}
.kcpr[data-s]{opacity:1!important;transform:none!important}
.kcpr .nm b{display:block;font-size:19px;line-height:1.3}
.kcpr .nm span{display:block;font-size:14.5px;color:#5F6068;line-height:1.35;margin-top:2px}
.kcpr .sc{display:flex;flex-direction:column;gap:4px;font-size:14.5px;line-height:1.35;color:#3A3B42}
.kcpr .sc i{display:flex;gap:5px}
.kcpr .sc i u{width:18px;height:18px;border-radius:50%;border:2.5px solid #9C9DA4;box-sizing:border-box}
.kcpr .sc i u.on{background:var(--pc);border-color:#111214}
.kcpr .sc i u.z{border-color:#E03131;border-style:dashed}
.kcpr.in .sc i{opacity:0;animation:kcpop .4s calc(.35s + var(--k)*.22s) forwards}
.kcpr .tt{display:grid;place-items:center;font-size:34px;font-weight:700;line-height:1}
.kcpr .tt small{display:block;font-size:14px;color:#6B6C74;font-weight:600;text-align:center}
.kcpr.in .tt>div{opacity:0;animation:kcpop .4s 1.4s forwards}
.kcp:has(.kcpv.in) .kcpr.kcwin>div{background:color-mix(in srgb,var(--pc) 14%,#fff);box-shadow:inset 0 0 0 2.5px var(--pc)}
.kcp:has(.kcpv.in) .kcpr.kcng>div{opacity:.55}
.kcpv{grid-column:1 / -1;margin-top:6px;display:grid;grid-template-columns:auto 1fr 1fr 1fr;gap:12px;align-items:stretch}
.kcpv>em{align-self:center;font-style:normal;font-size:15px;font-weight:700;background:#111214;color:#fff!important;border-radius:12px;padding:8px 12px;line-height:1.35}
.kcpv>div{border-radius:14px;padding:9px 14px;font-size:15.5px;line-height:1.4;background:var(--soft)}
.kcpv>div b{display:block;font-size:17px}
.kcpv>div.kcok{box-shadow:inset 5px 0 0 #2F9E44}.kcpv>div.kcmid{box-shadow:inset 5px 0 0 #F59F00}.kcpv>div.kcng{box-shadow:inset 5px 0 0 #E03131}

/* ---------- time_budget ---------- */
.kct{display:flex;flex-direction:column;gap:14px}
.kctb{position:relative;display:flex;height:56px;border-radius:14px;background:#ECECEF}
.kctb>div{position:relative;height:100%;opacity:1!important;transform:none!important;border-right:2px solid #fff}
.kctb>div>i{position:absolute;left:0;top:0;bottom:0;width:100%;background:var(--c);transform:scaleX(0);transform-origin:left;transition:transform .9s cubic-bezier(.4,0,.2,1)}
.kctb>div:first-child>i{border-radius:14px 0 0 14px}.kctb>div:last-child>i{border-radius:0 14px 14px 0}
.kctb>div.in>i{transform:none}
.kctb>div>span{position:absolute;left:10px;top:50%;transform:translateY(-50%);font-size:16px;font-weight:700;color:#111;white-space:nowrap;opacity:0;transition:opacity .4s .6s}
.kctb>div.in>span{opacity:1}
.kctb>div.qa>i{background:repeating-linear-gradient(45deg,#C9CAD1 0 8px,#DEDFE3 8px 16px)}
.kctph{position:absolute;top:-8px;bottom:-8px;width:4px;margin-left:-2px;background:#111214;border-radius:2px;left:0;opacity:0}
.kctph::before{content:"";position:absolute;top:-7px;left:-6px;border:8px solid transparent;border-top:10px solid #111214}
.kct:has(.kctl.in) .kctph{opacity:1}
.s.on .kct:has(.kctl.in) .kctph{animation:kcplay 12s linear infinite}
@keyframes kcplay{from{left:0}to{left:100%}}
.kctk{position:relative;height:20px;font-size:14px;color:#6B6C74;margin-top:-6px}
.kctk span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.kctk span:first-child{transform:none}.kctk span:last-child{transform:translateX(-100%)}
.kctc{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
.kctc>div{background:var(--soft);border-radius:16px;padding:11px 14px;display:flex;flex-direction:column;gap:5px;box-shadow:inset 0 6px 0 var(--c)}
.kctc small{margin-top:4px;font-size:14px;font-weight:700;color:#5F6068}
.kctc b{font-size:20px;line-height:1.25}
.kctc span{font-size:15.5px;line-height:1.4;color:#3A3B42}
.kctc q{font-size:15px;line-height:1.4;color:#111214;background:#fff;border-radius:10px;padding:6px 9px;quotes:"“" "”"}
.kctl{display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center;background:#111214;color:#fff;border-radius:14px;padding:10px 18px;font-size:16px;line-height:1.45}
.kctl b{color:var(--pc);font-size:17px}

/* ---------- gates_open ---------- */
.kcg{position:relative}
.kcgt{position:relative;height:46px;margin-bottom:4px}
.kcgt::before{content:"";position:absolute;left:0;right:0;top:22px;border-top:3px solid #D5D6DB}
.kcgtk{position:absolute;top:4px;left:0;transform:translateX(-10%);background:#111214;color:#fff;border-radius:999px;padding:7px 14px;font:700 15px/1.2 MONO;white-space:nowrap;transition:left 1s 1.7s cubic-bezier(.4,0,.2,1),background .4s 2.4s;z-index:2}
.kcg:has(.kcgg[data-s="1"].in) .kcgtk{left:17%}
.kcg:has(.kcgg[data-s="2"].in) .kcgtk{left:37%}
.kcg:has(.kcgg[data-s="3"].in) .kcgtk{left:57%}
.kcg:has(.kcgg[data-s="4"].in) .kcgtk{left:77%}
.kcg:has(.kcgg[data-s="5"].in) .kcgtk{left:89%;background:#2F9E44}
.kcgw{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
.kcgg{background:var(--soft);border-radius:18px;padding:10px 14px 12px;display:flex;flex-direction:column;gap:6px}
.kcgg svg{width:100%;height:46px;display:block;overflow:visible}
.kcgg .arm{transform-box:fill-box;transform-origin:0% 50%;transition:transform .8s 1.3s cubic-bezier(.4,0,.2,1)}
.kcgg.in .arm{transform:scaleX(.07)}
.kcgg .lt{fill:#E03131;transition:fill .3s 1.3s}.kcgg.in .lt{fill:#2F9E44}
.kcgg header small{display:block;font-size:14px;font-weight:700;color:color-mix(in srgb,var(--pc) 65%,#000)}
.kcgg header b{display:block;font-size:19px;line-height:1.25}
.kcgg header em{display:inline-block;margin-top:3px;font-style:normal;font-size:13px;font-weight:700;background:#111214;color:#fff!important;border-radius:999px;padding:2px 10px}
.kcgg ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}
.kcgg li{display:grid;grid-template-columns:22px 1fr;gap:6px;font-size:15px;line-height:1.38;color:#3A3B42;background:#fff;border-radius:10px;padding:6px 8px}
.kcgg li i{font-style:normal;width:20px;height:20px;border-radius:50%;border:2px solid #9C9DA4;box-sizing:border-box;display:grid;place-items:center;font-size:12px;font-weight:700;color:#fff;margin-top:1px}
.kcgg.in li i{animation:kcchk .3s forwards;animation-delay:calc(.3s + var(--k)*.3s)}
@keyframes kcchk{to{background:#2F9E44;border-color:#2F9E44}}

/* ---------- summary_sheet ---------- */
.kcs{display:grid;grid-template-columns:1.35fr 1fr;gap:30px;align-items:start}
.kcsd{background:#fff;border:2.5px solid #111214;border-radius:18px;padding:16px 22px;display:flex;flex-direction:column;gap:2px;box-shadow:10px 10px 0 #ECECEF}
.kcsd>h3{margin:0 0 6px;font-size:22px;display:flex;justify-content:space-between;align-items:baseline;gap:12px}
.kcsd>h3 small{font-size:14px;color:#6B6C74;font-weight:600}
.kcsf{display:grid;grid-template-columns:30px 118px 1fr;gap:10px;align-items:start;padding:8px 0;border-top:1.5px dashed #D5D6DB;font-size:16.5px;line-height:1.45}
.kcsf>i{font-style:normal;width:26px;height:26px;border-radius:50%;background:var(--pc);color:#111;font-size:14px;font-weight:700;display:grid;place-items:center;opacity:.25;transition:opacity .4s}
.kcsf>b{font-size:15px;color:#5F6068}
.kcsf u{white-space:nowrap;text-decoration:none;font-weight:700;background:color-mix(in srgb,var(--pc) 22%,#fff);border-radius:5px;padding:0 4px}
.kcsf s{text-decoration:none;color:#B42318}
.kcs:has(.kcsn>div[data-s="1"].in) .kcsf.n1>i,.kcs:has(.kcsn>div[data-s="2"].in) .kcsf.n2>i,.kcs:has(.kcsn>div[data-s="3"].in) .kcsf.n3>i,
.kcs:has(.kcsn>div[data-s="4"].in) .kcsf.n4>i,.kcs:has(.kcsn>div[data-s="5"].in) .kcsf.n5>i,.kcs:has(.kcsn>div[data-s="6"].in) .kcsf.n6>i{opacity:1}
.kcsn{display:flex;flex-direction:column;gap:10px}
.kcsn>div{display:grid;grid-template-columns:30px 1fr;gap:12px;align-items:start;background:var(--soft);border-radius:14px;padding:10px 14px}
.kcsn>div>i{font-style:normal;width:28px;height:28px;border-radius:50%;background:var(--pc);color:#111;font-size:15px;font-weight:700;display:grid;place-items:center}
.kcsn b{display:block;font-size:19px;line-height:1.3}
.kcsn span{display:block;font-size:15.5px;color:#3A3B42;line-height:1.4}

/* ---------- task_board ---------- */
.kcb{display:grid;grid-template-columns:1.25fr 1fr;gap:26px;align-items:start}
.kcbk{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.kcbk>div{background:var(--soft);border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:330px}
.kcbk>div>h4{margin:0;font-size:16px;display:flex;justify-content:space-between;color:#3A3B42}
.kcbk>div>h4 small{font-size:13px;font-weight:700;background:#111214;color:#fff;border-radius:999px;padding:1px 8px}
.kcbc{background:#fff;border-radius:11px;padding:7px 9px;font-size:14.5px;line-height:1.35;box-shadow:0 1px 0 #D5D6DB,inset 4px 0 0 var(--c,#9C9DA4)}
.kcbc b{display:block;font-size:15px}
.kcbc span{display:flex;justify-content:space-between;gap:6px;margin-top:3px;font-size:12.5px;color:#6B6C74}
.kcbc span em{font-style:normal;font-weight:700;color:#111!important}
.kcbc.mv{box-shadow:0 0 0 2.5px var(--pc),inset 4px 0 0 var(--c,#9C9DA4)}
.kcbg{display:flex;flex-direction:column;gap:10px}
.kcbg pre{margin:0;background:#111214;color:#E8E8EC;border-radius:16px;padding:12px 16px;font:500 15px/1.55 MONO;white-space:pre;overflow:hidden}
.kcbg pre u{text-decoration:none;color:var(--pc);font-weight:700}
.kcbg pre s{text-decoration:none;color:#8E8F97}
.kcbr{display:flex;flex-direction:column;gap:6px}
.kcbr>div{display:grid;grid-template-columns:26px 1fr;gap:10px;background:var(--soft);border-radius:12px;padding:7px 12px;font-size:15.5px;line-height:1.4;color:#3A3B42}
.kcbr>div .ico{width:22px;height:22px;color:color-mix(in srgb,var(--pc) 75%,#000);margin-top:1px}
.kcbr b{color:#111214}

/* ---------- scored_rubric ---------- */
.kcr{display:flex;flex-direction:column;gap:7px}
.kcrr,.kcrh{display:grid;grid-template-columns:230px 150px 1fr 120px;gap:16px;align-items:center}
.kcrh{font-size:15px;font-weight:700;color:#6B6C74;padding:0 16px}
.kcrr{background:var(--soft);border-radius:14px;padding:9px 16px;box-shadow:inset 5px 0 0 var(--pc)}
.kcrr>b{font-size:19px;line-height:1.3}.kcrr>b small{display:block;font-size:14px;color:#6B6C74}
.kcrr .lv{display:flex;gap:6px}
.kcrr .lv u{width:26px;height:26px;border-radius:8px;border:2.5px solid #C9CAD1;box-sizing:border-box;display:grid;place-items:center;font-size:13px;font-weight:700;color:#9C9DA4;text-decoration:none}
.kcrr .lv u.on{background:var(--pc);border-color:#111214;color:#111}
.kcrr.in .lv u.on{animation:kcpop .4s .3s both}
.kcrr>span{font-size:16px;line-height:1.4;color:#3A3B42}
.kcrr>span b{color:#111214}
.kcrr>em{font-style:normal;text-align:right;font-size:26px;font-weight:700}
.kcrr>em small{font-size:15px;color:#6B6C74;font-weight:600}
.kcrr.lo{box-shadow:inset 5px 0 0 #F59F00}
.kcrt{display:grid;grid-template-columns:1fr auto;gap:20px;align-items:center;background:#111214;color:#fff;border-radius:16px;padding:12px 22px;margin-top:4px}
.kcrt span{font-size:16px;line-height:1.45;color:#C9CAD1}.kcrt span b{color:#fff}
.kcrt>b{font-size:34px;line-height:1}.kcrt>b u{text-decoration:none;color:var(--pc)}
"""
CSS = CSS.replace("MONO", MONO)


def _mono(src):
    """[[x]] highlights, ## greyed comment lines."""
    import html, re
    c = html.escape(src.strip("\n"), quote=False)
    c = re.sub(r"(?m)^(\s*(?://|--|#) .*)$", r"<s>\1</s>", c)
    return c.replace("[[", "<u>").replace("]]", "</u>")


def station_journey(item, stops, cover, cover_title="ตลอดเส้นทาง"):
    """One item travels station by station and each station shows the real thing it becomes there
    (an order: form -> request -> row -> notification -> report; a parcel; a patient's visit).
    item: the label on the moving token. stops: 4-6 × (lucide icon, tag, title, artefact, is_screen, caption);
    artefact is html when is_screen, else code text ([[x]] highlights, lines starting "// ", "-- " or "# "
    are greyed). Pieces for a screen artefact: <div class="kcff"><span>label</span><b>value</b></div> (a field),
    <div class="kcbt">…</div> (a button), <div class="kcmsg"><b>sender · time</b>text</div> (a chat bubble),
    <div class="kcbar" style="--w:42%"><i></i></div> (a bar that grows).
    cover: 2-3 × (title, text) on the last click: what runs along the whole path."""
    n = len(stops)
    out = [f'<div class="kcj" data-scene="station-journey"><div class="kcjt"><span class="kcjrec">{item}</span></div><div class="kcjg">']
    for k, (ic, tag, title, art, scr, cap) in enumerate(stops):
        cls = "kcja sc" if scr else "kcja"
        body = art if scr else _mono(art)
        out.append(f'<div class="kcjs"{ds(k + 1)}><header>{{{{ic:{ic}}}}}<div><small>{tag}</small><b>{title}</b></div></header>'
                   f'<div class="{cls}">{body}</div><p>{cap}</p></div>')
    out.append(f'</div><div class="kcjb"{ds(n + 1)}><b>{cover_title}</b>')
    out += [f'<div><b>{t}</b>{x}</div>' for t, x in cover]
    return "".join(out) + "</div></div>"


def score_matrix(criteria, cands, verdict, total_label="รวม"):
    """Choosing among candidates by criteria (which problem to solve first, which vendor, which option).
    criteria: 4 × (lucide icon, name, question). cands: 2-4 × (name, desc, [(score 0-2, why) × 4],
    cls 'kcwin' / 'kcmid' / 'kcng'). One candidate row per click; totals out of 2 × criteria.
    verdict: (rule, [(cls, title, text) per candidate]) on the last click."""
    top = 2 * len(criteria)
    out = ['<div class="kcp" data-scene="score-matrix"><div class="kcph kct0"></div>']
    for ic, nm, q in criteria:
        out.append(f'<div class="kcph"><b>{{{{ic:{ic}}}}}{nm}</b>{q}</div>')
    out.append(f'<div class="kcph kct0"><b style="justify-content:center">{total_label}</b>เต็ม {top}</div>')
    for r, (nm, desc, scores, cls) in enumerate(cands):
        out.append(f'<div class="kcpr {cls}"{ds(r + 1)}><div class="nm"><b>{nm}</b><span>{desc}</span></div>')
        tot = 0
        for k, (sc, why) in enumerate(scores):
            tot += sc
            dots = "".join(f'<u class="{"on" if j < sc else ("z" if sc == 0 else "")}"></u>' for j in range(2))
            out.append(f'<div class="sc"><i style="--k:{k}">{dots}</i>{why}</div>')
        out.append(f'<div class="tt"><div>{tot}<small>/ {top}</small></div></div></div>')
    rule, items = verdict
    out.append(f'<div class="kcpv"{ds(len(cands) + 1)}><em>{rule}</em>')
    out += [f'<div class="{c}"><b>{t}</b>{x}</div>' for c, t, x in items]
    return "".join(out) + "</div></div>"


def time_budget(parts, qa, total, tip, unit="นาที", qa_label="ถาม–ตอบ"):
    """A fixed amount of time split into parts (a pitch, a meeting, a lesson, a shift's routine).
    parts: 3-6 × (minutes, colour, name, what, sample_line); one part per click, its card under the bar.
    qa: minutes of questions after the talk (0 for none). total: the talk's own minutes (labelled on the
    axis). tip: (label, text) strip on the last click."""
    allm = sum(p[0] for p in parts) + qa
    out = ['<div class="kct" data-scene="time-budget"><div class="kctb">']
    for k, (m, c, nm, _, _) in enumerate(parts):
        out.append(f'<div style="width:{100 * m / allm:.3f}%;--c:{c}"{ds(k + 1)}><i></i><span>{m:g} {unit}</span></div>')
    out.append(f'<div class="qa" style="width:{100 * qa / allm:.3f}%"{ds(len(parts) + 1)}><i></i><span>{qa_label} · {qa:g} {unit}</span></div>'
               '<b class="kctph"></b></div><div class="kctk">')
    out += [f'<span style="left:{100 * t / allm:.3f}%">{t} {unit}</span>' if t in (0, total, allm) else f'<span style="left:{100 * t / allm:.3f}%">{t}</span>'
            for t in range(0, int(allm) + 1, 2)]
    out.append('</div><div class="kctc">')
    for k, (m, c, nm, what, line) in enumerate(parts):
        out.append(f'<div style="--c:{c}"{ds(k + 1)}><small>{k + 1} · {m:g} {unit}</small><b>{nm}</b><span>{what}</span><q>{line}</q></div>')
    out.append(f'</div><div class="kctl"{ds(len(parts) + 1)}><b>{tip[0]}</b><span>{tip[1]}</span></div>')
    return "".join(out) + "</div>"


_BARRIER = ('<svg viewBox="0 0 200 46"><rect x="4" y="4" width="14" height="42" rx="3" fill="#111214"/><circle class="lt" cx="11" cy="10" r="4"/>'
            '<g class="arm"><rect x="11" y="12" width="150" height="10" rx="5" fill="#fff" stroke="#111214" stroke-width="2.5"/>'
            '<rect x="40" y="12" width="20" height="10" fill="#E03131"/><rect x="80" y="12" width="20" height="10" fill="#E03131"/>'
            '<rect x="120" y="12" width="20" height="10" fill="#E03131"/></g>'
            '<rect x="176" y="26" width="10" height="20" rx="3" fill="#C9CAD1"/></svg>')


def gates_open(token, gates):
    """Gates that must be passed in order (prototype -> production, stage-gate approval, a permit process).
    token: the label that moves on. gates: 3-5 × (step label, name, owner, [checks × 2-3]). Each click: the
    gate's checks tick, its barrier lifts, the token moves on."""
    out = [f'<div class="kcg" data-scene="gates-open"><div class="kcgt"><span class="kcgtk">{token}</span></div><div class="kcgw">']
    for k, (sm, nm, own, checks) in enumerate(gates):
        li = "".join(f'<li><i style="--k:{j}">✓</i><span>{c}</span></li>' for j, c in enumerate(checks))
        out.append(f'<div class="kcgg"{ds(k + 1)}>{_BARRIER}<header><small>{sm}</small><b>{nm}</b><em>{own}</em></header><ul>{li}</ul></div>')
    return "".join(out) + "</div></div>"


def summary_sheet(title, meta, fields, notes):
    """A filled one-page form to copy (a problem summary, a brief, a request form). title, meta: header.
    fields: (label, html); field k carries badge k+1. notes: (title, text) beside it, one per click,
    each explaining the field with the same number."""
    out = [f'<div class="kcs" data-scene="summary-sheet"><div class="kcsd"><h3>{title}<small>{meta}</small></h3>']
    for k, (lb, tx) in enumerate(fields):
        out.append(f'<div class="kcsf n{k + 1}"><i>{k + 1}</i><b>{lb}</b><div>{tx}</div></div>')
    out.append('</div><div class="kcsn">')
    out += [f'<div{ds(k + 1)}><i>{k + 1}</i><div><b>{t}</b><span>{x}</span></div></div>' for k, (t, x) in enumerate(notes)]
    return "".join(out) + "</div></div>"


def task_board(cols, code, rules):
    """A work board to copy: columns with a WIP limit, a code/command panel and the team's rules.
    cols: 3 × (name, wip_or_"", [(title, who, estimate, colour, moving)]) (moving=True marks the card being
    pulled). code: text for the panel ([[x]] highlights, "# " lines greyed). rules: 2-4 × (lucide icon, html).
    Clicks: 1 board, 2 code panel, 3 rules."""
    out = ['<div class="kcb" data-scene="task-board"><div class="kcbk"' + ds(1) + '>']
    for nm, wip, cards in cols:
        w = f"<small>{wip}</small>" if wip else ""
        out.append(f'<div><h4>{nm}{w}</h4>')
        out += [f'<div class="kcbc{" mv" if mv else ""}" style="--c:{c}"><b>{t}</b><span>{who}<em>{est}</em></span></div>'
                for t, who, est, c, mv in cards]
        out.append('</div>')
    out.append(f'</div><div class="kcbg"><pre{ds(2)}>{_mono(code)}</pre><div class="kcbr"{ds(3)}>')
    out += [f'<div>{{{{ic:{ic}}}}}<span>{tx}</span></div>' for ic, tx in rules]
    return "".join(out) + "</div></div></div>"


def scored_rubric(rows_, total, verdict, heads=("ด้าน · น้ำหนัก", "ระดับที่ได้", "หลักฐานที่เห็น", "คะแนน"), weight_label="น้ำหนัก"):
    """A rubric applied to one sample: criteria × level 1-4 with the evidence seen, points = weight × level / 4.
    rows_: (name, weight, level 1-4, evidence_html), one row per click; weights should sum to 100.
    total: the points, shown out of the sum of weights (None = computed from the rows). verdict: html in the closing bar."""
    full = sum(r[1] for r in rows_)
    if total is None:
        total = sum(w * lv / 4 for _, w, lv, _ in rows_)
    out = [f'<div class="kcr" data-scene="scored-rubric"><div class="kcrh"><span>{heads[0]}</span><span>{heads[1]}</span><span>{heads[2]}</span><span style="text-align:right">{heads[3]}</span></div>']
    for k, (nm, w, lv, ev) in enumerate(rows_):
        dots = "".join(f'<u class="{"on" if j + 1 == lv else ""}">{j + 1}</u>' for j in range(4))
        pts = w * lv / 4
        out.append(f'<div class="kcrr{" lo" if lv <= 2 else ""}"{ds(k + 1)}><b>{nm}<small>{weight_label} {w}</small></b><div class="lv">{dots}</div>'
                   f'<span>{ev}</span><em>{pts:g}<small> / {w}</small></em></div>')
    out.append(f'<div class="kcrt"{ds(len(rows_) + 1)}><span>{verdict}</span><b><u>{total:g}</u> / {full:g}</b></div>')
    return "".join(out) + "</div>"
