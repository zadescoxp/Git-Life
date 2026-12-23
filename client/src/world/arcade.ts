import type { BufferGeometry } from 'three';
import { AREA } from '../casino/print';
import { GeoBuilder, MODE, type PartOptions } from '../gfx/geo';
import { PALETTE as P } from '../gfx/palette';
import { panel } from './interior';

const bare: PartOptions = { mode: MODE.bare };
const chrome: PartOptions = { mode: MODE.chrome };
const lampOf = (glow: number): PartOptions => ({ mode: MODE.lamp, glow });

/** The middle of the glass, how big it is, and how far it leans back. */
export const SCREEN_AT = { y: 1.55, z: 0.12, w: 0.72, h: 0.9, lean: 0.12 } as const;
const HALF = 0.46;

/** The side of an arcade cabinet, as [depth, height] going round from the back at the floor. */
const OUTLINE: [number, number][] = [[-0.62, 0], [0.24, 0], [0.24, 0.86], [0.46, 0.98], [0.46, 1.06], [0.17, 1.08], [0.08, 2.02], [0.34, 2.12], [0.34, 2.42], [-0.62, 2.42]];

/** An upright cabinet: side panels with a T-shaped edge, a hood with the name in it, and a control deck. */
export function arcadeCabinet(): BufferGeometry {
  const b = new GeoBuilder();
  const paint: PartOptions = { mode: MODE.paint, tint: 1 };
  const middle: [number, number] = [-0.25, 1.1];
  for (const s of [-1, 1]) {
    const [inner, outer] = [s * HALF, s * (HALF + 0.045)];
    OUTLINE.forEach((p, i) => {
      const q = OUTLINE[(i + 1) % OUTLINE.length]!;
      const face = (x: number, flip: boolean) => b.tris(flip ? [x, middle[1], middle[0], x, q[1], q[0], x, p[1], p[0]] : [x, middle[1], middle[0], x, p[1], p[0], x, q[1], q[0]], P.coal, bare);
      face(outer, s > 0);
      face(inner, s < 0);
      // The bright plastic edge.
      const [dz, dy] = [q[0] - p[0], q[1] - p[1]];
      b.boxAt(0.055, 0.03, Math.hypot(dz, dy) + 0.02, (inner + outer) / 2, (p[1] + q[1]) / 2, (p[0] + q[0]) / 2, '#ffffff', { ...paint, rot: [-Math.atan2(dy, dz), 0, 0] });
    });
  }
  const w = HALF * 2;
  // Front and back, with a coin door.
  b.box(w, 0.88, 0.04, 0, 0, 0.2, '#ffffff', paint);
  b.box(w, 2.42, 0.04, 0, 0, -0.6, P.coal, bare);
  b.box(w, 0.04, 0.96, 0, 2.38, -0.14, P.coal, bare);
  b.box(0.44, 0.44, 0.03, 0, 0.16, 0.235, P.metal, bare);
  for (const s of [-1, 1]) {
    b.box(0.13, 0.16, 0.03, s * 0.11, 0.38, 0.25, P.trim, chrome);
    b.box(0.022, 0.08, 0.02, s * 0.11, 0.42, 0.268, s < 0 ? '#ff4b3e' : '#ffe04a', lampOf(2.2));
  }
  // Behind the glass, and the shade above it.
  const { y, z, h, lean } = SCREEN_AT;
  b.boxAt(w, h + 0.16, 0.05, 0, y, z - 0.06, P.coal, { ...bare, rot: [-lean, 0, 0] });
  b.boxAt(w, 0.03, 0.34, 0, 2.05, 0.18, P.coal, { ...bare, rot: [-0.36, 0, 0] });
  b.box(w, 0.32, 0.03, 0, 2.1, 0.3, P.coal, bare);
  // The deck, with a stick on the left and three buttons on the right.
  b.boxAt(w, 0.05, 0.34, 0, 1.03, 0.31, P.coal, { ...bare, rot: [0.08, 0, 0] });
  b.boxAt(w - 0.04, 0.012, 0.28, 0, 1.06, 0.315, '#ffffff', { ...paint, rot: [0.08, 0, 0] });
  b.cyl(0.055, 0.06, 0.02, 12, -0.28, 1.05, 0.38, P.trim, chrome);
  b.cyl(0.012, 0.012, 0.08, 6, -0.28, 1.06, 0.38, P.trim, chrome);
  b.ball(0.036, -0.28, 1.155, 0.38, P.red, lampOf(0.6), undefined, 10);
  for (const [x, dz, c] of [[0.06, 0.02, '#ffe04a'], [0.18, -0.02, '#ff5a9a'], [0.3, 0.02, '#3fd0d8']] as const) {
    b.cyl(0.046, 0.05, 0.02, 12, x, 1.055, 0.32 + dz, P.trim, bare);
    b.cyl(0.035, 0.038, 0.035, 12, x, 1.06, 0.32 + dz, c, lampOf(1.4));
  }
  return b.build();
}

/** The name in the hood and a picture down each side, for one game. */
export const cabinetPrints = (game: number): BufferGeometry[] => [
  panel(AREA.marquee[game]!, HALF * 2 - 0.06, 0, 2.26, 0.322),
  ...[-1, 1].map((s) => panel(AREA.side[game]!, 0.78, s * (HALF + 0.05), 0.72, -0.2, (s * Math.PI) / 2)),
];
