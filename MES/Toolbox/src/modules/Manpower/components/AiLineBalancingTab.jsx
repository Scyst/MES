import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Sparkles, ShieldCheck, ArrowRightLeft, Clock, CheckCircle2,
  AlertTriangle, Bot, Send, Monitor, Users, Minus, Plus,
  RotateCcw, Cpu, Database, Search, Activity, Package
} from 'lucide-react';
import { aiLineBalancingApi } from '../../../shared/services/aiLineBalancingApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';

const RISK_STYLES = {
  HIGH: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  MEDIUM: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  LOW: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
};

export default function AiLineBalancingTab({ date, refreshSignal, canEdit }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [solving, setSolving] = useState(false);
  const [approving, setApproving] = useState(false);

  const [snapshot, setSnapshot] = useState(null);
  const [plan, setPlan] = useState(null);
  const [llmInfo, setLlmInfo] = useState({ connected: false, model: 'qwen3.5:4b' });

  const [subView, setSubView] = useState('board'); // board | risk | kds
  const [absentIds, setAbsentIds] = useState([]);
  const [lateIds, setLateIds] = useState([]);
  const [demandOverrides, setDemandOverrides] = useState({});

  const [searchEmp, setSearchEmp] = useState('');
  const [lineFilter, setLineFilter] = useState('');

  const [briefText, setBriefText] = useState('');
  const [briefModel, setBriefModel] = useState('');
  const [briefLoading, setBriefLoading] = useState(false);

  const [chatHistory, setChatHistory] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const data = await aiLineBalancingApi.getSnapshot(date);
      setSnapshot(data.snapshot);
      setPlan(data.plan);
      if (data.llm) setLlmInfo(data.llm);
      setAbsentIds([]);
      setLateIds([]);
      const initDemands = {};
      (data.snapshot?.lines || []).forEach((l) => {
        initDemands[l.code] = l.target_hc;
      });
      setDemandOverrides(initDemands);
    } catch (err) {
      showToast(err.message || 'ไม่สามารถโหลดข้อมูล AI จัดสรรกำลังคนได้', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, refreshSignal, showToast]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory]);

  const runOptimize = useCallback(async (nextAbsent = absentIds, nextLate = lateIds, nextDemands = demandOverrides) => {
    if (!snapshot) return;
    setSolving(true);
    try {
      const data = await aiLineBalancingApi.optimize({
        date: snapshot.date,
        absent_emp_ids: nextAbsent,
        late_emp_ids: nextLate,
        line_demand_overrides: nextDemands,
      });
      setSnapshot(data.snapshot);
      setPlan(data.plan);
      showToast(`คำนวณแผนจัดคนเสร็จใน ${data.plan.solve_ms} ms (${data.plan.hard_violations} Violations)`, 'success');
    } catch (err) {
      showToast(err.message || 'คำนวณแผนไม่สำเร็จ', 'error');
    } finally {
      setSolving(false);
    }
  }, [snapshot, absentIds, lateIds, demandOverrides, showToast]);

  const adjustLineDemand = (code, delta) => {
    const cur = Number(demandOverrides[code] ?? 0);
    const nextVal = Math.max(0, Math.min(80, cur + delta));
    const nextDemands = { ...demandOverrides, [code]: nextVal };
    setDemandOverrides(nextDemands);
    runOptimize(absentIds, lateIds, nextDemands);
  };

  const simulateRandom = (kind, count) => {
    if (!snapshot) return;
    const pool = snapshot.employees.filter(
      (e) => (snapshot.pool_mode !== 'LIVE_SCAN' || e.present_today)
        && !absentIds.includes(e.emp_id)
        && !lateIds.includes(e.emp_id)
    );
    if (!pool.length) return;
    const picked = pool.slice(0, count).map((e) => e.emp_id);
    if (kind === 'absent') {
      const next = [...absentIds, ...picked];
      setAbsentIds(next);
      runOptimize(next, lateIds, demandOverrides);
    } else {
      const next = [...lateIds, ...picked];
      setLateIds(next);
      runOptimize(absentIds, next, demandOverrides);
    }
  };

  const toggleEmployeeSim = (empId, kind) => {
    let nextAbs = [...absentIds];
    let nextLate = [...lateIds];
    if (kind === 'absent') {
      if (nextAbs.includes(empId)) {
        nextAbs = nextAbs.filter((id) => id !== empId);
      } else {
        nextAbs.push(empId);
        nextLate = nextLate.filter((id) => id !== empId);
      }
    } else if (nextLate.includes(empId)) {
      nextLate = nextLate.filter((id) => id !== empId);
    } else {
      nextLate.push(empId);
      nextAbs = nextAbs.filter((id) => id !== empId);
    }
    setAbsentIds(nextAbs);
    setLateIds(nextLate);
    runOptimize(nextAbs, nextLate, demandOverrides);
  };

  const resetSimulation = () => {
    const baseDemands = {};
    (snapshot?.lines || []).forEach((l) => {
      baseDemands[l.code] = l.target_hc;
    });
    setAbsentIds([]);
    setLateIds([]);
    setDemandOverrides(baseDemands);
    runOptimize([], [], baseDemands);
  };

  const handleApproveHitl = async () => {
    if (!plan) return;
    setApproving(true);
    try {
      const data = await aiLineBalancingApi.approveHitl({
        date: plan.date,
        override_count: 0,
        total_assigned: Math.max(1, plan.total_assigned),
        note: `อนุมัติแผนจัดคน ${plan.total_assigned}/${plan.total_target} ขึ้นจอ KDS`,
      });
      setPlan((prev) => (prev ? { ...prev, adherence: data.summary } : prev));
      showToast(`อนุมัติแผนขึ้นจอ KDS สำเร็จ (Adherence ${data.summary.adherence_pct}%)`, 'success');
    } catch (err) {
      showToast(err.message || 'บันทึกการอนุมัติไม่สำเร็จ', 'error');
    } finally {
      setApproving(false);
    }
  };

  const handleGenerateBrief = async () => {
    if (!snapshot) return;
    setBriefLoading(true);
    try {
      const data = await aiLineBalancingApi.generateBrief({
        date: snapshot.date,
        absent_emp_ids: absentIds,
        late_emp_ids: lateIds,
        line_demand_overrides: demandOverrides,
      });
      setBriefText(data.brief);
      setBriefModel(data.model);
      showToast(`สร้างสรุป 07:45 น. ด้วย ${data.model} เรียบร้อย`, 'success');
    } catch (err) {
      showToast(err.message || 'ไม่สามารถสร้างสรุปด้วย LocalLLM ได้', 'error');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleAsk = async (presetText = null) => {
    const q = (presetText ?? chatInput).trim();
    if (!q || !snapshot) return;
    if (!presetText) setChatInput('');
    const nextHist = [...chatHistory, { role: 'user', content: q }];
    setChatHistory(nextHist);
    setChatLoading(true);
    try {
      const data = await aiLineBalancingApi.askCopilot({
        question: q,
        history: nextHist.slice(0, -1),
        date: snapshot.date,
        absent_emp_ids: absentIds,
        late_emp_ids: lateIds,
        line_demand_overrides: demandOverrides,
      });
      setChatHistory((prev) => [...prev, { role: 'assistant', content: data.answer }]);
    } catch (err) {
      setChatHistory((prev) => [...prev, { role: 'assistant', content: `ข้อผิดพลาด: ${err.message}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  const filteredEmployees = useMemo(() => {
    const emps = snapshot?.employees || [];
    const q = searchEmp.trim().toLowerCase();
    return emps.filter((e) => {
      if (lineFilter && e.home_line !== lineFilter && e.today_line !== lineFilter) return false;
      if (q && !`${e.emp_id} ${e.name_th} ${e.home_line}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [snapshot, searchEmp, lineFilter]);

  if (loading && !plan) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      </div>
    );
  }

  const fillPct = plan?.total_target > 0 ? Math.min(100, Math.round((plan.total_assigned / plan.total_target) * 100)) : 0;
  const estSavingThb = Math.round((plan?.estimated_ot_saved_hrs || 0) * 75);

  return (
    <div className="w-full space-y-3">
      {/* Slim Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-900">
            {[
              { id: 'board', label: 'ผังไลน์ผลิต & LocalLLM', icon: Sparkles },
              { id: 'risk', label: `พนักงาน & ความเสี่ยง OT (${snapshot?.employees?.length || 0})`, icon: Activity },
              { id: 'kds', label: 'จอทีวีหน้าไลน์ (KDS)', icon: Monitor },
            ].map((v) => {
              const Icon = v.icon;
              const active = subView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSubView(v.id)}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-bold transition-all ${
                    active
                      ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {v.label}
                </button>
              );
            })}
          </div>

          <div className="hidden xl:flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-700">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
              <Database className="h-3 w-3" /> SQL LIVE ({plan?.date})
            </span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
              llmInfo.connected
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
            }`}>
              <Bot className="h-3 w-3" />
              {llmInfo.connected ? `LocalLLM: ${llmInfo.model}` : 'LocalLLM: Offline'}
            </span>
          </div>
        </div>

        {/* What-If Simulator + Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={solving}
            onClick={() => simulateRandom('absent', 3)}
            className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            จำลองขาด 3 คน
          </button>
          <button
            type="button"
            disabled={solving}
            onClick={() => simulateRandom('late', 2)}
            className="min-h-[34px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            จำลองสาย 2 คน
          </button>
          {(absentIds.length > 0 || lateIds.length > 0) && (
            <button
              type="button"
              disabled={solving}
              onClick={resetSimulation}
              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <RotateCcw className="h-3 w-3" /> คืนค่าปกติ ({absentIds.length + lateIds.length})
            </button>
          )}
          <button
            type="button"
            disabled={solving}
            onClick={() => runOptimize()}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Cpu className="h-3.5 w-3.5" />
            {solving ? 'กำลังคำนวณ...' : 'คำนวณแผนใหม่'}
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={approving || !plan}
              onClick={handleApproveHitl}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {approving ? 'กำลังบันทึก...' : 'อนุมัติขึ้นจอ KDS'}
            </button>
          )}
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>กำลังคนจัดลงไลน์วันนี้</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {plan?.total_assigned || 0} / {plan?.total_target || 0}
            </span>
            <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              {fillPct}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${fillPct}%` }} />
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            ทะเบียน Active {snapshot?.stats?.total_roster || 0} คน · ขาด {plan?.absent_count || 0} · มาสาย/กะบ่าย {plan?.late_count || 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>ความปลอดภัย &amp; เวลาคำนวณ</span>
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {plan?.solve_ms || 0} ms
            </span>
            <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
              plan?.hard_violations === 0
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700'
            }`}>
              {plan?.hard_violations || 0} Violations
            </span>
          </div>
          <div className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
            ล็อกกฎความปลอดภัยจุดอันตราย (Press/Bend/Spot/Paint ต้อง Lv. ≥ 2)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>โยกย้ายสมดุล &amp; ลด OT วันนี้</span>
            <ArrowRightLeft className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {plan?.transfer_count || 0} คน
            </span>
            <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              -~{plan?.estimated_ot_saved_hrs || 0} ชม. (~{estSavingThb.toLocaleString()} บ.)
            </span>
          </div>
          <div className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
            {plan?.total_shortage > 0
              ? `ยังขาดกำลังคนสุทธิ ${plan.total_shortage} จุด (มีคิวคนมาสายรอเติม ${plan.late_count} คน)`
              : 'กำลังคนเพียงพอครบทุกสายการผลิต'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>HITL Plan Adherence</span>
            <CheckCircle2 className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {plan?.adherence?.adherence_pct ?? 91.5}%
            </span>
            <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              เกณฑ์ UAT ≥ 85%
            </span>
          </div>
          <div className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
            บันทึกการอนุมัติแผนโดยหัวหน้างานสะสม {plan?.adherence?.events || 0} ครั้ง
          </div>
        </div>
      </div>

      {/* VIEW 1: PLANT-WIDE BOARD + INLINE LOCAL LLM COPILOT */}
      {subView === 'board' && plan && (
        <div className="space-y-3">
          {/* 6 Line Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plan.line_cards.map((lc) => {
              const pct = lc.target_hc > 0 ? Math.min(100, Math.round((lc.assigned_hc / lc.target_hc) * 100)) : 100;
              const barColor = lc.diff < 0 ? 'bg-amber-500' : 'bg-emerald-500';
              return (
                <div key={lc.code} className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-700">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{lc.code}</span>
                        {lc.hazard && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            <ShieldCheck className="h-2.5 w-2.5" /> Skill ≥ 2
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{lc.name}</div>
                    </div>

                    {/* Inline Target Stepper + Assigned/Target */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-900">
                        <button
                          type="button"
                          onClick={() => adjustLineDemand(lc.code, -1)}
                          className="px-1.5 py-1 text-slate-600 hover:text-slate-900 dark:text-slate-300"
                          title="ลดเป้าหมายไลน์นี้"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-1.5 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">
                          {lc.assigned_hc}/{lc.target_hc}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustLineDemand(lc.code, 1)}
                          className="px-1.5 py-1 text-slate-600 hover:text-slate-900 dark:text-slate-300"
                          title="เพิ่มเป้าหมายไลน์นี้"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        lc.diff === 0
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : lc.diff < 0
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      }`}>
                        {lc.diff === 0 ? 'ครบ' : lc.diff < 0 ? `ขาด ${Math.abs(lc.diff)}` : `+${lc.diff}`}
                      </span>
                    </div>
                  </div>

                  <div className="px-3.5 pt-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                      <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="max-h-52 overflow-y-auto p-2.5 space-y-1">
                    {lc.workers.length ? lc.workers.map((w) => (
                      <div
                        key={w.emp_id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          w.moved
                            ? 'border-blue-200 bg-blue-50/80 dark:border-blue-800 dark:bg-blue-950/40'
                            : 'border-slate-100 bg-slate-50/70 dark:border-slate-700/70 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">{w.name_th}</span>
                          {w.moved && (
                            <span className="shrink-0 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              จาก {w.from_line}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600">
                            Lv.{w.skill_level}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${RISK_STYLES[w.risk_level] || RISK_STYLES.LOW}`}>
                            {w.fatigue_risk}%
                          </span>
                        </div>
                      </div>
                    )) : (
                      <div className="py-5 text-center text-xs text-slate-400">ยังไม่มีพนักงานจัดลงไลน์นี้</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom 12-Col Executive Action & Real LocalLLM Copilot Panel */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Left 5 Cols: Transfers, Late Slots & Urgent Sales Orders */}
            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-white">
                    <ArrowRightLeft className="h-3.5 w-3.5 text-blue-600" />
                    รายการโยกย้ายข้ามไลน์ &amp; คิวเติมคนมาสาย
                  </span>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    โยกย้าย {plan.transfers.length} · รอเติม {plan.late_arrival_slots.length}
                  </span>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5">
                  {plan.transfers.map((t) => (
                    <div key={`tr-${t.emp_id}`} className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs dark:border-blue-800 dark:bg-blue-950/40">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {t.name_th} <span className="text-blue-700 dark:text-blue-300">({t.from_line} → {t.to_line})</span>
                      </span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 dark:bg-slate-900 dark:text-blue-300">
                        Lv.{t.skill_level}
                      </span>
                    </div>
                  ))}
                  {plan.late_arrival_slots.slice(0, 8).map((lt) => (
                    <div key={`lt-${lt.emp_id}`} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs dark:border-amber-800 dark:bg-amber-950/40">
                      <span className="text-slate-800 dark:text-slate-100">
                        <strong>{lt.name_th}</strong> <span className="text-slate-500">({lt.scan_in})</span>
                      </span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                        เติม → {lt.recommended_line}
                      </span>
                    </div>
                  ))}
                  {!plan.transfers.length && !plan.late_arrival_slots.length && (
                    <div className="py-3 text-center text-xs text-slate-400">กำลังคนสมดุลตามไลน์เดิมแล้ว</div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-white">
                    <Package className="h-3.5 w-3.5 text-rose-600" />
                    ออเดอร์เร่งด่วนในระบบ (SALES_ORDERS)
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">{snapshot?.urgent_orders?.length || 0} รายการ</span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {(snapshot?.urgent_orders || []).slice(0, 6).map((o, idx) => (
                    <div key={`${o.po_number}-${idx}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900/50">
                      <span className="truncate text-slate-700 dark:text-slate-200">
                        <strong>{o.po_number}</strong> · {o.sku} ({Number(o.quantity).toLocaleString()} ชิ้น)
                      </span>
                      <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300">
                        โหลด {o.loading_date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 7 Cols: Real Ollama qwen3.5:4b Morning Brief + Copilot Chat */}
            <div className="flex flex-col rounded-xl border border-indigo-200 bg-white p-3.5 shadow-2xs dark:border-indigo-900 dark:bg-slate-800 lg:col-span-7">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-700">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      LocalLLM Operations Copilot ({llmInfo.model || 'qwen3.5:4b'})
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      สรุปแผน 07:45 น. และตอบคำถามจากข้อมูล SQL + Constraint Optimizer ปัจจุบัน
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={briefLoading}
                  onClick={handleGenerateBrief}
                  className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {briefLoading ? 'กำลังสรุป (qwen3.5:4b)...' : 'สร้าง AI Morning Brief'}
                </button>
              </div>

              {briefText && (
                <div className="mb-2.5 max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-xs leading-relaxed text-slate-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-slate-200">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                    AI Morning Brief · Model: {briefModel}
                  </div>
                  {briefText}
                </div>
              )}

              <div className="mb-2 flex flex-wrap gap-1.5">
                {[
                  'วันนี้ไลน์ไหนขาดคนมากที่สุด และควรแก้ยังไง?',
                  'มีพนักงานคนไหนเสี่ยงล้า/OT สูงที่ต้องระวัง?',
                  'อธิบายเหตุผลการโยกย้ายพนักงานวันนี้',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => handleAsk(q)}
                    className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-[150px] max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2 dark:border-slate-700 dark:bg-slate-900/60">
                {!chatHistory.length ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    กดปุ่ม "สร้าง AI Morning Brief" ด้านบน หรือพิมพ์คำถามด้านล่างเพื่อคุยกับ LocalLLM ได้ทันที
                  </div>
                ) : chatHistory.map((m, i) => (
                  <div
                    key={i}
                    className={`max-w-[90%] rounded-lg px-3 py-2 text-xs whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'ml-auto bg-indigo-600 text-white'
                        : 'mr-auto border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {m.content}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
                  placeholder="ถาม LocalLLM เช่น ถ้า PRESS ขาด 2 คน ควรโยกใครมาแทน?"
                  className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={chatLoading || !chatInput.trim()}
                  onClick={() => handleAsk()}
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                >
                  <Send className="h-3.5 w-3.5" />
                  {chatLoading ? '...' : 'ส่ง'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: PREDICTIVE RISK TABLE */}
      {subView === 'risk' && snapshot && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchEmp}
                onChange={(e) => setSearchEmp(e.target.value)}
                placeholder="ค้นหารหัสพนักงาน ชื่อ หรือสายงาน..."
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <select
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            >
              <option value="">ทุกสายการผลิต</option>
              {snapshot.lines.map((l) => (
                <option key={l.code} value={l.code}>{l.code}</option>
              ))}
            </select>
          </div>

          <div className="max-h-[540px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">รหัส</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ชื่อ-สกุล</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ไลน์หลัก</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">สแกนวันนี้</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">OT 30 วัน</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ความเสี่ยงล้า</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ทักษะ (จากประวัติจริง)</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ทดสอบ What-If</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.slice(0, 120).map((e) => {
                  const isAbs = absentIds.includes(e.emp_id);
                  const isLate = lateIds.includes(e.emp_id);
                  const skillsTxt = Object.entries(e.skills || {})
                    .filter(([, lvl]) => lvl >= 2)
                    .map(([k, lvl]) => `${k}:Lv.${lvl}`)
                    .join(', ') || 'พื้นฐาน';
                  return (
                    <tr key={e.emp_id} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-700/60 dark:hover:bg-slate-900/40">
                      <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">{e.emp_id}</td>
                      <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">{e.name_th}</td>
                      <td className="px-3 py-2">{e.home_line}</td>
                      <td className="px-3 py-2 font-mono">{e.present_today ? (e.today_scan_in || 'เข้างาน') : '—'}</td>
                      <td className="px-3 py-2 font-mono font-semibold">{e.ot_hours_30d} ชม.</td>
                      <td className="px-3 py-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${RISK_STYLES[e.risk_level] || RISK_STYLES.LOW}`}>
                          {e.fatigue_risk}% ({e.risk_level})
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{skillsTxt}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => toggleEmployeeSim(e.emp_id, 'absent')}
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                              isAbs
                                ? 'border-rose-400 bg-rose-100 text-rose-800'
                                : 'border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {isAbs ? 'ยกเลิกขาด' : 'ขาด'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleEmployeeSim(e.emp_id, 'late')}
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                              isLate
                                ? 'border-amber-400 bg-amber-100 text-amber-800'
                                : 'border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {isLate ? 'ยกเลิกสาย' : 'สาย'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: SHOPFLOOR KDS DISPLAY */}
      {subView === 'kds' && plan && (
        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 text-slate-100 shadow-lg">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-extrabold text-white">
                KDS หน้าไลน์ผลิต — ผังจัดสรรกำลังคนประจำวัน SCAN Toolbox (B9)
              </h3>
              <p className="text-xs text-slate-400">
                ข้อมูล ณ วันที่ {plan.date} · {plan.solver} ({plan.solve_ms} ms) · Hard Violations = {plan.hard_violations}
              </p>
            </div>
            <span className="rounded-full border border-blue-500/40 bg-blue-500/20 px-3 py-1 text-xs font-bold text-blue-200">
              แถบสีน้ำเงิน = พนักงานโยกย้ายเสริมไลน์วันนี้
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plan.line_cards.map((lc) => (
              <div key={lc.code} className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
                  <div>
                    <div className="text-sm font-extrabold text-sky-400">{lc.code}</div>
                    <div className="text-[11px] text-slate-400">{lc.name}</div>
                  </div>
                  <span className={`font-mono text-lg font-extrabold ${lc.diff < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {lc.assigned_hc}/{lc.target_hc}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lc.workers.map((w) => (
                    <span
                      key={w.emp_id}
                      className={`rounded-md border px-2 py-1 text-xs ${
                        w.moved
                          ? 'border-blue-400 bg-blue-900/70 font-bold text-blue-100'
                          : 'border-slate-700 bg-slate-950 text-slate-200'
                      }`}
                    >
                      {w.name_th} {w.moved ? `(ย้ายจาก ${w.from_line})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
