import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShieldAlert, FileSignature, CalendarCheck, CalendarRange, ShieldCheck, WifiOff, RefreshCw } from 'lucide-react';

const CasesNcrCarClaimTab = lazy(() => import('../components/CasesNcrCarClaimTab'));
const ConcessionTab = lazy(() => import('../components/ConcessionTab'));
const QaPlannerCalendarTab = lazy(() => import('../components/QaPlannerCalendarTab'));
const QaScheduleTab = lazy(() => import('../components/QaScheduleTab'));
const QmHoldReleaseTab = lazy(() => import('../components/QmHoldReleaseTab'));

const TABS = [
  { id: 'cases', label: 'NCR / CAR 8D & Claim', icon: ShieldAlert },
  { id: 'concession', label: 'Concession Request', icon: FileSignature },
  { id: 'qm_hold', label: 'QM Hold Release (321/551)', icon: ShieldCheck },
  { id: 'planner', label: 'QA/QC Planner', icon: CalendarCheck },
  { id: 'schedule', label: 'QA/QC Schedule', icon: CalendarRange },
];

export default function QmsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'cases';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && TABS.some((t) => t.id === paramTab)) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId }, { replace: true });
  };

  return (
    <div className="w-full space-y-4">
      {/* Offline Warning */}
      {!isOnline && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold">
          <WifiOff className="w-5 h-5 shrink-0 text-amber-600" />
          ขณะนี้ขาดการเชื่อมต่อเครือข่าย (Offline) ระบบระงับการบันทึกข้อมูลชั่วคราวเพื่อป้องกันข้อมูลสูญหาย
        </div>
      )}

      {/* Module Header + Underline Tabs */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 px-4 pt-3 pb-0 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white tracking-tight">
                iQMS Quality Management Center
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ศูนย์บริหารคุณภาพ NCR, CAR 8D, Concession, Claim Verification และตารางตรวจสอบคุณภาพ QA/QC
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรชข้อมูล
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-2.5 flex items-center gap-1 border-t border-slate-100 dark:border-slate-700 overflow-x-auto no-scrollbar">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 border-b-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer rounded-t-lg ${
                  active
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-700/40'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-module View */}
      <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">กำลังโหลดโมดูลย่อย QMS...</div>}>
        {activeTab === 'cases' && <CasesNcrCarClaimTab key={`cases-${refreshTick}`} isOnline={isOnline} />}
        {activeTab === 'concession' && <ConcessionTab key={`concession-${refreshTick}`} isOnline={isOnline} />}
        {activeTab === 'qm_hold' && <QmHoldReleaseTab key={`qm-hold-${refreshTick}`} isOnline={isOnline} />}
        {activeTab === 'planner' && <QaPlannerCalendarTab key={`planner-${refreshTick}`} isOnline={isOnline} />}
        {activeTab === 'schedule' && <QaScheduleTab key={`schedule-${refreshTick}`} isOnline={isOnline} />}
      </Suspense>
    </div>
  );
}
