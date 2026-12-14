// MES/page/storeManagement/script/inventoryDashboard.js
"use strict";

/** แสดงตัวเลขสวยงาม: จำนวนเต็มไม่มีทศนิยม, ทศนิยมแสดงแค่ที่จำเป็น */
function fmtQty(val) {
    const num = parseFloat(val);
    if (isNaN(num)) return '0';
    return Number.isInteger(num)
        ? num.toLocaleString()
        : num.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 3 });
}

let currentPage = 1;
let rowsPerPage = 100;
let totalPages = 1;
let detailsModalInstance;
let searchTimer;
let cycleCountModal;
let approvalModal;
let ccHistoryModal;

let materialSubTypes = {};

function setSort(sortValue, element) {
    document.getElementById('sortFilter').value = sortValue;
    const dropdownMenu = element.closest('.dropdown-menu');
    dropdownMenu.querySelectorAll('.dropdown-item').forEach(item => item.classList.remove('active'));
    element.classList.add('active');
    loadDashboardData();
}

function resetFilters() {
    const typeSelect = document.getElementById('locationTypeFilter');
    if (typeSelect) typeSelect.value = 'STORE';
    if (typeof updateLocationFilterDropdown === 'function') updateLocationFilterDropdown();
    
    const locSelect = document.getElementById('locationFilter');
    if (locSelect) locSelect.value = 'ALL';
    
    document.getElementById('materialFilter').value = 'ALL';
    const subTypeSelect = document.getElementById('categoryFilter');
    subTypeSelect.value = 'ALL';
    document.getElementById('hideZeroStock').checked = false;
    updateFilterSubTypeOptions('ALL');
    loadDashboardData();
}

function updateFilterSubTypeOptions(selectedType) {
    const subTypeSelect = document.getElementById('categoryFilter');
    const wrapper = document.getElementById('categoryFilterWrapper') || subTypeSelect;
    if (!subTypeSelect) return;
    
    wrapper.classList.remove('d-none');
    subTypeSelect.innerHTML = '<option value="ALL">All Sub-types</option>';
    
    if (!selectedType || selectedType === 'ALL') {
        const addedVals = new Set();
        Object.values(materialSubTypes).forEach(subArray => {
            if (Array.isArray(subArray)) {
                subArray.forEach(sub => {
                    if (sub && sub.val && !addedVals.has(sub.val)) {
                        addedVals.add(sub.val);
                        const opt = document.createElement('option');
                        opt.value = sub.val;
                        opt.textContent = sub.text || sub.name || sub.val;
                        subTypeSelect.appendChild(opt);
                    }
                });
            }
        });
    } else if (materialSubTypes[selectedType] && Array.isArray(materialSubTypes[selectedType])) {
        materialSubTypes[selectedType].forEach(sub => {
            if (sub && sub.val) {
                const opt = document.createElement('option');
                opt.value = sub.val;
                opt.textContent = sub.text || sub.name || sub.val;
                subTypeSelect.appendChild(opt);
            }
        });
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    try {
        const catData = await loadMaterialCategories();
        if (catData && catData.sub_types) {
            materialSubTypes = catData.sub_types;
        }
    } catch (e) {
        console.warn('Failed to load dynamic categories in inventoryDashboard', e);
    }
    updateFilterSubTypeOptions(document.getElementById('materialFilter')?.value || 'ALL');
    const detailsModalEl = document.getElementById('detailsModal');
    if (detailsModalEl) detailsModalInstance = new bootstrap.Modal(detailsModalEl);

    const historyModalEl = document.getElementById('ccHistoryModal');
    if (historyModalEl) ccHistoryModal = new bootstrap.Modal(historyModalEl);

    const cycleCountModalEl = document.getElementById('cycleCountModal');
    if (cycleCountModalEl) cycleCountModal = new bootstrap.Modal(cycleCountModalEl);

    const approvalModalEl = document.getElementById('approvalModal');
    if (approvalModalEl) approvalModal = new bootstrap.Modal(approvalModalEl);

    document.addEventListener('locationsLoaded', () => {
        loadDashboardData();
    });

    document.getElementById('locationTypeFilter')?.addEventListener('change', () => { 
        if (typeof updateLocationFilterDropdown === 'function') {
            updateLocationFilterDropdown();
        }
        currentPage = 1; 
        loadDashboardData(); 
    });
    document.getElementById('locationFilter')?.addEventListener('change', () => { currentPage = 1; loadDashboardData(); });
    document.getElementById('categoryFilter')?.addEventListener('change', () => { currentPage = 1; loadDashboardData(); });
    document.getElementById('materialFilter')?.addEventListener('change', (e) => { 
        updateFilterSubTypeOptions(e.target.value);
        currentPage = 1; 
        loadDashboardData(); 
    });
    document.getElementById('hideZeroStock')?.addEventListener('change', () => { currentPage = 1; loadDashboardData(); });
    document.getElementById('filterSearch')?.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            currentPage = 1; 
            loadDashboardData();
        }, 500);
    });

    checkPendingApprovals();
    setInterval(checkPendingApprovals, 30000);
});

async function loadDashboardData() {
    const locId = document.getElementById('locationFilter')?.value || 'ALL';
    const locType = document.getElementById('locationTypeFilter')?.value || 'ALL';
    const matType = document.getElementById('materialFilter')?.value || 'ALL';
    const category = document.getElementById('categoryFilter')?.value || 'ALL';
    const hideZero = document.getElementById('hideZeroStock')?.checked || false;
    const searchStr = encodeURIComponent(document.getElementById('filterSearch')?.value.trim() || '');
    const sortVal = document.getElementById('sortFilter')?.value || 'DEFAULT';

    const tbody = document.getElementById('dashboardTbody');
    const cardContainer = document.getElementById('dashboardCardContainer');
    
    if (tbody) tbody.innerHTML = '<tr><td colspan="11" class="text-center py-4"><i class="fas fa-spinner fa-spin fa-2x text-primary mb-2"></i><br>กำลังโหลดข้อมูล...</td></tr>';
    if (cardContainer) cardContainer.innerHTML = '<div class="text-center text-muted py-5"><i class="fas fa-spinner fa-spin fa-2x mb-3"></i><br>กำลังโหลดข้อมูล...</div>';

    try {
        const queryParams = `get_inventory_dashboard&location_id=${locId}&location_type=${locType}&material_type=${matType}&category=${category}&hide_zero=${hideZero}&sort=${sortVal}&search=${searchStr}&page=${currentPage}&limit=${rowsPerPage}`;
        const result = await fetchAPI(queryParams, 'GET');

        if (result.kpi) {
            document.getElementById('totalSkus').innerText = parseInt(result.kpi.total_skus || 0, 10).toLocaleString();
            document.getElementById('outOfStock').innerText = parseInt(result.kpi.out_of_stock || 0, 10).toLocaleString();
            document.getElementById('totalPending').innerText = fmtQty(result.kpi.total_pending_qty || 0);
            document.getElementById('totalValue').innerText = parseFloat(result.kpi.total_value || 0).toLocaleString(undefined, {minimumFractionDigits: 2});
        }

        if (!result.data || result.data.length === 0) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="11" class="text-center py-4 text-muted">ไม่พบข้อมูลสินค้าคงคลัง</td></tr>';
            if (cardContainer) cardContainer.innerHTML = '<div class="text-center text-muted py-5"><i class="fas fa-box-open fa-3x mb-3 text-secondary opacity-50"></i><br>ไม่พบข้อมูลในระบบ</div>';
            document.getElementById('paginationControls').innerHTML = '';
            document.getElementById('paginationInfo').innerText = 'แสดง 0 ถึง 0 จาก 0 รายการ';
            return;
        }

        let htmlTable = '';
        let htmlCards = '';

        result.data.forEach((row, index) => {
            const availableQty = parseInt(row.available_qty, 10) || 0;
            const pendingQty = parseInt(row.pending_qty, 10) || 0;
            const totalQty = parseInt(row.total_qty, 10) || 0;
            const isOutOfStock = availableQty <= 0;
            const runningNumber = ((currentPage - 1) * rowsPerPage) + index + 1;
            const badgeType = row.material_type === 'RM' ? 'bg-primary' : (row.material_type === 'FG' ? 'bg-success' : 'bg-secondary');
            const rowClass = isOutOfStock ? 'row-out-of-stock' : '';
            const borderLeftColor = isOutOfStock ? 'var(--bs-danger)' : (availableQty > 0 ? 'var(--bs-success)' : 'var(--bs-secondary)');

            htmlTable += `
                <tr class="${rowClass}">
                    <td class="text-center text-muted">${runningNumber}</td>
                    <td class="fw-bold text-primary">${escapeHTML(row.item_no)}</td>
                    <td class="text-muted">${escapeHTML(row.sap_no || '-')}</td>
                    <td class="text-truncate" style="max-width: 250px;" title="${escapeHTML(row.part_description || '-')}">${escapeHTML(row.part_description || '-')}</td>
                    <td class="text-center"><span class="badge ${badgeType}">${escapeHTML(row.material_type)}</span></td>
                    <td class="text-end text-warning fw-bold">${fmtQty(pendingQty)}</td>
                    <td class="text-end fw-bold ${isOutOfStock ? 'text-danger' : 'text-success'}" onclick="showItemDetails(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}')" title="คลิกเพื่อดูพิกัดและแท็กสินค้า" style="cursor: pointer;"><u>${fmtQty(availableQty)}</u></td>
                    <td class="text-end fw-bold text-dark">${fmtQty(totalQty)}</td>
                    <td class="text-end text-muted">${parseFloat(row.unit_price).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td class="text-end text-primary fw-bold">${parseFloat(row.total_value).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td class="text-center">
                        <div class="btn-group shadow-sm">
                            <button class="btn btn-sm btn-light border text-secondary" onclick="showItemDetails(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}')" title="ดูพิกัดสต็อก">
                                <i class="fas fa-search-location"></i>
                            </button>
                            <button class="btn btn-sm btn-light border text-warning" onclick="openCycleCountModal(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}')" title="นับ/ปรับสต็อก">
                                <i class="fas fa-clipboard-list"></i>
                            </button>
                            <button class="btn btn-sm btn-light border text-info" onclick="openCreateTransferModal(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}', ${availableQty})" title="โอนย้าย/ส่ง Shipping">
                                <i class="fas fa-exchange-alt"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;

            htmlCards += `
                <div class="card shadow-sm mb-3 border-0" style="border-left: 4px solid ${borderLeftColor} !important; border-radius: 0.5rem;">
                    <div class="card-body p-3">
                        
                        <div class="d-flex justify-content-between align-items-start mb-2">
                            <div class="d-flex flex-wrap gap-1">
                                <span class="badge ${badgeType}">${escapeHTML(row.material_type)}</span>
                                ${isOutOfStock ? '<span class="badge bg-danger">OUT OF STOCK</span>' : ''}
                            </div>
                            
                            <div class="btn-group shadow-sm flex-shrink-0 ms-2">
                                <button class="btn btn-sm btn-light border text-secondary" onclick="showItemDetails(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}')" style="width: 32px; height: 32px; padding:0;" title="ดูพิกัด">
                                    <i class="fas fa-search-location"></i>
                                </button>
                                <button class="btn btn-sm btn-light border-top border-bottom border-secondary-subtle text-warning" onclick="openCycleCountModal(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}')" style="width: 32px; height: 32px; padding:0;" title="นับ/ปรับสต็อก">
                                    <i class="fas fa-clipboard-list"></i>
                                </button>
                                <button class="btn btn-sm btn-light border text-info" onclick="openCreateTransferModal(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}', ${availableQty})" style="width: 32px; height: 32px; padding:0;" title="โอนย้าย/ส่ง Shipping">
                                    <i class="fas fa-exchange-alt"></i>
                                </button>
                            </div>
                        </div>
                        
                        <h6 class="fw-bold text-primary mb-1 mt-1" style="font-size: 1.1rem;">${escapeHTML(row.item_no)}</h6>
                        <div class="text-muted small mb-2 text-truncate">${escapeHTML(row.part_description || '-')}</div>
                        
                        <div class="row g-2 text-center mt-2 border-top pt-2" style="font-size: 0.85rem;">
                            <div class="col-4 border-end">
                                <div class="text-muted" style="font-size: 0.7rem;">Pending</div>
                                <div class="fw-bold text-warning">${fmtQty(pendingQty)}</div>
                            </div>
                            <div class="col-4 border-end" onclick="showItemDetails(${row.item_id}, '${escapeHTML(row.item_no)}', '${escapeHTML(row.part_description)}')" title="คลิกเพื่อดูพิกัดและแท็กสินค้า" style="cursor: pointer;">
                                <div class="text-muted" style="font-size: 0.7rem;">Available</div>
                                <div class="fw-bold ${isOutOfStock ? 'text-danger' : 'text-success'} fs-6"><u>${fmtQty(availableQty)}</u></div>
                            </div>
                            <div class="col-4">
                                <div class="text-muted" style="font-size: 0.7rem;">Total</div>
                                <div class="fw-bold text-dark">${fmtQty(totalQty)}</div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });

        if (tbody) tbody.innerHTML = htmlTable;
        if (cardContainer) cardContainer.innerHTML = htmlCards;

        if (result.pagination) {
            totalPages = result.pagination.total_pages || 1;
            renderPaginationControls(result.pagination.total_records);
        }

    } catch (err) {
        console.error("Dashboard Load Error:", err);
        if (tbody) tbody.innerHTML = `<tr><td colspan="11" class="text-center py-4 text-danger"><i class="fas fa-exclamation-triangle"></i> โหลดข้อมูลล้มเหลว</td></tr>`;
        if (cardContainer) cardContainer.innerHTML = `<div class="text-center py-4 text-danger"><i class="fas fa-exclamation-triangle fa-2x mb-2"></i><br>โหลดข้อมูลล้มเหลว</div>`;
    }
}

