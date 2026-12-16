import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine, Cell
} from 'recharts';
import { Download, RefreshCw, Eye, Pencil, SlidersHorizontal } from 'lucide-react';
import { iqsApi } from '../../../shared/services/iqsApi';
import { MES_CHART_PALETTE, MES_CHART_SEMANTIC, MES_CHART_DEFAULTS } from '../../../shared/utils/chartTheme';
import { IQS_TEXT, addDaysStr, toLocalDateStr, getDefectName } from '../utils/iqsI18n';
import { exportIqsDetailExcel } from '../utils/exportIqsDetailExcel';

export default function IqsAnalyticsTab({ lineCode, lang = 'th', onOpenSheet, onPreviewSheet }) {
  const t = IQS_TEXT[lang] || IQS_TEXT.th;

  const [dateFrom, setDateFrom] = useState(() => addDaysStr(toLocalDateStr(), -29));
  const [dateTo, setDateTo] = useState(() => toLocalDateStr());
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [modelFilter, setModelFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [stats, setStats] = useState({
    summary: { total_inspected: 0, total_defects: 0, defect_pct: null, sheet_count: 0 },
    daily_trend: [],
    top_defects: [],
    slot_trend: [],
    model_options: [],
    history: [],
  });

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await iqsApi.getStats({
        line: lineCode,
        from: dateFrom,
        to: dateTo,
        shift: shiftFilter,
        model: modelFilter,
      });
      if (res?.success && res?.data) {
        setStats(res.data);
      }
    } finally {
      setLoading(false);
    }
  }, [lineCode, dateFrom, dateTo, shiftFilter, modelFilter]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const applyPreset = (preset) => {
    const today = toLocalDateStr();
    if (preset === '7') {
      setDateFrom(addDaysStr(today, -6));
      setDateTo(today);
    } else if (preset === '30') {
      setDateFrom(addDaysStr(today, -29));
      setDateTo(today);
    } else {
      setDateFrom('');
      setDateTo('');
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await iqsApi.getExportDetail({
        line: lineCode,
        from: dateFrom,
        to: dateTo,
        shift: shiftFilter,
        model: modelFilter,
      });
      if (res?.success && res?.data) {
        exportIqsDetailExcel({
          lineCode: res.data.line_code || lineCode,
          sheets: res.data.sheets || [],
          defectCodes: res.data.defect_codes || [],
        });
      }
    } finally {
      setExporting(false);
    }
  };

  const summary = stats.summary || {};
  const paretoData = (stats.top_defects || []).map((item) => ({
    ...item,
    label: `${item.code} ${getDefectName(item, lang)}`.slice(0, 26),
    fullLabel: `${item.code} — ${getDefectName(item, lang)}`,
  }));

  return (
    <div className="space-y-4">
      {/* Filter Toolbar (Compact on Mobile, Full Grid on Desktop) */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 overflow-hidden space-y-2.5">
        {/* Mobile Quick Strip */}
        <div className="flex lg:hidden items-center justify-between gap-1.5">
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => applyPreset('7')}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium hover:bg-white dark:hover:bg-slate-700"
            >
              {t.d7}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('30')}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium hover:bg-white dark:hover:bg-slate-700"
            >
              {t.d30}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium hover:bg-white dark:hover:bg-slate-700"
            >
              {t.all}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                filtersOpen
                  ? 'bg-slate-900 border-slate-900 text-white dark:bg-blue-600 dark:border-blue-600'
                  : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>{t.filterToggle}</span>
            </button>
            <button
              type="button"
              onClick={loadStats}
              disabled={loading}
              className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center shrink-0"
              title="Refresh"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || !stats.history?.length}
              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Download size={13} />
              <span>Excel</span>
            </button>
          </div>
        </div>

        {/* Full Filter Inputs (Always shown on lg:, collapsible on mobile) */}
        <div className={`${filtersOpen ? 'grid' : 'hidden lg:grid'} grid-cols-2 lg:grid-cols-6 gap-2.5 items-end`}>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.dateFrom}</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full min-w-0 max-w-full h-10 px-2.5 sm:px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.dateTo}</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full min-w-0 max-w-full h-10 px-2.5 sm:px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.shift}</label>
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="w-full min-w-0 h-10 px-2.5 sm:px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
            >
              <option value="ALL">{t.all}</option>
              <option value="DAY">{t.shiftDayShort}</option>
              <option value="NIGHT">{t.shiftNightShort}</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{t.modelNo}</label>
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              className="w-full min-w-0 h-10 px-2.5 sm:px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs sm:text-sm"
            >
              <option value="">{t.all}</option>
              {(stats.model_options || []).map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div className="hidden lg:flex gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('7')}
              className="flex-1 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {t.d7}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('30')}
              className="flex-1 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {t.d30}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="flex-1 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {t.all}
            </button>
          </div>
          <div className="hidden lg:flex gap-2">
            <button
              type="button"
              onClick={loadStats}
              disabled={loading}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0"
              title="Refresh"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || !stats.history?.length}
              className="flex-1 h-10 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Download size={15} />
              <span className="truncate">{t.exportExcel}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Neutral Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.totalInspected}</div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {Number(summary.total_inspected || 0).toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.totalDefects}</div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {Number(summary.total_defects || 0).toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.defectPct}</div>
          <div className={`text-xl sm:text-2xl font-bold tabular-nums mt-0.5 ${summary.defect_pct !== null && summary.defect_pct > 3 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
            {summary.defect_pct !== null && summary.defect_pct !== undefined ? `${Number(summary.defect_pct).toFixed(2)}%` : '–'}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.sheetCount}</div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {Number(summary.sheet_count || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* History Section (Placed directly below KPIs for fast mobile/desktop access) */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-800 dark:text-slate-100">
          {t.historyTitle}
        </div>

        {/* Mobile Card List */}
        <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-700">
          {(stats.history || []).map((row) => {
            const over = Number(row.defect_pct || 0) > Number(row.warn_pct ?? 3);
            return (
              <div key={row.sheet_id} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">{row.prod_date}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-xs font-medium">
                      {row.shift === 'NIGHT' ? t.shiftNightShort : t.shiftDayShort} · #{row.sheet_no}
                    </span>
                  </div>
                  <span className={`font-mono font-bold text-sm tabular-nums ${over ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`}>
                    {row.total_inspected > 0 ? `${Number(row.defect_pct).toFixed(1)}%` : '–'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="min-w-0 truncate">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{row.model_no || '–'}</span>
                    {row.po_no && <span className="ml-1 font-mono text-blue-600 dark:text-blue-400">[{row.po_no}]</span>}
                    {row.inspectors && <span className="text-slate-400"> · {row.inspectors}</span>}
                  </div>
                  <div className="font-mono tabular-nums shrink-0">
                    {row.total_inspected} / <span className="text-rose-600 dark:text-rose-400 font-semibold">{row.total_defects} NG</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onPreviewSheet?.(row)}
                    className="h-10 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Eye size={14} />
                    <span>{t.paperPreview}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSheet?.(row)}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                  >
                    <Pencil size={13} />
                    <span>{t.editSheet}</span>
                  </button>
                </div>
              </div>
            );
          })}
          {(!stats.history || stats.history.length === 0) && (
            <div className="px-4 py-8 text-center text-sm text-slate-400">{t.noData}</div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">{t.prodDate}</th>
                <th className="px-4 py-2.5">{t.sheetNo}</th>
                <th className="px-4 py-2.5">{t.shift}</th>
                <th className="px-4 py-2.5">{t.modelNo}</th>
                <th className="px-4 py-2.5">{t.poNo}</th>
                <th className="px-4 py-2.5">{t.inspectors}</th>
                <th className="px-4 py-2.5 text-right">{t.totalInspected}</th>
                <th className="px-4 py-2.5 text-right">{t.thDefTotal}</th>
                <th className="px-4 py-2.5 text-right">%</th>
                <th className="px-4 py-2.5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {(stats.history || []).map((row) => {
                const over = Number(row.defect_pct || 0) > Number(row.warn_pct ?? 3);
                return (
                  <tr
                    key={row.sheet_id}
                    onClick={() => (onPreviewSheet ? onPreviewSheet(row) : onOpenSheet?.(row))}
                    className="hover:bg-blue-50/70 dark:hover:bg-slate-700/60 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-2.5 font-mono">{row.prod_date}</td>
                    <td className="px-4 py-2.5 font-mono">#{row.sheet_no}</td>
                    <td className="px-4 py-2.5">{row.shift === 'NIGHT' ? t.shiftNightShort : t.shiftDayShort}</td>
                    <td className="px-4 py-2.5 font-medium">{row.model_no || '–'}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{row.po_no || '–'}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{row.inspectors || '–'}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.total_inspected}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.total_defects}</td>
                    <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${over ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                      {row.total_inspected > 0 ? `${Number(row.defect_pct).toFixed(1)}%` : '–'}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreviewSheet?.(row)}
                          className="h-8 px-2.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1 hover:opacity-90"
                        >
                          <Eye size={13} />
                          <span>{t.paperPreview}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSheet?.(row)}
                          className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1"
                        >
                          <Pencil size={12} />
                          <span>{t.editSheet}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {(!stats.history || stats.history.length === 0) && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">{t.noData}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">{t.chartDaily}</h3>
          <div className="h-64">
            {stats.daily_trend?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.daily_trend}>
                  <CartesianGrid {...MES_CHART_DEFAULTS.gridProps} />
                  <XAxis dataKey="date" tick={MES_CHART_SEMANTIC.axisTickSmall} tickFormatter={(v) => String(v).slice(5)} interval="preserveStartEnd" />
                  <YAxis tick={MES_CHART_SEMANTIC.axisTickSmall} unit="%" />
                  <Tooltip
                    formatter={(val, _name, props) => [`${val}% (${props.payload.defects}/${props.payload.qty})`, t.defectPct]}
                  />
                  <ReferenceLine y={3} stroke={MES_CHART_SEMANTIC.alarmLimitStroke} strokeDasharray="4 4" />
                  <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
                    {stats.daily_trend.map((entry) => (
                      <Cell
                        key={entry.date}
                        fill={entry.pct > 3 ? MES_CHART_SEMANTIC.alarmLimitStroke : MES_CHART_PALETTE[0]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">{t.noData}</div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">{t.chartPareto}</h3>
          {paretoData.length ? (
            <div className="space-y-2.5">
              {paretoData.map((item) => (
                <div key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
                  <div className="text-xs text-slate-700 dark:text-slate-200 truncate" title={item.fullLabel}>
                    <b className="font-mono mr-1.5">{item.code}</b>
                    {getDefectName(item, lang)}
                  </div>
                  <div className="text-xs font-mono font-semibold tabular-nums text-right">{item.count}</div>
                  <div className="col-span-2 h-2 rounded bg-slate-100 dark:bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded"
                      style={{ width: `${(item.count / paretoData[0].count) * 100}%`, background: MES_CHART_PALETTE[1] }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-24 flex items-center justify-center text-sm text-slate-400">{t.noData}</div>
          )}
        </div>
      </div>

      {/* Slot Trend */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">{t.chartSlot}</h3>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.slot_trend || []}>
              <CartesianGrid {...MES_CHART_DEFAULTS.gridProps} />
              <XAxis dataKey="label" tick={MES_CHART_SEMANTIC.axisTickSmall} tickFormatter={(v) => String(v).split('-')[0]} interval={1} />
              <YAxis tick={MES_CHART_SEMANTIC.axisTickSmall} unit="%" />
              <Tooltip formatter={(val, _name, props) => [`${val}% (${props.payload.defects}/${props.payload.qty})`, t.defectPct]} />
              <Bar dataKey="pct" fill={MES_CHART_PALETTE[3]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
