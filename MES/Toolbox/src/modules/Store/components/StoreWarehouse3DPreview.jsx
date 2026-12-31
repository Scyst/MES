import React, { useMemo, useState } from 'react';
import { Boxes, ClipboardCheck, MapPin } from 'lucide-react';
import StoreWarehouse3DCanvas from './StoreWarehouse3DCanvas';

// Mock Building B10 Store locations matching the user's real sketch:
// - Double-deep racks A1-A6..F1-F6 (6 bays x 3 tiers x 2 pallets front-back)
// - West 4-bay rack G1-G4
// - Hand-reach 3-tier shelves R-8..R-10 next to Restroom
const MOCK_B10_LOCATIONS = [
  ...['A', 'B', 'C', 'D', 'E', 'F'].flatMap((row, rIdx) =>
    Array.from({ length: 6 }, (_, i) => {
      const n = i + 1;
      const done = (rIdx === 0 && n <= 4) || (rIdx === 1 && n <= 3) || (rIdx === 2 && n <= 6) || (rIdx === 3 && n <= 2);
      const inProg = (rIdx === 0 && n === 5) || (rIdx === 1 && n === 4) || (rIdx === 4 && n === 2);
      return {
        location_id: (rIdx + 1) * 100 + n,
        location_name: `${row}${n}`,
        zone_name: `Rack ${row}`,
        session_status: done ? 'COMPLETED' : inProg ? 'IN_PROGRESS' : 'PENDING',
        recount_needed_count: (row === 'A' && n === 2) || (row === 'D' && n === 5) ? 2 : 0,
        skuCount: (rIdx + n) % 7 === 0 ? 0 : 4 + ((rIdx * 3 + n) % 8),
        hasLowStock: (row === 'B' && n === 3) || (row === 'E' && n === 4),
      };
    })
  ),
  ...Array.from({ length: 6 }, (_, i) => ({
    location_id: 700 + i + 1,
    location_name: `G${i + 1}`,
    zone_name: 'Rack G',
    session_status: i < 3 ? 'COMPLETED' : i === 3 ? 'IN_PROGRESS' : 'PENDING',
    recount_needed_count: 0,
    skuCount: 3 + i,
    hasLowStock: i === 2,
  })),
  ...['R-8', 'R-9', 'R-10'].map((name, i) => ({
    location_id: 800 + i + 1,
    location_name: name,
    zone_name: 'วางของใช้เบ็ดเตล็ด',
    session_status: i === 0 ? 'COMPLETED' : i === 1 ? 'IN_PROGRESS' : 'PENDING',
    recount_needed_count: 0,
    skuCount: 6 + i * 2,
    hasLowStock: i === 2,
  })),
];

export default function StoreWarehouse3DPreview() {
  const [mode, setMode] = useState('cycle-count');
  const [selectedLoc, setSelectedLoc] = useState(null);

  const stats = useMemo(() => {
    const done = MOCK_B10_LOCATIONS.filter((l) => l.session_status === 'COMPLETED').length;
    const inProg = MOCK_B10_LOCATIONS.filter((l) => l.session_status === 'IN_PROGRESS').length;
    const recount = MOCK_B10_LOCATIONS.filter((l) => l.recount_needed_count > 0).length;
    const low = MOCK_B10_LOCATIONS.filter((l) => l.hasLowStock).length;
    return { total: MOCK_B10_LOCATIONS.length, done, inProg, recount, low };
  }, []);

  return (
    <div className="flex h-screen w-full flex-col gap-3 overflow-hidden bg-slate-100 p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-black text-slate-900">Building B10 · Store & Warehouse 3D</h1>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                DEV PREVIEW · {stats.total} Locations (A–G 6×3×2)
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              กริดเสา 18 ช่อง (~180m เทียบ B9) · ประตูตรง B9 · รั้วลวด Warehouse · ทางชันแลมป์โหลด · Rack คู่ A–G (6×3×2) + R-8..R-10
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('cycle-count')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              mode === 'cycle-count' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>แผนผังตรวจนับ (Cycle Count)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('onhand')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              mode === 'onhand' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>สต็อกคงเหลือ (Onhand)</span>
          </button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <StoreWarehouse3DCanvas
          locations={MOCK_B10_LOCATIONS}
          mode={mode}
          selectedLocationId={selectedLoc?.location_id || null}
          onSelectLocation={(loc) => setSelectedLoc(loc && selectedLoc?.location_id === loc.location_id ? null : loc)}
          onPrimaryAction={(loc) => alert(`Demo: เปิดใช้งาน ${mode === 'cycle-count' ? 'เริ่มตรวจนับ' : 'กรองสต็อก'} ที่คลัง ${loc.location_name}`)}
          primaryActionLabel={mode === 'cycle-count' ? 'เริ่มตรวจนับคลังนี้' : 'กรองสต็อกคลังนี้'}
          heightClass="h-full"
        />
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-[11px] text-slate-600">
        <div>
          ทั้งหมด <span className="font-bold text-slate-900">{stats.total}</span> คลัง · เสร็จแล้ว{' '}
          <span className="font-bold text-emerald-600">{stats.done}</span> · กำลังเช็ค{' '}
          <span className="font-bold text-amber-600">{stats.inProg}</span> · นับซ้ำ{' '}
          <span className="font-bold text-rose-600">{stats.recount}</span> · ใกล้หมด{' '}
          <span className="font-bold text-amber-600">{stats.low}</span>
        </div>
        <div className="text-[10.5px] text-slate-400">ลากหมุน · ซูมล้อเมาส์ · ดับเบิลคลิกรีเซ็ต · กด "ภาพรวม B10" เพื่อดูเต็มอาคาร</div>
      </footer>
    </div>
  );
}
