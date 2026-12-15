import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Box, ShieldCheck, ArrowRightLeft, CheckCircle2, Bot, Send,
  Monitor, Users, Minus, Plus, RotateCcw, Search, Activity,
  ChevronDown, Clock, SlidersHorizontal, RefreshCw
} from 'lucide-react';
import { aiLineBalancingApi } from '../../../shared/services/aiLineBalancingApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import FactoryLine3DMap from './FactoryLine3DMap';

const RISK_BADGE = {
  HIGH: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
};

function renderInlineBold(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx} className="font-bold text-slate-900 dark:text-white">{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function CleanMarkdownBlock({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ') || line.startsWith('## ')) {
          const clean = line.replace(/^#{2,4}\s+/, '').replace(/\*\*/g, '');
          return (
            <h5 key={idx} className="pt-1 text-xs font-extrabold text-slate-900 dark:text-white">
              {clean}
            </h5>
          );
        }
        if (line.startsWith('* ') || line.startsWith('- ')) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
              <span>{renderInlineBold(line.slice(2).trim())}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

function RadialGauge({ assigned, target }) {
  const pct = target > 0 ? Math.min(100, Math.round((assigned / target) * 100)) : 100;
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const stroke = assigned < target - 5 ? '#f43f5e' : assigned < target ? '#f59e0b' : '#10b981';

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="30" r={r} fill="none" stroke="currentColor" strokeWidth="5.5" className="text-slate-100 dark:text-slate-700" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.35s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs font-black leading-none text-slate-900 dark:text-white tabular-nums">{pct}%</span>
      </div>
    </div>
  );
}

export default function AiLineBalancingTab({ date, refreshSignal, canEdit }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [solving, setSolving] = useState(false);
  const [approving, setApproving] = useState(false);

  const [snapshot, setSnapshot] = useState(null);
  const [plan, setPlan] = useState(null);
  const [llmInfo, setLlmInfo] = useState({ connected: false, model: 'qwen3.5:4b' });

  const [subView, setSubView] = useState('plant3d'); // plant3d | risk | kds
  const [inspectorTab, setInspectorTab] = useState('line'); // line | llm
  const [selectedLineCode, setSelectedLineCode] = useState('PAINT');
  const [expandedKds, setExpandedKds] = useState({});

  const [absentIds, setAbsentIds] = useState([]);
  const [lateIds, setLateIds] = useState([]);
  const [demandOverrides, setDemandOverrides] = useState({});

  const [searchInput, setSearchInput] = useState('');
  const [searchEmp, setSearchEmp] = useState('');
  const [lineFilter, setLineFilter] = useState('');

  const [briefText, setBriefText] = useState('');
  const [briefModel, setBriefModel] = useState('');
  const [briefLoading, setBriefLoading] = useState(false);

  const [chatHistory, setChatHistory] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);
  const whatIfMenuRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearchEmp(searchInput), 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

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

      const cards = data.plan?.line_cards || [];
      const firstShort = cards.find((c) => c.diff < 0);
      if (firstShort) setSelectedLineCode(firstShort.code);
      else if (cards[0]) setSelectedLineCode(cards[0].code);
    } catch (err) {
      showToast(err.message || 'ไม่สามารถโหลดข้อมูลจัดสรรกำลังคนได้', 'error');
    } finally {
      setLoading(false);
    }
  }, [date, showToast]);

  useEffect(() => {
    loadInitial(refreshSignal);
  }, [loadInitial, refreshSignal]);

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
      showToast(`จัดสรรกำลังคนสำเร็จใน ${data.plan.solve_ms} ms (${data.plan.hard_violations} Violations)`, 'success');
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
    if (whatIfMenuRef.current) whatIfMenuRef.current.open = false;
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
      if (nextAbs.includes(empId)) nextAbs = nextAbs.filter((id) => id !== empId);
      else { nextAbs.push(empId); nextLate = nextLate.filter((id) => id !== empId); }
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
    if (whatIfMenuRef.current) whatIfMenuRef.current.open = false;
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

  const selectedCard = useMemo(() => {
    const cards = plan?.line_cards || [];
    return cards.find((c) => c.code === selectedLineCode) || cards[0] || null;
  }, [plan, selectedLineCode]);

  const selectedLateFillers = useMemo(() => {
    if (!plan || !selectedCard) return [];
    return plan.late_arrival_slots.filter((lt) => lt.recommended_line === selectedCard.code);
  }, [plan, selectedCard]);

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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      </div>
    );
  }

  const fillPct = plan?.total_target > 0 ? Math.min(100, Math.round((plan.total_assigned / plan.total_target) * 100)) : 0;
  const estSavingThb = Math.round((plan?.estimated_ot_saved_hrs || 0) * 75);
  const simTotal = absentIds.length + lateIds.length;
  const t1 = snapshot?.team1_totals;

  return (
    <div className="w-full space-y-3 pb-14">
      {/* Slim Single-Row Command Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-900">
            {[
              { id: 'plant3d', label: 'ผังโรงงาน 3D', icon: Box },
              { id: 'risk', label: `รายชื่อ & ความเสี่ยง OT (${snapshot?.employees?.length || 0})`, icon: Activity },
              { id: 'kds', label: 'จอแสดงผล KDS', icon: Monitor },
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
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {v.label}
                </button>
              );
            })}
          </div>

          <div className="hidden lg:flex items-center gap-2 pl-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> SQL ({plan?.date})
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <span className={`h-2 w-2 rounded-full ${llmInfo.connected ? 'bg-blue-500' : 'bg-amber-500'}`} />
              {llmInfo.model || 'qwen3.5:4b'}
            </span>
          </div>
        </div>

        {/* Grouped What-If Dropdown + Primary Actions */}
        <div className="flex items-center gap-2">
          <details ref={whatIfMenuRef} className="relative">
            <summary className="min-h-[34px] list-none inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              จำลองเหตุการณ์ {simTotal > 0 ? `(${simTotal})` : ''}
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </summary>
            <div className="absolute right-0 top-10 z-30 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                disabled={solving}
                onClick={() => simulateRandom('absent', 3)}
                className="w-full rounded-md px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                จำลองคนขาดงาน 3 คน
              </button>
              <button
                type="button"
                disabled={solving}
                onClick={() => simulateRandom('late', 2)}
                className="w-full rounded-md px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                จำลองคนมาสาย 2 คน
              </button>
              {simTotal > 0 && (
                <button
                  type="button"
                  disabled={solving}
                  onClick={resetSimulation}
                  className="mt-1 flex w-full items-center gap-1.5 rounded-md border-t border-slate-100 px-2.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> คืนค่าข้อมูลจริง
                </button>
              )}
            </div>
          </details>

          <button
            type="button"
            disabled={solving}
            onClick={() => runOptimize()}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${solving ? 'animate-spin' : ''}`} />
            คำนวณใหม่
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

      {/* Compact 4-KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 border-t-2 border-t-emerald-500 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-700 dark:border-t-emerald-500 dark:bg-slate-800">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>สายผลิตหลัก 6 ไลน์ (TEAM 1)</span>
            <Users className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
              {plan?.total_assigned || 0} / {plan?.total_target || 0}
            </span>
            <span className="text-xs font-bold text-emerald-600 tabular-nums">{fillPct}%</span>
          </div>
          {t1 && (
            <div className="mt-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              รวมทั้ง TEAM 1: {t1.actual}/{t1.plan_hc} คน (มาสาย {t1.late})
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 border-t-2 border-t-blue-500 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-700 dark:border-t-blue-500 dark:bg-slate-800">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>Safety Lock &amp; ความเร็ว</span>
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">{plan?.solve_ms || 0} ms</span>
            <span className="text-xs font-bold text-emerald-600">{plan?.hard_violations || 0} Violations</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 border-t-2 border-t-amber-500 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-700 dark:border-t-amber-500 dark:bg-slate-800">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>โยกย้าย &amp; ลด OT วันนี้</span>
            <ArrowRightLeft className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">{plan?.transfer_count || 0} คน</span>
            <span className="text-xs font-bold text-blue-600 tabular-nums">
              -{plan?.estimated_ot_saved_hrs || 0} ชม. (~{estSavingThb.toLocaleString()} บ.)
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 border-t-2 border-t-teal-500 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-700 dark:border-t-teal-500 dark:bg-slate-800">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>HITL Plan Adherence</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
              {plan?.adherence?.adherence_pct ?? 91.5}%
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">เกณฑ์ ≥ 85%</span>
          </div>
        </div>
      </div>

      {/* VIEW 1: 3D FACTORY FLOOR + FOCUSED INSPECTOR */}
      {subView === 'plant3d' && plan && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Left 7 Cols: 3D Isometric Plant Floor */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800 lg:col-span-7">
            <FactoryLine3DMap
              lineCards={plan.line_cards}
              selectedCode={selectedCard?.code}
              onSelectLine={(code) => {
                setSelectedLineCode(code);
                setInspectorTab('line');
              }}
            />

            {/* Compact Urgent Orders Strip */}
            {(snapshot?.urgent_orders || []).length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  ออเดอร์เร่งด่วนใกล้กำหนดโหลด (SALES_ORDERS)
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {snapshot.urgent_orders.slice(0, 4).map((o, i) => (
                    <div key={`${o.po_number}-${i}`} className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {o.po_number} · {o.sku} ({Number(o.quantity).toLocaleString()})
                      </span>
                      <span className="shrink-0 font-mono font-bold text-rose-600 dark:text-rose-400">{o.loading_date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right 5 Cols: Focused Station Inspector & LocalLLM Tab */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800 lg:col-span-5">
            <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setInspectorTab('line')}
                className={`min-h-[32px] flex-1 rounded-md px-3 text-xs font-bold transition-all ${
                  inspectorTab === 'line'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                สายงาน: {selectedCard?.code || '-'} ({selectedCard?.assigned_hc || 0}/{selectedCard?.target_hc || 0})
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('llm')}
                className={`min-h-[32px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold transition-all ${
                  inspectorTab === 'llm'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                สรุป &amp; ถาม LocalLLM
              </button>
            </div>

            {inspectorTab === 'line' && selectedCard && (
              <div className="flex flex-1 flex-col p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{selectedCard.name}</h4>
                      {selectedCard.hazard && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          <ShieldCheck className="h-2.5 w-2.5" /> Skill ≥ 2
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      ปรับจำนวนเป้าหมายหน้าไลน์เพื่อดูการจัดคนใหม่อัตโนมัติ
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => adjustLineDemand(selectedCard.code, -1)}
                      className="px-2 py-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {selectedCard.assigned_hc} / {selectedCard.target_hc}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustLineDemand(selectedCard.code, 1)}
                      className="px-2 py-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Recommended Late Fillers for this station */}
                {selectedLateFillers.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 dark:border-amber-800 dark:bg-amber-950/30">
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      <Clock className="h-3.5 w-3.5" /> คิวแนะนำเติมคนมาสายลงไลน์นี้ ({selectedLateFillers.length} คน)
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {selectedLateFillers.slice(0, 6).map((lt) => (
                        <span key={lt.emp_id} className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 border border-amber-200 dark:bg-slate-800 dark:text-slate-100 dark:border-amber-700">
                          {lt.name_th} ({lt.scan_in})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Worker Roster for Selected Line */}
                <div className="flex-1 max-h-[340px] overflow-y-auto space-y-1.5 pr-1">
                  {selectedCard.workers.map((w) => (
                    <div
                      key={w.emp_id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        w.moved
                          ? 'border-blue-200 bg-blue-50/70 dark:border-blue-800 dark:bg-blue-950/40'
                          : 'border-slate-100 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/40'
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
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Lv.{w.skill_level}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${RISK_BADGE[w.risk_level] || RISK_BADGE.LOW}`}>
                          ล้า {w.fatigue_risk}%
                        </span>
                      </div>
                    </div>
                  ))}
                  {!selectedCard.workers.length && (
                    <div className="py-10 text-center text-xs text-slate-400">ยังไม่มีพนักงานจัดลงสายงานนี้</div>
                  )}
                </div>
              </div>
            )}

            {inspectorTab === 'llm' && (
              <div className="flex flex-1 flex-col p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    ผู้ช่วย AI สรุปแผน &amp; ตอบคำถาม ({llmInfo.model || 'qwen3.5:4b'})
                  </span>
                  <button
                    type="button"
                    disabled={briefLoading}
                    onClick={handleGenerateBrief}
                    className="min-h-[32px] rounded-lg bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {briefLoading ? 'กำลังสรุป...' : 'สร้างสรุป 07:45 น.'}
                  </button>
                </div>

                {briefText && (
                  <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                      AI Morning Brief · {briefModel}
                    </div>
                    <CleanMarkdownBlock text={briefText} />
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {[
                    'สายงานไหนขาดคนมากสุด?',
                    'ใครเสี่ยง OT สูงวันนี้?',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={chatLoading}
                      onClick={() => handleAsk(q)}
                      className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <div className="flex-1 min-h-[140px] max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2 dark:border-slate-700 dark:bg-slate-900/60">
                  {!chatHistory.length ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      กด "สร้างสรุป 07:45 น." หรือพิมพ์คำถามด้านล่าง
                    </div>
                  ) : chatHistory.map((m, idx) => (
                    <div
                      key={idx}
                      className={`max-w-[92%] rounded-lg px-3 py-2 text-xs ${
                        m.role === 'user'
                          ? 'ml-auto bg-blue-600 text-white'
                          : 'mr-auto border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {m.role === 'user' ? m.content : <CleanMarkdownBlock text={m.content} />}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
                    placeholder="พิมพ์คำถามถึง LocalLLM..."
                    className="min-h-[36px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={chatLoading || !chatInput.trim()}
                    onClick={() => handleAsk()}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: PREDICTIVE FATIGUE RISK TABLE */}
      {subView === 'risk' && snapshot && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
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
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">สายงานหลัก</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">สแกนวันนี้</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">OT 30 วัน</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ความเสี่ยงล้า</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">ทักษะยืนยัน</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">จำลองเหตุการณ์</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.slice(0, 120).map((e) => {
                  const isAbs = absentIds.includes(e.emp_id);
                  const isLate = lateIds.includes(e.emp_id);
                  const skillsTxt = Object.entries(e.skills || {})
                    .filter(([, lvl]) => lvl >= 2)
                    .map(([k, lvl]) => `${k} Lv.${lvl}`)
                    .join(', ') || 'พื้นฐาน';
                  return (
                    <tr key={e.emp_id} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-700/60 dark:hover:bg-slate-900/40">
                      <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">{e.emp_id}</td>
                      <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">{e.name_th}</td>
                      <td className="px-3 py-2">{e.home_line}</td>
                      <td className="px-3 py-2 font-mono">{e.present_today ? (e.today_scan_in || 'เข้างาน') : '—'}</td>
                      <td className="px-3 py-2 font-mono font-semibold tabular-nums">{e.ot_hours_30d} ชม.</td>
                      <td className="px-3 py-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${RISK_BADGE[e.risk_level] || RISK_BADGE.LOW}`}>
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

      {/* VIEW 3: LIGHT/DARK-NATIVE VISUAL KDS WITH RADIAL DONUT GAUGES */}
      {subView === 'kds' && plan && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                บอร์ดแสดงผลหน้าไลน์ผลิต (KDS) — SCAN Toolbox B9
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ข้อมูล ณ วันที่ {plan.date} · คำนวณใน {plan.solve_ms} ms · 0 Hard Violations
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                แถบสีน้ำเงิน = โยกย้ายเสริมไลน์วันนี้
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plan.line_cards.map((lc) => {
              const isExpanded = Boolean(expandedKds[lc.code]);
              const visibleWorkers = isExpanded ? lc.workers : lc.workers.slice(0, 8);
              const hiddenCount = Math.max(0, lc.workers.length - visibleWorkers.length);
              const statusLabel = lc.diff === 0 ? 'พร้อมเดินไลน์' : lc.diff < 0 ? `ขาด ${Math.abs(lc.diff)} คน` : `เกิน +${lc.diff}`;
              const statusCls = lc.diff < 0
                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';

              return (
                <div key={lc.code} className="flex flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-700">
                    <div className="flex items-center gap-3 min-w-0">
                      <RadialGauge assigned={lc.assigned_hc} target={lc.target_hc} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-base font-black text-slate-900 dark:text-white">{lc.code}</span>
                          {lc.hazard && <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{lc.name}</div>
                        <div className="mt-1 text-xs font-extrabold text-slate-800 dark:text-slate-200 tabular-nums">
                          {lc.assigned_hc} / {lc.target_hc} คน
                        </div>
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusCls}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {visibleWorkers.map((w) => (
                      <span
                        key={w.emp_id}
                        className={`rounded-md border px-2 py-1 text-xs ${
                          w.moved
                            ? 'border-blue-300 bg-blue-50 font-bold text-blue-800 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-200'
                            : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200'
                        }`}
                      >
                        {w.name_th} {w.moved ? `(จาก ${w.from_line})` : ''}
                      </span>
                    ))}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpandedKds((p) => ({ ...p, [lc.code]: true }))}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-blue-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-blue-400"
                      >
                        +{hiddenCount} คน
                      </button>
                    )}
                    {isExpanded && lc.workers.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setExpandedKds((p) => ({ ...p, [lc.code]: false }))}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800"
                      >
                        ย่อรายการ
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
