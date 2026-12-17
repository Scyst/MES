import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Cpu,
  Globe,
  Database,
  ShieldCheck,
  Bot,
  Server,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  Activity,
  ExternalLink,
  Layers,
  ListTree,
  Map as MapIcon
} from 'lucide-react';

const STAGE_WIDTH = 1560;
const STAGE_HEIGHT = 815;

const SPOTLIGHT_FILTERS = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'iot', label: 'L1 IoT' },
  { id: 'sap', label: 'SAP Read-Only' },
  { id: 'ai', label: 'LocalLLM PoC' },
  { id: 'inbound', label: 'รับเข้า/คลัง' },
  { id: 'prod', label: 'ผลิต/วางแผน' },
  { id: 'qms', label: 'คุณภาพ/PE' },
  { id: 'exec', label: 'ส่งออก/การเงิน' },
  { id: 'gov', label: 'AI/บุคคล/Admin' }
];

const L1_ITEMS = [
  {
    nodeId: 'hw_electric_mqtt',
    title: 'MQTT Electric (MDB) & LPG',
    sub: 'Node-RED / Python Telemetry',
    groups: ['all', 'iot', 'exec']
  },
  {
    nodeId: 'hw_barcode_scanners',
    title: 'Barcode / QR / ZPL Printers',
    sub: 'RM Tags · Blind Count · KDS',
    groups: ['all', 'iot', 'inbound', 'prod']
  },
  {
    nodeId: 'hw_barcode_scanners',
    title: 'ESP32 Forklift Wi-Fi Indoor',
    sub: '40×30 Grid Tracking',
    groups: ['all', 'iot', 'inbound']
  },
  {
    nodeId: 'hw_ai_camera_cctv',
    title: 'AI Vision & CCTV NVR',
    sub: 'ไฟล์วิดีโอจัดเก็บในเครื่อง B9',
    groups: ['all', 'iot', 'qms', 'ai']
  }
];

const L2_ITEMS = [
  {
    nodeId: 'ext_sap_erp',
    title: 'SAP ERP (Read-Only)',
    sub: 'ZMM_GET_STOCK · ZCO_STD_COST',
    note: 'อ่านอย่างเดียว · ไม่เขียนกลับ',
    darkCard: true,
    groups: ['all', 'sap', 'inbound', 'exec']
  },
  {
    nodeId: 'ext_hr_manpower',
    title: 'HR Time Attendance',
    sub: 'MANPOWER_EMPLOYEES · Logs',
    groups: ['all', 'gov', 'prod']
  },
  {
    nodeId: 'ext_partner_portal',
    title: 'External Partner Portal',
    sub: '#/partner-portal (Invoice / PL)',
    groups: ['all', 'inbound']
  }
];

