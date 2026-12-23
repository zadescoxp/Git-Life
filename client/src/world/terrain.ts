import { PLACE } from '@commit-city/shared';

/** The sea is due north, and this far either side of it. */
const SEA_ANGLE = -Math.PI / 2;
const SEA_HALF = 0.98;
export const SEA_LEVEL = -1.6;
/** The end of the Sea Terrace. Past it there is only water. */
export const QUAY = -67;
const FLAT = PLACE.edge + 2;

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

/** Flat where people walk. Past that the hills climb steeply on three sides, and the sea is on the fourth. */
export function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const out = Math.max(0, r - FLAT);
  let bed = -Math.min(7, Math.max(0, QUAY - z) * 1.6);
  if (out === 0) return bed;
  const a = Math.atan2(z, x);
  const roll = Math.sin(a * 5 + 1.3) * 0.5 + Math.sin(a * 11 + r * 0.03) * 0.3 + Math.sin(a * 3 - r * 0.02) * 0.4;
  const hills = Math.min(1, out / 70) * (out * 0.3 + roll * 8) * (1 / (1 + out / 260)) + Math.min(out * 0.05, 1);
  const sea = seaward(x, z);
  if (sea === 0) return hills;
  for (const i of ISLANDS) {
    const d = Math.hypot(x - i.x, z - i.z) / (i.r * (1 + 0.16 * Math.sin(Math.atan2(z - i.z, x - i.x) * 3 + i.r)));
    if (d < 1.3) bed = Math.max(bed, i.h * (1 - d * d) - 2);
  }
  return hills * (1 - sea) + bed * sea;
}
