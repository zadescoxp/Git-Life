import { Color } from 'three';
import { BONE, CHAIN_LINKS, COAT_ANGLES, skirtPoint, type Rig } from './skeleton';
import type { Cell } from './helmet';
import { curve, handover, mix, smooth, type SkinBuilder, type V3, type Weights } from './surface';

export type Outfit = {
  coat: string;
  coatShade: string;
  lining: string;
  trim: string;
  /** Piping and emblem. `glowing` is how brightly they shine. */
  accent: string;
  glowing: number;
  collar: 'stand' | 'lapel' | 'fur' | 'hood';
  hem: number;
  belt: string;
  buckle: string;
  shirt: string;
  turtleneck: boolean;
  strap?: string;
  trousers: string;
  boots: string;
  bootHeight: number;
  sole: string;
  gloves: string;
  epaulettes: boolean;
  bust: number;
};

const TAU = Math.PI * 2;
const BACK_HALF = 0.2;
const inCell = (c: Cell, x: number, y: number): [number, number] => {
  const k = (t: number) => Math.min(0.995, Math.max(0.005, t * 0.5 + 0.5));
  return [c.u + k(x) * c.w, c.v + k(y) * c.h];
};

/** Skin of the trunk at a height on the 1.86 m reference body. */
function trunkPoint(rig: Rig, bust: number, angle: number, yRef: number, out = 0): V3 {
  const f = rig.frame;
  const rx = curve([[0.88, f.hip * 0.94], [0.95, f.hip], [1.02, mix(f.hip, f.waist, 0.55)], [1.1, f.waist], [1.2, mix(f.waist, f.chest, 0.42)], [1.34, f.chest], [1.43, Math.max(f.chest, f.shoulder * 0.93)], [1.49, f.shoulder * 0.9], [1.53, f.shoulder * 0.66], [1.56, f.neck * 1.35], [1.6, f.neck * 1.05]], yRef);
  const rz = curve([[0.88, f.hip * 0.66], [0.95, f.hip * 0.7], [1.1, f.waist * 0.72], [1.22, f.chest * 0.64], [1.36, f.chest * 0.7], [1.45, f.chest * 0.6], [1.52, f.neck * 1.35], [1.56, f.neck * 1.2], [1.6, f.neck * 1.05]], yRef);
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const k = 2 / 2.35;
  const x = Math.sign(s) * Math.abs(s) ** k * (rx + out);
  let z = Math.sign(c) * Math.abs(c) ** k * (rz + out) - 0.006;
  if (c > 0) {
    z += bust * 0.036 * Math.exp(-(((yRef - 1.35) / 0.06) ** 2)) * Math.exp(-(((Math.abs(x) - 0.066) / 0.058) ** 2));
    z += (1 - bust) * 0.011 * smooth(1.27, 1.36, yRef) * smooth(1.5, 1.43, yRef) * smooth(0.0, 0.035, Math.abs(x)) * smooth(0.16, 0.1, Math.abs(x));
  } else z -= 0.008 * Math.exp(-(((yRef - 1.4) / 0.09) ** 2));
  return [x, yRef * rig.s, z];
}

const trunkWeights = (rig: Rig, p: V3): Weights =>
  handover([[0.98, BONE.hips], [1.08, BONE.spine], [1.16, BONE.spine], [1.27, BONE.chest], [1.545, BONE.chest], [1.62, BONE.neck]].map(([y, b]) => [y! * rig.s, b!] as const), p[1]);

