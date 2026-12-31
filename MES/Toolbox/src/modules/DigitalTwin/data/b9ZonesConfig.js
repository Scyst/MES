/**
 * Canonical 8-zone layout & line-matching metadata for Building B9 Digital Twin 3D.
 * Aligned directly to the 1920x660 PE 2D CAD blueprint (`peDashboard.php` / `iiot-map-bg.png`):
 * - Central Vertical Main Road: x = +7.4 .. +11.4 (100% open north-to-south)
 * - Left Wing (x <= +7.0): PAINT (top), STORE/WIP (far bottom-left), ASSEMBLY + FG Drop (mid), LASER (bottom)
 *   with NO forklift road between ASSEMBLY and LASER (separated by structural truss/pillars)
 * - Right Wing (x >= +11.6): Spot Auto (upper-mid-right), PRESS (top-right corner),
 *   SPOT (mid-right below Spot Auto & Press), BEND (below Spot), PUNCH (bottom-right)
 * - Horizontal Forklift Roads:
 *   1. Paint <-> Assembly: z = +1.2 .. +3.4
 *   2. Press/Spot Auto <-> Spot: z = -11.0 .. -7.4
 *   3. Bend <-> Punching: z = +5.6 .. +11.2
 */

export const B9_HALL = {
  width: 120,
  depth: 40,
  slabWidth: 124,
  slabDepth: 44,
};

