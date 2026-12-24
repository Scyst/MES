---
name: web-keynote-slides
description: Generates sleek, offline-capable, Apple/Swiss Keynote-style interactive HTML slide decks with a fixed 1600x900 scalable stage, 100% vector SVG graphics, progressive step-by-step reveals (data-s), presenter notes, and print-to-PDF support. Use whenever the user asks to create teaching slides, interactive lectures, technical presentations, or Keynote-style HTML decks.
---

# Web Keynote Slides Generator (SUT / Apple-Swiss Style)

Use this skill whenever the user wants to create **interactive HTML presentation slides** for teaching, workshops, or technical briefings that look like a crisp Apple/Swiss Keynote deck — razor-sharp at any resolution, easy to follow step-by-step, and packaged into a single self-contained `.html` file.

---

## 1. Core Architectural Principles

1. **Fixed `1600×900` Virtual Stage (`#stage`) inside Fullscreen Viewport (`#vp`):**
   - Never rely on responsive CSS reflow for slides (reflow breaks alignment across projectors and laptops).
   - Render all slides onto a fixed `1600px × 900px` (16:9) stage centered with `position: absolute; left: 50%; top: 50%; transform-origin: center center;` and dynamically scaled via `Math.min(innerWidth / 1600, innerHeight / 900)`.
   - Slide padding standard: `padding: 64px 90px 0`.

2. **100% Vector Graphics (`<svg>` & CSS, Zero Pixelated Images):**
   - Avoid raster `<img>` tags for diagrams, icons, and illustrations. Draw crisp inline SVGs (`fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round`) so every diagram stays infinitely sharp on 4K screens and projectors.
   - Optionally include CSS 3D interactive models (`.m3` with pointer-drag rotation) or interactive HTML controls (`<button>`, `<input type="range">`) directly inside slides for hands-on learning.

3. **Apple / Swiss Minimalist Palette + Per-Section Accent (`--pc`):**
   - **Neutral Base:** Deep obsidian `#0B0B0C` (`--bk`) / `#17171A` (`--bk2`) for dark cover, divider, and quote slides; pure `#FFFFFF` (`--wh`) / `#F4F4F5` (`--soft`) / `#E6E6E9` (`--line`) for content slides.
   - **One Accent Color per Chapter (`--pc`):** Set `style="--pc:#3B9EFF"` (or `#F5A524`, `#10B981`, `#EC4899`, `#8B5CF6`) on `<section class="s">`.
   - **Automatic Light-Mode Contrast:** On light slides, darken `em` and highlight text automatically with `color: color-mix(in srgb, var(--pc) 72%, #000)` so accents never look washed out on white backgrounds.

4. **Thai-First Legible Typography:**
   - Primary font: `"IBM Plex Sans Thai", system-ui, sans-serif` (embed base64 WOFF2 `@font-face` for 100% offline reliability, or load from Google Fonts when online).
   - Thai vowels/tone marks need generous line-height: `line-height: 1.32` to `1.5` on headings and body copy.

5. **Progressive Disclosure (`data-s`) & Presenter Notes (`aside.notes`):**
   - Never dump a full wall of text at once. Group bullet points, cards, or diagram steps with `data-s="1"`, `data-s="2"`, `data-s="3"` so pressing Right Arrow / Space / Click reveals one idea at a time with `cubic-bezier(.2,.8,.2,1)`.
   - Put speaking scripts inside `<aside class="notes">...</aside>` per slide (toggleable with `N` key).

---

## 2. Standard HTML & CSS Skeleton