/** Shares a point on the coat's skirt between the chains either side and the links above and below. */
function skirtWeights(angle: number, v: number): Weights {
  const a = ((angle % TAU) + TAU) % TAU;
  const around = COAT_ANGLES.map((x) => ((x % TAU) + TAU) % TAU);
  let c0 = 0;
  let c1 = 0;
  let k = 0;
  if (a <= around[0]!) k = 0;
  else if (a >= around[around.length - 1]!) c0 = c1 = around.length - 1;
  else {
    c0 = around.findIndex((x, i) => a >= x && a <= (around[i + 1] ?? TAU));
    c1 = c0 + 1;
    k = (a - around[c0]!) / (around[c1]! - around[c0]!);
  }
  const along = v * CHAIN_LINKS - 0.5;
  const l0 = Math.min(CHAIN_LINKS - 1, Math.max(0, Math.floor(along)));
  const l1 = Math.min(CHAIN_LINKS - 1, l0 + 1);
  const m = smooth(0, 1, Math.min(1, Math.max(0, along - l0)));
  const bone = (c: number, l: number) => BONE.coat + c * CHAIN_LINKS + l;
  const held = smooth(0.12, 0, v);
  return [
    [BONE.hips, held * 4],
    [bone(c0, l0), (1 - k) * (1 - m)], [bone(c0, l1), (1 - k) * m],
    [bone(c1, l0), k * (1 - m)], [bone(c1, l1), k * m],
  ].reduce<Weights>((all, [b, w]) => {
    const same = all.find((x) => x[0] === b);
    if (same) same[1] += w!;
    else all.push([b!, w!]);
    return all;
  }, []);
}

/** How far round the front of the coat is open, at a reference height. */
const opening = (y: number) => curve([[1.05, 0.42], [1.18, 0.46], [1.34, 0.6], [1.46, 0.82], [1.54, 0.72], [1.6, 0.55]], y);

