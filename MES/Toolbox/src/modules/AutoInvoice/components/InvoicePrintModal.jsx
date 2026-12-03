import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { autoInvoiceApi, getCompanyStampUrl } from '../../../shared/services/autoInvoiceApi';
import { useToast } from '../../../shared/contexts/FeedbackContext';
import {
  ceilCbm,
  formatDecimal,
  formatEnglishDocDate,
  numberToWordsUsd,
  roundDecimal,
} from '../utils/invoiceHelpers';

const escHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatAddressHtml = (text) => {
  const trimmed = String(text ?? '').trim();
  if (!trimmed || trimmed === '-') return '-';
  const safe = escHtml(trimmed);
  const bolded = safe.replace(/\*(.*?)\*/g, '<b>$1</b>');
  return bolded.replace(/\r?\n/g, '<br>');
};

const ordinalSuffix = (num) => {
  if (num % 10 === 1 && num % 100 !== 11) return 'ST';
  if (num % 10 === 2 && num % 100 !== 12) return 'ND';
  if (num % 10 === 3 && num % 100 !== 13) return 'RD';
  return 'TH';
};

/**
 * Generates pixel-for-pixel Legacy HTML matching page/autoInvoice/print_ci.php & print_pl.php.
 */
function buildLegacyInvoiceHtml(bundle, docType, stampUrl) {
  const isCi = docType === 'CI';
  const header = bundle?.header || {};
  const customer = bundle?.customer || {};
  const shipping = bundle?.shipping || {};
  const details = Array.isArray(bundle?.details) ? bundle.details : [];

  const qDec = Math.max(0, Math.min(6, Number(bundle?.qty_decimals ?? header.qty_decimals ?? 0)));
  const pDec = Math.max(0, Math.min(6, Number(bundle?.price_decimals ?? header.price_decimals ?? 4)));
  const aDec = Math.max(0, Math.min(6, Number(bundle?.amount_decimals ?? header.amount_decimals ?? 2)));
  const wDec = Math.max(0, Math.min(6, Number(bundle?.weight_decimals ?? header.weight_decimals ?? 2)));
  const cDec = Math.max(0, Math.min(6, Number(bundle?.cbm_decimals ?? header.cbm_decimals ?? 2)));

  const uniquePos = Array.from(
    new Set(
      details
        .map((d) => String(d.po_number ?? d.po ?? '').trim())
        .filter((v) => v !== '' && v !== '-'),
    ),
  );
  const displayPo = uniquePos.length > 0 ? uniquePos.join(', ') : '-';
  const displayMarks = details.length > 0 ? (details[0].shipping_marks ?? details[0].marks ?? '-') : '-';

  const containers = String(shipping.container_no ?? '')
    .split(',')
    .map((s) => s.trim());
  const seals = String(shipping.seal_no ?? '')
    .split(',')
    .map((s) => s.trim());

  let sumQty = 0;
  let sumTotal = 0;
  let sumNW = 0;
  let sumGW = 0;
  let sumCBM = 0;
  let currentProductType = null;
  let rowsHtml = '';

  details.forEach((row, index) => {
    const qtyRaw = Number(row.qty_carton ?? row.qty ?? 0);
    const priceRaw = Number(row.unit_price ?? row.price ?? 0);
    const lineRaw = Number(row.line_total ?? qtyRaw * priceRaw);
    const nwRaw = Number(row.net_weight ?? row.nw ?? 0);
    const gwRaw = Number(row.gross_weight ?? row.gw ?? 0);
    const cbmRaw = Number(row.cbm ?? 0);

    const qty = roundDecimal(qtyRaw, qDec);
    const lineTotal = roundDecimal(lineRaw, aDec);
    const nw = roundDecimal(nwRaw, wDec);
    const gw = roundDecimal(gwRaw, wDec);
    const cbm = ceilCbm(cbmRaw, cDec);

    sumQty += qty;
    sumTotal += lineTotal;
    sumNW += nw;
    sumGW += gw;
    sumCBM += cbm;

    const rowProductType = String(row.product_type ?? '').trim();
    if (rowProductType !== '' && rowProductType !== currentProductType) {
      currentProductType = rowProductType;
      rowsHtml += isCi
        ? `<tr>
            <td style="border-left: none;"></td>
            <td style="color: #ff0702; padding-top: 8px;"><b>${escHtml(rowProductType)}</b></td>
            <td></td><td></td><td style="border-right: none;"></td>
          </tr>`
        : `<tr>
            <td style="border-left: none;"></td>
            <td style="color: #ff0702; padding-top: 8px;"><b>${escHtml(rowProductType)}</b><br></td>
            <td></td><td></td><td></td><td style="border-right: none;"></td>
          </tr>`;
    }

    const skuVal = String(row.sku ?? '').trim();
    const displaySku = skuVal !== '' && !Number.isNaN(Number(skuVal)) ? `#${skuVal}` : skuVal;

    let containerHtml = '';
    if (index < containers.length && (containers.length > 1 || containers[0] !== '')) {
      const cNo = containers[index] ?? '';
      const sNo = seals[index] || '-';
      const num = index + 1;
      containerHtml = `<div style="font-weight: bold; color: #333; padding-left: 20px;">
        ${num}${ordinalSuffix(num)}, CONTAINER NO. ${escHtml(cNo)} SEAL NO. ${escHtml(sNo)}
      </div>`;
    }

    if (isCi) {
      rowsHtml += `<tr>
        <td class="text-center address-box" style="border-left: none; vertical-align: top; padding-top: 5px;">${escHtml(row.carton_no ?? '')}</td>
        <td style="vertical-align: top; padding-top: 5px;">
          <div class="address-box" style="margin-bottom: 4px;"><b>${escHtml(displaySku)}</b> ${escHtml(row.description ?? '')}</div>
          ${containerHtml}
        </td>
        <td class="text-center" style="vertical-align: top; padding-top: 5px;">${formatDecimal(qty, qDec)}</td>
        <td class="text-right" style="vertical-align: top; padding-top: 5px;">${formatDecimal(priceRaw, pDec)}</td>
        <td class="text-right fw-bold" style="border-right: none; vertical-align: top; padding-top: 5px;">${formatDecimal(lineTotal, aDec)}</td>
      </tr>`;
    } else {
      rowsHtml += `<tr>
        <td class="text-center pre-line" style="border-left: none; vertical-align: top; padding-top: 5px;">${escHtml(row.shipping_marks ?? row.marks ?? '')}</td>
        <td style="vertical-align: top; padding-top: 5px;">
          <div class="pre-line" style="margin-bottom: 4px;"><b>${escHtml(displaySku)}</b> ${escHtml(row.description ?? '')}</div>
          ${containerHtml}
        </td>
        <td class="text-center" style="vertical-align: top; padding-top: 5px;">${formatDecimal(qty, qDec)}</td>
        <td class="text-right" style="vertical-align: top; padding-top: 5px;">${formatDecimal(nw, wDec)}</td>
        <td class="text-right" style="vertical-align: top; padding-top: 5px;">${formatDecimal(gw, wDec)}</td>
        <td class="text-right fw-bold" style="border-right: none; vertical-align: top; padding-top: 5px;">${formatDecimal(cbm, cDec)}</td>
      </tr>`;
    }
  });

  const itemsTableHtml = isCi
    ? `<table class="items-table" style="margin-bottom: 0; border-left: none; border-right: none;">
        <thead>
          <tr style="background: #ffff99;">
            <th style="width: 12%; border-left: none;">CARTON NO.</th>
            <th style="width: 50%;">DESCRIPTION</th>
            <th style="width: 12%;">QUANTITY<br>(CARTON)</th>
            <th style="width: 12%;">UNIT PRICE<br>(USD)</th>
            <th style="width: 14%; border-right: none;">AMOUNT PRICE<br>(USD)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="sub-total-row">
            <td style="border-left: none;"></td>
            <td style="padding-bottom: 5px; color: #0d1adf;">"ORIGIN OF GOODS: THAILAND"</td>
            <td class="text-center fw-bold" style="padding-bottom: 5px;">${formatDecimal(sumQty, qDec)}</td>
            <td style="padding-bottom: 5px;"></td>
            <td class="text-right fw-bold" style="text-decoration: underline double; text-underline-offset: 3px; border-right: none; padding-bottom: 5px;">
              ${formatDecimal(sumTotal, aDec)}
            </td>
          </tr>
          <tr class="total-text-row" style="background: #f8f9fa;">
            <td colspan="5" style="border-left: none; border-right: none;">
              <span class="fw-bold">TOTAL AMOUNT:</span> &nbsp;&nbsp;&nbsp; ${escHtml(numberToWordsUsd(sumTotal))}
            </td>
          </tr>
        </tbody>
      </table>`
    : `<table class="items-table" style="margin-bottom: 0; border-left: none; border-right: none;">
        <thead>
          <tr style="background: #ffff99;">
            <th style="width: 12%; border-left: none;">MARK</th>
            <th style="width: 48%;">DESCRIPTION</th>
            <th style="width: 10%;">QUANTITY<br>(CARTON)</th>
            <th style="width: 9%;">N.W<br>(KG.)</th>
            <th style="width: 9%;">G.W<br>(KG.)</th>
            <th style="width: 12%; border-right: none;">MEASUREMENT<br>(CU.M.)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="sub-total-row">
            <td style="border-left: none;"></td>
            <td class="text-right fw-bold" style="padding-bottom: 5px; padding-right: 5px;">TOTAL:</td>
            <td class="text-center fw-bold" style="padding-bottom: 5px;">${formatDecimal(sumQty, qDec)}</td>
            <td class="text-right fw-bold" style="padding-bottom: 5px;">${formatDecimal(sumNW, wDec)}</td>
            <td class="text-right fw-bold" style="padding-bottom: 5px;">${formatDecimal(sumGW, wDec)}</td>
            <td class="text-right fw-bold" style="text-decoration: underline double; text-underline-offset: 3px; border-right: none; padding-bottom: 5px;">
              ${formatDecimal(sumCBM, cDec)}
            </td>
          </tr>
        </tbody>
      </table>`;

  const consigneeHtml = formatAddressHtml(String(customer.consignee ?? '-').replace(/CONSIGNEE\s*:-/g, ''));
  const notifyHtml = formatAddressHtml(customer.notify_party ?? '-');

  const midFooterHtml = isCi
    ? `<table style="width: 100%; border-collapse: collapse; border-top: 1px solid #000; border-bottom: 1px solid #000; margin-bottom: 0;">
        <tr>
          <td style="padding: 10px 15px;">
            <div class="fw-bold" style="margin-bottom: 3px;">CURRENCY: US DOLLAR:&nbsp;&nbsp;&nbsp;&nbsp;USD</div>
            <table style="border-collapse: collapse;">
              <tr>
                <td class="fw-bold" style="padding-bottom: 3px; padding-right: 30px; vertical-align: top;">PURCHASE ORDER NO.:</td>
                <td style="padding-bottom: 3px; vertical-align: top;">${escHtml(displayPo)}</td>
              </tr>
              <tr>
                <td class="fw-bold" style="padding-right: 30px; vertical-align: top;">SHIPPING MARKS:</td>
                <td class="address-box" style="vertical-align: top;">${escHtml(displayMarks)}</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>`
    : `<table style="width: 100%; border-collapse: collapse; border-top: 1px solid #000; border-bottom: 1px solid #000; margin-bottom: 0;">
        <tr>
          <td style="padding: 10px 15px;">
            <table style="border-collapse: collapse;">
              <tr>
                <td class="fw-bold" style="padding-bottom: 3px; padding-right: 30px; vertical-align: top;">PURCHASE ORDER NO.:</td>
                <td style="padding-bottom: 3px; vertical-align: top;">${escHtml(displayPo)}</td>
              </tr>
              <tr>
                <td class="fw-bold" style="padding-right: 30px; vertical-align: top;">SHIPPING MARKS:</td>
                <td class="pre-line" style="vertical-align: top;">${escHtml(displayMarks)}</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>`;

  const bottomPartyHtml = isCi
    ? `<table style="width: 100%; border-collapse: collapse; margin-bottom: 0;">
        <tr>
          <td style="width: 50%; vertical-align: top; padding: 15px 30px 15px 80px;">
            <div class="fw-bold">CONSIGNEE :-</div>
            <div class="address-box">${consigneeHtml}</div>
          </td>
          <td style="width: 50%; vertical-align: top; padding: 15px 30px;">
            <div class="fw-bold" style="margin-bottom: 5px;">NOTIFY PARTY:-</div>
            <div class="address-box" style="min-height: 60px; margin-bottom: 15px;">${notifyHtml}</div>
            <div style="text-align: right; margin-top: -150px; margin-right: -30px;">
              <img src="${escHtml(stampUrl)}" alt="Company Stamp" style="width: 160px; height: auto; mix-blend-mode: multiply;">
            </div>
          </td>
        </tr>
      </table>`
    : `<table style="width: 100%; border-collapse: collapse; margin-bottom: 0;">
        <tr>
          <td style="width: 50%; vertical-align: top; padding: 15px 30px 15px 80px;">
            <div class="fw-bold">CONSIGNEE :-</div>
            <div class="address-box">${consigneeHtml}</div>
          </td>
          <td style="width: 50%; vertical-align: top; padding: 15px 30px;">
            <div style="position: relative; width: 100%;">
              <div class="fw-bold">NOTIFY PARTY:-</div>
              <div class="address-box" style="margin-bottom: 40px;">${notifyHtml}</div>
            </div>
          </td>
        </tr>
      </table>`;

  const subTotalColsCss = isCi
    ? `table.items-table tr.sub-total-row td:nth-child(3),
       table.items-table tr.sub-total-row td:nth-child(4),
       table.items-table tr.sub-total-row td:nth-child(5) {
         border-top: 1px solid #000; vertical-align: bottom; padding-top: 5px; padding-bottom: 10px;
       }`
    : `table.items-table tr.sub-total-row td:nth-child(3),
       table.items-table tr.sub-total-row td:nth-child(4),
       table.items-table tr.sub-total-row td:nth-child(5),
       table.items-table tr.sub-total-row td:nth-child(6) {
         border-top: 1px solid #000; vertical-align: bottom; padding-top: 5px; padding-bottom: 10px;
       }`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${isCi ? 'Commercial Invoice' : 'Packing List'} - ${escHtml(header.invoice_no || '')}</title>
  <style>
    body {
      font-family: 'Arial', Helvetica, sans-serif;
      font-size: 9px;
      background: #525659;
      margin: 0;
      padding: 20px 0;
      color: #000;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    * { box-sizing: border-box; }
    .a4-page {
      width: 210mm;
      min-height: 297mm;
      background: white;
      margin: auto;
      padding: 12mm 15mm;
      box-shadow: 0 0 10px rgba(0,0,0,0.5);
      position: relative;
      line-height: 1.3;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .fw-bold { font-weight: bold; }
    .pre-line { white-space: pre-line; }
    .address-box {
      word-wrap: break-word;
      word-break: break-word;
      overflow-wrap: break-word;
      text-align: left;
      line-height: 1.7;
    }
    .company-header { text-align: center; margin-bottom: 20px; line-height: 1.3; font-size: 9px; font-weight: bold; }
    .company-name { font-size: 20px; font-weight: bold; margin-bottom: 10px; letter-spacing: 0.5px; }
    .doc-title { font-size: 18px; font-weight: bold; text-align: center; text-decoration: underline; margin-bottom: 20px; letter-spacing: 1px; }
    table.border-box-table { width: 100%; border-collapse: collapse; margin-bottom: 5px; font-size: 9px; border: 1px solid #000; }
    table.border-box-table > tbody > tr > td { padding: 3px 8px; vertical-align: middle; border: 1px solid #000; }
    table.inner-table { width: 100%; border-collapse: collapse; }
    table.inner-table td { padding: 2px 0; vertical-align: top; border: none !important; }
    .lbl-col { display: inline-block; font-weight: bold; }
    table.items-table { width: 100%; border-collapse: collapse; font-size: 9px; border: 2px solid #000; }
    table.items-table th { text-align: center; border: 1px solid #000; border-bottom: 2px solid #000; padding: 3px 5px; font-weight: bold; }
    table.items-table td { border-left: 1px solid #000; border-right: 1px solid #000; padding: 3px 8px; }
    table.items-table tbody tr td { border-bottom: none; border-top: none; }
    ${subTotalColsCss}
    table.items-table tr.total-text-row td { border-top: 1px solid #000; padding: 8px 10px; }
    @media print {
      body { background: none; margin: 0; padding: 0; }
      .a4-page { width: 100%; min-height: auto; margin: 0; padding: 0; box-shadow: none; border: none; }
      @page { size: A4 portrait; margin: 10mm; }
    }
  </style>
</head>
<body>
  <div class="a4-page">
    <div class="company-header">
      <div style="color: #c00000;" class="company-name">SNC CREATIVITY ANTHOLOGY COMPANY LIMITED</div>
      <div style="color: #002060;">88/11,21-24,28,78,81,87,89,98-99,333,555,777,888,999<br>MOO 2 MAKHAMKOO DISTRICT,<br>AMPHUR NIKOMPATTANA, RAYONG 21180 THAILAND<br>TEL:(038) 026-750-8 FAX:(038) 026-759<br>TAX NO. 0115555018001</div>
    </div>

    <div class="doc-title">${isCi ? 'COMMERCIAL INVOICE' : 'PACKING LIST'}</div>

    <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 9px;">
      <tr>
        <td style="width: 50%; vertical-align: top;">
          <table style="border-collapse: collapse;">
            <tr>
              <td class="fw-bold" style="width: 100px; padding-bottom: 4px;">INCOTERMS:</td>
              <td style="padding-bottom: 4px;">${escHtml(customer.incoterms || '-')}</td>
            </tr>
            <tr>
              <td class="fw-bold">PAYMENT TERMS:</td>
              <td>${escHtml(customer.payment_terms || '-')}</td>
            </tr>
          </table>
        </td>
        <td style="width: 50%; vertical-align: top;">
          <table style="border-collapse: collapse;">
            <tr>
              <td class="fw-bold" style="width: 100px; padding-bottom: 4px;">INVOICE NO.:</td>
              <td class="fw-bold" style="background: #ffff99; color: #002060; margin-bottom: 4px; display: inline-block;">
                ${escHtml(header.invoice_no || '-')}
              </td>
            </tr>
            <tr>
              <td class="fw-bold">INVOICE DATE:</td>
              <td>${escHtml(formatEnglishDocDate(shipping.invoice_date || '-'))}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <div style="border: 2px solid #000;">
      <table class="border-box-table" style="margin-bottom: 0; border: none;">
        <tbody>
          <tr>
            <td style="width: 55%; vertical-align: middle;">
              <div class="fw-bold">BY ORDER AND ON ACCOUNT OF MESSRS.</div>
            </td>
            <td style="width: 45%; border-left: 1px solid #000; border-bottom: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">PORT OF LOADING:</span>
              <span>${escHtml(shipping.port_loading || 'LAEM CHABANG, THAILAND')}</span>
            </td>
          </tr>
          <tr>
            <td rowspan="6" style="width: 55%; vertical-align: top;">
              <table class="inner-table">
                <tr>
                  <td class="lbl-col" style="width: 100px;">CUSTOMER NAME:</td>
                  <td class="fw-bold">${escHtml(customer.name || '-')}</td>
                </tr>
                <tr>
                  <td class="lbl-col">ADDRESS:</td>
                  <td class="address-box">${formatAddressHtml(customer.address || '-')}</td>
                </tr>
              </table>
            </td>
            <td style="border-left: 1px solid #000; border-bottom: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">PORT OF DISCHARGE:</span>
              <span>${escHtml(shipping.port_discharge || '-')}</span>
            </td>
          </tr>
          <tr>
            <td style="border-left: 1px solid #000; border-bottom: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">CONTAINER QTY:</span>
              <span>${escHtml(shipping.container_qty || '-')}</span>
            </td>
          </tr>
          <tr>
            <td style="border-left: 1px solid #000; border-bottom: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">ETD DATE:</span>
              <span>${escHtml(formatEnglishDocDate(shipping.etd_date || '-'))}</span>
            </td>
          </tr>
          <tr>
            <td style="border-left: 1px solid #000; border-bottom: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">ETA DATE:</span>
              <span>${escHtml(formatEnglishDocDate(shipping.eta_date || '-'))}</span>
            </td>
          </tr>
          <tr>
            <td style="border-left: 1px solid #000; border-bottom: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">FEEDER VESSEL:</span>
              <span>${escHtml(shipping.feeder_vessel || '-')}</span>
            </td>
          </tr>
          <tr>
            <td style="border-left: 1px solid #000;">
              <span class="lbl-col" style="width: 110px;">MOTHER VESSEL:</span>
              <span>${escHtml(shipping.mother_vessel || '-')}</span>
            </td>
          </tr>
        </tbody>
      </table>

      ${itemsTableHtml}
      ${midFooterHtml}
      ${bottomPartyHtml}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Official A4 Commercial Invoice (CI) & Packing List (PL) Printable Preview Modal.
 * Renders the exact legacy accounting/customs form inside an isolated A4 iframe so printing
 * matches page/autoInvoice/print_ci.php & print_pl.php 100%.
 */
export default function InvoicePrintModal({ invoiceId, initialDocType = 'CI', onClose }) {
  const toast = useToast();
  const iframeRef = useRef(null);
  const [docType, setDocType] = useState(initialDocType === 'PL' ? 'PL' : 'CI');
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!invoiceId) return;
    let active = true;
    setLoading(true);
    autoInvoiceApi
      .getDetail(invoiceId)
      .then((res) => {
        if (active) setBundle(res.data || null);
      })
      .catch((err) => {
        if (active) toast.error(err.message || 'ไม่สามารถโหลดเอกสารพิมพ์ได้');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [invoiceId, toast]);

  const header = bundle?.header || {};
  const isCi = docType === 'CI';

  const printHtml = useMemo(() => {
    if (!bundle) return '';
    const absStampUrl = new URL(getCompanyStampUrl(), window.location.href).href;
    return buildLegacyInvoiceHtml(bundle, docType, absStampUrl);
  }, [bundle, docType]);

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    } else {
      window.print();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-900 px-5 py-3 text-white">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold">
            {header.invoice_no || 'Invoice'} (V{header.version || 1})
          </span>
          <div className="inline-flex rounded-xl bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setDocType('CI')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold ${
                isCi ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Commercial Invoice (CI)
            </button>
            <button
              type="button"
              onClick={() => setDocType('PL')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold ${
                !isCi ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Packing List (PL)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || !bundle}
            onClick={handlePrint}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์ / Save PDF (A4)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            aria-label="ปิดหน้าต่างพิมพ์"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden bg-[#525659]">
        {loading ? (
          <div className="mx-auto mt-8 max-w-4xl rounded-xl bg-white p-12 text-center text-sm text-slate-600">
            กำลังจัดเตรียมเอกสาร {docType}...
          </div>
        ) : !bundle ? (
          <div className="mx-auto mt-8 max-w-4xl rounded-xl bg-white p-12 text-center text-sm text-red-600">
            ไม่พบข้อมูลเอกสาร
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            title={`${docType} - ${header.invoice_no || ''}`}
            srcDoc={printHtml}
            className="h-full w-full border-0"
          />
        )}
      </div>
    </div>
  );
}
