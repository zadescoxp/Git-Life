import { TorusGeometry, type BufferGeometry } from 'three';
import { GeoBuilder, MODE, type PartOptions } from '../gfx/geo';
import { PALETTE as P } from '../gfx/palette';
import { loft } from './architecture';

/**
 * Four cars nobody has ever sold. Each body is a skin pulled over cross-sections along its length,
 * so the paint has real curves to reflect the sky in. +Z is forwards.
 */
export const CAR_KINDS = ['wedge', 'roadster', 'tourer', 'limousine'] as const;
export type CarKind = (typeof CAR_KINDS)[number];

type Row = {
  /** Along the car, back to front. */
  z: number;
  /** Half width at the sill and at the shoulder. */
  sill: number;
  shoulder: number;
  /** Heights: underside, shoulder line, and the middle of the bonnet or boot. */
  floor: number;
  belt: number;
  top: number;
};
type Cabin = { z: number; half: number; base: number; roof: number; h: number }[];
type Spec = { length: number; width: number; body: Row[]; cabin: Cabin | null; wheels: { front: number; back: number; r: number; track: number; wide: number } };

const row = (z: number, sill: number, shoulder: number, floor: number, belt: number, top: number): Row => ({ z, sill, shoulder, floor, belt, top });

const CARS: Record<CarKind, Spec> = {
  // Folded paper from the poster above every bed in 1986.
  wedge: {
    length: 4.4, width: 2,
    body: [
      row(-2.2, 0.8, 0.88, 0.38, 0.86, 0.9), row(-2.1, 0.92, 0.97, 0.26, 0.92, 0.97), row(-1.35, 0.95, 1.0, 0.16, 0.9, 0.98), row(-0.4, 0.93, 0.96, 0.14, 0.8, 0.9),
      row(0.5, 0.92, 0.94, 0.14, 0.7, 0.78), row(1.3, 0.93, 0.96, 0.14, 0.6, 0.64), row(1.95, 0.88, 0.9, 0.16, 0.46, 0.48), row(2.2, 0.76, 0.78, 0.24, 0.34, 0.35),
    ],
    cabin: [{ z: -1.75, half: 0.7, base: 0.92, roof: 0.6, h: 0.98 }, { z: -0.75, half: 0.76, base: 0.88, roof: 0.56, h: 1.12 }, { z: -0.1, half: 0.78, base: 0.82, roof: 0.58, h: 1.13 }, { z: 1.05, half: 0.74, base: 0.64, roof: 0.6, h: 0.67 }],
    wheels: { front: 1.32, back: -1.32, r: 0.34, track: 0.86, wide: 0.28 },
  },
  // Long bonnet, no roof, wire wheels, sunglasses.
  roadster: {
    length: 4.5, width: 1.78,
    body: [
      row(-2.25, 0.5, 0.56, 0.42, 0.7, 0.72), row(-2.0, 0.68, 0.76, 0.28, 0.8, 0.88), row(-1.4, 0.76, 0.87, 0.2, 0.88, 0.95), row(-0.75, 0.76, 0.83, 0.18, 0.84, 0.86), row(0.0, 0.76, 0.81, 0.18, 0.82, 0.9),
      row(0.7, 0.76, 0.82, 0.18, 0.83, 0.93), row(1.4, 0.74, 0.86, 0.2, 0.83, 0.9), row(1.95, 0.62, 0.74, 0.26, 0.72, 0.8), row(2.25, 0.4, 0.48, 0.36, 0.6, 0.64),
    ],
    cabin: null,
    wheels: { front: 1.38, back: -1.32, r: 0.35, track: 0.76, wide: 0.2 },
  },
  // A grand tourer that falls away at the back like a dropped scarf.
  tourer: {
    length: 4.8, width: 1.94,
    body: [
      row(-2.4, 0.72, 0.78, 0.4, 0.84, 0.88), row(-2.15, 0.86, 0.92, 0.26, 0.92, 0.98), row(-1.45, 0.9, 0.99, 0.18, 0.94, 1.02), row(-0.6, 0.88, 0.93, 0.16, 0.86, 0.94), row(0.3, 0.88, 0.92, 0.16, 0.84, 0.92),
      row(1.1, 0.88, 0.95, 0.16, 0.86, 0.94), row(1.7, 0.86, 0.95, 0.18, 0.82, 0.88), row(2.2, 0.76, 0.84, 0.24, 0.68, 0.74), row(2.4, 0.6, 0.66, 0.32, 0.56, 0.58),
    ],
    cabin: [{ z: -2.1, half: 0.66, base: 0.94, roof: 0.5, h: 0.99 }, { z: -1.2, half: 0.74, base: 0.94, roof: 0.52, h: 1.24 }, { z: -0.4, half: 0.76, base: 0.9, roof: 0.56, h: 1.33 }, { z: 0.15, half: 0.77, base: 0.88, roof: 0.56, h: 1.29 }, { z: 0.95, half: 0.72, base: 0.9, roof: 0.62, h: 0.94 }],
    wheels: { front: 1.5, back: -1.42, r: 0.37, track: 0.83, wide: 0.26 },
  },
  // Seven metres of good manners.
  limousine: {
    length: 6.6, width: 2.04,
    body: [
      row(-3.3, 0.78, 0.84, 0.4, 0.88, 0.94), row(-3.05, 0.9, 0.97, 0.28, 0.98, 1.05), row(-2.2, 0.94, 1.02, 0.22, 1.02, 1.1), row(-1.2, 0.94, 0.99, 0.2, 1.0, 1.08), row(0.6, 0.94, 0.98, 0.2, 0.99, 1.08),
      row(1.6, 0.94, 1.0, 0.2, 0.99, 1.1), row(2.5, 0.92, 0.99, 0.24, 0.97, 1.07), row(3.1, 0.84, 0.9, 0.3, 0.92, 1.02), row(3.3, 0.74, 0.78, 0.36, 0.86, 0.94),
    ],
    cabin: [{ z: -2.3, half: 0.8, base: 1.04, roof: 0.66, h: 1.1 }, { z: -1.9, half: 0.82, base: 1.03, roof: 0.66, h: 1.58 }, { z: -0.4, half: 0.84, base: 1.0, roof: 0.7, h: 1.66 }, { z: 0.85, half: 0.84, base: 1.0, roof: 0.68, h: 1.6 }, { z: 1.5, half: 0.8, base: 1.05, roof: 0.72, h: 1.1 }],
    wheels: { front: 2.25, back: -2.1, r: 0.4, track: 0.88, wide: 0.24 },
  },
};