const DOMAIN_LANES = [
  {
    id: 'inbound',
    y: 20,
    h: 138,
    accent: '#d97706',
    borderClass: 'border-amber-400/80 dark:border-amber-500/60',
    titleClass: 'text-amber-700 dark:text-amber-400',
    bgTint: 'bg-amber-50/40 dark:bg-amber-950/15',
    title: '1. INBOUND, WAREHOUSE & LOGISTICS (รับเข้า · คลัง · ขนส่ง)',
    tiles: [
      { nodeId: 'mod_toolbox_sales', label: 'Sales PO', route: '#/sales' },
      { nodeId: 'mod_toolbox_inbound', label: 'Inbound Hub*', route: '#/inbound-hub', wip: true },
      { nodeId: 'mod_toolbox_store', label: 'Store 8 Tabs', route: '#/store' },
      { nodeId: 'mod_toolbox_store', label: 'Requisition', route: '#/requisition' },
      { nodeId: 'mod_toolbox_forklift', label: 'Forklift', route: '#/forklift' },
      { nodeId: 'mod_toolbox_loading', label: 'FleetLog', route: '#/fleet-log' },
      { nodeId: 'mod_toolbox_transport', label: 'Bus', route: '#/transport/booking' }
    ]
  },
  {
    id: 'prod',
    y: 176,
    h: 138,
    accent: '#2563eb',
    borderClass: 'border-blue-400/80 dark:border-blue-500/60',
    titleClass: 'text-blue-700 dark:text-blue-400',
    bgTint: 'bg-blue-50/40 dark:bg-blue-950/15',
    title: '2. PLANNING & PRODUCTION EXECUTION (วางแผน · กำลังพล · ผลิต)',
    tiles: [
      { nodeId: 'mod_toolbox_planning', label: 'Daily Planning', route: '#/planning' },
      { nodeId: 'mod_toolbox_manpower', label: 'Manpower (+AI*)', route: '#/manpower', wip: true },
      { nodeId: 'mod_toolbox_production', label: 'Production KDS', route: '#/production' },
      { nodeId: 'mod_toolbox_production', label: 'Scan Barcode', route: '#/scan-barcode' },
      { nodeId: 'mod_toolbox_paintchem', label: 'PaintChem', route: '#/paint-chem' },
      { nodeId: 'mod_toolbox_oee', label: 'OEE', route: '#/oee' }
    ]
  },
  {
    id: 'qms',
    y: 332,
    h: 138,
    accent: '#e11d48',
    borderClass: 'border-rose-400/80 dark:border-rose-500/60',
    titleClass: 'text-rose-700 dark:text-rose-400',
    bgTint: 'bg-rose-50/40 dark:bg-rose-950/15',
    title: '3. QUALITY, VISION & MAINTENANCE (คุณภาพ · ซ่อมบำรุง · ความปลอดภัย)',
    tiles: [
      { nodeId: 'mod_toolbox_iqs', label: 'IQS 100%', route: '#/iqs' },
      { nodeId: 'mod_toolbox_qms', label: 'iQMS NCR/CAR', route: '#/qms' },
      { nodeId: 'mod_toolbox_accessories', label: 'Accessories AI', route: '#/accessories-inspection' },
      { nodeId: 'mod_toolbox_pe', label: 'PE Maintenance', route: '#/pe' },
      { nodeId: 'mod_toolbox_security_ops', label: 'Area Access', route: '#/area-access' },
      { nodeId: 'mod_toolbox_security_ops', label: 'CCTV (B9)', route: '#/cctv-downloader' }
    ]
  },
  {
    id: 'exec',
    y: 488,
    h: 138,
    accent: '#059669',
    borderClass: 'border-emerald-400/80 dark:border-emerald-500/60',
    titleClass: 'text-emerald-700 dark:text-emerald-400',
    bgTint: 'bg-emerald-50/40 dark:bg-emerald-950/15',
    title: '4. SHIPPING, FINANCE & EXECUTIVE (ส่งออก · บัญชี · พลังงาน · ผู้บริหาร)',
    tiles: [
      { nodeId: 'mod_toolbox_loading', label: 'Loading C-TPAT', route: '#/loading-report' },
      { nodeId: 'mod_toolbox_autoinvoice', label: 'Auto Invoice', route: '#/auto-invoice' },
      { nodeId: 'mod_toolbox_dailypl', label: 'Daily P&L', route: '#/daily-pl' },
      { nodeId: 'mod_toolbox_management', label: 'Management APS', route: '#/management' },
      { nodeId: 'mod_toolbox_utility', label: 'Utility TOU', route: '#/utility' }
    ]
  },
  {
    id: 'gov',
    y: 644,
    h: 150,
    accent: '#4f46e5',
    borderClass: 'border-indigo-400/80 dark:border-indigo-500/60',
    titleClass: 'text-indigo-700 dark:text-indigo-400',
    bgTint: 'bg-indigo-50/40 dark:bg-indigo-950/15',
    title: '5. AI KNOWLEDGE, PEOPLE 4D & GOVERNANCE (AI · บุคลากร · ผู้ดูแลระบบ)',
    tiles: [
      { nodeId: 'ai_local_llm_ollama', label: 'Global AI', route: 'LocalLLM Tool Calling', darkTile: true, groups: ['ai', 'gov'] },
      { nodeId: 'mod_toolbox_ai_knowledge', label: 'AI RAG', route: '#/ai-knowledge-center', darkTile: true, groups: ['ai', 'gov'] },
      { nodeId: 'mod_toolbox_profile', label: '4D Grade', route: '#/profile' },
      { nodeId: 'mod_toolbox_manpower', label: 'Audit 5S', route: '#/audit-5s' },
      { nodeId: 'mod_toolbox_dailylog', label: 'Daily Log', route: '#/daily-log' },
      { nodeId: 'mod_learning_hub', label: 'Learning', route: '#/learning' },
      { nodeId: 'mod_toolbox_planner', label: 'Planner', route: '#/planner' },
      { nodeId: 'mod_toolbox_admin', label: 'Admin/Doc', route: '#/admin/users' }
    ]
  }
];

