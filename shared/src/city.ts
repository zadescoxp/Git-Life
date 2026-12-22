import { createRng } from './rng';

/**
 * City plan: a round square in the middle, ring roads around it, and six avenues running out.
 * Everything is in metres and polar about the origin. The server will use the same plan to
 * validate plots, so there is nothing about rendering in here.
 */
export const CITY = {
  seed: 20261225,
  squareRadius: 25,
  roadHalfWidth: 4,
  /** From the road's centre line to the back of the pavement. */
  streetHalfWidth: 6,
  avenueCount: 6,
  /** Avenues sit at PI/2 + k * 60 degrees, so one runs due south (+Z), where players arrive. */
  avenueOffset: Math.PI / 2,
  avenueStart: 27,
  avenueEnd: 156,
  /** Players can't walk past this. */
  edgeRadius: 162,
} as const;

export const RING_ROADS = [
  { radius: 31, name: 'Commit Circle' },
  { radius: 81, name: 'Branch Ring' },
  { radius: 131, name: 'Outer Loop' },
] as const;

export const AVENUE_NAMES = [
  'Mainline Avenue',
  'Rebase Row',
  'Fork Road',
  'Merge Street',
  'Stash Lane',
  'Cherry Pick Way',
] as const;

export type Row = {
  /** 0 is closest to the centre. */
  index: number;
  radius: number;
  perSector: number;
  width: number;
  facesIn: boolean;
  street: string;
};

/** Rows back onto each other, so every plot opens onto a ring road. */
export const ROWS: readonly Row[] = [
  { index: 0, radius: 46.5, perSector: 2, width: 13, facesIn: true, street: RING_ROADS[0].name },
  { index: 1, radius: 65.5, perSector: 3, width: 16, facesIn: false, street: RING_ROADS[1].name },
  { index: 2, radius: 96.5, perSector: 5, width: 16, facesIn: true, street: RING_ROADS[1].name },
  { index: 3, radius: 115.5, perSector: 6, width: 16, facesIn: false, street: RING_ROADS[2].name },
  { index: 4, radius: 146.5, perSector: 8, width: 16, facesIn: true, street: RING_ROADS[2].name },
];

export const PLOT_DEPTH = 17;

export type Plot = {
  id: number;
  /** House number and street, such as "14 Branch Ring". */
  address: string;
  row: number;
  sector: number;
  x: number;
  z: number;
  /** Turns the plot's local +Z towards its street. */
  yaw: number;
  width: number;
  depth: number;
  seed: number;
};

export function avenueAngle(index: number): number {
  return CITY.avenueOffset + (index * Math.PI * 2) / CITY.avenueCount;
}

export function generatePlots(seed: number = CITY.seed): Plot[] {
  const rng = createRng(seed);
  const plots: Plot[] = [];
  const sectorAngle = (Math.PI * 2) / CITY.avenueCount;
  const houseNumbers = new Map<string, number>();
  for (const row of ROWS) {
    const usable = sectorAngle - (2 * CITY.streetHalfWidth) / row.radius;
    for (let sector = 0; sector < CITY.avenueCount; sector++) {
      const start = avenueAngle(sector) + CITY.streetHalfWidth / row.radius;
      for (let i = 0; i < row.perSector; i++) {
        const angle = start + ((i + 0.5) / row.perSector) * usable;
        const x = Math.cos(angle) * row.radius;
        const z = Math.sin(angle) * row.radius;
        const side = row.facesIn ? -1 : 1;
        const number = (houseNumbers.get(row.street) ?? 0) + 1;
        houseNumbers.set(row.street, number);
        plots.push({
          id: plots.length,
          address: `${number} ${row.street}`,
          row: row.index,
          sector,
          x,
          z,
          yaw: Math.atan2(x * side, z * side),
          width: row.width,
          depth: PLOT_DEPTH,
          seed: rng.int(1, 1_000_000),
        });
      }
    }
  }
  return plots;
}

/** Signed distance in metres to the nearest road edge. Negative means on the road. */
export function distanceToRoad(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let d = Infinity;
  for (const ring of RING_ROADS) d = Math.min(d, Math.abs(r - ring.radius) - CITY.roadHalfWidth);
  if (r > CITY.avenueStart && r < CITY.avenueEnd) {
    d = Math.min(d, distanceToAvenue(x, z).distance - CITY.roadHalfWidth);
  }
  return d;
}

export function distanceToAvenue(x: number, z: number): { index: number; distance: number } {
  let index = 0;
  let distance = Infinity;
  for (let k = 0; k < CITY.avenueCount; k++) {
    const a = avenueAngle(k);
    if (x * Math.cos(a) + z * Math.sin(a) <= 0) continue;
    const d = Math.abs(x * Math.sin(a) - z * Math.cos(a));
    if (d < distance) {
      distance = d;
      index = k;
    }
  }
  return { index, distance };
}

/** The name on the street sign for a position. */
export function streetAt(x: number, z: number): string {
  const r = Math.hypot(x, z);
  if (r < CITY.squareRadius) return 'Trunk Square';
  const avenue = distanceToAvenue(x, z);
  const nearestRing = RING_ROADS.reduce((a, b) =>
    Math.abs(r - a.radius) <= Math.abs(r - b.radius) ? a : b,
  );
  const onRing = Math.abs(r - nearestRing.radius) < CITY.streetHalfWidth;
  if (avenue.distance < CITY.streetHalfWidth && !onRing) return AVENUE_NAMES[avenue.index]!;
  return nearestRing.name;
}

/** Converts a point in a plot's own space (+Z towards the street) to world space. */
export function plotToWorld(plot: Pick<Plot, 'x' | 'z' | 'yaw'>, lx: number, lz: number) {
  const c = Math.cos(plot.yaw);
  const s = Math.sin(plot.yaw);
  return { x: plot.x + lx * c + lz * s, z: plot.z - lx * s + lz * c };
}

export function worldToPlot(plot: Pick<Plot, 'x' | 'z' | 'yaw'>, x: number, z: number) {
  const c = Math.cos(plot.yaw);
  const s = Math.sin(plot.yaw);
  const dx = x - plot.x;
  const dz = z - plot.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
