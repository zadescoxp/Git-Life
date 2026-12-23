import { beside, CABINETS, dealerSpot, GAMES, MACHINES, machineSpot, onCruise, PLACE, POKER, POKER_TABLES, pokerDealerSpot, pokerSpot, SEAT_ANGLES, seatSpot, SHIP, STOOL_HEIGHT, TABLE, TABLES, type Spot } from '@commit-city/shared';
import { BufferAttribute, BufferGeometry, PlaneGeometry } from 'three';
import { AREA, FELT, onto } from '../casino/print';
import { printed, REEL } from '../casino/reels';
import { GeoBuilder, MODE, type PartOptions } from '../gfx/geo';
import type { InstanceItem } from '../gfx/instances';
import { LIGHT, PALETTE as P } from '../gfx/palette';
import type { SceneParts, SetSpec } from '../theme/types';
import { arcadeCabinet, cabinetPrints } from './arcade';
import { column, cornice, lathe, pane, wallPanels } from './architecture';

const { room } = PLACE;
const [HX, HZ, TOP] = [room.hx, room.hz, room.height];
const bare: PartOptions = { mode: MODE.bare };
const chrome: PartOptions = { mode: MODE.chrome };
const lampOf = (glow: number): PartOptions => ({ mode: MODE.lamp, glow });
const COLUMNS = [-1, 1].flatMap((s) => [-11, -3.5, 4, 11].map((z) => [s * 14.6, z] as const));
export const BAR = { x: 0, z: room.z - HZ + 3.1, hw: 6.4 } as const;
/** The boards over the arcade. */
export const BOARD = { w: 6.2, y: 4.35, out: 0.34 } as const;
export const BARTENDER: Spot = { x: 1.2, z: BAR.z - 0.95, yaw: 0 };
const CHANDELIERS: [number, number, number][] = [[-8.4, 0, 1], [0, -5, 1.25], [8.4, 0, 1], [0, 8, 0.85]];

