// MES/page/storeManagement/script/storeCommon.js
"use strict";

async function fetchAPI(action, method = 'GET', bodyData = null, buttonId = null) {
    let btn = null;
    let originalHtml = '';
    
    if (buttonId) {
        btn = document.getElementById(buttonId);
        if (btn) {
            if (btn.disabled) return null; 
            originalHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
        }
    }

    try {
        const url = `api/api_store.php?action=${action}`;
        const options = { method: method };

        if (method === 'POST') {
            const csrfMeta = document.querySelector('meta[name="csrf-token"]');
            const csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';
            
            if (bodyData instanceof FormData) {
                bodyData.append('csrf_token', csrfToken);
                options.body = bodyData;
            } else {
                bodyData = bodyData || {};
                bodyData.csrf_token = csrfToken;
                options.headers = { 'Content-Type': 'application/json' };
                options.body = JSON.stringify(bodyData);
            }
        }

        const response = await fetch(url, options);
        const contentType = response.headers.get("content-type");
        let result;
        if (contentType && contentType.includes("application/json")) {
            result = await response.json();
        } else {
            throw new Error("เซิร์ฟเวอร์ไม่ได้ตอบกลับเป็นรูปแบบ JSON (อาจหมดเวลา Session หรือ Network ขัดข้อง)");
        }
        
        if (!response.ok || !result.success) {
            throw new Error(result.message || `เกิดข้อผิดพลาดรหัส: ${response.status}`);
        }
        return result;
        
    } catch (error) {
        const rawMsg = error.message;
        const friendlyMsg = translateTechnicalError(rawMsg);
        
        let htmlContent = `
            <div class="mb-2" style="font-size: 1rem; text-align: left;">
                <i class="fas fa-exclamation-circle text-danger me-1"></i> <strong>${escapeHTML(friendlyMsg)}</strong>
            </div>
        `;
        
        if (friendlyMsg !== rawMsg) {
            htmlContent += `
                <div class="text-danger p-2 rounded bg-danger bg-opacity-10 border border-danger border-opacity-25 mt-2" style="font-size: 0.85rem; text-align: left; line-height: 1.5; max-height: 100px; overflow-y: auto; font-family: monospace;">
                    <strong>Technical Details:</strong><br/>
                    ${escapeHTML(rawMsg)}
                </div>
            `;
        }
        
        htmlContent += `<div class="small text-muted mt-3 text-start">กรุณาตรวจสอบข้อมูลและลองใหม่อีกครั้ง หรือถ่ายรูปหน้าจอนี้แจ้งไอที</div>`;

        Swal.fire({
            title: 'แจ้งเตือนจากระบบ',
            html: htmlContent,
            icon: 'warning',
            confirmButtonText: 'รับทราบ',
            confirmButtonColor: '#6c757d',
            width: '500px'
        });
        
        return null; 
        
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = originalHtml;
        }
    }
}

function translateTechnicalError(errMsg) {
    if (!errMsg) return "เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ";
    
    // ถ้าข้อความมีภาษาไทยอยู่แล้ว แสดงว่าเป็นข้อความที่ส่งมาจากระบบ (อ่านง่ายอยู่แล้ว)
    if (/[\u0E00-\u0E7F]/.test(errMsg)) {
        return errMsg;
    }
    
    const msg = errMsg.toLowerCase();
    
    if (msg.includes("conversion failed when converting date and/or time")) return "รูปแบบวันที่ในไฟล์ไม่ถูกต้อง (ระบบอ่านวันที่ไม่ได้)";
    if (msg.includes("string or binary data would be truncated")) return "ข้อมูลมีขนาดหรือความยาวเกินกว่าที่ระบบรองรับ";
    if (msg.includes("violation of primary key") || msg.includes("cannot insert duplicate key") || msg.includes("unique constraint")) return "พบข้อมูลซ้ำซ้อนในระบบ";
    if (msg.includes("conflicted with the foreign key constraint")) return "ข้อมูลอ้างอิงไม่ถูกต้อง หรือไม่มีรหัสนี้ใน Master Data";
    if (msg.includes("timeout expired")) return "การเชื่อมต่อใช้เวลานานเกินไป (Timeout)";
    if (msg.includes("deadlock")) return "ระบบมีการประมวลผลทับซ้อนกันชั่วคราว กรุณาลองใหม่อีกครั้ง";
    if (msg.includes("unauthorized") || msg.includes("permission denied")) return "คุณไม่มีสิทธิ์ในการทำรายการนี้";
    if (msg.includes("csrf")) return "เซสชันหมดอายุ หรือคำขอไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บ";
    if (msg.includes("network")) return "เกิดปัญหาในการเชื่อมต่อเครือข่ายอินเทอร์เน็ต";
    if (msg.includes("syntax error") || msg.includes("unexpected token")) return "พบรูปแบบข้อมูลตอบกลับจากระบบผิดปกติ";
    if (msg.includes("invalid column name")) return "โครงสร้างข้อมูลไม่ตรงกัน (พบข้อผิดพลาดที่คอลัมน์)";
    
    return "พบข้อผิดพลาดของระบบ (ดูรายละเอียดในกล่องข้อความด้านล่าง)";
}

function escapeHTML(str) {
    if (!str) return '';
    return String(str).replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag]));
}

