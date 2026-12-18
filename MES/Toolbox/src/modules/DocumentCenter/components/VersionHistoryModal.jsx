import React, { useState, useEffect } from 'react';
import { X, History, Eye, Download, RotateCcw, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { documentCenterApi } from '../../../shared/services/documentCenterApi';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '-';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export default function VersionHistoryModal({
  doc,
  isOpen,
  onClose,
  onPreview,
  onDownload,
  onRestored,
}) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !doc?.id) return;
    let cancelled = false;

    const loadVersions = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await documentCenterApi.getVersions(doc.id);
        if (!cancelled) {
          if (res.success) {
            setVersions(Array.isArray(res.data) ? res.data : []);
          } else {
            setError(res.message || 'ไม่สามารถโหลดประวัติเวอร์ชันได้');
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'เกิดข้อผิดพลาดในการโหลดประวัติเวอร์ชัน');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadVersions();
    return () => {
      cancelled = true;
    };
  }, [isOpen, doc?.id]);

  if (!isOpen || !doc) return null;

  const handleRestore = async (ver) => {
    const confirmed = window.confirm(
      `ยืนยันการกู้คืน '${ver.file_name}' (${ver.revision_no}) กลับมาเป็นฉบับใช้งานปัจจุบัน (ACTIVE)?\nฉบับที่ใช้งานอยู่ปัจจุบันจะถูกเปลี่ยนสถานะเป็น OBSOLETE แทน (ไม่มีการลบไฟล์)`
    );
    if (!confirmed) return;

    try {
      setRestoringId(ver.id);
      setError('');
      const res = await documentCenterApi.restoreVersion(ver.id);
      if (res.success) {
        onRestored?.(res.message || 'กู้คืนเวอร์ชันเรียบร้อยแล้ว');
        onClose();
      } else {
        setError(res.message || 'ไม่สามารถกู้คืนเวอร์ชันได้');
      }
    } catch (err) {
      setError(err.message || 'เกิดข้อผิดพลาดในการกู้คืนเวอร์ชัน');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <History size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                ประวัติเวอร์ชันเอกสาร (Version History)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {doc.file_name} {doc.category ? `• ${doc.category}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 size={16} className="animate-spin text-indigo-600" />
              <span>กำลังโหลดประวัติเวอร์ชัน...</span>
            </div>
          ) : versions.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">ไม่พบประวัติเวอร์ชันของเอกสารนี้</p>
          ) : (
            <div className="space-y-2.5">
              {versions.map((ver) => {
                const isActive = String(ver.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
                return (
                  <div
                    key={ver.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                        : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-slate-800 dark:bg-slate-700 text-white">
                            {ver.revision_no || 'Rev.00'}
                          </span>
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700">
                              <CheckCircle2 size={11} />
                              <span>ACTIVE (ฉบับใช้งานปัจจุบัน)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              <AlertTriangle size={11} />
                              <span>OBSOLETE (ยกเลิกใช้งาน)</span>
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 font-mono">
                            {formatBytes(ver.file_size)}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 break-all">
                          {ver.file_name}
                        </p>

                        {ver.revision_note && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            หมายเหตุ: {ver.revision_note}
                          </p>
                        )}

                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          อัปโหลดโดย: <strong>{ver.uploaded_by || '-'}</strong> •{' '}
                          {ver.created_at ? ver.created_at.replace('T', ' ').slice(0, 16) : '-'}
                          {!isActive && ver.superseded_at && (
                            <span className="text-rose-600 dark:text-rose-400">
                              {' '}• ยกเลิกเมื่อ {ver.superseded_at.replace('T', ' ').slice(0, 16)}
                              {ver.superseded_by ? ` (${ver.superseded_by})` : ''}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPreview(ver)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>เปิดดู</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownload(ver)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <Download size={13} />
                          <span>โหลด</span>
                        </button>
                        {!isActive && (
                          <button
                            type="button"
                            disabled={restoringId === ver.id}
                            onClick={() => handleRestore(ver)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <RotateCcw size={13} className={restoringId === ver.id ? 'animate-spin' : ''} />
                            <span>กู้คืน</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
