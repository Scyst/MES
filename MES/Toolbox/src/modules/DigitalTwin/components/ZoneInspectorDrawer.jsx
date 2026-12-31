import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  Lock,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';

const STATUS_PILL = {
  running: {
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    label: 'RUNNING',
  },
  warning: {
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    label: 'WARNING',
  },
  alarm: {
    cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    label: 'ALARM / OOR',
  },
};

export default function ZoneInspectorDrawer({ zone, onClose }) {
  const navigate = useNavigate();
  const isOpen = Boolean(zone);

  return (
    <aside
      aria-label="รายละเอียดโซน"
      className={`fixed inset-y-0 right-0 z-50 flex w-[360px] max-w-[92vw] flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-300 ease-out dark:border-slate-700 dark:bg-slate-900 ${
        isOpen ? 'translate-x-0' : 'pointer-events-none translate-x-full'
      }`}
    >
      {zone && (
        <>
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <div className="min-w-0">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                  (STATUS_PILL[zone.status] || STATUS_PILL.running).cls
                }`}
              >
                {zone.status === 'running' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {(STATUS_PILL[zone.status] || STATUS_PILL.running).label}
              </span>
              <h2 className="mt-1.5 text-lg font-extrabold leading-tight text-slate-900 dark:text-white">
                {zone.displayLabel || zone.id} · {zone.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{zone.nameTh}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดแผงข้อมูล"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Activity className="h-3.5 w-3.5" /> เครื่องจักร
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {zone.machines.length}
                </div>
                <div className="text-[10.5px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  Run {zone.runningCount} · Stop {zone.stopCount} · LOTO {zone.lotoCount}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Users className="h-3.5 w-3.5" /> กำลังคน (HC)
                </div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {zone.hcTarget !== null ? `${zone.hcActual}/${zone.hcTarget}` : '-'}
                </div>
                <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  {zone.hcTarget !== null ? 'ยอดจริง / ลงทะเบียน' : 'ไม่มีข้อมูลกะนี้'}
                </div>
              </div>
            </div>

            {/* PaintChem Readings */}
            {zone.id === 'PAINT' && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <FlaskConical className="h-3.5 w-3.5" /> PaintChem ล่าสุด
                  </span>
                  {zone.chemOorCount > 0 && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                      OOR {zone.chemOorCount}
                    </span>
                  )}
                </div>

                {zone.ovenTemps && (
                  <div className="mb-2 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-50 p-2 text-center text-[11px] dark:bg-slate-800/60">
                    <div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400">Bake</div>
                      <div className="font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {zone.ovenTemps.bake ?? '-'}°C
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400">Dry</div>
                      <div className="font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {zone.ovenTemps.dry ?? '-'}°C
                      </div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400">Speed</div>
                      <div className="font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {zone.ovenTemps.conveyorSpeed ?? '-'}
                      </div>
                    </div>
                  </div>
                )}

                {zone.chemReadings.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ยังไม่มีบันทึกเคมีสีในกะปัจจุบัน
                  </p>
                ) : (
                  <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                    {zone.chemReadings.slice(0, 12).map((r) => (
                      <div
                        key={`${r.stationNo}-${r.paramKey}`}
                        className="flex items-center justify-between border-b border-slate-100 py-1 text-xs last:border-0 dark:border-slate-800"
                      >
                        <span className="text-slate-600 dark:text-slate-300">
                          St.{r.stationNo} · {r.paramKey}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-bold tabular-nums ${
                            r.isOor
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          }`}
                        >
                          {r.value ?? '-'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Forklift Fleet (Store) */}
            {zone.id === 'STORE' && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <Truck className="h-3.5 w-3.5" /> รถโฟล์คลิฟท์ ({zone.forklifts.length})
                </div>
                {zone.forklifts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">ไม่พบข้อมูลรถโฟล์คลิฟท์</p>
                ) : (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                    {zone.forklifts.slice(0, 10).map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900 dark:text-white">
                            {f.code} · {f.driver !== '-' ? f.driver : f.location}
                          </div>
                          <div className="text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                            Batt {f.battery ?? '-'}% · {f.location}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            f.status === 'IN_USE'
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                              : f.status === 'MAINTENANCE'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {f.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Open PE Work Orders */}
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <Wrench className="h-3.5 w-3.5" /> ใบแจ้งซ่อมค้าง ({zone.workOrders.length})
              </div>
              {zone.workOrders.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">ไม่มีใบแจ้งซ่อมค้างในโซนนี้</p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {zone.workOrders.slice(0, 8).map((wo) => (
                    <div
                      key={wo.id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-2 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">{wo.id}</span>
                        <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                          wo.priority === 'CRITICAL' || wo.priority === 'HIGH'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}>
                          {wo.priority}
                        </span>
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                        {wo.title}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Machines List */}
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                รายการเครื่องจักร ({zone.machines.length})
              </div>
              {zone.machines.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ไม่พบเครื่องจักรที่ผูกกับโซนนี้ใน IIoT Master
                </p>
              ) : (
                <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                  {zone.machines.slice(0, 12).map((m) => (
                    <div
                      key={m.id || m.code}
                      className="flex items-center justify-between border-b border-slate-100 py-1.5 text-xs last:border-0 dark:border-slate-800"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                          {m.isLoto && <Lock className="h-3 w-3 text-rose-500" />}
                          <span className="truncate">{m.code}</span>
                        </div>
                        <div className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                          {m.name}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                          m.state === 'RUNNING' || m.state === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : m.state === 'STOP' || m.state === 'LOTO'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : m.state === 'IDLE'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {m.state}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Direct Module Jump Actions */}
          <div className="flex gap-2 border-t border-slate-200 p-3.5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => navigate(zone.route)}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white transition hover:bg-sky-700"
            >
              {zone.routeLabel} <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            {zone.secondaryRoute && (
              <button
                type="button"
                onClick={() => navigate(zone.secondaryRoute)}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {zone.secondaryLabel}
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
