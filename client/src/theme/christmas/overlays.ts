import type { BufferGeometry } from 'three';
import { GeoBuilder, MODE } from '../../gfx/geo';
import { LIGHT, PALETTE as P } from '../../gfx/palette';

type Vec3 = [number, number, number];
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
