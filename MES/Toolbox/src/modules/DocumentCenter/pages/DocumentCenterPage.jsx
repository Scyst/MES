import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FolderOpen, Search, Upload, FolderPlus, Trash2,
  RefreshCw, CheckCircle2, AlertCircle, X, ArrowUpDown, History, HelpCircle
} from 'lucide-react';
import { useAuth } from '../../../shared/contexts/AuthContext';
import { documentCenterApi } from '../../../shared/services/documentCenterApi';
import BreadcrumbBar from '../components/BreadcrumbBar';
import DocumentTable from '../components/DocumentTable';
import UploadModal from '../components/UploadModal';
import NewFolderModal from '../components/NewFolderModal';
import RenameModal from '../components/RenameModal';
import MoveModal from '../components/MoveModal';
import ReviseModal from '../components/ReviseModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import VersionHistoryModal from '../components/VersionHistoryModal';
import DocumentGuideModal from '../components/DocumentGuideModal';

export default function DocumentCenterPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentFolderPath = searchParams.get('folder') || '';

  // Permissions: admin, creator, qc, or explicit PBAC permission manage_documents
  const canManage = Boolean(
    user?.role === 'admin' ||
    user?.role === 'creator' ||
    user?.role === 'qc' ||
    user?.permissions?.includes('manage_documents')
  );

  // Core Data States
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [includeObsolete, setIncludeObsolete] = useState(false);
  const [folderTree, setFolderTree] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalRecords: 0,
    limit: 30,
  });

  // Selection state for batch operations
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Modal Visibility States
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState({ isOpen: false, item: null });
  const [moveTarget, setMoveTarget] = useState({ isOpen: false, item: null });
  const [reviseTarget, setReviseTarget] = useState({ isOpen: false, item: null });
  const [deleteTarget, setDeleteTarget] = useState({ isOpen: false, items: [] });
  const [previewDoc, setPreviewDoc] = useState({ isOpen: false, doc: null });
  const [historyTarget, setHistoryTarget] = useState({ isOpen: false, doc: null });
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  // Toast / Status Message
  const [toast, setToast] = useState(null);
  const searchDebounceRef = useRef(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Documents
  const loadDocuments = useCallback(async (page = 1, search = '', path = '', sort = sortBy, showObsolete = includeObsolete) => {
    try {
      setLoading(true);
      const res = await documentCenterApi.getDocuments(page, 30, search, path, sort, showObsolete);
      if (res.success) {
        setItems(res.data || []);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      } else {
        showToast(res.message || 'ไม่สามารถโหลดข้อมูลเอกสารได้', 'error');
      }
    } catch (err) {
      showToast(err.message || 'เกิดข้อผิดพลาดในการโหลดเอกสาร', 'error');
    } finally {
      setLoading(false);
    }
  }, [sortBy, includeObsolete]);

  // Fetch Folder Tree for dropdowns
  const loadFolderTree = useCallback(async () => {
    try {
      const res = await documentCenterApi.getFolderTree();
      if (res.success && Array.isArray(res.data)) {
        setFolderTree(res.data);
      }
    } catch (err) {
      console.warn('Could not load folder tree:', err);
    }
  }, []);

  // Initial Load of Folder Tree
  useEffect(() => {
    loadFolderTree();
  }, [loadFolderTree]);

  // Load documents whenever currentFolderPath, sortBy, or includeObsolete changes
  useEffect(() => {
    setSelectedIds(new Set());
    loadDocuments(1, searchTerm, currentFolderPath, sortBy, includeObsolete);
  }, [currentFolderPath, sortBy, includeObsolete, loadDocuments]);

  // Handle Search input change with 350ms debounce
  const handleSearchChange = (val) => {
    setSearchTerm(val);
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    searchDebounceRef.current = setTimeout(() => {
      setSelectedIds(new Set());
      loadDocuments(1, val, currentFolderPath, sortBy, includeObsolete);
    }, 350);
  };

  // Navigate into / out of folders (sync with URL Search Params for browser back/forward)
  const handleNavigateFolder = (newPath) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (newPath) {
        next.set('folder', newPath);
      } else {
        next.delete('folder');
      }
      return next;
    });
    setSearchTerm('');
    setSelectedIds(new Set());
  };

  // Page change
  const handlePageChange = (newPage) => {
    setSelectedIds(new Set());
    loadDocuments(newPage, searchTerm, currentFolderPath, sortBy, includeObsolete);
  };

  // Refresh current view
  const handleRefresh = () => {
    setSelectedIds(new Set());
    loadDocuments(pagination.currentPage, searchTerm, currentFolderPath, sortBy, includeObsolete);
    loadFolderTree();
  };

  // Archive old/duplicate document as OBSOLETE without deleting physical file
  const handleMarkObsolete = async (item) => {
    const confirmed = window.confirm(
      `กรุณายืนยันการจัดเก็บ '${item.file_name}' (${item.revision_no || 'Rev.00'}) เป็นฉบับยกเลิก (OBSOLETE)\nเอกสารจะถูกจัดเก็บในประวัติอ้างอิง และไม่แสดงในมุมมองผู้ใช้งานทั่วไป`
    );
    if (!confirmed) return;

    try {
      const res = await documentCenterApi.archiveObsolete({ document_id: item.id });
      if (res.success) {
        showToast(res.message || 'จัดเก็บเอกสารเป็น OBSOLETE เรียบร้อยแล้ว', 'success');
        handleRefresh();
      } else {
        showToast(res.message || 'ไม่สามารถเปลี่ยนสถานะเอกสารได้', 'error');
      }
    } catch (err) {
      showToast(err.message || 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะเอกสาร', 'error');
    }
  };

  // Restore an OBSOLETE document back to ACTIVE
  const handleRestoreVersion = async (item) => {
    const confirmed = window.confirm(
      `ยืนยันการกู้คืน '${item.file_name}' (${item.revision_no || 'Rev.00'}) กลับมาเป็นฉบับใช้งานปัจจุบัน (ACTIVE)?`
    );
    if (!confirmed) return;

    try {
      const res = await documentCenterApi.restoreVersion(item.id);
      if (res.success) {
        showToast(res.message || 'กู้คืนเวอร์ชันเรียบร้อยแล้ว', 'success');
        handleRefresh();
      } else {
        showToast(res.message || 'ไม่สามารถกู้คืนเวอร์ชันได้', 'error');
      }
    } catch (err) {
      showToast(err.message || 'เกิดข้อผิดพลาดในการกู้คืนเวอร์ชัน', 'error');
    }
  };

  // Selection handlers
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = (checked) => {
    if (checked) {
      const allIds = items.map((it) => it.id).filter(Boolean);
      setSelectedIds(new Set(allIds));
    } else {
      setSelectedIds(new Set());
    }
  };

  // Trigger batch delete
  const handleBatchDeleteClick = () => {
    const selectedItems = items.filter((it) => it.id && selectedIds.has(it.id));
    if (selectedItems.length > 0) {
      setDeleteTarget({ isOpen: true, items: selectedItems });
    }
  };

  return (
    <div className="mes-page-container flex flex-col h-full gap-3 overflow-hidden">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold animate-in slide-in-from-bottom-5 duration-200 border ${
            toast.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/90 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
              : 'bg-emerald-50 dark:bg-emerald-950/90 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Header section (Uses standard .mes-page-header tokens) */}
      <div className="mes-page-header mb-0">
        <div>
          <h1 className="mes-page-title">
            <FolderOpen className="text-blue-600 w-6 h-6" /> Document Center
          </h1>
          <p className="mes-page-subtitle">
            ศูนย์กลางจัดเก็บและจัดการเอกสารโรงงาน (WI, SOP, Drawing, 3D CAD Models) พร้อมระบบลายน้ำความปลอดภัย DLP
          </p>
        </div>

        {/* Action Buttons (Uses standard .mes-btn tokens) */}
        <div className="flex items-center gap-2 flex-wrap">
          {canManage && selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBatchDeleteClick}
              className="mes-btn-danger"
            >
              <Trash2 size={14} />
              <span>ลบที่เลือก ({selectedIds.size})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            title="รีเฟรชข้อมูล"
            className="mes-btn-icon cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setIsGuideOpen(true)}
            title="คู่มือการใช้งานและแบบตรวจรับ UAT"
            className="mes-btn-secondary cursor-pointer"
          >
            <HelpCircle size={14} className="text-blue-600 dark:text-blue-400" />
            <span>คู่มือการใช้งาน</span>
          </button>

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setIsNewFolderOpen(true)}
                className="mes-btn-secondary cursor-pointer"
              >
                <FolderPlus size={14} className="text-amber-500" />
                <span>+ โฟลเดอร์ใหม่</span>
              </button>

              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="mes-btn-primary cursor-pointer"
              >
                <Upload size={14} />
                <span>+ อัปโหลดเอกสาร</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Unified Toolbar (Uses standard .mes-filter-bar tokens) */}
      <div className="mes-filter-bar">
        <BreadcrumbBar
          currentFolderPath={currentFolderPath}
          onNavigate={handleNavigateFolder}
        />

        {/* Controls: Sort + Obsolete Toggle + Global Search */}
        <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs">
            <ArrowUpDown size={13} className="text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-200 font-medium focus:outline-none cursor-pointer"
              aria-label="เรียงลำดับเอกสาร"
            >
              <option value="newest">อัปเดตล่าสุด</option>
              <option value="name_asc">ชื่อไฟล์ A → Z</option>
              <option value="name_desc">ชื่อไฟล์ Z → A</option>
            </select>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setIncludeObsolete((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                includeObsolete
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
              title="เปิด/ปิดการแสดงไฟล์เก่าที่ถูกยกเลิกใช้งานแล้ว (สำหรับผู้ดูแลเอกสาร)"
            >
              <History size={13} />
              <span>แสดงฉบับยกเลิก (Obsolete)</span>
            </button>
          )}

          <div className="relative flex-1 lg:w-72">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="ค้นหาชื่อไฟล์, คำอธิบาย, ผู้อัปโหลด..."
              className="mes-input pl-8 pr-7"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
            {searchTerm && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Document Table */}
      <DocumentTable
        items={items}
        loading={loading}
        canManage={canManage}
        currentFolderPath={currentFolderPath}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onSelectAll={handleSelectAll}
        onNavigateFolder={handleNavigateFolder}
        onPreview={(doc) => setPreviewDoc({ isOpen: true, doc })}
        onDownload={(doc) => {
          window.location.href = documentCenterApi.getViewUrl(doc.id, true);
        }}
        onRename={(item) => setRenameTarget({ isOpen: true, item })}
        onMove={(item) => setMoveTarget({ isOpen: true, item })}
        onRevise={(item) => setReviseTarget({ isOpen: true, item })}
        onDelete={(item) => setDeleteTarget({ isOpen: true, items: [item] })}
        onShowHistory={(doc) => setHistoryTarget({ isOpen: true, doc })}
        onMarkObsolete={handleMarkObsolete}
        onRestoreVersion={handleRestoreVersion}
        pagination={pagination}
        onPageChange={handlePageChange}
      />

      {/* Modals */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        currentFolderPath={currentFolderPath}
        folderTree={folderTree}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <NewFolderModal
        isOpen={isNewFolderOpen}
        onClose={() => setIsNewFolderOpen(false)}
        currentFolderPath={currentFolderPath}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <RenameModal
        item={renameTarget.item}
        isOpen={renameTarget.isOpen}
        onClose={() => setRenameTarget({ isOpen: false, item: null })}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <MoveModal
        item={moveTarget.item}
        isOpen={moveTarget.isOpen}
        folderTree={folderTree}
        onClose={() => setMoveTarget({ isOpen: false, item: null })}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <ReviseModal
        item={reviseTarget.item}
        isOpen={reviseTarget.isOpen}
        onClose={() => setReviseTarget({ isOpen: false, item: null })}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <DeleteConfirmModal
        items={deleteTarget.items}
        isOpen={deleteTarget.isOpen}
        onClose={() => setDeleteTarget({ isOpen: false, items: [] })}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <DocumentPreviewModal
        doc={previewDoc.doc}
        isOpen={previewDoc.isOpen}
        onClose={() => setPreviewDoc({ isOpen: false, doc: null })}
      />

      <VersionHistoryModal
        doc={historyTarget.doc}
        isOpen={historyTarget.isOpen}
        onClose={() => setHistoryTarget({ isOpen: false, doc: null })}
        onPreview={(doc) => setPreviewDoc({ isOpen: true, doc })}
        onDownload={(doc) => {
          window.location.href = documentCenterApi.getViewUrl(doc.id, true);
        }}
        onRestored={(msg) => {
          showToast(msg, 'success');
          handleRefresh();
        }}
      />

      <DocumentGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </div>
  );
}
