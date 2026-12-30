import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGet } from '../../../shared/services/apiClient';
import { peApi } from '../../../shared/services/peApi';
import { forkliftApi } from '../../../shared/services/forkliftApi';
import { oeeApi } from '../../../shared/services/oeeApi';
import {
  B9_ZONES,
  getFactoryWorkdayContext,
  resolveZoneForLine,
} from '../data/b9ZonesConfig';

const BASE = import.meta.env.BASE_URL || '/iot-toolbox/sandbox-b9/Toolbox/';
const POLL_INTERVAL_MS = 30000;

function extractRows(res) {
  if (!res) return [];
  const d = res.data ?? res;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.rows)) return d.rows;
  if (Array.isArray(d?.data)) return d.data;
  if (Array.isArray(d?.items)) return d.items;
  if (Array.isArray(d?.work_orders)) return d.work_orders;
  if (Array.isArray(d?.forklifts)) return d.forklifts;
  return [];
}

function classifyMachineStatus(machine, teleRow) {
  if (Number(machine?.is_loto || 0) === 1) return 'LOTO';
  if (teleRow && teleRow.is_fresh) {
    const s = String(teleRow.live_status || '').toUpperCase();
    if (s.includes('RUN') || s.includes('ON')) return 'RUNNING';
    if (s.includes('IDLE')) return 'IDLE';
    if (s === 'OFFLINE') return 'OFFLINE';
    return 'STOP';
  }
  const mStatus = String(machine?.status || '').toUpperCase();
  if (mStatus.includes('BREAK') || mStatus.includes('DOWN') || mStatus.includes('STOP')) return 'STOP';
  if (mStatus.includes('MAINT') || mStatus.includes('REPAIR')) return 'MAINT';
  if (mStatus === 'ACTIVE' || mStatus === 'RUNNING') return 'ACTIVE';
  return 'OFFLINE';
}

function buildEmptyZoneState(zone) {
  return {
    ...zone,
    status: 'running',
    machines: [],
    runningCount: 0,
    stopCount: 0,
    idleCount: 0,
    lotoCount: 0,
    workOrders: [],
    hcActual: null,
    hcTarget: null,
    chemReadings: [],
    chemOorCount: 0,
    ovenTemps: null,
    forklifts: [],
    oee: null,
  };
}

