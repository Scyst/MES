import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  ExternalLink,
  Layers,
  Lock,
  Server,
  ShieldCheck,
  UserCheck,
  Workflow
} from 'lucide-react';
import {
  FACTORY_CORE_FLOW,
  FACTORY_PARALLEL_LOOPS,
  FACTORY_ROADMAP_SUMMARY
} from '../data/factoryFlowData';

const COLOR_MAP = {
  blue: {
    ring: 'ring-blue-500 border-blue-500 bg-blue-50/90 dark:bg-blue-950/50',
    badge: 'bg-blue-600 text-white'
  },
  amber: {
    ring: 'ring-amber-500 border-amber-500 bg-amber-50/90 dark:bg-amber-950/40',
    badge: 'bg-amber-500 text-slate-950'
  },
  indigo: {
    ring: 'ring-indigo-500 border-indigo-500 bg-indigo-50/90 dark:bg-indigo-950/50',
    badge: 'bg-indigo-600 text-white'
  },
  rose: {
    ring: 'ring-rose-500 border-rose-500 bg-rose-50/90 dark:bg-rose-950/40',
    badge: 'bg-rose-600 text-white'
  },
  emerald: {
    ring: 'ring-emerald-500 border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/40',
    badge: 'bg-emerald-600 text-white'
  }
};

