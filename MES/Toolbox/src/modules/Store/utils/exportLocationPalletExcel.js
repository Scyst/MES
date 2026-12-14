import * as XLSX from 'xlsx';

/**
 * Exports a 2-sheet Excel workbook matching the Warehouse Location -> Part -> Pallet structure
 * with an explicit "ยอดบัญชีที่ยังไม่ได้ผูกแท็ก" row so totals reconcile 100% with Inventory Dashboard.
 */
export function buildAndDownloadLocationPalletExcel(report, { locationLabel = '' } = {}) {
  const locations = Array.isArray(report?.locations) ? report.locations : [];
  const summary = report?.summary || {};

  if (locations.length === 0) {
    return { exported: false, summary };
  }

  const scopeText = [
    `กลุ่มคลัง: ${report.filters?.location_type || 'STORE'}`,
    locationLabel ? `พิกัด: ${locationLabel}` : '',
    report.filters?.material_type && report.filters.material_type !== 'ALL'
      ? `หมวด: ${report.filters.material_type}${
          report.filters.sub_type && report.filters.sub_type !== 'ALL'
            ? ` / ${report.filters.sub_type}`
            : ''
        }`
      : 'หมวด: ทั้งหมด'
  ]
    .filter(Boolean)
    .join(' | ');

  const sheet1Rows = [
    ['รายงานสรุปสต๊อกคงคลังแยกตาม Location และรายละเอียดพาเลท (Stock by Location & Pallet Detail)'],
    [`วันที่ออกรายงาน: ${report.generated_at || new Date().toLocaleString('th-TH')} | ${scopeText}`],
    [
      `จำนวนคลัง: ${summary.location_count || 0}`,
      `จำนวน Part: ${summary.part_count || 0}`,
      `จำนวนพาเลท: ${summary.pallet_count || 0}`,
      `ยอดในแท็ก: ${(Number(summary.total_tag_qty) || 0).toLocaleString()}`,
      `ยอดยังไม่ผูกแท็ก: ${(Number(summary.total_untagged_qty) || 0).toLocaleString()}`,
      `ยอดบัญชีรวม (ตรงหน้า Dashboard): ${(Number(summary.total_onhand_qty) || 0).toLocaleString()}`
    ],
    [],
    [
      'ลำดับ / โครงสร้าง',
      'รหัสอ้างอิง / เลขแท็ก MES',
      'เลขพาเลทลูกค้า / รายละเอียด',
      'หมวด / เลขกล่อง',
      'PO / วันที่รับเข้า',
      'ยอดในแท็ก (PCS)',
      'ยอดยังไม่ผูกแท็ก (PCS)',
      'ยอดบัญชีรวม (PCS)',
      'หมายเหตุ'
    ]
  ];

  const sheet2Rows = [
    [
      'โซน (Zone)',
      'Location',
      'ประเภทคลัง',
      'SAP No',
      'Part No',
      'รายละเอียดสินค้า (Description)',
      'Type',
      'Sub-Type',
      'ประเภทแถว',
      'Serial Tag (MES)',
      'เลขพาเลทลูกค้า (Customer Pallet)',
      'เลขกล่อง (CTN)',
      'เลข PO',
      'วันที่รับเข้า',
      'จำนวน (PCS)',
      'หน่วย'
    ]
  ];

  locations.forEach((loc) => {
    sheet1Rows.push([
      `▶ LOCATION: ${loc.location_name} (โซน: ${loc.zone_name || '-'})`,
      `${loc.part_count} Part`,
      `${loc.pallet_count} พาเลท`,
      loc.location_type || 'STORE',
      '',
      Number(loc.total_tag_qty) || 0,
      Number(loc.total_untagged_qty) || 0,
      Number(loc.total_onhand_qty) || 0,
      'รวมประจำ Location'
    ]);

    (loc.items || []).forEach((item) => {
      const pCount = Number(item.pallet_count) || 0;
      const tagTotal = Number(item.tag_total_qty) || 0;
      const untagged = Number(item.untagged_qty) || 0;
      const onhand = Number(item.onhand_qty) || 0;
      const catLabel = `${item.material_type || '-'}${
        item.material_sub_type && item.material_sub_type !== '-' ? ` / ${item.material_sub_type}` : ''
      }`;

      sheet1Rows.push([
        `   • Part: ${item.part_no}`,
        `SAP: ${item.sap_no || '-'}`,
        item.part_description || '-',
        catLabel,
        `มีจำนวน ${pCount} พาเลท`,
        '',
        '',
        '',
        ''
      ]);

      (item.pallets || []).forEach((pal, idx) => {
        const custPal = pal.pallet_no ? pal.pallet_no : '-';
        const ctnStr = pal.ctn_number ? `กล่อง: ${pal.ctn_number}` : '-';
        const poDateStr =
          [
            pal.po_number ? `PO: ${pal.po_number}` : '',
            pal.received_date && pal.received_date !== '-' ? pal.received_date : ''
          ]
            .filter(Boolean)
            .join(' | ') || '-';
        const qty = Number(pal.qty) || 0;

        sheet1Rows.push([
          `      ${idx + 1}. พาเลท ${idx + 1}`,
          pal.serial_no,
          `เลขพาเลทลูกค้า: ${custPal}`,
          ctnStr,
          poDateStr,
          qty,
          '',
          '',
          ''
        ]);

        sheet2Rows.push([
          loc.zone_name || '-',
          loc.location_name,
          loc.location_type || 'STORE',
          item.sap_no || '',
          item.part_no || '',
          item.part_description || '',
          item.material_type || '',
          item.material_sub_type || '-',
          'PALLET',
          pal.serial_no,
          pal.pallet_no || '-',
          pal.ctn_number || '-',
          pal.po_number || '-',
          pal.received_date || '-',
          qty,
          item.unit || 'PCS'
        ]);
      });

      if (Math.abs(untagged) >= 0.0001 || pCount === 0) {
        const untaggedLabel =
          untagged >= 0
            ? 'ยอดบัญชีที่ยังไม่ได้ผูกแท็ก'
            : 'ส่วนต่างยอดบัญชีต่ำกว่าแท็กค้าง (รอตรวจสอบ)';
        sheet1Rows.push([
          `      * ${untaggedLabel}`,
          '-',
          untagged >= 0 ? 'ปรับยอด/รับเข้าแบบรวม (ไม่มี Tag)' : 'แท็กค้างสถานะ AVAILABLE เกินยอดบัญชี',
          '-',
          '-',
          '',
          untagged,
          '',
          ''
        ]);

        sheet2Rows.push([
          loc.zone_name || '-',
          loc.location_name,
          loc.location_type || 'STORE',
          item.sap_no || '',
          item.part_no || '',
          item.part_description || '',
          item.material_type || '',
          item.material_sub_type || '-',
          'UNTAGGED',
          '-',
          untaggedLabel,
          '-',
          '-',
          '-',
          untagged,
          item.unit || 'PCS'
        ]);
      }

      sheet1Rows.push([
        `   รวมทั้งหมด (${item.part_no})`,
        `SAP: ${item.sap_no || '-'}`,
        `จำนวนพาเลท: ${pCount}`,
        catLabel,
        item.unit || 'PCS',
        tagTotal,
        untagged,
        onhand,
        Math.abs(untagged) >= 0.0001 ? 'มีส่วนต่างระหว่างยอดบัญชีและแท็ก' : 'ตรงกับแท็ก 100%'
      ]);
    });

    sheet1Rows.push([]);
  });

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(sheet1Rows);
  wsSummary['!cols'] = [
    { wch: 36 },
    { wch: 22 },
    { wch: 38 },
    { wch: 22 },
    { wch: 24 },
    { wch: 16 },
    { wch: 20 },
    { wch: 20 },
    { wch: 28 }
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปราย Location');

  const wsRaw = XLSX.utils.aoa_to_sheet(sheet2Rows);
  wsRaw['!cols'] = [
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 20 },
    { wch: 38 },
    { wch: 10 },
    { wch: 18 },
    { wch: 12 },
    { wch: 20 },
    { wch: 24 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 8 }
  ];
  XLSX.utils.book_append_sheet(wb, wsRaw, 'ข้อมูลดิบรายพาเลท');

  const dateStr = new Date().toISOString().slice(0, 10);
  const scopeSuffix = [
    locationLabel ? locationLabel.replace(/[\\/:*?"<>|]/g, '_') : report.filters?.location_type || 'STORE',
    report.filters?.material_type && report.filters.material_type !== 'ALL' ? report.filters.material_type : ''
  ]
    .filter(Boolean)
    .join('_');

  XLSX.writeFile(wb, `Location_Pallet_Report_${scopeSuffix}_${dateStr}.xlsx`);
  return { exported: true, summary };
}