function buildMockSnapshot(ctx) {
  const mockForklifts = [
    { id: 1, code: 'FL-01', name: 'Forklift B9 #1', status: 'IN_USE', battery: 82, driver: 'สมชาย ก.', location: 'Aisle B9-A' },
    { id: 2, code: 'FL-02', name: 'Forklift B9 #2', status: 'IN_USE', battery: 64, driver: 'วิชัย ส.', location: 'Store RM' },
    { id: 3, code: 'FL-03', name: 'Forklift B9 #3', status: 'AVAILABLE', battery: 95, driver: '-', location: 'Charging Bay' },
  ];

  const zoneOverrides = {
    PRESS: {
      status: 'running',
      runningCount: 11,
      stopCount: 0,
      idleCount: 0,
      lotoCount: 0,
      hcActual: 14,
      hcTarget: 14,
      machines: Array.from({ length: 11 }, (_, i) => ({
        id: 101 + i,
        code: `PRESS-${String(i + 1).padStart(3, '0')}`,
        name: `Press Machine #${i + 1}`,
        line: 'PRESS',
        state: 'RUNNING',
        isLoto: false,
      })),
      workOrders: [],
    },
    BEND: {
      status: 'running',
      runningCount: 9,
      stopCount: 0,
      idleCount: 1,
      lotoCount: 0,
      hcActual: 12,
      hcTarget: 12,
      machines: Array.from({ length: 10 }, (_, i) => ({
        id: 201 + i,
        code: `BEND-${String(i + 1).padStart(3, '0')}`,
        name: `Bending Machine No.${i + 1}`,
        line: 'BEND',
        state: i === 3 ? 'MAINT' : 'RUNNING',
        isLoto: false,
      })),
      workOrders: [],
    },
    LASER: {
      status: 'running',
      runningCount: 7,
      stopCount: 0,
      idleCount: 0,
      lotoCount: 0,
      hcActual: 10,
      hcTarget: 10,
      machines: Array.from({ length: 7 }, (_, i) => ({
        id: 601 + i,
        code: `LSR-${String(i + 1).padStart(3, '0')}`,
        name: `Laser Cutting Machine #${i + 1}`,
        line: 'LASER',
        state: 'RUNNING',
        isLoto: false,
      })),
      workOrders: [],
    },
    PUNCH: {
      status: 'running',
      runningCount: 4,
      stopCount: 0,
      idleCount: 0,
      lotoCount: 0,
      hcActual: 8,
      hcTarget: 8,
      machines: [
        { id: 701, code: 'PNC-001', name: 'Turret Punch #1', line: 'PUNCH', state: 'RUNNING', isLoto: false },
        { id: 702, code: 'PNC-002', name: 'Turret Punch #2', line: 'PUNCH', state: 'RUNNING', isLoto: false },
        { id: 703, code: 'PNC-003', name: 'Turret Punch #3', line: 'PUNCH', state: 'RUNNING', isLoto: false },
        { id: 704, code: 'PNC-AUTO-1', name: 'Automated Punch / Loader Cell', line: 'PUNCH', state: 'RUNNING', isLoto: false },
      ],
      workOrders: [],
    },
    SPOT: {
      status: 'warning',
      runningCount: 1,
      stopCount: 0,
      idleCount: 1,
      lotoCount: 0,
      hcActual: 15,
      hcTarget: 16,
      machines: [
        { id: 301, code: 'SP-RB01', name: 'Robot Spot Cell #1', line: 'SPOT', state: 'RUNNING', isLoto: false },
        { id: 302, code: 'SP-RB02', name: 'Robot Spot Cell #2', line: 'SPOT', state: 'IDLE', isLoto: false },
      ],
      workOrders: [
        { id: 'WO-2612-084', title: 'เปลี่ยน Electrode Tip Robot Spot Cell #2 (PM)', priority: 'MEDIUM', status: 'OPEN', machineCode: 'SP-RB02' },
      ],
    },
    PAINT: {
      status: 'alarm',
      runningCount: 2,
      stopCount: 0,
      idleCount: 0,
      lotoCount: 0,
      hcActual: 18,
      hcTarget: 18,
      chemOorCount: 1,
      ovenTemps: { bake: 184, dry: 178, conveyorSpeed: 3.6, shift: ctx.shift },
      chemReadings: [
        { stationNo: 1, paramKey: 'F_Al', value: 12.4, slot: '13:00-14:00', isOor: false },
        { stationNo: 2, paramKey: 'TA', value: 28.4, slot: '13:00-14:00', isOor: true },
        { stationNo: 3, paramKey: 'FA', value: 0.42, slot: '13:00-14:00', isOor: false },
        { stationNo: 4, paramKey: 'pH', value: 9.8, slot: '13:00-14:00', isOor: false },
      ],
      machines: [
        { id: 401, code: 'PT-TANK2', name: 'Phosphating Tank #2 (TA)', line: 'PAINT', state: 'RUNNING', isLoto: false },
        { id: 402, code: 'PT-OVN01', name: 'Curing Oven Tunnel', line: 'PAINT', state: 'RUNNING', isLoto: false },
      ],
      workOrders: [
        { id: 'WO-2612-091', title: 'ปรับค่าเคมี TA บ่อ #2 (28.4 pt เกิน Spec 23–27 pt)', priority: 'CRITICAL', status: 'OPEN', machineCode: 'PT-TANK2' },
      ],
    },
    ASSEMBLY: {
      status: 'running',
      runningCount: 2,
      stopCount: 0,
      idleCount: 0,
      lotoCount: 0,
      hcActual: 32,
      hcTarget: 32,
      machines: [
        { id: 501, code: 'AS-LN01', name: 'Assembly Conveyor Line A', line: 'ASSEMBLY', state: 'RUNNING', isLoto: false },
        { id: 502, code: 'AS-LN02', name: 'Assembly Conveyor Line B', line: 'ASSEMBLY', state: 'RUNNING', isLoto: false },
      ],
      workOrders: [],
    },
    STORE: {
      status: 'running',
      runningCount: 0,
      stopCount: 0,
      idleCount: 0,
      lotoCount: 0,
      hcActual: 10,
      hcTarget: 10,
      forklifts: mockForklifts,
      machines: [],
      workOrders: [],
    },
  };

  return {
    zones: B9_ZONES.map((z) => ({ ...buildEmptyZoneState(z), ...(zoneOverrides[z.id] || {}) })),
    forklifts: mockForklifts,
    plantSummary: {
      oee: 86.4,
      availability: 92.1,
      performance: 94.8,
      quality: 98.9,
      totalMachines: 38,
      runningMachines: 36,
      stopMachines: 0,
      lotoMachines: 0,
      openWos: 2,
      activeForklifts: 2,
      totalForklifts: 3,
      alarmZones: 1,
      warningZones: 1,
      chemOorCount: 1,
    },
    sourcesConnected: {
      peIiot: true,
      peWo: true,
      manpower: true,
      paintChem: true,
      forklift: true,
      oee: true,
    },
    context: ctx,
    lastUpdated: new Date(),
    loading: false,
    refreshing: false,
  };
}