/** Walls, columns, chandeliers and the bar. Local coordinates, with the origin in the middle of the floor. */
function hall() {
  const b = new GeoBuilder();
  const side = (yaw: number, half: number, depth: number, gap = 0) => b.group([0, 0, 0], yaw, () => {
    for (const [x0, x1] of gap ? [[-half, -gap], [gap, half]] as const : [[-half, half]] as const) {
      const [w, x] = [x1 - x0, (x0 + x1) / 2];
      b.box(w, TOP, 0.06, x, 0, -depth + 0.03, P.burgundy, bare);
      wallPanels(b, x0, x1, -depth + 0.08, 2.5, P.mahogany, P.brass);
    }
    if (gap) b.box(gap * 2, TOP - 4.5, 0.06, 0, 4.5, -depth + 0.03, P.burgundy, bare);
    // Gold frieze and a row of bulbs under the ceiling.
    b.box(half * 2, 0.34, 0.3, 0, TOP - 0.6, -depth + 0.15, P.brass, bare);
    b.box(half * 2, 0.2, 0.5, 0, TOP - 0.24, -depth + 0.25, P.ivory, bare);
    const n = Math.round(half * 1.7);
    for (let i = 0; i <= n; i++) b.octa(0.06, -half + 0.4 + (i / n) * (half * 2 - 0.8), TOP - 0.72, -depth + 0.32, LIGHT.bulbGold, lampOf(3));
    const bays = Math.round(half / 2.5);
    for (let i = 0; i <= bays; i++) {
      const x = -half + (i / bays) * half * 2;
      if (Math.abs(x) < gap + 0.3) continue;
      b.box(0.5, TOP - 0.6, 0.22, x, 0, -depth + 0.12, P.ivory, bare);
      b.box(0.66, 0.3, 0.32, x, TOP - 1, -depth + 0.14, P.brass, bare);
      // Tall arched mirrors between the pilasters.
      if (i < bays) {
        const mx = x + half / bays;
        if (Math.abs(mx) > gap + 1.2) pane(b, true, mx, 3.2, -depth + 0.1, 0, 1.7, 1.9, { arched: true, frame: P.brass, glass: '#4f7df0', glow: 0.75, sill: false });
      }
    }
  });
  side(0, HX, HZ);
  side(Math.PI, HX, HZ, 2.4);
  side(Math.PI / 2, HZ, HX);
  side(-Math.PI / 2, HZ, HX);

  for (const [x, z] of COLUMNS) {
    column(b, x, z, TOP, 0.42, '#c23a50', P.brass, 16);
    b.torus(0.47, 0.06, x, 2.3, z, P.brass, { ...chrome, rot: [Math.PI / 2, 0, 0] }, 16, 6);
  }

  for (const [x, z, size] of CHANDELIERS) b.group([x, TOP - 1.15 - size * 0.9, z], 0, () => {
    b.cyl(0.03, 0.03, 2, 6, 0, 0.2, 0, P.brass, bare);
    b.ball(0.2, 0, 0.1, 0, P.brass, chrome, undefined, 10);
    [[1.25, -0.1, 16], [0.8, 0.35, 10]].forEach(([r, y, n]) => {
      b.torus(r! * size, 0.045, 0, y!, 0, P.brass, { ...chrome, rot: [Math.PI / 2, 0, 0] }, 28, 6);
      for (let i = 0; i < n!; i++) {
        const a = (i / n!) * Math.PI * 2;
        const [cx, cz] = [Math.sin(a) * r! * size, Math.cos(a) * r! * size];
        b.cyl(0.03, 0.03, 0.14, 5, cx, y!, cz, P.trim, bare);
        b.octa(0.075, cx, y! + 0.22, cz, LIGHT.warm, lampOf(3.6));
        // Crystal drops, thrown together out of diamonds.
        b.octa(0.055, cx, y! - 0.16, cz, '#dff6ff', lampOf(0.9));
        if (i % 2) b.octa(0.04, cx, y! - 0.28, cz, '#ffd9f0', lampOf(0.9));
      }
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.boxAt(0.03, 0.03, 1.2 * size, Math.sin(a) * 0.6 * size, 0.02, Math.cos(a) * 0.6 * size, P.brass, { ...bare, rot: [0, a, 0] });
    }
    b.octa(0.16, 0, -0.2, 0, '#ffd48a', lampOf(1.1));
  });

  b.group([BAR.x - room.x, 0, BAR.z - room.z], 0, () => theBar(b, BAR.hw));
  // Frames for the boards over the arcade.
  for (const s of [-1, 1]) {
    const cabinets = CABINETS.filter((c) => Math.sign(c.x) === s);
    const z = cabinets.reduce((sum, c) => sum + c.z, 0) / cabinets.length - room.z;
    b.box(0.12, BOARD.w * 0.45 + 0.24, BOARD.w + 0.24, s * (HX - BOARD.out + 0.07), BOARD.y - BOARD.w * 0.225 - 0.12, z, P.brass, bare);
    for (let i = 0; i < 15; i++) for (const v of [-1, 1]) b.octa(0.05, s * (HX - BOARD.out - 0.02), BOARD.y + v * (BOARD.w * 0.225 + 0.06), z - BOARD.w / 2 + (i / 14) * BOARD.w, i % 2 ? '#ff7fae' : '#ffe04a', lampOf(2.8));
  }

  // Lounge corners.
  for (const s of [-1, 1]) {
    sofa(b, s * 18.6, -11.5, (-s * Math.PI) / 2, P.velvet);
    sofa(b, s * 16.3, -13.7, 0, P.velvet);
    b.cyl(0.62, 0.62, 0.06, 18, s * 16.6, 0.46, -11.6, P.mahogany, bare);
    b.cyl(0.08, 0.3, 0.46, 10, s * 16.6, 0, -11.6, P.brass, chrome);
    b.cone(0.09, 0.15, 8, s * 16.5, 0.58, -11.5, '#ff7fae', { ...lampOf(0.4), rot: [Math.PI, 0, 0] });
    sofa(b, s * 8.2, 13.8, Math.PI, '#1fa59a');
    planter(b, s * 5.2, 13.7);
    planter(b, s * 11.4, 13.7);
    planter(b, s * 18.8, 13.6);
    planter(b, s * 18.8, -13.8);
  }
  return b.build();
}

export function sofa(b: GeoBuilder, x: number, z: number, yaw: number, color: string) {
  b.group([x, 0, z], yaw, () => {
    b.box(2.7, 0.28, 0.9, 0, 0.14, 0, color, bare);
    b.box(2.7, 0.14, 0.95, 0, 0, 0, P.coal, bare);
    for (let i = 0; i < 3; i++) {
      b.ball(0.5, -0.86 + i * 0.86, 0.46, 0.06, color, bare, [0.86, 0.24, 0.8], 10);
      b.ball(0.5, -0.86 + i * 0.86, 0.78, -0.42, color, bare, [0.88, 0.75, 0.3], 10);
    }
    for (const s of [-1, 1]) b.cyl(0.17, 0.17, 0.9, 12, s * 1.36, 0.5, 0, color, { ...bare, rot: [Math.PI / 2, 0, 0] });
  });
}

export function planter(b: GeoBuilder, x: number, z: number) {
  lathe(b, [[0.26, 0], [0.36, 0.1], [0.42, 0.5], [0.36, 0.62], [0.44, 0.72], [0.34, 0.72]], x, 0, z, P.brass, 14, chrome);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const [r, h] = [0.35 + (i % 3) * 0.13, 1.7 - (i % 3) * 0.32];
    const [tx, tz] = [Math.sin(a) * r * 1.8, Math.cos(a) * r * 1.8];
    const [px, pz] = [Math.cos(a) * 0.13, -Math.sin(a) * 0.13];
    const mid = [x + tx * 0.5, 0.7 + h * 0.75, z + tz * 0.5] as const;
    for (const f of [1, -1]) {
      b.tris([x, 0.65, z, mid[0] + px * f, mid[1], mid[2] + pz * f, mid[0] - px * f, mid[1], mid[2] - pz * f], P.pine, bare);
      b.tris([mid[0] - px * f, mid[1], mid[2] - pz * f, mid[0] + px * f, mid[1], mid[2] + pz * f, x + tx, 0.65 + h * 0.8, z + tz], P.pineLight, bare);
    }
  }
}

