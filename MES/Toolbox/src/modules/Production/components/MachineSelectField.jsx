import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Cpu } from 'lucide-react';
import { productionApi } from '../../../shared/services/productionApi';

/**
 * Phase 1 Soft-Required Machine Selection Field.
 * Filters eligible machines by Item Routing -> SAP Work Center -> Line fallback,
 * blocks LOTO / BREAKDOWN machines on UI, and displays a Soft-Required amber prompt
 * when no machine is selected yet.
 */
export default function MachineSelectField({
  itemId = '',
  locationId = '',
  locations = [],
  allMachines = [],
  value = '',
  onChange,
  disabled = false,
  label = 'เครื่องจักร (Machine / Work Center)',
  compact = false,
}) {
  const [routingMachines, setRoutingMachines] = useState([]);
  const [hasRouting, setHasRouting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [skillWarnings, setSkillWarnings] = useState([]);

  // Phase 2 (P2-05): Check Operator Skill Matrix (WARN mode) whenever machine changes
  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setSkillWarnings([]);
      return undefined;
    }
    productionApi
      .checkOperatorSkill(value)
      .then((res) => {
        if (cancelled) return;
        const warns = res?.data?.warnings || [];
        setSkillWarnings(Array.isArray(warns) ? warns : []);
      })
      .catch(() => {
        if (!cancelled) setSkillWarnings([]);
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  const selectedLine = useMemo(() => {
    if (!locationId) return '';
    const loc = locations.find((l) => String(l.location_id) === String(locationId));
    return String(loc?.production_line || '').trim().toUpperCase();
  }, [locationId, locations]);

  useEffect(() => {
    let cancelled = false;
    if (!itemId && !locationId) {
      setRoutingMachines([]);
      setHasRouting(false);
      return undefined;
    }
    productionApi
      .getItemMachines(itemId || 0, locationId || 0)
      .then((res) => {
        if (cancelled) return;
        const d = res?.data || {};
        setRoutingMachines(d.routing_machines || []);
        setHasRouting(Boolean(d.has_routing_binding));
      })
      .catch(() => {
        if (!cancelled) {
          setRoutingMachines([]);
          setHasRouting(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [itemId, locationId]);

  const lineMachines = useMemo(() => {
    if (!selectedLine) return allMachines;
    const matched = allMachines.filter(
      (m) => String(m.line || '').trim().toUpperCase() === selectedLine,
    );
    return matched.length > 0 ? matched : allMachines;
  }, [allMachines, selectedLine]);

  const displayedMachines = useMemo(() => {
    if (showAll) return allMachines;
    if (hasRouting && routingMachines.length > 0) return routingMachines;
    return lineMachines;
  }, [showAll, hasRouting, routingMachines, lineMachines, allMachines]);

  const formatOptionLabel = (m) => {
    const isLoto = Number(m.is_loto) === 1;
    const isBd = String(m.status || '').toUpperCase() === 'BREAKDOWN';
    const prefix = isLoto ? '🔒 [LOTO] ' : isBd ? '🔧 [BREAKDOWN] ' : '';
    const wcTag = m.work_center_code ? ` • WC:${m.work_center_code}` : '';
    return `${prefix}${m.machine_code} — ${m.machine_name}${wcTag}${m.line ? ` (${m.line})` : ''}`;
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <Cpu className="h-3.5 w-3.5 text-blue-600" />
          <span>{label}</span>
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Soft-Required
          </span>
        </label>
        {allMachines.length > displayedMachines.length && (
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
          >
            {showAll ? 'กรองตาม Routing/ไลน์' : `แสดงทั้งหมด (${allMachines.length})`}
          </button>
        )}
      </div>

      <select
        disabled={disabled}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className={`${
          compact ? 'min-h-[40px] text-xs' : 'min-h-[44px] text-sm'
        } w-full rounded-xl border ${
          !value
            ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
        } px-3 dark:text-slate-100`}
      >
        <option value="">
          {hasRouting && !showAll
            ? `-- เลือกเครื่องจักรตาม Routing (${displayedMachines.length} เครื่อง) --`
            : `-- เลือกเครื่องจักร${selectedLine && !showAll ? `ในไลน์ ${selectedLine}` : ''} (${displayedMachines.length} เครื่อง) --`}
        </option>
        {displayedMachines.map((m) => {
          const isLocked = Number(m.is_loto) === 1 || String(m.status || '').toUpperCase() === 'BREAKDOWN';
          return (
            <option key={m.machine_id} value={m.machine_id} disabled={isLocked}>
              {formatOptionLabel(m)}
            </option>
          );
        })}
      </select>

      {!value && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            แนะนำให้เลือกเครื่องจักรเพื่อบันทึกต้นทุนรายเครื่อง/Cost Center (โหมด Soft-Required — หากยังไม่มีผูก Routing สามารถเลือกจากเครื่องในไลน์หรือบันทึกต่อได้)
          </span>
        </div>
      )}

      {value && skillWarnings.length > 0 && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <div>
            <span className="font-bold">แจ้งเตือน Skill Matrix (Warning Mode): </span>
            {skillWarnings.join(' · ')}
          </div>
        </div>
      )}
    </div>
  );
}
