import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Upload, Save, FileText } from 'lucide-react';
import { iqsProcessApi, resolveIqsDrawingUrl, resolveDocCenterUrl } from '../../../shared/services/iqsProcessApi';

const DEFAULT_DOC_BY_PROCESS = {
  PAINT: 'IQS-OTI-PNT-001',
  SPOT: 'IQS-OLY-001',
  BENDING: 'IQS-OLY-002',
  PRESS: 'IQS-OLY-003',
};

const DEFAULT_MODE_BY_PROCESS = {
  PAINT: 'PAINT_12',
  SPOT: 'HOURLY_13',
  BENDING: 'LOT_11',
  PRESS: 'LOT_11',
};

const EMPTY_SPEC_ROW = {
  group_name: 'APPEARANCE',
  item_no: '1',
  spec_label: '',
  limit_text: 'ต้องไม่มี',
  tool_name: 'VISUAL',
  input_type: 'PASS_FAIL',
  min_val: '',
  max_val: '',
  is_ctq: false,
};

export default function IqsProcessTemplateModal({
  open,
  processCode = 'SPOT',
  initialTemplate = null,
  fgModels = [],
  machines = [],
  drawings = [],
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    template_id: 0,
    process_code: processCode,
    sampling_mode: DEFAULT_MODE_BY_PROCESS[processCode] || 'HOURLY_13',
    doc_no: DEFAULT_DOC_BY_PROCESS[processCode] || 'IQS-OLY-001',
    fg_item_id: '',
    model_no: '',
    part_item_id: '',
    part_code: '',
    part_name: '',
    part_nos: '',
    dwg_no: '',
    document_id: '',
    drawing_image_path: '',
    drawing_note: '',
    default_machine_id: '',
  });
  const [specItems, setSpecItems] = useState([{ ...EMPTY_SPEC_ROW }]);
  const [bomParts, setBomParts] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (initialTemplate) {
      setForm({
        template_id: initialTemplate.template_id || 0,
        process_code: initialTemplate.process_code || processCode,
        sampling_mode: initialTemplate.sampling_mode || DEFAULT_MODE_BY_PROCESS[initialTemplate.process_code || processCode] || 'HOURLY_13',
        doc_no: initialTemplate.doc_no || DEFAULT_DOC_BY_PROCESS[processCode] || 'IQS-OLY-001',
        fg_item_id: initialTemplate.fg_item_id ? String(initialTemplate.fg_item_id) : '',
        model_no: initialTemplate.model_no || '',
        part_item_id: initialTemplate.part_item_id ? String(initialTemplate.part_item_id) : '',
        part_code: initialTemplate.part_code || '',
        part_name: initialTemplate.part_name || '',
        part_nos: initialTemplate.part_nos || '',
        dwg_no: initialTemplate.dwg_no || '',
        document_id: initialTemplate.document_id ? String(initialTemplate.document_id) : '',
        drawing_image_path: initialTemplate.drawing_image_path || '',
        drawing_note: initialTemplate.drawing_note || '',
        default_machine_id: initialTemplate.default_machine_id ? String(initialTemplate.default_machine_id) : '',
      });
      setSpecItems(
        (initialTemplate.spec_items || []).length > 0
          ? initialTemplate.spec_items.map((sp) => ({
              ...sp,
              min_val: sp.min_val ?? '',
              max_val: sp.max_val ?? '',
              is_ctq: Boolean(sp.is_ctq),
            }))
          : [{ ...EMPTY_SPEC_ROW }]
      );
    } else {
      setForm({
        template_id: 0,
        process_code: processCode,
        sampling_mode: DEFAULT_MODE_BY_PROCESS[processCode] || 'HOURLY_13',
        doc_no: DEFAULT_DOC_BY_PROCESS[processCode] || 'IQS-OLY-001',
        fg_item_id: '',
        model_no: '',
        part_item_id: '',
        part_code: '',
        part_name: '',
        part_nos: '',
        dwg_no: '',
        document_id: '',
        drawing_image_path: '',
        drawing_note: '',
        default_machine_id: '',
      });
      setSpecItems([{ ...EMPTY_SPEC_ROW }]);
    }
  }, [open, initialTemplate, processCode]);

  useEffect(() => {
    if (!open || !form.fg_item_id) {
      setBomParts([]);
      return;
    }
    let cancelled = false;
    iqsProcessApi.getBomParts(Number(form.fg_item_id)).then((res) => {
      if (!cancelled && res?.success) {
        setBomParts(res.data?.parts || []);
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, form.fg_item_id]);

  if (!open) return null;

  const handleSelectFg = (fgIdStr) => {
    const found = fgModels.find((m) => String(m.item_id) === fgIdStr);
    setForm((prev) => ({
      ...prev,
      fg_item_id: fgIdStr,
      model_no: found ? found.part_no : prev.model_no,
    }));
  };

  const handlePickBomPart = (part) => {
    setForm((prev) => ({
      ...prev,
      part_item_id: String(part.item_id),
      part_code: prev.part_code || `${prev.model_no || 'PART'}-${part.part_no}`,
      part_name: prev.part_name || part.part_description || part.part_no,
      part_nos: prev.part_nos ? `${prev.part_nos}, ${part.part_no}` : part.part_no,
    }));
  };

  const handleUploadDrawing = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const res = await iqsProcessApi.uploadDrawing(file, form.template_id);
      if (res?.success && res?.data?.file_name) {
        setForm((prev) => ({ ...prev, drawing_image_path: res.data.file_name }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'อัปโหลดรูป Drawing ไม่สำเร็จ');
    } finally {
      setUploading(false);
    }
  };

  const updateSpecRow = (idx, field, val) => {
    setSpecItems((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const addSpecRow = () => {
    setSpecItems((prev) => {
      const last = prev[prev.length - 1] || EMPTY_SPEC_ROW;
      return [
        ...prev,
        {
          ...EMPTY_SPEC_ROW,
          group_name: last.group_name || 'APPEARANCE',
          item_no: String(prev.length + 1),
          tool_name: last.tool_name || 'VISUAL',
          input_type: last.input_type || 'PASS_FAIL',
        },
      ];
    });
  };

  const removeSpecRow = (idx) => {
    setSpecItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const validSpecs = specItems.filter((s) => s.spec_label.trim() !== '');
      if (!validSpecs.length) {
        setErrorMsg('กรุณากรอกชื่อหัวข้อตรวจอย่างน้อย 1 รายการ');
        setSaving(false);
        return;
      }
      const res = await iqsProcessApi.saveTemplate({
        ...form,
        fg_item_id: form.fg_item_id ? Number(form.fg_item_id) : null,
        part_item_id: form.part_item_id ? Number(form.part_item_id) : null,
        document_id: form.document_id ? Number(form.document_id) : null,
        default_machine_id: form.default_machine_id ? Number(form.default_machine_id) : null,
        spec_items: validSpecs,
      });
      if (res?.success && res?.data?.template) {
        onSaved?.(res.data.template);
        onClose?.();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'บันทึก Template ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {form.template_id ? 'แก้ไข Template ใบตรวจ Process' : 'สร้าง Template ใบตรวจ Process ใหม่'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-500 hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* System Settings Mapping Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Process</label>
              <select
                value={form.process_code}
                onChange={(e) => {
                  const pc = e.target.value;
                  setForm((p) => ({
                    ...p,
                    process_code: pc,
                    sampling_mode: p.template_id ? p.sampling_mode : (DEFAULT_MODE_BY_PROCESS[pc] || 'HOURLY_13'),
                  }));
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold"
              >
                <option value="PAINT">PAINT</option>
                <option value="SPOT">SPOT</option>
                <option value="BENDING">BENDING</option>
                <option value="PRESS">PRESS</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">รูปแบบช่องตรวจ</label>
              <select
                value={form.sampling_mode}
                onChange={(e) => setForm((p) => ({ ...p, sampling_mode: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="HOURLY_13">รายชั่วโมง 13 ช่อง (SPOT)</option>
                <option value="LOT_11">หัว-กลาง-ท้าย 11 ช่อง (Bend/Press)</option>
                <option value="PAINT_12">First + รายชั่วโมง 12 ช่อง (Paint)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">เลขที่เอกสาร (Doc No.)</label>
              <input
                type="text"
                value={form.doc_no}
                onChange={(e) => setForm((p) => ({ ...p, doc_no: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">ดึง FG Model จาก System Settings</label>
              <select
                value={form.fg_item_id}
                onChange={(e) => handleSelectFg(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">-- เลือก FG Model --</option>
                {fgModels.map((m) => (
                  <option key={m.item_id} value={m.item_id}>
                    {m.part_no} {m.sku ? `(${m.sku})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">ชื่อ Model # (แสดงบนใบ)</label>
              <input
                type="text"
                required
                value={form.model_no}
                onChange={(e) => setForm((p) => ({ ...p, model_no: e.target.value }))}
                placeholder="เช่น CH-2607"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          {/* BOM Quick Picker */}
          {bomParts.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                คลิกเลือก Part จาก BOM ({bomParts.length} รายการ) เพื่อเติมข้อมูลอัตโนมัติ:
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {bomParts.map((bp) => (
                  <button
                    key={bp.item_id}
                    type="button"
                    onClick={() => handlePickBomPart(bp)}
                    className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:border-blue-500 text-xs text-left"
                  >
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{bp.part_no}</span>
                    <span className="text-slate-500 dark:text-slate-400 ml-1">({bp.material_type})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Part Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">รหัส Template (Part Code)</label>
              <input
                type="text"
                required
                value={form.part_code}
                onChange={(e) => setForm((p) => ({ ...p, part_code: e.target.value }))}
                placeholder="CH-2607-LARGE-DRW"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">ชื่อชิ้นส่วน (Part Name)</label>
              <input
                type="text"
                required
                value={form.part_name}
                onChange={(e) => setForm((p) => ({ ...p, part_name: e.target.value }))}
                placeholder="Large drawer assembly"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Part No. ที่เกี่ยวข้อง</label>
              <input
                type="text"
                value={form.part_nos}
                onChange={(e) => setForm((p) => ({ ...p, part_nos: e.target.value }))}
                placeholder="P002744, P002745"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">เครื่องจักรตั้งต้น (PE_MACHINES)</label>
              <select
                value={form.default_machine_id}
                onChange={(e) => setForm((p) => ({ ...p, default_machine_id: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">-- ไม่ระบุ --</option>
                {machines.map((mc) => (
                  <option key={mc.machine_id} value={mc.machine_id}>
                    {mc.machine_code} — {mc.machine_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Drawing Link (Document Center + Upload) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">DWG No.</label>
              <input
                type="text"
                value={form.dwg_no}
                onChange={(e) => setForm((p) => ({ ...p, dwg_no: e.target.value }))}
                placeholder="U000432"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">ผูกไฟล์จาก Document Center</label>
              <div className="flex gap-1.5">
                <select
                  value={form.document_id}
                  onChange={(e) => setForm((p) => ({ ...p, document_id: e.target.value }))}
                  className="flex-1 min-w-0 h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">-- เลือกไฟล์ Drawing / IQS --</option>
                  {drawings.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.category}] {d.file_name}
                    </option>
                  ))}
                </select>
                {form.document_id && (
                  <a
                    href={resolveDocCenterUrl(form.document_id)}
                    target="_blank"
                    rel="noreferrer"
                    className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white dark:bg-slate-800 flex items-center justify-center text-blue-600"
                    title="เปิดไฟล์"
                  >
                    <FileText size={15} />
                  </a>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">อัปโหลดรูปภาพ Drawing (PNG/JPG)</label>
              <label className="h-10 px-3 rounded-lg border border-dashed border-blue-400 bg-white dark:bg-slate-900 flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 cursor-pointer hover:bg-blue-50">
                <Upload size={14} />
                <span>{uploading ? 'กำลังอัปโหลด...' : form.drawing_image_path ? 'เปลี่ยนรูป Drawing' : 'เลือกรูป Drawing'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadDrawing} />
              </label>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-500 mb-1">คำอธิบาย Drawing / หมายเหตุจุดวัด</label>
              <input
                type="text"
                value={form.drawing_note}
                onChange={(e) => setForm((p) => ({ ...p, drawing_note: e.target.value }))}
                placeholder="เช่น A, B วัดปีกด้วย Vernier ค่า 10.5 ± 1 มม."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            {form.drawing_image_path && (
              <div className="sm:col-span-3">
                <img
                  src={resolveIqsDrawingUrl(form.drawing_image_path)}
                  alt="Drawing preview"
                  className="max-h-36 rounded-lg border border-slate-300 bg-white object-contain"
                />
              </div>
            )}
          </div>

          {/* Spec Items Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                หัวข้อตรวจสอบและ Spec Min–Max ({specItems.length} รายการ)
              </h3>
              <button
                type="button"
                onClick={addSpecRow}
                className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center gap-1"
              >
                <Plus size={14} />
                <span>เพิ่มหัวข้อ</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                  <tr>
                    <th className="p-2 w-36">กลุ่ม</th>
                    <th className="p-2 w-16">ข้อ</th>
                    <th className="p-2 min-w-[160px]">ข้อกำหนด (SPEC)</th>
                    <th className="p-2 w-28">ขีดจำกัด (LIMIT)</th>
                    <th className="p-2 w-28">เครื่องมือ</th>
                    <th className="p-2 w-28">ชนิดค่า</th>
                    <th className="p-2 w-20">Min</th>
                    <th className="p-2 w-20">Max</th>
                    <th className="p-2 w-14 text-center">★ CTQ</th>
                    <th className="p-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {specItems.map((row, idx) => (
                    <tr key={row.spec_id || `new-${idx}`}>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.group_name}
                          onChange={(e) => updateSpecRow(idx, 'group_name', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.item_no}
                          onChange={(e) => updateSpecRow(idx, 'item_no', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          required
                          value={row.spec_label}
                          onChange={(e) => updateSpecRow(idx, 'spec_label', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.limit_text}
                          onChange={(e) => updateSpecRow(idx, 'limit_text', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.tool_name}
                          onChange={(e) => updateSpecRow(idx, 'tool_name', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                      </td>
                      <td className="p-1.5">
                        <select
                          value={row.input_type}
                          onChange={(e) => updateSpecRow(idx, 'input_type', e.target.value)}
                          className="w-full h-8 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        >
                          <option value="PASS_FAIL">ผ่าน/ไม่ผ่าน</option>
                          <option value="NUMBER">ตัวเลข Min-Max</option>
                          <option value="TEXT">ข้อความ</option>
                        </select>
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="any"
                          disabled={row.input_type !== 'NUMBER'}
                          value={row.min_val}
                          onChange={(e) => updateSpecRow(idx, 'min_val', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono disabled:opacity-40"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          step="any"
                          disabled={row.input_type !== 'NUMBER'}
                          value={row.max_val}
                          onChange={(e) => updateSpecRow(idx, 'max_val', e.target.value)}
                          className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono disabled:opacity-40"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(row.is_ctq)}
                          onChange={(e) => updateSpecRow(idx, 'is_ctq', e.target.checked)}
                          title="จุด CTQ (แจ้งเตือนหยุดไลน์เมื่อหลุดสเปก)"
                          className="w-4 h-4 accent-rose-600"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => removeSpecRow(idx)}
                          className="w-7 h-7 rounded text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {errorMsg && <p className="text-xs text-rose-600 font-medium">{errorMsg}</p>}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save size={15} />
            <span>{saving ? 'กำลังบันทึก...' : 'บันทึก Template'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
