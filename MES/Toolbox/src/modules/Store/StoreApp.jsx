import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Boxes, MapPin, ShieldAlert, FileText, ShoppingCart, PackagePlus,
  ClipboardList, AlertTriangle, X
} from 'lucide-react';
import InventoryDashboardTab from './components/InventoryDashboardTab';
import MaterialRequisitionTab from './components/MaterialRequisitionTab';
import RmReceivingTab from './components/RmReceivingTab';
import CycleCountTab from './components/CycleCountTab';
import PendingApprovalsTab from './components/PendingApprovalsTab';
import StockLedgerTab from './components/StockLedgerTab';
import StoreKdsQueueTab from './components/StoreKdsQueueTab';
import ScrapReplacementTab from './components/ScrapReplacementTab';
import StoreOfflineBanner from './components/StoreOfflineBanner';
import { storeApi } from '../../shared/services/storeApi';
import { useAuth } from '../../shared/contexts/AuthContext';
import { hasCentralWarehouseAccess, hasWarehouseViewAccess } from '../../shared/utils/storeAccess';

export default function StoreApp({ forceRequisitionOnly = false }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const hasWarehouseAccess = !forceRequisitionOnly && hasCentralWarehouseAccess(user);
  const canViewStock = !forceRequisitionOnly && hasWarehouseViewAccess(user);
  const allowedTabs = hasWarehouseAccess
    ? ['onhand', 'requisition', 'kds', 'receiving', 'scrap', 'cycle-count', 'approvals', 'ledger']
    : canViewStock
      ? ['onhand', 'requisition', 'ledger']
      : ['requisition'];

  const requestedTab = searchParams.get('tab') || (canViewStock ? 'onhand' : 'requisition');
  const currentTab = allowedTabs.includes(requestedTab) ? requestedTab : (canViewStock ? 'onhand' : 'requisition');
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [restrictedNotice, setRestrictedNotice] = useState('');

  const setTab = (tabKey) => {
    if (!allowedTabs.includes(tabKey)) return;
    setSearchParams({ tab: tabKey });
  };

  useEffect(() => {
    if (!forceRequisitionOnly) {
      const tabParam = searchParams.get('tab');
      if (tabParam && !allowedTabs.includes(tabParam)) {
        setRestrictedNotice(
          canViewStock
            ? `บัญชีของคุณ (${user?.line || '-'}) สามารถดูยอดสต็อกคงเหลือ เบิกพัสดุ และดูประวัติบัญชีสต็อกได้ — เมนูจัดการคลังส่วนกลางจำกัดเฉพาะเจ้าหน้าที่คลัง`
            : `บัญชีของคุณสังกัดแผนก ${user?.line || '-'} สามารถใช้งานได้เฉพาะหน้าเบิกพัสดุ — หากต้องการสิทธิ์คลังสินค้ากรุณาติดต่อผู้ดูแลระบบ`
        );
        setSearchParams({ tab: canViewStock ? 'onhand' : 'requisition' }, { replace: true });
      }
    }
  }, [hasWarehouseAccess, canViewStock, forceRequisitionOnly, searchParams, setSearchParams, user?.line]);

  useEffect(() => {
    if (!hasWarehouseAccess) {
      setPendingApprovalCount(0);
      return;
    }
    storeApi.getPendingCounts()
      .then((res) => {
        if (res.success) {
          const records = res.pending_counts || res.data || [];
          setPendingApprovalCount(records.length);
        }
      })
      .catch(() => {});
  }, [currentTab, hasWarehouseAccess]);

  return (
    <div className="mes-page-container flex flex-col h-full gap-2 sm:gap-3 overflow-hidden">
      {/* Header section (Uses standard .mes-page-header tokens) */}
      <div className="mes-page-header mb-0 flex-col md:flex-row gap-2 sm:gap-3 flex-shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 flex-shrink-0">
            <Boxes className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <h1 className="text-sm sm:text-lg font-black text-slate-900 dark:text-slate-100 tracking-tight truncate">
                {hasWarehouseAccess
                  ? 'Store & Warehouse Management'
                  : canViewStock
                    ? 'Inventory Stock & Requisition'
                    : 'Material Requisition | เบิกพัสดุ'}
              </h1>
            </div>
          </div>
        </div>

        {/* Tab Switcher Pills - Shows Onhand, Requisition, Ledger for view_warehouse; full tabs for Central Store */}
        {canViewStock ? (
          <div className="flex items-center gap-1 p-0.5 sm:p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 overflow-x-auto no-scrollbar scroll-smooth whitespace-nowrap w-full md:w-auto flex-nowrap flex-shrink-0">
            <button
              type="button"
              onClick={() => setTab('onhand')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                currentTab === 'onhand'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Boxes className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
              <span>สต็อกคงเหลือ <span className="hidden sm:inline">(Onhand)</span></span>
            </button>

            <button
              type="button"
              onClick={() => setTab('requisition')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                currentTab === 'requisition'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ShoppingCart className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
              <span>เบิกพัสดุ <span className="hidden sm:inline">(Requisition)</span></span>
            </button>

            {hasWarehouseAccess && (
              <>
                <button
                  type="button"
                  onClick={() => setTab('kds')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                    currentTab === 'kds'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5 text-teal-500 flex-shrink-0" />
                  <span>จ่ายพัสดุ KDS & รับคืน</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('receiving')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                    currentTab === 'receiving'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <PackagePlus className="w-3.5 h-3.5 text-cyan-500 flex-shrink-0" />
                  <span>รับเข้า & แท็ก <span className="hidden sm:inline">(Receiving)</span></span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('scrap')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                    currentTab === 'scrap'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
                  <span>ของเสีย & ทดแทน <span className="hidden sm:inline">(Scrap)</span></span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('cycle-count')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                    currentTab === 'cycle-count'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                  <span>แผนผังตรวจนับ <span className="hidden sm:inline">(Map)</span></span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('approvals')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] relative ${
                    currentTab === 'approvals'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                  <span>รออนุมัติตัดยอด</span>
                  {pendingApprovalCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-500 text-white ml-0.5">
                      {pendingApprovalCount}
                    </span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap cursor-pointer touch-manipulation min-h-[30px] sm:min-h-[34px] ${
                currentTab === 'ledger'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
              <span>ประวัติบัญชีสต็อก <span className="hidden sm:inline">(Ledger)</span></span>
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-bold text-blue-700 dark:text-blue-300 flex-shrink-0">
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>ระบบขอเบิกพัสดุออนไลน์</span>
          </div>
        )}
      </div>

      {restrictedNotice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200 flex-shrink-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{restrictedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setRestrictedNotice('')}
            className="p-1 rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-900/50"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Offline Resilience Banner & Queue */}
      <StoreOfflineBanner />

      {/* Main Tab Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {canViewStock && currentTab === 'onhand' && (
          <InventoryDashboardTab onNavigateTab={setTab} canManageStore={hasWarehouseAccess} />
        )}
        {currentTab === 'requisition' && <MaterialRequisitionTab />}
        {hasWarehouseAccess && currentTab === 'kds' && <StoreKdsQueueTab />}
        {hasWarehouseAccess && currentTab === 'receiving' && <RmReceivingTab />}
        {hasWarehouseAccess && currentTab === 'scrap' && <ScrapReplacementTab />}
        {hasWarehouseAccess && currentTab === 'cycle-count' && <CycleCountTab onNavigateTab={setTab} />}
        {hasWarehouseAccess && currentTab === 'approvals' && <PendingApprovalsTab />}
        {canViewStock && currentTab === 'ledger' && <StockLedgerTab />}
      </div>
    </div>
  );
}
