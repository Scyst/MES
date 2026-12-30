import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home, Activity, ShoppingCart, Truck, Bus, Calendar, FolderOpen,
  ChevronDown, ChevronRight, Package, ListOrdered,
  Printer, ScanLine, Wrench, Store, Box, Warehouse, Inbox,
  Camera, Settings, Users, User, Zap, Heart, Search, FlaskConical,
  Grid, Factory, ShieldCheck, Briefcase, X, GraduationCap, Network, MapPin, FileText, BarChart3, Video,
  CheckCircle2, Award, CalendarDays, Layers, DollarSign, BookOpen, Cpu
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { hasCentralWarehouseAccess, hasWarehouseViewAccess } from '../utils/storeAccess';
import { audit5sApi } from '../services/manpowerApi';

const HOME_ITEM = { name: 'หน้าหลัก (TOOLBOX OS)', icon: Home, to: '/' };

export const MENU_DATA = [
  {
    title: 'GENERAL',
    sectionIcon: Grid,
    items: [
      { name: 'My Profile (โปรไฟล์ & 4D)', icon: User, to: '/profile' },
      { name: 'MES Learning Hub (ศูนย์เรียนรู้)', icon: GraduationCap, to: '/learning' },
      { name: 'Daily Log (สมุดบันทึกกะ)', icon: FolderOpen, to: '/daily-log' },
      { name: 'OEE Dashboard', icon: Activity, to: '/oee' },
      { name: 'Material Request (เบิกพัสดุ)', icon: ShoppingCart, to: '/requisition' },
      { name: 'Forklift Command & Map (โฟล์คลิฟท์)', icon: Truck, to: '/forklift' },
      { name: 'Shuttle Bus (รถรับ-ส่ง)', icon: Bus, to: '/transport' },
      { name: 'Team Planner (แผนงานทีม)', icon: Calendar, to: '/planner' },
      { name: 'Document Center (ศูนย์เอกสาร)', icon: FolderOpen, to: '/documents' },
    ]
  },
  {
    title: 'PRODUCTION',
    sectionIcon: Factory,
    items: [
      { name: 'Production & Inventory', icon: Package, to: '/production' },
      { name: 'Live Job Queue', icon: ListOrdered, to: '/production?tab=queue' },
      { name: 'Tag Printer (WIP/FG)', icon: Printer, to: '/production?tab=printer' },
      { name: 'Scan Barcode', icon: ScanLine, to: '/scan-barcode' },
      { name: 'บันทึกเคมีสี (Paint Chem)', icon: FlaskConical, to: '/paint-chem' },
    ]
  },
  {
    title: 'WAREHOUSE & LOGISTICS',
    sectionIcon: Warehouse,
    items: [
      { name: 'Store Management (คลังสินค้า)', icon: Store, to: '/store', checkAccess: hasWarehouseViewAccess },
      { name: 'Visual Cycle Count (ตรวจนับ)', icon: MapPin, to: '/store?tab=cycle-count', checkAccess: hasCentralWarehouseAccess },
      { name: 'Inbound Hub (SCM-Store)', icon: Inbox, to: '/inbound-hub', checkAccess: hasCentralWarehouseAccess },
      { name: 'Store KDS & Issue (จ่ายพัสดุ)', icon: Warehouse, to: '/store?tab=kds', checkAccess: hasCentralWarehouseAccess },
      { name: 'RM Receiving & Tag (รับเข้า)', icon: Inbox, to: '/store?tab=receiving', checkAccess: hasCentralWarehouseAccess },
      { name: 'Scrap & Replacement (เบิกของเสีย)', icon: Box, to: '/store?tab=scrap', checkAccess: hasCentralWarehouseAccess },
      { name: 'Freight FleetLog (บัญชีเที่ยวรถ)', icon: Truck, to: '/fleet-log' },
      { name: 'Loading Report (C-TPAT)', icon: Truck, to: '/loading-report' },
      { name: 'C-TPAT Doc Tracking', icon: MapPin, to: '/loading-report?tab=tracking' },
      { name: 'Area Access Log (เข้า-ออกพื้นที่)', icon: ShieldCheck, to: '/area-access' },
      { name: 'CCTV Downloader', icon: Video, to: '/cctv-downloader' },
    ]
  },
  {
    title: 'QUALITY & MT',
    sectionIcon: ShieldCheck,
    items: [
      { name: 'iQMS (Quality)', icon: ShieldCheck, to: '/qms' },
      { name: 'IQS Inspection', icon: CheckCircle2, to: '/iqs' },
      { name: 'QM Hold Release (321/551)', icon: ShieldCheck, to: '/qms?tab=qm_hold' },
      { name: 'Accessories Inspection', icon: Camera, to: '/accessories-inspection' },
      { name: 'PE Enterprise (ซ่อมบำรุง)', icon: Wrench, to: '/pe' },
      { name: 'PE Stop Request (แจ้งซ่อม)', icon: Activity, to: '/pe/request' },
      { name: 'PE Tech Mobile (สำหรับช่าง)', icon: ScanLine, to: '/pe/tech' },
      { name: 'Digital Twin 3D (Beta)', icon: Layers, to: '/digital-twin' },
    ]
  },
  {
    title: 'MANAGEMENT',
    sectionIcon: Briefcase,
    items: [
      { name: 'Management Dashboard', icon: Activity, to: '/management' },
      { name: 'Daily P&L (งบกำไรขาดทุน)', icon: BarChart3, to: '/daily-pl' },
      { name: 'Manpower (กำลังคน & พนักงาน)', icon: Users, to: '/manpower', roles: ['creator', 'admin', 'manager', 'supervisor'] },
      { name: 'Grading 4D & Skill Matrix', icon: Award, to: '/manpower/grading', roles: ['creator', 'admin', 'manager', 'supervisor'] },
      { name: 'ตรวจประเมิน 5ส (5S Audit)', icon: CheckCircle2, to: '/audit-5s', checkAccess: (u, ctx) => ctx?.is5sEligible },
      { name: 'Daily Command Center (ประชุมแผน)', icon: ListOrdered, to: '/planning' },
      { name: 'Utility & Energy (พลังงาน)', icon: Zap, to: '/utility' },
      { name: 'Mood Insight Report', icon: Heart, to: '/mood-report' },
      { name: 'Sales Tracking', icon: Truck, to: '/sales' },
      { name: 'Shipping Loading', icon: Truck, to: '/sales?tab=shipping' },
      { name: 'Auto Invoice & Packing List', icon: FileText, to: '/auto-invoice' },
    ]
  },
  {
    title: 'SYSTEM ADMIN',
    sectionIcon: Settings,
    items: [
      { name: 'System Settings', icon: Settings, to: '/system-settings' },
      { name: 'Holiday Calendar (ปฏิทินวันหยุด & OT)', icon: CalendarDays, to: '/system-settings?tab=holidays' },
      { name: 'User Manager', icon: Users, to: '/admin/users' },
      { name: 'System Blueprint (ผังระบบ)', icon: Network, to: '/blueprint' },
      { name: 'AI Knowledge Center (เทรน AI)', icon: BookOpen, to: '/ai-knowledge-center' },
      { name: 'Local LLM Monitor', icon: Cpu, href: 'http://10.1.8.207:3100', external: true, newTab: true },
    ]
  }
];