function renderPaginationControls(totalRecords) {
    const start = totalRecords === 0 ? 0 : ((currentPage - 1) * rowsPerPage) + 1;
    const end = Math.min(currentPage * rowsPerPage, totalRecords);
    document.getElementById('paginationInfo').innerText = `แสดง ${start} ถึง ${end} จาก ${totalRecords} รายการ`;

    const paginationUl = document.getElementById('paginationControls');
    paginationUl.innerHTML = '';
    if (totalPages <= 1) return;

    paginationUl.innerHTML += `<li class="page-item ${currentPage === 1 ? 'disabled' : ''}"><a class="page-link" href="#" onclick="changePage(${currentPage - 1}, event)">ก่อนหน้า</a></li>`;

    let startPage = Math.max(1, currentPage - 2);
    let endPage = Math.min(totalPages, startPage + 4);
    if (endPage - startPage < 4) { startPage = Math.max(1, endPage - 4); }

    for (let i = startPage; i <= endPage; i++) {
        paginationUl.innerHTML += `<li class="page-item ${currentPage === i ? 'active' : ''}"><a class="page-link" href="#" onclick="changePage(${i}, event)">${i}</a></li>`;
    }
    paginationUl.innerHTML += `<li class="page-item ${currentPage === totalPages ? 'disabled' : ''}"><a class="page-link" href="#" onclick="changePage(${currentPage + 1}, event)">ถัดไป</a></li>`;
}

function changePage(page, event) {
    if (event) event.preventDefault();
    if (page < 1 || page > totalPages) return;
    currentPage = page;
    loadDashboardData();
}

function changeRowsPerPage() {
    rowsPerPage = parseInt(document.getElementById('rowsPerPage').value);
    currentPage = 1;
    loadDashboardData();
}

