import { CITY } from '@commit-city/shared';

/** The sea lies this way from the square, and this far either side of it. */
const SEA_ANGLE = -Math.PI / 2 - 0.12;
const SEA_HALF = 0.98;
export const SEA_LEVEL = -1.1;

/** 0 inland, 1 where the coast is open. */
export function seaward(x: number, z: number): number {
  const off = Math.abs(Math.atan2(Math.sin(Math.atan2(z, x) - SEA_ANGLE), Math.cos(Math.atan2(z, x) - SEA_ANGLE)));
  const t = Math.min(1, Math.max(0, (SEA_HALF - off) / 0.3));
  return t * t * (3 - 2 * t);
}

const ISLANDS = [
  { x: -120, z: -330, r: 46, h: 13 },
  { x: 24, z: -390, r: 60, h: 17 },
  { x: 128, z: -300, r: 34, h: 9 },
  { x: -34, z: -268, r: 20, h: 6 },
] as const;

/** Flat inside the city. Past the edge: hills on one side, a beach, the sea and some islands on the other. */
export function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const out = Math.max(0, r - CITY.edgeRadius - 2);
  if (out === 0) return 0;
  const a = Math.atan2(z, x);
  const roll = Math.sin(a * 5 + 1.3) * 0.5 + Math.sin(a * 11 + r * 0.03) * 0.3 + Math.sin(a * 3 - r * 0.02) * 0.4;
  const hills = Math.min(1, out / 90) * (out * 0.13 + roll * 7) + Math.min(out * 0.04, 1);
  const sea = seaward(x, z);
  if (sea === 0) return hills;
  let bed = -Math.min(7, Math.max(0, out - 5 - Math.sin(a * 23) * 2.5) * 0.11);
  for (const i of ISLANDS) {
    const d = Math.hypot(x - i.x, z - i.z) / (i.r * (1 + 0.16 * Math.sin(Math.atan2(z - i.z, x - i.x) * 3 + i.r)));
    if (d < 1.3) bed = Math.max(bed, i.h * (1 - d * d) - 1.6);
  }
  return hills * (1 - sea) + bed * sea;
}
