import type { BufferGeometry } from 'three';
import { GeoBuilder, MODE } from '../gfx/geo';
import { PALETTE as P } from '../gfx/palette';
import type { PropKind } from './catalog';

const o = { mode: MODE.bare };
const paint = { mode: MODE.bare, tint: 1 };
const INK = P.coal;
const facing: [number, number, number] = [Math.PI / 2, 0, 0];

/** A flat shape stuck on the front (+Z) or, with `yaw`, on any side. */
function patch(b: GeoBuilder, points: [number, number][], z: number, color: string, yaw = 0) {
  b.group([0, 0, 0], yaw, () => {
    const [a, ...rest] = points as [[number, number], ...[number, number][]];
    for (let i = 0; i < rest.length - 1; i++) b.tris([a[0], a[1], z, rest[i]![0], rest[i]![1], z, rest[i + 1]![0], rest[i + 1]![1], z], color, o);
  });
}
const rect = (x: number, y: number, w: number, h: number): [number, number][] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];

function gift(b: GeoBuilder, ribbon: string, loud: boolean) {
  b.boxAt(0.8, 0.6, 0.8, 0, -0.06, 0, '#ffffff', paint);
  b.boxAt(0.87, 0.16, 0.87, 0, 0.26, 0, '#ffffff', paint);
  b.boxAt(0.15, 0.71, 0.885, 0, -0.005, 0, ribbon, o);
  b.boxAt(0.885, 0.71, 0.15, 0, -0.005, 0, ribbon, o);
  // Wrapping paper from a 1988 catalogue: loose shapes, or fat diagonal stripes.
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    for (const s of [-1, 1]) {
      if (loud) {
        patch(b, [[s * 0.24 - 0.07, -0.28], [s * 0.24 + 0.07, -0.26], [s * 0.24 + 0.01, -0.14]], 0.404, '#ffe04a', yaw);
        patch(b, rect(s * 0.22, 0.03, 0.05, 0.16), 0.404, '#1c1838', yaw);
        patch(b, rect(s * 0.31, -0.06, 0.07, 0.07), 0.404, '#3fd0d8', yaw);
        patch(b, [[s * 0.15, 0.1], [s * 0.2, 0.15], [s * 0.15, 0.16]], 0.404, '#ff7fae', yaw);
      } else {
        for (const x of [0.13, 0.25]) patch(b, [[s * x, -0.35], [s * x + 0.055, -0.35], [s * x + 0.115, 0.175], [s * x + 0.06, 0.175]], 0.404, P.cream, yaw);
      }
    }
  }
  for (const s of [-1, 1]) {
    b.torus(0.12, 0.042, s * 0.13, 0.43, 0, ribbon, { ...o, rot: [0, 0, s * 0.5] }, 8, 4);
    b.torus(0.12, 0.042, 0, 0.43, s * 0.13, ribbon, { ...o, rot: [s * 0.5, Math.PI / 2, 0] }, 8, 4);
  }
  b.ico(0.07, 0, 0, 0.38, 0, ribbon, o);
}

