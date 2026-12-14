"""scenes_structure.py - tables, links, splits, lanes, sequences, routing, ranges · prefix kb.

Same contract as scene_examples.py: copy a builder into the talk script, then change the drawing and the words.
Add the CSS once with t.css(CSS). One sample call of each builder is in references/scene-calls.md.

  linked_tables(parent, child, bad, defs)   rows point at a parent row by key; a row with a missing key is refused
  entity_diagram(tables, links)             static data model with crow's-foot relations
  table_split(flat, tables, outcome, nf)    one repetitive sheet splits into linked tables
  all_or_nothing(steps, ok, fail, acid)     the same steps commit in one lane and roll back in the other
  sequence_flow(groups, side_html)          a two-party message exchange, one group per click
  pull_vs_push(compare)                     asking on a timer vs being told at once, on one time window
  retry_lanes(lanes, rules)                 the same failure handled two ways, step by step
  hub_routing(topic, payload, subs, chips)  a hub passes one message only to matching receivers
  number_line(table_rows, lo, hi, reps)     a valid range, its boundary values, the bug and the test table

The CSS also styles a static report card used straight in slide HTML: .kbg (grid) > .kbgc (card with
header, dl of fields) + .kbgl (a status list).
Every class and keyframe uses the prefix `kb`. Reveal with ds(n) on wrappers; one-shots play on
`.s.on .X.in ...`, loops on `.s.on ...`.
"""
from scene_examples import ds, MONO

RED, GRN, AMB, VIO = "#E03131", "#2F9E44", "#F59F00", "#7C6BFF"

