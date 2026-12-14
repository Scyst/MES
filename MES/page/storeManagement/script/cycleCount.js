let currentSessionId = 0;
let currentLocationId = 0;
let expectedItems = {};
let html5QrcodeScanner = null;
let currentTagNo = '';
let currentCameraDeviceId = null;
let currentSessionDetails = [];
let currentCountedCount = 0;
let currentLocationRecountItems = [];
let currentSessionMatType = 'ALL';
let currentSessionSubType = 'ALL';
let ccCategoriesData = { categories: [], sub_types: {} };

const scannerModal = new bootstrap.Modal(document.getElementById('scannerModal'));
const inputQtyModal = new bootstrap.Modal(document.getElementById('inputQtyModal'));

function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
}

function createFormData(action) {
    const fd = new FormData();
    fd.append('action', action);
    const token = getCsrfToken();
    if (token) fd.append('csrf_token', token);
    return fd;
}

function escapeHTML(str) {
    if (!str) return '';
    return str.toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// ==========================================
// PHASE 3.3: OFFLINE MODE ENGINE (IndexedDB + FIFO Sync)
// ==========================================
const CycleCountOffline = {
    dbName: 'MES_CycleCount_Offline_v1',
    dbVersion: 1,
    storeName: 'offline_scans',
    db: null,
    isInitialized: false,

    async init() {
        if (this.isInitialized) return;
        if (!('indexedDB' in window)) {
            console.warn('[Offline] IndexedDB not supported, falling back to localStorage');
            this.isInitialized = true;
            return;
        }

        try {
            this.db = await new Promise((resolve, reject) => {
                const request = window.indexedDB.open(this.dbName, this.dbVersion);
                request.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(this.storeName)) {
                        const store = db.createObjectStore(this.storeName, { keyPath: 'id', autoIncrement: true });
                        store.createIndex('session_id', 'session_id', { unique: false });
                        store.createIndex('created_at', 'created_at', { unique: false });
                    }
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            this.isInitialized = true;
        } catch (err) {
            console.warn('[Offline] IndexedDB init error, fallback to localStorage:', err);
            this.db = null;
            this.isInitialized = true;
        }
    },

    async addScan(scanData) {
        await this.init();
        scanData.created_at = Date.now();

        if (this.db) {
            return new Promise((resolve, reject) => {
                const tx = this.db.transaction([this.storeName], 'readwrite');
                const store = tx.objectStore(this.storeName);
                const req = store.add(scanData);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
        } else {
            const key = 'MES_OFFLINE_SCANS_QUEUE';
            let list = [];
            try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) {}
            scanData.id = Date.now() + Math.random();
            list.push(scanData);
            localStorage.setItem(key, JSON.stringify(list));
            return scanData.id;
        }
    },

    async getPendingScans(sessionId = null) {
        await this.init();
        if (this.db) {
            return new Promise((resolve, reject) => {
                const tx = this.db.transaction([this.storeName], 'readonly');
                const store = tx.objectStore(this.storeName);
                const req = store.getAll();
                req.onsuccess = () => {
                    let results = req.result || [];
                    if (sessionId) {
                        results = results.filter(item => String(item.session_id) === String(sessionId));
                    }
                    results.sort((a, b) => (a.created_at || a.id) - (b.created_at || b.id));
                    resolve(results);
                };
                req.onerror = () => reject(req.error);
            });
        } else {
            const key = 'MES_OFFLINE_SCANS_QUEUE';
            let list = [];
            try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) {}
            if (sessionId) {
                list = list.filter(item => String(item.session_id) === String(sessionId));
            }
            list.sort((a, b) => (a.created_at || a.id) - (b.created_at || b.id));
            return list;
        }
    },

    async removeScan(id) {
        await this.init();
        if (this.db) {
            return new Promise((resolve, reject) => {
                const tx = this.db.transaction([this.storeName], 'readwrite');
                const store = tx.objectStore(this.storeName);
                const req = store.delete(id);
                req.onsuccess = () => resolve(true);
                req.onerror = () => reject(req.error);
            });
        } else {
            const key = 'MES_OFFLINE_SCANS_QUEUE';
            let list = [];
            try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) {}
            list = list.filter(item => item.id !== id);
            localStorage.setItem(key, JSON.stringify(list));
            return true;
        }
    },

    async getPendingCount(sessionId = null) {
        const scans = await this.getPendingScans(sessionId);
        return scans.length;
    },

    saveActiveSessionCache(sessionId, locationId, locName, details, recountItems) {
        try {
            const data = {
                sessionId,
                locationId,
                locName,
                details,
                recountItems,
                savedAt: Date.now()
            };
            sessionStorage.setItem('MES_CC_ACTIVE_SESSION', JSON.stringify(data));
        } catch (e) {}
    },

    getActiveSessionCache() {
        try {
            const data = sessionStorage.getItem('MES_CC_ACTIVE_SESSION');
            return data ? JSON.parse(data) : null;
        } catch (e) {
            return null;
        }
    },

    clearActiveSessionCache() {
        sessionStorage.removeItem('MES_CC_ACTIVE_SESSION');
    }
};

let isSyncingOfflineScans = false;

async function updateOfflineUI() {
    const isOnline = navigator.onLine;
    const pendingScans = await CycleCountOffline.getPendingScans(currentSessionId);
    const count = pendingScans.length;

    // View select location banner
    const selectBanner = document.getElementById('offlineSelectLocBanner');
    if (selectBanner) {
        if (!isOnline) {
            selectBanner.classList.remove('d-none');
            selectBanner.classList.add('d-flex');
        } else {
            selectBanner.classList.add('d-none');
            selectBanner.classList.remove('d-flex');
        }
    }

    // View counting banner
    const countBanner = document.getElementById('offlineStatusBanner');
    const pendingText = document.getElementById('offlinePendingCountText');
    if (countBanner) {
        if (!isOnline || count > 0) {
            countBanner.classList.remove('d-none');
            countBanner.classList.add('d-flex');
            if (pendingText) pendingText.innerText = count;
        } else {
            countBanner.classList.add('d-none');
            countBanner.classList.remove('d-flex');
        }
    }

    // Header sync badge
    const syncBadge = document.getElementById('offlineSyncBadge');
    const syncCount = document.getElementById('offlineSyncCount');
    if (syncBadge) {
        if (count > 0) {
            syncBadge.classList.remove('d-none');
            if (syncCount) syncCount.innerText = count;
        } else {
            syncBadge.classList.add('d-none');
        }
    }

    // Finish session button protection
    const finishBtn = document.getElementById('btnFinishSession');
    const finishText = document.getElementById('finishBtnText');
    if (finishBtn) {
        if (!isOnline) {
            finishBtn.classList.add('disabled', 'opacity-75');
            finishBtn.title = 'ไม่สามารถจบการตรวจนับขณะออฟไลน์ได้';
            if (finishText) finishText.innerText = 'ออฟไลน์ (ต้องต่อเน็ตก่อนจบงาน)';
        } else if (count > 0) {
            finishBtn.classList.add('disabled', 'opacity-75');
            finishBtn.title = `กรุณาซิงค์ข้อมูลค้างส่ง (${count} รายการ) ก่อนจบงาน`;
            if (finishText) finishText.innerText = `ค้างซิงค์ ${count} รายการ (กดซิงค์ก่อน)`;
        } else {
            finishBtn.classList.remove('disabled', 'opacity-75');
            finishBtn.title = '';
            if (finishText) finishText.innerText = 'สรุปผลการตรวจนับคลังนี้';
        }
    }
}

async function triggerManualSync() {
    if (isSyncingOfflineScans) {
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'info',
            title: 'ระบบกำลังซิงค์ข้อมูลอยู่แล้ว กรุณารอสักครู่...',
            showConfirmButton: false,
            timer: 2000
        });
        return;
    }

    if (!navigator.onLine) {
        Swal.fire({
            icon: 'warning',
            title: 'ยังอยู่ในโหมดออฟไลน์',
            text: 'กรุณาเชื่อมต่อ Wi-Fi หรือสัญญาณอินเทอร์เน็ตก่อนทำการซิงค์ข้อมูล',
            confirmButtonText: 'รับทราบ'
        });
        return;
    }

    const pending = await CycleCountOffline.getPendingScans(currentSessionId);
    if (pending.length === 0) {
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'ข้อมูลทั้งหมดซิงค์ตรงกับเซิร์ฟเวอร์เรียบร้อยแล้ว',
            showConfirmButton: false,
            timer: 2000
        });
        updateOfflineUI();
        return;
    }

    await syncOfflineScans();
}

async function syncOfflineScans() {
    if (isSyncingOfflineScans || !navigator.onLine) return;
    const pendingScans = await CycleCountOffline.getPendingScans(currentSessionId);
    if (!pendingScans || pendingScans.length === 0) {
        await updateOfflineUI();
        return;
    }

    isSyncingOfflineScans = true;
    const totalToSync = pendingScans.length;
    let syncedCount = 0;
    let failedCount = 0;

    Swal.fire({
        title: 'กำลังซิงค์ข้อมูลขึ้นเซิร์ฟเวอร์...',
        html: `กำลังส่งข้อมูล <b>0</b> / <b>${totalToSync}</b> รายการ (FIFO Queue)`,
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => {
            Swal.showLoading();
        }
    });

    for (const scan of pendingScans) {
        try {
            const formData = createFormData('cc_scan_tag');
            formData.append('session_id', scan.session_id);
            formData.append('tag_no', scan.tag_no);
            if (scan.actual_qty !== undefined && scan.actual_qty !== null && scan.actual_qty !== '') {
                formData.append('actual_qty', scan.actual_qty);
            }
            if (scan.remark) {
                formData.append('remark', scan.remark);
            }
            if (scan.auto_confirm) {
                formData.append('auto_confirm', scan.auto_confirm);
            }

            const req = await fetch(API_STORE, { method: 'POST', body: formData });
            const res = await req.json();

            if (res.success) {
                await CycleCountOffline.removeScan(scan.id);
                syncedCount++;
                if (Swal.isVisible()) {
                    Swal.update({
                        html: `กำลังส่งข้อมูล <b>${syncedCount}</b> / <b>${totalToSync}</b> รายการ (FIFO Queue)`
                    });
                }
            } else {
                console.warn('[Offline Sync] Server rejected scan:', scan.tag_no, res.message);
                await CycleCountOffline.removeScan(scan.id);
                failedCount++;
            }
        } catch (err) {
            console.error('[Offline Sync] Network drop during sync:', err);
            break;
        }
    }

    isSyncingOfflineScans = false;
    await updateOfflineUI();

    if (syncedCount > 0) {
        playSuccessBeep();
        await refreshSessionDetails();
        Swal.fire({
            icon: 'success',
            title: 'ซิงค์ข้อมูลสำเร็จ',
            text: `ส่งข้อมูลขึ้นเซิร์ฟเวอร์เรียบร้อยแล้ว ${syncedCount} รายการ${failedCount > 0 ? ` (ตรวจสอบแล้ว ${failedCount} รายการ)` : ''}`,
            timer: 2500,
            showConfirmButton: false
        });
    } else if (failedCount > 0) {
        Swal.fire({
            icon: 'warning',
            title: 'การซิงค์เสร็จสิ้น',
            text: `ระบบดำเนินการประมวลผลแล้ว ${failedCount} รายการ`,
            confirmButtonText: 'ตกลง'
        });
    }
}

