// chartTheme.js — Central Enterprise Chart & Telemetry Color Standard for MES Toolbox

export const MES_CHART_PALETTE = [
  '#2563eb', // Cobalt Blue
  '#0891b2', // Cyan Teal
  '#d97706', // Amber
  '#4f46e5', // Indigo
  '#059669', // Emerald
  '#475569', // Slate
];

export const MES_CHART_SEMANTIC = {
  specFill: '#10b981',
  specFillOpacity: 0.08,
  specStroke: '#10b981',
  limitStroke: '#64748b',
  alarmLimitStroke: '#e11d48',
  setpointStroke: '#64748b',
  gridStroke: '#94a3b8',
  gridOpacity: 0.22,
  axisTick: { fill: '#64748b', fontSize: 11 },
  axisTickSmall: { fill: '#64748b', fontSize: 10 },
};

export const MES_PROCESS_COLORS = {
  speed: '#2563eb',
  bakePv: '#ea580c',
  dryPv: '#0284c7',
  exchangerPv: '#b45309',
  exchangerSv: '#d97706',
  dryExchangerPv: '#4f46e5',
  dryExchangerSv: '#818cf8',
  setpoint: '#64748b',
  waterEc: '#0891b2',
  waterPh: '#2563eb',
  chemicalPrimary: '#2563eb',
  chemicalSecondary: '#0891b2',
};

export const MES_CHART_DEFAULTS = {
  gridProps: {
    strokeDasharray: '3 3',
    stroke: '#94a3b8',
    strokeOpacity: 0.22,
  },
  lineWidth: 2.2,
  secondaryLineWidth: 1.8,
  setpointWidth: 1.5,
  setpointDash: '5 4',
  limitDash: '3 3',
};

export function getSeriesColor(index = 0) {
  return MES_CHART_PALETTE[Math.abs(index) % MES_CHART_PALETTE.length];
}