async function showItemDetails(itemId, itemNo, itemDesc) {
    document.getElementById('modalItemNo').innerText = itemNo;
    document.getElementById('modalItemDesc').innerText = itemDesc || '-';
    
    const availTbody = document.getElementById('modalAvailTbody');
    const pendTbody = document.getElementById('modalPendTbody');
    const tagsTbody = document.getElementById('modalTagsTbody');
    
    availTbody.innerHTML = '<tr><td colspan="2" class="text-center py-3"><i class="fas fa-spinner fa-spin"></i></td></tr>';
    pendTbody.innerHTML = '<tr><td colspan="2" class="text-center py-3"><i class="fas fa-spinner fa-spin"></i></td></tr>';
    if(tagsTbody) tagsTbody.innerHTML = '<tr><td colspan="2" class="text-center py-3"><i class="fas fa-spinner fa-spin"></i></td></tr>';
    
    detailsModalInstance.show();

    try {
        const locFilterId = document.getElementById('locationFilter')?.value || 'ALL';
        const locTypeFilter = document.getElementById('locationTypeFilter')?.value || 'ALL';
        const [res, tagRes] = await Promise.all([
            fetchAPI(`get_item_details&item_id=${itemId}&location_id=${locFilterId}&location_type=${locTypeFilter}`, 'GET'),
            fetchAPI(`get_available_tags_for_item&item_code=${encodeURIComponent(itemNo)}&item_id=${itemId}&location_id=${locFilterId}`, 'GET').catch(e => ({data: []}))
        ]);
        
        let totalSystemStock = 0;
        let storeSystemStock = 0;
        let storeTagsStock = 0;
        
        availTbody.innerHTML = '';
        const overviewList = document.getElementById('overviewLocationsList');
        if(overviewList) overviewList.innerHTML = '';
        
        let availCount = 0;
        if (res.available_details && res.available_details.length > 0) {
            availCount = res.available_details.length;
            res.available_details.forEach(loc => {
                const qty = parseFloat(loc.qty);
                totalSystemStock += qty;
                if (loc.location_id == 1008 || (loc.location_name && loc.location_name.toUpperCase().includes('STORE'))) {
                    storeSystemStock += qty;
                }
                
                availTbody.innerHTML += `<tr style="height: 61px;"><td>${escapeHTML(loc.location_name)}</td><td class="text-end fw-bold ${qty < 0 ? 'text-danger' : 'text-success'} align-middle">${fmtQty(qty)}</td></tr>`;
                
                if (overviewList) {
                    overviewList.innerHTML += `
                        <div class="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                            <span class="text-dark fw-bold"><i class="fas fa-map-marker-alt text-primary me-2"></i> ${escapeHTML(loc.location_name)}</span>
                            <span class="badge ${qty < 0 ? 'bg-danger' : 'bg-success'} rounded-pill fs-6">${fmtQty(qty)}</span>
                        </div>
                    `;
                }
            });
        } else {
            availTbody.innerHTML = '<tr style="height: 61px;"><td colspan="2" class="text-center text-muted align-middle">ไม่มีของในคลัง</td></tr>';
            if (overviewList) overviewList.innerHTML = '<div class="text-center text-muted py-3">ไม่มีสต็อกในระบบ</div>';
        }
        
        const availBadge = document.getElementById('availCountBadge');
        if (availBadge) availBadge.innerText = availCount;

        const totalQtyEl = document.getElementById('modalItemTotalQty');
        if (totalQtyEl) {
            totalQtyEl.innerHTML = `
                <div class="text-muted small">ยอดรวมทั้งโรงงาน</div>
                <h4 class="fw-bold ${totalSystemStock < 0 ? 'text-danger' : 'text-success'} mb-0">${fmtQty(totalSystemStock)}</h4>
            `;
        }

        pendTbody.innerHTML = '';
        let pendCount = 0;
        if (res.pending_details && res.pending_details.length > 0) {
            pendCount = res.pending_details.length;
            res.pending_details.forEach(p => {
                pendTbody.innerHTML += `
                    <tr style="height: 61px;">
                        <td>
                            ${escapeHTML(p.tracking_no)}
                            <div class="small text-muted">PO: ${escapeHTML(p.po_number || '-')}</div>
                        </td>
                        <td class="text-end fw-bold text-warning align-middle">${fmtQty(parseInt(p.qty, 10))}</td>
                    </tr>`;
            });
        } else {
            pendTbody.innerHTML = '<tr style="height: 61px;"><td colspan="2" class="text-center text-muted align-middle">ไม่มีของรอรับเข้า</td></tr>';
        }
        
        const pendBadge = document.getElementById('pendCountBadge');
        if (pendBadge) pendBadge.innerText = pendCount;
        
        if (tagsTbody) {
            tagsTbody.innerHTML = '';
            let tagsCount = 0;
            if (tagRes.data && tagRes.data.length > 0) {
                tagsCount = tagRes.data.length;
                tagRes.data.forEach(t => {
                    const qty = parseInt(t.current_qty, 10);
                    if (t.location_id == 1008 || (t.location_name && t.location_name.toUpperCase().includes('STORE'))) {
                        storeTagsStock += qty;
                    }
                    
                    tagsTbody.innerHTML += `<tr style="height: 61px;">
                        <td>
                            ${escapeHTML(t.serial_no)}
                            <div class="small text-muted">Loc: ${escapeHTML(t.location_name || '-')} | Pallet: ${escapeHTML(t.warehouse_no || '-')}</div>
                        </td>
                        <td class="text-end fw-bold text-primary align-middle text-nowrap">
                            ${fmtQty(qty)}
                            ${CAN_MANAGE_WH ? `<button class="btn btn-sm btn-outline-danger ms-2 py-0 px-2 shadow-sm border-0" onclick="forceIssueTag('${t.serial_no}')" title="ตัดจ่ายแท็กนี้ออกจากสต็อก (ชดเชยการใช้มือ)"><i class="fas fa-sign-out-alt"></i></button>` : ''}
                        </td>
                    </tr>`;
                });
            } else {
                tagsTbody.innerHTML = '<tr style="height: 61px;"><td colspan="2" class="text-center text-muted align-middle">ไม่มีข้อมูลแท็ก</td></tr>';
            }
            
            const tagsBadge = document.getElementById('tagsCountBadge');
            if (tagsBadge) tagsBadge.innerText = tagsCount;
        }

        if (res.history_details) {
            window.currentLedgerData = res.history_details;
            renderItemLedger();
        } else {
            window.currentLedgerData = [];
            renderItemLedger();
        }
        
        const mismatchWarning = document.getElementById('mismatchWarningContainer');
        if (mismatchWarning) {
            if (storeSystemStock !== storeTagsStock) {
                mismatchWarning.classList.remove('d-none');
                mismatchWarning.innerHTML = `
                    <div class="alert alert-danger shadow-sm border-0 d-flex flex-wrap align-items-center justify-content-between p-3 rounded">
                        <div class="mb-2 mb-md-0">
                            <h6 class="fw-bold mb-1 text-danger"><i class="fas fa-exclamation-triangle me-2"></i> สต็อกคลัง Store ไม่ตรงกับยอดแท็กจริง!</h6>
                            <div class="small text-dark">
                                ยอดในระบบ (Store 1008): <strong class="fs-6">${storeSystemStock.toLocaleString()}</strong> 
                                <span class="mx-2 text-muted">|</span> 
                                ยอดแท็กจริงทั้งหมด: <strong class="fs-6 text-success">${storeTagsStock.toLocaleString()}</strong>
                            </div>
                        </div>
                        <button class="btn btn-warning fw-bold shadow-sm flex-shrink-0" onclick="syncStoreStockWithTags(${itemId})">
                            <i class="fas fa-sync-alt me-1"></i> ปรับสต็อกให้ตรงกับแท็ก
                        </button>
                    </div>
                `;
            } else {
                mismatchWarning.classList.add('d-none');
            }
        }
        
    } catch (err) {
        console.error(err);
        availTbody.innerHTML = '<tr><td colspan="2" class="text-center text-danger">เกิดข้อผิดพลาด</td></tr>';
        pendTbody.innerHTML = '<tr><td colspan="2" class="text-center text-danger">เกิดข้อผิดพลาด</td></tr>';
        if(tagsTbody) tagsTbody.innerHTML = '<tr><td colspan="2" class="text-center text-danger">เกิดข้อผิดพลาด</td></tr>';
    }
}

async function syncStoreStockWithTags(itemId) {
    // Step 1: Pre-fetch variance (dry run) to show in confirmation
    Swal.fire({ title: 'กำลังตรวจสอบยอดสต็อก...', allowOutsideClick: false, didOpen: () => { Swal.showLoading(); } });

    let tagQty = 0, stockQty = 0, variance = 0;
    try {
        const res = await fetchAPI(`get_sync_preview&item_id=${itemId}`, 'GET');
        if (!res || !res.success) { return; } // fetchAPI already shows error Swal
        tagQty   = res.data.tags_qty;
        stockQty = res.data.stock_qty;
        variance = res.data.variance;
    } catch (e) {
        Swal.fire('ข้อผิดพลาด', 'ไม่สามารถดึงข้อมูลสต็อกได้', 'error');
        return;
    }

    const varianceColor  = variance > 0 ? '#198754' : (variance < 0 ? '#dc3545' : '#6c757d');
    const varianceSign   = variance > 0 ? '+' : '';
    const varianceLabel  = variance === 0 ? 'ยอดตรงกันแล้ว ไม่ต้องปรับ' : `${varianceSign}${parseFloat(variance).toLocaleString()} pcs`;
    const actionLabel    = variance > 0 ? 'เพิ่มสต็อก' : (variance < 0 ? 'ลดสต็อก' : '-');

    // Step 2: Show confirmation with variance details
    const result = await Swal.fire({
        title: 'ยืนยันปรับยอดสต็อก?',
        html: `
            <div class="text-start" style="font-size:0.95rem;">
                <table class="table table-sm table-bordered mb-3">
                    <tr><td class="text-muted fw-semibold">ยอดแท็กจริง (Tags)</td><td class="fw-bold text-primary">${parseFloat(tagQty).toLocaleString()} pcs</td></tr>
                    <tr><td class="text-muted fw-semibold">ยอดระบบ (System)</td><td class="fw-bold">${parseFloat(stockQty).toLocaleString()} pcs</td></tr>
                    <tr><td class="text-muted fw-semibold">ผลต่าง (Variance)</td><td class="fw-bold" style="color:${varianceColor};">${varianceLabel}</td></tr>
                    ${variance !== 0 ? `<tr><td class="text-muted fw-semibold">การดำเนินการ</td><td class="fw-bold" style="color:${varianceColor};">${actionLabel}</td></tr>` : ''}
                </table>
                <div class="alert alert-warning py-2 mb-0 text-start" style="font-size:0.8rem;">
                    <i class="fas fa-exclamation-triangle me-1"></i> แนะนำให้ทำเฉพาะรายการที่เกิดบั๊ก Data Import ย้อนหลังเท่านั้น
                </div>
            </div>`,
        icon: variance === 0 ? 'info' : 'warning',
        showCancelButton: true,
        confirmButtonColor: variance === 0 ? '#6c757d' : '#198754',
        cancelButtonColor: '#6c757d',
        confirmButtonText: variance === 0 ? 'รับทราบ' : 'ยืนยันปรับยอด',
        cancelButtonText: 'ยกเลิก'
    });

    if (!result.isConfirmed || variance === 0) return;

    // Step 3: Execute sync
    Swal.fire({ title: 'กำลังปรับยอดสต็อก...', allowOutsideClick: false, didOpen: () => { Swal.showLoading(); } });
    const formData = new FormData();
    formData.append('item_id', itemId);
    const res = await fetchAPI('sync_store_stock_with_tags', 'POST', formData);
    if (res && res.success) {
        await Swal.fire('สำเร็จ!', `ปรับยอดสต็อกเรียบร้อย (${varianceSign}${parseFloat(variance).toLocaleString()} pcs)`, 'success');
        if (detailsModalInstance) detailsModalInstance.hide();
        loadDashboardData();
    }
}

function renderItemLedger() {
    const listContainer = document.getElementById('modalLedgerList');
    const filterSelect = document.getElementById('ledgerFilterSelect');
    if (!listContainer) return;

    listContainer.innerHTML = '';
    let data = window.currentLedgerData || [];

    // Client-side filter
    if (filterSelect && filterSelect.value === 'store') {
        data = data.filter(h => {
            const from = (h.from_loc || '').toUpperCase();
            const to = (h.to_loc || '').toUpperCase();
            return from.includes('STORE') || to.includes('STORE');
        });
    }

    if (data.length > 0) {
        data.forEach(h => {
            const qty = parseFloat(h.quantity);
            const qtyClass = qty > 0 ? 'text-success' : (qty < 0 ? 'text-danger' : 'text-secondary');
            
            let refHtml = escapeHTML(h.reference_id || '-');
            if (h.notes) {
                refHtml += `<div class="small text-muted text-truncate" style="max-width: 150px;" title="${escapeHTML(h.notes)}">${escapeHTML(h.notes)}</div>`;
            }
            
            const tdate = new Date(h.transaction_timestamp);
            const formattedDate = !isNaN(tdate.getTime()) 
                ? `${String(tdate.getDate()).padStart(2, '0')}/${String(tdate.getMonth() + 1).padStart(2, '0')}/${String(tdate.getFullYear()).slice(-2)} ${String(tdate.getHours()).padStart(2, '0')}:${String(tdate.getMinutes()).padStart(2, '0')}`
                : escapeHTML(h.transaction_timestamp);
            
            listContainer.innerHTML += `
                <div class="list-group-item px-3 py-2 border-bottom">
                    <div class="d-flex justify-content-between align-items-start mb-1">
                        <div>
                            <span class="badge bg-secondary bg-opacity-10 text-secondary border border-secondary-subtle rounded-pill me-1">${escapeHTML(h.transaction_type)}</span>
                            <span class="fw-bold small text-dark">${refHtml}</span>
                        </div>
                        <div class="text-end fw-bold ${qtyClass} fs-6 text-nowrap ms-2">
                            ${qty > 0 ? '+' : ''}${fmtQty(qty)}
                        </div>
                    </div>
                    <div class="d-flex justify-content-between align-items-end small">
                        <div class="text-muted text-truncate" style="max-width: 60%; font-size: 0.75rem;">
                             <i class="fas fa-map-marker-alt me-1"></i> ${escapeHTML(h.from_loc || '-')} <i class="fas fa-arrow-right mx-1 text-muted"></i> ${escapeHTML(h.to_loc || '-')}
                             <br>
                             <i class="fas fa-user me-1 mt-1"></i> ${escapeHTML(h.user_name || 'System')}
                        </div>
                        <div class="text-muted text-nowrap" style="font-size: 0.75rem;">${formattedDate}</div>
                    </div>
                </div>
            `;
        });
    } else {
        listContainer.innerHTML = '<div class="p-4 text-center text-muted">ไม่มีประวัติการทำรายการ</div>';
    }
}