async function handleOfflineScan(tagNo, actualQty, remark, autoConfirm) {
    const cleanTag = tagNo.trim();
    if (!currentSessionId) return;

    // Find item in currentSessionDetails
    const matchedItem = currentSessionDetails.find(d => 
        (d.tag_serial_no && d.tag_serial_no.trim().toUpperCase() === cleanTag.toUpperCase())
    );

    let finalQty = actualQty;
    let isWrongLoc = 0;

    if (matchedItem) {
        if (finalQty === null || finalQty === undefined || finalQty === '') {
            finalQty = matchedItem.system_qty;
        }
        matchedItem.actual_qty = parseFloat(finalQty);
        matchedItem.variance = parseFloat(finalQty) - (parseFloat(matchedItem.system_qty) || 0);
        if (remark) matchedItem.remark = remark;
    } else {
        // Not found in this session location -> Wrong location item!
        isWrongLoc = 1;
        if (finalQty === null || finalQty === undefined || finalQty === '') {
            finalQty = 1; // Default 1 for unlisted pallet
        }
        currentSessionDetails.push({
            tag_serial_no: cleanTag,
            item_no: 'ของหลงคลัง (ออฟไลน์)',
            system_qty: 0,
            actual_qty: parseFloat(finalQty),
            variance: parseFloat(finalQty),
            is_wrong_location: 1,
            remark: remark || 'ของหลงคลัง (สแกนออฟไลน์)'
        });
    }

    // Save to Offline Queue
    await CycleCountOffline.addScan({
        session_id: currentSessionId,
        location_id: currentLocationId,
        tag_no: cleanTag,
        actual_qty: finalQty,
        remark: remark || '',
        auto_confirm: autoConfirm || '0',
        is_wrong_location: isWrongLoc
    });

    // Save active cache
    const locName = document.getElementById('currentLocationName')?.innerText || '';
    CycleCountOffline.saveActiveSessionCache(currentSessionId, currentLocationId, locName, currentSessionDetails, currentLocationRecountItems);

    // Optimistic UI updates
    renderLists(currentSessionDetails);
    renderShelfMonitor(currentSessionDetails);
    await updateOfflineUI();

    // Feedback
    if (isWrongLoc) {
        playErrorAlarm();
        vibrateDevice([200, 100, 200]);
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'warning',
            title: `[ออฟไลน์] ของหลงคลัง: ${escapeHTML(cleanTag)}`,
            text: `บันทึกในเครื่องแล้ว (${finalQty} ชิ้น)`,
            showConfirmButton: false,
            timer: 2000
        });
    } else {
        playSuccessBeep();
        vibrateDevice(80);
        Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: `[ออฟไลน์] นับแล้ว: ${escapeHTML(cleanTag)}`,
            text: `บันทึกในเครื่องแล้ว (${finalQty} ชิ้น)`,
            showConfirmButton: false,
            timer: 2000
        });
    }
}

window.triggerManualSync = triggerManualSync;

function selectLocationUI(id, name, btnElement) {
    document.getElementById('locationSelect').value = id;
    document.getElementById('locationSelect').dataset.name = name;
    
    // Remove selected class from all buttons
    const btns = document.querySelectorAll('.location-btn');
    btns.forEach(b => b.classList.remove('selected', 'border-primary'));
    
    // Add selected class to clicked button
    btnElement.classList.add('selected', 'border-primary');
    
    // Enable start button
    document.getElementById('btnStartSession').disabled = false;
}

