let cart = {}; 
let historyModal, trackingModal, editItemModalInst; 
let currentPage = 1;
const itemLimit = 40; 
let isLoading = false;
let hasMoreItems = true;
let searchTimeout;

document.addEventListener('DOMContentLoaded', () => {
    loadCatalog('ALL'); 
    loadLocations();
    initMaterialCategories();

    const destLocEl = document.getElementById('reqDestLoc');
    if (destLocEl) {
        destLocEl.addEventListener('change', function() {
            if (this.value) {
                loadActiveJobs(this.value);
            } else {
                const selectEl = document.getElementById('reqInternalJob');
                if (selectEl) selectEl.innerHTML = '<option value="">-- กรุณาเลือกคลังปลายทาง (WIP) ก่อน --</option>';
            }
        });
    }

    const searchInput = document.getElementById('searchItem');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => { loadCatalog(false); }, 500);
        });
    }

    const histEl = document.getElementById('historyModal');
    const trackEl = document.getElementById('trackingModal');
    if (histEl) historyModal = new bootstrap.Modal(histEl);
    if (trackEl) trackingModal = new bootstrap.Modal(trackEl);

    const mainContent = document.getElementById('main-content');
    if (mainContent) {
        const loadMoreTrigger = document.createElement('div');
        loadMoreTrigger.id = 'infinite-scroll-trigger';
        loadMoreTrigger.style.height = '20px';
        document.getElementById('catalogGrid').after(loadMoreTrigger);

        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && !isLoading && hasMoreItems) {
                loadCatalog(true);
            }
        }, { rootMargin: "200px" });

        observer.observe(loadMoreTrigger);
    }

    document.querySelectorAll('input[name="reqType"]').forEach(radio => {
        radio.addEventListener('change', renderCartUI);
    });

    const globalUploadInput = document.getElementById('globalImageUpload');
    if (globalUploadInput) {
        globalUploadInput.addEventListener('change', handleImageUploadEvent);
    }
});

window.toggleImages = function() {
    document.body.classList.toggle('hide-images');
    const isHidden = document.body.classList.contains('hide-images');
    const btn = document.getElementById('toggleImageBtn');
    
    if (btn) {
        if (isHidden) {
            btn.classList.remove('active');
            btn.innerHTML = '<i class="fas fa-image-slash text-secondary"></i> <span class="d-none d-sm-inline">ซ่อนรูป</span>';
        } else {
            btn.classList.add('active');
            btn.innerHTML = '<i class="fas fa-image"></i> <span class="d-none d-sm-inline">แสดงรูป</span>';
        }
    }
};

window.loadLocations = async function() {
    try {
        const res = await fetchAPI('get_master_data', 'GET');
        const wipLocations = (res.data.locations || []).filter(loc => loc.location_type === 'WIP' || loc.location_type === 'FG');
        const userLine = res.user_line || '';
        
        const destSelect = document.getElementById('reqDestLoc');
        if (destSelect) {
            destSelect.innerHTML = '<option value="">-- กรุณาเลือกคลังปลายทาง --</option>';
            wipLocations.forEach(loc => {
                const isSelected = loc.production_line === userLine ? 'selected' : '';
                destSelect.innerHTML += `<option value="${loc.location_id}" ${isSelected}>${escapeHTML(loc.location_name)}</option>`;
            });
        }
    } catch (e) {
        console.error('Failed to load locations', e);
    }
};

let subCategories = {};

async function initMaterialCategories() {
    try {
        const catData = await loadMaterialCategories();
        if (catData && catData.sub_types) {
            subCategories = catData.sub_types;
        }
        
        // Dynamically append chips for any other categories present in database
        const mainCatContainer = document.querySelector('.category-chip')?.parentElement;
        if (mainCatContainer && catData && catData.categories) {
            const existingTypes = new Set();
            mainCatContainer.querySelectorAll('.category-chip').forEach(btn => {
                existingTypes.add(btn.getAttribute('data-category'));
            });
            
            catData.categories.forEach(cat => {
                if (!existingTypes.has(cat.type) && cat.type !== 'UNCLASSIFIED') {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'btn btn-sm btn-outline-primary category-chip text-nowrap';
                    btn.setAttribute('data-category', cat.type);
                    btn.style.scrollSnapAlign = 'start';
                    btn.onclick = function() { filterCategory(cat.type, this); };
                    btn.innerHTML = `<i class="${cat.icon || 'fas fa-tag'}"></i> ${escapeHTML(cat.type)}`;
                    mainCatContainer.appendChild(btn);
                    existingTypes.add(cat.type);
                }
            });
        }

        if (currentMainCategory && currentMainCategory !== 'ALL') {
            renderSubCategories(currentMainCategory);
        }
    } catch (e) {
        console.warn('Failed to load dynamic categories in materialReq', e);
    }
}

let currentMainCategory = 'ALL';
let currentSubCategory = 'ALL';

window.filterCategory = function(category, element) {
    document.querySelectorAll('.category-chip').forEach(el => {
        el.classList.remove('active', 'btn-primary');
        el.classList.add('btn-outline-primary');
    });
    
    element.classList.add('active', 'btn-primary');
    element.classList.remove('btn-outline-primary');
    
    currentMainCategory = category;
    currentSubCategory = 'ALL';
    
    renderSubCategories(category);
    
    const searchInput = document.getElementById('searchItem');
    if (searchInput) searchInput.value = ''; 
    loadCatalog(false); 
};

function renderSubCategories(mainCat) {
    const container = document.getElementById('subCategoryContainer');
    if (!container) return;
    
    if (mainCat === 'ALL' || !subCategories[mainCat] || !Array.isArray(subCategories[mainCat]) || subCategories[mainCat].length === 0) {
        container.classList.add('d-none');
        container.classList.remove('d-flex');
        container.innerHTML = '';
        return;
    }

    container.classList.remove('d-none');
    container.classList.add('d-flex');
    
    let html = `<button type="button" class="btn btn-sm btn-info text-white sub-category-chip active text-nowrap" style="border-radius: 20px;" data-sub="ALL" onclick="filterSubCategory('ALL', this)">รวมทั้งหมด</button>`;
    
    subCategories[mainCat].forEach(sub => {
        if (sub && sub.id) {
            const subName = escapeHTML(sub.name || sub.id);
            html += `<button type="button" class="btn btn-sm btn-outline-info sub-category-chip text-nowrap" style="border-radius: 20px;" data-sub="${escapeHTML(sub.id)}" onclick="filterSubCategory('${escapeHTML(sub.id)}', this)">${subName}</button>`;
        }
    });
    
    container.innerHTML = html;
}