export const B9_ZONES = [
  {
    id: 'PAINT',
    name: 'Paint & Chemical',
    nameTh: 'ไลน์พ่นสี & รางแขวน (Paint Line + ถังเคมี)',
    route: '/paint-chem',
    routeLabel: 'เปิด PaintChem',
    secondaryRoute: '/pe',
    secondaryLabel: 'ดู PE / IIoT',
    worldPos: { x: -25.4, z: -8.7 },
    labelPos: { x: -25.4, z: -8.7 },
    pad: { w: 64.8, d: 19.6 },
    labelHeight: 9.2,
    flyZoom: 1.75,
    lineAliases: ['PAINT', 'COAT', 'POWDER', 'CHEM', 'OVEN', 'E-COAT', 'EDP', 'PNT'],
  },
  {
    id: 'STORE',
    displayLabel: 'WIP',
    name: 'WIP Staging',
    nameTh: 'พื้นที่พักงาน WIP เตรียมขึ้นประกอบ & Mold Area',
    route: '/production',
    routeLabel: 'เปิด Production',
    secondaryRoute: '/forklift',
    secondaryLabel: 'ดูโฟล์คลิฟท์',
    worldPos: { x: -53.8, z: 11.1 },
    labelPos: { x: -53.8, z: 11.1 },
    pad: { w: 8.0, d: 15.0 },
    labelHeight: 8.6,
    flyZoom: 2.35,
    lineAliases: ['STORE', 'ST/WH', 'WH', 'WAREHOUSE', 'RM', 'FG', 'FORKLIFT', 'LOGISTIC', 'MOLD', 'WIP'],
  },
  {
    id: 'ASSEMBLY',
    name: 'Final Assembly',
    nameTh: 'ไลน์ประกอบ, หุ่นยนต์ ROB-ASY & FG Drop Zone (100 sq.m)',
    route: '/production',
    routeLabel: 'เปิด Production',
    secondaryRoute: '/manpower',
    secondaryLabel: 'ดูกำลังคน',
    worldPos: { x: -21.1, z: 7.4 },
    labelPos: { x: -21.1, z: 7.4 },
    pad: { w: 56.2, d: 7.6 },
    labelHeight: 7.8,
    flyZoom: 1.9,
    lineAliases: ['ASSEMBLY', 'ASSY', 'ASY', 'LINE A', 'LINE B', 'FINAL', 'PACK'],
  },
  {
    id: 'LASER',
    name: 'Laser Cutting',
    nameTh: 'ไลน์ตัดเลเซอร์ 7 เครื่องใหญ่ (Laser Cutting)',
    route: '/pe',
    routeLabel: 'เปิด PE / IIoT',
    secondaryRoute: '/oee',
    secondaryLabel: 'ดู OEE',
    worldPos: { x: -21.1, z: 14.3 },
    labelPos: { x: -21.1, z: 14.3 },
    pad: { w: 56.2, d: 5.0 },
    labelHeight: 8.2,
    flyZoom: 1.9,
    lineAliases: ['LASER', 'LSR', 'CUTTING'],
  },
  {
    id: 'PRESS',
    name: 'Press Line',
    nameTh: 'ไลน์ปั๊ม Press 11 เครื่อง (7+4 มุมบนขวา)',
    route: '/pe',
    routeLabel: 'เปิด PE / IIoT',
    secondaryRoute: '/oee',
    secondaryLabel: 'ดู OEE',
    worldPos: { x: 48.4, z: -15.45 },
    labelPos: { x: 48.4, z: -15.45 },
    pad: { w: 19.2, d: 6.1 },
    labelHeight: 8.2,
    flyZoom: 2.35,
    lineAliases: ['PRESS', 'PRS', 'STAMP', 'STAMPING', 'LINE PRESS', 'PR-'],
  },
  {
    id: 'SPOT',
    name: 'Spot & Spot Auto',
    nameTh: 'ไลน์เชื่อม Spot Auto (3 ชุด) & โซน Spot (9+4 สถานี)',
    route: '/pe',
    routeLabel: 'เปิด PE / IIoT',
    secondaryRoute: '/iqs',
    secondaryLabel: 'ดู IQS',
    worldPos: { x: 34.5, z: -3.8 },
    labelPos: { x: 34.5, z: -3.8 },
    pad: { w: 45.8, d: 6.8 },
    labelHeight: 8.4,
    flyZoom: 1.95,
    lineAliases: ['SPOT', 'WELD', 'WELDING'],
  },
  {
    id: 'BEND',
    name: 'Bending Line',
    nameTh: 'ไลน์พับ CNC Bending 12 ช่อง (BEND-001..012)',
    route: '/pe',
    routeLabel: 'เปิด PE / IIoT',
    secondaryRoute: '/iqs',
    secondaryLabel: 'ดู IQS',
    worldPos: { x: 34.2, z: 2.8 },
    labelPos: { x: 34.2, z: 2.8 },
    pad: { w: 45.2, d: 5.2 },
    labelHeight: 8.0,
    flyZoom: 2.0,
    lineAliases: ['BEND', 'BENDING', 'BEN', 'CNC', 'BRAKE'],
  },
  {
    id: 'PUNCH',
    name: 'Punching Line',
    nameTh: 'ไลน์เจาะ Turret Punch ขนาดใหญ่ 3 เครื่อง + เซลล์ออโต้ 1 ชุด',
    route: '/pe',
    routeLabel: 'เปิด PE / IIoT',
    secondaryRoute: '/iqs',
    secondaryLabel: 'ดู IQS',
    worldPos: { x: 34.5, z: 14.3 },
    labelPos: { x: 34.5, z: 14.3 },
    pad: { w: 45.8, d: 5.0 },
    labelHeight: 8.4,
    flyZoom: 1.95,
    lineAliases: ['PUNCH', 'PUNCHING', 'TURRET', 'ACIES'],
  },
];

/**
 * Matches free-form MES line / area / machine strings to one of the 8 B9 zones.
 */
export function resolveZoneForLine(rawText = '') {
  const upper = String(rawText || '').toUpperCase().trim();
  if (!upper) return null;

  for (const zone of B9_ZONES) {
    if (upper === zone.id) return zone.id;
    for (const alias of zone.lineAliases) {
      if (upper.includes(alias)) return zone.id;
    }
  }
  return null;
}

/**
 * Factory workday rule (08:00–07:59 next day, local browser clock).
 */
export function getFactoryWorkdayContext(now = new Date()) {
  const shifted = new Date(now.getTime() - 8 * 60 * 60 * 1000);
  const date = shifted.toLocaleDateString('en-CA');
  const hour = now.getHours();
  const shift = hour >= 8 && hour < 20 ? 'DAY' : 'NIGHT';
  return { date, shift };
}