/** A bar facing +Z, `hw` to either side, with its shelves behind it. */
export function theBar(b: GeoBuilder, hw: number) {
  b.group([0, 0, 0], 0, () => {
    const w = hw * 2;
    b.box(w, 1.02, 0.62, 0, 0, 0, P.mahogany, bare);
    wallPanels(b, -hw, hw, 0.33, 0.98, P.mahogany, P.brass);
    b.box(w + 0.3, 0.09, 0.95, 0, 1.02, 0.06, '#f7dfb8', bare);
    b.boxAt(w + 0.2, 0.05, 0.05, 0, 0.24, 0.62, P.brass, chrome);
    for (let i = 0; i < 18; i++) b.octa(0.045, -hw + 0.2 + (i / 17) * (w - 0.4), 0.94, 0.42, i % 2 ? '#ff7fae' : '#ffe04a', lampOf(2.6));
    // Back shelves, lit from behind, with bottles of nothing you have heard of.
    b.group([0, 0, -2.75], 0, () => {
      b.box(w, 3.9, 0.3, 0, 0, 0, P.mahogany, bare);
      b.box(w - 0.6, 1.9, 0.04, 0, 1.25, 0.16, '#ff9a4d', lampOf(0.75));
      const tints = ['#1fa59a', '#e0312f', '#ffe04a', '#7a4fe0', '#ff7fae', '#3a78e8', '#fff6e8', '#ff8a3d'];
      for (const [row, y] of [1.25, 1.88, 2.52].entries()) {
        b.box(w - 0.5, 0.05, 0.34, 0, y - 0.05, 0.28, P.brass, bare);
        for (let i = 0; i < Math.floor((w - 0.9) / 0.43); i++) {
          const x = -hw + 0.55 + i * 0.43 + ((i * 7 + row * 3) % 5) * 0.02;
          const c = tints[(i * 5 + row * 3) % tints.length]!;
          const h = 0.26 + ((i * 3 + row) % 4) * 0.035;
          b.cyl(0.06, 0.07, h, 7, x, y, 0.3, c, bare);
          b.cyl(0.022, 0.03, 0.12, 5, x, y + h, 0.3, c, bare);
          b.cyl(0.028, 0.028, 0.03, 5, x, y + h + 0.12, 0.3, P.brass, bare);
        }
      }
      cornice(b, w, 0.35, 3.9, 0, P.brass, 0.5);
    });
    for (const [x, c] of [[-hw * 0.72, '#3fd0d8'], [-1.4, '#ffe04a'], [hw * 0.56, '#ff7fae']] as const) {
      b.cyl(0.09, 0.05, 0.17, 10, x, 1.11, 0.12, c, lampOf(0.35));
      b.ball(0.035, x + 0.05, 1.3, 0.12, P.red, bare, undefined, 6);
    }
  });
}

/** A midnight sky with gold stars, between beams. It throws no shadow, or the whole room would be in it. */
function ceiling() {
  const b = new GeoBuilder();
  b.tris([-HX, TOP, HZ, -HX, TOP, -HZ, HX, TOP, -HZ, -HX, TOP, HZ, HX, TOP, -HZ, HX, TOP, HZ], P.midnight, bare);
  for (let i = -3; i <= 3; i++) b.box(0.4, 0.34, HZ * 2, i * 5, TOP - 0.34, 0, P.mahogany, bare);
  for (let i = -2; i <= 2; i++) b.box(HX * 2, 0.26, 0.4, 0, TOP - 0.26, i * 5, P.mahogany, bare);
  for (let i = 0; i < 170; i++) {
    const [x, z] = [((i * 0.618034) % 1) * 2 - 1, ((i * 0.754878 + 0.37) % 1) * 2 - 1];
    if (Math.abs(((x * HX) / 5) % 1) < 0.08 || Math.abs(((z * HZ) / 5) % 1) < 0.08) continue;
    b.octa(i % 6 ? 0.045 : 0.085, x * HX, TOP - 0.05, z * HZ, i % 4 ? '#ffd27a' : '#bfe3ff', { ...lampOf(1.6), id: i });
  }
  return b.build();
}

