import { createRng } from '@commit-city/shared';
import type { BufferGeometry } from 'three';
import { GeoBuilder, MODE } from '../../gfx/geo';
import { LIGHT, PALETTE as P } from '../../gfx/palette';
import { branchTier } from '../../world/props';
import { lightString, wreath } from './overlays';

export const BIG_TREE = { height: 27, trunkRadius: 1.1, plinthRadius: 5.6 };

const TIERS = 9;
const BULB_COLORS = [LIGHT.warm, LIGHT.warm, LIGHT.warm, LIGHT.bulbGold, LIGHT.bulbRed, LIGHT.bulbGreen, LIGHT.bulbBlue];
const BAUBLES = [P.red, P.gold, '#e8edff', P.red, P.blue, P.gold];

/** The landmark. One geometry, so the whole tree with a thousand bulbs is a single draw call. */
export function bigTree(detail: 'near' | 'far'): BufferGeometry {
  const near = detail === 'near';
  const b = new GeoBuilder();
  const rng = createRng(2412);

  // Stone plinth with a snowy lip.
  b.cyl(BIG_TREE.plinthRadius, BIG_TREE.plinthRadius + 0.2, 0.55, 24, 0, 0, 0, P.stone, { mode: MODE.bare });
  b.cyl(BIG_TREE.plinthRadius - 0.1, BIG_TREE.plinthRadius + 0.12, 0.22, 24, 0, 0.5, 0, P.snow, { mode: MODE.bare });
  b.cyl(BIG_TREE.plinthRadius - 0.9, BIG_TREE.plinthRadius - 0.7, 0.45, 20, 0, 0.6, 0, P.snowShade, { mode: MODE.bare });
  b.cyl(0.6, BIG_TREE.trunkRadius, 5, 10, 0, 0.6, 0, P.woodDark, { mode: MODE.bare });

  for (let i = 0; i < TIERS; i++) {
    const t = i / TIERS;
    const radius = 7 * Math.pow(1 - t, 0.86) + 0.55;
    const height = 5.6 - t * 2.4;
    const y = 2.7 + t * 23;
    const points = Math.round((near ? 17 : 10) - t * 7);
    const droop = 0.85 * (1 - t * 0.55);
    const turn = i * 0.7;
    b.add(branchTier(radius, height, points, droop, 900 + i, 0.2), 0, y, 0, P.pine, { mode: MODE.bare, rot: [0, turn, 0] });
    if (near && i < TIERS - 1) {
      // A second, smaller skirt fills the gap between tiers.
      b.add(branchTier(radius * 0.84, height * 0.8, points - 2, droop * 0.8, 950 + i, 0.08), 0, y + 1.15, 0, P.pine, { mode: MODE.bare, rot: [0, turn + 0.4, 0] });
    }

    // Rows of bulbs that follow the boughs: one at the rim, two further up.
    const rows: [number, number, number][] = [[0.86, -droop * 0.1, 0.5], [0.69, height * 0.27, 0.62], [0.54, height * 0.42, 0.8]];
    rows.forEach(([rf, dy, gap], row) => {
      if (!near && row === 2) return;
      const r = radius * rf;
      const n = Math.max(5, Math.floor((Math.PI * 2 * r) / (near ? gap : gap * 2)));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + row * 0.4 + i;
        const wave = Math.sin(a * 6 + row) * 0.16;
        const at = [Math.sin(a) * (r + 0.14), y + dy + wave, Math.cos(a) * (r + 0.14), rng.pick(BULB_COLORS), { mode: MODE.bulb, glow: 4, id: b.newId() }] as const;
        // Round bulbs only where people can stand next to them.
        if (near && i < 3) b.ico(0.09, 0, ...at);
        else b.octa(near ? 0.1 : 0.13, ...at);
      }
    });
    if (near) {
      const n = Math.max(3, Math.round(radius * 2.1));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i * 1.3;
        const size = rng.range(0.2, 0.33);
        const r = radius * 0.97;
        const color = BAUBLES[(k + i) % BAUBLES.length]!;
        b.ball(size, Math.sin(a) * r, y - droop * 0.75 - size, Math.cos(a) * r, color, { mode: MODE.lamp, glow: 0.22 }, undefined, 7);
        b.cyl(0.05, 0.05, 0.08, 6, Math.sin(a) * r, y - droop * 0.75 - 0.03, Math.cos(a) * r, P.gold, { mode: MODE.bare });
      }
    }
  }

  star(b, 0, BIG_TREE.height + 1.7, 0, 1.45);
  return b.build();
}

