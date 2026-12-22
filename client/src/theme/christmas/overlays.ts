import { createRng } from '@commit-city/shared';
import type { BufferGeometry } from 'three';
import { GeoBuilder, MODE } from '../../gfx/geo';
import { LIGHT, PALETTE as P } from '../../gfx/palette';
import type { HomeFeatures, HomeKind, Vec3 } from '../../world/homes';

const SNOW = { mode: MODE.bare } as const;

export function wreath(b: GeoBuilder, x: number, y: number, z: number, r: number, mode: number = MODE.decoration) {
  b.torus(r, r * 0.34, x, y, z, P.pineLight, { mode }, 11, 5);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    b.octa(r * 0.15, x + Math.cos(a) * r, y + Math.sin(a) * r, z + r * 0.32, i % 2 ? P.gold : P.red, { mode });
  }
  for (const s of [-1, 1]) {
    b.boxAt(r * 0.55, r * 0.32, r * 0.2, x + s * r * 0.3, y - r * 0.92, z + r * 0.35, P.red, { mode, rot: [0, 0, s * 0.45] });
    b.boxAt(r * 0.2, r * 0.6, r * 0.1, x + s * r * 0.16, y - r * 1.3, z + r * 0.3, P.red, { mode, rot: [0, 0, s * 0.25] });
  }
}

/** Bulbs along a sagging wire. Used on eaves, between lamps and up to the big tree. */
export function lightString(b: GeoBuilder, from: Vec3, to: Vec3, o: { spacing: number; sag: number; size: number; glow: number; wire?: boolean; round?: boolean; color?: (i: number) => string }) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const length = Math.hypot(dx, dy, dz);
  const n = Math.max(1, Math.round(length / o.spacing));
  const at = (t: number): Vec3 => [from[0] + dx * t, from[1] + dy * t - Math.sin(Math.PI * t) * o.sag, from[2] + dz * t];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.5) / n);
    const color = o.color ? o.color(i) : LIGHT.warm;
    const bulb = { mode: MODE.bulb, glow: o.glow, id: b.newId() };
    if (o.round) {
      // The fat teardrop bulbs everyone's gran had.
      b.cone(o.size * 0.8, o.size * 1.9, 6, x, y - o.size * 1.3, z, color, { ...bulb, rot: [Math.PI, 0, 0] });
      b.cone(o.size * 0.8, o.size * 0.7, 6, x, y - o.size * 0.02, z, color, { ...bulb, rot: [0, 0, 0] });
    }
    else b.octa(o.size, x, y - o.size, z, color, bulb);
  }
  if (!o.wire) return;
  const parts = o.sag > 0.1 ? 8 : 1;
  for (let i = 0; i < parts; i++) {
    const p = at(i / parts);
    const q = at((i + 1) / parts);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const yaw = Math.atan2(-(q[2] - p[2]), q[0] - p[0]);
    const pitch = Math.asin((q[1] - p[1]) / len);
    b.group([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], yaw, () => {
      b.boxAt(len, 0.022, 0.022, 0, 0, 0, P.coal, { mode: MODE.bare, rot: [0, 0, pitch] });
    });
  }
}

