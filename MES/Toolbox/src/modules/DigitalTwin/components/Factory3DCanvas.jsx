import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { B9_HALL, B9_ZONES } from '../data/b9ZonesConfig';
import { B10_CAMPUS_OFFSET_Z, buildB10CampusGroup } from '../utils/buildB10CampusGroup';

const STATUS_HEX = {
  running: 0x10b981,
  warning: 0xf59e0b,
  alarm: 0xef4444,
};

/**
 * Floor texture aligned directly to PE 2D CAD blueprint (1920x660, `peDashboard.php`):
 * 4 real forklift corridors (NO road between ASSEMBLY and LASER!):
 * 1. Central Vertical Main Road: x = +7.4 .. +11.4, z = -21.2 .. +21.2 (centerline x = +9.4)
 * 2. Paint <-> Assembly Horizontal Corridor: x = -58.6 .. +11.4, z = +1.2 .. +3.4 (centerline z = +2.3)
 * 3. Press/Spot Auto <-> Spot Horizontal Corridor: x = +7.4 .. +58.6, z = -11.0 .. -7.4 (centerline z = -9.2)
 * 4. Bend <-> Punching Horizontal Corridor: x = +7.4 .. +58.6, z = +5.6 .. +11.2 (centerline z = +8.4)
 */
function makeFloorTexture(style, isDark) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 768;
  const ctx = c.getContext('2d');

  const wx = (x) => ((x + B9_HALL.slabWidth / 2) / B9_HALL.slabWidth) * c.width;
  const wz = (z) => ((z + B9_HALL.slabDepth / 2) / B9_HALL.slabDepth) * c.height;

  const isBp = style === 'blueprint';
  ctx.fillStyle = isBp
    ? (isDark ? '#061529' : '#e6f0fa')
    : (isDark ? '#111d30' : '#e8edf3');
  ctx.fillRect(0, 0, c.width, c.height);

  // Clean structural grid
  ctx.strokeStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.22)' : 'rgba(2,132,199,0.18)')
    : (isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)');
  ctx.lineWidth = 1.5;
  for (let x = -60; x <= 60; x += 6) {
    ctx.beginPath(); ctx.moveTo(wx(x), wz(-20)); ctx.lineTo(wx(x), wz(20)); ctx.stroke();
  }
  for (let z = -20; z <= 20; z += 6) {
    ctx.beginPath(); ctx.moveTo(wx(-60), wz(z)); ctx.lineTo(wx(60), wz(z)); ctx.stroke();
  }

  // Clear crisp forklift roads (bright white in Light Clay, deep slate-blue in Dark/Blueprint)
  const roadFill = isBp
    ? (isDark ? 'rgba(14,165,233,0.16)' : 'rgba(14,165,233,0.12)')
    : (isDark ? '#1c2d48' : '#ffffff');
  ctx.fillStyle = roadFill;
  // 1. Central Vertical Main Road (x: +7.4..+11.4, north-to-south)
  ctx.fillRect(wx(7.4), wz(-21.2), wx(11.4) - wx(7.4), wz(21.2) - wz(-21.2));
  // 2. Paint-Assembly Horizontal Corridor (x: -58.6..+11.4, z: +1.2..+3.4)
  ctx.fillRect(wx(-58.6), wz(1.2), wx(11.4) - wx(-58.6), wz(3.4) - wz(1.2));
  // 3. Press/Spot Auto - Spot Horizontal Corridor (x: +7.4..+58.6, z: -11.0..-7.4)
  ctx.fillRect(wx(7.4), wz(-11.0), wx(58.6) - wx(7.4), wz(-7.4) - wz(-11.0));
  // 4. Bend-Punching Horizontal Corridor (x: +7.4..+58.6, z: +5.6..+11.2)
  ctx.fillRect(wx(7.4), wz(5.6), wx(58.6) - wx(7.4), wz(11.2) - wz(5.6));
  // 5. South-wall Forklift Road in front of LASER & PUNCH (x: -58.2..+58.2, z: +16.8..+18.8)
  ctx.fillRect(wx(-58.2), wz(16.8), wx(58.2) - wx(-58.2), wz(18.8) - wz(16.8));
  // 6. North Door 3 Vertical Corridor between Roll Former & Press (x: +33.2..+36.8, z: -18.8..-9.2)
  ctx.fillRect(wx(33.2), wz(-18.8), wx(36.8) - wx(33.2), wz(-9.2) - wz(-18.8));

  // Soft amber/cyan dashed road centerlines
  ctx.strokeStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? 'rgba(56,189,248,0.55)' : 'rgba(245,158,11,0.78)');
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  // Central road center (x = 9.4)
  ctx.moveTo(wx(9.4), wz(-20.4));
  ctx.lineTo(wx(9.4), wz(20.4));
  // Paint-Assembly center (z = 2.3)
  ctx.moveTo(wx(-57.6), wz(2.3));
  ctx.lineTo(wx(9.4), wz(2.3));
  // Press/Spot Auto - Spot center (z = -9.2)
  ctx.moveTo(wx(9.4), wz(-9.2));
  ctx.lineTo(wx(57.8), wz(-9.2));
  // Bend-Punching center (z = 8.4)
  ctx.moveTo(wx(9.4), wz(8.4));
  ctx.lineTo(wx(57.8), wz(8.4));
  // South-wall Forklift Road center (z = 17.8)
  ctx.moveTo(wx(-57.2), wz(17.8));
  ctx.lineTo(wx(57.2), wz(17.8));
  // North Door 3 / Roll Former - Press center (x = 35.0)
  ctx.moveTo(wx(35.0), wz(-18.6));
  ctx.lineTo(wx(35.0), wz(-9.2));
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer building perimeter wall trace (matches PE 2D blue outline)
  ctx.strokeStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? 'rgba(148,163,184,0.34)' : '#94a3b8');
  ctx.lineWidth = 3;
  ctx.strokeRect(wx(-58.2), wz(-18.8), wx(58.2) - wx(-58.2), wz(18.8) - wz(-18.8));

  // Sub-bay divider inside STORE / WIP Zone (FG 120 sq.m / Mold Area)
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wx(-57.8), wz(11.1));
  ctx.lineTo(wx(-49.8), wz(11.1));
  ctx.stroke();

  // Staging sub-bay dividers on East end of ASSEMBLY (Area 40 / Station Sub / FG Drop 100 sq.m)
  ctx.beginPath();
  ctx.moveTo(wx(-6.2), wz(3.6)); ctx.lineTo(wx(-6.2), wz(11.2));
  ctx.moveTo(wx(-1.8), wz(3.6)); ctx.lineTo(wx(-1.8), wz(11.2));
  ctx.stroke();

  // Subtle utility truss shadow guide between ASSEMBLY & LASER (no road!)
  ctx.strokeStyle = isBp ? 'rgba(56,189,248,0.45)' : 'rgba(100,116,139,0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wx(-49.0), wz(11.5)); ctx.lineTo(wx(57.6), wz(11.5));
  ctx.moveTo(wx(11.6), wz(-0.1)); ctx.lineTo(wx(56.8), wz(-0.1));
  ctx.stroke();

  // Subtle 18-bay perimeter column ticks + width-axis ticks (10m real-world spacing across 180m — synced with B10)
  ctx.fillStyle = isBp
    ? (isDark ? '#38bdf8' : '#0284c7')
    : (isDark ? '#64748b' : '#475569');
  for (let i = 0; i <= 18; i++) {
    const cx = -60 + (120 / 18) * i;
    ctx.fillRect(wx(cx - 0.25), wz(-19.05), wx(cx + 0.25) - wx(cx - 0.25), wz(-18.55) - wz(-19.05));
    ctx.fillRect(wx(cx - 0.25), wz(18.55), wx(cx + 0.25) - wx(cx - 0.25), wz(19.05) - wz(18.55));
  }
  [-11.28, -3.76, 4.3, 11.28].forEach((cz) => {
    ctx.fillRect(wx(-58.45), wz(cz - 0.25), wx(-57.95) - wx(-58.45), wz(cz + 0.25) - wz(cz - 0.25));
    ctx.fillRect(wx(57.95), wz(cz - 0.25), wx(58.45) - wx(57.95), wz(cz + 0.25) - wz(cz - 0.25));
  });

  // Exterior dock door aprons — uniform width 3.6 & aligned 1:1 with B10 doors ([-28.5, +9.4, +35.0])!
  // South aprons use road fill color and extend flush to z = +20.2 so doorway meets transfer road seamlessly.
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.28)' : 'rgba(2,132,199,0.22)')
    : (isDark ? '#334155' : '#cbd5e1');
  [-28.5, 9.4, 35.0].forEach((dx) => {
    ctx.fillRect(wx(dx - 1.8), wz(-20.6), wx(dx + 1.8) - wx(dx - 1.8), wz(-18.8) - wz(-20.6));
  });
  ctx.fillStyle = roadFill;
  [-28.5, 9.4, 35.0].forEach((dx) => {
    ctx.fillRect(wx(dx - 1.8), wz(18.8), wx(dx + 1.8) - wx(dx - 1.8), wz(20.2) - wz(18.8));
  });
  ctx.fillStyle = isBp
    ? (isDark ? 'rgba(56,189,248,0.28)' : 'rgba(2,132,199,0.22)')
    : (isDark ? '#334155' : '#cbd5e1');
  ctx.fillRect(wx(-60.0), wz(0.5), wx(-58.2) - wx(-60.0), wz(4.1) - wz(0.5));
  ctx.fillRect(wx(58.2), wz(0.5), wx(60.0) - wx(58.2), wz(4.1) - wz(0.5));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function formatZoneBadgeSub(zone, layer) {
  if (layer === 'manpower') {
    return zone.hcTarget !== null ? `HC ${zone.hcActual}/${zone.hcTarget}` : 'HC -';
  }
  if (layer === 'paintchem') {
    if (zone.id === 'PAINT') {
      return zone.chemOorCount > 0 ? `OOR ${zone.chemOorCount} ค่า!` : `${zone.chemReadings.length} ค่าเคมี`;
    }
    return zone.machines.length > 0 ? `Run ${zone.runningCount}/${zone.machines.length}` : '-';
  }
  if (layer === 'forklift') {
    if (zone.id === 'STORE') {
      const inUse = zone.forklifts.filter((f) => f.status === 'IN_USE').length;
      return `FL ${inUse}/${zone.forklifts.length} Active`;
    }
    return 'Aisle Flow';
  }
  if (layer === 'alerts') {
    if (zone.status === 'alarm') {
      return zone.chemOorCount > 0
        ? `OOR ${zone.chemOorCount} ค่า`
        : zone.stopCount > 0
          ? `Stop ${zone.stopCount}`
          : `${zone.workOrders.length} WO`;
    }
    if (zone.status === 'warning') {
      return zone.workOrders.length > 0 ? `${zone.workOrders.length} WO` : 'Check HC/Idle';
    }
    return 'Normal';
  }
  const parts = [];
  if (zone.id === 'PAINT' && zone.chemOorCount > 0) parts.push(`OOR ${zone.chemOorCount}!`);
  else if (zone.machines.length > 0) parts.push(`Run ${zone.runningCount}/${zone.machines.length}`);
  if (zone.hcTarget !== null) parts.push(`HC ${zone.hcActual}/${zone.hcTarget}`);
  else if (zone.id === 'STORE' && zone.forklifts.length > 0) {
    parts.push(`FL ${zone.forklifts.filter((f) => f.status === 'IN_USE').length}/${zone.forklifts.length}`);
  }
  return parts.length ? parts.join(' · ') : (zone.workOrders.length ? `${zone.workOrders.length} WO` : 'Ready');
}

function isZoneDimmed(zone, layer) {
  if (layer === 'alerts') return zone.status === 'running';
  if (layer === 'paintchem') return zone.id !== 'PAINT';
  if (layer === 'forklift') {
    return zone.id !== 'STORE' && zone.id !== 'ASSEMBLY' && zone.id !== 'PRESS' && zone.id !== 'PUNCH';
  }
  return false;
}

