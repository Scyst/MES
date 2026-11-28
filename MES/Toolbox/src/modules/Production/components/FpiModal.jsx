import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, X, XCircle } from 'lucide-react';
import { productionApi } from '../../../shared/services/productionApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';

/**
 * Phase 2 (P2-05): First-Piece Inspection (FPI) Gate Modal for KDS Job Queue.
 */
export default function FpiModal({ job, onClose, onSaved }) {
  const toast = useToast();
  const [result, setResult] = useState('PASS');
  const [remark, setRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!job?.job_id) return;
    productionApi
      .getFpiHistory(job.job_id)
      .then((res) => setHistory(res?.data?.logs || []))
      .catch(() => {});
  }, [job]);

  if (!job) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await productionApi.recordFpi({
        job_id: job.job_id,
        machine_id: job.machine_id || null,
        result,
        remark: remark.trim(),
      });
      toast.success(res?.message || 'บันทึกผลตรวจชิ้นงานแรก (FPI) สำเร็จ');
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถบันทึกผล FPI ได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-sm">ตรวจชิ้นงานแรก (First-Piece Inspection)</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
            <div className="font-bold text-sm">{job.job_no} {job.sap_order_no ? `· SAP: ${job.sap_order_no}` : ''}</div>
            <div className="text-slate-500">{job.sap_no} — {job.part_no} ({job.location_name})</div>
          </div>

          <div>
            <label className="block font-semibold mb-1.5">ผลการตรวจสอบชิ้นงานแรก (FPI Result)</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setResult('PASS')}
                className={`min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  result === 'PASS'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" /> ผ่าน (PASS)
              </button>
              <button
                type="button"
                onClick={() => setResult('FAIL')}
                className={`min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  result === 'FAIL'
                    ? 'border-rose-600 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <XCircle className="w-4 h-4" /> ไม่ผ่าน (FAIL)
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">หมายเหตุ / ค่าที่วัดได้ (Remark)</label>
            <textarea
              rows={3}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="ระบุรายละเอียดการตรวจสอบขนาด ผิวงาน หรือเหตุผลหากไม่ผ่าน..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs"
            />
          </div>

          {history.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1 max-h-32 overflow-y-auto">
              <div className="font-bold text-slate-500">ประวัติ FPI ล่าสุด</div>
              {history.map((h) => (
                <div key={h.fpi_id} className="flex justify-between">
                  <span>{h.inspector_name} — {h.remark || '-'}</span>
                  <span className={`font-bold ${h.result === 'PASS' ? 'text-emerald-600' : 'text-rose-600'}`}>{h.result}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'กำลังบันทึก...' : 'ยืนยันผล FPI'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
