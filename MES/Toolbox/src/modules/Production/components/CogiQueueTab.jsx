import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackageX,
  Play,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { productionApi } from '../../../shared/services/productionApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';

const STATUS_BADGE = {
  OPEN: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  RESOLVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  CANCELLED: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * Phase 2 (P2-03): SAP COGI Equivalent — Backflush Shortage Error Queue UI.
 * Allows Store/Planner to monitor RM shortages, reprocess when stock is received, or cancel with reason.
 */
export default function CogiQueueTab({ isOffline }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMsg, setSchemaMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ open_count: 0, resolved_count: 0, cancelled_count: 0 });
  const [backflushMode, setBackflushMode] = useState('COGI_QUEUE');
  const [selectedIds, setSelectedIds] = useState([]);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await productionApi.getCogiQueue({ status: statusFilter, search });
      const d = res?.data || {};
      if (d.schema_ready === false) {
        setSchemaReady(false);
        setSchemaMsg(res?.message || 'ยังไม่ได้รัน Phase 2 Migration');
        return;
      }
      setSchemaReady(true);
      setItems(d.items || []);
      setSummary(d.summary || { open_count: 0, resolved_count: 0, cancelled_count: 0 });
      setBackflushMode(d.backflush_mode || 'COGI_QUEUE');
      setSelectedIds([]);
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถโหลดคิว COGI ได้');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, toast]);

  useEffect(() => {
    const t = setTimeout(loadQueue, 250);
    return () => clearTimeout(t);
  }, [loadQueue]);

  const handleReprocess = async (cogiId) => {
    setBusyId(cogiId);
    try {
      const res = await productionApi.reprocessCogi(cogiId);
      toast.success(res?.message || 'ตัดสต็อกซ้ำสำเร็จ');
      await loadQueue();
    } catch (err) {
      toast.error(err?.message || 'ตัดสต็อกซ้ำไม่สำเร็จ (สต็อกอาจยังไม่พอ)');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchReprocess = async () => {
    if (!selectedIds.length) return;
    setBusyId('BATCH');
    try {
      const res = await productionApi.batchReprocessCogi(selectedIds);
      toast.success(res?.message || 'Batch Reprocess เสร็จสิ้น');
      await loadQueue();
    } catch (err) {
      toast.error(err?.message || 'Batch Reprocess ไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (cogiId) => {
    const reason = window.prompt('กรุณาระบุเหตุผลการยกเลิกรายการ COGI (บังคับสำหรับ Audit):');
    if (!reason || !reason.trim()) return;
    setBusyId(cogiId);
    try {
      const res = await productionApi.cancelCogi(cogiId, reason.trim());
      toast.success(res?.message || 'ยกเลิกรายการแล้ว');
      await loadQueue();
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถยกเลิกรายการได้');
    } finally {
      setBusyId(null);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const readyOpenIds = items.filter((i) => i.status === 'OPEN' && Number(i.can_reprocess_now) === 1).map((i) => i.cogi_id);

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
      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">ค้างตัดสต็อก (OPEN)</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{summary.open_count}</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">ตัดสต็อกซ้ำสำเร็จ (RESOLVED)</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{summary.resolved_count}</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">ยกเลิกแล้ว (CANCELLED)</div>
          <div className="text-2xl font-bold text-slate-600 dark:text-slate-300 mt-1">{summary.cancelled_count}</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">โหมด Backflush ปัจจุบัน</div>
          <div className="text-sm font-bold text-blue-600 dark:text-blue-400 mt-2">{backflushMode}</div>
        </div>
      </div>

      {/* Filter & Actions */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {['OPEN', 'RESOLVED', 'CANCELLED', 'ALL'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  statusFilter === st
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหา SAP No, Order, Lot..."
                className="min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {readyOpenIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(readyOpenIds)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                เลือกที่พร้อมตัดทั้งหมด ({readyOpenIds.length})
              </button>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={isOffline || busyId === 'BATCH'}
                onClick={handleBatchReprocess}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                ตัดสต็อกซ้ำที่เลือก ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={loadQueue}
              disabled={loading}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              รีเฟรช
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-2 w-8"></th>
                <th className="py-2.5 px-2">COGI / TXN</th>
                <th className="py-2.5 px-2">SAP Order / FG</th>
                <th className="py-2.5 px-2">วัตถุดิบที่ขาด (RM)</th>
                <th className="py-2.5 px-2">คลัง Issue</th>
                <th className="py-2.5 px-2 text-right">ต้องการ</th>
                <th className="py-2.5 px-2 text-right">คงเหลือปัจจุบัน</th>
                <th className="py-2.5 px-2">สถานะ</th>
                <th className="py-2.5 px-2 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    <PackageX className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    ไม่พบรายการในคิว COGI
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const canNow = Number(row.can_reprocess_now) === 1;
                  return (
                    <tr key={row.cogi_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-2">
                        {row.status === 'OPEN' && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(row.cogi_id)}
                            onChange={() => toggleSelect(row.cogi_id)}
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono">
                        <div className="font-bold">#{row.cogi_id}</div>
                        <div className="text-[11px] text-slate-400">TXN #{row.parent_transaction_id}</div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-semibold">{row.sap_order_no || row.lot_no || '-'}</div>
                        <div className="text-[11px] text-slate-500">FG: {row.fg_sap_no || row.fg_item_id}</div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-rose-700 dark:text-rose-400">{row.rm_sap_no || row.component_item_id}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]">{row.rm_part_no || row.rm_description}</div>
                      </td>
                      <td className="py-2.5 px-2">{row.issue_location_name || `#${row.issue_location_id}`}</td>
                      <td className="py-2.5 px-2 text-right font-mono font-semibold">{Number(row.required_qty).toLocaleString()}</td>
                      <td className={`py-2.5 px-2 text-right font-mono font-semibold ${canNow ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {Number(row.current_unrestricted_qty).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_BADGE[row.status] || ''}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right space-x-1 whitespace-nowrap">
                        {row.status === 'OPEN' && (
                          <>
                            <button
                              type="button"
                              disabled={isOffline || busyId === row.cogi_id}
                              onClick={() => handleReprocess(row.cogi_id)}
                              className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                canNow
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Reprocess
                            </button>
                            <button
                              type="button"
                              disabled={isOffline || busyId === row.cogi_id}
                              onClick={() => handleCancel(row.cogi_id)}
                              className="min-h-[34px] inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              ยกเลิก
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
