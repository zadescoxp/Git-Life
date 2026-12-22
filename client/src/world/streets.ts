import { avenueAngle, CITY, RING_ROADS } from '@commit-city/shared';

export type LampSpot = { x: number; z: number; yaw: number };
export type StreetPlan = {
  lamps: LampSpot[];
  /** Lamps facing each other across an avenue, so something can be strung between them. */
  lampPairs: [LampSpot, LampSpot][];
  squareLamps: LampSpot[];
  benches: LampSpot[];
};

const polar = (angle: number, radius: number): LampSpot => ({
  x: Math.cos(angle) * radius,
  z: Math.sin(angle) * radius,
  yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
});

export const SQUARE_LAMP_RADIUS = 24.2;

export function planStreets(): StreetPlan {
  const lamps: LampSpot[] = [];
  const lampPairs: [LampSpot, LampSpot][] = [];
  const squareLamps: LampSpot[] = [];
  const benches: LampSpot[] = [];
  const step = (Math.PI * 2) / CITY.avenueCount;

  for (let k = 0; k < CITY.avenueCount; k++) {
    const a = avenueAngle(k);
    for (const offset of [step * 0.33, step * 0.5, step * 0.67]) {
      const lamp = polar(a + offset, SQUARE_LAMP_RADIUS);
      squareLamps.push(lamp);
      lamps.push(lamp);
    }
    for (const offset of [step * 0.415, step * 0.585]) benches.push(polar(a + offset, 23.4));

    for (const along of [40, 55, 70, 92, 106, 120, 143]) {
      const pair = [-1, 1].map((side) => {
        const x = Math.cos(a) * along - Math.sin(a) * side * 5.1;
        const z = Math.sin(a) * along + Math.cos(a) * side * 5.1;
        return { x, z, yaw: Math.atan2(Math.sin(a) * side, -Math.cos(a) * side) };
      }) as [LampSpot, LampSpot];
      lampPairs.push(pair);
      lamps.push(...pair);
    }

    // Ring roads: alternate sides, keeping clear of the junctions.
    RING_ROADS.forEach((ring) => {
      const clear = 9 / ring.radius;
      const span = step - clear * 2;
      const count = Math.max(1, Math.round((span * ring.radius) / 15));
      for (let i = 0; i < count; i++) {
        const angle = a + clear + ((i + 0.5) / count) * span;
        const side = i % 2 === 0 ? 1 : -1;
        if (ring.radius < 40 && side < 0) continue;
        lamps.push(polar(angle, ring.radius + side * 5.1));
      }
    });
  }
  return { lamps, lampPairs, squareLamps, benches };
}