/** A card table. Players sit round the curve, and the dealer stands on the flat side. */
function tableModel() {
  const b = new GeoBuilder();
  const { radius: r, height: h } = TABLE;
  const n = 26;
  const from = -Math.PI / 2 + 0.262;
  const at = (i: number) => {
    const a = from + (i / n) * -2 * from;
    return [Math.sin(a), Math.cos(a), a] as const;
  };
  for (let i = 0; i < n; i++) {
    const [s0, c0, a0] = at(i);
    const [s1, c1, a1] = at(i + 1);
    const a = (a0 + a1) / 2;
    const len = 2 * (r + 0.06) * Math.sin((a1 - a0) / 2) + 0.03;
    // Padded rail, apron, and a gold line between them.
    b.cyl(0.085, 0.085, len, 8, Math.sin(a) * (r + 0.05), h + 0.01, Math.cos(a) * (r + 0.05), P.mahogany, { ...bare, rot: [0, a, Math.PI / 2], smooth: true });
    b.boxAt(len, 0.05, 0.05, Math.sin(a) * (r + 0.1), h - 0.1, Math.cos(a) * (r + 0.1), P.brass, { ...bare, rot: [0, a, 0] });
    b.tris([s0 * r, h - 0.36, c0 * r, s1 * r, h - 0.36, c1 * r, s1 * r, h, c1 * r, s0 * r, h - 0.36, c0 * r, s1 * r, h, c1 * r, s0 * r, h, c0 * r], P.wood, bare);
    // Underside.
    b.tris([0, h - 0.36, 0, s1 * r, h - 0.36, c1 * r, s0 * r, h - 0.36, c0 * r], P.woodDark, bare);
  }
  b.box(FELT.x * 2 - 0.1, 0.36, 0.08, 0, h - 0.36, FELT.back + 0.02, P.wood, bare);
  for (const s of [-1, 1]) {
    lathe(b, [[0.34, 0], [0.36, 0.06], [0.2, 0.14], [0.15, 0.36], [0.2, 0.52], [0.13, 0.64]], s * 0.72, 0, 0.45, P.brass, 14, chrome);
  }
  // The dealer's things: chip tray, shoe, used cards, and a sign with a lamp in it.
  b.box(1.0, 0.05, 0.2, 0, h, FELT.back + 0.14, P.coal, bare);
  const colors = ['#3a78e8', '#e0312f', '#1f8f63', '#1c1838', '#7a4fe0', '#ffc233'];
  colors.forEach((c, i) => b.cyl(0.05, 0.05, 0.17, 10, -0.4 + i * 0.16, h + 0.055, FELT.back + 0.14, c, { ...bare, rot: [Math.PI / 2, 0, 0] }));
  b.boxAt(0.24, 0.17, 0.36, 1.18, h + 0.09, -0.12, P.coal, { ...bare, rot: [0.12, -0.35, 0] });
  b.boxAt(0.16, 0.02, 0.05, 1.12, h + 0.035, 0.08, '#fffaf0', { ...bare, rot: [0.2, -0.35, 0] });
  b.box(0.2, 0.12, 0.26, -1.18, h, -0.14, P.glass, bare);
  return b.build();
}

/** An oval poker table with a padded rail and two feet. */
function pokerModel() {
  const b = new GeoBuilder();
  const h = TABLE.height;
  const n = 40;
  const at = (i: number, grow = 0) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.sin(a) * (POKER.hx + grow), Math.cos(a) * (POKER.hz + grow)] as const;
  };
  for (let i = 0; i < n; i++) {
    const [x0, z0] = at(i);
    const [x1, z1] = at(i + 1);
    const [rx0, rz0] = at(i, 0.05);
    const [rx1, rz1] = at(i + 1, 0.05);
    const len = Math.hypot(rx1 - rx0, rz1 - rz0) + 0.03;
    const yaw = Math.atan2(rz0 - rz1, rx1 - rx0);
    b.cyl(0.085, 0.085, len, 8, (rx0 + rx1) / 2, h + 0.01, (rz0 + rz1) / 2, P.mahogany, { ...bare, rot: [0, yaw, Math.PI / 2], smooth: true });
    b.boxAt(len, 0.05, 0.05, (rx0 + rx1) * 0.515, h - 0.1, (rz0 + rz1) * 0.52, P.brass, { ...bare, rot: [0, yaw, 0] });
    b.tris([x0, h - 0.34, z0, x1, h - 0.34, z1, x1, h, z1, x0, h - 0.34, z0, x1, h, z1, x0, h, z0], P.wood, bare);
    b.tris([0, h - 0.34, 0, x1, h - 0.34, z1, x0, h - 0.34, z0], P.woodDark, bare);
  }
  for (const s of [-1, 1]) lathe(b, [[0.36, 0], [0.38, 0.06], [0.2, 0.14], [0.15, 0.36], [0.22, 0.54], [0.14, 0.66]], s * 0.85, 0, 0, P.brass, 14, chrome);
  // The dealer's tray.
  b.box(0.8, 0.05, 0.17, 0, h, -POKER.hz + 0.17, P.coal, bare);
  ['#3a78e8', '#e0312f', '#1f8f63', '#1c1838', '#7a4fe0'].forEach((c, i) => b.cyl(0.05, 0.05, 0.14, 10, -0.32 + i * 0.16, h + 0.055, -POKER.hz + 0.17, c, { ...bare, rot: [Math.PI / 2, 0, 0] }));
  return b.build();
}