CSS = r"""
@keyframes kbfade{to{opacity:1}}
@keyframes kbout{to{opacity:0}}
@keyframes kbpop{0%{opacity:0;transform:scale(.6)}70%{opacity:1;transform:scale(1.08)}100%{opacity:1;transform:none}}
@keyframes kbdraw{to{stroke-dashoffset:0}}
@keyframes kbshake{0%,100%{transform:none}20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}
@keyframes kbup{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.kbsv{width:100%;height:auto;display:block;overflow:visible}
.kbj .kbsv{max-height:630px}
.kbsv .kbm,.kbmo{font-family:MONO}
.kbsv .kbo{fill:none;stroke:#111214;stroke-width:2.5;stroke-linejoin:round}

/* ---------- linked_tables: rows link, a bad row is refused ---------- */
.kbfk text{font-size:17px}
.kbfk .kbdl{stroke-dasharray:460;stroke-dashoffset:460}
.s.on .kbfk .kblk.in .kbdl{animation:kbdraw .9s calc(.15s + var(--i)*.3s) ease-out forwards}
.kbfk .kbbr{transform-box:fill-box}
.s.on .kbfk .kbbd.in .kbbr{animation:kbshake .5s .5s}
.kbfk .kber{opacity:0}
.s.on .kbfk .kbbd.in .kber{animation:kbfade .4s 1s forwards}
.kbdef{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:10px}
.kbdef>div{background:var(--soft);border-radius:14px;padding:9px 14px;font-size:16px;line-height:1.4;color:#3A3B42}
.kbdef b{display:block;font-size:18px;color:var(--ink)}

/* ---------- entity_diagram ---------- */
.kber2 text{font-size:16px}
.kber2 .kbh{font-size:17px;font-weight:700}

/* ---------- table_split ---------- */
.kbn{display:grid;grid-template-columns:1.05fr 46px 1.25fr;gap:14px;align-items:start}
.kbn small.kbcap{display:block;font-size:15px;font-weight:700;color:#6B6C74;margin-bottom:6px}
.kbnt{width:100%;border-collapse:separate;border-spacing:0;font-size:16px;background:#fff;border:2.5px solid #111214;border-radius:12px;overflow:hidden}
.kbnt th{background:#111214;color:#fff;font-weight:700;padding:6px 9px;text-align:left;font-size:15px}
.kbnt td{padding:6px 9px;border-top:1.5px solid #E3E5EA;white-space:nowrap}
.kbnt td.kbk{font-family:MONO;font-size:15px}
.kbnt th.kbnpk::after{content:" PK";font-size:12px;color:var(--pc)}
.kbnt th.kbnfk::after{content:" FK";font-size:12px;color:#8FD0FF}
.kbnk.in~.kbnt .kbrep{background:#FFF1D6;transition:background .4s}
.kbnk.in~.kbnt .kbty{box-shadow:inset 0 0 0 2.5px #E03131;background:#FFE3E3;transition:all .4s}
.kbna{align-self:center;font-size:40px;font-weight:700;color:#9C9DA4;text-align:center}
.kbng{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.kbng .kbnt{font-size:15px}.kbng .kbnt td,.kbng .kbnt th{padding:5px 8px}
.kbng .kbw{grid-column:1 / -1}
.kbsw{position:relative;display:inline-block;min-width:118px}
.kbsw i{font-style:normal}.kbsw i+i{position:absolute;left:0;top:0;opacity:0;color:#1B7A33;font-weight:700}
.kbnk3.in~.kbng .kbsw i:first-child{animation:kbout .3s .5s forwards}
.kbnk3.in~.kbng .kbsw i+i{animation:kbfade .3s .8s forwards}
.kbnk3.in~.kbng .kbswc{animation:kbpop .5s .8s both}
.kbnx{margin-top:8px;border-radius:12px;padding:8px 12px;font-size:16px;line-height:1.4}
.kbnx.kb_r{background:#FFE9E9;color:#9B1C1C}.kbnx.kb_g{background:#E7F6EA;color:#1B5E20}
.kbnx code{font:600 14px MONO;background:#fff;border-radius:6px;padding:1px 5px}
.kbn3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:12px}
.kbn3>div{background:var(--soft);border-radius:14px;padding:8px 14px;font-size:16px;line-height:1.4;color:#3A3B42}
.kbn3 b{color:var(--ink);font-size:17px}

/* ---------- all_or_nothing ---------- */
.kbx{display:flex;flex-direction:column;gap:12px}
.kbxl{display:grid;grid-template-columns:150px repeat(5,1fr) 250px;gap:10px;align-items:stretch}
.kbxh{display:flex;flex-direction:column;justify-content:center}
.kbxh b{font-size:20px}.kbxh span{font-size:15px;color:#6B6C74;line-height:1.35}
.kbxp{position:relative;background:#fff;border:2.5px solid #C9CAD1;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:2px}
.kbxp code{font:700 14px MONO;color:#111214}
.kbxp span{font-size:14px;color:#5F6068;line-height:1.3}
.kbxp>i{position:absolute;right:-8px;top:-10px;width:26px;height:26px;border-radius:50%;font-style:normal;font-weight:700;font-size:15px;display:grid;place-items:center;color:#fff;opacity:0}
.kbxp.kb_ok>i{background:#2F9E44}.kbxp.kb_no>i{background:#E03131}.kbxp.kb_un>i{background:#F59F00}
.kbxp.kb_skip{border-style:dashed;opacity:.5}
.kbxp.kb_end{justify-content:center;text-align:center}
.kbxp.kb_end code{font-size:16px}
.kbxs{border-radius:12px;padding:8px 12px;font-size:15px;line-height:1.4;opacity:0}
.kbxs b{display:block;font-size:16px}
.kbxs.kb_g{background:#E7F6EA;color:#1B5E20}.kbxs.kb_a{background:#FFF4E5;color:#7A4B00}
.s.on .kbxl.in .kbxp.kb_ok{animation:kbxok .4s calc(.2s + var(--i)*.45s) forwards}
.s.on .kbxl.in .kbxp.kb_no{animation:kbxno .4s calc(.2s + var(--i)*.45s) forwards}
.s.on .kbxl.in .kbxp>i{animation:kbpop .4s calc(.3s + var(--i)*.45s) forwards}
.s.on .kbxl.in .kbxp.kb_un{animation:kbxun .4s calc(.2s + var(--i)*.45s) forwards}
.s.on .kbxl.in .kbxs{animation:kbfade .4s calc(.3s + var(--i)*.45s) forwards}
@keyframes kbxok{to{border-color:#2F9E44;background:#F1FAF3}}
@keyframes kbxno{to{border-color:#E03131;background:#FFF0F0}}
@keyframes kbxun{to{border-color:#F59F00;background:#FFF8EC}}
.kbxa{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:4px}
.kbxa>div{background:var(--soft);border-radius:14px;padding:9px 14px;font-size:16px;line-height:1.4;color:#3A3B42}
.kbxa b{display:block;font-size:18px;color:var(--ink)}
.kbxa b u{text-decoration:none;color:color-mix(in srgb,var(--pc) 75%,#000)}

/* ---------- sequence_flow ---------- */
.kbj{display:grid;grid-template-columns:1fr 1fr;gap:26px;align-items:start}
.kbj text{font-size:15px}
.kbj .kbal{stroke-dasharray:560;stroke-dashoffset:560}
.s.on .kbj .kbjs.in .kbal{animation:kbdraw .6s calc(.1s + var(--i)*.7s) ease-out forwards}
.kbj .kbtx{opacity:0}
.s.on .kbj .kbjs.in .kbtx{animation:kbfade .3s calc(.4s + var(--i)*.7s) forwards}
.kbjw{display:flex;flex-direction:column;gap:9px}
.kbjt{font:600 15px/1.5 MONO;background:#111214;color:#fff;border-radius:14px;padding:10px 14px;word-break:break-all}
.kbjt .kb_h{color:#FF8787}.kbjt .kb_p{color:#B197FC}.kbjt .kb_g{color:#63E6BE}
.kbjp{background:var(--soft);border-radius:14px;padding:8px 14px;border-left:6px solid var(--c)}
.kbjp b{display:block;font-size:17px}
.kbjp code{display:block;font:600 15px/1.45 MONO;color:#111214;white-space:pre}
.kbjp span{display:block;font-size:15px;color:#3A3B42;line-height:1.4}
.kbjn{background:#FFF4E5;border-radius:14px;padding:8px 14px;font-size:15.5px;line-height:1.45;color:#7A4B00}

/* ---------- pull_vs_push ---------- */
.kbp{display:flex;flex-direction:column;gap:10px}
.kbpl{display:grid;grid-template-columns:170px 1fr;gap:16px;align-items:center}
.kbph b{display:block;font-size:21px}.kbph span{display:block;font-size:15px;color:#6B6C74;line-height:1.35}
.kbpt{position:relative;height:92px;background:var(--soft);border-radius:14px;margin:0 6px}
.kbpt .kbpa{position:absolute;left:56px;right:56px;top:0;bottom:0}
.kbpt .kbpx{position:absolute;left:0;right:0;top:62px;height:3px;background:#C9CAD1}
.kbpq{position:absolute;top:10px;min-width:96px;translate:-50% 0;white-space:nowrap;text-align:center;background:#fff;border:2px solid #A5A6AD;border-radius:10px;padding:3px 10px;font-size:14px;line-height:1.25;color:#5F6068}
.kbpq b{display:block;font:700 13px MONO;color:#111214}
.kbpq.kb_g{border-color:#2F9E44;background:#E7F6EA;color:#1B5E20}
.kbpq.kb_w{border-color:var(--pc);background:color-mix(in srgb,var(--pc) 14%,#fff);color:#111214}
.kbpe{position:absolute;top:52px;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:#E03131;box-shadow:0 0 0 4px #FFD8D8}
.kbpe+em{position:absolute;top:68px;font-style:normal;font-size:13px;font-weight:700;color:#B42318;white-space:nowrap;transform:translateX(-50%)}
.kbpe+em.kb_up{transform:translateX(calc(-100% - 16px))}
.kbpk{position:absolute;top:58px;height:10px;border:2.5px solid #E03131;border-top:0;border-radius:0 0 6px 6px}
.kbpk em{position:absolute;left:50%;top:10px;transform:translateX(-50%);font-style:normal;font-size:14px;font-weight:700;color:#B42318;white-space:nowrap}
.kbph2{position:absolute;top:4px;bottom:4px;width:3px;margin-left:-1px;background:#111214;opacity:.55;left:0}
.s.on .kbph2{animation:kbplay 8s linear infinite}
@keyframes kbplay{from{left:0}to{left:100%}}
.s.on .kbpq{animation:kbping 8s var(--d) infinite}
@keyframes kbping{0%{transform:translateY(-5px) scale(1.12)}6%,100%{transform:none}}
.s.on .kbpe{animation:kbev 8s 2.667s infinite}
@keyframes kbev{0%{transform:scale(1.5)}8%,100%{transform:none}}
.kbpax{display:grid;grid-template-columns:170px 1fr;gap:16px}
.kbpax>div{position:relative;height:18px;margin:0 62px;font-size:13px;color:#6B6C74}
.kbpax span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.kbpc{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:4px}
.kbpc>div{background:var(--soft);border-radius:16px;padding:10px 16px}
.kbpc b{display:block;font-size:19px}
.kbpc ul{margin:4px 0 0;padding-left:20px;font-size:16px;line-height:1.45;color:#3A3B42}
.kbpc code{font:600 14px MONO;background:#E9E9EC;border-radius:6px;padding:1px 5px}

/* ---------- retry_lanes ---------- */
.kbr{display:flex;flex-direction:column;gap:12px}
.kbrl{background:var(--soft);border-radius:18px;padding:10px 14px 12px}
.kbrl>header{display:flex;align-items:baseline;gap:12px;margin-bottom:8px}
.kbrl>header b{font-size:20px}.kbrl>header span{font-size:15px;color:#6B6C74}
.kbrl>header code{font:700 14px MONO;background:#111214;color:#fff;border-radius:8px;padding:2px 8px}
.kbrr{display:grid;grid-template-columns:repeat(6,1fr) 1.35fr;gap:9px;align-items:stretch}
.kbrs{position:relative;background:#fff;border:2px solid #C9CAD1;border-radius:12px;padding:6px 10px;opacity:0}
.kbrs small{display:block;font-size:13px;color:#6B6C74;font-weight:700}
.kbrs b{display:block;font-size:15.5px;line-height:1.3}
.kbrs b code{font:700 13px MONO}
.kbrs.kb_c{border-color:#111214}.kbrs.kb_v{border-color:#3B9EFF;background:#EEF6FF}
.kbrs.kb_x{border-color:#E03131;background:#FFF0F0;color:#9B1C1C}
.kbrs.kb_w{border-style:dashed;text-align:center;display:flex;flex-direction:column;justify-content:center}
.kbrs.kb_ok{border-color:#2F9E44;background:#E7F6EA;color:#1B5E20}
.kbrs.kb_bad{border-color:#E03131;background:#FFE3E3;color:#9B1C1C}
.s.on .kbrl.in .kbrs{animation:kbup .35s calc(.15s + var(--i)*.4s) forwards}
.kbrc{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.kbrc>div{background:#fff;border:2px solid #E3E5EA;border-radius:14px;padding:8px 14px;font-size:15.5px;line-height:1.4;color:#3A3B42}
.kbrc b{display:block;font-size:18px;color:var(--ink)}

/* ---------- hub_routing ---------- */
.kbq text{font-size:16px}
.kbq .kbdot{opacity:0}
.s.on .kbq .kbfl.in .kbd0{animation:kbq0 4s linear infinite}
.s.on .kbq .kbfl.in .kbd1{animation:kbq1 4s linear infinite}
.s.on .kbq .kbfl.in .kbd2{animation:kbq2 4s linear infinite}
@keyframes kbq0{0%{opacity:1;transform:none}28%{opacity:1;transform:translate(270px,0)}30%,100%{opacity:0;transform:translate(270px,0)}}
@keyframes kbq1{0%,30%{opacity:0;transform:none}32%{opacity:1}60%{opacity:1;transform:translate(236px,-108px)}62%,100%{opacity:0;transform:translate(236px,-108px)}}
@keyframes kbq2{0%,30%{opacity:0;transform:none}32%{opacity:1}60%{opacity:1;transform:translate(236px,0)}62%,100%{opacity:0;transform:translate(236px,0)}}
.kbq .kbok{opacity:0}
.s.on .kbq .kbfl.in~.kbsub .kbok{animation:kbqk 4s infinite}
@keyframes kbqk{0%,58%{opacity:0}62%,92%{opacity:1}100%{opacity:0}}
.kbq .kbno{opacity:0}
.s.on .kbq .kbfl.in~.kbsub .kbno{animation:kbfade .4s .6s forwards}
.kbq .kbbk{transform-box:fill-box;transform-origin:center}
.s.on .kbq .kbfl.in~.kbbro .kbbk{animation:kbbl 4s infinite}
@keyframes kbbl{0%,27%{fill:#2B2D33}30%,36%{fill:var(--pc)}40%,100%{fill:#2B2D33}}
.kbqc{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:8px}
.kbqc>div{background:var(--soft);border-radius:14px;padding:8px 14px;font-size:15.5px;line-height:1.4;color:#3A3B42}
.kbqc b{display:block;font-size:18px;color:var(--ink)}
.kbqc code{font:600 13.5px MONO;background:#E9E9EC;border-radius:6px;padding:1px 5px}

/* ---------- number_line ---------- */
.kbb text{font-size:16px}
.kbb .kbbig{font-size:19px;font-weight:700}
.kbb .kbmk{opacity:0}
.s.on .kbb .kbbv.in .kbmk{animation:kbup .35s calc(.1s + var(--i)*.3s) forwards}
.kbb .kbbug{opacity:0}
.s.on .kbb .kbbg.in .kbbug{animation:kbfade .4s .3s forwards}
.s.on .kbb .kbbg.in .kbring{animation:kbring 1.6s .3s ease-out infinite}
.kbb .kbring{transform-box:fill-box;transform-origin:center;opacity:0}
@keyframes kbring{0%{opacity:.9;transform:scale(.6)}100%{opacity:0;transform:scale(1.8)}}
.kbbt{width:100%;border-collapse:separate;border-spacing:0 5px;font-size:16.5px;margin-top:2px}
.kbbt th{text-align:left;font-size:14px;color:var(--muted);padding:0 14px;font-weight:700}
.kbbt td{background:var(--soft);padding:6px 14px;line-height:1.35}
.kbbt td:first-child{border-radius:12px 0 0 12px;font:700 15px MONO}
.kbbt td:last-child{border-radius:0 12px 12px 0}
.kbbt .kb_y{color:#1B7A33;font-weight:700}.kbbt .kb_n{color:#B42318;font-weight:700}
.kbbt tr.kb_bug td{background:#FFE9E9}
.kbbt td code{font:600 14px MONO;background:#fff;border-radius:6px;padding:1px 5px}

/* ---------- shared code chips + layers code ---------- */
.kbdef code,.kbn3 code,.eal code,.kbjn code{font:600 14px MONO;background:#E9E9EC;border-radius:6px;padding:1px 5px}

/* ---------- static report card (.kbgc) + status list (.kbgl) ---------- */
.kbg{display:grid;grid-template-columns:1.3fr 1fr;gap:24px;align-items:start}
.kbgc{background:#fff;border:2.5px solid #111214;border-radius:18px;padding:14px 20px 16px}
.kbgc header{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.kbgc header code{font:700 15px MONO;background:#111214;color:#fff;border-radius:8px;padding:2px 9px}
.kbgc header b{font-size:20px;line-height:1.3}
.kbgt{font-size:13px;font-weight:700;border-radius:999px;padding:2px 10px;background:#FFE3E3;color:#9B1C1C}
.kbgt.kb_p{background:#FFF1D6;color:#7A4B00}
.kbgc dl{display:grid;grid-template-columns:118px 1fr;gap:6px 14px;margin:10px 0 0;font-size:16px;line-height:1.4}
.kbgc dt{font-weight:700;color:#6B6C74}.kbgc dd{margin:0}
.kbgc dd ol{margin:0;padding-left:20px}
.kbgc dd.kb_x{color:#B42318;font-weight:600}.kbgc dd.kb_y{color:#1B5E20;font-weight:600}
.kbgc code{font:600 14px MONO;background:#E9E9EC;border-radius:6px;padding:1px 5px}
.kbgl{display:flex;flex-direction:column;gap:8px}
.kbgl>small{font-size:15px;font-weight:700;color:#6B6C74}
.kbgl>div{display:grid;grid-template-columns:112px 1fr;gap:12px;align-items:center;background:var(--soft);border-radius:14px;padding:8px 14px;font-size:16px;line-height:1.35;color:#3A3B42}
.kbgl>div b{font-size:17px;color:var(--ink)}
.kbgl>div.kb_r{background:#FFF0F0}
.kbgn{margin:0;background:#FFF4E5;border-radius:14px;padding:9px 14px;font-size:15.5px;line-height:1.45;color:#7A4B00}
""".replace("MONO", MONO)


