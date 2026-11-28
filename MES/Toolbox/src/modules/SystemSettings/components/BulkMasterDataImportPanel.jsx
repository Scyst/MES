import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { systemSettingsApi } from '../../../shared/services/systemSettingsApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import {
  downloadItemRoutingWorkbook,
  downloadMachineMappingWorkbook,
  parseExcelFirstSheet,
} from '../utils/masterDataExcel';

/**
 * Reusable single-set Bulk Export / Dry-Run Preview / Commit Card.
 */
function ImportSetCard({
  title,
  subtitle,
  sheetName,
  onExport,
  onImport,
  columns,
}) {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [parsedRows, setParsedRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [previewData, setPreviewData] = useState(null);

  const handleExport = async () => {
    setExporting(true);
    try {
      await onExport();
      toast.success(`ส่งออกเทมเพลต ${title} (.xlsx) สำเร็จ`);
    } catch (err) {
      toast.error(err?.message || 'ส่งออกไฟล์ Excel ไม่สำเร็จ');
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileName(file.name);
    setValidating(true);
    setPreviewData(null);
    try {
      const rows = await parseExcelFirstSheet(file, sheetName);
      if (!rows.length) {
        toast.error('ไม่พบแถวข้อมูลในไฟล์ Excel ที่เลือก');
        return;
      }
      setParsedRows(rows);
      const res = await onImport(rows, true); // Dry-Run Preview
      setPreviewData(res?.data || null);
      if (res?.data?.error_count === 0) {
        toast.success(res?.message || 'ตรวจสอบ Dry-Run ผ่านทั้งหมด');
      } else {
        toast.warning(res?.message || 'พบข้อผิดพลาดบางแถว กรุณาตรวจสอบ');
      }
    } catch (err) {
      toast.error(err?.message || 'ไม่สามารถตรวจสอบไฟล์ Excel ได้');
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!parsedRows.length || !previewData?.can_commit) return;
    setCommitting(true);
    try {
      const res = await onImport(parsedRows, false);
      toast.success(res?.message || 'นำเข้าข้อมูลสำเร็จ');
      setPreviewData(null);
      setParsedRows([]);
      setFileName('');
    } catch (err) {
      toast.error(err?.message || 'นำเข้าข้อมูลไม่สำเร็จ');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            {title}
          </h3>
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'กำลังส่งออก...' : 'Export Template (.xlsx)'}
          </button>

          <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            {validating ? 'กำลังตรวจ Dry-Run...' : 'อัปโหลดไฟล์ (.xlsx)'}
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFileChange} disabled={validating || committing} />
          </label>
        </div>
      </div>

      {/* Dry-Run Preview Result */}
      {previewData && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">ไฟล์: {fileName}</span>
              <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 font-semibold">
                ทั้งหมด {previewData.total_rows} แถว
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                ผ่าน {previewData.valid_count}
              </span>
              <span className={`px-2 py-0.5 rounded-full font-semibold ${previewData.error_count > 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-600'}`}>
                ผิดพลาด {previewData.error_count}
              </span>
            </div>

            <button
              type="button"
              disabled={!previewData.can_commit || committing}
              onClick={handleCommit}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {committing ? 'กำลังบันทึก (Transaction)...' : 'ยืนยันบันทึกจริง'}
            </button>
          </div>

          {previewData.error_count > 0 && (
            <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>พบข้อผิดพลาด {previewData.error_count} แถว — ระบบปิดปุ่มยืนยันบันทึกจริงจนกว่าจะแก้ไขไฟล์ให้ผ่าน 100% (Atomic All-or-Nothing)</span>
            </div>
          )}

          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-[11px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th className="py-1.5 px-2">แถว</th>
                  {columns.map((c) => (
                    <th key={c.key} className="py-1.5 px-2">{c.label}</th>
                  ))}
                  <th className="py-1.5 px-2">ผลตรวจ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-700/60">
                {(previewData.preview || []).slice(0, 100).map((row) => (
                  <tr
                    key={row.row_no}
                    className={row.status === 'ERROR' ? 'bg-rose-50/70 dark:bg-rose-950/30' : ''}
                  >
                    <td className="py-1.5 px-2 font-mono">{row.row_no}</td>
                    {columns.map((c) => (
                      <td key={c.key} className="py-1.5 px-2 font-mono">{row[c.key] || '-'}</td>
                    ))}
                    <td className="py-1.5 px-2">
                      {row.status === 'VALID' ? (
                        <span className="text-emerald-600 font-semibold">ผ่าน</span>
                      ) : (
                        <span className="text-rose-600 font-semibold">{(row.errors || []).join('; ')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Phase 2 (P2-06): 2 Independent Bulk Master Data Export/Import Panels (.xlsx)
 */
export default function BulkMasterDataImportPanel({ onCommitted }) {
  return (
    <div className="space-y-4">
      <ImportSetCard
        title="ชุดที่ 1: Machine Mapping (PE_MACHINES ↔ WORK_CENTERS ↔ COST_CENTERS)"
        subtitle="ส่งออกรายชื่อเครื่องจักรทั้งหมดพร้อมชีตอ้างอิง Ref_WorkCenters และ Ref_CostCenters เพื่อให้ฝ่าย PE / ผลิต ผูกเครื่องจักรเข้ากับ Work Center และ Cost Center แบบแยกอิสระ"
        sheetName="Machine_Mapping"
        onExport={async () => {
          const res = await systemSettingsApi.exportMachineMapping();
          downloadMachineMappingWorkbook(res?.data || {});
        }}
        onImport={async (rows, dryRun) => {
          const res = await systemSettingsApi.importMachineMapping(rows, dryRun);
          if (!dryRun && onCommitted) onCommitted();
          return res;
        }}
        columns={[
          { key: 'machine_code', label: 'Machine Code' },
          { key: 'work_center_code', label: 'Work Center' },
          { key: 'cost_center_code', label: 'Cost Center' },
        ]}
      />

      <ImportSetCard
        title="ชุดที่ 2: Item Routing Mapping (MANUFACTURING_ROUTES ↔ WORK_CENTERS / issue_location)"
        subtitle="ส่งออกรายการ Routing ทั้งหมด (item_id, line, model, operation_seq, work_center_code, default_machine_code, issue_location_code, setup/cycle time) พร้อมชีตอ้างอิง เพื่อให้ฝ่ายวางแผน (PC/IE) นำเข้าแยกอิสระได้ทันที"
        sheetName="Item_Routing"
        onExport={async () => {
          const res = await systemSettingsApi.exportItemRouting();
          downloadItemRoutingWorkbook(res?.data || {});
        }}
        onImport={async (rows, dryRun) => {
          const res = await systemSettingsApi.importItemRouting(rows, dryRun);
          if (!dryRun && onCommitted) onCommitted();
          return res;
        }}
        columns={[
          { key: 'sap_no', label: 'SAP No' },
          { key: 'line', label: 'Line' },
          { key: 'operation_seq', label: 'Op Seq' },
          { key: 'work_center_code', label: 'Work Center' },
          { key: 'default_machine_code', label: 'Default Machine' },
          { key: 'issue_location_code', label: 'Issue Loc' },
        ]}
      />
    </div>
  );
}