function openCycleCountModal(itemId, itemNo, itemDesc) {
    document.getElementById('cycleCountForm').reset();
    document.getElementById('ccItemId').value = itemId;
    document.getElementById('ccItemNo').innerText = itemNo;
    document.getElementById('ccItemDesc').innerText = itemDesc || '-';

    const locSelect = document.getElementById('ccLocation');
    const filterSelect = document.getElementById('locationFilter');
    locSelect.innerHTML = '<option value="" selected disabled>เลือกคลังสินค้าที่ตรวจนับ...</option>';
    
    Array.from(filterSelect.options).forEach(opt => {
        if (opt.value !== 'ALL') {
            locSelect.add(new Option(opt.text, opt.value));
        }
    });

    const currentFilterLoc = document.getElementById('locationFilter').value;
    if (currentFilterLoc !== 'ALL') {
        locSelect.value = currentFilterLoc;
    }

    cycleCountModal.show();
    setTimeout(() => document.getElementById('ccActualQty').focus(), 500);
}

async function submitCycleCount(e) {
    e.preventDefault();
    
    if (!confirm('ยืนยันส่งยอดที่นับได้? (ระบบจะส่งคำขอไปให้หัวหน้าอนุมัติ)')) return;

    const formData = new FormData();
    formData.append('item_id', document.getElementById('ccItemId').value);
    formData.append('location_id', document.getElementById('ccLocation').value);
    formData.append('actual_qty', document.getElementById('ccActualQty').value);
    formData.append('remark', document.getElementById('ccRemark').value);

    const res = await fetchAPI('submit_cycle_count', 'POST', formData, 'btnSubmitCC');
    if (res) {
        showToast(res.message, 'var(--bs-success)');
        cycleCountModal.hide();
        checkPendingApprovals();
    }
}

function updateMainAlertBadge() {
    const c1 = parseInt(document.getElementById('badgePendingCount').innerText) || 0;
    const c2 = parseInt(document.getElementById('badgeTransferCount').innerText) || 0;
    const mainBadge = document.getElementById('badgeTotalAlert');
    
    if (mainBadge) {
        if (c1 + c2 > 0) mainBadge.classList.remove('d-none');
        else mainBadge.classList.add('d-none');
    }
}

// checkPendingApprovals is provided by storeApprovalCommon.js (window.checkPendingApprovals)
// Cycle count approval and Two-Tier Recount Protocol functions are provided by storeApprovalCommon.js
// (openApprovalModal, processApproval, openRecountDecisionModal, selectDecisionChoice, submitRecountDecision, submitRecountReject)


let currentCcHistoryData = [];
let isCcLocationsLoaded = false;

async function openCcHistoryModal() {
    if (!ccHistoryModal) {
        const historyModalEl = document.getElementById('ccHistoryModal');
        if (historyModalEl) ccHistoryModal = new bootstrap.Modal(historyModalEl);
    }
    
    // Set default date range to current month if empty
    const startInput = document.getElementById('ccFilterStartDate');
    const endInput = document.getElementById('ccFilterEndDate');
    if (startInput && !startInput.value) {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        startInput.value = `${y}-${m}-01`;
        endInput.value = `${y}-${m}-${d}`;
    }

    // Populate locations dropdown once
    if (!isCcLocationsLoaded) {
        const locSelect = document.getElementById('ccFilterLocation');
        if (locSelect) {
            try {
                const resLoc = await fetchAPI('get_location_zones', 'GET');
                if (resLoc && resLoc.locations) {
                    let html = '<option value="ALL">ทุกตำแหน่ง (All Locations)</option>';
                    resLoc.locations.forEach(l => {
                        const zoneSuffix = l.zone_name ? ` (${escapeHTML(l.zone_name)})` : '';
                        html += `<option value="${l.location_id}">${escapeHTML(l.location_name)}${zoneSuffix}</option>`;
                    });
                    locSelect.innerHTML = html;
                    isCcLocationsLoaded = true;
                }
            } catch (err) {
                console.warn('Could not populate cc locations filter', err);
            }
        }
    }

    ccHistoryModal.show();
    await loadCcHistoryData();
}

function setCcHistoryQuickPeriod(type) {
    const startInput = document.getElementById('ccFilterStartDate');
    const endInput = document.getElementById('ccFilterEndDate');
    if (!startInput || !endInput) return;

    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth(); // 0-indexed

    // Reset button states
    ['btnPeriodThisMonth', 'btnPeriodLastMonth', 'btnPeriod30Days'].forEach(id => {
        const b = document.getElementById(id);
        if (b) {
            b.classList.remove('active', 'btn-outline-primary');
            b.classList.add('btn-outline-secondary');
        }
    });

    if (type === 'this_month') {
        const b = document.getElementById('btnPeriodThisMonth');
        if (b) { b.classList.add('active', 'btn-outline-primary'); b.classList.remove('btn-outline-secondary'); }
        const mStr = String(m + 1).padStart(2, '0');
        const dStr = String(now.getDate()).padStart(2, '0');
        startInput.value = `${y}-${mStr}-01`;
        endInput.value = `${y}-${mStr}-${dStr}`;
    } else if (type === 'last_month') {
        const b = document.getElementById('btnPeriodLastMonth');
        if (b) { b.classList.add('active', 'btn-outline-primary'); b.classList.remove('btn-outline-secondary'); }
        const firstDayLastMonth = new Date(y, m - 1, 1);
        const lastDayLastMonth = new Date(y, m, 0);
        const ly = firstDayLastMonth.getFullYear();
        const lm = String(firstDayLastMonth.getMonth() + 1).padStart(2, '0');
        const ld = String(lastDayLastMonth.getDate()).padStart(2, '0');
        startInput.value = `${ly}-${lm}-01`;
        endInput.value = `${ly}-${lm}-${ld}`;
    } else if (type === 'last_30_days') {
        const b = document.getElementById('btnPeriod30Days');
        if (b) { b.classList.add('active', 'btn-outline-primary'); b.classList.remove('btn-outline-secondary'); }
        const past30 = new Date();
        past30.setDate(past30.getDate() - 30);
        const py = past30.getFullYear();
        const pm = String(past30.getMonth() + 1).padStart(2, '0');
        const pd = String(past30.getDate()).padStart(2, '0');
        const cy = now.getFullYear();
        const cm = String(now.getMonth() + 1).padStart(2, '0');
        const cd = String(now.getDate()).padStart(2, '0');
        startInput.value = `${py}-${pm}-${pd}`;
        endInput.value = `${cy}-${cm}-${cd}`;
    }

    loadCcHistoryData();
}

