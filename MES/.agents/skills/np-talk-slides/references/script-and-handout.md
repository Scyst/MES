# Speaker script and handout

Offer both once the deck is approved. Make them only when the speaker wants them.

## Speaker script (a document the speaker reads and edits)

Make it as a doc (the docs connector / Claude Docs when available; otherwise a .docx or Markdown file
in the session folder). Structure:

1. Title, event, date, slot (e.g. 10.00–11.00), venue.
2. "วิธีใช้สคริปต์": [คลิก] = press → once; pages without [คลิก] need no click; scenes that loop by
   themselves are named.
3. Timing table: section · slides · finish by minute. Aim to finish speaking at ~50 of 60 minutes.
4. One heading-like bold line per slide: **[หน้า N · หัวข้อสไลด์]**, then 1–3 short paragraphs.

Writing:
- Formal lecture Thai (ภาษาบรรยาย สุภาพ), first person "ผม" for this speaker. Sentences the speaker can
  say aloud without reading numbers twice.
- No questions to the audience (see content-rules §1).
- Say each source naturally once ("ข้อมูลจาก ธปท. ปี 2567") only where it adds trust; do not read out
  dates of publication, who estimated what, or that a name is withheld (content-rules §3–4).
- Put **[คลิก]** exactly where a `data-s` step is on that slide, so the words and the picture match.
- End each slide with the bridge sentence to the next slide (the same one as in the notes).
- Check after writing: slide count and order match the deck; [คลิก] count per slide equals its step
  count; search the script for removed topics.

Docs connector note: one update call accepts about 32 KB. Write a long script in 3–4 calls (by Part).

## Handout + QR

A small public web page the audience opens from the QR on the "start tomorrow" slide:
- the checklist for choosing the first task, 3–5 ready-to-copy prompts in Thai with blanks to fill,
  a short list of free tools, and the speaker's name. No client names, no internal links.
- Publish as an Artifact (or the speaker's own site). It starts private: tell the speaker to share it
  publicly and to test the QR with a phone that is NOT logged in, before the talk.
- Put the link into the slide with `{{qr:URL}}` (inside `<div class="qrb">`), rebuild, and scan the
  rendered QR from the screenshot to confirm it opens the right page.

## Before the talk (tell the speaker)

- Open the HTML on the presentation machine, offline, in Chrome or Edge, full screen (F). Check the 3D
  slides render (WebGL) and the click slides step correctly.
- Keys: → / Space next · ← back · F full screen · N speaker notes · Home / End. Clicking the left fifth of
  the screen goes back. Add `?all` to the URL to see every slide in its final state (also for Print to PDF).
