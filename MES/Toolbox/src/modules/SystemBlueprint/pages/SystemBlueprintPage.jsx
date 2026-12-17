import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Layers,
  Search,
  Database,
  Workflow,
  ArrowRight,
  Table,
  ExternalLink,
  Network,
  Activity,
  Compass,
  ChevronDown,
  FileText
} from 'lucide-react';
import { BLUEPRINT_DATA } from '../data/blueprintData';
import NodeCard from '../components/NodeCard';
import NodeDetailDrawer from '../components/NodeDetailDrawer';
import TopologyCanvas from '../components/TopologyCanvas';
import WorldClassRoadmapTab from '../components/WorldClassRoadmapTab';
import Blueprint3DView from '../components/Blueprint3DView';
import FactoryFlowTab from '../components/FactoryFlowTab';
import EcosystemBlueprintCanvas from '../components/EcosystemBlueprintCanvas';

const ENG_SUB_TABS = [
  { id: 'roadmap', label: 'แผนพัฒนา ISA-95/SAP', icon: Compass },
  { id: 'layers', label: 'เมทริกซ์ 5 เลเยอร์ (2D/3D)', icon: Layers },
  { id: 'topology', label: 'ผัง Topology', icon: Network },
  { id: 'pipelines', label: 'เส้นทางข้อมูล', icon: Activity },
  { id: 'catalog', label: 'สารบัญ DB/SP', icon: Database }
];

const ENG_SUB_IDS = ENG_SUB_TABS.map(t => t.id);

function resolveInitialTabs(tabParam) {
  if (tabParam === 'flow') return { main: 'flow', sub: 'roadmap' };
  if (ENG_SUB_IDS.includes(tabParam)) return { main: 'engineering', sub: tabParam };
  return { main: 'ecosystem', sub: 'roadmap' };
}