async function loadCcHistoryData() {
    const tbody = document.getElementById('ccHistoryTbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="12" class="text-center py-4"><i class="fas fa-spinner fa-spin fa-2x text-primary"></i><div class="text-muted small mt-2">กำลังโหลดประวัติและประมวลผลยอดกระทบสต็อก...</div></td></tr>';

    const startDate = document.getElementById('ccFilterStartDate')?.value || '';
    const endDate = document.getElementById('ccFilterEndDate')?.value || '';
    const locId = document.getElementById('ccFilterLocation')?.value || 'ALL';
    const status = document.getElementById('ccFilterStatus')?.value || 'ALL';
    const search = document.getElementById('ccFilterSearch')?.value?.trim() || '';

    const queryParams = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        location_id: locId,
        status: status,
        search: search
    });

    try {
        const res = await fetchAPI(`get_cycle_count_history&${queryParams.toString()}`, 'GET');
        tbody.innerHTML = '';
        currentCcHistoryData = res.data || [];

        // Update Summary KPIs
        const sum = res.summary || {};
        const elTotal = document.getElementById('ccSummaryTotal');
        const elApp = document.getElementById('ccSummaryApproved');
        const elRej = document.getElementById('ccSummaryRejected');
        const elDiffQty = document.getElementById('ccSummaryDiffQty');
        const elAbsDiff = document.getElementById('ccSummaryAbsDiffValue');
        const elNetDiff = document.getElementById('ccSummaryNetDiffValue');

        if (elTotal) elTotal.textContent = (sum.total_records || 0).toLocaleString();
        if (elApp) elApp.textContent = (sum.approved_count || 0).toLocaleString();
        if (elRej) elRej.textContent = (sum.rejected_count || 0).toLocaleString();
        
        if (elDiffQty) {
            const diffQty = parseFloat(sum.total_diff_qty || 0);
            elDiffQty.textContent = (diffQty > 0 ? '+' : '') + diffQty.toLocaleString();
            elDiffQty.className = 'fw-bold ' + (diffQty > 0 ? 'text-success' : (diffQty < 0 ? 'text-danger' : 'text-secondary'));
        }

        if (elAbsDiff) {
            elAbsDiff.textContent = (parseFloat(sum.total_diff_value || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ฿';
        }

        if (elNetDiff) {
            const netVal = parseFloat(sum.net_diff_value || 0);
            elNetDiff.textContent = (netVal > 0 ? '+' : '') + netVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ฿';
            elNetDiff.className = 'fw-bold ' + (netVal > 0 ? 'text-success' : (netVal < 0 ? 'text-danger' : 'text-primary'));
        }

        if (!currentCcHistoryData || currentCcHistoryData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="12" class="text-center text-muted py-4"><i class="fas fa-inbox fa-2x mb-2 d-block opacity-50"></i>ไม่พบประวัติการตรวจนับตามเงื่อนไขที่เลือก</td></tr>';
            return;
        }

        let seq = 1;
        currentCcHistoryData.forEach(row => {
            const diff = parseFloat(row.diff_qty);
            const diffClass = diff > 0 ? 'text-success' : (diff < 0 ? 'text-danger' : 'text-muted');
            const diffSign = diff > 0 ? '+' : '';
            const netVal = parseFloat(row.net_diff_value || 0);
            const netValSign = netVal > 0 ? '+' : '';
            const netValClass = netVal > 0 ? 'text-success' : (netVal < 0 ? 'text-danger' : 'text-muted');
            
            const serialBadge = row.serial_no 
                ? `<div class="font-monospace text-muted small"><i class="fas fa-barcode me-1 opacity-75"></i>${escapeHTML(row.serial_no)}</div>` 
                : '<span class="text-muted small">-</span>';
            
            let badge = '<span class="badge bg-secondary">UNKNOWN</span>';
            if (row.status === 'APPROVED') {
                badge = '<span class="badge bg-success"><i class="fas fa-check-circle me-1"></i>APPROVED</span>';
            } else if (row.status === 'REJECTED') {
                badge = '<span class="badge bg-danger"><i class="fas fa-times-circle me-1"></i>REJECTED</span>';
            } else if (row.status === 'PENDING') {
                badge = '<span class="badge bg-warning text-dark"><i class="fas fa-clock me-1"></i>PENDING</span>';
            }

            const dateStr = row.count_date ? row.count_date.substring(0, 10) : '-';
            const unitPrice = parseFloat(row.unit_price || 0);

            const tr = `
                <tr>
                    <td class="text-center text-muted small">${seq++}</td>
                    <td class="text-muted small">${dateStr}</td>
                    <td>
                        <div class="fw-bold text-primary" title="${escapeHTML(row.part_description || '')}">${escapeHTML(row.item_no)}</div>
                        <div class="text-muted text-truncate" style="max-width: 220px; font-size: 0.72rem;">${escapeHTML(row.part_description || '-')}</div>
                    </td>
                    <td>${serialBadge}</td>
                    <td>
                        <span class="fw-semibold text-dark">${escapeHTML(row.location_name)}</span>
                        <div class="text-muted" style="font-size: 0.7rem;">${escapeHTML(row.zone_name || '')}</div>
                    </td>
                    <td class="text-end text-muted">${unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td class="text-end text-secondary fw-semibold">${parseFloat(row.system_qty).toLocaleString()}</td>
                    <td class="text-end fw-bold text-dark">${parseFloat(row.actual_qty).toLocaleString()}</td>
                    <td class="text-end fw-bold ${diffClass}">${diffSign}${diff.toLocaleString()}</td>
                    <td class="text-end fw-bold ${netValClass}">${netValSign}${netVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td class="text-center">${badge}</td>
                    <td class="small" style="font-size: 0.75rem;">
                        <div><span class="text-muted">นับ:</span> ${escapeHTML(row.counter_name || '-')}</div>
                        <div><span class="text-muted">อนุมัติ:</span> <span class="fw-bold">${escapeHTML(row.approver_name || '-')}</span></div>
                    </td>
                </tr>
            `;
            tbody.innerHTML += tr;
        });
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="12" class="text-center text-danger py-4"><i class="fas fa-exclamation-triangle me-1"></i> เกิดข้อผิดพลาดในการโหลดประวัติ</td></tr>';
        console.error('Error loading CC history:', e);
    }
}

function exportCcHistoryExcel() {
    if (!currentCcHistoryData || currentCcHistoryData.length === 0) {
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                icon: 'warning',
                title: 'ไม่มีข้อมูลสำหรับส่งออก',
                text: 'ไม่พบรายการตรวจนับตามเงื่อนไขที่เลือก กรุณาตรวจสอบตัวกรอง',
                confirmButtonText: 'ตกลง'
            });
        } else {
            alert('ไม่มีข้อมูลสำหรับส่งออก');
        }
        return;
    }

    const headers = [
        'ลำดับ',
        'วันที่ตรวจนับ',
        'เวลาอนุมัติ',
        'รหัสสินค้า (Item No)',
        'รายละเอียดสินค้า (Description)',
        'Serial No (Tag)',
        'ตำแหน่งจัดเก็บ (Location)',
        'โซน (Zone)',
        'ราคาต่อหน่วย (บาท)',
        'ยอดระบบ (System Qty)',
        'ยอดตรวจจริง (Actual Qty)',
        'ผลต่าง (Diff Qty)',
        'มูลค่าดิฟรวม (บาท)',
        'มูลค่าดิฟสุทธิ (บาท)',
        'สถานะ (Status)',
        'ผู้ตรวจนับ (Counted By)',
        'ผู้อนุมัติ (Approved By)',
        'หมายเหตุ (Remark)'
    ];

    const escapeCsv = (str) => {
        if (str === null || str === undefined) return '""';
        const val = String(str).replace(/"/g, '""');
        return `"${val}"`;
    };

    let csvContent = '\uFEFF' + headers.map(escapeCsv).join(',') + '\r\n';

    currentCcHistoryData.forEach((r, idx) => {
        const row = [
            idx + 1,
            r.count_date ? r.count_date.substring(0, 10) : '',
            r.approved_at || '',
            r.item_no || '',
            r.part_description || '',
            r.serial_no || '',
            r.location_name || '',
            r.zone_name || '',
            parseFloat(r.unit_price || 0).toFixed(2),
            parseFloat(r.system_qty || 0),
            parseFloat(r.actual_qty || 0),
            parseFloat(r.diff_qty || 0),
            parseFloat(r.diff_value || 0).toFixed(2),
            parseFloat(r.net_diff_value || 0).toFixed(2),
            r.status || '',
            r.counter_name || '',
            r.approver_name || '',
            r.remark || ''
        ];
        csvContent += row.map(escapeCsv).join(',') + '\r\n';
    });

    const startDate = document.getElementById('ccFilterStartDate')?.value || 'start';
    const endDate = document.getElementById('ccFilterEndDate')?.value || 'end';
    const filename = `Cycle_Count_Audit_${startDate}_to_${endDate}.csv`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function printCcAuditReport() {
    const startDate = document.getElementById('ccFilterStartDate')?.value || '';
    const endDate = document.getElementById('ccFilterEndDate')?.value || '';
    const locId = document.getElementById('ccFilterLocation')?.value || 'ALL';
    const status = document.getElementById('ccFilterStatus')?.value || 'ALL';
    const search = document.getElementById('ccFilterSearch')?.value?.trim() || '';

    const queryParams = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        location_id: locId,
        status: status,
        search: search
    });

    const url = `print_cycle_count_audit.php?${queryParams.toString()}`;
    window.open(url, '_blank');
}

function toggleMobileCards() {
    const container = document.getElementById('kpiContainer');
    const btn = document.getElementById('btnToggleCards');
    const icon = btn.querySelector('i');
    
    if (container.classList.contains('d-none')) {
        container.classList.remove('d-none');
        btn.classList.remove('btn-primary', 'text-white');
        btn.classList.add('btn-outline-primary');
        icon.className = 'fas fa-eye-slash'; 
    } else {
        container.classList.add('d-none');
        btn.classList.remove('btn-outline-primary');
        btn.classList.add('btn-primary', 'text-white');
        icon.className = 'fas fa-eye'; 
    }
}

let createTransferModalInst;
let confirmTransferModalInst;

document.addEventListener('DOMContentLoaded', () => {
    const ctModalEl = document.getElementById('createTransferModal');
    if(ctModalEl) createTransferModalInst = new bootstrap.Modal(ctModalEl);
    
    const cfModalEl = document.getElementById('confirmTransferModal');
    if(cfModalEl) confirmTransferModalInst = new bootstrap.Modal(cfModalEl);

    checkPendingTransfers();
    setInterval(checkPendingTransfers, 30000);
});

let currentTransferTags = [];

async function openCreateTransferModal(itemId, itemNo, itemDesc, availQty) {
    document.getElementById('formCreateTransfer').reset();
    document.getElementById('transItemId').value = itemId;
    document.getElementById('transItemNo').innerText = itemNo;
    document.getElementById('transItemDesc').innerText = itemDesc || '-';
    document.getElementById('transAvailQty').innerText = fmtQty(availQty);
    
    const filterSelect = document.getElementById('locationFilter');
    const fromLoc = document.getElementById('transFromLoc');
    const toLoc = document.getElementById('transToLoc');
    
    fromLoc.innerHTML = '<option value="" selected disabled>เลือกต้นทาง...</option>';
    toLoc.innerHTML = '<option value="" selected disabled>เลือกปลายทาง...</option>';
    
    Array.from(filterSelect.options).forEach(opt => {
        if (opt.value !== 'ALL') {
            fromLoc.add(new Option(opt.text, opt.value));
            toLoc.add(new Option(opt.text, opt.value));
            
            if(opt.text.toUpperCase().includes('SHIPPING')) {
                toLoc.value = opt.value;
            }
        }
    });

    const tagContainer = document.getElementById('transTagContainer');
    if (tagContainer) {
        tagContainer.innerHTML = '<div class="text-muted small">กำลังโหลดแท็ก...</div>';
        currentTransferTags = [];
        fetchAPI(`get_available_tags_for_item&item_code=${encodeURIComponent(itemNo)}&item_id=${itemId}&location_id=ALL`, 'GET')
            .then(res => {
                if (res.data && res.data.length > 0) {
                    currentTransferTags = res.data;
                    let html = '';
                    res.data.forEach(t => {
                        html += `
                        <div class="form-check mb-1">
                            <input class="form-check-input trans-tag-checkbox" type="checkbox" value="${t.serial_no}" id="tag_${t.serial_no}" onchange="onTransferTagChange()">
                            <label class="form-check-label" style="font-size: 0.9rem; cursor: pointer;" for="tag_${t.serial_no}">
                                Tag: <strong>${t.serial_no}</strong> (Qty: ${fmtQty(t.current_qty)}) - ${t.location_name || t.location_id}
                            </label>
                        </div>`;
                    });
                    tagContainer.innerHTML = html;
                    document.getElementById('transQty').readOnly = true;
                    document.getElementById('transFromLoc').style.pointerEvents = 'none';
                    document.getElementById('transFromLoc').classList.add('bg-light');
                } else {
                    tagContainer.innerHTML = '<div class="text-muted small">ระบุจำนวนเอง (ไม่มีแท็กพร้อมใช้)</div>';
                    document.getElementById('transQty').readOnly = false;
                }
            })
            .catch(() => {
                tagContainer.innerHTML = '<div class="text-danger small">ไม่สามารถโหลดแท็กได้ (Manual QTY)</div>';
            });
    }

    createTransferModalInst.show();
    setTimeout(() => document.getElementById('transQty').focus(), 500);
}