window.filterSubCategory = function(subCategory, element) {
    document.querySelectorAll('.sub-category-chip').forEach(el => {
        el.classList.remove('active', 'btn-info', 'text-white');
        el.classList.add('btn-outline-info');
    });
    
    element.classList.add('active', 'btn-info', 'text-white');
    element.classList.remove('btn-outline-info');
    
    currentSubCategory = subCategory;
    loadCatalog(false);
};

window.loadCatalog = async function(isLoadMore = false) {
    if (isLoading) return;

    const search = document.getElementById('searchItem')?.value.trim() || '';
    const sort = document.getElementById('sortItem')?.value || 'DEFAULT';
    const catalogGrid = document.getElementById('catalogGrid');

    if (!isLoadMore) {
        currentPage = 1;
        hasMoreItems = true;
        catalogGrid.innerHTML = '<div class="col-12 text-center py-5 mt-5"><div class="spinner-border text-primary" style="width: 3rem; height: 3rem;"></div></div>';
    } else {
        catalogGrid.insertAdjacentHTML('beforeend', '<div id="loadMoreSpinner" class="col-12 text-center py-4"><div class="spinner-border text-secondary spinner-border-sm"></div></div>');
    }

    isLoading = true;

    try {
        const actionUrl = `get_catalog&category=${encodeURIComponent(currentMainCategory)}&sub_category=${encodeURIComponent(currentSubCategory)}&search=${encodeURIComponent(search)}&sort=${encodeURIComponent(sort)}&page=${currentPage}&limit=${itemLimit}`;
        const res = await fetchAPI(actionUrl, 'GET');
        
        isLoading = false;
        document.getElementById('loadMoreSpinner')?.remove();

        if (res.data.length < itemLimit) hasMoreItems = false;
        
        let html = '';
        if (res.data.length === 0 && !isLoadMore) {
            html = `<div class="col-12 text-center text-muted py-5 mt-5">
                        <i class="fas fa-search fa-4x mb-3 opacity-25"></i>
                        <h4 class="fw-bold">ไม่พบรายการสินค้า</h4>
                    </div>`;
            catalogGrid.innerHTML = html;
        } else {
            res.data.forEach(item => {
                const onHand = parseFloat(item.onhand_qty) || 0;
                const tagQty = parseFloat(item.tag_qty) || 0;
                const tagCount = parseInt(item.tag_count, 10) || 0;
                const displayQty = tagCount > 0 ? tagQty : onHand;
                const isOutOfStock = displayQty <= 0;
                const displayDesc = escapeHTML(item.description || '-');
                const displayCode = escapeHTML(item.item_code);
                const safeCategory = escapeHTML(item.material_sub_type || 'OTHER');
                const safeDescForJS = escapeHTML(item.description || 'N/A').replace(/&#39;/g, "\\'"); 
                
                const imgHtml = item.image_path 
                        ? `<img src="../../uploads/items/${item.image_path}?v=${new Date().getTime()}" id="img_element_${displayCode}" class="product-img" loading="lazy" onerror="handleImageError(this, '${safeCategory}', '${displayCode}')">` 
                        : getPlaceholderHTML(safeCategory, displayCode, `img_element_${displayCode}`);

                const stockLabel = tagCount > 0
                    ? `แท็ก: ${tagQty.toLocaleString()}`
                    : `สต๊อก: ${onHand.toLocaleString()}`;
                const badgeTitle = tagCount > 0
                    ? `คลิกเพื่อดูแท็กสินค้าที่อยู่ในคลัง (${tagCount} แท็ก)`
                    : 'คลิกเพื่อดูรายละเอียดสต๊อก';
                const badgeHtml = isOutOfStock 
                    ? `<span class="badge bg-danger stock-badge px-2 py-1"><i class="fas fa-times-circle me-1"></i> สินค้าหมด</span>`
                    : `<span class="badge bg-success stock-badge px-2 py-1 cursor-pointer" onclick="viewStockTags('${displayCode}', '${safeDescForJS}')" title="${badgeTitle}" style="cursor: pointer;"><i class="fas fa-search me-1"></i> ${stockLabel}</span>`;

                const editBtnHtml = typeof CAN_MANAGE_IMAGE !== 'undefined' && CAN_MANAGE_IMAGE 
                    ? `<div class="position-absolute top-0 end-0 p-2 z-3 d-flex gap-1">
                           <button class="btn btn-sm btn-light border shadow-sm text-secondary rounded-circle" style="width: 32px; height: 32px; padding: 0;" onclick="openEditItemModal('${displayCode}')" title="ตั้งค่าข้อมูลสินค้า"><i class="fas fa-cog"></i></button>
                           <button class="btn btn-sm btn-light border shadow-sm text-primary rounded-circle" style="width: 32px; height: 32px; padding: 0;" onclick="triggerImageUpload('${displayCode}')" title="เปลี่ยน/อัปโหลดรูปภาพ"><i class="fas fa-camera"></i></button>
                       </div>` : '';

                const cardOpacity = isOutOfStock ? 'opacity: 0.85;' : '';
                const currentCartQty = cart[item.item_code] ? cart[item.item_code].qty : 1;

                html += `
                <div class="col-6 col-sm-6 col-md-4 col-lg-3 col-xl-2 col-xxl-2">
                    <div class="product-card" style="${cardOpacity}">
                        <div class="product-img-wrapper" id="img_wrapper_${displayCode}" onclick="if(event.target.closest('button')) return; viewStockTags('${displayCode}', '${safeDescForJS}')" style="cursor: pointer;" title="คลิกเพื่อดูแท็กสินค้า">
                            ${badgeHtml}${editBtnHtml}${imgHtml}
                        </div>
                        <div class="d-none badge-alt-container p-2 pb-0">${badgeHtml.replace('stock-badge', 'stock-badge-alt')}</div>
                        <div class="card-body-flex pt-2">
                            <div class="small text-primary fw-bold mb-1">SAP: ${displayCode}</div>
                            <div class="product-title" title="${displayDesc}">${displayDesc}</div>
                            <div class="mt-auto pt-3 border-top">
                                <div class="input-group input-group-sm shadow-sm">
                                    <button class="btn btn-light border px-2 text-secondary fw-bold" type="button" onclick="updateInputQty('${displayCode}', -1)"><i class="fas fa-minus"></i></button>
                                    <input type="number" id="input_qty_${displayCode}" class="form-control text-center fw-bold text-primary px-1" value="${currentCartQty}" min="1" max="99999">
                                    <button class="btn btn-light border px-2 text-secondary fw-bold" type="button" onclick="updateInputQty('${displayCode}', 1)"><i class="fas fa-plus"></i></button>
                                    <button class="btn btn-primary px-2 fw-bold" type="button" onclick="addToCart('${displayCode}', '${safeDescForJS}', ${displayQty})"><i class="fas fa-cart-plus"></i></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>`;
            });
            
            if (!isLoadMore) catalogGrid.innerHTML = html;
            else catalogGrid.insertAdjacentHTML('beforeend', html);

            if (!hasMoreItems && res.data.length > 0) {
                catalogGrid.insertAdjacentHTML('beforeend', '<div class="col-12 text-center text-muted py-4 small">--- แสดงรายการทั้งหมดแล้ว ---</div>');
            }
            currentPage++; 
        }
    } catch (error) {
        isLoading = false;
        document.getElementById('loadMoreSpinner')?.remove();
    }
};

window.updateInputQty = function(itemCode, change) {
    const input = document.getElementById(`input_qty_${itemCode}`);
    if (!input) return;
    
    if (cart[itemCode] && cart[itemCode].requested_tags && cart[itemCode].requested_tags.length > 0) {
        delete cart[itemCode].requested_tags;
        Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'ยกเลิกการเลือก Tag เนื่องจากปรับจำนวนแมนนวล', showConfirmButton: false, timer: 2000 });
        renderCartUI();
    }
    
    let current = parseInt(input.value) || 1;
    let newVal = current + change;
    if(newVal >= 1) input.value = newVal; 
};

