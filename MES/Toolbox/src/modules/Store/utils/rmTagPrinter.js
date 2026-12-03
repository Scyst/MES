/**
 * Store RM Receiving 4.00" x 2.00" (203 DPI) Tag Printer
 * Matches legacy page/storeManagement/script/storeScanner.js + thermalPrinter.js 1:1.
 */

export function buildRmZpl(tag) {
  const esc = (v) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[\^~]/g, '');
  const itemNo = esc(tag.item_no || tag.part_no || 'UNKNOWN').slice(0, 30);
  const category = esc(tag.category || 'RAW MATERIAL').slice(0, 30);
  const desc = esc(tag.part_description || tag.description_ref || '');
  const qty = Number(tag.qty_per_pallet ?? tag.qty ?? 0).toLocaleString();
  const inv = esc(tag.warehouse_no || tag.wh || '-').slice(0, 20);
  const po = esc(tag.po_number || '-').slice(0, 20);
  const pallet = esc(tag.pallet_no || '-').slice(0, 20);
  const ctn = esc(tag.ctn_number || '-').slice(0, 20);
  const week = esc(tag.week_no || '-').slice(0, 20);
  const date = esc(String(tag.received_date || tag.created_at || '-').slice(0, 10));
  const remark = esc(tag.remark || '-').slice(0, 25);
  const serialNo = esc(tag.serial_no || '-').slice(0, 30);

  return [
    '^XA',
    '^PW812',
    '^LL406',
    '^PON',
    '^LH0,0',
    `^FO250,8^A0N,16,14^FD${serialNo}^FS`,
    `^FO250,388^A0N,16,14^FD${serialNo}^FS`,
    `^FO10,250^A0B,16,14^FD${serialNo}^FS`,
    `^FO790,160^A0B,16,14^FD${serialNo}^FS`,
    `^FO35,28^A0N,38,36^FD${itemNo}^FS`,
    `^FO35,70^A0N,22,20^FD${category}^FS`,
    `^FO35,96^A0N,20,18^FB490,2,0,L^FD${desc}^FS`,
    '^FO35,140^GB490,2,2^FS',
    '^FO35,155^A0N,24,22^FDQTY:^FS',
    `^FO100,150^A0N,32,30^FD${qty}^FS`,
    `^FO280,155^A0N,22,20^FDInv: ${inv}^FS`,
    `^FO35,195^A0N,22,20^FDPO: ${po}^FS`,
    `^FO280,195^A0N,22,20^FDPallet: ${pallet}^FS`,
    `^FO35,235^A0N,22,20^FDCTN: ${ctn}^FS`,
    `^FO280,235^A0N,22,20^FDWeek: ${week}^FS`,
    `^FO35,275^A0N,22,20^FDDate: ${date}^FS`,
    `^FO280,275^A0N,22,20^FDRemark: ${remark}^FS`,
    `^FO540,55^BQN,2,8^FDQA,${serialNo}^FS`,
    `^FO520,290^A0N,24,22^FB260,1,0,C^FD${serialNo}^FS`,
    '^XZ',
  ].join('\n');
}

export function printRmTagElementHtml(containerHtml) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Store RM Tag Print</title>
<style>
  @page { size: 4in 2in landscape; margin: 0; font-family: 'Arial', 'Tahoma', sans-serif !important; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; background: #fff; color: #000; font-family: 'Arial', sans-serif; }
  .tag-card {
    width: 4in;
    height: 2in;
    padding: 2mm 2mm 2mm 6mm;
    page-break-after: always;
    display: flex;
    flex-direction: row;
    align-items: center;
    position: relative;
    overflow: hidden;
    background: #fff;
    color: #000;
  }
  .tag-card:last-child { page-break-after: auto; }
  .micro-text {
    position: absolute;
    font-size: 7px;
    color: #999;
    letter-spacing: 0.5px;
    white-space: nowrap;
    user-select: none;
  }
  .micro-top { top: 2px; left: 50%; transform: translateX(-50%); }
  .micro-bottom { bottom: 2px; left: 50%; transform: translateX(-50%); }
  .micro-left { left: 8px; top: 50%; transform: translate(-50%, -50%) rotate(-90deg); transform-origin: center; }
  .micro-right { right: -2px; top: 50%; transform: translate(50%, -50%) rotate(90deg); transform-origin: center; }
  .tag-details {
    width: 75%;
    padding-right: 4px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 100%;
  }
  .t-title { font-size: 18px; font-weight: bold; line-height: 1.2; margin-bottom: 2px; }
  .t-sub { font-size: 11px; font-weight: bold; line-height: 1.2; margin-bottom: 2px; }
  .t-desc {
    font-size: 11px;
    line-height: 1.2;
    margin-bottom: 4px;
    border-bottom: 1px solid #000;
    padding-bottom: 4px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    white-space: normal;
  }
  .t-table { width: 100%; font-size: 11px; line-height: 1.15; border-collapse: collapse; }
  .t-table td { padding: 2px 0; vertical-align: middle; }
  .t-hl { font-size: 16px; font-weight: bold; line-height: 0.8; display: inline-block; }
  .t-trunc { display: inline-block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: middle; }
  .tag-qr {
    width: 26%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }
  .t-serial { font-size: 11px; font-weight: bold; margin-top: 5px; text-align: center; word-break: break-all; }
</style>
</head>
<body>${containerHtml}</body>
</html>`);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