function onTransferTagChange() {
    const checkboxes = document.querySelectorAll('.trans-tag-checkbox:checked');
    const fromLoc = document.getElementById('transFromLoc');
    const qtyInput = document.getElementById('transQty');
    
    if (!fromLoc || !qtyInput) return;
    
    const selectedSerials = Array.from(checkboxes).map(cb => cb.value).filter(val => val !== "");
    
    if (selectedSerials.length > 0 && currentTransferTags.length > 0) {
        let totalQty = 0;
        let firstLocId = null;
        let locMismatch = false;
        
        selectedSerials.forEach(serial => {
            const tag = currentTransferTags.find(t => t.serial_no === serial);
            if (tag) {
                totalQty += parseFloat(tag.current_qty);
                if (firstLocId === null) {
                    firstLocId = tag.location_id;
                } else if (firstLocId !== tag.location_id) {
                    locMismatch = true;
                }
            }
        });
        
        qtyInput.value = totalQty;
        qtyInput.readOnly = true; // ล็อคไม่ให้แก้ไขจำนวน ถ้าระบุแท็ก
        
        if (!locMismatch && firstLocId !== null) {
            fromLoc.value = firstLocId;
            fromLoc.style.pointerEvents = 'none';
            fromLoc.classList.add('bg-light');
        } else {
            // หากเผลอเลือกแท็กจากคนละคลัง ให้เปิดให้เลือกคลังเอง (หรืออาจจะจัดการแยก Request ที่หลังบ้าน)
            fromLoc.style.pointerEvents = 'auto';
            fromLoc.classList.remove('bg-light');
        }
    } else {
        qtyInput.readOnly = false;
        fromLoc.style.pointerEvents = 'auto';
        fromLoc.classList.remove('bg-light');
    }
}

async function submitTransferRequest(e) {
    e.preventDefault();
    if (!confirm('ยืนยันสร้างรายการโอนย้าย? (สถานะจะเป็น รอรับของ)')) return;

    const formData = new FormData();
    formData.append('item_id', document.getElementById('transItemId').value);
    formData.append('from_loc_id', document.getElementById('transFromLoc').value);
    formData.append('to_loc_id', document.getElementById('transToLoc').value);
    formData.append('quantity', document.getElementById('transQty').value);
    formData.append('remark', document.getElementById('transRemark').value);
    
    const checkboxes = document.querySelectorAll('.trans-tag-checkbox:checked');
    if (checkboxes.length > 0) {
        const selectedTags = Array.from(checkboxes).map(cb => cb.value).filter(val => val !== "");
        if (selectedTags.length > 0) {
            formData.append('transfer_tags', selectedTags.join(','));
        }
    }

    const res = await fetchAPI('create_transfer_request', 'POST', formData, 'btnSubmitTransfer');
    if (res) {
        showToast(res.message, 'var(--bs-success)');
        createTransferModalInst.hide();
        checkPendingTransfers();
        loadDashboardData();
    }
}

async function checkPendingTransfers() {
    try {
        const res = await fetchAPI('get_pending_transfers', 'GET');
        const badge = document.getElementById('badgeTransferCount');
        if (res && badge) {
            if (res.count > 0) {
                badge.innerText = res.count;
                badge.classList.remove('d-none');
            } else {
                badge.innerText = '0';
                badge.classList.add('d-none');
            }
            updateMainAlertBadge();
        }
    } catch (e) { console.error(e); }
}

let pendingSearchTimer;
document.getElementById('pendingSearch')?.addEventListener('input', () => {
    clearTimeout(pendingSearchTimer);
    pendingSearchTimer = setTimeout(() => { loadPendingTransfers(); }, 500);
});

let pendingCurrentPage = 1;
let pendingRowsPerPage = 100;
let pendingTotalPages = 1;

function openConfirmTransferModal() {
    document.getElementById('pendingTypeFilter').value = 'ALL'; 
    document.getElementById('pendingSearch').value = ''; 
    document.getElementById('selectAllTransfers').checked = false;
    pendingCurrentPage = 1;
    updateBulkButton();
    confirmTransferModalInst.show();
    loadPendingTransfers();
}

async function loadPendingTransfers() {
    const tbody = document.getElementById('pendingTransferTbody');
    const typeFilter = document.getElementById('pendingTypeFilter').value;
    const searchStr = encodeURIComponent(document.getElementById('pendingSearch').value.trim());
    
    tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4"><i class="fas fa-spinner fa-spin fa-2x text-primary"></i></td></tr>';
    document.getElementById('selectAllTransfers').checked = false;
    updateBulkButton();

    try {
        const res = await fetchAPI(`get_pending_transfers&type=${typeFilter}&search=${searchStr}&page=${pendingCurrentPage}&limit=${pendingRowsPerPage}`, 'GET');
        tbody.innerHTML = '';
        
        if (!res.data || res.data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">ไม่มีรายการที่ตรงกับเงื่อนไข</td></tr>';
            document.getElementById('pendingPaginationInfo').innerText = 'แสดง 0 ถึง 0 จาก 0 รายการ';
            document.getElementById('pendingPaginationControls').innerHTML = '';
            return;
        }

        res.data.forEach(row => {
            const isReplacement = row.notes && row.notes.includes('Replacement');
            const typeBadge = isReplacement ? '<span class="badge bg-danger ms-1">ชดเชยของเสีย</span>' : '';

            const tr = `
                <tr>
                    <td class="text-center px-2">
                        <input class="form-check-input transfer-checkbox shadow-sm" type="checkbox" value="${row.transfer_id}" onchange="updateBulkButton()" style="transform: scale(1.2); cursor:pointer;">
                    </td>
                    <td class="px-2 text-muted small">${row.created_at.substring(0,16)}</td>
                    <td class="fw-bold text-primary" title="${escapeHTML(row.part_description)}">${escapeHTML(row.item_no)} ${typeBadge}</td>
                    <td>
                        <span class="badge bg-secondary">${escapeHTML(row.from_loc)}</span> 
                        <i class="fas fa-arrow-right text-muted mx-1"></i> 
                        <span class="badge bg-info text-dark">${escapeHTML(row.to_loc)}</span>
                    </td>
                    <td class="text-end fw-bold text-dark fs-6">${parseFloat(row.quantity).toLocaleString()}</td>
                    <td class="small">${escapeHTML(row.requester)}</td>
                    <td class="small text-truncate" style="max-width: 150px;" title="${escapeHTML(row.notes)}">${escapeHTML(row.notes || '-')}</td>
                    <td class="text-center px-3">
                        <div class="btn-group shadow-sm">
                            <button class="btn btn-sm btn-success fw-bold" onclick="processTransfer(${row.transfer_id}, 'COMPLETED')" title="รับของเข้าปลายทาง"><i class="fas fa-check"></i></button>
                            <button class="btn btn-sm btn-danger fw-bold" onclick="processTransfer(${row.transfer_id}, 'CANCELLED')" title="ยกเลิกรายการ"><i class="fas fa-times"></i></button>
                        </div>
                    </td>
                </tr>
            `;
            tbody.innerHTML += tr;
        });

        if (res.pagination) {
            pendingTotalPages = res.pagination.total_pages || 1;
            renderPendingPagination(res.pagination.total_records);
        }

    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-danger py-4">เกิดข้อผิดพลาดในการโหลดข้อมูล</td></tr>';
    }
}

function renderPendingPagination(totalRecords) {
    const start = totalRecords === 0 ? 0 : ((pendingCurrentPage - 1) * pendingRowsPerPage) + 1;
    const end = Math.min(pendingCurrentPage * pendingRowsPerPage, totalRecords);
    document.getElementById('pendingPaginationInfo').innerText = `แสดง ${start} ถึง ${end} จาก ${totalRecords} รายการ`;

    const paginationUl = document.getElementById('pendingPaginationControls');
    paginationUl.innerHTML = '';
    if (pendingTotalPages <= 1) return;

    paginationUl.innerHTML += `<li class="page-item ${pendingCurrentPage === 1 ? 'disabled' : ''}"><a class="page-link" href="#" onclick="changePendingPage(${pendingCurrentPage - 1}, event)">ก่อนหน้า</a></li>`;

    let startPage = Math.max(1, pendingCurrentPage - 2);
    let endPage = Math.min(pendingTotalPages, startPage + 4);
    if (endPage - startPage < 4) { startPage = Math.max(1, endPage - 4); }

    for (let i = startPage; i <= endPage; i++) {
        paginationUl.innerHTML += `<li class="page-item ${pendingCurrentPage === i ? 'active' : ''}"><a class="page-link" href="#" onclick="changePendingPage(${i}, event)">${i}</a></li>`;
    }
    paginationUl.innerHTML += `<li class="page-item ${pendingCurrentPage === pendingTotalPages ? 'disabled' : ''}"><a class="page-link" href="#" onclick="changePendingPage(${pendingCurrentPage + 1}, event)">ถัดไป</a></li>`;
}