function pokerFelt(): BufferGeometry {
  const n = 48;
  const pos: number[] = [];
  const uv: number[] = [];
  const add = (x: number, z: number) => {
    pos.push(x, TABLE.height + 0.012, z);
    uv.push((x / POKER.hx + 1) / 2, 1 - (z / POKER.hz + 1) / 2);
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    add(0, 0);
    add(Math.sin(a) * POKER.hx, Math.cos(a) * POKER.hz);
    add(Math.sin(b) * POKER.hx, Math.cos(b) * POKER.hz);
  }
  const g = printed(pos, pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), uv);
  onto(g, AREA.poker, 0);
  return g;
}

/** A name plate lying on the felt, for whoever walks up from the front. */
function namePlate(index: number): BufferGeometry {
  const { x, z } = { x: 0, z: 0.53 };
  const [w, d] = [0.24, 0.08];
  const y = TABLE.height + 0.0145;
  const g = printed([x - w, y, z + d, x + w, y, z + d, x + w, y, z - d, x - w, y, z + d, x + w, y, z - d, x - w, y, z - d], Array.from({ length: 6 }, () => [0, 1, 0]).flat(), [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  onto(g, AREA.pokerName[index]!, 1);
  return g;
}

export const CARD_SPOTS = { dealer: { x: -0.1, z: 0.2 }, seat: 1.04, bet: 1.36 } as const;

function felt(index: number): BufferGeometry {
  const n = 40;
  const pos: number[] = [];
  const point = (a: number): [number, number] => [Math.sin(a) * TABLE.radius, Math.cos(a) * TABLE.radius];
  const span = Math.PI / 2 + 0.262;
  const ring = Array.from({ length: n + 1 }, (_, i) => point(-span + (i / n) * 2 * span));
  for (let i = 0; i < n; i++) {
    const [p, q] = [ring[i]!, ring[i + 1]!];
    pos.push(0, 0, 0.3, p[0], 0, p[1], q[0], 0, q[1]);
  }
  pos.push(0, 0, 0.3, ring[n]![0], 0, ring[n]![1], ring[0]![0], 0, ring[0]![1]);
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) {
    pos[i * 3 + 1] = TABLE.height + 0.012;
    uv[i * 2] = (pos[i * 3]! + FELT.x) / (FELT.x * 2);
    uv[i * 2 + 1] = 1 - (pos[i * 3 + 2]! - FELT.back) / (FELT.front - FELT.back);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  onto(g, AREA.felt[index]!, 0);
  return printed(pos, pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), [...uv]);
}

function stool() {
  const b = new GeoBuilder();
  b.cyl(0.24, 0.28, 0.05, 16, 0, 0, 0, P.brass, chrome);
  b.cyl(0.035, 0.035, STOOL_HEIGHT - 0.12, 8, 0, 0.04, 0, P.trim, chrome);
  b.torus(0.17, 0.018, 0, 0.3, 0, P.brass, { ...chrome, rot: [Math.PI / 2, 0, 0] }, 16, 5);
  lathe(b, [[0.0, 0], [0.2, 0.0], [0.24, 0.04], [0.235, 0.09], [0.17, 0.12], [0, 0.125]].reverse() as [number, number][], 0, STOOL_HEIGHT - 0.125, 0, P.velvet, 16);
  return b.build();
}

/** The cabinet of a slot machine. The reels, lever and printed glass are drawn separately. */
function cabinet() {
  const b = new GeoBuilder();
  const paint: PartOptions = { mode: MODE.paint, tint: 1 };
  const [w, front, back] = [0.92, 0.3, -0.86];
  const depth = front - back;
  const mid = (front + back) / 2;
  b.box(w + 0.04, 0.1, depth + 0.04, 0, 0, mid, P.coal, bare);
  b.box(w, 0.98, depth, 0, 0.1, mid, '#ffffff', paint);
  // Sides, back and top of the reel box, leaving the window open.
  const [lo, hi, win] = [REEL.y - 0.215, REEL.y + 0.215, 0.285];
  for (const s of [-1, 1]) {
    b.box(w / 2 - win, 1.52, 0.06, (s * (w / 2 + win)) / 2, 1.08, front - 0.03, '#ffffff', paint);
    b.box(0.05, 1.52, depth, s * (w / 2 - 0.025), 1.08, mid, '#ffffff', paint);
    // Pointers for the middle row.
    b.tris(s < 0 ? [-win - 0.07, REEL.y + 0.04, front + 0.012, -win - 0.07, REEL.y - 0.04, front + 0.012, -win, REEL.y, front + 0.012] : [win + 0.07, REEL.y - 0.04, front + 0.012, win + 0.07, REEL.y + 0.04, front + 0.012, win, REEL.y, front + 0.012], P.red, lampOf(1.4));
    b.box(0.03, hi - lo + 0.06, 0.05, s * (win + 0.012), lo - 0.03, front, P.brass, chrome);
  }
  b.box(win * 2, lo - 1.08, 0.06, 0, 1.08, front - 0.03, '#ffffff', paint);
  b.box(win * 2, 2.6 - hi, 0.06, 0, hi, front - 0.03, '#ffffff', paint);
  for (const y of [lo - 0.03, hi]) b.box(win * 2 + 0.05, 0.03, 0.05, 0, y, front, P.brass, chrome);
  b.box(w - 0.06, 0.5, 0.02, 0, REEL.y - 0.25, -0.62, P.coal, bare);
  for (const y of [lo - 0.02, hi + 0.01]) b.box(w - 0.06, 0.01, 0.8, 0, y, -0.2, P.coal, bare);
  for (const x of [-REEL.gap / 2, REEL.gap / 2]) b.box(0.013, 0.46, 0.3, x, REEL.y - 0.23, 0.12, P.coal, bare);
  // Desk with buttons, coin tray, rounded top with bulbs.
  b.boxAt(w + 0.02, 0.09, 0.36, 0, 1.03, front + 0.13, '#ffffff', { ...paint, rot: [0.2, 0, 0] });
  for (const [x, c] of [[-0.28, '#3fe07c'], [-0.12, '#ffe04a'], [0.04, '#4f9bff']] as const) b.cyl(0.045, 0.05, 0.04, 10, x, 1.085, front + 0.15, c, { ...lampOf(1.2), rot: [0.2, 0, 0] });
  b.cyl(0.075, 0.085, 0.06, 12, 0.27, 1.09, front + 0.15, P.red, { ...lampOf(1.3), rot: [0.2, 0, 0] });
  b.box(0.6, 0.05, 0.16, 0, 0.2, front + 0.08, P.trim, chrome);
  b.cyl(w / 2, w / 2, depth, 24, 0, 2.6, mid, '#ffffff', { ...paint, rot: [Math.PI / 2, 0, 0], smooth: true });
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    b.ball(0.035, Math.cos(a) * (w / 2 - 0.06), 2.62 + Math.sin(a) * (w / 2 - 0.06), front + 0.01, i % 2 ? '#ffe04a' : '#ff7fae', { mode: MODE.bulb, glow: 3.2, id: i }, undefined, 5);
  }
  b.cyl(0.07, 0.09, 0.12, 12, 0, 3.05, mid + 0.3, P.brass, chrome);
  b.ball(0.13, 0, 3.24, mid + 0.3, '#ff4b3e', { mode: MODE.bulb, glow: 2.6, id: 40 }, undefined, 10);
  return b.build();
}