export function buildOutfit(b: SkinBuilder, rig: Rig, o: Outfit, art: { chest: Cell; back: Cell }) {
  const f = rig.frame;
  const y = (v: number) => v * rig.s;
  const trunk = (p: V3) => trunkWeights(rig, p);
  const near = b.detail > 0.75;
  const mid = b.detail > 0.35;

  // Shirt and hips.
  const shirt = new Color(o.shirt);
  const trousers = new Color(o.trousers);
  b.surface(
    { nu: 26, nv: 20, closed: true, color: shirt, gloss: 0.1, minU: 8, minV: 6 },
    (u, v) => {
      const yr = mix(0.885, o.turtleneck ? 1.6 : 1.55, v);
      const p = trunkPoint(rig, o.bust, u * TAU, yr);
      return { p, color: yr < 1.07 ? trousers : shirt, uv: inCell(art.chest, p[0] / 0.17, (yr - 1.3) / 0.21), face: Math.cos(u * TAU) > 0.05 && yr > 1.08 && yr < 1.51 ? 1 : 0 };
    },
    trunk,
  );
  if (o.turtleneck) {
    b.tube({ seg: 14, steps: 3, color: o.shirt, gloss: 0.1 }, [
      { p: [0, y(1.55), -0.01], a: f.neck * 1.22, b: f.neck * 1.22 },
      { p: [0, y(1.585), -0.013], a: f.neck * 1.13, b: f.neck * 1.17 },
      { p: [0, y(1.615), -0.016], a: f.neck * 1.12, b: f.neck * 1.16 },
    ], (p) => [[BONE.neck, 0.7], [BONE.chest, p[1] < y(1.57) ? 0.7 : 0.1]]);
  }
  if (o.strap && mid) {
    b.surface({ nu: 14, nv: 1, color: o.strap, gloss: 0.5, flip: false }, (u, v) => {
      const a = mix(-0.95, 0.75, u);
      return trunkPoint(rig, o.bust, a, mix(1.47, 1.13, u) + (v - 0.5) * 0.034, 0.007);
    }, trunk);
  }

  // Coat, waist to shoulders.
  const coat = new Color(o.coat);
  const shade = new Color(o.coatShade);
  // A hood or fur covers the shoulder blades, so the picture sits lower.
  const low = o.collar === 'hood' ? 0.05 : o.collar === 'fur' ? 0.03 : 0;
  const upper = (u: number, v: number, out: number) => {
    const yr = mix(1.05, 1.565, v);
    const gap = opening(yr);
    return { angle: mix(gap, TAU - gap, u), yr, p: trunkPoint(rig, o.bust, mix(gap, TAU - gap, u), yr, out + 0.004 * smooth(0.2, 0, v)) };
  };
  const cloth = 0.021;
  b.surface({ nu: 32, nv: 15, color: coat, gloss: 0.07, minU: 9, minV: 5 }, (u, v) => {
    const q = upper(u, v, cloth);
    // A centre seam and a pinched waist give the back some shape.
    const seam = Math.exp(-(((q.angle - Math.PI) / 0.05) ** 2));
    return {
      p: q.p, color: coat.clone().lerp(shade, seam * 0.4),
      uv: inCell(art.back, -q.p[0] / BACK_HALF, (q.yr - (1.345 - low)) / (BACK_HALF / rig.s)),
      face: smooth(-0.3, -0.42, Math.cos(q.angle)),
    };
  }, trunk);
  if (mid) b.surface({ nu: 24, nv: 8, color: o.lining, gloss: 0.3, flip: true }, (u, v) => upper(u, v, cloth - 0.009).p, trunk);

  // Coat, waist to hem: this part hangs from the simulated chains.
  const skirtAngle = (u: number) => mix(0.42, TAU - 0.42, u);
  const folds = (a: number, v: number) => (Math.sin(a * 7) * 0.007 + Math.sin(a * 13 + 1) * 0.0035) * v;
  const seat = (p: V3, a: number) => skirtWeights(a, (p[1] - rig.waistY) / (rig.hemY - rig.waistY));
  b.surface({ nu: 44, nv: 13, color: coat, gloss: 0.07, flip: true, minU: 11, minV: 6 }, (u, v) => {
    const a = skirtAngle(u);
    const fold = folds(a, v);
    return { p: skirtPoint(rig, a, v, fold), color: coat.clone().lerp(shade, fold < -0.0035 ? 0.55 : 0) };
  }, (p, u) => seat(p, skirtAngle(u)));
  b.surface({ nu: 28, nv: 8, color: o.lining, gloss: 0.35, flip: false, minU: 9, minV: 4 }, (u, v) => {
    const a = skirtAngle(u);
    return { p: skirtPoint(rig, a, v, folds(a, v) - 0.009), color: new Color(o.lining) };
  }, (p, u) => seat(p, skirtAngle(u)));

  // Piping down both front edges and round the hem.
  if (mid) {
    const pipe = { seg: 5, color: o.accent, glow: o.glowing, gloss: 0.6 };
    for (const side of [0, 1]) {
      b.tube({ ...pipe, steps: 12 }, Array.from({ length: 9 }, (_, i) => ({ p: skirtPoint(rig, skirtAngle(side), i / 8, folds(skirtAngle(side), i / 8) - 0.004), a: 0.0042 })), (p) => seat(p, skirtAngle(side)));
      b.tube({ ...pipe, steps: 10 }, Array.from({ length: 9 }, (_, i) => ({ p: upper(side, (i / 8) * 0.94, cloth - 0.004).p, a: 0.0042 })), trunk);
    }
    b.surface({ nu: 44, nv: 4, closed: false, color: o.trim, gloss: 0.4, flip: true }, (u, v) => {
      const a = skirtAngle(u);
      return skirtPoint(rig, a, 0.955 + v * 0.045, folds(a, 1) + 0.0035);
    }, (p, u) => seat(p, skirtAngle(u)));
  }

  // Belt and buckle, hiding the join.
  b.surface({ nu: 28, nv: 2, color: o.belt, gloss: 0.65, minU: 9 }, (u, v) => {
    const a = mix(0.36, TAU - 0.36, u);
    const p = skirtPoint(rig, a, 0, 0.012 + 0.003 * Math.sin(v * Math.PI));
    return [p[0], rig.waistY - 0.018 + v * 0.05, p[2]];
  }, () => [[BONE.hips, 0.5], [BONE.spine, 0.5]]);
  if (mid) {
    const waist: Weights = [[BONE.hips, 0.5], [BONE.spine, 0.5]];
    for (const side of [-1, 1]) {
      const p = skirtPoint(rig, side * 0.5, 0, 0.018);
      b.block({ color: o.buckle, gloss: 1, turn: side * 0.5 }, [p[0], rig.waistY + 0.007, p[2]], [0.02, 0.029, 0.005], () => waist);
    }
    // Loose belt ends at the back.
    const back = skirtPoint(rig, Math.PI, 0.02, 0.02);
    b.block({ color: o.belt, gloss: 0.6 }, [back[0], rig.waistY + 0.006, back[2]], [0.034, 0.03, 0.006], () => waist);
    b.block({ color: o.trousers, gloss: 0.5 }, [0, rig.waistY - 0.018, trunkPoint(rig, 0, 0, 1.05)[2] + 0.004], [0.026, 0.018, 0.006], () => waist);
  }

  collar(b, rig, o, cloth);
  sleeves(b, rig, o, near, mid);
  legs(b, rig, o, mid);
}

