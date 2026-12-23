import type { GameId } from './arcade';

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

/**
 * The cruise ship, moored alongside the Sea Terrace with its bow to the west. The salon inside is
 * the second casino, and its only door faces the quay.
 */
export const SHIP = {
  name: 'The Merry Merge',
  x: 23, z: -84,
  salon: { x: 23, z: -84, hx: 19, hz: 8, height: 5 },
  wall: 0.4,
  doorHalf: 1.6,
  /** Half its width, and how far it reaches fore (west) and aft of the middle. */
  beam: 11, bow: 40, stern: 34,
} as const;

/** The ticket gate in the terrace railing. You stand on `quay` to buy a ticket and on `deck` once you have one. */
export const GANGWAY = { x: SHIP.x, gate: -66.5, half: 1.15, quay: { x: SHIP.x, z: -64.7 }, deck: { x: SHIP.x, z: -68.6 } } as const;

/** Half the ship's width at deck height, `u` metres aft of the middle. */
export function halfBeam(u: number): number {
  const { beam, bow, stern } = SHIP;
  if (u < -14) return beam * Math.sqrt(Math.max(0, 1 - ((-14 - u) / (bow - 14)) ** 1.7));
  if (u > 22) return beam * Math.sqrt(Math.max(0, 1 - 0.7 * ((u - 22) / (stern - 22)) ** 2));
  return beam;
}

/** Past the gate: on the gangway or anywhere on the ship. Nobody gets here without a ticket. */
export const onCruise = (x: number, z: number) => z < GANGWAY.gate && z > SHIP.z - 14 && Math.abs(x - SHIP.x) < SHIP.bow + 2;

export function inSalon(x: number, z: number): boolean {
  const { salon } = SHIP;
  return Math.abs(x - salon.x) < salon.hx && Math.abs(z - salon.z) < salon.hz;
}

export const indoors = (x: number, z: number) => insideCasino(x, z) || inSalon(x, z);

/** The nearest place aboard to a point that may be over the side. The rails, in other words. */
export function keepAboard(x: number, z: number): { x: number; z: number } {
  const u = Math.min(SHIP.stern - 1.2, Math.max(-SHIP.bow + 7, x - SHIP.x));
  const out = halfBeam(u) - 0.55;
  const v = z - SHIP.z;
  if (v > out && Math.abs(x - GANGWAY.x) < GANGWAY.half + 0.6) {
    const side = GANGWAY.half - 0.35;
    return { x: GANGWAY.x + Math.min(side, Math.max(-side, x - GANGWAY.x)), z: Math.min(z, GANGWAY.gate - 0.5) };
  }
  return { x: SHIP.x + u, z: SHIP.z + Math.min(out, Math.max(-out, v)) };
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
  if (inSalon(x, z)) return 'The Merry Merge, salon';
  if (onCruise(x, z)) return z > SHIP.z + SHIP.beam ? 'Gangway' : 'The Merry Merge, deck';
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
  { id: 'halley', name: 'Halley', x: SHIP.x - 11.5, z: SHIP.z - 2.2, yaw: 0, min: 50, max: 1_000 },
  { id: 'solstice', name: 'Solstice', x: SHIP.x + 11.5, z: SHIP.z - 2.2, yaw: 0, min: 250, max: 5_000 },
];

export type PokerInfo = Spot & {
  id: string;
  name: string;
  small: number;
  big: number;
  buyIn: { min: number; max: number };
  /**
   * Whether it plays for saved chips. Practice chips are free, so they never share a table with
   * chips that are kept: losing them on purpose would turn them into real ones.
   */
  saved: boolean;
};

export const POKER_TABLES: readonly PokerInfo[] = [
  { id: 'orion', name: 'Orion', x: -8.6, z: -15.7, yaw: 0, small: 5, big: 10, buyIn: { min: 200, max: 1_000 }, saved: false },
  { id: 'vega', name: 'Vega', x: 8.6, z: -15.7, yaw: 0, small: 5, big: 10, buyIn: { min: 200, max: 1_000 }, saved: true },
  { id: 'lyra', name: 'Lyra', x: 0, z: -21.2, yaw: 0, small: 25, big: 50, buyIn: { min: 1_000, max: 5_000 }, saved: true },
  { id: 'mira', name: 'Mira', x: SHIP.x - 3.9, z: SHIP.z - 2.2, yaw: 0, small: 5, big: 10, buyIn: { min: 200, max: 2_000 }, saved: false },
  { id: 'altair', name: 'Altair', x: SHIP.x + 3.9, z: SHIP.z - 2.2, yaw: 0, small: 50, big: 100, buyIn: { min: 2_000, max: 10_000 }, saved: true },
];

/** An oval. The dealer stands in the middle of the -Z side. */
export const POKER = { hx: 1.75, hz: 1.05, gap: 0.5, angles: [-2.02, -1.22, -0.44, 0.44, 1.22, 2.02] } as const;

