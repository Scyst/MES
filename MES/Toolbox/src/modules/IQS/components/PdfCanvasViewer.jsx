import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw, ExternalLink, FileWarning } from 'lucide-react';

let pdfjsLoaderPromise = null;
function loadPdfJs() {
  if (!pdfjsLoaderPromise) {
    pdfjsLoaderPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      return mod;
    });
  }
  return pdfjsLoaderPromise;
}

/**
 * Canvas-based PDF viewer for IQS Drawing previews.
 * Renders PDF pages via pdfjs-dist <canvas> so Android tablets and mobile browsers
 * that do not support inline PDF <iframe> display drawings directly in the page.
 */
export default function PdfCanvasViewer({ src, className = 'h-[380px] lg:h-[480px]', onClickZoom }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const renderTaskRef = useRef(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [zoomScale, setZoomScale] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    setPageNum(1);
    setZoomScale(1);

    if (pdfDocRef.current) {
      pdfDocRef.current.destroy().catch(() => {});
      pdfDocRef.current = null;
    }

    if (!src) {
      setLoading(false);
      return undefined;
    }

    let loadingTask = null;

    loadPdfJs()
      .then((pdfjsLib) => {
        if (cancelled) return null;
        loadingTask = pdfjsLib.getDocument({
          url: src,
          withCredentials: true,
        });
        return loadingTask.promise;
      })
      .then((doc) => {
        if (!doc) return;
        if (cancelled) {
          doc.destroy().catch(() => {});
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages || 1);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (loadingTask) loadingTask.destroy().catch(() => {});
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy().catch(() => {});
        pdfDocRef.current = null;
      }
    };
  }, [src]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!doc || !canvas || !container || loading || error) return undefined;

    let cancelled = false;

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }
        const page = await doc.getPage(pageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const availWidth = Math.max(260, (container.clientWidth || 360) - 16);
        const fitScale = availWidth / baseViewport.width;
        const effectiveScale = fitScale * zoomScale;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2.5);

        const viewport = page.getViewport({ scale: effectiveScale });
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (!cancelled && err?.name !== 'RenderingCancelledException') {
          setError(true);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pageNum, zoomScale, loading, error, numPages]);

  return (
    <div className={`flex flex-col bg-slate-100 dark:bg-slate-900 ${className}`}>
      {/* Compact viewer controls */}
      <div className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0 text-[11px]">
        <div className="flex items-center gap-1">
          {numPages > 1 && (
            <>
              <button
                type="button"
                disabled={pageNum <= 1}
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-center disabled:opacity-40"
                title="หน้าก่อนหน้า"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="font-mono px-1.5 text-slate-700 dark:text-slate-200">
                {pageNum} / {numPages}
              </span>
              <button
                type="button"
                disabled={pageNum >= numPages}
                onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-center disabled:opacity-40"
                title="หน้าถัดไป"
              >
                <ChevronRight size={14} />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoomScale((z) => Math.max(0.6, +(z - 0.25).toFixed(2)))}
            className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-center"
            title="ย่อ"
          >
            <ZoomOut size={13} />
          </button>
          <span className="font-mono w-11 text-center text-slate-700 dark:text-slate-200">
            {Math.round(zoomScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoomScale((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
            className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-center"
            title="ขยาย"
          >
            <ZoomIn size={13} />
          </button>
          {zoomScale !== 1 && (
            <button
              type="button"
              onClick={() => setZoomScale(1)}
              className="w-7 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-center"
              title="ขนาดพอดีจอ"
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-2 flex items-start justify-center bg-slate-100 dark:bg-slate-950"
      >
        {loading && (
          <div className="w-full h-full min-h-[220px] flex items-center justify-center text-xs text-slate-500">
            กำลังโหลด Drawing PDF...
          </div>
        )}

        {!loading && error && (
          <div className="py-10 px-4 text-center space-y-2">
            <FileWarning size={26} className="mx-auto text-amber-500" />
            <div className="text-xs text-slate-600 dark:text-slate-300">
              ไม่สามารถแสดงตัวอย่าง PDF บนเบราว์เซอร์นี้ได้
            </div>
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
            >
              <ExternalLink size={13} /> เปิดไฟล์ PDF
            </a>
          </div>
        )}

        {!loading && !error && (
          <canvas
            ref={canvasRef}
            onClick={onClickZoom}
            className={`bg-white shadow-sm rounded border border-slate-200 ${onClickZoom ? 'cursor-zoom-in' : ''}`}
          />
        )}
      </div>
    </div>
  );
}