export default function SystemBlueprintPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = useMemo(() => resolveInitialTabs(searchParams.get('tab')), [searchParams]);

  const [activeTab, setActiveTab] = useState(initial.main);
  const [engSubTab, setEngSubTab] = useState(initial.sub);
  const [selectedDomain, setSelectedDomain] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedNode, setSelectedNode] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [layerViewMode, setLayerViewMode] = useState('2d');
  const [docsMenuOpen, setDocsMenuOpen] = useState(false);
  const docsMenuRef = useRef(null);

  // 250ms debounced search for smooth INP
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Close Docs dropdown on outside click
  useEffect(() => {
    if (!docsMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (docsMenuRef.current && !docsMenuRef.current.contains(e.target)) {
        setDocsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [docsMenuOpen]);

  const handlePrimaryTab = (tabId) => {
    setActiveTab(tabId);
    if (tabId === 'ecosystem') {
      setSearchParams({}, { replace: true });
    } else if (tabId === 'flow') {
      setSearchParams({ tab: 'flow' }, { replace: true });
    } else {
      setSearchParams({ tab: engSubTab }, { replace: true });
    }
  };

  const handleEngSubTab = (subId) => {
    setActiveTab('engineering');
    setEngSubTab(subId);
    setSearchParams({ tab: subId }, { replace: true });
  };

  const handleNodeClick = (node) => {
    setSelectedNode(node);
    setDrawerOpen(true);
  };

  const filteredNodes = useMemo(() => {
    let result = BLUEPRINT_DATA.nodes;
    if (selectedDomain !== 'ALL') {
      result = result.filter(n => n.domain === selectedDomain);
    }
    if (debouncedQuery.trim()) {
      const q = debouncedQuery.toLowerCase();
      result = result.filter(n =>
        n.title.toLowerCase().includes(q) ||
        (n.desc && n.desc.toLowerCase().includes(q)) ||
        (n.protocol && n.protocol.toLowerCase().includes(q)) ||
        (n.tables && n.tables.some(t => t.toLowerCase().includes(q))) ||
        (n.core_tables && n.core_tables.some(t => t.toLowerCase().includes(q))) ||
        (n.targetTables && n.targetTables.some(t => t.toLowerCase().includes(q)))
      );
    }
    return result;
  }, [selectedDomain, debouncedQuery]);

  const nodesByLayer = useMemo(() => {
    const map = {};
    BLUEPRINT_DATA.layers.forEach(l => {
      map[l.id] = [];
    });
    filteredNodes.forEach(node => {
      if (map[node.layer]) {
        map[node.layer].push(node);
      }
    });
    return map;
  }, [filteredNodes]);

  const filteredEdges = useMemo(() => {
    if (!debouncedQuery.trim()) return BLUEPRINT_DATA.edges;
    const q = debouncedQuery.toLowerCase();
    return BLUEPRINT_DATA.edges.filter(e => {
      const fromNode = BLUEPRINT_DATA.nodes.find(n => n.id === e.from);
      const toNode = BLUEPRINT_DATA.nodes.find(n => n.id === e.to);
      return (
        e.label.toLowerCase().includes(q) ||
        (fromNode && fromNode.title.toLowerCase().includes(q)) ||
        (toNode && toNode.title.toLowerCase().includes(q))
      );
    });
  }, [debouncedQuery]);

  const dbNode = BLUEPRINT_DATA.nodes.find(n => n.id === 'db_sql_server');

  return (
    <div className="w-full space-y-3">
      {/* 1. Single-Row Slim Command Header (High-Density Workspace) */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        {/* Title + Inline Neutral Specs */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white shrink-0">
            <Network className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                System Blueprint
              </h1>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums hidden sm:inline">
                {BLUEPRINT_DATA.nodes.length} โหนด · {BLUEPRINT_DATA.layers.length} เลเยอร์ · {dbNode?.core_tables?.length || 50}+ ตาราง
              </span>
            </div>
          </div>
        </div>

        {/* Center: 3 Primary Workspace Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => handlePrimaryTab('ecosystem')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'ecosystem'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Network className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            แผนผังโครงสร้างระบบ
          </button>

          <button
            type="button"
            onClick={() => handlePrimaryTab('flow')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'flow'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Workflow className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            เส้นทางงาน End-to-End
          </button>

          <button
            type="button"
            onClick={() => handlePrimaryTab('engineering')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'engineering'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            เจาะลึก &amp; แผนพัฒนา
          </button>
        </div>

        {/* Right: Search + Docs Dropdown */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {activeTab !== 'flow' && (
            <div className="relative flex-1 sm:w-52">
              <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="ค้นหาโมดูล, ตาราง, โปรโตคอล..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          )}

          <div className="relative" ref={docsMenuRef}>
            <button
              type="button"
              onClick={() => setDocsMenuOpen(prev => !prev)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>เอกสาร</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {docsMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1.5 z-30 text-xs">
                <a
                  href="https://github.com/Scyst/MES/blob/main/MES/docs/blueprint/MES_SYSTEM_BLUEPRINT.md"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setDocsMenuOpen(false)}
                  className="px-3 py-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <span>คู่มือพิมพ์เขียว (Markdown)</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
                <a
                  href="https://github.com/Scyst/MES/blob/main/MES/docs/blueprint/blueprint_graph.json"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setDocsMenuOpen(false)}
                  className="px-3 py-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <span>โครงสร้างระบบ JSON Schema</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. PRIMARY TAB 1: Interactive Full-System Ecosystem Canvas */}
      {activeTab === 'ecosystem' && (
        <EcosystemBlueprintCanvas
          nodes={BLUEPRINT_DATA.nodes}
          onNodeClick={handleNodeClick}
          searchQuery={debouncedQuery}
        />
      )}

      {/* 3. PRIMARY TAB 2: End-to-End Factory Flow */}
      {activeTab === 'flow' && <FactoryFlowTab />}

      {/* 4. PRIMARY TAB 3: Deep Engineering Inspection & Roadmap */}
      {activeTab === 'engineering' && (
        <div className="space-y-3">
          {/* Compact Sub-View Segmented Strip + Domain Filter (when applicable) */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
              {ENG_SUB_TABS.map(sub => {
                const SubIcon = sub.icon;
                const active = engSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleEngSubTab(sub.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <SubIcon className="w-3.5 h-3.5" />
                    {sub.label}
                  </button>
                );
              })}
            </div>

            {engSubTab !== 'roadmap' && engSubTab !== 'catalog' && engSubTab !== 'pipelines' && (
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedDomain('ALL')}
                  className={`px-2 py-1 text-[11px] rounded-md font-medium whitespace-nowrap cursor-pointer ${
                    selectedDomain === 'ALL'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  ทั้งหมด
                </button>
                {BLUEPRINT_DATA.domains.map(d => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDomain(d.id)}
                    className={`px-2 py-1 text-[11px] rounded-md font-medium whitespace-nowrap cursor-pointer ${
                      selectedDomain === d.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {d.name_th.split('(')[0].trim()}
                  </button>
                ))}
              </div>
            )}
          </div>

          {engSubTab === 'roadmap' && <WorldClassRoadmapTab />}

          {engSubTab === 'topology' && (
            <TopologyCanvas
              nodes={filteredNodes}
              edges={BLUEPRINT_DATA.edges}
              onNodeClick={handleNodeClick}
              selectedDomain={selectedDomain}
            />
          )}

          {engSubTab === 'layers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-end">
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setLayerViewMode('2d')}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      layerViewMode === '2d'
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    เมทริกซ์ 2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayerViewMode('3d')}
                    className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      layerViewMode === '3d'
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    สถาปัตยกรรม 3D
                  </button>
                </div>
              </div>

              {layerViewMode === '3d' ? (
                <Blueprint3DView
                  layers={BLUEPRINT_DATA.layers}
                  nodesByLayer={nodesByLayer}
                  onNodeClick={handleNodeClick}
                />
              ) : (
                <div className="space-y-5">
                  {BLUEPRINT_DATA.layers.map(layer => {
                    const layerNodes = nodesByLayer[layer.id] || [];
                    if (layerNodes.length === 0 && (selectedDomain !== 'ALL' || debouncedQuery)) return null;

                    return (
                      <div
                        key={layer.id}
                        className="bg-slate-50/50 dark:bg-slate-950/40 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80"
                      >
                        <div className="flex items-center justify-between mb-3.5">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: layer.color }}
                            />
                            <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white uppercase tracking-wider">
                              {layer.id.replace(/^[L0-9]+_/, '')} — {layer.name_th}
                            </h3>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal hidden sm:inline">
                              ({layer.name_en})
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 tabular-nums">
                            {layerNodes.length} โหนด
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                          {layerNodes.map(node => (
                            <NodeCard
                              key={node.id}
                              node={node}
                              onClick={handleNodeClick}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {engSubTab === 'pipelines' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    การไหลของข้อมูลระหว่างเลเยอร์ (Data Pipelines &amp; Integrations)
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    แสดงทิศทางการส่งข้อมูลจากเซนเซอร์ IoT, SAP ERP, ฐานข้อมูล และแอปพลิเคชัน
                  </p>
                </div>
                <span className="text-xs font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800 tabular-nums">
                  {filteredEdges.length} รายการ
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredEdges.map((edge, idx) => {
                  const fromNode = BLUEPRINT_DATA.nodes.find(n => n.id === edge.from);
                  const toNode = BLUEPRINT_DATA.nodes.find(n => n.id === edge.to);

                  return (
                    <div
                      key={idx}
                      className="p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex flex-col md:flex-row items-start md:items-center justify-between gap-3"
                    >
                      <div
                        onClick={() => fromNode && handleNodeClick(fromNode)}
                        className="flex-1 min-w-[200px] cursor-pointer group"
                      >
                        <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">แหล่งข้อมูลต้นทาง (Source)</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                          {fromNode?.title || edge.from}
                        </span>
                        <span className="text-[10px] text-slate-400 block font-mono">{fromNode?.layer}</span>
                      </div>

                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 self-stretch md:self-auto justify-center">
                        <span className="font-semibold text-[11px] text-blue-800 dark:text-blue-300 text-center">
                          {edge.label}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      </div>

                      <div
                        onClick={() => toNode && handleNodeClick(toNode)}
                        className="flex-1 min-w-[200px] cursor-pointer group md:text-right"
                      >
                        <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">ปลายทางรับข้อมูล (Target)</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                          {toNode?.title || edge.to}
                        </span>
                        <span className="text-[10px] text-slate-400 block font-mono">{toNode?.layer}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {engSubTab === 'catalog' && dbNode && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs p-4 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Table className="w-4 h-4 text-emerald-600" />
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums">
                      ตารางฐานข้อมูลหลักใน IIOT_TOOLBOX ({dbNode.core_tables.length} ตาราง)
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono">SQL Server 2016</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {dbNode.core_tables.map(tbl => {
                    const usingModules = BLUEPRINT_DATA.nodes.filter(n => n.tables && n.tables.includes(tbl));

                    return (
                      <div
                        key={tbl}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-emerald-300 transition-colors"
                      >
                        <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 block">
                          dbo.{tbl}
                        </span>
                        {usingModules.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {usingModules.map(m => (
                              <span
                                key={m.id}
                                onClick={() => handleNodeClick(m)}
                                className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer hover:text-blue-600"
                              >
                                {m.title.split(' ')[0]}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs p-4 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Workflow className="w-4 h-4 text-purple-600" />
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums">
                      Stored Procedures ({dbNode.stored_procedures.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-500">Atomic Logic</span>
                </div>

                <div className="space-y-2">
                  {dbNode.stored_procedures.map(sp => (
                    <div
                      key={sp}
                      className="p-2.5 rounded-lg border border-purple-100 dark:border-purple-900/50 bg-purple-50/40 dark:bg-purple-950/20"
                    >
                      <span className="font-mono text-xs font-bold text-purple-800 dark:text-purple-300 block truncate">
                        dbo.{sp}
                      </span>
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        T-SQL Transaction Procedure
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Node Detail Drawer */}
      <NodeDetailDrawer
        node={selectedNode}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSelectNode={handleNodeClick}
        allNodes={BLUEPRINT_DATA.nodes}
        edges={BLUEPRINT_DATA.edges}
      />
    </div>
  );
}