/** Settled snow, icicles, eaves lights and a wreath for any home, worked out from its features. */
export function homeOverlay(kind: HomeKind, f: HomeFeatures, detail: 'near' | 'far'): BufferGeometry | null {
  if (f.roofs.length === 0 && f.eaves.length === 0) return null;
  const b = new GeoBuilder();
  const near = detail === 'near';
  const rng = createRng(kind.length * 97);

  for (const r of f.roofs) {
    if (r.kind === 'gable') {
      b.group([r.x, 0, r.z], r.yaw, () => {
        const depth = r.d - 0.12;
        const thick = Math.min(0.26, r.w * 0.05 + 0.04);
        b.gableRoof(r.w, r.h, depth, r.y, 0, thick, r.overhang - 0.06, P.snow, SNOW, r.thickness);
        const slope = Math.atan2(r.h, r.w / 2);
        const run = Math.hypot(r.w / 2, r.h) + r.overhang - 0.06;
        const lift = r.thickness + thick / 2;
        const ridge = r.y + r.h + lift / Math.cos(slope);
        b.add(roundBar(thick * 0.62, depth), 0, ridge - thick * 0.25, 0, P.snow, SNOW);
        if (!near) return;
        for (const s of [-1, 1]) {
          const ex = s * (Math.cos(slope) * run + Math.sin(slope) * lift);
          const ey = r.y + r.h - Math.sin(slope) * run + Math.cos(slope) * lift;
          // Heavy, rounded lip along the gutter.
          b.add(roundBar(thick * 0.58, depth), ex, ey, 0, P.snow, SNOW);
          const lumps = Math.floor(depth / 0.8);
          for (let i = 0; i < lumps; i++) {
            const z = -depth / 2 + 0.4 + ((i + rng.range(0.1, 0.9)) / lumps) * (depth - 0.8);
            b.ball(thick * rng.range(0.65, 0.95), ex, ey - 0.03, z, P.snow, SNOW, [0.9, 0.85, rng.range(1.3, 2.4)], 7);
          }
          const icicles = Math.floor(depth / 0.55);
          for (let i = 0; i < icicles; i++) {
            if (rng.chance(0.4)) continue;
            const h = rng.range(0.14, 0.42);
            const z = -depth / 2 + 0.3 + (i / icicles) * (depth - 0.6);
            b.cone(0.035, h, 4, ex - s * 0.03, ey - thick * 0.45 - h / 2, z, '#c9defc', { mode: MODE.bare, rot: [Math.PI, 0, 0] });
          }
        }
      });
    } else if (r.kind === 'cone') {
      b.cone(r.r * 0.86, r.h * 0.86, near ? r.seg : 8, 0, r.y + r.h * 0.25, 0, P.snow, SNOW);
      if (near) {
        for (let i = 0; i < r.seg; i++) {
          const a = (i / r.seg) * Math.PI * 2 + 0.2;
          const d = r.r * rng.range(0.78, 0.9);
          b.ball(rng.range(0.24, 0.42), Math.sin(a) * d, r.y + r.h * 0.24, Math.cos(a) * d, P.snow, SNOW, [1.3, 0.5, 1.3], 7);
        }
      }
    } else {
      b.box(r.w - 0.1, 0.24, r.d - 0.1, r.x, r.y, r.z, P.snow, SNOW);
      if (near && r.w > 6) {
        for (let i = 0; i < 5; i++) {
          b.ball(rng.range(0.6, 1.2), r.x + rng.range(-0.4, 0.4) * r.w, r.y + 0.2, r.z + rng.range(-0.38, 0.38) * r.d, P.snow, SNOW, [1.4, 0.25, 1.2], 8);
        }
      }
    }
  }

  const tall = kind === 'towerCrown' || kind === 'towerBase' || kind === 'apartment';
  for (const [from, to] of f.eaves) {
    lightString(b, from, to, { spacing: near ? (tall ? 0.6 : 0.42) : tall ? 1.1 : 0.85, sag: 0, size: near ? (tall ? 0.085 : 0.06) : 0.09, glow: 3.4 });
  }
  if (near) for (const d of f.doors) wreath(b, d.x, d.y, d.z, d.r);
  const door = f.doors[0];
  if (door && kind !== 'mudHut' && kind !== 'towerBase') {
    // Light-up plastic candles either side of the step, straight out of a 1985 front garden.
    const out = kind === 'largeHouse' ? 6.1 : door.z + 2.4;
    for (const s of [-1, 1]) {
      const x = door.x + s * 1.75;
      const lit = { mode: MODE.bulb, glow: 0.95 };
      b.cyl(0.2, 0.24, 0.2, 10, x, 0, out, P.gold, { mode: MODE.decoration });
      b.cyl(0.15, 0.16, 0.95, 10, x, 0.2, out, '#ff3b3b', { mode: MODE.decoration });
      b.cone(0.1, 0.34, 8, x, 1.17, out, LIGHT.bulbGold, { ...lit, glow: 2.6, id: b.newId() });
      if (near) for (let i = 0; i < 3; i++) b.torus(0.155, 0.025, x, 0.4 + i * 0.26, out, P.cream, { mode: MODE.decoration, rot: [Math.PI / 2, 0, 0] }, 10, 4);
    }
  }
  return b.build();
}

function roundBar(radius: number, length: number) {
  const b = new GeoBuilder();
  b.cyl(radius, radius, length, 8, 0, 0, 0, P.snow, { rot: [Math.PI / 2, 0, 0], smooth: true });
  return b.build();
}

/** Garland wound round the post, a bow, and a cap of snow. */
export function lampOverlay(): BufferGeometry {
  const b = new GeoBuilder();
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = i * 0.95;
    b.ico(0.1, 0, Math.sin(a) * 0.09, 0.75 + (i / n) * 2.5, Math.cos(a) * 0.09, i % 2 ? P.pineLight : P.pine, { mode: MODE.bare });
    if (i % 2 === 0) b.octa(0.045, Math.sin(a) * 0.19, 0.78 + (i / n) * 2.5, Math.cos(a) * 0.19, LIGHT.warm, { mode: MODE.bulb, glow: 3, id: b.newId() });
  }
  for (const s of [-1, 1]) {
    b.boxAt(0.27, 0.17, 0.09, s * 0.15, 3.22, 0.13, P.red, { mode: MODE.bare, rot: [0, 0, s * 0.42] });
    b.boxAt(0.1, 0.36, 0.05, s * 0.08, 2.97, 0.13, P.red, { mode: MODE.bare, rot: [0, 0, s * 0.25] });
  }
  b.ball(0.24, 0, 4.4, 0, P.snow, SNOW, [1.1, 0.6, 1.1], 8);
  b.ball(0.3, 0, 0.32, 0, P.snow, SNOW, [1.5, 0.45, 1.4], 8);
  return b.build();
}
