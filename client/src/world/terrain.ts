import { CITY } from '@commit-city/shared';

/** Flat inside the city, rolling hills past the edge. */
export function terrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const out = Math.max(0, r - CITY.edgeRadius - 2);
  if (out === 0) return 0;
  const a = Math.atan2(z, x);
  const roll = Math.sin(a * 5 + 1.3) * 0.5 + Math.sin(a * 11 + r * 0.03) * 0.3 + Math.sin(a * 3 - r * 0.02) * 0.4;
  return Math.min(1, out / 90) * (out * 0.13 + roll * 7) + Math.min(out * 0.04, 1);
}