window.addToCart = function(itemCode, description, onHandQty, tags = null, tagQty = 0) {
    const input = document.getElementById(`input_qty_${itemCode}`);
    
    let inputQty;
    let reqTags = [];
    
    if (tags && tags.length > 0) {
        inputQty = tagQty;
        reqTags = tags;
        if (input) input.value = inputQty;
    } else {
        inputQty = parseInt(input ? input.value : 1) || 1;
        if (cart[itemCode] && cart[itemCode].requested_tags && cart[itemCode].requested_tags.length > 0) {
            Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'เปลี่ยนเป็นการระบุจำนวน (ยกเลิก Tag ที่เลือกไว้)', showConfirmButton: false, timer: 2000 });
        }
    }
    
    cart[itemCode] = { description: description, qty: inputQty, maxQty: onHandQty };
    if (reqTags.length > 0) cart[itemCode].requested_tags = reqTags;
    else if (cart[itemCode].requested_tags) delete cart[itemCode].requested_tags;
    
    const fab = document.querySelector('.cart-fab');
    if (fab) {
        fab.style.transform = 'scale(1.2)';
        setTimeout(() => fab.style.transform = 'scale(1)', 200);
    }
    
    Swal.fire({ toast: true, position: 'bottom-start', icon: 'success', title: 'หยิบใส่ตะกร้าแล้ว', showConfirmButton: false, timer: 1200 });
    renderCartUI();
};

window.removeFromCart = function(itemCode) { 
    delete cart[itemCode]; 
    const inputEl = document.getElementById(`input_qty_${itemCode}`);
    if (inputEl) inputEl.value = 1;
    renderCartUI(); 
};

function renderCartUI() {
    const itemCodes = Object.keys(cart);
    const totalItems = itemCodes.length;
    const badge = document.getElementById('cartItemCount');
    
    if (badge) {
        badge.innerText = totalItems;
        if(totalItems > 0) {
            badge.classList.add('animate__animated', 'animate__bounceIn');
            setTimeout(() => badge.classList.remove('animate__animated', 'animate__bounceIn'), 1000);
        }
    }

    const container = document.getElementById('cartItemsContainer');
    const btnCheckout = document.getElementById('btnCheckout');

    if (totalItems === 0) {
        container.innerHTML = `<div class="text-center text-muted py-5 mt-5"><i class="fas fa-box-open fa-4x mb-3 opacity-25"></i><h6>ตะกร้าว่างเปล่า</h6></div>`;
        if (btnCheckout) btnCheckout.disabled = true;
        return;
    }

    const reqTypeEl = document.querySelector('input[name="reqType"]:checked');
    const reqType = reqTypeEl ? reqTypeEl.value : 'STOCK';
    
    // Toggle Destination location
    const destLocBox = document.getElementById('reqDestLoc') ? document.getElementById('reqDestLoc').closest('div.mb-2') : null;

    if (reqType === 'K2') {
        if(destLocBox) destLocBox.style.display = 'none';
    } else {
        if(destLocBox) destLocBox.style.display = 'block';
    }

    let html = '';
    
    itemCodes.forEach(code => {
        let item = cart[code];
        let displayDesc = escapeHTML(item.description);
        let displayCode = escapeHTML(code);

        let warningHtml = (reqType === 'STOCK' && item.qty > item.maxQty) 
            ? `<div class="small text-danger fw-bold mt-1"><i class="fas fa-exclamation-triangle"></i> สต๊อกมีแค่ ${item.maxQty} ชิ้น (ต้องเปิด K2)</div>` : '';

        let tagsHtml = (item.requested_tags && item.requested_tags.length > 0)
            ? `<div class="small text-success mt-1"><i class="fas fa-tags"></i> จองแท็ก: ${item.requested_tags.join(', ')}</div>` : '';

        html += `
        <div class="card shadow-sm border-0 mb-2">
            <div class="card-body p-2 d-flex justify-content-between align-items-center">
                <div class="pe-2" style="width: 70%;">
                    <div class="fw-bold text-dark text-truncate" style="font-size:0.9rem;" title="${displayDesc}">${displayDesc}</div>
                    <small class="text-primary fw-bold">${displayCode}</small>
                    ${warningHtml}
                    ${tagsHtml}
                </div>
                <div class="d-flex align-items-center gap-2 flex-shrink-0">
                    <span class="badge bg-light text-dark border px-2 py-1 fs-6 shadow-sm">x ${item.qty}</span>
                    <button class="btn btn-sm btn-outline-danger border-0 rounded-circle" onclick="removeFromCart('${displayCode}')"><i class="fas fa-trash"></i></button>
                </div>
            </div>
        </div>`;
    });
    
    container.innerHTML = html;
    if (btnCheckout) btnCheckout.disabled = false;
}

