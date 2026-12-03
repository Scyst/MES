import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2, Lock, RefreshCw, ShieldCheck, Trash2, X, AlertTriangle, KeyRound
} from 'lucide-react';
import { qmsHoldReleaseApi } from '../../../shared/services/qmsApi';
import { useAuth } from '../../../shared/contexts/AuthContext';
import { useToast } from '../../../shared/contexts/FeedbackContext';

export default function QmHoldReleaseTab({ isOnline }) {
  const { user } = useAuth();
  const toast = useToast();

  const role = String(user?.role || '').toLowerCase();
  const canRelease =
    ['admin', 'creator', 'manager', 'qa', 'qc'].includes(role) ||
    (Array.isArray(user?.permissions) && user.permissions.includes('manage_qms'));

  const [loading, setLoading] = useState(true);
  const [holds, setHolds] = useState([]);
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState({
    hold_sku_count: 0,
    qi_qty: 0,
    blocked_qty: 0,
    recent_releases: 0,
  });

  const [modalItem, setModalItem] = useState(null);
  const [disposition, setDisposition] = useState('RELEASE_321');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await qmsHoldReleaseApi.list();
      const d = res?.data || {};
      setHolds(Array.isArray(d.holds) ? d.holds : []);
      setHistory(Array.isArray(d.history) ? d.history : []);
      if (d.summary) setSummary(d.summary);
    } catch (err) {
      toast.error(err.message || 'ไม่สามารถโหลดข้อมูลสต็อกติดกักตรวจ (QM Hold) ได้');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDispositionModal = (row, defaultDisposition = 'RELEASE_321') => {
    setModalItem(row);
    setDisposition(defaultDisposition);
    setQty(String(row.quantity ?? ''));
    setReason('');
    setPassword('');
  };

  const handleSubmitRelease = async (e) => {
    e.preventDefault();
    if (!isOnline || submitting || !modalItem) return;
    const numQty = Number(qty);
    if (!Number.isFinite(numQty) || numQty <= 0 || numQty > Number(modalItem.quantity)) {
      toast.error(`กรุณาระบุจำนวนระหว่าง 0.001 ถึง ${modalItem.quantity}`);
      return;
    }
    if (!reason.trim()) {
      toast.error('กรุณาระบุเหตุผล/ผลการตรวจสอบคุณภาพ');
      return;
    }
    if (!password) {
      toast.error('กรุณากรอกรหัสผ่านเพื่อลงนามอิเล็กทรอนิกส์ (E-Signature)');
      return;
    }

    setSubmitting(true);
    try {
      const res = await qmsHoldReleaseApi.release({
        item_id: modalItem.item_id,
        location_id: modalItem.location_id,
        source_stock_type: modalItem.stock_type,
        disposition,
        qty: numQty,
        reason: reason.trim(),
        password,
      });
      toast.success(res?.message || 'ดำเนินการเรียบร้อยแล้ว');
      setModalItem(null);
      setPassword('');
      loadData();
    } catch (err) {
      toast.error(err.message || 'ลงนามและบันทึกผลไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-bold text-slate-500 uppercase">รายการค้างตรวจสอบ</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {Number(summary.hold_sku_count || 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-bold text-amber-600 uppercase">Quality Inspection (QI)</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">
            {Number(summary.qi_qty || 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-bold text-rose-600 uppercase">Blocked / Scrap Hold</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1">
            {Number(summary.blocked_qty || 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-bold text-emerald-600 uppercase">รายการ 321 / 551 ล่าสุด</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {Number(summary.recent_releases || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Hold Stock Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              สต็อกกักตรวจคุณภาพ (QM Hold &amp; Blocked Stock — Movement 321 / 551)
            </h3>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> รีเฟรช
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-2.5 font-bold">Part No. / SAP</th>
                <th className="px-3 py-2.5 font-bold">รายละเอียดสินค้า</th>
                <th className="px-3 py-2.5 font-bold">จุดจัดเก็บ (Location)</th>
                <th className="px-3 py-2.5 font-bold">ถังสต็อก (Stock Type)</th>
                <th className="px-3 py-2.5 font-bold text-right">จำนวนคงเหลือ</th>
                <th className="px-3 py-2.5 font-bold">อัปเดตล่าสุด</th>
                <th className="px-3 py-2.5 font-bold text-center">จัดการ (E-Signature)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">กำลังโหลดข้อมูล...</td>
                </tr>
              ) : holds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-emerald-600 font-semibold">
                    ไม่มีสต็อกค้างตรวจในถัง QUALITY_INSPECTION หรือ BLOCKED_SCRAP
                  </td>
                </tr>
              ) : (
                holds.map((row) => (
                  <tr key={`${row.item_id}-${row.location_id}-${row.stock_type}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900 dark:text-white">{row.part_no}</div>
                      <div className="text-[11px] font-mono text-slate-500">{row.sap_no || '-'}</div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[240px] truncate">{row.part_description || '-'}</td>
                    <td className="px-3 py-2.5 font-semibold">{row.location_name}</td>
                    <td className="px-3 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        row.stock_type === 'QUALITY_INSPECTION'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {row.stock_type}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-sm">
                      {Number(row.quantity || 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500 font-mono">{row.last_updated || '-'}</td>
                    <td className="px-3 py-2.5 text-center">
                      {canRelease ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => openDispositionModal(row, 'RELEASE_321')}
                            className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> 321 ปลดล็อก
                          </button>
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => openDispositionModal(row, 'SCRAP_551')}
                            className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> 551 ตัดเสีย
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">เฉพาะ QA/QC/Admin</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent 321/551 Audit History */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">
            ประวัติการตัดสินผลและลงนาม E-Signature (Movement 321 / 551 — Immutable Audit Trail)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-2 font-bold">วัน-เวลา</th>
                <th className="px-3 py-2 font-bold">Reference</th>
                <th className="px-3 py-2 font-bold">Movement</th>
                <th className="px-3 py-2 font-bold">Part No.</th>
                <th className="px-3 py-2 font-bold">Location</th>
                <th className="px-3 py-2 font-bold text-right">จำนวน</th>
                <th className="px-3 py-2 font-bold">ผู้ลงนาม / เหตุผล</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">ยังไม่มีรายการ 321 / 551</td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.transaction_id}>
                    <td className="px-3 py-2 font-mono text-slate-500">{h.created_at}</td>
                    <td className="px-3 py-2 font-mono font-bold">{h.reference_id}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        h.movement_code === '321' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {h.movement_code} ({h.transaction_type})
                      </span>
                    </td>
                    <td className="px-3 py-2 font-semibold">{h.part_no || '-'}</td>
                    <td className="px-3 py-2">{h.location_name || '-'}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">
                      {Math.abs(Number(h.quantity || 0)).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                      <span className="font-bold">{h.actor_name}:</span> {h.notes}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* E-Signature Disposition Modal */}
      {modalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  ยืนยัน E-Signature ({disposition === 'RELEASE_321' ? '321 ปลดล็อกคลังดี' : '551 ตัดของเสีย'})
                </h4>
              </div>
              <button type="button" onClick={() => setModalItem(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRelease} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-sm text-slate-900 dark:text-white">{modalItem.part_no}</div>
                <div className="text-slate-500">
                  Location: <b>{modalItem.location_name}</b> · ถังต้นทาง: <b>{modalItem.stock_type}</b>
                </div>
                <div className="text-slate-500">
                  ยอดคงเหลือในถัง: <b className="text-slate-900 dark:text-white">{Number(modalItem.quantity).toLocaleString()}</b>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">ประเภทการจัดการ</label>
                <select
                  value={disposition}
                  onChange={(e) => setDisposition(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                >
                  <option value="RELEASE_321">321 — ปลดล็อกเข้าคลังปกติ (UNRESTRICTED)</option>
                  <option value="SCRAP_551">551 — ยืนยันตัดของเสียถาวร (SCRAP)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">จำนวนที่ดำเนินการ</label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  max={modalItem.quantity}
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">เหตุผล / เลขที่เอกสารอ้างอิง QA</label>
                <textarea
                  rows={2}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="ระบุผลการตรวจ QA / Rework ผ่าน / เหตุผลตัดเสีย..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>ลงนามอิเล็กทรอนิกส์ (E-Signature) — {user?.fullname || user?.username}</span>
                </div>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านเข้าสู่ระบบของคุณเพื่อยืนยัน..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalItem(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 font-bold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`min-h-[42px] px-5 rounded-xl text-white font-bold disabled:opacity-50 ${
                    disposition === 'RELEASE_321' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submitting ? 'กำลังบันทึก...' : 'ลงนามและยืนยัน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
