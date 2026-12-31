import * as THREE from 'three';

/**
 * Building B10 Campus Module (mounted south of Building B9 in Unified Campus 3D View).
 * Exact 1:1 scale & alignment with Building B9:
 * - Both buildings: 120 units length (x: -60..+60), 18 structural bays (~10m real spacing across 180m)
 * - B9 south wall: z = +18.8, south sidewalk: z = +18.8..+19.8 (broken at 3 doors)
 * - Inter-building outdoor transfer road: z = +19.8..+30.0 (10.2 units, flush to BOTH buildings' doors!)
 * - B10 north sidewalk: world z = +30.0..+31.0 (broken at 3 doors), north wall: world z = +31.0
 * - B10 slab: 124 x 30 (local z: -15..+15), mounted at B10_CAMPUS_OFFSET_Z = 44.0 -> world z: +29.0..+59.0
 *
 * Performance: uses THREE.InstancedMesh for double-deep racks (A-G) and wire-mesh fence pickets,
 * plus cached materials and minimal shadow casters for smooth 60 FPS campus navigation.
 */
export const B10_CAMPUS_OFFSET_Z = 44.0;

export const B10_HALL = {
  width: 120,
  depth: 26,
  slabW: 124,
  slabD: 30,
};

const TRANSFER_ROAD_Z1 = 19.8;
const TRANSFER_ROAD_Z2 = 30.0;
const TRANSFER_ROAD_DEPTH = TRANSFER_ROAD_Z2 - TRANSFER_ROAD_Z1;
const TRANSFER_ROAD_CENTER_Z = (TRANSFER_ROAD_Z1 + TRANSFER_ROAD_Z2) / 2;

const RACK_ROWS = [
  { row: 'F', x: 14.3 },
  { row: 'E', x: 17.86 },
  { row: 'D', x: 21.42 },
  { row: 'C', x: 24.98 },
  { row: 'B', x: 28.54 },
  { row: 'A', x: 32.10 },
];

const BAY_Z_6 = [-7.25, -4.1, -0.95, 2.2, 5.35, 8.5];

const RACK_CARGO_PALETTE = [
  0x10b981, // muted emerald
  0x0ea5e9, // sky blue
  0x94a3b8, // slate
  0x64748b, // deep slate
  0xf59e0b, // warm amber (accent)
  0x38bdf8, // bright sky
];

