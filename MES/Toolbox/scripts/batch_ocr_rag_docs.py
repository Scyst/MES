"""Batch Vision LLM OCR runner for vetted SNC staging documents into Toolbox/docs/rag_corpus."""

import argparse
from pathlib import Path
from ocr_pdf_vision_ollama import ocr_pdf

STAGING_DIR = Path(
    r"C:\Users\naphat-noo\.gemini\antigravity\brain\52ca6786-dfd6-40b8-bbc4-c400fe9664de\scratch\SNC_LocalLLM_Staging"
)
OUT_DIR = Path(__file__).resolve().parents[1] / "docs" / "rag_corpus"


def build_jobs(dataset: str) -> list[tuple[Path, Path, int]]:
    """Return list of (src_pdf, out_md, max_pages) tuples for the requested dataset."""
    qa_jobs = [
        (STAGING_DIR / "03_QA_Standards_and_Incoming/Incoming_Inspection_Box_and_Wood.pdf", OUT_DIR / "11_ocr_incoming_box_and_wood.md", 0),
        (STAGING_DIR / "03_QA_Standards_and_Incoming/Incoming_Inspection_Part_Steel_1.pdf", OUT_DIR / "12_ocr_incoming_part_steel_1.md", 0),
        (STAGING_DIR / "03_QA_Standards_and_Incoming/Incoming_Inspection_Part_Steel_2.pdf", OUT_DIR / "13_ocr_incoming_part_steel_2.md", 0),
        (STAGING_DIR / "03_QA_Standards_and_Incoming/Incoming_Inspection_Part_Steel_3.pdf", OUT_DIR / "14_ocr_incoming_part_steel_3.md", 0),
    ]
    lic_dir = STAGING_DIR / "01_Company_Certificates_and_Licenses"
    license_files = sorted(p for p in lic_dir.glob("รง.4_*.pdf"))
    license_jobs = [
        (p, OUT_DIR / f"20_ocr_license_{i:02d}_{p.stem}.md", 2)
        for i, p in enumerate(license_files, start=1)
    ]
    ctpat_jobs = [
        (STAGING_DIR / "02_CTPAT_Standards_and_Forms/CTPAT_PROCEDURE_2026_Rev6.pdf", OUT_DIR / "30_ocr_ctpat_procedure_2026_rev6.md", 0),
    ]
    if dataset == "qa":
        return qa_jobs
    if dataset == "licenses":
        return license_jobs
    if dataset == "ctpat":
        return ctpat_jobs
    return qa_jobs + license_jobs + ctpat_jobs


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch Vision OCR for SNC_LocalLLM_Staging PDFs")
    parser.add_argument("--set", dest="dataset", choices=["qa", "licenses", "ctpat", "all"], default="qa")
    parser.add_argument("--dpi", type=int, default=150)
    parser.add_argument("--url", default="http://10.1.8.207:11434")
    parser.add_argument("--model", default="qwen3.5:4b")
    args = parser.parse_args()

    jobs = build_jobs(args.dataset)
    print(f"Batch OCR set={args.dataset}: {len(jobs)} files @ {args.dpi} DPI", flush=True)
    for idx, (src, out, max_pages) in enumerate(jobs, start=1):
        print(f"[{idx}/{len(jobs)}] {src.name} -> {out.name}", flush=True)
        ocr_pdf(
            pdf_path=src,
            out_path=out,
            dpi=args.dpi,
            max_pages=max_pages,
            save_sample_png=None,
            url=args.url,
            model=args.model,
            skip_existing=True,
        )


if __name__ == "__main__":
    main()