/**
 * International Standard (SAP S/4HANA & ISA-95 10-Domain) grouping view.
 */
export const ISA95_MENU_DATA = [
  {
    title: 'PP · PRODUCTION & PLAN',
    sectionIcon: Factory,
    items: [
      { name: 'Production & Inventory', icon: Package, to: '/production' },
      { name: 'Live Job Queue', icon: ListOrdered, to: '/production?tab=queue' },
      { name: 'Tag Printer (WIP/FG)', icon: Printer, to: '/production?tab=printer' },
      { name: 'Scan Barcode', icon: ScanLine, to: '/scan-barcode' },
      { name: 'OEE Dashboard', icon: Activity, to: '/oee' },
      { name: 'Daily Command Center (ประชุมแผน)', icon: ListOrdered, to: '/planning' },
      { name: 'Daily Log (สมุดบันทึกกะ)', icon: FolderOpen, to: '/daily-log' },
      { name: 'บันทึกเคมีสี (Paint Chem)', icon: FlaskConical, to: '/paint-chem' },
    ]
  },
  {
    title: 'MM · WAREHOUSE & EWM',
    sectionIcon: Warehouse,
    items: [
      { name: 'Store Management (คลังสินค้า)', icon: Store, to: '/store', checkAccess: hasWarehouseViewAccess },
      { name: 'Visual Cycle Count (ตรวจนับ)', icon: MapPin, to: '/store?tab=cycle-count', checkAccess: hasCentralWarehouseAccess },
      { name: 'Inbound Hub (SCM-Store)', icon: Inbox, to: '/inbound-hub', checkAccess: hasCentralWarehouseAccess },
      { name: 'Store KDS & Issue (จ่ายพัสดุ)', icon: Warehouse, to: '/store?tab=kds', checkAccess: hasCentralWarehouseAccess },
      { name: 'RM Receiving & Tag (รับเข้า)', icon: Inbox, to: '/store?tab=receiving', checkAccess: hasCentralWarehouseAccess },
      { name: 'Scrap & Replacement (เบิกของเสีย)', icon: Box, to: '/store?tab=scrap', checkAccess: hasCentralWarehouseAccess },
      { name: 'Material Request (เบิกพัสดุ)', icon: ShoppingCart, to: '/requisition' },
      { name: 'Forklift Command & Map', icon: Truck, to: '/forklift' },
    ]
  },
  {
    title: 'CO/FI · COST & FINANCE',
    sectionIcon: DollarSign,
    items: [
      { name: 'Management Dashboard', icon: Activity, to: '/management' },
      { name: 'Daily P&L (งบกำไรขาดทุน)', icon: BarChart3, to: '/daily-pl' },
      { name: 'Auto Invoice & Packing List', icon: FileText, to: '/auto-invoice' },
    ]
  },
  {
    title: 'QM · QUALITY & DOCS',
    sectionIcon: ShieldCheck,
    items: [
      { name: 'iQMS (Quality)', icon: ShieldCheck, to: '/qms' },
      { name: 'IQS Inspection', icon: CheckCircle2, to: '/iqs' },
      { name: 'QM Hold Release (321/551)', icon: ShieldCheck, to: '/qms?tab=qm_hold' },
      { name: 'Accessories Inspection', icon: Camera, to: '/accessories-inspection' },
      { name: 'Document Center (ISO Docs)', icon: FolderOpen, to: '/documents' },
      { name: 'ตรวจประเมิน 5ส (5S Audit)', icon: CheckCircle2, to: '/audit-5s', checkAccess: (u, ctx) => ctx?.is5sEligible },
    ]
  },
  {
    title: 'PM · MAINTENANCE & IIOT',
    sectionIcon: Wrench,
    items: [
      { name: 'PE Enterprise (ซ่อมบำรุง)', icon: Wrench, to: '/pe' },
      { name: 'PE Stop Request (แจ้งซ่อม)', icon: Activity, to: '/pe/request' },
      { name: 'PE Tech Mobile (สำหรับช่าง)', icon: ScanLine, to: '/pe/tech' },
      { name: 'Digital Twin 3D (Beta)', icon: Layers, to: '/digital-twin' },
    ]
  },
  {
    title: 'SD/TM · SALES & LOGISTICS',
    sectionIcon: Truck,
    items: [
      { name: 'Sales Tracking', icon: Truck, to: '/sales' },
      { name: 'Shipping Loading', icon: Truck, to: '/sales?tab=shipping' },
      { name: 'Loading Report (C-TPAT)', icon: Truck, to: '/loading-report' },
      { name: 'C-TPAT Doc Tracking', icon: MapPin, to: '/loading-report?tab=tracking' },
      { name: 'Freight FleetLog (บัญชีเที่ยวรถ)', icon: Truck, to: '/fleet-log' },
      { name: 'Shuttle Bus (รถรับ-ส่ง)', icon: Bus, to: '/transport' },
    ]
  },
  {
    title: 'HCM/EHS · PEOPLE & SAFETY',
    sectionIcon: Users,
    items: [
      { name: 'Manpower (กำลังคน & พนักงาน)', icon: Users, to: '/manpower', roles: ['creator', 'admin', 'manager', 'supervisor'] },
      { name: 'Grading 4D & Skill Matrix', icon: Award, to: '/manpower/grading', roles: ['creator', 'admin', 'manager', 'supervisor'] },
      { name: 'MES Learning Hub (ศูนย์เรียนรู้)', icon: GraduationCap, to: '/learning' },
      { name: 'Team Planner (แผนงานทีม)', icon: Calendar, to: '/planner' },
      { name: 'My Profile (โปรไฟล์ & 4D)', icon: User, to: '/profile' },
      { name: 'Mood Insight Report', icon: Heart, to: '/mood-report' },
      { name: 'Area Access Log (เข้า-ออกพื้นที่)', icon: ShieldCheck, to: '/area-access' },
      { name: 'CCTV Downloader', icon: Video, to: '/cctv-downloader' },
    ]
  },
  {
    title: 'ESG · ENERGY & UTILITY',
    sectionIcon: Zap,
    items: [
      { name: 'Utility & Energy (พลังงาน)', icon: Zap, to: '/utility' },
    ]
  },
  {
    title: 'MDM/GRC · CORE & ADMIN',
    sectionIcon: Settings,
    isAdminSection: true,
    items: [
      { name: 'System Settings', icon: Settings, to: '/system-settings' },
      { name: 'Holiday Calendar (ปฏิทินวันหยุด & OT)', icon: CalendarDays, to: '/system-settings?tab=holidays' },
      { name: 'User Manager', icon: Users, to: '/admin/users' },
      { name: 'System Blueprint (ผังระบบ)', icon: Network, to: '/blueprint' },
      { name: 'AI Knowledge Center (เทรน AI)', icon: BookOpen, to: '/ai-knowledge-center' },
      { name: 'Local LLM Monitor', icon: Cpu, href: 'http://10.1.8.207:3100', external: true, newTab: true },
    ]
  }
];

