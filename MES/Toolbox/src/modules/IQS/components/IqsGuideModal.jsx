import React, { useState, useEffect } from 'react';
import {
  X, HelpCircle, Download, ClipboardCheck, Layers, AlertTriangle,
  QrCode, CheckSquare, ExternalLink, ShieldAlert
} from 'lucide-react';

const TABS = [
  { key: 'overview', label: '1. ภาพรวม & นับ Defect 100%', icon: ClipboardCheck },
  { key: 'paint', label: '2. Paint 2 โหมด (วัดความหนาสี)', icon: Layers },
  { key: 'process', label: '3. SPOT / Bending / Press (★ CTQ)', icon: AlertTriangle },
  { key: 'setup', label: '4. ตั้งค่าแม่แบบ, QR & มือถือ', icon: QrCode },
  { key: 'uat', label: '5. รายการตรวจรับ (UAT 12 ข้อ)', icon: CheckSquare },
];

const UAT_CASES = [
  { id: 'TC-01', title: 'เข้าสู่ระบบและสิทธิ์ผู้ใช้', role: 'All Users / QA', desc: 'Login ด้วยบัญชี Toolbox/MES เปิดหน้า /#/iqs (ไม่ต้องใช้ PIN 123456) ผู้ใช้ทุกคนลงข้อมูลและดูย้อนหลังได้; แท็บ "ตั้งค่า" แสดงเฉพาะ QA/QC/Supervisor/Manager/Admin' },
  { id: 'TC-02', title: 'แถบนำทาง 5 ไลน์ & 3 ภาษา', role: 'All Users', desc: 'กดสลับไลน์ Assembly → Paint → SPOT → Bending → Press และสลับภาษา ไทย / 中文 / EN — แถบหัว 2 ชั้นตำแหน่งคงที่ ไม่กระโดด' },
  { id: 'TC-03', title: 'Assembly: ลงข้อมูล & PO No.', role: 'Operator / QC', desc: 'กรอกหัวใบตรวจรวม PO No., ใส่ยอดตรวจ Quantity output, ค้นหา/แตะเพิ่ม Defect, ลองเปิดโหมด -1 → บันทึกอัตโนมัติ (Auto-Save) ครบถ้วน' },
  { id: 'TC-04', title: 'Assembly: Paper Preview & พิมพ์ PDF', role: 'QA / QC', desc: 'กด "ดูหน้ากระดาษ" สลับภาษา ไทย/จีน/อังกฤษ และกด "พิมพ์ PDF" → จัดทรงตรงฟอร์มมาตรฐาน แสดงช่อง PO No. ครบถ้วน' },
  { id: 'TC-05', title: 'Assembly: สถิติ & Export Excel', role: 'QA / QC', desc: 'เข้าแท็บ "สถิติและย้อนหลัง" ตรวจกราฟ Pareto, คอลัมน์ PO No. ในตารางประวัติ และกด Export Excel (Detail)' },
  { id: 'TC-06', title: 'Paint: สลับ 2 โหมดในแท็บเดียว', role: 'Operator / QC', desc: 'เข้าแท็บ Paint สลับระหว่าง "นับ Defect 100%" และ "วัดความหนาสี (Drawing)" → ข้อมูลแยกเก็บเป็นสัดส่วน ไม่ทับซ้อนกัน' },
  { id: 'TC-07', title: 'Paint (Drawing): 43 พาร์ท & Lab Test', role: 'Operator / QC', desc: 'กรอง Model (เช่น CH-5608, TC-4210), กรอก First Piece Lab Test (Code Color, Gloss, 5B, ΔE, Lot No.) และค่า A/B/C ในช่วง First + 08.00' },
  { id: 'TC-08', title: 'SPOT: Drawing PDF & ปุ่มลัด', role: 'Operator / QC', desc: 'เลือก CH-2607 · Large drawer assembly กด "ขยายภาพ Drawing", กด "ผ่านทั้งกลุ่ม" และ "ใช้ค่าเดิม" → เติมค่าเร็วและบันทึกได้' },
  { id: 'TC-09', title: 'Bending / Press: โหมดสุ่มล็อต LOT_11', role: 'Operator / QC', desc: 'เข้าแท็บ Bending และ Press → แสดงครบ 11 ช่องสุ่มตรวจ: HEAD 1–3, CTR 1–3, LAST 1–3, QC First, QC Last' },
  { id: 'TC-10', title: 'Bending / Press: แจ้งเตือน ★ CTQ', role: 'Operator / QC', desc: 'ในจุดที่มีป้ายแดง ★ CTQ ลองกรอกค่าวัดหลุดช่วง Min–Max → ขึ้นสถานะ NG สีแดง พร้อมแบนเนอร์แจ้งให้หยุดไลน์ผลิตทันทีและแจ้งหัวหน้างาน' },
  { id: 'TC-11', title: 'ตั้งค่าแม่แบบ & QR Sticker', role: 'QA / QC / Admin', desc: 'เข้าแท็บ "ตั้งค่า" สร้าง/แก้ไขแม่แบบ, เลือกโหมดช่วงเวลา, ติ๊ก ★ CTQ, กด "QR Sticker" และสแกนเปิดเข้าใบตรวจของพาร์ทนั้นทันที' },
  { id: 'TC-12', title: 'การแสดงผลบนมือถือ / แท็บเล็ต', role: 'All Users', desc: 'เปิดหน้าประวัติย้อนหลัง, ตั้งค่ารหัส Defect, ตั้งค่าแม่แบบ และ Paper Preview บนมือถือ (~390px) → การ์ดอ่านง่าย ข้อความไม่บีบซ้อน' },
];