/** Centred on the middle of the physics shape. No real brands: these are what the toys felt like. */
export const BUILD_PROP: Record<PropKind, (b: GeoBuilder) => void> = {
  giftGold: (b) => gift(b, P.gold, true),
  giftCream: (b) => gift(b, P.cream, false),

  boombox(b) {
    b.boxAt(0.72, 0.36, 0.2, 0, -0.02, 0, '#ffffff', paint);
    b.boxAt(0.74, 0.05, 0.215, 0, 0.13, 0, INK, o);
    for (const s of [-1, 1]) {
      b.cyl(0.125, 0.125, 0.03, 16, s * 0.225, -0.05, 0.105, '#e8edf7', { ...o, rot: facing });
      b.cyl(0.105, 0.105, 0.035, 16, s * 0.225, -0.05, 0.107, INK, { ...o, rot: facing });
      b.cyl(0.045, 0.03, 0.04, 10, s * 0.225, -0.05, 0.112, '#ffc233', { ...o, rot: facing });
      b.boxAt(0.035, 0.12, 0.05, s * 0.3, 0.2, 0, INK, o);
    }
    b.boxAt(0.63, 0.035, 0.05, 0, 0.26, 0, INK, o);
    b.boxAt(0.17, 0.12, 0.02, 0, -0.03, 0.105, INK, o);
    b.boxAt(0.12, 0.055, 0.02, 0, -0.03, 0.112, '#3fd0d8', { mode: MODE.lamp, glow: 0.8 });
    for (let i = 0; i < 5; i++) b.boxAt(0.028, 0.03, 0.03, -0.075 + i * 0.0375, -0.14, 0.105, i === 0 ? P.red : '#e8edf7', o);
    for (let i = 0; i < 6; i++) b.boxAt(0.025, 0.012 + (i % 3) * 0.012, 0.01, -0.07 + i * 0.028, 0.13, 0.11, i > 3 ? P.red : '#7dff8a', { mode: MODE.lamp, glow: 1.2 });
    b.cyl(0.006, 0.008, 0.4, 5, 0.38, 0.32, -0.06, '#e8edf7', { ...o, rot: [0, 0, -0.4] });
  },

  cassette(b) {
    b.boxAt(0.34, 0.22, 0.05, 0, 0, 0, '#ffffff', paint);
    for (const z of [0.027, -0.027]) {
      const yaw = z < 0 ? Math.PI : 0;
      patch(b, rect(0, 0.025, 0.29, 0.13), 0.027, P.cream, yaw);
      patch(b, rect(0, 0.055, 0.29, 0.022), 0.028, '#ff8a3d', yaw);
      patch(b, rect(0, 0.03, 0.29, 0.022), 0.028, '#e8527a', yaw);
      patch(b, rect(0, -0.005, 0.18, 0.05), 0.029, INK, yaw);
      patch(b, [[-0.09, -0.11], [0.09, -0.11], [0.075, -0.06], [-0.075, -0.06]], 0.03, INK, yaw);
      for (const s of [-1, 1]) b.cyl(0.02, 0.02, 0.006, 6, s * 0.055, -0.005, z * 1.15, '#ffffff', { ...o, rot: facing });
    }
  },

  tape(b) {
    b.boxAt(0.42, 0.24, 0.075, 0, 0, 0, INK, o);
    patch(b, rect(0, 0.01, 0.34, 0.15), 0.039, '#ffffff', 0);
    patch(b, rect(0, 0.055, 0.34, 0.02), 0.04, P.red);
    patch(b, rect(0, 0.03, 0.34, 0.02), 0.04, '#ffc233');
    patch(b, rect(0, 0.005, 0.34, 0.02), 0.04, '#3a78e8');
    for (const s of [-1, 1]) b.cyl(0.034, 0.034, 0.006, 12, s * 0.11, 0, -0.04, '#e8edf7', { ...o, rot: facing });
    b.boxAt(0.43, 0.03, 0.08, 0, 0.115, 0, '#3a3560', o);
  },

  handheld(b) {
    b.boxAt(0.25, 0.38, 0.06, 0, 0, 0, '#ffffff', paint);
    b.boxAt(0.21, 0.16, 0.02, 0, 0.085, 0.026, INK, o);
    b.boxAt(0.15, 0.115, 0.02, 0, 0.085, 0.03, '#a8d65c', { mode: MODE.lamp, glow: 0.7 });
    // An invader made of eleven blocks.
    for (const [x, y] of [[0, 2], [-1, 1], [0, 1], [1, 1], [-2, 0], [-1, 0], [1, 0], [2, 0], [-1, -1], [1, -1], [0, 0]] as const) patch(b, rect(x * 0.015, 0.08 + y * 0.015, 0.015, 0.015), 0.042, '#24401c');
    for (const s of [-1, 1]) b.cyl(0.036, 0.036, 0.03, 12, s * 0.07, -0.08, 0.035, s > 0 ? P.red : '#fff6e4', { ...o, rot: facing });
    for (let i = 0; i < 3; i++) b.boxAt(0.07, 0.01, 0.01, 0, -0.14 - i * 0.017, 0.031, INK, o);
  },

  joystick(b) {
    b.boxAt(0.29, 0.11, 0.29, 0, -0.095, 0, INK, o);
    b.boxAt(0.25, 0.012, 0.25, 0, -0.037, 0, '#ff8a3d', o);
    b.cone(0.07, 0.06, 10, 0, -0.035, 0, INK, o);
    b.cyl(0.018, 0.022, 0.17, 7, 0.012, 0.045, 0, '#e8edf7', { ...o, rot: [0, 0, -0.16] });
    b.ball(0.05, 0.03, 0.13, 0, P.red, o, undefined, 10);
    b.cyl(0.035, 0.035, 0.03, 10, -0.085, -0.04, 0.085, P.red, o);
  },

  camera(b) {
    b.boxAt(0.33, 0.2, 0.16, 0, -0.02, -0.02, '#ffffff', paint);
    b.boxAt(0.31, 0.07, 0.24, 0, -0.105, 0.01, INK, o);
    b.cyl(0.075, 0.085, 0.07, 14, 0.02, 0.01, 0.085, INK, { ...o, rot: facing });
    b.cyl(0.05, 0.05, 0.075, 12, 0.02, 0.01, 0.09, '#5fd0e8', { ...o, rot: facing });
    b.boxAt(0.08, 0.06, 0.06, -0.11, 0.11, 0.02, '#fff6d0', { mode: MODE.lamp, glow: 0.9 });
    b.boxAt(0.05, 0.035, 0.02, 0.12, 0.045, 0.065, INK, o);
    b.cyl(0.02, 0.02, 0.03, 8, 0.12, 0.075, 0, P.red, o);
    b.boxAt(0.2, 0.006, 0.14, 0, -0.1, 0.18, '#ffffff', o);
    b.boxAt(0.15, 0.008, 0.09, 0, -0.0985, 0.185, '#ff8a3d', o);
  },

  skate(b) {
    b.boxAt(0.14, 0.16, 0.33, 0, -0.01, 0, '#ffffff', o);
    b.boxAt(0.14, 0.2, 0.17, 0, 0.09, -0.08, '#ffffff', o);
    b.ball(0.075, 0, -0.02, 0.15, '#ffffff', o, [0.95, 0.95, 1], 9);
    b.boxAt(0.148, 0.05, 0.178, 0, 0.17, -0.08, '#ffffff', paint);
    b.boxAt(0.148, 0.03, 0.3, 0, 0.02, 0.01, '#ffffff', paint);
    b.boxAt(0.13, 0.03, 0.38, 0, -0.1, 0.01, INK, o);
    for (let i = 0; i < 4; i++) b.boxAt(0.09, 0.014, 0.016, 0, 0.09 - i * 0.018, 0.02 + i * 0.03, '#ffc233', o);
    for (const x of [-1, 1]) for (const z of [-0.11, 0.13]) b.cyl(0.045, 0.045, 0.045, 12, x * 0.065, -0.135, z, '#ff4f8b', { ...o, rot: [0, 0, Math.PI / 2] });
  },

  robot(b) {
    b.boxAt(0.3, 0.24, 0.2, 0, -0.03, 0, '#ffffff', paint);
    b.boxAt(0.2, 0.15, 0.17, 0, 0.17, 0, '#c9d6e8', o);
    b.boxAt(0.21, 0.13, 0.02, 0, -0.03, 0.102, INK, o);
    for (const s of [-1, 1]) {
      b.ball(0.027, s * 0.045, 0.185, 0.088, '#ffe04a', { mode: MODE.lamp, glow: 1.6 }, undefined, 8);
      b.cyl(0.025, 0.025, 0.2, 7, s * 0.185, -0.03, 0.03, '#c9d6e8', { ...o, rot: [0.5, 0, 0] });
      b.boxAt(0.05, 0.06, 0.07, s * 0.185, -0.12, 0.09, P.red, o);
      b.boxAt(0.1, 0.12, 0.15, s * 0.08, -0.21, 0.01, '#c9d6e8', o);
      b.cyl(0.024, 0.024, 0.012, 10, s * 0.05, -0.01, 0.114, s > 0 ? P.red : '#3fd0d8', { ...o, rot: facing });
    }
    for (let i = 0; i < 3; i++) b.boxAt(0.03, 0.025, 0.01, -0.05 + i * 0.05, -0.065, 0.114, '#ffc233', o);
    b.boxAt(0.1, 0.02, 0.01, 0, 0.13, 0.09, INK, o);
    b.cyl(0.006, 0.006, 0.07, 5, 0, 0.245, 0, INK, o);
    b.ball(0.022, 0, 0.32, 0, P.red, { mode: MODE.lamp, glow: 1.4 }, undefined, 7);
  },

  saucer(b) {
    b.cyl(0.13, 0.24, 0.055, 18, 0, -0.005, 0, '#ffffff', { ...paint, smooth: false });
    b.cyl(0.24, 0.1, 0.06, 18, 0, -0.065, 0, '#e8edf7', { mode: MODE.chrome });
    b.ball(0.11, 0, 0.045, 0, '#7fe8ff', o, [1, 0.85, 1], 12);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.ball(0.02, Math.sin(a) * 0.195, 0.022, Math.cos(a) * 0.195, i % 2 ? '#ffe04a' : '#ff5a4a', { mode: MODE.lamp, glow: 1.5 }, undefined, 6);
    }
  },

  ball(b) {
    b.ball(0.19, 0, 0, 0, '#ffffff', paint, undefined, 16);
    b.cyl(0.187, 0.187, 0.06, 18, 0, -0.03, 0, P.cream, o);
    b.cyl(0.1945, 0.1945, 0.05, 18, 0, -0.025, 0, P.cream, { ...o, smooth: true });
    for (const s of [-1, 1]) b.cyl(0.07, 0.09, 0.02, 12, 0, s * 0.176, 0, '#ffc233', { ...o, rot: [s > 0 ? 0 : Math.PI, 0, 0] });
  },

  bauble(b) {
    b.ball(0.42, 0, 0, 0, '#ffffff', { mode: MODE.chrome, tint: 1 }, undefined, 24);
    b.cyl(0.09, 0.1, 0.09, 10, 0, 0.39, 0, P.gold, o);
    b.torus(0.05, 0.013, 0, 0.52, 0, P.gold, o, 10, 5);
  },

  snowball: (b) => b.ico(0.1, 1, 0, 0, 0, P.snow, o),

  snowmanBase: (b) => b.ball(0.58, 0, 0.03, 0, P.snow, o, [1, 0.86, 1], 14),

  snowmanBody(b) {
    b.ball(0.42, 0, 0, 0, P.snow, o, [1, 0.92, 1], 13);
    for (const y of [-0.14, 0.02, 0.18]) b.ball(0.036, 0, y, 0.415 - Math.abs(y) * 0.28, INK, o, undefined, 6);
    for (const s of [-1, 1]) {
      b.cyl(0.022, 0.03, 0.7, 5, s * 0.64, 0.17, 0.02, P.woodDark, { ...o, rot: [0, 0, -s * 1.05] });
      b.cyl(0.015, 0.02, 0.22, 4, s * 0.9, 0.4, 0.04, P.woodDark, { ...o, rot: [0, 0, -s * 0.3] });
    }
    b.torus(0.27, 0.085, 0, 0.3, 0, '#ffffff', { ...paint, rot: [Math.PI / 2, 0, 0] }, 16, 7);
    b.boxAt(0.17, 0.46, 0.06, 0.17, 0.08, 0.37, '#ffffff', { ...paint, rot: [-0.12, 0, 0.12] });
    b.boxAt(0.172, 0.05, 0.062, 0.18, -0.07, 0.39, P.cream, { ...o, rot: [-0.12, 0, 0.12] });
  },

  snowmanHead(b) {
    b.ball(0.3, 0, -0.01, 0, P.snow, o, undefined, 13);
    b.cone(0.055, 0.32, 7, 0, -0.01, 0.42, P.carrot, { ...o, rot: [Math.PI / 2, 0, 0] });
    // Mirror shades, because it was that kind of decade.
    for (const s of [-1, 1]) {
      b.boxAt(0.17, 0.11, 0.04, s * 0.1, 0.085, 0.27, INK, { ...o, rot: [0, s * 0.3, 0] });
      b.boxAt(0.14, 0.03, 0.045, s * 0.1, 0.105, 0.273, '#ff4f8b', { ...o, rot: [0, s * 0.3, 0] });
      b.boxAt(0.02, 0.03, 0.26, s * 0.205, 0.11, 0.13, INK, { ...o, rot: [0, -s * 0.3, 0] });
    }
    for (let i = 0; i < 5; i++) {
      const a = -0.55 + i * 0.275;
      b.ball(0.02, Math.sin(a) * 0.17, -0.1 - Math.cos(a) * 0.035, 0.262, INK, o, undefined, 5);
    }
    b.cyl(0.36, 0.36, 0.05, 16, 0, 0.2, 0, INK, o);
    b.cyl(0.23, 0.24, 0.36, 16, 0, 0.23, 0, INK, o);
    b.cyl(0.246, 0.246, 0.09, 16, 0, 0.26, 0, '#ffffff', paint);
  },
};

export function buildProp(kind: PropKind): BufferGeometry {
  const b = new GeoBuilder();
  BUILD_PROP[kind](b);
  return b.build();
}

/** One flying scrap of snow or paper. */
export function buildScrap(paper: boolean): BufferGeometry {
  const b = new GeoBuilder();
  if (paper) b.boxAt(0.09, 0.055, 0.008, 0, 0, 0, '#ffffff', paint);
  else b.octa(0.05, 0, 0, 0, P.snow, o);
  return b.build();
}