export default function Factory3DCanvas({
  zones = [],
  visualStyle = 'clay',
  isDark = false,
  layer = 'all',
  motion = true,
  roofCutaway = false,
  tvOrbit = false,
  showColumns = false,
  showWalls = true,
  campusMode = true,
  navMode = 'orbit',
  cameraCommand = null,
  selectedZoneId = null,
  selectedB10SlotId = null,
  onSelectZone,
  onSelectB10Slot,
  onStopTvOrbit,
  onWebglError,
}) {
  const containerRef = useRef(null);
  const labelsRef = useRef(null);
  const engineRef = useRef(null);
  const [contextLost, setContextLost] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);
  const propsRef = useRef({
    zones,
    visualStyle,
    isDark,
    layer,
    motion,
    roofCutaway,
    tvOrbit,
    showColumns,
    showWalls,
    campusMode,
    navMode,
    selectedZoneId,
    selectedB10SlotId,
    onSelectZone,
    onSelectB10Slot,
    onStopTvOrbit,
  });

  propsRef.current = {
    zones,
    visualStyle,
    isDark,
    layer,
    motion,
    roofCutaway,
    tvOrbit,
    showColumns,
    showWalls,
    campusMode,
    navMode,
    selectedZoneId,
    selectedB10SlotId,
    onSelectZone,
    onSelectB10Slot,
    onStopTvOrbit,
  };

  useEffect(() => {
    const container = containerRef.current;
    const labelsLayer = labelsRef.current;
    if (!container || !labelsLayer) return undefined;

    setContextLost(false);
    let isContextLost = false;
    let restoreTimer = null;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-66, 66, 36, -36, 0.1, 520);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      onWebglError?.(err?.message || 'WebGL init failed');
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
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

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 0.92);
    keyLight.position.set(45, 78, 52);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 240;
    keyLight.shadow.camera.left = -72;
    keyLight.shadow.camera.right = 72;
    keyLight.shadow.camera.top = 68;
    keyLight.shadow.camera.bottom = -46;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.05;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.28);
    rimLight.position.set(-55, 38, -42);
    scene.add(rimLight);

    const root = new THREE.Group();
    scene.add(root);

    const styledMeshes = [];
    const bpEdges = [];
    const pickables = [];
    const zoneOutlines = {};
    const zoneRims = {};
    const zoneStatusBeacons = {};
    const animRefs = {
      rams: [],
      robotArms: [],
      alarmTankRecord: null,
      paintParts: [],
      beltBoxes: [],
      forklift: null,
    };

    const registerMesh = (mesh, meta) => {
      const clayMat = trackMat(new THREE.MeshStandardMaterial({
        color: meta.hex,
        roughness: meta.roughness ?? 0.72,
        metalness: meta.metalness ?? 0.08,
        emissive: meta.emissiveHex ?? 0x000000,
        emissiveIntensity: meta.emissiveIntensity ?? 0,
      }));
      const bpMat = trackMat(new THREE.MeshStandardMaterial({
        color: meta.isForklift ? 0x38bdf8 : 0x1e3a5f,
        roughness: 0.65,
        metalness: 0.12,
        transparent: true,
        opacity: meta.isForklift ? 0.95 : 0.24,
        depthWrite: Boolean(meta.isForklift),
        emissive: meta.isForklift ? 0x0ea5e9 : 0x0284c7,
        emissiveIntensity: meta.isForklift ? 0.3 : 0.08,
      }));
      mesh.material = clayMat;
      mesh.userData.zoneId = meta.zoneId || null;
      styledMeshes.push({ mesh, meta, clayMat, bpMat });

      if (meta.addEdge !== false) {
        const eg = trackGeo(new THREE.EdgesGeometry(mesh.geometry, 25));
        const em = trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }));
        const line = new THREE.LineSegments(eg, em);
        line.visible = false;
        line.raycast = () => {};
        mesh.add(line);
        bpEdges.push({ line, mat: em, meta });
      }
      return mesh;
    };

    const addBox = (parent, w, h, d, x, y, z, meta) => {
      const g = trackGeo(new THREE.BoxGeometry(w, h, d));
      const m = new THREE.Mesh(g);
      m.position.set(x, y + h / 2, z);
      m.castShadow = meta.castShadow !== false;
      m.receiveShadow = meta.receiveShadow !== false;
      registerMesh(m, meta);
      parent.add(m);
      if (meta.zoneId) pickables.push(m);
      return m;
    };

    const addCyl = (parent, rt, rb, h, seg, x, y, z, meta) => {
      const g = trackGeo(new THREE.CylinderGeometry(rt, rb, h, seg));
      const m = new THREE.Mesh(g);
      m.position.set(x, y + h / 2, z);
      m.castShadow = meta.castShadow !== false;
      m.receiveShadow = true;
      registerMesh(m, meta);
      parent.add(m);
      if (meta.zoneId) pickables.push(m);
      return m;
    };

    // Base Architectural Concrete Slab (122 x 46)
    const slabTopMat = trackMat(new THREE.MeshStandardMaterial({
      map: makeFloorTexture(propsRef.current.visualStyle, propsRef.current.isDark),
      roughness: 0.92,
      metalness: 0.02,
    }));
    const slabSideMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.85,
      metalness: 0.05,
    }));
    const slabGeo = trackGeo(new THREE.BoxGeometry(B9_HALL.slabWidth, 1.8, B9_HALL.slabDepth));
    const slabMesh = new THREE.Mesh(slabGeo, [
      slabSideMat, slabSideMat, slabTopMat, slabSideMat, slabSideMat, slabSideMat,
    ]);
    slabMesh.position.y = -0.9;
    slabMesh.receiveShadow = true;
    root.add(slabMesh);

    const slabEdge = new THREE.LineSegments(
      trackGeo(new THREE.EdgesGeometry(slabGeo)),
      trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }))
    );
    slabEdge.visible = false;
    slabEdge.raycast = () => {};
    slabMesh.add(slabEdge);

    // Toggleable 18-bay Structural Perimeter Columns + width-axis columns (10m real-world spacing — synced with B10)
    const columnsGroup = new THREE.Group();
    columnsGroup.visible = Boolean(propsRef.current.showColumns);
    const colGeo = trackGeo(new THREE.BoxGeometry(0.36, 4.6, 0.36));
    const colMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x64748b, roughness: 0.7, transparent: true, opacity: 0.35,
    }));
    for (let i = 0; i <= 18; i++) {
      const cx = -60 + (120 / 18) * i;
      [-18.8, 18.8].forEach((cz) => {
        const col = new THREE.Mesh(colGeo, colMat);
        col.position.set(cx, 2.3, cz);
        col.raycast = () => {};
        columnsGroup.add(col);
      });
    }
    [-18.8, -11.28, -3.76, 4.3, 11.28, 18.8].forEach((cz) => {
      [-58.2, 58.2].forEach((cx) => {
        const col = new THREE.Mesh(colGeo, colMat);
        col.position.set(cx, 2.3, cz);
        col.raycast = () => {};
        columnsGroup.add(col);
      });
    });
    root.add(columnsGroup);

    // Toggleable Translucent Perimeter Factory Walls for B9 (with clean doorway cutouts)
    const wallsGroup = new THREE.Group();
    wallsGroup.visible = Boolean(propsRef.current.showWalls);
    const b9WallCurbMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x94a3b8, roughness: 0.85, metalness: 0.05,
    }));
    const b9WallGlassMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xcbd5e1, roughness: 0.65, transparent: true, opacity: 0.14, depthWrite: false,
    }));
    const b9WallTopMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x64748b, roughness: 0.72, transparent: true, opacity: 0.48, depthWrite: false,
    }));
    const b9WallLintelMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x94a3b8, roughness: 0.7, transparent: true, opacity: 0.28, depthWrite: false,
    }));
    const b9WallJambMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x475569, roughness: 0.7,
    }));

    const addB9WallBox = (w, h, d, x, yCenter, z, mat) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, yCenter, z);
      m.castShadow = false;
      m.receiveShadow = false;
      m.raycast = () => {};
      wallsGroup.add(m);
    };

    const buildB9Wall = (axis, fixedCoord, start, end, openings = [], wallH = 4.6, doorH = 3.2) => {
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
        addB9WallBox(isX ? len : 0.24, curbH, isX ? 0.24 : len, isX ? mid : fixedCoord, curbH / 2, isX ? fixedCoord : mid, b9WallCurbMat);
        addB9WallBox(isX ? len : 0.2, glassH, isX ? 0.2 : len, isX ? mid : fixedCoord, curbH + glassH / 2, isX ? fixedCoord : mid, b9WallGlassMat);
        addB9WallBox(isX ? len : 0.28, topH, isX ? 0.28 : len, isX ? mid : fixedCoord, wallH - topH / 2, isX ? fixedCoord : mid, b9WallTopMat);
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
          addB9WallBox(isX ? ow : 0.22, lintelH, isX ? 0.22 : ow, isX ? mid : fixedCoord, doorH + lintelH / 2, isX ? fixedCoord : mid, b9WallLintelMat);
          addB9WallBox(isX ? ow : 0.28, topH, isX ? 0.28 : ow, isX ? mid : fixedCoord, wallH - topH / 2, isX ? fixedCoord : mid, b9WallTopMat);
          addB9WallBox(0.22, doorH, 0.22, isX ? cs : fixedCoord, doorH / 2, isX ? fixedCoord : cs, b9WallJambMat);
          addB9WallBox(0.22, doorH, 0.22, isX ? ce : fixedCoord, doorH / 2, isX ? fixedCoord : ce, b9WallJambMat);
        }
        cur = Math.max(cur, ce);
      });
      if (cur < end) addSpan(cur, end);
    };

    buildB9Wall('x', -18.8, -58.2, 58.2, [[-30.3, -26.7], [7.6, 11.2], [33.2, 36.8]]);
    buildB9Wall('x', 18.8, -58.2, 58.2, [[-30.3, -26.7], [7.6, 11.2], [33.2, 36.8]]);
    buildB9Wall('z', -58.2, -18.8, 18.8, [[0.5, 4.1]]);
    buildB9Wall('z', 58.2, -18.8, 18.8, [[0.5, 4.1]]);
    root.add(wallsGroup);

    // Narrow 1-person exterior sidewalks along B9's long sides (broken cleanly at doorways)
    const b9SidewalkMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xdbe2ea, roughness: 0.88, metalness: 0.02,
    }));
    const b9SidewalkCurbMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x94a3b8, roughness: 0.85,
    }));
    const addB9Sidewalk = (zCenter, startX, endX, openings = []) => {
      const swH = 0.14;
      const swW = 1.0;
      const sorted = [...openings].sort((a, b) => a[0] - b[0]);
      const isNorth = zCenter < 0;
      const curbZ = isNorth ? zCenter - swW / 2 + 0.04 : zCenter + swW / 2 - 0.04;
      const addSeg = (s, e) => {
        const len = e - s;
        if (len <= 0.05) return;
        const mid = (s + e) / 2;
        const sw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, swH, swW)), b9SidewalkMat);
        sw.position.set(mid, swH / 2, zCenter);
        sw.castShadow = false;
        sw.receiveShadow = true;
        sw.raycast = () => {};
        root.add(sw);
        const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, swH + 0.015, 0.08)), b9SidewalkCurbMat);
        curb.position.set(mid, (swH + 0.015) / 2, curbZ);
        curb.castShadow = false;
        curb.receiveShadow = true;
        curb.raycast = () => {};
        root.add(curb);
      };
      let cur = startX;
      sorted.forEach(([o1, o2]) => {
        if (o1 > cur) addSeg(cur, o1);
        cur = Math.max(cur, o2);
      });
      if (cur < endX) addSeg(cur, endX);
    };
    addB9Sidewalk(19.3, -58.2, 58.2, [[-30.3, -26.7], [7.6, 11.2], [33.2, 36.8]]);
    addB9Sidewalk(-19.3, -36.0, 58.2, [[-30.3, -26.7], [7.6, 11.2], [33.2, 36.8]]);

    // Helper: clean compact amber/grey helper robot
    const addSmallAmberRobot = (g, x, z, zoneId, bodyHex = 0xf59e0b, armHex = 0xfbbf24) => {
      addCyl(g, 0.3, 0.36, 0.48, 8, x, 0.14, z, { hex: 0x64748b, zoneId, addEdge: false, castShadow: false });
      addBox(g, 0.32, 1.1, 0.32, x, 0.62, z, { hex: bodyHex, roughness: 0.45, zoneId, addEdge: false, castShadow: false });
      addBox(g, 0.24, 0.24, 0.85, x, 1.56, z + 0.26, { hex: armHex, roughness: 0.45, zoneId, addEdge: false, castShadow: false });
    };

    // Helper: translucent blue safety screen (no shadows, non-blocking)
    const addSafetyGlass = (g, w, h, d, x, y, z) => {
      const mat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x3b82f6, roughness: 0.3, transparent: true, opacity: 0.34, depthWrite: false,
      }));
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y + h / 2, z);
      m.castShadow = false;
      m.receiveShadow = false;
      m.raycast = () => {};
      g.add(m);
    };

    // Helper: modern Clay bending/punching press (clean slate body + indigo crown + coral chute)
    const addBendPress = (g, bx, zoneId, withRobot = true) => {
      addBox(g, 4.1, 2.2, 2.9, bx - 0.5, 0.14, 0.3, { hex: 0xcbd5e1, roughness: 0.72, zoneId });
      addBox(g, 2.9, 1.25, 1.85, bx - 1.0, 2.34, -0.2, { hex: 0x6366f1, roughness: 0.52, zoneId });
      addBox(g, 2.0, 0.22, 1.85, bx + 1.3, 1.72, 1.0, { hex: 0xf43f5e, roughness: 0.45, zoneId });
      addBox(g, 0.2, 1.72, 0.2, bx + 0.4, 0.14, 1.78, { hex: 0xf43f5e, zoneId, addEdge: false });
      addBox(g, 0.2, 1.72, 0.2, bx + 2.2, 0.14, 1.78, { hex: 0xf43f5e, zoneId, addEdge: false });
      if (withRobot) addSmallAmberRobot(g, bx + 1.7, -1.9, zoneId);
    };

    // Helper: clean slate/indigo table machine
    const addTableMachine = (g, bx, zoneId, withRobot = true) => {
      addBox(g, 3.2, 0.85, 2.35, bx, 0.14, 0.45, { hex: 0xe2e8f0, roughness: 0.65, zoneId });
      addBox(g, 1.9, 0.45, 1.5, bx, 0.99, 0.3, { hex: 0x475569, roughness: 0.65, zoneId });
      addBox(g, 2.0, 1.75, 0.92, bx, 0.99, -0.76, { hex: 0x818cf8, roughness: 0.55, zoneId });
      if (withRobot) addSmallAmberRobot(g, bx + 0.9, -1.95, zoneId);
    };

    // Helper: clean white Architectural Clay zone pad + crisp outline + status rim
    const addZoneBase = (g, w, d, zoneId, offsetX = 0, offsetZ = 0) => {
      addBox(g, w, 0.14, d, offsetX, 0, offsetZ, {
        hex: 0xf8fafc,
        roughness: 0.9,
        metalness: 0.02,
        castShadow: false,
        zoneId,
        role: 'pad',
        addEdge: false,
      });
      const oMat = trackMat(new THREE.LineBasicMaterial({ color: 0x94a3b8 }));
      const oLine = new THREE.LineSegments(
        trackGeo(new THREE.EdgesGeometry(trackGeo(new THREE.BoxGeometry(w + 0.12, 0.2, d + 0.12)))),
        oMat
      );
      oLine.position.set(offsetX, 0.1, offsetZ);
      oLine.raycast = () => {};
      g.add(oLine);
      if (!zoneOutlines[zoneId]) zoneOutlines[zoneId] = [];
      zoneOutlines[zoneId].push(oMat);

      addBox(g, w - 0.8, 0.16, 0.34, offsetX, 0.14, offsetZ + d / 2 - 0.19, {
        hex: 0x10b981,
        roughness: 0.42,
        zoneId,
        role: 'rim',
        addEdge: false,
      });
      if (!zoneRims[zoneId]) zoneRims[zoneId] = [];
      zoneRims[zoneId].push(styledMeshes[styledMeshes.length - 1]);
    };

    // Structural overhead utility trusses & columns (matching PE 2D CAD strictly)
    // 1. Main Lower Utility Truss at z = +11.5 (separates ASSEMBLY/FG Drop <-> LASER, continues over PUNCH)
    addBox(root, 106.6, 0.36, 0.42, 4.3, 4.6, 11.5, { hex: 0x64748b, roughness: 0.6, addEdge: false });
    addBox(root, 106.6, 0.22, 0.24, 4.3, 5.15, 11.5, { hex: 0x94a3b8, roughness: 0.6, addEdge: false });
    for (let tx = -48; tx <= 57; tx += 10.5) {
      addBox(root, 0.32, 4.6, 0.32, tx, 0, 11.5, { hex: 0x64748b, roughness: 0.65, addEdge: false });
    }
    // 2. Upper-Right Utility Truss at z = -0.1 (separates SPOT <-> BEND) + north/south branches
    addBox(root, 45.2, 0.36, 0.42, 34.2, 4.6, -0.1, { hex: 0x64748b, roughness: 0.6, addEdge: false });
    addBox(root, 45.2, 0.22, 0.24, 34.2, 5.15, -0.1, { hex: 0x94a3b8, roughness: 0.6, addEdge: false });
    for (let tx = 12; tx <= 56; tx += 11) {
      addBox(root, 0.3, 4.6, 0.3, tx, 0, -0.1, { hex: 0x64748b, roughness: 0.65, addEdge: false });
    }
    // North branch at x = +53.5 and vertical link between Bend & Punch at x = +26.5
    addBox(root, 0.34, 0.34, 7.2, 53.5, 4.6, -3.7, { hex: 0x64748b, roughness: 0.6, addEdge: false });
    addBox(root, 0.34, 0.34, 11.6, 26.5, 4.6, 5.7, { hex: 0x64748b, roughness: 0.6, addEdge: false });

    // Build all 8 CAD-aligned zones
    B9_ZONES.forEach((zone) => {
      const g = new THREE.Group();
      g.position.set(zone.worldPos.x, 0, zone.worldPos.z);
      zoneStatusBeacons[zone.id] = [];

      addZoneBase(g, zone.pad.w, zone.pad.d, zone.id, 0, 0);

      if (zone.id === 'PAINT') {
        // World x: -57.8..+7.0 (local -32.4..+32.4), z: -18.5..+1.1 (local -9.8..+9.8)
        // Exterior NW utility yard: 3 circular chemical tanks + VDD ROOM (outside north wall)
        addBox(g, 5.8, 2.2, 2.2, -28.0, 0.14, -11.3, { hex: 0x94a3b8, roughness: 0.68, zoneId: zone.id });
        [-22.2, -18.6, -15.0].forEach((tx) => {
          addCyl(g, 1.35, 1.35, 2.8, 14, tx, 0.14, -11.3, { hex: 0xe2e8f0, roughness: 0.45, zoneId: zone.id });
          addCyl(g, 1.42, 1.42, 0.2, 14, tx, 2.94, -11.3, { hex: 0x38bdf8, roughness: 0.4, zoneId: zone.id, addEdge: false, castShadow: false });
        });

        const railHex = 0xdc2626;
        const addRailSeg = (x1, z1, x2, z2, y = 3.75, thickness = 0.24) => {
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 0.05) return;
          const seg = addBox(g, len, thickness, thickness, (x1 + x2) / 2, y, (z1 + z2) / 2, {
            hex: railHex, roughness: 0.42, zoneId: zone.id, addEdge: false, castShadow: false,
          });
          seg.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        };

        // 1. North Elevated L-Shaped Wash Dome (y: 1.4..4.6) on short red legs
        addBox(g, 53.0, 3.2, 3.0, -1.0, 1.4, -6.8, { hex: 0xcbd5e1, roughness: 0.72, zoneId: zone.id });
        addBox(g, 3.0, 3.2, 8.8, 24.8, 1.4, -2.4, { hex: 0xcbd5e1, roughness: 0.72, zoneId: zone.id });
        // Red roof monorail spine along wash dome
        addRailSeg(-26.2, -6.8, 24.8, -6.8, 4.72, 0.22);
        addRailSeg(24.8, -6.8, 24.8, 2.0, 4.72, 0.22);
        // Short red support legs underneath wash dome
        for (let lx = -24.5; lx <= 22.0; lx += 7.75) {
          addBox(g, 0.24, 1.26, 0.24, lx, 0.14, -8.05, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
          addBox(g, 0.24, 1.26, 0.24, lx, 0.14, -5.55, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        }
        [[-1.8, 23.55], [-1.8, 26.05], [1.4, 23.55], [1.4, 26.05]].forEach(([lz, lx]) => {
          addBox(g, 0.24, 1.26, 0.24, lx, 0.14, lz, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        });
        // Dark entrance portal mouth on east wash dome
        addBox(g, 2.2, 2.4, 0.18, 24.8, 1.6, 2.05, { hex: 0x0f172a, roughness: 0.9, zoneId: zone.id, addEdge: false, castShadow: false });

        // 2. NW U-Turn Connector + Middle Elevated Dry/Pre-treatment Tunnel (y: 1.4..4.4)
        addBox(g, 4.2, 3.0, 5.6, -26.5, 1.4, -5.1, { hex: 0xbac4d0, roughness: 0.72, zoneId: zone.id });
        addBox(g, 36.0, 3.0, 3.2, -7.5, 1.4, -3.4, { hex: 0xcbd5e1, roughness: 0.72, zoneId: zone.id });
        for (let lx = -24.0; lx <= 9.5; lx += 8.375) {
          addBox(g, 0.22, 1.26, 0.22, lx, 0.14, -4.75, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
          addBox(g, 0.22, 1.26, 0.22, lx, 0.14, -2.05, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        }
        // Dark exit mouth of middle tunnel facing East S-loop gantry
        addBox(g, 0.18, 2.2, 2.2, 10.55, 1.6, -3.4, { hex: 0x0f172a, roughness: 0.9, zoneId: zone.id, addEdge: false, castShadow: false });

        // 3. Front-South Paint Spray Booth & Baking Oven (ground level)
        // Baking oven (west/mid: x: -20.5..-4.5)
        addBox(g, 16.0, 3.36, 3.2, -12.5, 0.14, 2.0, { hex: 0xcbd5e1, roughness: 0.7, zoneId: zone.id });
        // Taller spray booth (east: x: -4.5..+5.0)
        addBox(g, 9.5, 3.56, 3.6, 0.25, 0.14, 2.0, { hex: 0xe2e8f0, roughness: 0.68, zoneId: zone.id });
        // Subtle light window accents on south wall
        [-16.5, -10.5, -1.5, 2.5].forEach((wx) => {
          addBox(g, 2.2, 0.9, 0.08, wx, 1.4, 3.65, { hex: 0xf8fafc, roughness: 0.4, zoneId: zone.id, addEdge: false, castShadow: false });
        });
        // Dark entrance mouth (east) & exit mouth (west)
        addBox(g, 0.18, 2.3, 2.1, 5.05, 0.9, 2.2, { hex: 0x0f172a, roughness: 0.9, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.18, 2.3, 2.1, -20.55, 0.9, 2.2, { hex: 0x0f172a, roughness: 0.9, zoneId: zone.id, addEdge: false, castShadow: false });

        // 4. SW U-Turn Open-Frame Red Gantry (x: -27.2..-21.6, z: +1.6..+6.2) over 2 cyan dip/cooling tanks
        const swY = 3.75;
        addBox(g, 5.6, 0.24, 0.24, -24.4, swY, 1.6, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 5.6, 0.24, 0.24, -24.4, swY, 6.2, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.24, 0.24, 4.6, -27.2, swY, 3.9, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.24, 0.24, 4.6, -21.6, swY, 3.9, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        [[-27.2, 1.6], [-21.6, 1.6], [-27.2, 6.2], [-21.6, 6.2]].forEach(([gx, gz]) => {
          addBox(g, 0.22, swY, 0.22, gx, 0.14, gz, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        });
        addBox(g, 2.1, 1.3, 2.2, -25.4, 0.14, 3.9, { hex: 0x0ea5e9, roughness: 0.3, zoneId: zone.id, role: 'chemTank' });
        animRefs.alarmTankRecord = styledMeshes[styledMeshes.length - 1];
        zoneStatusBeacons[zone.id].push(animRefs.alarmTankRecord);
        addBox(g, 2.1, 1.3, 2.2, -23.0, 0.14, 3.9, { hex: 0x06b6d4, roughness: 0.3, zoneId: zone.id, role: 'chemTank' });
        zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);

        // 5. East S-Loop 2-Bay Open-Frame Red Gantry (x: +10.5..+17.5, z: -3.2..+2.8)
        const slY = 3.9;
        addBox(g, 7.0, 0.24, 0.24, 14.0, slY, -3.2, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 7.0, 0.24, 0.24, 14.0, slY, -0.2, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 7.0, 0.24, 0.24, 14.0, slY, 2.8, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.24, 0.24, 6.0, 10.5, slY, -0.2, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.24, 0.24, 6.0, 17.5, slY, -0.2, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        [[10.5, -3.2], [17.5, -3.2], [10.5, -0.2], [17.5, -0.2], [10.5, 2.8], [17.5, 2.8]].forEach(([gx, gz]) => {
          addBox(g, 0.2, slY, 0.2, gx, 0.14, gz, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        });

        // 6. Exact Closed Red Overhead Monorail Matching 15-Point Process Path
        const paintLoop = [
          [-24.5, 5.6],
          [26.8, 5.6],
          [26.8, 2.8],
          [24.8, 1.8],
          [24.8, -6.8],
          [-26.2, -6.8],
          [-26.2, -3.4],
          [10.5, -3.4],
          [15.5, -1.0],
          [15.5, 2.2],
          [5.0, 2.2],
          [-20.5, 2.2],
          [-25.8, 2.2],
          [-25.8, 5.6],
          [-24.5, 5.6],
        ];
        for (let i = 0; i < paintLoop.length - 1; i++) {
          const [x1, z1] = paintLoop[i];
          const [x2, z2] = paintLoop[i + 1];
          addRailSeg(x1, z1, x2, z2, 3.75, 0.22);
        }
        // Support posts along front south exposed rail (z = +5.6)
        for (let px = -21.0; px <= 26.8; px += 6.8) {
          addBox(g, 0.2, 3.75, 0.2, px, 0.14, 5.6, { hex: railHex, zoneId: zone.id, addEdge: false, castShadow: false });
        }

        // Precompute cumulative arc lengths along paintLoop for constant-speed animation
        const segLens = [];
        let totalLen = 0;
        for (let i = 0; i < paintLoop.length - 1; i++) {
          const d = Math.hypot(paintLoop[i + 1][0] - paintLoop[i][0], paintLoop[i + 1][1] - paintLoop[i][1]);
          segLens.push(d);
          totalLen += d;
        }
        animRefs.paintPath = { pts: paintLoop, segLens, totalLen };

        // 10 hanging painted workpieces (y = 2.85) gliding strictly along the real process loop
        for (let i = 0; i < 10; i++) {
          const part = addBox(g, 0.85, 0.85, 0.48, -24.5, 2.85, 5.6, {
            hex: i % 2 === 0 ? 0xf59e0b : 0x38bdf8,
            roughness: 0.42,
            zoneId: zone.id,
            addEdge: false,
            castShadow: false,
          });
          animRefs.paintParts.push({ mesh: part, offset: i / 10 });
        }

        // 2 yellow unloading robots along south aisle
        addSmallAmberRobot(g, -16.5, 7.5, zone.id, 0xfacc15, 0xeab308);
        addSmallAmberRobot(g, 5.8, 7.5, zone.id, 0xfacc15, 0xeab308);

        // 6 angled grey loading carts along south-east aisle
        [8.5, 12.0, 15.5, 19.0, 22.5, 26.0].forEach((cx) => {
          const cart = addBox(g, 1.85, 0.72, 0.92, cx, 0.14, 6.9, {
            hex: 0x94a3b8, roughness: 0.68, zoneId: zone.id, addEdge: false, castShadow: false,
          });
          cart.rotation.y = 0.35;
        });
      } else if (zone.id === 'STORE') {
        // WIP Staging Zone: far-west vertical bay (x: -57.8..-49.8, z: +3.6..+18.6)
        // North half: FG / WIP staging pallets preparing for Assembly
        const pCols = [0x10b981, 0x0ea5e9, 0xf59e0b];
        [-1.7, 1.7].forEach((rx, rIdx) => {
          [-5.0, -2.0].forEach((pz, pIdx) => {
            addBox(g, 2.5, 1.0, 2.1, rx, 0.14, pz, { hex: pCols[(rIdx + pIdx) % 3], roughness: 0.65, zoneId: zone.id });
            addBox(g, 2.2, 0.95, 1.9, rx, 1.14, pz, { hex: pCols[(rIdx + pIdx + 1) % 3], roughness: 0.65, zoneId: zone.id, castShadow: false });
          });
        });
        // South half: Mold Area (clean slate die/mold racks)
        [-1.7, 1.7].forEach((rx) => {
          addBox(g, 2.5, 1.9, 4.8, rx, 0.14, 4.0, { hex: 0x64748b, roughness: 0.72, zoneId: zone.id });
          addBox(g, 2.1, 0.7, 1.5, rx, 2.04, 2.8, { hex: 0x94a3b8, zoneId: zone.id, castShadow: false });
          addBox(g, 2.1, 0.7, 1.5, rx, 2.04, 5.1, { hex: 0xcbd5e1, zoneId: zone.id, castShadow: false });
        });
        addCyl(g, 0.3, 0.3, 0.65, 10, 0, 2.3, -3.5, {
          hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.45, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
        });
        zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
      } else if (zone.id === 'ASSEMBLY') {
        // World x: -49.2..+7.0 (local -28.1..+28.1), z: +3.6..+11.2 (local -3.8..+3.8)
        // Long sleek sky-blue assembly conveyor
        addBox(g, 39.5, 0.62, 1.05, -6.2, 0.14, 0.7, { hex: 0x0ea5e9, roughness: 0.4, zoneId: zone.id });
        addBox(g, 39.2, 0.12, 0.72, -6.2, 0.76, 0.7, { hex: 0x38bdf8, roughness: 0.35, zoneId: zone.id, addEdge: false, castShadow: false });
        for (let i = 0; i < 6; i++) {
          const box = addBox(g, 0.95, 0.7, 0.65, -24 + i * 6.8, 0.88, 0.7, {
            hex: i % 2 === 0 ? 0x10b981 : 0xf59e0b, roughness: 0.45, zoneId: zone.id, addEdge: false, castShadow: false,
          });
          animRefs.beltBoxes.push({ mesh: box, offset: i / 6 });
        }
        // ROB-ASY-001 (west) & ROB-ASY-002 (east)
        addSmallAmberRobot(g, -26.5, 0.7, zone.id);
        addSmallAmberRobot(g, 14.0, 0.6, zone.id);

        // East staging sub-bays: Area 40 sq.m + Station + FG Drop Zone 100 sq.m
        addBox(g, 4.0, 0.24, 5.8, 17.1, 0.14, 0, { hex: 0xe2e8f0, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 7.6, 0.24, 5.8, 23.4, 0.14, 0, { hex: 0xdbeafe, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 1.9, 0.95, 1.5, 17.1, 0.38, -1.2, { hex: 0x10b981, zoneId: zone.id });
        addBox(g, 2.2, 1.0, 1.8, 21.8, 0.38, 1.0, { hex: 0x38bdf8, zoneId: zone.id });
        addBox(g, 2.2, 1.0, 1.8, 25.0, 0.38, -0.9, { hex: 0x0ea5e9, zoneId: zone.id });

        addCyl(g, 0.28, 0.28, 0.6, 10, -6.2, 1.0, -1.2, {
          hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.45, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
        });
        zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
      } else if (zone.id === 'LASER') {
        // World x: -49.2..+7.0 (local -28.1..+28.1), z: +11.8..+16.8 (local -2.5..+2.5)
        // Clear of restored south-wall forklift road (z: +16.8..+18.8)
        for (let i = 0; i < 7; i++) {
          const lx = -23.4 + i * 7.8;
          if (i < 6) {
            addBox(g, 5.2, 1.75, 2.4, lx - 0.5, 0.14, -0.85, { hex: 0x94a3b8, roughness: 0.62, zoneId: zone.id });
            addBox(g, 4.4, 0.48, 0.38, lx - 0.5, 1.89, -1.45, { hex: 0xcbd5e1, roughness: 0.55, zoneId: zone.id, addEdge: false, castShadow: false });
            addBox(g, 2.6, 0.6, 1.5, lx - 0.1, 0.14, 1.25, { hex: 0xdc2626, roughness: 0.48, zoneId: zone.id, addEdge: false });
            addBox(g, 2.3, 0.08, 1.25, lx - 0.1, 0.74, 1.25, { hex: 0x334155, roughness: 0.65, zoneId: zone.id, addEdge: false, castShadow: false });
            addSmallAmberRobot(g, lx + 2.4, 1.25, zone.id, 0xfacc15, 0xeab308);
          } else {
            addBox(g, 5.0, 1.95, 2.1, lx - 0.5, 0.14, -0.95, { hex: 0xf1f5f9, roughness: 0.55, zoneId: zone.id });
            addBox(g, 1.4, 0.14, 0.18, lx - 0.5, 1.38, 0.12, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
            addBox(g, 2.6, 0.6, 1.5, lx - 0.2, 0.14, 1.15, { hex: 0x1e293b, roughness: 0.6, zoneId: zone.id, addEdge: false });
            addSmallAmberRobot(g, lx + 2.35, 1.15, zone.id, 0xfacc15, 0xeab308);
          }
        }
        [-15.6, 7.8].forEach((bx) => {
          addCyl(g, 0.28, 0.28, 0.6, 10, bx, 2.48, -0.85, {
            hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.48, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
          });
          zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
        });
      } else if (zone.id === 'PRESS') {
        // TOP-RIGHT CORNER! World x: +38.8..+58.0 (local -9.6..+9.6), z: -18.5..-12.4 (local -3.05..+3.05)
        // Screenshot 6: Dark 3-tier die rack (left) + 6 tall light-grey presses w/ yellow rams (3 robots right)
        //             + dark mesh divider + 5 tall presses w/ yellow rams & 5 grey robots on dark stands
        // Dark-charcoal 3-tier die rack on far left
        addBox(g, 1.45, 2.85, 3.0, -8.55, 0.14, -0.65, { hex: 0x1e293b, roughness: 0.72, zoneId: zone.id });
        [0.95, 1.85].forEach((ry) => {
          addBox(g, 1.35, 0.12, 2.85, -8.55, ry, -0.65, { hex: 0x334155, zoneId: zone.id, addEdge: false, castShadow: false });
        });

        const buildPressUnit = (px, idx, withRobot = false, robotHex = 0x94a3b8) => {
          // Tall light-grey C-frame body + top motor box
          addBox(g, 1.12, 2.95, 1.75, px, 0.14, -0.85, { hex: 0xe2e8f0, roughness: 0.62, zoneId: zone.id });
          addBox(g, 0.76, 0.55, 0.9, px, 3.09, -0.85, { hex: 0xcbd5e1, roughness: 0.65, zoneId: zone.id, addEdge: false, castShadow: false });
          // Animated bright-yellow ram
          const ram = addBox(g, 0.78, 0.42, 0.65, px, 1.35, 0.05, {
            hex: 0xfacc15, roughness: 0.42, zoneId: zone.id, addEdge: false, castShadow: false,
          });
          animRefs.rams.push({ mesh: ram, phase: idx * 0.55, baseY: 1.55 });
          // Front die bed
          addBox(g, 0.92, 0.65, 1.05, px, 0.14, 0.35, { hex: 0xcbd5e1, roughness: 0.65, zoneId: zone.id, addEdge: false, castShadow: false });
          if (withRobot) {
            addBox(g, 0.6, 0.52, 0.6, px, 0.14, 1.65, { hex: 0x1e293b, zoneId: zone.id, addEdge: false, castShadow: false });
            addBox(g, 0.24, 0.85, 0.24, px, 0.66, 1.65, { hex: robotHex, zoneId: zone.id, addEdge: false, castShadow: false });
            addBox(g, 0.2, 0.18, 0.65, px, 1.4, 1.35, { hex: robotHex, zoneId: zone.id, addEdge: false, castShadow: false });
          }
        };

        // 6 left presses (robots on rightmost 3)
        for (let i = 0; i < 6; i++) {
          buildPressUnit(-6.6 + i * 1.36, i, i >= 3, 0xd6b888);
        }
        // Dark mesh safety divider
        addBox(g, 0.12, 2.25, 3.2, 1.65, 0.14, 0.3, { hex: 0x334155, roughness: 0.7, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.18, 0.1, 3.2, 1.65, 2.38, 0.3, { hex: 0xfacc15, zoneId: zone.id, addEdge: false, castShadow: false });
        // 5 right presses (all 5 with grey robots on dark stands)
        for (let i = 0; i < 5; i++) {
          buildPressUnit(2.85 + i * 1.4, 6 + i, true, 0xcbd5e1);
        }

        [-3.2, 5.6].forEach((bx) => {
          addCyl(g, 0.26, 0.26, 0.56, 10, bx, 3.65, -0.85, {
            hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.5, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
          });
          zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
        });
      } else if (zone.id === 'SPOT') {
        // Main Spot pad: world x +11.6..+57.4 (local -22.9..+22.9), z -7.2..-0.4 (local -3.4..+3.4)
        // Left half stays open with light-grey overhead rail & 2 single green welders;
        // Right half directly under PRESS holds staggered emerald-green C-frame welders!
        const addGreenSpotWelder = (sx, sz, phaseIdx) => {
          addBox(g, 0.58, 0.22, 1.05, sx, 0.14, sz, { hex: 0x16a34a, roughness: 0.5, zoneId: zone.id, addEdge: false, castShadow: false });
          addBox(g, 0.55, 1.85, 0.52, sx, 0.36, sz + 0.22, { hex: 0x16a34a, roughness: 0.48, zoneId: zone.id, addEdge: false });
          const armGroup = new THREE.Group();
          armGroup.position.set(sx, 1.65, sz - 0.1);
          addBox(armGroup, 0.16, 0.18, 0.65, 0, 0, -0.18, { hex: 0xfacc15, zoneId: zone.id, addEdge: false, castShadow: false });
          addBox(armGroup, 0.14, 0.42, 0.14, 0, -0.4, -0.42, { hex: 0x334155, zoneId: zone.id, addEdge: false, castShadow: false });
          g.add(armGroup);
          animRefs.robotArms.push({ group: armGroup, phase: phaseIdx * 0.52 });
        };

        // Left half stays open staging; right half directly opposite PRESS holds ALL Spot welders + overhead rail!
        addBox(g, 18.2, 0.2, 0.2, 10.1, 2.85, -2.15, { hex: 0xcbd5e1, zoneId: zone.id, addEdge: false, castShadow: false });
        [1.0, 5.55, 10.1, 14.65, 19.2].forEach((gx) => {
          addBox(g, 0.16, 2.85, 0.16, gx, 0.14, -2.15, { hex: 0x94a3b8, zoneId: zone.id, addEdge: false, castShadow: false });
        });

        // Right half directly under PRESS: staggered cluster of emerald-green C-frame welders (including the 2 moved units)
        [1.5, 4.8, 8.1, 11.4, 14.7, 18.0].forEach((sx, i) => {
          addGreenSpotWelder(sx, -1.8, i);
        });
        [3.1, 6.4, 9.7, 13.0, 16.3, 19.2].forEach((sx, i) => {
          addGreenSpotWelder(sx, -0.15, i + 6);
        });

        // 4 green spot welders under a light-grey overhead gantry along lower-right
        addBox(g, 14.8, 0.22, 0.22, 12.0, 3.05, 1.65, { hex: 0xcbd5e1, zoneId: zone.id, addEdge: false, castShadow: false });
        [4.8, 9.6, 14.4, 19.2].forEach((gx) => {
          addBox(g, 0.16, 3.05, 0.16, gx, 0.14, 1.65, { hex: 0x94a3b8, zoneId: zone.id, addEdge: false, castShadow: false });
        });
        [6.0, 10.0, 14.0, 18.0].forEach((sx, i) => {
          addGreenSpotWelder(sx, 1.85, i + 12);
        });

        // Upper-right pad for SPOT AUTO + CYAN ARCH + ROLL FORMER (90° North-South!)
        // Spans local x: -22.9..-1.1 (world x: +11.6..+33.4), keeping Door 3 road (world x: +33.2..+36.8) 100% open!
        addZoneBase(g, 21.8, 5.6, zone.id, -12.0, -10.2);

        // 1. 3 dark-blue cross-shaped Spot Auto machines on the left
        [-20.4, -16.4, -12.4].forEach((tx, idx) => {
          addBox(g, 3.0, 0.9, 1.2, tx, 0.14, -10.2, { hex: 0x1d4ed8, roughness: 0.45, zoneId: zone.id });
          addBox(g, 1.2, 0.9, 3.0, tx, 0.14, -10.2, { hex: 0x1d4ed8, roughness: 0.45, zoneId: zone.id });
          if (idx === 0) {
            addBox(g, 1.1, 0.45, 1.2, tx, 1.04, -10.2, { hex: 0xdc2626, roughness: 0.42, zoneId: zone.id, addEdge: false, castShadow: false });
          }
        });

        // 2. Cyan Arch Transfer Bed (between Spot Auto and Roll Former)
        addBox(g, 4.2, 1.05, 1.6, -7.2, 0.14, -10.2, { hex: 0xcbd5e1, roughness: 0.6, zoneId: zone.id });
        addBox(g, 4.2, 0.14, 1.6, -7.2, 1.19, -10.2, { hex: 0x0ea5e9, roughness: 0.42, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.8, 2.2, 0.3, -7.2, 0.14, -11.05, { hex: 0x06b6d4, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.8, 2.2, 0.3, -7.2, 0.14, -9.35, { hex: 0x06b6d4, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.9, 0.38, 2.05, -7.2, 2.2, -10.2, { hex: 0x06b6d4, zoneId: zone.id, addEdge: false, castShadow: false });

        // 3. Pale-blue Coil Uncoiler & Roll Former rotated 90° (North-South along Z!) at local x = -2.6
        addBox(g, 1.25, 0.88, 1.2, -2.6, 0.14, -12.1, { hex: 0xbae6fd, roughness: 0.5, zoneId: zone.id, addEdge: false, castShadow: false });
        const coilMesh = addCyl(g, 0.65, 0.65, 0.36, 14, -2.6, 1.02, -12.1, { hex: 0xe2e8f0, roughness: 0.45, zoneId: zone.id, addEdge: false, castShadow: false });
        coilMesh.rotation.z = Math.PI / 2;
        // Metal strip feeding south from uncoiler into Roll Former
        addBox(g, 0.65, 0.04, 1.0, -2.6, 1.22, -11.3, { hex: 0xe2e8f0, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 1.35, 1.05, 3.2, -2.6, 0.14, -9.4, { hex: 0x93c5fd, roughness: 0.55, zoneId: zone.id });
        addBox(g, 0.78, 0.36, 2.6, -2.6, 1.19, -9.4, { hex: 0xbae6fd, zoneId: zone.id, addEdge: false, castShadow: false });

        addCyl(g, 0.3, 0.3, 0.62, 10, 12.0, 3.25, 1.65, {
          hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.5, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
        });
        zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
      } else if (zone.id === 'BEND') {
        // World x: +11.6..+56.8 (local -22.6..+22.6), z: +0.2..+5.4 (local -2.6..+2.6)
        // Screenshot 4: 10 Amada-style red-top / silver-body press brakes w/ blue side guards
        //             + back red safety fence + 5 grey bending robots in front of machines 5..9
        addBox(g, 41.2, 0.08, 0.1, 0, 2.3, -2.05, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 41.2, 0.08, 0.1, 0, 1.2, -2.05, { hex: 0x94a3b8, zoneId: zone.id, addEdge: false, castShadow: false });
        for (let fx = -20.6; fx <= 20.6; fx += 4.12) {
          addBox(g, 0.08, 2.25, 0.08, fx, 0.14, -2.05, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        }
        for (let i = 0; i < 10; i++) {
          const bx = -18.9 + i * 4.2;
          // Silver lower body
          addBox(g, 3.05, 1.25, 1.4, bx, 0.14, -0.55, { hex: 0xe2e8f0, roughness: 0.62, zoneId: zone.id });
          // Signature Amada red top beam
          addBox(g, 3.12, 0.92, 0.92, bx, 1.39, -0.68, { hex: 0xdc2626, roughness: 0.45, zoneId: zone.id, addEdge: false });
          // Blue side guards
          addBox(g, 0.16, 1.15, 0.95, bx - 1.58, 0.85, -0.42, { hex: 0x2563eb, zoneId: zone.id, addEdge: false, castShadow: false });
          addBox(g, 0.16, 1.15, 0.95, bx + 1.58, 0.85, -0.42, { hex: 0x2563eb, zoneId: zone.id, addEdge: false, castShadow: false });
          // Front bending table
          addBox(g, 2.4, 0.58, 0.72, bx, 0.14, 0.52, { hex: 0x94a3b8, roughness: 0.68, zoneId: zone.id, addEdge: false, castShadow: false });
          // 5 grey bending robots in front of machines 5..9
          if (i >= 5) {
            addBox(g, 0.68, 0.18, 0.68, bx + 0.5, 0.14, 1.6, { hex: 0x334155, zoneId: zone.id, addEdge: false, castShadow: false });
            addBox(g, 0.24, 1.05, 0.24, bx + 0.5, 0.32, 1.6, { hex: 0xcbd5e1, zoneId: zone.id, addEdge: false, castShadow: false });
            addBox(g, 0.2, 0.18, 0.62, bx + 0.5, 1.25, 1.3, { hex: 0xe2e8f0, zoneId: zone.id, addEdge: false, castShadow: false });
          }
        }
        [-10.5, 10.5].forEach((bx) => {
          addCyl(g, 0.26, 0.26, 0.56, 10, bx, 2.35, -0.68, {
            hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.45, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
          });
          zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
        });
      } else if (zone.id === 'PUNCH') {
        // World x: +11.6..+57.4 (local -22.9..+22.9), z: +11.8..+16.8 (local -2.5..+2.5)
        // Clear of restored south-wall forklift road (z: +16.8..+18.8)
        // White punch #1 + black L-table + yellow robot
        addBox(g, 4.4, 1.8, 1.9, -19.2, 0.14, -1.05, { hex: 0xf1f5f9, roughness: 0.55, zoneId: zone.id });
        addBox(g, 2.2, 0.12, 0.16, -19.2, 1.25, -0.08, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 2.2, 0.62, 1.3, -18.8, 0.14, 0.65, { hex: 0x1e293b, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 1.2, 0.62, 0.95, -17.3, 0.14, 0.95, { hex: 0x1e293b, zoneId: zone.id, addEdge: false, castShadow: false });
        addSmallAmberRobot(g, -17.6, 1.65, zone.id, 0xfacc15, 0xeab308);

        // White punch #2 + black L-table
        addBox(g, 4.4, 1.8, 1.9, -13.0, 0.14, -1.05, { hex: 0xf1f5f9, roughness: 0.55, zoneId: zone.id });
        addBox(g, 2.2, 0.12, 0.16, -13.0, 1.25, -0.08, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 2.2, 0.62, 1.3, -12.6, 0.14, 0.65, { hex: 0x1e293b, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 1.2, 0.62, 0.95, -11.1, 0.14, 0.95, { hex: 0x1e293b, zoneId: zone.id, addEdge: false, castShadow: false });

        // Large grey punch #1 + red shuttle table + yellow robot
        addBox(g, 5.2, 1.85, 2.4, -5.6, 0.14, -0.85, { hex: 0x94a3b8, roughness: 0.62, zoneId: zone.id });
        addBox(g, 2.6, 0.62, 1.4, -4.9, 0.14, 1.25, { hex: 0xdc2626, zoneId: zone.id, addEdge: false });
        addBox(g, 2.3, 0.08, 1.15, -4.9, 0.76, 1.25, { hex: 0x334155, zoneId: zone.id, addEdge: false, castShadow: false });
        addSmallAmberRobot(g, -2.5, 1.25, zone.id, 0xfacc15, 0xeab308);

        // Large grey punch #2 + red shuttle table + yellow robot + translucent blue/red safety cell
        addBox(g, 5.0, 1.85, 2.4, 2.6, 0.14, -0.85, { hex: 0x94a3b8, roughness: 0.62, zoneId: zone.id });
        addBox(g, 2.4, 0.62, 1.4, 3.2, 0.14, 1.25, { hex: 0xdc2626, zoneId: zone.id, addEdge: false });
        addSmallAmberRobot(g, 5.4, 1.25, zone.id, 0xfacc15, 0xeab308);
        // Paired blue/red safety cell
        addBox(g, 3.4, 0.2, 2.2, 8.6, 0.14, 0.55, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addSafetyGlass(g, 0.12, 1.7, 2.2, 6.9, 0.14, 0.55);
        addSafetyGlass(g, 0.12, 1.7, 2.2, 10.3, 0.14, 0.55);
        addBox(g, 3.6, 0.16, 0.16, 8.6, 2.55, -0.55, { hex: 0x475569, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.18, 2.45, 0.18, 6.9, 0.14, -0.55, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.18, 2.45, 0.18, 10.3, 0.14, -0.55, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });

        // Far-right dark-charcoal automated multi-shelf tower + red loader columns + translucent blue screens
        addBox(g, 3.8, 3.45, 2.4, 15.2, 0.14, -0.95, { hex: 0x334155, roughness: 0.65, zoneId: zone.id });
        [0.95, 1.75, 2.55].forEach((sy) => {
          addBox(g, 3.6, 0.12, 2.2, 15.2, sy, -0.85, { hex: 0x64748b, zoneId: zone.id, addEdge: false, castShadow: false });
        });
        addBox(g, 4.2, 2.45, 2.3, 19.6, 0.14, -0.85, { hex: 0x475569, roughness: 0.62, zoneId: zone.id });
        addBox(g, 0.28, 3.55, 0.28, 13.5, 0.14, 0.75, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addBox(g, 0.28, 3.55, 0.28, 17.0, 0.14, 0.75, { hex: 0xdc2626, zoneId: zone.id, addEdge: false, castShadow: false });
        addSafetyGlass(g, 3.6, 1.8, 0.12, 15.25, 0.14, 0.85);
        addSafetyGlass(g, 3.8, 1.8, 0.12, 19.6, 0.14, 0.65);

        [-5.6, 15.2].forEach((bx) => {
          addCyl(g, 0.28, 0.28, 0.6, 10, bx, 3.6, -0.95, {
            hex: 0x10b981, emissiveHex: 0x10b981, emissiveIntensity: 0.48, zoneId: zone.id, role: 'beacon', addEdge: false, castShadow: false,
          });
          zoneStatusBeacons[zone.id].push(styledMeshes[styledMeshes.length - 1]);
        });
      }

      root.add(g);
    });

    // Animated Yellow Forklift driving strictly along real forklift corridors:
    // Leg 1: Paint-Assembly road (z = +2.3, x: -44.0 -> +9.4)
    // Leg 2: Central Main Road (x = +9.4, z: +2.3 -> -9.2)
    // Leg 3: Press-Spot road (z = -9.2, x: +9.4 -> +52.0) -> smooth ping-pong reverse
    const fl = new THREE.Group();
    fl.position.set(-44, 0, 2.3);
    addBox(fl, 2.2, 1.1, 1.4, 0, 0.3, 0, { hex: 0xfacc15, roughness: 0.45, isForklift: true });
    addBox(fl, 1.05, 1.05, 1.1, -0.2, 1.4, 0, { hex: 0x334155, isForklift: true });
    addBox(fl, 0.2, 2.2, 0.16, 1.1, 0.2, -0.45, { hex: 0x1e293b, isForklift: true, addEdge: false });
    addBox(fl, 0.2, 2.2, 0.16, 1.1, 0.2, 0.45, { hex: 0x1e293b, isForklift: true, addEdge: false });
    addBox(fl, 1.05, 0.12, 0.2, 1.65, 0.3, -0.36, { hex: 0x64748b, isForklift: true, addEdge: false });
    addBox(fl, 1.05, 0.12, 0.2, 1.65, 0.3, 0.36, { hex: 0x64748b, isForklift: true, addEdge: false });
    addCyl(fl, 0.15, 0.15, 0.3, 10, -0.2, 2.45, 0, {
      hex: 0xf97316, emissiveHex: 0xf97316, emissiveIntensity: 0.75, isForklift: true, addEdge: false,
    });
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12));
    const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));
    [[-0.72, -0.74], [-0.72, 0.74], [0.72, -0.74], [0.72, 0.74]].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.3, wz);
      w.castShadow = true;
      fl.add(w);
    });
    root.add(fl);
    animRefs.forklift = fl;

    // Building wireframe roof shell (120 x 44)
    const roofGroup = new THREE.Group();
    roofGroup.position.y = 11.2;
    roofGroup.visible = false;
    const roofPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(B9_HALL.width, B9_HALL.depth)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }))
    );
    roofPlane.rotation.x = -Math.PI / 2;
    roofGroup.add(roofPlane);
    const roofFrame = new THREE.LineSegments(
      trackGeo(new THREE.EdgesGeometry(trackGeo(new THREE.BoxGeometry(B9_HALL.width + 0.4, 11.2, B9_HALL.depth + 0.4)))),
      trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 }))
    );
    roofFrame.position.y = -5.6;
    roofFrame.raycast = () => {};
    roofGroup.add(roofFrame);
    root.add(roofGroup);

    // Building B10 + Outdoor Inter-Building Transfer Road (Unified Campus View)
    const b10Bundle = buildB10CampusGroup({
      trackGeo,
      trackMat,
      initialStyle: propsRef.current.visualStyle,
      initialDark: propsRef.current.isDark,
    });
    b10Bundle.campusGroup.visible = Boolean(propsRef.current.campusMode);
    b10Bundle.b10ColumnsGroup.visible = Boolean(propsRef.current.showColumns && propsRef.current.campusMode);
    b10Bundle.b10WallsGroup.visible = Boolean(propsRef.current.showWalls && propsRef.current.campusMode);
    root.add(b10Bundle.campusGroup);

    // Projected HTML KPI Badges
    labelsLayer.innerHTML = '';
    const labelItems = B9_ZONES.map((base) => {
      const wrap = document.createElement('div');
      wrap.className = 'pointer-events-none absolute left-0 top-0 will-change-transform';
      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = 'pointer-events-auto flex flex-col items-start gap-0.5 whitespace-nowrap rounded-lg border px-2 py-1 text-left shadow-sm backdrop-blur-md transition-opacity';
      badge.innerHTML = `
        <div class="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide">
          <span data-dot class="inline-block h-2 w-2 rounded-full bg-emerald-500"></span>
          <span>${base.displayLabel || base.id}</span>
        </div>
        <div data-sub class="text-[9.5px] font-bold tabular-nums opacity-80">-</div>
      `;
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        propsRef.current.onSelectZone?.(base.id);
      });
      wrap.appendChild(badge);
      labelsLayer.appendChild(wrap);
      return { base, wrap, badge };
    });

    // Crisp Building / Campus landmark labels
    const landmarkDefs = [
      { id: 'b9-title', text: 'BUILDING B9 · PRODUCTION', x: 0, y: 1.4, z: -22.8, campusOnly: false, kind: 'building' },
      { id: 'b10-title', text: 'BUILDING B10 · STORE & WAREHOUSE', x: 0, y: 1.4, z: B10_CAMPUS_OFFSET_Z + 15.8, campusOnly: true, kind: 'building' },
      { id: 'b10-office', text: 'Office B10', x: -56.65, y: 7.4, z: B10_CAMPUS_OFFSET_Z - 0.5, campusOnly: true, kind: 'sub' },
      { id: 'b10-store', text: 'Store (A–G)', x: 23.2, y: 5.2, z: B10_CAMPUS_OFFSET_Z - 1.2, campusOnly: true, kind: 'sub' },
      { id: 'b10-wh', text: 'Warehouse', x: 52.0, y: 4.2, z: B10_CAMPUS_OFFSET_Z - 2.0, campusOnly: true, kind: 'sub' },
    ];
    const landmarkItems = landmarkDefs.map((def) => {
      const wrap = document.createElement('div');
      wrap.className = 'pointer-events-none absolute left-0 top-0 will-change-transform';
      const pill = document.createElement('div');
      if (def.kind === 'building') {
        pill.className = 'whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wider shadow-sm backdrop-blur-md';
      } else {
        pill.className = 'whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[9.5px] font-extrabold shadow-xs backdrop-blur-sm';
      }
      pill.textContent = def.text;
      wrap.appendChild(pill);
      labelsLayer.appendChild(wrap);
      return { def, wrap, pill };
    });

    const initialCampus = Boolean(propsRef.current.campusMode);
    const camState = {
      theta: initialCampus ? -0.22 : -0.16,
      phi: initialCampus ? 0.94 : 0.92,
      zoom: initialCampus ? 0.80 : 1.0,
      lookX: 0,
      lookY: 1.0,
      lookZ: initialCampus ? 16.5 : 0,
      targetTheta: initialCampus ? -0.22 : -0.16,
      targetPhi: initialCampus ? 0.94 : 0.92,
      targetZoom: initialCampus ? 0.80 : 1.0,
      targetLookX: 0,
      targetLookY: 1.0,
      targetLookZ: initialCampus ? 16.5 : 0,
      dist: 145,
      frustumSize: 66,
    };

    let hoveredZoneId = null;
    let lastHoverPickTs = 0;
    let needsRender = true;
    let animTime = 0;
    let lastTs = performance.now();
    let rafId = 0;
    let disposed = false;

    const getZoneById = (id) => propsRef.current.zones.find((z) => z.id === id) || B9_ZONES.find((z) => z.id === id);

    const updateFrustum = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const aspect = rect.width / rect.height;
      renderer.setSize(rect.width, rect.height, false);
      const baseHalfH = Math.max(camState.frustumSize * 0.5, 68 / Math.max(aspect, 0.45));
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
      const showB10 = Boolean(propsRef.current.campusMode);
      for (let i = 0; i < labelItems.length; i++) {
        const item = labelItems[i];
        const lp = item.base.labelPos || item.base.worldPos;
        tmpVec.set(lp.x, item.base.labelHeight, lp.z);
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-tmpVec.y * 0.5 + 0.5) * rect.height;
        item.wrap.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      }
      for (let i = 0; i < landmarkItems.length; i++) {
        const item = landmarkItems[i];
        if (item.def.campusOnly && !showB10) {
          item.wrap.style.display = 'none';
          continue;
        }
        item.wrap.style.display = '';
        tmpVec.set(item.def.x, item.def.y, item.def.z);
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-tmpVec.y * 0.5 + 0.5) * rect.height;
        item.wrap.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
      }
    };

    const syncVisuals = () => {
      const {
        visualStyle: style,
        isDark: dark,
        layer: activeLayer,
        roofCutaway: showRoof,
        selectedZoneId: selId,
        campusMode: showB10,
        showColumns: colsVisible,
        showWalls: wallsVisible,
      } = propsRef.current;
      const isBp = style === 'blueprint';

      b10Bundle.campusGroup.visible = Boolean(showB10);
      b10Bundle.b10ColumnsGroup.visible = Boolean(colsVisible && showB10);
      b10Bundle.b10WallsGroup.visible = Boolean(wallsVisible && showB10);
      b10Bundle.setSelectedB10Slot(showB10 ? propsRef.current.selectedB10SlotId : null);
      b10Bundle.updateB10Floor(style, dark);

      if (slabTopMat.map) slabTopMat.map.dispose();
      slabTopMat.map = makeFloorTexture(style, dark);
      slabTopMat.needsUpdate = true;
      slabSideMat.color.setHex(isBp ? (dark ? 0x081e36 : 0x93c5fd) : dark ? 0x0b1526 : 0x94a3b8);
      slabEdge.visible = isBp;
      slabEdge.material.color.setHex(dark ? 0x38bdf8 : 0x0284c7);

      renderer.shadowMap.enabled = !isBp;
      keyLight.castShadow = !isBp;

      if (isBp) {
        hemiLight.color.setHex(dark ? 0x7dd3fc : 0xffffff);
        hemiLight.groundColor.setHex(dark ? 0x05101f : 0xbae6fd);
        hemiLight.intensity = dark ? 0.78 : 0.75;
        keyLight.intensity = 0.65;
        rimLight.intensity = 0.48;
      } else {
        hemiLight.color.setHex(dark ? 0x93c5fd : 0xffffff);
        hemiLight.groundColor.setHex(dark ? 0x0f172a : 0x94a3b8);
        hemiLight.intensity = dark ? 0.45 : 0.62;
        keyLight.intensity = dark ? 0.85 : 0.92;
        rimLight.intensity = dark ? 0.3 : 0.28;
      }

      B9_ZONES.forEach((base) => {
        const z = getZoneById(base.id) || { ...base, status: 'running' };
        const stHex = STATUS_HEX[z.status] || STATUS_HEX.running;
        (zoneOutlines[base.id] || []).forEach((oMat) => {
          oMat.color.setHex(isBp && z.status === 'running' ? (dark ? 0x38bdf8 : 0x0284c7) : (z.status === 'running' ? 0x94a3b8 : stHex));
        });
        (zoneRims[base.id] || []).forEach((rimRec) => {
          rimRec.clayMat.color.setHex(stHex);
          rimRec.bpMat.color.setHex(stHex);
          rimRec.bpMat.emissive.setHex(stHex);
          rimRec.bpMat.emissiveIntensity = z.status === 'alarm' ? 0.7 : z.status === 'warning' ? 0.45 : 0.16;
          rimRec.bpMat.opacity = z.status === 'running' ? 0.45 : 0.96;
        });
        (zoneStatusBeacons[base.id] || []).forEach((bRec) => {
          if (bRec.meta.role === 'chemTank') {
            const hex = z.chemOorCount > 0 ? 0xef4444 : 0x0ea5e9;
            bRec.clayMat.color.setHex(hex);
            bRec.clayMat.emissive.setHex(z.chemOorCount > 0 ? 0xef4444 : 0x000000);
            bRec.clayMat.emissiveIntensity = z.chemOorCount > 0 ? 0.65 : 0;
            bRec.bpMat.color.setHex(hex);
            bRec.bpMat.emissive.setHex(hex);
            bRec.bpMat.emissiveIntensity = z.chemOorCount > 0 ? 0.85 : 0.22;
          } else {
            bRec.clayMat.color.setHex(stHex);
            bRec.clayMat.emissive.setHex(stHex);
            bRec.clayMat.emissiveIntensity = z.status === 'running' ? 0.45 : 0.7;
            bRec.bpMat.color.setHex(stHex);
            bRec.bpMat.emissive.setHex(stHex);
            bRec.bpMat.emissiveIntensity = z.status === 'running' ? 0.35 : 0.75;
          }
        });
      });

      for (let i = 0; i < styledMeshes.length; i++) {
        const rec = styledMeshes[i];
        const activeMat = isBp ? rec.bpMat : rec.clayMat;
        rec.mesh.material = activeMat;

        const z = rec.meta.zoneId ? getZoneById(rec.meta.zoneId) : null;
        const status = z?.status || 'running';
        const isAlertZone = status === 'alarm';
        const isWarnZone = status === 'warning';
        const dimmed = z ? isZoneDimmed(z, activeLayer) : (activeLayer === 'paintchem' || activeLayer === 'alerts') && rec.meta.isForklift;
        const isSelected = Boolean(z && (selId === z.id || hoveredZoneId === z.id));

        if (rec.meta.role === 'pad') {
          if (isBp) {
            activeMat.color.setHex(dark ? 0x0c213b : 0xffffff);
            activeMat.transparent = true;
            activeMat.opacity = dimmed ? 0.1 : (isSelected ? 0.58 : 0.28);
          } else {
            activeMat.color.setHex(dark ? 0x16243d : 0xf8fafc);
            activeMat.transparent = dimmed;
            activeMat.opacity = dimmed ? 0.25 : 1;
          }
          activeMat.emissive.setHex(isSelected ? 0x0ea5e9 : 0x000000);
          activeMat.emissiveIntensity = isSelected ? 0.24 : 0;
        } else if (rec.meta.role !== 'rim' && rec.meta.role !== 'beacon') {
          if (isBp) {
            const keepSolid = isAlertZone || isWarnZone || (rec.meta.isForklift && activeLayer !== 'paintchem') || isSelected;
            const bpColor = isAlertZone ? 0xef4444 : isWarnZone ? 0xf59e0b : rec.meta.isForklift ? 0x38bdf8 : 0x1e3a5f;
            activeMat.color.setHex(bpColor);
            activeMat.emissive.setHex(isAlertZone ? 0xef4444 : isWarnZone ? 0xf59e0b : rec.meta.isForklift ? 0x0ea5e9 : 0x0284c7);
            activeMat.emissiveIntensity = isAlertZone ? 0.42 : isWarnZone ? 0.24 : rec.meta.isForklift ? 0.3 : 0.08;
            activeMat.transparent = !keepSolid || dimmed;
            activeMat.opacity = dimmed ? 0.1 : (keepSolid ? 0.88 : 0.22);
            activeMat.depthWrite = keepSolid && !dimmed;
          } else {
            activeMat.transparent = dimmed;
            activeMat.opacity = dimmed ? 0.18 : 1;
            activeMat.depthWrite = !dimmed;
          }
        }
      }

      for (let i = 0; i < bpEdges.length; i++) {
        const e = bpEdges[i];
        const z = e.meta.zoneId ? getZoneById(e.meta.zoneId) : null;
        const dimmed = z ? isZoneDimmed(z, activeLayer) : false;
        e.line.visible = isBp;
        if (isBp) {
          const edgeHex = z?.status === 'alarm' ? 0xfca5a5 : z?.status === 'warning' ? 0xfcd34d : (dark ? 0x38bdf8 : 0x0284c7);
          e.mat.color.setHex(edgeHex);
          e.mat.opacity = dimmed ? 0.12 : (z?.status === 'alarm' ? 0.95 : 0.58);
        }
      }

      roofGroup.visible = isBp || showRoof;
      roofPlane.visible = showRoof;
      columnsGroup.visible = Boolean(colsVisible);
      wallsGroup.visible = Boolean(wallsVisible);

      b9SidewalkMat.color.setHex(isBp ? (dark ? 0x0c2442 : 0xcbe0f7) : (dark ? 0x24344d : 0xdbe2ea));
      b9SidewalkCurbMat.color.setHex(isBp ? 0x38bdf8 : (dark ? 0x475569 : 0x94a3b8));

      b9WallCurbMat.color.setHex(isBp ? 0x0ea5e9 : (dark ? 0x334155 : 0x94a3b8));
      b9WallGlassMat.color.setHex(isBp ? 0x38bdf8 : (dark ? 0x475569 : 0xcbd5e1));
      b9WallGlassMat.opacity = isBp ? 0.16 : 0.14;
      b9WallTopMat.color.setHex(isBp ? 0x38bdf8 : 0x64748b);
      b9WallTopMat.opacity = isBp ? 0.58 : 0.48;
      b9WallLintelMat.color.setHex(isBp ? 0x38bdf8 : (dark ? 0x475569 : 0x94a3b8));
      b9WallLintelMat.opacity = isBp ? 0.32 : 0.28;
      b9WallJambMat.color.setHex(isBp ? 0x38bdf8 : 0x475569);

      landmarkItems.forEach(({ def, pill }) => {
        if (def.kind === 'building') {
          pill.className = `whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wider shadow-sm backdrop-blur-md ${
            dark
              ? 'border-sky-400/40 bg-slate-950/85 text-sky-200'
              : 'border-slate-300/90 bg-white/92 text-slate-800'
          }`;
        } else {
          pill.className = `whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[9.5px] font-extrabold shadow-xs backdrop-blur-sm ${
            dark
              ? 'border-slate-600/80 bg-slate-900/85 text-slate-200'
              : 'border-slate-300/90 bg-white/90 text-slate-700'
          }`;
        }
      });

      labelItems.forEach(({ base, badge }) => {
        const z = getZoneById(base.id) || { ...base, status: 'running', machines: [], workOrders: [], forklifts: [], chemReadings: [], chemOorCount: 0, hcActual: null, hcTarget: null, runningCount: 0, stopCount: 0 };
        const dotEl = badge.querySelector('[data-dot]');
        const subEl = badge.querySelector('[data-sub]');
        if (subEl) subEl.textContent = formatZoneBadgeSub(z, activeLayer);
        if (dotEl) {
          dotEl.className = `inline-block h-2 w-2 rounded-full ${
            z.status === 'alarm'
              ? 'bg-rose-500 animate-pulse'
              : z.status === 'warning'
                ? 'bg-amber-500'
                : 'bg-emerald-500'
          }`;
        }
        const dimmed = isZoneDimmed(z, activeLayer);
        const isSel = selId === base.id;
        badge.style.opacity = dimmed ? '0.26' : (isBp && z.status === 'running' && !isSel ? '0.65' : '1');
        badge.className = `pointer-events-auto flex flex-col items-start gap-0.5 whitespace-nowrap rounded-lg border px-2 py-1 text-left shadow-sm backdrop-blur-md transition-opacity ${
          dark
            ? 'bg-slate-900/90 text-slate-100'
            : 'bg-white/95 text-slate-900'
        } ${
          isSel
            ? 'border-sky-500 ring-2 ring-sky-500/30'
            : z.status === 'alarm'
              ? 'border-rose-500/80 ring-1 ring-rose-500/25'
              : z.status === 'warning'
                ? 'border-amber-500/80'
                : dark
                  ? 'border-sky-400/25'
                  : 'border-slate-300/80'
        }`;
      });

      needsRender = true;
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let dragging = false;
    let dragMoved = false;
    let dragMode = 'orbit'; // 'orbit' | 'pan'
    let startX = 0;
    let startY = 0;
    let startTheta = 0;
    let startPhi = 0;
    let startLookX = 0;
    let startLookZ = 0;

    const pickTarget = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const targets = propsRef.current.campusMode
        ? [...pickables, ...b10Bundle.b10Pickables]
        : pickables;
      const hits = raycaster.intersectObjects(targets, false);
      if (!hits.length) return null;
      const obj = hits[0].object;
      if (obj.userData.b10Slot) return { kind: 'b10', slot: obj.userData.b10Slot };
      if (obj.userData.zoneId) return { kind: 'b9', zoneId: obj.userData.zoneId };
      return null;
    };

    const onContextMenu = (e) => e.preventDefault();

    const onPointerDown = (e) => {
      if (e.target.closest('button')) return;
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
      if (propsRef.current.tvOrbit) propsRef.current.onStopTvOrbit?.();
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
          const maxZ = propsRef.current.campusMode ? 64 : 26;
          camState.targetLookZ = Math.max(-28, Math.min(maxZ, startLookZ + panZ));
        } else {
          camState.targetTheta = startTheta - dx * 0.008;
          camState.targetPhi = Math.max(0.16, Math.min(1.42, startPhi - dy * 0.007));
        }
        needsRender = true;
      } else {
        const now = performance.now();
        if (now - lastHoverPickTs < 40) return;
        lastHoverPickTs = now;
        const hit = pickTarget(e.clientX, e.clientY);
        const nextHoverId = hit?.kind === 'b9' ? hit.zoneId : (hit?.kind === 'b10' ? `b10:${hit.slot.slotId}` : null);
        if (nextHoverId !== hoveredZoneId) {
          hoveredZoneId = nextHoverId;
          container.style.cursor = hit ? 'pointer' : (propsRef.current.navMode === 'pan' ? 'move' : 'grab');
          syncVisuals();
        }
      }
    };

    const onPointerUp = (e) => {
      container.style.cursor = hoveredZoneId ? 'pointer' : (propsRef.current.navMode === 'pan' ? 'move' : 'grab');
      if (dragging && !dragMoved && e.button === 0) {
        const hit = pickTarget(e.clientX, e.clientY);
        if (hit?.kind === 'b10') {
          propsRef.current.onSelectB10Slot?.(hit.slot);
          engineRef.current?.flyToB10Slot(hit.slot);
        } else if (hit?.kind === 'b9') {
          propsRef.current.onSelectZone?.(hit.zoneId);
        }
      }
      dragging = false;
    };

    const onWheel = (e) => {
      e.preventDefault();
      const d = e.deltaY > 0 ? -0.1 : 0.1;
      camState.targetZoom = Math.max(0.48, Math.min(3.2, camState.targetZoom + d));
      needsRender = true;
    };

    const onDblClick = () => {
      propsRef.current.onSelectZone?.(null);
      if (propsRef.current.campusMode) {
        camState.targetLookX = 0; camState.targetLookY = 1.0; camState.targetLookZ = 16.5;
        camState.targetTheta = -0.22; camState.targetPhi = 0.94; camState.targetZoom = 0.80;
      } else {
        camState.targetLookX = 0; camState.targetLookY = 1.0; camState.targetLookZ = 0;
        camState.targetTheta = -0.16; camState.targetPhi = 0.92; camState.targetZoom = 1.0;
      }
      needsRender = true;
    };

    container.addEventListener('contextmenu', onContextMenu);
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', () => { dragging = false; });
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
      if (restoreTimer) {
        clearTimeout(restoreTimer);
        restoreTimer = null;
      }
      isContextLost = false;
      setContextLost(false);
      if (slabTopMat.map) slabTopMat.map.needsUpdate = true;
      b10Bundle.restoreTexturesAfterContextReset();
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

      if (propsRef.current.tvOrbit) {
        camState.targetTheta += dt * 0.2;
        needsRender = true;
      }

      const k = 0.12;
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
        animRefs.rams.forEach((r) => {
          r.mesh.position.y = r.baseY + Math.sin(animTime * 2.4 + r.phase) * 0.3;
        });
        animRefs.robotArms.forEach((a) => {
          a.group.rotation.y = Math.sin(animTime * 1.4 + a.phase) * 0.45;
        });
        if (animRefs.alarmTankRecord) {
          const paintZone = getZoneById('PAINT');
          if (paintZone?.chemOorCount > 0) {
            const p = 0.35 + (Math.sin(animTime * 5.0) * 0.5 + 0.5) * 0.65;
            animRefs.alarmTankRecord.clayMat.emissiveIntensity = p;
            animRefs.alarmTankRecord.bpMat.emissiveIntensity = 0.45 + p * 0.5;
          }
        }
        if (animRefs.paintPath) {
          const { pts, segLens, totalLen } = animRefs.paintPath;
          animRefs.paintParts.forEach((pt) => {
            let d = ((animTime * 0.04 + pt.offset) % 1) * totalLen;
            for (let s = 0; s < segLens.length; s++) {
              if (d <= segLens[s] || s === segLens.length - 1) {
                const t = segLens[s] > 0 ? Math.min(1, d / segLens[s]) : 0;
                const [x1, z1] = pts[s];
                const [x2, z2] = pts[s + 1];
                pt.mesh.position.x = x1 + (x2 - x1) * t;
                pt.mesh.position.z = z1 + (z2 - z1) * t;
                break;
              }
              d -= segLens[s];
            }
          });
        }
        animRefs.beltBoxes.forEach((b) => {
          const p = (animTime * 0.14 + b.offset) % 1;
          b.mesh.position.x = -24.8 + p * 37.5;
        });
        // Smooth 3-leg forklift patrol strictly along real CAD corridors:
        // Leg 1: Paint-Assembly road (z=+2.3, x: -44.0 -> +9.4)
        // Leg 2: Central Main Road (x=+9.4, z: +2.3 -> -9.2)
        // Leg 3: Press-Spot road (z=-9.2, x: +9.4 -> +52.0) -> smooth ping-pong reverse
        if (animRefs.forklift) {
          const leg1 = 53.4; // 9.4 - (-44.0)
          const leg2 = 11.5; // 2.3 - (-9.2)
          const leg3 = 42.6; // 52.0 - 9.4
          const total = leg1 + leg2 + leg3;
          const cycle = (animTime * 0.14) % 2;
          const forward = cycle < 1;
          const u = forward ? cycle : 2 - cycle;
          const d = u * total;
          if (d <= leg1) {
            animRefs.forklift.position.set(-44.0 + d, 0, 2.3);
            animRefs.forklift.rotation.y = forward ? 0 : Math.PI;
          } else if (d <= leg1 + leg2) {
            const zDist = d - leg1;
            animRefs.forklift.position.set(9.4, 0, 2.3 - zDist);
            animRefs.forklift.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;
          } else {
            const xDist = d - leg1 - leg2;
            animRefs.forklift.position.set(9.4 + xDist, 0, -9.2);
            animRefs.forklift.rotation.y = forward ? 0 : Math.PI;
          }
        }
        if (propsRef.current.campusMode) {
          b10Bundle.updateTransferForklift(animTime);
        }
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
      flyToB10Slot: (slot) => {
        if (!slot) return;
        camState.targetLookX = slot.worldX;
        camState.targetLookY = 1.8;
        camState.targetLookZ = slot.worldZ;
        camState.targetZoom = 2.35;
        camState.targetTheta = -0.26;
        camState.targetPhi = 0.9;
        needsRender = true;
      },
      flyToZone: (zoneId) => {
        const z = B9_ZONES.find((item) => item.id === zoneId);
        if (z) {
          const target = z.labelPos || z.worldPos;
          camState.targetLookX = target.x;
          camState.targetLookY = 1.6;
          camState.targetLookZ = target.z;
          camState.targetZoom = z.flyZoom;
          camState.targetTheta = -0.26;
          camState.targetPhi = 0.9;
        } else if (propsRef.current.campusMode) {
          camState.targetLookX = 0;
          camState.targetLookY = 1.0;
          camState.targetLookZ = 16.5;
          camState.targetZoom = 0.80;
          camState.targetTheta = -0.22;
          camState.targetPhi = 0.94;
        } else {
          camState.targetLookX = 0;
          camState.targetLookY = 1.0;
          camState.targetLookZ = 0;
          camState.targetZoom = 1.0;
        }
        needsRender = true;
      },
      applyPreset: (preset) => {
        if (preset === 'campus') {
          camState.targetLookX = 0; camState.targetLookY = 1.0; camState.targetLookZ = 16.5;
          camState.targetTheta = -0.22; camState.targetPhi = 0.94; camState.targetZoom = 0.80;
        } else if (preset === 'b9' || preset === 'iso') {
          camState.targetLookX = 0; camState.targetLookY = 1.0; camState.targetLookZ = 0;
          camState.targetTheta = -0.16; camState.targetPhi = 0.92;
          if (!propsRef.current.selectedZoneId) camState.targetZoom = 1.0;
        } else if (preset === 'b10') {
          camState.targetLookX = 14; camState.targetLookY = 1.0; camState.targetLookZ = 44;
          camState.targetTheta = -0.26; camState.targetPhi = 0.9; camState.targetZoom = 1.25;
        } else if (preset === 'reset') {
          if (propsRef.current.campusMode) {
            camState.targetLookX = 0; camState.targetLookY = 1.0; camState.targetLookZ = 16.5;
            camState.targetTheta = -0.22; camState.targetPhi = 0.94; camState.targetZoom = 0.80;
          } else {
            camState.targetLookX = 0; camState.targetLookY = 1.0; camState.targetLookZ = 0;
            camState.targetTheta = -0.16; camState.targetPhi = 0.92; camState.targetZoom = 1.0;
          }
        } else if (preset === 'top') {
          camState.targetTheta = 0; camState.targetPhi = 0.14;
          if (!propsRef.current.selectedZoneId) {
            camState.targetZoom = propsRef.current.campusMode ? 0.80 : 1.04;
          }
        } else if (preset === 'front') {
          camState.targetTheta = 0; camState.targetPhi = 1.32;
          if (!propsRef.current.selectedZoneId) {
            camState.targetZoom = propsRef.current.campusMode ? 0.88 : 1.08;
          }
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
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      container.removeEventListener('contextmenu', onContextMenu);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('dblclick', onDblClick);
      if (slabTopMat.map) slabTopMat.map.dispose();
      b10Bundle.disposeTextures();
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [onWebglError, reloadSeq]);

  useEffect(() => {
    engineRef.current?.syncVisuals();
  }, [zones, visualStyle, isDark, layer, roofCutaway, selectedZoneId, selectedB10SlotId, motion, showColumns, showWalls, campusMode]);

  useEffect(() => {
    if (selectedZoneId) {
      engineRef.current?.flyToZone(selectedZoneId);
    } else if (!selectedB10SlotId) {
      engineRef.current?.flyToZone(null);
    }
  }, [selectedZoneId, selectedB10SlotId]);

  useEffect(() => {
    if (cameraCommand?.preset) {
      engineRef.current?.applyPreset(cameraCommand.preset);
    }
  }, [cameraCommand]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full touch-none select-none overflow-hidden"
      style={{ cursor: 'grab' }}
    >
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden" />
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/20 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white/95 px-5 py-4 text-center shadow-lg">
            <p className="text-sm font-medium text-slate-800">
              กราฟิก 3D หยุดชั่วคราว (WebGL context lost)
            </p>
            <button
              type="button"
              onClick={() => setReloadSeq((s) => s + 1)}
              className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700"
            >
              โหลด 3D ใหม่
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