export default function FactoryFlowTab() {
  const [selectedStepNum, setSelectedStepNum] = useState(1);
  const currentStep = FACTORY_CORE_FLOW.find(s => s.step === selectedStepNum) || FACTORY_CORE_FLOW[0];
  const currentStyle = COLOR_MAP[currentStep.color] || COLOR_MAP.blue;

  return (
    <div className="space-y-5">
      {/* 1. Intro & Infrastructure Ownership Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-600 text-white shrink-0">
              <Workflow className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                เส้นทางการทำงานทั้งโรงงาน (End-to-End Factory Flow: รับของเข้า → ผลิต → ส่งออก → ปิดงบ)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                กดเลือกแต่ละขั้นตอน (1–10) เพื่อดูหน้าจอที่ใช้ ผู้รับผิดชอบ ข้อมูลรับ-ส่ง และจุดเชื่อมต่อไปยังระบบถัดไป
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 self-start md:self-center shrink-0">
            10 ขั้นตอนหลัก + 4 วงจรคู่ขนาน
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <Server className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">Server ส่วนกลาง (IT ส่วนกลางดูแล)</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Web Server (TOOLBOX OS) และ SQL Server (IIOT_TOOLBOX)</span>
            </div>
          </div>
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <Cpu className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">เครื่องคอมพิวเตอร์ที่ B9</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">รัน LocalLLM (Ollama) และเก็บไฟล์วิดีโอกล้องหน้างาน/CCTV</span>
            </div>
          </div>
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">SAP ERP (Read-Only อ่านอย่างเดียว)</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">ดึงสต็อก/ต้นทุนบางส่วนมาอ้างอิง ไม่เขียนกลับ (ผู้ใช้อัปเดต SAP เอง)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive 10-Step Core Chain Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {FACTORY_CORE_FLOW.map((item, idx) => {
          const isSelected = item.step === selectedStepNum;
          const style = COLOR_MAP[item.color] || COLOR_MAP.blue;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => setSelectedStepNum(item.step)}
              className={`relative text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                isSelected
                  ? `ring-2 ${style.ring} shadow-md -translate-y-0.5`
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${style.badge}`}>
                  ขั้นที่ {item.step} · {item.phase}
                </span>
                {idx < FACTORY_CORE_FLOW.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden lg:block" />
                )}
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {item.titleTh}
                </h3>
                <p className="text-[10.5px] font-mono text-blue-600 dark:text-blue-400 mt-1 truncate">
                  {item.route}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. Selected Step Deep-Dive Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${currentStyle.badge}`}>
                STEP {currentStep.step} / 10
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {currentStep.titleEn}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {currentStep.titleTh}
            </h3>
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>ผู้รับผิดชอบ: <strong>{currentStep.actorRole}</strong></span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={currentStep.route.replace(/^#/, '')}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <span>เปิดหน้า {currentStep.screenName}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {currentStep.secondaryRoutes?.map(sr => (
              <Link
                key={sr.route}
                to={sr.route.replace(/^#/, '')}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <span>{sr.label}</span>
                <span className="font-mono text-[10px] text-slate-400">{sr.route}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-500" /> 1. ข้อมูล/สิ่งของที่รับเข้ามา (Input)
            </h4>
            <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
              {currentStep.inputs.map((inp, i) => (
                <li key={i}>{inp}</li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/50 space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-blue-600" /> 2. สิ่งที่ทำในหน้าจอนี้ (Process)
            </h4>
            <ul className="space-y-1.5 text-slate-700 dark:text-slate-200 list-disc pl-4">
              {currentStep.actions.map((act, i) => (
                <li key={i}>{act}</li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ArrowRight className="w-4 h-4 text-emerald-600" /> 3. ผลลัพธ์ที่ได้ (Output)
            </h4>
            <ul className="space-y-1.5 text-slate-700 dark:text-slate-200 list-disc pl-4">
              {currentStep.outputs.map((out, i) => (
                <li key={i}>{out}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="px-4 sm:px-5 pb-4 sm:pb-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
            <ArrowRight className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>ส่งต่อไปขั้นตอนถัดไป:</strong> {currentStep.handoffTo}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Database className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            {currentStep.tables.map(tbl => (
              <span
                key={tbl}
                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10.5px] text-slate-700 dark:text-slate-300"
              >
                {tbl}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 4. 4 Parallel Supporting Loops */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ระบบคู่ขนานที่ทำงานต่อเนื่อง (Parallel Loops &amp; LocalLLM ที่เครื่อง B9)
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {FACTORY_PARALLEL_LOOPS.map(loop => (
            <div
              key={loop.id}
              className={`rounded-2xl border p-4 space-y-3 shadow-2xs ${
                loop.highlight
                  ? 'bg-slate-900 text-white border-amber-500/60'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full mb-1.5 ${
                      loop.highlight
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {loop.badge}
                  </span>
                  <h4 className={`text-xs sm:text-sm font-bold ${loop.highlight ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                    {loop.titleTh}
                  </h4>
                  <p className={`text-[11px] ${loop.highlight ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                    {loop.titleEn}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {loop.steps.map((st, idx) => (
                  <Link
                    key={idx}
                    to={st.route.replace(/^#/, '')}
                    className={`p-2.5 rounded-xl border transition-colors flex flex-col justify-between gap-1 ${
                      loop.highlight
                        ? 'bg-slate-800 border-slate-700 hover:border-amber-400'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[11px] font-bold ${loop.highlight ? 'text-amber-300' : 'text-slate-800 dark:text-slate-100'}`}>
                        {idx + 1}. {st.label}
                      </span>
                      <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                    </div>
                    <p className={`text-[10.5px] leading-snug ${loop.highlight ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                      {st.desc}
                    </p>
                    <span className={`text-[10px] font-mono ${loop.highlight ? 'text-sky-300' : 'text-blue-600 dark:text-blue-400'}`}>
                      {st.route}
                    </span>
                  </Link>
                ))}
              </div>

              {loop.guardrails && (
                <div className="pt-2 border-t border-slate-700/80 flex flex-wrap gap-2">
                  {loop.guardrails.map((g, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 text-[10.5px] px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    >
                      {i === 0 ? <ShieldCheck className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {g}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 5. In-Development & Future Roadmap Summary */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            งานที่กำลังพัฒนา และแผนพัฒนาในอนาคต (Roadmap ตามมาตรฐานสากล)
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {FACTORY_ROADMAP_SUMMARY.map(sec => (
            <div
              key={sec.group}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-2xs"
            >
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
                {sec.group}
              </h4>
              <div className="space-y-2">
                {sec.items.map(item => (
                  <div
                    key={item.title}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
