import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X, MapPin, Boxes, Tag, Clock, FileText, RefreshCw, AlertTriangle, Zap
} from 'lucide-react';
import { storeApi } from '../../../shared/services/storeApi';
import { useModalDismiss } from '../utils/useModalDismiss';

export default function ItemDetailsModal({ isOpen, onClose, item, canManageStore = false, onChanged }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'tags' | 'pending' | 'ledger'
  const [loading, setLoading] = useState(false);
  const [details, setDetails] = useState(null);
  const [tags, setTags] = useState([]);
  const [loadingTags, setLoadingTags] = useState(false);
  const [syncPreview, setSyncPreview] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [forcingSerial, setForcingSerial] = useState(null);

  const onBackdropClick = useModalDismiss(isOpen && !!item, onClose);
  const resolvedItemId = item?.item_id || item?.parameter_id || null;

  const loadAll = useCallback(async () => {
    if (!isOpen || !item) return;
    setLoading(true);
    const idOrCode = resolvedItemId || item.part_no || item.sap_no;
    try {
      const res = await storeApi.getItemDetails(idOrCode);
      setDetails(res && res.success ? res : null);
    } catch {
      setDetails(null);
    } finally {
      setLoading(false);
    }

    if (canManageStore && resolvedItemId) {
      storeApi.getSyncPreview(resolvedItemId)
        .then((res) => {
          if (res?.success && res?.data) setSyncPreview(res.data);
          else setSyncPreview(null);
        })
        .catch(() => setSyncPreview(null));
    } else {
      setSyncPreview(null);
    }
  }, [isOpen, item, resolvedItemId, canManageStore]);

  const loadTags = useCallback(async () => {
    if (!isOpen || !item) return;
    setLoadingTags(true);
    try {
      const res = await storeApi.getAvailableTagsForItem({
        itemId: resolvedItemId || undefined,
        itemCode: item.sap_no || item.part_no || '',
        locationId: 'ALL'
      });
      setTags(res?.success && Array.isArray(res.data) ? res.data : []);
    } catch {
      setTags([]);
    } finally {
      setLoadingTags(false);
    }
  }, [isOpen, item, resolvedItemId]);

  useEffect(() => {
    if (isOpen && item) {
      setActiveTab('overview');
      loadAll();
      loadTags();
    } else {
      setDetails(null);
      setTags([]);
      setSyncPreview(null);
    }
  }, [isOpen, item, loadAll, loadTags]);

  if (!isOpen || !item) return null;

  const partCode = item.part_no || item.item_no || item.sap_no || '-';
  const availableLocs = details?.available_details || details?.data?.available_details || [];
  const pendingLocs = details?.pending_details || details?.data?.pending_details || [];
  const historyRows = details?.history_details || details?.data?.history_details || [];

  const handleForceIssue = async (serialNo) => {
    if (!window.confirm(`ยืนยันบังคับตัดจ่าย (Force Issue) แท็ก ${serialNo}?`)) return;
    setForcingSerial(serialNo);
    try {
      const res = await storeApi.forceIssueTag(serialNo);
      if (res?.success) {
        await Promise.all([loadAll(), loadTags()]);
        if (onChanged) onChanged();
      } else {
        alert(res?.message || 'ไม่สามารถตัดจ่ายแท็กได้');
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการตัดจ่ายแท็ก');
    } finally {
      setForcingSerial(null);
    }
  };

  const handleSyncStoreStock = async () => {
    if (!resolvedItemId || !syncPreview) return;
    const msg = `ยืนยันปรับยอดคลัง Store (1008) จาก ${Number(syncPreview.stock_qty || 0).toLocaleString()} ให้ตรงกับยอดแท็ก ${Number(syncPreview.tags_qty || 0).toLocaleString()}?`;
    if (!window.confirm(msg)) return;
    setSyncing(true);
    try {
      const res = await storeApi.syncStoreStockWithTags(resolvedItemId);
      if (res?.success) {
        await Promise.all([loadAll(), loadTags()]);
        if (onChanged) onChanged();
      } else {
        alert(res?.message || 'ไม่สามารถซิงค์ยอดได้');
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการซิงค์ยอด');
    } finally {
      setSyncing(false);
    }
  };

  const syncDiff = syncPreview ? Number(syncPreview.stock_qty || 0) - Number(syncPreview.tags_qty || 0) : 0;

  return createPortal(
    <div
      onClick={onBackdropClick}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fadeIn overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[88vh] my-auto text-xs">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black font-mono text-blue-600 dark:text-blue-400 truncate">
                  {partCode}
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 uppercase">
                  {item.material_type || 'RM'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {item.part_description || item.description || '-'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-4 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar bg-white dark:bg-slate-900 flex-shrink-0">
          {[
            { id: 'overview', label: 'ภาพรวม (Locations)', icon: MapPin },
            { id: 'tags', label: `แท็ก & พาเลท (${tags.length})`, icon: Tag },
            { id: 'pending', label: `Pending PO (${pendingLocs.length})`, icon: Clock },
            { id: 'ledger', label: `ประวัติ (${historyRows.length})`, icon: FileText }
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-3 gap-1 text-center bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/60 divide-x divide-slate-200/80 dark:divide-slate-700/80">
                <div className="min-w-0 px-1">
                  <div className="text-[10px] text-slate-400 font-sans truncate">ยอดคงเหลือ</div>
                  <div className="text-xs sm:text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 truncate">
                    {Number(item.available_qty ?? item.onhand_qty ?? item.quantity ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="min-w-0 px-1">
                  <div className="text-[10px] text-slate-400 font-sans truncate">ราคา/หน่วย</div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-slate-700 dark:text-slate-300 truncate">
                    ฿{Number(item.unit_price ?? item.StandardPrice ?? 0).toFixed(2)}
                  </div>
                </div>
                <div className="min-w-0 px-1">
                  <div className="text-[10px] text-slate-400 font-sans truncate">มูลค่ารวม</div>
                  <div className="text-xs sm:text-sm font-bold font-mono text-slate-700 dark:text-slate-300 truncate">
                    ฿{Number(item.total_value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </div>
                </div>
              </div>

              {/* Store 1008 vs Tags Sync Warning */}
              {canManageStore && syncPreview && Math.abs(syncDiff) > 0.0001 && (
                <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div className="text-[11px] text-amber-900 dark:text-amber-200">
                      <div className="font-bold">พบส่วนต่าง Store (1008) vs แท็ก AVAILABLE</div>
                      <div>
                        ยอดบัญชี: <strong className="font-mono">{Number(syncPreview.stock_qty || 0).toLocaleString()}</strong> · แท็ก:{' '}
                        <strong className="font-mono">{Number(syncPreview.tags_qty || 0).toLocaleString()}</strong> (ต่าง{' '}
                        <strong className="font-mono">{syncDiff > 0 ? '+' : ''}{syncDiff.toLocaleString()}</strong>)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSyncStoreStock}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                  >
                    {syncing ? 'กำลังซิงค์...' : 'ซิงค์ยอดให้ตรงแท็ก'}
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                  <MapPin className="w-3.5 h-3.5 text-blue-500" />
                  <span>พิกัดคลังสินค้าที่จัดเก็บ (Locations)</span>
                </div>

                {loading ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                    กำลังโหลดพิกัดคลัง...
                  </div>
                ) : availableLocs.length === 0 ? (
                  <div className="p-4 text-center rounded-xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200/60 dark:border-slate-700/50 text-xs text-slate-400">
                    {item.location_name ? (
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {item.location_name} {item.zone_name ? `(${item.zone_name})` : ''}
                        </span>
                        <span className="font-mono font-black text-emerald-600">
                          {Number(item.available_qty ?? 0).toLocaleString()}
                        </span>
                      </div>
                    ) : (
                      'ไม่พบรายการแยกคลังสินค้าย่อย'
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden text-xs">
                    {availableLocs.map((loc, idx) => {
                      const qty = parseFloat(loc.qty ?? loc.quantity ?? 0);
                      return (
                        <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                            <span className="font-bold text-slate-800 dark:text-slate-200">{loc.location_name}</span>
                          </div>
                          <span className={`font-mono font-black ${qty < 0 ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {qty.toLocaleString()} {item.unit || 'PCS'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'tags' && (
            <div className="space-y-2">
              {loadingTags ? (
                <div className="py-10 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-1.5 text-blue-500" />
                  กำลังโหลดแท็ก...
                </div>
              ) : tags.length === 0 ? (
                <div className="py-10 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  ไม่พบแท็กสถานะ AVAILABLE ของสินค้านี้
                </div>
              ) : (
                <div className="space-y-2">
                  {tags.map((t) => (
                    <div
                      key={t.serial_no}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{t.serial_no}</div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-2.5 gap-y-0.5 mt-0.5">
                          <span>คลัง: <strong>{t.location_name || '-'}</strong></span>
                          {t.warehouse_no && <span>Inv: {t.warehouse_no}</span>}
                          {t.pallet_no && <span>Pallet: {t.pallet_no}</span>}
                          {t.received_date && <span>รับ: {String(t.received_date).substring(0, 10)}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                          {Number(t.current_qty || 0).toLocaleString()}
                        </span>
                        {canManageStore && (
                          <button
                            type="button"
                            disabled={forcingSerial === t.serial_no}
                            onClick={() => handleForceIssue(t.serial_no)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Zap className="w-3 h-3" />
                            <span>{forcingSerial === t.serial_no ? '...' : 'ตัดจ่าย'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'pending' && (
            <div>
              {loading ? (
                <div className="py-10 text-center text-slate-400">กำลังโหลดข้อมูล...</div>
              ) : pendingLocs.length === 0 ? (
                <div className="py-10 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  ไม่มีรายการรอรับเข้า (PENDING)
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  {pendingLocs.map((p, idx) => (
                    <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                          {p.tracking_no || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500">PO: {p.po_number || '-'}</div>
                      </div>
                      <span className="font-mono font-black text-amber-600 dark:text-amber-400">
                        {Number(p.qty || 0).toLocaleString()} {item.unit || 'PCS'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'ledger' && (
            <div>
              {loading ? (
                <div className="py-10 text-center text-slate-400">กำลังโหลดประวัติ...</div>
              ) : historyRows.length === 0 ? (
                <div className="py-10 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  ไม่พบประวัติการเคลื่อนไหวของสินค้านี้
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  {historyRows.map((h, idx) => {
                    const q = Number(h.quantity || 0);
                    return (
                      <div key={idx} className="px-3 py-2 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-800 dark:text-slate-100">{h.transaction_type}</span>
                            {h.reference_id && <span className="font-mono text-[10px] text-blue-600">{h.reference_id}</span>}
                            <span className="font-mono text-[10px] text-slate-400">{String(h.transaction_timestamp || '').slice(0, 16)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {h.from_loc || '-'} → {h.to_loc || '-'} · {h.user_name || 'System'}
                            {h.notes ? ` · ${h.notes}` : ''}
                          </div>
                        </div>
                        <span className={`font-mono font-black flex-shrink-0 ${q < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {q > 0 ? '+' : ''}{q.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-right">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 cursor-pointer shadow-xs"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
