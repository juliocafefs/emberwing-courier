// The valley: deterministic terrain, river, runway, rings, trees and clouds.
// World axes are metres: x east, y up, z north. Heading 0 flies north.

import { RUNWAY, WORLD_RADIUS } from "./config.js";

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingDegrees = (h) => ((h * 180 / Math.PI) % 360 + 360) % 360;

// Small deterministic hash so scenery is identical on every load.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function riverX(z) {
  return 210 * Math.sin(z * 0.00145) + 90 * Math.sin(z * 0.00062 + 1.7);
}

function ridgeHeight(x, z) {
  const d = Math.abs(x - riverX(z));
  const wall = Math.max(0, d - 330);
  let h = 26 + Math.min(620, wall * 0.62 + wall * wall * 0.00016);
  h += 58 * Math.sin(x * 0.0038 + z * 0.0016) * Math.cos(z * 0.0031 - x * 0.0012);
  h += 26 * Math.sin(x * 0.011 + 2.1) * Math.sin(z * 0.009 - 0.7);
  h += 90 * Math.max(0, Math.sin(z * 0.0011 + x * 0.0007)) * clamp((d - 500) / 700, 0, 1);
  return Math.max(4, h);
}

// Flatten a meadow around the airfield so the runway sits in a believable bowl.
export function terrainHeight(x, z) {
  const h = ridgeHeight(x, z);
  const dx = Math.max(0, Math.abs(x - RUNWAY.x) - 190);
  const dz = Math.max(0, Math.abs(z - RUNWAY.z) - 720);
  const d = Math.hypot(dx, dz);
  const t = clamp(d / 520, 0, 1);
  const smooth = t * t * (3 - 2 * t);
  return lerp(0, h, smooth);
}

export function isOnRunway(x, z, margin = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + margin
    && Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + margin;
}

// Build the ring objects for a mission, each facing the previous point so the
// pilot always approaches a ring through its open face.
export function buildRings(mission) {
  let prev = mission.start;
  return mission.rings.map(([x, y, z, radius], i) => {
    const heading = Math.atan2(x - prev.x, z - prev.z);
    const ring = { x, y, z, radius, heading, index: i, passed: false, missed: false };
    prev = ring;
    return ring;
  });
}

// Fixed clouds and birds, wrapped around the aircraft at render time.
export const CLOUDS = Array.from({ length: 46 }, (_, i) => ({
  x: (hash2(i, 3) - 0.5) * 5200,
  y: 760 + hash2(i, 7) * 420,
  z: (hash2(i, 11) - 0.5) * 5200,
  scale: 130 + hash2(i, 13) * 230,
  shade: hash2(i, 17),
}));

export const VILLAGES = [
  { x: -560, z: -820, name: "Millbrook" },
  { x: 640, z: 520, name: "Ember Ford" },
  { x: -720, z: 1180, name: "Lantern Hollow" },
  { x: 520, z: -1420, name: "South Post" },
];

export function wrapNear(value, centre, span) {
  let v = value;
  while (v - centre > span / 2) v -= span;
  while (centre - v > span / 2) v += span;
  return v;
}

export function groundColour(x, z, h, slope) {
  const riverD = Math.abs(x - riverX(z));
  const n = hash2(Math.floor(x / 120), Math.floor(z / 120));
  let r, g, b;
  const nearField = Math.abs(x) < 240 && Math.abs(z) < 820;
  if (riverD < 44 && h < 90 && !nearField) { r = 46; g = 138; b = 168; } // river
  else if (h < 14) { r = 116; g = 168; b = 92; }                        // meadow
  else if (h < 120) { r = 92 + n * 26; g = 150 + n * 22; b = 78; }      // fields
  else if (h < 300) { r = 66; g = 122 + n * 24; b = 72; }               // pine slopes
  else if (h < 500) { r = 104; g = 104; b = 96; }                       // rock
  else { r = 232; g = 238; b = 240; }                                   // snow caps
  const shade = clamp(1.06 - slope * 0.55 + (n - 0.5) * 0.12, 0.55, 1.15);
  return [r * shade, g * shade, b * shade];
}

export function distanceToRunwayThreshold(plane) {
  // Threshold of runway 36 is its south end; landing traffic flies north.
  return Math.hypot(plane.x - RUNWAY.x, plane.z - (RUNWAY.z - RUNWAY.length / 2));
}

export function insideWorld(plane) {
  return Math.hypot(plane.x, plane.z) < WORLD_RADIUS;
}
