import React, { useState, useEffect, useRef } from 'react';
import { Printer, Download, Pencil, X, ZoomIn, Maximize2 } from 'lucide-react';
import { IQS_TEXT, LINE_META, getDefectName } from '../utils/iqsI18n';
import { exportIqsDetailExcel } from '../utils/exportIqsDetailExcel';

const A4_WIDTH_PX = 794;

function resolveCodeLabel(code, codeMap, otherMap, lang) {
  if (codeMap[code]) return getDefectName(codeMap[code], lang);
  if (otherMap[code]) return otherMap[code];
  return code;
}

export default function IqsPaperPreviewModal({
  sheet,
  loading = false,
  defectCodes = [],
  initialLang = 'th',
  onClose,
  onPrint,
  onEdit,
}) {
  const [modalLang, setModalLang] = useState(initialLang);
  const [zoomMode, setZoomMode] = useState('fit'); // fit | 100
  const [fitScale, setFitScale] = useState(1);
  const [paperHeight, setPaperHeight] = useState(1123);

  const viewportRef = useRef(null);
  const paperRef = useRef(null);

  useEffect(() => {
    setModalLang(initialLang);
    setZoomMode('fit');
  }, [initialLang, sheet]);

  useEffect(() => {
    if (!sheet && !loading) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sheet, loading, onClose]);

  useEffect(() => {
    const vp = viewportRef.current;
    const paper = paperRef.current;
    if (!vp) return undefined;

    const measure = () => {
      const availW = Math.max(260, vp.clientWidth - 20);
      const nextScale = Math.min(1, Math.max(0.32, availW / A4_WIDTH_PX));
      setFitScale(nextScale);
      if (paper) {
        setPaperHeight(paper.offsetHeight || 1123);
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    if (paper) ro.observe(paper);
    return () => ro.disconnect();
  }, [sheet, modalLang]);

  if (!sheet && !loading) return null;

  const t = IQS_TEXT[modalLang] || IQS_TEXT.th;
  const lineMeta = LINE_META[sheet?.line_code] || LINE_META.ASSEMBLY;

  const codeMap = {};
  defectCodes.forEach((c) => {
    codeMap[c.defect_code] = c;
  });

  const otherMap = {};
  (sheet?.other_notes || []).forEach((o) => {
    if (o?.code && o?.name) otherMap[o.code] = o.name;
  });

  const totalQty = Number(sheet?.total_inspected || 0);
  const totalDef = Number(sheet?.total_defects || 0);
  const totalPct = totalQty > 0 ? `${((totalDef / totalQty) * 100).toFixed(1)}%` : '–';
  const warnPct = Number(sheet?.warn_pct ?? 3);

  const breakdownMap = {};
  (sheet?.slots || []).forEach((sl) => {
    Object.entries(sl.defects || {}).forEach(([code, qty]) => {
      const n = Number(qty || 0);
      if (n > 0) breakdownMap[code] = (breakdownMap[code] || 0) + n;
    });
  });
  const breakdownList = Object.entries(breakdownMap).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  );

  const activeScale = zoomMode === 'fit' ? fitScale : 1;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-xs flex flex-col sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl mx-auto flex-1 flex flex-col bg-slate-200 dark:bg-slate-900 sm:rounded-2xl border border-slate-300 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Toolbar: Row 1 (Title + Close) & Row 2 (Controls) */}
        <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-3 py-2 space-y-2 shrink-0">
          {/* Row 1: Always single-line with Close pinned top-right */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{t.paperPreview}</span>
              {sheet && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                  {sheet.doc_no || lineMeta.docNo}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0"
              aria-label={t.close}
            >
              <X size={16} />
            </button>
          </div>

          {/* Row 2: Compact Single-Line Utility Bar */}
          {sheet && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                  {[
                    { code: 'th', label: 'ไทย' },
                    { code: 'zh', label: '中文' },
                    { code: 'en', label: 'EN' },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setModalLang(item.code)}
                      className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                        modalLang === item.code
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {fitScale < 0.98 && (
                  <button
                    type="button"
                    onClick={() => setZoomMode((m) => (m === 'fit' ? '100' : 'fit'))}
                    className="h-7 px-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1"
                  >
                    {zoomMode === 'fit' ? <ZoomIn size={13} /> : <Maximize2 size={13} />}
                    <span>{zoomMode === 'fit' ? '100%' : t.fitScreen}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPrint?.(sheet, modalLang)}
                  className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Printer size={13} />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportIqsDetailExcel({ lineCode: sheet.line_code, sheets: [sheet], defectCodes })}
                  className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Download size={13} />
                  <span>Excel</span>
                </button>
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(sheet)}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1"
                  >
                    <Pencil size={12} />
                    <span>{t.editSheet}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable A4 Viewport (Scaled identically on Mobile & Desktop) */}
        <div ref={viewportRef} className="flex-1 overflow-auto p-2.5 sm:p-5">
          {loading ? (
            <div className="max-w-[794px] mx-auto bg-white rounded-lg border border-slate-300 p-12 text-center text-sm text-slate-500">
              {t.loadingPaper}
            </div>
          ) : sheet ? (
            <div
              className="mx-auto"
              style={{
                width: `${Math.round(A4_WIDTH_PX * activeScale)}px`,
                height: `${Math.round(paperHeight * activeScale)}px`,
              }}
            >
              <div
                ref={paperRef}
                style={{
                  width: `${A4_WIDTH_PX}px`,
                  transform: `scale(${activeScale})`,
                  transformOrigin: 'top left',
                }}
                className="bg-white text-black border border-slate-300 shadow-lg p-6 text-[11px] leading-snug"
              >
                {/* Header Box */}
                <div className="flex items-stretch border-2 border-black">
                  <div className="px-4 py-2 border-r border-black flex items-center font-black italic text-3xl text-[#d3151c]">
                    SCAN
                  </div>
                  <div className="flex-1 px-3 py-2 flex flex-col justify-center">
                    <div className="font-bold text-base">{t.pageSubtitle}</div>
                    <div className="text-xs text-slate-700">{lineMeta.label[modalLang] || lineMeta.label.th}</div>
                  </div>
                  <div className="px-3 py-2 border-l border-black flex flex-col justify-center text-right">
                    <span className="text-[10px] text-slate-600">{t.docNo}</span>
                    <span className="font-mono font-bold text-sm">{sheet.doc_no || lineMeta.docNo}</span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-4 border border-t-0 border-black mb-3 text-xs">
                  <div className="px-2.5 py-1.5 border-r border-b border-slate-500">
                    <span className="block text-[10px] text-slate-600">{t.prodDate}</span>
                    <strong className="font-mono">{sheet.prod_date}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 border-r border-b border-slate-500">
                    <span className="block text-[10px] text-slate-600">{t.shift} / {t.sheetNo}</span>
                    <strong className="font-mono">
                      {sheet.shift === 'NIGHT' ? t.shiftNightShort : t.shiftDayShort} · #{sheet.sheet_no}
                    </strong>
                  </div>
                  <div className="px-2.5 py-1.5 border-r border-b border-slate-500">
                    <span className="block text-[10px] text-slate-600">{t.modelNo}</span>
                    <strong className="font-mono">{sheet.model_no || '–'}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 border-b border-slate-500">
                    <span className="block text-[10px] text-slate-600">{t.poNo}</span>
                    <strong className="font-mono">{sheet.po_no || '–'}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 border-r border-slate-500 col-span-3">
                    <span className="block text-[10px] text-slate-600">{t.inspectors}</span>
                    <strong>{sheet.inspectors || '–'}</strong>
                  </div>
                  <div className="px-2.5 py-1.5">
                    <span className="block text-[10px] text-slate-600">{t.totalInspected} / NG / %</span>
                    <strong className="font-mono">{totalQty} / {totalDef} / {totalPct}</strong>
                  </div>
                </div>

                {/* 11-Row Hourly Paper Table */}
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-200">
                      <th className="border border-slate-500 px-2 py-1.5 text-center w-9">{t.thNo}</th>
                      <th className="border border-slate-500 px-2 py-1.5 text-left w-28">{t.thTime}</th>
                      <th className="border border-slate-500 px-2 py-1.5 text-right w-20">{t.thQty}</th>
                      <th className="border border-slate-500 px-2 py-1.5 text-left">{t.thDefects}</th>
                      <th className="border border-slate-500 px-2 py-1.5 text-right w-16">{t.thDefTotal}</th>
                      <th className="border border-slate-500 px-2 py-1.5 text-right w-16">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sheet.slots || []).map((sl, i) => {
                      const q = Number(sl.qty_inspected || 0);
                      const d = Number(sl.defect_total || 0);
                      const p = q > 0 ? (d / q) * 100 : null;
                      const over = p !== null && p > warnPct;
                      const entries = Object.entries(sl.defects || {}).filter(([, v]) => Number(v) > 0);

                      return (
                        <tr key={sl.slot_index ?? i}>
                          <td className="border border-slate-500 px-2 py-1 text-center font-mono">{i + 1}</td>
                          <td className="border border-slate-500 px-2 py-1 font-mono whitespace-nowrap">{sl.slot_label}</td>
                          <td className="border border-slate-500 px-2 py-1 text-right font-mono">{q > 0 ? q : '–'}</td>
                          <td className="border border-slate-500 px-2 py-1">
                            {entries.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {entries.map(([code, cnt]) => (
                                  <span
                                    key={code}
                                    title={resolveCodeLabel(code, codeMap, otherMap, modalLang)}
                                    className="inline-block border border-slate-500 rounded px-1.5 py-0.5 font-mono text-[10px]"
                                  >
                                    <b>{code}</b>×{cnt}
                                  </span>
                                ))}
                              </div>
                            ) : '–'}
                            {(sl.loc_03 || sl.loc_04) && (
                              <div className="text-[10px] text-slate-700 mt-0.5">
                                {sl.loc_03 ? `03: ${sl.loc_03}` : ''} {sl.loc_04 ? `| 04: ${sl.loc_04}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-500 px-2 py-1 text-right font-mono">{d > 0 ? d : '–'}</td>
                          <td className={`border border-slate-500 px-2 py-1 text-right font-mono ${over ? 'font-bold text-red-700 bg-red-100' : ''}`}>
                            {p !== null ? `${p.toFixed(1)}%` : '–'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200 font-bold">
                      <td className="border border-slate-500 px-2 py-1.5" colSpan={2}>{t.totalRow}</td>
                      <td className="border border-slate-500 px-2 py-1.5 text-right font-mono">{totalQty}</td>
                      <td className="border border-slate-500 px-2 py-1.5"></td>
                      <td className="border border-slate-500 px-2 py-1.5 text-right font-mono">{totalDef}</td>
                      <td className="border border-slate-500 px-2 py-1.5 text-right font-mono">{totalPct}</td>
                    </tr>
                  </tfoot>
                </table>

                {/* Defect Breakdown Table */}
                {breakdownList.length > 0 && (
                  <div className="mt-4">
                    <div className="font-bold text-xs mb-1.5">{t.defectDetailPrint}</div>
                    <table className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-500 px-2 py-1 text-left w-20">{t.masterCode}</th>
                          <th className="border border-slate-500 px-2 py-1 text-left">{t.thDefects}</th>
                          <th className="border border-slate-500 px-2 py-1 text-right w-20">{t.thDefTotal}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {breakdownList.map(([code, count]) => (
                          <tr key={code}>
                            <td className="border border-slate-500 px-2 py-1 font-mono font-bold">{code}</td>
                            <td className="border border-slate-500 px-2 py-1">{resolveCodeLabel(code, codeMap, otherMap, modalLang)}</td>
                            <td className="border border-slate-500 px-2 py-1 text-right font-mono">{count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
