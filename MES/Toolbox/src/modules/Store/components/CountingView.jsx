import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Barcode, Volume2, VolumeX, Zap, CheckCircle2,
  AlertTriangle, RotateCcw, Send, Sparkles, Eye, EyeOff, Search,
  Camera, Lock, X
} from 'lucide-react';
import { storeApi } from '../../../shared/services/storeApi';
import { storeOfflineEngine } from '../utils/storeOfflineEngine';
import { useModalDismiss } from '../utils/useModalDismiss';
import QuickScannerModal from './QuickScannerModal';

function maskSerial(serial) {
  const s = String(serial || '');
  if (s.length <= 6) return s;
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

function normalizeExpectedItems(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') {
    const out = [];
    Object.entries(raw).forEach(([key, val]) => {
      if (Array.isArray(val)) {
        val.forEach((it) => out.push(it));
      } else if (val && typeof val === 'object') {
        out.push({ tag_serial_no: val.tag_serial_no || val.serial_no || key, ...val });
      }
    });
    return out;
  }
  return [];
}

// Synthesizer Audio Feedback (Web Audio API)
function playBeep(type = 'success') {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.08); // E6
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.18);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.setValueAtTime(240, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch (e) {
    // Ignore audio restrictions
  }
}

export default function CountingView({ session, onBack, onSessionFinished }) {
  const [tagInput, setTagInput] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [remarkInput, setRemarkInput] = useState('');
  const [isContinuous, setIsContinuous] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [blindCountMask, setBlindCountMask] = useState(true);
  const [loading, setLoading] = useState(false);
  const [listTab, setListTab] = useState('counted'); // 'counted' | 'expected'
  const [countedItems, setCountedItems] = useState(session?.counted_items || []);
  const [expectedItems] = useState(() => normalizeExpectedItems(session?.expected_items));
  const [recountItems, setRecountItems] = useState(session?.recount_items || []);
  const [recountTarget, setRecountTarget] = useState(null);
  const [recountQtyInput, setRecountQtyInput] = useState('');
  const [recountRemark, setRecountRemark] = useState('');
  const [submittingRecount, setSubmittingRecount] = useState(false);
  const onRecountBackdropClick = useModalDismiss(!!recountTarget, () => setRecountTarget(null));
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');
  const [isSubmittingFinish, setIsSubmittingFinish] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);

  const inputRef = useRef(null);

  const countedSerialSet = useMemo(
    () => new Set(countedItems.map((x) => String(x.tag_serial_no || x.serial_no || '').trim())),
    [countedItems]
  );

  const uncountedExpected = useMemo(
    () => expectedItems.filter((it) => !countedSerialSet.has(String(it.tag_serial_no || it.serial_no || '').trim())),
    [expectedItems, countedSerialSet]
  );

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const triggerVibrate = (pattern) => {
    if ('vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch (e) {}
    }
  };

  const enqueueOfflineScan = async (tag, actualQty) => {
    await storeOfflineEngine.enqueue({
      module: 'cycle_count',
      action: 'cc_scan_tag',
      payload: {
        sessionId: session.session_id,
        tagSerialNo: tag,
        actualQty,
        confirmDiff: false
      },
      summary: `นับสต็อกแท็ก ${tag} (${session.location_name})`
    });

    if (soundEnabled) playBeep('success');
    triggerVibrate(60);

    const offlineItem = {
      tag_serial_no: tag,
      part_no: 'OFFLINE QUEUED',
      part_description: 'บันทึกในคิวออฟไลน์ — รอซิงค์เมื่อมีสัญญาณ',
      actual_qty: actualQty || 1,
      system_qty: undefined,
      is_wrong_location: false,
      is_offline_pending: true,
      counted_at: new Date().toLocaleTimeString('th-TH')
    };

    setCountedItems((prev) => [offlineItem, ...prev.filter((x) => x.tag_serial_no !== tag)]);
    setSuccessBanner(`โหมดออฟไลน์: บันทึกแท็ก ${tag} ลงคิวชั่วคราวแล้ว (จะซิงค์อัตโนมัติเมื่อต่อเน็ต)`);
    setTagInput('');
    setQtyInput('');
    inputRef.current?.focus();
  };

  const handleScanOrSubmit = async (e) => {
    e?.preventDefault();
    const tag = tagInput.trim();
    if (!tag) return;

    setErrorBanner('');
    setSuccessBanner('');
    setLoading(true);

    const hasManualQty = qtyInput !== '' && qtyInput !== null && qtyInput !== undefined;
    const actualQty = hasManualQty ? parseFloat(qtyInput) : null;
    const useAutoConfirm = isContinuous && !hasManualQty;

    if (!storeOfflineEngine.isOnline()) {
      await enqueueOfflineScan(tag, actualQty);
      setLoading(false);
      return;
    }

    try {
      const res = await storeApi.scanTag({
        sessionId: session.session_id,
        tagSerialNo: tag,
        actualQty,
        remark: remarkInput.trim(),
        confirmDiff: false,
        autoConfirm: useAutoConfirm
      });

      if (res.success) {
        if (soundEnabled) playBeep('success');
        triggerVibrate(60);

        const newItem = {
          tag_serial_no: tag,
          part_no: res.data?.part_no || res.part_no || 'TAG RECORD',
          part_description: res.data?.part_description || res.part_description || '',
          actual_qty: res.data?.actual_qty ?? res.actual_qty ?? actualQty ?? 0,
          system_qty: res.data?.system_qty,
          is_wrong_location: res.data?.is_wrong_location || false,
          counted_at: new Date().toLocaleTimeString('th-TH')
        };

        setCountedItems((prev) => [newItem, ...prev.filter((x) => x.tag_serial_no !== tag)]);
        setSuccessBanner(`สแกนแท็ก ${tag} สำเร็จ${useAutoConfirm ? ' (นับต่อเนื่องอัตโนมัติ)' : ''}`);
        setTagInput('');
        setQtyInput('');
        setRemarkInput('');
        inputRef.current?.focus();
      } else {
        if (soundEnabled) playBeep('error');
        triggerVibrate([100, 50, 100]);
        setErrorBanner(res.message || 'ไม่สามารถบันทึกข้อมูลการสแกนได้');
      }
    } catch (err) {
      if (err?.isNetworkError || !storeOfflineEngine.isOnline()) {
        await enqueueOfflineScan(tag, actualQty);
      } else {
        if (soundEnabled) playBeep('error');
        triggerVibrate([100, 50, 100]);
        setErrorBanner(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = async () => {
    if (!storeOfflineEngine.isOnline()) {
      alert('ไม่สามารถส่งสรุปผลขณะออฟไลน์ได้ กรุณาเดินไปยังจุดที่มีสัญญาณเพื่อซิงค์รายการที่ค้างก่อนปิดเซสชั่น');
      return;
    }

    const queuedScans = await storeOfflineEngine.listAll('cycle_count');
    const pendingForSession = queuedScans.filter((item) => item.payload?.sessionId === session.session_id);
    if (pendingForSession.length > 0) {
      alert(`ยังมีรายการสแกนรอซิงค์อยู่ ${pendingForSession.length} รายการ กรุณากด "ซิงค์ทันที" ด้านบนให้เสร็จสิ้นก่อนปิดเซสชั่นตรวจนับ`);
      return;
    }

    if (countedItems.length === 0) {
      if (!window.confirm('คุณยังไม่ได้นับรายการใดเลย ต้องการจบเซสชั่นจริงหรือไม่?')) {
        return;
      }
    }

    const uncountedNote = uncountedExpected.length > 0
      ? `\n\n⚠️ ยังมีแท็กที่ยังไม่ได้นับอีก ${uncountedExpected.length} รายการ (อาจถูกปรับเป็น 0 หากยืนยันจบ)`
      : '';
    if (!window.confirm(`ยืนยันการจบการตรวจนับคลัง "${session.location_name}" (นับแล้ว ${countedItems.length} รายการ)?${uncountedNote}\nระบบจะส่งยอดดิฟเข้าสู่คิวรออนุมัติโดยหัวหน้างาน`)) {
      return;
    }

    setIsSubmittingFinish(true);
    try {
      const res = await storeApi.finishCycleCountSession(session.session_id, 'จบงานผ่าน TOOLBOX OS');
      if (res.success) {
        alert('บันทึกผลการตรวจนับเสร็จสมบูรณ์ ยอดผลต่างถูกส่งเข้าคิวรออนุมัติเรียบร้อย');
        onSessionFinished();
      } else {
        alert(res.message || 'ไม่สามารถส่งสรุปผลได้');
      }
    } catch (err) {
      alert(err.message || 'เกิดข้อผิดพลาดในการส่งสรุปผล');
    } finally {
      setIsSubmittingFinish(false);
    }
  };

  const handleResetSession = async () => {
    if (!window.confirm(`⚠️ คำเตือน: คุณต้องการยกเลิกและรีเซ็ตการนับคลัง "${session.location_name}" ทั้งหมดใช่หรือไม่?\n\nข้อมูลที่ตรวจนับไปแล้ว ${countedItems.length} รายการจะถูกล้างทิ้ง และเซสชั่นจะกลับเป็นสถานะเริ่มต้น (Pending)`)) {
      return;
    }

    setIsResetting(true);
    try {
      const res = await storeApi.resetCycleCountSession(session.session_id);
      if (res.success) {
        setCountedItems([]);
        alert('รีเซ็ตเซสชั่นเรียบร้อย สามารถเริ่มต้นตรวจนับใหม่ได้ทันที');
      } else {
        alert(res.message || 'ไม่สามารถรีเซ็ตเซสชั่นได้');
      }
    } catch (err) {
      alert(err.message || 'เกิดข้อผิดพลาดในการรีเซ็ตเซสชั่น');
    } finally {
      setIsResetting(false);
    }
  };

  const handleBackClick = async () => {
    if (countedItems.length === 0 && session?.session_id && storeOfflineEngine.isOnline()) {
      await storeApi.cancelEmptySession(session.session_id).catch(() => {});
    }
    onBack();
  };

  return (
    <div className="flex flex-col h-full space-y-4 animate-fadeIn pb-12">
      {/* Top Banner & Location Pill */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBackClick}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-black text-slate-900 dark:text-slate-100 font-mono tracking-tight">
                {session.location_name}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                โซน: {session.zone_name || 'ทั่วไป'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400">
                IN PROGRESS
              </span>
              {session.filter_material_type && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  เฉพาะ {session.filter_material_type}
                  {session.filter_sub_type ? ` · ${session.filter_sub_type}` : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              เซสชั่น #{session.session_id} • ตรวจนับจริงหน้างาน (Blind Count Mode)
            </p>
          </div>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center gap-2">
          {/* Sound Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? 'ปิดเสียง' : 'เปิดเสียง'}
            className={`p-2.5 rounded-xl border transition-colors ${
              soundEnabled
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                : 'bg-red-50 text-red-600 border-red-200'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Continuous Scan Toggle */}
          <button
            onClick={() => setIsContinuous(!isContinuous)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
              isContinuous
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>นับต่อเนื่อง: {isContinuous ? 'ON' : 'OFF'}</span>
          </button>

          {/* Blind Count Mask Toggle */}
          <button
            onClick={() => setBlindCountMask(!blindCountMask)}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title={blindCountMask ? 'แสดงยอดคาดหวังในระบบ' : 'ซ่อนยอดคาดหวัง (Blind Count)'}
          >
            {blindCountMask ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>

          {/* Reset Session Button */}
          <button
            onClick={handleResetSession}
            disabled={isResetting || countedItems.length === 0}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">รีเซ็ต</span>
          </button>
        </div>
      </div>

      {/* Tier 2 Blind Recount Banner */}
      {recountItems.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
              <Lock className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>พบรายการรอตรวจนับซ้ำรอบ 2 (Tier 2 Blind Recount): {recountItems.length} รายการ</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {recountItems.map((rc) => (
              <button
                key={rc.count_id}
                type="button"
                onClick={() => {
                  setRecountTarget(rc);
                  setRecountQtyInput('');
                  setRecountRemark('');
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
              >
                นับซ้ำ #{rc.count_id} ({rc.serial_no || rc.item_no || 'TAG'})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Notifications */}
      {errorBanner && (
        <div className="p-3 text-xs font-semibold bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 rounded-xl border border-red-200 dark:border-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}
      {successBanner && (
        <div className="p-3 text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Barcode Gun / Scanner Input Form */}
      <form
        onSubmit={handleScanOrSubmit}
        className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm"
      >
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Barcode className="w-4 h-4 text-blue-600" />
            <span>ยิงบาร์โค้ดแท็กชิ้นงาน (Barcode / QR Scanner Gun)</span>
          </span>
          <span className="text-[11px] font-normal text-slate-400">
            นับแล้ว <strong className="text-blue-600 font-bold">{countedItems.length}</strong> รายการ
          </span>
        </label>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="สแกนแท็กพาเลท หรือพิมพ์รหัสแท็ก..."
              className="flex-1 text-base sm:text-sm font-mono font-bold px-4 py-3 rounded-xl border-2 border-blue-500/30 focus:border-blue-600 focus:outline-none bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 min-h-[44px]"
            />
            <button
              type="button"
              onClick={() => setIsCameraScannerOpen(true)}
              title="เปิดกล้องมือถือสแกนบาร์โค้ด / QR Code"
              className="px-3.5 py-3 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-blue-500/30 min-h-[44px] flex-shrink-0 touch-manipulation"
            >
              <Camera className="w-5 h-5" />
              <span className="hidden sm:inline">สแกนกล้อง</span>
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="number"
              step="any"
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              placeholder="จำนวน (1)"
              className="w-28 sm:w-32 text-base sm:text-sm font-mono px-3 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 min-h-[44px]"
            />

            <button
              type="submit"
              disabled={loading || !tagInput.trim()}
              className="flex-1 sm:flex-initial px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
            >
              {loading ? 'กำลังนับ...' : 'บันทึก'}
            </button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={remarkInput}
            onChange={(e) => setRemarkInput(e.target.value)}
            placeholder="หมายเหตุ (ถ้าพบยอดต่าง / ผิดตำแหน่ง)..."
            className="flex-1 min-w-[200px] text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50"
          />
          {isContinuous && !qtyInput && (
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
              โหมดนับต่อเนื่อง: เว้นว่างช่องจำนวนเพื่อยืนยันยอดอัตโนมัติ (auto_confirm)
            </span>
          )}
        </div>
      </form>

      {/* Counted / Expected Items Display */}
      <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-0">
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/30 flex-shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setListTab('counted')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                listTab === 'counted'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              นับแล้ว ({countedItems.length})
            </button>
            <button
              type="button"
              onClick={() => setListTab('expected')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                listTab === 'expected'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              ต้องหา ({uncountedExpected.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            disabled={isSubmittingFinish}
            className="px-3 sm:px-4 py-1.5 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 sm:gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSubmittingFinish ? 'กำลังส่งข้อมูล...' : 'สรุปผลและส่งตรวจนับ'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {listTab === 'expected' ? (
            uncountedExpected.length === 0 ? (
              <div className="py-16 text-center text-emerald-600 font-bold text-xs">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-80" />
                ครบถ้วน! ไม่มีรายการคงค้างที่ต้องหาในรอบนี้
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {uncountedExpected.map((it, idx) => {
                  const serial = it.tag_serial_no || it.serial_no || '-';
                  return (
                    <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {blindCountMask ? maskSerial(serial) : serial}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {it.item_no || it.part_no || '-'} {it.part_description ? `— ${it.part_description}` : ''}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] font-bold flex-shrink-0">
                        ยังไม่นับ
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : countedItems.length === 0 ? (
            <div className="py-20 text-center text-slate-400">
              <Barcode className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm font-semibold">ยังไม่มีรายการที่ตรวจนับ</p>
              <p className="text-xs text-slate-500 mt-1">
                ยิงบาร์โค้ดแท็กชิ้นงานบนพาเลท หรือพิมพ์รหัสแท็กเพื่อเริ่มนับชิ้นแรก
              </p>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE VIEW */}
              <div className="hidden md:block">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 font-semibold sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-4">#</th>
                      <th className="py-2.5 px-3">หมายเลขแท็ก (Tag Serial)</th>
                      <th className="py-2.5 px-3">รหัสและรายละเอียดชิ้นงาน</th>
                      <th className="py-2.5 px-3 text-right">จำนวนที่นับได้</th>
                      {!blindCountMask && <th className="py-2.5 px-3 text-right">ยอดในระบบ</th>}
                      <th className="py-2.5 px-3 text-center">สถานะ</th>
                      <th className="py-2.5 px-4 text-right">เวลาที่นับ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {countedItems.map((item, idx) => {
                      const isWrong = item.is_wrong_location;
                      const hasDiff = item.system_qty !== undefined && item.actual_qty !== item.system_qty;

                      return (
                        <tr
                          key={idx}
                          className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                            isWrong
                              ? 'bg-amber-50/40 dark:bg-amber-950/20'
                              : hasDiff
                              ? 'bg-red-50/30 dark:bg-red-950/10'
                              : ''
                          }`}
                        >
                          <td className="py-2.5 px-4 text-slate-400 font-mono">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                            {item.tag_serial_no}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                            <div className="font-semibold">{item.part_no}</div>
                            <div className="text-[11px] text-slate-400 truncate max-w-xs">
                              {item.part_description}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                            {Number(item.actual_qty).toLocaleString()}
                          </td>
                          {!blindCountMask && (
                            <td className="py-2.5 px-3 text-right font-mono text-slate-500">
                              {item.system_qty !== undefined ? Number(item.system_qty).toLocaleString() : '-'}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-center">
                            {item.is_offline_pending ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                                รอซิงค์ออฟไลน์
                              </span>
                            ) : isWrong ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                                หลงคลัง
                              </span>
                            ) : hasDiff ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400">
                                ยอดไม่ตรง
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                                ตรง
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-400 text-[11px]">
                            {item.counted_at}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARDS VIEW */}
              <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {countedItems.map((item, idx) => {
                  const isWrong = item.is_wrong_location;
                  const hasDiff = item.system_qty !== undefined && item.actual_qty !== item.system_qty;

                  return (
                    <div
                      key={idx}
                      className={`p-3 transition-colors flex flex-col gap-1.5 ${
                        isWrong
                          ? 'bg-amber-50/40 dark:bg-amber-950/20'
                          : hasDiff
                          ? 'bg-red-50/30 dark:bg-red-950/10'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-slate-400">#{idx + 1}</span>
                          <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                            {item.tag_serial_no}
                          </span>
                        </div>
                        {item.is_offline_pending ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                            รอซิงค์ออฟไลน์
                          </span>
                        ) : isWrong ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                            หลงคลัง
                          </span>
                        ) : hasDiff ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400">
                            ยอดไม่ตรง
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                            ตรง
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">{item.part_no}</span>
                        {item.part_description && (
                          <span className="text-slate-400 ml-1.5 truncate text-[11px]">
                            {item.part_description}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div className="flex items-baseline gap-1">
                          <span className="text-[11px] text-slate-400">นับได้:</span>
                          <span className="font-mono font-black text-sm text-emerald-600 dark:text-emerald-400">
                            {Number(item.actual_qty).toLocaleString()}
                          </span>
                        </div>
                        {!blindCountMask && (
                          <div className="text-[11px] font-mono text-slate-400">
                            ในระบบ: {item.system_qty !== undefined ? Number(item.system_qty).toLocaleString() : '-'}
                          </div>
                        )}
                        <span className="text-[10px] font-mono text-slate-400">
                          {item.counted_at}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Live Camera Scanner Modal */}
      <QuickScannerModal
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        onSearch={(scannedCode) => {
          setTagInput(scannedCode);
        }}
      />

      {/* Tier 2 Blind Recount Modal */}
      {recountTarget && createPortal(
        <div
          onClick={onRecountBackdropClick}
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (recountQtyInput === '' || Number(recountQtyInput) < 0) {
                alert('กรุณากรอกจำนวนที่นับได้ (>= 0)');
                return;
              }
              setSubmittingRecount(true);
              try {
                const res = await storeApi.submitRecount({
                  countId: recountTarget.count_id,
                  recountQty: Number(recountQtyInput),
                  remark: recountRemark.trim()
                });
                if (res?.success) {
                  setRecountItems((prev) => prev.filter((x) => x.count_id !== recountTarget.count_id));
                  setSuccessBanner(`ส่งผลนับซ้ำรอบ 2 รายการ #${recountTarget.count_id} สำเร็จ`);
                  setRecountTarget(null);
                } else {
                  alert(res?.message || 'ไม่สามารถบันทึกผลนับซ้ำได้');
                }
              } catch (err) {
                alert(err?.message || 'เกิดข้อผิดพลาดในการส่งผลนับซ้ำ');
              } finally {
                setSubmittingRecount(false);
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <Lock className="w-4 h-4" />
                <span>นับซ้ำรอบ 2 (Blind Recount) #{recountTarget.count_id}</span>
              </h3>
              <button type="button" onClick={() => setRecountTarget(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{recountTarget.serial_no || '-'}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">{recountTarget.item_no || recountTarget.part_no} — {recountTarget.part_description || ''}</div>
            </div>
            <div>
              <label className="block font-bold mb-1">จำนวนที่นับได้จริงรอบ 2 *</label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={recountQtyInput}
                onChange={(e) => setRecountQtyInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold text-base"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">หมายเหตุการนับซ้ำ</label>
              <textarea
                rows={2}
                value={recountRemark}
                onChange={(e) => setRecountRemark(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRecountTarget(null)} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">ยกเลิก</button>
              <button type="submit" disabled={submittingRecount} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50">
                {submittingRecount ? 'กำลังบันทึก...' : 'ส่งผลนับซ้ำ'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
}
