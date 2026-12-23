import { beside, distanceToRoad, PLACE, type PlayerState, type Spot } from '@commit-city/shared';
import type { CarKind } from './cars';

const { round, loop } = PLACE;
/** A point on a circle round the drive. 0 is south, turning towards the hotel in the east. */
export const onRound = (angle: number, radius: number) => ({ x: round.x + Math.sin(angle) * radius, z: round.z + Math.cos(angle) * radius });

export const HOTEL_AT: Spot = { x: 53, z: 27, yaw: -Math.PI / 2 };
export const CAFE_AT: Spot = { x: -51, z: 27, yaw: Math.PI / 2 };
export type ParkedCar = Spot & { kind: CarKind; tint: string };

export type SquarePlan = {
  lamps: Spot[];
  /** The lamps round the drive, in order. */
  roundLamps: Spot[];
  palms: Spot[];
  benches: Spot[];
  cars: ParkedCar[];
};

const PAINT = {
  wedge: ['#ff3a2f', '#ffd21f', '#ffffff', '#ff7a1a', '#2f62ff'],
  roadster: ['#1f6b4a', '#f3e3c0', '#7fd6d0', '#c8102e'],
  tourer: ['#3a4a9a', '#a8b4c8', '#7a1236', '#1c1838', '#e8a03a'],
  limousine: ['#1c1838', '#f6efe0', '#3a1430'],
} as const satisfies Record<CarKind, readonly string[]>;

/** Where everything in the square goes. */
export function planSquare(): SquarePlan {
  const lamps: Spot[] = [];
  const roundLamps: Spot[] = [];
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    const p = onRound(a, round.radius + PLACE.roadHalf + 1.1);
    if (p.z < 7) continue;
    const lamp = { ...p, yaw: a };
    roundLamps.push(lamp);
    lamps.push(lamp);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) lamps.push({ x: s * (loop.hx + 4.9), z: -44 + i * 8.4, yaw: 0 });
    for (const x of [8, 18]) lamps.push({ x: s * x, z: -2.2, yaw: 0 });
    for (const x of [6, 17, 28, 40]) lamps.push({ x: s * x, z: -57.2, yaw: 0 });
    for (const z of [57, 68, 79]) lamps.push({ x: s * 5, z, yaw: 0 });
  }

  const palms: Spot[] = [];
  let turn = 0;
  const palmAt = (x: number, z: number) => palms.push({ x, z, yaw: (turn += 2.1) });
  // Ten a side, leading up to the casino from the drive.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const p = onRound(s * (0.62 + i * 0.36), round.radius + 6.9);
      palmAt(p.x, p.z);
    }
    for (let i = 0; i < 5; i++) palmAt(s * (loop.hx + 6.6), -40 + i * 8.4);
    // Nothing stands in front of the way aboard the ship.
    for (const x of s > 0 ? [11, 34, 45] : [11, 22.5, 34]) palmAt(s * x, -58.6);
    for (const i of [0.35, 1.1, 2.04, 2.79]) {
      const p = onRound(s * i, 14.9);
      palmAt(p.x, p.z);
    }
  }

  const benches: Spot[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    benches.push({ ...onRound(a + 0.17, 10.4), yaw: a + 0.17 + Math.PI }, { ...onRound(a - 0.17, 10.4), yaw: a - 0.17 + Math.PI });
  }
  for (const s of [-1, 1]) for (const x of [4, 14.5, 25.5]) benches.push({ x: s * x, z: -62.6, yaw: Math.PI });

  const cars: ParkedCar[] = [];
  const count: Record<CarKind, number> = { wedge: 0, roadster: 0, tourer: 0, limousine: 0 };
  const park = (kind: CarKind, at: Spot) => cars.push({ ...at, kind, tint: PAINT[kind][count[kind]++ % PAINT[kind].length]! });
  // The best ones go out front, noses to the crowd.
  const front: CarKind[] = ['wedge', 'tourer', 'roadster', 'wedge'];
  for (const s of [-1, 1]) front.forEach((_, i) => {
    const kind = front[(i + (s > 0 ? 2 : 0)) % 4]!;
    park(kind, { x: s * (14.7 + i * 3.5), z: -3.5, yaw: s * 0.32 });
  });
  park('limousine', { x: 10.4, z: 2.7, yaw: -Math.PI / 2 });
  park('limousine', { x: -10.4, z: 2.7, yaw: -Math.PI / 2 });
  // A slanted row down each side.
  (['roadster', 'wedge', 'tourer'] as const).forEach((kind, i) => park(kind, { x: 25.6, z: -17 - i * 6.4, yaw: Math.PI / 2 - 0.5 }));
  (['tourer', 'roadster', 'wedge'] as const).forEach((kind, i) => park(kind, { x: -25.6, z: -17 - i * 6.4, yaw: -Math.PI / 2 + 0.5 }));
  // And outside the hotel and the café.
  for (const s of [-1, 1]) (['wedge', 'tourer', 'roadster'] as const).forEach((kind, i) => {
    const a = s * (Math.PI / 2 + (i - 1) * 0.17);
    park(kind, { ...onRound(a, round.radius + 8.1), yaw: a + Math.PI - s * 0.35 });
  });
  return { lamps, roundLamps, palms, benches, cars };
}

/** Pavement tables in front of the café. */
export const cafeTables = (): Spot[] =>
  Array.from({ length: 10 }, (_, i) => ({ ...beside(CAFE_AT, -11.3 + (i % 5) * 5.6 + (i > 4 ? 1.6 : 0), 9 + Math.floor(i / 5) * 2.7), yaw: i * 0.7 }));

export const onRoad = (x: number, z: number, margin = 0) => distanceToRoad(x, z) < margin;

/** Between the fountain and the casino, facing the camera until you set off. */
export const SPAWN: PlayerState = { x: 0.6, y: 0, z: 12.6, yaw: 0.25, speed: 0, grounded: true };