/**
 * Fetches live telemetry across existing Toolbox MES APIs in parallel with
 * graceful degradation (allSettled + notifyError: false) so role limits or
 * empty shifts never break the 3D scene.
 */
export function useDigitalTwinData({ autoRefresh = true, demoMode = false } = {}) {
  const [state, setState] = useState(() => {
    const ctx = getFactoryWorkdayContext();
    if (demoMode) return buildMockSnapshot(ctx);
    return {
      zones: B9_ZONES.map(buildEmptyZoneState),
      forklifts: [],
      plantSummary: {
        oee: null,
        availability: null,
        performance: null,
        quality: null,
        totalMachines: 0,
        runningMachines: 0,
        stopMachines: 0,
        lotoMachines: 0,
        openWos: 0,
        activeForklifts: 0,
        totalForklifts: 0,
        alarmZones: 0,
        warningZones: 0,
        chemOorCount: 0,
      },
      sourcesConnected: {
        peIiot: false,
        peWo: false,
        manpower: false,
        paintChem: false,
        forklift: false,
        oee: false,
      },
      context: ctx,
      lastUpdated: null,
      loading: true,
      refreshing: false,
    };
  });

  const isFetchingRef = useRef(false);

  const fetchAll = useCallback(async ({ silent = false } = {}) => {
    if (demoMode) {
      setState(buildMockSnapshot(getFactoryWorkdayContext()));
      return;
    }
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    const ctx = getFactoryWorkdayContext();

    setState((prev) => ({
      ...prev,
      loading: !silent && !prev.lastUpdated,
      refreshing: silent || Boolean(prev.lastUpdated),
    }));

    const [
      iiotRes,
      woRes,
      mpRes,
      paintRes,
      flDashRes,
      flRealRes,
      oeeRes,
    ] = await Promise.allSettled([
      apiGet(`${BASE}api/pe/iiotApi.php`, { action: 'get_live_dashboard' }, { notifyError: false }),
      apiGet(`${BASE}api/pe/workOrderApi.php`, { action: 'get_work_orders', status: 'OPEN', limit: 60 }, { notifyError: false }),
      apiGet(`${BASE}api/manpower/dailyOperationsApi.php`, { action: 'read_summary', date: ctx.date }, { notifyError: false }),
      apiGet(`${BASE}api/paintChem/get_sheet.php`, { date: ctx.date, shift: ctx.shift }, { notifyError: false }),
      apiGet(`${BASE}api/forklift/forkliftApi.php`, { action: 'get_dashboard' }, { notifyError: false }),
      apiGet(`${BASE}api/forklift/forkliftApi.php`, { action: 'get_realtime' }, { notifyError: false }),
      apiGet(`${BASE}api/oee/oeeApi.php`, { action: 'getPieChart', startDate: ctx.date, endDate: ctx.date, mode: 'shopfloor' }, { notifyError: false }),
    ]);

    const zoneMap = {};
    B9_ZONES.forEach((z) => {
      zoneMap[z.id] = buildEmptyZoneState(z);
    });

    const sources = {
      peIiot: iiotRes.status === 'fulfilled' && iiotRes.value?.success === true,
      peWo: woRes.status === 'fulfilled' && woRes.value?.success === true,
      manpower: mpRes.status === 'fulfilled' && mpRes.value?.success === true,
      paintChem: paintRes.status === 'fulfilled' && paintRes.value?.success === true,
      forklift: (flDashRes.status === 'fulfilled' && flDashRes.value?.success === true) ||
                (flRealRes.status === 'fulfilled' && flRealRes.value?.success === true),
      oee: oeeRes.status === 'fulfilled' && oeeRes.value?.success === true,
    };

    let totalMachines = 0;
    let runningMachines = 0;
    let stopMachines = 0;
    let lotoMachines = 0;

    // 1. PE IIoT Live Machines & Telemetry
    if (sources.peIiot) {
      const payload = iiotRes.value.data || {};
      const machines = Array.isArray(payload.machines) ? payload.machines : [];
      const telemetry = payload.telemetry || {};

      machines.forEach((m) => {
        const tele = telemetry[m.machine_code] || null;
        const liveState = classifyMachineStatus(m, tele);
        const zoneId =
          resolveZoneForLine(m.line) ||
          resolveZoneForLine(m.area) ||
          resolveZoneForLine(m.machine_code) ||
          'PRESS';

        const z = zoneMap[zoneId];
        if (!z) return;

        totalMachines += 1;
        if (liveState === 'RUNNING' || liveState === 'ACTIVE') runningMachines += 1;
        if (liveState === 'STOP') stopMachines += 1;
        if (liveState === 'LOTO') lotoMachines += 1;

        if (liveState === 'RUNNING') z.runningCount += 1;
        else if (liveState === 'STOP') z.stopCount += 1;
        else if (liveState === 'IDLE') z.idleCount += 1;
        else if (liveState === 'LOTO') z.lotoCount += 1;

        z.machines.push({
          id: m.machine_id,
          code: m.machine_code,
          name: m.machine_name,
          line: m.line || m.area || '',
          state: liveState,
          isLoto: Number(m.is_loto || 0) === 1,
          lotoReason: m.loto_reason || '',
          powerKw: tele?.power_kw ?? null,
          counter: tele?.net_counter ?? null,
        });
      });
    }

    // 2. Open PE Work Orders
    let openWos = 0;
    if (sources.peWo) {
      const rows = extractRows(woRes.value);
      rows.forEach((wo) => {
        const st = String(wo.status || '').toUpperCase();
        if (st === 'CLOSED' || st === 'COMPLETED' || st === 'CANCELLED' || st === 'DELETED') return;
        openWos += 1;
        const zoneId =
          resolveZoneForLine(wo.line) ||
          resolveZoneForLine(wo.machine_line) ||
          resolveZoneForLine(wo.machine_code) ||
          resolveZoneForLine(wo.location) ||
          'PRESS';
        if (zoneMap[zoneId]) {
          zoneMap[zoneId].workOrders.push({
            id: wo.wo_number || wo.wo_code || `WO-${wo.wo_id || wo.id}`,
            title: wo.issue_description || wo.title || wo.problem_detail || '-',
            priority: String(wo.priority || 'NORMAL').toUpperCase(),
            status: st || 'OPEN',
            machineCode: wo.machine_code || '',
          });
        }
      });
    }

    // 3. Manpower Daily Summary
    if (sources.manpower) {
      const rows = extractRows(mpRes.value);
      rows.forEach((row) => {
        const zoneId = resolveZoneForLine(row.display_section) || resolveZoneForLine(row.team_group);
        if (!zoneId || !zoneMap[zoneId]) return;
        const z = zoneMap[zoneId];
        const actual = Number(row.Count_Actual ?? ((Number(row.Count_Present) || 0) + (Number(row.Count_Late) || 0)));
        const target = Number(row.Total_Registered ?? 0);
        z.hcActual = (z.hcActual ?? 0) + (Number.isFinite(actual) ? actual : 0);
        z.hcTarget = (z.hcTarget ?? 0) + (Number.isFinite(target) ? target : 0);
      });
    }

    // 4. PaintChem Latest Readings (current workday & shift)
    let chemOorCount = 0;
    if (sources.paintChem) {
      const payload = paintRes.value.data || {};
      const header = payload.header || null;
      const logs = Array.isArray(payload.logs) ? payload.logs : [];
      if (header) {
        zoneMap.PAINT.ovenTemps = {
          bake: header.bake_oven_temp ?? null,
          dry: header.dry_oven_temp ?? null,
          conveyorSpeed: header.conveyor_speed ?? null,
          shift: header.shift || ctx.shift,
        };
      }
      // Keep latest reading per station_no + parameter_key
      const latestMap = new Map();
      logs.forEach((log) => {
        const key = `${log.station_no}|${log.parameter_key}`;
        const prev = latestMap.get(key);
        if (!prev || String(log.recorded_at || '') >= String(prev.recorded_at || '')) {
          latestMap.set(key, log);
        }
      });
      const readings = Array.from(latestMap.values())
        .sort((a, b) => Number(a.station_no || 0) - Number(b.station_no || 0))
        .map((l) => {
          const isOor = Number(l.is_out_of_range || 0) === 1;
          if (isOor) chemOorCount += 1;
          return {
            stationNo: Number(l.station_no || 0),
            paramKey: l.parameter_key,
            value: l.after_value ?? l.before_value ?? null,
            slot: l.time_slot || '',
            isOor,
            recordedBy: l.recorded_by_name || '',
          };
        });
      zoneMap.PAINT.chemReadings = readings;
      zoneMap.PAINT.chemOorCount = chemOorCount;
    }

    // 5. Forklift Fleet & Realtime Positions
    let forklifts = [];
    if (sources.forklift) {
      const dashPayload = flDashRes.status === 'fulfilled' && flDashRes.value?.success ? flDashRes.value.data : {};
      const realPayload = flRealRes.status === 'fulfilled' && flRealRes.value?.success ? flRealRes.value.data : {};
      const dashList = Array.isArray(dashPayload?.forklifts) ? dashPayload.forklifts : extractRows(dashPayload);
      const realList = Array.isArray(realPayload?.forklifts) ? realPayload.forklifts : extractRows(realPayload);

      const realById = new Map();
      realList.forEach((r) => realById.set(Number(r.id || r.forklift_id), r));

      forklifts = (dashList.length ? dashList : realList).map((f) => {
        const fid = Number(f.id || f.forklift_id);
        const rt = realById.get(fid) || {};
        return {
          id: fid,
          code: String(f.code || rt.code || `FL-${fid}`).trim(),
          name: String(f.name || rt.name || '').trim(),
          status: String(rt.status || f.status || 'AVAILABLE').toUpperCase(),
          battery: rt.battery_level ?? f.battery_level ?? null,
          driver: rt.current_driver || f.current_driver || '-',
          location: rt.last_location || f.last_location || '-',
          gridX: rt.grid_x ?? f.grid_x ?? null,
          gridY: rt.grid_y ?? f.grid_y ?? null,
        };
      });
      zoneMap.STORE.forklifts = forklifts;
    }

    // 6. Plant OEE Summary (Today)
    let plantOee = null;
    let plantAvail = null;
    let plantPerf = null;
    let plantQual = null;
    if (sources.oee) {
      const d = oeeRes.value.data || {};
      const numOrNull = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
      plantOee = numOrNull(d.oee ?? d.OEE ?? d.overall_oee);
      plantAvail = numOrNull(d.availability ?? d.Availability);
      plantPerf = numOrNull(d.performance ?? d.Performance);
      plantQual = numOrNull(d.quality ?? d.Quality);
    }

    // Determine canonical health status per zone
    let alarmZones = 0;
    let warningZones = 0;
    const zones = B9_ZONES.map((base) => {
      const z = zoneMap[base.id];
      const hasCriticalWo = z.workOrders.some((w) => w.priority === 'CRITICAL' || w.priority === 'HIGH');
      const hcShort = z.hcTarget !== null && z.hcActual !== null ? z.hcActual - z.hcTarget : 0;

      if (z.stopCount > 0 || z.lotoCount > 0 || z.chemOorCount > 0 || hasCriticalWo) {
        z.status = 'alarm';
        alarmZones += 1;
      } else if (z.workOrders.length > 0 || hcShort < 0 || z.idleCount > 0) {
        z.status = 'warning';
        warningZones += 1;
      } else {
        z.status = 'running';
      }
      return z;
    });

    const activeForklifts = forklifts.filter((f) => f.status === 'IN_USE').length;

    setState({
      zones,
      forklifts,
      plantSummary: {
        oee: plantOee,
        availability: plantAvail,
        performance: plantPerf,
        quality: plantQual,
        totalMachines,
        runningMachines,
        stopMachines,
        lotoMachines,
        openWos,
        activeForklifts,
        totalForklifts: forklifts.length,
        alarmZones,
        warningZones,
        chemOorCount,
      },
      sourcesConnected: sources,
      context: ctx,
      lastUpdated: new Date(),
      loading: false,
      refreshing: false,
    });
    isFetchingRef.current = false;
  }, [demoMode]);

  useEffect(() => {
    if (demoMode) {
      setState(buildMockSnapshot(getFactoryWorkdayContext()));
      return;
    }
    fetchAll({ silent: false });
  }, [demoMode, fetchAll]);

  useEffect(() => {
    if (!autoRefresh || demoMode) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchAll({ silent: true });
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [autoRefresh, fetchAll]);

  return {
    ...state,
    refresh: () => fetchAll({ silent: true }),
  };
}

// Keep unused reference guard clean for future modules
export { peApi, forkliftApi, oeeApi };