# ================================================================ helpers
def _tbl(x, y, name, cols, rows, w, pk=0, fk=(), fill_rows=None, rh=40, hh=40, cls=""):
    """SVG table: name tag above, header row, body rows. w: column widths. pk/fk: column indexes."""
    W = sum(w)
    out = [f'<g class="{cls}">',
           f'<rect x="{x}" y="{y - 34}" width="{len(name) * 11 + 30}" height="28" rx="8" fill="#111214"/>'
           f'<text x="{x + 15}" y="{y - 14}" fill="#fff" font-weight="700" class="kbm" style="font-size:16px">{name}</text>',
           f'<rect x="{x}" y="{y}" width="{W}" height="{hh + rh * len(rows)}" rx="10" fill="#fff" class="kbo"/>',
           f'<path d="M{x + 10} {y} h{W - 20} a10 10 0 0 1 10 10 v{hh - 10} h-{W} v-{hh - 10} a10 10 0 0 1 10 -10z" fill="#E3E5EA"/>']
    cx = x
    for k, (c, cw) in enumerate(zip(cols, w)):
        if k in fk:
            out.append(f'<rect x="{cx + 2}" y="{y + hh}" width="{cw - 4}" height="{rh * len(rows) - 2}" fill="#EEF6FF"/>')
        tag = ' <tspan fill="#B7791F" style="font-size:12px;font-weight:700">PK</tspan>' if k == pk else (
            ' <tspan fill="#1971C2" style="font-size:12px;font-weight:700">FK</tspan>' if k in fk else "")
        out.append(f'<text x="{cx + 12}" y="{y + 26}" font-weight="700" class="kbm" style="font-size:15px">{c}{tag}</text>')
        cx += cw
    for r, row in enumerate(rows):
        ry = y + hh + rh * r
        if r:
            out.append(f'<line x1="{x}" y1="{ry}" x2="{x + W}" y2="{ry}" stroke="#E3E5EA" stroke-width="1.5"/>')
        cx = x
        for k, (v, cw) in enumerate(zip(row, w)):
            out.append(f'<text x="{cx + 12}" y="{ry + rh / 2 + 6}">{v}</text>')
            cx += cw
    out.append("</g>")
    return "".join(out)