window.submitRequisition = function() {
    const remarkEl = document.getElementById('reqRemark');
    const destEl = document.getElementById('reqDestLoc');
    const internalJobEl = document.getElementById('reqInternalJob');
    const reqTypeEl = document.querySelector('input[name="reqType"]:checked');
    const reqType = reqTypeEl ? reqTypeEl.value : 'STOCK';
    const remark = remarkEl ? remarkEl.value.trim() : '';

    // Toggle required based on reqType
    const internal_job_no = reqType === 'STOCK' && internalJobEl ? internalJobEl.value.trim() : '';
    const destination_location_id = reqType === 'STOCK' && destEl ? destEl.value : null;
    const itemCodes = Object.keys(cart);
    
    if (itemCodes.length === 0) return;

    if (reqType === 'STOCK') {
        if (!destination_location_id) {
            Swal.fire('ข้อมูลไม่ครบถ้วน', 'กรุณาเลือกคลังปลายทาง (WIP) ก่อนทำการยืนยันการเบิก', 'warning');
            if (destEl) destEl.focus();
            return;
        }
        
        for (let code of itemCodes) {
            let item = cart[code];
            if (item.qty > item.maxQty) {
                Swal.fire({
                    title: 'สต๊อกไม่เพียงพอ!',
                    html: `คุณกำลังขอเบิก <b>"${escapeHTML(item.description)}"</b> จำนวน ${item.qty} ชิ้น<br>แต่ในคลังมีเพียง <b class="text-danger">${item.maxQty}</b> ชิ้น<br><br><span class="text-muted small">หากต้องการสั่งซื้อ กรุณาเปลี่ยนประเภทคำขอเป็น "ขอสั่งซื้อ (K2)" ด้านล่างครับ</span>`,
                    icon: 'warning', confirmButtonText: 'เข้าใจแล้ว'
                });
                return; 
            }
        }
    }

    let typeName = reqType === 'K2' ? 'ขอสั่งซื้อ (K2)' : 'เบิกจากคลัง (Stock)';

    Swal.fire({
        title: 'ยืนยันการส่งคำขอ?', 
        text: `คุณต้องการส่งคำขอประเภท "${typeName}" จำนวน ${itemCodes.length} รายการ ใช่หรือไม่?`, 
        icon: 'question', showCancelButton: true, 
        confirmButtonColor: reqType === 'K2' ? '#ffc107' : '#198754', 
        confirmButtonText: 'Yes, Submit!'
    }).then(async (result) => {
        if (result.isConfirmed) {
            const payloadCart = itemCodes.map(code => ({ 
                item_code: code, 
                qty: cart[code].qty,
                requested_tags: cart[code].requested_tags ? cart[code].requested_tags : null
            }));

            try {
                const res = await fetchAPI('submit_requisition', 'POST', { 
                    cart: JSON.stringify(payloadCart), 
                    remark: remark, 
                    reservation_number: '',
                    internal_job_no: internal_job_no,
                    destination_location_id: destination_location_id,
                    request_type: reqType 
                }, 'btnCheckout');

                cart = {}; 
                if (remarkEl) remarkEl.value = ''; 
                if (internalJobEl) internalJobEl.value = '';
                renderCartUI();
                
                const offcanvasEl = document.getElementById('cartOffcanvas');
                if (offcanvasEl) bootstrap.Offcanvas.getInstance(offcanvasEl)?.hide();
                
                loadCatalog(false); 

                Swal.fire({ 
                    title: 'Success!', 
                    html: `ส่งคำขอสำเร็จ<br><b class="text-success fs-3 mt-2 d-block">${escapeHTML(res.req_number)}</b>`, 
                    icon: 'success' 
                });
            } catch (error) {
                // Error ถูกจัดการโดย fetchAPI อัตโนมัติ
            }
        }
    });
};

window.openHistoryModal = async function() {
    const startEl = document.getElementById('histStartDate');
    const endEl = document.getElementById('histEndDate');

    if (startEl && !startEl.value) {
        let d = new Date(); d.setDate(d.getDate() - 30);
        startEl.value = d.toISOString().split('T')[0];
    }
    if (endEl && !endEl.value) endEl.value = new Date().toISOString().split('T')[0];

    const listContainer = document.getElementById('orderHistoryList');
    if (listContainer) listContainer.innerHTML = '<div class="col-12 text-center py-5"><div class="spinner-border text-primary"></div></div>';
    if (historyModal) historyModal.show();

    try {
        const actionUrl = `get_my_orders&start_date=${startEl.value}&end_date=${endEl.value}`;
        const res = await fetchAPI(actionUrl, 'GET');
        
        let html = '';
        if (res.data.length === 0) {
            html = `<div class="col-12 text-center text-muted py-5"><i class="fas fa-history fa-3x mb-3 opacity-25"></i><br><h6>ไม่มีประวัติการเบิกในช่วงเวลานี้</h6></div>`;
        } else {
            res.data.forEach(order => {
                let badgeClass = 'bg-secondary', icon = 'fa-clock', statusTH = '';
                let isK2 = (order.req_type === 'K2'); 

                if (order.status === 'NEW ORDER') { 
                    badgeClass = 'bg-warning text-dark'; 
                    icon = isK2 ? 'fa-file-signature' : 'fa-hourglass-half'; 
                    statusTH = isK2 ? 'รอเปิด K2' : 'รอรับออเดอร์'; 
                }
                else if (order.status === 'PREPARING') { 
                    badgeClass = 'bg-primary'; 
                    icon = isK2 ? 'fa-spinner fa-spin' : 'fa-box-open'; 
                    statusTH = isK2 ? 'ทยอยเปิด PR' : 'กำลังจัดของ'; 
                }
                else if (order.status === 'COMPLETED') { 
                    badgeClass = 'bg-success'; 
                    icon = isK2 ? 'fa-check-double' : 'fa-check-circle'; 
                    statusTH = isK2 ? 'เปิด PR ครบแล้ว' : 'จัดเสร็จแล้ว'; 
                }
                else if (order.status === 'REJECTED') { 
                    badgeClass = 'bg-danger'; 
                    icon = 'fa-times-circle'; 
                    statusTH = 'ถูกปฏิเสธ'; 
                }

                html += `
                <div class="col-12 col-md-6">
                    <div class="order-card-hist p-3 h-100 d-flex flex-column" onclick="viewOrderDetails(${order.id})">
                        <div class="d-flex justify-content-between align-items-start mb-2">
                            <h6 class="fw-bold text-dark mb-0">${escapeHTML(order.req_number)}</h6>
                            <span class="badge ${badgeClass}"><i class="fas ${icon}"></i> ${statusTH}</span>
                        </div>
                        <small class="text-muted mb-2"><i class="far fa-clock"></i> ${escapeHTML(order.req_time)}</small>
                        <div class="mt-auto border-top pt-2 d-flex justify-content-between align-items-center">
                            <span class="small fw-bold text-secondary">${order.total_items} รายการ</span>
                            <span class="small text-primary fw-bold">คลิกดู <i class="fas fa-chevron-right ms-1"></i></span>
                        </div>
                    </div>
                </div>`;
            });
        }
        if (listContainer) listContainer.innerHTML = html;
    } catch (error) {
        if (listContainer) listContainer.innerHTML = '<div class="col-12 text-center text-danger py-5">เกิดข้อผิดพลาดในการโหลดข้อมูล</div>';
    }
};

