import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Boxes, Package, Search, Filter, RefreshCw, Printer, Download,
  Trash2, QrCode, CheckCircle2, Clock, AlertTriangle, ArrowRight,
  X, CheckSquare, Square, ChevronLeft, ChevronRight, Eye, Layers,
  ExternalLink, FileSpreadsheet, MapPin, Upload, PlusCircle, Pencil, Send
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { QRCodeSVG } from 'qrcode.react';
import { storeApi } from '../../../shared/services/storeApi';
import { storeOfflineEngine } from '../utils/storeOfflineEngine';
import { buildRmZpl, printRmTagElementHtml } from '../utils/rmTagPrinter';
import { isUsbPrinterConnected, sendRawZplToUsb } from '../../Production/utils/thermalPrinter';
import { useModalDismiss } from '../utils/useModalDismiss';
import QuickScannerModal from './QuickScannerModal';

export default function RmReceivingTab() {
  // Filters & State (local Bangkok date)
  const formatLocalYmd = (d) => d.toLocaleDateString('en-CA');
  const nowLocal = new Date();
  const todayStr = formatLocalYmd(nowLocal);
  const firstDayOfMonth = formatLocalYmd(new Date(nowLocal.getFullYear(), nowLocal.getMonth(), 1));

  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(todayStr);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('PENDING'); // Default to PENDING like legacy
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(100);

  // Data
  const [tags, setTags] = useState([]);
  const [kpi, setKpi] = useState({ total_tags: 0, total_qty: 0, printed_tags: 0, pending_tags: 0 });
  const [pagination, setPagination] = useState({ total_records: 0, current_page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(true);

  // Selection
  const [selectedSerials, setSelectedSerials] = useState([]);

  // Locations for receiving
  const [locations, setLocations] = useState([]);

  // Modals
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const onReceiveBackdropClick = useModalDismiss(isReceiveModalOpen, () => setIsReceiveModalOpen(false));
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [isReceiving, setIsReceiving] = useState(false);

  // Trace Modal
  const [isTraceModalOpen, setIsTraceModalOpen] = useState(false);
  const onTraceBackdropClick = useModalDismiss(isTraceModalOpen, () => setIsTraceModalOpen(false));
  const [traceSearchCode, setTraceSearchCode] = useState('');
  const [traceData, setTraceData] = useState(null);
  const [loadingTrace, setLoadingTrace] = useState(false);
  const [traceError, setTraceError] = useState('');

  // Print Modal
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const onPrintBackdropClick = useModalDismiss(isPrintModalOpen, () => setIsPrintModalOpen(false));
  const [printTagsData, setPrintTagsData] = useState([]);
  const [loadingPrint, setLoadingPrint] = useState(false);
  const printTagsRef = useRef(null);

  // Import Excel Modal
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const onImportBackdropClick = useModalDismiss(isImportModalOpen, () => setIsImportModalOpen(false));
  const [importRows, setImportRows] = useState([]);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);

  // Manual Entry Modal
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const onManualBackdropClick = useModalDismiss(isManualModalOpen, () => setIsManualModalOpen(false));
  const [manualForm, setManualForm] = useState({
    item_no: '', qty: '', tag_count: 1, po_number: '', warehouse_no: '', pallet_no: '', ctn_number: '', week: '', received_date: todayStr, remark: ''
  });
  const [savingManual, setSavingManual] = useState(false);

  // Edit Tag Modal
  const [editTagTarget, setEditTagTarget] = useState(null);
  const onEditTagBackdropClick = useModalDismiss(!!editTagTarget, () => setEditTagTarget(null));
  const [editForm, setEditForm] = useState({ po_number: '', warehouse_no: '', pallet_no: '', ctn_number: '', week_no: '', remark: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  // Interactive Scanner Action State inside Trace Modal
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [allLocations, setAllLocations] = useState([]);
  const [actionLocationId, setActionLocationId] = useState('');
  const [runningTagAction, setRunningTagAction] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [groupingPallet, setGroupingPallet] = useState(false);

  // Load Tags List
  const fetchTags = async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await storeApi.getRmHistory({
        startDate,
        endDate,
        search,
        status: statusFilter,
        page: targetPage,
        limit
      });

      if (res && res.success) {
        setTags(res.data || []);
        if (res.kpi) setKpi(res.kpi);
        if (res.pagination) {
          setPagination(res.pagination);
          setPage(res.pagination.current_page || targetPage);
        }
      }
    } catch (err) {
      console.error('Failed to load RM tags:', err);
    } finally {
      setLoading(false);
    }
  };

  // Load warehouse locations once (STORE + WIP for Transfer/Direct Issue)
  useEffect(() => {
    storeApi.getMasterData()
      .then(res => {
        if (res && res.success) {
          const rawAll = Array.isArray(res.data?.locations) ? res.data.locations : [];
          setAllLocations(rawAll);
          const storeLocs = rawAll
            .filter(l => String(l.location_type || '').toUpperCase() === 'STORE')
            .map(l => ({
              location_id: l.location_id,
              location_name: l.location_name,
              zone_name: l.zone_name || '-'
            }));
          const fallbackLocs = storeLocs.length > 0 ? storeLocs : rawAll;
          setLocations(fallbackLocs);
          if (fallbackLocs.length > 0) setSelectedLocationId(String(fallbackLocs[0].location_id));
        }
      })
      .catch(err => console.error('Failed to load locations:', err));
  }, []);

  // Fetch when filters change
  useEffect(() => {
    setPage(1);
    setSelectedSerials([]);
    fetchTags(1);
  }, [startDate, endDate, statusFilter, limit]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchTags(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const handleSynced = (event) => {
      if (event.detail?.modules?.includes('rm_receiving')) {
        fetchTags(page);
      }
    };
    window.addEventListener('mes-store-offline-synced', handleSynced);
    return () => window.removeEventListener('mes-store-offline-synced', handleSynced);
  }, [page]);

  // Toggle selection
  const handleToggleSelect = (serialNo) => {
    setSelectedSerials(prev => 
      prev.includes(serialNo) ? prev.filter(s => s !== serialNo) : [...prev, serialNo]
    );
  };

  const handleSelectAllCurrentPage = () => {
    if (selectedSerials.length === tags.length && tags.length > 0) {
      setSelectedSerials([]);
    } else {
      setSelectedSerials(tags.map(t => t.serial_no));
    }
  };

  // Bulk Receive
  const handleConfirmReceive = async () => {
    if (!selectedLocationId) {
      alert('กรุณาเลือกคลัง/จุดจัดเก็บปลายทาง');
      return;
    }
    if (selectedSerials.length === 0) return;

    const locationIdNum = parseInt(selectedLocationId, 10);
    const queueReceiveOffline = async () => {
      await storeOfflineEngine.enqueue({
        module: 'rm_receiving',
        action: 'bulk_receive_tags',
        payload: {
          serials: [...selectedSerials],
          locationId: locationIdNum
        },
        summary: `รับเข้า ${selectedSerials.length} แท็ก -> Location #${locationIdNum}`
      });
      alert(`โหมดออฟไลน์: บันทึกคิวรับเข้า ${selectedSerials.length} แท็กไว้ในเครื่องเรียบร้อย จะซิงค์อัตโนมัติเมื่อมีสัญญาณ`);
      setIsReceiveModalOpen(false);
      setSelectedSerials([]);
    };

    if (!storeOfflineEngine.isOnline()) {
      await queueReceiveOffline();
      return;
    }

    setIsReceiving(true);
    try {
      const res = await storeApi.bulkReceiveTags({
        serials: selectedSerials,
        locationId: locationIdNum
      });

      if (res && res.success) {
        alert(res.message || 'รับเข้าสต็อกสำเร็จ');
        setIsReceiveModalOpen(false);
        setSelectedSerials([]);
        fetchTags(page);
      } else {
        alert('เกิดข้อผิดพลาด: ' + (res?.message || 'ไม่สามารถรับเข้าได้'));
      }
    } catch (err) {
      if (err?.isNetworkError || !storeOfflineEngine.isOnline()) {
        await queueReceiveOffline();
      } else {
        alert('เกิดข้อผิดพลาด: ' + (err.message || err));
      }
    } finally {
      setIsReceiving(false);
    }
  };

  // Bulk Delete
  const handleDeleteSelected = async () => {
    if (selectedSerials.length === 0) return;
    const ok = window.confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบแท็กที่เลือกจำนวน ${selectedSerials.length} รายการ?\n(แท็กที่ถูกใช้งานแล้วจะไม่สามารถลบได้)`);
    if (!ok) return;

    try {
      const res = await storeApi.deleteBulkTags(selectedSerials);
      if (res && res.success) {
        alert('ลบแท็กสำเร็จ');
        setSelectedSerials([]);
        fetchTags(page);
      } else {
        alert('เกิดข้อผิดพลาด: ' + (res?.message || 'ไม่สามารถลบได้'));
      }
    } catch (err) {
      alert('เกิดข้อผิดพลาด: ' + (err.message || err));
    }
  };

  // Delete single
  const handleDeleteSingle = async (serialNo) => {
    const ok = window.confirm(`ต้องการลบแท็ก ${serialNo} หรือไม่?`);
    if (!ok) return;

    try {
      const res = await storeApi.deleteTag(serialNo);
      if (res && res.success) {
        alert('ลบแท็กสำเร็จ');
        setSelectedSerials(prev => prev.filter(s => s !== serialNo));
        fetchTags(page);
      } else {
        alert('เกิดข้อผิดพลาด: ' + (res?.message || 'ไม่สามารถลบได้'));
      }
    } catch (err) {
      alert('เกิดข้อผิดพลาด: ' + (err.message || err));
    }
  };

  // Print Selected or Single Tags
  const handleOpenPrintModal = async (serialOverride = null) => {
    const targetSerials = Array.isArray(serialOverride) ? serialOverride : selectedSerials;
    if (targetSerials.length === 0) return;
    setIsPrintModalOpen(true);
    setLoadingPrint(true);
    try {
      const res = await storeApi.getPrintTags(targetSerials);
      if (res && res.success) {
        setPrintTagsData(res.data || []);
      }
    } catch (err) {
      console.error('Print fetch error:', err);
    } finally {
      setLoadingPrint(false);
    }
  };

  // Group Master Pallet (MPL-...)
  const handleGroupMasterPallet = async () => {
    if (selectedSerials.length === 0) return;
    if (!window.confirm(`ยืนยันจัดกลุ่ม Master Pallet (${selectedSerials.length} แท็ก)?`)) return;
    setGroupingPallet(true);
    try {
      const res = await storeApi.groupMasterPallet(selectedSerials);
      if (res?.success) {
        alert(res.message || `จัดกลุ่มพาเลทสำเร็จ: ${res.master_pallet_no || ''}`);
        setSelectedSerials([]);
        fetchTags(page);
      } else {
        alert(res?.message || 'ไม่สามารถจัดกลุ่มพาเลทได้ (เฉพาะแท็ก PENDING)');
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการจัดกลุ่มพาเลท');
    } finally {
      setGroupingPallet(false);
    }
  };

  // Import Excel Template Download & Parser
  const handleDownloadTemplate = () => {
    const sample = [{
      item_no: '20004917',
      qty: 300,
      received_date: todayStr,
      warehouse_no: 'INV-001',
      po_number: 'PO-00001',
      pallet_no: 'PLT-01',
      ctn_number: 'CTN-01',
      week: '',
      des: '',
      category: '',
      remark: ''
    }];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'RM_Import_Template');
    XLSX.writeFile(wb, 'RM_Receiving_Import_Template.xlsx');
  };

  const handleImportFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws, { defval: '' });
        const mapped = json
          .map((r) => {
            const norm = {};
            Object.keys(r).forEach((k) => {
              norm[String(k).toLowerCase().replace(/[^a-z0-9]/g, '')] = r[k];
            });
            const itemNo = String(norm.itemno ?? norm.sapno ?? norm.partno ?? '').trim();
            const rawQty = String(norm.qty ?? norm.quantity ?? norm.qtyperpallet ?? '').replace(/,/g, '').trim();
            return {
              item_no: itemNo,
              qty: rawQty,
              received_date: String(norm.receiveddate ?? norm.date ?? todayStr).trim() || todayStr,
              warehouse_no: String(norm.warehouseno ?? norm.invoiceno ?? norm.invoice ?? '').trim(),
              po_number: String(norm.ponumber ?? norm.pono ?? norm.po ?? '').trim(),
              pallet_no: String(norm.palletno ?? norm.pallet ?? '').trim(),
              ctn_number: String(norm.ctnnumber ?? norm.ctnno ?? norm.ctn ?? '').trim(),
              week: String(norm.week ?? norm.weekno ?? '').trim(),
              des: String(norm.des ?? norm.description ?? '').trim(),
              category: String(norm.category ?? '').trim(),
              remark: String(norm.remark ?? norm.notes ?? '').trim()
            };
          })
          .filter((r) => r.item_no !== '');
        if (mapped.length === 0) {
          setImportError('ไม่พบแถวข้อมูลที่มี item_no / SAP_NO ในไฟล์');
        }
        setImportRows(mapped);
      } catch (err) {
        setImportError('อ่านไฟล์ Excel ไม่สำเร็จ: ' + err.message);
        setImportRows([]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmImport = async () => {
    if (importRows.length === 0) return;
    setImporting(true);
    setImportError('');
    try {
      const res = await storeApi.importExcel(importRows);
      if (res?.success) {
        const created = Array.isArray(res.data) ? res.data : [];
        setIsImportModalOpen(false);
        setImportRows([]);
        fetchTags(1);
        if (created.length > 0 && window.confirm(`นำเข้าสำเร็จ ${created.length} แท็ก! ต้องการเปิดตัวอย่างพิมพ์แท็กทันทีหรือไม่?`)) {
          handleOpenPrintModal(created.map((x) => x.serial_no).filter(Boolean));
        }
      } else {
        setImportError(res?.message || 'นำเข้าข้อมูลไม่สำเร็จ');
      }
    } catch (err) {
      setImportError(err?.message || 'เกิดข้อผิดพลาดในการนำเข้าข้อมูล');
    } finally {
      setImporting(false);
    }
  };

  // Manual Entry Submit
  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const cleanQty = String(manualForm.qty || '').replace(/,/g, '').trim();
    const count = Math.max(1, parseInt(manualForm.tag_count, 10) || 1);
    if (!manualForm.item_no.trim() || !cleanQty || Number(cleanQty) <= 0) {
      alert('กรุณาระบุรหัสสินค้าและจำนวน (> 0) ให้ถูกต้อง');
      return;
    }
    const rows = Array.from({ length: count }, (_, idx) => ({
      item_no: manualForm.item_no.trim(),
      qty: Number(cleanQty),
      received_date: manualForm.received_date || todayStr,
      warehouse_no: manualForm.warehouse_no.trim(),
      po_number: manualForm.po_number.trim(),
      pallet_no: count > 1 && manualForm.pallet_no.trim() ? `${manualForm.pallet_no.trim()}-${idx + 1}` : manualForm.pallet_no.trim(),
      ctn_number: manualForm.ctn_number.trim(),
      week: manualForm.week.trim(),
      des: '',
      category: '',
      remark: manualForm.remark.trim()
    }));
    setSavingManual(true);
    try {
      const res = await storeApi.importExcel(rows);
      if (res?.success) {
        const created = Array.isArray(res.data) ? res.data : [];
        setIsManualModalOpen(false);
        setManualForm({ item_no: '', qty: '', tag_count: 1, po_number: '', warehouse_no: '', pallet_no: '', ctn_number: '', week: '', received_date: todayStr, remark: '' });
        fetchTags(1);
        if (created.length > 0 && window.confirm(`สร้างแท็กสำเร็จ ${created.length} ใบ! ต้องการเปิดตัวอย่างพิมพ์ทันทีหรือไม่?`)) {
          handleOpenPrintModal(created.map((x) => x.serial_no).filter(Boolean));
        }
      } else {
        alert(res?.message || 'ไม่สามารถสร้างแท็กได้');
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการสร้างแท็ก');
    } finally {
      setSavingManual(false);
    }
  };

  // Edit Tag Submit
  const openEditTag = (t) => {
    setEditTagTarget(t);
    setEditForm({
      po_number: t.po_number || '',
      warehouse_no: t.warehouse_no || '',
      pallet_no: t.pallet_no || '',
      ctn_number: t.ctn_number || '',
      week_no: t.week_no || '',
      remark: t.remark || ''
    });
  };

  const handleSaveEditTag = async (e) => {
    e.preventDefault();
    if (!editTagTarget) return;
    setSavingEdit(true);
    try {
      const res = await storeApi.editTag({
        serialNo: editTagTarget.serial_no,
        poNumber: editForm.po_number,
        warehouseNo: editForm.warehouse_no,
        palletNo: editForm.pallet_no,
        ctnNumber: editForm.ctn_number,
        weekNo: editForm.week_no,
        remark: editForm.remark
      });
      if (res?.success) {
        setEditTagTarget(null);
        fetchTags(page);
      } else {
        alert(res?.message || 'ไม่สามารถบันทึกการแก้ไขได้');
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการแก้ไขแท็ก');
    } finally {
      setSavingEdit(false);
    }
  };

  // Interactive Scanner Action Handler (Put-Away / Transfer / Direct Issue)
  const handleTraceTagAction = async () => {
    const info = traceData?.tag_info;
    if (!info || !actionLocationId) {
      alert('กรุณาเลือกคลัง/ไลน์ปลายทางก่อนดำเนินการ');
      return;
    }
    const status = String(info.status || '').toUpperCase();
    const targetLoc = allLocations.find((l) => String(l.location_id) === String(actionLocationId));
    const targetType = String(targetLoc?.location_type || '').toUpperCase();
    setRunningTagAction(true);
    setActionFeedback(null);
    try {
      if (status === 'PENDING') {
        const res = await storeApi.receiveScannedTag({ barcode: info.serial_no, locationId: Number(actionLocationId) });
        if (res?.success) {
          setActionFeedback({ type: 'success', message: res.message || `รับเข้า ${targetLoc?.location_name || ''} สำเร็จ` });
          await executeTrace(info.serial_no);
          fetchTags(page);
        } else {
          setActionFeedback({ type: 'error', message: res?.message || 'รับเข้าไม่สำเร็จ' });
        }
      } else if (status === 'AVAILABLE') {
        if (targetType === 'STORE') {
          const res = await storeApi.transferTag({ serials: info.serial_no, toLocationId: Number(actionLocationId) });
          if (res?.success) {
            setActionFeedback({ type: 'success', message: res.message || `โอนย้ายไป ${targetLoc?.location_name || ''} สำเร็จ` });
            await executeTrace(info.serial_no);
            fetchTags(page);
          } else {
            setActionFeedback({ type: 'error', message: res?.message || 'โอนย้ายไม่สำเร็จ' });
          }
        } else {
          let res = await storeApi.issueRm({ serials: info.serial_no, toLocationId: Number(actionLocationId), forceFifo: false });
          if (res && !res.success && res.require_fifo_confirm) {
            const ok = window.confirm(`${res.message || 'มีแท็กเก่ากว่าตามหลัก FIFO'}\n\nต้องการยืนยันจ่ายแท็กนี้แทนหรือไม่?`);
            if (!ok) {
              setRunningTagAction(false);
              return;
            }
            res = await storeApi.issueRm({ serials: info.serial_no, toLocationId: Number(actionLocationId), forceFifo: true });
          }
          if (res?.success) {
            setActionFeedback({ type: 'success', message: res.message || `เบิกจ่ายไป ${targetLoc?.location_name || ''} สำเร็จ` });
            await executeTrace(info.serial_no);
            fetchTags(page);
          } else {
            setActionFeedback({ type: 'error', message: res?.message || 'เบิกจ่ายไม่สำเร็จ' });
          }
        }
      }
    } catch (err) {
      setActionFeedback({ type: 'error', message: err?.message || 'ดำเนินการไม่สำเร็จ' });
    } finally {
      setRunningTagAction(false);
    }
  };

  const handlePrintSubmit = async () => {
    try {
      if (isUsbPrinterConnected() && printTagsData.length > 0) {
        const zplPayload = printTagsData.map((t) => buildRmZpl(t)).join('\n');
        await sendRawZplToUsb(zplPayload);
      } else if (printTagsRef.current) {
        printRmTagElementHtml(printTagsRef.current.innerHTML);
      } else {
        window.print();
      }
      await storeApi.updatePrintStatus(selectedSerials);
      fetchTags(page);
    } catch (err) {
      console.error('Print error:', err);
      if (printTagsRef.current) {
        printRmTagElementHtml(printTagsRef.current.innerHTML);
      }
    }
  };

  // Trace tag
  const handleOpenTrace = (serialNo = '') => {
    setTraceSearchCode(serialNo);
    setTraceData(null);
    setTraceError('');
    setIsTraceModalOpen(true);
    if (serialNo) {
      executeTrace(serialNo);
    }
  };

  const executeTrace = async (code) => {
    if (!code) return;
    setLoadingTrace(true);
    setTraceError('');
    try {
      const res = await storeApi.traceTag(code);
      if (res && res.success) {
        setTraceData(res.data);
      } else {
        setTraceError(res?.message || 'ไม่พบข้อมูลแท็กในระบบ');
      }
    } catch (err) {
      setTraceError(err.message || 'เกิดข้อผิดพลาดในการค้นหา');
    } finally {
      setLoadingTrace(false);
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      const res = await storeApi.getRmHistory({
        startDate,
        endDate,
        search,
        status: statusFilter,
        exportData: true
      });

      const exportRows = (res?.data || tags).map(t => ({
        'Serial No': t.serial_no,
        'Master Pallet': t.master_pallet_no || '-',
        'Part No': t.item_no || '-',
        'Description': t.part_description || '-',
        'Qty': Number(t.qty_per_pallet || 0),
        'Current Qty': Number(t.current_qty || 0),
        'Unit': t.unit || 'PCS',
        'Status': t.status,
        'PO Number': t.po_number || '-',
        'Pallet No': t.pallet_no || '-',
        'Location / Warehouse': t.warehouse_no || '-',
        'Print Count': Number(t.print_count || 0),
        'Created Date': t.created_at ? new Date(t.created_at).toLocaleString('th-TH') : '-'
      }));

      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'RM_Tags');
      XLSX.writeFile(wb, `RM_Tags_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      alert('ส่งออก Excel ผิดพลาด: ' + err.message);
    }
  };

  return (
    <div className="flex flex-col h-full gap-2.5 sm:gap-3 overflow-hidden">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 flex-shrink-0">
        <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              รวมแท็กทั้งหมด
            </div>
            <div className="text-lg sm:text-2xl font-black text-blue-600 dark:text-blue-400 font-mono mt-0.5">
              {Number(kpi.total_tags || 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Tags ในช่วงเวลา</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              ปริมาณรวมทั้งหมด
            </div>
            <div className="text-lg sm:text-2xl font-black text-cyan-600 dark:text-cyan-400 font-mono mt-0.5">
              {Number(kpi.total_qty || 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">หน่วย (รวมทุกประเภท)</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              พิมพ์แล้ว
            </div>
            <div className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
              {Number(kpi.printed_tags || 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Printed Tags</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-3 sm:p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              รอพิมพ์ / รอรับเข้า
            </div>
            <div className="text-lg sm:text-2xl font-black text-amber-600 dark:text-amber-400 font-mono mt-0.5">
              {Number(kpi.pending_tags || 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Pending Tags</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Control Bar: Filters, Search & Actions */}
      <div className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 flex-shrink-0">
        <div className="flex items-center gap-2 flex-wrap flex-1">
          {/* Search Input */}
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ค้นหา Serial, Part, PO..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Date range */}
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="text-xs bg-transparent focus:outline-none text-slate-700 dark:text-slate-300"
            />
            <span className="text-slate-400 text-xs">-</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="text-xs bg-transparent focus:outline-none text-slate-700 dark:text-slate-300"
            />
          </div>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
          >
            <option value="ALL">ทุกสถานะ (All)</option>
            <option value="PENDING">รอรับเข้า (Pending)</option>
            <option value="AVAILABLE">อยู่ในคลัง (Available)</option>
            <option value="ISSUED">เบิกจ่ายแล้ว (Issued)</option>
          </select>

          {/* Rows limit */}
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
          >
            <option value={50}>50 แถว</option>
            <option value={100}>100 แถว</option>
            <option value={200}>200 แถว</option>
          </select>

          {/* Refresh button */}
          <button
            onClick={() => fetchTags(page)}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => { setImportError(''); setImportRows([]); setIsImportModalOpen(true); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>นำเข้า Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>รับเข้ามือ</span>
          </button>

          <button
            type="button"
            onClick={() => { setActionFeedback(null); handleOpenTrace(''); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-600 text-white hover:bg-cyan-700 transition-colors shadow-sm cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>สแกนรับ / ย้าย / จ่าย</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Batch Operations Bar (Floats or sticky when items selected) */}
      {selectedSerials.length > 0 && (
        <div className="p-2 sm:p-2.5 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-2 shadow-lg animate-fadeIn flex-shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold pl-2">
            <CheckSquare className="w-4 h-4 text-blue-400" />
            <span>เลือกแล้ว {selectedSerials.length} รายการ</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsReceiveModalOpen(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ยืนยันรับเข้าสต็อก</span>
            </button>

            <button
              type="button"
              disabled={groupingPallet}
              onClick={handleGroupMasterPallet}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>จัดกลุ่ม Master Pallet</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenPrintModal()}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์แท็ก ({selectedSerials.length})</span>
            </button>

            <button
              onClick={handleDeleteSelected}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ลบ</span>
            </button>

            <button
              onClick={() => setSelectedSerials([])}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="ยกเลิกการเลือก"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Table / Grid */}
      <div className="flex-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col min-h-0">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={selectedSerials.length === tags.length && tags.length > 0}
                    onChange={handleSelectAllCurrentPage}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300">Serial No / Master Pallet</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300">Part No / Description</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300 text-right">จำนวน (PCS)</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300">PO / Pallet</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300">Invoice No.</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300 text-center">สถานะ</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300 text-center">พิมพ์</th>
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300 text-center">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                    <span>กำลังโหลดข้อมูลแท็ก...</span>
                  </td>
                </tr>
              ) : tags.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-slate-400">
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <span>ไม่พบรายการแท็กตามเงื่อนไขที่เลือก</span>
                  </td>
                </tr>
              ) : (
                tags.map((t) => {
                  const isSelected = selectedSerials.includes(t.serial_no);
                  return (
                    <tr
                      key={t.serial_no}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                        isSelected ? 'bg-blue-50/60 dark:bg-blue-950/40' : ''
                      }`}
                    >
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(t.serial_no)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      <td className="p-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenTrace(t.serial_no)}
                            className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                            title="คลิกเพื่อดูประวัติแท็ก"
                          >
                            <span>{t.serial_no}</span>
                            <Eye className="w-3 h-3 text-slate-400" />
                          </button>
                        </div>
                        {t.master_pallet_no && (
                          <div className="text-[10px] text-purple-600 dark:text-purple-400 mt-0.5">
                            Pallet: {t.master_pallet_no}
                          </div>
                        )}
                      </td>

                      <td className="p-3">
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          {t.item_no || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-xs" title={t.part_description}>
                          {t.part_description || '-'}
                        </div>
                      </td>

                      <td className="p-3 text-right font-mono font-bold">
                        <div className="text-slate-900 dark:text-slate-100">
                          {Number(t.qty_per_pallet || 0).toLocaleString()}{' '}
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">{t.unit || 'PCS'}</span>
                        </div>
                        {t.current_qty !== t.qty_per_pallet && (
                          <div className="text-[10px] text-amber-600">
                            เหลือ: {Number(t.current_qty || 0).toLocaleString()} {t.unit || 'PCS'}
                          </div>
                        )}
                        {Number(t.conversion_rate) > 1 && t.pack_unit && (
                          <div className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                            1 {t.pack_unit} = {Number(t.conversion_rate).toLocaleString()} {t.unit || 'PCS'}
                          </div>
                        )}
                      </td>

                      <td className="p-3">
                        <div className="font-mono text-slate-700 dark:text-slate-300">{t.po_number || '-'}</div>
                        <div className="text-[10px] text-slate-400">{t.pallet_no || '-'}</div>
                      </td>

                      <td className="p-3 font-mono text-slate-600 dark:text-slate-400">
                        {t.warehouse_no || '-'}
                      </td>

                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === 'AVAILABLE'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : t.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {t.status === 'AVAILABLE' ? 'อยู่ในคลัง' : t.status === 'PENDING' ? 'รอรับเข้า' : t.status}
                        </span>
                      </td>

                      <td className="p-3 text-center font-mono">
                        {Number(t.print_count || 0) > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 text-[10px] font-bold">
                            {t.print_count} ครั้ง
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">-</span>
                        )}
                      </td>

                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => { setActionFeedback(null); handleOpenTrace(t.serial_no); }}
                            className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="ส่องประวัติ / รับเข้า / ย้าย / จ่าย"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenPrintModal([t.serial_no])}
                            className="p-1 rounded text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                            title="พิมพ์แท็กซ้ำ (Re-print)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditTag(t)}
                            className="p-1 rounded text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                            title="แก้ไขข้อมูลแท็ก"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          {t.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSerials([t.serial_no]);
                                setIsReceiveModalOpen(true);
                              }}
                              className="p-1 rounded text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                              title="รับเข้าสต็อก"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {['PENDING', 'AVAILABLE'].includes(t.status) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSingle(t.serial_no)}
                              className="p-1 rounded text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                              title="ลบแท็ก"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-2.5 sm:p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between text-xs text-slate-500 flex-shrink-0">
          <div>
            ทั้งหมด <span className="font-bold text-slate-800 dark:text-slate-200">{pagination.total_records || 0}</span> รายการ (หน้า {page} / {pagination.total_pages || 1})
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => fetchTags(page - 1)}
              disabled={page <= 1 || loading}
              className="p-1 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-30 hover:bg-slate-200 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono font-bold px-2">{page}</span>
            <button
              onClick={() => fetchTags(page + 1)}
              disabled={page >= pagination.total_pages || loading}
              className="p-1 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-30 hover:bg-slate-200 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL: Receive to Location */}
      {isReceiveModalOpen && (
        <div onClick={onReceiveBackdropClick} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Download className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  ยืนยันรับเข้าสต็อก (Receive Tags)
                </h3>
              </div>
              <button onClick={() => setIsReceiveModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 py-2">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs">
                คุณกำลังจะรับเข้าสต็อกจำนวน <strong>{selectedSerials.length}</strong> รายการ
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  เลือกตำแหน่งจัดเก็บ (Destination Location): <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                  className="w-full p-2 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                >
                  {locations.map(loc => (
                    <option key={loc.location_id} value={loc.location_id}>
                      {loc.location_name} {loc.zone_name ? `(โซน ${loc.zone_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setIsReceiveModalOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleConfirmReceive}
                disabled={isReceiving}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
              >
                {isReceiving ? 'กำลังรับเข้า...' : 'ยืนยันรับเข้า'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Trace Tag Lifecycle */}
      {isTraceModalOpen && (
        <div onClick={onTraceBackdropClick} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-2 flex-shrink-0">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-cyan-600" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  ตรวจสอบประวัติแท็ก (Trace Tag Lifecycle)
                </h3>
              </div>
              <button onClick={() => setIsTraceModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Trace Search input */}
            <div className="flex items-center gap-2 mb-3 flex-shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="สแกนหรือพิมพ์ Serial No, Pallet No..."
                  value={traceSearchCode}
                  onChange={(e) => setTraceSearchCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && executeTrace(traceSearchCode)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsCameraOpen(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-600 text-white hover:bg-cyan-700 inline-flex items-center gap-1 cursor-pointer"
                title="สแกนด้วยกล้อง"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>กล้อง</span>
              </button>
              <button
                type="button"
                onClick={() => executeTrace(traceSearchCode)}
                disabled={loadingTrace || !traceSearchCode}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {loadingTrace ? 'ค้นหา...' : 'ตรวจสอบ'}
              </button>
            </div>

            {/* Trace Body */}
            <div className="flex-1 overflow-auto pr-1">
              {loadingTrace ? (
                <div className="p-8 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                  <span>กำลังดึงข้อมูลแท็ก...</span>
                </div>
              ) : traceError ? (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs">
                  {traceError}
                </div>
              ) : traceData ? (
                <div className="space-y-4">
                  {/* Tag Info Card */}
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-mono text-base font-black text-slate-900 dark:text-slate-100">
                          {traceData.tag_info?.serial_no}
                        </div>
                        <div className="text-xs font-bold text-blue-600 mt-0.5">
                          {traceData.tag_info?.item_no} - {traceData.tag_info?.part_description}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {traceData.tag_info?.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px]">จำนวนเริ่มต้น:</span>
                        <span className="font-mono font-bold">
                          {Number(traceData.tag_info?.qty_per_pallet || 0).toLocaleString()} {traceData.tag_info?.unit || 'PCS'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">คงเหลือปัจจุบัน:</span>
                        <span className="font-mono font-bold text-emerald-600">
                          {Number(traceData.tag_info?.current_qty || 0).toLocaleString()} {traceData.tag_info?.unit || 'PCS'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">PO Number:</span>
                        <span className="font-mono font-bold">{traceData.tag_info?.po_number || '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">ตำแหน่งปัจจุบัน:</span>
                        {traceData.tag_info?.location_name ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 mt-0.5 rounded-full font-bold text-[11px] ${
                              String(traceData.tag_info?.location_type || '').toUpperCase() === 'WIP' ||
                              String(traceData.tag_info?.status || '').toUpperCase() === 'WIP'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                                : 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                            }`}
                          >
                            <MapPin className="w-3 h-3 flex-shrink-0" />
                            <span>
                              {traceData.tag_info.location_name}
                              {traceData.tag_info?.zone_name ? ` • ${traceData.tag_info.zone_name}` : ''}
                              {(String(traceData.tag_info?.location_type || '').toUpperCase() === 'WIP' ||
                                String(traceData.tag_info?.status || '').toUpperCase() === 'WIP')
                                ? ' (WIP)'
                                : ''}
                            </span>
                          </span>
                        ) : String(traceData.tag_info?.status || '').toUpperCase() === 'PENDING' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 mt-0.5 rounded-full font-semibold text-[11px] bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            <MapPin className="w-3 h-3 flex-shrink-0" />
                            <span>ยังไม่ระบุตำแหน่ง (รอรับเข้า)</span>
                          </span>
                        ) : (
                          <span className="font-bold">{traceData.tag_info?.warehouse_no || 'ไม่ระบุตำแหน่ง'}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Action Panel (Put-Away / Transfer / Direct Issue) */}
                  {['PENDING', 'AVAILABLE'].includes(String(traceData.tag_info?.status || '').toUpperCase()) && (
                    <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2.5 text-xs">
                      <div className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {String(traceData.tag_info?.status).toUpperCase() === 'PENDING'
                            ? 'รับเข้าคลังจัดเก็บ (Put-Away)'
                            : 'โอนย้ายคลัง (STORE) / เบิกจ่ายตรง (WIP)'}
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={actionLocationId}
                          onChange={(e) => setActionLocationId(e.target.value)}
                          className="flex-1 px-2.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          <option value="">-- เลือก Location ปลายทาง --</option>
                          {String(traceData.tag_info?.status).toUpperCase() === 'PENDING'
                            ? locations.map((l) => (
                                <option key={l.location_id} value={String(l.location_id)}>
                                  {l.location_name} (STORE)
                                </option>
                              ))
                            : allLocations.map((l) => (
                                <option key={l.location_id} value={String(l.location_id)}>
                                  {l.location_name} ({l.location_type === 'STORE' ? 'โอนย้าย STORE' : `เบิกจ่าย ${l.location_type}`})
                                </option>
                              ))}
                        </select>
                        <button
                          type="button"
                          disabled={runningTagAction || !actionLocationId}
                          onClick={handleTraceTagAction}
                          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {runningTagAction
                            ? 'กำลังบันทึก...'
                            : String(traceData.tag_info?.status).toUpperCase() === 'PENDING'
                              ? 'ยืนยันรับเข้า'
                              : 'ยืนยันดำเนินการ'}
                        </button>
                      </div>
                      {actionFeedback && (
                        <div
                          className={`px-2.5 py-1.5 rounded-lg font-semibold ${
                            actionFeedback.type === 'success'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {actionFeedback.message}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Transaction Timeline */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-blue-500" />
                      <span>ประวัติเส้นทาง (Timeline History)</span>
                    </h4>

                    {(!traceData.history || traceData.history.length === 0) ? (
                      <div className="text-xs text-slate-400 p-4 text-center">ไม่มีประวัติการทำรายการ</div>
                    ) : (
                      <div className="space-y-2 border-l-2 border-blue-200 dark:border-blue-900 ml-3 pl-3">
                        {traceData.history.map((h, idx) => (
                          <div key={idx} className="relative pb-2">
                            <div className="absolute -left-[19px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 border-2 border-white dark:border-slate-900" />
                            <div className="text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {h.transaction_type}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {h.transaction_timestamp}
                                </span>
                              </div>
                              <div className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5">
                                {h.notes || 'ทำรายการ'} {h.quantity_changed ? `(${h.quantity_changed} PCS)` : ''} โดย {h.actor_name || 'System'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  สแกนหรือใส่หมายเลขแท็กเพื่อดูประวัติ
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Printable Tags Preview */}
      {isPrintModalOpen && (
        <div onClick={onPrintBackdropClick} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 dark:border-slate-800 pb-2 flex-shrink-0">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  ตัวอย่างการพิมพ์แท็ก (Print Tags Preview)
                </h3>
              </div>
              <button onClick={() => setIsPrintModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto pr-1 print:p-0">
              {loadingPrint ? (
                <div className="p-12 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                  <span>กำลังเตรียมแบบแท็กสำหรับพิมพ์...</span>
                </div>
              ) : (
                <div ref={printTagsRef} className="flex flex-col items-center gap-4 py-2" id="printable-tags-area">
                  {printTagsData.map((item) => {
                    const safeSerial = item.serial_no ? String(item.serial_no).replace(/[^a-zA-Z0-9-]/g, '') : 'unknown';
                    const displayDesc = item.part_description || item.description_ref || '';
                    const displayDate = String(item.received_date || item.created_at || '').slice(0, 10);
                    return (
                      <div
                        key={item.serial_no}
                        className="tag-card relative flex flex-row items-center bg-white text-black border border-dashed border-slate-400 rounded shadow-sm overflow-hidden"
                        style={{
                          width: '4in',
                          height: '2in',
                          padding: '2mm 2mm 2mm 6mm',
                          fontFamily: 'Arial, sans-serif',
                          boxSizing: 'border-box',
                        }}
                      >
                        <div className="micro-text micro-top" style={{ position: 'absolute', top: 2, left: '50%', transform: 'translateX(-50%)', fontSize: 7, color: '#999', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{safeSerial}</div>
                        <div className="micro-text micro-bottom" style={{ position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', fontSize: 7, color: '#999', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{safeSerial}</div>
                        <div className="micro-text micro-left" style={{ position: 'absolute', left: 8, top: '50%', transform: 'translate(-50%, -50%) rotate(-90deg)', fontSize: 7, color: '#999', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{safeSerial}</div>
                        <div className="micro-text micro-right" style={{ position: 'absolute', right: -2, top: '50%', transform: 'translate(50%, -50%) rotate(90deg)', fontSize: 7, color: '#999', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{safeSerial}</div>

                        <div className="tag-details" style={{ width: '75%', paddingRight: 4, display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%' }}>
                          <div className="t-title" style={{ fontSize: 18, fontWeight: 'bold', lineHeight: 1.2, marginBottom: 2 }}>
                            {item.item_no || item.part_no}
                          </div>
                          <div className="t-sub" style={{ fontSize: 11, fontWeight: 'bold', lineHeight: 1.2, marginBottom: 2 }}>
                            {item.category || ''}
                          </div>
                          <div
                            className="t-desc"
                            style={{
                              fontSize: 11,
                              lineHeight: 1.2,
                              marginBottom: 4,
                              borderBottom: '1px solid #000',
                              paddingBottom: 4,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {displayDesc}
                          </div>
                          <table className="t-table" style={{ width: '100%', fontSize: 11, lineHeight: 1.15 }}>
                            <tbody>
                              <tr>
                                <td style={{ width: '55%', padding: '2px 0' }}>
                                  <b>QTY:</b>{' '}
                                  <span className="t-hl" style={{ fontSize: 16, fontWeight: 'bold', lineHeight: 0.8, display: 'inline-block' }}>
                                    {Number(item.qty_per_pallet ?? item.qty ?? 0).toLocaleString()}
                                  </span>
                                </td>
                                <td style={{ width: '45%', padding: '2px 0' }}>
                                  <b>Inv:</b>{' '}
                                  <span className="t-trunc" style={{ maxWidth: 110, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {item.warehouse_no || item.wh || ''}
                                  </span>
                                </td>
                              </tr>
                              <tr>
                                <td style={{ padding: '2px 5px 2px 0' }}>
                                  <b>PO:</b>{' '}
                                  <span className="t-trunc" style={{ maxWidth: 115, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {item.po_number || ''}
                                  </span>
                                </td>
                                <td style={{ padding: '2px 0' }}>
                                  <b>Pallet:</b>{' '}
                                  <span className="t-trunc" style={{ maxWidth: 100, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {item.pallet_no || ''}
                                  </span>
                                </td>
                              </tr>
                              <tr>
                                <td style={{ padding: '2px 5px 2px 0' }}>
                                  <b>CTN:</b>{' '}
                                  <span className="t-trunc" style={{ maxWidth: 110, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {item.ctn_number || ''}
                                  </span>
                                </td>
                                <td style={{ padding: '2px 0' }}>
                                  <b>Week:</b>{' '}
                                  <span className="t-trunc" style={{ maxWidth: 100, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {item.week_no || ''}
                                  </span>
                                </td>
                              </tr>
                              <tr>
                                <td style={{ padding: '2px 5px 2px 0' }}>
                                  <b>Date:</b> {displayDate}
                                </td>
                                <td style={{ padding: '2px 0' }}>
                                  <b>Remark:</b>{' '}
                                  <span className="t-trunc" style={{ maxWidth: 90, display: 'inline-block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                                    {item.remark || '-'}
                                  </span>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        <div className="tag-qr" style={{ width: '26%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                          <QRCodeSVG value={String(item.serial_no || '')} size={85} level="M" includeMargin={false} />
                          <div className="t-serial" style={{ fontSize: 11, fontWeight: 'bold', marginTop: 5, textAlign: 'center', wordBreak: 'break-all' }}>
                            {item.serial_no || '-'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex-shrink-0">
              <button
                onClick={() => setIsPrintModalOpen(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100"
              >
                ปิด
              </button>
              <button
                onClick={handlePrintSubmit}
                disabled={loadingPrint || printTagsData.length === 0}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>สั่งพิมพ์ ({printTagsData.length} แท็ก)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Import Excel */}
      {isImportModalOpen && (
        <div onClick={onImportBackdropClick} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[88vh] flex flex-col text-xs">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                <span>นำเข้าข้อมูลรับเข้าจาก Excel (สร้างแท็ก PENDING)</span>
              </h3>
              <button type="button" onClick={() => setIsImportModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 overflow-y-auto flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportFileChange} className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-bold" />
                <button type="button" onClick={handleDownloadTemplate} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer">
                  <Download className="w-3.5 h-3.5" /> ดาวน์โหลด Template
                </button>
              </div>
              {importError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">{importError}</div>
              )}
              {importRows.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-auto max-h-60">
                  <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300">ตัวอย่างข้อมูล ({importRows.length} แถว — แสดง 20 แถวแรก)</div>
                  <table className="w-full text-left text-[11px]">
                    <thead><tr className="border-b border-slate-200 dark:border-slate-700"><th className="p-2">item_no</th><th className="p-2 text-right">qty</th><th className="p-2">PO</th><th className="p-2">Invoice</th><th className="p-2">Pallet</th><th className="p-2">Date</th></tr></thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {importRows.slice(0, 20).map((r, i) => (
                        <tr key={i}><td className="p-2 font-mono font-bold">{r.item_no}</td><td className="p-2 text-right font-mono">{r.qty}</td><td className="p-2 font-mono">{r.po_number || '-'}</td><td className="p-2 font-mono">{r.warehouse_no || '-'}</td><td className="p-2 font-mono">{r.pallet_no || '-'}</td><td className="p-2 font-mono">{r.received_date}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 mt-3 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setIsImportModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">ยกเลิก</button>
              <button type="button" disabled={importing || importRows.length === 0} onClick={handleConfirmImport} className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50 cursor-pointer">
                {importing ? 'กำลังนำเข้า...' : `ยืนยันนำเข้า (${importRows.length} แท็ก)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Manual Entry */}
      {isManualModalOpen && (
        <div onClick={onManualBackdropClick} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <form onSubmit={handleManualSubmit} className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800 text-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <PlusCircle className="w-4 h-4 text-blue-600" />
                <span>เพิ่มข้อมูลรับเข้า (Manual Entry)</span>
              </h3>
              <button type="button" onClick={() => setIsManualModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1"><label className="block font-bold mb-1">รหัสสินค้า (SAP / Part No) *</label><input required value={manualForm.item_no} onChange={(e) => setManualForm({ ...manualForm, item_no: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">จำนวนต่อแท็ก *</label><input required type="number" min="0.001" step="any" value={manualForm.qty} onChange={(e) => setManualForm({ ...manualForm, qty: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">จำนวนแท็กที่สร้าง</label><input type="number" min="1" max="100" value={manualForm.tag_count} onChange={(e) => setManualForm({ ...manualForm, tag_count: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">วันที่รับเข้า</label><input type="date" value={manualForm.received_date} onChange={(e) => setManualForm({ ...manualForm, received_date: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></div>
              <div><label className="block font-bold mb-1">PO Number</label><input value={manualForm.po_number} onChange={(e) => setManualForm({ ...manualForm, po_number: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">Invoice No.</label><input value={manualForm.warehouse_no} onChange={(e) => setManualForm({ ...manualForm, warehouse_no: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">Pallet No.</label><input value={manualForm.pallet_no} onChange={(e) => setManualForm({ ...manualForm, pallet_no: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">CTN No.</label><input value={manualForm.ctn_number} onChange={(e) => setManualForm({ ...manualForm, ctn_number: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div className="col-span-2"><label className="block font-bold mb-1">หมายเหตุ</label><input value={manualForm.remark} onChange={(e) => setManualForm({ ...manualForm, remark: e.target.value })} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setIsManualModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">ยกเลิก</button>
              <button type="submit" disabled={savingManual} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50">{savingManual ? 'กำลังบันทึก...' : 'สร้างแท็ก'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Edit Tag */}
      {editTagTarget && (
        <div onClick={onEditTagBackdropClick} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-fadeIn">
          <form onSubmit={handleSaveEditTag} className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-4 sm:p-5 shadow-2xl border border-slate-200 dark:border-slate-800 text-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">แก้ไขแท็ก: <span className="font-mono text-blue-600">{editTagTarget.serial_no}</span></h3>
              <button type="button" onClick={() => setEditTagTarget(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className="block font-bold mb-1">PO Number</label><input value={editForm.po_number} onChange={(e) => setEditForm({ ...editForm, po_number: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">Invoice No.</label><input value={editForm.warehouse_no} onChange={(e) => setEditForm({ ...editForm, warehouse_no: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">Pallet No.</label><input value={editForm.pallet_no} onChange={(e) => setEditForm({ ...editForm, pallet_no: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">CTN No.</label><input value={editForm.ctn_number} onChange={(e) => setEditForm({ ...editForm, ctn_number: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div><label className="block font-bold mb-1">Week No.</label><input value={editForm.week_no} onChange={(e) => setEditForm({ ...editForm, week_no: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" /></div>
              <div className="col-span-2"><label className="block font-bold mb-1">หมายเหตุ</label><input value={editForm.remark} onChange={(e) => setEditForm({ ...editForm, remark: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setEditTagTarget(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">ยกเลิก</button>
              <button type="submit" disabled={savingEdit} className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50">{savingEdit ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Floating Scan FAB */}
      <button
        type="button"
        onClick={() => { setActionFeedback(null); handleOpenTrace(''); }}
        aria-label="สแกนรับ ย้าย หรือจ่ายแท็ก"
        className="fixed bottom-6 right-5 z-40 w-14 h-14 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white shadow-xl shadow-cyan-600/30 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
      >
        <QrCode className="w-6 h-6" />
      </button>

      {/* Camera Scanner Modal */}
      <QuickScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onSearch={(code) => {
          setIsCameraOpen(false);
          setTraceSearchCode(code);
          executeTrace(code);
        }}
      />
    </div>
  );
}
