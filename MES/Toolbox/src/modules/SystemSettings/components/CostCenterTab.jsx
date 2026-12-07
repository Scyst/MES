import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Cpu,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { systemSettingsApi } from '../../../shared/services/systemSettingsApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import BulkMasterDataImportPanel from './BulkMasterDataImportPanel';

const PERIOD_BADGE = {
  OPEN: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  SOFT_CLOSE: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  HARD_CLOSE: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

/**
 * Enterprise Master Data Tab: Cost Centers (SAP CO), Work Centers (58 SAP WCs + Machine Mapping),
 * and Accounting Period Lock (OPEN / SOFT_CLOSE / HARD_CLOSE).
 */
export default function CostCenterTab() {
  const toast = useToast();
  const [subTab, setSubTab] = useState('work_centers'); // cost_centers | work_centers | periods
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMsg, setSchemaMsg] = useState('');

  const [costCenters, setCostCenters] = useState([]);
  const [workCenters, setWorkCenters] = useState([]);
  const [machines, setMachines] = useState([]);
  const [locations, setLocations] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [sapWcCount, setSapWcCount] = useState(0);
  const [search, setSearch] = useState('');

  // Period Closing Cockpit & E-Signature State
  const [cockpitYear, setCockpitYear] = useState(() => String(new Date().getFullYear()));
  const [cockpitMonth, setCockpitMonth] = useState(() => String(new Date().getMonth() + 1));
  const [cockpitData, setCockpitData] = useState(null);
  const [cockpitLoading, setCockpitLoading] = useState(false);
  const [eSignTarget, setESignTarget] = useState(null);
  const [eSignPassword, setESignPassword] = useState('');
  const [eSignNotes, setESignNotes] = useState('');

  // Actual Costing by Cost Center State
  const [actualStart, setActualStart] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [actualEnd, setActualEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [actualData, setActualData] = useState({ rows: [], unassigned: {} });
  const [actualLoading, setActualLoading] = useState(false);

  // Cost Center Modal
  const [ccModalOpen, setCcModalOpen] = useState(false);
  const [ccForm, setCcForm] = useState({
    cost_center_id: 0,
    cost_center_code: '',
    cost_center_name: '',
    plant_code: '1820',
    department: '',
    std_labor_rate_hr: '0',
    std_machine_rate_hr: '0',
    std_oh_rate_hr: '0',
  });

  // Work Center Modal
  const [wcModalOpen, setWcModalOpen] = useState(false);
  const [wcForm, setWcForm] = useState({
    work_center_id: 0,
    work_center_code: '',
    work_center_name: '',
    plant_code: '1820',
    cost_center_id: '',
    default_location_id: '',
    capacity_hrs_day: '16',
  });

  // Map Machine Modal
  const [mapModalWc, setMapModalWc] = useState(null);
  const [selectedMachineId, setSelectedMachineId] = useState('');

  // Add Period Modal
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [periodForm, setPeriodForm] = useState({
    fiscal_year: String(new Date().getFullYear()),
    fiscal_month: String(new Date().getMonth() + 1),
    status: 'OPEN',
    notes: '',
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await systemSettingsApi.getCostCenterOverview();
      const d = res?.data || {};
      if (d.schema_ready === false) {
        setSchemaReady(false);
        setSchemaMsg(res?.message || 'ยังไม่ได้รัน Phase 1 Migration');
        return;
      }
      setSchemaReady(true);
      setCostCenters(d.cost_centers || []);
      setWorkCenters(d.work_centers || []);
      setMachines(d.machines || []);
      setLocations(d.locations || []);
      setPeriods(d.periods || []);
      setSapWcCount(Number(d.sap_wc_count || 0));
    } catch {
      // Handled by apiClient
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadPeriodCockpit = useCallback(async () => {
    setCockpitLoading(true);
    try {
      const res = await systemSettingsApi.getPeriodCockpit(Number(cockpitYear), Number(cockpitMonth));
      if (res?.success) setCockpitData(res.data || null);
    } catch {
      // Handled globally
    } finally {
      setCockpitLoading(false);
    }
  }, [cockpitYear, cockpitMonth]);

  const loadCostCenterActuals = useCallback(async () => {
    setActualLoading(true);
    try {
      const res = await systemSettingsApi.getCostCenterActuals(actualStart, actualEnd);
      if (res?.success) setActualData(res.data || { rows: [], unassigned: {} });
    } catch {
      // Handled globally
    } finally {
      setActualLoading(false);
    }
  }, [actualStart, actualEnd]);

  useEffect(() => {
    if (subTab === 'periods') loadPeriodCockpit();
    if (subTab === 'actual_costing') loadCostCenterActuals();
  }, [subTab, loadPeriodCockpit, loadCostCenterActuals]);

  const filteredWcs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workCenters;
    return workCenters.filter(
      (w) =>
        String(w.work_center_code || '').toLowerCase().includes(q) ||
        String(w.work_center_name || '').toLowerCase().includes(q) ||
        String(w.cost_center_code || '').toLowerCase().includes(q),
    );
  }, [workCenters, search]);

  const handleSaveCostCenter = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await systemSettingsApi.saveCostCenter(ccForm);
      toast.success(res?.message || 'บันทึก Cost Center สำเร็จ');
      setCcModalOpen(false);
      loadOverview();
    } catch {
      // Handled globally
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveWorkCenter = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await systemSettingsApi.saveWorkCenter(wcForm);
      toast.success(res?.message || 'บันทึก Work Center สำเร็จ');
      setWcModalOpen(false);
      loadOverview();
    } catch {
      // Handled globally
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncSapWcs = async () => {
    setSubmitting(true);
    try {
      const res = await systemSettingsApi.syncSapWorkCenters();
      toast.success(res?.message || 'ซิงค์ Work Centers จาก SAP สำเร็จ');
      loadOverview();
    } catch {
      // Handled globally
    } finally {
      setSubmitting(false);
    }
  };

  const handleMapMachine = async (e) => {
    e.preventDefault();
    if (!mapModalWc || !selectedMachineId) return;
    setSubmitting(true);
    try {
      const res = await systemSettingsApi.mapWorkCenterMachine(
        mapModalWc.work_center_id,
        Number(selectedMachineId),
        true,
      );
      toast.success(res?.message || 'ผูกเครื่องจักรสำเร็จ');
      setSelectedMachineId('');
      setMapModalWc(null);
      loadOverview();
    } catch {
      // Handled globally
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnmapMachine = async (wcId, machineId) => {
    try {
      await systemSettingsApi.unmapWorkCenterMachine(wcId, machineId);
      toast.success('ยกเลิกการผูกเครื่องจักรแล้ว');
      loadOverview();
    } catch {
      // Handled globally
    }
  };

  const handleChangePeriodStatus = async (period, nextStatus) => {
    if (nextStatus === 'HARD_CLOSE' || (period.status === 'HARD_CLOSE' && nextStatus !== 'HARD_CLOSE')) {
      setESignPassword('');
      setESignNotes('');
      setESignTarget({ type: 'update', period, nextStatus, fromStatus: period.status });
      return;
    }
    try {
      const res = await systemSettingsApi.updatePeriodStatus(period.period_id, nextStatus);
      toast.success(res?.message || 'อัปเดตสถานะงวดบัญชีแล้ว');
      loadOverview();
      loadPeriodCockpit();
    } catch {
      // Handled globally
    }
  };

  const handleConfirmHardClose = async (e) => {
    e.preventDefault();
    if (!eSignPassword.trim()) {
      toast.warning('กรุณากรอกรหัสผ่านสำหรับลงนาม E-Signature');
      return;
    }
    const targetStatus = eSignTarget.nextStatus || 'HARD_CLOSE';
    setSubmitting(true);
    try {
      let res;
      if (eSignTarget.type === 'update') {
        res = await systemSettingsApi.updatePeriodStatus(
          eSignTarget.period.period_id,
          targetStatus,
          eSignNotes.trim(),
          eSignPassword,
        );
      } else {
        res = await systemSettingsApi.saveAccountingPeriod({
          fiscal_year: Number(periodForm.fiscal_year),
          fiscal_month: Number(periodForm.fiscal_month),
          status: targetStatus,
          notes: eSignNotes.trim() || periodForm.notes.trim(),
          password: eSignPassword,
        });
        setPeriodModalOpen(false);
      }
      toast.success(
        res?.message ||
          (targetStatus === 'HARD_CLOSE'
            ? 'ปิดงวดบัญชีถาวร (HARD_CLOSE) สำเร็จ'
            : `ปลดล็อกงวดบัญชีเป็น ${targetStatus} สำเร็จ`),
      );
      setESignTarget(null);
      setESignPassword('');
      loadOverview();
      loadPeriodCockpit();
    } catch {
      // Handled globally
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePeriod = async (e) => {
    e.preventDefault();
    const existingPeriod = periods.find(
      (p) =>
        Number(p.fiscal_year) === Number(periodForm.fiscal_year) &&
        Number(p.fiscal_month) === Number(periodForm.fiscal_month),
    );
    if (
      periodForm.status === 'HARD_CLOSE' ||
      (existingPeriod?.status === 'HARD_CLOSE' && periodForm.status !== 'HARD_CLOSE')
    ) {
      setESignPassword('');
      setESignNotes(periodForm.notes.trim());
      setESignTarget({
        type: 'save',
        nextStatus: periodForm.status,
        fromStatus: existingPeriod?.status || null,
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await systemSettingsApi.saveAccountingPeriod({
        fiscal_year: Number(periodForm.fiscal_year),
        fiscal_month: Number(periodForm.fiscal_month),
        status: periodForm.status,
        notes: periodForm.notes.trim(),
      });
      toast.success(res?.message || 'บันทึกงวดบัญชีสำเร็จ');
      setPeriodModalOpen(false);
      loadOverview();
      loadPeriodCockpit();
    } catch {
      // Handled globally
    } finally {
      setSubmitting(false);
    }
  };

  if (!schemaReady) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-900/50 dark:bg-amber-950/30">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600" />
          <div>
            <h3 className="text-base font-bold text-amber-900 dark:text-amber-200">
              รอการติดตั้งโครงสร้างฐานข้อมูล Phase 1 (Cost Center & Work Center)
            </h3>
            <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">{schemaMsg}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-Tabs & Summary Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'work_centers', label: `SAP Work Centers (${workCenters.length})`, icon: Cpu },
              { id: 'cost_centers', label: `Cost Centers (${costCenters.length})`, icon: Building2 },
              { id: 'actual_costing', label: 'Actual Costing (CO)', icon: BarChart3 },
              { id: 'periods', label: `ปิดงวดบัญชี (${periods.length})`, icon: Lock },
              { id: 'bulk_excel', label: 'นำเข้า/ส่งออก Excel (.xlsx)', icon: FileSpreadsheet },
            ].map((t) => {
              const Icon = t.icon;
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'work_centers' && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSyncSapWcs}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${submitting ? 'animate-spin' : ''}`} />
                  ซิงค์จาก SAP ({sapWcCount} WCs)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWcForm({
                      work_center_id: 0,
                      work_center_code: '',
                      work_center_name: '',
                      plant_code: '1820',
                      cost_center_id: '',
                      default_location_id: '',
                      capacity_hrs_day: '16',
                    });
                    setWcModalOpen(true);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> เพิ่ม Work Center
                </button>
              </>
            )}

            {subTab === 'cost_centers' && (
              <button
                type="button"
                onClick={() => {
                  setCcForm({
                    cost_center_id: 0,
                    cost_center_code: '',
                    cost_center_name: '',
                    plant_code: '1820',
                    department: '',
                    std_labor_rate_hr: '0',
                    std_machine_rate_hr: '0',
                    std_oh_rate_hr: '0',
                  });
                  setCcModalOpen(true);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> สร้าง Cost Center
              </button>
            )}

            {subTab === 'periods' && (
              <button
                type="button"
                onClick={() => setPeriodModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> เพิ่มงวดบัญชี
              </button>
            )}
          </div>
        </div>

        {/* Sub-tab 1: Work Centers & Machine Mapping */}
        {subTab === 'work_centers' && (
          <div className="mt-4 space-y-3">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหารหัส Work Center / ชื่อ / Cost Center..."
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2.5">Work Center (SAP)</th>
                    <th className="px-3 py-2.5">ชื่อหน่วยผลิต</th>
                    <th className="px-3 py-2.5">Cost Center</th>
                    <th className="px-3 py-2.5">เครื่องจักรที่ผูก (PE_MACHINES)</th>
                    <th className="px-3 py-2.5 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr><td colSpan={5} className="py-8 text-center text-slate-400">กำลังโหลด...</td></tr>
                  ) : filteredWcs.length === 0 ? (
                    <tr><td colSpan={5} className="py-8 text-center text-slate-400">ไม่พบข้อมูล Work Center</td></tr>
                  ) : (
                    filteredWcs.map((wc) => (
                      <tr key={wc.work_center_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2.5 font-mono font-bold text-blue-700 dark:text-blue-300">{wc.work_center_code}</td>
                        <td className="px-3 py-2.5 font-medium">{wc.work_center_name}</td>
                        <td className="px-3 py-2.5">
                          {wc.cost_center_code ? (
                            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {wc.cost_center_code}
                            </span>
                          ) : (
                            <span className="text-amber-600">ยังไม่ผูก CC</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(wc.machines || []).map((m) => (
                              <span
                                key={m.machine_id}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                              >
                                {m.machine_code}
                                <button
                                  type="button"
                                  onClick={() => handleUnmapMachine(wc.work_center_id, m.machine_id)}
                                  title="ยกเลิกการผูก"
                                  className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setMapModalWc(wc);
                                setSelectedMachineId('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              <Link2 className="h-3 w-3" /> ผูกเครื่อง
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setWcForm({
                                work_center_id: wc.work_center_id,
                                work_center_code: wc.work_center_code || '',
                                work_center_name: wc.work_center_name || '',
                                plant_code: wc.plant_code || '1820',
                                cost_center_id: wc.cost_center_id ? String(wc.cost_center_id) : '',
                                default_location_id: wc.default_location_id ? String(wc.default_location_id) : '',
                                capacity_hrs_day: String(wc.capacity_hrs_day ?? 16),
                              });
                              setWcModalOpen(true);
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-blue-600 hover:bg-blue-50 dark:border-slate-700 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sub-tab 2: Cost Centers */}
        {subTab === 'cost_centers' && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2.5">รหัส Cost Center</th>
                  <th className="px-3 py-2.5">ชื่อศูนย์ต้นทุน</th>
                  <th className="px-3 py-2.5">แผนก</th>
                  <th className="px-3 py-2.5 text-right">Labor/ชม.</th>
                  <th className="px-3 py-2.5 text-right">Machine/ชม.</th>
                  <th className="px-3 py-2.5 text-right">OH/ชม.</th>
                  <th className="px-3 py-2.5 text-center">Work Centers</th>
                  <th className="px-3 py-2.5 text-center">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {costCenters.map((cc) => (
                  <tr key={cc.cost_center_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 font-mono font-bold text-blue-700 dark:text-blue-300">{cc.cost_center_code}</td>
                    <td className="px-3 py-2.5 font-semibold">{cc.cost_center_name}</td>
                    <td className="px-3 py-2.5">{cc.department || '-'}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{Number(cc.std_labor_rate_hr || 0).toFixed(2)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{Number(cc.std_machine_rate_hr || 0).toFixed(2)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{Number(cc.std_oh_rate_hr || 0).toFixed(2)}</td>
                    <td className="px-3 py-2.5 text-center font-mono font-bold">{cc.work_center_count || 0}</td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setCcForm({
                            cost_center_id: cc.cost_center_id,
                            cost_center_code: cc.cost_center_code || '',
                            cost_center_name: cc.cost_center_name || '',
                            plant_code: cc.plant_code || '1820',
                            department: cc.department || '',
                            std_labor_rate_hr: String(cc.std_labor_rate_hr ?? 0),
                            std_machine_rate_hr: String(cc.std_machine_rate_hr ?? 0),
                            std_oh_rate_hr: String(cc.std_oh_rate_hr ?? 0),
                          });
                          setCcModalOpen(true);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-blue-600 hover:bg-blue-50 dark:border-slate-700 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Sub-tab 3: Actual Costing & Variance (CO) */}
        {subTab === 'actual_costing' && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-300">ช่วงวันที่:</span>
                <input
                  type="date"
                  value={actualStart}
                  onChange={(e) => setActualStart(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <span>ถึง</span>
                <input
                  type="date"
                  value={actualEnd}
                  onChange={(e) => setActualEnd(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={loadCostCenterActuals}
                disabled={actualLoading}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${actualLoading ? 'animate-spin' : ''}`} /> โหลดต้นทุนจริง
              </button>
            </div>

            {/* Unassigned Master Data Alert */}
            {(Number(actualData.unassigned?.unassigned_utility_val || 0) > 0 ||
              Number(actualData.unassigned?.unassigned_pe_parts_val || 0) > 0 ||
              Number(actualData.unassigned?.unassigned_fg_std_val || 0) > 0) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  พบรายการที่ยังไม่ผูก Cost Center (Unassigned):
                </div>
                <div className="mt-1 flex flex-wrap gap-4 font-mono">
                  <span>FG ผลิต: ฿{Number(actualData.unassigned?.unassigned_fg_std_val || 0).toLocaleString()}</span>
                  <span>วัตถุดิบ 261: ฿{Number(actualData.unassigned?.unassigned_rm_val || 0).toLocaleString()}</span>
                  <span>ไฟ/แก๊ส MQTT: ฿{Number(actualData.unassigned?.unassigned_utility_val || 0).toLocaleString()}</span>
                  <span>อะไหล่ PE: ฿{Number(actualData.unassigned?.unassigned_pe_parts_val || 0).toLocaleString()}</span>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2.5">Cost Center</th>
                    <th className="px-3 py-2.5">ชื่อศูนย์ต้นทุน</th>
                    <th className="px-3 py-2.5 text-right">ยอด FG (ชิ้น)</th>
                    <th className="px-3 py-2.5 text-right">Std Earned (฿)</th>
                    <th className="px-3 py-2.5 text-right">Actual RM 261 (฿)</th>
                    <th className="px-3 py-2.5 text-right">ไฟ/แก๊ส MQTT (฿)</th>
                    <th className="px-3 py-2.5 text-right">อะไหล่ PE (฿)</th>
                    <th className="px-3 py-2.5 text-right">รวม Tracked Actual (฿)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {actualLoading ? (
                    <tr><td colSpan={8} className="py-8 text-center text-slate-400">กำลังคำนวณต้นทุนตาม Cost Center...</td></tr>
                  ) : (actualData.rows || []).length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-slate-400">ไม่พบข้อมูล Cost Center</td></tr>
                  ) : (
                    (actualData.rows || []).map((r) => (
                      <tr key={r.cost_center_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2.5 font-mono font-bold text-blue-700 dark:text-blue-300">{r.cost_center_code}</td>
                        <td className="px-3 py-2.5 font-medium">{r.cost_center_name}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{Number(r.fg_qty || 0).toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">{Number(r.std_total_val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{Number(r.actual_rm_val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">{Number(r.actual_utility_val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-rose-700 dark:text-rose-400">{Number(r.actual_pe_parts_val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold">{Number(r.actual_direct_tracked_val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sub-tab 4: Accounting Period Lock & Closing Cockpit */}
        {subTab === 'periods' && (
          <div className="mt-4 space-y-3">
            {/* OB52 Pre-check Cockpit */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  Pre-Close Readiness Cockpit (ตรวจความพร้อมก่อนปิดงวดบัญชี OB52)
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={cockpitMonth}
                    onChange={(e) => setCockpitMonth(e.target.value)}
                    className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {THAI_MONTHS.map((label, idx) => (
                      <option key={label} value={idx + 1}>{label}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={cockpitYear}
                    onChange={(e) => setCockpitYear(e.target.value)}
                    className="h-8 w-20 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={loadPeriodCockpit}
                    disabled={cockpitLoading}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${cockpitLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>
              {cockpitData && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className={`rounded-lg border p-2.5 ${cockpitData.open_cogi_month === 0 ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30' : 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'}`}>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">COGI ค้างเดือนนี้</div>
                    <div className="text-base font-black">{Number(cockpitData.open_cogi_month || 0).toLocaleString()}</div>
                  </div>
                  <div className={`rounded-lg border p-2.5 ${cockpitData.negative_stock_count === 0 ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30' : 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'}`}>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">สต็อกติดลบทั้งคลัง</div>
                    <div className="text-base font-black">{Number(cockpitData.negative_stock_count || 0).toLocaleString()}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Production Jobs ค้าง</div>
                    <div className="text-base font-black">{Number(cockpitData.open_jobs_count || 0).toLocaleString()}</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">วันที่ผลิตยังไม่ล็อก P&amp;L</div>
                    <div className="text-base font-black">{Number(cockpitData.unlocked_pl_days || 0).toLocaleString()} วัน</div>
                  </div>
                </div>
              )}
            </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2.5">งวดบัญชี (เดือน/ปี)</th>
                  <th className="px-3 py-2.5">ช่วงวันที่</th>
                  <th className="px-3 py-2.5">สถานะ</th>
                  <th className="px-3 py-2.5">ผู้ปิดงวด</th>
                  <th className="px-3 py-2.5 text-center">เปลี่ยนสถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {periods.map((p) => (
                  <tr key={p.period_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 font-bold">
                      {THAI_MONTHS[(Number(p.fiscal_month) || 1) - 1]} {p.fiscal_year}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-500">
                      {String(p.period_start_date || '').slice(0, 10)} → {String(p.period_end_date || '').slice(0, 10)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${PERIOD_BADGE[p.status] || ''}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">
                      {p.closed_by_name ? `${p.closed_by_name} (${String(p.closed_at || '').slice(0, 16)})` : '-'}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1">
                        {p.status !== 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => handleChangePeriodStatus(p, 'OPEN')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Unlock className="h-3 w-3" /> เปิดงวด
                          </button>
                        )}
                        {p.status !== 'SOFT_CLOSE' && (
                          <button
                            type="button"
                            onClick={() => handleChangePeriodStatus(p, 'SOFT_CLOSE')}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-50 cursor-pointer"
                          >
                            Soft Close
                          </button>
                        )}
                        {p.status !== 'HARD_CLOSE' && (
                          <button
                            type="button"
                            onClick={() => handleChangePeriodStatus(p, 'HARD_CLOSE')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <Lock className="h-3 w-3" /> Hard Close
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        )}

        {subTab === 'bulk_excel' && (
          <div className="mt-4">
            <BulkMasterDataImportPanel onCommitted={loadOverview} />
          </div>
        )}
      </div>

      {/* Cost Center Modal */}
      {ccModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold">{ccForm.cost_center_id ? 'แก้ไข Cost Center' : 'สร้าง Cost Center ใหม่'}</h3>
              <button type="button" onClick={() => setCcModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSaveCostCenter} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">รหัส Cost Center *</label>
                  <input required value={ccForm.cost_center_code} onChange={(e) => setCcForm((p) => ({ ...p, cost_center_code: e.target.value }))} placeholder="CC-1820-PRESS" className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">แผนก</label>
                  <input value={ccForm.department} onChange={(e) => setCcForm((p) => ({ ...p, department: e.target.value }))} placeholder="PRESS" className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">ชื่อศูนย์ต้นทุน *</label>
                <input required value={ccForm.cost_center_name} onChange={(e) => setCcForm((p) => ({ ...p, cost_center_name: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Labor (฿/ชม.)</label>
                  <input type="number" step="0.01" min="0" value={ccForm.std_labor_rate_hr} onChange={(e) => setCcForm((p) => ({ ...p, std_labor_rate_hr: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Machine (฿/ชม.)</label>
                  <input type="number" step="0.01" min="0" value={ccForm.std_machine_rate_hr} onChange={(e) => setCcForm((p) => ({ ...p, std_machine_rate_hr: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">OH (฿/ชม.)</label>
                  <input type="number" step="0.01" min="0" value={ccForm.std_oh_rate_hr} onChange={(e) => setCcForm((p) => ({ ...p, std_oh_rate_hr: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCcModalOpen(false)} className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-bold">ยกเลิก</button>
                <button type="submit" disabled={submitting} className="min-h-[40px] rounded-xl bg-blue-600 px-5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">บันทึก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Work Center Modal */}
      {wcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold">{wcForm.work_center_id ? 'แก้ไข Work Center' : 'เพิ่ม Work Center'}</h3>
              <button type="button" onClick={() => setWcModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSaveWorkCenter} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">รหัส SAP Work Center *</label>
                  <input required value={wcForm.work_center_code} onChange={(e) => setWcForm((p) => ({ ...p, work_center_code: e.target.value }))} placeholder="SCESBA01" className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">กำลังผลิต (ชม./วัน)</label>
                  <input type="number" step="0.5" min="1" max="24" value={wcForm.capacity_hrs_day} onChange={(e) => setWcForm((p) => ({ ...p, capacity_hrs_day: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">ชื่อหน่วยผลิต *</label>
                <input required value={wcForm.work_center_name} onChange={(e) => setWcForm((p) => ({ ...p, work_center_name: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">ผูกกับ Cost Center</label>
                <select value={wcForm.cost_center_id} onChange={(e) => setWcForm((p) => ({ ...p, cost_center_id: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <option value="">-- ไม่ระบุ --</option>
                  {costCenters.map((c) => (
                    <option key={c.cost_center_id} value={c.cost_center_id}>{c.cost_center_code} — {c.cost_center_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Default Location</label>
                <select value={wcForm.default_location_id} onChange={(e) => setWcForm((p) => ({ ...p, default_location_id: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <option value="">-- ไม่ระบุ --</option>
                  {locations.map((l) => (
                    <option key={l.location_id} value={l.location_id}>{l.location_name} ({l.production_line || l.location_type})</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setWcModalOpen(false)} className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-bold">ยกเลิก</button>
                <button type="submit" disabled={submitting} className="min-h-[40px] rounded-xl bg-blue-600 px-5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">บันทึก</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Map Machine Modal */}
      {mapModalWc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold">ผูกเครื่องจักรเข้า {mapModalWc.work_center_code}</h3>
              <button type="button" onClick={() => setMapModalWc(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleMapMachine} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">เลือกเครื่องจักร (PE_MACHINES) *</label>
                <select required value={selectedMachineId} onChange={(e) => setSelectedMachineId(e.target.value)} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <option value="">-- เลือกเครื่องจักร --</option>
                  {machines.map((m) => (
                    <option key={m.machine_id} value={m.machine_id}>
                      [{m.line || '-'}] {m.machine_code} — {m.machine_name}{Number(m.is_loto) === 1 ? ' (LOTO)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setMapModalWc(null)} className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-bold">ยกเลิก</button>
                <button type="submit" disabled={submitting || !selectedMachineId} className="min-h-[40px] rounded-xl bg-blue-600 px-5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">ยืนยันผูกเครื่อง</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Save Accounting Period Modal */}
      {periodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold">เพิ่ม / อัปเดตงวดบัญชี</h3>
              <button type="button" onClick={() => setPeriodModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSavePeriod} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">ปี (ค.ศ.)</label>
                  <input type="number" min="2020" max="2099" required value={periodForm.fiscal_year} onChange={(e) => setPeriodForm((p) => ({ ...p, fiscal_year: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">เดือน</label>
                  <select value={periodForm.fiscal_month} onChange={(e) => setPeriodForm((p) => ({ ...p, fiscal_month: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800">
                    {THAI_MONTHS.map((label, idx) => (
                      <option key={label} value={idx + 1}>{idx + 1} - {label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">สถานะงวดบัญชี</label>
                <select value={periodForm.status} onChange={(e) => setPeriodForm((p) => ({ ...p, status: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <option value="OPEN">OPEN (เปิดให้บันทึกปกติ)</option>
                  <option value="SOFT_CLOSE">SOFT_CLOSE (แจ้งเตือน)</option>
                  <option value="HARD_CLOSE">HARD_CLOSE (ปิดงวดถาวร ห้ามบันทึก/กลับรายการ)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">หมายเหตุ</label>
                <input value={periodForm.notes} onChange={(e) => setPeriodForm((p) => ({ ...p, notes: e.target.value }))} className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPeriodModalOpen(false)} className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-bold">ยกเลิก</button>
                <button type="submit" disabled={submitting} className="min-h-[40px] rounded-xl bg-blue-600 px-5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">บันทึกงวดบัญชี</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* E-Signature Modal for HARD_CLOSE Lock / Unlock */}
      {eSignTarget && (() => {
        const targetStatus = eSignTarget.nextStatus || 'HARD_CLOSE';
        const isHardCloseAction = targetStatus === 'HARD_CLOSE';
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h3 className="text-base font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
                  <KeyRound className="h-4 w-4" />
                  {isHardCloseAction
                    ? 'ลงนาม E-Signature เพื่อปิดงวดถาวร (HARD_CLOSE)'
                    : `ลงนาม E-Signature เพื่อปลดล็อกงวดบัญชีเป็น ${targetStatus}`}
                </h3>
                <button type="button" onClick={() => setESignTarget(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><X className="h-4 w-4" /></button>
              </div>
              <form onSubmit={handleConfirmHardClose} className="space-y-3 text-xs">
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-3 text-rose-800 dark:text-rose-200">
                  {isHardCloseAction ? (
                    <>
                      การตั้งค่า <strong>HARD_CLOSE</strong> จะบล็อกการบันทึกผลิต, Reversal, Reprocess COGI และปรับยอดทั้งหมดในงวดดังกล่าวทันที
                    </>
                  ) : (
                    <>
                      งวดบัญชีนี้อยู่ในสถานะ <strong>HARD_CLOSE</strong> การปลดล็อกเป็น <strong>{targetStatus}</strong> ต้องยืนยันตัวตนผู้มีอำนาจและบันทึกลง Audit Trail
                    </>
                  )}
                </div>
                <div>
                  <label className="mb-1 block font-semibold">
                    {isHardCloseAction ? 'หมายเหตุการปิดงวด' : 'เหตุผลการปลดล็อกงวดบัญชี'}
                  </label>
                  <input
                    value={eSignNotes}
                    onChange={(e) => setESignNotes(e.target.value)}
                    placeholder={isHardCloseAction ? 'เช่น ปิดงวดประจำเดือนเรียบร้อย...' : 'เช่น ปลดล็อกเพื่อปรับปรุงรายการบัญชี...'}
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">รหัสผ่านผู้ใช้งานปัจจุบัน (E-Signature) *</label>
                  <input
                    type="password"
                    required
                    value={eSignPassword}
                    onChange={(e) => setESignPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านเพื่อยืนยันตัวตน..."
                    className="min-h-[40px] w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setESignTarget(null)} className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 text-xs font-bold cursor-pointer">ยกเลิก</button>
                  <button type="submit" disabled={submitting} className="min-h-[40px] rounded-xl bg-rose-600 px-5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer">
                    {submitting
                      ? 'กำลังยืนยัน...'
                      : isHardCloseAction
                        ? 'ลงนามปิดงวด HARD_CLOSE'
                        : `ลงนามปลดล็อกเป็น ${targetStatus}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