window.viewOrderDetails = async function(reqId) {
    if (historyModal) historyModal.hide(); 
    
    setTimeout(async () => {
        if (trackingModal) trackingModal.show(); 
        const itemsList = document.getElementById('modalItemsList');
        if (itemsList) itemsList.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-primary spinner-border-sm"></div></div>';
        
        try {
            const res = await fetchAPI(`get_my_order_details&req_id=${reqId}`, 'GET');

            const h = res.header;
            document.getElementById('modalReqNo').innerText = h.req_number;
            document.getElementById('modalReqTime').innerHTML = `<i class="far fa-clock"></i> สั่งเบิก: ${escapeHTML(h.req_time)}`;

            const isK2Order = res.items.some(item => item.request_type === 'K2');
            const k2Refs = [...new Set(res.items.map(i => i.k2_reference_no).filter(Boolean))];

            let step1 = 'completed', step2 = '', step3 = '';
            let step2Label = isK2Order ? 'รอเปิด PR' : 'กำลังจัดของ';
            let step2Icon = isK2Order ? 'fa-hourglass-half' : 'fa-box-open';
            let step3Icon = isK2Order ? 'fa-file-invoice' : 'fa-check'; 
            let step3Label = isK2Order ? 'เปิด K2 แล้ว' : 'เสร็จสิ้น';
            
            if (h.status === 'NEW ORDER') {
                step1 = 'completed';
                step2 = 'active';
            } 
            else if (h.status === 'PREPARING') {
                step1 = 'completed'; 
                step2 = 'active';
                if (isK2Order) step2Label = 'ทยอยเปิด PR';
            }
            else if (h.status === 'COMPLETED') { 
                step2 = 'completed'; step3 = 'completed'; 
                if (isK2Order && k2Refs.length > 0) {
                    step3Label = 'PR: ' + k2Refs.join(', ');
                }
            } 
            else if (h.status === 'REJECTED') { 
                step2 = 'rejected'; step3 = 'rejected'; step3Icon = 'fa-times'; step3Label = 'ถูกปฏิเสธ'; 
            }

            document.getElementById('trackingTimeline').innerHTML = `
                <div class="tracking-step ${step1}"><div class="step-icon"><i class="fas fa-clipboard-list"></i></div><div class="step-label">ส่งคำสั่ง</div><div class="step-time">${escapeHTML(h.req_time)}</div></div>
                <div class="tracking-step ${step2}"><div class="step-icon"><i class="fas ${step2Icon}"></i></div><div class="step-label">${escapeHTML(step2Label)}</div><div class="step-time"></div></div>
                <div class="tracking-step ${step3}"><div class="step-icon"><i class="fas ${step3Icon}"></i></div><div class="step-label">${escapeHTML(step3Label)}</div><div class="step-time">${escapeHTML(h.issue_time || '')}</div></div>
            `;

            const rejectAlert = document.getElementById('rejectAlert');
            if (h.status === 'REJECTED') {
                if (rejectAlert) rejectAlert.classList.remove('d-none');
                const match = (h.remark || '').match(/\[Reject:\s(.*?)\]/);
                document.getElementById('rejectReason').innerText = match ? match[1] : 'ไม่ระบุเหตุผล'; 
            } else { 
                if (rejectAlert) rejectAlert.classList.add('d-none'); 
            }

            let itemsHtml = '';
            res.items.forEach(item => {
                const reqQty = parseFloat(item.qty_requested);
                const issueQty = item.qty_issued !== null ? parseFloat(item.qty_issued) : '-';
                
                let issueClass = (issueQty !== '-' && issueQty < reqQty) ? 'text-warning text-dark' : 'text-success';
                if (issueQty === 0) issueClass = 'text-danger';

                const displayDesc = escapeHTML(item.description);
                const displayCode = escapeHTML(item.item_code);
                const safeCategory = escapeHTML(item.material_sub_type || 'OTHER');

                const imgHtml = item.image_path 
                    ? `<img src="../../uploads/items/${item.image_path}" class="item-img-mini" loading="lazy" onerror="handleImageError(this, '${safeCategory}', '${displayCode}')">` 
                    : getIconPlaceholder(safeCategory);

                let k2BadgeHtml = '';
                if (item.request_type === 'K2') {
                    if (item.k2_reference_no) {
                        k2BadgeHtml = `<div class="small fw-bold text-success mt-1"><i class="fas fa-file-invoice"></i> PR No: ${escapeHTML(item.k2_reference_no)}</div>`;
                    } else {
                        k2BadgeHtml = `<div class="small fw-bold text-warning text-dark mt-1"><i class="fas fa-hourglass-half"></i> กำลังรอเปิด PR</div>`;
                    }
                }

                itemsHtml += `
                <div class="d-flex align-items-center justify-content-between p-2 border rounded bg-white">
                    <div class="d-flex align-items-center gap-2">
                        ${imgHtml}
                        <div>
                            <div class="fw-bold text-dark text-truncate" style="font-size:0.85rem; max-width: 150px;" title="${displayDesc}">${displayDesc}</div>
                            <small class="text-primary">${displayCode}</small>
                            ${k2BadgeHtml}
                        </div>
                    </div>
                    <div class="text-end">
                        <div class="small text-muted mb-1">ขอเบิก: <b>${reqQty}</b></div>
                        ${item.request_type !== 'K2' ? `<div class="small fw-bold ${issueClass}">จ่ายจริง: ${issueQty}</div>` : ''}
                    </div>
                </div>`;
            });
            
            if (itemsList) itemsList.innerHTML = itemsHtml;

            const issuerInfo = document.getElementById('issuerInfo');
            if (h.status === 'COMPLETED' && h.issuer_name) {
                document.getElementById('modalIssuerName').innerText = h.issuer_name; 
                document.getElementById('modalIssueTime').innerText = h.issue_time; 
                if (issuerInfo) issuerInfo.classList.remove('d-none');
            } else { 
                if (issuerInfo) issuerInfo.classList.add('d-none'); 
            }
        } catch (error) {
            if (itemsList) itemsList.innerHTML = '<div class="text-center text-danger py-4">ดึงข้อมูลไม่สำเร็จ</div>';
        }
    }, 300);
};