# ================================================================ 1 · linked tables (key -> rows)
def linked_tables(parent, child, bad, defs, link_note="", widths=((150, 190, 130), (110, 165, 165, 150))):
    """Rows of one table point at a row of another by its key (foreign key, an order -> its customer,
    a ticket -> its asset). parent: (name, 3 column names, 3 rows of 3 values); column 0 is the key.
    child: (name, 4 column names, 4 rows of 4 values, fk_cols); value 1 of each child row must be a parent key,
    fk_cols = the column indexes tinted as references, e.g. (1,) or (1, 2).
    bad: (4 values, refuse_text, error_text): a row whose key does not exist, refused at click 4.
    defs: 4 × (bold, text) chips under the picture. link_note: text under the parent at click 3 (e.g. "1 : N").
    Clicks: 1 parent, 2 child, 3 links draw, 4 the bad row shakes and is refused."""
    (pname, pcols, prows), (cname, ccols, crows, fk_cols) = parent, child
    pw, cw = widths
    mx, dx, y0, rh = 30, 800, 70, 42
    PW, CW = sum(pw), sum(cw)
    mrow = {r[0]: i for i, r in enumerate(prows)}
    links = []
    for i, r in enumerate(crows):
        if r[1] not in mrow:
            continue
        y1 = y0 + 40 + rh * i + rh / 2
        y2 = y0 + 40 + rh * mrow[r[1]] + rh / 2
        links.append(f'<path class="kbdl" style="--i:{i}" d="M{dx} {y1} C {dx - 150} {y1}, {mx + PW + 150} {y2}, {mx + PW} {y2}" '
                     f'fill="none" stroke="var(--pc)" stroke-width="3.5"/>'
                     f'<circle cx="{dx}" cy="{y1}" r="5" fill="var(--pc)" stroke="#111214" stroke-width="2"/>')
    by = y0 + 40 + rh * len(crows) + 26
    bvals, refuse, err = bad
    bx, btx = dx, []
    for k, (v, w) in enumerate(zip(bvals, cw)):
        btx.append(f'<text x="{bx + 12}" y="{by + 27}"{" font-weight=\"700\" fill=\"#B42318\"" if k == 1 else ""}>{v}</text>')
        bx += w
    svg = (f'<svg class="kbsv" viewBox="0 0 1420 400">'
           f'<g{ds(1)}>' + _tbl(mx, y0, pname, pcols, prows, pw, pk=0, rh=rh) + "</g>"
           f'<g{ds(2)}>' + _tbl(dx, y0, cname, ccols, crows, cw, pk=0, fk=tuple(fk_cols), rh=rh) + "</g>"
           f'<g class="kblk"{ds(3)}>{"".join(links)}'
           f'<text x="{mx + PW}" y="{y0 + 40 + rh * len(prows) + 30}" text-anchor="end" font-weight="700" fill="#5F6068">{link_note}</text></g>'
           f'<g class="kbbd"{ds(4)}><g class="kbbr">'
           f'<rect x="{dx}" y="{by}" width="{CW}" height="{rh}" rx="10" fill="#FFF0F0" stroke="#E03131" stroke-width="2.5"/>'
           + "".join(btx) +
           f'<path d="M{dx} {by + rh / 2} H{mx + PW + 50}" stroke="#E03131" stroke-width="3" stroke-dasharray="8 7"/>'
           f'<circle cx="{mx + PW + 35}" cy="{by + rh / 2}" r="15" fill="#E03131"/>'
           f'<path d="M{mx + PW + 28} {by + rh / 2 - 7} l14 14 M{mx + PW + 42} {by + rh / 2 - 7} l-14 14" stroke="#fff" stroke-width="3"/>'
           f'<text x="{mx}" y="{by + 27}" fill="#B42318" font-weight="700">{refuse}</text></g>'
           f'<g class="kber"><rect x="{mx}" y="{by + 54}" width="1360" height="40" rx="10" fill="#111214"/>'
           f'<text x="{mx + 18}" y="{by + 80}" fill="#FF8787" class="kbm" style="font-size:15px">{err}</text>'
           f'</g></g></svg>')
    chips = '<div class="kbdef">' + "".join(f"<div><b>{b}</b>{t}</div>" for b, t in defs) + "</div>"
    return f'<div class="kbfk" data-scene="linked-tables">{svg}{chips}</div>'


