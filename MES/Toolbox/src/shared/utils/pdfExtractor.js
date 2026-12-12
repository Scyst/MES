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

const THAI_CHAR_RE = /[\u0E00-\u0E7F]/;

/**
 * Normalizes common Thai PDF glyph artifacts (Nikhahit+Sara Aa -> Sara Am, stray spaces before combining marks).
 */
function normalizeThaiPdfText(text) {
  return text
    .replace(/\u0E4D\u0E32/g, '\u0E33') // ํ + า -> ำ
    .replace(/\s+([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])/g, '$1')
    .replace(/([(\[])\s+/g, '$1')
    .replace(/\s+([)\],.;:])/g, '$1');
}

/**
 * Reconstructs readable lines from PDF.js textContent items using Y-coordinate grouping
 * and horizontal glyph-gap detection so Thai syllables are not split by artificial spaces.
 */
function textItemsToLines(items) {
  const rows = [];
  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    if (!str && !item.hasEOL) continue;
    const x = Array.isArray(item.transform) ? item.transform[4] : 0;
    const y = Array.isArray(item.transform) ? item.transform[5] : 0;
    const fontSize = Array.isArray(item.transform)
      ? Math.max(6, Math.hypot(item.transform[0] || 0, item.transform[1] || 0) || item.height || 10)
      : (item.height || 10);
    const width = typeof item.width === 'number' && item.width >= 0 ? item.width : 0;

    let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(4.0, fontSize * 0.4));
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, width, fontSize, str });
  }

  // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
  rows.sort((a, b) => b.y - a.y);
  const lines = [];
  for (const row of rows) {
    row.parts.sort((a, b) => a.x - b.x);
    let line = '';
    let prev = null;
    for (const part of row.parts) {
      if (!part.str) continue;
      if (prev) {
        const gap = part.x - (prev.x + prev.width);
        const prevEndsSpace = /\s$/.test(line);
        const currStartsSpace = /^\s/.test(part.str);
        const prevLastChar = line.slice(-1);
        const currFirstChar = part.str[0];
        const isThaiPair = THAI_CHAR_RE.test(prevLastChar) && THAI_CHAR_RE.test(currFirstChar);
        const spaceThreshold = isThaiPair
          ? Math.max(2.6, prev.fontSize * 0.28)
          : Math.max(1.5, prev.fontSize * 0.18);

        if (!prevEndsSpace && !currStartsSpace && gap > spaceThreshold) {
          line += ' ';
        }
      }
      line += part.str;
      prev = part;
    }

    const cleaned = normalizeThaiPdfText(line.replace(/[ \t]+/g, ' ').trim());
    if (cleaned) lines.push(cleaned);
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
