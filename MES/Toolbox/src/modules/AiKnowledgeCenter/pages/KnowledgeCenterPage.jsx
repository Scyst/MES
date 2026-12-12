import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen, Upload, ShieldAlert, CheckCircle2, XCircle, Clock,
  Search, RefreshCw, Eye, FileText, Sparkles, Ban, Layers, AlertTriangle, X,
  Wand2, Save, Trash2
} from 'lucide-react';
import { aiKnowledgeApi } from '../../../shared/services/aiKnowledgeApi';
import AiMarkdownContent from '../../../shared/components/AiMarkdownContent';
import { extractPdfToMarkdown } from '../../../shared/utils/pdfExtractor';

const CATEGORY_OPTIONS = [
  { value: 'SOP_WI', label: 'SOP / วิธีปฏิบัติงาน (WI)' },
  { value: 'QA_ISO', label: 'QA / ISO / มาตรฐานตรวจรับ' },
  { value: 'PAINT_SHOP', label: 'Paint Shop / เคมีชุบ-พ่นสี' },
  { value: 'PE_MAINTENANCE', label: 'PE / ซ่อมบำรุงเครื่องจักร' },
  { value: 'SAFETY_ENV', label: 'ความปลอดภัย / สิ่งแวดล้อม / รง.4' },
  { value: 'EXECUTIVE', label: 'นโยบาย / ผู้บริหาร' },
  { value: 'GENERAL', label: 'คู่มือทั่วไป' },
];

const SCOPE_OPTIONS = [
  { value: 'ALL_STAFF', label: 'พนักงานทั่วไป (ALL_STAFF)' },
  { value: 'ENGINEER_QA', label: 'วิศวกร / QA / PE (ENGINEER_QA)' },
  { value: 'EXEC_ONLY', label: 'ผู้บริหารเท่านั้น (EXEC_ONLY)' },
];

const STATUS_BADGES = {
  PENDING_REVIEW: {
    label: 'รอตรวจสอบ',
    cls: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700',
    icon: Clock,
  },
  APPROVED: {
    label: 'อนุมัติแล้ว (Live RAG)',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-700',
    icon: CheckCircle2,
  },
  REJECTED: {
    label: 'ปฏิเสธ',
    cls: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-700',
    icon: XCircle,
  },
  SUPERSEDED: {
    label: 'ถูกแทนที่ / ปิดใช้งาน',
    cls: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
    icon: Ban,
  },
};

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

