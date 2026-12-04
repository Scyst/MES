import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardList, FileText, ShieldCheck, Truck, WifiOff } from 'lucide-react';
import { useAuth } from '../../../shared/contexts/AuthContext';
import SalesOrdersTab from '../components/SalesOrdersTab';
import ShippingScheduleTab from '../components/ShippingScheduleTab';

/**
 * Self-contained Sales Orders Tracking & Container Shipping Schedule workspace.
 */
export default function SalesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'shipping' ? 'shipping' : 'orders';

  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isReadOnly = String(user?.role || '').toLowerCase() === 'customer';

  return (
    <div className="w-full space-y-4">
      {isOffline && (
        <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>ออฟไลน์อยู่ — ไม่สามารถบันทึกหรือแก้ไขข้อมูลได้จนกว่าจะเชื่อมต่อเครือข่าย</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white px-4 pt-3 pb-0 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white tracking-tight">
                Sales Orders &amp; Shipping Schedule
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ติดตามสถานะ PO การผลิต การโหลดตู้คอนเทนเนอร์ และพยากรณ์วัตถุดิบขาดแคลน
                {isReadOnly && ' (โหมดอ่านอย่างเดียว)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/loading-report"
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Loading Report (C-TPAT)</span>
            </Link>
            <Link
              to="/auto-invoice"
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <FileText className="h-4 w-4" />
              <span>Auto Invoice</span>
            </Link>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-1 border-t border-slate-100 dark:border-slate-700 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'orders' })}
            className={`min-h-[40px] px-3.5 py-2 border-b-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer rounded-t-lg ${
              activeTab === 'orders'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-700/40'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Sales Orders Tracking</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'shipping' })}
            className={`min-h-[40px] px-3.5 py-2 border-b-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer rounded-t-lg ${
              activeTab === 'shipping'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-700/40'
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>Shipping Loading Schedule</span>
          </button>
        </div>
      </div>

      {activeTab === 'shipping' ? (
        <ShippingScheduleTab isReadOnly={isReadOnly} isOffline={isOffline} />
      ) : (
        <SalesOrdersTab isReadOnly={isReadOnly} isOffline={isOffline} />
      )}
    </div>
  );
}