function changePendingPage(page, event) {
    if (event) event.preventDefault();
    if (page < 1 || page > pendingTotalPages) return;
    pendingCurrentPage = page;
    loadPendingTransfers();
}

function toggleSelectAllTransfers(checkbox) {
    const checkboxes = document.querySelectorAll('.transfer-checkbox');
    checkboxes.forEach(cb => cb.checked = checkbox.checked);
    updateBulkButton();
}

function updateBulkButton() {
    const checkedCount = document.querySelectorAll('.transfer-checkbox:checked').length;
    const btnApprove = document.getElementById('btnBulkApprove');
    const btnReject = document.getElementById('btnBulkReject');
    document.getElementById('selectedCount').innerText = checkedCount;
    
    if (checkedCount > 0) {
        btnApprove.classList.remove('d-none');
        if(btnReject) btnReject.classList.remove('d-none');
    } else {
        btnApprove.classList.add('d-none');
        if(btnReject) btnReject.classList.add('d-none');
        document.getElementById('selectAllTransfers').checked = false;
    }
}

async function bulkProcessTransfer(status) {
    const checkboxes = document.querySelectorAll('.transfer-checkbox:checked');
    const transferIds = Array.from(checkboxes).map(cb => cb.value);
    
    if (transferIds.length === 0) return;
    
    const confirmMsg = status === 'COMPLETED' 
        ? `ยืนยันการอนุมัติรับของจำนวน ${transferIds.length} รายการ หรือไม่?` 
        : `ยืนยันการปฏิเสธคำขอจำนวน ${transferIds.length} รายการ หรือไม่?`;
        
    const { isConfirmed } = await Swal.fire({
        title: 'ยืนยันการทำรายการ',
        text: confirmMsg,
        icon: status === 'COMPLETED' ? 'question' : 'warning',
        showCancelButton: true,
        confirmButtonColor: status === 'COMPLETED' ? '#198754' : '#dc3545',
        cancelButtonColor: '#6c757d',
        confirmButtonText: status === 'COMPLETED' ? '<i class="fas fa-check"></i> ยืนยันอนุมัติ' : '<i class="fas fa-times"></i> ยืนยันปฏิเสธ',
        cancelButtonText: 'ยกเลิก'
    });
    
    if (!isConfirmed) return;

    const formData = new FormData();
    formData.append('transfer_ids', JSON.stringify(transferIds));
    formData.append('action_status', status);

    const res = await fetchAPI('bulk_process_transfer_request', 'POST', formData);
    if (res) {
        showToast(res.message, 'var(--bs-success)');
        loadPendingTransfers(); 
        checkPendingTransfers(); 
        loadDashboardData(); 
    }
}

async function processTransfer(transferId, status) {
    let msg = status === 'COMPLETED' ? 'ยืนยันรับของเข้าปลายทาง (ตัดสต็อกจริง)?' : 'ต้องการยกเลิกคำขอนี้ใช่หรือไม่?';
    
    const { isConfirmed } = await Swal.fire({
        title: 'ยืนยันการทำรายการ',
        text: msg,
        icon: status === 'COMPLETED' ? 'question' : 'warning',
        showCancelButton: true,
        confirmButtonColor: status === 'COMPLETED' ? '#198754' : '#dc3545',
        cancelButtonColor: '#6c757d',
        confirmButtonText: status === 'COMPLETED' ? '<i class="fas fa-check"></i> ยืนยันรับของ' : '<i class="fas fa-times"></i> ยกเลิกคำขอ',
        cancelButtonText: 'ปิด'
    });
    
    if (!isConfirmed) return;

    const formData = new FormData();
    formData.append('transfer_id', transferId);
    formData.append('action_status', status);

    const res = await fetchAPI('process_transfer_request', 'POST', formData);
    if (res) {
        showToast(res.message, 'var(--bs-success)');
        loadPendingTransfers();
        checkPendingTransfers();
        loadDashboardData();
    }
}