# ================================================================ 2 · entity diagram (static)
def entity_diagram(tables, links, focus=None, width=330):
    """Tables with their columns and crow's-foot relations (ER diagram, a data model, a form's lookups).
    tables: {name: (x, y, ["col PK", "col FK", "col", ...])} in a 1420 × 412 box (3 columns of tables fit
    at x = 40 / 540 / 1040). links: (one_table, one_row, many_table, many_row, side) with side 'r' (one is
    left of many), 'l' (one is right of many) or 'loop' (both on the same x, one above the other: the line
    leaves and returns on the right edge). focus: the table drawn in the accent colour."""
    W, HH, RH = width, 36, 30
    T = tables
    out = ['<svg class="kbsv kber2" viewBox="0 0 1420 412">']

    def rowy(t, i):
        return T[t][1] + HH + RH * i + RH / 2

    def rel(a, ai, b, bi, side):
        ya, yb = rowy(a, ai), rowy(b, bi)
        if side == "loop":
            ux = T[a][0] + W
            return (f'<path d="M{ux} {ya} H{ux + 26} V{yb} H{ux}" fill="none" stroke="#5F6068" stroke-width="2.5"/>'
                    f'<path d="M{ux + 12} {ya - 9} v18 M{ux + 19} {ya - 9} v18" stroke="#5F6068" stroke-width="2.5"/>'
                    f'<path d="M{ux + 16} {yb} L{ux} {yb - 10} M{ux + 16} {yb} L{ux} {yb + 10} M{ux + 22} {yb - 9} v18" fill="none" stroke="#5F6068" stroke-width="2.5"/>')
        ax = T[a][0] + (W if side == "r" else 0)
        bx = T[b][0] + (0 if side == "r" else W)
        s = 1 if side == "r" else -1
        mid = (ax + bx) / 2
        p = f'<path d="M{ax} {ya} H{mid} V{yb} H{bx}" fill="none" stroke="#5F6068" stroke-width="2.5"/>'
        one = f'<path d="M{ax + 12 * s} {ya - 9} v18 M{ax + 19 * s} {ya - 9} v18" stroke="#5F6068" stroke-width="2.5"/>'
        crow = (f'<path d="M{bx - 16 * s} {yb} L{bx} {yb - 10} M{bx - 16 * s} {yb} L{bx} {yb + 10} M{bx - 22 * s} {yb - 9} v18" '
                f'fill="none" stroke="#5F6068" stroke-width="2.5"/>')
        return p + one + crow

    out += [rel(*l) for l in links]
    for name, (x, y, cols) in T.items():
        h = HH + RH * len(cols)
        hi = name == focus
        out.append(f'<rect x="{x}" y="{y}" width="{W}" height="{h}" rx="10" fill="#fff" class="kbo"/>'
                   f'<path d="M{x + 10} {y} h{W - 20} a10 10 0 0 1 10 10 v{HH - 10} h-{W} v-{HH - 10} a10 10 0 0 1 10 -10z" '
                   f'fill="{"var(--pc)" if hi else "#111214"}"/>'
                   f'<text x="{x + 14}" y="{y + 24}" class="kbm kbh" fill="{"#111214" if hi else "#fff"}">{name}</text>')
        for i, c in enumerate(cols):
            nm, _, tag = c.partition(" ")
            col = {"PK": "#B7791F", "FK": "#1971C2"}.get(tag, "")
            t = f' <tspan fill="{col}" style="font-size:12px;font-weight:700">{tag}</tspan>' if tag in ("PK", "FK") else (f" {tag}" if tag else "")
            out.append(f'<text x="{x + 14}" y="{y + HH + RH * i + 21}" class="kbm">{nm}{t}</text>')
    return '<div class="kber2" data-scene="entity-diagram">' + "".join(out) + "</svg></div>"


# ================================================================ 3 · one table splits into several
def table_split(flat, tables, outcome, nf, captions=("ก่อน · ตารางเดียว พิมพ์ชื่อซ้ำทุกแถว", "หลัง · แยกเป็นตาราง โยงด้วยรหัส")):
    """A flat sheet that repeats the same names splits into linked tables (normalisation, cleaning a
    spreadsheet into master data). flat: (head, rows, marked_cols, repeat_rows, typo_row): the cells of
    marked_cols light up amber in repeat_rows and red in typo_row at click 1.
    tables: 2-3 × (head, rows, pk_cols, fk_cols, wide); a wide table spans the full width (put it last).
    A cell may hold '<span class="kbsw"><i>old</i><i>new</i></span>': at click 3 old swaps to new.
    outcome: (bad_html, good_html): what a rename costs before (red, left) and after (green, right) at click 3.
    nf: 3 × (bold, text) chips under the picture (the rules of the split)."""
    head, rows, marked, rep_rows, typo_row = flat

    def cell(v, r, c):
        cls = ""
        if c in marked:
            cls = "kbty" if r == typo_row else ("kbrep" if r in rep_rows else "")
        return f'<td class="{cls}">{v}</td>'
    left = (f'<div><small class="kbcap">{captions[0]}</small><i class="kbnk"' + ds(1) + '></i>'
            '<table class="kbnt"><tr>' + "".join(f"<th>{h}</th>" for h in head) + "</tr>"
            + "".join("<tr>" + "".join(cell(v, r, c) for c, v in enumerate(row)) + "</tr>" for r, row in enumerate(rows))
            + "</table>"
            + f'<div class="kbnx kb_r"{ds(3)}>{outcome[0]}</div></div>')

    def tbl(h, rr, pk, fk, wide):
        th = "".join(f'<th class="{"kbnpk" if k in pk else ("kbnfk" if k in fk else "")}">{x}</th>' for k, x in enumerate(h))
        body = "".join("<tr>" + "".join(f'<td class="{"kbk" if (k in pk or k in fk) else ""}">{v}</td>' for k, v in enumerate(r)) + "</tr>" for r in rr)
        return f'<table class="kbnt{" kbw" if wide else ""}"><tr>{th}</tr>{body}</table>'
    right = (f'<div{ds(2)}><small class="kbcap">{captions[1]}</small><i class="kbnk3"{ds(3)}></i><div class="kbng">'
             + "".join(tbl(*t) for t in tables)
             + f'</div><div class="kbnx kb_g"{ds(3)}>{outcome[1]}</div></div>')
    chips = '<div class="kbn3">' + "".join(f"<div><b>{b}</b> {t}</div>" for b, t in nf) + "</div>"
    return f'<div data-scene="table-split"><div class="kbn">{left}<div class="kbna">→</div>{right}</div>{chips}</div>'


