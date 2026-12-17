import React, { useState, useMemo } from 'react';
import { Plus, Pencil, Search, Check, X } from 'lucide-react';
import { iqsApi } from '../../../shared/services/iqsApi';
import { IQS_TEXT, LINE_META } from '../utils/iqsI18n';

const EMPTY_FORM = {
  defect_code: '',
  name_th: '',
  name_zh: '',
  name_en: '',
  sort_order: 0,
  is_active: true,
};

export default function IqsDefectMasterTab({ lineCode, lang = 'th', defectCodes = [], onUpdated }) {
  const t = IQS_TEXT[lang] || IQS_TEXT.th;
  const lineMeta = LINE_META[lineCode] || LINE_META.ASSEMBLY;

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return defectCodes;
    return defectCodes.filter((c) =>
      c.defect_code.toLowerCase().includes(q) ||
      c.name_th.toLowerCase().includes(q) ||
      c.name_zh.toLowerCase().includes(q) ||
      c.name_en.toLowerCase().includes(q)
    );
  }, [defectCodes, query]);

  const openAdd = () => {
    setErrorMsg('');
    setEditing({ ...EMPTY_FORM, isNew: true, sort_order: defectCodes.length + 1 });
  };

  const openEdit = (item) => {
    setErrorMsg('');
    setEditing({ ...item, isNew: false });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await iqsApi.saveDefectCode({
        line_code: lineCode,
        defect_code: editing.defect_code.trim(),
        name_th: editing.name_th.trim(),
        name_zh: editing.name_zh.trim(),
        name_en: editing.name_en.trim(),
        sort_order: Number(editing.sort_order || 0),
        is_active: editing.is_active ? 1 : 0,
      });
      if (res?.success) {
        onUpdated?.(res.data?.defect_codes || []);
        setEditing(null);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'บันทึกรหัสไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {t.masterTitle} · {lineMeta.label[lang] || lineMeta.label.th}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
          <div className="relative min-w-[240px] max-w-sm flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchDefectPh}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus size={16} />
            <span>{t.masterAdd}</span>
          </button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-slate-800 rounded-xl border-2 border-blue-500/40 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{t.masterCode}</label>
              <input
                type="text"
                required
                maxLength={10}
                disabled={!editing.isNew}
                value={editing.defect_code}
                onChange={(e) => setEditing((prev) => ({ ...prev, defect_code: e.target.value }))}
                placeholder="47"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm disabled:opacity-60"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">{t.masterTh}</label>
              <input
                type="text"
                required
                value={editing.name_th}
                onChange={(e) => setEditing((prev) => ({ ...prev, name_th: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">{t.masterZh}</label>
              <input
                type="text"
                required
                value={editing.name_zh}
                onChange={(e) => setEditing((prev) => ({ ...prev, name_zh: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Sort Order</label>
              <input
                type="number"
                value={editing.sort_order}
                onChange={(e) => setEditing((prev) => ({ ...prev, sort_order: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-500 mb-1">{t.masterEn}</label>
              <input
                type="text"
                required
                value={editing.name_en}
                onChange={(e) => setEditing((prev) => ({ ...prev, name_en: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div className="md:col-span-2 flex items-end gap-2">
              <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_active)}
                  onChange={(e) => setEditing((prev) => ({ ...prev, is_active: e.target.checked }))}
                />
                <span>{t.masterActive}</span>
              </label>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 h-10 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1"
              >
                <Check size={15} />
                <span>{t.masterSave}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-sm flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>
          </div>
          {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
        </form>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        {/* Mobile Card List (Full width, prevents column cramping) */}
        <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-700">
          {filtered.map((item) => (
            <div key={item.defect_id} className="p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold text-slate-900 dark:text-white shrink-0">
                    {item.defect_code}
                  </span>
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${item.is_active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'}`}>
                    {item.is_active ? t.masterActive : t.masterInactive}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-600 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 shrink-0"
                >
                  <Pencil size={12} />
                  <span>{t.masterEdit}</span>
                </button>
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                {item.name_th}
              </div>
              {item.name_zh && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {item.name_zh}
                </div>
              )}
              {item.name_en && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {item.name_en}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Desktop Table (Unchanged) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 w-20">{t.masterCode}</th>
                <th className="px-4 py-2.5">{t.masterTh}</th>
                <th className="px-4 py-2.5 hidden md:table-cell">{t.masterZh}</th>
                <th className="px-4 py-2.5 hidden md:table-cell">{t.masterEn}</th>
                <th className="px-4 py-2.5 w-28">{t.masterStatus}</th>
                <th className="px-4 py-2.5 w-24 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filtered.map((item) => (
                <tr key={item.defect_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                  <td className="px-4 py-2.5 font-mono font-bold text-slate-800 dark:text-slate-100">{item.defect_code}</td>
                  <td className="px-4 py-2.5">
                    <div>{item.name_th}</div>
                    <div className="md:hidden text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.name_zh} · {item.name_en}</div>
                  </td>
                  <td className="px-4 py-2.5 hidden md:table-cell">{item.name_zh}</td>
                  <td className="px-4 py-2.5 hidden md:table-cell">{item.name_en}</td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${item.is_active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'}`}>
                      {item.is_active ? t.masterActive : t.masterInactive}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-600 text-xs hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      <Pencil size={12} />
                      <span>{t.masterEdit}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