export default function IqsGuideModal({ isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const baseUrl = import.meta.env.BASE_URL || '/';
  const pdfUrl = `${baseUrl}docs/IQS_UserGuide_UAT.pdf`;
  const imgOverview = `${baseUrl}images/iqs_guide/img_01_iqs_shell_and_tally.png`;
  const imgPaint = `${baseUrl}images/iqs_guide/img_02_iqs_paint_dual_mode.png`;
  const imgProcess = `${baseUrl}images/iqs_guide/img_03_iqs_process_ctq_drawing.png`;
  const imgSetup = `${baseUrl}images/iqs_guide/img_04_iqs_master_qr_mobile.png`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <HelpCircle size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                คู่มือการใช้งาน IQS Inspection (ครบ 5 ไลน์ผลิต)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                คำแนะนำการใช้งานทุกโหมด (Assembly, Paint, SPOT, Bending, Press), การตั้งค่าแม่แบบ/QR และรายการตรวจรับ UAT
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
          {activeTab === 'overview' && (
            <>
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs">
                <ClipboardCheck size={18} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                <div>
                  <strong>การเข้าใช้งานระบบ:</strong> ใช้ <strong>Username / Password ของ MES / Toolbox</strong> ของพนักงานแต่ละคนได้ทันที (ยกเลิก PIN 123456) พนักงานทุกคนสามารถลงข้อมูลและดูย้อนหลังได้ ส่วนแท็บ <strong>ตั้งค่า</strong> จะเปิดให้สิทธิ์ QA, QC, Supervisor, Manager และ Admin
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgOverview}
                  alt="IQS Unified Shell and 100% Defect Tally Guide"
                  className="w-full h-auto block"
                />
              </div>

              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <li><strong>แถบหัวแถวบน (①):</strong> แสดงชื่อระบบ เลขที่เอกสารประจำไลน์ และสถานะการบันทึกอัตโนมัติ (<code>Auto-Save</code>)</li>
                <li><strong>ปุ่มคู่มือ &amp; เปลี่ยนภาษา (②):</strong> เปิดคู่มือการใช้งานได้ตลอดเวลา และสลับภาษาได้ทั้ง <strong>ไทย / 中文 / EN</strong> ทั้งหน้าจอหลักและหน้ากระดาษ</li>
                <li><strong>แถบหัวแถวล่าง (③):</strong> ฝั่งซ้ายสลับโหมดงาน (<code>ลงข้อมูล</code> / <code>สถิติและย้อนหลัง</code> / <code>ตั้งค่า</code>) ฝั่งขวาเลือกทั้ง 5 ไลน์ผลิต (<code>Assembly</code> / <code>Paint</code> / <code>SPOT</code> / <code>Bending</code> / <code>Press</code>)</li>
                <li><strong>กรอก PO No. และเลือกช่วงเวลา (④):</strong> ระบุวันที่ กะ ใบที่ Model และเลขที่ <code>PO No.</code> (แสดงผลในหน้ากระดาษ PDF ประวัติ และ Excel)</li>
                <li><strong>นับ Defect 100% &amp; ออกเอกสาร (⑤):</strong> ใส่ยอดตรวจ <code>Quantity output</code> แตะการ์ดรหัส <code>01–55</code> เพื่อบวก +1 และกด <strong>ดูหน้ากระดาษ / พิมพ์ PDF / Export Excel</strong></li>
              </ol>
            </>
          )}

          {activeTab === 'paint' && (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgPaint}
                  alt="Paint Dual Mode and Thickness Inspection Guide"
                  className="w-full h-auto block"
                />
              </div>

              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <li><strong>สลับ 2 โหมดในแท็บ Paint (①):</strong> เลือกใช้ได้ทั้ง <strong>นับ Defect 100%</strong> (รายชั่วโมงเหมือน Assembly) และ <strong>วัดความหนาสี (Drawing)</strong> โดยข้อมูลแยกเก็บเป็นสัดส่วน</li>
                <li><strong>ตัวกรอง Model และ 43 พาร์ทจริง (②):</strong> เลือกกรองตาม Model ที่มีในฐานข้อมูล (<code>CH-4208</code>, <code>TC-4210</code>, <code>CH-5608</code>, <code>CH-2607</code>, <code>TC-2707</code>, <code>TC-5608</code>) เพื่อเลือกพาร์ทที่ต้องการตรวจ</li>
                <li><strong>First Piece Lab Test (③):</strong> บันทึกค่าทดสอบชิ้นแรก <code>Code Color</code>, <code>Gloss 85±5</code>, <code>Cross Cut 5B</code>, <code>Lab ΔE</code> และ <code>Lot No.</code></li>
                <li><strong>ช่วงเวลา PAINT_12 (④):</strong> บันทึกช่วง <code>First</code> และรายชั่วโมง (รวม 12 ช่อง) กรอกค่าความหนาสีจุด <code>A / B</code> (80–120 µm), <code>C</code> (60–120 µm) และ Visual 5 ข้อ ระบบคำนวณผล OK/NG ให้อัตโนมัติ</li>
              </ol>
            </>
          )}

          {activeTab === 'process' && (
            <>
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs">
                <ShieldAlert size={18} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div>
                  <strong>ข้อกำหนดจุด ★ CTQ (Bending &amp; Press):</strong> หากกรอกค่าวัดจริงหลุดช่วง <code>Min–Max</code> ในหัวข้อที่มีป้ายสีแดง <strong>★ CTQ</strong> ระบบจะขึ้นแบนเนอร์เตือนสีแดงทันที — ผู้ปฏิบัติงานต้อง<strong>หยุดไลน์ผลิตทันทีและแจ้งหัวหน้างานทราบ</strong>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgProcess}
                  alt="SPOT Bending Press Drawing and CTQ Alert Guide"
                  className="w-full h-auto block"
                />
              </div>

              <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <li><strong>Drawing Viewer (①):</strong> รองรับทั้งไฟล์ Drawing PDF จาก Document Center และภาพ Drawing ที่อัปโหลดเอง พร้อมปุ่ม<strong>ขยายภาพเต็มจอ</strong> และ<strong>เปิดใน Document Center</strong></li>
                <li><strong>ช่วงตรวจตามไลน์ (②):</strong> ไลน์ <code>SPOT</code> ใช้โหมด <code>HOURLY_13</code> (<code>START 1–2</code> + 11 ชม.) ส่วนไลน์ <code>Bending</code> และ <code>Press</code> ใช้โหมด <code>LOT_11</code> (<code>HEAD 1–3</code>, <code>CTR 1–3</code>, <code>LAST 1–3</code>, <code>QC First</code>, <code>QC Last</code>)</li>
                <li><strong>ปุ่มลัดช่วยคีย์เร็ว (③):</strong> ใช้ปุ่ม <strong>ผ่านทั้งกลุ่ม</strong> เพื่อติ๊กผ่านหัวข้อ Visual ทั้งหมวด หรือกด <strong>ใช้ค่าเดิมจากช่วงก่อนหน้า</strong> เพื่อดึงค่าวัดจากช่องก่อนหน้ามาปรับแก้</li>
                <li><strong>แจ้งเตือนจุด ★ CTQ (④):</strong> ช่องตรวจที่มีป้ายแดง <code>★ CTQ</code> จะตรวจสอบขอบเขต Min–Max และแจ้งเตือนหยุดไลน์ผลิตอัตโนมัติเมื่อพบค่าผิดปกติ</li>
              </ul>
            </>
          )}

          {activeTab === 'setup' && (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={imgSetup}
                  alt="Template Setup QR Sticker and Mobile View Guide"
                  className="w-full h-auto block"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <h4 className="font-bold text-slate-800 dark:text-slate-100">
                    สำหรับ QA / QC / Admin (แท็บตั้งค่า)
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300">
                    <li><strong>ตั้งค่าแม่แบบ (①):</strong> เพิ่ม/แก้ไขพาร์ท, ผูกไฟล์ Drawing PDF/รูป, เลือกโหมดช่วงเวลา (<code>HOURLY_13</code> / <code>LOT_11</code> / <code>PAINT_12</code>) และติ๊กจุด <code>★ CTQ</code></li>
                    <li><strong>พิมพ์ QR Sticker (②):</strong> สร้างป้าย QR ติดหน้าเครื่องจักร เมื่อสแกนจะเปิดตรงเข้าใบตรวจของพาร์ทนั้นทันที</li>
                    <li><strong>รหัส Defect (Assembly / Paint):</strong> เพิ่มรหัสใหม่ แก้ไขคำแปล 3 ภาษา หรือเปิด/ปิดการใช้งานได้เอง</li>
                  </ul>
                </div>
                <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 space-y-1.5">
                  <h4 className="font-bold text-blue-900 dark:text-blue-300">
                    การใช้งานบนมือถือและแท็บเล็ต
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-300">
                    <li><strong>Mobile Card View (③):</strong> หน้าประวัติย้อนหลัง หน้าตั้งค่ารหัส Defect และหน้าจัดการแม่แบบ จะปรับเป็นการ์ดแนวตั้งอัตโนมัติ ข้อความไม่บีบซ้อน</li>
                    <li><strong>Paper Preview (④):</strong> เปิดดูแบบฟอร์มกระดาษ 3 ภาษาบนมือถือได้เต็มสัดส่วน พร้อมซูมดูและสั่งพิมพ์ PDF ได้ทันที</li>
                  </ul>
                </div>
              </div>
            </>
          )}

          {activeTab === 'uat' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  รายการทดสอบมาตรฐาน <strong>12 กรณี (UAT Checklist)</strong> ครบทั้ง 5 ไลน์ผลิต — สามารถเปิด/พิมพ์ใบเซ็นตรวจรับฉบับเต็มได้จากปุ่ม <strong>เปิด / ดาวน์โหลดคู่มือ PDF</strong> ด้านบน
                </p>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 w-20">รหัส</th>
                      <th className="px-3 py-2.5 w-48">หัวข้อทดสอบ</th>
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
            IQS Inspection v2.0 (5 Production Lines) • SNC MES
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
