import React, { useState } from 'react';
import {
  X, HelpCircle, Download, Upload, History, ShieldCheck, CheckSquare, ExternalLink
} from 'lucide-react';

const TABS = [
  { key: 'batch', label: '1. อัปโหลดหลายไฟล์ (Batch)', icon: Upload },
  { key: 'history', label: '2. ประวัติ & กู้คืน (History)', icon: History },
  { key: 'safety', label: '3. ป้องกันหน้างานเปิดผิด', icon: ShieldCheck },
  { key: 'uat', label: '4. รายการตรวจรับ (UAT)', icon: CheckSquare },
];

const UAT_CASES = [
  { id: 'UAT-01', title: 'อัปโหลดหลายไฟล์ใหม่พร้อมกัน', role: 'Admin / QC', desc: 'ลากวางไฟล์ PDF ใหม่ 3 ไฟล์พร้อมกัน → ยืนยันนำเข้า → แสดงครบ 3 ไฟล์ สถานะ Rev.00' },
  { id: 'UAT-02', title: 'อัปโหลดทั้งโฟลเดอร์ย่อย', role: 'Admin / QC', desc: 'กด + อัปโหลดเอกสาร → เลือกทั้งโฟลเดอร์ → ระบบดึงไฟล์พร้อมป้ายเส้นทางโฟลเดอร์ย่อยอัตโนมัติ' },
  { id: 'UAT-03', title: 'Batch ตรวจจับไฟล์ซ้ำอัตโนมัติ', role: 'Admin / QC', desc: 'ลากวางไฟล์รุ่นใหม่ (เช่น -01.pdf) ที่รหัสตรงกับของเดิม → ระบบแสดงแถบสถานะ "พบไฟล์เดิม" และตั้งค่าเป็นอัปเดตเวอร์ชัน (Revise) อัตโนมัติ' },
  { id: 'UAT-04', title: 'สลับโหมดนำเข้าแยกเฉพาะไฟล์', role: 'Admin / QC', desc: 'เปลี่ยน dropdown ของ 1 ไฟล์เป็น "นำเข้าเป็นเอกสารใหม่" → เอกสารที่แยกจะถูกบันทึกเป็นรายการใหม่' },
  { id: 'UAT-05', title: 'Revise รายไฟล์ + ระบุ Rev / ECN', role: 'Admin / QC', desc: 'กด ⋮ → อัปเดตเวอร์ชัน → เลือกไฟล์ใหม่, Rev.02, หมายเหตุ ECN → ป้ายเปลี่ยนเป็น Rev.02 และแสดงป้าย ประวัติ (3)' },
  { id: 'UAT-06', title: 'ตรวจสอบประวัติเวอร์ชันย้อนหลัง (Version History)', role: 'Admin / QC', desc: 'คลิกป้าย ประวัติ (3) → แสดงรายการครบทุกฉบับ (Rev.02 ACTIVE, Rev.01 OBSOLETE, Rev.00 OBSOLETE) พร้อมข้อมูลผู้บันทึก' },
  { id: 'UAT-07', title: 'เปิดดูไฟล์ OBSOLETE พร้อมลายน้ำ', role: 'Admin / QC', desc: 'ในหน้าต่าง History กด "เปิดดู" ฉบับ OBSOLETE → แสดงแถบเตือนสีแดงและลายน้ำ OBSOLETE - DO NOT USE บน PDF' },
  { id: 'UAT-08', title: 'กู้คืนเวอร์ชันเก่า (Restore)', role: 'Admin / QC', desc: 'ในหน้าต่าง History กด "กู้คืน" ที่ Rev.01 → Rev.01 กลับมาเป็น ACTIVE และ Rev.02 เปลี่ยนสถานะเป็น OBSOLETE' },
  { id: 'UAT-09', title: 'จัดเก็บไฟล์ซ้ำเดิมเข้าคลัง Obsolete', role: 'Admin / QC', desc: 'กด ⋮ → เก็บเข้าคลังยกเลิก → เอกสารเดิมถูกซ่อนจากมุมมองทั่วไป และแสดงเมื่อผู้ดูแลเปิดปุ่ม "แสดงฉบับยกเลิก"' },
  { id: 'UAT-10', title: 'ควบคุมการแสดงผลเฉพาะฉบับปัจจุบัน (ACTIVE)', role: 'Operator', desc: 'เข้าสู่ระบบด้วยบัญชีผู้ใช้งานทั่วไป → ค้นหา Part แสดงเฉพาะฉบับ ACTIVE และปฏิเสธการเข้าถึง HTTP 403 หากเปิดลิงก์ OBSOLETE โดยตรง' },
  { id: 'UAT-11', title: 'เรียงลำดับ & ปุ่มคู่มือ/โหลด PDF', role: 'All Users', desc: 'สลับตัวเลือก อัปเดตล่าสุด / A → Z / Z → A และกด "คู่มือการใช้งาน" → เปิดอ่านและโหลด PDF ได้ถูกต้อง' },
  { id: 'UAT-12', title: 'ทางเข้าเดิม Redirect มาระบบใหม่', role: 'All Users', desc: 'เปิดลิงก์หน้า Document Center เดิม (documentCenterUI.php) → เบราว์เซอร์พาเข้า /Toolbox/#/documents อัตโนมัติ' },
];