function star(b: GeoBuilder, x: number, y: number, z: number, r: number) {
  const glow = { mode: MODE.lamp, glow: 3.6 };
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.42;
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  const d = r * 0.26;
  for (const yaw of [0, Math.PI / 2]) {
    b.group([x, y, z], yaw, () => {
      for (let i = 0; i < 10; i++) {
        const p = pts[i]!;
        const q = pts[(i + 1) % 10]!;
        b.tris([0, 0, d, p[0], p[1], 0, q[0], q[1], 0], '#ffd27a', glow);
        b.tris([0, 0, -d, q[0], q[1], 0, p[0], p[1], 0], '#ffd27a', glow);
      }
    });
  }
}

export function marketStall(detail: 'near' | 'far', goods: number): BufferGeometry {
  const near = detail === 'near';
  const b = new GeoBuilder();
  const rng = createRng(60 + goods);
  const w = 3.5;
  for (const sx of [-1, 1]) {
    b.box(0.12, 2.35, 0.12, sx * (w / 2 - 0.08), 0, 1, P.woodDark);
    b.box(0.12, 2.75, 0.12, sx * (w / 2 - 0.08), 0, -1, P.woodDark);
  }
  b.box(w, 2.5, 0.08, 0, 0, -1.05, P.wood, { mode: MODE.bare });
  b.box(w - 0.1, 0.95, 0.1, 0, 0, 0.98, P.logLight, { mode: MODE.bare });
  b.box(w + 0.25, 0.09, 1, 0, 0.95, 0.75, P.logEnd, { mode: MODE.bare });
  for (const s of [-1, 1]) b.box(0.07, 0.95, 1.9, s * (w / 2 - 0.06), 0, 0, P.wood, { mode: MODE.bare });

  // Striped awning with a scalloped edge. White stripes stay white; the others take the stall's tint.
  const stripes = 8;
  const sw = (w + 0.7) / stripes;
  const pitch = 0.3;
  for (let i = 0; i < stripes; i++) {
    const x = -(w + 0.7) / 2 + (i + 0.5) * sw;
    const painted = i % 2 === 0;
    const color = painted ? '#ffffff' : P.cream;
    const o = { tint: painted ? 1 : 0, mode: MODE.bare };
    b.boxAt(sw, 0.07, 2.9, x, 2.72, 0.12, color, { ...o, rot: [pitch, 0, 0] });
    b.boxAt(sw * 0.98, 0.26, 0.05, x, 2.2, 1.5, color, o);
    if (near) b.cyl(sw * 0.49, sw * 0.49, 0.05, 8, x, 2.08, 1.5, color, { ...o, rot: [Math.PI / 2, 0, 0] });
  }
  // Snow resting on the back of the awning.
  b.boxAt(w + 0.5, 0.16, 1.7, 0, 2.99, -0.42, P.snow, { mode: MODE.bare, rot: [pitch, 0, 0] });
  if (near) for (let i = 0; i < 7; i++) {
    b.ball(rng.range(0.2, 0.32), -1.7 + i * 0.57, 2.76, 0.42 + rng.range(-0.1, 0.12), P.snow, { mode: MODE.bare }, [1.4, 0.4, 1], 7);
  }

  // Warm bulb under the roof lights the goods.
  b.ball(0.13, 0, 2.2, 0.2, LIGHT.warm, { mode: MODE.lamp, glow: 4 }, undefined, 8);
  b.box(0.02, 0.4, 0.02, 0, 2.3, 0.2, P.coal, { mode: MODE.bare });
  b.boxAt(w - 0.2, 1.3, 0.03, 0, 1.75, -0.99, '#ff9b4a', { mode: MODE.lamp, glow: 0.42 });
  lightString(b, [-(w + 0.7) / 2, 2.02, 1.56], [(w + 0.7) / 2, 2.02, 1.56], { spacing: near ? 0.3 : 0.7, sag: 0.02, size: near ? 0.05 : 0.08, glow: 3.4 });

  if (near) {
    const shelf = (y: number) => b.box(w - 0.3, 0.05, 0.3, 0, y, -0.82, P.logEnd, { mode: MODE.bare });
    shelf(1.45);
    shelf(1.9);
    const palette = [P.red, P.gold, P.green, P.cream, P.blue];
    for (let i = 0; i < 9; i++) {
      const x = -1.35 + i * 0.335;
      const c = palette[(i + goods) % 5]!;
      if (goods === 0) {
        // Toys and boxes.
        b.box(0.2, rng.range(0.16, 0.3), 0.2, x, 1.5, -0.8, c, { mode: MODE.bare });
        b.box(0.25, rng.range(0.16, 0.28), 0.25, x, 1.04, 0.85, c, { mode: MODE.bare });
      } else if (goods === 1) {
        // Baubles in crates.
        b.ball(0.11, x, 1.15, 0.88, c, { mode: MODE.bare }, undefined, 8);
        b.ball(0.11, x + 0.1, 1.15, 0.6, palette[(i + 2) % 5]!, { mode: MODE.bare }, undefined, 8);
        b.ball(0.1, x, 1.6, -0.8, c, { mode: MODE.bare }, undefined, 8);
      } else {
        // Mugs, a steaming pot and gingerbread.
        b.cyl(0.075, 0.065, 0.16, 8, x, 1.5, -0.8, i % 2 ? P.red : P.cream, { mode: MODE.bare });
        if (i < 5) b.box(0.24, 0.05, 0.2, x, 1.04, 0.85, '#a5622f', { mode: MODE.bare });
      }
      b.box(0.18, 0.16, 0.18, x, 1.95, -0.8, palette[(i * 2 + goods) % 5]!, { mode: MODE.bare });
    }
    if (goods === 2) {
      b.cyl(0.3, 0.26, 0.4, 12, 1, 1.04, 0.75, P.brass, { mode: MODE.bare });
      b.cyl(0.31, 0.31, 0.04, 12, 1, 1.44, 0.75, P.woodDark, { mode: MODE.bare });
    }
    wreath(b, 0, 0.5, 1.08, 0.24, MODE.bare);
  }
  return b.build();
}