# ================================================================ 4 · all or nothing
def all_or_nothing(steps, ok_state, fail_state, acid, begin=("BEGIN", "เริ่มงานชุดเดียว"), commit=("COMMIT", "ยืนยันทั้งชุด"),
                   rollback=("ROLLBACK", "ย้อนทั้งชุด"), failure="⚡ ขัดข้องกลางทาง", skipped="ไม่ได้ทำ", result="ผลลัพธ์",
                   heads=(("กรณีปกติ", "ทุกขั้นผ่าน"), ("ล้มกลางทาง", "ขั้นที่ 2 ไม่สำเร็จ"))):
    """Work of several steps that must all happen or none (a database transaction, a bank transfer, an
    order that reserves stock and takes payment). Two lanes of the same steps: the first ends in commit,
    in the second step 2 fails, step 1 is undone and the rest never runs.
    steps: 3 × (code, text). ok_state / fail_state: html of the result under each lane.
    acid: 3-4 × (bold, text) chips at click 3. Clicks: 1 good lane, 2 failing lane, 3 chips."""
    def lane(good):
        cells = [f'<div class="kbxp kb_ok" style="--i:0"><code>{begin[0]}</code><span>{begin[1]}</span><i>✓</i></div>']
        for k, (code, th) in enumerate(steps):
            if good:
                cells.append(f'<div class="kbxp kb_ok" style="--i:{k + 1}"><code>{code}</code><span>{th}</span><i>✓</i></div>')
            elif k == 0:
                cells.append(f'<div class="kbxp kb_un" style="--i:3"><code>{code}</code><span>{th}</span><i>↺</i></div>')
            elif k == 1:
                cells.append(f'<div class="kbxp kb_no" style="--i:1.4"><code>{code}</code><span>{failure}</span><i>✕</i></div>')
            else:
                cells.append(f'<div class="kbxp kb_skip"><code>{code}</code><span>{skipped}</span></div>')
        if good:
            cells.append(f'<div class="kbxp kb_ok kb_end" style="--i:4"><code>{commit[0]}</code><span>{commit[1]}</span><i>✓</i></div>')
            st = f'<div class="kbxs kb_g" style="--i:4.5"><b>{result}</b>{ok_state}</div>'
            h = heads[0]
        else:
            cells.append(f'<div class="kbxp kb_un kb_end" style="--i:3.4"><code>{rollback[0]}</code><span>{rollback[1]}</span><i>↺</i></div>')
            st = f'<div class="kbxs kb_a" style="--i:3.8"><b>{result}</b>{fail_state}</div>'
            h = heads[1]
        head = f'<div class="kbxh"><b>{h[0]}</b><span>{h[1]}</span></div>'
        return f'<div class="kbxl"{ds(1 if good else 2)}>{head}{"".join(cells)}{st}</div>'
    ch = '<div class="kbxa"' + ds(3) + ">" + "".join(f"<div><b>{b}</b>{t}</div>" for b, t in acid) + "</div>"
    return f'<div class="kbx" data-scene="all-or-nothing">{lane(True)}{lane(False)}{ch}</div>'


# ================================================================ 5 · two-party sequence
def sequence_flow(groups, side_html="", actors=("Client", "Server")):
    """A message exchange between two parties drawn as a sequence diagram (login and token, a request
    and its reply, a handshake, a phone call script). One group per click; the side panel (e.g. the
    decoded token, the message body) comes in on the next click.
    groups: lists of items; an item is (to_right, top, bottom, tone) for an arrow (tone '' black,
    'acc' accent, 'bad' red; bottom may be "") or ("check", text) for a green check badge on the right
    lifeline. Keep it to ~8 arrows."""
    L, R = 80, 500
    col = {"": "#111214", "acc": "var(--pc)", "bad": "#E03131"}

    def msg(i, y, to_right, top, bottom, c):
        x1, x2 = (L, R) if to_right else (R, L)
        head = f'M{x2} {y} l{-14 if to_right else 14} -8 v16 z'
        tx = (L + R) / 2
        b = f'<text x="{tx}" y="{y + 24}" text-anchor="middle" fill="#5F6068" style="font-size:14px" class="kbm">{bottom}</text>' if bottom else ""
        return (f'<path class="kbal" style="--i:{i}" d="M{x1} {y} H{x2}" stroke="{c}" stroke-width="3" fill="none"/>'
                f'<g class="kbtx" style="--i:{i}"><path d="{head}" fill="{c}"/>'
                f'<text x="{tx}" y="{y - 10}" text-anchor="middle" font-weight="700" fill="{c}" class="kbm">{top}</text>{b}</g>')
    y, body = 92, []
    for g, items in enumerate(groups):
        parts, i = [], 0
        for it in items:
            if it[0] == "check":
                parts.append(f'<g class="kbtx" style="--i:{i - .4:.1f}"><rect x="{R - 90}" y="{y - 40}" width="180" height="30" rx="8" fill="#E7F6EA" stroke="#2F9E44" stroke-width="2"/>'
                             f'<text x="{R}" y="{y - 20}" text-anchor="middle" fill="#1B5E20" style="font-size:14px;font-weight:700">{it[1]}</text></g>')
                y += 34
                continue
            to_right, top, bottom, tone = it
            parts.append(msg(i, y, to_right, top, bottom, col[tone]))
            y += 70 if bottom else 58
            i += 1
        body.append(f'<g class="kbjs"{ds(g + 1)}>' + "".join(parts) + "</g>")
        y += 16
    H = y - 10
    svg = (f'<svg class="kbsv" viewBox="0 0 580 {H}">'
           f'<rect x="{L - 80}" y="4" width="160" height="40" rx="10" fill="#111214"/><text x="{L}" y="30" text-anchor="middle" fill="#fff" font-weight="700">{actors[0]}</text>'
           f'<rect x="{R - 80}" y="4" width="160" height="40" rx="10" fill="#2B2D33"/><text x="{R}" y="30" text-anchor="middle" fill="#fff" font-weight="700">{actors[1]}</text>'
           f'<path d="M{L} 46 V{H - 4} M{R} 46 V{H - 4}" stroke="#C9CAD1" stroke-width="2.5" stroke-dasharray="6 6"/>'
           + "".join(body) + "</svg>")
    side = f'<div class="kbjw"{ds(len(groups) + 1)}>{side_html}</div>' if side_html else ""
    return f'<div class="kbj" data-scene="sequence-flow"><div>{svg}</div>{side}</div>'


