// SheetHeader.jsx — Top section: date picker, shift selector, time slot, painting condition (per slot), note (per slot)
import { useState } from 'react';
import { Sun, Moon, MoreVertical, History, Printer, CalendarDays, Clock3, Thermometer, Wind, FileText, Unlock, LayoutGrid, TableProperties, TrendingUp } from 'lucide-react';
import { isOutOfRange } from '../paintChemConfig';

const STATUS_COLORS = {
  DRAFT:     'bg-gray-100 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700',
  SUBMITTED: 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800',
  APPROVED:  'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800',
};
const STATUS_LABELS = {
  DRAFT:     'ร่าง',
  SUBMITTED: 'สมบูรณ์',
  APPROVED:  'อนุมัติแล้ว',
};

export default function SheetHeader({
  date, shift, slotExtras, previousNotes,
  onDateChange, onShiftChange, onExtraChange, onExtraBlur, onUnlockClick,
  sheetStatus, disabled, isTimeLocked, canUnlock, onHistoryClick, onAnalyticsClick, onOvenIiotClick, selectedSlot, onSlotChange, timeSlots,
  viewMode, onViewModeChange, isOnline = true,
}) {
  const speedOutOfRange = isOutOfRange('ConveyorSpeed', slotExtras.conveyorSpeed);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm mb-4 overflow-hidden">
      {/* Top Bar: Title + Actions */}
      <div className="flex items-start justify-between px-4 sm:px-5 py-3 border-b border-gray-100 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-700/30">
        <div className="flex items-start gap-3">
          <div className="w-1 h-8 rounded-full bg-blue-500 mt-0.5" />
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm font-bold text-gray-800 dark:text-gray-100 leading-tight">บันทึกเคมีสี — PAINT Line</h1>
              {sheetStatus && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${STATUS_COLORS[sheetStatus] ?? ''}`}>
                  {STATUS_LABELS[sheetStatus] ?? sheetStatus}
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-400 dark:text-gray-500">Parameter &amp; Chemicals Control Check Sheet</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 relative">
          {/* Desktop: Show buttons */}
          <div className="hidden md:flex items-center gap-2">
            {(sheetStatus === 'SUBMITTED' || isTimeLocked) && canUnlock && (
              <button type="button" onClick={onUnlockClick} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800/50 hover:bg-red-100 rounded-lg shadow-sm transition-colors">
                <Unlock size={14} /><span>ปลดล็อกแก้ไข</span>
              </button>
            )}
            <a href={`${import.meta.env.BASE_URL}api/paintChem/export_pdf.php?blank=1&shift=${shift}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg shadow-sm transition-colors">
              <Printer size={14} /><span>ฟอร์มเปล่า</span>
            </a>
            <button type="button" onClick={onAnalyticsClick} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700 hover:bg-blue-100 rounded-lg shadow-sm transition-colors">
              <TrendingUp size={14} /><span>วิเคราะห์แนวโน้ม</span>
            </button>
            {onOvenIiotClick && (
              <button type="button" onClick={onOvenIiotClick} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-900/40 border border-orange-200 dark:border-orange-700 hover:bg-orange-100 rounded-lg shadow-sm transition-colors">
                <Thermometer size={14} /><span>กราฟเตาอบ IIoT</span>
              </button>
            )}
            <button type="button" onClick={onHistoryClick} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors">
              <History size={14} /><span>ประวัติย้อนหลัง</span>
            </button>
          </div>

          {/* Mobile: Kebab Menu */}
          <div className="md:hidden flex items-center">
            <button type="button" onClick={() => setMenuOpen(!menuOpen)} className="p-1.5 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg transition-colors">
              <MoreVertical size={18} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-1 z-50">
                {(sheetStatus === 'SUBMITTED' || isTimeLocked) && canUnlock && (
                  <button type="button" onClick={() => { setMenuOpen(false); onUnlockClick(); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 border-b border-gray-100 dark:border-gray-700 text-left">
                    <Unlock size={16} /> ปลดล็อกแก้ไข
                  </button>
                )}
                <a href={`${import.meta.env.BASE_URL}api/paintChem/export_pdf.php?blank=1&shift=${shift}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-100 dark:border-gray-700" onClick={() => setMenuOpen(false)}>
                  <Printer size={16} /> ฟอร์มเปล่า
                </a>
                <button type="button" onClick={() => { setMenuOpen(false); onAnalyticsClick(); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 text-left border-b border-gray-100 dark:border-gray-700">
                  <TrendingUp size={16} /> วิเคราะห์แนวโน้ม
                </button>
                {onOvenIiotClick && (
                  <button type="button" onClick={() => { setMenuOpen(false); onOvenIiotClick(); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/30 text-left border-b border-gray-100 dark:border-gray-700">
                    <Thermometer size={16} /> กราฟเตาอบ IIoT
                  </button>
                )}
                <button type="button" onClick={() => { setMenuOpen(false); onHistoryClick(); }} className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-left">
                  <History size={16} /> ประวัติย้อนหลัง
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Controls */}
      <div className="px-5 py-4 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 lg:justify-between">

          {/* Section 1: Date + Shift + Time Slot */}
          <div className="flex flex-col sm:flex-row gap-4 lg:pr-6 flex-shrink-0">
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-1 text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                <CalendarDays size={11} /> วันที่ตรวจ
              </label>
              <input type="date" className="border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 w-full sm:w-44"
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                disabled={!isOnline}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-1 text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                <Clock3 size={11} /> กะ &amp; ช่วงเวลา
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onShiftChange('DAY')}
                  disabled={!isOnline}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-all whitespace-nowrap ${
                    shift === 'DAY'
                      ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-amber-300 hover:text-amber-600'
                  }`}
                >
                  <Sun size={14} /> กลางวัน
                </button>
                <button
                  type="button"
                  onClick={() => onShiftChange('NIGHT')}
                  disabled={!isOnline}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition-all whitespace-nowrap ${
                    shift === 'NIGHT'
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-indigo-300 hover:text-indigo-600'
                  }`}
                >
                  <Moon size={14} /> กลางคืน
                </button>
                {timeSlots && (
                  <select
                    value={selectedSlot ?? ''}
                    onChange={(e) => onSlotChange(e.target.value)}
                    className="flex-1 sm:flex-none border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-400 text-gray-700 dark:text-gray-200 font-medium cursor-pointer"
                  >
                    {timeSlots.map((slot) => (
                      <option key={slot} value={slot}>{slot}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: View mode toggle (right-aligned) */}
          {onViewModeChange && (
            <div className="flex flex-col gap-1 lg:items-end lg:justify-end">
              <span className="hidden lg:block text-[11px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">มุมมอง</span>
              <div className="flex bg-gray-100 dark:bg-gray-900 p-1 rounded-lg w-full lg:w-auto">
                {[
                  { mode: 'card', label: 'แบบการ์ด', Icon: LayoutGrid },
                  { mode: 'table', label: 'แบบตาราง', Icon: TableProperties },
                ].map(({ mode, label, Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onViewModeChange(mode)}
                    className={`flex-1 lg:flex-none flex items-center justify-center gap-1.5 px-4 min-h-[38px] text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                      viewMode === mode
                        ? 'bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <Icon size={15} /> {label}
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}