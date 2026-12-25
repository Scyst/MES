import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert, CheckCircle2, XCircle, RefreshCw,
  FileCheck, Lock, ArrowLeftRight
} from 'lucide-react';
import { storeApi } from '../../../shared/services/storeApi';
import SecurityWatermark from '../../../shared/components/SecurityWatermark';
import CycleCountAuditModal from './CycleCountAuditModal';
import { useModalDismiss } from '../utils/useModalDismiss';

export default function PendingApprovalsTab() {
  const [activeSubTab, setActiveSubTab] = useState('cycle'); // 'cycle' | 'transfers'

  // Cycle Count Approvals State
  const [pendingCounts, setPendingCounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [actionType, setActionType] = useState('APPROVE'); // 'APPROVE' | 'REJECT'
  const [selectedChoice, setSelectedChoice] = useState(''); // 'SYSTEM' | 'COUNT_1' | 'RECOUNT'
  const [decisionReason, setDecisionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);

  // Transfer Request Approvals State
  const [pendingTransfers, setPendingTransfers] = useState([]);
  const [loadingTransfers, setLoadingTransfers] = useState(false);
  const [selectedTransferIds, setSelectedTransferIds] = useState([]);
  const [processingTransfer, setProcessingTransfer] = useState(false);

  const onDecisionBackdropClick = useModalDismiss(!!selectedRecord, () => setSelectedRecord(null));

  const fetchPendingCounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await storeApi.getPendingCounts();
      if (res && res.success) {
        setPendingCounts(res.pending_counts || res.data || []);
      }
    } catch (err) {
      console.error('Failed to load pending cycle counts:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPendingTransfers = useCallback(async () => {
    setLoadingTransfers(true);
    try {
      const res = await storeApi.getPendingTransfers({ type: 'ALL', page: 1, limit: 100 });
      if (res && res.success) {
        setPendingTransfers(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err) {
      console.error('Failed to load pending transfers:', err);
    } finally {
      setLoadingTransfers(false);
    }
  }, []);

  useEffect(() => {
    fetchPendingCounts();
    fetchPendingTransfers();
  }, [fetchPendingCounts, fetchPendingTransfers]);

  const isTier2PendingRecount = (row) =>
    Number(row.is_flagged_recount) === 1 && (row.recount_qty === null || row.recount_qty === undefined);

  const isTier2Ready = (row) =>
    Number(row.is_flagged_recount) === 1 && row.recount_qty !== null && row.recount_qty !== undefined;

  const openDecisionModal = (record, type) => {
    setSelectedRecord(record);
    setActionType(type);
    setSelectedChoice(isTier2Ready(record) ? 'RECOUNT' : '');
    setDecisionReason('');
  };

  const handleExecuteDecision = async () => {
    if (!selectedRecord) return;
    const needsTier2 = actionType === 'APPROVE' && isTier2Ready(selectedRecord);

    if (needsTier2 && !selectedChoice) {
      alert('กรุณาเลือกยอดที่ต้องการยืนยัน (System / Count 1 / Recount)');
      return;
    }
    if ((actionType === 'REJECT' || needsTier2) && !decisionReason.trim()) {
      alert('กรุณาระบุเหตุผลประกอบการพิจารณา');
      return;
    }

    setSubmitting(true);
    try {
      const res = await storeApi.processCycleCountApproval({
        countId: selectedRecord.count_id,
        approvalAction: actionType,
        selectedChoice: needsTier2 ? selectedChoice : null,
        decisionReason: decisionReason.trim()
      });

      if (res && res.success) {
        setFeedback({
          type: 'success',
          msg: `${actionType === 'APPROVE' ? 'อนุมัติการปรับยอดสต็อก' : 'ปฏิเสธรายการ'} #${selectedRecord.count_id} เรียบร้อยแล้ว`
        });
        setSelectedRecord(null);
        fetchPendingCounts();
      } else {
        alert(res?.message || 'ไม่สามารถดำเนินการได้');
      }
    } catch (err) {
      alert(err.message || 'เกิดข้อผิดพลาดในการประมวลผล');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferAction = async (transferId, actionStatus) => {
    const label = actionStatus === 'COMPLETED' ? 'อนุมัติโอนย้าย' : 'ยกเลิกคำขอโอนย้าย';
    if (!window.confirm(`ยืนยัน${label} #${transferId}?`)) return;
    setProcessingTransfer(true);
    try {
      const res = await storeApi.processTransferRequest(transferId, actionStatus);
      if (res?.success) {
        setFeedback({ type: 'success', msg: `${label} #${transferId} สำเร็จ` });
        setSelectedTransferIds((prev) => prev.filter((id) => id !== transferId));
        fetchPendingTransfers();
      } else {
        alert(res?.message || `ไม่สามารถ${label}ได้`);
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาด');
    } finally {
      setProcessingTransfer(false);
    }
  };

  const handleBulkTransferAction = async (actionStatus) => {
    if (selectedTransferIds.length === 0) return;
    const label = actionStatus === 'COMPLETED' ? 'อนุมัติโอนย้ายที่เลือก' : 'ยกเลิกคำขอโอนย้ายที่เลือก';
    if (!window.confirm(`ยืนยัน${label} จำนวน ${selectedTransferIds.length} รายการ?`)) return;
    setProcessingTransfer(true);
    try {
      const res = await storeApi.bulkProcessTransferRequest(selectedTransferIds, actionStatus);
      if (res?.success) {
        setFeedback({ type: 'success', msg: `${label} (${selectedTransferIds.length} รายการ) สำเร็จ` });
        setSelectedTransferIds([]);
        fetchPendingTransfers();
      } else {
        alert(res?.message || `ไม่สามารถ${label}ได้`);
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาด');
    } finally {
      setProcessingTransfer(false);
    }
  };

  const handleRefresh = () => {
    fetchPendingCounts();
    fetchPendingTransfers();
  };

  return (
    <div className="flex flex-col h-full space-y-3 animate-fadeIn relative">
      <SecurityWatermark classification="INVENTORY ADJUSTMENT • STRICT APPROVAL" />

      {/* Policy Notice Header */}
      <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 shadow-sm flex flex-wrap items-center justify-between gap-2.5 flex-shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200 truncate">
              นโยบายการอนุมัติตัดยอดสต็อกและโอนย้าย (Strict Human Manual Approval)
            </h3>
            <p className="text-[10px] sm:text-[11px] text-amber-700/80 dark:text-amber-300/70 mt-0.5 line-clamp-1">
              Zero Auto-Approve • ทุกการปรับยอดและการโอนย้ายต้องกดยืนยันด้วยมือเท่านั้น
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setIsAuditModalOpen(true)}
            className="px-2.5 sm:px-3 py-1.5 text-indigo-700 hover:text-indigo-900 dark:text-indigo-300 rounded-lg sm:rounded-xl hover:bg-indigo-100/80 dark:hover:bg-indigo-900/40 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50"
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>ใบรับรอง Audit & ประวัติ</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            className="px-2.5 sm:px-3 py-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 rounded-lg sm:rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer border border-amber-200/60 dark:border-amber-800/40 bg-white/60 dark:bg-slate-900/40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || loadingTransfers ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={() => setActiveSubTab('cycle')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'cycle'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>ผลต่างตรวจนับ (Cycle Count)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${activeSubTab === 'cycle' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-700'}`}>
            {pendingCounts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('transfers')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'transfers'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>คำขอโอนย้าย (Transfers)</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${activeSubTab === 'transfers' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-700'}`}>
            {pendingTransfers.length}
          </span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-between flex-shrink-0">
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-emerald-500 hover:text-emerald-700 cursor-pointer">✕</button>
        </div>
      )}

      {/* SUB-TAB 1: CYCLE COUNT APPROVALS */}
      {activeSubTab === 'cycle' && (
        <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-0">
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="py-20 text-center text-slate-400">
                <div className="w-8 h-8 border-3 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mx-auto mb-3" />
                กำลังโหลดรายการรออนุมัติ...
              </div>
            ) : pendingCounts.length === 0 ? (
              <div className="py-20 text-center text-slate-400">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-emerald-500/60" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">ไม่มีรายการผลต่างรออนุมัติ</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 font-semibold sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-4"># Count ID</th>
                      <th className="py-2.5 px-3">คลัง / ย้ายตำแหน่ง</th>
                      <th className="py-2.5 px-3">ชิ้นงาน / แท็ก</th>
                      <th className="py-2.5 px-3 text-right">ระบบ</th>
                      <th className="py-2.5 px-3 text-right">รอบ 1</th>
                      <th className="py-2.5 px-3 text-right">รอบ 2</th>
                      <th className="py-2.5 px-3 text-right">Diff</th>
                      <th className="py-2.5 px-3">ผู้นับ</th>
                      <th className="py-2.5 px-4 text-center">การพิจารณา</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pendingCounts.map((row) => {
                      const diff = parseFloat(row.diff_qty || 0);
                      const isLoss = diff < 0;
                      const isSurplus = diff > 0;
                      const partCode = row.item_no || row.part_no || row.sap_no;
                      const locked = isTier2PendingRecount(row);
                      const tier2Ready = isTier2Ready(row);
                      const isReloc = Number(row.is_relocation) === 1;

                      return (
                        <tr key={row.count_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4 font-mono font-bold">
                            #{row.count_id}
                            {locked && (
                              <span className="block text-[10px] text-amber-600 font-sans">รอนับซ้ำรอบ 2</span>
                            )}
                            {tier2Ready && (
                              <span className="block text-[10px] text-indigo-600 font-sans">พร้อมตัดสิน 3 ยอด</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{row.location_name}</div>
                            {isReloc && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 text-[10px] font-sans font-bold">
                                ย้าย: {row.orig_location_name || '?'} → {row.location_name}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-800 dark:text-slate-100">{partCode}</div>
                            <div className="text-[11px] text-slate-400 truncate max-w-xs">{row.part_description}</div>
                            {row.serial_no && (
                              <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">{row.serial_no}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">{Number(row.system_qty || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold">{Number(row.actual_qty || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-600">
                            {row.recount_qty !== null && row.recount_qty !== undefined ? Number(row.recount_qty).toLocaleString() : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black">
                            <span className={`px-2 py-0.5 rounded ${isLoss ? 'bg-red-100 text-red-700' : isSurplus ? 'bg-blue-100 text-blue-700' : 'text-slate-400'}`}>
                              {diff > 0 ? `+${diff}` : diff}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">{row.counter_name || row.counted_by || 'Operator'}</td>
                          <td className="py-2.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {locked ? (
                                <span
                                  title="รอพนักงานหน้างานนับซ้ำรอบ 2 ก่อนจึงอนุมัติได้"
                                  className="px-2.5 py-1 text-[11px] font-bold text-amber-700 bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 rounded-lg inline-flex items-center gap-1"
                                >
                                  <Lock className="w-3 h-3" /> ล็อก
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openDecisionModal(row, 'APPROVE')}
                                  className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
                                >
                                  {isReloc ? 'อนุมัติย้าย' : tier2Ready ? 'ตัดสินยอด' : 'อนุมัติ'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDecisionModal(row, 'REJECT')}
                                className="px-2.5 py-1 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                              >
                                ปฏิเสธ
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: TRANSFER REQUEST APPROVALS */}
      {activeSubTab === 'transfers' && (
        <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-0">
          {selectedTransferIds.length > 0 && (
            <div className="px-4 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs">
              <span className="font-bold">เลือก {selectedTransferIds.length} รายการ</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={processingTransfer}
                  onClick={() => handleBulkTransferAction('COMPLETED')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold cursor-pointer disabled:opacity-50"
                >
                  อนุมัติที่เลือก
                </button>
                <button
                  type="button"
                  disabled={processingTransfer}
                  onClick={() => handleBulkTransferAction('CANCELLED')}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 font-bold cursor-pointer disabled:opacity-50"
                >
                  ยกเลิกที่เลือก
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-auto">
            {loadingTransfers ? (
              <div className="py-20 text-center text-slate-400 text-xs">กำลังโหลดคำขอโอนย้าย...</div>
            ) : pendingTransfers.length === 0 ? (
              <div className="py-20 text-center text-slate-400">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-emerald-500/60" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">ไม่มีคำขอโอนย้ายรออนุมัติ</p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/70 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 font-semibold sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedTransferIds.length === pendingTransfers.length && pendingTransfers.length > 0}
                        onChange={(e) =>
                          setSelectedTransferIds(e.target.checked ? pendingTransfers.map((t) => t.transfer_id) : [])
                        }
                        className="accent-indigo-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3">UUID</th>
                    <th className="py-2.5 px-3">สินค้า</th>
                    <th className="py-2.5 px-3">จาก → ไป</th>
                    <th className="py-2.5 px-3 text-right">จำนวน</th>
                    <th className="py-2.5 px-3">ผู้ขอ</th>
                    <th className="py-2.5 px-3">หมายเหตุ</th>
                    <th className="py-2.5 px-4 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingTransfers.map((t) => {
                    const checked = selectedTransferIds.includes(t.transfer_id);
                    return (
                      <tr key={t.transfer_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedTransferIds((prev) =>
                                checked ? prev.filter((id) => id !== t.transfer_id) : [...prev, t.transfer_id]
                              )
                            }
                            className="accent-indigo-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-600">{t.transfer_uuid}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-bold">{t.item_no}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-xs">{t.part_description}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold">{t.from_loc} → {t.to_loc}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-black">{Number(t.quantity || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3">{t.requester || '-'}</td>
                        <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">{t.notes || '-'}</td>
                        <td className="py-2.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={processingTransfer}
                              onClick={() => handleTransferAction(t.transfer_id, 'COMPLETED')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                            >
                              อนุมัติ
                            </button>
                            <button
                              type="button"
                              disabled={processingTransfer}
                              onClick={() => handleTransferAction(t.transfer_id, 'CANCELLED')}
                              className="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer disabled:opacity-50"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Decision Confirmation Modal (Supports Tier 2 3-Column Decision) */}
      {selectedRecord && typeof document !== 'undefined' && createPortal(
        <div
          onClick={onDecisionBackdropClick}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-5 sm:p-6 space-y-4 my-auto">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                actionType === 'APPROVE' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-red-500/10 text-red-600'
              }`}>
                {actionType === 'APPROVE' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {actionType === 'APPROVE' ? 'ยืนยันการอนุมัติตัดยอดสต็อก' : 'ยืนยันการปฏิเสธยอดตรวจนับ'}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  รายการ #{selectedRecord.count_id} • คลัง {selectedRecord.location_name}
                </p>
              </div>
            </div>

            {actionType === 'APPROVE' && isTier2Ready(selectedRecord) ? (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-indigo-700 dark:text-indigo-300">
                  เลือกยอดที่ต้องการยืนยัน (Tier 2 Decision — 3 ยอด):
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'SYSTEM', label: 'ยอดระบบ', qty: selectedRecord.system_qty },
                    { key: 'COUNT_1', label: 'นับรอบ 1', qty: selectedRecord.actual_qty },
                    { key: 'RECOUNT', label: 'นับซ้ำรอบ 2', qty: selectedRecord.recount_qty }
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.key}
                      onClick={() => setSelectedChoice(opt.key)}
                      className={`p-3 rounded-xl border text-center cursor-pointer transition-all ${
                        selectedChoice === opt.key
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 ring-2 ring-indigo-500/30'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-[10px] text-slate-500 font-bold">{opt.label}</div>
                      <div className="font-mono font-black text-base text-slate-900 dark:text-slate-100 mt-0.5">
                        {Number(opt.qty || 0).toLocaleString()}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">รหัสชิ้นงาน:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {selectedRecord.item_no || selectedRecord.part_no || selectedRecord.sap_no}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ผลต่างจำนวน (Diff):</span>
                  <span className="font-mono font-black text-sm text-blue-600 dark:text-blue-400">
                    {selectedRecord.diff_qty > 0 ? `+${selectedRecord.diff_qty}` : selectedRecord.diff_qty} ชิ้น
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ผลกระทบมูลค่า (฿):</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    ฿{Number(selectedRecord.diff_value || selectedRecord.variance_val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {actionType === 'REJECT' || isTier2Ready(selectedRecord)
                  ? 'ระบุเหตุผลประกอบการพิจารณา (จำเป็น):'
                  : 'หมายเหตุการอนุมัติ (ถ้ามี):'}
              </label>
              <textarea
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                placeholder={actionType === 'APPROVE' ? 'เช่น ตรวจนับซ้ำถูกต้องตรงกัน...' : 'เช่น ตรวจสอบพบสินค้ายังไม่ถูกตัดจ่ายออกจากไลน์...'}
                className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 h-20"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleExecuteDecision}
                disabled={submitting}
                className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-md transition-colors cursor-pointer ${
                  actionType === 'APPROVE' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                } disabled:opacity-50`}
              >
                {submitting ? 'กำลังบันทึก...' : actionType === 'APPROVE' ? 'ยืนยันอนุมัติสต็อก' : 'ยืนยันปฏิเสธ'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <CycleCountAuditModal isOpen={isAuditModalOpen} onClose={() => setIsAuditModalOpen(false)} />
    </div>
  );
}