export const LEVER = { x: 0.52, y: 1.2, z: 0.02 } as const;
/** The arm on the side, turning about its own origin. */
export function lever() {
  const b = new GeoBuilder();
  b.cyl(0.07, 0.07, 0.08, 12, 0, 0, 0, P.trim, { ...chrome, rot: [0, 0, Math.PI / 2] });
  b.cyl(0.022, 0.028, 0.52, 8, 0.03, 0.02, 0, P.trim, chrome);
  b.ball(0.07, 0.03, 0.58, 0, P.red, lampOf(0.5), undefined, 10);
  return b.build();
}

/** A flat printed panel facing +Z. */
export function panel(area: Parameters<typeof onto>[1], w: number, x: number, y: number, z: number, yaw = 0): BufferGeometry {
  const g = new PlaneGeometry(w, (w * area.h) / area.w).rotateY(yaw).translate(x, y, z).toNonIndexed();
  onto(g, area, 2);
  return printed([...g.getAttribute('position').array], [...g.getAttribute('normal').array], [...g.getAttribute('uv').array]);
}

export function join(parts: BufferGeometry[]): BufferGeometry {
  const all = (key: string) => parts.flatMap((p) => [...(p.getAttribute(key).array as Float32Array)]);
  return printed(all('position'), all('normal'), all('uv'));
}

