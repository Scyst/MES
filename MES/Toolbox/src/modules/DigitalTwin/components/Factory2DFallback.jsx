import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';

const STATUS_BADGE = {
  running: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  warning: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  alarm: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

const STATUS_BORDER = {
  running: 'border-slate-200 dark:border-slate-700',
  warning: 'border-amber-400/80 dark:border-amber-500/70',
  alarm: 'border-rose-500 dark:border-rose-500',
};

export default function Factory2DFallback({
  zones = [],
  selectedZoneId = null,
  onSelectZone,
  webglFailed = false,
}) {
  return (
    <div className="flex h-full w-full flex-col gap-3 overflow-y-auto p-3 md:p-5">
      {webglFailed && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200">
          อุปกรณ์นี้ไม่รองรับหรือปิดการใช้งาน WebGL จึงแสดงผลในโหมดผัง 2 มิติอัตโนมัติเพื่อให้ใช้งานได้รวดเร็ว
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {zones.map((zone) => {
          const isSelected = selectedZoneId === zone.id;
          const borderCls = isSelected
            ? 'border-sky-500 ring-2 ring-sky-500/25'
            : STATUS_BORDER[zone.status] || STATUS_BORDER.running;

          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => onSelectZone?.(zone.id)}
              className={`min-h-[140px] w-full rounded-2xl border bg-white p-4 text-left shadow-xs transition-all hover:shadow-md dark:bg-slate-900 ${borderCls}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold tracking-wide text-slate-900 dark:text-white">
                    {zone.id}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {zone.nameTh}
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[zone.status]}`}>
                  {zone.status === 'running' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                  {zone.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/70">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    <Activity className="h-3 w-3" /> เครื่องจักร
                  </div>
                  <div className="mt-0.5 font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {zone.machines.length > 0
                      ? `${zone.runningCount} Run · ${zone.stopCount} Stop`
                      : 'ไม่มีข้อมูล IIoT'}
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/70">
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    <Users className="h-3 w-3" /> กำลังคน
                  </div>
                  <div className="mt-0.5 font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {zone.hcTarget !== null ? `${zone.hcActual}/${zone.hcTarget}` : '-'}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {zone.workOrders.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <Wrench className="h-3 w-3" /> {zone.workOrders.length} WO ค้าง
                  </span>
                )}
                {zone.id === 'PAINT' && (
                  <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 ${zone.chemOorCount > 0 ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'}`}>
                    <FlaskConical className="h-3 w-3" />
                    {zone.chemOorCount > 0 ? `OOR ${zone.chemOorCount} ค่า` : `${zone.chemReadings.length} ค่าเคมี`}
                  </span>
                )}
                {zone.id === 'STORE' && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
                    <Truck className="h-3 w-3" />
                    {zone.forklifts.filter((f) => f.status === 'IN_USE').length}/{zone.forklifts.length} ใช้งาน
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