# ================================================================ 6 · asking again and again vs being told
def pull_vs_push(compare, event="เหตุการณ์เกิด", event_at=40, span=120, every=30, unit="วิ",
                 pull=("Polling", "เราถามทุก 30 วินาที"), push=("Webhook", "อีกฝั่งส่งมาเมื่อมีเหตุการณ์"),
                 ask="GET", empty="ไม่มีใหม่", found="พบ 1 รายการ", late="รู้ช้า {d} วินาที", push_msg=("POST /hook", "ส่งมาทันที")):
    """Finding out by asking on a timer vs being told when it happens (polling vs webhook, checking the
    mailbox vs a doorbell). A window of `span` seconds, a question every `every` seconds, one event at
    `event_at`: the pull lane notices it at the next question (the delay is bracketed), the push lane at
    once. A playhead sweeps the window (8 s loop). compare: 2 × (title, [bullets]) cards at click 3.
    late: text with {d} for the delay. Clicks: 1 pull lane, 2 push lane, 3 compare cards."""
    cyc = 8.0
    hit = next(t for t in range(0, span + 1, every) if t >= event_at)
    pos = lambda t: f"{t / span * 100:.3f}%"

    def q(t):
        g = t == hit
        return f'<div class="kbpq {"kb_g" if g else ""}" style="left:{pos(t)};--d:{t / span * cyc:.3f}s"><b>{ask}</b>{found if g else empty}</div>'
    pol = "".join(q(t) for t in range(0, span + 1, every))
    ev = lambda up="": (f'<i class="kbpe" style="left:{pos(event_at)};animation-delay:{event_at / span * cyc:.3f}s"></i>'
                        f'<em class="{up}" style="left:{pos(event_at)}">{event}</em>')
    track1 = (f'<div class="kbpt"><div class="kbpa"><div class="kbpx"></div>{ev("kb_up")}'
              f'<div class="kbpk" style="left:{pos(event_at)};width:{(hit - event_at) / span * 100:.3f}%"><em>{late.format(d=hit - event_at)}</em></div>'
              f'{pol}<i class="kbph2"></i></div></div>')
    track2 = (f'<div class="kbpt"><div class="kbpa"><div class="kbpx"></div>{ev()}'
              f'<div class="kbpq kb_w" style="left:{pos(event_at)};--d:{event_at / span * cyc:.3f}s"><b>{push_msg[0]}</b>{push_msg[1]}</div>'
              f'<i class="kbph2"></i></div></div>')
    ax = "".join(f'<span style="left:{pos(t)}">{t} {unit}</span>' for t in range(0, span + 1, every))
    cmp_ = '<div class="kbpc"' + ds(3) + ">" + "".join(
        f'<div><b>{b}</b><ul>{"".join(f"<li>{x}</li>" for x in li)}</ul></div>' for b, li in compare) + "</div>"
    return ('<div class="kbp" data-scene="pull-vs-push">'
            f'<div class="kbpax"><u></u><div>{ax}</div></div>'
            f'<div class="kbpl"{ds(1)}><div class="kbph"><b>{pull[0]}</b><span>{pull[1]}</span></div>{track1}</div>'
            f'<div class="kbpl"{ds(2)}><div class="kbph"><b>{push[0]}</b><span>{push[1]}</span></div>{track2}</div>'
            f'{cmp_}</div>')


# ================================================================ 7 · retry lanes
def retry_lanes(lanes, rules):
    """The same failure handled two ways, step by step on one row each (retry without / with an
    idempotency key, a resend with / without a reference number, a form posted twice).
    lanes: 2 × (title, sub, header_code_or_"", steps, kind) · steps: 7 × (small, bold, cls) where cls is
    c (a request is sent), v (the other side acts), x (a failure), w (a dashed waiting cell), and for the
    7th cell, the result: ok or bad.
    rules: 4 × (bold, text) chips. One lane per click, then the rules."""
    out = ['<div class="kbr" data-scene="retry-lanes">']
    for n, (title, sub, hc, steps, _) in enumerate(lanes):
        h = f"<code>{hc}</code>" if hc else ""
        cells = "".join(f'<div class="kbrs kb_{c}" style="--i:{i}"><small>{s}</small><b>{b}</b></div>' for i, (s, b, c) in enumerate(steps))
        out.append(f'<div class="kbrl"{ds(n + 1)}><header><b>{title}</b><span>{sub}</span>{h}</header><div class="kbrr">{cells}</div></div>')
    out.append('<div class="kbrc"' + ds(len(lanes) + 1) + ">" + "".join(f"<div><b>{b}</b>{t}</div>" for b, t in rules) + "</div>")
    return "".join(out) + "</div>"


# ================================================================ 8 · one hub routes by topic
def hub_routing(topic, payload, subs, chips, sender=("ผู้ส่ง", "ส่งเมื่อมีเหตุการณ์"), hub=("ตัวกลาง", "", "เทียบหัวข้อ แล้วส่งต่อ"),
                verb="ส่ง", caption="ผู้รับแต่ละรายเลือกหัวข้อที่สนใจ", miss="ไม่ตรงหัวข้อ · ไม่ได้รับ"):
    """A sender hands one message to a hub; the hub passes it only to receivers whose filter matches
    (MQTT publish/subscribe, a message queue, a dispatcher routing jobs, a mailing list).
    topic, payload: the message's label and body on the arrow. subs: 3 × (name, filter, gets) top -> bottom;
    give at least one gets=False. sender: (name, sub). hub: (name, line 2, line 3).
    chips: 4 × (bold, text). Clicks: 1 sender + hub, 2 receivers, 3 the message flows (4 s loop), 4 chips."""
    sub_y = [20, 128, 236]
    sb = []
    for (name, flt, gets), y in zip(subs, sub_y):
        col = "#111214" if gets else "#A5A6AD"
        mark = (f'<g class="kbok"><circle cx="1372" cy="{y + 22}" r="15" fill="#2F9E44"/><path d="M1364 {y + 22} l6 6 l11 -12" stroke="#fff" stroke-width="3" fill="none"/></g>'
                if gets else f'<text class="kbno" x="1385" y="{y + 70}" text-anchor="end" fill="#9C9DA4" style="font-size:14px;font-weight:700">{miss}</text>')
        sb.append(f'<rect x="1056" y="{y}" width="344" height="84" rx="12" fill="#fff" stroke="{col}" stroke-width="2.5"/>'
                  f'<text x="1074" y="{y + 30}" font-weight="700" fill="{col}">{name}</text>'
                  f'<text x="1074" y="{y + 60}" class="kbm" fill="{"#1971C2" if gets else "#9C9DA4"}" style="font-size:15px">{flt}</text>{mark}'
                  f'<path d="M820 170 L1056 {y + 42}" stroke="{"#5F6068" if gets else "#D9DADF"}" stroke-width="2.5" fill="none" {"" if gets else "stroke-dasharray=\"6 6\""}/>')
    pub = (f'<g{ds(1)}><rect x="20" y="118" width="260" height="104" rx="14" fill="#111214"/>'
           f'<text x="150" y="160" text-anchor="middle" fill="#fff" font-weight="700" style="font-size:18px">{sender[0]}</text>'
           f'<text x="150" y="190" text-anchor="middle" fill="#C9CAD1" style="font-size:14px">{sender[1]}</text>'
           '<path d="M280 170 H556" stroke="#111214" stroke-width="3"/><path d="M560 170 l-14 -8 v16z" fill="#111214"/>'
           f'<text x="418" y="150" text-anchor="middle" class="kbm" style="font-size:14px;font-weight:700">{topic}</text>'
           f'<text x="418" y="200" text-anchor="middle" class="kbm" fill="#5F6068" style="font-size:14px">{payload}</text>'
           f'<text x="418" y="226" text-anchor="middle" fill="#5F6068" style="font-size:14px">{verb}</text></g>')
    flow = (f'<g class="kbfl"{ds(3)}><circle class="kbdot kbd0" cx="286" cy="170" r="10" fill="var(--pc)" stroke="#111214" stroke-width="2.5"/>'
            '<circle class="kbdot kbd1" cx="820" cy="170" r="10" fill="var(--pc)" stroke="#111214" stroke-width="2.5"/>'
            '<circle class="kbdot kbd2" cx="820" cy="170" r="10" fill="var(--pc)" stroke="#111214" stroke-width="2.5"/></g>')
    bro = (f'<g class="kbbro"{ds(1)}><rect class="kbbk" x="560" y="96" width="260" height="148" rx="18" fill="#2B2D33"/>'
           f'<text x="690" y="160" text-anchor="middle" fill="#fff" font-weight="700" style="font-size:19px">{hub[0]}</text>'
           f'<text x="690" y="190" text-anchor="middle" fill="#C9CAD1" class="kbm" style="font-size:14px">{hub[1]}</text>'
           f'<text x="690" y="216" text-anchor="middle" fill="#C9CAD1" style="font-size:13px">{hub[2]}</text></g>')
    sub = (f'<g class="kbsub"{ds(2)}>{"".join(sb)}'
           f'<text x="1228" y="338" text-anchor="middle" fill="#5F6068" style="font-size:14px">{caption}</text></g>')
    # order matters: .kbfl comes before the hub and the receivers for the ~ selectors
    svg = '<svg class="kbsv kbq" viewBox="0 0 1420 345">' + pub + flow + bro + sub + '</svg>'
    ch = '<div class="kbqc"' + ds(4) + ">" + "".join(f"<div><b>{b}</b>{t}</div>" for b, t in chips) + "</div>"
    return f'<div data-scene="hub-routing">{svg}{ch}</div>'