export default function DesktopSidebar({ isMobileOpen = false, onCloseMobile }) {
  const { user } = useAuth();
  const [navMode, setNavMode] = useState(() => {
    try {
      return localStorage.getItem('mes_sidebar_view_mode') === 'isa95' ? 'isa95' : 'operational';
    } catch {
      return 'operational';
    }
  });
  const [expanded, setExpanded] = useState({
    GENERAL: true,
    PRODUCTION: true,
    'PP · PRODUCTION & PLAN': true,
    'MM · WAREHOUSE & EWM': true,
  });
  const [search, setSearch] = useState('');
  const [is5sCommittee, setIs5sCommittee] = useState(false);
  const location = useLocation();

  useEffect(() => {
    try {
      localStorage.setItem('mes_sidebar_view_mode', navMode);
    } catch {
      // ignore storage errors
    }
  }, [navMode]);

  useEffect(() => {
    const handleExternalNavMode = (e) => {
      if (e?.detail === 'isa95' || e?.detail === 'operational') {
        setNavMode(e.detail);
      }
    };
    window.addEventListener('mesNavModeChanged', handleExternalNavMode);
    return () => window.removeEventListener('mesNavModeChanged', handleExternalNavMode);
  }, []);

  const handleSetNavMode = (mode) => {
    setNavMode(mode);
    window.dispatchEvent(new CustomEvent('mesNavModeChanged', { detail: mode }));
  };

  useEffect(() => {
    if (!user?.id) {
      setIs5sCommittee(false);
      return;
    }
    let cancelled = false;
    audit5sApi.getMyAssignments('')
      .then((res) => {
        if (!cancelled) {
          setIs5sCommittee(Boolean(res?.data?.is_committee_member));
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.emp_id]);

  const toggleSection = (title) => {
    setExpanded((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const isRouteActive = (targetTo) => {
    if (!targetTo) return false;
    if (targetTo.includes('?')) {
      return `${location.pathname}${location.search}` === targetTo;
    }
    if (targetTo === '/') {
      return location.pathname === '/' || location.pathname === '/iot-toolbox/sandbox-b9/Toolbox/';
    }
    return location.pathname === targetTo && !location.search;
  };

  const activeMenuData = navMode === 'isa95' ? ISA95_MENU_DATA : MENU_DATA;

  const renderPinnedHome = (isMobileDrawer = false) => {
    const active = isRouteActive('/');
    return (
      <div className="px-2 pt-2 pb-1.5 border-b border-slate-100 dark:border-slate-700/80">
        <Link
          to="/"
          onClick={() => {
            if (isMobileDrawer && onCloseMobile) onCloseMobile();
          }}
          className={`flex items-center h-10 px-3 rounded-xl text-sm font-bold transition-colors ${
            active
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/70 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-700'
          }`}
        >
          <div className="min-w-[20px] flex items-center justify-center shrink-0">
            <Home size={19} className={active ? 'text-white' : 'text-blue-600 dark:text-blue-400'} />
          </div>
          <span
            className={`ml-3 truncate whitespace-nowrap ${
              isMobileDrawer ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 transition-opacity duration-200'
            }`}
          >
            {HOME_ITEM.name}
          </span>
        </Link>
      </div>
    );
  };

  const renderViewModeToggle = (isMobileDrawer = false) => (
    <div
      className={`px-2.5 pt-2 pb-1 ${
        isMobileDrawer
          ? 'block'
          : 'hidden group-hover:block'
      }`}
    >
      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => handleSetNavMode('operational')}
          className={`flex-1 py-1 px-2 rounded-md transition-all cursor-pointer truncate ${
            navMode === 'operational'
              ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
          title="จัดกลุ่มตามลักษณะการใช้งานหน้างาน"
        >
          การใช้งาน
        </button>
        <button
          type="button"
          onClick={() => handleSetNavMode('isa95')}
          className={`flex-1 py-1 px-2 rounded-md transition-all cursor-pointer inline-flex items-center justify-center gap-1 truncate ${
            navMode === 'isa95'
              ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
          title="จัดกลุ่มตามมาตรฐานสากล SAP S/4HANA & ISA-95"
        >
          <Layers size={11} className="shrink-0" />
          <span>สากล ISA-95</span>
        </button>
      </div>
    </div>
  );

  const renderMenuSections = (isMobileDrawer = false) => {
    const isTrainee = user?.role === 'trainee' || user?.account_type === 'trainee';
    const isSystemAdmin =
      user?.role === 'admin' ||
      user?.role === 'creator' ||
      user?.permissions?.includes('manage_users') ||
      user?.permissions?.includes('manage_settings');
    const userRole = String(user?.role || '').toLowerCase();
    const is5sEligible = ['creator', 'admin', 'manager', 'supervisor'].includes(userRole) || is5sCommittee;

    return activeMenuData.map((section, sIdx) => {
      if (isTrainee && !['GENERAL', 'HCM/EHS · PEOPLE & SAFETY'].includes(section.title)) return null;
      if ((section.title === 'SYSTEM ADMIN' || section.isAdminSection) && !isSystemAdmin) return null;

      const userPermissions = Array.isArray(user?.permissions) ? user.permissions : [];

      const filteredItems = section.items.filter((item) => {
        if (isTrainee && !['My Profile (โปรไฟล์ & 4D)', 'MES Learning Hub (ศูนย์เรียนรู้)'].includes(item.name)) {
          return false;
        }
        if (typeof item.checkAccess === 'function') {
          if (!item.checkAccess(user, { is5sEligible })) return false;
        } else if (item.roles || item.permission) {
          const allowedByRole = item.roles ? item.roles.includes(userRole) : false;
          const allowedByPerm = item.permission ? userPermissions.includes(item.permission) : false;
          if (!allowedByRole && !allowedByPerm) return false;
        }
        return item.name.toLowerCase().includes(search.toLowerCase());
      });
      if (filteredItems.length === 0) return null;

      const isExpanded = expanded[section.title] || search !== '';

      return (
        <div key={`${navMode}-${sIdx}`} className="mb-1.5">
          <button
            type="button"
            onClick={() => toggleSection(section.title)}
            className="w-[calc(100%-16px)] mx-2 my-1 flex items-center px-3 py-2 rounded-lg text-[11px] font-extrabold tracking-wider uppercase text-slate-800 dark:text-slate-100 bg-slate-100/95 dark:bg-slate-800/95 border-l-[3px] border-blue-600/80 dark:border-blue-400/80 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 transition-colors cursor-pointer"
          >
            <div className="min-w-[20px] flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              {section.sectionIcon && <section.sectionIcon size={15} />}
            </div>
            <span
              className={`ml-3 truncate whitespace-nowrap flex-1 text-left ${
                isMobileDrawer ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 transition-opacity duration-200'
              }`}
            >
              {section.title}
            </span>
            <div
              className={`text-slate-400 ${
                isMobileDrawer ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 transition-opacity duration-200'
              }`}
            >
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </div>
          </button>

          {isExpanded && (
            <div className="mt-1 space-y-0.5 px-2">
              {filteredItems.map((item, iIdx) => {
                const Icon = item.icon;
                if (item.external) {
                  return (
                    <a
                      key={iIdx}
                      href={item.href}
                      target={item.newTab ? '_blank' : undefined}
                      rel={item.newTab ? 'noopener noreferrer' : undefined}
                      onClick={() => {
                        if (isMobileDrawer && onCloseMobile) onCloseMobile();
                      }}
                      className="flex items-center px-3 py-2 text-[13px] rounded-lg transition-colors text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                    >
                      <div className="min-w-[20px] flex items-center justify-center shrink-0">
                        <Icon
                          size={18}
                          className="text-slate-400 dark:text-slate-500 transition-colors"
                        />
                      </div>
                      <span
                        className={`ml-3 truncate whitespace-nowrap ${
                          isMobileDrawer
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100 transition-opacity duration-200'
                        }`}
                      >
                        {item.name}
                      </span>
                    </a>
                  );
                }

                const isActive = isRouteActive(item.to);

                return (
                  <Link
                    key={iIdx}
                    to={item.to}
                    onClick={() => {
                      if (isMobileDrawer && onCloseMobile) onCloseMobile();
                    }}
                    className={`flex items-center px-3 py-2 text-[13px] rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="min-w-[20px] flex items-center justify-center shrink-0">
                      <Icon
                        size={18}
                        className={`${
                          isActive
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-500'
                        } transition-colors`}
                      />
                    </div>
                    <span
                      className={`ml-3 truncate whitespace-nowrap ${
                        isMobileDrawer
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 transition-opacity duration-200'
                      }`}
                    >
                      {item.name}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <>
      {/* Desktop Collapsed Spacer + Expand-on-Hover Sidebar */}
      <div className="hidden md:block w-16 h-full flex-shrink-0 z-10" />
      <aside className="absolute top-0 left-0 hidden md:flex flex-col w-16 hover:w-64 h-full bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 shadow-lg z-30 transition-all duration-300 group overflow-hidden">
        {/* Fixed-Height Search Header (identical height 60px collapsed & expanded — zero vertical jump) */}
        <div className="h-[60px] px-3 border-b border-gray-100 dark:border-gray-700 flex items-center shrink-0">
          <div className="relative w-full h-10 flex items-center justify-center group-hover:justify-start rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 focus-within:ring-2 focus-within:ring-blue-500 transition-all">
            <Search
              className="text-gray-400 shrink-0 pointer-events-none group-hover:ml-3"
              size={18}
            />
            <input
              type="text"
              placeholder="ค้นหาเมนู..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-0 group-hover:w-full pl-0 group-hover:pl-2.5 pr-0 group-hover:pr-3 h-full text-sm bg-transparent border-0 focus:outline-none text-gray-800 dark:text-gray-100 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            />
          </div>
        </div>

        {/* Pinned Home Link Outside Sections */}
        {renderPinnedHome(false)}

        {/* View Mode Switcher (Operational vs ISA-95) */}
        {renderViewModeToggle(false)}

        <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar py-1.5">
          {renderMenuSections(false)}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 shadow-2xl z-10 flex flex-col">
            <div className="h-[60px] px-3 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between gap-2 shrink-0">
              <div className="relative flex-1 h-10 flex items-center rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 focus-within:ring-2 focus-within:ring-blue-500">
                <Search className="text-gray-400 ml-3 shrink-0" size={18} />
                <input
                  type="text"
                  placeholder="ค้นหาเมนู..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-2.5 pr-3 h-full text-sm bg-transparent border-0 focus:outline-none text-gray-800 dark:text-gray-100"
                />
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                aria-label="ปิดเมนู"
              >
                <X size={20} />
              </button>
            </div>
            {renderPinnedHome(true)}
            {renderViewModeToggle(true)}
            <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar py-1.5">
              {renderMenuSections(true)}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
