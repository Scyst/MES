# Board Q&A, Executive 1-Pager & PDF Checklist (`np-exec-slides`)

## 1. Anticipated Board Q&A Sheet
Prepare 5–7 tough questions before the meeting, covering:
1. **Downside financial case:** What if savings reach only 50–60% of plan?
2. **Alternatives considered:** Why build vs. buy vs. do nothing?
3. **Operational disruption:** Does installation or downtime halt production?
4. **Data accuracy & ERP safety:** How are duplicates and bad inputs blocked?
5. **Resource readiness:** Who owns daily operation after the project team exits?
6. **Exit / Stop-loss rule:** Under what condition do we pause Phase 1 before spending further?

Format each item as:
`Question · Short Answer (<= 2 lines) · Exact Metric / Backup Slide No. · Owner`

## 2. Executive 1-Pager Summary Template (Handout)
For President/Board pre-read packets sent 48 hours before the meeting:
- **Header:** Project Title · Code · Date · Presenter · Classification
- **Decision Ask (Top Box):** Exact budget / scope / approval requested
- **Key Metrics Strip:** CAPEX · Annual Net Benefit · Payback · Timeline
- **3-Line Summary:** Situation · Proposed Action · Why Now
- **Top 3 Risks & Controls:** Compact 3-row table
- **Milestones:** 4 key dates ending with Go-Live and post-implementation review

## 3. PDF Export Commands (Board Pack)
**Option A — Playwright via `check_talk.py` (recommended):**
```bash
python scripts/check_talk.py ../Project-exec_short-title.html --out work/check --forbid work/forbid.txt --pdf
```
Outputs `work/check/deck_print.pdf` sized at exact `1600x900px` per page with backgrounds enabled and zero margins.

**Option B — Chromium / Edge Headless Print (fallback without Python Playwright):**
```bash
msedge --headless --disable-gpu --print-to-pdf="deck_print.pdf" --no-pdf-header-footer "file:///ABSOLUTE/PATH/deck.html"
```

## 4. Pre-Meeting Checklist
- [ ] Every figure in the deck matches `work/facts.md` (Executive Summary = Table = Sensitivity = Ask).
- [ ] Unverified figures carry `[สมมติฐาน]` or `[TBD]` badges — zero guesses presented as actuals.
- [ ] `check_talk.py` exits `0` with zero screen errors, zero print issues, and zero forbidden words.
- [ ] Opened `deck_print.pdf` directly to verify embedded Thai font (`IBM Plex Sans Thai`), crisp borders, no missing icons, and zero split pages.
- [ ] Verified presentation works offline on the boardroom laptop (disconnect Wi-Fi test).
- [ ] Printed 1-pager and backup PDF copies ready for attendees who prefer paper.