window.backToHistory = function() {
    if (trackingModal) trackingModal.hide();
    setTimeout(() => { if (historyModal) historyModal.show(); }, 300);
};

window.openEditItemModal = async function(itemCode) {
    if (!editItemModalInst) editItemModalInst = new bootstrap.Modal(document.getElementById('editItemModal'));
    
    try {
        const res = await fetchAPI(`get_item_info&item_code=${itemCode}`, 'GET');
        document.getElementById('edit_sap_no').value = res.data.sap_no;
        document.getElementById('edit_description').value = res.data.part_description || '';
        document.getElementById('edit_material_type').value = res.data.material_sub_type || 'OTHER';
        document.getElementById('edit_std_price').value = res.data.StandardPrice ? parseFloat(res.data.StandardPrice).toFixed(2) : '0.00';
        editItemModalInst.show();
    } catch (error) {
        // error managed by fetchAPI
    }
};

window.saveItemConfig = async function() {
    const itemCode = document.getElementById('edit_sap_no').value;
    const desc = document.getElementById('edit_description').value.trim();
    const category = document.getElementById('edit_material_type').value;
    const price = document.getElementById('edit_std_price').value;

    try {
        await fetchAPI('update_item_info', 'POST', { 
            item_code: itemCode, 
            description: desc, 
            material_sub_type: category, 
            std_price: price 
        });

        editItemModalInst.hide();
        Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'บันทึกสำเร็จ', showConfirmButton: false, timer: 1500 });
        loadCatalog(false); 
    } catch (error) {
        // error managed by fetchAPI
    }
};

window.triggerImageUpload = function(itemCode) {
    document.getElementById('uploadTargetItemCode').value = itemCode;
    
    Swal.fire({
        title: 'เปลี่ยนรูปภาพสินค้า',
        html: `คุณต้องการอัปเดตรูปภาพสำหรับ <b class="text-primary">${escapeHTML(itemCode)}</b> ด้วยวิธีใด?`,
        icon: 'question',
        showCancelButton: true, showDenyButton: true,
        confirmButtonText: '<i class="fas fa-camera fa-lg mb-1 d-block"></i> ถ่ายรูป',
        denyButtonText: '<i class="fas fa-image fa-lg mb-1 d-block"></i> คลังภาพ',
        cancelButtonText: 'ยกเลิก',
        confirmButtonColor: '#0d6efd', denyButtonColor: '#198754',
        customClass: {
            actions: 'd-flex gap-2 w-100 justify-content-center mt-3',
            confirmButton: 'btn btn-primary flex-fill py-2',
            denyButton: 'btn btn-success flex-fill py-2',
            cancelButton: 'btn btn-light border text-dark flex-fill py-2'
        }
    }).then((result) => {
        const inputEl = document.getElementById('globalImageUpload');
        if (!inputEl) return;
        if (result.isConfirmed) {
            inputEl.setAttribute('capture', 'environment');
            inputEl.click();
        } else if (result.isDenied) {
            inputEl.removeAttribute('capture');
            inputEl.click();
        }
    });
};

function compressImage(file, maxWidth = 800, maxHeight = 800, quality = 0.8) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = URL.createObjectURL(file);
        
        img.onload = () => {
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > maxWidth) { height = Math.round((height * maxWidth) / width); width = maxWidth; }
            } else {
                if (height > maxHeight) { width = Math.round((width * maxHeight) / height); height = maxHeight; }
            }

            const canvas = document.createElement('canvas');
            canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            canvas.toBlob((blob) => {
                const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".jpg", { type: 'image/jpeg', lastModified: Date.now() });
                resolve(compressedFile);
            }, 'image/jpeg', quality);
        };
        img.onerror = (error) => reject(error);
    });
}

async function handleImageUploadEvent() {
    if (!this.files || this.files.length === 0) return;
    
    const originalFile = this.files[0];
    const itemCode = document.getElementById('uploadTargetItemCode').value;
    const loadingOverlay = document.getElementById('loadingOverlay');
    
    if(loadingOverlay) loadingOverlay.style.display = 'flex';

    try {
        const compressedFile = await compressImage(originalFile, 800, 800, 0.8);

        if (compressedFile.size > 5 * 1024 * 1024) {
            if(loadingOverlay) loadingOverlay.style.display = 'none';
            Swal.fire('ไฟล์ใหญ่เกินไป!', 'ระบบไม่สามารถบีบอัดภาพให้อยู่ในขนาดที่กำหนดได้', 'warning');
            this.value = ''; return;
        }

        let formData = new FormData();
        formData.append('item_code', itemCode);
        formData.append('image', compressedFile);

        const res = await fetchAPI('upload_image', 'POST', formData);
        if(loadingOverlay) loadingOverlay.style.display = 'none';
        
        Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'อัปโหลดสำเร็จ', showConfirmButton: false, timer: 1500 });
        
        const wrapper = document.getElementById(`img_wrapper_${itemCode}`);
        if (wrapper) {
            const newImgUrl = `../../uploads/items/${res.image_path}?v=${new Date().getTime()}`;
            const existingImg = document.getElementById(`img_element_${itemCode}`);
            const safeCode = escapeHTML(itemCode);
            
            if (existingImg && existingImg.tagName === 'IMG') {
                existingImg.src = newImgUrl;
            } else {
                const newImgHtml = `<img src="${newImgUrl}" id="img_element_${safeCode}" class="product-img" loading="lazy" onerror="handleImageError(this, '', '${safeCode}')">`;
                if (existingImg) existingImg.remove(); 
                wrapper.insertAdjacentHTML('beforeend', newImgHtml);
            }
        }
    } catch (error) {
        if(loadingOverlay) loadingOverlay.style.display = 'none';
        Swal.fire('Error', 'เกิดข้อผิดพลาดในการจัดการไฟล์ภาพ', 'error');
    } finally {
        this.value = ''; 
    }
}

