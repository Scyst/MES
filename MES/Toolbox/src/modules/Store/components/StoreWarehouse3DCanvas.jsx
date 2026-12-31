import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, ArrowRight, X, Layers, AlertTriangle, Package } from 'lucide-react';

/**
 * Building B10 Real Layout (from user CAD sketch JSON, rescaled to B9 proportion):
 * - Length: 120 units (x: -60..+60) — matches Building B9 length
 * - Width:   26 units (z: -13..+13) — ~65% of Building B9 width
 * - Doors:  3.6 units wide (uniform B9 dock scale)
 * - Racks A1-A6..F1-F6: 6 bays (Z) x 3 tiers (Y) x 2 pallets front-and-back (X) = double-deep!
 * - Rack G1-G4: 4 bays x 3 tiers x 2 pallets west of Store desk
 * - Shelves R-8..R-10: small 3-tier hand-reach shelves next to Restroom (paint cans/tools)
 */
const B10_HALL = {
  width: 120,
  depth: 26,
  slabW: 124,
  slabD: 30,
};

const STATUS_HEX = {
  completed: 0x10b981,
  in_progress: 0xf59e0b,
  pending: 0xcbd5e1,
  alert: 0xf43f5e,
  selected: 0x0ea5e9,
  stocked: 0x10b981,
  low: 0xf59e0b,
  empty: 0xcbd5e1,
};

const RACK_ROWS = [
  { row: 'F', x: 14.3 },
  { row: 'E', x: 17.86 },
  { row: 'D', x: 21.42 },
  { row: 'C', x: 24.98 },
  { row: 'B', x: 28.54 },
  { row: 'A', x: 32.10 },
];

const BAY_Z_6 = [-7.25, -4.1, -0.95, 2.2, 5.35, 8.5];

function normalizeLocKey(name) {
  const s = String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Convert A01 -> A1, R08 -> R8, etc.
  const m = s.match(/^([A-Z]+)0*(\d+)$/);
  return m ? `${m[1]}${m[2]}` : s;
}

function buildCanonicalSlots() {
  const slots = [];
  // Double-deep racks F..A (6 bays each, 1=North -> 6=South)
  RACK_ROWS.forEach(({ row, x }) => {
    BAY_Z_6.forEach((z, idx) => {
      const code = `${row}${idx + 1}`;
      slots.push({
        slotId: code,
        key: normalizeLocKey(code),
        label: code,
        zone: `Rack ${row}`,
        type: 'double-rack',
        x,
        z,
        w: 1.38,
        d: 2.95,
        h: 4.0,
      });
    });
  });
  // West 6-bay rack G1..G6 (matched to A-F 6x3x2 double-deep)
  BAY_Z_6.forEach((z, idx) => {
    const code = `G${idx + 1}`;
    slots.push({
      slotId: code,
      key: normalizeLocKey(code),
      label: code,
      zone: 'Rack G',
      type: 'double-rack',
      x: 4.6,
      z,
      w: 1.38,
      d: 2.95,
      h: 4.0,
    });
  });
  // Small hand-reach 3-tier shelves R-8, R-9, R-10 next to Restroom
  [
    { code: 'R-8', x: 14.8 },
    { code: 'R-9', x: 16.3 },
    { code: 'R-10', x: 17.8 },
  ].forEach(({ code, x }) => {
    slots.push({
      slotId: code,
      key: normalizeLocKey(code),
      label: code,
      zone: 'วางของใช้เบ็ดเตล็ด',
      type: 'hand-shelf',
      x,
      z: -11.6,
      w: 0.9,
      d: 2.0,
      h: 1.65,
    });
  });
  return slots;
}

const CANONICAL_SLOTS = buildCanonicalSlots();

function bindLocationsToSlots(locations) {
  const safeLocs = Array.isArray(locations) ? locations : [];
  const usedLocIds = new Set();
  const byKey = new Map();

  safeLocs.forEach((loc) => {
    const k = normalizeLocKey(loc.location_name);
    if (k && !byKey.has(k)) byKey.set(k, loc);
  });

  const bound = CANONICAL_SLOTS.map((slot) => {
    const matched = byKey.get(slot.key) || null;
    if (matched) usedLocIds.add(matched.location_id);
    return { slot, loc: matched };
  });

  // Bind any extra DB locations onto spare empty slots so nothing is ever hidden
  const unmatched = safeLocs.filter((l) => !usedLocIds.has(l.location_id));
  let uIdx = 0;
  for (let i = 0; i < bound.length && uIdx < unmatched.length; i++) {
    if (!bound[i].loc) {
      bound[i].loc = unmatched[uIdx++];
    }
  }
  return bound;
}

function getSemanticStatus(loc, mode, isSelected) {
  if (!loc) return 'empty';
  if (mode === 'onhand') {
    if (isSelected) return 'selected';
    if (loc.hasLowStock) return 'low';
    if ((loc.skuCount || 0) > 0) return 'stocked';
    return 'empty';
  }
  const st = String(loc.session_status || 'PENDING').toUpperCase();
  if (st === 'COMPLETED') return 'completed';
  if (st === 'IN_PROGRESS') return 'in_progress';
  return 'pending';
}

function formatTooltipStatus(loc, mode) {
  if (!loc) return { label: 'ช่องว่าง / ยังไม่ผูก DB', tone: 'text-slate-400' };
  if (mode === 'onhand') {
    if (loc.hasLowStock) return { label: 'สต็อกต่ำ/หมด', tone: 'text-amber-600' };
    if ((loc.skuCount || 0) > 0) return { label: `${loc.skuCount} SKU`, tone: 'text-emerald-600' };
    return { label: 'ไม่มียอดในหน้านี้', tone: 'text-slate-500' };
  }
  const st = String(loc.session_status || 'PENDING').toUpperCase();
  if (st === 'COMPLETED') return { label: 'เสร็จสิ้น', tone: 'text-emerald-600' };
  if (st === 'IN_PROGRESS') return { label: 'กำลังเช็ค', tone: 'text-amber-600' };
  return { label: 'รอตรวจ', tone: 'text-slate-500' };
}

