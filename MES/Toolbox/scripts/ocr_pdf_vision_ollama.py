"""Reusable on-premise Vision LLM OCR tool using PyMuPDF + Ollama /api/chat."""

import argparse
import base64
import json
from pathlib import Path
import re
import time
import urllib.error
import urllib.request
import pymupdf


OCR_PROMPT = (
    "คุณคือระบบ OCR วิศวกรรมความแม่นยำสูง กรุณาถอดข้อความและตารางทั้งหมดจากภาพหน้าเอกสารนี้ให้เป็น Markdown ที่สะอาด:\n"
    "1. คัดลอกข้อความภาษาไทยและภาษาอังกฤษ ตัวเลข ค่าความคลาดเคลื่อน (Tolerance) รหัสเอกสาร และหน่วยวัดให้ตรงตามต้นฉบับทุกตัวอักษร\n"
    "2. ห้ามใส่เครื่องหมาย LaTeX ($...$, \\text{...}) รอบตัวเลขหรือหน่วยวัด ให้เขียนเป็นตัวเลขธรรมดา เช่น 1084.00, 0.013 g/cm³\n"
    "3. หากมีตาราง ให้แปลงเป็น Markdown Table เฉพาะแถวที่มีข้อมูล และข้ามแถวว่างในตารางไม่ต้องพิมพ์ซ้ำ\n"
    "4. หากมีรูปภาพ/ไดอะแกรม/ตราประทับที่ไม่ใช่ตัวอักษร ให้อธิบายสั้นๆ ใน [ภาพประกอบ: ...]\n"
    "5. ห้ามแต่งเติมข้อมูลที่ไม่มีในภาพ ห้ามแปลภาษา และห้ามปนตัวอักษรเกาหลี/จีน/ญี่ปุ่นเด็ดขาด"
)