function matchesNodeSearch(node, queryLower) {
  if (!queryLower) return true;
  if (!node) return false;
  if (node.title?.toLowerCase().includes(queryLower)) return true;
  if (node.desc?.toLowerCase().includes(queryLower)) return true;
  if (node.protocol?.toLowerCase().includes(queryLower)) return true;
  if (node.route?.toLowerCase().includes(queryLower)) return true;
  const tbls = node.tables || node.core_tables || node.targetTables || [];
  return tbls.some(t => t.toLowerCase().includes(queryLower));
}

export default function EcosystemBlueprintCanvas({
  nodes = [],
  onNodeClick,
  searchQuery = ''
}) {
  const viewportRef = useRef(null);
  const [spotlight, setSpotlight] = useState('all');
  const [flowPulse, setFlowPulse] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileView, setMobileView] = useState('map');
  const [hoveredNodeId, setHoveredNodeId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(0.82);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });

  const nodeMap = useMemo(() => {
    const map = {};
    nodes.forEach(n => {
      map[n.id] = n;
    });
    return map;
  }, [nodes]);

  const queryLower = searchQuery.trim().toLowerCase();

  // Compute responsive base fit scale so entire 1560x815 canvas fits cleanly in viewport width
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const updateFit = () => {
      const w = el.clientWidth;
      if (w > 100) {
        const nextScale = Math.min(1.02, Math.max(0.45, (w - 24) / STAGE_WIDTH));
        setFitScale(Number(nextScale.toFixed(3)));
      }
    };
    updateFit();
    const ro = new ResizeObserver(updateFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Escape exits fullscreen overlay
  useEffect(() => {
    if (!isFullscreen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const effectiveScale = zoom * fitScale;

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handlePointerDown = (e) => {
    if (e.target.closest('button[data-node-tile="true"]')) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false
    };
  };

  const handlePointerMove = (e) => {
    const ds = dragStateRef.current;
    if (!ds.active) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      ds.moved = true;
    }
    setPan({ x: ds.origX + dx, y: ds.origY + dy });
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const triggerNode = (nodeId) => {
    if (dragStateRef.current.moved) return;
    const node = nodeMap[nodeId];
    if (node && onNodeClick) {
      onNodeClick(node);
    }
  };

  const isHighlighted = useCallback((nodeId, extraGroups = []) => {
    const node = nodeMap[nodeId];
    const searchOk = !queryLower || matchesNodeSearch(node, queryLower);
    if (spotlight === 'all') return searchOk;
    const groupOk = extraGroups.includes(spotlight);
    return searchOk && groupOk;
  }, [nodeMap, queryLower, spotlight]);

  const hoveredNode = hoveredNodeId ? nodeMap[hoveredNodeId] : null;
  const stageHeightPx = Math.max(460, Math.round(STAGE_HEIGHT * effectiveScale) + 28);

  const busOpacity = (groupList) => {
    if (spotlight === 'all' && !queryLower) return 1;
    if (spotlight !== 'all' && !groupList.includes(spotlight)) return 0.18;
    return 1;
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-slate-950 flex flex-col'
          : 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col'
      }
    >
      {/* Inline SVG flow pulse keyframe honoring reduced motion */}
      <style>{`
        @keyframes blueprintDashFlow {
          to { stroke-dashoffset: -24; }
        }
        .blueprint-dash-active {
          animation: blueprintDashFlow 1.4s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .blueprint-dash-active {
            animation: none;
          }
        }
      `}</style>

      {/* Top Interactive Controls Strip */}
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Spotlight Chips */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none py-0.5">
          {SPOTLIGHT_FILTERS.map(f => {
            const active = spotlight === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSpotlight(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Right: Flow / Zoom / Fit / Fullscreen / Mobile toggle */}
        <div className="flex items-center gap-1.5">
          {/* Mobile View Switch (< md) */}
          <div className="inline-flex md:hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setMobileView('map')}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                mobileView === 'map'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MapIcon className="w-3 h-3" /> ผัง
            </button>
            <button
              type="button"
              onClick={() => setMobileView('list')}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                mobileView === 'list'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ListTree className="w-3 h-3" /> รายการ
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFlowPulse(prev => !prev)}
            title="เปิด/ปิดแอนิเมชันการไหลของข้อมูล"
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
              flowPulse
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Flow Pulse</span>
          </button>

          <div className="hidden md:inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              title="ย่อมุมมอง"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums border-x border-slate-200 dark:border-slate-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              title="ขยายมุมมอง"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            title="จัดพอดีหน้าจอ"
          >
            <RotateCcw className="w-3 h-3" /> Fit
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(prev => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer"
            title={isFullscreen ? 'ออกจากโหมดเต็มจอ (Esc)' : 'ขยายเต็มหน้าจอ'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'ย่อลง' : 'เต็มจอ'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Clean List Mode (< md when user toggles list) */}
      {mobileView === 'list' && (
        <div className="md:hidden p-3 space-y-4 overflow-y-auto mes-overscroll-contain">
          <div className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              L1 · Shopfloor &amp; IoT (โรงงาน B9)
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {L1_ITEMS.map((item, idx) => (
                <button
                  key={`${item.nodeId}-${idx}`}
                  type="button"
                  onClick={() => triggerNode(item.nodeId)}
                  className="min-h-[44px] text-left p-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-800"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              โครงสร้าง Server กลาง &amp; เครื่อง PoC ที่ B9
            </h3>
            <button
              type="button"
              onClick={() => triggerNode('db_sql_server')}
              className="w-full min-h-[44px] text-left p-3 rounded-xl bg-slate-900 text-white border border-blue-600"
            >
              <div className="text-xs font-bold text-blue-300">Server ส่วนกลาง (IT ส่วนกลางดูแล) — SQL Server 2016</div>
              <div className="text-[11px] text-slate-300">50+ Core Tables · 15 Stored Procedures · TOOLBOX OS Web &amp; API Gateway</div>
            </button>
            <button
              type="button"
              onClick={() => triggerNode('ai_local_llm_ollama')}
              className="w-full min-h-[44px] text-left p-3 rounded-xl border border-amber-400 bg-amber-50/70 dark:bg-amber-950/30"
            >
              <div className="text-xs font-bold text-amber-800 dark:text-amber-300">เครื่อง PoC ที่โรงงาน B9 — LocalLLM (8 GB VRAM)</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">qwen3.5:4b + RAG 168 ไฟล์ · เชื่อม Server กลางเท่านั้น ไม่เชื่อม SAP ตรง</div>
            </button>
            <button
              type="button"
              onClick={() => triggerNode('ext_sap_erp')}
              className="w-full min-h-[44px] text-left p-3 rounded-xl bg-slate-800 text-white border border-slate-700"
            >
              <div className="text-xs font-bold">SAP ERP (Read-Only · ไม่เขียนกลับ)</div>
              <div className="text-[11px] text-slate-300">ZMM_GET_STOCK · ZCO_STD_COST · ผู้ใช้อัปเดต SAP เอง</div>
            </button>
          </div>

          {DOMAIN_LANES.map(lane => (
            <div key={lane.id} className="space-y-2">
              <h3 className={`text-[11px] font-bold uppercase tracking-wider ${lane.titleClass}`}>
                {lane.title}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {lane.tiles.map(t => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => triggerNode(t.nodeId)}
                    className={`min-h-[44px] text-left p-2.5 rounded-xl border ${
                      t.darkTile
                        ? 'bg-slate-900 text-white border-slate-700'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">{t.label}</div>
                    <div className="text-[10px] opacity-70 font-mono truncate">{t.route}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Architectural Blueprint Stage */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        style={{
          height: isFullscreen ? '100%' : `${stageHeightPx}px`,
          backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.28) 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
        className={`${
          mobileView === 'list' ? 'hidden md:block' : 'block'
        } relative flex-1 overflow-auto bg-slate-50/70 dark:bg-slate-950/90 cursor-grab active:cursor-grabbing select-none mes-overscroll-contain`}
      >
        <div
          style={{
            width: `${STAGE_WIDTH}px`,
            height: `${STAGE_HEIGHT}px`,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${effectiveScale})`,
            transformOrigin: 'top left'
          }}
          className="relative mx-auto my-3 transition-transform duration-75 ease-out"
        >
          {/* Layer 1: Precision Orthogonal SVG Bus Connectors */}
          <svg
            width={STAGE_WIDTH}
            height={STAGE_HEIGHT}
            viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
            className="absolute inset-0 pointer-events-none"
          >
            <defs>
              <marker id="bp-arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
              </marker>
              <marker id="bp-arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
              </marker>
              <marker id="bp-arrow-indigo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f46e5" />
              </marker>
              <marker id="bp-arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb" />
              </marker>
            </defs>

            {/* L1 IoT -> Central Server (Amber) */}
            <g opacity={busOpacity(['iot', 'inbound', 'prod', 'qms', 'exec'])}>
              <path d="M 310 105 H 340 V 145 H 370" fill="none" stroke="#d97706" strokeWidth="2.2" markerEnd="url(#bp-arrow-amber)" />
              <path d="M 310 190 H 340 V 165 H 370" fill="none" stroke="#d97706" strokeWidth="2.2" markerEnd="url(#bp-arrow-amber)" />
              <path d="M 310 272 H 340 V 185 H 370" fill="none" stroke="#d97706" strokeWidth="2.2" markerEnd="url(#bp-arrow-amber)" />
              <path d="M 310 345 H 340 V 210 H 370" fill="none" stroke="#d97706" strokeWidth="2.2" markerEnd="url(#bp-arrow-amber)" />
            </g>

            {/* L2 External Systems -> Central Server (SAP Read-Only + HR + Partner) */}
            <g opacity={busOpacity(['sap'])}>
              <path
                d="M 310 492 H 346 V 245 H 370"
                fill="none"
                stroke="#334155"
                strokeWidth="2.4"
                markerEnd="url(#bp-arrow-slate)"
              />
              <rect x="314" y="370" width="60" height="18" rx="4" fill="#0f172a" />
              <text x="344" y="382" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="700">
                Read-Only
              </text>
            </g>
            <g opacity={busOpacity(['gov', 'prod', 'inbound'])}>
              <path d="M 310 618 H 352 V 280 H 370" fill="none" stroke="#4f46e5" strokeWidth="2" markerEnd="url(#bp-arrow-indigo)" />
              <path d="M 310 726 H 358 V 330 H 370" fill="none" stroke="#4f46e5" strokeWidth="2" markerEnd="url(#bp-arrow-indigo)" />
            </g>

            {/* Central Server <-> B9 PoC LocalLLM (Vertical Bidirectional Amber Dashed — ZERO direct SAP connection) */}
            <g opacity={busOpacity(['ai', 'gov'])}>
              <path
                d="M 520 434 V 524"
                fill="none"
                stroke="#d97706"
                strokeWidth="2.6"
                strokeDasharray="6 4"
                className={flowPulse ? 'blueprint-dash-active' : ''}
                markerStart="url(#bp-arrow-amber)"
                markerEnd="url(#bp-arrow-amber)"
              />
              <rect x="444" y="466" width="152" height="22" rx="11" fill="#fffbeb" stroke="#f59e0b" strokeWidth="1.2" />
              <text x="520" y="480" textAnchor="middle" fill="#b45309" fontSize="10.5" fontWeight="700">
                เชื่อม Server กลางเท่านั้น (ไม่ต่อ SAP)
              </text>
            </g>

            {/* Central Server Gateway -> 5 Domain Swimlanes (Blue Main Trunk) */}
            <g opacity={busOpacity(['inbound', 'prod', 'qms', 'exec', 'gov'])}>
              <path d="M 670 300 H 704" fill="none" stroke="#2563eb" strokeWidth="2.5" />
              <path d="M 704 89 V 719" fill="none" stroke="#2563eb" strokeWidth="2.5" />
              {[89, 245, 401, 557, 719].map((ty, i) => (
                <path
                  key={ty}
                  d={`M 704 ${ty} H 735`}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.2"
                  strokeDasharray={flowPulse ? '7 4' : undefined}
                  className={flowPulse ? 'blueprint-dash-active' : ''}
                  markerEnd="url(#bp-arrow-blue)"
                  opacity={busOpacity([DOMAIN_LANES[i].id])}
                />
              ))}
            </g>

            {/* B9 PoC LocalLLM -> Domain 5 AI Knowledge & Right Read-Only Bus */}
            <g opacity={busOpacity(['ai', 'gov'])}>
              <path
                d="M 670 676 H 716 V 742 H 735"
                fill="none"
                stroke="#d97706"
                strokeWidth="2"
                strokeDasharray="5 4"
                className={flowPulse ? 'blueprint-dash-active' : ''}
                markerEnd="url(#bp-arrow-amber)"
              />
            </g>

            {/* Right-Side Cross-Domain Read-Only Feedback Loop */}
            <g opacity={spotlight === 'all' ? 0.55 : 0.2}>
              <path
                d="M 1540 89 H 1552 V 719 H 1540"
                fill="none"
                stroke="#64748b"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              {[245, 401, 557].map(yPos => (
                <path key={yPos} d={`M 1540 ${yPos} H 1552`} fill="none" stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 4" />
              ))}
            </g>
          </svg>

          {/* Left Column: L1 · Shopfloor & IoT */}
          <div
            style={{ left: 20, top: 20, width: 290, height: 368 }}
            className="absolute rounded-2xl border border-amber-400/80 dark:border-amber-500/60 bg-white/95 dark:bg-slate-900/95 p-3 shadow-xs flex flex-col gap-2"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-700 dark:text-amber-400 uppercase">
              <Cpu className="w-3.5 h-3.5" />
              L1 · SHOPFLOOR &amp; IOT (โรงงาน B9)
            </div>
            <div className="flex-1 flex flex-col justify-between gap-2">
              {L1_ITEMS.map((item, idx) => {
                const hi = isHighlighted(item.nodeId, item.groups);
                return (
                  <button
                    key={`${item.nodeId}-${idx}`}
                    data-node-tile="true"
                    type="button"
                    onClick={() => triggerNode(item.nodeId)}
                    onMouseEnter={() => setHoveredNodeId(item.nodeId)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                      hi
                        ? 'opacity-100 border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-slate-800/90 hover:border-amber-500 hover:shadow-xs'
                        : 'opacity-25 border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{item.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">{item.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Left Column: L2 · External Systems */}
          <div
            style={{ left: 20, top: 404, width: 290, height: 390 }}
            className="absolute rounded-2xl border border-indigo-300 dark:border-indigo-700/70 bg-white/95 dark:bg-slate-900/95 p-3 shadow-xs flex flex-col gap-2"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-indigo-700 dark:text-indigo-400 uppercase">
              <Globe className="w-3.5 h-3.5" />
              L2 · EXTERNAL SYSTEMS
            </div>
            <div className="flex-1 flex flex-col justify-between gap-2.5">
              {L2_ITEMS.map(item => {
                const hi = isHighlighted(item.nodeId, item.groups);
                if (item.darkCard) {
                  return (
                    <button
                      key={item.nodeId}
                      data-node-tile="true"
                      type="button"
                      onClick={() => triggerNode(item.nodeId)}
                      onMouseEnter={() => setHoveredNodeId(item.nodeId)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      className={`w-full text-left px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                        hi
                          ? 'opacity-100 bg-slate-900 dark:bg-slate-950 border-slate-700 text-white hover:border-blue-400 shadow-xs'
                          : 'opacity-25 bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{item.title}</div>
                      <div className="text-[11px] font-mono text-slate-300 mt-1 leading-tight">{item.sub}</div>
                      <div className="text-[11px] font-semibold text-amber-400 mt-1">{item.note}</div>
                    </button>
                  );
                }
                return (
                  <button
                    key={item.nodeId}
                    data-node-tile="true"
                    type="button"
                    onClick={() => triggerNode(item.nodeId)}
                    onMouseEnter={() => setHoveredNodeId(item.nodeId)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className={`w-full text-left px-3 py-3 rounded-xl border transition-all cursor-pointer ${
                      hi
                        ? 'opacity-100 border-indigo-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/90 hover:border-indigo-500 hover:shadow-xs'
                        : 'opacity-25 border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{item.title}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 leading-tight">{item.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Column Top: SERVER ส่วนกลาง (IT ส่วนกลางดูแล) */}
          <div
            style={{ left: 370, top: 20, width: 300, height: 414 }}
            className="absolute rounded-2xl border-2 border-blue-600 bg-slate-900 dark:bg-slate-950 text-white p-3.5 shadow-md flex flex-col gap-3"
          >
            <div className="flex items-center justify-center gap-2 pt-0.5">
              <Server className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-bold tracking-wide text-blue-300">
                SERVER ส่วนกลาง (IT ส่วนกลางดูแล)
              </span>
            </div>

            {/* Chamber 1: SQL Server 2016 */}
            <button
              data-node-tile="true"
              type="button"
              onClick={() => triggerNode('db_sql_server')}
              onMouseEnter={() => setHoveredNodeId('db_sql_server')}
              onMouseLeave={() => setHoveredNodeId(null)}
              className={`flex-1 text-left rounded-xl border p-3 transition-all cursor-pointer ${
                isHighlighted('db_sql_server', ['iot', 'sap', 'ai', 'inbound', 'prod', 'qms', 'exec', 'gov'])
                  ? 'opacity-100 border-blue-500/70 bg-slate-800/80 hover:border-blue-400 hover:bg-slate-800'
                  : 'opacity-25 border-slate-700 bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                SQL Server 2016 (IIOT_TOOLBOX)
              </div>
              <div className="text-[11px] font-semibold text-emerald-300 mt-1 tabular-nums">
                50+ Core Tables · 15 Stored Procedures
              </div>
              <div className="text-[10.5px] font-mono text-slate-300 mt-2 leading-relaxed">
                ITEMS · BOM · ONHAND · JOB_ORDERS<br />
                QMS · PE · UTILITY · DAILY_PL · GRADES<br />
                sap_staging_* · SYSTEM_LOGS
              </div>
            </button>

            {/* Chamber 2: TOOLBOX OS Web & API Gateway */}
            <button
              data-node-tile="true"
              type="button"
              onClick={() => triggerNode('gw_auth_sso')}
              onMouseEnter={() => setHoveredNodeId('gw_auth_sso')}
              onMouseLeave={() => setHoveredNodeId(null)}
              className={`flex-1 text-left rounded-xl border p-3 transition-all cursor-pointer ${
                isHighlighted('gw_auth_sso', ['iot', 'sap', 'ai', 'inbound', 'prod', 'qms', 'exec', 'gov'])
                  ? 'opacity-100 border-blue-500/70 bg-slate-800/80 hover:border-blue-400 hover:bg-slate-800'
                  : 'opacity-25 border-slate-700 bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                TOOLBOX OS Web &amp; API Gateway
              </div>
              <div className="text-[11px] font-semibold text-blue-300 mt-1">
                React 19 SPA + PHP 8 PDO APIs
              </div>
              <div className="text-[10.5px] font-mono text-slate-300 mt-2 leading-relaxed">
                SSO · CSRF · Hybrid RBAC/PBAC Matrix<br />
                Cross-Tab BroadcastChannel
              </div>
            </button>
          </div>

          {/* Center Column Bottom: เครื่อง PoC ที่โรงงาน B9 */}
          <button
            data-node-tile="true"
            type="button"
            style={{ left: 370, top: 526, width: 300, height: 268 }}
            onClick={() => triggerNode('ai_local_llm_ollama')}
            onMouseEnter={() => setHoveredNodeId('ai_local_llm_ollama')}
            onMouseLeave={() => setHoveredNodeId(null)}
            className={`absolute text-left rounded-2xl border-2 p-4 shadow-sm transition-all cursor-pointer flex flex-col justify-between ${
              isHighlighted('ai_local_llm_ollama', ['ai', 'gov', 'iot'])
                ? 'opacity-100 border-amber-500 bg-white dark:bg-slate-900 hover:shadow-md'
                : 'opacity-25 border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900'
            }`}
          >
            <div className="space-y-1.5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                <Bot className="w-4 h-4" />
                เครื่อง PoC ที่โรงงาน B9
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                LocalLLM (Ollama 4B · 8 GB VRAM)
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                qwen3.5:4b + bge-m3:567m (On-Premise)
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 p-2.5 text-center space-y-1">
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                RAG 168 ไฟล์ (2,252 Chunks) · 12 Read-Only Tools
              </div>
              <div className="text-[11px] font-bold text-rose-700 dark:text-rose-400">
                Read-Only · ปิด Cloud · ไม่เชื่อม SAP ตรง
              </div>
            </div>

            <div className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
              รออัปเกรดขึ้น Server IT (98 GB VRAM)
            </div>
          </button>

          {/* Right Column: 5 Domain Swimlanes (30+ SPA Modules) */}
          {DOMAIN_LANES.map(lane => (
            <div
              key={lane.id}
              style={{ left: 735, top: lane.y, width: 805, height: lane.h }}
              className={`absolute rounded-2xl border p-3 shadow-2xs flex flex-col justify-between bg-white/95 dark:bg-slate-900/95 ${lane.borderClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`text-[11.5px] font-bold tracking-wide uppercase flex items-center gap-1.5 ${lane.titleClass}`}>
                  <Layers className="w-3.5 h-3.5" />
                  {lane.title}
                </div>
                <span className="text-[10.5px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                  {lane.tiles.length} โมดูล
                </span>
              </div>

              <div
                style={{ gridTemplateColumns: `repeat(${lane.tiles.length}, minmax(0, 1fr))` }}
                className="grid gap-2 flex-1 mt-2"
              >
                {lane.tiles.map((tile, idx) => {
                  const tileGroups = tile.groups || [lane.id];
                  const hi = isHighlighted(tile.nodeId, tileGroups);
                  return (
                    <button
                      key={`${tile.label}-${idx}`}
                      data-node-tile="true"
                      type="button"
                      onClick={() => triggerNode(tile.nodeId)}
                      onMouseEnter={() => setHoveredNodeId(tile.nodeId)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      className={`relative rounded-xl border px-2 py-2 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                        tile.darkTile
                          ? hi
                            ? 'opacity-100 bg-slate-900 dark:bg-slate-950 border-slate-700 text-white hover:border-amber-400 shadow-xs'
                            : 'opacity-25 bg-slate-800 border-slate-700 text-slate-400'
                          : hi
                            ? `opacity-100 ${lane.bgTint} border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-500 hover:shadow-xs`
                            : 'opacity-25 bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      {tile.wip && (
                        <span
                          title="อยู่ระหว่างการพัฒนา"
                          className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500"
                        />
                      )}
                      <span className="text-[11.5px] font-bold leading-tight">{tile.label}</span>
                      <span
                        className={`text-[9.5px] font-mono mt-1 truncate max-w-full ${
                          tile.darkTile ? 'text-amber-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {tile.route}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Interactive Inspector Strip */}
      <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        {hoveredNode ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono font-bold shrink-0">
              {hoveredNode.layer}
            </span>
            <span className="font-bold text-slate-900 dark:text-white truncate">{hoveredNode.title}</span>
            {hoveredNode.route && (
              <span className="font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
                ({hoveredNode.route})
              </span>
            )}
          </div>
        ) : (
          <div className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <ExternalLink className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>คลิกที่กล่องระบบใดก็ได้เพื่อดู API, ตารางฐานข้อมูล, เส้นทางเชื่อมโยง และเปิดใช้งานหน้าโมดูลจริง (ลากพื้นที่ว่างเพื่อเลื่อนดู)</span>
          </div>
        )}

        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            *โมดูลอยู่ระหว่างการพัฒนา
          </span>
          <span className="hidden sm:inline font-mono">SNC B9 Connected Architecture</span>
        </div>
      </div>
    </div>
  );
}