export default function KnowledgeCenterPage() {
  const [docs, setDocs] = useState([]);
  const [stats, setStats] = useState({
    total_docs: 0,
    pending_count: 0,
    approved_count: 0,
    rejected_count: 0,
    kc_chunks: 0,
    live_rag_total_chunks: 0,
    live_rag_size_mb: 0,
  });
  const [isReviewer, setIsReviewer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Upload Modal
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('SOP_WI');
  const [uploadRevision, setUploadRevision] = useState('Rev.1');
  const [uploadScope, setUploadScope] = useState('ALL_STAFF');
  const [uploadManualMd, setUploadManualMd] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pdfExtracting, setPdfExtracting] = useState(false);
  const [pdfExtractStatus, setPdfExtractStatus] = useState('');

  // Review / Detail Modal
  const [reviewDoc, setReviewDoc] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewExtracting, setReviewExtracting] = useState(false);
  const [reviewExtractStatus, setReviewExtractStatus] = useState('');
  const [aiCleaning, setAiCleaning] = useState(false);
  const [aiCleanStatus, setAiCleanStatus] = useState('');
  const [reviewTab, setReviewTab] = useState('edit'); // 'edit' | 'preview'
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('GENERAL');
  const [editRevision, setEditRevision] = useState('Rev.1');
  const [editScope, setEditScope] = useState('ALL_STAFF');
  const [editMarkdown, setEditMarkdown] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [supersedeDocId, setSupersedeDocId] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.list({
        status: statusFilter,
        category: categoryFilter,
        q: debouncedQuery,
      });
      if (res?.success && res.data) {
        setDocs(res.data.documents || []);
        setStats(res.data.stats || {});
        setIsReviewer(Boolean(res.data.is_reviewer));
      } else {
        setErrorMsg(res?.message || 'ไม่สามารถโหลดรายการเอกสารได้');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, debouncedQuery]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 5000);
  };

  const approvedDocsForSupersede = useMemo(
    () => docs.filter((d) => d.status === 'APPROVED' && (!reviewDoc || d.doc_id !== reviewDoc.doc_id)),
    [docs, reviewDoc]
  );

  const handleOpenReview = async (docId) => {
    setReviewLoading(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.detail(docId);
      if (res?.success && res.data) {
        const d = res.data;
        setReviewDoc(d);
        setEditTitle(d.title || '');
        setEditCategory(d.category || 'GENERAL');
        setEditRevision(d.revision || 'Rev.1');
        setEditScope(d.access_scope || 'ALL_STAFF');
        setEditMarkdown(d.extracted_markdown || '');
        setReviewNote(d.review_note || '');
        setSupersedeDocId('');
        setReviewExtractStatus('');
        setAiCleanStatus('');
        setReviewTab(isReviewer && d.status === 'PENDING_REVIEW' ? 'edit' : 'preview');
      } else {
        setErrorMsg(res?.message || 'ไม่พบรายละเอียดเอกสาร');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'ไม่สามารถโหลดรายละเอียดเอกสารได้');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleSelectUploadFile = async (file) => {
    setUploadFile(file);
    setPdfExtractStatus('');
    if (!file) return;
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    if (file.name.toLowerCase().endsWith('.pdf')) {
      setPdfExtracting(true);
      setErrorMsg('');
      try {
        const result = await extractPdfToMarkdown(file, {
          onProgress: (msg) => setPdfExtractStatus(msg),
          ocrPageFn: aiKnowledgeApi.ocrPage,
        });
        if (result.markdown) {
          setUploadManualMd(result.markdown);
          setPdfExtractStatus(
            `สกัดข้อความสำเร็จ ${result.pagesRead}/${result.pageCount} หน้า (${result.charCount.toLocaleString()} ตัวอักษร${
              result.ocrPagesUsed > 0 ? ` • Vision OCR ${result.ocrPagesUsed} หน้า` : ''
            })`
          );
        } else {
          setPdfExtractStatus('ไม่พบข้อความใน PDF นี้ กรุณาวางข้อความในช่องด้านล่างเพิ่มเติม');
        }
      } catch (err) {
        setPdfExtractStatus(`สกัดข้อความ PDF ไม่สำเร็จ: ${err?.message || 'กรุณาตรวจสอบไฟล์'}`);
      } finally {
        setPdfExtracting(false);
      }
    }
  };

  const handleReExtractPdfInReview = async () => {
    if (!reviewDoc) return;
    setReviewExtracting(true);
    setErrorMsg('');
    setReviewExtractStatus('กำลังดาวน์โหลดไฟล์ PDF ต้นฉบับจาก Staging...');
    try {
      const arrayBuf = await aiKnowledgeApi.fetchRawFile(reviewDoc.doc_id);
      const result = await extractPdfToMarkdown(arrayBuf, {
        onProgress: (msg) => setReviewExtractStatus(msg),
        ocrPageFn: aiKnowledgeApi.ocrPage,
      });
      if (result.markdown) {
        setEditMarkdown(result.markdown);
        setReviewTab('edit');
        setReviewExtractStatus(
          `ดึงข้อความจาก PDF สำเร็จ ${result.pagesRead}/${result.pageCount} หน้า (${result.charCount.toLocaleString()} ตัวอักษร${
            result.ocrPagesUsed > 0 ? ` • Vision OCR ${result.ocrPagesUsed} หน้า` : ''
          })`
        );
      } else {
        setReviewExtractStatus('ไม่พบข้อความในไฟล์ PDF นี้');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'ไม่สามารถดึงข้อความจาก PDF ได้');
      setReviewExtractStatus('');
    } finally {
      setReviewExtracting(false);
    }
  };

  const estimatedChunks = useMemo(() => {
    const len = editMarkdown.trim().length;
    if (len < 20) return 0;
    return Math.max(1, Math.ceil(len / 950));
  }, [editMarkdown]);

  const handleAiCleanup = async () => {
    const src = editMarkdown.trim();
    if (src.length < 20) {
      setErrorMsg('กรุณาดึงข้อความหรือวางเนื้อหาอย่างน้อย 20 ตัวอักษรก่อนให้ AI ปรับปรุง');
      return;
    }
    setAiCleaning(true);
    setErrorMsg('');

    // Split by "## หน้า " if present, otherwise split into ~3500-char paragraph chunks
    let parts = src.split(/(?=^##\s+หน้า\s+\d+)/m).map((p) => p.trim()).filter(Boolean);
    if (parts.length <= 1 && src.length > 3500) {
      parts = [];
      const paragraphs = src.split(/\n{2,}/);
      let buf = '';
      for (const para of paragraphs) {
        if (buf.length + para.length + 2 > 3500 && buf) {
          parts.push(buf.trim());
          buf = para;
        } else {
          buf = buf ? `${buf}\n\n${para}` : para;
        }
      }
      if (buf.trim()) parts.push(buf.trim());
    }

    try {
      const cleanedParts = [];
      for (let i = 0; i < parts.length; i++) {
        setAiCleanStatus(`กำลังให้ Local LLM ซ่อมวรรณยุกต์และจัดตาราง ส่วนที่ ${i + 1}/${parts.length}...`);
        const res = await aiKnowledgeApi.aiCleanup(parts[i]);
        if (!res?.success || !res?.data?.cleaned_markdown) {
          throw new Error(res?.message || `ปรับปรุงส่วนที่ ${i + 1} ไม่สำเร็จ`);
        }
        cleanedParts.push(res.data.cleaned_markdown.trim());
      }
      setEditMarkdown(cleanedParts.join('\n\n'));
      setAiCleanStatus(`ปรับปรุงภาษาไทยและจัดตาราง Markdown สำเร็จครบทั้ง ${parts.length} ส่วน (กรุณาตรวจสอบความถูกต้องก่อนอนุมัติ)`);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'เกิดข้อผิดพลาดระหว่างให้ AI ปรับปรุงข้อความ');
      setAiCleanStatus('');
    } finally {
      setAiCleaning(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!reviewDoc) return;
    setActionBusy(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.saveDraft({
        doc_id: reviewDoc.doc_id,
        title: editTitle.trim(),
        category: editCategory,
        revision: editRevision.trim() || 'Rev.1',
        access_scope: editScope,
        extracted_markdown: editMarkdown,
        review_note: reviewNote.trim(),
      });
      if (res?.success) {
        setReviewDoc((prev) => (prev ? { ...prev, dlp_warnings: res.data?.dlp_warnings || [] } : prev));
        showToast(res.message || 'บันทึกฉบับร่างเรียบร้อยแล้ว');
        fetchList();
      } else {
        setErrorMsg(res?.message || 'บันทึกฉบับร่างไม่สำเร็จ');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดระหว่างบันทึกฉบับร่าง');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!reviewDoc) return;
    if (!window.confirm(`กรุณายืนยันการลบเอกสาร #${reviewDoc.doc_id} "${reviewDoc.title}" ออกจากระบบอย่างถาวร`)) {
      return;
    }
    setActionBusy(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.deleteDoc(reviewDoc.doc_id);
      if (res?.success) {
        setReviewDoc(null);
        showToast(res.message || 'ลบเอกสารเรียบร้อยแล้ว');
        fetchList();
      } else {
        setErrorMsg(res?.message || 'ลบเอกสารไม่สำเร็จ');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดระหว่างลบเอกสาร');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadFile && !uploadManualMd.trim()) {
      setErrorMsg('กรุณาแนบไฟล์เอกสาร หรือวางเนื้อหา Markdown');
      return;
    }
    setUploading(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.upload({
        file: uploadFile,
        title: uploadTitle.trim(),
        category: uploadCategory,
        revision: uploadRevision.trim() || 'Rev.1',
        accessScope: uploadScope,
        manualMarkdown: uploadManualMd.trim(),
      });
      if (res?.success) {
        setIsUploadOpen(false);
        setUploadFile(null);
        setUploadTitle('');
        setUploadRevision('Rev.1');
        setUploadManualMd('');
        showToast(res.message || 'ส่งเอกสารเข้าคิวตรวจสอบสำเร็จ');
        fetchList();
      } else {
        setErrorMsg(res?.message || 'อัปโหลดเอกสารไม่สำเร็จ');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดระหว่างอัปโหลดไฟล์');
    } finally {
      setUploading(false);
    }
  };

  const handleApproveAndIndex = async () => {
    if (!reviewDoc) return;
    setActionBusy(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.approveAndIndex({
        doc_id: reviewDoc.doc_id,
        title: editTitle.trim(),
        category: editCategory,
        revision: editRevision.trim() || 'Rev.1',
        access_scope: editScope,
        extracted_markdown: editMarkdown,
        review_note: reviewNote.trim(),
        supersede_doc_id: supersedeDocId ? Number(supersedeDocId) : 0,
      });
      if (res?.success) {
        setReviewDoc(null);
        showToast(res.message || 'อนุมัติและนำเข้าดัชนี RAG สำเร็จ');
        fetchList();
      } else {
        setErrorMsg(res?.message || 'ไม่สามารถอนุมัติและนำเข้า RAG ได้');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดระหว่างสร้าง Vector Embedding');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async () => {
    if (!reviewDoc) return;
    if (!reviewNote.trim()) {
      setErrorMsg('กรุณาระบุเหตุผลการปฏิเสธในช่องหมายเหตุก่อนกดปฏิเสธ');
      return;
    }
    setActionBusy(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.reject({
        doc_id: reviewDoc.doc_id,
        review_note: reviewNote.trim(),
      });
      if (res?.success) {
        setReviewDoc(null);
        showToast(res.message || 'ปฏิเสธเอกสารเรียบร้อยแล้ว');
        fetchList();
      } else {
        setErrorMsg(res?.message || 'ปฏิเสธเอกสารไม่สำเร็จ');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดในการปฏิเสธเอกสาร');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeactivate = async () => {
    if (!reviewDoc) return;
    setActionBusy(true);
    setErrorMsg('');
    try {
      const res = await aiKnowledgeApi.deactivate({
        doc_id: reviewDoc.doc_id,
        review_note: reviewNote.trim() || 'ถอดออกจากดัชนี AI RAG โดยผู้ดูแลระบบ',
      });
      if (res?.success) {
        setReviewDoc(null);
        showToast(res.message || 'ถอดเอกสารออกจากดัชนี AI RAG เรียบร้อยแล้ว');
        fetchList();
      } else {
        setErrorMsg(res?.message || 'ไม่สามารถถอดเอกสารได้');
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'เกิดข้อผิดพลาดในการถอดเอกสาร');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Slim Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-900 dark:text-white leading-tight">
              AI Knowledge Center (คลังความรู้ &amp; คิวอนุมัติเทรน AI)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Human-in-the-Loop RAG Pipeline • อัปโหลดเอกสาร → สแกนความเสี่ยง DLP → แอดมินอนุมัติ → อัปเดตดัชนี On-Premise ทันที
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchList}
            disabled={loading}
            className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            รีเฟรช
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setIsUploadOpen(true);
            }}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            ส่งเอกสารเข้าคิวเทรน AI
          </button>
        </div>
      </div>

      {/* Notifications */}
      {toastMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {toastMsg}
          </span>
          <button type="button" onClick={() => setToastMsg('')} className="text-emerald-700 dark:text-emerald-300">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" /> {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg('')} className="text-rose-700 dark:text-rose-300">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>รอแอดมินตรวจสอบ</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {stats.pending_count ?? 0}
          </div>
          <div className="text-[11px] text-slate-400">Staging Quarantine (AI ยังไม่เห็น)</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>อนุมัติแล้วผ่านระบบนี้</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats.approved_count ?? 0}
          </div>
          <div className="text-[11px] text-slate-400">เพิ่มเข้าดัชนีแล้ว {stats.kc_chunks ?? 0} chunks</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>ดัชนี RAG ออนไลน์ทั้งหมด</span>
            <Layers className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {(stats.live_rag_total_chunks ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400">1024-dim Vector ({stats.live_rag_size_mb ?? 0} MB)</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>สิทธิ์การใช้งานของคุณ</span>
            <Sparkles className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-100">
            {isReviewer ? 'ผู้ตรวจสอบและอนุมัติ (Admin)' : 'ผู้ส่งเอกสาร (Contributor)'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {isReviewer ? 'สามารถตรวจ DLP และอนุมัติเข้า RAG ได้' : 'ส่งเอกสารเข้าคิวและติดตามสถานะได้'}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อเอกสาร, ชื่อไฟล์, หรือผู้ส่ง..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
        >
          <option value="ALL">ทุกสถานะ</option>
          <option value="PENDING_REVIEW">รอตรวจสอบ (Pending)</option>
          <option value="APPROVED">อนุมัติแล้ว (Live RAG)</option>
          <option value="REJECTED">ปฏิเสธ (Rejected)</option>
          <option value="SUPERSEDED">ถูกแทนที่ / ปิดใช้งาน</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
        >
          <option value="ALL">ทุกหมวดหมู่</option>
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>

      {/* Document Queue Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">เอกสาร / ไฟล์ต้นฉบับ</th>
                <th className="py-3 px-3">หมวดหมู่ &amp; Rev</th>
                <th className="py-3 px-3">ขอบเขตสิทธิ์</th>
                <th className="py-3 px-3">ผลสแกน DLP</th>
                <th className="py-3 px-3">สถานะ</th>
                <th className="py-3 px-3">ผู้ส่ง / วันที่</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    กำลังโหลดข้อมูลคลังความรู้...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      ยังไม่มีเอกสารในคิวสำหรับตัวกรองนี้
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      กดปุ่ม &ldquo;ส่งเอกสารเข้าคิวเทรน AI&rdquo; ด้านบนเพื่ออัปโหลด SOP, คู่มือ, หรือภาพมาตรฐานเข้าสู่ระบบ
                    </p>
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const st = STATUS_BADGES[doc.status] || STATUS_BADGES.PENDING_REVIEW;
                  const StatusIcon = st.icon;
                  const warnCount = (doc.dlp_warnings || []).length;
                  const hasCritical = (doc.dlp_warnings || []).some((w) => w.severity === 'CRITICAL' || w.severity === 'HIGH');

                  return (
                    <tr key={doc.doc_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          #{doc.doc_id} {doc.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {doc.file_name} • {formatBytes(doc.file_size_bytes)}
                          {doc.chunk_count > 0 && (
                            <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-medium">
                              ({doc.chunk_count} chunks)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 text-xs font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {doc.category}
                        </span>
                        <div className="text-[11px] text-slate-400 mt-0.5">{doc.revision}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        {doc.access_scope}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {warnCount > 0 ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                            hasCritical
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}>
                            <ShieldAlert className="w-3.5 h-3.5" /> พบ {warnCount} จุดเสี่ยง
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                            ผ่านการตรวจ
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.cls}`}>
                          <StatusIcon className="w-3.5 h-3.5" /> {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        <div className="font-medium">{doc.uploader_name || '-'}</div>
                        <div className="text-[11px] text-slate-400">{doc.created_at}</div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenReview(doc.doc_id)}
                          disabled={reviewLoading}
                          className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
                            isReviewer && doc.status === 'PENDING_REVIEW'
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {isReviewer && doc.status === 'PENDING_REVIEW' ? 'ตรวจสอบ / อนุมัติ' : 'ดูรายละเอียด'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                ส่งเอกสารเข้าคิวเทรน AI (Staging Quarantine)
              </h2>
              <button type="button" onClick={() => setIsUploadOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
                ไฟล์ที่อัปโหลดจะถูกเก็บในพื้นที่ <strong>Staging Quarantine</strong> และสแกนหาข้อมูลอ่อนไหว (PDPA/รหัสผ่าน/ราคา) อัตโนมัติ AI จะยังไม่นำข้อมูลไปตอบจนกว่าผู้ดูแลระบบจะตรวจสอบและกดอนุมัติ
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ชื่อเอกสาร / หัวข้อมาตรฐาน
                </label>
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="เช่น มาตรฐานควบคุมอุณหภูมิเตาอบสีฝุ่น B9"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">หมวดหมู่</label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Revision</label>
                  <input
                    type="text"
                    value={uploadRevision}
                    onChange={(e) => setUploadRevision(e.target.value)}
                    placeholder="Rev.1"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">ขอบเขตสิทธิ์</label>
                  <select
                    value={uploadScope}
                    onChange={(e) => setUploadScope(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {SCOPE_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  แนบไฟล์เอกสาร (.md, .txt, .csv, .docx, .xlsx, .pdf หรือภาพ .png/.jpg สำหรับ Vision OCR • สูงสุด 15 MB)
                </label>
                <input
                  type="file"
                  accept=".md,.txt,.csv,.docx,.xlsx,.pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => handleSelectUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
                {pdfExtractStatus && (
                  <p className={`mt-1.5 text-xs font-medium ${pdfExtracting ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {pdfExtracting ? '⏳ ' : '✓ '}{pdfExtractStatus}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หรือวางข้อความ / Markdown โดยตรง (ไม่บังคับหากแนบไฟล์แล้ว)
                </label>
                <textarea
                  rows={5}
                  value={uploadManualMd}
                  onChange={(e) => setUploadManualMd(e.target.value)}
                  placeholder="วางขั้นตอนปฏิบัติงาน, ค่ามาตรฐาน หรือข้อความที่ต้องการนำเข้าคลังความรู้..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={uploading || pdfExtracting}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                >
                  {pdfExtracting ? 'กำลังสกัดข้อความจาก PDF...' : uploading ? 'กำลังอัปโหลดและสกัดข้อความ...' : 'ส่งเข้าคิวรอตรวจสอบ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Review & Preview Modal */}
      {reviewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  ตรวจสอบเอกสาร #{reviewDoc.doc_id} — {reviewDoc.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ไฟล์: {reviewDoc.file_name} • ผู้ส่ง: {reviewDoc.uploader_name} • สถานะ: {reviewDoc.status}
                </p>
              </div>
              <button type="button" onClick={() => setReviewDoc(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* DLP Warnings Banner */}
              {(reviewDoc.dlp_warnings || []).length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800">
                  <div className="text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5 mb-1.5">
                    <ShieldAlert className="w-4 h-4" /> คำเตือนความปลอดภัยข้อมูล (DLP Pre-Scan) — กรุณาตรวจสอบและลบข้อมูลอ่อนไหวก่อนอนุมัติ
                  </div>
                  <ul className="list-disc pl-5 text-xs text-rose-700 dark:text-rose-200 space-y-0.5">
                    {reviewDoc.dlp_warnings.map((w, idx) => (
                      <li key={idx}>
                        <strong>[{w.severity}]</strong> {w.label} (พบ {w.count} ตำแหน่ง)
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Metadata Controls */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">ชื่อเอกสาร</label>
                  <input
                    type="text"
                    value={editTitle}
                    disabled={!isReviewer}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">หมวดหมู่</label>
                  <select
                    value={editCategory}
                    disabled={!isReviewer}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-70"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Revision</label>
                    <input
                      type="text"
                      value={editRevision}
                      disabled={!isReviewer}
                      onChange={(e) => setEditRevision(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">สิทธิ์</label>
                    <select
                      value={editScope}
                      disabled={!isReviewer}
                      onChange={(e) => setEditScope(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-70"
                    >
                      {SCOPE_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>{s.value}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Editor / Preview Tabs */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setReviewTab('edit')}
                      className={`px-3 py-1.5 ${reviewTab === 'edit' ? 'bg-indigo-600 text-white' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                      แก้ไขข้อความ Markdown ({editMarkdown.length.toLocaleString()} ตัวอักษร • ~{estimatedChunks} chunks)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewTab('preview')}
                      className={`px-3 py-1.5 ${reviewTab === 'preview' ? 'bg-indigo-600 text-white' : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                      ตัวอย่างการแสดงผล (Preview)
                    </button>
                  </div>
                  {isReviewer && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {String(reviewDoc.file_ext || '').toLowerCase() === 'pdf' && (
                        <button
                          type="button"
                          disabled={reviewExtracting || aiCleaning || actionBusy}
                          onClick={handleReExtractPdfInReview}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {reviewExtracting ? 'กำลังดึง PDF...' : 'ดึงข้อความ PDF'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={aiCleaning || reviewExtracting || actionBusy || editMarkdown.trim().length < 20}
                        onClick={handleAiCleanup}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800 inline-flex items-center gap-1.5 disabled:opacity-50"
                        title="ใช้ Local LLM ซ่อมวรรณยุกต์ภาษาไทยที่หายจาก PDF และจัดโครงสร้างตาราง Markdown อัตโนมัติ"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        {aiCleaning ? 'AI กำลังซ่อมข้อความ...' : 'ให้ AI ซ่อมวรรณยุกต์ & จัดตาราง'}
                      </button>
                    </div>
                  )}
                </div>
                {reviewExtractStatus && (
                  <p className={`mb-1.5 text-xs font-medium ${reviewExtracting ? 'text-indigo-600 dark:text-indigo-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {reviewExtracting ? '⏳ ' : '✓ '}{reviewExtractStatus}
                  </p>
                )}
                {aiCleanStatus && (
                  <p className={`mb-1.5 text-xs font-medium ${aiCleaning ? 'text-violet-600 dark:text-violet-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {aiCleaning ? '✨ ' : '✓ '}{aiCleanStatus}
                  </p>
                )}

                {reviewTab === 'edit' ? (
                  <textarea
                    rows={12}
                    value={editMarkdown}
                    readOnly={!isReviewer}
                    onChange={(e) => setEditMarkdown(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 max-h-80 overflow-y-auto text-sm text-slate-800 dark:text-slate-200">
                    <AiMarkdownContent content={editMarkdown || '*ยังไม่มีข้อความ*'} />
                  </div>
                )}
              </div>

              {/* Supersede & Review Note */}
              {isReviewer && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      แทนที่เอกสารเดิม (Version Supersede — ไม่บังคับ)
                    </label>
                    <select
                      value={supersedeDocId}
                      onChange={(e) => setSupersedeDocId(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="">-- ไม่แทนที่เอกสารเดิม (เพิ่มเป็นเอกสารใหม่) --</option>
                      {approvedDocsForSupersede.map((d) => (
                        <option key={d.doc_id} value={d.doc_id}>
                          แทนที่ #{d.doc_id}: {d.title} ({d.revision})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      หมายเหตุการตรวจสอบ / เหตุผลการปฏิเสธ
                    </label>
                    <input
                      type="text"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="ระบุหมายเหตุ (จำเป็นหากกดปฏิเสธเอกสาร)"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 shrink-0">
              <button
                type="button"
                onClick={() => setReviewDoc(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                ปิดหน้าต่าง
              </button>

              {isReviewer && (
                <div className="flex flex-wrap items-center gap-2">
                  {reviewDoc.status !== 'APPROVED' && (
                    <button
                      type="button"
                      disabled={actionBusy || aiCleaning}
                      onClick={handleDeleteDoc}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 dark:border-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบออกจากคิว
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={actionBusy || aiCleaning}
                    onClick={handleSaveDraft}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-slate-800 dark:text-indigo-300 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    บันทึกฉบับร่าง
                  </button>
                  {reviewDoc.status === 'APPROVED' && (
                    <button
                      type="button"
                      disabled={actionBusy || aiCleaning}
                      onClick={handleDeactivate}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-900/30 disabled:opacity-50"
                    >
                      ถอดออกจากดัชนี AI
                    </button>
                  )}
                  {reviewDoc.status !== 'REJECTED' && (
                    <button
                      type="button"
                      disabled={actionBusy || aiCleaning}
                      onClick={handleReject}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
                    >
                      ปฏิเสธเอกสาร
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={actionBusy || aiCleaning}
                    onClick={handleApproveAndIndex}
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {actionBusy ? 'กำลังสร้าง Vector Embedding...' : 'อนุมัติและนำเข้า RAG ทันที'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