function getPlaceholderHTML(category, sapNo, idAttr = '') {
    let icon = 'fa-box'; let color = '#6c757d'; 
    const cat = category ? category.toUpperCase() : '';
    if (cat.includes('RM')) { icon = 'fa-cubes'; color = '#0d6efd'; } 
    else if (cat.includes('CONSUMABLE')) { icon = 'fa-pump-soap'; color = '#198754'; } 
    else if (cat.includes('SPARE')) { icon = 'fa-cogs'; color = '#dc3545'; } 
    else if (cat.includes('PKG')) { icon = 'fa-box-open'; color = '#ffc107'; } 

    return `
        <div ${idAttr ? `id="${idAttr}"` : ''} class="placeholder-img d-flex flex-column align-items-center justify-content-center" 
             style="background: radial-gradient(circle, #ffffff 0%, #f0f3f8 100%);">
            <i class="fas ${icon} fa-4x mb-3" style="color: ${color}; opacity: 0.3;"></i>
            <span class="small fw-bold px-2 w-100 text-center text-truncate" 
                  style="color: ${color}; opacity: 0.4; letter-spacing: 1px;">
                ${escapeHTML(sapNo)}
            </span>
        </div>
    `;
}

window.handleImageError = function(imgElement, category, sapNo) {
    imgElement.outerHTML = getPlaceholderHTML(category, sapNo, `img_element_${escapeHTML(sapNo)}`);
};

function getIconPlaceholder(category) {
    let icon = 'fa-box'; let color = '#6c757d'; 
    const cat = category ? category.toUpperCase() : '';
    if (cat.includes('RM')) { icon = 'fa-cubes'; color = '#0d6efd'; } 
    else if (cat.includes('CONSUMABLE')) { icon = 'fa-pump-soap'; color = '#198754'; } 
    else if (cat.includes('SPARE')) { icon = 'fa-cogs'; color = '#dc3545'; } 
    else if (cat.includes('PKG')) { icon = 'fa-box-open'; color = '#ffc107'; } 
    return `<div class="ph-mini d-flex align-items-center justify-content-center bg-light border rounded" style="width: 45px; height: 45px;"><i class="fas ${icon}" style="color:${color}; opacity:0.5; font-size: 1.2rem;"></i></div>`;
}

