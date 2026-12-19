// world.js — the Glass Dunes: sorties, survey-ring courses, terrain height,
// the salt-flat runway, mesas, oasis pools and ruins. Pure data + maths,
// no rendering and no game state, so flight.js and render.js share one truth.

export const RUNWAY = { x: 0, z0: -260, z1: 460, halfWidth: 17, heading: 0 };

// Three sorties, rising difficulty: calm dawn, crosswind canyon, dusk gusts.
export const SORTIES = [
  {
    id: 1, name: "Sortie I — First Light", short: "FIRST LIGHT",
    brief: "Calm dawn, wide rings over open dunes, home to the salt flat.",
    timeLimit: 250, ringRadius: 58, wind: { x: 1.2, z: 0.4 }, gust: 0.6,
    palette: "dawn",
    rings: [
      [0, 1050, 135], [780, 1820, 195], [1560, 1240, 245],
      [1500, 240, 215], [820, -680, 165], [0, -1420, 100],
    ],
  },
  {
    id: 2, name: "Sortie II — Canyon Ledger", short: "CANYON LEDGER",
    brief: "West crosswind in the mesa canyon. Tighter gates, correct the drift.",
    timeLimit: 285, ringRadius: 44, wind: { x: 6.5, z: -1.5 }, gust: 2.2,
    palette: "golden",
    rings: [
      [0, 980, 115], [-820, 1680, 175], [-1560, 920, 235], [-1400, -120, 195],
      [-680, -980, 155], [380, -1520, 175], [1020, -720, 145], [0, -1460, 95],
    ],
  },
  {
    id: 3, name: "Sortie III — Dusk Meridian", short: "DUSK MERIDIAN",
    brief: "Dusk survey by ring-light and runway lamps. Small rings, hard gusts.",
    timeLimit: 320, ringRadius: 35, wind: { x: -5.0, z: 3.0 }, gust: 4.2,
    palette: "dusk",
    rings: [
      [0, 950, 110], [720, 1720, 180], [1520, 1560, 250], [1880, 620, 300],
      [1420, -320, 240], [560, -1080, 185], [-520, -1420, 165], [-1280, -760, 205],
      [-1150, 260, 175], [0, -1480, 92],
    ],
  },
];

// Flat-topped mesas [x, z, radius, height]; kept clear of ring centres.
export const MESAS = [
  [-2100, 1500, 620, 150], [2350, 1750, 700, 175], [2600, -300, 640, 140],
  [-2450, -650, 680, 160], [900, 2750, 760, 190], [-1100, 2900, 700, 165],
  [300, -2700, 820, 150], [-2050, 350, 430, 105], [2050, 1050, 460, 115],
  [-980, 1250, 330, 92], [1120, -1250, 360, 88], [-1750, -1750, 520, 125],
];

// Oasis pools [x, z, radius] — turquoise discs among the dunes.
export const POOLS = [
  [620, 760, 95], [-760, 420, 80], [1180, -420, 105], [-520, -1180, 88],
  [1760, 820, 120], [-1680, 1680, 110], [240, 1980, 78], [-1420, -420, 92],
];

// Ruined survey pylons [x, z, height] standing near the courses.
export const RUINS = [
  [430, 1420, 46], [-430, 1420, 38], [1180, 560, 52], [-1180, 560, 44],
  [640, -860, 40], [-900, -1560, 48], [1650, -980, 42], [-1650, 1180, 50],
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export { clamp };
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Deterministic cell hash for dune sparkle and cloud placement.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

// Distance from a point to the runway centreline segment.
export function runwayDistance(x, z) {
  const cz = clamp(z, RUNWAY.z0, RUNWAY.z1);
  return Math.hypot(x - RUNWAY.x, z - cz);
}
export function onRunway(x, z, margin = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth + margin &&
    z >= RUNWAY.z0 - margin && z <= RUNWAY.z1 + margin;
}

// Analytic desert: rolling glass dunes + mesa plateaus, ironed flat at the strip.
export function terrainHeight(x, z) {
  let h = 14
    + 17 * Math.sin(x * 0.0038 + 1.7) * Math.cos(z * 0.0031 - 0.6)
    + 11 * Math.sin((x + z) * 0.0062)
    + 7 * Math.abs(Math.sin(x * 0.009 - z * 0.004))
    + 4 * Math.sin(x * 0.021) * Math.sin(z * 0.017);
  for (const [mx, mz, r, mh] of MESAS) {
    const d = Math.hypot(x - mx, z - mz);
    if (d < r) h += mh * smoothstep(r, r * 0.52, d);
  }
  // Salt flat around the runway: blend everything down to zero.
  const flat = smoothstep(90, 520, runwayDistance(x, z));
  return h * flat;
}

// Build the ring objects for a sortie, each facing the previous point so the
// hoop reads face-on as you approach it along the course.
export function buildCourse(sortie) {
  let px = RUNWAY.x, pz = -140;
  return sortie.rings.map(([x, z, alt], i) => {
    const dx = x - px, dz = z - pz;
    const len = Math.hypot(dx, dz) || 1;
    const ring = {
      index: i, x, z, alt, radius: sortie.ringRadius,
      nx: dx / len, nz: dz / len, passed: false,
    };
    px = x; pz = z;
    return ring;
  });
}

// Bearing in degrees (0 = north = +z here, clockwise) from A to B.
export function bearingTo(ax, az, bx, bz) {
  const deg = Math.atan2(bx - ax, bz - az) * 180 / Math.PI;
  return ((deg % 360) + 360) % 360;
}
export function headingVector(headingRad) {
  return { x: Math.sin(headingRad), z: Math.cos(headingRad) };
}