function makeB10FloorTexture(style) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const ctx = c.getContext('2d');
  const isBp = style === 'blueprint';

  const wx = (x) => ((x + B10_HALL.slabW / 2) / B10_HALL.slabW) * c.width;
  const wz = (z) => ((z + B10_HALL.slabD / 2) / B10_HALL.slabD) * c.height;
  const fillWorldRect = (x1, z1, x2, z2) => {
    ctx.fillRect(wx(x1), wz(z1), wx(x2) - wx(x1), wz(z2) - wz(z1));
  };

  ctx.fillStyle = isBp ? '#061529' : '#e8edf3';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle architectural grid
  ctx.strokeStyle = isBp ? 'rgba(56,189,248,0.18)' : 'rgba(15,23,42,0.065)';
  ctx.lineWidth = 1.2;
  for (let x = -60; x <= 60; x += 5) {
    ctx.beginPath(); ctx.moveTo(wx(x), wz(-14)); ctx.lineTo(wx(x), wz(14)); ctx.stroke();
  }
  for (let z = -15; z <= 15; z += 5) {
    ctx.beginPath(); ctx.moveTo(wx(-62), wz(z)); ctx.lineTo(wx(62), wz(z)); ctx.stroke();
  }

  // Forklift Roads (white in Clay, translucent cyan in Blueprint)
  ctx.fillStyle = isBp ? 'rgba(14,165,233,0.16)' : '#ffffff';
  // B10 Production roads
  fillWorldRect(-60.0, -1.5, -12.0, 1.5);     // Horizontal through B10
  fillWorldRect(-45.6, -12.6, -12.0, -9.8);   // North road
  fillWorldRect(-15.2, -12.6, -12.0, 12.8);   // Vertical connector all the way to south wall
  fillWorldRect(-30.3, -14.2, -26.7, -12.6);  // North dock spur flush against column #5 (-26.67)
  // Store roads (shifted right so Door 2 looks straight at Store Desk & Door 3 clears Main Road!)
  fillWorldRect(1.2, -12.8, 3.4, 12.6);       // West vertical road (foam/pallet <-> G rack)
  fillWorldRect(1.2, -12.8, 13.4, -9.4);      // Store north entry road (Door 2 at x=+9.4)
  fillWorldRect(11.4, -10.2, 13.4, 12.6);     // Store mid vertical road (desk <-> F rack)
  // Inter-rack forklift aisles (~2.18u = ~3.27m real: 2 pallets + walk gap / Reach-Truck turning!)
  fillWorldRect(15.0, -9.4, 17.16, 12.6);
  fillWorldRect(18.56, -9.4, 20.72, 12.6);
  fillWorldRect(22.12, -9.4, 24.28, 12.6);
  fillWorldRect(25.68, -9.4, 27.84, 12.6);
  fillWorldRect(29.24, -9.4, 31.40, 12.6);
  fillWorldRect(11.4, 10.4, 37.2, 12.6);      // South connecting aisle
  // Main Store vertical road (centered at x=+35.0, unobstructed Door 3!)
  fillWorldRect(32.8, -13.0, 37.2, 12.6);
  // Warehouse & Loading Ramp roads
  fillWorldRect(37.2, -4.8, 60.0, -2.0);      // East-West Warehouse road
  fillWorldRect(37.2, 9.4, 60.0, 13.0);       // South Loading Ramp road

  // Dashed amber/cyan centerlines
  ctx.strokeStyle = isBp ? '#38bdf8' : 'rgba(245,158,11,0.78)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(wx(-59.5), wz(0)); ctx.lineTo(wx(-13.6), wz(0));
  ctx.moveTo(wx(-44.5), wz(-11.2)); ctx.lineTo(wx(-13.6), wz(-11.2));
  ctx.moveTo(wx(-13.6), wz(-11.2)); ctx.lineTo(wx(-13.6), wz(12.5));
  ctx.moveTo(wx(2.3), wz(-11.2)); ctx.lineTo(wx(2.3), wz(11.5));
  ctx.moveTo(wx(2.3), wz(-11.2)); ctx.lineTo(wx(12.4), wz(-11.2));
  ctx.moveTo(wx(12.4), wz(-11.2)); ctx.lineTo(wx(12.4), wz(11.5));
  ctx.moveTo(wx(12.4), wz(11.5)); ctx.lineTo(wx(59.0), wz(11.5));
  ctx.moveTo(wx(35.0), wz(-12.6)); ctx.lineTo(wx(35.0), wz(11.5));
  ctx.moveTo(wx(35.0), wz(-3.4)); ctx.lineTo(wx(59.0), wz(-3.4));
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer building perimeter wall trace (x: -60..+60, z: -13..+13)
  ctx.strokeStyle = isBp ? '#38bdf8' : '#64748b';
  ctx.lineWidth = 3;
  ctx.strokeRect(wx(-60), wz(-13), wx(60) - wx(-60), wz(13) - wz(-13));

  // Subtle 18-bay perimeter column ticks (10m real-world spacing across 180m)
  ctx.fillStyle = isBp ? '#38bdf8' : '#475569';
  for (let i = 0; i <= 18; i++) {
    const cx = -60 + (120 / 18) * i;
    fillWorldRect(cx - 0.25, -13.25, cx + 0.25, -12.75);
    fillWorldRect(cx - 0.25, 12.75, cx + 0.25, 13.25);
  }

  // Subtle floor zone pads/borders in B10 & Warehouse
  ctx.strokeStyle = isBp ? 'rgba(56,189,248,0.4)' : 'rgba(100,116,139,0.45)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(wx(-11.8), wz(-12.8), wx(-5.8) - wx(-11.8), wz(12.8) - wz(-12.8)); // Spare
  ctx.strokeRect(wx(-5.4), wz(-12.8), wx(1.0) - wx(-5.4), wz(12.8) - wz(-12.8));    // Foam & Wood
  ctx.strokeRect(wx(37.4), wz(-12.8), wx(44.0) - wx(37.4), wz(-5.0) - wz(-12.8));  // Steel staging (North)
  ctx.strokeRect(wx(37.4), wz(-1.8), wx(44.0) - wx(37.4), wz(9.0) - wz(-1.8));     // Steel staging (South)
  ctx.strokeRect(wx(44.4), wz(-12.8), wx(59.8) - wx(44.4), wz(9.0) - wz(-12.8));   // Warehouse

  // Uniform B9-scale doors/docks (3.6 units wide)
  ctx.fillStyle = isBp ? 'rgba(56,189,248,0.38)' : '#94a3b8';
  fillWorldRect(-61.3, -1.8, -60.0, 1.8);    // ประตูไปที่ทิ้งขยะและ NG
  fillWorldRect(-30.3, -14.3, -26.7, -13.0); // ประตูโหลด (flush right against column #5 x=-26.67)
  fillWorldRect(7.6, -14.3, 11.2, -13.0);    // ประตู Store (dead center of Store Desk!)
  fillWorldRect(33.2, -14.3, 36.8, -13.0);   // ประตู Store หน้า Warehouse (clear down Main Road!)
  fillWorldRect(60.0, -5.2, 61.3, -1.6);     // ประตู Warehouse
  fillWorldRect(60.0, 9.4, 61.3, 13.0);      // ประตูไปแลมป์โหลด

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export default function StoreWarehouse3DCanvas({
  locations = [],
  mode = 'cycle-count',
  selectedLocationId = null,
  onSelectLocation,
  onPrimaryAction,
  primaryActionLabel,
  heightClass = 'h-[480px]',
}) {
  const containerRef = useRef(null);
  const labelsRef = useRef(null);
  const engineRef = useRef(null);

  const [visualStyle, setVisualStyle] = useState('clay'); // 'clay' | 'blueprint'
  const [motion, setMotion] = useState(true);
  const [showColumns, setShowColumns] = useState(false);
  const [navMode, setNavMode] = useState('orbit'); // 'orbit' | 'pan'
  const [contextLost, setContextLost] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [webglError, setWebglError] = useState(null);
  const [hoveredInfo, setHoveredInfo] = useState(null);

  const boundSlots = useMemo(() => bindLocationsToSlots(locations), [locations]);

  const selectedRecord = useMemo(() => {
    if (selectedLocationId === null || selectedLocationId === undefined || selectedLocationId === 'ALL') {
      return null;
    }
    return boundSlots.find((b) => b.loc && String(b.loc.location_id) === String(selectedLocationId)) || null;
  }, [boundSlots, selectedLocationId]);

  const resolvedActionLabel = primaryActionLabel
    || (mode === 'cycle-count' ? 'เริ่มตรวจนับคลังนี้' : 'กรองตารางสต็อกคลังนี้');

  const propsRef = useRef({
    boundSlots,
    mode,
    selectedLocationId,
    onSelectLocation,
    visualStyle,
    motion,
    showColumns,
    navMode,
  });
  propsRef.current = {
    boundSlots,
    mode,
    selectedLocationId,
    onSelectLocation,
    visualStyle,
    motion,
    showColumns,
    navMode,
  };

  useEffect(() => {
    const container = containerRef.current;
    const labelsLayer = labelsRef.current;
    if (!container || !labelsLayer) return undefined;

    setContextLost(false);
    setWebglError(null);
    let isContextLost = false;
    let restoreTimer = null;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-64, 64, 30, -30, 0.1, 420);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      setWebglError(err?.message || 'ไม่สามารถเริ่มต้น WebGL 3D ได้');
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.insertBefore(renderer.domElement, labelsLayer);

    const geometriesToDispose = [];
    const materialsToDispose = [];
    const trackGeo = (g) => { geometriesToDispose.push(g); return g; };
    const trackMat = (m) => { materialsToDispose.push(m); return m; };

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.92);
    keyLight.position.set(42, 74, 48);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 230;
    keyLight.shadow.camera.left = -74;
    keyLight.shadow.camera.right = 74;
    keyLight.shadow.camera.top = 36;
    keyLight.shadow.camera.bottom = -36;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.04;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.28);
    rimLight.position.set(-55, 36, -40);
    scene.add(rimLight);

    const root = new THREE.Group();
    scene.add(root);

    const styledMeshes = [];
    const bpEdges = [];
    const registerArch = (mesh, hex, { roughness = 0.72, metalness = 0.06, opacity = 1, transparent = false, edge = true } = {}) => {
      const clayMat = trackMat(new THREE.MeshStandardMaterial({
        color: hex, roughness, metalness, transparent, opacity,
      }));
      const bpMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1e3a5f, roughness: 0.65, transparent: true, opacity: 0.22, depthWrite: false,
        emissive: 0x0284c7, emissiveIntensity: 0.08,
      }));
      mesh.material = clayMat;
      styledMeshes.push({ mesh, clayMat, bpMat });
      if (edge) {
        const el = new THREE.LineSegments(
          trackGeo(new THREE.EdgesGeometry(mesh.geometry, 25)),
          trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }))
        );
        el.visible = false;
        el.raycast = () => {};
        mesh.add(el);
        bpEdges.push(el);
      }
      return mesh;
    };

    const addArchBox = (parent, w, h, d, x, y, z, hex, opts = {}) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)));
      m.position.set(x, y + h / 2, z);
      m.castShadow = opts.castShadow !== false;
      m.receiveShadow = true;
      registerArch(m, hex, opts);
      parent.add(m);
      return m;
    };

    // Base Architectural Concrete Slab (124 x 30)
    const slabTopMat = trackMat(new THREE.MeshStandardMaterial({
      map: makeB10FloorTexture(propsRef.current.visualStyle),
      roughness: 0.92,
      metalness: 0.02,
    }));
    const slabSideMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x94a3b8, roughness: 0.85, metalness: 0.04,
    }));
    const slabGeo = trackGeo(new THREE.BoxGeometry(B10_HALL.slabW, 1.4, B10_HALL.slabD));
    const slabMesh = new THREE.Mesh(slabGeo, [
      slabSideMat, slabSideMat, slabTopMat, slabSideMat, slabSideMat, slabSideMat,
    ]);
    slabMesh.position.y = -0.7;
    slabMesh.receiveShadow = true;
    root.add(slabMesh);

    const slabEdge = new THREE.LineSegments(
      trackGeo(new THREE.EdgesGeometry(slabGeo)),
      trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }))
    );
    slabEdge.visible = false;
    slabEdge.raycast = () => {};
    slabMesh.add(slabEdge);

    // ------------------------------------------------------------------
    // B10 Architectural Context Zones (non-blocking Clay/Blueprint style)
    // ------------------------------------------------------------------
    // 0. Toggleable 18-bay Structural Perimeter Columns (10m real-world spacing across 180m)
    const columnsGroup = new THREE.Group();
    columnsGroup.visible = Boolean(propsRef.current.showColumns);
    for (let i = 0; i <= 18; i++) {
      const cx = -60 + (120 / 18) * i;
      addArchBox(columnsGroup, 0.36, 4.4, 0.36, cx, 0, -12.9, 0x64748b, {
        edge: false, transparent: true, opacity: 0.35, castShadow: false,
      });
      addArchBox(columnsGroup, 0.36, 4.4, 0.36, cx, 0, 12.9, 0x64748b, {
        edge: false, transparent: true, opacity: 0.35, castShadow: false,
      });
    }
    root.add(columnsGroup);

    // 1. Office B10 Mezzanine (x: -59.8..-53.5, spans almost to south wall z = +12.5!)
    //    - Enclosed office room south of balcony (z: -7.8..+12.5)
    //    - Deep open north balcony (~2.5m not counting stair strip: z: -10.9..-7.8)
    //    - Wider open-underneath steel staircase (d = 1.48 ≈ 2.2m real, 2 people can pass!)
    [-59.2, -54.1].forEach((cx) => {
      [-10.6, 0.5, 11.9].forEach((cz) => {
        addArchBox(root, 0.44, 3.2, 0.44, cx, 0, cz, 0x64748b, { edge: false });
      });
    });
    // Main mezzanine deck (balcony z: -10.9..-7.8 + office z: -7.8..+12.5)
    addArchBox(root, 6.3, 0.35, 23.4, -56.65, 3.2, 0.8, 0xcbd5e1);
    // West upper stair landing slab (x: -59.8..-57.6, z: -12.7..-10.9)
    addArchBox(root, 2.2, 0.35, 1.8, -58.7, 3.2, -11.8, 0xcbd5e1);
    // Enclosed office room (z: -7.8..+12.5, nearly touching south wall!)
    addArchBox(root, 6.1, 2.5, 20.3, -56.65, 3.55, 2.35, 0xe0f2fe, { opacity: 0.86, transparent: true });
    addArchBox(root, 6.3, 0.25, 20.5, -56.65, 6.05, 2.35, 0x94a3b8);
    // Office glass entrance door flush against WEST wall opening onto the deep balcony
    addArchBox(root, 1.48, 2.05, 0.14, -58.85, 3.55, -7.82, 0x475569, { edge: false });
    addArchBox(root, 1.32, 1.92, 0.18, -58.85, 3.61, -7.82, 0x38bdf8, { opacity: 0.45, transparent: true, edge: false });
    addArchBox(root, 0.06, 0.55, 0.24, -58.28, 4.35, -7.82, 0x0f172a, { edge: false });
    // Balcony full-perimeter safety railings
    addArchBox(root, 2.2, 0.1, 0.1, -58.7, 4.45, -12.68, 0x475569, { edge: false });
    addArchBox(root, 0.1, 0.95, 0.1, -59.75, 3.55, -12.68, 0x475569, { edge: false });
    addArchBox(root, 0.1, 0.95, 0.1, -57.65, 3.55, -12.68, 0x475569, { edge: false });
    addArchBox(root, 0.1, 0.1, 4.88, -59.75, 4.45, -10.24, 0x475569, { edge: false });
    addArchBox(root, 0.1, 0.95, 0.1, -59.75, 3.55, -10.24, 0x475569, { edge: false });
    addArchBox(root, 0.1, 0.1, 3.1, -53.55, 4.45, -9.35, 0x475569, { edge: false });
    addArchBox(root, 0.1, 0.95, 0.1, -53.55, 3.55, -10.85, 0x475569, { edge: false });
    // Inner stairwell guard rail separating balcony from stair opening
    addArchBox(root, 4.05, 0.1, 0.1, -55.58, 4.45, -10.92, 0x475569, { edge: false });
    addArchBox(root, 4.05, 0.08, 0.08, -55.58, 4.0, -10.92, 0x64748b, { edge: false });
    // Shoe rack on GROUND FLOOR at the foot of the stairs (ตีนบันได)
    addArchBox(root, 1.4, 0.72, 0.45, -50.8, 0, -12.6, 0xd6b084, { edge: false });
    addArchBox(root, 1.25, 0.08, 0.32, -50.8, 0.25, -12.6, 0x334155, { edge: false });
    addArchBox(root, 1.25, 0.08, 0.32, -50.8, 0.5, -12.6, 0x475569, { edge: false });
    // Steeper staircase with BOTH handrails (including wall-side!) + flat mid-stair rest landing (ชานพักกลางทาง)
    // Lower flight: x -51.6 -> -54.0, y 0 -> 1.6
    const lowRun = 2.4;
    const midY = 1.6;
    const lowLen = Math.hypot(lowRun, midY);
    const lowAngle = -Math.atan2(midY, lowRun);
    [-12.55, -11.05].forEach((sz) => {
      const s = addArchBox(root, lowLen, 0.15, 0.1, -52.8, 0.72, sz, 0x475569, { edge: false });
      s.rotation.z = lowAngle;
    });
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.5) / 5;
      addArchBox(root, 0.46, 0.08, 1.48, -51.6 - t * lowRun, t * midY, -11.8, 0x94a3b8, { edge: false });
    }
    [-12.58, -11.02].forEach((sz) => {
      const r = addArchBox(root, lowLen, 0.09, 0.09, -52.8, 1.65, sz, 0xf59e0b, { edge: false });
      r.rotation.z = lowAngle;
      addArchBox(root, 0.08, 0.9, 0.08, -51.6, 0, sz, 0x475569, { edge: false });
      addArchBox(root, 0.08, 0.9, 0.08, -54.0, midY, sz, 0x475569, { edge: false });
    });
    // Flat mid-stair rest landing (ชานพักกลางทาง: x -55.0..-54.0, y = 1.6)
    addArchBox(root, 1.04, 0.14, 1.58, -54.5, midY - 0.08, -11.8, 0xcbd5e1, { edge: false });
    [-12.58, -11.02].forEach((sz) => {
      addArchBox(root, 1.04, 0.09, 0.09, -54.5, midY + 0.85, sz, 0xf59e0b, { edge: false });
    });
    // Upper flight: x -55.0 -> -57.6, y 1.6 -> 3.2
    const upRun = 2.6;
    const upLen = Math.hypot(upRun, midY);
    const upAngle = -Math.atan2(midY, upRun);
    [-12.55, -11.05].forEach((sz) => {
      const s = addArchBox(root, upLen, 0.15, 0.1, -56.3, 2.32, sz, 0x475569, { edge: false });
      s.rotation.z = upAngle;
    });
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.5) / 5;
      addArchBox(root, 0.5, 0.08, 1.48, -55.0 - t * upRun, midY + t * midY, -11.8, 0x94a3b8, { edge: false });
    }
    [-12.58, -11.02].forEach((sz) => {
      const r = addArchBox(root, upLen, 0.09, 0.09, -56.3, 3.25, sz, 0xf59e0b, { edge: false });
      r.rotation.z = upAngle;
      addArchBox(root, 0.08, 0.9, 0.08, -55.0, midY, sz, 0x475569, { edge: false });
      addArchBox(root, 0.08, 0.9, 0.08, -57.6, 3.2, sz, 0x475569, { edge: false });
    });

    // 1b. IPC Work Area underneath south half of Office B10 — facing EAST toward Punch machines!
    addArchBox(root, 4.8, 0.08, 7.6, -56.6, 0, 7.3, 0xe0f2fe, { edge: false, castShadow: false });
    [4.9, 7.3, 9.7].forEach((dz) => {
      // Desk oriented along Z facing east
      addArchBox(root, 1.1, 0.78, 1.9, -55.5, 0, dz, 0x94a3b8, { edge: false });
      // Monitor on east edge facing worker sitting west
      addArchBox(root, 0.12, 0.42, 0.6, -55.15, 0.78, dz, 0x0f172a, { edge: false });
      // Chair on west side facing east toward Punch row
      addArchBox(root, 0.52, 0.48, 0.52, -56.65, 0, dz, 0x475569, { edge: false });
    });

    // 2. Bend + Punching B10 (x: -52.5..-15.5)
    //    - Neat 2-deep wooden pallets topped with metallic steel-sheet stacks
    //    - Dividing safety fences between every North Bend machine down to road edge!
    const addSteelPallet = (px, pz) => {
      addArchBox(root, 1.6, 0.14, 1.25, px, 0, pz, 0xd6b084, { edge: false, castShadow: false });
      addArchBox(root, 1.48, 0.34, 1.12, px, 0.14, pz, 0x94a3b8, { roughness: 0.48, metalness: 0.35, edge: false });
      addArchBox(root, 1.44, 0.06, 1.08, px, 0.48, pz, 0xcbd5e1, { roughness: 0.38, metalness: 0.45, edge: false });
    };
    [-47, -40, -33, -26, -19].forEach((mx) => {
      // North row Bend machines (z = -7.6)
      addArchBox(root, 4.2, 1.65, 2.2, mx, 0, -7.6, 0xdbeafe, { roughness: 0.78 });
      addArchBox(root, 2.8, 0.65, 1.1, mx, 1.65, -7.9, 0x93c5fd, { roughness: 0.65, edge: false });
      // Neat aligned 2-deep steel-sheet pallets shifted to side of Bend so operator center stays clear
      addSteelPallet(mx + 1.55, -4.8);
      addSteelPallet(mx + 1.55, -3.1);

      // South row Punch machines (z = +9.4, ~2.2m gap to south wall z = +13.0)
      addArchBox(root, 4.8, 1.9, 2.8, mx, 0, 9.4, 0xcbd5e1, { roughness: 0.78 });
      addArchBox(root, 2.6, 0.85, 1.7, mx, 1.9, 9.4, 0x818cf8, { roughness: 0.65, edge: false });
      // Attached black steel sheet-feed / part-knockout table in front of Punch
      addArchBox(root, 4.6, 0.82, 2.0, mx, 0, 6.9, 0x1e293b, { roughness: 0.55 });
      addArchBox(root, 4.2, 0.08, 1.65, mx, 0.82, 6.9, 0x475569, { edge: false });
      // Neat aligned 2-deep steel-sheet pallets shifted to side of Punch so operator center stays clear
      addSteelPallet(mx + 1.55, 4.6);
      addSteelPallet(mx + 1.55, 3.0);
    });
    const addSafetyFenceLine = (x1, z1, x2, z2, h = 2.65) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const isHoriz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
      const postCount = Math.max(2, Math.round(len / 3.8) + 1);
      for (let i = 0; i < postCount; i++) {
        const t = i / (postCount - 1);
        addArchBox(root, 0.14, h, 0.14, x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t, 0xf59e0b, { edge: false });
      }
      [0.65, 1.55, h - 0.1].forEach((ry) => {
        if (isHoriz) addArchBox(root, len, 0.1, 0.1, cx, ry, cz, 0x475569, { edge: false });
        else addArchBox(root, 0.1, 0.1, len, cx, ry, cz, 0x475569, { edge: false });
      });
    };
    // Outer road-edge fences (NO south-west fence opposite stairs, NO fences directly in front of machines)
    addSafetyFenceLine(-50.5, -9.5, -15.4, -9.5, 2.65);
    addSafetyFenceLine(-50.5, -9.5, -50.5, -1.7, 2.65);
    addSafetyFenceLine(-15.4, -9.5, -15.4, -1.7, 2.65);
    addSafetyFenceLine(-15.4, 1.7, -15.4, 12.2, 2.65);
    // Dividing safety fences between every North Bend machine down to road edge
    [-43.5, -36.5, -29.5, -22.5].forEach((fx) => {
      addSafetyFenceLine(fx, -9.5, fx, -1.7, 2.65);
    });

    // 3. Spare วางของ (x: -11.8..-6.2)
    [-9.8, -7.8].forEach((sx) => {
      [-9.0, -4.5, 4.5, 9.0].forEach((sz) => {
        addArchBox(root, 1.6, 1.15, 2.0, sx, 0, sz, 0xcbd5e1, { roughness: 0.8 });
      });
    });

    // 4. วางโฟมและพาเลทไม้ (x: -5.4..+1.0)
    [-3.6, -1.2].forEach((fx) => {
      [-9.5, -5.8, -2.2].forEach((fz) => {
        addArchBox(root, 1.6, 1.5, 2.4, fx, 0, fz, 0xf8fafc, { roughness: 0.9 });
      });
    });
    [-3.6, -1.2].forEach((px) => {
      [2.6, 6.2, 9.8].forEach((pz) => {
        addArchBox(root, 1.6, 1.1, 2.2, px, 0, pz, 0xd6b084, { roughness: 0.85 });
      });
    });

    // 5. โต๊ะทำงานของ Store (x: +7.4..+11.2, centered DEAD-ON Door 2 x=+9.4!)
    addArchBox(root, 3.6, 0.1, 7.8, 9.3, 0, -4.9, 0xe2e8f0, { edge: false, castShadow: false });
    [-7.3, -4.9, -2.5].forEach((dz) => {
      addArchBox(root, 1.8, 0.78, 1.1, 9.3, 0, dz, 0x94a3b8, { edge: false });
      addArchBox(root, 0.55, 0.42, 0.12, 9.3, 0.78, dz - 0.2, 0x0f172a, { edge: false });
    });

    // 6. วางของเตรียม Pre (x: +7.4..+11.2, z: -0.5..+10.2)
    addArchBox(root, 3.6, 0.1, 10.6, 9.3, 0, 4.8, 0xdbeafe, { edge: false, castShadow: false });
    [1.4, 4.4, 7.4].forEach((pz) => {
      addArchBox(root, 2.0, 0.95, 1.8, 9.3, 0, pz, 0x38bdf8, { roughness: 0.65 });
    });

    // 7. ห้องน้ำ (Restroom, x: +19.4..+27.0, z: -13.0..-10.2)
    addArchBox(root, 7.6, 2.8, 2.8, 23.2, 0, -11.6, 0xf1f5f9, { roughness: 0.8 });
    addArchBox(root, 7.8, 0.22, 3.0, 23.2, 2.8, -11.6, 0x94a3b8, { edge: false });

    // 8. วางของใช้เบ็ดเตล็ดต่างๆ floor pad (x: +13.6..+19.0, z: -13.0..-10.2)
    addArchBox(root, 5.4, 0.08, 2.8, 16.3, 0, -11.6, 0xfef9c3, { edge: false, castShadow: false });

    // 9. พื้นที่วางเหล็ก / ของเตรียมจ่าย — SPLIT around East-West Warehouse Road (z: -4.8..-2.0) so forklift aisle stays CLEAR!
    addArchBox(root, 6.4, 0.1, 7.8, 40.7, 0, -8.9, 0xe2e8f0, { edge: false, castShadow: false });
    addArchBox(root, 6.4, 0.1, 10.8, 40.7, 0, 3.6, 0xe2e8f0, { edge: false, castShadow: false });
    [-9.5, -6.8, 1.8, 4.6, 7.2].forEach((sz, idx) => {
      addArchBox(root, 4.2, idx % 2 === 0 ? 0.8 : 1.1, 1.8, 40.7, 0, sz, 0x64748b, { roughness: 0.65 });
    });

    // 10. See-Through Wire-Mesh Fence helper (used for Spare/Foam AND Store/Warehouse!)
    const addWireFenceSegment = (xPos, zStart, zEnd, height = 3.45) => {
      const len = zEnd - zStart;
      const cz = (zStart + zEnd) / 2;
      [0.2, height * 0.45, height * 0.82, height - 0.1].forEach((ry) => {
        addArchBox(root, 0.09, 0.09, len, xPos, ry, cz, 0x64748b, { edge: false, castShadow: false });
      });
      for (let pz = zStart; pz <= zEnd + 0.05; pz += 2.6) {
        addArchBox(root, 0.16, height, 0.16, xPos, 0, Math.min(pz, zEnd), 0x334155, { edge: false });
      }
      for (let wz = zStart + 0.35; wz < zEnd - 0.1; wz += 0.55) {
        addArchBox(root, 0.04, height - 0.2, 0.04, xPos, 0.15, wz, 0x94a3b8, { edge: false, castShadow: false });
      }
    };
    // Dividing fence between Spare & Foam+Pallet (x = -5.6)
    addWireFenceSegment(-5.6, -12.8, 12.8, 2.8);
    // Warehouse partition fence (x = +44.2, gate opening z: -5.2..-1.6)
    addWireFenceSegment(44.2, -12.9, -5.2, 3.45);
    addWireFenceSegment(44.2, -1.6, 9.0, 3.45);
    addArchBox(root, 0.24, 0.28, 3.8, 44.2, 3.4, -3.4, 0xf59e0b, { edge: false });

    // 11. Real Sloped 3D Loading Ramp (x: +44.2..+60.0, length 15.8, z: +9.5..+12.9, rising y: 0 -> 1.35)
    //     + low safety curb (แง่งกันรถตก h = 0.55) along z = +9.35
    const rampLen = 15.8;
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(rampLen, 0);
    rampShape.lineTo(rampLen, 1.35);
    rampShape.closePath();
    const rampGeo = trackGeo(new THREE.ExtrudeGeometry(rampShape, { depth: 3.4, bevelEnabled: false }));
    const rampMesh = new THREE.Mesh(rampGeo);
    rampMesh.position.set(44.2, 0, 9.5);
    rampMesh.receiveShadow = true;
    rampMesh.castShadow = true;
    registerArch(rampMesh, 0xcbd5e1, { roughness: 0.86 });
    root.add(rampMesh);
    addArchBox(root, rampLen, 0.55, 0.32, 44.2 + rampLen / 2, 0, 9.35, 0xf59e0b, { edge: false });
    addArchBox(root, rampLen, 0.18, 0.36, 44.2 + rampLen / 2, 0.55, 9.35, 0x334155, { edge: false });

    // 12. Trimmed Warehouse Staging Pallets (x: +44.4..+60.0, z: -13.0..+9.0)
    [47.5, 52.0, 56.5].forEach((wxPos) => {
      [-9.8, -6.8, 0.6, 3.8, 6.8].forEach((wzPos, i) => {
        const col = i % 2 === 0 ? 0x94a3b8 : 0xcbd5e1;
        addArchBox(root, 2.8, 1.25, 2.0, wxPos, 0, wzPos, col, { roughness: 0.78 });
      });
    });

    // ------------------------------------------------------------------
    // Interactive Store Racks (Double-Deep 6x3x2 + G1-G4 + Hand Shelves R8-R10)
    // ------------------------------------------------------------------
    const postClayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.2 }));
    const postBpMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x38bdf8, roughness: 0.6, transparent: true, opacity: 0.48, depthWrite: false,
    }));
    const beamClayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.46, metalness: 0.1 }));
    const beamBpMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x0ea5e9, roughness: 0.6, transparent: true, opacity: 0.4, depthWrite: false,
    }));
    const shelfFrameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 }));
    const palletClayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd6b084, roughness: 0.85 }));

    const beaconGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 10));
    const paintCanGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8));
    const canColors = [0xf43f5e, 0x0ea5e9, 0x10b981, 0xf59e0b, 0x8b5cf6];

    const rackRecords = [];
    const pickables = [];
    const postMeshes = [];
    const beamMeshes = [];

    CANONICAL_SLOTS.forEach((slot) => {
      const g = new THREE.Group();
      g.position.set(slot.x, 0, slot.z);

      const clayCargoMat = trackMat(new THREE.MeshStandardMaterial({
        color: STATUS_HEX.empty, roughness: 0.58, metalness: 0.05,
      }));
      const bpCargoMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1e3a5f, roughness: 0.6, transparent: true, opacity: 0.26, depthWrite: false,
        emissive: 0x0284c7, emissiveIntensity: 0.1,
      }));
      const edgeMat = trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }));

      const cargoMeshes = [];
      const edgeLines = [];

      if (slot.type === 'double-rack') {
        const hw = slot.w / 2 - 0.08;
        const hd = slot.d / 2 - 0.08;

        // 6 upright posts (front + back + center divider for double-deep!)
        [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(([px, pz]) => {
          const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, slot.h, 0.12)), postClayMat);
          post.position.set(px, slot.h / 2, pz);
          post.castShadow = true;
          g.add(post);
          postMeshes.push(post);
        });

        // 3 tiers of orange load beams + 4 pallets per tier (2 front-back X x 2 side-by-side Z = 4 pallets!)
        const tiers = [0.22, 1.46, 2.7];
        const beamZGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.11, slot.d - 0.1));
        const beamXGeo = trackGeo(new THREE.BoxGeometry(slot.w - 0.1, 0.1, 0.09));
        const pGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.13, 1.18));
        const cGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.78, 1.12));
        const cEdgeGeo = trackGeo(new THREE.EdgesGeometry(cGeo, 25));

        tiers.forEach((ty, tIdx) => {
          [-hw, hw].forEach((bx) => {
            const bm = new THREE.Mesh(beamZGeo, beamClayMat);
            bm.position.set(bx, ty, 0);
            g.add(bm);
            beamMeshes.push(bm);
          });
          [-hd, hd].forEach((bz) => {
            const bm = new THREE.Mesh(beamXGeo, beamClayMat);
            bm.position.set(0, ty, bz);
            g.add(bm);
            beamMeshes.push(bm);
          });

          // 2x2 pallets per tier (front/back along X x left/right along Z = 4 pallets/tier!)
          [-0.33, 0.33].forEach((offX) => {
            [-0.66, 0.66].forEach((offZ) => {
              const pal = new THREE.Mesh(pGeo, palletClayMat);
              pal.position.set(offX, ty + 0.12, offZ);
              g.add(pal);

              const box = new THREE.Mesh(cGeo, clayCargoMat);
              box.position.set(offX, ty + 0.19 + 0.39, offZ);
              box.scale.set(1, tIdx === 2 ? 0.85 : 1, 1);
              box.castShadow = true;
              box.receiveShadow = true;
              g.add(box);
              cargoMeshes.push(box);

              const el = new THREE.LineSegments(cEdgeGeo, edgeMat);
              el.visible = false;
              el.raycast = () => {};
              box.add(el);
              edgeLines.push(el);
            });
          });
        });
      } else {
        // Small hand-reach 3-tier shelf (R-8, R-9, R-10) for paint cans & small tools
        const hw = slot.w / 2 - 0.05;
        const hd = slot.d / 2 - 0.05;
        [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(([px, pz]) => {
          const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, slot.h, 0.06)), shelfFrameMat);
          post.position.set(px, slot.h / 2, pz);
          g.add(post);
        });
        [0.18, 0.72, 1.26].forEach((sy, sIdx) => {
          const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slot.w - 0.04, 0.06, slot.d - 0.04)), clayCargoMat);
          board.position.set(0, sy, 0);
          g.add(board);
          cargoMeshes.push(board);
          // Tiny colorful paint cans sitting on the shelf
          [-0.6, -0.2, 0.2, 0.6].forEach((cz, ci) => {
            const can = new THREE.Mesh(
              paintCanGeo,
              trackMat(new THREE.MeshStandardMaterial({ color: canColors[(sIdx + ci) % canColors.length], roughness: 0.35 }))
            );
            can.position.set(ci % 2 === 0 ? -0.15 : 0.15, sy + 0.14, cz);
            g.add(can);
          });
        });
      }

      // Hit proxy for effortless clicking/hovering
      const hitProxy = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(slot.w + 0.15, slot.h + 0.2, slot.d + 0.1)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false }))
      );
      hitProxy.position.y = slot.h / 2;
      hitProxy.userData.slotId = slot.slotId;
      g.add(hitProxy);
      pickables.push(hitProxy);

      // Alert beacon (recount / low stock)
      const beaconMat = trackMat(new THREE.MeshStandardMaterial({
        color: STATUS_HEX.alert, emissive: STATUS_HEX.alert, emissiveIntensity: 0.75, roughness: 0.3,
      }));
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(0, slot.h + 0.35, 0);
      beacon.visible = false;
      g.add(beacon);

      root.add(g);
      rackRecords.push({
        slot,
        group: g,
        clayCargoMat,
        bpCargoMat,
        edgeMat,
        cargoMeshes,
        edgeLines,
        beacon,
        beaconMat,
        loc: null,
      });
    });

    // Animated miniature yellow forklift patrolling Store Main Road (x=34.2) <-> Loading Ramp Road (z=11.5)
    const fl = new THREE.Group();
    const flBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
    const flDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
    const flBeaconMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.75,
    }));
    const flBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 0.9, 1.15)), flBodyMat);
    flBody.position.y = 0.65; flBody.castShadow = true; fl.add(flBody);
    const flCab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.85, 0.95)), flDarkMat);
    flCab.position.set(-0.15, 1.5, 0); fl.add(flCab);
    const flMast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.9, 0.8)), flDarkMat);
    flMast.position.set(0.9, 1.05, 0); fl.add(flMast);
    const flLight = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 8)), flBeaconMat);
    flLight.position.set(-0.15, 2.02, 0); fl.add(flLight);
    fl.position.set(35.0, 0, -10.5);
    root.add(fl);

    // Projected HTML Labels (Zones + Rack Row headers A..F + G)
    labelsLayer.innerHTML = '';
    const labels = [
      { text: 'Office B10 (ชั้นลอย)', x: -56.65, y: 7.4, z: -0.5, kind: 'zone' },
      { text: 'IPC (ใต้ออฟฟิศ)', x: -56.6, y: 2.3, z: 7.4, kind: 'small' },
      { text: 'Bend + Punch B10', x: -33.0, y: 4.5, z: 0.5, kind: 'zone' },
      { text: 'Spare / โฟม-พาเลท', x: -5.6, y: 3.8, z: -10.0, kind: 'zone' },
      { text: 'โต๊ะ Store / เตรียม Pre', x: 9.3, y: 3.4, z: -5.0, kind: 'zone' },
      { text: 'เบ็ดเตล็ด (R8–10)', x: 16.3, y: 3.0, z: -11.6, kind: 'small' },
      { text: 'ห้องน้ำ', x: 23.2, y: 3.8, z: -11.6, kind: 'small' },
      { text: 'เตรียมจ่าย / เหล็ก', x: 40.7, y: 3.2, z: -2.0, kind: 'zone' },
      { text: 'Warehouse', x: 52.0, y: 4.2, z: -2.0, kind: 'zone' },
      ...RACK_ROWS.map(({ row, x }) => ({ text: row, x, y: 4.9, z: -9.1, kind: 'row' })),
      { text: 'G', x: 4.6, y: 4.9, z: -8.3, kind: 'row' },
    ].map((def) => {
      const wrap = document.createElement('div');
      wrap.className = 'pointer-events-none absolute left-0 top-0 will-change-transform';
      const el = document.createElement('div');
      if (def.kind === 'row') {
        el.className = 'rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-black text-white shadow-sm';
      } else if (def.kind === 'small') {
        el.className = 'whitespace-nowrap rounded-md border border-slate-300/90 bg-white/90 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-700 shadow-xs backdrop-blur-sm';
      } else {
        el.className = 'whitespace-nowrap rounded-lg border border-slate-300/90 bg-white/92 px-2 py-0.5 text-[10px] font-extrabold text-slate-800 shadow-sm backdrop-blur-md';
      }
      el.textContent = def.text;
      wrap.appendChild(el);
      labelsLayer.appendChild(wrap);
      return { def, wrap };
    });

    // Camera focuses directly on Store + Warehouse by default!
    const camState = {
      theta: -0.34,
      phi: 0.9,
      zoom: 1.55,
      lookX: 20,
      lookY: 1.4,
      lookZ: -0.5,
      targetTheta: -0.34,
      targetPhi: 0.9,
      targetZoom: 1.55,
      targetLookX: 20,
      targetLookY: 1.4,
      targetLookZ: -0.5,
      dist: 120,
    };

    let hoveredSlotId = null;
    let needsRender = true;
    let animTime = 0;
    let lastTs = performance.now();
    let rafId = 0;
    let disposed = false;

    const updateFrustum = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const aspect = rect.width / rect.height;
      renderer.setSize(rect.width, rect.height, false);
      const baseHalfH = Math.max(24, 62 / Math.max(aspect, 0.55));
      const halfH = baseHalfH / camState.zoom;
      const halfW = halfH * aspect;
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
    };

    const placeCamera = () => {
      const sinP = Math.sin(camState.phi);
      camera.position.set(
        camState.lookX + camState.dist * sinP * Math.sin(camState.theta),
        camState.lookY + camState.dist * Math.cos(camState.phi),
        camState.lookZ + camState.dist * sinP * Math.cos(camState.theta)
      );
      camera.lookAt(camState.lookX, camState.lookY, camState.lookZ);
      camera.updateMatrixWorld();
    };

    const tmpVec = new THREE.Vector3();
    const updateLabels = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      for (let i = 0; i < labels.length; i++) {
        const { def, wrap } = labels[i];
        tmpVec.set(def.x, def.y, def.z);
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-tmpVec.y * 0.5 + 0.5) * rect.height;
        wrap.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      }
    };

    const syncVisuals = () => {
      const { boundSlots: latestBound, mode: activeMode, selectedLocationId: selId, visualStyle: style } = propsRef.current;
      const isBp = style === 'blueprint';
      const boundBySlot = new Map();
      latestBound.forEach((b) => boundBySlot.set(b.slot.slotId, b.loc));

      if (slabTopMat.map) slabTopMat.map.dispose();
      slabTopMat.map = makeB10FloorTexture(style);
      slabTopMat.needsUpdate = true;
      slabSideMat.color.setHex(isBp ? 0x081e36 : 0x94a3b8);
      slabEdge.visible = isBp;

      renderer.shadowMap.enabled = !isBp;
      keyLight.castShadow = !isBp;
      hemiLight.color.setHex(isBp ? 0x7dd3fc : 0xffffff);
      hemiLight.groundColor.setHex(isBp ? 0x05101f : 0x94a3b8);
      hemiLight.intensity = isBp ? 0.78 : 0.65;

      styledMeshes.forEach(({ mesh, clayMat, bpMat }) => { mesh.material = isBp ? bpMat : clayMat; });
      bpEdges.forEach((el) => { el.visible = isBp; });
      postMeshes.forEach((m) => { m.material = isBp ? postBpMat : postClayMat; });
      beamMeshes.forEach((m) => { m.material = isBp ? beamBpMat : beamClayMat; });
      columnsGroup.visible = Boolean(propsRef.current.showColumns);

      rackRecords.forEach((rec) => {
        const loc = boundBySlot.get(rec.slot.slotId) || null;
        rec.loc = loc;
        const isSel = Boolean(loc && selId !== null && String(selId) === String(loc.location_id));
        const isHover = hoveredSlotId === rec.slot.slotId;
        const st = getSemanticStatus(loc, activeMode, isSel);
        const hex = isSel ? STATUS_HEX.selected : (STATUS_HEX[st] || STATUS_HEX.empty);

        rec.clayCargoMat.color.setHex(hex);
        rec.clayCargoMat.emissive.setHex(isSel || isHover ? hex : (st === 'in_progress' ? 0xf59e0b : 0x000000));
        rec.clayCargoMat.emissiveIntensity = isSel ? 0.35 : isHover ? 0.22 : (st === 'in_progress' ? 0.14 : 0);

        const isFocus = isSel || isHover || st === 'in_progress' || (activeMode === 'onhand' && loc?.hasLowStock);
        rec.bpCargoMat.color.setHex(isFocus ? hex : 0x1e3a5f);
        rec.bpCargoMat.emissive.setHex(isFocus ? hex : 0x0284c7);
        rec.bpCargoMat.emissiveIntensity = isSel ? 0.55 : isFocus ? 0.3 : 0.08;
        rec.bpCargoMat.opacity = isFocus ? 0.85 : 0.28;
        rec.bpCargoMat.depthWrite = isFocus;

        const mat = isBp ? rec.bpCargoMat : rec.clayCargoMat;
        rec.cargoMeshes.forEach((cm) => { cm.material = mat; });
        rec.edgeLines.forEach((el) => { el.visible = isBp; });
        rec.edgeMat.color.setHex(isSel ? 0x7dd3fc : (loc?.recount_needed_count > 0 ? 0xfca5a5 : 0x38bdf8));

        const showBeacon = loc && (activeMode === 'cycle-count'
          ? Number(loc.recount_needed_count || 0) > 0
          : Boolean(loc.hasLowStock));
        rec.beacon.visible = Boolean(showBeacon);
        rec.beaconMat.color.setHex(activeMode === 'cycle-count' ? STATUS_HEX.alert : STATUS_HEX.low);
        rec.beaconMat.emissive.setHex(activeMode === 'cycle-count' ? STATUS_HEX.alert : STATUS_HEX.low);
      });

      needsRender = true;
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let dragging = false;
    let dragMoved = false;
    let startX = 0;
    let startY = 0;
    let startTheta = 0;
    let dragMode = 'orbit'; // 'orbit' | 'pan'
    let startPhi = 0;
    let startLookX = 0;
    let startLookZ = 0;

    const pickRecord = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (!hits.length) return null;
      const slotId = hits[0].object.userData.slotId;
      return rackRecords.find((r) => r.slot.slotId === slotId) || null;
    };

    const onContextMenu = (e) => e.preventDefault();

    const onPointerDown = (e) => {
      dragging = true;
      dragMoved = false;
      startX = e.clientX;
      startY = e.clientY;
      startTheta = camState.targetTheta;
      startPhi = camState.targetPhi;
      startLookX = camState.targetLookX;
      startLookZ = camState.targetLookZ;
      dragMode = (e.button === 2 || e.button === 1 || e.shiftKey || propsRef.current.navMode === 'pan')
        ? 'pan'
        : 'orbit';
      container.style.cursor = 'grabbing';
      container.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e) => {
      if (dragging) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.hypot(dx, dy) > 4) dragMoved = true;
        if (dragMode === 'pan') {
          const rect = container.getBoundingClientRect();
          const worldPerPx = (camera.top - camera.bottom) / Math.max(1, rect.height);
          const cosT = Math.cos(camState.theta);
          const sinT = Math.sin(camState.theta);
          const panX = (-dx * cosT - dy * sinT) * worldPerPx;
          const panZ = (dx * sinT - dy * cosT) * worldPerPx;
          camState.targetLookX = Math.max(-65, Math.min(65, startLookX + panX));
          camState.targetLookZ = Math.max(-20, Math.min(20, startLookZ + panZ));
        } else {
          camState.targetTheta = startTheta - dx * 0.008;
          camState.targetPhi = Math.max(0.16, Math.min(1.42, startPhi - dy * 0.007));
        }
        needsRender = true;
      } else {
        const rec = pickRecord(e.clientX, e.clientY);
        const nextId = rec ? rec.slot.slotId : null;
        if (rec) {
          const rect = container.getBoundingClientRect();
          setHoveredInfo({
            slot: rec.slot,
            loc: rec.loc,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
        } else {
          setHoveredInfo(null);
        }
        if (nextId !== hoveredSlotId) {
          hoveredSlotId = nextId;
          container.style.cursor = rec ? 'pointer' : (propsRef.current.navMode === 'pan' ? 'move' : 'grab');
          syncVisuals();
        }
      }
    };

    const onPointerUp = (e) => {
      container.style.cursor = hoveredSlotId ? 'pointer' : (propsRef.current.navMode === 'pan' ? 'move' : 'grab');
      if (dragging && !dragMoved && e.button === 0) {
        const rec = pickRecord(e.clientX, e.clientY);
        if (rec) {
          camState.targetLookX = rec.slot.x;
          camState.targetLookY = 1.6;
          camState.targetLookZ = rec.slot.z;
          camState.targetZoom = Math.max(camState.targetZoom, 2.3);
          needsRender = true;
          if (rec.loc) propsRef.current.onSelectLocation?.(rec.loc);
        }
      }
      dragging = false;
    };

    const onPointerLeave = () => {
      setHoveredInfo(null);
      if (hoveredSlotId !== null) { hoveredSlotId = null; syncVisuals(); }
    };

    const onWheel = (e) => {
      e.preventDefault();
      const d = e.deltaY > 0 ? -0.14 : 0.14;
      camState.targetZoom = Math.max(0.75, Math.min(3.8, camState.targetZoom + d));
      needsRender = true;
    };

    const onDblClick = () => {
      camState.targetLookX = 20; camState.targetLookY = 1.4; camState.targetLookZ = -0.5;
      camState.targetTheta = -0.34; camState.targetPhi = 0.9; camState.targetZoom = 1.55;
      needsRender = true;
      propsRef.current.onSelectLocation?.(null);
    };

    container.addEventListener('contextmenu', onContextMenu);
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointerleave', onPointerLeave);
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('dblclick', onDblClick);

    const ro = new ResizeObserver(() => {
      if (disposed || isContextLost) return;
      updateFrustum();
      placeCamera();
      renderer.render(scene, camera);
      updateLabels();
    });
    ro.observe(container);

    const onContextLost = (e) => {
      e.preventDefault();
      isContextLost = true;
      setContextLost(true);
      if (restoreTimer) clearTimeout(restoreTimer);
      if (!document.hidden) {
        restoreTimer = setTimeout(() => {
          if (!disposed && isContextLost) setReloadSeq((s) => s + 1);
        }, 1200);
      }
    };
    const onContextRestored = () => {
      if (restoreTimer) { clearTimeout(restoreTimer); restoreTimer = null; }
      isContextLost = false;
      setContextLost(false);
      if (slabTopMat.map) slabTopMat.map.needsUpdate = true;
      updateFrustum();
      syncVisuals();
      needsRender = true;
    };
    const onVisibilityChange = () => {
      if (!document.hidden) {
        lastTs = performance.now();
        needsRender = true;
        if (isContextLost) {
          if (restoreTimer) clearTimeout(restoreTimer);
          restoreTimer = setTimeout(() => {
            if (!disposed && isContextLost) setReloadSeq((s) => s + 1);
          }, 600);
        }
      }
    };

    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const animate = (now) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (document.hidden || isContextLost) {
        lastTs = now;
        return;
      }

      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const k = 0.14;
      const deltas = [
        camState.targetTheta - camState.theta,
        camState.targetPhi - camState.phi,
        camState.targetZoom - camState.zoom,
        camState.targetLookX - camState.lookX,
        camState.targetLookY - camState.lookY,
        camState.targetLookZ - camState.lookZ,
      ];
      if (deltas.some((d) => Math.abs(d) > 0.001)) {
        camState.theta += deltas[0] * k;
        camState.phi += deltas[1] * k;
        camState.zoom += deltas[2] * k;
        camState.lookX += deltas[3] * k;
        camState.lookY += deltas[4] * k;
        camState.lookZ += deltas[5] * k;
        updateFrustum();
        needsRender = true;
      }

      if (propsRef.current.motion) {
        animTime += dt;
        // Forklift patrol: Main Store vertical road (x=34.2, z: -10.5->11.5) -> Ramp Road (z=11.5, x: 34.2->56.5)
        const leg1 = 22.0;
        const leg2 = 22.0;
        const total = leg1 + leg2;
        const cycle = (animTime * 0.18) % 2;
        const forward = cycle < 1;
        const u = forward ? cycle : 2 - cycle;
        const d = u * total;
        if (d <= leg1) {
          fl.position.set(35.0, 0, -10.5 + d);
          fl.rotation.y = forward ? -Math.PI / 2 : Math.PI / 2;
          fl.rotation.z = 0;
        } else {
          const fx = 35.0 + (d - leg1);
          const rampY = fx > 44.2 ? ((fx - 44.2) / 15.8) * 1.35 : 0;
          fl.position.set(fx, rampY, 11.5);
          fl.rotation.y = forward ? 0 : Math.PI;
          fl.rotation.z = fx > 44.2 ? (forward ? 0.0852 : -0.0852) : 0;
        }

        const pulse = 0.4 + (Math.sin(animTime * 4.5) * 0.5 + 0.5) * 0.65;
        rackRecords.forEach((rec) => {
          if (rec.beacon.visible) {
            rec.beaconMat.emissiveIntensity = pulse;
            rec.beacon.position.y = rec.slot.h + 0.35 + Math.sin(animTime * 4.5) * 0.08;
          }
        });
        needsRender = true;
      }

      if (needsRender) {
        placeCamera();
        renderer.render(scene, camera);
        updateLabels();
        needsRender = false;
      }
    };

    engineRef.current = {
      syncVisuals,
      flyToLocation: (locId) => {
        if (locId === null || locId === undefined || locId === 'ALL') return;
        const rec = rackRecords.find((r) => r.loc && String(r.loc.location_id) === String(locId));
        if (rec) {
          camState.targetLookX = rec.slot.x;
          camState.targetLookY = 1.6;
          camState.targetLookZ = rec.slot.z;
          camState.targetZoom = Math.max(camState.targetZoom, 2.2);
          needsRender = true;
        }
      },
      applyPreset: (preset) => {
        if (preset === 'store' || preset === 'reset') {
          camState.targetLookX = 20; camState.targetLookY = 1.4; camState.targetLookZ = -0.5;
          camState.targetTheta = -0.34; camState.targetPhi = 0.9; camState.targetZoom = 1.55;
        } else if (preset === 'all') {
          camState.targetLookX = 0; camState.targetLookY = 1.2; camState.targetLookZ = 0;
          camState.targetTheta = -0.18; camState.targetPhi = 0.92; camState.targetZoom = 1.0;
        } else if (preset === 'top') {
          camState.targetTheta = 0; camState.targetPhi = 0.14;
          camState.targetZoom = 1.45;
        } else if (preset === 'front') {
          camState.targetTheta = 0; camState.targetPhi = 1.3;
          camState.targetZoom = 1.5;
        }
        needsRender = true;
      },
    };

    updateFrustum();
    syncVisuals();
    placeCamera();
    renderer.render(scene, camera);
    updateLabels();
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      if (restoreTimer) clearTimeout(restoreTimer);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      container.removeEventListener('contextmenu', onContextMenu);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('dblclick', onDblClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (slabTopMat.map) slabTopMat.map.dispose();
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [reloadSeq]);

  useEffect(() => {
    engineRef.current?.syncVisuals();
  }, [boundSlots, mode, selectedLocationId, visualStyle, motion, showColumns]);

  useEffect(() => {
    if (selectedLocationId) {
      engineRef.current?.flyToLocation(selectedLocationId);
    }
  }, [selectedLocationId]);

  const isBp = visualStyle === 'blueprint';

  if (webglError) {
    return (
      <div className={`flex ${heightClass} w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-center p-4`}>
        <div className="space-y-1">
          <p className="text-sm font-bold text-slate-700">ไม่สามารถเปิดมุมมอง 3D ได้บนอุปกรณ์นี้</p>
          <p className="text-xs text-slate-500">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border shadow-sm ${heightClass} ${
        isBp
          ? 'border-sky-500/30 bg-gradient-to-br from-[#0c1d36] via-[#06101e] to-[#050b16]'
          : 'border-slate-200/90 bg-gradient-to-br from-slate-50 via-[#edf2f7] to-[#dce5ef]'
      }`}
    >
      {/* Top-Left Legend */}
      <div
        className={`pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold backdrop-blur-md shadow-xs ${
          isBp ? 'border-sky-400/25 bg-slate-950/75 text-slate-200' : 'border-slate-200/90 bg-white/88 text-slate-700'
        }`}
      >
        <span className="font-black text-blue-600">B10</span>
        <span className="h-3 w-px bg-slate-300" />
        {mode === 'cycle-count' ? (
          <>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />เสร็จสิ้น</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />กำลังเช็ค</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-300 border border-slate-400" />รอตรวจ</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" />นับซ้ำ</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-500" />ที่เลือก</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />มีสต็อก</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />ใกล้หมด/หมด</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-300 border border-slate-400" />ว่าง</span>
          </>
        )}
      </div>

      {/* Top-Right Style & Motion Controls */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
        <div
          className={`flex items-center rounded-xl border p-0.5 backdrop-blur-md shadow-xs ${
            isBp ? 'border-sky-400/25 bg-slate-950/75' : 'border-slate-200/90 bg-white/90'
          }`}
        >
          <button
            type="button"
            onClick={() => setVisualStyle('clay')}
            className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              !isBp ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-300 hover:text-white'
            }`}
          >
            Clay
          </button>
          <button
            type="button"
            onClick={() => setVisualStyle('blueprint')}
            className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              isBp ? 'bg-sky-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Blueprint
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowColumns((c) => !c)}
          title="แสดง/ซ่อนเสาริมกำแพง"
          className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold backdrop-blur-md shadow-xs cursor-pointer transition ${
            showColumns
              ? 'border-blue-500 bg-blue-600 text-white'
              : isBp
                ? 'border-sky-400/25 bg-slate-950/75 text-slate-300 hover:bg-slate-900'
                : 'border-slate-200/90 bg-white/90 text-slate-700 hover:bg-slate-100'
          }`}
        >
          เสา
        </button>
        <button
          type="button"
          onClick={() => setMotion((m) => !m)}
          title={motion ? 'หยุดการเคลื่อนไหว' : 'เปิดการเคลื่อนไหว'}
          className={`flex h-7 w-7 items-center justify-center rounded-xl border backdrop-blur-md shadow-xs cursor-pointer transition ${
            isBp
              ? 'border-sky-400/25 bg-slate-950/75 text-sky-300 hover:bg-slate-900'
              : 'border-slate-200/90 bg-white/90 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {motion ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Three.js Canvas */}
      <div
        ref={containerRef}
        className="relative h-full w-full touch-none select-none overflow-hidden"
        style={{ cursor: 'grab' }}
      >
        <div ref={labelsRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden" />
      </div>

      {/* Hover Tooltip */}
      {hoveredInfo && (
        <div
          className="pointer-events-none absolute z-30 min-w-[152px] rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md"
          style={{
            left: Math.min(Math.max(hoveredInfo.x + 12, 8), (containerRef.current?.clientWidth || 400) - 168),
            top: Math.max(hoveredInfo.y - 62, 8),
          }}
        >
          <div className="font-mono text-xs font-black text-slate-900">
            {hoveredInfo.loc?.location_name || hoveredInfo.slot.label}
          </div>
          <div className="text-[10px] text-slate-500">
            {hoveredInfo.slot.zone} · {hoveredInfo.slot.type === 'double-rack' ? 'Double-Deep (3 ชั้น × 4 เลท)' : 'ชั้นวางมือเอื้อม 3 ชั้น'}
          </div>
          <div className={`mt-0.5 text-[10px] font-bold ${formatTooltipStatus(hoveredInfo.loc, mode).tone}`}>
            {formatTooltipStatus(hoveredInfo.loc, mode).label}
            {mode === 'cycle-count' && Number(hoveredInfo.loc?.recount_needed_count || 0) > 0 && (
              <span className="ml-1 text-rose-600">· นับซ้ำ {hoveredInfo.loc.recount_needed_count}</span>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Center Camera Bar */}
      <div
        className={`absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-xl border px-1.5 py-1 backdrop-blur-md shadow-md ${
          isBp ? 'border-sky-400/25 bg-slate-950/80 text-slate-200' : 'border-slate-200/90 bg-white/90 text-slate-700'
        }`}
        title="คลิกขวาหรือ Shift+ลาก เพื่อเลื่อนซ้าย-ขวาได้ทุกเวลา"
      >
        <button
          type="button"
          onClick={() => setNavMode('orbit')}
          className={`whitespace-nowrap rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
            navMode === 'orbit'
              ? 'bg-blue-600 text-white shadow-xs'
              : isBp ? 'hover:bg-sky-500/20 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          หมุน
        </button>
        <button
          type="button"
          onClick={() => setNavMode('pan')}
          className={`whitespace-nowrap rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
            navMode === 'pan'
              ? 'bg-blue-600 text-white shadow-xs'
              : isBp ? 'hover:bg-sky-500/20 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          เลื่อน
        </button>
        <span className={`mx-0.5 h-3.5 w-px ${isBp ? 'bg-sky-400/25' : 'bg-slate-300'}`} />
        {[
          { id: 'store', label: 'โฟกัส Store' },
          { id: 'all', label: 'ภาพรวม B10' },
          { id: 'top', label: 'Top' },
          { id: 'front', label: 'Front' },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => engineRef.current?.applyPreset(p.id)}
            className={`whitespace-nowrap rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              isBp ? 'hover:bg-sky-500/20 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {p.label}
          </button>
        ))}
        <span className={`mx-0.5 h-3.5 w-px ${isBp ? 'bg-sky-400/25' : 'bg-slate-300'}`} />
        <button
          type="button"
          onClick={() => {
            engineRef.current?.applyPreset('reset');
            onSelectLocation?.(null);
          }}
          title="รีเซ็ตมุมกล้อง"
          className={`flex items-center justify-center rounded-lg p-1 transition cursor-pointer ${
            isBp ? 'hover:bg-sky-500/20 hover:text-white' : 'hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Sleek Right-Side Slide-Over Inspector Drawer */}
      <aside
        aria-hidden={!selectedRecord}
        className={`absolute right-2.5 top-12 bottom-12 z-30 flex w-64 sm:w-72 flex-col overflow-hidden rounded-2xl border backdrop-blur-md shadow-xl transition-all duration-300 ease-out ${
          isBp
            ? 'border-sky-400/30 bg-slate-950/88 text-slate-100'
            : 'border-slate-200/90 bg-white/94 text-slate-900'
        } ${
          selectedRecord
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : 'translate-x-[115%] opacity-0 pointer-events-none'
        }`}
      >
        {selectedRecord && (() => {
          const { slot, loc } = selectedRecord;
          const stInfo = formatTooltipStatus(loc, mode);
          const recountCount = Number(loc?.recount_needed_count || 0);
          const stRaw = String(loc?.session_status || 'PENDING').toUpperCase();
          return (
            <>
              <div className={`flex items-start justify-between gap-2 border-b px-3.5 py-3 ${isBp ? 'border-sky-400/20' : 'border-slate-200/80'}`}>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-mono text-base font-black tracking-tight ${isBp ? 'text-sky-300' : 'text-blue-700'}`}>
                      {loc?.location_name || slot.label}
                    </span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${isBp ? 'bg-sky-500/20 text-sky-200' : 'bg-slate-100 text-slate-600'}`}>
                      {slot.zone}
                    </span>
                  </div>
                  <p className={`mt-0.5 truncate text-[10.5px] ${isBp ? 'text-slate-400' : 'text-slate-500'}`}>
                    {loc?.zone_name || slot.zone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectLocation?.(null)}
                  title="ปิดแถบรายละเอียด"
                  className={`rounded-lg p-1 transition cursor-pointer ${
                    isBp ? 'text-slate-400 hover:bg-slate-800 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3 text-xs">
                <div className={`rounded-xl border p-2.5 ${isBp ? 'border-sky-400/20 bg-slate-900/60' : 'border-slate-200/80 bg-slate-50/80'}`}>
                  <div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${isBp ? 'text-slate-400' : 'text-slate-500'}`}>
                    <Layers className="h-3.5 w-3.5" />
                    <span>โครงสร้างชั้นวาง</span>
                  </div>
                  <div className="mt-1 text-xs font-bold">
                    {slot.type === 'double-rack'
                      ? 'Double-Deep · 3 ชั้น × 4 เลท'
                      : 'ชั้นวางมือเอื้อม · 3 ชั้น'}
                  </div>
                  <div className={`mt-0.5 text-[10.5px] ${isBp ? 'text-slate-400' : 'text-slate-500'}`}>
                    {slot.type === 'double-rack' ? 'ความจุสูงสุด 12 พาเลท/ช่อง' : 'สำหรับสี/อุปกรณ์เบ็ดเตล็ด'}
                  </div>
                </div>

                {mode === 'cycle-count' ? (
                  <div className="space-y-2">
                    <div className={`rounded-xl border p-2.5 ${isBp ? 'border-sky-400/20 bg-slate-900/60' : 'border-slate-200/80 bg-slate-50/80'}`}>
                      <div className={`text-[10px] font-bold uppercase tracking-wide ${isBp ? 'text-slate-400' : 'text-slate-500'}`}>
                        สถานะตรวจนับรอบปัจจุบัน
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${
                          stRaw === 'COMPLETED' ? 'bg-emerald-500' : stRaw === 'IN_PROGRESS' ? 'bg-amber-500 animate-pulse' : 'bg-slate-400'
                        }`} />
                        <span className={`font-bold ${isBp ? 'text-slate-100' : stInfo.tone}`}>{stInfo.label}</span>
                      </div>
                    </div>

                    {recountCount > 0 && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-300/80 bg-rose-50/90 p-2.5 text-rose-700">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <div className="text-[11px] font-bold">รอนับซ้ำ {recountCount} รายการ</div>
                          <div className="text-[10px] opacity-85">พบยอดคลาดเคลื่อน ต้องตรวจสอบรอบ 2</div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className={`rounded-xl border p-2.5 ${isBp ? 'border-sky-400/20 bg-slate-900/60' : 'border-slate-200/80 bg-slate-50/80'}`}>
                      <div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${isBp ? 'text-slate-400' : 'text-slate-500'}`}>
                        <Package className="h-3.5 w-3.5" />
                        <span>สรุปสต็อกในคลังนี้</span>
                      </div>
                      <div className="mt-1 font-mono text-lg font-black">
                        {Number(loc?.skuCount || 0)} <span className="font-sans text-[11px] font-semibold opacity-70">SKU</span>
                      </div>
                      {Number(loc?.totalQty || 0) > 0 && (
                        <div className={`text-[10.5px] ${isBp ? 'text-slate-400' : 'text-slate-500'}`}>
                          รวม {Number(loc.totalQty).toLocaleString()} หน่วย
                        </div>
                      )}
                    </div>

                    {loc?.hasLowStock && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50/90 p-2.5 text-amber-800">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <div className="text-[11px] font-bold">มีรายการใกล้หมด / หมด</div>
                          <div className="text-[10px] opacity-85">กดปุ่มด้านล่างเพื่อดูรายการที่ต้องเติม</div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {onPrimaryAction && (
                <div className={`border-t p-3 ${isBp ? 'border-sky-400/20' : 'border-slate-200/80'}`}>
                  <button
                    type="button"
                    onClick={() => onPrimaryAction(loc)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
                  >
                    <span>{resolvedActionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          );
        })()}
      </aside>

      {/* WebGL Context Lost Recovery */}
      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/25 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-5 py-4 text-center shadow-lg">
            <p className="text-sm font-medium text-slate-800">
              กราฟิก 3D หยุดชั่วคราว (WebGL context lost)
            </p>
            <button
              type="button"
              onClick={() => setReloadSeq((s) => s + 1)}
              className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700 cursor-pointer"
            >
              โหลด 3D ใหม่
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
