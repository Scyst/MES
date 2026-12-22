import React, { useState, useRef } from 'react';
import { X, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, AlertCircle, Save } from 'lucide-react';
import * as XLSX from 'xlsx';
import { systemSettingsApi } from '../../../shared/services/systemSettingsApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';

export default function ItemImportModal({ isOpen, onClose, onSuccess }) {
  const [file, setFile] = useState(null);
  const [previewRows, setPreviewRows] = useState([]);
  const [stats, setStats] = useState({ total: 0, valid: 0, invalid: 0 });
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  const { showToast } = useToast();

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) parseExcel(selected);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) parseExcel(dropped);
  };

  const pickCell = (row, keys) => {
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(row, key)) {
        const val = row[key];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return val;
        }
      }
    }
    return undefined;
  };

  const parseOptionalNum = (val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    const cleaned = String(val).replace(/,/g, '').trim();
    if (!cleaned || cleaned.startsWith('#')) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  };

  const parseOptionalActive = (val) => {
    if (val === undefined || val === null) return null;
    const s = String(val).trim().toLowerCase();
    if (!s) return null;
    if (['0', 'no', 'false', 'inactive'].includes(s)) return 0;
    if (['1', 'yes', 'true', 'active'].includes(s)) return 1;
    return null;
  };

  const parseExcel = (f) => {
    setFile(f);
    setLoading(true);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buf = evt.target.result;
        const wb = XLSX.read(buf, { type: 'array' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { defval: '' });

        let validCount = 0;
        let invalidCount = 0;

        const normalized = data.map((row) => {
          const sapNo = String(pickCell(row, ['SAP No.', 'SAP No', 'sap_no', 'SAP_NO']) ?? '').trim();
          const partNo = pickCell(row, ['Part No.', 'Part No', 'part_no']);
          const sku = pickCell(row, ['Customer SKU', 'SKU', 'sku']);
          const barcode = pickCell(row, ['Barcode', 'barcode']);
          const desc = pickCell(row, ['Description', 'part_description', 'Part Description']);
          const rawType = pickCell(row, ['Material Type', 'Type', 'material_type']);
          const rawSubType = pickCell(row, ['Sub Type', 'Sub-Type', 'Group', 'Material Sub Type', 'material_sub_type']);
          const invType = pickCell(row, ['Invoice Product Type', 'invoice_product_type']);
          const invDesc = pickCell(row, ['Invoice Description', 'invoice_description']);
          const rawUnit = pickCell(row, ['Unit', 'unit', 'UOM', 'uom', 'หน่วย']);
          const rawPackUnit = pickCell(row, ['Pack Unit', 'pack_unit', 'หน่วยรับเข้า']);
          const rawConvRate = parseOptionalNum(pickCell(row, ['Conversion Rate', 'conversion_rate', 'ตัวคูณแปลงหน่วย']));

          const isValid = !!sapNo;
          if (isValid) validCount++;
          else invalidCount++;

          return {
            sap_no: sapNo,
            part_no: partNo !== undefined ? String(partNo).trim() : null,
            sku: sku !== undefined ? String(sku).trim() : null,
            barcode: barcode !== undefined ? String(barcode).trim() : null,
            unit: rawUnit !== undefined ? String(rawUnit).trim().toUpperCase() : null,
            pack_unit: rawPackUnit !== undefined ? String(rawPackUnit).trim().toUpperCase() : null,
            conversion_rate: rawConvRate,
            part_description: desc !== undefined ? String(desc).trim() : null,
            material_type: rawType !== undefined ? String(rawType).trim().toUpperCase() : null,
            material_sub_type: rawSubType !== undefined ? String(rawSubType).trim().toUpperCase() : null,
            planned_output: parseOptionalNum(pickCell(row, ['Planned Output', 'UPH', 'planned_output'])),
            min_stock: parseOptionalNum(pickCell(row, ['Min Stock', 'min_stock'])),
            max_stock: parseOptionalNum(pickCell(row, ['Max Stock', 'max_stock'])),
            is_active: parseOptionalActive(pickCell(row, ['Is Active', 'Status', 'is_active', 'Is_Active'])),
            ctn: parseOptionalNum(pickCell(row, ['CTN', 'ctn'])),
            net_weight: parseOptionalNum(pickCell(row, ['Net Weight', 'net_weight'])),
            gross_weight: parseOptionalNum(pickCell(row, ['Gross Weight', 'gross_weight'])),
            cbm: parseOptionalNum(pickCell(row, ['CBM', 'cbm'])),
            invoice_product_type: invType !== undefined ? String(invType).trim() : null,
            invoice_description: invDesc !== undefined ? String(invDesc).trim() : null,
            StandardPrice: parseOptionalNum(pickCell(row, ['Standard Price', 'Price THB', 'StandardPrice'])),
            Price_USD: parseOptionalNum(pickCell(row, ['Price USD', 'Price_USD'])),
            Cost_RM: parseOptionalNum(pickCell(row, ['Cost RM', 'Cost_RM'])),
            Cost_PKG: parseOptionalNum(pickCell(row, ['Cost PKG', 'Cost_PKG'])),
            Cost_SUB: parseOptionalNum(pickCell(row, ['Cost SUB', 'Cost_SUB'])),
            Cost_DL: parseOptionalNum(pickCell(row, ['Cost DL', 'Cost_DL'])),
            Cost_OH_Machine: parseOptionalNum(pickCell(row, ['OH Machine', 'Cost OH Mach', 'Cost_OH_Machine'])),
            Cost_OH_Utilities: parseOptionalNum(pickCell(row, ['OH Utilities', 'Cost OH Util', 'Cost_OH_Utilities'])),
            Cost_OH_Indirect: parseOptionalNum(pickCell(row, ['OH Indirect', 'Cost OH Ind', 'Cost_OH_Indirect'])),
            Cost_OH_Staff: parseOptionalNum(pickCell(row, ['OH Staff', 'Cost OH Staff', 'Cost_OH_Staff'])),
            Cost_OH_Accessory: parseOptionalNum(pickCell(row, ['OH Accessory', 'Cost OH Acc', 'Cost_OH_Accessory'])),
            Cost_OH_Others: parseOptionalNum(pickCell(row, ['OH Others', 'Cost OH Other', 'Cost_OH_Others'])),
            _isValid: isValid,
          };
        });

        setPreviewRows(normalized);
        setStats({
          total: normalized.length,
          valid: validCount,
          invalid: invalidCount,
        });
      } catch (err) {
        showToast('ไม่สามารถอ่านไฟล์ Excel ได้: ' + err.message, 'error');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsArrayBuffer(f);
  };

  const handleConfirmImport = async () => {
    const validItems = previewRows
      .filter((r) => r._isValid)
      .map(({ _isValid, ...payload }) => payload);
    if (validItems.length === 0) {
      showToast('ไม่มีรายการข้อมูลที่ถูกต้องสำหรับการนำเข้า', 'warning');
      return;
    }

    setImporting(true);
    try {
      const res = await systemSettingsApi.bulkImportItems(validItems);
      if (res && res.success) {
        showToast(res.message || `นำเข้าสำเร็จ ${validItems.length} รายการ`, 'success');
        onSuccess?.();
        onClose();
      } else {
        showToast(res?.message || 'การนำเข้าล้มเหลว', 'error');
      }
    } catch (err) {
      showToast('เกิดข้อผิดพลาดในการนำเข้า: ' + err.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-emerald-900 text-white">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold">Import Item Master & Costing (Excel)</h3>
              <p className="text-xs text-emerald-200">
                นำเข้าข้อมูลและต้นทุนมาตรฐานด้วยไฟล์ Excel (.xlsx, .xls)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-emerald-300 hover:text-white hover:bg-emerald-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload Zone / Dropzone */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {!file ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-400 rounded-2xl p-8 text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-850"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                ลากไฟล์ Excel มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์
              </p>
              <p className="text-xs text-slate-400 mt-1">รองรับไฟล์ .xlsx หรือ .xls (คอลัมน์: SAP No., Part No., Description, Type, UPH, Standard Price)</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File bar & Stats */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{file.name}</p>
                    <p className="text-xs text-slate-400">{(file.size / 1024).toFixed(1)} KB</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="px-3 py-1 bg-white dark:bg-slate-700 rounded-lg font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600">
                    ทั้งหมด: {stats.total} รายการ
                  </span>
                  <span className="px-3 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg font-semibold border border-emerald-200 dark:border-emerald-800">
                    พร้อมนำเข้า: {stats.valid}
                  </span>
                  {stats.invalid > 0 && (
                    <span className="px-3 py-1 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-lg font-semibold border border-rose-200 dark:border-rose-800">
                      ไม่สมบูรณ์: {stats.invalid}
                    </span>
                  )}
                  <button
                    onClick={() => {
                      setFile(null);
                      setPreviewRows([]);
                    }}
                    className="text-xs text-slate-500 hover:text-rose-600 underline"
                  >
                    เปลี่ยนไฟล์
                  </button>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[350px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">SAP No.</th>
                      <th className="py-2.5 px-3 font-semibold">Part No.</th>
                      <th className="py-2.5 px-3 font-semibold">Description</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Type</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Std Price (THB)</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {previewRows.slice(0, 100).map((row, idx) => (
                      <tr
                        key={idx}
                        className={
                          row._isValid
                            ? 'hover:bg-slate-50 dark:hover:bg-slate-850'
                            : 'bg-rose-50/50 dark:bg-rose-950/20'
                        }
                      >
                        <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-white">
                          {row.sap_no || <span className="text-rose-500">Missing SAP No.</span>}
                        </td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{row.part_no || '-'}</td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[200px]">
                          {row.part_description || '-'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {row.material_type || '-'}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {row.StandardPrice != null
                            ? Number(row.StandardPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })
                            : '-'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {row._isValid ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 inline" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-rose-500 inline" />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {previewRows.length > 100 && (
                <p className="text-xs text-center text-slate-400">
                  แสดงตัวอย่าง 100 รายการแรก จากทั้งหมด {previewRows.length} รายการ
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Smart Update: ระบบจะอัปเดตข้อมูลเดิมและสร้างรายการใหม่โดยไม่ลบค่าว่าง
          </p>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 rounded-xl border border-slate-200 dark:border-slate-600 transition-colors"
            >
              ยกเลิก
            </button>
            <button
              onClick={handleConfirmImport}
              disabled={importing || !file || stats.valid === 0}
              className="flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {importing ? 'กำลังนำเข้าข้อมูล...' : `ยืนยันนำเข้า (${stats.valid} รายการ)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