function collar(b: SkinBuilder, rig: Rig, o: Outfit, cloth: number) {
  const f = rig.frame;
  const y = (v: number) => v * rig.s;
  const coat = new Color(o.coat);
  const hold = (p: V3): Weights => [[BONE.chest, 1], [BONE.neck, 0.55 * smooth(y(1.56), y(1.66), p[1])]];

  // Lapels fold back from the opening.
  const lapel = o.collar === 'lapel' || o.collar === 'fur' ? 1 : 0.6;
  const lapelColor = new Color(o.collar === 'stand' ? o.coatShade : o.trim);
  for (const side of [-1, 1]) {
    b.surface({ nu: 4, nv: 9, color: lapelColor, gloss: 0.35, flip: side < 0, minU: 2, minV: 4 }, (u, v) => {
      const yr = mix(1.13, 1.545, v);
      const wide = lapel * curve([[1.13, 0.01], [1.25, 0.25], [1.4, 0.6], [1.445, 0.46], [1.5, 0.52], [1.545, 0.6]], yr);
      return trunkPoint(rig, o.bust, side * (opening(yr) - 0.03 + u * wide), yr, cloth + 0.006 + 0.008 * Math.sin(u * Math.PI * 0.8));
    }, (p) => trunkWeights(rig, p));
  }

  if (o.collar === 'fur') {
    const fur = new Color(o.trim);
    const n = b.divisions(23, 9);
    for (let i = 0; i < n; i++) {
      const a = mix(0.7, TAU - 0.7, i / (n - 1));
      const back = 0.5 - 0.5 * Math.cos(a);
      const r = mix(0.024, 0.055, smooth(0, 0.6, back)) * (0.92 + 0.16 * Math.abs(Math.sin(i * 2.7)));
      b.ball({ color: fur, seg: 10, gloss: 0 },
        [Math.sin(a) * (f.neck + 0.062), y(1.535) + back * 0.034, Math.cos(a) * (f.neck + 0.05) - 0.014], [r * 1.1, r, r], hold);
    }
    return;
  }
  const tall = o.collar === 'stand' ? 0.105 : o.collar === 'hood' ? 0.055 : 0.07;
  for (const face of [0, 1]) {
    b.surface(
      { nu: 24, nv: 5, color: face ? o.lining : coat, gloss: 0.2, flip: face === 1, minU: 8, minV: 2 },
      (u, v) => {
        const a = mix(0.6, TAU - 0.6, u);
        const back = 0.5 - 0.5 * Math.cos(a);
        const lift = tall * (0.62 + 0.38 * back);
        const r = f.neck * 1.24 + 0.014 + 0.03 * v + (o.collar === 'lapel' ? 0.022 * Math.sin(v * Math.PI) : 0) - face * 0.007;
        return { p: [Math.sin(a) * r * 1.06, y(1.535) + lift * v - 0.02 * (1 - back) * (1 - v), Math.cos(a) * r - 0.014], color: face ? new Color(o.lining) : coat };
      },
      hold,
    );
  }
  if (b.detail > 0.35 && o.collar === 'stand') {
    b.tube({ seg: 5, steps: 22, color: o.accent, glow: o.glowing, gloss: 0.6 }, Array.from({ length: 13 }, (_, i) => {
      const a = mix(0.6, TAU - 0.6, i / 12);
      const back = 0.5 - 0.5 * Math.cos(a);
      const r = f.neck * 1.24 + 0.041;
      return { p: [Math.sin(a) * r * 1.06, y(1.535) + tall * (0.62 + 0.38 * back), Math.cos(a) * r - 0.014] as V3, a: 0.0042 };
    }), hold);
  }
  if (o.collar === 'hood') {
    // Hood lying down the back.
    b.surface({ nu: 22, nv: 9, closed: true, color: o.lining, gloss: 0.1, minU: 8, minV: 4 }, (u, v) => {
      const a = u * TAU;
      const ring = mix(0.72, TAU - 0.72, v);
      const back = 0.5 - 0.5 * Math.cos(ring);
      const r = 0.022 + 0.032 * back;
      const reach = f.neck + 0.052 + Math.cos(a) * r;
      return {
        p: [Math.sin(ring) * reach * 1.12, y(1.535) + Math.sin(a) * r * (1 + back * 1.1) - back * 0.028, Math.cos(ring) * reach * (1 + back * 0.12) - 0.012],
        color: Math.cos(a) > 0.1 ? coat : new Color(o.lining),
      };
    }, () => [[BONE.chest, 1]]);
  }
}

