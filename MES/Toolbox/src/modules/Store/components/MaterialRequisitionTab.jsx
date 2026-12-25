import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ShoppingCart, Search, RefreshCw, Plus, Minus, Trash2,
  CheckCircle2, AlertTriangle, Package, History,
  X, Send, Tag, MapPin, Calendar, Ban
} from 'lucide-react';
import { storeApi } from '../../../shared/services/storeApi';
import { storeOfflineEngine } from '../utils/storeOfflineEngine';
import { getStoreItemImageCandidates } from '../../../shared/utils/mediaUrl';
import { useModalDismiss } from '../utils/useModalDismiss';
import { useAnimatedPresence } from '../../../shared/hooks/useAnimatedPresence';

const DEFAULT_CATEGORIES = [
  { type: 'RM', name: 'วัตถุดิบ (RM)' },
  { type: 'PKG', name: 'บรรจุภัณฑ์ (PKG)' },
  { type: 'CON', name: 'วัสดุสิ้นเปลือง (CON)' },
  { type: 'SP', name: 'อะไหล่ซ่อม (SP)' },
  { type: 'TOOL', name: 'เครื่องมือ (TOOL)' }
];

const PRD_SHORT_FORMAT = (val) => (Number(val) || 0).toLocaleString();

/** Renders Store catalog item image with multi-candidate fallback across API and legacy uploads. */
function StoreItemThumbnail({ imagePath, alt }) {
  const candidates = useMemo(() => getStoreItemImageCandidates(imagePath), [imagePath]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [imagePath]);

  const currentSrc = idx < candidates.length ? candidates[idx] : '';

  if (!currentSrc) {
    return <Package className="w-8 h-8 text-slate-400 opacity-40" />;
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading="lazy"
      className="w-full h-full object-cover"
      onError={() => setIdx((prev) => prev + 1)}
    />
  );
}

/** Computes tag-first available stock display values for a catalog item. */
function getItemStockMeta(item) {
  const onhand = parseFloat(item?.onhand_qty ?? item?.onhand ?? item?.quantity ?? 0) || 0;
  const tagQty = parseFloat(item?.tag_qty ?? 0) || 0;
  const tagCount = parseInt(item?.tag_count ?? 0, 10) || 0;
  const displayQty = tagCount > 0 ? tagQty : onhand;
  return { onhand, tagQty, tagCount, displayQty, inStock: displayQty > 0 };
}

