import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Download,
  GitBranch,
  Search,
  ShieldCheck,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { productionApi } from '../../../shared/services/productionApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';

/**
 * Phase 2 (P2-04): IATF 16949 RM-to-FG Lot Genealogy & Traceability Tree.
 * Single search input supporting FG Lot No, RM Serial Tag, RM Lot / PO, or SAP Order No.
 */
export default function TraceabilityTreeTab() {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMsg, setSchemaMsg] = useState('');
  const [result, setResult] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    productionApi
      .getRecentGenealogy(25)
      .then((res) => {
        if (res?.data?.schema_ready === false) {
          setSchemaReady(false);
          setSchemaMsg(res?.message || 'ยังไม่ได้รัน Phase 2 Migration');
        } else {
          setRecent(res?.data?.recent || []);
        }
      })
      .catch(() => {});
  }, []);

  const handleSearch = async (e, overrideQ = null) => {
    if (e) e.preventDefault();
    const q = (overrideQ !== null ? overrideQ : query).trim();
    if (!q) return;
    if (overrideQ !== null) setQuery(q);
    setLoading(true);
    try {
      const res = await productionApi.traceGenealogy(q);
      const d = res?.data || {};
      if (d.schema_ready === false) {
        setSchemaReady(false);
        setSchemaMsg(res?.message || 'ยังไม่ได้รัน Phase 2 Migration');
        return;
      }
      setResult(d);
    } catch (err) {
      toast.error(err?.message || 'ค้นหา Traceability ไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleExportRecall = () => {
    if (!result) return;
    const wb = XLSX.utils.book_new();
    const backRows = (result.backward || []).map((r) => ({
      FG_Lot: r.fg_lot_no,
      SAP_Order: r.sap_order_no || '',
      FG_SAP: r.fg_sap_no || '',
      RM_Serial_Tag: r.rm_serial_tag || '',
      RM_Lot: r.rm_lot_no || '',
      RM_PO: r.rm_po_number || '',
      RM_SAP: r.rm_sap_no || '',
      Consumed_Qty: r.consumed_qty,
      Machine: r.machine_code || '',
      Operator: r.operator_name || '',
      Timestamp: r.created_at,
    }));
    const fwdRows = (result.forward || []).map((r) => ({
      RM_Serial_Tag: r.rm_serial_tag || '',
      RM_Lot: r.rm_lot_no || '',
      FG_Lot: r.fg_lot_no,
      SAP_Order: r.sap_order_no || '',
      FG_SAP: r.fg_sap_no || '',
      Consumed_Qty: r.consumed_qty,
      Machine: r.machine_code || '',
      Operator: r.operator_name || '',
      Timestamp: r.created_at,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(backRows.length ? backRows : [{ Info: 'No backward rows' }]), 'Backward_FG_to_RM');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fwdRows.length ? fwdRows : [{ Info: 'No forward rows' }]), 'Forward_RM_to_FG');
    XLSX.writeFile(wb, `Traceability_Recall_${result.query || 'Report'}.xlsx`);
  };

  if (!schemaReady) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-sm">
          <div className="font-bold text-amber-900 dark:text-amber-200">รอการรัน Phase 2 Database Migration</div>
          <p className="text-amber-800 dark:text-amber-300 mt-1">{schemaMsg}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search Box */}
      <form
        onSubmit={handleSearch}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="สแกนหรือพิมพ์เลขกล่อง FG Lot / RM Serial Tag / PO Number / SAP Order..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
        >
          <GitBranch className="w-4 h-4" />
          {loading ? 'กำลังสืบค้น...' : 'สืบค้นย้อนกลับ / ไปข้างหน้า'}
        </button>
        {result && (
          <button
            type="button"
            onClick={handleExportRecall}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Recall (.xlsx)
          </button>
        )}
      </form>

      {/* Traceability Results */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Backward Trace: FG -> RM */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-blue-600" />
                Backward Trace (FG Lot → วัตถุดิบต้นทาง)
              </h3>
              <span className="text-xs font-semibold text-slate-500">{(result.backward || []).length} รายการ</span>
            </div>
            {(result.backward || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">ไม่พบประวัติผูกวัตถุดิบสำหรับ FG Lot / Order นี้</p>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {result.backward.map((r) => (
                  <div key={r.genealogy_id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-blue-600 dark:text-blue-400">FG Lot: {r.fg_lot_no}</span>
                      <span className="font-mono text-slate-500">{r.sap_order_no || r.job_no || '-'}</span>
                    </div>
                    <div>
                      RM Tag: <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{r.rm_serial_tag || '-'}</span>
                      {' · '}RM Lot/PO: <span className="font-mono">{r.rm_lot_no || r.rm_po_number || '-'}</span>
                    </div>
                    <div className="text-slate-500">
                      RM SAP: {r.rm_sap_no} ({r.rm_part_no}) · ใช้ไป {Number(r.consumed_qty).toLocaleString()} · เครื่อง: {r.machine_code || '-'} · ผู้ผลิต: {r.operator_name || '-'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Forward Trace: RM -> FG */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-emerald-600" />
                Forward Trace (RM Tag/Lot → กล่อง FG ที่ผลิตได้)
              </h3>
              <span className="text-xs font-semibold text-slate-500">{(result.forward || []).length} รายการ</span>
            </div>
            {(result.forward || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">ไม่พบกล่อง FG ที่ใช้วัตถุดิบ Tag/Lot นี้</p>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {result.forward.map((r) => (
                  <div key={r.genealogy_id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-emerald-600 dark:text-emerald-400">RM Tag: {r.rm_serial_tag || r.rm_lot_no}</span>
                      <span className="font-mono text-slate-500">{r.machine_code || '-'}</span>
                    </div>
                    <div>
                      ผลิตเป็น FG Lot: <span className="font-mono font-bold text-blue-600">{r.fg_lot_no}</span> ({r.fg_sap_no})
                    </div>
                    <div className="text-slate-500">
                      SAP Order: {r.sap_order_no || '-'} · ปริมาณ: {Number(r.consumed_qty).toLocaleString()} · ผู้ผลิต: {r.operator_name || '-'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quality & Ledger Panel (FPI + NCR + Stock Txns) */}
          <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              หลักฐานคุณภาพและสมุดบัญชีสต็อก (FPI / QMS NCR / Stock Ledger)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                <div className="font-bold mb-1.5">ผลตรวจชิ้นงานแรก (FPI): {(result.fpi_logs || []).length} รายการ</div>
                {(result.fpi_logs || []).map((f) => (
                  <div key={f.fpi_id} className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                    <span>{f.inspector_name} ({f.machine_code || '-'})</span>
                    <span className={`font-bold ${f.result === 'PASS' ? 'text-emerald-600' : 'text-rose-600'}`}>{f.result}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                <div className="font-bold mb-1.5">ใบแจ้งงานเสีย QMS NCR: {(result.ncr_cases || []).length} รายการ</div>
                {(result.ncr_cases || []).map((n) => (
                  <div key={n.case_id} className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                    <span className="font-mono font-semibold">{n.car_no} ({n.current_status})</span>
                    <span className="text-rose-600 font-semibold">{n.defect_type}: {Number(n.defect_qty)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent Links Quick-Pick */}
      {!result && recent.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">รายการผูก RM-to-FG ล่าสุด (คลิกเพื่อสืบค้นทันที)</div>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <button
                key={r.genealogy_id}
                type="button"
                onClick={() => handleSearch(null, r.fg_lot_no)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs font-mono cursor-pointer"
              >
                {r.fg_lot_no} ← {r.rm_serial_tag || r.rm_lot_no}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
