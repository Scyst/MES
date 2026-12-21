import React from 'react';

/**
 * Shared A4 Landscape paper sheet for Process IQS (SPOT, Bending, Press, Paint Drawing).
 * Rendered both inside the "ดูหน้ากระดาษ" preview modal and inside the #iqsProcessPrintRoot
 * body portal so paper preview and printed PDF are 100% identical.
 */
export default function IqsProcessPaperSheet({
  processCode,
  templateDetail,
  defaultDocNo,
  prodDate,
  shift,
  pageNo,
  workOrderNo,
  poNo,
  qtyTotal,
  qtyOk,
  qtyNg,
  machineName,
  operatorName,
  qcName,
  qcApprovedBy,
  supApprovedBy,
  isPaintSheet,
  extraHeader = {},
  drawingSrc,
  isImageDrawing,
  showDrawing = true,
  groupedSpecs = [],
  slots = [],
  slotEvaluations = [],
  evaluateSpecDetail,
  lang = 'th',
}) {
  if (!templateDetail) return null;

  const slotCount = slots.length;
  const partNoDisplay = templateDetail.part_nos || templateDetail.part_code || '-';
  const shiftLabel = shift === 'NIGHT'
    ? (lang === 'zh' ? '夜班 (20:00–08:00)' : lang === 'en' ? 'Night (20:00–08:00)' : 'กลางคืน (20:00–08:00)')
    : (lang === 'zh' ? '白班 (08:00–20:00)' : lang === 'en' ? 'Day (08:00–20:00)' : 'กลางวัน (08:00–20:00)');
  const printedAt = new Date().toLocaleString(lang === 'zh' ? 'zh-CN' : lang === 'en' ? 'en-GB' : 'th-TH');

  return (
    <div className="iqs-proc-paper bg-white text-black" style={{ fontFamily: 'sans-serif', lineHeight: 1.25 }}>
      {/* Header Box */}
      <div style={{ display: 'flex', alignItems: 'stretch', border: '1.5px solid #0f172a' }}>
        <div style={{
          padding: '6px 12px',
          borderRight: '1.5px solid #0f172a',
          display: 'flex',
          alignItems: 'center',
          fontWeight: 900,
          fontStyle: 'italic',
          fontSize: 20,
          color: '#d3151c',
          letterSpacing: '0.02em',
        }}>
          SCAN
        </div>
        <div style={{ flex: 1, padding: '5px 10px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>
            INPROCESS QUALITY SHEET — {processCode}
          </div>
          <div style={{ fontSize: 10, color: '#334155' }}>
            ในกระบวนการผลิต (In-Process Inspection Record) · 在制品质量记录表
          </div>
        </div>
        <div style={{
          padding: '5px 10px',
          borderLeft: '1.5px solid #0f172a',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          textAlign: 'right',
          minWidth: 165,
        }}>
          <div style={{ fontSize: 9, color: '#475569' }}>Document No. / Page</div>
          <div style={{ fontWeight: 700, fontSize: 11, fontFamily: 'monospace' }}>
            {templateDetail.doc_no || defaultDocNo} · #{pageNo}
          </div>
        </div>
      </div>

      {/* Metadata Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
        border: '1px solid #0f172a',
        borderTop: 'none',
        fontSize: 10,
      }}>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b', borderBottom: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>MODEL</div>
          <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{templateDetail.model_no || '-'}</div>
        </div>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b', borderBottom: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>PART NO.</div>
          <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{partNoDisplay}</div>
        </div>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b', borderBottom: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>DWG NO.</div>
          <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{templateDetail.dwg_no || '-'}</div>
        </div>
        <div style={{ padding: '4px 7px', borderBottom: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>DATE / SHIFT</div>
          <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{prodDate} · {shiftLabel}</div>
        </div>

        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>PART NAME</div>
          <div style={{ fontWeight: 600 }}>{templateDetail.part_name || '-'}</div>
        </div>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>WORK ORDER / PO NO.</div>
          <div style={{ fontFamily: 'monospace', fontWeight: 600 }}>
            {[workOrderNo ? `WO: ${workOrderNo}` : '', poNo ? `PO: ${poNo}` : ''].filter(Boolean).join(' · ') || '-'}
          </div>
        </div>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>MACHINE</div>
          <div style={{ fontWeight: 600 }}>{machineName || '-'}</div>
        </div>
        <div style={{ padding: '4px 7px' }}>
          <div style={{ fontSize: 8.5, color: '#475569' }}>QUANTITY (TOTAL / OK / NG)</div>
          <div style={{ fontFamily: 'monospace', fontWeight: 600 }}>
            {qtyTotal || '-'} / {qtyOk || '-'} / {qtyNg || '-'}
          </div>
        </div>
      </div>

      {/* Paint First-Piece Lab Strip */}
      {isPaintSheet && (extraHeader.code_color || extraHeader.gloss || extraHeader.cross_cut || extraHeader.lab_de || extraHeader.lot_no) && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          border: '1px solid #0f172a',
          borderTop: 'none',
          background: '#f8fafc',
          fontSize: 9.5,
        }}>
          <div style={{ padding: '3px 7px', borderRight: '1px solid #94a3b8' }}><strong>Code Color:</strong> {extraHeader.code_color || '-'}</div>
          <div style={{ padding: '3px 7px', borderRight: '1px solid #94a3b8' }}><strong>Gloss:</strong> {extraHeader.gloss || '-'}</div>
          <div style={{ padding: '3px 7px', borderRight: '1px solid #94a3b8' }}><strong>Cross Cut:</strong> {extraHeader.cross_cut || '-'}</div>
          <div style={{ padding: '3px 7px', borderRight: '1px solid #94a3b8' }}><strong>Lab ΔE:</strong> {extraHeader.lab_de || '-'}</div>
          <div style={{ padding: '3px 7px' }}><strong>Lot No.:</strong> {extraHeader.lot_no || '-'}</div>
        </div>
      )}

      {/* Optional Drawing Preview */}
      {showDrawing && drawingSrc && isImageDrawing && (
        <div style={{
          border: '1px solid #0f172a',
          borderTop: 'none',
          padding: '4px 8px',
          textAlign: 'center',
          background: '#fff',
        }}>
          <img
            src={drawingSrc}
            alt={templateDetail.dwg_no || templateDetail.part_name}
            style={{ maxHeight: 155, width: 'auto', maxWidth: '100%', objectFit: 'contain', margin: '0 auto', display: 'block' }}
          />
        </div>
      )}

      {/* Inspection Table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 9, marginTop: 6 }}>
        <thead>
          <tr>
            <th style={{ border: '1px solid #334155', padding: '3px 4px', background: '#f1f5f9', width: 28, textAlign: 'center' }}>No.</th>
            <th style={{ border: '1px solid #334155', padding: '3px 5px', background: '#f1f5f9', textAlign: 'left', minWidth: 135 }}>หัวข้อ / SPEC</th>
            <th style={{ border: '1px solid #334155', padding: '3px 4px', background: '#f1f5f9', textAlign: 'left', width: 78 }}>LIMIT</th>
            <th style={{ border: '1px solid #334155', padding: '3px 4px', background: '#f1f5f9', textAlign: 'left', width: 64 }}>TOOL</th>
            {slots.map((sl) => (
              <th key={sl.slot_label} style={{ border: '1px solid #334155', padding: '3px 2px', background: '#f1f5f9', textAlign: 'center', fontFamily: 'monospace' }}>
                {sl.slot_label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupedSpecs.map((grp) => (
            <React.Fragment key={grp.name}>
              <tr>
                <td colSpan={4 + slotCount} style={{ border: '1px solid #334155', padding: '2.5px 5px', fontWeight: 700, background: '#e2e8f0', fontSize: 8.5 }}>
                  {grp.name}
                </td>
              </tr>
              {grp.items.map((sp) => (
                <tr key={sp.spec_id}>
                  <td style={{ border: '1px solid #334155', padding: '2.5px 4px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 600 }}>
                    {sp.item_no}
                  </td>
                  <td style={{ border: '1px solid #334155', padding: '2.5px 5px' }}>
                    {sp.is_ctq && <span style={{ color: '#be123c', fontWeight: 700, marginRight: 3 }}>★</span>}
                    {sp.spec_label}
                  </td>
                  <td style={{ border: '1px solid #334155', padding: '2.5px 4px', color: '#334155' }}>{sp.limit_text || '-'}</td>
                  <td style={{ border: '1px solid #334155', padding: '2.5px 4px', color: '#334155' }}>{sp.tool_name || '-'}</td>
                  {slots.map((sl) => {
                    const val = sl.values?.[sp.spec_id] ?? '';
                    const st = evaluateSpecDetail ? evaluateSpecDetail(sp, val).status : '';
                    const bg = st === 'NG' ? '#ffe4e6' : 'transparent';
                    const color = st === 'NG' ? '#be123c' : st === 'OK' ? '#047857' : '#64748b';
                    return (
                      <td
                        key={sl.slot_label}
                        style={{
                          border: '1px solid #334155',
                          padding: '2.5px 2px',
                          textAlign: 'center',
                          fontFamily: 'monospace',
                          fontWeight: st === 'NG' ? 700 : 500,
                          background: bg,
                          color,
                        }}
                      >
                        {val || ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </React.Fragment>
          ))}

          {/* Judgment Row */}
          <tr style={{ background: '#f8fafc' }}>
            <td colSpan={4} style={{ border: '1px solid #334155', padding: '3px 5px', fontWeight: 700 }}>
              ผลตัดสิน (Judgment)
            </td>
            {slotEvaluations.map((st, idx) => (
              <td
                key={idx}
                style={{
                  border: '1px solid #334155',
                  padding: '3px 2px',
                  textAlign: 'center',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: st === 'NG' ? '#be123c' : st === 'OK' ? '#047857' : '#94a3b8',
                  background: st === 'NG' ? '#ffe4e6' : '#f8fafc',
                }}
              >
                {st === 'EMPTY' ? '' : st}
              </td>
            ))}
          </tr>

          {/* Inspector Row */}
          <tr>
            <td colSpan={4} style={{ border: '1px solid #334155', padding: '2.5px 5px', fontWeight: 600, color: '#334155' }}>
              ผู้ตรวจช่วง (Inspector)
            </td>
            {slots.map((sl) => (
              <td
                key={sl.slot_label}
                style={{
                  border: '1px solid #334155',
                  padding: '2.5px 2px',
                  textAlign: 'center',
                  fontSize: 7.5,
                  color: '#334155',
                  maxWidth: 52,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {sl.inspector_name ? String(sl.inspector_name).split(' ')[0] : ''}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {/* Sign-off Footer */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
        border: '1px solid #334155',
        borderTop: 'none',
        fontSize: 9,
      }}>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b' }}>
          <div style={{ color: '#475569', fontSize: 8 }}>ผู้ปฏิบัติงาน (Operator)</div>
          <div style={{ fontWeight: 600, marginTop: 2 }}>{operatorName || '________________'}</div>
        </div>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b' }}>
          <div style={{ color: '#475569', fontSize: 8 }}>QC ผู้ตรวจ (Inspector)</div>
          <div style={{ fontWeight: 600, marginTop: 2 }}>{qcName || '________________'}</div>
        </div>
        <div style={{ padding: '4px 7px', borderRight: '1px solid #64748b' }}>
          <div style={{ color: '#475569', fontSize: 8 }}>QC Approved</div>
          <div style={{ fontWeight: 600, marginTop: 2 }}>{qcApprovedBy || '________________'}</div>
        </div>
        <div style={{ padding: '4px 7px' }}>
          <div style={{ color: '#475569', fontSize: 8 }}>Supervisor Approved</div>
          <div style={{ fontWeight: 600, marginTop: 2 }}>{supApprovedBy || '________________'}</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 8, color: '#64748b' }}>
        <span>TOOLBOX OS · IQS Process Control Sheet ({processCode})</span>
        <span>Printed: {printedAt}</span>
      </div>
    </div>
  );
}