async function startSession() {
    const locInput = document.getElementById('locationSelect');
    if (!locInput.value) {
        Swal.fire('Error', 'กรุณาเลือกคลังสินค้า', 'error');
        return;
    }

    // Offline check: Require network connection to initialize baseline stock data
    if (!navigator.onLine) {
        Swal.fire({
            icon: 'warning',
            title: 'ไม่สามารถเปิดเซสชั่นใหม่ขณะออฟไลน์ได้',
            text: 'กรุณาเชื่อมต่อเครือข่ายอินเทอร์เน็ต/Wi-Fi เพื่อดึงข้อมูลสต็อกล่าสุดก่อนเริ่มการตรวจนับ',
            confirmButtonText: 'รับทราบ'
        });
        return;
    }

    currentLocationId = locInput.value;
    const locName = locInput.dataset.name || currentLocationId;
    
    Swal.fire({ title: 'กำลังเริ่มเซสชั่น...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const formData = createFormData('cc_start_session');
    formData.append('location_id', currentLocationId);
    const typeEl = document.getElementById('ccFilterType');
    const subEl = document.getElementById('ccFilterSubType');
    currentSessionMatType = typeEl ? (typeEl.value || 'ALL') : 'ALL';
    currentSessionSubType = (currentSessionMatType !== 'ALL' && subEl) ? (subEl.value || 'ALL') : 'ALL';
    formData.append('material_type', currentSessionMatType);
    formData.append('sub_type', currentSessionSubType);

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();
        
        if (res.success) {
            Swal.close();
            currentSessionId = res.session_id;
            currentSessionDetails = res.details || [];
            currentSessionMatType = res.filter_material_type || 'ALL';
            currentSessionSubType = res.filter_sub_type || 'ALL';
            updateActiveScopeBadge(currentSessionMatType, currentSessionSubType);
            
            // Check for Tier 2 Blind Recount items (Phase 3.2)
            if (res.recount_items && res.recount_items.length > 0) {
                currentLocationRecountItems = res.recount_items;
                const banner = document.getElementById('recountAlertBanner');
                const badge = document.getElementById('recountItemsCount');
                if (banner && badge) {
                    badge.innerText = res.recount_items.length;
                    banner.classList.remove('d-none');
                    banner.classList.add('d-flex');
                }
            } else {
                currentLocationRecountItems = [];
                const banner = document.getElementById('recountAlertBanner');
                if (banner) {
                    banner.classList.add('d-none');
                    banner.classList.remove('d-flex');
                }
            }

            document.getElementById('currentLocationName').innerText = locName;
            const subtitleEl = document.getElementById('sessionSubtitle');
            if (subtitleEl) subtitleEl.innerText = `โซน ${locName} (${currentSessionDetails.length} รายการ)`;

            document.getElementById('viewSelectLocation').classList.add('d-none');
            document.getElementById('viewCounting').classList.remove('d-none');
            document.getElementById('viewCounting').classList.add('d-flex');
            
            renderLists(res.details);

            // Cache active session and refresh offline UI
            CycleCountOffline.saveActiveSessionCache(currentSessionId, currentLocationId, locName, currentSessionDetails, currentLocationRecountItems);
            updateOfflineUI();
        } else {
            Swal.fire('Error', res.message || 'เกิดข้อผิดพลาด', 'error');
        }
    } catch (e) {
        Swal.fire('Error', e.message, 'error');
    }
}

function maskTag(tag) {
    if(!tag) return '********';
    if (tag.length > 8) {
        return tag.substring(0, 3) + '*'.repeat(tag.length - 7) + tag.substring(tag.length - 4);
    }
    return tag.substring(0, 2) + '****';
}

function resetShelfMonitorUI() {
    const locText = document.getElementById('shelfLocationText');
    if (locText) locText.innerText = 'ยังไม่ได้เลือกคลัง';
    
    const summaryBadge = document.getElementById('shelfSummaryBadge');
    if (summaryBadge) summaryBadge.innerText = '0 พาเลท';
    
    const shelf = document.getElementById('shelfContainer');
    if (shelf) {
        shelf.innerHTML = `
            <div class="d-flex flex-column align-items-center justify-content-center h-100 text-muted py-5">
                <div class="d-flex align-items-center justify-content-center bg-white rounded-circle shadow-xs border mb-3" style="width: 72px; height: 72px;">
                    <i class="fas fa-boxes fa-2x text-primary opacity-50"></i>
                </div>
                <h6 class="fw-bold text-dark mb-1">พร้อมแสดงผลแผนผังชั้นวางสต็อก</h6>
                <span class="text-muted small text-center" style="max-width: 340px;">
                    กรุณาเลือกคลังสินค้าจากแถบด้านซ้ายและกด <b class="text-primary">'เริ่มตรวจนับคลังที่เลือก'</b> เพื่อแสดงข้อมูลพาเลทแบบเรียลไทม์
                </span>
            </div>
        `;
    }
}

function renderShelfMonitor(details) {
    const shelf = document.getElementById('shelfContainer');
    if (!shelf) return;

    const locName = document.getElementById('currentLocationName')?.innerText || '-';
    const locText = document.getElementById('shelfLocationText');
    if (locText) locText.innerText = `คลัง ${locName}`;

    const summaryBadge = document.getElementById('shelfSummaryBadge');
    if (summaryBadge) summaryBadge.innerText = `${details ? details.length : 0} พาเลท`;

    if (!details || details.length === 0) {
        shelf.innerHTML = `
            <div class="d-flex flex-column align-items-center justify-content-center h-100 text-muted py-5">
                <div class="d-flex align-items-center justify-content-center bg-white rounded-circle shadow-xs border mb-3" style="width: 64px; height: 64px;">
                    <i class="fas fa-inbox fa-2x text-secondary opacity-50"></i>
                </div>
                <h6 class="fw-bold text-dark mb-1">ไม่พบรายการสินค้าในคลังนี้</h6>
                <span class="text-muted small">คลังนี้อาจยังไม่มีการลงทะเบียนสต็อก หรือสินค้าถูกย้ายออกหมดแล้ว</span>
            </div>
        `;
        return;
    }

    // Group details by Item No
    const items = {};
    details.forEach(d => {
        const itemNo = d.item_no || 'Unknown';
        if (!items[itemNo]) items[itemNo] = [];
        items[itemNo].push(d);
    });

    let html = '';
    for (const [itemNo, tags] of Object.entries(items)) {
        html += `
            <div class="shelf-item-group">
                <div class="shelf-item-header d-flex align-items-center justify-content-between">
                    <div class="d-flex align-items-center gap-2">
                        <i class="fas fa-cube text-primary" style="font-size: 0.9rem;"></i>
                        <span class="fw-bold text-dark font-monospace" style="font-size: 0.95rem;">${escapeHTML(itemNo)}</span>
                    </div>
                    <span class="badge rounded-pill bg-light text-muted border px-2.5 py-1 small fw-semibold">
                        ${tags.length} พาเลท
                    </span>
                </div>
                <div class="p-3">
                    <div class="d-flex flex-wrap gap-2.5">
        `;

        tags.forEach(d => {
            let stateClass = 'pending';
            let badgeHtml = '<span class="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-1.5 py-0.5" style="font-size: 0.68rem;"><i class="fas fa-clock me-1"></i>รอนับ</span>';
            let qtyHtml = '<div class="text-muted" style="font-size: 0.72rem;">(Blind Count)</div>';

            if (d.actual_qty !== null) {
                if (d.is_wrong_location == 1) {
                    stateClass = 'wrong-loc';
                    badgeHtml = '<span class="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-1.5 py-0.5" style="font-size: 0.68rem;"><i class="fas fa-exclamation-triangle me-1"></i>หลงคลัง</span>';
                    qtyHtml = `<div class="fw-bold text-danger" style="font-size: 0.78rem;"><span class="text-secondary fw-normal">นับได้:</span> ${d.actual_qty} ชิ้น</div>`;
                } else {
                    stateClass = 'counted';
                    badgeHtml = '<span class="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-1.5 py-0.5" style="font-size: 0.68rem;"><i class="fas fa-check me-1"></i>นับแล้ว</span>';
                    qtyHtml = `<div class="fw-bold text-success" style="font-size: 0.78rem;"><span class="text-secondary fw-normal">นับได้:</span> ${d.actual_qty} ชิ้น</div>`;
                }
            } else if (d.found_location_name) {
                stateClass = 'found-elsewhere';
                badgeHtml = `<span class="badge rounded-pill bg-info-subtle text-info-emphasis border border-info-subtle px-1.5 py-0.5" style="font-size: 0.68rem;" title="ตรวจพบหลงไปอยู่ที่ ${escapeHTML(d.found_location_name)} แล้ว"><i class="fas fa-map-marker-alt me-1"></i>อยู่ที่ ${escapeHTML(d.found_location_name)}</span>`;
                qtyHtml = `<div class="text-info-emphasis fw-semibold" style="font-size: 0.72rem;"><i class="fas fa-info-circle me-1"></i>พบที่คลังอื่นแล้ว</div>`;
            }

            // Mask tag if not counted yet to keep blind count on shelf monitor too
            const displayTag = d.actual_qty === null ? maskTag(d.tag_serial_no) : escapeHTML(d.tag_serial_no);

            html += `
                <div class="shelf-pallet-cell ${stateClass}" title="${escapeHTML(d.tag_serial_no)}">
                    <div class="d-flex align-items-center justify-content-between mb-1">
                        <i class="fas fa-qrcode text-muted" style="font-size: 0.8rem;"></i>
                        ${badgeHtml}
                    </div>
                    <div class="my-1.5">
                        <span class="font-monospace fw-bold text-dark" style="font-size: 0.85rem; letter-spacing: 0.2px;">${displayTag}</span>
                    </div>
                    <div class="mt-auto pt-1 border-top" style="border-color: rgba(0,0,0,0.06) !important;">
                        ${qtyHtml}
                    </div>
                </div>
            `;
        });

        html += `
                    </div>
                </div>
            </div>
        `;
    }

    shelf.innerHTML = html;
}

function renderLists(details) {
    const pendingList = document.getElementById('expectedItemsList');
    const countedList = document.getElementById('countedItemsList');
    
    pendingList.innerHTML = '';
    countedList.innerHTML = '';
    
    let pendingCount = 0;
    let countedCount = 0;

    details.forEach(d => {
        if (d.actual_qty === null) {
            pendingCount++;
            let badgeStatusHtml = `
                <span class="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1" style="font-size: 0.75rem;">
                    <i class="fas fa-clock me-1"></i>รอนับ
                </span>`;
            let foundNoticeHtml = '';

            if (d.found_location_name) {
                badgeStatusHtml = `
                    <span class="badge rounded-pill bg-info-subtle text-info-emphasis border border-info-subtle px-2 py-1" style="font-size: 0.75rem;">
                        <i class="fas fa-map-marker-alt me-1"></i>พบที่ ${escapeHTML(d.found_location_name)} แล้ว
                    </span>`;
                foundNoticeHtml = `
                    <div class="mt-1.5 pt-1.5 border-top border-info-subtle text-info-emphasis small d-flex align-items-center gap-1.5" style="font-size: 0.75rem;">
                        <i class="fas fa-check-circle text-info"></i>
                        <span>ตรวจพบหลงไปอยู่ที่ <strong>${escapeHTML(d.found_location_name)}</strong> แล้ว (ไม่ต้องเดินหา)</span>
                    </div>`;
            }

            pendingList.innerHTML += `
                <div class="part-card pending shadow-xs ${d.found_location_name ? 'border-info-subtle' : ''}">
                    <div class="d-flex justify-content-between align-items-center">
                        <div class="fw-bold text-dark fs-6">${escapeHTML(d.item_no)}</div>
                        ${badgeStatusHtml}
                    </div>
                    <div class="d-flex align-items-center gap-1.5 text-muted small mt-1 font-monospace">
                        <i class="fas fa-qrcode text-secondary"></i>
                        <span>${maskTag(d.tag_serial_no)}</span>
                    </div>
                    ${foundNoticeHtml}
                </div>
            `;
        } else {
            countedCount++;
            const isWrongLoc = d.is_wrong_location == 1;
            
            let cardClass = 'matched';
            let badgeHtml = `
                <span class="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2 py-1" style="font-size: 0.75rem;">
                    <i class="fas fa-check me-1"></i>นับแล้ว
                </span>`;
            
            if (isWrongLoc) {
                cardClass = 'wrong-loc';
                badgeHtml = `
                    <span class="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1" style="font-size: 0.75rem;">
                        <i class="fas fa-exclamation-triangle me-1"></i>หลงคลัง
                    </span>`;
            }
            
            countedList.innerHTML += `
                <div class="part-card ${cardClass} shadow-xs">
                    <div class="d-flex justify-content-between align-items-center">
                        <div class="fw-bold text-dark fs-6">${escapeHTML(d.item_no || '-')}</div>
                        ${badgeHtml}
                    </div>
                    <div class="d-flex align-items-center gap-1.5 text-muted small mt-1 font-monospace">
                        <i class="fas fa-qrcode text-secondary"></i>
                        <span>${escapeHTML(d.tag_serial_no)}</span>
                    </div>
                    <div class="fw-bold text-success small mt-2 pt-1 border-top d-flex justify-content-between align-items-center">
                        <span class="text-secondary fw-normal">ยอดนับได้:</span>
                        <span class="fs-6">${d.actual_qty} ชิ้น</span>
                    </div>
                </div>
            `;
        }
    });

    if (pendingCount === 0) pendingList.innerHTML = '<div class="text-center text-muted p-4"><i class="fas fa-check-circle text-success fs-3 mb-2 d-block"></i>ไม่มีรายการค้างนับ ตรวจครบแล้ว</div>';
    if (countedCount === 0) countedList.innerHTML = '<div class="text-center text-muted p-4"><i class="fas fa-clipboard-list text-secondary opacity-50 fs-3 mb-2 d-block"></i>ยังไม่มีรายการที่ตรวจนับ</div>';

    document.getElementById('badgePending').innerText = pendingCount;
    document.getElementById('badgeCounted').innerText = countedCount;
    currentCountedCount = countedCount;
    currentSessionDetails = details;
    
    // Update Shelf Monitor
    renderShelfMonitor(details);
}

function openScanner() {
    scannerModal.show();
    setTimeout(() => {
        if (!html5QrcodeScanner) {
            html5QrcodeScanner = new Html5Qrcode("reader");
        }
        
        const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };
        
        Html5Qrcode.getCameras().then(devices => {
            if (devices && devices.length) {
                let cameraId = devices[devices.length - 1].id; // Default to back camera
                currentCameraDeviceId = cameraId;
                html5QrcodeScanner.start(cameraId, config, onScanSuccess, onScanFailure)
                    .catch(err => console.error(err));
            }
        }).catch(err => {
            console.error(err);
            Swal.fire('Error', 'ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตการเข้าถึงกล้อง', 'error');
        });
    }, 500);
}

function toggleCamera() {
    if (html5QrcodeScanner) {
        html5QrcodeScanner.stop().then(() => {
            Html5Qrcode.getCameras().then(devices => {
                if (devices && devices.length > 1) {
                    currentCameraDeviceId = devices.find(d => d.id !== currentCameraDeviceId)?.id || devices[0].id;
                    const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };
                    html5QrcodeScanner.start(currentCameraDeviceId, config, onScanSuccess, onScanFailure);
                }
            });
        });
    }
}

function openInputModalForTag(tag) {
    currentTagNo = tag.trim();
    document.getElementById('inputTagNo').innerText = currentTagNo;
    document.getElementById('inputActualQty').value = '';
    document.getElementById('inputReason').value = '';
    document.getElementById('inputReasonContainer').classList.add('d-none');
    document.getElementById('wrongLocationWarning').classList.add('d-none');
    
    inputQtyModal.show();
    setTimeout(() => document.getElementById('inputActualQty').focus(), 500);
}

// Audio & Vibration Feedback (Web Audio API)
let isContinuousScanEnabled = false; // Default OFF for safety (force 100% manual piece count)
let isAudioMuted = false;
let audioCtx = null;

function getAudioContext() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
            audioCtx = new AudioContextClass();
        }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}

function playSuccessBeep() {
    if (isAudioMuted) return;
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1760, now + 0.06);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
    } catch (e) {
        console.warn('Audio feedback error:', e);
    }
}

function playErrorAlarm() {
    if (isAudioMuted) return;
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.setValueAtTime(180, now + 0.12);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
    } catch (e) {
        console.warn('Audio feedback error:', e);
    }
}

function vibrateDevice(pattern) {
    if ('vibrate' in navigator) {
        try {
            navigator.vibrate(pattern);
        } catch (e) {}
    }
}

function toggleContinuousScan(enabled) {
    isContinuousScanEnabled = !!enabled;
    const indicator = document.getElementById('scannerStatusIndicator');
    if (indicator) {
        if (isContinuousScanEnabled) {
            indicator.className = 'badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2.5 py-1 small fw-medium';
            indicator.innerHTML = '<i class="fas fa-bolt me-1 text-warning"></i> โหมดต่อเนื่อง';
            playSuccessBeep();
        } else {
            indicator.className = 'badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2.5 py-1 small fw-medium';
            indicator.innerHTML = '<i class="fas fa-hand-paper me-1 text-primary"></i> นับจริง 100%';
        }
    }
}

function toggleAudioMute() {
    isAudioMuted = !isAudioMuted;
    const icon = document.getElementById('iconSoundStatus');
    if (icon) {
        if (isAudioMuted) {
            icon.className = 'fas fa-volume-mute text-secondary';
        } else {
            icon.className = 'fas fa-volume-up text-primary';
            playSuccessBeep();
        }
    }
}