export default function MaterialRequisitionTab() {
  const todayStr = new Date().toISOString().split('T')[0];
  const monthStartStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];

  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSubCategory, setSelectedSubCategory] = useState('ALL');
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [subTypesByCat, setSubTypesByCat] = useState({});
  const [sortOption, setSortOption] = useState('DEFAULT');
  const [page, setPage] = useState(1);

  // Cart state: { [itemCode]: { item, qty, requested_tags?: string[] } }
  const [cart, setCart] = useState({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Requisition Form Fields
  const [reqType, setReqType] = useState('STOCK'); // STOCK or K2
  const [destLocationId, setDestLocationId] = useState('');
  const [internalJobNo, setInternalJobNo] = useState('');
  const [remark, setRemark] = useState('');

  // Master Data (Locations, Jobs)
  const [locations, setLocations] = useState([]);
  const [activeJobs, setActiveJobs] = useState([]);
  const [userLine, setUserLine] = useState('');

  // Tag Selection Modal State
  const [tagModalItem, setTagModalItem] = useState(null);
  const [tagModalLoading, setTagModalLoading] = useState(false);
  const [tagModalData, setTagModalData] = useState({ tags: [], onhandTotal: 0, tagTotal: 0, onhandLocations: [] });
  const [selectedSerials, setSelectedSerials] = useState([]);

  // History Modal State
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyOrders, setHistoryOrders] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [histStartDate, setHistStartDate] = useState(monthStartStr);
  const [histEndDate, setHistEndDate] = useState(todayStr);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  // Success message modal
  const [successReqNumber, setSuccessReqNumber] = useState(null);

  // Infinite scroll sentinel
  const sentinelRef = useRef(null);
  const scrollContainerRef = useRef(null);

  // Shared modal dismiss hooks (Backdrop + Escape)
  const onCartBackdropClick = useModalDismiss(isCartOpen, () => setIsCartOpen(false));
  const onHistoryBackdropClick = useModalDismiss(isHistoryOpen, () => {
    setIsHistoryOpen(false);
    setSelectedOrderDetails(null);
  });
  const onSuccessBackdropClick = useModalDismiss(!!successReqNumber, () => setSuccessReqNumber(null));
  const onTagModalBackdropClick = useModalDismiss(!!tagModalItem, () => setTagModalItem(null));

  // Keep modal/drawer DOM mounted briefly so smooth exit transitions play
  const lastTagModalItemRef = useRef(null);
  if (tagModalItem) lastTagModalItemRef.current = tagModalItem;
  const tagModalPresence = useAnimatedPresence(Boolean(tagModalItem), 190);
  const displayTagModalItem = tagModalItem || lastTagModalItemRef.current;

  const cartPresence = useAnimatedPresence(isCartOpen, 210);
  const historyPresence = useAnimatedPresence(isHistoryOpen, 190);

  const lastSuccessReqRef = useRef(null);
  if (successReqNumber) lastSuccessReqRef.current = successReqNumber;
  const successPresence = useAnimatedPresence(Boolean(successReqNumber), 190);
  const displaySuccessReq = successReqNumber || lastSuccessReqRef.current;

  // Debounce search input (400ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Load Categories & Sub-Categories
  useEffect(() => {
    storeApi.getMaterialCategories()
      .then((res) => {
        if (res?.success) {
          const cats = res.categories || res.data?.categories || [];
          const subs = res.sub_types || res.data?.sub_types || {};
          if (cats.length > 0) setCategories(cats);
          setSubTypesByCat(subs);
        }
      })
      .catch(() => {});
  }, []);

  // Load Catalog items
  const fetchCatalog = useCallback(async (targetPage = 1, append = false) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await storeApi.getCatalog({
        category: selectedCategory,
        subCategory: selectedSubCategory,
        search: debouncedSearch,
        sort: sortOption,
        page: targetPage
      });
      if (res && res.success) {
        const rows = Array.isArray(res.data) ? res.data : [];
        setHasMore(rows.length >= 40);
        if (append) {
          setCatalog((prev) => {
            const seen = new Set(prev.map((it) => it.item_code || it.sap_no || it.part_no));
            const uniqueNew = rows.filter((it) => !seen.has(it.item_code || it.sap_no || it.part_no));
            return [...prev, ...uniqueNew];
          });
        } else {
          setCatalog(rows);
        }
      }
    } catch (err) {
      console.error('Failed to load catalog:', err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [selectedCategory, selectedSubCategory, debouncedSearch, sortOption]);

  // Trigger catalog fetch on filter/page changes
  useEffect(() => {
    fetchCatalog(page, page > 1);
  }, [page, fetchCatalog]);

  // Infinite Scroll Observer
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPage((prev) => prev + 1);
        }
      },
      { root: scrollContainerRef.current, rootMargin: '180px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore]);

  // Load Active Jobs when Destination Location changes
  const handleLocationChange = useCallback(async (locId, overrideLocs = null) => {
    setDestLocationId(locId);
    setInternalJobNo('');
    if (!locId) {
      setActiveJobs([]);
      return;
    }
    const pool = overrideLocs || locations;
    const loc = pool.find((l) => String(l.location_id) === String(locId));
    const lineParam = loc ? (loc.production_line || loc.location_name) : '';
    try {
      const res = await storeApi.getActiveJobs(lineParam, locId);
      if (res && res.success) {
        setActiveJobs(res.data || []);
      }
    } catch (err) {
      console.error('Failed to load jobs:', err);
    }
  }, [locations]);

  // Load Master Data (WIP Locations & auto-select userLine)
  const fetchMasterData = useCallback(async () => {
    try {
      const res = await storeApi.getMasterData();
      if (res && res.success) {
        const allLocs = res.data?.locations || [];
        const wipLocs = allLocs.filter((l) => l.location_type === 'WIP' || l.production_line);
        const list = wipLocs.length > 0 ? wipLocs : allLocs;
        setLocations(list);
        if (res.user_line) {
          setUserLine(res.user_line);
          const matched = list.find(
            (l) =>
              String(l.production_line || '').toLowerCase() === String(res.user_line).toLowerCase() ||
              String(l.location_name || '').toLowerCase() === String(res.user_line).toLowerCase()
          );
          if (matched) {
            handleLocationChange(String(matched.location_id), list);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load master data:', err);
    }
  }, []);

  useEffect(() => {
    fetchMasterData();
  }, [fetchMasterData]);

  useEffect(() => {
    const handleSynced = (event) => {
      if (event.detail?.modules?.includes('store_request')) {
        setPage(1);
        fetchCatalog(1, false);
      }
    };
    window.addEventListener('mes-store-offline-synced', handleSynced);
    return () => window.removeEventListener('mes-store-offline-synced', handleSynced);
  }, [fetchCatalog]);

  // Load Order History
  const fetchHistory = useCallback(async (overrideStart, overrideEnd) => {
    setLoadingHistory(true);
    try {
      const res = await storeApi.getMyOrders({
        startDate: overrideStart ?? histStartDate,
        endDate: overrideEnd ?? histEndDate
      });
      if (res && res.success) {
        setHistoryOrders(res.data || []);
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [histStartDate, histEndDate]);

  const openOrderDetails = async (orderId) => {
    try {
      const res = await storeApi.getMyOrderDetails(orderId);
      if (res && res.success) {
        setSelectedOrderDetails(res);
      }
    } catch (err) {
      console.error('Failed to load order details:', err);
    }
  };

  const handleCancelOrder = async (order) => {
    if (!window.confirm(`ยืนยันยกเลิกใบเบิก ${order.req_number}?`)) return;
    setCancellingId(order.id);
    try {
      const res = await storeApi.cancelMyOrder(order.id);
      if (res?.success) {
        await fetchHistory();
        if (selectedOrderDetails?.header?.id === order.id) {
          setSelectedOrderDetails(null);
        }
      } else {
        alert(res?.message || 'ไม่สามารถยกเลิกใบเบิกได้');
      }
    } catch (err) {
      alert(err?.message || 'เกิดข้อผิดพลาดในการยกเลิกใบเบิก');
    } finally {
      setCancellingId(null);
    }
  };

  // Tag Selection Modal Logic
  const openTagModal = async (item) => {
    const code = item.item_code || item.sap_no || item.part_no;
    setTagModalItem(item);
    setTagModalLoading(true);
    const existingTags = cart[code]?.requested_tags || [];
    setSelectedSerials(existingTags);
    try {
      const res = await storeApi.getAvailableTagsForItem({
        itemCode: code,
        locationId: 'STORE'
      });
      if (res?.success) {
        const tags = Array.isArray(res.data) ? res.data : [];
        const onhandTotal = Number(res.onhand_total ?? 0);
        const tagTotal = tags.reduce((s, t) => s + (Number(t.current_qty) || 0), 0);
        const onhandLocations = Array.isArray(res.onhand_locations) ? res.onhand_locations : [];
        setTagModalData({ tags, onhandTotal, tagTotal, onhandLocations });
      } else {
        setTagModalData({ tags: [], onhandTotal: 0, tagTotal: 0, onhandLocations: [] });
      }
    } catch (err) {
      console.error('Failed to load available tags:', err);
      setTagModalData({ tags: [], onhandTotal: 0, tagTotal: 0, onhandLocations: [] });
    } finally {
      setTagModalLoading(false);
    }
  };

  const toggleTagSelection = (serialNo) => {
    setSelectedSerials((prev) =>
      prev.includes(serialNo) ? prev.filter((s) => s !== serialNo) : [...prev, serialNo]
    );
  };

  const selectedTagSum = useMemo(() => {
    return tagModalData.tags
      .filter((t) => selectedSerials.includes(t.serial_no))
      .reduce((sum, t) => sum + (Number(t.current_qty) || 0), 0);
  }, [tagModalData.tags, selectedSerials]);

  const applySelectedTagsToCart = () => {
    if (!tagModalItem) return;
    const code = tagModalItem.item_code || tagModalItem.sap_no || tagModalItem.part_no;
    if (selectedSerials.length === 0) {
      setCart((prev) => {
        if (!prev[code]) return prev;
        const next = { ...prev };
        delete next[code];
        return next;
      });
    } else {
      setCart((prev) => ({
        ...prev,
        [code]: {
          item: tagModalItem,
          qty: selectedTagSum > 0 ? selectedTagSum : 1,
          requested_tags: [...selectedSerials]
        }
      }));
    }
    setTagModalItem(null);
  };

  // Cart operations (manual edits clear requested_tags to avoid qty/tag mismatch)
  const addToCart = (item, qtyToAdd = 1) => {
    const code = item.item_code || item.sap_no || item.part_no;
    setCart((prev) => {
      const existing = prev[code];
      const newQty = existing ? existing.qty + qtyToAdd : qtyToAdd;
      return {
        ...prev,
        [code]: {
          item,
          qty: Math.max(1, newQty),
          requested_tags: undefined
        }
      };
    });
  };

  const updateCartQty = (code, newQty) => {
    const parsed = parseFloat(newQty);
    if (Number.isNaN(parsed) || parsed <= 0) {
      removeFromCart(code);
      return;
    }
    setCart((prev) => {
      if (!prev[code]) return prev;
      return {
        ...prev,
        [code]: {
          ...prev[code],
          qty: parsed,
          requested_tags: undefined
        }
      };
    });
  };

  const removeFromCart = (code) => {
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[code];
      return copy;
    });
  };

  const cartList = useMemo(() => Object.values(cart), [cart]);
  const cartTotalCount = useMemo(() => cartList.reduce((sum, c) => sum + (Number(c.qty) || 0), 0), [cartList]);

  // Submit Requisition with STOCK validations
  const handleSubmitRequisition = async () => {
    if (cartList.length === 0) return;

    if (reqType === 'STOCK') {
      if (!destLocationId) {
        alert('กรุณาเลือกคลังปลายทาง (WIP) / ไลน์ผลิตก่อนส่งใบเบิก');
        return;
      }
      const overItems = cartList.filter((c) => {
        const { displayQty } = getItemStockMeta(c.item);
        return displayQty <= 0 || Number(c.qty) > displayQty;
      });
      if (overItems.length > 0) {
        const names = overItems
          .map((c) => {
            const code = c.item.item_code || c.item.sap_no || c.item.part_no;
            const { displayQty } = getItemStockMeta(c.item);
            return `• ${code} (ขอเบิก ${PRD_SHORT_FORMAT(c.qty)} / คงเหลือ ${PRD_SHORT_FORMAT(displayQty)})`;
          })
          .join('\n');
        alert(`ไม่สามารถเบิกจากคลังเกินจำนวนคงเหลือได้:\n${names}\n\nกรุณาปรับลดจำนวนหรือเปลี่ยนประเภทเป็น "ขอสั่งซื้อ (K2 PR)"`);
        return;
      }
    }

    const payloadCart = cartList.map((c) => ({
      item_code: c.item.item_code || c.item.sap_no || c.item.part_no,
      qty: c.qty,
      item_name: c.item.part_description || c.item.description || '',
      requested_tags: Array.isArray(c.requested_tags) && c.requested_tags.length > 0 ? c.requested_tags : []
    }));

    const reqPayload = {
      cart: JSON.stringify(payloadCart),
      remark,
      requestType: reqType,
      internalJobNo: reqType === 'STOCK' ? internalJobNo : '',
      destinationLocationId: reqType === 'STOCK' && destLocationId ? parseInt(destLocationId, 10) : null
    };

    const queueReqOffline = async () => {
      await storeOfflineEngine.enqueue({
        module: 'store_request',
        action: 'submit_requisition',
        payload: reqPayload,
        summary: `เบิกพัสดุ (${reqType}) จำนวน ${cartList.length} รายการ`
      });
      setCart({});
      setRemark('');
      setInternalJobNo('');
      setIsCartOpen(false);
      setSuccessReqNumber('OFFLINE-QUEUED (รอซิงค์)');
    };

    if (!storeOfflineEngine.isOnline()) {
      await queueReqOffline();
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await storeApi.submitRequisition(reqPayload);
      if (res && res.success) {
        setCart({});
        setRemark('');
        setInternalJobNo('');
        setIsCartOpen(false);
        setSuccessReqNumber(res.req_number || 'REQ-' + Date.now());
      } else {
        alert(res?.message || 'เกิดข้อผิดพลาดในการส่งคำขอ');
      }
    } catch (err) {
      if (err?.isNetworkError || !storeOfflineEngine.isOnline()) {
        await queueReqOffline();
      } else {
        alert('ส่งคำขอล้มเหลว: ' + err.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeSubTypes = selectedCategory !== 'ALL' ? (subTypesByCat[selectedCategory] || []) : [];

  return (
    <div className="flex flex-col h-full space-y-2.5 relative">
      {/* Search & Category Filter Toolbar */}
      <div className="p-2 sm:p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDebouncedSearch(search.trim());
              setPage(1);
              fetchCatalog(1, false);
            }}
            className="relative flex-1 min-w-0"
          >
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัส SAP, ชื่อวัสดุ, Part No..."
              className="w-full text-xs pl-8 pr-2.5 py-1.5 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </form>

          <select
            value={sortOption}
            onChange={(e) => { setSortOption(e.target.value); setPage(1); }}
            className="text-xs h-9 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200 flex-shrink-0"
          >
            <option value="DEFAULT">พร้อมเบิก</option>
            <option value="SAP_ASC">A-Z</option>
            <option value="SAP_DESC">Z-A</option>
            <option value="STOCK_DESC">สต็อกมากสุด</option>
          </select>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 justify-between md:justify-end">
          <button
            type="button"
            onClick={() => { setIsHistoryOpen(true); fetchHistory(); }}
            className="flex items-center gap-1.5 px-3 py-1.5 h-9 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-blue-500" />
            <span>ประวัติการเบิก</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 h-9 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors relative cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>ตะกร้าเบิก</span>
            {cartList.length > 0 && (
              <span className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center -mr-1">
                {cartList.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth whitespace-nowrap flex-nowrap py-0.5 flex-shrink-0">
        <button
          type="button"
          onClick={() => { setSelectedCategory('ALL'); setSelectedSubCategory('ALL'); setPage(1); }}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex-shrink-0 cursor-pointer ${
            selectedCategory === 'ALL'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          ทั้งหมด (All)
        </button>
        {categories.map((cat) => (
          <button
            key={cat.type}
            type="button"
            onClick={() => { setSelectedCategory(cat.type); setSelectedSubCategory('ALL'); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex-shrink-0 cursor-pointer ${
              selectedCategory === cat.type
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {cat.name || cat.type}
          </button>
        ))}
      </div>

      {/* Sub-Category Chips */}
      {activeSubTypes.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth whitespace-nowrap flex-nowrap pb-0.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => { setSelectedSubCategory('ALL'); setPage(1); }}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex-shrink-0 cursor-pointer ${
              selectedSubCategory === 'ALL'
                ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            ทุกหมวดย่อย
          </button>
          {activeSubTypes.map((sub) => (
            <button
              key={sub.id || sub.val}
              type="button"
              onClick={() => { setSelectedSubCategory(sub.val || sub.id); setPage(1); }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex-shrink-0 cursor-pointer ${
                selectedSubCategory === (sub.val || sub.id)
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {sub.text || sub.name || sub.val}
            </button>
          ))}
        </div>
      )}

      {/* Catalog Grid View */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950/40 rounded-xl p-1.5 sm:p-2 min-h-0 border border-slate-200/60 dark:border-slate-800/60 pb-20"
      >
        {loading && page === 1 ? (
          <div className="py-20 text-center text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-blue-500" />
            <p className="text-sm font-semibold">กำลังโหลดรายการพัสดุและวัตถุดิบ...</p>
          </div>
        ) : catalog.length === 0 ? (
          <div className="py-20 text-center text-slate-400">
            <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-semibold">ไม่พบรายการพัสดุในหมวดหมู่นี้</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
              {catalog.map((item, idx) => {
                const code = item.item_code || item.sap_no || item.part_no || `ITEM-${idx}`;
                const desc = item.part_description || item.description || '-';
                const { onhand, tagQty, tagCount, displayQty, inStock } = getItemStockMeta(item);
                const cartItem = cart[code];
                const qtyInCart = cartItem ? cartItem.qty : 0;
                const selectedTagCount = cartItem?.requested_tags?.length || 0;

                const badgeLabel = !inStock
                  ? 'หมด'
                  : tagCount > 0
                    ? `แท็ก: ${PRD_SHORT_FORMAT(tagQty)}`
                    : `สต๊อก: ${PRD_SHORT_FORMAT(onhand)}`;

                return (
                  <div
                    key={code}
                    className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs hover:border-blue-400 dark:hover:border-blue-600 transition-all flex flex-col overflow-hidden ${
                      !inStock ? 'opacity-85' : ''
                    }`}
                  >
                    {/* Clickable Image / Badge -> Opens Tag Selection Modal */}
                    <div
                      onClick={() => openTagModal(item)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openTagModal(item); }}
                      title={tagCount > 0 ? `คลิกเพื่อเลือกแท็กสินค้า (${tagCount} แท็ก)` : 'คลิกเพื่อดูรายละเอียดสต็อก/แท็ก'}
                      className="relative aspect-4/3 w-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden border-b border-slate-100 dark:border-slate-800 cursor-pointer group"
                    >
                      <StoreItemThumbnail imagePath={item.image_path} alt={desc} />
                      <span
                        className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs flex items-center gap-1 ${
                          inStock ? 'bg-emerald-600 text-white' : 'bg-rose-500 text-white'
                        }`}
                      >
                        {inStock && <Tag size={10} />}
                        <span>{badgeLabel}</span>
                      </span>
                      {selectedTagCount > 0 && (
                        <span className="absolute bottom-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white shadow-xs">
                          เลือก {selectedTagCount} แท็ก
                        </span>
                      )}
                      <div className="absolute inset-0 bg-blue-600/0 group-hover:bg-blue-600/10 transition-colors pointer-events-none" />
                    </div>

                    {/* Item Details */}
                    <div className="p-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 truncate" title={code}>
                          {code}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 mt-0.5 leading-tight" title={desc}>
                          {desc}
                        </p>
                      </div>

                      {/* Action Bar */}
                      <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                        {qtyInCart > 0 ? (
                          <div className="flex items-center justify-between w-full bg-blue-50 dark:bg-blue-950/60 rounded-lg p-0.5 border border-blue-200 dark:border-blue-800 gap-0.5">
                            <button
                              type="button"
                              onClick={() => updateCartQty(code, qtyInCart - 1)}
                              className="w-8 h-8 rounded flex items-center justify-center text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900 cursor-pointer flex-shrink-0"
                            >
                              <Minus size={13} />
                            </button>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={qtyInCart}
                              onChange={(e) => updateCartQty(code, e.target.value)}
                              className="w-full min-w-0 bg-transparent text-center font-mono text-xs font-bold text-blue-700 dark:text-blue-300 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateCartQty(code, qtyInCart + 1)}
                              className="w-8 h-8 rounded flex items-center justify-center text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900 cursor-pointer flex-shrink-0"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 w-full">
                            <button
                              type="button"
                              onClick={() => openTagModal(item)}
                              title="เลือกแท็ก FIFO"
                              className="h-8 px-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 text-[11px] font-bold flex items-center justify-center cursor-pointer flex-shrink-0"
                            >
                              <Tag size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => addToCart(item, 1)}
                              className="flex-1 h-8 flex items-center justify-center gap-1 text-xs font-semibold px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 transition-colors cursor-pointer"
                            >
                              <Plus size={13} />
                              <span>ใส่ตะกร้า</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Infinite Scroll Sentinel & Load More Button */}
            <div ref={sentinelRef} className="py-5 text-center">
              {loadingMore ? (
                <div className="inline-flex items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="w-4 h-4 animate-spin text-blue-500" />
                  <span>กำลังโหลดรายการเพิ่มเติม...</span>
                </div>
              ) : hasMore ? (
                <button
                  type="button"
                  onClick={() => setPage((prev) => prev + 1)}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  โหลดรายการเพิ่มเติม
                </button>
              ) : (
                <p className="text-[11px] text-slate-400">--- แสดงรายการทั้งหมดแล้ว ({catalog.length} รายการ) ---</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Floating Cart FAB (Bottom-Right) */}
      <button
        type="button"
        onClick={() => setIsCartOpen(true)}
        aria-label="เปิดตะกร้าเบิกพัสดุ"
        className="fixed bottom-6 right-5 z-40 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white shadow-xl shadow-blue-600/30 flex items-center justify-center transition-all cursor-pointer"
      >
        <ShoppingCart className="w-6 h-6" />
        {cartList.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center border-2 border-white dark:border-slate-900">
            {cartList.length}
          </span>
        )}
      </button>

      {/* Tag Selection Modal (FIFO) */}
      {tagModalPresence.rendered && displayTagModalItem && createPortal(
        <div
          onClick={onTagModalBackdropClick}
          className={`fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 ${
            tagModalPresence.isClosing ? 'animate-modal-exit' : 'animate-fadeIn'
          }`}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  เลือกแท็กสินค้า: {displayTagModalItem.item_code || displayTagModalItem.sap_no}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {displayTagModalItem.part_description || displayTagModalItem.description || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTagModalItem(null)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer flex-shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* On-Hand vs Tag Total Summary */}
              {(() => {
                const diff = tagModalData.onhandTotal - tagModalData.tagTotal;
                return (
                  <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                    <div className="grid grid-cols-2 gap-3 text-center">
                      <div className="border-r border-slate-200 dark:border-slate-700 pr-2">
                        <div className="text-[11px] text-slate-500">ยอดบัญชีรวม (On-Hand)</div>
                        <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                          {PRD_SHORT_FORMAT(tagModalData.onhandTotal)} ชิ้น
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">ยอดรวมในแท็ก ({tagModalData.tags.length} แท็ก)</div>
                        <div className="text-base font-black font-mono text-blue-600 dark:text-blue-400">
                          {PRD_SHORT_FORMAT(tagModalData.tagTotal)} ชิ้น
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 mr-1">
                        <MapPin size={12} /> รายคลัง:
                      </span>
                      {tagModalData.onhandLocations.length > 0 ? (
                        tagModalData.onhandLocations.map((loc, idx) => {
                          const q = Number(loc.onhand_qty) || 0;
                          return (
                            <span
                              key={`${loc.location_id}-${idx}`}
                              className={`px-2 py-0.5 rounded-md text-[11px] border ${
                                q < 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                                  : 'bg-white text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {loc.location_name || '-'}: <strong className="font-mono">{PRD_SHORT_FORMAT(q)}</strong>
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-[11px] text-slate-400">- ไม่พบยอดคงเหลือราย Location -</span>
                      )}
                    </div>

                    {!tagModalLoading && Math.abs(diff) > 0.0001 && (
                      <div
                        className={`mt-2.5 px-3 py-1.5 rounded-lg text-[11px] flex items-center justify-between gap-2 ${
                          diff > 0
                            ? 'bg-sky-50 text-sky-800 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800'
                            : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle size={13} />
                          {diff > 0
                            ? 'ยอดคงเหลือที่ยังไม่ได้ผูกแท็ก (เช่น ปรับยอด/รับเข้าแบบรวม)'
                            : 'ยอดแท็กสูงกว่ายอดบัญชี (รอตรวจสอบ/ซิงค์ยอด)'}
                        </span>
                        <strong className="font-mono flex-shrink-0">
                          +{PRD_SHORT_FORMAT(Math.abs(diff))} ชิ้น
                        </strong>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* FIFO Tag List */}
              {tagModalLoading ? (
                <div className="py-12 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                  <p>กำลังโหลดรายการแท็ก...</p>
                </div>
              ) : tagModalData.tags.length === 0 ? (
                <div className="py-10 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  <Tag className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p>รายการนี้ยังไม่มี Serial Tag สถานะ AVAILABLE ในคลัง Store</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span>เลือกแท็กที่ต้องการเบิก (เรียง FIFO เก่าออกก่อน):</span>
                    {selectedSerials.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedSerials([])}
                        className="text-rose-600 hover:underline font-semibold cursor-pointer"
                      >
                        ล้างที่เลือก
                      </button>
                    )}
                  </div>
                  {tagModalData.tags.map((t) => {
                    const checked = selectedSerials.includes(t.serial_no);
                    const dateStr = t.received_date ? String(t.received_date).substring(0, 10) : '-';
                    return (
                      <label
                        key={t.serial_no}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-all min-h-[48px] ${
                          checked
                            ? 'bg-indigo-50 border-indigo-500 dark:bg-indigo-950/40 dark:border-indigo-500'
                            : 'bg-white border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTagSelection(t.serial_no)}
                            className="w-4 h-4 accent-indigo-600 flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
                              {t.serial_no}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                              <span>คลัง: <strong>{t.location_name || '-'}</strong></span>
                              {t.pallet_no && <span>Pallet: {t.pallet_no}</span>}
                              {t.ctn_number && <span>CTN: {t.ctn_number}</span>}
                              <span className="inline-flex items-center gap-0.5">
                                <Calendar size={11} /> {dateStr}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-blue-600 text-white font-mono font-bold text-[11px] flex-shrink-0">
                          {PRD_SHORT_FORMAT(t.current_qty)} ชิ้น
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                เลือก <strong className="text-indigo-600 dark:text-indigo-400">{selectedSerials.length}</strong> แท็ก · รวม{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">{PRD_SHORT_FORMAT(selectedTagSum)}</strong> ชิ้น
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTagModalItem(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="button"
                  disabled={tagModalData.tags.length === 0 && selectedSerials.length === 0}
                  onClick={applySelectedTagsToCart}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  อัปเดตตะกร้า
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Cart Drawer Modal */}
      {cartPresence.rendered && (
        <div
          onClick={onCartBackdropClick}
          className={`fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs ${
            cartPresence.isClosing ? 'animate-drawer-right-exit' : 'animate-drawer-right'
          }`}
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  รายการเบิกพัสดุ ({cartList.length} รายการ · {PRD_SHORT_FORMAT(cartTotalCount)} ชิ้น)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {cartList.length === 0 ? (
                <div className="py-20 text-center text-slate-400">
                  <ShoppingCart className="w-12 h-12 mx-auto mb-2 opacity-30" />
                  <p className="text-xs">ไม่มีสินค้าในตะกร้า</p>
                </div>
              ) : (
                cartList.map((c) => {
                  const item = c.item;
                  const code = item.item_code || item.sap_no || item.part_no;
                  const desc = item.part_description || item.description || '-';
                  const reqTags = c.requested_tags || [];
                  const { displayQty } = getItemStockMeta(item);
                  const isOver = reqType === 'STOCK' && (displayQty <= 0 || Number(c.qty) > displayQty);

                  return (
                    <div
                      key={code}
                      className={`p-2.5 rounded-xl border space-y-1.5 ${
                        isOver
                          ? 'border-rose-300 bg-rose-50/50 dark:border-rose-800 dark:bg-rose-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {code}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {desc}
                          </div>
                          {isOver && (
                            <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                              เกินยอดคงเหลือ (มี {PRD_SHORT_FORMAT(displayQty)})
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(code, Number(c.qty) - 1)}
                            className="w-8 h-8 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={c.qty}
                            onChange={(e) => updateCartQty(code, e.target.value)}
                            className="w-14 h-8 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-center font-mono text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => updateCartQty(code, Number(c.qty) + 1)}
                            className="w-8 h-8 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Plus size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(code)}
                            className="w-8 h-8 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60 flex items-center justify-center ml-0.5 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {reqTags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                          {reqTags.map((sn) => (
                            <span
                              key={sn}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            >
                              {sn}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 block">
                  ประเภทคำขอ
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReqType('STOCK')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      reqType === 'STOCK'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    เบิกจากคลัง (Stock)
                  </button>
                  <button
                    type="button"
                    onClick={() => setReqType('K2')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      reqType === 'K2'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ขอสั่งซื้อ (K2 PR)
                  </button>
                </div>
              </div>

              {reqType === 'STOCK' && (
                <>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 block">
                      คลังปลายทาง (WIP) <span className="text-rose-500">*</span>
                      {userLine && <span className="text-slate-400 font-normal ml-1">(แผนก: {userLine})</span>}
                    </label>
                    <select
                      value={destLocationId}
                      onChange={(e) => handleLocationChange(e.target.value)}
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    >
                      <option value="">-- เลือกคลังปลายทาง / ไลน์ผลิต --</option>
                      {locations.map((loc) => (
                        <option key={loc.location_id} value={loc.location_id}>
                          {loc.location_name} {loc.production_line ? `(${loc.production_line})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 block">
                      เลขที่ Internal Job (MES) <span className="text-slate-400 font-normal">(ไม่บังคับ)</span>
                    </label>
                    <select
                      value={internalJobNo}
                      onChange={(e) => setInternalJobNo(e.target.value)}
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    >
                      <option value="">-- ไม่ผูกกับ Job Order --</option>
                      {activeJobs.map((job) => (
                        <option key={job.job_no || job.job_id} value={job.job_no || job.job_id}>
                          {job.job_no} ({job.model_name || job.part_no || 'Job'})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 block">
                  หมายเหตุ / วัตถุประสงค์การใช้งาน
                </label>
                <textarea
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  rows={2}
                  placeholder="ระบุเหตุผลการเบิกหรือการนำไปใช้..."
                  className="w-full text-xs p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 resize-none"
                />
              </div>

              <button
                type="button"
                disabled={cartList.length === 0 || isSubmitting}
                onClick={handleSubmitRequisition}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังส่งคำขอ...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>ยืนยันส่งคำขอเบิกพัสดุ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyPresence.rendered && (
        <div
          onClick={onHistoryBackdropClick}
          className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs ${
            historyPresence.isClosing ? 'animate-modal-exit' : 'animate-fadeIn'
          }`}
        >
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl flex flex-col h-[85vh] overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  ประวัติการขอเบิกพัสดุของฉัน (My Requisitions)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => { setIsHistoryOpen(false); setSelectedOrderDetails(null); }}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* History Date Filter */}
            <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 text-xs">
              <input
                type="date"
                value={histStartDate}
                onChange={(e) => setHistStartDate(e.target.value)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <span className="text-slate-400">-</span>
              <input
                type="date"
                value={histEndDate}
                onChange={(e) => setHistEndDate(e.target.value)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => fetchHistory(histStartDate, histEndDate)}
                className="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 cursor-pointer"
              >
                ค้นหา
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loadingHistory ? (
                <div className="py-20 text-center text-slate-400">
                  <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
                  <p className="text-xs">กำลังโหลดประวัติการเบิก...</p>
                </div>
              ) : historyOrders.length === 0 ? (
                <div className="py-20 text-center text-slate-400">
                  <Package className="w-12 h-12 mx-auto mb-2 opacity-30" />
                  <p className="text-xs">ไม่พบประวัติการขอเบิกในช่วงเวลาที่เลือก</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {historyOrders.map((order) => {
                    const status = String(order.status || '').toUpperCase();
                    const isNew = status === 'NEW ORDER' || status === 'PENDING' || status === 'SUBMITTED';
                    const isInProgress = status === 'PREPARING' || status === 'PARTIAL' || status === 'ACCEPTED' || status === 'IN_PROGRESS';
                    const isCompleted = status === 'COMPLETED' || status === 'ISSUED';
                    const isRejected = status === 'REJECTED' || status === 'CANCELLED';

                    return (
                      <div
                        key={order.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:border-blue-400 dark:hover:border-blue-600 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                              {order.req_number}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isCompleted
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : isInProgress
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                    : isRejected
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {order.status || 'NEW ORDER'}
                            </span>
                            {order.k2_reference_no && (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                                K2: {order.k2_reference_no}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-400 font-mono">
                              {order.req_time}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            จำนวน: {order.total_items} รายการ • ประเภท: {order.req_type || 'STOCK'} • หมายเหตุ: {order.remark || '-'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                          {isNew && status === 'NEW ORDER' && (
                            <button
                              type="button"
                              disabled={cancellingId === order.id}
                              onClick={() => handleCancelOrder(order)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Ban size={12} />
                              <span>ยกเลิก</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openOrderDetails(order.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors cursor-pointer"
                          >
                            ดูรายละเอียด
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedOrderDetails && (
                <div className="mt-4 p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-blue-900 dark:text-blue-200">
                      รายละเอียดใบเบิก: {selectedOrderDetails.header?.req_number}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderDetails(null)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      ปิดรายละเอียด
                    </button>
                  </div>
                  {(selectedOrderDetails.header?.issuer_name || selectedOrderDetails.header?.issue_time) && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      จ่ายของโดย: <strong>{selectedOrderDetails.header?.issuer_name || '-'}</strong> ({selectedOrderDetails.header?.issue_time || '-'})
                    </div>
                  )}
                  {selectedOrderDetails.header?.remark && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      หมายเหตุ: {selectedOrderDetails.header.remark}
                    </div>
                  )}
                  <div className="space-y-1.5 pt-1">
                    {(selectedOrderDetails.items || []).map((it, idx) => (
                      <div key={idx} className="text-xs flex justify-between gap-2 py-1 border-b border-blue-100 dark:border-blue-900/50">
                        <span className="font-mono text-slate-700 dark:text-slate-300 min-w-0 truncate">
                          {it.item_code} - {it.description}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 flex-shrink-0">
                          ขอ: {PRD_SHORT_FORMAT(it.qty_requested)} • จ่าย: {PRD_SHORT_FORMAT(it.qty_issued || 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Success Notification Modal */}
      {successPresence.rendered && displaySuccessReq && (
        <div
          onClick={onSuccessBackdropClick}
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs ${
            successPresence.isClosing ? 'animate-modal-exit' : 'animate-fadeIn'
          }`}
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl p-6 text-center shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              ส่งคำขอเบิกพัสดุสำเร็จ!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 font-mono font-bold">
              เลขที่ใบเบิก: {displaySuccessReq}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-5 leading-relaxed">
              ระบบส่งคำขอไปยังเจ้าหน้าที่สโตร์เรียบร้อยแล้ว ท่านสามารถติดตามสถานะการจ่ายของได้ที่ "ประวัติการเบิก"
            </p>
            <button
              type="button"
              onClick={() => setSuccessReqNumber(null)}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 shadow-md transition-all cursor-pointer"
            >
              ตกลง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
