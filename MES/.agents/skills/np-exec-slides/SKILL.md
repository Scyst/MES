---
name: np-exec-slides
description: Formal executive and boardroom HTML/PDF slide deck compiler built on talkkit.py. Produces clean, light-themed, high-clarity corporate presentations using Pyramid Principle (BLUF), Action Titles, structured tables, static architecture diagrams, and print-ready PDF layouts with automated Playwright QC. Use whenever the user asks to create formal presentations, board decks, project proposals, executive summaries, budget approvals, or management reports ("สไลด์ผู้บริหาร", "นำเสนอประธาน", "บอร์ดบริหาร", "สไลด์ทางการ", "รายงานโครงการ", "ขออนุมัติงบ", "executive deck", "board deck"). For public keynotes or animated explainers, use np-talk-slides instead.
---

# NP Executive Slides

A boardroom presentation succeeds when decision-makers grasp the recommendation, financial impact,
and risk within the first two minutes. This skill builds formal, light-themed, static-first decks
following the Pyramid Principle (BLUF — Bottom Line Up Front), with auditable numbers, crisp
visual hierarchy, and zero-break PDF export for executive handouts.

Paths are relative to this skill's base directory.

## What is in the skill

| File | Use |
|---|---|
| `scripts/talkkit.py` | Python builder: `Talk` (cover, slide, divider, statement, closing, build), icons, static diagram helpers |
| `scripts/example_exec.py` | Reference 10-slide board deck (Cover, Exec Summary, Problem/Baseline, Solution, Architecture, Financials/ROI, Roadmap, Risk, Decision Ask, Appendix) |
| `scripts/check_talk.py` | Screenshots every slide in screen and print (`@media print`) modes; checks overflow, JS errors, Thai tone-mark clipping, and forbidden words; writes `contact.png` |
| `references/exec-rules.md` | BLUF structure, Action Titles, financial/KPI rigor, confidentiality, tone of voice. **Read before writing any slide.** |
| `references/exec-layouts.md` | Formal layouts with HTML (Exec Summary 3-box, KPI strip, comparison matrix, financial/ROI table, Gantt/milestone roadmap, risk-mitigation table, decision ask) |
| `references/static-diagrams.md` | Clean static SVG builders for system architecture, process flows, and metric waterfalls (no click-step dependencies) |
| `references/qa-and-handout.md` | Anticipated Board Q&A sheet, Executive 1-pager summary, and PDF export / pre-meeting checklist |
| `assets/` | `talk.css` (with `theme="executive"` light tokens & `@media print` rules), `fonts.css` (IBM Plex Sans Thai, embedded), `runtime.js`, `icons.json` |

> **Disabled by default in formal mode:** Do NOT load `scenes-3d.md`, Three.js (`three=True`), CSS-3D cover models, or multi-click `explainer-animation.md` sequences unless the user explicitly requests them.

## 1. Collect the brief (one round of questions)

Ask only for what the request does not already provide:
- **Objective & Decision Ask:** Is this to Inform, Align, or Approve (budget / scope / timeline)? What exact decision is needed from the President/Board?
- **Audience & Time Slot:** Who is in the room (President, Board, BU Heads, Grant Committee) and how long is the presentation (default: 15 min presentation + 15 min Q&A)?
- **Core Numbers & Sources:** Budget, baseline cost, projected savings/ROI, payback period, KPIs, and source files (Excel, reports, DB audits)
- **Brand & Confidentiality:** Corporate accent color (default: Deep Navy `#1E3A8A`) and confidential terms/client names for the `forbid` list
- **Deliverable Format:** On-screen HTML only, or also PDF Board Pack for printing/tablet review (default: both)

## 2. Verify data and lock the single source of truth

Executives challenge inconsistencies immediately. Before outlining:
- Read all referenced source files (reports, spreadsheets, proposals) and record every figure in `work/facts.md`: `metric · exact value · unit · timeframe · baseline · source`.
- Cross-check totals across Executive Summary, Cost/BOQ tables, and ROI/Payback calculations.
- Tag any unverified or estimated figure explicitly as `[สมมติฐาน]` or `[TBD]`—never present estimates as audited actuals.
- Keep one consistent set of names, IDs, units, and rounding rules across every slide.

## 3. Outline and get an OK