def clean_ocr_markdown(text: str) -> str:
    """Strip inline LaTeX math wrappers ($...$, \\text{...}) emitted around plain numbers/units."""
    def _unwrap_math(match: re.Match[str]) -> str:
        inner = match.group(1)
        inner = re.sub(r"\\text\{([^}]*)\}", r"\1", inner)
        inner = re.sub(r"\^\{([^}]*)\}", r"^\1", inner)
        return inner.strip()

    cleaned = re.sub(r"\$([^$\n]{1,60})\$", _unwrap_math, text)
    cleaned = re.sub(r"\\text\{([^}]*)\}", r"\1", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def call_ollama_vision(image_b64: str, page_num: int, total_pages: int, url: str, model: str) -> str:
    """Send one rendered page PNG to Ollama Vision /api/chat and return cleaned Markdown text."""
    retry_profiles = [
        (0.1, 1.05, 3),
        (0.25, 1.18, 6),
        (0.4, 1.25, 12),
    ]
    last_err: Exception | None = None
    for attempt, (temp, rep_pen, delay) in enumerate(retry_profiles, start=1):
        payload = {
            "model": model,
            "stream": False,
            "think": False,
            "keep_alive": "15m",
            "options": {
                "temperature": temp,
                "num_ctx": 8192,
                "num_predict": 1536,
                "repeat_penalty": rep_pen,
            },
            "messages": [
                {
                    "role": "user",
                    "content": f"{OCR_PROMPT}\n\n(เอกสารหน้าที่ {page_num}/{total_pages})",
                    "images": [image_b64],
                }
            ],
        }
        req = urllib.request.Request(
            f"{url.rstrip('/')}/api/chat",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            raw = str(body.get("message", {}).get("content", "")).strip()
            return clean_ocr_markdown(raw)
        except urllib.error.HTTPError as e:
            err_text = e.read().decode("utf-8", errors="replace")[:300]
            last_err = RuntimeError(f"Ollama HTTP {e.code}: {err_text}")
            if e.code < 500 and e.code != 429:
                raise last_err from e
        except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as e:
            last_err = e
        if attempt < len(retry_profiles):
            print(f"  Retry {attempt}/{len(retry_profiles)} page {page_num} after {delay}s ({last_err})", flush=True)
            time.sleep(delay)

    if last_err is not None and "token repeat limit" in str(last_err):
        print(f"  WARN page {page_num}: skipped after token repeat limit", flush=True)
        return "[หมายเหตุ: หน้านี้มีเส้นตาราง/รูปแบบซ้ำกันจนเกินขีดจำกัด OCR อัตโนมัติ]"
    raise RuntimeError(f"Vision OCR failed on page {page_num}: {last_err}") from last_err


def ocr_pdf(
    pdf_path: Path,
    out_path: Path,
    dpi: int,
    max_pages: int,
    save_sample_png: Path | None,
    url: str,
    model: str,
    skip_existing: bool = False,
) -> None:
    """Render each PDF page to PNG, run Vision OCR, and save structured Markdown incrementally."""
    if not pdf_path.is_file():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")
    doc = pymupdf.open(str(pdf_path))
    total_in_pdf = len(doc)
    limit = total_in_pdf if max_pages <= 0 else min(max_pages, total_in_pdf)
    title = pdf_path.stem.replace("_", " ")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    done_page = 0
    if out_path.is_file():
        existing_text = out_path.read_text(encoding="utf-8", errors="ignore")
        page_nums = [int(m.group(1)) for m in re.finditer(r"^## .+ — หน้าที่ (\d+)\s*$", existing_text, re.MULTILINE)]
        if page_nums:
            done_page = max(page_nums)
    if skip_existing and done_page >= limit:
        doc.close()
        print(f"SKIP complete: {out_path.name} ({done_page}/{limit} pages)", flush=True)
        return

    if done_page == 0:
        header = (
            f"# {title} (Vision OCR)\n\n"
            f"- ต้นฉบับ: `{pdf_path.name}` ({limit}/{total_in_pdf} หน้า)\n"
            f"- โมเดล OCR: `{model}` @ `{dpi} DPI` (100% On-Premise)\n\n"
        )
        out_path.write_text(header, encoding="utf-8")
    else:
        print(f"  RESUME {pdf_path.name} from page {done_page + 1}/{limit}", flush=True)

    t_start = time.time()
    total_chars = 0

    for idx in range(done_page, limit):
        page_num = idx + 1
        t0 = time.time()
        pix = doc[idx].get_pixmap(dpi=dpi)
        png_bytes = pix.tobytes("png")
        if page_num == 1 and save_sample_png is not None:
            save_sample_png.parent.mkdir(parents=True, exist_ok=True)
            save_sample_png.write_bytes(png_bytes)

        b64 = base64.b64encode(png_bytes).decode("ascii")
        text = call_ollama_vision(b64, page_num, total_in_pdf, url, model)
        dt = time.time() - t0
        total_chars += len(text)
        print(f"  Page {page_num}/{limit}: {len(text)} chars in {dt:.2f}s", flush=True)
        with out_path.open("a", encoding="utf-8") as fh:
            fh.write(f"## {title} — หน้าที่ {page_num}\n\n{text}\n\n")

    doc.close()
    total_dt = time.time() - t_start
    avg_dt = total_dt / limit if limit else 0.0
    print(
        f"DONE {pdf_path.name}: {limit} pages | {total_chars} chars | {total_dt:.2f}s ({avg_dt:.2f}s/page) -> {out_path.name}",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="On-premise Vision LLM OCR for scanned PDFs")
    parser.add_argument("--pdf", required=True, type=Path, help="Input scanned PDF path")
    parser.add_argument("--out", required=True, type=Path, help="Output Markdown path")
    parser.add_argument("--dpi", type=int, default=150, help="Render DPI (default: 150)")
    parser.add_argument("--max-pages", type=int, default=0, help="Max pages (0 = all)")
    parser.add_argument("--save-sample-png", type=Path, default=None, help="Optional PNG path for page 1")
    parser.add_argument("--url", default="http://10.1.8.207:11434", help="Ollama base URL")
    parser.add_argument("--model", default="qwen3.5:4b", help="Ollama vision model")
    parser.add_argument("--skip-existing", action="store_true", help="Skip if non-empty output exists")
    args = parser.parse_args()

    ocr_pdf(
        pdf_path=args.pdf,
        out_path=args.out,
        dpi=args.dpi,
        max_pages=args.max_pages,
        save_sample_png=args.save_sample_png,
        url=args.url,
        model=args.model,
        skip_existing=args.skip_existing,
    )


if __name__ == "__main__":
    main()