# ================================================================ 9 · a valid range on a number line
def number_line(table_rows, lo, hi, reps, unit="", zones=None, bug=None,
                heads=("Test Case", "ค่า", "มาจาก", "คาดหวัง", "ผลจริง"), ok_word="รับ"):
    """A rule with a valid range (lo..hi) on a number line: one value per class first, then the four
    boundary values, then the bug found at a boundary and the test table (boundary value analysis,
    a speed limit, an age rule, a minimum order). reps: (below, middle, above) one value per class.
    zones: 3 labels (below / valid / above); default built from lo, hi and unit. bug: ("hi" | "lo", text)
    or None. table_rows: (tc, value, technique, expect, actual, is_bug); expect starting with ok_word is
    shown green. Clicks: 1 class values, 2 boundaries lo-1 / lo / hi / hi+1, 3 bug + table."""
    X = {"b": 150, "lo-": 262, "lo": 338, "m": 700, "hi": 1062, "hi+": 1138, "a": 1270}
    y = 112
    u = f" {unit}" if unit else ""
    zones = zones or (f"ต่ำกว่า {lo}{u} · ไม่{ok_word}", f"{lo}–{hi}{u} · {ok_word}", f"เกิน {hi}{u} · ไม่{ok_word}")
    num = lambda v: f"−{-v:g}" if isinstance(v, (int, float)) and v < 0 else f"{v:g}" if isinstance(v, (int, float)) else str(v)

    def mk(slot, v, ok, i):
        c = "#2F9E44" if ok else "#E03131"
        return (f'<g class="kbmk" style="--i:{i}"><path d="M{X[slot]} {y - 26} v52" stroke="{c}" stroke-width="3"/>'
                f'<circle cx="{X[slot]}" cy="{y}" r="11" fill="#fff" stroke="{c}" stroke-width="3.5"/>'
                f'<text x="{X[slot]}" y="{y + 50}" text-anchor="middle" class="kbbig" fill="{c}">{num(v)}</text>'
                f'<text x="{X[slot]}" y="{y - 34}" text-anchor="middle" fill="{c}" font-weight="700">{"✓" if ok else "✕"}</text></g>')
    bg = ""
    if bug:
        bx = X[bug[0]]
        bg = (f'<g class="kbbg"{ds(3)}><circle class="kbring" cx="{bx}" cy="{y}" r="22" fill="none" stroke="#E03131" stroke-width="4"/>'
              f'<g class="kbbug"><rect x="{bx - 250}" y="{y + 62}" width="330" height="30" rx="8" fill="#E03131"/>'
              f'<text x="{bx - 85}" y="{y + 83}" text-anchor="middle" fill="#fff" font-weight="700" style="font-size:15px">{bug[1]}</text></g></g>')
    svg = ('<svg class="kbsv" viewBox="0 0 1420 196">'
           f'<rect x="60" y="{y - 14}" width="240" height="28" rx="6" fill="#FFE3E3"/>'
           f'<rect x="300" y="{y - 14}" width="800" height="28" fill="#E7F6EA"/>'
           f'<rect x="1100" y="{y - 14}" width="260" height="28" rx="6" fill="#FFE3E3"/>'
           f'<path d="M60 {y} H1360" stroke="#111214" stroke-width="3"/><path d="M1372 {y} l-14 -8 v16z" fill="#111214"/>'
           f'<text x="180" y="30" text-anchor="middle" font-weight="700" fill="#B42318">{zones[0]}</text>'
           f'<text x="700" y="30" text-anchor="middle" font-weight="700" fill="#1B5E20">{zones[1]}</text>'
           f'<text x="1230" y="30" text-anchor="middle" font-weight="700" fill="#B42318">{zones[2]}</text>'
           f'<g class="kbbv"{ds(1)}>' + mk("b", reps[0], False, 0) + mk("m", reps[1], True, 1) + mk("a", reps[2], False, 2) + "</g>"
           f'<g class="kbbv"{ds(2)}>' + mk("lo-", lo - 1, False, 0) + mk("lo", lo, True, 1) + mk("hi", hi, True, 2) + mk("hi+", hi + 1, False, 3) + "</g>"
           + bg + '</svg>')
    rows = "".join(
        f'<tr class="{"kb_bug" if b else ""}"><td>{tc}</td><td><b>{v}</b></td><td>{tech}</td><td class="{"kb_y" if e.startswith(ok_word) else "kb_n"}">{e}</td><td>{a}</td></tr>'
        for tc, v, tech, e, a, b in table_rows)
    tbl = (f'<table class="kbbt"{ds(3)}><colgroup><col style="width:10%"><col style="width:13%"><col style="width:27%"><col style="width:16%"><col style="width:34%"></colgroup>'
           '<tr>' + "".join(f"<th>{h}</th>" for h in heads) + "</tr>" + rows + "</table>")
    return f'<div class="kbb" data-scene="number-line">{svg}{tbl}</div>'
