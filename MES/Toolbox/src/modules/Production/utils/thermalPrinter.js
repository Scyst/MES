/**
 * Thermal 4"x2" (203 DPI) Label ZPL-II Builder & Web Serial USB Printer Client
 * Includes air-gapped browser fallback printing and QR/Lot parsing utilities.
 */

let serialPort = null;

export function buildLotCode(productKey, mfgDateStr, totalLotQty) {
  const cleanKey = String(productKey || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanKey) return '';
  const dateObj = mfgDateStr ? new Date(`${mfgDateStr}T00:00:00`) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const mm = String(validDate.getMonth() + 1).padStart(2, '0');
  const yy = String(validDate.getFullYear()).slice(-2);
  const qtyInt = Math.max(1, Math.floor(Number(totalLotQty) || 1));
  const paddedQty = String(qtyInt).padStart(3, '0');
  return `${cleanKey}-${mm}${yy}-${paddedQty}`;
}

export function parseUuidParts(uuid) {
  const str = String(uuid || '').trim();
  const parts = str.split('-');
  if (parts.length < 2) {
    return { parentLot: str, serial: '001', displayLot: str };
  }
  const serial = parts.pop();
  const parentLot = parts.join('-');
  return {
    parentLot,
    serial,
    displayLot: `${parentLot}/${serial}`,
  };
}

export function parseTransferScanCode(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';
  const match = raw.match(/transfer_id=([^&\s#]+)/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim();
    } catch {
      return match[1].trim();
    }
  }
  return raw;
}

export function buildTransferQrUrl(uuid) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const base = `${origin}/iot-toolbox/sandbox-b9/Toolbox/#/production`;
  return `${base}?tab=printer&mode=transfer&transfer_id=${encodeURIComponent(uuid)}`;
}

function escapeZplText(value) {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\^/g, '')
    .replace(/~/g, '');
}

/**
 * Generates ZPL-II for a 4.00" x 2.00" label (812 x 406 dots @ 203 DPI).
 * Calibrated 1:1 against legacy page/production/script/thermalPrinter.js (Honeywell PC42E-T / Zebra).
 */
export function buildZplLabel(label) {
  const parts = parseUuidParts(label.transfer_uuid);
  const partNo = escapeZplText(label.part_no || 'UNKNOWN').slice(0, 30);
  const sapNo = escapeZplText(label.sap_no || '-').slice(0, 20);
  const desc = escapeZplText(label.description || label.part_description || '');
  const qty = String(Math.floor(Number(label.quantity) || 0));
  const prodDate = escapeZplText(String(label.prod_date || '-').slice(0, 10));
  const manualLot = escapeZplText(label.manual_lot || parts.parentLot || '-').slice(0, 20);
  const locName = escapeZplText(label.location_name || label.from_location_name || '-').slice(0, 20);
  const remark = escapeZplText(label.remark || label.notes || '-').slice(0, 25);
  const scanId = escapeZplText(label.scan_id_display || `${manualLot}/${label.serial_no || parts.serial || '001'}`).slice(0, 30);

  return [
    '^XA',
    '^PW812',
    '^LL406',
    '^PON',
    '^LH0,0',
    `^FO30,70^A0N,36,36^FD${partNo}^FS`,
    `^FO30,112^A0N,24,24^FD${sapNo}^FS`,
    `^FO30,140^A0N,18,16^FB470,2,0,L^FD${desc}^FS`,
    '^FO30,165^GB470,2,2^FS',
    '^FO30,182^A0N,20,18^FDQTY:^FS',
    `^FO85,178^A0N,26,24^FD${qty}^FS`,
    `^FO280,182^A0N,20,18^FDDate: ${prodDate}^FS`,
    `^FO30,216^A0N,20,18^FDLot: ${manualLot}^FS`,
    `^FO280,216^A0N,20,18^FDLoc: ${locName}^FS`,
    `^FO30,248^A0N,20,18^FDRemark: ${remark}^FS`,
    `^FO280,248^A0N,20,18^FDTag: ${scanId}^FS`,
    `^FO30,280^BY2,2,54^BCN,54,N,N,N^FD${scanId}^FS`,
    `^FO550,36^BQN,2,9^FDQA,${scanId}^FS`,
    '^XZ',
  ].join('\n');
}

export function isWebSerialSupported() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isUsbPrinterConnected() {
  return Boolean(serialPort && serialPort.writable);
}

export async function connectUsbPrinter() {
  if (!isWebSerialSupported()) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับ Web Serial API (กรุณาใช้ Chrome/Edge บน Desktop หรือใช้โหมดพิมพ์ผ่านเบราว์เซอร์)');
  }
  serialPort = await navigator.serial.requestPort();
  if (!serialPort.readable && !serialPort.writable) {
    await serialPort.open({ baudRate: 9600 });
  }
  return true;
}

export async function disconnectUsbPrinter() {
  if (serialPort) {
    try {
      await serialPort.close();
    } catch {
      // ignore close errors
    }
    serialPort = null;
  }
}

export async function sendRawZplToUsb(zplPayload) {
  if (!isUsbPrinterConnected()) {
    throw new Error('ยังไม่ได้เชื่อมต่อเครื่องพิมพ์ USB Thermal');
  }
  const encoder = new TextEncoder();
  const writer = serialPort.writable.getWriter();
  try {
    await writer.write(encoder.encode(String(zplPayload || '')));
  } finally {
    writer.releaseLock();
  }
}

export async function sendZplBatchToUsb(labels) {
  return sendRawZplToUsb(labels.map((label) => buildZplLabel(label)).join('\n'));
}

export function printSheetElementHtml(containerHtml, title = 'WIP/FG Tag 4x2') {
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
<html lang="th">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  @page { size: 4in 2in landscape; margin: 0; }
  * { box-sizing: border-box; font-family: Arial, 'Segoe UI', Tahoma, sans-serif; }
  body { margin: 0; padding: 0; background: #fff; color: #000; }
  .tag-page {
    width: 4in;
    height: 2in;
    padding: 0.1in 0.12in;
    page-break-after: always;
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: stretch;
    gap: 6px;
    overflow: hidden;
  }
  .tag-page:last-child { page-break-after: auto; }
  .tag-left { width: 70%; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
  .tag-part { font-size: 13pt; font-weight: 900; line-height: 1.1; word-break: break-all; }
  .tag-sap { font-size: 9pt; font-weight: 700; color: #111; }
  .tag-desc { font-size: 7.5pt; color: #222; line-height: 1.2; max-height: 2.4em; overflow: hidden; border-bottom: 1.5px solid #000; padding-bottom: 3px; margin-bottom: 3px; }
  .tag-meta-tbl { width: 100%; border-collapse: collapse; font-size: 7.5pt; }
  .tag-meta-tbl td { padding: 1px 2px; vertical-align: baseline; }
  .tag-qty { font-size: 11pt; font-weight: 900; }
  .tag-barcode-txt { font-size: 7pt; font-family: monospace; letter-spacing: 0.5px; margin-top: 2px; }
  .tag-right { width: 30%; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .tag-scan-id { font-size: 7pt; font-family: monospace; font-weight: 700; text-align: center; word-break: break-all; margin-top: 3px; }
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

export function playScanTone(type = 'success') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1040, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.14);
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch {
    // Ignore audio context errors on restricted devices
  }
}
