import React from 'react';
import { IQS_TEXT, LINE_META, getDefectName } from '../utils/iqsI18n';

function resolveCodeLabel(code, codeMap, otherMap, lang) {
  if (codeMap[code]) return getDefectName(codeMap[code], lang);
  if (otherMap[code]) return otherMap[code];
  return code;
}

export default function IqsPrintView({ sheets = [], defectCodes = [], lang = 'th' }) {
  if (!sheets.length) return null;

  const t = IQS_TEXT[lang] || IQS_TEXT.th;
  const codeMap = {};
  defectCodes.forEach((c) => {
    codeMap[c.defect_code] = c;
  });

  const nowStr = new Date().toLocaleString(lang === 'zh' ? 'zh-CN' : lang === 'en' ? 'en-GB' : 'th-TH');

  return (
    <div id="iqsPrintRoot" className="hidden print:block text-black bg-white">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          body * { visibility: hidden !important; }
          #iqsPrintRoot, #iqsPrintRoot * { visibility: visible !important; }
          #iqsPrintRoot {
            position: fixed !important;
            inset: 0 !important;
            display: block !important;
            background: #fff !important;
            color: #000 !important;
            padding: 0 !important;
            z-index: 99999 !important;
          }
          .iqs-print-page {
            page-break-after: always;
            break-after: page;
            font-size: 9.5pt;
            line-height: 1.3;
          }
          .iqs-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {sheets.map((sheet, sIdx) => {
        const lineMeta = LINE_META[sheet.line_code] || LINE_META.ASSEMBLY;
        const otherMap = {};
        (sheet.other_notes || []).forEach((o) => {
          if (o?.code && o?.name) otherMap[o.code] = o.name;
        });

        const totalQty = Number(sheet.total_inspected || 0);
        const totalDef = Number(sheet.total_defects || 0);
        const totalPct = totalQty > 0 ? ((totalDef / totalQty) * 100).toFixed(1) + '%' : '–';
        const warnPct = Number(sheet.warn_pct ?? 3);

        const defectBreakdownMap = {};
        (sheet.slots || []).forEach((sl) => {
          Object.entries(sl.defects || {}).forEach(([code, qty]) => {
            const n = Number(qty || 0);
            if (n > 0) defectBreakdownMap[code] = (defectBreakdownMap[code] || 0) + n;
          });
        });
        const breakdownList = Object.entries(defectBreakdownMap).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

        return (
          <div key={`${sheet.prod_date}-${sheet.shift}-${sheet.sheet_no}-${sIdx}`} className="iqs-print-page">
            {/* Header Box */}
            <div className="flex items-stretch border border-black">
              <div className="px-3 py-1.5 border-r border-black flex items-center font-black italic text-2xl text-[#d3151c]">
                SCAN
              </div>
              <div className="flex-1 px-3 py-1.5 flex flex-col justify-center">
                <div className="font-bold text-sm">{t.pageSubtitle}</div>
                <div className="text-xs text-slate-700">{lineMeta.label[lang] || lineMeta.label.th}</div>
              </div>
              <div className="px-3 py-1.5 border-l border-black flex flex-col justify-center text-right">
                <span className="text-[9px] text-slate-600">{t.docNo}</span>
                <span className="font-mono font-bold text-xs">{sheet.doc_no || lineMeta.docNo}</span>
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-4 border border-t-0 border-black mb-2 text-xs">
              <div className="px-2 py-1 border-r border-b border-slate-500">
                <span className="block text-[9px] text-slate-600">{t.prodDate}</span>
                <strong className="font-mono">{sheet.prod_date}</strong>
              </div>
              <div className="px-2 py-1 border-r border-b border-slate-500">
                <span className="block text-[9px] text-slate-600">{t.shift} / {t.sheetNo}</span>
                <strong className="font-mono">
                  {sheet.shift === 'NIGHT' ? t.shiftNightShort : t.shiftDayShort} · #{sheet.sheet_no}
                </strong>
              </div>
              <div className="px-2 py-1 border-r border-b border-slate-500">
                <span className="block text-[9px] text-slate-600">{t.modelNo}</span>
                <strong className="font-mono">{sheet.model_no || '–'}</strong>
              </div>
              <div className="px-2 py-1 border-b border-slate-500">
                <span className="block text-[9px] text-slate-600">{t.poNo}</span>
                <strong className="font-mono">{sheet.po_no || '–'}</strong>
              </div>
              <div className="px-2 py-1 border-r border-slate-500 col-span-3">
                <span className="block text-[9px] text-slate-600">{t.inspectors}</span>
                <strong>{sheet.inspectors || '–'}</strong>
              </div>
              <div className="px-2 py-1">
                <span className="block text-[9px] text-slate-600">{t.totalInspected} / NG / %</span>
                <strong className="font-mono">{totalQty} / {totalDef} / {totalPct}</strong>
              </div>
            </div>

            {/* Hourly Table */}
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-200">
                  <th className="border border-slate-500 px-1.5 py-1 text-center w-8">{t.thNo}</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-left w-24">{t.thTime}</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-right w-16">{t.thQty}</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-left">{t.thDefects}</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-right w-14">{t.thDefTotal}</th>
                  <th className="border border-slate-500 px-1.5 py-1 text-right w-14">%</th>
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
                      <td className="border border-slate-500 px-1.5 py-1 text-center font-mono">{i + 1}</td>
                      <td className="border border-slate-500 px-1.5 py-1 font-mono whitespace-nowrap">{sl.slot_label}</td>
                      <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">{q > 0 ? q : '–'}</td>
                      <td className="border border-slate-500 px-1.5 py-1">
                        {entries.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {entries.map(([code, cnt]) => (
                              <span key={code} className="inline-block border border-slate-500 rounded px-1 font-mono text-[9px]">
                                <b>{code}</b>×{cnt}
                              </span>
                            ))}
                          </div>
                        ) : '–'}
                        {(sl.loc_03 || sl.loc_04) && (
                          <div className="text-[8.5px] text-slate-700 mt-0.5">
                            {sl.loc_03 ? `03: ${sl.loc_03}` : ''} {sl.loc_04 ? `| 04: ${sl.loc_04}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">{d > 0 ? d : '–'}</td>
                      <td className={`border border-slate-500 px-1.5 py-1 text-right font-mono ${over ? 'font-bold text-red-700 bg-red-100' : ''}`}>
                        {p !== null ? p.toFixed(1) + '%' : '–'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200 font-bold">
                  <td className="border border-slate-500 px-1.5 py-1" colSpan={2}>{t.totalRow}</td>
                  <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">{totalQty}</td>
                  <td className="border border-slate-500 px-1.5 py-1"></td>
                  <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">{totalDef}</td>
                  <td className="border border-slate-500 px-1.5 py-1 text-right font-mono">{totalPct}</td>
                </tr>
              </tfoot>
            </table>

            {/* Breakdown Table */}
            {breakdownList.length > 0 && (
              <div className="mt-2">
                <div className="font-bold text-[10px] mb-1">{t.defectDetailPrint}</div>
                <table className="w-full border-collapse text-[9.5px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-500 px-1.5 py-0.5 text-left w-16">{t.masterCode}</th>
                      <th className="border border-slate-500 px-1.5 py-0.5 text-left">{t.thDefects}</th>
                      <th className="border border-slate-500 px-1.5 py-0.5 text-right w-16">{t.thDefTotal}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakdownList.map(([code, count]) => (
                      <tr key={code}>
                        <td className="border border-slate-500 px-1.5 py-0.5 font-mono font-bold">{code}</td>
                        <td className="border border-slate-500 px-1.5 py-0.5">{resolveCodeLabel(code, codeMap, otherMap, lang)}</td>
                        <td className="border border-slate-500 px-1.5 py-0.5 text-right font-mono">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-1.5 text-[8.5px] text-slate-600 text-right">
              {t.printedAt}: {nowStr}
            </div>
          </div>
        );
      })}
    </div>
  );
}
