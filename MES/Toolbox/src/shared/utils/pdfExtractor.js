/**
 * Client-side PDF text & scanned-page OCR extractor (100% air-gapped via local pdfjs-dist worker).
 * Handles Thai Unicode / CID Identity-H fonts cleanly and falls back to On-Premise Vision OCR
 * when a PDF page is a scanned image with no selectable text layer.
 */

let pdfjsPromise = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${import.meta.env.BASE_URL}pdf.worker.min.js`;
      return pdfjsLib;
    })();
  }
  return pdfjsPromise;
}

/**
 * Reconstructs readable lines from PDF.js textContent items using Y-coordinate grouping.
 */
function textItemsToLines(items) {
  const rows = [];
  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    if (!str.trim() && !item.hasEOL) continue;
    const x = Array.isArray(item.transform) ? item.transform[4] : 0;
    const y = Array.isArray(item.transform) ? item.transform[5] : 0;

    let row = rows.find((r) => Math.abs(r.y - y) <= 4.5);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, str });
  }

  // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
  rows.sort((a, b) => b.y - a.y);
  const lines = [];
  for (const row of rows) {
    row.parts.sort((a, b) => a.x - b.x);
    const line = row.parts
      .map((p) => p.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (line) lines.push(line);
  }
  return lines.join('\n');
}

async function renderPageToJpegBlob(page, scale = 1.5) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  await page.render({ canvasContext: ctx, viewport }).promise;
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.85);
  });
}

/**
 * Extracts Markdown from a PDF File or ArrayBuffer.
 *
 * @param {File|ArrayBuffer|Uint8Array} source
 * @param {object} [options]
 * @param {(msg: string) => void} [options.onProgress]
 * @param {(blob: Blob, filename: string) => Promise<{success?: boolean, data?: {ok?: boolean, text?: string}}>} [options.ocrPageFn]
 * @param {number} [options.maxPages=60]
 * @param {number} [options.maxOcrPages=6]
 */
export async function extractPdfToMarkdown(source, options = {}) {
  const {
    onProgress,
    ocrPageFn,
    maxPages = 60,
    maxOcrPages = 6,
  } = options;

  onProgress?.('กำลังโหลดตัวอ่าน PDF (PDF.js)...');
  const pdfjsLib = await loadPdfJs();

  let data;
  if (source instanceof Uint8Array) {
    data = source;
  } else if (source instanceof ArrayBuffer) {
    data = new Uint8Array(source);
  } else if (source && typeof source.arrayBuffer === 'function') {
    data = new Uint8Array(await source.arrayBuffer());
  } else {
    throw new Error('รูปแบบข้อมูล PDF ไม่ถูกต้อง');
  }

  const loadingTask = pdfjsLib.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages || 0;
  const pagesToRead = Math.min(totalPages, maxPages);

  const pageSections = [];
  let ocrPagesUsed = 0;

  for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
    onProgress?.(`กำลังสกัดข้อความหน้า ${pageNum}/${pagesToRead}...`);
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    let pageText = textItemsToLines(textContent.items || []);

    if (pageText.length < 30 && typeof ocrPageFn === 'function' && ocrPagesUsed < maxOcrPages) {
      onProgress?.(`หน้า ${pageNum}/${pagesToRead} เป็นภาพสแกน — กำลังถอดความด้วย Vision OCR...`);
      try {
        const blob = await renderPageToJpegBlob(page, 1.5);
        if (blob) {
          const ocrRes = await ocrPageFn(blob, `pdf_page_${pageNum}.jpg`);
          const ocrText = ocrRes?.data?.text?.trim() || '';
          if (ocrText) {
            pageText = ocrText;
            ocrPagesUsed += 1;
          }
        }
      } catch {
        // Ignore individual page OCR failures and continue remaining pages
      }
    }

    if (pageText.trim()) {
      pageSections.push(pagesToRead > 1 ? `## หน้า ${pageNum}\n${pageText}` : pageText);
    }
  }

  const markdown = pageSections.join('\n\n').trim();
  return {
    markdown,
    pageCount: totalPages,
    pagesRead: pagesToRead,
    ocrPagesUsed,
    charCount: markdown.length,
  };
}