export const TABLE = { radius: 1.62, height: 1.0, stoolRadius: 2.12 } as const;
export const SEAT_ANGLES = [-1.12, -0.56, 0, 0.56, 1.12] as const;
export const STOOL_HEIGHT = 0.78;

/** Turns a point beside something into a point in the world. */
export function beside(at: Spot, x: number, z: number): { x: number; z: number } {
  const [c, s] = [Math.cos(at.yaw), Math.sin(at.yaw)];
  return { x: at.x + x * c + z * s, z: at.z - x * s + z * c };
}

/** A point on the poker table, `out` of the way from the middle to the edge, in front of a seat. */
export function pokerPoint(seat: number, out: number, gap = 0): { x: number; z: number } {
  const a = -POKER.angles[seat]!;
  return { x: Math.sin(a) * (POKER.hx * out + gap), z: Math.cos(a) * (POKER.hz * out + gap) };
}

/** Seats go round clockwise, as the deal does, starting on the dealer's left. */
export function pokerSpot(table: Spot, seat: number): Spot {
  const p = pokerPoint(seat, 1, POKER.gap);
  return { ...beside(table, p.x, p.z), yaw: table.yaw + Math.atan2(p.x * -0.62, -p.z) };
}

export const pokerDealerSpot = (table: Spot): Spot => ({ ...beside(table, 0, -POKER.hz - 0.34), yaw: table.yaw });

/** Where somebody in this seat sits, facing the table. Seat 0 is on the dealer's left, and acts first. */
export function seatSpot(table: Spot, seat: number): Spot {
  const a = -SEAT_ANGLES[seat]!;
  const p = beside(table, Math.sin(a) * TABLE.stoolRadius, Math.cos(a) * TABLE.stoolRadius);
  return { ...p, yaw: table.yaw + a + Math.PI };
}

export const dealerSpot = (table: Spot): Spot => ({ ...beside(table, 0, -0.72), yaw: table.yaw });

export type MachineInfo = Spot & { id: number };

/** Two banks of slot machines along the casino's side walls, and one on each side of the ship's door. */
export const MACHINES: readonly MachineInfo[] = [
  ...[-1, 1].flatMap((side, bank) => Array.from({ length: 6 }, (_, i) => ({ id: bank * 6 + i, x: side * 19.1, z: -13.2 - i * 2, yaw: (-side * Math.PI) / 2 }))),
  ...[-11.2, -9.2, -7.2, 7.2, 9.2, 11.2].map((x, i) => ({ id: 12 + i, x: SHIP.x + x, z: SHIP.z + 7.1, yaw: Math.PI })),
];

export type CabinetInfo = Spot & { id: number; game: GameId };

/** The arcade: three games on each side of the casino, further in than the slot machines. */
export const CABINETS: readonly CabinetInfo[] = [-1, 1].flatMap((side, bank) =>
  (['tower', 'meteor', 'claw'] as const).map((game, i) => ({ id: bank * 3 + i, game, x: side * 19.1, z: -25.9 - i * 2.1, yaw: (-side * Math.PI) / 2 })),
);

export const machineSpot = (m: Spot): Spot => ({ ...beside(m, 0, 1.12), yaw: m.yaw + Math.PI });

type Point = { x: number; z: number };

/** Just inside the door of whichever casino this is in, and a place to come from or go to outside it. */
export const doorOf = (at: Point): { inside: Point; outside: Point } =>
  onCruise(at.x, at.z)
    ? { inside: { x: SHIP.x, z: SHIP.z + SHIP.salon.hz - 0.6 }, outside: { x: SHIP.x, z: GANGWAY.gate - 0.8 } }
    : { inside: { x: 0, z: doorZ - 0.6 }, outside: { x: 0, z: doorZ + 4 } };

/** The way from the door to just behind a seat, round the poker tables. */
export function wayTo(seat: Spot): Point[] {
  const behind = { x: seat.x - Math.sin(seat.yaw), z: seat.z - Math.cos(seat.yaw) };
  if (onCruise(seat.x, seat.z)) return [{ x: SHIP.x, z: SHIP.z + 6 }, { x: behind.x, z: SHIP.z + 3.6 }, behind];
  const s = Math.sign(seat.x) || 1;
  const door = { x: 0, z: doorZ - 4.2 };
  if (Math.abs(seat.x) > 15) return [door, { x: s * 12.4, z: doorZ - 4.7 }, { x: s * 16.5, z: doorZ - 6.4 }, { x: s * 16.5, z: seat.z }];
  // The front tables can be walked round on either side, the ones further in are reached between them.
  if (seat.z > -18.6) return [door, { x: s * (Math.abs(seat.x) > 8.6 ? 12.4 : 4.3), z: doorZ - 4.9 }, { x: s * (Math.abs(seat.x) > 8.6 ? 12.4 : 4.3), z: behind.z }, behind];
  return [door, { x: s * 4.3, z: doorZ - 5 }, { x: s * 4.3, z: Math.max(-25.6, Math.min(-20.4, behind.z)) }, behind];
}

/** How close you must be standing to take a seat. The server checks. */
export const REACH = 4;