/** Tables, machines and stools, wherever the shared layout has them in one of the two casinos. */
export function fitOut(parts: SceneParts, zone: 'inside' | 'salon') {
  const ship = zone === 'salon';
  const here = <T extends Spot>(list: readonly T[]) => list.filter((s) => onCruise(s.x, s.z) === ship);
  const pre = ship ? 'salon-' : '';
  const add = (name: string, items: InstanceItem[], geometry: BufferGeometry, print = false) =>
    items.length > 0 && parts.sets.push({ name: pre + name, items, levels: [{ geometries: [geometry], maxDistance: 400, castShadow: !print }], zone, print });
  const [tables, poker, machines, cabinets] = [here(TABLES), here(POKER_TABLES), here(MACHINES), here(CABINETS)];

  add('tables', [...tables], tableModel());
  for (const t of tables) add(`felt-${t.id}`, [t], felt(TABLES.indexOf(t)), true);
  add('poker-tables', [...poker], pokerModel());
  for (const t of poker) add(`poker-felt-${t.id}`, [t], join([pokerFelt(), namePlate(POKER_TABLES.indexOf(t))]), true);
  add('stools', [...tables.flatMap((t) => SEAT_ANGLES.map((_, i) => seatSpot(t, i))), ...poker.flatMap((t) => POKER.angles.map((_, i) => pokerSpot(t, i))), ...machines.map(machineSpot), ...cabinets.map(machineSpot)], stool());
  const paints = ['#e0312f', '#7a4fe0', '#1fa59a', '#ff8a2a', '#3a78e8', '#e8527a'];
  add('cabinets', machines.map((m) => ({ ...m, tint: paints[m.id % 6], seed: m.id * 9, scheme: 1 })), cabinet());
  add('cabinet-prints', [...machines], join([panel(AREA.pays, 0.72, 0, 1.9, 0.306), panel(AREA.topper, 0.62, 0, 2.45, 0.306), panel(AREA.belly, 0.74, 0, 0.6, 0.306)]), true);
  add('arcade', cabinets.map((c) => ({ ...c, tint: ['#ffc233', '#ff5a9a', '#3fd0d8'][GAMES.indexOf(c.game)] })), arcadeCabinet());
  GAMES.forEach((game, i) => add(`arcade-${game}`, cabinets.filter((c) => c.game === game), join(cabinetPrints(i)), true));

  // Pink and blue spill out of the machines.
  for (const m of [...machines, ...cabinets]) parts.lights.push({ ...beside(m, 0, 1), radius: 3.6, reach: 2.6, color: m.id % 2 ? '#ff5a9a' : '#4fb0ff', strength: 0.55 });
  for (const t of tables) {
    const p = beside(t, 0, 0.35);
    parts.colliders.push({ shape: 'cylinder', ...p, y: 0, hx: 1.45, hz: 0, height: 1.05 });
    parts.occluders.push({ ...p, yaw: t.yaw, hx: 1.3, hz: 0, round: true, strength: 0.9 }, { ...dealerSpot(t), yaw: 0, hx: 0.2, hz: 0, round: true, strength: 0.4 });
  }
  for (const t of poker) {
    for (const s of [-1, 0, 1]) parts.colliders.push({ shape: 'cylinder', ...beside(t, s * 0.62, 0), y: 0, hx: 1.02, hz: 0, height: 1.05 });
    parts.occluders.push({ x: t.x, z: t.z, yaw: t.yaw, hx: 1.5, hz: 0.85, strength: 0.9 }, { ...pokerDealerSpot(t), yaw: 0, hx: 0.2, hz: 0, round: true, strength: 0.4 });
    parts.lights.push({ x: t.x, z: t.z, radius: 6, reach: 4, color: '#ffb45e', strength: 0.5 });
  }
  // Machines stand in rows, so each row is one solid block.
  const rows = new Map<string, Spot[]>();
  for (const m of [...machines.map((m) => ({ ...m, kind: 's' })), ...cabinets.map((m) => ({ ...m, kind: 'a' }))]) {
    const key = `${m.kind}${ship ? Math.sign(m.x - SHIP.x) : Math.sign(m.x)}`;
    rows.set(key, [...(rows.get(key) ?? []), m]);
  }
  for (const row of rows.values()) {
    const [a, z] = [row[0]!, row.at(-1)!];
    const long = Math.hypot(a.x - z.x, a.z - z.z) / 2 + 0.5;
    const p = beside({ x: (a.x + z.x) / 2, z: (a.z + z.z) / 2, yaw: a.yaw }, 0, -0.27);
    parts.colliders.push({ shape: 'box', ...p, y: 0, yaw: a.yaw, hx: long, hz: 0.62, height: 2.9 });
    parts.occluders.push({ ...p, yaw: a.yaw, hx: long, hz: 0.6 });
  }
}

