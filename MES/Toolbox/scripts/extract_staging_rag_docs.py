"""Extract vetted non-confidential staging documents into clean Markdown for RAG indexing."""

from pathlib import Path
import re
import shutil
import openpyxl
import pymupdf

STAGING_DIR = Path(
    r"C:\Users\naphat-noo\.gemini\antigravity\brain\52ca6786-dfd6-40b8-bbc4-c400fe9664de\scratch\SNC_LocalLLM_Staging"
)
OUT_DIR = Path(__file__).resolve().parents[1] / "docs" / "rag_corpus"


def clean_text(text: str) -> str:
    """Normalize whitespace and strip non-printable control characters."""
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    out = []
    blank_run = 0
    for ln in lines:
        if ln == "":
            blank_run += 1
            if blank_run <= 1:
                out.append("")
        else:
            blank_run = 0
            out.append(ln)
    return "\n".join(out).strip()


def extract_pdf_to_md(src_path: Path, title: str, dest_name: str) -> int:
    """Extract text pages from a PDF into heading-structured Markdown."""
    doc = pymupdf.open(str(src_path))
    parts = [f"# {title}\n\n- แหล่งที่มา: `{src_path.name}` ({len(doc)} หน้า)"]
    total_chars = 0
    for i, page in enumerate(doc, start=1):
        txt = clean_text(page.get_text("text"))
        if len(txt) < 10:
            continue
        total_chars += len(txt)
        parts.append(f"## {title} — หน้าที่ {i}\n\n{txt}")
    doc.close()
    content = "\n\n".join(parts) + "\n"
    (OUT_DIR / dest_name).write_text(content, encoding="utf-8")
    return total_chars


def escape_cell(val: object) -> str:
    """Sanitize a spreadsheet cell for Markdown table output."""
    if val is None:
        return ""
    s = str(val).replace("|", "\\|").replace("\r", " ").replace("\n", " ")
    return re.sub(r"\s+", " ", s).strip()


def extract_xlsx_to_md(src_path: Path, title: str, dest_name: str) -> int:
    """Convert non-empty Excel sheets into Markdown tables."""
    wb = openpyxl.load_workbook(str(src_path), data_only=True, read_only=True)
    parts = [f"# {title}\n\n- แหล่งที่มา: `{src_path.name}` ({len(wb.sheetnames)} ชีต)"]
    total_chars = 0
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows = []
        for row in ws.iter_rows(values_only=True):
            cleaned = [escape_cell(c) for c in row]
            if any(cleaned):
                rows.append(cleaned)
        if not rows:
            continue
        # Trim trailing/all-empty columns
        max_col = max((idx for r in rows for idx, c in enumerate(r) if c != ""), default=-1) + 1
        if max_col <= 0:
            continue
        keep_cols = [
            col_i for col_i in range(max_col)
            if any((col_i < len(r) and r[col_i] != "") for r in rows)
        ]
        # Find header row (first row with >= 2 non-empty cells, fallback row 0)
        hdr_idx = 0
        for ri, r in enumerate(rows[:10]):
            if sum(1 for ci in keep_cols if ci < len(r) and r[ci] != "") >= 2:
                hdr_idx = ri
                break
        header_cells = [rows[hdr_idx][ci] if ci < len(rows[hdr_idx]) and rows[hdr_idx][ci] else f"Col{ci+1}" for ci in keep_cols]
        md_lines = [
            f"## {title} — ชีต {sheet_name}",
            "",
            "| " + " | ".join(header_cells) + " |",
            "| " + " | ".join(["---"] * len(header_cells)) + " |",
        ]
        for r in rows[hdr_idx + 1 :]:
            cells = [r[ci] if ci < len(r) else "" for ci in keep_cols]
            if not any(cells):
                continue
            md_lines.append("| " + " | ".join(cells) + " |")
        block = "\n".join(md_lines)
        total_chars += len(block)
        parts.append(block)
    wb.close()
    content = "\n\n".join(parts) + "\n"
    (OUT_DIR / dest_name).write_text(content, encoding="utf-8")
    return total_chars


def main() -> None:
    if not STAGING_DIR.is_dir():
        raise FileNotFoundError(f"Staging directory not found: {STAGING_DIR}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 00: Manifest catalog
    manifest_src = STAGING_DIR / "README_Manifest.md"
    if manifest_src.is_file():
        shutil.copyfile(manifest_src, OUT_DIR / "00_snc_document_catalog_manifest.md")
        print(f"OK 00_snc_document_catalog_manifest.md ({manifest_src.stat().st_size} bytes)")

    pdf_jobs = [
        ("01_Company_Certificates_and_Licenses/ISO9001_SNC_Creativity_2025-2027.pdf", "ใบรับรองมาตรฐานคุณภาพ ISO 9001:2015 (SNC Creativity 2025–2027)", "01_iso9001_snc_creativity.md"),
        ("01_Company_Certificates_and_Licenses/SCAN_หนังสือรับรองบริษัท_TH_27.08.26.pdf", "หนังสือรับรองบริษัท เอส เอ็น ซี ครีเอติวิตี้ แอนโทโลจี จำกัด (ภาษาไทย)", "02_scan_company_certificate_th.md"),
        ("01_Company_Certificates_and_Licenses/SCAN_หนังสือรับรองบริษัท_EN.pdf", "หนังสือรับรองบริษัท SNC Creativity Anthology Co., Ltd. (English)", "03_scan_company_certificate_en.md"),
        ("02_CTPAT_Standards_and_Forms/1.1.8_แบบฟอร์มตรวจประเมินความปลอดภัยคู่ค้า_CTPAT.pdf", "แบบฟอร์มตรวจประเมินความปลอดภัยคู่ค้า CTPAT (1.1.8)", "04_ctpat_form_1_1_8.md"),
        ("02_CTPAT_Standards_and_Forms/2.3.10.L_แบบฟอร์มบันทึกการตรวจทบทวนกล้องวงจรปิด_CCTV.pdf", "แบบฟอร์มบันทึกการตรวจทบทวนกล้องวงจรปิด CTPAT CCTV (2.3.10.L)", "05_ctpat_form_2_3_10_cctv.md"),
        ("03_QA_Standards_and_Incoming/Inspection_Check_Foam.pdf", "มาตรฐานและรายการตรวจเช็คโฟม (Inspection Check Foam)", "08_inspection_check_foam.md"),
        ("03_QA_Standards_and_Incoming/STD_Foam_31-3-2026.pdf", "ตารางมาตรฐานสเปกโฟม (STD Foam 31-03-2026)", "09_std_foam_2026.md"),
    ]
    for rel, title, dest in pdf_jobs:
        chars = extract_pdf_to_md(STAGING_DIR / rel, title, dest)
        print(f"OK {dest} ({chars} chars)")

    xlsx_jobs = [
        ("03_QA_Standards_and_Incoming/Generic_Quality_Control_Plan.xlsx", "แผนควบคุมคุณภาพกลาง (Generic Quality Control Plan CP-PDD-010)", "06_generic_quality_control_plan.md"),
        ("03_QA_Standards_and_Incoming/List_เครื่องมือวัด_Toolbox.xlsx", "ทะเบียนรายชื่อเครื่องมือวัดและการสอบเทียบ (List เครื่องมือวัด Toolbox)", "07_measuring_instruments_list.md"),
    ]
    for rel, title, dest in xlsx_jobs:
        chars = extract_xlsx_to_md(STAGING_DIR / rel, title, dest)
        print(f"OK {dest} ({chars} chars)")


if __name__ == "__main__":
    main()