function showScanningToast(tag) {
    const indicator = document.getElementById('scannerStatusIndicator');
    if (indicator) {
        const oldHtml = indicator.innerHTML;
        const oldClass = indicator.className;
        indicator.innerHTML = `<i class="fas fa-spinner fa-spin text-primary me-1"></i> ตรวจ: ${escapeHTML(tag)}`;
        setTimeout(() => {
            if (indicator.innerHTML.includes(tag)) {
                indicator.innerHTML = oldHtml;
                indicator.className = oldClass;
            }
        }, 1200);
    }
}

async function handleScannedTag(tagCode) {
    if (!tagCode) return;
    const cleanTag = tagCode.trim();
    if (!cleanTag) return;

    // If Continuous Scan is OFF, prompt manual input modal
    if (!isContinuousScanEnabled) {
        openInputModalForTag(cleanTag);
        return;
    }

    // Continuous Scan: Attempt instant auto-confirmation
    showScanningToast(cleanTag);

    // If currently offline, process offline directly
    if (!navigator.onLine) {
        const matchedItem = currentSessionDetails.find(d => 
            (d.tag_serial_no && d.tag_serial_no.trim().toUpperCase() === cleanTag.toUpperCase())
        );
        if (matchedItem) {
            await handleOfflineScan(cleanTag, matchedItem.system_qty, '', '1');
            return;
        } else {
            playErrorAlarm();
            vibrateDevice([200, 100, 200]);
            openInputModalForTag(cleanTag);
            document.getElementById('wrongLocationWarning').classList.remove('d-none');
            document.getElementById('inputReasonContainer').classList.remove('d-none');
            document.getElementById('inputReason').value = 'ของหลงคลัง (ออฟไลน์)';
            Swal.fire({
                title: 'ต้องตรวจสอบ! (โหมดออฟไลน์)',
                text: 'ไม่พบรายการนี้ในคลังที่กำลังตรวจนับ กรุณาระบุยอดจริงและยืนยันของหลงคลัง',
                icon: 'warning',
                confirmButtonText: 'รับทราบ'
            });
            return;
        }
    }

    const formData = createFormData('cc_scan_tag');
    formData.append('session_id', currentSessionId);
    formData.append('tag_no', cleanTag);
    formData.append('auto_confirm', '1');

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();

        if (res.success && res.auto_confirmed) {
            // Normal matching item in session
            playSuccessBeep();
            vibrateDevice(80);
            
            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: `นับแล้ว: ${escapeHTML(cleanTag)}`,
                text: `ยอดตรงตามระบบ (${res.actual_qty})`,
                showConfirmButton: false,
                timer: 1500,
                timerProgressBar: true
            });

            refreshSessionDetails();
        } else if (res.out_of_scope) {
            playErrorAlarm();
            vibrateDevice([200, 100, 200]);
            Swal.fire({
                title: 'อยู่นอกหมวดที่กำลังนับ',
                text: res.message || 'แท็กนี้ไม่ได้อยู่ในหมวดที่เลือกตรวจนับ',
                icon: 'warning',
                confirmButtonText: 'รับทราบ'
            });
        } else {
            // Auto-pause continuous mode: Tag is either wrong location or requires manual reason/qty
            playErrorAlarm();
            vibrateDevice([200, 100, 200]);

            // Open modal to force manual verification
            openInputModalForTag(cleanTag);

            if (res.is_wrong_location) {
                document.getElementById('wrongLocationWarning').classList.remove('d-none');
                document.getElementById('inputReasonContainer').classList.remove('d-none');
                document.getElementById('inputReason').value = 'ของหลงคลัง';
            }

            Swal.fire({
                title: 'ต้องตรวจสอบ!',
                text: res.message || 'พบรายการผิดปกติ หรือของหลงคลัง กรุณาระบุยอดและสาเหตุ',
                icon: 'warning',
                confirmButtonText: 'รับทราบ'
            });
        }
    } catch (e) {
        console.warn('[Network Drop] Scan request failed, queueing offline:', e);
        // Fallback to offline handling on network drop
        await handleOfflineScan(cleanTag, null, '', '1');
    }
}

function handleManualTag() {
    const input = document.getElementById('manualTagInput');
    const finalCode = input.value.trim();
    if (finalCode) {
        input.value = '';
        handleScannedTag(finalCode);
    }
}

function onScanSuccess(decodedText, decodedResult) {
    if (html5QrcodeScanner) {
        html5QrcodeScanner.stop();
    }
    scannerModal.hide();
    
    // Cleanup QR string (MES specific logic, sometimes wrapped in specific formats)
    let finalCode = decodedText.trim();
    handleScannedTag(finalCode);
}

// Hardware Barcode Gun Keystroke Listener (chars < 50ms interval)
let barcodeBuffer = '';
let lastKeypressTimestamp = 0;
const BARCODE_BURST_MAX_GAP_MS = 50;

document.addEventListener('keydown', function (e) {
    if (!currentSessionId) return;
    const viewCounting = document.getElementById('viewCounting');
    if (!viewCounting || viewCounting.classList.contains('d-none')) return;

    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') {
        return;
    }

    const now = Date.now();
    const timeDiff = now - lastKeypressTimestamp;
    lastKeypressTimestamp = now;

    if (timeDiff > BARCODE_BURST_MAX_GAP_MS && barcodeBuffer.length > 0) {
        barcodeBuffer = '';
    }

    const activeEl = document.activeElement;

    if (e.key === 'Enter') {
        if (barcodeBuffer.length >= 3) {
            e.preventDefault();
            const scannedCode = barcodeBuffer.trim();
            barcodeBuffer = '';
            
            if (activeEl && activeEl.id === 'manualTagInput') {
                activeEl.value = '';
            }
            
            handleScannedTag(scannedCode);
            return;
        }
        barcodeBuffer = '';
        return;
    }

    if (e.key.length === 1) {
        barcodeBuffer += e.key;
    }
});

function onScanFailure(error) {
    // ignore
}

function cancelInputQty() {
    inputQtyModal.hide();
}

async function submitActualQty() {
    const actualQty = document.getElementById('inputActualQty').value;
    const reason = document.getElementById('inputReason').value;

    if (actualQty === '' || parseFloat(actualQty) < 0) {
        Swal.fire('Warning', 'กรุณาระบุยอดที่นับได้อย่างถูกต้อง', 'warning');
        return;
    }

    // Offline mode: queue scan directly
    if (!navigator.onLine) {
        await handleOfflineScan(currentTagNo, actualQty, reason, '0');
        inputQtyModal.hide();
        return;
    }

    // Attempt to submit
    const formData = createFormData('cc_scan_tag');
    formData.append('session_id', currentSessionId);
    formData.append('tag_no', currentTagNo);
    formData.append('actual_qty', actualQty);
    formData.append('remark', reason);

    const btn = document.getElementById('btnConfirmQty');
    const oldText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    btn.disabled = true;

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();
        
        if (res.success) {
            // Check variance logic
            if (res.variance !== 0 && reason === '') {
                // Force user to enter reason
                document.getElementById('inputReasonContainer').classList.remove('d-none');
                
                if (res.is_wrong_location) {
                    document.getElementById('wrongLocationWarning').classList.remove('d-none');
                }
                
                Swal.fire('ยอดไม่ตรง!', 'ยอดที่คุณนับไม่ตรงกับในระบบ กรุณาระบุสาเหตุ', 'warning');
            } else {
                // Success
                inputQtyModal.hide();
                Swal.fire({
                    title: 'บันทึกสำเร็จ',
                    icon: 'success',
                    timer: 1000,
                    showConfirmButton: false
                });
                refreshSessionDetails();
            }
        } else if (res.out_of_scope) {
            playErrorAlarm();
            Swal.fire('อยู่นอกหมวดที่กำลังนับ', res.message || 'แท็กนี้ไม่ได้อยู่ในหมวดที่เลือกตรวจนับ', 'warning');
        } else {
            Swal.fire('Error', res.message || 'เกิดข้อผิดพลาด', 'error');
        }
    } catch (e) {
        console.warn('[Network Drop] Manual submit failed, saving to offline store:', e);
        await handleOfflineScan(currentTagNo, actualQty, reason, '0');
        inputQtyModal.hide();
    } finally {
        btn.innerHTML = oldText;
        btn.disabled = false;
    }
}

async function refreshSessionDetails() {
    if (!navigator.onLine) {
        renderLists(currentSessionDetails);
        renderShelfMonitor(currentSessionDetails);
        return;
    }

    const formData = createFormData('cc_start_session');
    formData.append('location_id', currentLocationId);
    formData.append('material_type', currentSessionMatType || 'ALL');
    formData.append('sub_type', currentSessionSubType || 'ALL');

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();
        if (res.success) {
            renderLists(res.details);
            renderShelfMonitor(res.details);
            const locName = document.getElementById('currentLocationName')?.innerText || '';
            CycleCountOffline.saveActiveSessionCache(currentSessionId, currentLocationId, locName, res.details, currentLocationRecountItems);
        }
    } catch (e) {
        console.warn('refreshSessionDetails error, using in-memory state:', e);
        renderLists(currentSessionDetails);
        renderShelfMonitor(currentSessionDetails);
    }
}