export default function DocumentGuideModal({ isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('batch');

  if (!isOpen) return null;

  const baseUrl = import.meta.env.BASE_URL || '/';
  const pdfUrl = `${baseUrl}docs/DocumentCenter_UserGuide_UAT.pdf`;
  const imgBatch = `${baseUrl}images/doc_guide/img_01_batch_smart_upload.png`;
  const imgHistory = `${baseUrl}images/doc_guide/img_02_table_and_version_history.png`;
  const imgSafety = `${baseUrl}images/doc_guide/img_03_operator_vs_obsolete_watermark.png`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <HelpCircle size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                คู่มือการใช้งาน Document Center (มาตรฐาน ISO 9001:2015)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                คำแนะนำการนำเข้าหลายไฟล์, การควบคุมเวอร์ชันแบบไม่ลบไฟล์เก่า และตารางตรวจรับ UAT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-colors"
            >
              <Download size={14} />
              <span>เปิด / ดาวน์โหลดคู่มือ PDF (พร้อม UAT)</span>
              <ExternalLink size={12} />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="ปิดคู่มือ"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 overflow-x-auto shrink-0">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'batch' && (
            <>
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs">
                <ShieldCheck size={18} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <strong>หลักการควบคุมเอกสาร (ISO 9001:2015):</strong> การปรับปรุงเวอร์ชัน (Revise) หรือการจัดเก็บเป็นฉบับยกเลิก (Obsolete) จะเปลี่ยนสถานะเอกสารฉบับเดิมเป็น <strong>OBSOLETE</strong> เพื่อจัดเก็บในประวัติเวอร์ชัน (Version History) สำหรับการตรวจสอบย้อนหลังหรือกู้คืนโดยผู้ดูแลเอกสาร
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgBatch}
                  alt="Batch Smart Upload Guide"
                  className="w-full h-auto block"
                />
              </div>

              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <li>เปิดเข้าโฟลเดอร์ปลายทางแล้วกด <strong>+ อัปโหลดเอกสาร</strong> (แถบข้อมูล <strong>①</strong> แสดงหลักการควบคุมเวอร์ชันตามมาตรฐาน ISO 9001)</li>
                <li>ลากวาง Drawing / SOP หลายๆ ไฟล์พร้อมกัน กด <strong>เลือกไฟล์ (หลายไฟล์)</strong> หรือกด <strong>เลือกทั้งโฟลเดอร์</strong> เพื่อนำเข้าพร้อมโฟลเดอร์ย่อย (<strong>②</strong>)</li>
                <li>ระบบสแกนจับคู่รหัสเอกสารกับฉบับปัจจุบันในโฟลเดอร์โดยอัตโนมัติ (<strong>③</strong>) พร้อมกำหนดโหมด <strong>อัปเดตเวอร์ชัน (Revise)</strong></li>
                <li>เลือกดำเนินการแบบกลุ่มด้วยปุ่ม <strong>ใช้ Revise ทั้งหมดที่ซ้ำ</strong> หรือปรับตั้งค่าแยกเป็นรายไฟล์ (<strong>④</strong>)</li>
                <li>ระบุเลข <code>Rev.</code> หรือหมายเหตุ ECN (<strong>⑤</strong>) จากนั้นกด <strong>ยืนยันนำเข้า</strong></li>
              </ol>
            </>
          )}

          {activeTab === 'history' && (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgHistory}
                  alt="Table and Version History Guide"
                  className="w-full h-auto block"
                />
              </div>

              <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <li><strong>จัดเรียง &amp; ดูฉบับยกเลิก (①):</strong> เปลี่ยนการเรียงลำดับเป็น <code>ชื่อไฟล์ A → Z</code> เพื่อให้รหัสเอกสารเดียวกันเรียงต่อกัน และผู้ดูแลเอกสารสามารถเปิดดูรายการ <code>OBSOLETE</code> ได้</li>
                <li><strong>ตรวจสอบประวัติเวอร์ชัน (②):</strong> คลิกป้าย <code>ประวัติ (N)</code> หรือเมนู <code>⋮ → ประวัติเวอร์ชัน (History)</code> เพื่อเปิดดูหรือดาวน์โหลดฉบับก่อนหน้า</li>
                <li><strong>จัดระเบียบเอกสารฉบับเก่า (③):</strong> เลือก <code>⋮ → เก็บเข้าคลังยกเลิก (Obsolete)</code> เพื่อซ่อนฉบับเก่าออกจากมุมมองหน้างานโดยยังคงเก็บไฟล์ไว้ในประวัติอ้างอิง</li>
                <li><strong>กู้คืนเวอร์ชัน (④):</strong> กดปุ่ม <strong>กู้คืน</strong> ในหน้าต่าง History เพื่อนำฉบับก่อนหน้ากลับมาเป็นฉบับใช้งานปัจจุบัน (<code>ACTIVE</code>)</li>
              </ul>
            </>
          )}

          {activeTab === 'safety' && (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgSafety}
                  alt="Operator vs Obsolete Watermark Guide"
                  className="w-full h-auto block"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
                  <h4 className="font-bold text-emerald-800 dark:text-emerald-300 mb-1.5">
                    มุมมองพนักงานหน้างาน (Operator)
                  </h4>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    ค้นหาหรือเปิดโฟลเดอร์จะแสดง<strong>เฉพาะไฟล์สถานะ ACTIVE (ฉบับปัจจุบัน)</strong> เท่านั้น ไม่มีเอกสารฉบับยกเลิกแสดงปะปน และระบบจะปฏิเสธการเข้าถึงด้วย <code>HTTP 403 Access Denied</code> หากเปิดลิงก์เอกสาร <code>OBSOLETE</code> โดยตรง
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800">
                  <h4 className="font-bold text-rose-800 dark:text-rose-300 mb-1.5">
                    มุมมองผู้ดูแลเมื่อเปิดดูไฟล์ OBSOLETE
                  </h4>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    Admin / QC สามารถเปิดดูไฟล์ยกเลิกจากหน้าต่าง History เพื่อตรวจสอบย้อนหลังได้ โดยหน้าจอ Preview จะขึ้นแถบเตือนสีแดงและพ่น<strong>ลายน้ำ OBSOLETE - DO NOT USE</strong> ทับ PDF ทุกหน้าอัตโนมัติ
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === 'uat' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  รายการทดสอบมาตรฐาน <strong>12 กรณี (UAT Checklist)</strong> — สามารถพิมพ์ใบเซ็นตรวจรับฉบับเต็มได้จากปุ่ม <strong>เปิด / ดาวน์โหลดคู่มือ PDF</strong> ด้านบน
                </p>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 w-20">รหัส</th>
                      <th className="px-3 py-2.5 w-52">หัวข้อทดสอบ</th>
                      <th className="px-3 py-2.5 w-28">สิทธิ์ผู้ใช้</th>
                      <th className="px-3 py-2.5">ขั้นตอนและผลลัพธ์ที่คาดหวัง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {UAT_CASES.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono font-bold text-blue-600 dark:text-blue-400">{c.id}</td>
                        <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100">{c.title}</td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{c.role}</td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{c.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
          <span className="text-[11px] text-slate-400">
            ISO 9001:2015 Non-Destructive Revision Control • SNC MES
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-xs font-bold bg-slate-800 text-white hover:bg-slate-700 transition-colors cursor-pointer"
          >
            เข้าใจแล้ว / ปิดคู่มือ
          </button>
        </div>
      </div>
    </div>
  );
}