function makeB10FloorTexture(style, isDark) {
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

  ctx.fillStyle = isBp
    ? (isDark ? '#061529' : '#e6f0fa')
    : (isDark ? '#111d30' : '#e8edf3');
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle architectural grid
  ctx.strokeStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.18)' : 'rgba(2,132,199,0.16)')
    : (isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.065)');
  ctx.lineWidth = 1.2;
  for (let x = -60; x <= 60; x += 5) {
    ctx.beginPath(); ctx.moveTo(wx(x), wz(-14)); ctx.lineTo(wx(x), wz(14)); ctx.stroke();
  }
  for (let z = -15; z <= 15; z += 5) {
    ctx.beginPath(); ctx.moveTo(wx(-62), wz(z)); ctx.lineTo(wx(62), wz(z)); ctx.stroke();
  }

  // Forklift Roads
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(14,165,233,0.16)' : 'rgba(14,165,233,0.12)')
    : (isDark ? '#1c2d48' : '#ffffff');
  fillWorldRect(-60.0, -1.5, -12.0, 1.5);
  fillWorldRect(-45.6, -12.6, -12.0, -9.8);
  fillWorldRect(-15.2, -12.6, -12.0, 12.8);
  fillWorldRect(-30.3, -15.0, -26.7, -12.6);
  fillWorldRect(1.2, -12.8, 3.4, 12.6);
  fillWorldRect(1.2, -12.8, 13.4, -9.4);
  fillWorldRect(7.6, -15.0, 11.2, -12.6);
  fillWorldRect(11.4, -10.2, 13.4, 12.6);
  // Inter-rack forklift aisles (~2.18u = ~3.27m real)
  fillWorldRect(15.0, -9.4, 17.16, 12.6);
  fillWorldRect(18.56, -9.4, 20.72, 12.6);
  fillWorldRect(22.12, -9.4, 24.28, 12.6);
  fillWorldRect(25.68, -9.4, 27.84, 12.6);
  fillWorldRect(29.24, -9.4, 31.40, 12.6);
  fillWorldRect(11.4, 10.4, 37.2, 12.6);
  fillWorldRect(32.8, -15.0, 37.2, 12.6);
  fillWorldRect(37.2, -4.8, 60.0, -2.0);
  fillWorldRect(37.2, 9.4, 60.0, 13.0);

  // Dashed amber/cyan centerlines
  ctx.strokeStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? 'rgba(56,189,248,0.55)' : 'rgba(245,158,11,0.78)');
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
  ctx.moveTo(wx(35.0), wz(-14.6)); ctx.lineTo(wx(35.0), wz(11.5));
  ctx.moveTo(wx(35.0), wz(-3.4)); ctx.lineTo(wx(59.0), wz(-3.4));
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer building perimeter wall trace
  ctx.strokeStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? 'rgba(148,163,184,0.38)' : '#64748b');
  ctx.lineWidth = 3;
  ctx.strokeRect(wx(-60), wz(-13), wx(60) - wx(-60), wz(13) - wz(-13));

  // Subtle 18-bay perimeter column ticks + width-axis ticks (West & East)
  ctx.fillStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? '#64748b' : '#475569');
  for (let i = 0; i <= 18; i++) {
    const cx = -60 + (120 / 18) * i;
    fillWorldRect(cx - 0.25, -13.25, cx + 0.25, -12.75);
    fillWorldRect(cx - 0.25, 12.75, cx + 0.25, 13.25);
  }
  [-6.5, 6.5].forEach((cz) => {
    fillWorldRect(-60.25, cz - 0.25, -59.75, cz + 0.25);
  });
  [-6.5, 0.0, 6.5].forEach((cz) => {
    fillWorldRect(59.75, cz - 0.25, 60.25, cz + 0.25);
  });

  // Floor zone borders
  ctx.strokeStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.4)' : 'rgba(2,132,199,0.35)')
    : (isDark ? 'rgba(148,163,184,0.3)' : 'rgba(100,116,139,0.45)');
  ctx.lineWidth = 1.6;
  ctx.strokeRect(wx(-11.8), wz(-12.8), wx(-5.8) - wx(-11.8), wz(12.8) - wz(-12.8));
  ctx.strokeRect(wx(-5.4), wz(-12.8), wx(1.0) - wx(-5.4), wz(12.8) - wz(-12.8));
  ctx.strokeRect(wx(37.4), wz(-12.8), wx(44.0) - wx(37.4), wz(-5.0) - wz(-12.8));
  ctx.strokeRect(wx(37.4), wz(-1.8), wx(44.0) - wx(37.4), wz(9.0) - wz(-1.8));
  ctx.strokeRect(wx(44.4), wz(-12.8), wx(59.8) - wx(44.4), wz(9.0) - wz(-12.8));

  // Uniform B9-scale doors/docks (3.6 units wide)
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.38)' : 'rgba(2,132,199,0.28)')
    : (isDark ? '#334155' : '#94a3b8');
  fillWorldRect(-61.3, -1.8, -60.0, 1.8);
  fillWorldRect(-30.3, -14.3, -26.7, -13.0);
  fillWorldRect(7.6, -14.3, 11.2, -13.0);
  fillWorldRect(33.2, -14.3, 36.8, -13.0);
  fillWorldRect(60.0, -5.2, 61.3, -1.6);
  fillWorldRect(60.0, 9.4, 61.3, 13.0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeTransferRoadTexture(style, isDark) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 192;
  const ctx = c.getContext('2d');
  const isBp = style === 'blueprint';

  const wx = (x) => ((x + 62) / 124) * c.width;
  const wz = (z) => ((z - TRANSFER_ROAD_Z1) / TRANSFER_ROAD_DEPTH) * c.height;

  // Outdoor paved transfer road surface (z: 19.8..30.0)
  ctx.fillStyle = isBp
    ? (isDark ? '#071a33' : '#dceaf9')
    : (isDark ? '#18263b' : '#d6dee8');
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle shoulder borders flush with B9 & B10 sidewalks
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.22)' : 'rgba(2,132,199,0.18)')
    : (isDark ? '#1f304a' : '#c7d2e0');
  ctx.fillRect(0, wz(19.8), c.width, wz(20.4) - wz(19.8));
  ctx.fillRect(0, wz(29.4), c.width, wz(30.0) - wz(29.4));

  // 3 straight inter-building forklift transfer lanes aligned 1:1 with B9 & B10 doors
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(14,165,233,0.22)' : 'rgba(14,165,233,0.16)')
    : (isDark ? '#243652' : '#f1f5f9');
  [-28.5, 9.4, 35.0].forEach((dx) => {
    ctx.fillRect(wx(dx - 2.0), wz(19.8), wx(dx + 2.0) - wx(dx - 2.0), wz(30.0) - wz(19.8));
  });

  // Crosswalk stripes at both ends of each transfer lane
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(125,211,252,0.5)' : 'rgba(2,132,199,0.35)')
    : (isDark ? 'rgba(226,232,240,0.45)' : 'rgba(255,255,255,0.92)');
  [-28.5, 9.4, 35.0].forEach((dx) => {
    for (let s = -1.5; s <= 1.5; s += 0.6) {
      ctx.fillRect(wx(dx + s - 0.15), wz(20.6), wx(dx + s + 0.15) - wx(dx + s - 0.15), wz(21.7) - wz(20.6));
      ctx.fillRect(wx(dx + s - 0.15), wz(28.1), wx(dx + s + 0.15) - wx(dx + s - 0.15), wz(29.2) - wz(28.1));
    }
  });

  // Dashed horizontal road divider (z = 24.9) + vertical transfer lane centerlines
  ctx.strokeStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? 'rgba(56,189,248,0.6)' : 'rgba(245,158,11,0.85)');
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(wx(-61), wz(TRANSFER_ROAD_CENTER_Z));
  ctx.lineTo(wx(61), wz(TRANSFER_ROAD_CENTER_Z));
  [-28.5, 9.4, 35.0].forEach((dx) => {
    ctx.moveTo(wx(dx), wz(20.0));
    ctx.lineTo(wx(dx), wz(29.8));
  });
  ctx.stroke();
  ctx.setLineDash([]);

  // Solid road edge lines
  ctx.strokeStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.55)' : 'rgba(2,132,199,0.45)')
    : (isDark ? 'rgba(148,163,184,0.38)' : '#94a3b8');
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, wz(19.85)); ctx.lineTo(c.width, wz(19.85));
  ctx.moveTo(0, wz(29.95)); ctx.lineTo(c.width, wz(29.95));
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildB10CampusGroup({ trackGeo, trackMat, initialStyle = 'clay', initialDark = false }) {
  const campusGroup = new THREE.Group();
  campusGroup.name = 'B10_Campus_Group';

  // Cached material pools to minimize GPU shader switches & draw state changes
  const clayMatCache = new Map();
  const bpMatCache = new Map();
  const getClayMat = (hex, roughness = 0.72, metalness = 0.06, opacity = 1, transparent = false) => {
    const key = `${hex}|${roughness}|${metalness}|${opacity}|${transparent ? 1 : 0}`;
    let mat = clayMatCache.get(key);
    if (!mat) {
      mat = trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness, metalness, transparent, opacity }));
      clayMatCache.set(key, mat);
    }
    return mat;
  };
  const sharedBpMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1e3a5f, roughness: 0.65, transparent: true, opacity: 0.22, depthWrite: false,
    emissive: 0x0284c7, emissiveIntensity: 0.08,
  }));
  const sharedBpEdgeMat = trackMat(new THREE.LineBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.52,
  }));

  const b10StyledMeshes = [];
  const b10BpEdges = [];

  const registerArch = (mesh, hex, { roughness = 0.72, metalness = 0.06, opacity = 1, transparent = false, edge = true } = {}) => {
    const clayMat = getClayMat(hex, roughness, metalness, opacity, transparent);
    const bpKey = 'shared';
    let bpMat = bpMatCache.get(bpKey);
    if (!bpMat) {
      bpMat = sharedBpMat;
      bpMatCache.set(bpKey, bpMat);
    }
    mesh.material = clayMat;
    mesh.raycast = () => {};
    b10StyledMeshes.push({ mesh, clayMat, bpMat });
    if (edge) {
      const el = new THREE.LineSegments(
        trackGeo(new THREE.EdgesGeometry(mesh.geometry, 25)),
        sharedBpEdgeMat
      );
      el.visible = false;
      el.raycast = () => {};
      mesh.add(el);
      b10BpEdges.push(el);
    }
    return mesh;
  };

  const addArchBox = (parent, w, h, d, x, y, z, hex, opts = {}) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)));
    m.position.set(x, y + h / 2, z);
    m.castShadow = Boolean(opts.castShadow);
    m.receiveShadow = opts.receiveShadow !== false;
    registerArch(m, hex, opts);
    parent.add(m);
    return m;
  };

  // ------------------------------------------------------------------
  // 1. Outdoor Inter-Building Transfer Road (world z: +19.8..+30.0, top at y = +0.02)
  // ------------------------------------------------------------------
  const transferTopMat = trackMat(new THREE.MeshStandardMaterial({
    map: makeTransferRoadTexture(initialStyle, initialDark),
    roughness: 0.94,
    metalness: 0.02,
  }));
  const transferSideMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x94a3b8, roughness: 0.88, metalness: 0.03,
  }));
  const transferGeo = trackGeo(new THREE.BoxGeometry(124, 1.0, TRANSFER_ROAD_DEPTH));
  const transferMesh = new THREE.Mesh(transferGeo, [
    transferSideMat, transferSideMat, transferTopMat, transferSideMat, transferSideMat, transferSideMat,
  ]);
  transferMesh.position.set(0, -0.48, TRANSFER_ROAD_CENTER_Z);
  transferMesh.receiveShadow = true;
  transferMesh.raycast = () => {};
  campusGroup.add(transferMesh);

  const transferEdge = new THREE.LineSegments(
    trackGeo(new THREE.EdgesGeometry(transferGeo)),
    sharedBpEdgeMat
  );
  transferEdge.visible = false;
  transferEdge.raycast = () => {};
  transferMesh.add(transferEdge);

  // ------------------------------------------------------------------
  // 2. Building B10 Root (offset to world z = +44.0 -> north wall z = +31.0, south wall z = +57.0)
  // ------------------------------------------------------------------
  const b10Root = new THREE.Group();
  b10Root.position.set(0, 0, B10_CAMPUS_OFFSET_Z);
  campusGroup.add(b10Root);

  // B10 Base Architectural Slab (124 x 30, top flush at y = 0)
  const b10SlabTopMat = trackMat(new THREE.MeshStandardMaterial({
    map: makeB10FloorTexture(initialStyle, initialDark),
    roughness: 0.92,
    metalness: 0.02,
  }));
  const b10SlabSideMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x94a3b8, roughness: 0.85, metalness: 0.04,
  }));
  const b10SlabGeo = trackGeo(new THREE.BoxGeometry(B10_HALL.slabW, 1.4, B10_HALL.slabD));
  const b10SlabMesh = new THREE.Mesh(b10SlabGeo, [
    b10SlabSideMat, b10SlabSideMat, b10SlabTopMat, b10SlabSideMat, b10SlabSideMat, b10SlabSideMat,
  ]);
  b10SlabMesh.position.y = -0.7;
  b10SlabMesh.receiveShadow = true;
  b10SlabMesh.raycast = () => {};
  b10Root.add(b10SlabMesh);

  const b10SlabEdge = new THREE.LineSegments(
    trackGeo(new THREE.EdgesGeometry(b10SlabGeo)),
    sharedBpEdgeMat
  );
  b10SlabEdge.visible = false;
  b10SlabEdge.raycast = () => {};
  b10SlabMesh.add(b10SlabEdge);

  // Narrow 1-person exterior sidewalks along B10's long sides (broken cleanly at doorways)
  const b10SidewalkMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xdbe2ea, roughness: 0.88, metalness: 0.02,
  }));
  const b10SidewalkCurbMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x94a3b8, roughness: 0.85,
  }));
  const addB10Sidewalk = (zCenter, startX, endX, openings = []) => {
    const swH = 0.14;
    const swW = 1.0;
    const sorted = [...openings].sort((a, b) => a[0] - b[0]);
    const isNorth = zCenter < 0;
    const curbZ = isNorth ? zCenter - swW / 2 + 0.04 : zCenter + swW / 2 - 0.04;
    const addSeg = (s, e) => {
      const len = e - s;
      if (len <= 0.05) return;
      const mid = (s + e) / 2;
      const sw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, swH, swW)), b10SidewalkMat);
      sw.position.set(mid, swH / 2, zCenter);
      sw.castShadow = false;
      sw.receiveShadow = true;
      sw.raycast = () => {};
      b10Root.add(sw);
      const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, swH + 0.015, 0.08)), b10SidewalkCurbMat);
      curb.position.set(mid, (swH + 0.015) / 2, curbZ);
      curb.castShadow = false;
      curb.receiveShadow = true;
      curb.raycast = () => {};
      b10Root.add(curb);
    };
    let cur = startX;
    sorted.forEach(([o1, o2]) => {
      if (o1 > cur) addSeg(cur, o1);
      cur = Math.max(cur, o2);
    });
    if (cur < endX) addSeg(cur, endX);
  };
  addB10Sidewalk(-13.5, -60.0, 60.0, [[-30.3, -26.7], [7.6, 11.2], [33.2, 36.8]]);
  addB10Sidewalk(13.5, -60.0, 60.0, []);

  // Toggleable 18-bay Structural Perimeter Columns + width-axis columns (synced with B9 `เสา`)
  const b10ColumnsGroup = new THREE.Group();
  b10ColumnsGroup.visible = false;
  for (let i = 0; i <= 18; i++) {
    const cx = -60 + (120 / 18) * i;
    addArchBox(b10ColumnsGroup, 0.36, 4.4, 0.36, cx, 0, -12.9, 0x64748b, {
      edge: false, transparent: true, opacity: 0.35,
    });
    addArchBox(b10ColumnsGroup, 0.36, 4.4, 0.36, cx, 0, 12.9, 0x64748b, {
      edge: false, transparent: true, opacity: 0.35,
    });
  }
  [-6.5, 6.5].forEach((cz) => {
    addArchBox(b10ColumnsGroup, 0.36, 4.4, 0.36, -59.9, 0, cz, 0x64748b, {
      edge: false, transparent: true, opacity: 0.35,
    });
  });
  [-6.5, 0.0, 6.5].forEach((cz) => {
    addArchBox(b10ColumnsGroup, 0.36, 4.4, 0.36, 59.9, 0, cz, 0x64748b, {
      edge: false, transparent: true, opacity: 0.35,
    });
  });
  b10Root.add(b10ColumnsGroup);

  // Toggleable Translucent Perimeter Factory Walls (with clean doorway cutouts)
  const b10WallsGroup = new THREE.Group();
  b10WallsGroup.visible = true;
  const wallCurbMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x94a3b8, roughness: 0.85, metalness: 0.05,
  }));
  const wallGlassMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xcbd5e1, roughness: 0.65, transparent: true, opacity: 0.14, depthWrite: false,
  }));
  const wallTopMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x64748b, roughness: 0.72, transparent: true, opacity: 0.48, depthWrite: false,
  }));
  const wallLintelMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x94a3b8, roughness: 0.7, transparent: true, opacity: 0.28, depthWrite: false,
  }));
  const wallJambMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x475569, roughness: 0.7,
  }));

  const addWallBox = (w, h, d, x, yCenter, z, mat) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, yCenter, z);
    m.castShadow = false;
    m.receiveShadow = false;
    m.raycast = () => {};
    b10WallsGroup.add(m);
  };

  const buildB10Wall = (axis, fixedCoord, start, end, openings = [], wallH = 4.4, doorH = 3.2) => {
    const curbH = 0.55;
    const topH = 0.16;
    const glassH = wallH - curbH - topH;
    const lintelH = wallH - doorH - topH;
    const sorted = [...openings].sort((a, b) => a[0] - b[0]);

    const addSpan = (s, e) => {
      const len = e - s;
      if (len <= 0.05) return;
      const mid = (s + e) / 2;
      const isX = axis === 'x';
      addWallBox(isX ? len : 0.24, curbH, isX ? 0.24 : len, isX ? mid : fixedCoord, curbH / 2, isX ? fixedCoord : mid, wallCurbMat);
      addWallBox(isX ? len : 0.2, glassH, isX ? 0.2 : len, isX ? mid : fixedCoord, curbH + glassH / 2, isX ? fixedCoord : mid, wallGlassMat);
      addWallBox(isX ? len : 0.28, topH, isX ? 0.28 : len, isX ? mid : fixedCoord, wallH - topH / 2, isX ? fixedCoord : mid, wallTopMat);
    };

    let cur = start;
    sorted.forEach(([o1, o2]) => {
      const cs = Math.max(start, o1);
      const ce = Math.min(end, o2);
      if (cs > cur) addSpan(cur, cs);
      const ow = ce - cs;
      if (ow > 0.05) {
        const mid = (cs + ce) / 2;
        const isX = axis === 'x';
        addWallBox(isX ? ow : 0.22, lintelH, isX ? 0.22 : ow, isX ? mid : fixedCoord, doorH + lintelH / 2, isX ? fixedCoord : mid, wallLintelMat);
        addWallBox(isX ? ow : 0.28, topH, isX ? 0.28 : ow, isX ? mid : fixedCoord, wallH - topH / 2, isX ? fixedCoord : mid, wallTopMat);
        addWallBox(0.22, doorH, 0.22, isX ? cs : fixedCoord, doorH / 2, isX ? fixedCoord : cs, wallJambMat);
        addWallBox(0.22, doorH, 0.22, isX ? ce : fixedCoord, doorH / 2, isX ? fixedCoord : ce, wallJambMat);
      }
      cur = Math.max(cur, ce);
    });
    if (cur < end) addSpan(cur, end);
  };

  buildB10Wall('x', -13.0, -60.0, 60.0, [[-30.3, -26.7], [7.6, 11.2], [33.2, 36.8]]);
  buildB10Wall('x', 13.0, -60.0, 60.0, []);
  buildB10Wall('z', -60.0, -13.0, 13.0, [[-1.8, 1.8]]);
  buildB10Wall('z', 60.0, -13.0, 13.0, [[-5.2, -1.6], [9.4, 13.0]]);
  b10Root.add(b10WallsGroup);

  // 2a. Office B10 Mezzanine (exact finalized geometry)
  [-59.2, -54.1].forEach((cx) => {
    [-10.6, 0.5, 11.9].forEach((cz) => {
      addArchBox(b10Root, 0.44, 3.2, 0.44, cx, 0, cz, 0x64748b, { edge: false });
    });
  });
  addArchBox(b10Root, 6.3, 0.35, 23.4, -56.65, 3.2, 0.8, 0xcbd5e1, { castShadow: true });
  addArchBox(b10Root, 2.2, 0.35, 1.8, -58.7, 3.2, -11.8, 0xcbd5e1);
  addArchBox(b10Root, 6.1, 2.5, 20.3, -56.65, 3.55, 2.35, 0xe0f2fe, { opacity: 0.86, transparent: true, castShadow: true });
  addArchBox(b10Root, 6.3, 0.25, 20.5, -56.65, 6.05, 2.35, 0x94a3b8, { castShadow: true });
  // West-aligned glass entrance door
  addArchBox(b10Root, 1.48, 2.05, 0.14, -58.85, 3.55, -7.82, 0x475569, { edge: false });
  addArchBox(b10Root, 1.32, 1.92, 0.18, -58.85, 3.61, -7.82, 0x38bdf8, { opacity: 0.45, transparent: true, edge: false });
  addArchBox(b10Root, 0.06, 0.55, 0.24, -58.28, 4.35, -7.82, 0x0f172a, { edge: false });
  // Balcony perimeter railings & inner stairwell guard rail
  addArchBox(b10Root, 2.2, 0.1, 0.1, -58.7, 4.45, -12.68, 0x475569, { edge: false });
  addArchBox(b10Root, 0.1, 0.95, 0.1, -59.75, 3.55, -12.68, 0x475569, { edge: false });
  addArchBox(b10Root, 0.1, 0.95, 0.1, -57.65, 3.55, -12.68, 0x475569, { edge: false });
  addArchBox(b10Root, 0.1, 0.1, 4.88, -59.75, 4.45, -10.24, 0x475569, { edge: false });
  addArchBox(b10Root, 0.1, 0.95, 0.1, -59.75, 3.55, -10.24, 0x475569, { edge: false });
  addArchBox(b10Root, 0.1, 0.1, 3.1, -53.55, 4.45, -9.35, 0x475569, { edge: false });
  addArchBox(b10Root, 0.1, 0.95, 0.1, -53.55, 3.55, -10.85, 0x475569, { edge: false });
  addArchBox(b10Root, 4.05, 0.1, 0.1, -55.58, 4.45, -10.92, 0x475569, { edge: false });
  addArchBox(b10Root, 4.05, 0.08, 0.08, -55.58, 4.0, -10.92, 0x64748b, { edge: false });
  // Ground-floor shoe rack at foot of stairs
  addArchBox(b10Root, 1.4, 0.72, 0.45, -50.8, 0, -12.6, 0xd6b084, { edge: false });
  addArchBox(b10Root, 1.25, 0.08, 0.32, -50.8, 0.25, -12.6, 0x334155, { edge: false });
  addArchBox(b10Root, 1.25, 0.08, 0.32, -50.8, 0.5, -12.6, 0x475569, { edge: false });
  // Steeper 2-flight open-underneath steel staircase with flat mid-landing & dual handrails
  const lowRun = 2.4;
  const midY = 1.6;
  const lowLen = Math.hypot(lowRun, midY);
  const lowAngle = -Math.atan2(midY, lowRun);
  [-12.55, -11.05].forEach((sz) => {
    const s = addArchBox(b10Root, lowLen, 0.15, 0.1, -52.8, 0.72, sz, 0x475569, { edge: false });
    s.rotation.z = lowAngle;
  });
  for (let s = 0; s < 5; s++) {
    const t = (s + 0.5) / 5;
    addArchBox(b10Root, 0.46, 0.08, 1.48, -51.6 - t * lowRun, t * midY, -11.8, 0x94a3b8, { edge: false });
  }
  [-12.58, -11.02].forEach((sz) => {
    const r = addArchBox(b10Root, lowLen, 0.09, 0.09, -52.8, 1.65, sz, 0xf59e0b, { edge: false });
    r.rotation.z = lowAngle;
    addArchBox(b10Root, 0.08, 0.9, 0.08, -51.6, 0, sz, 0x475569, { edge: false });
    addArchBox(b10Root, 0.08, 0.9, 0.08, -54.0, midY, sz, 0x475569, { edge: false });
  });
  addArchBox(b10Root, 1.04, 0.14, 1.58, -54.5, midY - 0.08, -11.8, 0xcbd5e1, { edge: false });
  [-12.58, -11.02].forEach((sz) => {
    addArchBox(b10Root, 1.04, 0.09, 0.09, -54.5, midY + 0.85, sz, 0xf59e0b, { edge: false });
  });
  const upRun = 2.6;
  const upLen = Math.hypot(upRun, midY);
  const upAngle = -Math.atan2(midY, upRun);
  [-12.55, -11.05].forEach((sz) => {
    const s = addArchBox(b10Root, upLen, 0.15, 0.1, -56.3, 2.32, sz, 0x475569, { edge: false });
    s.rotation.z = upAngle;
  });
  for (let s = 0; s < 5; s++) {
    const t = (s + 0.5) / 5;
    addArchBox(b10Root, 0.5, 0.08, 1.48, -55.0 - t * upRun, midY + t * midY, -11.8, 0x94a3b8, { edge: false });
  }
  [-12.58, -11.02].forEach((sz) => {
    const r = addArchBox(b10Root, upLen, 0.09, 0.09, -56.3, 3.25, sz, 0xf59e0b, { edge: false });
    r.rotation.z = upAngle;
    addArchBox(b10Root, 0.08, 0.9, 0.08, -55.0, midY, sz, 0x475569, { edge: false });
    addArchBox(b10Root, 0.08, 0.9, 0.08, -57.6, 3.2, sz, 0x475569, { edge: false });
  });
  // East-facing IPC work area underneath Office B10
  addArchBox(b10Root, 4.8, 0.08, 7.6, -56.6, 0, 7.3, 0xe0f2fe, { edge: false });
  [4.9, 7.3, 9.7].forEach((dz) => {
    addArchBox(b10Root, 1.1, 0.78, 1.9, -55.5, 0, dz, 0x94a3b8, { edge: false });
    addArchBox(b10Root, 0.12, 0.42, 0.6, -55.15, 0.78, dz, 0x0f172a, { edge: false });
    addArchBox(b10Root, 0.52, 0.48, 0.52, -56.65, 0, dz, 0x475569, { edge: false });
  });

  // 2b. Bend + Punching B10
  const addSteelPallet = (px, pz) => {
    addArchBox(b10Root, 1.6, 0.14, 1.25, px, 0, pz, 0xd6b084, { edge: false });
    addArchBox(b10Root, 1.48, 0.34, 1.12, px, 0.14, pz, 0x94a3b8, { roughness: 0.48, metalness: 0.35, edge: false });
    addArchBox(b10Root, 1.44, 0.06, 1.08, px, 0.48, pz, 0xcbd5e1, { roughness: 0.38, metalness: 0.45, edge: false });
  };
  [-47, -40, -33, -26, -19].forEach((mx) => {
    addArchBox(b10Root, 4.2, 1.65, 2.2, mx, 0, -7.6, 0xdbeafe, { roughness: 0.78, castShadow: true });
    addArchBox(b10Root, 2.8, 0.65, 1.1, mx, 1.65, -7.9, 0x93c5fd, { roughness: 0.65, edge: false });
    addSteelPallet(mx + 1.55, -4.8);
    addSteelPallet(mx + 1.55, -3.1);

    addArchBox(b10Root, 4.8, 1.9, 2.8, mx, 0, 9.4, 0xcbd5e1, { roughness: 0.78, castShadow: true });
    addArchBox(b10Root, 2.6, 0.85, 1.7, mx, 1.9, 9.4, 0x818cf8, { roughness: 0.65, edge: false });
    addArchBox(b10Root, 4.6, 0.82, 2.0, mx, 0, 6.9, 0x1e293b, { roughness: 0.55 });
    addArchBox(b10Root, 4.2, 0.08, 1.65, mx, 0.82, 6.9, 0x475569, { edge: false });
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
      addArchBox(b10Root, 0.14, h, 0.14, x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t, 0xf59e0b, { edge: false });
    }
    [0.65, 1.55, h - 0.1].forEach((ry) => {
      if (isHoriz) addArchBox(b10Root, len, 0.1, 0.1, cx, ry, cz, 0x475569, { edge: false });
      else addArchBox(b10Root, 0.1, 0.1, len, cx, ry, cz, 0x475569, { edge: false });
    });
  };
  addSafetyFenceLine(-50.5, -9.5, -15.4, -9.5, 2.65);
  addSafetyFenceLine(-50.5, -9.5, -50.5, -1.7, 2.65);
  addSafetyFenceLine(-15.4, -9.5, -15.4, -1.7, 2.65);
  addSafetyFenceLine(-15.4, 1.7, -15.4, 12.2, 2.65);
  [-43.5, -36.5, -29.5, -22.5].forEach((fx) => {
    addSafetyFenceLine(fx, -9.5, fx, -1.7, 2.65);
  });

  // 2c. Spare, Foam & Wood Pallets
  [-9.8, -7.8].forEach((sx) => {
    [-9.0, -4.5, 4.5, 9.0].forEach((sz) => {
      addArchBox(b10Root, 1.6, 1.15, 2.0, sx, 0, sz, 0xcbd5e1, { roughness: 0.8, castShadow: true });
    });
  });
  [-3.6, -1.2].forEach((fx) => {
    [-9.5, -5.8, -2.2].forEach((fz) => {
      addArchBox(b10Root, 1.6, 1.5, 2.4, fx, 0, fz, 0xf8fafc, { roughness: 0.9, castShadow: true });
    });
  });
  [-3.6, -1.2].forEach((px) => {
    [2.6, 6.2, 9.8].forEach((pz) => {
      addArchBox(b10Root, 1.6, 1.1, 2.2, px, 0, pz, 0xd6b084, { roughness: 0.85, castShadow: true });
    });
  });

  // 2d. Store Desk (aligned dead-on Door 2 x=+9.4) & Pre area
  addArchBox(b10Root, 3.6, 0.1, 7.8, 9.3, 0, -4.9, 0xe2e8f0, { edge: false });
  [-7.3, -4.9, -2.5].forEach((dz) => {
    addArchBox(b10Root, 1.8, 0.78, 1.1, 9.3, 0, dz, 0x94a3b8, { edge: false });
    addArchBox(b10Root, 0.55, 0.42, 0.12, 9.3, 0.78, dz - 0.2, 0x0f172a, { edge: false });
  });
  addArchBox(b10Root, 3.6, 0.1, 10.6, 9.3, 0, 4.8, 0xdbeafe, { edge: false });
  [1.4, 4.4, 7.4].forEach((pz) => {
    addArchBox(b10Root, 2.0, 0.95, 1.8, 9.3, 0, pz, 0x38bdf8, { roughness: 0.65, castShadow: true });
  });

  // 2e. Restroom & Hand-reach Shelves R-8..R-10 floor pad
  addArchBox(b10Root, 7.6, 2.8, 2.8, 23.2, 0, -11.6, 0xf1f5f9, { roughness: 0.8, castShadow: true });
  addArchBox(b10Root, 7.8, 0.22, 3.0, 23.2, 2.8, -11.6, 0x94a3b8, { edge: false });
  addArchBox(b10Root, 5.4, 0.08, 2.8, 16.3, 0, -11.6, 0xfef9c3, { edge: false });

  // 2f. Split Steel Staging Pads (clear East-West road at z: -4.8..-2.0)
  addArchBox(b10Root, 6.4, 0.1, 7.8, 40.7, 0, -8.9, 0xe2e8f0, { edge: false });
  addArchBox(b10Root, 6.4, 0.1, 10.8, 40.7, 0, 3.6, 0xe2e8f0, { edge: false });
  [-9.5, -6.8, 1.8, 4.6, 7.2].forEach((sz, idx) => {
    addArchBox(b10Root, 4.2, idx % 2 === 0 ? 0.8 : 1.1, 1.8, 40.7, 0, sz, 0x64748b, { roughness: 0.65, castShadow: true });
  });

  // 2g. Wire-Mesh Fences (vertical pickets merged into ONE InstancedMesh!)
  const wirePicketMatrices = [];
  const tmpObj = new THREE.Object3D();
  const addWireFenceSegment = (xPos, zStart, zEnd, height = 3.45) => {
    const len = zEnd - zStart;
    const cz = (zStart + zEnd) / 2;
    [0.2, height * 0.45, height * 0.82, height - 0.1].forEach((ry) => {
      addArchBox(b10Root, 0.09, 0.09, len, xPos, ry, cz, 0x64748b, { edge: false });
    });
    for (let pz = zStart; pz <= zEnd + 0.05; pz += 2.6) {
      addArchBox(b10Root, 0.16, height, 0.16, xPos, 0, Math.min(pz, zEnd), 0x334155, { edge: false });
    }
    for (let wz = zStart + 0.35; wz < zEnd - 0.1; wz += 0.55) {
      tmpObj.position.set(xPos, 0.15 + (height - 0.2) / 2, wz);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.set(1, height - 0.2, 1);
      tmpObj.updateMatrix();
      wirePicketMatrices.push(tmpObj.matrix.clone());
    }
  };
  addWireFenceSegment(-5.6, -12.8, 12.8, 2.8);
  addWireFenceSegment(44.2, -12.9, -5.2, 3.45);
  addWireFenceSegment(44.2, -1.6, 9.0, 3.45);
  addArchBox(b10Root, 0.24, 0.28, 3.8, 44.2, 3.4, -3.4, 0xf59e0b, { edge: false });

  const wirePicketClayMat = getClayMat(0x94a3b8, 0.72, 0.06);
  const wirePicketInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.04, 1, 0.04)),
    wirePicketClayMat,
    wirePicketMatrices.length
  );
  wirePicketMatrices.forEach((mat4, idx) => wirePicketInst.setMatrixAt(idx, mat4));
  wirePicketInst.instanceMatrix.needsUpdate = true;
  wirePicketInst.castShadow = false;
  wirePicketInst.receiveShadow = false;
  wirePicketInst.frustumCulled = false;
  wirePicketInst.raycast = () => {};
  b10Root.add(wirePicketInst);

  // 2h. Real Sloped 3D Loading Ramp (x: +44.2..+60.0, z: +9.5..+12.9, y: 0 -> 1.35)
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
  b10Root.add(rampMesh);
  addArchBox(b10Root, rampLen, 0.55, 0.32, 44.2 + rampLen / 2, 0, 9.35, 0xf59e0b, { edge: false });
  addArchBox(b10Root, rampLen, 0.18, 0.36, 44.2 + rampLen / 2, 0.55, 9.35, 0x334155, { edge: false });

  // 2i. Trimmed Warehouse Staging Pallets
  [47.5, 52.0, 56.5].forEach((wxPos) => {
    [-9.8, -6.8, 0.6, 3.8, 6.8].forEach((wzPos, i) => {
      const col = i % 2 === 0 ? 0x94a3b8 : 0xcbd5e1;
      addArchBox(b10Root, 2.8, 1.25, 2.0, wxPos, 0, wzPos, col, { roughness: 0.78, castShadow: true });
    });
  });

  // ------------------------------------------------------------------
  // 3. Instanced Double-Deep Store Racks A-G (42 slots -> ~10 draw calls!)
  // ------------------------------------------------------------------
  const b10PostClayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.2 }));
  const b10PostBpMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x38bdf8, roughness: 0.6, transparent: true, opacity: 0.48, depthWrite: false,
  }));
  const b10BeamClayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.46, metalness: 0.1 }));
  const b10BeamBpMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x0ea5e9, roughness: 0.6, transparent: true, opacity: 0.4, depthWrite: false,
  }));
  const palletClayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd6b084, roughness: 0.85 }));
  const palletBpMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1e3a5f, roughness: 0.65, transparent: true, opacity: 0.22, depthWrite: false,
  }));
  const shelfFrameMat = getClayMat(0x475569, 0.65);

  const cargoClayMats = RACK_CARGO_PALETTE.map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6, metalness: 0.05 }))
  );
  const cargoBpMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1e3a5f, roughness: 0.62, transparent: true, opacity: 0.24, depthWrite: false,
    emissive: 0x0284c7, emissiveIntensity: 0.08,
  }));

  const rackSlotList = [
    ...RACK_ROWS.flatMap(({ row, x }) => BAY_Z_6.map((z, idx) => ({ row, idx, x, z }))),
    ...BAY_Z_6.map((z, idx) => ({ row: 'G', idx, x: 4.6, z })),
  ];

  const hw = 1.38 / 2 - 0.08;
  const hd = 2.95 / 2 - 0.08;
  const tiers = [0.22, 1.46, 2.7];

  const postMatrices = [];
  const beamZMatrices = [];
  const beamXMatrices = [];
  const palletMatrices = [];
  const cargoMatricesByColor = RACK_CARGO_PALETTE.map(() => []);

  rackSlotList.forEach(({ x, z }, slotIdx) => {
    [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]].forEach(([px, pz]) => {
      tmpObj.position.set(x + px, 2.0, z + pz);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      postMatrices.push(tmpObj.matrix.clone());
    });

    tiers.forEach((ty, tIdx) => {
      [-hw, hw].forEach((bx) => {
        tmpObj.position.set(x + bx, ty, z);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        beamZMatrices.push(tmpObj.matrix.clone());
      });
      [-hd, hd].forEach((bz) => {
        tmpObj.position.set(x, ty, z + bz);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        beamXMatrices.push(tmpObj.matrix.clone());
      });

      [-0.33, 0.33].forEach((offX, oxIdx) => {
        [-0.66, 0.66].forEach((offZ, ozIdx) => {
          tmpObj.position.set(x + offX, ty + 0.12, z + offZ);
          tmpObj.rotation.set(0, 0, 0);
          tmpObj.scale.set(1, 1, 1);
          tmpObj.updateMatrix();
          palletMatrices.push(tmpObj.matrix.clone());

          const seed = (slotIdx * 7 + tIdx * 3 + oxIdx * 5 + ozIdx * 2) % 11;
          if (tIdx === 2 && seed === 0) return;

          const colorIdx = (slotIdx + tIdx * 2 + oxIdx + ozIdx) % cargoClayMats.length;
          tmpObj.position.set(x + offX, ty + 0.19 + 0.39, z + offZ);
          tmpObj.scale.set(1, tIdx === 2 ? 0.85 : 1, 1);
          tmpObj.updateMatrix();
          cargoMatricesByColor[colorIdx].push(tmpObj.matrix.clone());
        });
      });
    });
  });

  const makeInst = (geo, mat, matrices, castShadow = false, receiveShadow = false) => {
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((m4, idx) => inst.setMatrixAt(idx, m4));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    inst.frustumCulled = false;
    inst.raycast = () => {};
    b10Root.add(inst);
    return inst;
  };

  const b10PostInst = makeInst(trackGeo(new THREE.BoxGeometry(0.12, 4.0, 0.12)), b10PostClayMat, postMatrices, false, false);
  const b10BeamZInst = makeInst(trackGeo(new THREE.BoxGeometry(0.09, 0.11, 2.85)), b10BeamClayMat, beamZMatrices, false, false);
  const b10BeamXInst = makeInst(trackGeo(new THREE.BoxGeometry(1.28, 0.1, 0.09)), b10BeamClayMat, beamXMatrices, false, false);
  const b10PalletInst = makeInst(trackGeo(new THREE.BoxGeometry(0.56, 0.13, 1.18)), palletClayMat, palletMatrices, false, false);
  const boxGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.78, 1.12));
  const b10CargoInsts = cargoMatricesByColor.map((matrices, cIdx) =>
    makeInst(boxGeo, cargoClayMats[cIdx], matrices, true, true)
  );

  // Hand-reach 3-tier shelves R-8, R-9, R-10 next to Restroom with colorful paint cans
  const paintCanGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8));
  const canColors = [0xf43f5e, 0x0ea5e9, 0x10b981, 0xf59e0b, 0x8b5cf6];
  const canMats = canColors.map((hex) => getClayMat(hex, 0.35));
  const shelfBoards = [];
  const handShelfXs = [14.8, 16.3, 17.8];
  handShelfXs.forEach((sx) => {
    const g = new THREE.Group();
    g.position.set(sx, 0, -11.6);
    const sHw = 0.4;
    const sHd = 0.95;
    [[-sHw, -sHd], [sHw, -sHd], [-sHw, sHd], [sHw, sHd]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 1.65, 0.06)), shelfFrameMat);
      post.position.set(px, 0.825, pz);
      post.raycast = () => {};
      g.add(post);
    });
    [0.18, 0.72, 1.26].forEach((sy, sIdx) => {
      const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.06, 1.96)), cargoClayMats[2]);
      board.position.set(0, sy, 0);
      board.raycast = () => {};
      g.add(board);
      shelfBoards.push(board);
      [-0.6, -0.2, 0.2, 0.6].forEach((cz, ci) => {
        const can = new THREE.Mesh(paintCanGeo, canMats[(sIdx + ci) % canMats.length]);
        can.position.set(ci % 2 === 0 ? -0.15 : 0.15, sy + 0.14, cz);
        can.raycast = () => {};
        g.add(can);
      });
    });
    b10Root.add(g);
  });

  // Lightweight invisible hit-proxies for all 45 canonical B10 Store slots (A1-A6..G1-G6 + R-8..R-10)
  const b10Pickables = [];
  const b10SlotMap = new Map();
  const proxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const doubleProxyGeo = trackGeo(new THREE.BoxGeometry(1.56, 4.2, 3.05));
  const handProxyGeo = trackGeo(new THREE.BoxGeometry(1.05, 1.85, 2.1));

  rackSlotList.forEach(({ row, idx, x, z }) => {
    const code = `${row}${idx + 1}`;
    const slotInfo = {
      slotId: code,
      label: code,
      zone: `Rack ${row}`,
      type: 'double-rack',
      localX: x,
      localZ: z,
      worldX: x,
      worldZ: z + B10_CAMPUS_OFFSET_Z,
      w: 1.38,
      d: 2.95,
      h: 4.0,
    };
    const proxy = new THREE.Mesh(doubleProxyGeo, proxyMat);
    proxy.position.set(x, 2.1, z);
    proxy.userData.b10Slot = slotInfo;
    b10Root.add(proxy);
    b10Pickables.push(proxy);
    b10SlotMap.set(code, slotInfo);
  });

  [
    { code: 'R-8', x: 14.8 },
    { code: 'R-9', x: 16.3 },
    { code: 'R-10', x: 17.8 },
  ].forEach(({ code, x }) => {
    const slotInfo = {
      slotId: code,
      label: code,
      zone: 'วางของใช้เบ็ดเตล็ด',
      type: 'hand-shelf',
      localX: x,
      localZ: -11.6,
      worldX: x,
      worldZ: -11.6 + B10_CAMPUS_OFFSET_Z,
      w: 0.9,
      d: 2.0,
      h: 1.65,
    };
    const proxy = new THREE.Mesh(handProxyGeo, proxyMat);
    proxy.position.set(x, 0.925, -11.6);
    proxy.userData.b10Slot = slotInfo;
    b10Root.add(proxy);
    b10Pickables.push(proxy);
    b10SlotMap.set(code, slotInfo);
  });

  // Single sky-blue selection highlight wireframe for clicked B10 rack
  const b10SelectBox = new THREE.LineSegments(
    trackGeo(new THREE.EdgesGeometry(trackGeo(new THREE.BoxGeometry(1, 1, 1)))),
    trackMat(new THREE.LineBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.95 }))
  );
  b10SelectBox.visible = false;
  b10SelectBox.raycast = () => {};
  b10Root.add(b10SelectBox);

  const setSelectedB10Slot = (slotId) => {
    const info = slotId ? b10SlotMap.get(slotId) : null;
    if (!info) {
      b10SelectBox.visible = false;
      return;
    }
    b10SelectBox.scale.set(info.w + 0.28, info.h + 0.24, info.d + 0.28);
    b10SelectBox.position.set(info.localX, info.h / 2 + 0.06, info.localZ);
    b10SelectBox.visible = true;
  };

  // ------------------------------------------------------------------
  // 4. Animated Inter-Building Transfer Forklift (B9 <-> Transfer Road <-> B10 Ramp)
  // ------------------------------------------------------------------
  const transferForklift = new THREE.Group();
  transferForklift.rotation.order = 'YXZ';
  const flBodyClay = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 }));
  const flBodyBp = trackMat(new THREE.MeshStandardMaterial({
    color: 0x38bdf8, roughness: 0.45, emissive: 0x0ea5e9, emissiveIntensity: 0.35,
  }));
  const flCabMat = getClayMat(0x334155, 0.7);
  const flMastMat = getClayMat(0x1e293b, 0.75);
  const flForkMat = getClayMat(0x64748b, 0.6);
  const flBeaconMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.85,
  }));
  const flWheelMat = getClayMat(0x1e293b, 0.9);

  const flBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.0, 1.32)), flBodyClay);
  flBody.position.set(0, 0.8, 0);
  flBody.castShadow = true;
  flBody.raycast = () => {};
  transferForklift.add(flBody);

  const flCab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 1.0, 1.04)), flCabMat);
  flCab.position.set(-0.2, 1.8, 0);
  flCab.raycast = () => {};
  transferForklift.add(flCab);

  [-0.4, 0.4].forEach((mz) => {
    const mast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 2.1, 0.14)), flMastMat);
    mast.position.set(1.05, 1.25, mz);
    mast.raycast = () => {};
    transferForklift.add(mast);
    const fork = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.1, 0.18)), flForkMat);
    fork.position.set(1.55, 0.35, mz * 0.85);
    fork.raycast = () => {};
    transferForklift.add(fork);
  });

  const flBeacon = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 10)), flBeaconMat);
  flBeacon.position.set(-0.2, 2.44, 0);
  flBeacon.raycast = () => {};
  transferForklift.add(flBeacon);

  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10));
  [[-0.68, -0.68], [-0.68, 0.68], [0.68, -0.68], [0.68, 0.68]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, flWheelMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, 0.28, wz);
    w.raycast = () => {};
    transferForklift.add(w);
  });

  transferForklift.position.set(20.0, 0, 8.4);
  campusGroup.add(transferForklift);

  const rampSlopeAngle = Math.atan2(1.35, 15.8);
  const updateTransferForklift = (animTime) => {
    // Smooth 4-leg inter-building patrol (ping-pong) aligned to B10_CAMPUS_OFFSET_Z = 44.0:
    // Leg 1: B9 Bend-Punch road (z = +8.4, x: +20.0 -> +35.0, len = 15.0)
    // Leg 2: B9 Door 3 -> Transfer Road -> B10 Door 3 -> Store Main Road (x = +35.0, z: +8.4 -> +55.5, len = 47.1)
    // Leg 3: B10 South Loading Ramp approach (z = +55.5, x: +35.0 -> +44.2, len = 9.2)
    // Leg 4: Climb sloped B10 Loading Ramp (z = +55.2, x: +44.2 -> +57.5, y: 0 -> 1.136, len = 13.3)
    const leg1 = 15.0;
    const leg2 = 47.1;
    const leg3 = 9.2;
    const leg4 = 13.3;
    const total = leg1 + leg2 + leg3 + leg4;
    const cycle = (animTime * 0.115) % 2;
    const forward = cycle < 1;
    const u = forward ? cycle : 2 - cycle;
    const d = u * total;

    if (d <= leg1) {
      transferForklift.position.set(20.0 + d, 0, 8.4);
      transferForklift.rotation.set(0, forward ? 0 : Math.PI, 0);
    } else if (d <= leg1 + leg2) {
      const zDist = d - leg1;
      transferForklift.position.set(35.0, 0, 8.4 + zDist);
      transferForklift.rotation.set(0, forward ? -Math.PI / 2 : Math.PI / 2, 0);
    } else if (d <= leg1 + leg2 + leg3) {
      const xDist = d - leg1 - leg2;
      transferForklift.position.set(35.0 + xDist, 0, 55.5);
      transferForklift.rotation.set(0, forward ? 0 : Math.PI, 0);
    } else {
      const rx = d - leg1 - leg2 - leg3;
      const ry = (rx / 15.8) * 1.35;
      transferForklift.position.set(44.2 + rx, ry, 55.2);
      transferForklift.rotation.set(0, forward ? 0 : Math.PI, forward ? rampSlopeAngle : -rampSlopeAngle);
    }
  };

  let lastStyleKey = `${initialStyle}:${initialDark ? 1 : 0}`;

  const updateB10Floor = (style, isDark) => {
    const isBp = style === 'blueprint';
    const nextKey = `${style}:${isDark ? 1 : 0}`;

    if (nextKey !== lastStyleKey) {
      lastStyleKey = nextKey;
      if (b10SlabTopMat.map) b10SlabTopMat.map.dispose();
      b10SlabTopMat.map = makeB10FloorTexture(style, isDark);
      b10SlabTopMat.needsUpdate = true;

      if (transferTopMat.map) transferTopMat.map.dispose();
      transferTopMat.map = makeTransferRoadTexture(style, isDark);
      transferTopMat.needsUpdate = true;
    }

    const sideHex = isBp ? (isDark ? 0x081e36 : 0x93c5fd) : (isDark ? 0x0b1526 : 0x94a3b8);
    const edgeHex = isDark ? 0x38bdf8 : 0x0284c7;

    b10SlabSideMat.color.setHex(sideHex);
    b10SlabEdge.visible = isBp;
    sharedBpEdgeMat.color.setHex(edgeHex);

    transferSideMat.color.setHex(sideHex);
    transferEdge.visible = isBp;

    sharedBpMat.color.setHex(isDark ? 0x1e3a5f : 0x93c5fd);
    sharedBpMat.emissive.setHex(isDark ? 0x0284c7 : 0x0ea5e9);
    sharedBpMat.emissiveIntensity = isDark ? 0.08 : 0.06;

    for (let i = 0; i < b10StyledMeshes.length; i++) {
      const rec = b10StyledMeshes[i];
      rec.mesh.material = isBp ? rec.bpMat : rec.clayMat;
    }
    for (let i = 0; i < b10BpEdges.length; i++) {
      b10BpEdges[i].visible = isBp;
    }

    wirePicketInst.material = isBp ? sharedBpMat : wirePicketClayMat;
    b10PostInst.material = isBp ? b10PostBpMat : b10PostClayMat;
    b10BeamZInst.material = isBp ? b10BeamBpMat : b10BeamClayMat;
    b10BeamXInst.material = isBp ? b10BeamBpMat : b10BeamClayMat;
    b10PalletInst.material = isBp ? palletBpMat : palletClayMat;
    for (let cIdx = 0; cIdx < b10CargoInsts.length; cIdx++) {
      b10CargoInsts[cIdx].material = isBp ? cargoBpMat : cargoClayMats[cIdx];
    }
    for (let i = 0; i < shelfBoards.length; i++) {
      shelfBoards[i].material = isBp ? cargoBpMat : cargoClayMats[2];
    }
    flBody.material = isBp ? flBodyBp : flBodyClay;

    b10SidewalkMat.color.setHex(isBp ? (isDark ? 0x0c2442 : 0xcbe0f7) : (isDark ? 0x24344d : 0xdbe2ea));
    b10SidewalkCurbMat.color.setHex(isBp ? 0x38bdf8 : (isDark ? 0x475569 : 0x94a3b8));

    wallCurbMat.color.setHex(isBp ? 0x0ea5e9 : (isDark ? 0x334155 : 0x94a3b8));
    wallGlassMat.color.setHex(isBp ? 0x38bdf8 : (isDark ? 0x475569 : 0xcbd5e1));
    wallGlassMat.opacity = isBp ? 0.16 : 0.14;
    wallTopMat.color.setHex(isBp ? 0x38bdf8 : 0x64748b);
    wallTopMat.opacity = isBp ? 0.58 : 0.48;
    wallLintelMat.color.setHex(isBp ? 0x38bdf8 : (isDark ? 0x475569 : 0x94a3b8));
    wallLintelMat.opacity = isBp ? 0.32 : 0.28;
    wallJambMat.color.setHex(isBp ? 0x38bdf8 : 0x475569);
  };

  const restoreTexturesAfterContextReset = () => {
    if (b10SlabTopMat.map) b10SlabTopMat.map.needsUpdate = true;
    if (transferTopMat.map) transferTopMat.map.needsUpdate = true;
  };

  const disposeTextures = () => {
    if (b10SlabTopMat.map) b10SlabTopMat.map.dispose();
    if (transferTopMat.map) transferTopMat.map.dispose();
  };

  return {
    campusGroup,
    b10ColumnsGroup,
    b10WallsGroup,
    b10SlabTopMat,
    b10SlabSideMat,
    b10SlabEdge,
    b10Pickables,
    setSelectedB10Slot,
    updateB10Floor,
    updateTransferForklift,
    restoreTexturesAfterContextReset,
    disposeTextures,
    transferForklift,
  };
}