export const carSize = (kind: CarKind) => ({ hx: CARS[kind].width / 2, hz: CARS[kind].length / 2, height: CARS[kind].cabin ? 1.2 : 0.9 });

/** Fills in cross-sections between the given ones with a smooth curve. */
function smoothRows<T extends Record<string, number>>(rows: T[], each: number): T[] {
  const out: T[] = [];
  const at = (i: number) => rows[Math.min(rows.length - 1, Math.max(0, i))]!;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let k = 0; k < each; k++) {
      const t = k / each;
      const made = {} as Record<string, number>;
      for (const key of Object.keys(rows[0]!)) {
        const [a, b, c, d] = [at(i - 1)[key]!, at(i)[key]!, at(i + 1)[key]!, at(i + 2)[key]!];
        made[key] = key === 'z' ? b + (c - b) * t : 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      }
      out.push(made as T);
    }
  }
  out.push(rows.at(-1)!);
  return out;
}

export function buildCar(kind: CarKind, near: boolean): BufferGeometry {
  const spec = CARS[kind];
  const b = new GeoBuilder();
  const sharp = kind === 'wedge';
  const paint: PartOptions = { mode: MODE.paint, tint: 1 };
  const bare: PartOptions = { mode: MODE.bare };
  const chrome: PartOptions = { mode: MODE.chrome };
  const rows = smoothRows(spec.body, near ? (sharp ? 2 : 4) : 1);
  const { wheels } = spec;

  // Wheel arches: near a wheel the sill rises to make room for it.
  const arch = (z: number, low: number) => {
    let y = low;
    for (const w of [wheels.front, wheels.back]) {
      const d = Math.abs(z - w) / (wheels.r + 0.07);
      if (d < 1) y = Math.max(y, wheels.r + Math.sqrt(1 - d * d) * (wheels.r + 0.05));
    }
    return y;
  };
  if (near) for (const w of [wheels.front, wheels.back]) for (const s of [-1.02, -0.8, -0.45, 0, 0.45, 0.8, 1.02]) {
    const z = w + s * (wheels.r + 0.07);
    const i = rows.findIndex((r) => r.z > z);
    if (i < 1) continue;
    const [p, q] = [rows[i - 1]!, rows[i]!];
    const t = (z - p.z) / (q.z - p.z);
    rows.splice(i, 0, Object.fromEntries(Object.keys(p).map((k) => [k, p[k as keyof Row] + (q[k as keyof Row] - p[k as keyof Row]) * t])) as Row);
  }
  const across = (r: Row): [number, number, number][] => {
    const low = arch(r.z, r.floor);
    const mid = Math.max(low + 0.02, (r.floor + r.belt) / 2);
    const crown = (k: number) => r.belt + (r.top - r.belt) * (1 - k ** 2.4);
    const half: [number, number][] = [
      [r.sill, low], [(r.sill + r.shoulder) / 2 + 0.015, Math.max(low + 0.01, mid)], [r.shoulder, Math.max(low + 0.03, r.belt - 0.07)], [r.shoulder - 0.035, Math.max(low + 0.05, r.belt)],
      [r.shoulder * 0.82, crown(0.82)], [r.shoulder * 0.45, crown(0.45)], [0, r.top],
    ];
    return [...half.map(([x, y]) => [x, y, r.z] as [number, number, number]), ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y, r.z] as [number, number, number])];
  };
  b.add(loft(rows.map(across)), 0, 0, 0, '#ffffff', paint);
  // Nose and tail panels, and a dark tub that hides the inside.
  for (const [r, s] of [[rows[0]!, -1], [rows.at(-1)!, 1]] as const) {
    const edge = across(r);
    const c = [0, (r.floor + r.belt) / 2, r.z] as const;
    const fan: number[] = [];
    for (let i = 0; i < edge.length - 1; i++) fan.push(...c, ...(s > 0 ? [...edge[i]!, ...edge[i + 1]!] : [...edge[i + 1]!, ...edge[i]!]));
    b.tris(fan, '#ffffff', paint);
  }
  b.box(wheels.track * 1.7, 0.42, spec.length * 0.86, 0, 0.2, 0, P.coal, bare);

  // Cabin.
  if (spec.cabin) {
    const c = smoothRows(spec.cabin, near && !sharp ? 4 : 1);
    const glass: PartOptions = { mode: MODE.window, glow: 0.2, id: 1 };
    b.add(loft(c.map((k) => {
      const e = Math.min(0.05, (k.h - k.base) * 0.3);
      const half: [number, number][] = [[k.half, k.base - 0.04], [k.half + (k.roof - k.half) * 0.55, k.base + (k.h - k.base) * 0.55], [k.roof, k.h - e], [k.roof - 0.07, k.h - e * 0.3], [0, k.h]];
      return [...half.map(([x, y]) => [x, y, k.z] as [number, number, number]), ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y, k.z] as [number, number, number])];
    })), 0, 0, 0, P.glass, glass);
    // The painted roof floats on top of the glass.
    const roof = c.filter((k) => k.h > Math.max(...c.map((q) => q.h)) - 0.09);
    if (roof.length > 1) {
      b.add(loft(roof.map((k) => [[k.roof + 0.012, k.h - 0.05], [k.roof - 0.05, k.h + 0.004], [0, k.h + 0.02], [-k.roof + 0.05, k.h + 0.004], [-k.roof - 0.012, k.h - 0.05]].map(([x, y]) => [x!, y!, k.z] as [number, number, number]))), 0, 0, 0, '#ffffff', paint);
      if (near) for (const s of [-1, 1]) for (const k of kind === 'limousine' ? [-0.75, 0.35] : [roof[0]!.z]) {
        const q = c.reduce((a, r) => (Math.abs(r.z - k) < Math.abs(a.z - k) ? r : a));
        b.boxAt(0.05, Math.hypot(q.h - q.base, q.half - q.roof), 0.09, s * (q.half + q.roof) / 2 + s * 0.02, (q.h + q.base) / 2 - 0.02, k, '#ffffff', { ...paint, rot: [0, 0, s * Math.atan2(q.half - q.roof, q.h - q.base)] });
      }
    }
  } else {
    // Two seats, a wheel and a low screen.
    b.box(1.16, 0.06, 1.2, 0, 0.86, -0.42, P.coal, bare);
    for (const s of [-1, 1]) {
      b.box(0.5, 0.14, 0.5, s * 0.3, 0.88, -0.3, P.tan, bare);
      b.boxAt(0.5, 0.46, 0.13, s * 0.3, 1.1, -0.62, P.tan, { ...bare, rot: [-0.2, 0, 0] });
    }
    b.boxAt(1.28, 0.3, 0.03, 0, 1.03, 0.32, P.glass, { mode: MODE.window, glow: 0.2, id: 1, rot: [-0.55, 0, 0] });
    if (near) {
      b.boxAt(1.32, 0.035, 0.04, 0, 1.16, 0.24, P.metal, chrome);
      for (const s of [-1, 1]) b.boxAt(0.035, 0.32, 0.04, s * 0.65, 1.03, 0.32, P.trim, { ...chrome, rot: [-0.55, 0, 0] });
      b.torus(0.17, 0.016, 0.3, 1.02, 0.08, P.wood, { ...bare, rot: [-0.45, 0, 0] }, 16, 5);
    }
  }

  // Wheels.
  for (const z of [wheels.front, wheels.back]) for (const s of [-1, 1]) {
    const x = s * wheels.track;
    const { r, wide } = wheels;
    b.cyl(r, r, wide, near ? 20 : 10, x, r, z, '#1a1626', { ...bare, rot: [0, 0, Math.PI / 2], smooth: false });
    if (!near) {
      b.cyl(r * 0.62, r * 0.62, 0.02, 8, x + s * (wide / 2 + 0.005), r, z, P.trim, { ...bare, rot: [0, 0, Math.PI / 2] });
      continue;
    }
    if (kind === 'roadster' || kind === 'limousine') b.add(new TorusGeometry(r * 0.8, 0.028, 5, 20), x + s * (wide / 2), r, z, P.trim, { ...bare, rot: [0, Math.PI / 2, 0] });
    b.cyl(r * 0.66, r * 0.66, 0.03, 16, x + s * (wide / 2 - 0.02), r, z, P.coal, { ...bare, rot: [0, 0, Math.PI / 2] });
    const spokes = kind === 'roadster' ? 12 : kind === 'limousine' ? 8 : 5;
    for (let i = 0; i < spokes; i++) b.boxAt(0.03, r * 1.24, kind === 'roadster' ? 0.014 : 0.07, x + s * (wide / 2 + 0.005), r, z, P.trim, { ...chrome, rot: [(i / spokes) * Math.PI * (spokes % 2 ? 2 : 1), 0, 0] });
    b.cyl(0.055, 0.08, 0.07, 8, x + s * (wide / 2 + 0.02), r, z, P.brass, { ...chrome, rot: [0, 0, Math.PI / 2] });
  }

  // Faces.
  const nose = spec.body.at(-1)!;
  const tail = spec.body[0]!;
  const lamp: PartOptions = { mode: MODE.lamp, glow: 2.1 };
  const tailLamp: PartOptions = { mode: MODE.lamp, glow: 1.7 };
  switch (kind) {
    case 'wedge':
      for (const s of [-1, 1]) {
        b.boxAt(0.36, 0.035, 0.03, s * 0.52, 0.335, 2.195, '#ffe9b8', lamp);
        // Slats along the flanks feed the engine.
        if (near) for (let i = 0; i < 5; i++) b.boxAt(0.04, 0.03, 1.05, s * 0.955, 0.42 + i * 0.075, -0.45, P.coal, bare);
        b.box(0.05, 0.24, 0.2, s * 0.72, 0.9, -1.98, P.coal, bare);
      }
      b.box(1.86, 0.045, 0.36, 0, 1.14, -2.02, '#ffffff', paint);
      b.boxAt(1.5, 0.1, 0.04, 0, 0.72, -2.2, '#ff2a2a', tailLamp);
      if (near) for (let i = 0; i < 4; i++) b.boxAt(1.05, 0.02, 0.09, 0, 1.0 - i * 0.012, -1.62 + i * 0.16, P.coal, bare);
      break;
    case 'roadster':
      for (const s of [-1, 1]) {
        b.ball(0.12, s * 0.57, 0.68, 2.02, '#fff0c8', lamp, undefined, 10);
        if (near) b.torus(0.125, 0.022, s * 0.57, 0.68, 2.05, P.trim, chrome, 14, 5);
        b.ball(0.06, s * 0.45, 0.62, -2.2, '#ff2a2a', tailLamp, undefined, 8);
      }
      b.ball(0.3, 0, 0.5, 2.15, P.trim, chrome, [1, 0.42, 0.4], 12);
      if (near) {
        b.boxAt(1.24, 0.06, 0.05, 0, 0.36, 2.2, P.trim, chrome);
        b.boxAt(1.2, 0.06, 0.05, 0, 0.42, -2.26, P.trim, chrome);
        b.boxAt(0.06, 0.02, 2.0, 0, 0.945, 1.1, P.trim, chrome);
      }
      break;
    case 'tourer':
      for (const s of [-1, 1]) {
        b.ball(0.15, s * 0.6, 0.65, 2.2, '#fff0c8', lamp, [1.1, 0.5, 0.6], 10);
        b.ball(0.13, s * 0.58, 0.78, -2.38, '#ff2a2a', tailLamp, [1.3, 0.4, 0.4], 8);
        if (near) b.boxAt(0.02, 0.03, 1.9, s * 0.925, 0.36, -0.1, P.trim, chrome);
      }
      b.ball(0.36, 0, 0.45, 2.3, P.coal, bare, [1.15, 0.38, 0.4], 12);
      if (near) for (const [y, w] of [[0.38, 0.6], [0.45, 0.72], [0.52, 0.6]] as const) b.boxAt(w, 0.022, 0.03, 0, y, 2.43, P.trim, chrome);
      break;
    case 'limousine':
      b.box(0.62, 0.62, 0.12, 0, 0.42, 3.32, P.trim, chrome);
      if (near) for (let i = 0; i < 9; i++) b.box(0.025, 0.52, 0.03, -0.24 + i * 0.06, 0.46, 3.38, P.coal, bare);
      b.ball(0.055, 0, 1.12, 3.32, P.brass, chrome, undefined, 8);
      b.cone(0.03, 0.14, 6, 0, 1.14, 3.32, P.brass, chrome);
      for (const s of [-1, 1]) {
        b.ball(0.13, s * 0.58, 0.74, 3.27, '#fff0c8', lamp, [1, 1, 0.5], 10);
        b.boxAt(0.1, 0.26, 0.05, s * 0.68, 0.76, -3.3, '#ff2a2a', tailLamp);
        if (near) b.boxAt(0.02, 0.025, 5.2, s * 1.0, 0.86, -0.1, P.trim, chrome);
      }
      for (const z of [3.4, -3.38]) b.boxAt(1.86, 0.12, 0.08, 0, 0.42, z, P.trim, chrome);
      break;
  }
  if (near) {
    b.boxAt(0.42, 0.12, 0.02, 0, tail.floor + 0.12, tail.z - 0.03, '#fff3dc', bare);
    b.boxAt(0.42, 0.1, 0.02, 0, nose.floor - 0.02, nose.z + 0.03, '#fff3dc', bare);
    for (const s of [-1, 1]) b.ball(0.09, s * (spec.width / 2 + 0.05), spec.cabin ? 0.98 : 0.95, kind === 'limousine' ? 1.35 : 0.55, '#ffffff', paint, [1.1, 0.7, 0.8], 8);
    if (kind !== 'roadster') for (const s of [-1, 1]) for (const z of [-2.35, -2.2]) if (kind !== 'limousine') b.cyl(0.05, 0.05, 0.14, 8, s * 0.42, 0.3, z - 0.02, P.trim, { ...chrome, rot: [Math.PI / 2, 0, 0] });
  }
  return b.build();
}