export function snowman(): BufferGeometry {
  const b = new GeoBuilder();
  const o = { mode: MODE.bare };
  b.ball(0.58, 0, 0.45, 0, P.snow, o, [1, 0.9, 1], 12);
  b.ball(0.42, 0, 1.16, 0, P.snow, o, undefined, 11);
  b.ball(0.3, 0, 1.72, 0, P.snow, o, undefined, 11);
  for (const s of [-1, 1]) {
    b.ball(0.035, s * 0.1, 1.79, 0.275, P.coal, o, undefined, 6);
    b.cyl(0.022, 0.03, 0.75, 5, s * 0.68, 1.32, 0.02, P.woodDark, { ...o, rot: [0, 0, -s * 1.05] });
    b.cyl(0.015, 0.02, 0.22, 4, s * 0.95, 1.55, 0.04, P.woodDark, { ...o, rot: [0, 0, -s * 0.3] });
  }
  b.cone(0.05, 0.3, 7, 0, 1.71, 0.42, P.carrot, { ...o, rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 5; i++) {
    const a = -0.55 + i * 0.275;
    b.ball(0.02, Math.sin(a) * 0.17, 1.62 - Math.cos(a) * 0.035, 0.262, P.coal, o, undefined, 5);
  }
  for (const y of [1, 1.16, 1.32]) b.ball(0.035, 0, y, 0.39 + (y - 1) * 0.02, P.coal, o, undefined, 6);
  b.torus(0.26, 0.085, 0, 1.47, 0, '#ffffff', { ...o, tint: 1, rot: [Math.PI / 2, 0, 0] }, 14, 7);
  b.boxAt(0.17, 0.5, 0.06, 0.17, 1.22, 0.38, '#ffffff', { ...o, tint: 1, rot: [-0.12, 0, 0.12] });
  b.cyl(0.36, 0.36, 0.05, 14, 0, 1.93, 0, P.coal, o);
  b.cyl(0.22, 0.24, 0.36, 14, 0, 1.96, 0, P.coal, o);
  b.cyl(0.245, 0.245, 0.09, 14, 0, 1.99, 0, '#ffffff', { ...o, tint: 1 });
  return b.build();
}

/** A present: the paper takes the tint, the ribbon stays gold or cream. */
export function giftBox(ribbon: string): BufferGeometry {
  const b = new GeoBuilder();
  const o = { mode: MODE.bare };
  b.box(0.8, 0.62, 0.8, 0, 0, 0, '#ffffff', { ...o, tint: 1 });
  b.box(0.86, 0.15, 0.86, 0, 0.56, 0, '#ffffff', { ...o, tint: 1 });
  b.box(0.15, 0.73, 0.88, 0, 0, 0, ribbon, o);
  b.box(0.88, 0.73, 0.15, 0, 0, 0, ribbon, o);
  for (const s of [-1, 1]) {
    b.torus(0.12, 0.04, s * 0.13, 0.82, 0, ribbon, { ...o, rot: [0, 0, s * 0.5] }, 7, 4);
    b.torus(0.12, 0.04, 0, 0.82, s * 0.13, ribbon, { ...o, rot: [s * 0.5, Math.PI / 2, 0] }, 7, 4);
  }
  return b.build();
}

/** Timber arch at each way into the square. Local +Z faces out along the avenue. */
export function gateArch(detail: 'near' | 'far'): BufferGeometry {
  const near = detail === 'near';
  const b = new GeoBuilder();
  const span = 4.6;
  const o = { mode: MODE.bare };
  for (const s of [-1, 1]) {
    b.box(0.75, 0.5, 0.75, s * span, 0, 0, P.stone);
    b.box(0.32, 4.4, 0.32, s * span, 0.4, 0, P.woodDark, o);
    b.ball(0.32, s * span, 0.55, 0, P.snow, o, [1.5, 0.4, 1.5], 8);
  }
  const n = 14;
  const at = (i: number, r: number): [number, number] => {
    const a = Math.PI - (i / n) * Math.PI;
    return [Math.cos(a) * r, 4.6 + Math.sin(a) * r * 0.42];
  };
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(i, span);
    const [x1, y1] = at(i + 1, span);
    const len = Math.hypot(x1 - x0, y1 - y0) + 0.1;
    const rot: [number, number, number] = [0, 0, Math.atan2(y1 - y0, x1 - x0)];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    b.boxAt(len, 0.3, 0.34, mx, my, 0, P.wood, { ...o, rot });
    b.boxAt(len, 0.13, 0.42, mx, my + 0.2, 0, P.snow, { ...o, rot });
    if (near) for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3;
      const gx = x0 + (x1 - x0) * t;
      const gy = y0 + (y1 - y0) * t - 0.16;
      for (const s of [-1, 1]) b.ico(0.17, 0, gx, gy, s * 0.17, k % 2 ? P.pineLight : P.pine, o);
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k < (near ? 2 : 1); k++) {
        const t = near ? 0.25 + k * 0.5 : 0.5;
        b.octa(near ? 0.075 : 0.1, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 0.14, s * 0.33, LIGHT.warm, { mode: MODE.bulb, glow: 3.6, id: b.newId() });
      }
    }
  }
  star(b, 0, 4.6 + span * 0.42 + 0.65, 0, 0.5);
  if (near) {
    for (const s of [-1, 1]) {
      wreath(b, s * span, 3.5, 0.24, 0.36, MODE.bare);
      b.group([0, 0, 0], Math.PI, () => wreath(b, s * span, 3.5, 0.24, 0.36, MODE.bare));
    }
  }
  return b.build();
}

export function snowDrift(seed: number): BufferGeometry {
  const b = new GeoBuilder();
  const rng = createRng(seed);
  for (let i = 0; i < 3; i++) {
    b.ball(rng.range(0.45, 0.8), (i - 1) * 0.65 + rng.range(-0.1, 0.1), -0.06, rng.range(-0.15, 0.15), P.snow, { mode: MODE.bare }, [1.35, rng.range(0.32, 0.5), 0.85], 9);
  }
  return b.build();
}