async function finishSession() {
    // Offline resilience checks (Phase 3.3)
    if (!navigator.onLine) {
        Swal.fire({
            icon: 'error',
            title: 'ไม่สามารถสรุปผลขณะออฟไลน์ได้',
            text: 'อุปกรณ์อยู่ในมุมอับสัญญาณ กรุณาเดินไปยังจุดที่มี Wi-Fi หรือสัญญาณอินเทอร์เน็ตเพื่อสรุปผลการตรวจนับ',
            confirmButtonText: 'รับทราบ'
        });
        return;
    }

    const pendingScansCount = await CycleCountOffline.getPendingCount(currentSessionId);
    if (pendingScansCount > 0) {
        const syncConfirm = await Swal.fire({
            icon: 'warning',
            title: 'ยังมีข้อมูลค้างซิงค์!',
            html: `ระบบพบข้อมูลการสแกนค้างอยู่ในเครื่อง <b>${pendingScansCount} รายการ</b><br>กรุณากดปุ่ม <b>"ซิงค์เดี๋ยวนี้"</b> ให้เรียบร้อยก่อนสรุปผล`,
            confirmButtonText: '<i class="fas fa-sync-alt me-1"></i> ซิงค์เดี๋ยวนี้',
            showCancelButton: true,
            cancelButtonText: 'ยกเลิก'
        });
        if (syncConfirm.isConfirmed) {
            triggerManualSync();
        }
        return;
    }

    const pendingCount = parseInt(document.getElementById('badgePending').innerText);
    
    if (pendingCount > 0) {
        const confirm = await Swal.fire({
            title: 'มีของที่ยังไม่ได้สแกน!',
            html: `ระบบพบว่ามีพาเลท <b>${pendingCount} รายการ</b> ที่คุณยังไม่ได้สแกน<br>ต้องการให้ระบบปรับยอดรายการเหล่านั้นเป็น <b>0 (สูญหาย)</b> หรือไม่?`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            confirmButtonText: 'ใช่, ปรับเป็น 0 และจบงาน',
            cancelButtonText: 'กลับไปหาต่อ'
        });

        if (!confirm.isConfirmed) return;
    } else {
        const confirm = await Swal.fire({
            title: 'ยืนยันจบการตรวจนับ?',
            text: 'ส่งสรุปผลการตรวจนับของคลังสินค้านี้ให้หัวหน้าอนุมัติ',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'ยืนยัน',
            cancelButtonText: 'ยกเลิก'
        });
        
        if (!confirm.isConfirmed) return;
    }

    Swal.fire({ title: 'กำลังประมวลผล...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const formData = createFormData('cc_finish_session');
    formData.append('session_id', currentSessionId);
    // You could prompt for a generic missing reason here if needed, but default is fine.

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();
        
        if (res.success) {
            CycleCountOffline.clearActiveSessionCache();
            await Swal.fire('เสร็จสิ้น!', 'ส่งสรุปผลให้หัวหน้าตรวจสอบเรียบร้อย', 'success');
            window.location.reload();
        } else {
            Swal.fire('Error', res.message || 'เกิดข้อผิดพลาด', 'error');
        }
    } catch (e) {
        Swal.fire('Error', e.message, 'error');
    }
}

// Cleanup scanner on modal close
document.getElementById('scannerModal').addEventListener('hidden.bs.modal', function () {
    if (html5QrcodeScanner) {
        try { html5QrcodeScanner.stop(); } catch(e) {}
    }
});

// ==========================================
// ZONE MANAGEMENT
// ==========================================
let zoneModalInstance = null;
let allZoneLocations = [];
let availableZones = [];

function openZoneSettingsModal() {
    const modalEl = document.getElementById('zoneSettingsModal');
    if (!modalEl) return;
    if (!zoneModalInstance) {
        zoneModalInstance = new bootstrap.Modal(modalEl);
    }
    zoneModalInstance.show();
    loadZoneSettingsData();
}

async function loadZoneSettingsData() {
    const tbody = document.getElementById('zoneTableBody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="3" class="text-center py-5 text-muted"><i class="fas fa-spinner fa-spin fa-2x mb-2 text-primary"></i><div class="small fw-semibold">กำลังโหลดข้อมูลโซน...</div></td></tr>';

    try {
        const req = await fetch(`${API_STORE}?action=get_location_zones`);
        const res = await req.json();
        if (res.success) {
            allZoneLocations = res.locations || [];
            availableZones = res.zones || [];
            
            // Populate zone filter & datalist
            const filterSel = document.getElementById('zoneFilterSelect');
            if (filterSel) {
                filterSel.innerHTML = '<option value="">-- กรองตามโซนทั้งหมด --</option>';
                availableZones.forEach(z => {
                    filterSel.innerHTML += `<option value="${escapeHTML(z)}">${escapeHTML(z)}</option>`;
                });
            }

            const dataList = document.getElementById('zoneListDatalist');
            if (dataList) {
                dataList.innerHTML = '';
                availableZones.forEach(z => {
                    dataList.innerHTML += `<option value="${escapeHTML(z)}">`;
                });
            }

            renderZoneSettingsTable(allZoneLocations);
        } else {
            if (tbody) tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger py-4">${escapeHTML(res.message || 'ไม่สามารถโหลดข้อมูลโซนได้')}</td></tr>`;
        }
    } catch (e) {
        if (tbody) tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger py-4">${escapeHTML(e.message)}</td></tr>`;
    }
}

function renderZoneSettingsTable(list) {
    const tbody = document.getElementById('zoneTableBody');
    if (!tbody) return;

    if (!list || list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-5"><i class="fas fa-inbox fa-2x mb-2 d-block text-secondary opacity-50"></i>ไม่พบข้อมูลคลังสินค้าตามเงื่อนไข</td></tr>';
        updateSelectedZoneBadge();
        return;
    }

    let html = '';
    list.forEach(loc => {
        html += `
            <tr data-loc-id="${loc.location_id}">
                <td style="width: 44px;">
                    <input class="form-check-input zone-loc-check custom-zone-chk m-0" type="checkbox" value="${loc.location_id}" onchange="updateSelectedZoneBadge()">
                </td>
                <td class="text-start">
                    <span class="fw-bold text-dark font-monospace" style="font-size: 0.92rem; letter-spacing: 0.3px;">${escapeHTML(loc.location_name)}</span>
                </td>
                <td class="text-start">
                    <input list="zoneListDatalist" class="form-control form-control-sm loc-zone-input w-100" 
                           data-loc-id="${loc.location_id}" 
                           value="${escapeHTML(loc.zone_name)}" 
                           placeholder="ระบุโซน..."
                           onchange="onIndividualZoneChange(${loc.location_id}, this.value)">
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
    updateSelectedZoneBadge();
}

function filterZoneSettings() {
    const search = document.getElementById('zoneSearchInput')?.value.trim().toLowerCase() || '';
    const zoneFilter = document.getElementById('zoneFilterSelect')?.value || '';

    const filtered = allZoneLocations.filter(loc => {
        const matchName = loc.location_name.toLowerCase().includes(search);
        const matchZone = !zoneFilter || loc.zone_name === zoneFilter;
        return matchName && matchZone;
    });

    renderZoneSettingsTable(filtered);
}

function toggleSelectAllZones(checked) {
    const checks = document.querySelectorAll('.zone-loc-check');
    checks.forEach(c => c.checked = checked);
    updateSelectedZoneBadge();
}

function updateSelectedZoneBadge() {
    const allChecks = document.querySelectorAll('.zone-loc-check');
    const selected = document.querySelectorAll('.zone-loc-check:checked');
    const badge = document.getElementById('badgeSelectedZoneCount');
    if (badge) badge.innerText = `เลือก ${selected.length} รายการ`;

    const selectAll = document.getElementById('chkSelectAllZones');
    if (selectAll) {
        selectAll.checked = allChecks.length > 0 && selected.length === allChecks.length;
        selectAll.indeterminate = selected.length > 0 && selected.length < allChecks.length;
    }
}

function onIndividualZoneChange(locId, newZone) {
    const found = allZoneLocations.find(l => l.location_id == locId);
    if (found) {
        found.zone_name = newZone.trim();
    }
}

function applyBatchZone() {
    const newZone = document.getElementById('batchZoneInput')?.value.trim();
    if (!newZone) {
        Swal.fire('คำเตือน', 'กรุณาระบุชื่อโซนที่ต้องการปรับใช้', 'warning');
        return;
    }

    const selectedChecks = document.querySelectorAll('.zone-loc-check:checked');
    if (selectedChecks.length === 0) {
        Swal.fire('คำเตือน', 'กรุณาเลือกคลังสินค้าที่ต้องการเปลี่ยนโซนอย่างน้อย 1 รายการ', 'warning');
        return;
    }

    selectedChecks.forEach(chk => {
        const locId = chk.value;
        const input = document.querySelector(`.loc-zone-input[data-loc-id="${locId}"]`);
        if (input) input.value = newZone;
        onIndividualZoneChange(locId, newZone);
    });

    Swal.fire({
        icon: 'success',
        title: `ปรับใช้โซน "${newZone}" ให้ ${selectedChecks.length} รายการแล้ว`,
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 1500
    });
}

async function saveZoneSettings() {
    const btn = document.getElementById('btnSaveZones');
    const oldHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i> กำลังบันทึก...';
        btn.disabled = true;
    }

    const mappings = allZoneLocations.map(loc => ({
        location_id: loc.location_id,
        zone_name: loc.zone_name
    }));

    const fd = createFormData('update_location_zones');
    fd.append('mappings', JSON.stringify(mappings));

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: fd });
        const res = await req.json();

        if (res.success) {
            await Swal.fire('สำเร็จ', 'บันทึกการจัดโซนเรียบร้อยแล้ว', 'success');
            if (zoneModalInstance) zoneModalInstance.hide();
            window.location.reload();
        } else {
            Swal.fire('ข้อผิดพลาด', res.message || 'บันทึกไม่สำเร็จ', 'error');
        }
    } catch (e) {
        Swal.fire('ข้อผิดพลาด', e.message, 'error');
    } finally {
        if (btn) {
            btn.innerHTML = oldHtml;
            btn.disabled = false;
        }
    }
}

async function backToLocationSelect() {
    const viewCounting = document.getElementById('viewCounting');
    const viewSelect = document.getElementById('viewSelectLocation');

    // Case 1: If user hasn't counted anything yet (0 items counted)
    if (currentCountedCount === 0) {
        // Clean up empty session in the backend so it doesn't stay IN_PROGRESS
        if (currentSessionId) {
            try {
                const formData = createFormData('cc_cancel_empty_session');
                formData.append('session_id', currentSessionId);
                fetch(API_STORE, { method: 'POST', body: formData }).catch(e => console.warn(e));
            } catch (e) {
                console.warn(e);
            }
        }

        // Reset visual map button for this location back to unstarted / normal
        if (currentLocationId) {
            const btn = document.querySelector(`.location-btn[onclick*="selectLocationUI(${currentLocationId},"]`);
            if (btn && !btn.classList.contains('btn-loc-completed') && !btn.classList.contains('btn-success')) {
                btn.className = 'location-btn btn-loc-pending w-100 position-relative';
                btn.style.backgroundImage = '';
                const spinner = btn.querySelector('.fa-spinner');
                if (spinner) spinner.remove();
            }
        }

        // Reset selection in UI
        const locSelect = document.getElementById('locationSelect');
        if (locSelect) locSelect.value = '';
        const startBtn = document.getElementById('btnStartSession');
        if (startBtn) startBtn.disabled = true;

        // Clean up state
        currentSessionId = 0;
        currentLocationId = 0;
        currentSessionDetails = [];
        currentCountedCount = 0;
        currentLocationRecountItems = [];
        const banner1 = document.getElementById('recountAlertBanner');
        if (banner1) {
            banner1.classList.add('d-none');
            banner1.classList.remove('d-flex');
        }

        resetShelfMonitorUI();

        if (viewCounting) {
            viewCounting.classList.add('d-none');
            viewCounting.classList.remove('d-flex');
        }
        if (viewSelect) {
            viewSelect.classList.remove('d-none');
        }
        return;
    }

    // Case 2: User has counted some items (> 0 items)
    let userChoice = null; // 'save' | 'reset' | 'stay'

    await Swal.fire({
        html: `
            <div class="py-1">
                <div class="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded-circle mb-2" style="width: 44px; height: 44px;">
                    <i class="fas fa-sign-out-alt fs-5"></i>
                </div>
                <h6 class="fw-bold text-dark mb-1" style="font-size: 1.05rem;">ออกจากหน้าตรวจนับ?</h6>
                <div class="text-muted small mb-3">
                    ตรวจนับแล้ว <span class="badge bg-primary-subtle text-primary fw-bold px-2 py-0.5">${currentCountedCount} รายการ</span>
                </div>

                <div class="row g-2 mb-2">
                    <div class="col-6">
                        <button type="button" class="btn btn-primary w-100 py-2 px-1 rounded-3 fw-semibold shadow-xs d-flex align-items-center justify-content-center gap-1.5" id="btnSwalSave" style="font-size: 0.82rem;">
                            <i class="fas fa-save"></i>
                            <span class="text-nowrap">บันทึกและออก</span>
                        </button>
                    </div>
                    <div class="col-6">
                        <button type="button" class="btn btn-outline-danger w-100 py-2 px-1 rounded-3 fw-semibold shadow-xs d-flex align-items-center justify-content-center gap-1.5 bg-white" id="btnSwalReset" style="font-size: 0.82rem;">
                            <i class="fas fa-undo-alt"></i>
                            <span class="text-nowrap">รีเซ็ตเริ่มใหม่</span>
                        </button>
                    </div>
                </div>

                <button type="button" class="btn btn-light text-secondary border w-100 py-1.5 rounded-3 fw-medium small d-flex align-items-center justify-content-center gap-1" id="btnSwalStay" style="font-size: 0.8rem;">
                    <span>นับต่อในคลังนี้</span>
                </button>
            </div>
        `,
        showConfirmButton: false,
        showCancelButton: false,
        showCloseButton: true,
        customClass: {
            popup: 'rounded-4 shadow-lg p-3',
            htmlContainer: 'm-0 p-0'
        },
        didOpen: () => {
            const btnSave = document.getElementById('btnSwalSave');
            const btnReset = document.getElementById('btnSwalReset');
            const btnStay = document.getElementById('btnSwalStay');

            if (btnSave) {
                btnSave.addEventListener('click', () => {
                    userChoice = 'save';
                    Swal.close();
                });
            }
            if (btnReset) {
                btnReset.addEventListener('click', () => {
                    userChoice = 'reset';
                    Swal.close();
                });
            }
            if (btnStay) {
                btnStay.addEventListener('click', () => {
                    userChoice = 'stay';
                    Swal.close();
                });
            }
        }
    });

    if (userChoice === 'reset') {
        await executeResetSession();
        return;
    }

    if (userChoice !== 'save') {
        // User clicked 'stay', closed the modal, or clicked outside
        return;
    }

    // User confirmed to leave in-progress
    if (currentLocationId) {
        const btn = document.querySelector(`.location-btn[onclick*="selectLocationUI(${currentLocationId},"]`);
        if (btn && !btn.classList.contains('btn-loc-completed') && !btn.classList.contains('btn-success')) {
            btn.className = 'location-btn btn-loc-progress w-100 position-relative';
            btn.style.backgroundImage = '';
            if (!btn.querySelector('.fa-spinner')) {
                btn.insertAdjacentHTML('afterbegin', '<i class="fas fa-spinner fa-spin position-absolute top-0 end-0 m-1.5" style="font-size: 10px;"></i>');
            }
        }
    }

    // Reset selection in UI
    const locSelect = document.getElementById('locationSelect');
    if (locSelect) locSelect.value = '';
    const startBtn = document.getElementById('btnStartSession');
    if (startBtn) startBtn.disabled = true;

    // Clean up state
    currentSessionId = 0;
    currentLocationId = 0;
    currentSessionDetails = [];
    currentCountedCount = 0;
    currentLocationRecountItems = [];
    const banner2 = document.getElementById('recountAlertBanner');
    if (banner2) {
        banner2.classList.add('d-none');
        banner2.classList.remove('d-flex');
    }

    resetShelfMonitorUI();

    if (viewCounting) {
        viewCounting.classList.add('d-none');
        viewCounting.classList.remove('d-flex');
    }
    if (viewSelect) {
        viewSelect.classList.remove('d-none');
    }
}

async function resetCountingSession() {
    if (!currentSessionId) {
        await backToLocationSelect();
        return;
    }

    let confirmReset = false;

    await Swal.fire({
        html: `
            <div class="py-1">
                <div class="d-inline-flex align-items-center justify-content-center bg-danger-subtle text-danger rounded-circle mb-2" style="width: 44px; height: 44px;">
                    <i class="fas fa-undo-alt fs-5"></i>
                </div>
                <h6 class="fw-bold text-dark mb-1" style="font-size: 1.05rem;">รีเซ็ตการตรวจนับ?</h6>
                <div class="text-muted small mb-3">
                    ${currentCountedCount > 0 ? `ข้อมูลที่นับแล้ว <span class="badge bg-danger-subtle text-danger fw-bold px-2 py-0.5">${currentCountedCount} รายการ</span> จะถูกล้างทิ้งทั้งหมด` : 'คลังนี้จะกลับสู่สถานะรอนับใหม่'}
                </div>

                <div class="row g-2 mb-1">
                    <div class="col-6">
                        <button type="button" class="btn btn-danger w-100 py-2 px-1 rounded-3 fw-semibold shadow-xs d-flex align-items-center justify-content-center gap-1.5" id="btnSwalConfirmReset" style="font-size: 0.84rem;">
                            <i class="fas fa-trash-alt"></i>
                            <span class="text-nowrap">ยืนยันรีเซ็ต</span>
                        </button>
                    </div>
                    <div class="col-6">
                        <button type="button" class="btn btn-light text-secondary border w-100 py-2 px-1 rounded-3 fw-medium small d-flex align-items-center justify-content-center gap-1" id="btnSwalCancelReset" style="font-size: 0.84rem;">
                            <span>นับต่อ</span>
                        </button>
                    </div>
                </div>
            </div>
        `,
        showConfirmButton: false,
        showCancelButton: false,
        showCloseButton: true,
        customClass: {
            popup: 'rounded-4 shadow-lg p-3',
            htmlContainer: 'm-0 p-0'
        },
        didOpen: () => {
            const btnConfirm = document.getElementById('btnSwalConfirmReset');
            const btnCancel = document.getElementById('btnSwalCancelReset');
            if (btnConfirm) {
                btnConfirm.addEventListener('click', () => {
                    confirmReset = true;
                    Swal.close();
                });
            }
            if (btnCancel) {
                btnCancel.addEventListener('click', () => {
                    confirmReset = false;
                    Swal.close();
                });
            }
        }
    });

    if (!confirmReset) return;

    await executeResetSession();
}

async function executeResetSession() {
    const locId = currentLocationId;
    const sessId = currentSessionId;

    Swal.fire({
        title: 'กำลังรีเซ็ตการตรวจนับ...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const formData = createFormData('cc_reset_session');
        formData.append('session_id', sessId);
        formData.append('location_id', locId);

        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();

        if (res.success) {
            // Reset location button on Visual Map back to pending
            if (locId) {
                const btn = document.querySelector(`.location-btn[onclick*="selectLocationUI(${locId},"]`);
                if (btn) {
                    btn.className = 'location-btn btn-loc-pending w-100 position-relative';
                    btn.style.backgroundImage = '';
                    const spinner = btn.querySelector('.fa-spinner');
                    if (spinner) spinner.remove();
                }
            }

            // Reset UI state
            currentSessionId = 0;
            currentLocationId = 0;
            currentSessionDetails = [];
            currentCountedCount = 0;
            currentLocationRecountItems = [];

            const banner = document.getElementById('recountAlertBanner');
            if (banner) {
                banner.classList.add('d-none');
                banner.classList.remove('d-flex');
            }

            resetShelfMonitorUI();

            const viewCounting = document.getElementById('viewCounting');
            const viewSelect = document.getElementById('viewSelectLocation');
            if (viewCounting) {
                viewCounting.classList.add('d-none');
                viewCounting.classList.remove('d-flex');
            }
            if (viewSelect) {
                viewSelect.classList.remove('d-none');
            }

            const locSelect = document.getElementById('locationSelect');
            if (locSelect) locSelect.value = '';
            const startBtn = document.getElementById('btnStartSession');
            if (startBtn) startBtn.disabled = true;

            // Clear active session cache on reset
            CycleCountOffline.clearActiveSessionCache();
            updateOfflineUI();

            Swal.fire({
                icon: 'success',
                title: 'รีเซ็ตสำเร็จ',
                text: 'ยกเลิกการตรวจนับและรีเซ็ตคลังสินค้าเรียบร้อยแล้ว สามารถเริ่มนับใหม่ได้ทันที',
                timer: 2000,
                showConfirmButton: false
            });
        } else {
            Swal.fire('เกิดข้อผิดพลาด', res.message || 'ไม่สามารถรีเซ็ตได้', 'error');
        }
    } catch (e) {
        Swal.fire('เกิดข้อผิดพลาด', e.message, 'error');
    }
}

function cancelSession() {
    return resetCountingSession();
}

// Initialize Bootstrap Tooltips & Phase 3.3 Offline Listeners
document.addEventListener('DOMContentLoaded', async function () {
    const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
    [...tooltipTriggerList].forEach(el => {
        try {
            new bootstrap.Tooltip(el);
        } catch(e) {}
    });

    // Initialize Material Categories for Type/Sub-Type filtering
    try {
        if (typeof loadMaterialCategories === 'function') {
            ccCategoriesData = await loadMaterialCategories();
            const typeSel = document.getElementById('ccFilterType');
            if (typeSel && Array.isArray(ccCategoriesData.categories)) {
                typeSel.innerHTML = '<option value="ALL">ทุก Type (นับทั้งหมด)</option>';
                ccCategoriesData.categories.forEach((cat) => {
                    const opt = document.createElement('option');
                    opt.value = cat.type;
                    opt.textContent = `${cat.type} · ${cat.name}`;
                    typeSel.appendChild(opt);
                });
            }
        }
    } catch (e) {
        console.warn('Category load error:', e);
    }

    // Initialize Offline Engine
    try {
        await CycleCountOffline.init();
        await updateOfflineUI();
    } catch (e) {
        console.warn('Offline init error:', e);
    }
});

// Network status listeners
window.addEventListener('online', () => {
    console.log('[Network] Reconnected to online');
    updateOfflineUI();
    syncOfflineScans();
});

window.addEventListener('offline', () => {
    console.log('[Network] Connection lost (offline)');
    updateOfflineUI();
    Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'warning',
        title: 'เข้าสู่โหมดออฟไลน์ (Offline Mode)',
        text: 'ระบบจะบันทึกผลการสแกนในเครื่องชั่วคราว',
        showConfirmButton: false,
        timer: 3500
    });
});

// ==========================================
// ZONE HEALTH & IRA MODAL (PHASE 1.3)
// ==========================================
async function showZoneHealthModal(zoneName) {
    if (!zoneName) return;

    // Check if zoneHealthData is available, otherwise fetch from API
    let zoneData = null;
    if (window.zoneHealthData && window.zoneHealthData.zones_map && window.zoneHealthData.zones_map[zoneName]) {
        zoneData = window.zoneHealthData.zones_map[zoneName];
    } else {
        try {
            const req = await fetch(`${API_STORE}?action=get_zone_health_metrics`);
            const res = await req.json();
            if (res.success && res.zones) {
                window.zoneHealthData = res;
                zoneData = res.zones.find(z => z.zone_name === zoneName);
            }
        } catch (e) {
            console.error('Failed to fetch zone health metrics:', e);
        }
    }

    if (!zoneData) {
        Swal.fire({
            title: escapeHTML(zoneName),
            text: 'ไม่พบข้อมูลความแม่นยำของโซนนี้',
            icon: 'info',
            confirmButtonText: 'ตกลง'
        });
        return;
    }

    const counted = zoneData.counted_pallets || 0;
    const totalPallets = zoneData.total_pallets || 0;
    const accurate = zoneData.accurate_pallets || 0;
    const variance = zoneData.variance_pallets || 0;
    const itemIra = zoneData.ira_item_pct;
    const valIra = zoneData.ira_value_pct;
    const sysVal = zoneData.total_system_value || 0;
    const varVal = zoneData.total_variance_value || 0;
    const grade = zoneData.grade;

    const itemIraText = itemIra !== null ? `${Number(itemIra).toFixed(1)}%` : 'ยังไม่ตรวจ';
    const valIraText = valIra !== null ? `${Number(valIra).toFixed(1)}%` : 'ยังไม่ตรวจ';

    // Advice & Badge based on Grade
    let adviceHtml = '';
    let gradeBadgeHtml = '';

    if (grade === 'A') {
        gradeBadgeHtml = `<span class="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-3 py-1.5 fs-6"><i class="fas fa-check-circle me-1"></i> เกรด A · ยอดเยี่ยม (${itemIraText})</span>`;
        adviceHtml = `
            <div class="p-2.5 rounded-3 border border-success-subtle bg-success-subtle text-success-emphasis text-start" style="font-size: 0.8rem;">
                <div class="fw-bold mb-1"><i class="fas fa-shield-alt text-success me-1"></i> คำแนะนำในการบริหารสต็อก (Class A):</div>
                ความแม่นยำสต็อกอยู่ในเกณฑ์มาตรฐานสากล (&ge; 95%) ข้อมูลตรงตามกายภาพสูง ไม่พบความเสี่ยงด้านยอดสูญหาย แนะนำให้คงรอบการตรวจนับและสุ่มตรวจตามปกติ
            </div>
        `;
    } else if (grade === 'B') {
        gradeBadgeHtml = `<span class="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1.5 fs-6"><i class="fas fa-exclamation-triangle me-1"></i> เกรด B · ปานกลาง (${itemIraText})</span>`;
        adviceHtml = `
            <div class="p-2.5 rounded-3 border border-warning-subtle bg-warning-subtle text-warning-emphasis text-start" style="font-size: 0.8rem;">
                <div class="fw-bold mb-1"><i class="fas fa-exclamation-circle text-warning me-1"></i> คำแนะนำในการบริหารสต็อก (Class B):</div>
                ความแม่นยำสต็อกอยู่ในระดับมาตรฐานยอมรับได้ (85% - 94.9%) พบผลต่างบางรายการ แนะนำตรวจสอบบันทึกการเบิกจ่ายและเพิ่มความถี่ในการสุ่มตรวจรอบถัดไป
            </div>
        `;
    } else if (grade === 'C') {
        gradeBadgeHtml = `<span class="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-3 py-1.5 fs-6"><i class="fas fa-times-circle me-1"></i> เกรด C · ต้องปรับปรุง (${itemIraText})</span>`;
        adviceHtml = `
            <div class="p-2.5 rounded-3 border border-danger-subtle bg-danger-subtle text-danger-emphasis text-start" style="font-size: 0.8rem;">
                <div class="fw-bold mb-1"><i class="fas fa-exclamation-triangle text-danger me-1"></i> คำแนะนำในการบริหารสต็อก (Class C):</div>
                ความแม่นยำสต็อกต่ำกว่าเกณฑ์ควบคุมคุณภาพ (&lt; 85%) เสี่ยงต่อการเกิดสต็อกหลงคลังหรือยอดสูญหาย แนะนำระงับการเบิกจ่ายชั่วคราวและทำการนับซ้ำ (Recount) ทั้งโซน
            </div>
        `;
    } else {
        gradeBadgeHtml = `<span class="badge rounded-pill bg-light text-secondary border px-3 py-1.5 fs-6"><i class="far fa-clock me-1"></i> ยังไม่มีข้อมูลการตรวจนับ</span>`;
        adviceHtml = `
            <div class="p-2.5 rounded-3 border bg-light text-secondary text-start" style="font-size: 0.8rem;">
                <div class="fw-bold mb-1 text-dark"><i class="fas fa-info-circle text-primary me-1"></i> สถานะการตรวจนับ:</div>
                โซนนี้ยังไม่มีประวัติการตรวจนับรอบล่าสุด แนะนำเลือกคลังสินค้าในโซนนี้จากแผนผังเพื่อเริ่มตรวจนับสต็อก
            </div>
        `;
    }

    const fmtCurrency = (v) => Number(v || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const contentHtml = `
        <div class="text-center mb-3">
            <div class="mb-2">${gradeBadgeHtml}</div>
            <div class="text-muted small">คะแนนความถูกต้องของข้อมูลสต็อก (Inventory Record Accuracy)</div>
        </div>

        <div class="row g-2 mb-2.5 text-center">
            <div class="col-6">
                <div class="p-2.5 rounded-3 border bg-light shadow-xs" title="สูตร: (ยอดตรง ÷ ตรวจแล้ว) × 100%">
                    <div class="text-muted small mb-1" style="font-size: 0.72rem;">
                        ความแม่นยำรายชิ้น (Item IRA) <i class="fas fa-info-circle text-muted ms-0.5" style="font-size: 0.65rem;"></i>
                    </div>
                    <div class="fw-bold fs-4 ${grade === 'A' ? 'text-success' : (grade === 'B' ? 'text-warning-emphasis' : (grade === 'C' ? 'text-danger' : 'text-secondary'))}">${itemIraText}</div>
                    <div class="text-muted" style="font-size: 0.68rem;">ยอดตรง ${accurate} / ตรวจแล้ว ${counted} พาเลท</div>
                </div>
            </div>
            <div class="col-6">
                <div class="p-2.5 rounded-3 border bg-light shadow-xs" title="สูตร: [1 - (ผลต่าง ÷ มูลค่าระบบ)] × 100%">
                    <div class="text-muted small mb-1" style="font-size: 0.72rem;">
                        ความแม่นยำมูลค่า (Value IRA) <i class="fas fa-info-circle text-muted ms-0.5" style="font-size: 0.65rem;"></i>
                    </div>
                    <div class="fw-bold fs-4 ${grade === 'A' ? 'text-success' : (grade === 'B' ? 'text-warning-emphasis' : (grade === 'C' ? 'text-danger' : 'text-secondary'))}">${valIraText}</div>
                    <div class="text-muted text-truncate" style="font-size: 0.68rem;" title="ผลต่าง ±${fmtCurrency(varVal)} บาท">ดิฟ ±${fmtCurrency(varVal)} บาท</div>
                </div>
            </div>
        </div>

        <div class="text-center mb-3">
            <span class="badge rounded-pill bg-white text-muted border px-2.5 py-1 shadow-xs" style="font-size: 0.68rem;">
                <i class="fas fa-calculator text-primary me-1"></i>
                <span>สูตร: ชิ้นงาน = <b>(ตรง ÷ นับ) × 100%</b> | มูลค่า = <b>[1 - (ดิฟ ÷ ระบบ)] × 100%</b></span>
            </span>
        </div>

        <div class="card border rounded-3 overflow-hidden mb-3 text-start shadow-xs">
            <div class="card-header bg-light py-2 px-3 fw-bold text-dark" style="font-size: 0.8rem;">
                <i class="fas fa-clipboard-list text-primary me-1.5"></i> ข้อมูลการตรวจนับประจำโซน
            </div>
            <div class="card-body p-0">
                <table class="table table-sm table-borderless mb-0" style="font-size: 0.8rem;">
                    <tbody>
                        <tr class="border-bottom">
                            <td class="text-muted ps-3 py-1.5">จำนวนคลังในโซน:</td>
                            <td class="text-end pe-3 py-1.5 fw-semibold">${zoneData.locations_audited} / ${zoneData.total_locations} คลัง</td>
                        </tr>
                        <tr class="border-bottom">
                            <td class="text-muted ps-3 py-1.5">พาเลทที่นับแล้ว:</td>
                            <td class="text-end pe-3 py-1.5 fw-semibold">${counted} / ${totalPallets} พาเลท</td>
                        </tr>
                        <tr class="border-bottom">
                            <td class="text-muted ps-3 py-1.5">พาเลทที่ยอดตรง 100%:</td>
                            <td class="text-end pe-3 py-1.5 fw-semibold text-success">${accurate} พาเลท</td>
                        </tr>
                        <tr class="border-bottom">
                            <td class="text-muted ps-3 py-1.5">พาเลทที่มียอดดิฟ/หลงคลัง:</td>
                            <td class="text-end pe-3 py-1.5 fw-semibold text-danger">${variance} พาเลท</td>
                        </tr>
                        <tr class="border-bottom">
                            <td class="text-muted ps-3 py-1.5">มูลค่าสต็อกในระบบ:</td>
                            <td class="text-end pe-3 py-1.5 fw-semibold">${fmtCurrency(sysVal)} บาท</td>
                        </tr>
                        <tr>
                            <td class="text-muted ps-3 py-1.5">มูลค่าผลต่างสุทธิ:</td>
                            <td class="text-end pe-3 py-1.5 fw-semibold ${varVal > 0 ? 'text-danger' : 'text-success'}">±${fmtCurrency(varVal)} บาท</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        ${adviceHtml}
    `;

    Swal.fire({
        title: `<div class="d-flex align-items-center justify-content-center gap-2"><i class="fas fa-layer-group text-primary"></i> <span>${escapeHTML(zoneName)}</span></div>`,
        html: contentHtml,
        width: 500,
        showCloseButton: true,
        showConfirmButton: true,
        confirmButtonText: 'ปิดหน้าต่าง',
        confirmButtonColor: '#3b82f6',
        customClass: {
            popup: 'rounded-4 shadow-lg'
        }
    });
}

// ==========================================
// TWO-TIER BLIND RECOUNT PROTOCOL (Phase 3.2)
// ==========================================
let tier2RecountModalInstance = null;

function openRecountModal() {
    if (!tier2RecountModalInstance) {
        const modalEl = document.getElementById('tier2RecountModal');
        if (modalEl) tier2RecountModalInstance = new bootstrap.Modal(modalEl);
    }
    renderTier2RecountList();
    if (tier2RecountModalInstance) tier2RecountModalInstance.show();
}

function renderTier2RecountList() {
    const listEl = document.getElementById('tier2RecountList');
    if (!listEl) return;

    const items = (typeof currentLocationRecountItems !== 'undefined' && Array.isArray(currentLocationRecountItems) && currentLocationRecountItems.length > 0)
        ? currentLocationRecountItems
        : (window.recountPendingItems || []);

    if (!items || items.length === 0) {
        listEl.innerHTML = `
            <div class="card border-0 shadow-sm p-4 text-center text-muted">
                <i class="fas fa-check-circle text-success fs-1 mb-2"></i>
                <div class="fw-bold">ไม่มีรายการรอนับซ้ำในคลังนี้</div>
                <div class="small text-muted">ทุกรายการผ่านการตรวจสอบครบถ้วนแล้ว</div>
            </div>
        `;
        const banner = document.getElementById('recountAlertBanner');
        if (banner) {
            banner.classList.add('d-none');
            banner.classList.remove('d-flex');
        }
        return;
    }

    let html = '';
    items.forEach((item, idx) => {
        const countId = item.count_id || item.id;
        const tagSerial = item.serial_no ? escapeHTML(item.serial_no) : (item.item_code ? escapeHTML(item.item_code) : '-');
        html += `
            <div class="card border-0 shadow-sm rounded-3 p-3 bg-white" id="recountCard_${countId}">
                <div class="d-flex align-items-center justify-content-between mb-2">
                    <span class="badge bg-danger-subtle text-danger border border-danger-subtle rounded-pill px-2.5 py-1 fw-bold small">
                        <i class="fas fa-redo-alt me-1"></i>รายการที่ ${idx + 1}
                    </span>
                    <span class="font-monospace fw-bold text-dark fs-6 bg-light border rounded px-2 py-0.5">
                        <i class="fas fa-barcode me-1 text-primary"></i>${tagSerial}
                    </span>
                </div>
                <div class="mb-2">
                    <div class="fw-bold text-dark fs-6">${escapeHTML(item.item_name || item.item_no || item.sap_no)}</div>
                    <div class="text-muted small">${escapeHTML(item.part_description || item.location || '-')}</div>
                </div>
                <div class="bg-light p-2.5 rounded-3 mb-2.5 border">
                    <div class="row g-2 align-items-center">
                        <div class="col-12 col-sm-6">
                            <label class="form-label small fw-bold text-dark mb-1">ยอดที่นับได้จริงรอบ 2 <span class="text-danger">*</span></label>
                            <div class="input-group">
                                <input type="number" step="any" min="0" class="form-control fw-bold fs-5 text-success" id="recountInput_${countId}" placeholder="0.00" required>
                                <span class="input-group-text bg-white small text-muted">${escapeHTML(item.unit || 'ชิ้น')}</span>
                            </div>
                        </div>
                        <div class="col-12 col-sm-6">
                            <label class="form-label small fw-bold text-dark mb-1">หมายเหตุหน้างาน (ถ้ามี)</label>
                            <input type="text" class="form-control form-control-sm" id="recountRemark_${countId}" placeholder="เช่น ตรวจสอบพบสินค้าซุกอยู่ใต้พาเลท...">
                        </div>
                    </div>
                </div>
                <button type="button" class="btn btn-danger btn-sm fw-bold w-100 py-2 shadow-xs d-flex align-items-center justify-content-center gap-2" onclick="submitTier2Recount(${countId})">
                    <i class="fas fa-save"></i>
                    <span>บันทึกผลการนับซ้ำรอบ 2</span>
                </button>
            </div>
        `;
    });
    listEl.innerHTML = html;
}

async function submitTier2Recount(countId) {
    const inputEl = document.getElementById(`recountInput_${countId}`);
    const remarkEl = document.getElementById(`recountRemark_${countId}`);
    if (!inputEl) return;

    const val = inputEl.value.trim();
    if (val === '' || isNaN(val) || parseFloat(val) < 0) {
        Swal.fire('กรุณาระบุยอดที่นับได้', 'ระบุจำนวนที่นับได้จริงเป็นตัวเลขมากกว่าหรือเท่ากับ 0', 'warning');
        return;
    }

    const recountQty = parseFloat(val);
    const remark = remarkEl ? remarkEl.value.trim() : '';

    const confirm = await Swal.fire({
        title: 'ยืนยันยอดนับซ้ำรอบ 2?',
        html: `จำนวนที่นับได้จริง: <b>${recountQty.toLocaleString()}</b> ชิ้น<br>ระบบจะส่งยอดนี้ไปยังผู้จัดการเพื่อตัดสินผล`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'ยืนยันบันทึก',
        cancelButtonText: 'ยกเลิก'
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({ title: 'กำลังบันทึกยอดนับซ้ำ...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const formData = createFormData('cc_submit_recount');
    formData.append('count_id', countId);
    formData.append('recount_qty', recountQty);
    formData.append('remark', remark);

    try {
        const req = await fetch(API_STORE, { method: 'POST', body: formData });
        const res = await req.json();

        if (res.success) {
            await Swal.fire('สำเร็จ', res.message || 'บันทึกยอดนับซ้ำรอบ 2 เรียบร้อยแล้ว', 'success');
            // Remove from local list
            currentLocationRecountItems = currentLocationRecountItems.filter(i => i.count_id !== countId);
            const badge = document.getElementById('recountItemsCount');
            if (badge) badge.innerText = currentLocationRecountItems.length;
            renderTier2RecountList();
        } else {
            Swal.fire('เกิดข้อผิดพลาด', res.message || 'ไม่สามารถบันทึกได้', 'error');
        }
    } catch (e) {
        Swal.fire('เกิดข้อผิดพลาด', e.message, 'error');
    }
}

function onCycleCountTypeChange() {
    const typeSel = document.getElementById('ccFilterType');
    const subSel = document.getElementById('ccFilterSubType');
    if (!typeSel || !subSel) return;

    const chosenType = typeSel.value || 'ALL';
    subSel.innerHTML = '<option value="ALL">ทุก Sub-Type</option>';

    if (chosenType === 'ALL') {
        subSel.disabled = true;
        return;
    }

    const subs = (ccCategoriesData.sub_types && ccCategoriesData.sub_types[chosenType]) || [];
    subs.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.val;
        opt.textContent = s.text || s.name || s.val;
        subSel.appendChild(opt);
    });
    const unspecOpt = document.createElement('option');
    unspecOpt.value = 'UNSPECIFIED';
    unspecOpt.textContent = 'ยังไม่ระบุหมวดย่อย (Blank)';
    subSel.appendChild(unspecOpt);
    subSel.disabled = false;
}

function updateActiveScopeBadge(matType, subType) {
    const badge = document.getElementById('activeScopeBadge');
    if (!badge) return;
    if (!matType || matType === 'ALL') {
        badge.classList.add('d-none');
        badge.textContent = '';
        return;
    }
    const label = subType && subType !== 'ALL' ? `เฉพาะ ${matType} · ${subType}` : `เฉพาะ ${matType}`;
    badge.innerHTML = `<i class="fas fa-filter me-1"></i>${escapeHTML(label)}`;
    badge.classList.remove('d-none');
}

async function openPalletReportExportModal() {
    const locInput = document.getElementById('locationSelect');
    const selectedLocId = locInput && locInput.value ? locInput.value : '';
    const selectedLocName = locInput && locInput.dataset.name ? locInput.dataset.name : '';
    const curType = document.getElementById('ccFilterType')?.value || 'ALL';
    const curSubType = (curType !== 'ALL' ? document.getElementById('ccFilterSubType')?.value : 'ALL') || 'ALL';

    let scopeHtml = `<div class="text-start mt-2" style="font-size: 0.9rem;">`;
    if (selectedLocId) {
        scopeHtml += `
            <div class="form-check mb-2">
                <input class="form-check-input" type="radio" name="ccExportLocScope" id="ccExpSelected" value="SELECTED" checked>
                <label class="form-check-label fw-bold text-primary" for="ccExpSelected">
                    1. เฉพาะ Location ที่เลือก (${escapeHTML(selectedLocName)})
                </label>
            </div>
        `;
    }
    scopeHtml += `
            <div class="form-check mb-2">
                <input class="form-check-input" type="radio" name="ccExportLocScope" id="ccExpAllStore" value="ALL_STORE" ${!selectedLocId ? 'checked' : ''}>
                <label class="form-check-label fw-bold text-success" for="ccExpAllStore">
                    ${selectedLocId ? '2.' : '1.'} ทุก Location ในคลัง STORE (สรุปแยกตาม Location รายพาเลท)
                </label>
            </div>
            <div class="alert alert-light border py-2 px-3 mt-3 mb-0 small text-muted">
                <div><b>ตัวกรองหมวดสินค้าปัจจุบัน:</b> ${escapeHTML(curType === 'ALL' ? 'ทุก Type' : curType + (curSubType !== 'ALL' ? ' / ' + curSubType : ''))}</div>
                <div class="mt-1">รายงานจะแจกแจงรายพาเลท/เลขแท็ก พร้อมบรรทัด <b>"ยอดบัญชีที่ยังไม่ได้ผูกแท็ก"</b> เพื่อให้ยอดรวมตรงกับ Dashboard 100%</div>
            </div>
        </div>
    `;

    const { value: chosenScope } = await Swal.fire({
        title: 'Export รายงานสต๊อกราย Location (รายพาเลท)',
        html: scopeHtml,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: '<i class="fas fa-file-excel me-1"></i> Export Excel',
        cancelButtonText: 'ยกเลิก',
        confirmButtonColor: '#198754',
        preConfirm: () => {
            const el = document.querySelector('input[name="ccExportLocScope"]:checked');
            return el ? el.value : null;
        }
    });

    if (!chosenScope) return;

    try {
        await exportLocationPalletReport({
            location_type: 'STORE',
            location_id: chosenScope === 'SELECTED' && selectedLocId ? selectedLocId : 'ALL',
            location_label: chosenScope === 'SELECTED' && selectedLocName ? selectedLocName : 'STORE_ALL',
            material_type: curType,
            sub_type: curSubType,
            hide_zero: true
        });
    } catch (err) {
        console.error('Export CycleCount Pallet Report Error:', err);
        Swal.fire('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถส่งออก Excel ได้', 'error');
    }
}


