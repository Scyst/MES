import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Layers,
  ListFilter,
  PackageX,
  Play,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { productionApi } from '../../../shared/services/productionApi';
import { useConfirm, useToast } from '../../../shared/contexts/FeedbackContext';

const STATUS_BADGE = {
  OPEN: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  RESOLVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  CANCELLED: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * SAP COGI Equivalent — Backflush Shortage Error Queue & Bottleneck Cockpit.
 * Features location breakdown, SKU grouping, batch reprocess, override location, and audited cleanup.
 */
export default function CogiQueueTab({ isOffline }) {
  const toast = useToast();
  const confirmDialog = useConfirm();
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMsg, setSchemaMsg] = useState('');
  const [viewMode, setViewMode] = useState('sku_summary'); // 'sku_summary' | 'list'
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [locationId, setLocationId] = useState('');
  const [onlyReady, setOnlyReady] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [skuRows, setSkuRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 100, total: 0, total_pages: 1 });
  const [locationBreakdown, setLocationBreakdown] = useState([]);
  const [locations, setLocations] = useState([]);
  const [summary, setSummary] = useState({
    open_count: 0,
    resolved_count: 0,
    cancelled_count: 0,
    ready_total_count: 0,
    blocked_negative_count: 0,
    reversed_parent_count: 0,
  });
  const [backflushMode, setBackflushMode] = useState('COGI_QUEUE');
  const [selectedIds, setSelectedIds] = useState([]);
  const [overrideLocByRow, setOverrideLocByRow] = useState({});

  // Cancel / Batch Cleanup Modal state (replaces window.prompt)
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cleanupLocId, setCleanupLocId] = useState('');
  const [cleanupBeforeDate, setCleanupBeforeDate] = useState(() => new Date().toISOString().slice(0, 10));

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const listRes = await productionApi.getCogiQueue({
        status: statusFilter,
        location_id: locationId || undefined,
        only_ready: onlyReady ? '1' : undefined,
        search: search || undefined,
        page,
        limit: 100,
      });
      const d = listRes?.data || {};
      if (d.schema_ready === false) {
        setSchemaReady(false);
        setSchemaMsg(listRes?.message || 'ยังไม่ได้รัน Phase 2 Migration');
        return;
      }
      setSchemaReady(true);
      setItems(d.items || []);
      setPagination(d.pagination || { page: 1, limit: 100, total: 0, total_pages: 1 });
      setLocationBreakdown(d.location_breakdown || []);
      setLocations(d.locations || []);
      setSummary(d.summary || {});
      setBackflushMode(d.backflush_mode || 'COGI_QUEUE');
      setSelectedIds([]);

      if (viewMode === 'sku_summary') {
        const skuRes = await productionApi.getCogiSkuSummary({
          location_id: locationId || undefined,
          search: search || undefined,
          limit: 250,
        });
        setSkuRows(skuRes?.data?.skus || []);
      }
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถโหลดคิว COGI ได้');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, locationId, onlyReady, search, page, viewMode, toast]);

  useEffect(() => {
    const t = setTimeout(loadData, 250);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleReprocess = async (cogiId) => {
    setBusyId(cogiId);
    try {
      const overrideLoc = overrideLocByRow[cogiId] ? Number(overrideLocByRow[cogiId]) : null;
      const res = await productionApi.reprocessCogi(cogiId, overrideLoc);
      toast.success(res?.message || 'ตัดสต็อกซ้ำสำเร็จ');
      await loadData();
    } catch (err) {
      toast.error(err?.message || 'ตัดสต็อกซ้ำไม่สำเร็จ (สต็อกอาจยังไม่พอ)');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchReprocessSelected = async () => {
    if (!selectedIds.length) return;
    setBusyId('BATCH');
    try {
      const res = await productionApi.batchReprocessCogi(selectedIds);
      toast.success(res?.message || 'Batch Reprocess เสร็จสิ้น');
      await loadData();
    } catch (err) {
      toast.error(err?.message || 'Batch Reprocess ไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchReprocessAllReady = async () => {
    const ok = await confirmDialog({
      title: 'ตัดสต็อกซ้ำที่พร้อมทั้งหมด (Auto Batch Reprocess)',
      message: `ยืนยันตัดสต็อกซ้ำรายการที่พร้อมทันที${locationId ? ' ในคลังที่เลือก' : ''} (สูงสุด 200 รายการต่อรอบ)?`,
      confirmLabel: 'เริ่มตัดสต็อกซ้ำ',
    });
    if (!ok) return;
    setBusyId('BATCH_READY');
    try {
      const res = await productionApi.batchReprocessReadyCogi({
        location_id: locationId ? Number(locationId) : undefined,
        limit: 200,
      });
      toast.success(res?.message || 'ดำเนินการเรียบร้อย');
      await loadData();
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถตัดสต็อกซ้ำแบบกลุ่มได้');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancelSubmit = async (e) => {
    e.preventDefault();
    const reason = cancelReason.trim();
    if (reason.length < 5) {
      toast.warning('กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษรสำหรับ Audit Trail');
      return;
    }
    setBusyId('CANCEL_MODAL');
    try {
      let res;
      if (cancelModal.mode === 'single') {
        res = await productionApi.cancelCogi(cancelModal.cogiId, reason);
      } else if (cancelModal.mode === 'selected') {
        res = await productionApi.batchCancelCogi({
          mode: 'selected',
          cogi_ids: selectedIds,
          reason,
        });
      } else if (cancelModal.mode === 'reversed_parents') {
        res = await productionApi.batchCancelCogi({
          mode: 'reversed_parents',
          reason,
        });
      } else if (cancelModal.mode === 'by_location_before_date') {
        if (!cleanupLocId || !cleanupBeforeDate) {
          toast.warning('กรุณาเลือกคลังและวันที่ตัดยอด');
          setBusyId(null);
          return;
        }
        res = await productionApi.batchCancelCogi({
          mode: 'by_location_before_date',
          location_id: Number(cleanupLocId),
          before_date: cleanupBeforeDate,
          reason,
        });
      }
      toast.success(res?.message || 'ยกเลิกรายการ COGI สำเร็จ');
      setCancelModal(null);
      setCancelReason('');
      await loadData();
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถยกเลิกรายการ COGI ได้');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportExcel = () => {
    if (viewMode === 'sku_summary' && skuRows.length > 0) {
      const out = skuRows.map((r, i) => ({
        'ลำดับ': i + 1,
        'คลัง Issue': r.issue_location_name,
        'SAP No (RM)': r.rm_sap_no,
        'Part No': r.rm_part_no,
        'รายละเอียด': r.rm_description,
        'จำนวนแถว COGI ค้าง': Number(r.open_rows_count || 0),
        'ยอดต้องการสะสม': Number(r.total_required_qty || 0),
        'คงเหลือในคลัง MES': Number(r.current_unrestricted_qty || 0),
        'คงเหลือใน SAP (MB52)': Number(r.sap_stock_qty || 0),
        'ส่วนต่างที่ขาด': Number(r.net_shortage_qty || 0),
      }));
      const ws = XLSX.utils.json_to_sheet(out);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'COGI_SKU_Bottlenecks');
      XLSX.writeFile(wb, `COGI_SKU_Bottlenecks_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } else if (items.length > 0) {
      const out = items.map((r) => ({
        'COGI ID': r.cogi_id,
        'TXN ID': r.parent_transaction_id,
        'SAP Order': r.sap_order_no || '',
        'FG SAP No': r.fg_sap_no || '',
        'RM SAP No': r.rm_sap_no || '',
        'RM Part No': r.rm_part_no || '',
        'คลัง Issue': r.issue_location_name || r.issue_location_id,
        'ต้องการ': Number(r.required_qty || 0),
        'คงเหลือปัจจุบัน': Number(r.current_unrestricted_qty || 0),
        'สถานะ': r.status,
        'วันที่เกิด': r.created_at,
      }));
      const ws = XLSX.utils.json_to_sheet(out);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'COGI_Queue');
      XLSX.writeFile(wb, `COGI_Queue_${new Date().toISOString().slice(0, 10)}.xlsx`);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllPage = () => {
    const openPageIds = items.filter((i) => i.status === 'OPEN').map((i) => i.cogi_id);
    if (selectedIds.length === openPageIds.length && openPageIds.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(openPageIds);
    }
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
      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">ค้างตัดสต็อก (OPEN)</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{Number(summary.open_count || 0).toLocaleString()}</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">พร้อมตัดซ้ำทันที (Ready)</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{Number(summary.ready_total_count || 0).toLocaleString()}</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">ติดสต็อกติดลบเดิม (&lt;0)</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{Number(summary.blocked_negative_count || 0).toLocaleString()}</div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">RESOLVED / CANCELLED</div>
          <div className="text-base font-bold text-slate-700 dark:text-slate-200 mt-1.5">
            {Number(summary.resolved_count || 0).toLocaleString()} / {Number(summary.cancelled_count || 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">โหมด Backflush ปัจจุบัน</div>
          <div className="text-sm font-bold text-blue-600 dark:text-blue-400 mt-2">{backflushMode}</div>
        </div>
      </div>

      {/* Location Breakdown Pills */}
      {locationBreakdown.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mr-1">
            <ListFilter className="w-3.5 h-3.5" /> แยกตามคลัง Issue:
          </span>
          <button
            type="button"
            onClick={() => { setLocationId(''); setPage(1); }}
            className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer ${
              !locationId
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            ทุกคลัง ({Number(summary.open_count || 0).toLocaleString()})
          </button>
          {locationBreakdown.map((lb) => {
            const active = String(locationId) === String(lb.location_id);
            return (
              <button
                key={lb.location_id}
                type="button"
                onClick={() => { setLocationId(String(lb.location_id)); setPage(1); }}
                className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {lb.location_name}: <strong>{Number(lb.open_cnt).toLocaleString()}</strong> ({lb.distinct_skus} SKUs)
              </button>
            );
          })}
        </div>
      )}

      {/* Filter & Action Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Switcher */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setViewMode('sku_summary')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'sku_summary'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> รวมตาม RM ({skuRows.length} SKUs)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                รายการละเอียด (Queue)
              </button>
            </div>

            {viewMode === 'list' && (
              <>
                {['OPEN', 'RESOLVED', 'CANCELLED', 'ALL'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => { setStatusFilter(st); setPage(1); }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold cursor-pointer ${
                      statusFilter === st
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer px-2">
                  <input
                    type="checkbox"
                    checked={onlyReady}
                    onChange={(e) => { setOnlyReady(e.target.checked); setPage(1); }}
                  />
                  <span>เฉพาะที่พร้อมตัด</span>
                </label>
              </>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="ค้นหา SAP No, Order, Lot..."
                className="min-h-[36px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {Number(summary.ready_total_count || 0) > 0 && (
              <button
                type="button"
                disabled={isOffline || busyId === 'BATCH_READY'}
                onClick={handleBatchReprocessAllReady}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                ตัดที่พร้อมทั้งหมด (สูงสุด 200)
              </button>
            )}
            {viewMode === 'list' && selectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={isOffline || busyId === 'BATCH'}
                  onClick={handleBatchReprocessSelected}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" /> ตัดที่เลือก ({selectedIds.length})
                </button>
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => {
                    setCancelReason('');
                    setCancelModal({ mode: 'selected' });
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ยกเลิกที่เลือก ({selectedIds.length})
                </button>
              </>
            )}
            <button
              type="button"
              disabled={isOffline}
              onClick={() => {
                setCancelReason('');
                setCleanupLocId(locationId || (locationBreakdown[0]?.location_id ? String(locationBreakdown[0].location_id) : ''));
                setCancelModal({ mode: 'by_location_before_date' });
              }}
              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> ล้างคิว Cut-off ย้อนหลัง
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={(viewMode === 'sku_summary' ? skuRows.length : items.length) === 0}
              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> รีเฟรช
            </button>
          </div>
        </div>

        {/* SKU Summary Bottleneck Table */}
        {viewMode === 'sku_summary' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-2">คลัง Issue</th>
                  <th className="py-2.5 px-2">วัตถุดิบ (SAP No / Part No)</th>
                  <th className="py-2.5 px-2 text-right">จำนวนแถวค้าง</th>
                  <th className="py-2.5 px-2 text-right">ยอดต้องการสะสม</th>
                  <th className="py-2.5 px-2 text-right">คงเหลือ MES</th>
                  <th className="py-2.5 px-2 text-right">สต็อก SAP (MB52)</th>
                  <th className="py-2.5 px-2 text-right">ส่วนต่างขาด</th>
                  <th className="py-2.5 px-2 text-right">เจาะดู</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {skuRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      <PackageX className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      ไม่พบวัตถุดิบค้างในคิว COGI
                    </td>
                  </tr>
                ) : (
                  skuRows.map((row) => (
                    <tr key={`${row.component_item_id}-${row.issue_location_id}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-2 font-semibold">{row.issue_location_name}</td>
                      <td className="py-2.5 px-2">
                        <div className="font-bold text-rose-700 dark:text-rose-400">{row.rm_sap_no || row.component_item_id}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                          {row.rm_part_no} • {row.rm_description}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-amber-600">
                        {Number(row.open_rows_count).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono">{Number(row.total_required_qty).toLocaleString()}</td>
                      <td className={`py-2.5 px-2 text-right font-mono font-bold ${Number(row.current_unrestricted_qty) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {Number(row.current_unrestricted_qty).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-indigo-600 dark:text-indigo-400">
                        {Number(row.sap_stock_qty || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-semibold">{Number(row.net_shortage_qty).toLocaleString()}</td>
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setLocationId(String(row.issue_location_id));
                            setSearch(row.rm_sap_no || row.rm_part_no || '');
                            setViewMode('list');
                            setPage(1);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold text-[11px] cursor-pointer"
                        >
                          ดูรายการย่อย
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Detailed COGI Queue Table */
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-2 w-8">
                      {statusFilter === 'OPEN' && (
                        <input
                          type="checkbox"
                          checked={items.some((i) => i.status === 'OPEN') && selectedIds.length === items.filter((i) => i.status === 'OPEN').length}
                          onChange={toggleSelectAllPage}
                          title="เลือกทั้งหน้านี้"
                        />
                      )}
                    </th>
                    <th className="py-2.5 px-2">COGI / TXN</th>
                    <th className="py-2.5 px-2">SAP Order / FG</th>
                    <th className="py-2.5 px-2">วัตถุดิบที่ขาด (RM)</th>
                    <th className="py-2.5 px-2">คลัง Issue / Override</th>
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
                          <td className="py-2.5 px-2">
                            <div>{row.issue_location_name || `#${row.issue_location_id}`}</div>
                            {row.status === 'OPEN' && locations.length > 0 && (
                              <select
                                value={overrideLocByRow[row.cogi_id] || ''}
                                onChange={(e) => setOverrideLocByRow((p) => ({ ...p, [row.cogi_id]: e.target.value }))}
                                className="mt-1 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] text-slate-700 dark:text-slate-200 max-w-[140px]"
                              >
                                <option value="">ตัดจากคลังเดิม</option>
                                {locations.map((l) => (
                                  <option key={l.location_id} value={l.location_id}>
                                    ตัดแทนจาก: {l.location_name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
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
                                    canNow || overrideLocByRow[row.cogi_id]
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
                                  onClick={() => {
                                    setCancelReason('');
                                    setCancelModal({ mode: 'single', cogiId: row.cogi_id });
                                  }}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> ยกเลิก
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

            {/* Pagination Footer */}
            {pagination.total > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                <span>แสดงทั้งหมด {Number(pagination.total).toLocaleString()} รายการ (หน้า {pagination.page} / {pagination.total_pages})</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    ก่อนหน้า
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.total_pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    ถัดไป
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Audited Cancel / Batch Cleanup Modal */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setCancelModal(null)}>
          <form
            onSubmit={handleConfirmCancelSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {cancelModal.mode === 'single'
                  ? `ยกเลิกรายการ COGI #${cancelModal.cogiId}`
                  : cancelModal.mode === 'selected'
                    ? `ยกเลิกคิว COGI ที่เลือก (${selectedIds.length} รายการ)`
                    : 'ล้างคิว COGI ย้อนหลังตามคลัง (Cut-off Audit)'}
              </h3>
              <button type="button" onClick={() => setCancelModal(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {cancelModal.mode === 'by_location_before_date' && (
                <div className="space-y-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <div className="font-bold text-amber-800 dark:text-amber-300">
                    ใช้หลังทำ Physical Count / ปรับยอด Cut-off เพื่อล้าง Backlog เก่าอย่างถูกต้องตาม Audit
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">คลัง Issue *</label>
                    <select
                      required
                      value={cleanupLocId}
                      onChange={(e) => setCleanupLocId(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                    >
                      <option value="">-- เลือกคลัง --</option>
                      {locationBreakdown.map((lb) => (
                        <option key={lb.location_id} value={lb.location_id}>
                          {lb.location_name} ({Number(lb.open_cnt).toLocaleString()} รายการค้าง)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">ล้างรายการถึงวันที่ (รวมวันนี้) *</label>
                    <input
                      type="date"
                      required
                      value={cleanupBeforeDate}
                      onChange={(e) => setCleanupBeforeDate(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">เหตุผลการยกเลิก (บังคับสำหรับ SYSTEM_LOGS) *</label>
                <textarea
                  rows={3}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="เช่น ปรับยอดสต็อก Cut-off หลังตรวจนับ Physical Count เรียบร้อย..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                ปิด
              </button>
              <button
                type="submit"
                disabled={busyId === 'CANCEL_MODAL'}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {busyId === 'CANCEL_MODAL' ? 'กำลังดำเนินการ...' : 'ยืนยันยกเลิกรายการ COGI'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
