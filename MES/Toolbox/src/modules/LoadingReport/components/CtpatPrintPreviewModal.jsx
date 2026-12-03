import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Printer, X } from 'lucide-react';
import { loadingReportApi } from '../../../shared/services/loadingApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';

/**
 * Official A4 C-TPAT Container Loading Report Preview Modal.
 * Renders the exact legacy page/loadingReport/print_report.php inside an isolated iframe
 * so the printed paper matches the official accounting/customs/C-TPAT form 100%.
 */
export default function CtpatPrintPreviewModal({ reportId, soId, initialBundle = null, onClose }) {
  const toast = useToast();
  const iframeRef = useRef(null);
  const [bundle, setBundle] = useState(initialBundle);
  const [loading, setLoading] = useState(!initialBundle && !reportId);

  useEffect(() => {
    if (initialBundle) return;
    let active = true;
    setLoading(true);
    loadingReportApi
      .getReportDetail({ report_id: reportId || 0, so_id: soId || 0 })
      .then((res) => {
        if (active) setBundle(res.data || null);
      })
      .catch((err) => {
        if (active) toast.error(err.message || 'ไม่สามารถโหลดข้อมูลรายงานพิมพ์ได้');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId, soId, initialBundle, toast]);

  const header = bundle?.header || {};
  const resolvedReportId = reportId || header.report_id || header.id || 0;
  const displayContainer = header.report_container || header.master_container || '-';

  const officialPrintUrl = useMemo(() => {
    if (!resolvedReportId) return '';
    const legacyBase = (import.meta.env.BASE_URL || '/iot-toolbox/sandbox-b9/Toolbox/').replace(/\/Toolbox\/?$/, '/MES/MES');
    const refHash = btoa(`SNC-${resolvedReportId}`);
    return `${legacyBase}/page/loadingReport/print_report.php?ref=${encodeURIComponent(refHash)}`;
  }, [resolvedReportId]);

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    } else if (officialPrintUrl) {
      window.open(officialPrintUrl, '_blank');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm">
      <div className="print:hidden flex items-center justify-between border-b border-slate-700 bg-slate-900 px-5 py-3 text-white">
        <div>
          <h3 className="text-sm font-bold">รายงานตรวจสอบตู้คอนเทนเนอร์ (Official C-TPAT Report)</h3>
          <p className="text-xs text-slate-400">
            PO: {header.po_number || '-'} · Container: {displayContainer}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {officialPrintUrl && (
            <a
              href={officialPrintUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <ExternalLink className="h-4 w-4" />
              <span>เปิดหน้าเต็ม</span>
            </a>
          )}
          <button
            type="button"
            disabled={loading || !officialPrintUrl}
            onClick={handlePrint}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์ / Save PDF (A4)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            aria-label="ปิดหน้าต่างพิมพ์"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden bg-[#525659]">
        {loading ? (
          <div className="mx-auto mt-8 max-w-4xl rounded-xl bg-white p-10 text-center text-sm text-slate-600">
            กำลังโหลดเอกสารทางการสำหรับพิมพ์...
          </div>
        ) : !officialPrintUrl ? (
          <div className="mx-auto mt-8 max-w-4xl rounded-xl bg-white p-10 text-center text-sm text-red-600">
            ไม่พบข้อมูลรายงาน C-TPAT (กรุณาบันทึกรายงานก่อนพิมพ์)
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            title={`C-TPAT Report #${resolvedReportId}`}
            src={officialPrintUrl}
            className="h-full w-full border-0"
          />
        )}
      </div>
    </div>
  );
}