window.exportInventoryData = async function() {
    const locId = document.getElementById('locationFilter')?.value || 'ALL';
    const locSelect = document.getElementById('locationFilter');
    const rawLocName = locSelect ? locSelect.options[locSelect.selectedIndex].text : 'All Locations';
    const locTypeSelect = document.getElementById('locationTypeFilter');
    const locType = locTypeSelect?.value || 'ALL';
    const locTypeText = locTypeSelect ? locTypeSelect.options[locTypeSelect.selectedIndex].text : 'All Types';
    const locName = (locId === 'ALL' && locType !== 'ALL')
        ? `${locTypeText} — All Locations`
        : rawLocName;
    const shortScopeName = (locId === 'ALL')
        ? (locType !== 'ALL' ? locType : 'All_Factory')
        : rawLocName;
    const matType = document.getElementById('materialFilter')?.value || 'ALL';
    const hideZero = document.getElementById('hideZeroStock')?.checked || false;
    const searchStr = document.getElementById('filterSearch')?.value.trim() || '';

    let optionsHtml = `
        <div class="text-start mt-3" style="font-size: 0.95rem;">
            <div class="form-check mb-3">
                <input class="form-check-input" type="radio" name="exportType" id="expCurrent" value="CURRENT" checked>
                <label class="form-check-label fw-bold text-primary" for="expCurrent">
                    1. Export ตามตารางที่เห็นอยู่ตอนนี้ (${escapeHTML(shortScopeName)})
                    <div class="small text-muted fw-normal mt-1">ดึงเฉพาะยอดของ <b>${escapeHTML(locName)}</b> ตามตัวกรองปัจจุบัน</div>
                </label>
            </div>
    `;

    if (locId !== 'ALL') {
        optionsHtml += `
            <div class="form-check mb-3">
                <input class="form-check-input" type="radio" name="exportType" id="expFilter" value="FILTER">
                <label class="form-check-label fw-bold text-success" for="expFilter">
                    2. Export พิกัด "${escapeHTML(rawLocName)}" ทั้งหมด
                    <div class="small text-muted fw-normal mt-1">โหลดของทั้งหมดในพิกัดนี้ (ยกเลิกคำค้นหา)</div>
                </label>
            </div>
        `;
    }

    optionsHtml += `
            <div class="form-check mb-3">
                <input class="form-check-input" type="radio" name="exportType" id="expAll" value="ALL">
                <label class="form-check-label fw-bold text-danger" for="expAll">
                    3. Export แยกตามพิกัดย่อยใน "${escapeHTML(locType !== 'ALL' ? locTypeText : 'ทุกคลัง')}" (แยกชีท + ผูกสูตรรวม)
                    <div class="small text-muted fw-normal mt-1">แต่ละพิกัดในกลุ่ม ${escapeHTML(locType !== 'ALL' ? locType : 'ALL')} จะแยกเป็น 1 ชีท และมีชีท Summary รวมยอด</div>
                </label>
            </div>
            <div class="form-check mb-2">
                <input class="form-check-input" type="radio" name="exportType" id="expPalletDetail" value="PALLET_DETAIL">
                <label class="form-check-label fw-bold text-dark" for="expPalletDetail">
                    4. Export รายละเอียดราย Location แจกแจงรายพาเลท (ตรงตามยอดบัญชี 100%)
                    <div class="small text-muted fw-normal mt-1">แสดงรายการแต่ละพาเลท/เลขแท็ก พร้อมบรรทัดยอดบัญชีที่ยังไม่ได้ผูกแท็ก (2 ชีต: สรุปตามคลัง + ข้อมูลดิบ)</div>
                </label>
            </div>
        </div>
    `;

    const { value: exportType } = await Swal.fire({
        title: 'เลือกรูปแบบการ Export',
        html: optionsHtml,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: '<i class="fas fa-file-excel me-1"></i> เริ่ม Export',
        cancelButtonText: 'ยกเลิก',
        confirmButtonColor: '#198754',
        preConfirm: () => {
            const checked = document.querySelector('input[name="exportType"]:checked');
            return checked ? checked.value : null;
        }
    });

    if (!exportType) return;

    if (exportType === 'PALLET_DETAIL') {
        try {
            const subTypeEl = document.getElementById('subMaterialFilter') || document.getElementById('subTypeFilter');
            await exportLocationPalletReport({
                location_type: locType,
                location_id: locId,
                location_label: locId !== 'ALL' ? rawLocName : (locType !== 'ALL' ? locTypeText : 'ALL'),
                material_type: matType,
                sub_type: subTypeEl ? (subTypeEl.value || 'ALL') : 'ALL',
                search: searchStr,
                hide_zero: hideZero
            });
        } catch (err) {
            console.error('Export Pallet Detail Error:', err);
            Swal.fire('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถส่งออกรายงานรายพาเลทได้', 'error');
        }
        return;
    }

    try {
        if (typeof Swal !== 'undefined') {
            Swal.fire({
                title: 'กำลังเตรียมข้อมูล Export...',
                html: 'โปรดรอสักครู่ ระบบกำลังดึงข้อมูลทั้งหมด...',
                allowOutsideClick: false,
                didOpen: () => Swal.showLoading()
            });
        }

        if (typeof XLSX === 'undefined') {
            throw new Error("XLSX library not found");
        }

        const wb = XLSX.utils.book_new();
        const dateStr = new Date().toISOString().slice(0, 10);

        const calcInventoryColWidths = (rows) => {
            const minWidths = [16, 20, 50, 12, 15, 15, 15, 15, 18];
            const headerRow = rows[3] && rows[3].length === 9 ? rows[3] : (rows[4] || []);
            return minWidths.map((minW, colIdx) => {
                let maxLen = String(headerRow[colIdx] ?? '').length;
                for (let r = 4; r < rows.length; r++) {
                    const cell = rows[r]?.[colIdx];
                    const rawVal = (cell && typeof cell === 'object' && 'v' in cell) ? cell.v : cell;
                    const text = String(rawVal ?? '').replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '');
                    if (text.length > maxLen) maxLen = text.length;
                }
                return { wch: Math.min(Math.max(maxLen + 4, minW), 68) };
            });
        };

        if (exportType === 'ALL') {
            // โหมด ALL: ดึงข้อมูลแต่ละคลังแยกกัน และดึงภาพรวมสำหรับ Summary
            const allLocs = Array.from(document.getElementById('locationFilter').options)
                .filter(opt => opt.value !== 'ALL')
                .map(opt => ({ 
                    id: opt.value, 
                    name: opt.text.replace(/[^a-zA-Z0-9_\u0E00-\u0E7F ]/g, '').trim().substring(0,30) 
                }));

            const locType = document.getElementById('locationTypeFilter')?.value || 'ALL';
            const category = document.getElementById('categoryFilter')?.value || 'ALL';

            const sortVal = document.getElementById('sortFilter')?.value || 'DEFAULT';
            const masterRes = await fetchAPI(`get_inventory_dashboard&location_id=ALL&location_type=${locType}&material_type=${matType}&category=${category}&hide_zero=${hideZero}&sort=${sortVal}&search=&page=1&limit=999999`, 'GET');
            
            if (!masterRes.data || masterRes.data.length === 0) {
                Swal.fire('ไม่พบข้อมูล', 'ไม่มีข้อมูลในระบบเลย', 'warning');
                return;
            }

            const actualSheets = [];

            // ดึงข้อมูลแต่ละคลัง
            for (const loc of allLocs) {
                const sortVal = document.getElementById('sortFilter')?.value || 'DEFAULT';
                const locRes = await fetchAPI(`get_inventory_dashboard&location_id=${loc.id}&location_type=${locType}&material_type=${matType}&category=${category}&hide_zero=${hideZero}&sort=${sortVal}&search=&page=1&limit=999999`, 'GET');
                
                if (locRes.data && locRes.data.length > 0) {
                    actualSheets.push(loc.name);
                    
                    const ws_data = [
                        ["Location:", loc.name],
                        ["Export Date:", new Date().toLocaleString('th-TH')],
                        [],
                        ["SAP No.", "Item No.", "Description", "Type", "Pending Qty", "Available Qty", "Total Qty", "Cost/Unit", "Total Value"]
                    ];
                    
                    locRes.data.forEach(row => {
                        ws_data.push([
                            row.sap_no || '-',
                            row.item_no || '',
                            row.part_description || '',
                            row.material_type || '',
                            parseFloat(row.pending_qty) || 0,
                            parseFloat(row.available_qty) || 0,
                            parseFloat(row.total_qty) || 0,
                            parseFloat(row.unit_price) || 0,
                            parseFloat(row.total_value) || 0
                        ]);
                    });
                    
                    const ws = XLSX.utils.aoa_to_sheet(ws_data);
                    ws['!cols'] = calcInventoryColWidths(ws_data);
                    XLSX.utils.book_append_sheet(wb, ws, loc.name);
                }
            }

            // สร้างชีท Summary
            const summaryScopeLabel = locType !== 'ALL' ? `Summary (${locTypeText})` : 'Summary (All Locations)';
            const summary_data = [
                ["Location:", summaryScopeLabel],
                ["Export Date:", new Date().toLocaleString('th-TH')],
                [],
                ["SAP No.", "Item No.", "Description", "Type", "Pending Qty", "Available Qty", "Total Qty", "Cost/Unit", "Total Value"]
            ];

            masterRes.data.forEach((row, idx) => {
                const rIdx = idx + 5; // Data starts at Excel row 5
                
                let formulaPending = actualSheets.map(s => `SUMIF('${s}'!B:B, $B${rIdx}, '${s}'!E:E)`).join(' + ');
                let formulaAvail = actualSheets.map(s => `SUMIF('${s}'!B:B, $B${rIdx}, '${s}'!F:F)`).join(' + ');
                let formulaTotal = actualSheets.map(s => `SUMIF('${s}'!B:B, $B${rIdx}, '${s}'!G:G)`).join(' + ');
                
                if (actualSheets.length === 0) {
                    formulaPending = "0"; formulaAvail = "0"; formulaTotal = "0";
                }

                summary_data.push([
                    row.sap_no || '-',
                    row.item_no || '',
                    row.part_description || '',
                    row.material_type || '',
                    { f: formulaPending, v: parseFloat(row.pending_qty) || 0, t: 'n' },
                    { f: formulaAvail, v: parseFloat(row.available_qty) || 0, t: 'n' },
                    { f: formulaTotal, v: parseFloat(row.total_qty) || 0, t: 'n' },
                    parseFloat(row.unit_price) || 0,
                    { f: `G${rIdx}*H${rIdx}`, v: parseFloat(row.total_value) || 0, t: 'n' }
                ]);
            });

            const wsSummary = XLSX.utils.aoa_to_sheet(summary_data);
            wsSummary['!cols'] = calcInventoryColWidths(summary_data);
            XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

            // ย้าย Summary มาไว้ชีทแรกสุด
            const sheetNames = wb.SheetNames;
            const sumIndex = sheetNames.indexOf("Summary");
            if (sumIndex > -1) {
                sheetNames.splice(sumIndex, 1);
                sheetNames.unshift("Summary");
            }

            const safeTypeLabel = (locType !== 'ALL' ? locType : 'All_Locations').replace(/[^a-zA-Z0-9_\u0E00-\u0E7F]/g, '_');
            XLSX.writeFile(wb, `Inventory_${safeTypeLabel}_By_Location_${dateStr}.xlsx`);

        } else {
            // โหมด FILTER / CURRENT: แบบเก่า (ชีทเดียว)
            let reqLocId = exportType === 'FILTER' ? locId : locId;
            let reqMatType = exportType === 'FILTER' ? matType : matType;
            let reqHideZero = exportType === 'FILTER' ? hideZero : hideZero;
            let reqSearchStr = exportType === 'FILTER' ? '' : searchStr;
            let exportLocName = locName;
            
            const category = document.getElementById('categoryFilter')?.value || 'ALL';

            const sortVal = document.getElementById('sortFilter')?.value || 'DEFAULT';
            const queryParams = `get_inventory_dashboard&location_id=${reqLocId}&location_type=${locType}&material_type=${reqMatType}&category=${category}&hide_zero=${reqHideZero}&sort=${sortVal}&search=${encodeURIComponent(reqSearchStr)}&page=1&limit=999999`;
            const result = await fetchAPI(queryParams, 'GET');

            if (!result.data || result.data.length === 0) {
                Swal.fire('ไม่พบข้อมูล', 'ไม่มีข้อมูลสำหรับ Export ตามเงื่อนไขที่เลือก', 'warning');
                return;
            }

            const ws_data = [
                ["Location:", exportLocName],
                ["Search Filter:", reqSearchStr ? reqSearchStr : "None"],
                ["Export Date:", new Date().toLocaleString('th-TH')],
                [],
                ["SAP No.", "Item No.", "Description", "Type", "Pending Qty", "Available Qty", "Total Qty", "Cost/Unit", "Total Value"]
            ];

            result.data.forEach(row => {
                ws_data.push([
                    row.sap_no || '-',
                    row.item_no || '',
                    row.part_description || '',
                    row.material_type || '',
                    parseFloat(row.pending_qty) || 0,
                    parseFloat(row.available_qty) || 0,
                    parseFloat(row.total_qty) || 0,
                    parseFloat(row.unit_price) || 0,
                    parseFloat(row.total_value) || 0
                ]);
            });

            const ws = XLSX.utils.aoa_to_sheet(ws_data);
            ws['!cols'] = calcInventoryColWidths(ws_data);

            const safeLocName = shortScopeName.replace(/[^a-zA-Z0-9_\u0E00-\u0E7F]/g, '_').substring(0,30);
            XLSX.utils.book_append_sheet(wb, ws, safeLocName || "Inventory");
            
            let fileName = `Inventory_${safeLocName}_${dateStr}.xlsx`;
            if (exportType === 'CURRENT' && reqSearchStr) {
                fileName = `Inventory_${safeLocName}_Filtered_${dateStr}.xlsx`;
            }

            XLSX.writeFile(wb, fileName);
        }

        if (typeof Swal !== 'undefined') Swal.close();
    } catch (err) {
        console.error("Export Error:", err);
        if (typeof Swal !== 'undefined') Swal.fire('ข้อผิดพลาด', 'ไม่สามารถ Export ข้อมูลได้', 'error');
    }
};

window.forceIssueTag = async function(serialNo) {
    const { isConfirmed } = await Swal.fire({
        title: 'ยืนยันการตัดจ่ายแท็ก?',
        html: `คุณกำลังจะตัดจ่ายแท็ก <b>${serialNo}</b> ออกจากสต็อก<br><small class="text-danger">การกระทำนี้สำหรับแก้ไขปัญหาแท็กที่ถูกนำไปใช้แล้วแต่ยังไม่ได้ตัดในระบบ (ชดเชยรอยต่อระบบใหม่)</small>`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc3545',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'ยืนยันการตัดจ่าย',
        cancelButtonText: 'ยกเลิก'
    });

    if (isConfirmed) {
        try {
            Swal.fire({
                title: 'กำลังดำเนินการ...',
                allowOutsideClick: false,
                didOpen: () => Swal.showLoading()
            });

            const formData = new FormData();
            formData.append('serial_no', serialNo);
            
            const res = await fetchAPI('force_issue_tag', 'POST', formData);
            if (res && res.success) {
                Swal.fire('สำเร็จ!', 'ตัดจ่ายแท็กเรียบร้อยแล้ว', 'success');
                if (detailsModalInstance) detailsModalInstance.hide();
                loadDashboardData();
            }
        } catch (error) {
            console.error("Force issue error:", error);
        }
    }
};