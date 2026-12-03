import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';
import { parseUuidParts } from '../utils/thermalPrinter';

function Code128BarcodeSvg({ value }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, String(value), {
        format: 'CODE128',
        displayValue: false,
        margin: 0,
        width: 1.5,
        height: 28,
      });
    } catch {
      // Ignore invalid Code128 characters
    }
  }, [value]);

  return <svg ref={svgRef} style={{ maxWidth: '100%', height: '28px', marginTop: '2px' }} />;
}

/**
 * Offscreen HTML print sheet renderer matching legacy page/production/label_printer.php (4" x 2" borderless).
 * Renders BOTH 1D Code128 barcode (JsBarcode) and low-density QR Code (scan_id_display, level="L", 100px).
 */
export const PrintableTagSheet = React.forwardRef(function PrintableTagSheet({ labels = [] }, ref) {
  return (
    <div ref={ref} className="hidden" aria-hidden="true">
      {labels.map((label) => {
        const parts = parseUuidParts(label.transfer_uuid);
        const manualLot = label.manual_lot || parts.parentLot || '-';
        const scanId = label.scan_id_display || `${manualLot}/${label.serial_no || parts.serial || '001'}`;
        const qty = Math.floor(Number(label.quantity) || 0);
        const prodDate = String(label.prod_date || '-').slice(0, 10);
        const locName = label.location_name || label.from_location_name || '-';
        const remark = (label.remark || label.notes || '-').slice(0, 25);

        return (
          <div key={label.transfer_uuid} className="tag-page">
            <div className="tag-left">
              <div>
                <div className="tag-part">{label.part_no || label.sap_no || 'UNKNOWN'}</div>
                <div className="tag-sap">{label.sap_no || '-'}</div>
                <div className="tag-desc">{label.description || label.part_description || '-'}</div>
              </div>
              <table className="tag-meta-tbl">
                <tbody>
                  <tr>
                    <td><b>QTY:</b> <span className="tag-qty">{qty}</span></td>
                    <td><b>Date:</b> {prodDate}</td>
                  </tr>
                  <tr>
                    <td><b>Lot:</b> {manualLot}</td>
                    <td><b>Loc:</b> {locName}</td>
                  </tr>
                  <tr>
                    <td><b>Remark:</b> {remark}</td>
                    <td><b>Tag:</b> {scanId}</td>
                  </tr>
                </tbody>
              </table>
              <Code128BarcodeSvg value={scanId} />
            </div>
            <div className="tag-right">
              <QRCodeSVG value={scanId} size={100} level="L" includeMargin={false} />
              <div className="tag-scan-id">{scanId}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
});