window.viewStockTags = async function(itemCode, itemDesc) {
    try {
        Swal.fire({
            title: 'กำลังโหลดข้อมูล...',
            allowOutsideClick: false,
            didOpen: () => Swal.showLoading()
        });

        const res = await fetchAPI(`get_available_tags_for_item&item_code=${encodeURIComponent(itemCode)}`, 'GET');
        const tags = Array.isArray(res.data) ? res.data : [];
        const onhandTotal = Number(res.onhand_total ?? 0);
        const onhandLocations = Array.isArray(res.onhand_locations) ? res.onhand_locations : [];
        const tagTotal = tags.reduce((sum, t) => sum + (Number(t.current_qty) || 0), 0);
        const untaggedQty = onhandTotal - tagTotal;

        if (tags.length === 0 && onhandTotal <= 0) {
            Swal.fire('ไม่มีข้อมูล', `ไม่พบแท็กสินค้าคงคลังและไม่มียอดคงเหลือสำหรับ ${escapeHTML(itemCode)}`, 'info');
            return;
        }

        const locBadgesHtml = onhandLocations.length > 0
            ? onhandLocations.map(loc => {
                const qty = Number(loc.onhand_qty) || 0;
                const badgeCls = qty < 0 ? 'bg-danger-subtle text-danger border-danger-subtle' : 'bg-white text-dark border';
                return `<span class="badge ${badgeCls} fw-normal px-2 py-1">${escapeHTML(loc.location_name || '-')}: <strong>${qty.toLocaleString()}</strong></span>`;
            }).join(' ')
            : '<span class="text-muted small">- ไม่พบยอดคงเหลือราย Location -</span>';

        let diffBannerHtml = '';
        if (Math.abs(untaggedQty) > 0.0001) {
            if (untaggedQty > 0) {
                diffBannerHtml = `<div class="alert alert-info py-1 px-2 mb-0 mt-2 small d-flex justify-content-between align-items-center">
                    <span><i class="fas fa-info-circle me-1"></i>ยอดคงเหลือที่ยังไม่ได้ผูกแท็ก (เช่น ปรับยอด/รับเข้าแบบรวม)</span>
                    <strong class="ms-2">+${untaggedQty.toLocaleString()} ชิ้น</strong>
                </div>`;
            } else {
                diffBannerHtml = `<div class="alert alert-warning py-1 px-2 mb-0 mt-2 small d-flex justify-content-between align-items-center">
                    <span><i class="fas fa-exclamation-triangle me-1"></i>ยอดแท็กสูงกว่ายอดบัญชี (รอตรวจสอบ/ซิงค์ยอด)</span>
                    <strong class="ms-2">+${Math.abs(untaggedQty).toLocaleString()} ชิ้น</strong>
                </div>`;
            }
        }

        let html = `
        <div class="bg-light border rounded p-2 mb-3 text-start">
            <div class="row g-2 text-center">
                <div class="col-6 border-end">
                    <div class="text-muted" style="font-size: 0.75rem;">ยอดบัญชีรวม (On-Hand)</div>
                    <div class="fw-bold text-success fs-6">${onhandTotal.toLocaleString()} ชิ้น</div>
                </div>
                <div class="col-6">
                    <div class="text-muted" style="font-size: 0.75rem;">ยอดรวมในแท็ก (${tags.length} แท็ก)</div>
                    <div class="fw-bold text-primary fs-6">${tagTotal.toLocaleString()} ชิ้น</div>
                </div>
            </div>
            <div class="mt-2 pt-2 border-top d-flex flex-wrap gap-1 align-items-center">
                <span class="small text-muted me-1"><i class="fas fa-warehouse me-1"></i>รายคลัง:</span>
                ${locBadgesHtml}
            </div>
            ${diffBannerHtml}
        </div>`;

        if (tags.length === 0) {
            html += `<div class="text-center text-muted py-3 border rounded bg-white small">
                <i class="fas fa-tags fa-2x mb-2 opacity-25 d-block"></i>
                รายการนี้ยังไม่มี Serial Tag ในคลัง สามารถระบุจำนวนเบิกจากหน้าการ์ดสินค้าได้ตามปกติ
            </div>`;

            await Swal.fire({
                title: `<span style="font-size: 1.1rem;">สต๊อก: ${escapeHTML(itemDesc)}</span>`,
                html: html,
                confirmButtonText: 'ปิด',
                width: '650px'
            });
            return;
        }

        let existingTags = cart[itemCode] ? (cart[itemCode].requested_tags || []) : [];

        html += `<div class="text-start mb-2 small text-muted">เลือกแท็กสินค้าที่ต้องการเบิก (SAP: ${escapeHTML(itemCode)}):</div>`;
        html += `<div class="list-group list-group-flush border rounded overflow-auto" style="max-height: 360px; text-align: left;">`;
        tags.forEach(t => {
            const dateStr = t.received_date ? t.received_date.substring(0, 10) : '-';
            const qtyVal = Number(t.current_qty) || 0;
            const isChecked = existingTags.includes(t.serial_no) ? 'checked' : '';
            const safeSerial = escapeHTML(t.serial_no);
            const safeLoc = escapeHTML(t.location_name || '-');
            const safePallet = escapeHTML(t.pallet_no || '-');
            const safeCtn = escapeHTML(t.ctn_number || '-');

            html += `
            <label class="list-group-item d-flex justify-content-between align-items-center list-group-item-action cursor-pointer py-2 px-3">
                <div class="d-flex align-items-center gap-3">
                    <input class="form-check-input me-1 req-tag-checkbox" type="checkbox" value="${safeSerial}" data-qty="${qtyVal}" ${isChecked} style="transform: scale(1.2);">
                    <div style="line-height: 1.4;">
                        <div class="fw-bold text-dark" style="font-size: 0.95rem;">${safeSerial}</div>
                        <div class="text-muted d-flex flex-wrap gap-2 mt-1" style="font-size: 0.8rem;">
                            <span><i class="fas fa-map-marker-alt text-danger opacity-75 me-1"></i>${safeLoc}</span>
                            <span class="border-start ps-2"><i class="fas fa-pallet text-secondary opacity-75 me-1"></i>${safePallet}</span>
                            <span class="border-start ps-2"><i class="fas fa-box text-warning opacity-75 me-1"></i>${safeCtn}</span>
                            <span class="border-start ps-2"><i class="far fa-calendar-alt text-info opacity-75 me-1"></i>${dateStr}</span>
                        </div>
                    </div>
                </div>
                <span class="badge bg-primary rounded-pill px-3 py-2 shadow-sm" style="font-size: 0.85rem;">${qtyVal.toLocaleString()} ชิ้น</span>
            </label>`;
        });
        html += `</div>`;

        const { value: confirmed } = await Swal.fire({
            title: `<span style="font-size: 1.1rem;">สต๊อก: ${escapeHTML(itemDesc)}</span>`,
            html: html,
            showCancelButton: true,
            confirmButtonText: 'อัปเดตตะกร้า',
            cancelButtonText: 'ปิด',
            width: '650px',
            preConfirm: () => {
                const checkboxes = document.querySelectorAll('.req-tag-checkbox:checked');
                let newSelectedTags = [];
                let totalQty = 0;
                checkboxes.forEach(cb => {
                    newSelectedTags.push(cb.value);
                    totalQty += parseFloat(cb.dataset.qty);
                });
                return { tags: newSelectedTags, totalQty: totalQty };
            }
        });

        if (confirmed && confirmed.tags.length > 0) {
            addToCart(itemCode, itemDesc, onhandTotal > 0 ? onhandTotal : tagTotal, confirmed.tags, confirmed.totalQty);
        } else if (confirmed && confirmed.tags.length === 0) {
            if (cart[itemCode] && cart[itemCode].requested_tags) {
                cart[itemCode].requested_tags = [];
                cart[itemCode].qty = 1;
                const input = document.getElementById(`input_qty_${itemCode}`);
                if (input) input.value = 1;
                renderCartUI();
            }
        }

    } catch (err) {
        Swal.fire('Error', 'ไม่สามารถดึงข้อมูลแท็กสินค้าได้', 'error');
    }
};

window.loadActiveJobs = async function(locationId) {
    const selectEl = document.getElementById('reqInternalJob');
    if (!selectEl) return;
    
    if (!locationId) {
        selectEl.innerHTML = '<option value="">-- กรุณาเลือกคลังปลายทาง (WIP) ก่อน --</option>';
        return;
    }

    try {
        selectEl.innerHTML = '<option value="">กำลังโหลด...</option>';
        const res = await fetchAPI(`get_active_jobs_for_fulfillment&location_id=${locationId}`, 'GET');
        
        let html = '<option value="">-- เลือก Internal Job (หากมี) --</option>';
        if (res && res.data && res.data.length > 0) {
            res.data.forEach(job => {
                html += `<option value="${job.job_no}">[${job.job_no}] ${job.part_no || ''}</option>`;
            });
        } else {
            html = '<option value="">-- ไม่พบ Job ที่กำลังทำงานในคลังนี้ --</option>';
        }
        selectEl.innerHTML = html;
    } catch (err) {
        console.error('Failed to load active jobs:', err);
        selectEl.innerHTML = '<option value="">(ไม่สามารถโหลดข้อมูล Job ได้)</option>';
    }
};