```html
<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Presentation Title</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bk:#0B0B0C; --bk2:#17171A; --wh:#fff; --ink:#111113;
      --muted:#5F6068; --faint:#9C9DA4; --line:#E6E6E9; --soft:#F4F4F5;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; height: 100%; background: #000; overflow: hidden;
      font-family: "IBM Plex Sans Thai", system-ui, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    #vp { position: fixed; inset: 0; overflow: hidden; }
    #stage {
      width: 1600px; height: 900px; position: absolute;
      left: 50%; top: 50%; transform-origin: center center;
      transform: translate(-50%, -50%);
    }
    .s {
      position: absolute; inset: 0; background: var(--wh); color: var(--ink);
      overflow: hidden; opacity: 0; visibility: hidden;
      transition: opacity .5s, visibility .5s; padding: 64px 90px 0;
    }
    .s.on { opacity: 1; visibility: visible; }
    .s.dark { background: var(--bk); color: #fff; }
    em { font-style: normal; color: var(--pc); }
    .s:not(.dark) em { color: color-mix(in srgb, var(--pc) 72%, #000); }
    aside.notes { display: none; }

    /* Vector Icon Wrapper */
    .ico { display: inline-grid; place-items: center; line-height: 0; }
    .ico svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }

    /* Motion & Progressive Disclosure */
    .a { opacity: 0; transform: translateY(28px); transition: opacity .7s ease var(--d,0s), transform .8s cubic-bezier(.2,.8,.2,1) var(--d,0s); }
    .s.on .a { opacity: 1; transform: none; }
    [data-s] { opacity: 0; transform: translateY(24px); transition: opacity .6s, transform .7s cubic-bezier(.2,.8,.2,1); }
    [data-s].in { opacity: 1; transform: none; }

    /* Standard Header & Footer Anatomy */
    .hd { position: relative; padding: 0 0 20px; border-bottom: 1.5px solid #E2E3E8; }
    .hd::after { content: ""; position: absolute; left: 0; bottom: -3.5px; width: 84px; height: 5px; border-radius: 3px; background: var(--pc); }
    .hd h2 { font-size: 50px; line-height: 1.32; margin: 0; font-weight: 700; letter-spacing: -.3px; }
    .s.dark .hd { border-bottom-color: rgba(255,255,255,.14); }
    .ftl { position: absolute; left: 90px; right: 90px; bottom: 98px; height: 1.5px; background: #E2E3E8; }
    .ft { position: absolute; left: 90px; right: 90px; bottom: 22px; display: flex; gap: 28px; font-size: 14px; color: var(--faint); }
    .ft b { margin-left: auto; color: var(--ink); font-size: 15px; font-weight: 700; }
    .src { position: absolute; left: 90px; right: 330px; bottom: 56px; font-size: 16px; color: #6B6C74; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .src::before { content: "ที่มา"; font-weight: 700; color: #111214; margin-right: 10px; font-size: 14px; background: #EEEFF2; border-radius: 6px; padding: 2px 8px; }
    .concept { position: absolute; right: 90px; bottom: 58px; font-size: 15px; font-weight: 600; color: #6B6C74; background: #F4F4F6; border-radius: 999px; padding: 3px 12px; }

    /* Progress Bar & Presenter Notes Overlay */
    #bar { position: fixed; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,.08); z-index: 50; }
    #bar i { display: block; height: 100%; width: 0; background: #3B9EFF; transition: width .3s; }
    #notes { position: fixed; left: 24px; bottom: 24px; max-width: 520px; background: rgba(11,11,12,.92); color: #fff; border: 1px solid rgba(255,255,255,.16); border-radius: 14px; padding: 16px 20px; font-size: 15px; line-height: 1.6; white-space: pre-wrap; display: none; z-index: 60; backdrop-filter: blur(8px); }
    #notes.shown { display: block; }

    /* Print to PDF (1600x900 per page) */
    @media print {
      html, body { overflow: visible; background: none; height: auto; }
      #vp { position: static; }
      #stage { position: static; transform: none !important; height: auto; }
      .s { position: relative; opacity: 1; visibility: visible; height: 900px; break-after: page; transition: none; }
      .a, [data-s], .st, .res { opacity: 1 !important; transform: none !important; transition: none !important; visibility: visible !important; }
      #bar, #notes { display: none; }
    }
  </style>
</head>
```

---

## 3. Slide Archetypes (ใช้สลับจังหวะไม่ให้น่าเบื่อ)

1. **Cover Slide (`.s.dark`):** `.cover-bg` (radial glow of `--pc`) + `.gridbg` (subtle 64px grid masked out) + `.kick` + `<h1>` (62px) + `.sub` (28px) + `.who` (speaker badge with `border-left: 3px solid var(--pc)`).
2. **Section Divider (`.s.part.dark`):** Giant outlined chapter number `.no` (`200px`, `-webkit-text-stroke: 2px var(--pc)`) + `<h2>` (`92px`) + circular `.dv-art` icon on the right.
3. **Quote / Statement Slide (`.s.dark`):** `.glow` background + giant `“` (`240px`) + `blockquote` (`66px`) + spinning dashed ring `.stm-art`.
4. **KPI / Stats Grid (`.stats` / `.stats.c4`):** 3 or 4 rounded cards (`border-radius: 26px`), with 1 highlighted `.stat.hi` dark card (`background: var(--bk); color: var(--pc)` for `.n`) + `.mech` takeaway bar at the bottom.
5. **Before / After Comparison (`.ba`):** 2 columns (`.before` soft gray vs. `.after` white with `2.5px solid var(--pc)`) showing step-by-step flow (`.steps` connected by dashed vertical line) + `.res` outcome callout.
6. **Architecture / Overview Map (`.map`):** `.mrow` 4-column grid (`Concept` → `Arrow` → `Implementation` → `Takeaway`).
7. **Interactive Demo / Code Lab:** Embed live `<button>` toggles, sliders, or side-by-side preview boxes directly inside the slide so students can click and observe behavior immediately.

---

## 4. Navigation & Presentation Engine Script

Include this compact vanilla JS controller at the bottom of `<body>` (works even inside sandboxed iframes and offline `file://`):

- **Controls:**
  - `ArrowRight` / `Space` / `Enter` / `PageDown` / Click right 80%: Next `data-s` step or next slide.
  - `ArrowLeft` / `Backspace` / `PageUp` / Click left 20%: Previous `data-s` step or previous slide.
  - `Home` / `End`: Jump to first/last slide.
  - `F`: Toggle Fullscreen.
  - `N`: Toggle Presenter Notes (`aside.notes`).
  - `?all` URL parameter: Reveal all `data-s` steps immediately.
- **Safety:** Wrap `history.replaceState`, `requestFullscreen`, and `localStorage` calls in `safe(...)` so sandboxed previews never throw errors.

---

## 5. Quality Checklist Before Finishing

- [ ] Every slide fits cleanly inside `1600×900` without vertical overflow or clipping above the `.ftl` footer line (`bottom: 98px`).
- [ ] Every slide uses `data-s="1..N"` to pace cognitive load (aim for 2–5 steps per content slide).
- [ ] All diagrams/icons use crisp inline `<svg>` rather than external broken image URLs.
- [ ] Every slide includes `<aside class="notes">` with concise, practical speaking cues for the instructor.
- [ ] Print preview (`Ctrl+P`) renders every slide with all `data-s` steps visible at 16:9.