function formatDateForPrint(dateStr) {
    if (!dateStr) return '';
    const datePart = String(dateStr).split(' ')[0];
    const parts = datePart.split('-');
    if (parts.length !== 3) return dateStr;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${parts[2].padStart(2, '0')}-${months[parseInt(parts[1], 10) - 1]}-${parts[0].substring(2)}`;
}

let _materialCategoriesCache = null;

/**
 * Load dynamic material taxonomy categories and sub-types from database.
 * Caches in sessionStorage to eliminate redundant network roundtrips.
 * @param {boolean} forceRefresh - If true, bypasses cache and fetches fresh data
 * @returns {Promise<{categories: Array, sub_types: Object, all_sub_types: Array}>}
 */
async function loadMaterialCategories(forceRefresh = false) {
    if (!forceRefresh && _materialCategoriesCache) {
        return _materialCategoriesCache;
    }

    if (!forceRefresh) {
        try {
            const cached = sessionStorage.getItem('mes_material_categories_cache');
            if (cached) {
                _materialCategoriesCache = JSON.parse(cached);
                return _materialCategoriesCache;
            }
        } catch (e) {
            console.warn('sessionStorage not accessible or corrupted', e);
        }
    }

    try {
        const res = await fetchAPI('get_material_categories', 'GET');
        if (res && res.success && res.data) {
            _materialCategoriesCache = res.data;
            try {
                sessionStorage.setItem('mes_material_categories_cache', JSON.stringify(res.data));
            } catch (e) {
                console.warn('Failed to cache material categories in sessionStorage', e);
            }
            return _materialCategoriesCache;
        }
    } catch (e) {
        console.error('Failed to load material categories from server', e);
    }

    return _materialCategoriesCache || { categories: [], sub_types: {}, all_sub_types: [] };
}

/**
 * Shared 2-sheet Excel builder for Location -> Part -> Pallet + Untagged Onhand reconciliation report.
 * Used by both inventoryDashboard.js and cycleCount.js.
 */
async function exportLocationPalletReport(params = {}) {
    if (typeof XLSX === 'undefined') {
        throw new Error('XLSX library not found');
    }

    const qs = new URLSearchParams();
    if (params.location_type) qs.set('location_type', params.location_type);
    if (params.location_id) qs.set('location_id', params.location_id);
    if (params.material_type) qs.set('material_type', params.material_type);
    if (params.sub_type) qs.set('sub_type', params.sub_type);
    if (params.search) qs.set('search', params.search);
    qs.set('hide_zero', params.hide_zero === false ? '0' : '1');

    if (typeof Swal !== 'undefined') {
        Swal.fire({
            title: 'กำลังเตรียมรายงานสรุปราย Location...',
            html: 'กำลังดึงข้อมูลพาเลทและกระทบยอดบัญชีคงเหลือ โปรดรอสักครู่...',
            allowOutsideClick: false,
            didOpen: () => Swal.showLoading()
        });
    }

    const res = await fetchAPI(`get_location_pallet_report&${qs.toString()}`, 'GET');
    if (!res || !res.success || !res.data) {
        return;
    }

    const report = res.data;
    const locations = Array.isArray(report.locations) ? report.locations : [];
    const summary = report.summary || {};

    if (locations.length === 0) {
        if (typeof Swal !== 'undefined') {
            Swal.fire('ไม่พบข้อมูล', 'ไม่พบยอดสต๊อกหรือพาเลทตามเงื่อนไขที่เลือก', 'info');
        }
        return;
    }

    const scopeText = [
        `กลุ่มคลัง: ${report.filters?.location_type || 'STORE'}`,
        params.location_label ? `พิกัด: ${params.location_label}` : '',
        (report.filters?.material_type && report.filters.material_type !== 'ALL')
            ? `หมวด: ${report.filters.material_type}${report.filters.sub_type && report.filters.sub_type !== 'ALL' ? ' / ' + report.filters.sub_type : ''}`
            : 'หมวด: ทั้งหมด'
    ].filter(Boolean).join(' | ');

    // Sheet 1: Hierarchical Summary by Location -> Part -> Pallet + Untagged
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

    // Sheet 2: Flat Raw Data table for Pivot / Filter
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
            const catLabel = `${item.material_type || '-'}${item.material_sub_type && item.material_sub_type !== '-' ? ' / ' + item.material_sub_type : ''}`;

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
                const poDateStr = [pal.po_number ? `PO: ${pal.po_number}` : '', pal.received_date && pal.received_date !== '-' ? pal.received_date : ''].filter(Boolean).join(' | ') || '-';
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
                const untaggedLabel = untagged >= 0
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
        params.location_label ? params.location_label.replace(/[\\/:*?"<>|]/g, '_') : (report.filters?.location_type || 'STORE'),
        report.filters?.material_type && report.filters.material_type !== 'ALL' ? report.filters.material_type : ''
    ].filter(Boolean).join('_');

    XLSX.writeFile(wb, `Location_Pallet_Report_${scopeSuffix}_${dateStr}.xlsx`);

    if (typeof Swal !== 'undefined') {
        Swal.fire({
            icon: 'success',
            title: 'ส่งออก Excel สำเร็จ',
            html: `ส่งออกข้อมูล <b>${summary.location_count || 0}</b> คลัง · <b>${summary.part_count || 0}</b> Part · <b>${summary.pallet_count || 0}</b> พาเลท เรียบร้อยแล้ว`,
            timer: 2200,
            showConfirmButton: false
        });
    }
}