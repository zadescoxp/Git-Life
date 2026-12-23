/** Where everything stands. Metres, with the sea to the north (-Z). The server and the client both use it. */
export type Spot = { x: number; z: number; yaw: number };

export const PLACE = {
  /** The world ends here. */
  edge: 84,
  /** Inside the casino, wall to wall. */
  room: { x: 0, z: -23, hx: 20, hz: 15, height: 7.6 },
  wall: 1.2,
  /** Half the width of the way in, which is in the middle of the front wall. */
  doorHalf: 1.9,
  /** The road round the casino, by its middle line. */
  loop: { x: 0, z: -23, hx: 33, hz: 28, corner: 11 },
  /** The round drive in front of it, and the island in the middle of that. */
  round: { x: 0, z: 27, radius: 21 },
  roadHalf: 3.8,
  pavement: 2.6,
} as const;

export const doorZ = PLACE.room.z + PLACE.room.hz;

export function insideCasino(x: number, z: number): boolean {
  const { room } = PLACE;
  return Math.abs(x - room.x) < room.hx && Math.abs(z - room.z) < room.hz;
}

/** Distance to the edge of the nearest road. Negative on it. The ground shader does the same sum. */
export function distanceToRoad(x: number, z: number): number {
  const { loop, round, roadHalf } = PLACE;
  const qx = Math.abs(x - loop.x) - loop.hx + loop.corner;
  const qz = Math.abs(z - loop.z) - loop.hz + loop.corner;
  const box = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - loop.corner;
  const ring = Math.abs(Math.hypot(x - round.x, z - round.z) - round.radius);
  const south = Math.max(Math.abs(x), round.z + round.radius - z);
  const across = Math.max(Math.abs(z - loop.z - loop.hz), loop.hx - loop.corner - Math.abs(x));
  return Math.min(Math.abs(box), ring, south, across) - roadHalf;
}

export function placeName(x: number, z: number): string {
  if (insideCasino(x, z)) return 'Casino floor';
  if (z < -52) return 'Sea Terrace';
  if (Math.hypot(x - PLACE.round.x, z - PLACE.round.z) < 27) return 'Comet Square';
  if (x > 40 && z > 8) return 'Hôtel Aurore';
  if (x < -40 && z > 8) return 'Café Satellite';
  if (z > 50) return 'Harbour Road';
  if (Math.abs(x) < 9 && z > doorZ && z < 1) return 'Casino steps';
  return 'Casino Road';
}

export type TableInfo = Spot & { id: string; name: string; min: number; max: number };

/** The dealer stands on the -Z side of a table and the players sit round the other. */
export const TABLES: readonly TableInfo[] = [
  { id: 'comet', name: 'Comet', x: -8.4, z: -24.5, yaw: 0.32, min: 10, max: 100 },
  { id: 'eclipse', name: 'Eclipse', x: 0, z: -29.5, yaw: 0, min: 50, max: 500 },
  { id: 'nova', name: 'Nova', x: 8.4, z: -24.5, yaw: -0.32, min: 100, max: 1_000 },
];

export const TABLE = { radius: 1.62, height: 1.0, stoolRadius: 2.12 } as const;
export const SEAT_ANGLES = [-1.12, -0.56, 0, 0.56, 1.12] as const;
export const STOOL_HEIGHT = 0.78;

/** Turns a point beside something into a point in the world. */
export function beside(at: Spot, x: number, z: number): { x: number; z: number } {
  const [c, s] = [Math.cos(at.yaw), Math.sin(at.yaw)];
  return { x: at.x + x * c + z * s, z: at.z - x * s + z * c };
}

/** Where somebody in this seat sits, facing the table. Seat 0 is on the dealer's left, and acts first. */
export function seatSpot(table: Spot, seat: number): Spot {
  const a = -SEAT_ANGLES[seat]!;
  const p = beside(table, Math.sin(a) * TABLE.stoolRadius, Math.cos(a) * TABLE.stoolRadius);
  return { ...p, yaw: table.yaw + a + Math.PI };
}

export const dealerSpot = (table: Spot): Spot => ({ ...beside(table, 0, -0.72), yaw: table.yaw });

export type MachineInfo = Spot & { id: number };

/** Two banks of slot machines, along the side walls. */
export const MACHINES: readonly MachineInfo[] = [-1, 1].flatMap((side, bank) =>
  Array.from({ length: 6 }, (_, i) => ({ id: bank * 6 + i, x: side * 19.1, z: -13.2 - i * 2, yaw: (-side * Math.PI) / 2 })),
);

export const machineSpot = (m: Spot): Spot => ({ ...beside(m, 0, 1.12), yaw: m.yaw + Math.PI });

/** How close you must be standing to take a seat. The server checks. */
export const REACH = 4;