function sleeves(b: SkinBuilder, rig: Rig, o: Outfit, near: boolean, mid: boolean) {
  const f = rig.frame;
  const coat = new Color(o.coat);
  for (const side of [1, -1] as const) {
    const [arm, fore, hand] = side > 0 ? [BONE.armL, BONE.foreL, BONE.handL] : [BONE.armR, BONE.foreR, BONE.handR];
    const s = rig.pivot[arm]!;
    const e = rig.pivot[fore]!;
    const w = rig.pivot[hand]!;
    const a = f.arm;
    const along = (p: V3, q: V3, t: number): V3 => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)];
    const weigh = (p: V3): Weights => {
      const shoulder = smooth(s[0] * side - 0.05, s[0] * side + 0.015, p[0] * side + (s[1] - p[1]) * 0.55);
      const elbow = smooth(e[1] + 0.05, e[1] - 0.05, p[1]);
      return [[BONE.chest, 1 - shoulder], [arm, shoulder * (1 - elbow)], [fore, shoulder * elbow]];
    };
    b.tube(
      { seg: 14, steps: 15, color: coat, gloss: 0.07, across: [0, 0, 1], power: 2.2, caps: false },
      [
        { p: [s[0] - side * 0.075, s[1] + 0.012, s[2]], a: a * 0.98, b: a * 0.74 },
        { p: [s[0] - side * 0.022, s[1] + 0.012, s[2]], a: a * 1.1, b: a * 1.02 },
        { p: [s[0] + side * 0.012, s[1] - 0.035, s[2]], a: a * 1.15, b: a * 1.08 },
        { p: along(s, e, 0.45), a: a * 1.1, b: a * 1.02 },
        { p: along(s, e, 0.85), a: a * 0.98, b: a * 0.94 },
        { p: along(e, w, 0.12), a: a * 0.99, b: a * 0.93 },
        { p: along(e, w, 0.5), a: a * 0.95, b: a * 0.88 },
        { p: along(e, w, 0.93), a: a * 0.92, b: a * 0.84 },
      ],
      weigh,
    );
    if (o.epaulettes && mid) {
      b.surface({ nu: 5, nv: 3, color: o.trim, gloss: 0.5, flip: side < 0 }, (u, v) => {
        const x = s[0] - side * (0.07 - u * 0.105);
        return [x, s[1] + 0.074 * (a / 0.062) - (u ** 2) * 0.034 + 0.004, s[2] + (v - 0.5) * 0.058 * -1];
      }, (p) => weigh([p[0], p[1] + 0.02, p[2]]));
      b.ball({ color: o.buckle, gloss: 1, seg: 7 }, [s[0] - side * 0.052, s[1] + 0.081 * (a / 0.062), s[2]], [0.008, 0.005, 0.008], () => [[BONE.chest, 1]]);
    }
    if (mid) {
      // Turned-back cuff with one line of piping.
      b.tube({ seg: 14, steps: 2, color: o.trim, gloss: 0.4, across: [0, 0, 1], power: 2.2 }, [
        { p: along(e, w, 0.74), a: a * 1.02, b: a * 0.95 }, { p: along(e, w, 0.86), a: a * 1.06, b: a * 0.99 }, { p: along(e, w, 0.97), a: a * 1.02, b: a * 0.94 },
      ], () => [[fore, 1]]);
      b.tube({ seg: 14, steps: 1, color: o.accent, glow: o.glowing, gloss: 0.6, across: [0, 0, 1], power: 2.2 }, [
        { p: along(e, w, 0.725), a: a * 1.035, b: a * 0.965 }, { p: along(e, w, 0.745), a: a * 1.035, b: a * 0.965 },
      ], () => [[fore, 1]]);
    }

    // Glove: palm facing the thigh, fingers in a loose curl.
    const g = a / 0.062;
    const hold = (): Weights => [[hand, 1]];
    const off = (x: number, yy: number, z: number): V3 => [w[0] + side * x * g, w[1] + yy * g, w[2] + z * g];
    b.tube({ seg: 10, steps: 5, color: o.gloves, gloss: 0.45, across: [0, 0, 1], power: 2.5 }, [
      { p: along(e, w, 0.9), a: 0.031 * g, b: 0.027 * g },
      { p: off(0, 0, 0), a: 0.032 * g, b: 0.023 * g },
      { p: off(0.002, -0.045, 0.003), a: 0.042 * g, b: 0.021 * g },
      { p: off(0, -0.09, 0.004), a: 0.04 * g, b: 0.017 * g },
    ], (p) => (p[1] > w[1] + 0.01 ? [[fore, 0.6], [hand, 0.4]] : hold()));
    if (near) {
      for (let k = 0; k < 4; k++) {
        const z = 0.032 - k * 0.0195;
        const l = [0.92, 1.04, 1, 0.8][k]!;
        const curl = 0.8 + k * 0.14;
        b.tube({ seg: 7, steps: 6, color: o.gloves, gloss: 0.45, across: [0, 0, 1] }, [
          { p: off(0.001, -0.084, z), a: 0.0102 * g },
          { p: off(-0.004 * curl, -0.084 - 0.034 * l, z + 0.001), a: 0.0098 * g },
          { p: off(-0.019 * curl, -0.084 - 0.059 * l, z), a: 0.0092 * g },
          { p: off(-0.04 * curl, -0.084 - 0.069 * l, z - 0.001), a: 0.0072 * g },
        ], hold);
      }
      b.tube({ seg: 7, steps: 5, color: o.gloves, gloss: 0.45, across: [0, 0, 1] }, [
        { p: off(-0.004, -0.022, 0.028), a: 0.0135 * g },
        { p: off(-0.014, -0.052, 0.05), a: 0.0122 * g },
        { p: off(-0.023, -0.08, 0.052), a: 0.0106 * g },
        { p: off(-0.028, -0.098, 0.046), a: 0.0078 * g },
      ], hold);
    } else {
      b.tube({ seg: 8, steps: 3, color: o.gloves, gloss: 0.45, across: [0, 0, 1], power: 2.5 }, [
        { p: off(0, -0.08, 0.003), a: 0.04 * g, b: 0.016 * g }, { p: off(-0.008, -0.125, 0.003), a: 0.036 * g, b: 0.014 * g }, { p: off(-0.026, -0.152, 0.002), a: 0.027 * g, b: 0.01 * g },
      ], hold);
    }
  }
}