Follow the **BLUF / Pyramid Principle** structure:
1. **Cover** (Title, Subtitle/Project Code, Presenter/Department, Date)
2. **Executive Summary** (Situation, Proposal, Financial Impact/ROI, Decision Required — all on 1 slide)
3. **Agenda / Navigation** (Optional for decks > 10 slides; concise 3–5 sections)
4. **Problem Statement & Baseline Data** (Quantified pain point with current cost/loss)
5. **Proposed Solution & Scope** (What is in-scope / out-of-scope, operational workflow or static architecture)
6. **Financial Analysis & ROI** (Investment breakdown, OPEX, Payback, Sensitivity: Worst / Base / Best)
7. **Implementation Plan & Governance** (Timeline/Milestones, Roles & Responsibilities, KPIs)
8. **Risks & Mitigation** (Top 3–5 risks with concrete controls)
9. **Summary & Decision Ask** (Explicit approval items and next steps with dates)
10. **Appendix** (Backup calculations, detailed BOQ, technical specs, anticipated Q&A)

Present an outline table before building:
`Slide No. · Section · Layout (from exec-layouts.md) · Action Title (full takeaway) · Key Data / Source`

Wait for user approval before writing code.

## 4. Build

Work in a `work/` folder next to the output destination. Copy `scripts/example_exec.py` to `work/talk.py` and set `SKILL_SCRIPTS` to the skill's `scripts/` path.

```python
t = Talk(
    title=...,
    event=...,
    date="28 ธ.ค. 2569",
    speaker="...",
    affiliation="...",
    theme="executive",      # Light/white corporate canvas throughout
    accent="#1E3A8A",       # Single corporate primary accent (Deep Navy default)
)
t.cover(kicker, title, sub=None, meta="", notes="", dark=False)
t.slide(body_html, notes="", src=None, concept=None, steps=False, dark=False, cls="static")
t.divider(no, title, sub="", notes="", dark=False)
t.closing(kicker, title, extra="", notes="", dark=False)
t.css(".e1w{...}")          # Custom CSS prefixed with unique short code
t.build("../<Project>-exec_<short-title>.html", forbid=[...])
```

- Static diagrams: import `svg_flow`, `svg_arch_layers`, or `svg_waterfall` from `talkkit.py` and wrap inside `<div class="ex-diag-wrap">`. See `references/static-diagrams.md`.
- Offline assets: `assets/fonts.css` embeds `IBM Plex Sans Thai`, and `assets/icons.json` bundles 91 Lucide icons so decks compile without internet access.
- Sandboxed preview safety: `runtime.js` wraps `history`, `localStorage`, and fullscreen calls inside `safe()`.

## 5. Check (screen & print modes — repeat until clean)

```bash
python scripts/check_talk.py ../<Project>-exec_<short-title>.html --out work/check --forbid work/forbid.txt --pdf
```

- Fix every `ERROR` (overflow, clipped text, footer collision, print-mode hidden/overflowing slides, JS errors, forbidden words).
- Review every `WARN`, especially Thai tone-mark clipping risks (`line-height / font-size < 1.25`), wrapped Action Titles, and AI buzzwords from `references/exec-rules.md`.
- Open `work/check/contact.png` and `work/check/deck_print.pdf` to visually confirm spacing, alignment, tables, and embedded Thai fonts.
- If Playwright is unavailable on the current machine, verify syntax with `python -m py_compile` and export PDF via headless Chromium/Edge (see `references/qa-and-handout.md`).

## 6. Deliver

Deliver both the standalone offline HTML file and the print-ready PDF Board Pack (when requested/available). Reply concisely in Thai with:
- Slide count, section breakdown, and meeting time allocation (presentation vs. Q&A)
- Exact Decision Ask and verified figures summary
- Any items tagged `[สมมติฐาน]` or `[TBD]` requiring stakeholder sign-off before the meeting
- Offer to generate the Anticipated Board Q&A sheet and Executive 1-Pager handout (`references/qa-and-handout.md`) along with the pre-meeting checklist.

## Revising

Keep `work/talk.py` and `work/facts.md` in sync. When a single number or term changes on one slide, update `work/facts.md` first, propagate the change across every affected slide (Executive Summary, tables, sensitivity, Decision Ask, Appendix, and notes), rebuild, and re-run `scripts/check_talk.py`.