/** Everything inside the casino that stays put. */
export function interior(): SceneParts {
  const parts: SceneParts = { sets: [], lights: [], occluders: [], colliders: [], props: [], stickers: [] };
  const origin: InstanceItem[] = [{ x: room.x, z: room.z }];
  const add = (name: string, items: InstanceItem[], geometry: BufferGeometry, o: Partial<SetSpec> & { shadow?: boolean } = {}) =>
    parts.sets.push({ name, items, levels: [{ geometries: [geometry], maxDistance: 400, castShadow: o.shadow ?? true }], zone: 'inside', print: o.print });

  add('hall', origin, hall());
  add('ceiling', origin, ceiling(), { shadow: false });
  fitOut(parts, 'inside');
  parts.sets.find((s) => s.name === 'stools')!.items.push(...[-5, -3.6, -2.2, 0.2, 2.6, 4.4].map((x) => ({ x: BAR.x + x, z: BAR.z + 1.15 })));
  add('signs', origin, join([
    panel(AREA.bar, 5, 0, 5.1, -HZ + 0.5),
    ...[-1, 1].flatMap((s) => [
      panel(AREA.poster[0]!, 1.25, s * 4.05, 2.55, HZ - 0.22, Math.PI),
      panel(AREA.poster[1]!, 1.25, s * 15.2, 2.55, HZ - 0.22, Math.PI),
      panel(AREA.poster[s > 0 ? 0 : 1]!, 1.25, s * (HX - 0.22), 2.55, 12.4, (-s * Math.PI) / 2),
    ]),
    panel(AREA.rules, 0.92, 3.15, 1.45, 9.62, -0.45),
  ]), { print: true, shadow: false });
  const easel = new GeoBuilder();
  easel.group([3.15, 0, 9.6], -0.45, () => {
    easel.box(1.02, 1.42, 0.03, 0, 0.74, -0.012, P.brass, bare);
    for (const s of [-1, 1]) easel.boxAt(0.05, 1.7, 0.05, s * 0.38, 0.8, -0.12, P.mahogany, { ...bare, rot: [0.08, 0, s * -0.1] });
  });
  add('easel', origin, easel.build());

  // Light: gold over the tables.
  for (const [x, z, size] of CHANDELIERS) parts.lights.push({ x: room.x + x, z: room.z + z, radius: 8 * size, reach: 5.5, color: '#ffb45e', strength: 0.75 });
  for (let i = -2; i <= 2; i++) parts.lights.push({ x: BAR.x + i * 2.6, z: BAR.z - 1, radius: 5, reach: 3.2, color: '#ff9a4d', strength: 0.55 });
  for (const s of [-1, 1]) parts.lights.push({ x: room.x + s * 17, z: room.z - 12, radius: 6, reach: 3, color: '#ff7f5a', strength: 0.5 }, { x: room.x + s * 8, z: room.z + 13, radius: 6, reach: 3.5, color: LIGHT.window, strength: 0.6 });

  const solid = (x: number, z: number, hx: number, hz: number, height: number) => parts.colliders.push({ shape: 'box', x: room.x + x, y: 0, z: room.z + z, hx, hz, height });
  for (const [x, z] of COLUMNS) {
    parts.colliders.push({ shape: 'cylinder', x: room.x + x, y: 0, z: room.z + z, hx: 0.6, hz: 0, height: TOP });
    parts.occluders.push({ x: room.x + x, z: room.z + z, yaw: 0, hx: 0.55, hz: 0, round: true });
  }
  for (const s of [-1, 1]) {
    solid(s * 18.6, -11.5, 0.5, 1.4, 0.55);
    solid(s * 16.3, -13.7, 1.4, 0.5, 0.55);
    solid(s * 16.6, -11.6, 0.55, 0.55, 0.5);
    solid(s * 8.2, 13.8, 1.45, 0.5, 0.55);
    for (const [x, z] of [[5.2, 13.7], [11.4, 13.7], [18.8, 13.6], [18.8, -13.8]] as const) parts.colliders.push({ shape: 'cylinder', x: room.x + s * x, y: 0, z: room.z + z, hx: 0.42, hz: 0, height: 0.8 });
  }
  solid(0, BAR.z - room.z, BAR.hw + 0.1, 0.45, 1.1);
  solid(0, BAR.z - room.z - 2.75, BAR.hw, 0.35, 4);
  for (const s of [-1, 1]) solid(s * (BAR.hw + 0.05), BAR.z - room.z - 1.4, 0.1, 1.4, 1.1);
  solid(3.15, 9.6, 0.5, 0.2, 1.9);
  parts.occluders.push({ x: BAR.x, z: BAR.z, yaw: 0, hx: BAR.hw, hz: 0.4 });
  return parts;
}