function legs(b: SkinBuilder, rig: Rig, o: Outfit, mid: boolean) {
  const l = rig.frame.leg;
  const trousers = new Color(o.trousers);
  for (const side of [1, -1] as const) {
    const [thigh, shin, foot] = side > 0 ? [BONE.thighL, BONE.shinL, BONE.footL] : [BONE.thighR, BONE.shinR, BONE.footR];
    const h = rig.pivot[thigh]!;
    const k = rig.pivot[shin]!;
    const a = rig.pivot[foot]!;
    const weigh = (p: V3): Weights => {
      const hip = smooth(h[1] + 0.035, h[1] - 0.075, p[1]);
      const knee = smooth(k[1] + 0.055, k[1] - 0.055, p[1]);
      return [[BONE.hips, 1 - hip], [thigh, hip * (1 - knee)], [shin, hip * knee]];
    };
    const mixP = (p: V3, q: V3, t: number, z = 0): V3 => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t) + z];
    b.tube({ seg: 14, steps: 16, color: trousers, gloss: 0.16, power: 2.15, caps: false }, [
      { p: [h[0] * 0.98, h[1] + 0.03, 0.002], a: l * 1.12, b: l * 1.22 },
      { p: mixP(h, k, 0.2, 0.004), a: l * 1.1, b: l * 1.2 },
      { p: mixP(h, k, 0.6, 0.006), a: l * 0.9, b: l * 0.98 },
      { p: mixP(h, k, 1, 0.004), a: l * 0.76, b: l * 0.8 },
      { p: mixP(k, a, 0.28, -0.012), a: l * 0.75, b: l * 0.84 },
      { p: mixP(k, a, 0.65, -0.006), a: l * 0.62, b: l * 0.66 },
      { p: mixP(k, a, 0.95), a: l * 0.52, b: l * 0.56 },
    ], weigh);

    const top = o.bootHeight;
    b.tube({ seg: 14, steps: 9, color: o.boots, gloss: 0.6, power: 2.2 }, [
      { p: mixP(k, a, 1 - top, -0.008), a: l * mix(0.7, 0.9, top), b: l * mix(0.76, 1.0, top) },
      { p: mixP(k, a, 1 - top * 0.6, -0.008), a: l * mix(0.64, 0.76, top), b: l * mix(0.68, 0.86, top) },
      { p: mixP(k, a, 1 - top * 0.2, -0.002), a: l * 0.6, b: l * 0.68 },
      { p: [a[0], a[1] - 0.012, a[2] + 0.006], a: l * 0.6, b: l * 0.78 },
      { p: [a[0], 0.035, a[2] + 0.012], a: l * 0.6, b: l * 0.86 },
    ], (p) => [[shin, smooth(a[1] - 0.005, a[1] + 0.045, p[1])], [foot, 1 - smooth(a[1] - 0.005, a[1] + 0.045, p[1])]]);
    const hold = (): Weights => [[foot, 1]];
    const wide = l * 0.62;
    b.tube({ seg: 12, steps: 9, color: o.boots, gloss: 0.6, across: [1, 0, 0], power: 2.6 }, [
      { p: [a[0], 0.052, a[2] - 0.062], a: wide * 0.7, b: 0.03 },
      { p: [a[0], 0.06, a[2] - 0.03], a: wide * 0.95, b: 0.04 },
      { p: [a[0], 0.06, a[2] + 0.05], a: wide * 0.96, b: 0.041 },
      { p: [a[0] + side * 0.004, 0.051, a[2] + 0.115], a: wide * 1.12, b: 0.032 },
      { p: [a[0] + side * 0.004, 0.044, a[2] + 0.17], a: wide * 0.98, b: 0.024 },
      { p: [a[0] + side * 0.001, 0.038, a[2] + 0.204], a: wide * 0.5, b: 0.012 },
    ], hold);
    b.tube({ seg: 10, steps: 5, color: o.sole, gloss: 0.1, across: [1, 0, 0], power: 3.4 }, [
      { p: [a[0], 0.017, a[2] - 0.07], a: wide * 0.74, b: 0.0165 },
      { p: [a[0], 0.017, a[2] - 0.02], a: wide * 0.98, b: 0.0165 },
      { p: [a[0] + side * 0.004, 0.015, a[2] + 0.1], a: wide * 1.2, b: 0.0145 },
      { p: [a[0] + side * 0.002, 0.018, a[2] + 0.207], a: wide * 0.62, b: 0.013 },
    ], hold);
    if (mid) {
      // Strap across the boot, and a pad on the knee.
      b.tube({ seg: 12, steps: 1, color: o.belt, gloss: 0.7, power: 2.2 }, [
        { p: mixP(k, a, 1 - top * 0.86, -0.008), a: l * mix(0.74, 0.92, top), b: l * mix(0.8, 1.02, top) },
        { p: mixP(k, a, 1 - top * 0.72, -0.008), a: l * mix(0.72, 0.89, top), b: l * mix(0.78, 0.99, top) },
      ], () => [[shin, 1]]);
      if (o.bootHeight < 0.8) b.ball({ color: trousers.clone().multiplyScalar(0.62), gloss: 0.4, seg: 10 }, [k[0], k[1] + 0.012, k[2] + l * 0.62], [l * 0.56, 0.062, l * 0.26], () => [[thigh, 0.5], [shin, 0.5]]);
    }
  }
}
