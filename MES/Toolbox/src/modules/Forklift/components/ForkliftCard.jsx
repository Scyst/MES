import React from 'react';
import {
  Truck, Battery, BatteryCharging, BatteryWarning, MapPin,
  User, Play, RotateCcw, Calendar, AlertTriangle, QrCode
} from 'lucide-react';

export default function ForkliftCard({
  forklift,
  currentUserId,
  isAdmin,
  onInstantUse,
  onReserve,
  onReturn,
  onOpenQr,
  onReportIssue
}) {
  const status = (forklift.status || 'AVAILABLE').toUpperCase();
  const battery = parseInt(forklift.current_battery != null ? forklift.current_battery : 100, 10);
  const activeBooking = forklift.active_booking;
  const isMyBooking = activeBooking && (activeBooking.user_id == currentUserId || isAdmin);

  // Status Badge Styling
  const getStatusBadge = () => {
    switch (status) {
      case 'AVAILABLE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            พร้อมใช้งาน
          </span>
        );
      case 'IN_USE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            กำลังใช้งาน
          </span>
        );
      case 'CHARGING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
            <BatteryCharging className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-bounce" />
            กำลังชาร์จไฟ
          </span>
        );
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            ซ่อมบำรุง
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            {status}
          </span>
        );
    }
  };

  // Battery bar color
  const getBatteryColor = () => {
    if (battery >= 60) return 'bg-emerald-500';
    if (battery >= 20) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  const getBatteryTextColor = () => {
    if (battery >= 60) return 'text-emerald-700 dark:text-emerald-400';
    if (battery >= 20) return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400 font-bold';
  };

  return (
    <div className={`bg-white dark:bg-slate-800 rounded-2xl border transition-all duration-200 shadow-xs hover:shadow-md flex flex-col justify-between overflow-hidden ${status === 'IN_USE'
        ? 'border-amber-200 dark:border-amber-800 ring-1 ring-amber-100 dark:ring-amber-900/40'
        : status === 'CHARGING'
          ? 'border-blue-200 dark:border-blue-800'
          : 'border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
      }`}>
      {/* Card Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-700">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${status === 'IN_USE'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : status === 'CHARGING'
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
              }`}>
              <Truck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 dark:text-white text-base leading-tight truncate" title={forklift.code}>
                {forklift.code}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate" title={forklift.name}>
                {forklift.name || 'รถโฟล์คลิฟท์โรงงาน'}
              </p>
            </div>
          </div>
          <div className="shrink-0">{getStatusBadge()}</div>
        </div>

        {/* Battery Bar Gauge */}
        <div className="mt-3.5 bg-slate-50 dark:bg-slate-900/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700">
          <div className="flex justify-between items-center text-xs mb-1.5">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 font-medium">
              {status === 'CHARGING' ? (
                <BatteryCharging className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              ) : battery < 20 ? (
                <BatteryWarning className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              ) : (
                <Battery className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              )}
              ระดับแบตเตอรี่
            </span>
            <span className={`font-mono text-xs font-semibold ${getBatteryTextColor()}`}>
              {battery}%
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 rounded-full ${getBatteryColor()}`}
              style={{ width: `${Math.min(100, Math.max(5, battery))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card Info Body */}
      <div className="p-4 sm:p-5 space-y-2.5 text-xs flex-grow">
        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
          <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
            <MapPin className="w-3.5 h-3.5" />
            ตำแหน่งล่าสุด:
          </span>
          <span className="font-medium text-slate-800 dark:text-white truncate ml-2 text-right">
            {forklift.last_location || 'จุดชาร์จ'}
          </span>
        </div>

        {status === 'IN_USE' && (
          <>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                <User className="w-3.5 h-3.5" />
                ผู้ใช้งานปัจจุบัน:
              </span>
              <span className="font-semibold text-amber-700 dark:text-amber-400 truncate ml-2 text-right">
                {forklift.current_driver || '-'}
              </span>
            </div>

            {activeBooking?.usage_details && (
              <div className="p-2 bg-amber-50/60 dark:bg-amber-950/40 rounded-lg border border-amber-100 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 leading-tight">
                <span className="font-semibold">งาน: </span>
                {activeBooking.usage_details}
              </div>
            )}
          </>
        )}

        {/* Upcoming bookings indicator */}
        {forklift.upcoming_bookings && forklift.upcoming_bookings.length > 0 && status !== 'IN_USE' && (
          <div className="pt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>มีคิวจองล่วงหน้า {forklift.upcoming_bookings.length} รายการ</span>
          </div>
        )}
      </div>

      {/* Card Footer Actions */}
      <div className="p-3 bg-slate-50/80 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-700 flex items-center gap-2">
        {status === 'AVAILABLE' && (
          <>
            <button
              onClick={() => onInstantUse(forklift)}
              className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 bg-emerald-600 text-white rounded-xl font-medium text-xs hover:bg-emerald-700 active:scale-95 transition-all shadow-xs cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>เริ่มใช้ทันที</span>
            </button>
            <button
              onClick={() => onReserve(forklift)}
              className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 rounded-xl font-medium text-xs hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>จองล่วงหน้า</span>
            </button>
          </>
        )}

        {status === 'IN_USE' && (
          <button
            onClick={() => onReturn(forklift)}
            disabled={!isMyBooking && !isAdmin}
            className={`flex-1 min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-medium text-xs transition-all ${isMyBooking || isAdmin
                ? 'bg-amber-600 text-white hover:bg-amber-700 active:scale-95 shadow-xs cursor-pointer'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isMyBooking || isAdmin ? 'บันทึกคืนรถ (Return)' : `ใช้งานโดย ${forklift.current_driver}`}</span>
          </button>
        )}

        {status === 'CHARGING' && (
          <button
            onClick={() => onInstantUse(forklift)}
            className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 py-2 px-3 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl font-medium text-xs hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>ดึงออกจากจุดชาร์จเพื่อใช้งาน</span>
          </button>
        )}

        {status === 'MAINTENANCE' && (
          <div className="flex-1 text-center py-1 text-slate-400 text-xs italic">
            อยู่ระหว่างการซ่อมบำรุง
          </div>
        )}

        <button
          type="button"
          onClick={() => onOpenQr?.(forklift)}
          title="แสดง QR Code ประจำรถ"
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-200 dark:hover:border-blue-700 transition-colors cursor-pointer"
        >
          <QrCode className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onReportIssue?.(forklift)}
          title="แจ้งปัญหา / รถเสีย"
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-700 transition-colors cursor-pointer"
        >
          <AlertTriangle className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
