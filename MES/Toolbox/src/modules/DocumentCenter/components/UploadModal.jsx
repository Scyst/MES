import React, { useState, useRef, useEffect } from 'react';
import {
  X, Upload, FileText, AlertCircle, CheckCircle2, RefreshCw, ShieldCheck, Trash2, Loader2, FolderPlus
} from 'lucide-react';
import { documentCenterApi } from '../../../shared/services/documentCenterApi';

export default function UploadModal({ isOpen, onClose, currentFolderPath, folderTree = [], onSuccess }) {
  const [queue, setQueue] = useState([]);
  const [category, setCategory] = useState(currentFolderPath || '');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingMatches, setCheckingMatches] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const matchCheckTimerRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setCategory(currentFolderPath || '');
      setQueue([]);
      setDescription('');
      setError('');
      setProgress({ done: 0, total: 0 });
    }
  }, [isOpen, currentFolderPath]);

  const queueFileSignature = queue.map((q) => `${q.id}:${q.subFolder || ''}:${q.file.name}`).join('|');

  useEffect(() => {
    if (!isOpen || queue.length === 0) return undefined;

    if (matchCheckTimerRef.current) {
      clearTimeout(matchCheckTimerRef.current);
    }

    matchCheckTimerRef.current = setTimeout(async () => {
      try {
        setCheckingMatches(true);
        const baseCat = category.trim();
        const groups = new Map();
        queue.forEach((item, idx) => {
          const effCat = item.subFolder
            ? (baseCat ? `${baseCat}/${item.subFolder}` : item.subFolder)
            : baseCat;
          if (!groups.has(effCat)) groups.set(effCat, []);
          groups.get(effCat).push({ idx, name: item.file.name });
        });

        const matchByIndex = new Map();
        await Promise.all(
          Array.from(groups.entries()).map(async ([effCat, groupItems]) => {
            const res = await documentCenterApi.checkUploadMatches(
              effCat,
              groupItems.map((g) => g.name)
            );
            if (res.success && Array.isArray(res.data)) {
              groupItems.forEach((g, pos) => {
                if (res.data[pos]) {
                  matchByIndex.set(g.idx, res.data[pos]);
                }
              });
            }
          })
        );

        setQueue((prev) =>
          prev.map((item, idx) => {
            if (item.status === 'done') return item;
            const matchInfo = matchByIndex.get(idx);
            if (!matchInfo) return item;
            const matchedDoc = matchInfo.matched_doc || null;
            return {
              ...item,
              matchedDoc,
              matchType: matchInfo.match_type || null,
              mode: item.userTouchedMode ? item.mode : matchedDoc ? 'revise' : 'new',
              revisionNo: item.userTouchedRev
                ? item.revisionNo
                : matchInfo.suggested_revision_no || item.revisionNo || 'Rev.00',
            };
          })
        );
      } catch (err) {
        console.warn('Batch match check failed:', err);
      } finally {
        setCheckingMatches(false);
      }
    }, 250);

    return () => {
      if (matchCheckTimerRef.current) {
        clearTimeout(matchCheckTimerRef.current);
      }
    };
  }, [isOpen, category, queueFileSignature]);

  if (!isOpen) return null;

  const appendFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setError('');
    setQueue((prev) => {
      const existingNames = new Set(prev.map((q) => `${q.subFolder || ''}/${q.file.name}:${q.file.size}`));
      const nextItems = incoming
        .map((f) => {
          const relPath = f.webkitRelativePath || '';
          const relParts = relPath ? relPath.split('/').filter(Boolean) : [];
          const subFolder = relParts.length > 1 ? relParts.slice(0, -1).join('/') : '';
          return { file: f, subFolder, dedupeKey: `${subFolder}/${f.name}:${f.size}` };
        })
        .filter((entry) => !existingNames.has(entry.dedupeKey))
        .map((entry, idx) => ({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${idx}`,
          file: entry.file,
          subFolder: entry.subFolder,
          mode: 'new',
          matchedDoc: null,
          matchType: null,
          revisionNo: 'Rev.00',
          userTouchedMode: false,
          userTouchedRev: false,
          status: 'pending',
          errorMsg: '',
        }));
      return [...prev, ...nextItems];
    });
  };

  const handleFileChange = (e) => {
    appendFiles(e.target.files);
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    appendFiles(e.dataTransfer.files);
  };

  const removeQueueItem = (id) => {
    if (loading) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const updateItemField = (id, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const applyBulkModeToMatched = (targetMode) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.matchedDoc ? { ...item, mode: targetMode, userTouchedMode: true } : item
      )
    );
  };

  const matchedCount = queue.filter((q) => Boolean(q.matchedDoc)).length;
  const pendingCount = queue.filter((q) => q.status !== 'done').length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const targets = queue.filter((q) => q.status !== 'done');
    if (targets.length === 0) {
      setError('กรุณาเลือกไฟล์อย่างน้อย 1 ไฟล์ที่ต้องการอัปโหลด');
      return;
    }

    setLoading(true);
    setError('');
    setProgress({ done: 0, total: targets.length });

    let uploadedNew = 0;
    let revisedExisting = 0;
    let failedCount = 0;

    for (let i = 0; i < targets.length; i += 1) {
      const item = targets[i];
      updateItemField(item.id, { status: 'uploading', errorMsg: '' });

      try {
        const formData = new FormData();
        formData.append('doc_file', item.file);
        formData.append('revision_no', (item.revisionNo || 'Rev.00').trim());

        let res;
        if (item.mode === 'revise' && item.matchedDoc?.id) {
          formData.append('document_id', item.matchedDoc.id);
          formData.append('revision_note', description.trim());
          res = await documentCenterApi.reviseDocument(formData);
          if (res.success) revisedExisting += 1;
        } else {
          const baseCat = category.trim();
          const effectiveCategory = item.subFolder
            ? (baseCat ? `${baseCat}/${item.subFolder}` : item.subFolder)
            : baseCat;
          formData.append('category', effectiveCategory);
          formData.append('file_description', description.trim());
          res = await documentCenterApi.uploadDocument(formData);
          if (res.success) uploadedNew += 1;
        }

        if (res.success) {
          updateItemField(item.id, { status: 'done', errorMsg: '' });
        } else {
          failedCount += 1;
          updateItemField(item.id, {
            status: 'error',
            errorMsg: res.message || 'อัปโหลดไม่สำเร็จ',
          });
        }
      } catch (err) {
        failedCount += 1;
        updateItemField(item.id, {
          status: 'error',
          errorMsg: err.message || 'เกิดข้อผิดพลาดระหว่างอัปโหลด',
        });
      }

      setProgress({ done: i + 1, total: targets.length });
    }

    setLoading(false);

    if (failedCount === 0) {
      const summaryParts = [];
      if (uploadedNew > 0) summaryParts.push(`อัปโหลดใหม่ ${uploadedNew} ไฟล์`);
      if (revisedExisting > 0) {
        summaryParts.push(`อัปเดตเวอร์ชัน ${revisedExisting} ไฟล์ (เก็บฉบับเดิมเข้า History)`);
      }
      onSuccess(summaryParts.join(', ') || 'อัปโหลดเอกสารสำเร็จแล้ว');
      onClose();
    } else {
      setError(`อัปโหลดสำเร็จ ${uploadedNew + revisedExisting} ไฟล์, ไม่สำเร็จ ${failedCount} ไฟล์ — สามารถกดลองใหม่เฉพาะไฟล์ที่ค้างได้`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Upload size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                อัปโหลดเอกสารแบบกลุ่ม / หลายไฟล์ (Batch Smart Upload)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ลากวาง Drawing/SOP หลายไฟล์พร้อมกันได้ ระบบตรวจจับรหัสไฟล์ซ้ำให้อัตโนมัติ (สูงสุด 50MB/ไฟล์)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* ISO Revision Control Strip */}
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 text-[11px]">
              <ShieldCheck size={16} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong>การควบคุมเวอร์ชันเอกสาร (ISO 9001):</strong> เมื่อเลือกโหมด Revise เอกสารฉบับเดิมจะถูกเปลี่ยนสถานะเป็น <code className="font-bold">OBSOLETE</code> เพื่อจัดเก็บในประวัติเวอร์ชัน (Version History) และแสดงเฉพาะฉบับล่าสุด (ACTIVE) ในมุมมองผู้ใช้งานทั่วไป
              </span>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Folder Category */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                โฟลเดอร์ปลายทาง (Category / Folder Path)
              </label>
              <input
                type="text"
                list="folderTreeList"
                value={category}
                disabled={loading}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="เว้นว่างไว้เพื่อเก็บที่ราก (Root) หรือพิมพ์ชื่อโฟลเดอร์ย่อย"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none text-slate-800 dark:text-slate-100"
              />
              <datalist id="folderTreeList">
                {folderTree.map((f, idx) => (
                  <option key={idx} value={f} />
                ))}
              </datalist>
            </div>

            {/* Drag & Drop Multi-file & Folder Area */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !loading && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-5 text-center transition-all ${
                loading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              } ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                  : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                disabled={loading}
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={folderInputRef}
                type="file"
                webkitdirectory=""
                directory=""
                multiple
                disabled={loading}
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-1.5">
                <Upload size={20} />
              </div>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                ลากไฟล์หลายๆ ไฟล์มาวางที่นี่ หรือเลือกนำเข้าด้านล่าง (เพิ่มต่อเนื่องได้)
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 mb-2.5">
                PDF, DOCX, XLSX, STEP, STL, PNG, JPG, ZIP (สูงสุด 50MB ต่อไฟล์)
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={loading}
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Upload size={13} />
                  <span>เลือกไฟล์ (หลายไฟล์)</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={(e) => {
                    e.stopPropagation();
                    folderInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <FolderPlus size={13} />
                  <span>เลือกทั้งโฟลเดอร์</span>
                </button>
              </div>
            </div>

            {/* Queued Files List */}
            {queue.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      รายการรอนำเข้า ({queue.length} ไฟล์)
                    </span>
                    {checkingMatches && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400">
                        <Loader2 size={12} className="animate-spin" />
                        กำลังตรวจรหัสซ้ำ...
                      </span>
                    )}
                  </div>

                  {matchedCount > 0 && !loading && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyBulkModeToMatched('revise')}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-200/70 transition-colors cursor-pointer"
                      >
                        ใช้ Revise ทั้งหมดที่ซ้ำ ({matchedCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => applyBulkModeToMatched('new')}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                      >
                        อัปโหลดแยกทั้งหมด
                      </button>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto bg-slate-50/50 dark:bg-slate-950/40">
                  {queue.map((item) => {
                    const isMatched = Boolean(item.matchedDoc);
                    return (
                      <div key={item.id} className="p-2.5 flex items-center gap-2.5 text-xs">
                        <div className="shrink-0">
                          {item.status === 'done' ? (
                            <CheckCircle2 size={16} className="text-emerald-500" />
                          ) : item.status === 'uploading' ? (
                            <Loader2 size={16} className="text-blue-500 animate-spin" />
                          ) : item.status === 'error' ? (
                            <AlertCircle size={16} className="text-red-500" />
                          ) : (
                            <FileText size={16} className="text-slate-400" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[230px]">
                              {item.file.name}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {(item.file.size / 1024 / 1024).toFixed(2)} MB
                            </span>
                            {item.subFolder && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 truncate max-w-[160px]">
                                📁 {item.subFolder}
                              </span>
                            )}
                          </div>

                          {isMatched ? (
                            <p className="text-[10px] text-amber-700 dark:text-amber-300 mt-0.5 truncate">
                              พบไฟล์เดิม: <strong>{item.matchedDoc.file_name}</strong> ({item.matchedDoc.revision_no})
                            </p>
                          ) : (
                            <p className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                              ไฟล์ใหม่ในโฟลเดอร์นี้
                            </p>
                          )}

                          {item.errorMsg && (
                            <p className="text-[10px] text-red-600 dark:text-red-400 mt-0.5">
                              {item.errorMsg}
                            </p>
                          )}
                        </div>

                        {isMatched && item.status !== 'done' && (
                          <select
                            value={item.mode}
                            disabled={loading}
                            onChange={(e) =>
                              updateItemField(item.id, {
                                mode: e.target.value,
                                userTouchedMode: true,
                              })
                            }
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border outline-none cursor-pointer ${
                              item.mode === 'revise'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <option value="revise">อัปเดตเวอร์ชัน (Revise)</option>
                            <option value="new">นำเข้าเป็นเอกสารใหม่</option>
                          </select>
                        )}

                        <input
                          type="text"
                          value={item.revisionNo}
                          disabled={loading || item.status === 'done'}
                          onChange={(e) =>
                            updateItemField(item.id, {
                              revisionNo: e.target.value,
                              userTouchedRev: true,
                            })
                          }
                          title="เลขเวอร์ชัน (Revision)"
                          className="w-20 px-2 py-1 rounded-lg text-[11px] font-mono text-center bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                        />

                        {!loading && (
                          <button
                            type="button"
                            onClick={() => removeQueueItem(item.id)}
                            title="นำออกจากรายการ"
                            className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Shared Description / Revision Note */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                คำอธิบาย / หมายเหตุการแก้ไข (ใช้ร่วมกันทุกไฟล์ในชุดนี้ - ไม่บังคับ)
              </label>
              <textarea
                rows={2}
                value={description}
                disabled={loading}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="เช่น อัปเดต Drawing Model W24 ตาม ECN-2026-12"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none text-slate-800 dark:text-slate-100 resize-none"
              />
            </div>

            {loading && progress.total > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  <span>กำลังนำเข้าเอกสารทีละไฟล์...</span>
                  <span>{progress.done} / {progress.total}</span>
                </div>
                <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={loading || pendingCount === 0}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>กำลังอัปโหลด ({progress.done}/{progress.total})...</span>
                </>
              ) : (
                <>
                  <Upload size={14} />
                  <span>ยืนยันนำเข้า ({pendingCount} ไฟล์)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
