import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Database,
  Layers,
  Map,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  FACTORY_HEALTH_SNAPSHOT,
  TEN_FACTORY_DOMAINS,
  TRANSFORMATION_PHASES,
} from '../data/worldClassRoadmapData';

const STATUS_STYLE = {
  critical: 'border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200',
  warning: 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200',
  info: 'border-blue-200 bg-blue-50/70 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200',
};

const PHASE_BADGE = {
  COMPLETED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  NEXT: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  PLANNED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * Interactive World-Class ERP/MES Master Transformation Plan (#/blueprint?tab=roadmap).
 * Visualizes 10 factory disciplines benchmarked against SAP S/4HANA & ISA-95,
 * live IIOT_TOOLBOX diagnostics, Clean-Core architecture comparison, and Phase 0-4 roadmap.
 */
export default function WorldClassRoadmapTab() {
  const [view, setView] = useState('overview'); // 'overview' | 'domains' | 'phases'
  const [selectedDomainId, setSelectedDomainId] = useState(TEN_FACTORY_DOMAINS[0].id);

  const selectedDomain = useMemo(
    () => TEN_FACTORY_DOMAINS.find((d) => d.id === selectedDomainId) || TEN_FACTORY_DOMAINS[0],
    [selectedDomainId],
  );

  const radarData = useMemo(
    () =>
      TEN_FACTORY_DOMAINS.map((d) => ({
        domain: d.shortName,
        AsIs: d.asIsScore,
        Target: d.targetScore,
      })),
    [],
  );

  const openDomainDetail = (id) => {
    setSelectedDomainId(id);
    setView('domains');
  };

  return (
    <div className="space-y-4">
      {/* Executive Banner + Sub-view Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-600 text-white shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  แผนแม่บทพลิกโฉมโรงงานสู่มาตรฐานสากลระดับโลก (SAP S/4HANA & ISA-95 Clean Core)
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-bold">
                  Phase 0–2 เสร็จแล้ว 3/5 เฟส
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                วิเคราะห์จากข้อมูลจริงใน IIOT_TOOLBOX (ณ วันที่ {FACTORY_HEALTH_SNAPSHOT.auditedAt}) ครอบคลุมครบ 10 แขนงงานโรงงาน — ไม่ต้องรื้อสร้างใหม่ แต่จัดระเบียบสู่ Clean Core
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="text-center">
              <div className="text-[10px] font-semibold text-slate-500">ความพร้อมปัจจุบัน</div>
              <div className="text-lg font-black text-blue-600 dark:text-blue-400 font-mono">
                {FACTORY_HEALTH_SNAPSHOT.overallMaturityNow}%
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
            <div className="text-center">
              <div className="text-[10px] font-semibold text-slate-500">เป้าหมายระดับโลก</div>
              <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">
                {FACTORY_HEALTH_SNAPSHOT.overallMaturityTarget}%
              </div>
            </div>
          </div>
        </div>

        {/* Sub-view Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          {[
            { id: 'overview', label: '1. ภาพรวม & ผัง Clean Core', icon: Sparkles },
            { id: 'domains', label: '2. ครบ 10 แขนงโรงงานระดับโลก', icon: Layers },
            { id: 'phases', label: '3. แผนเดินทาง Phase 0 → Phase 4', icon: Map },
          ].map((t) => {
            const Icon = t.icon;
            const active = view === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: OVERVIEW, RADAR & AS-IS VS TO-BE GRAPHIC DIAGRAM */}
      {view === 'overview' && (
        <div className="space-y-4">
          {/* 5 Root-Cause Diagnostic Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
            {FACTORY_HEALTH_SNAPSHOT.metrics.map((m) => (
              <div key={m.id} className={`rounded-xl border p-3.5 space-y-1 ${STATUS_STYLE[m.status]}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold">{m.label}</span>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 opacity-80" />
                </div>
                <div className="text-base font-black font-mono">{m.value}</div>
                <p className="text-[11px] opacity-85 leading-snug">{m.detail}</p>
              </div>
            ))}
          </div>

          {/* Radar Chart + ISA-95 Clean Core Visual Diagram */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left 5 cols: Maturity Radar Chart */}
            <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-indigo-600" />
                    กราฟเรดาร์ความพร้อม 10 แขนงโรงงาน
                  </h3>
                  <p className="text-[11px] text-slate-500">เทียบระบบปัจจุบัน (As-Is) vs มาตรฐาน SAP / ISA-95 (Target)</p>
                </div>
              </div>
              <div className="h-[310px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="72%">
                    <PolarGrid stroke="#cbd5e1" />
                    <PolarAngleAxis dataKey="domain" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9 }} />
                    <Radar name="เป้าหมายระดับโลก" dataKey="Target" stroke="#10b981" fill="#10b981" fillOpacity={0.18} />
                    <Radar name="ปัจจุบัน (As-Is)" dataKey="AsIs" stroke="#2563eb" fill="#2563eb" fillOpacity={0.35} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-center gap-4 text-[11px] font-semibold mt-1">
                <span className="inline-flex items-center gap-1.5 text-blue-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> ปัจจุบัน (เฉลี่ย 62%)
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> เป้าหมายระดับโลก (95%)
                </span>
              </div>
            </div>

            {/* Right 7 cols: As-Is vs To-Be Visual Architecture Graphic */}
            <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-3">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-emerald-600" />
                  ผังเปรียบเทียบสถาปัตยกรรม: จาก "ระบบซ้ำซ้อน (Spaghetti)" → "Clean Core ISA-95"
                </h3>
                <p className="text-[11px] text-slate-500">
                  คลิกที่แขนงงานด้านล่างเพื่อเจาะดูรายละเอียดช่องว่างและแผนพัฒนาของแต่ละฝ่าย
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {/* As-Is Box */}
                <div className="rounded-xl border-2 border-dashed border-rose-300 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 space-y-2.5">
                  <div className="font-bold text-rose-700 dark:text-rose-300">❌ ปัจจุบัน (As-Is Dual-Stack)</div>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-2">
                      <span className="font-bold">2 หน้าบ้านซ้อนกัน:</span> Toolbox React (31 โมดูล) คู่กับ Legacy PHP (26 โฟลเดอร์)
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-2">
                      <span className="font-bold">ฐานข้อมูลรก:</span> 171 ตาราง (ว่าง 31 + ตาราง _TEST/_BAK 16+) + Audit Log 2 ตาราง
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-2">
                      <span className="font-bold">Master Data ยังไม่ผูก:</span> 0/127 เครื่องจักร · 0/774 Routes · สต็อกลบเดิม 1,800 แถว
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-2">
                      <span className="font-bold">SAP 1-Way Island:</span> ดึงอย่างเดียว ยังคีย์ซ้ำ 2 ระบบ
                    </div>
                  </div>
                </div>

                {/* To-Be Clean Core Pyramid */}
                <div className="rounded-xl border-2 border-emerald-300 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-2">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">✅ เป้าหมายระดับโลก (Clean Core ISA-95)</div>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="rounded-lg bg-indigo-600 text-white p-2 font-semibold">
                      L4 · SAP S/4HANA 2-Way & Finance (CO-PC / OB52 / Daily Recon)
                    </div>
                    <div className="rounded-lg bg-blue-600 text-white p-2 font-semibold">
                      L3 · Single Toolbox PWA (10 แขนงครบ · ปลดระวาง Legacy 100%)
                    </div>
                    <div className="rounded-lg bg-emerald-600 text-white p-2 font-semibold">
                      L2 · Poka-Yoke Interlocks (LOTO · Skill · FPI · COGI · SPC · E-Sign)
                    </div>
                    <div className="rounded-lg bg-slate-800 text-white p-2 font-semibold">
                      L1 · Smart Shopfloor (127 Machines · MQTT MDB/LPG · ZPL · AI Cam)
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick-jump 10 Domain Chips */}
              <div className="pt-1">
                <div className="text-[11px] font-bold text-slate-500 mb-1.5">เจาะลึก 10 แขนงโรงงาน (คลิกเพื่อดูรายละเอียด):</div>
                <div className="flex flex-wrap gap-1.5">
                  {TEN_FACTORY_DOMAINS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => openDomainDetail(d.id)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
                      <span>{d.shortName}</span>
                      <span className="font-mono text-[10px] text-slate-500">{d.asIsScore}%</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: 10 FACTORY DISCIPLINES INTERACTIVE MATRIX */}
      {view === 'domains' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 5 cols: 10 Clickable Domain Cards */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 max-h-[680px] overflow-y-auto pr-1">
            {TEN_FACTORY_DOMAINS.map((d) => {
              const active = d.id === selectedDomain.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDomainId(d.id)}
                  className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold" style={{ color: d.color }}>
                      {d.code}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">{d.sapBenchmark}</span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">{d.titleTh}</div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${d.asIsScore}%`, backgroundColor: d.color }}
                      />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                      {d.asIsScore}% → {d.targetScore}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right 7 cols: Deep-Dive Panel for Selected Domain */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="px-2 py-0.5 rounded-md text-white text-[10px] font-mono font-bold"
                    style={{ backgroundColor: selectedDomain.color }}
                  >
                    {selectedDomain.code}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">{selectedDomain.isoStandard}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {selectedDomain.titleTh}
                </h3>
                <p className="text-xs text-slate-500">{selectedDomain.title} · Benchmark: {selectedDomain.sapBenchmark}</p>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500 font-semibold">Maturity Score</div>
                <div className="text-xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                  {selectedDomain.asIsScore}% <span className="text-xs text-slate-400">/ {selectedDomain.targetScore}%</span>
                </div>
              </div>
            </div>

            {/* Existing Modules & Tables */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <div className="font-bold text-slate-700 dark:text-slate-200 mb-1.5">โมดูล Toolbox ที่มีอยู่แล้ว</div>
                <div className="flex flex-wrap gap-1">
                  {selectedDomain.existingModules.map((m) => (
                    <span key={m} className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-mono text-[10px] font-semibold">
                      {m}
                    </span>
                  ))}
                </div>
                {selectedDomain.legacyModules.length > 0 && (
                  <div className="mt-2 text-[10px] text-rose-600 dark:text-rose-400">
                    Legacy ที่ต้องปลดระวาง: {selectedDomain.legacyModules.join(', ')}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                <div className="font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1">
                  <Database className="w-3.5 h-3.5 text-emerald-600" /> ตารางฐานข้อมูลหลัก
                </div>
                <div className="flex flex-wrap gap-1">
                  {selectedDomain.coreTables.map((t) => (
                    <span key={t} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-mono text-[10px]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* As-Is Chaos vs World-Class Target */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 space-y-1.5">
                <div className="font-bold text-rose-800 dark:text-rose-300">❌ ปัญหา/ช่องว่างปัจจุบัน (As-Is)</div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {selectedDomain.chaosSymptoms.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-1.5">
                <div className="font-bold text-emerald-800 dark:text-emerald-300">✅ เป้าหมายระดับโลก (To-Be)</div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {selectedDomain.worldClassTarget.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Actionable Checklist */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                รายการดำเนินการตามเฟส (Execution Checklist)
              </div>
              <div className="space-y-1.5">
                {selectedDomain.roadmapActions.map((act, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                      act.done
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${act.done ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'}`}
                    />
                    <div className="flex-1">
                      <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 mr-2">
                        {act.phase}
                      </span>
                      <span className={act.done ? 'text-slate-800 dark:text-slate-200' : 'text-slate-700 dark:text-slate-300'}>
                        {act.text}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: PHASE 0 -> PHASE 4 TRANSFORMATION TIMELINE */}
      {view === 'phases' && (
        <div className="space-y-3">
          {TRANSFORMATION_PHASES.map((ph) => (
            <div
              key={ph.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white dark:bg-indigo-600 text-[11px] font-mono font-bold">
                    {ph.code}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {ph.titleTh}
                  </h3>
                  <span className="text-xs text-slate-400 hidden sm:inline">({ph.title})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">{ph.timeline}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${PHASE_BADGE[ph.status]}`}>
                    {ph.status === 'COMPLETED' ? 'เสร็จสมบูรณ์ 100%' : ph.status === 'NEXT' ? 'เฟสถัดไป (Next)' : 'วางแผนไว้'}
                  </span>
                </div>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    ph.status === 'COMPLETED' ? 'bg-emerald-500' : ph.status === 'NEXT' ? 'bg-blue-600' : 'bg-slate-400'
                  }`}
                  style={{ width: `${ph.progress}%` }}
                />
              </div>

              <ul className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 text-xs">
                {ph.highlights.map((h, i) => (
                  <li
                    key={i}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 p-2.5 flex items-start gap-2"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${ph.status === 'COMPLETED' ? 'text-emerald-600' : 'text-blue-500'}`}
                    />
                    <span className="text-slate-700 dark:text-slate-200 leading-snug">{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
