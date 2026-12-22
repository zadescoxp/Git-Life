import { Color } from 'three';
import { headPoint, onHead, type HeadLook } from './helmet';
import { BONE, type Rig } from './skeleton';
import { curve, handover, mix, smooth, type SkinBuilder, type V3, type Weights } from './surface';

export type Headwear =
  | { kind: 'cap'; color: string; brim: string; backwards: boolean }
  | { kind: 'beanie'; color: string; stripe: string; pom: string }
  | { kind: 'santa'; color: string; fur: string }
  | { kind: 'none' };

export type Scarf = { color: string; stripe: string };

const TAU = Math.PI * 2;

/** Where the floppy end of a Santa hat hangs, and the two scarf ends. The skeleton needs these first. */
export function looseEnds(height: number, headwear: Headwear, scarf: Scarf | undefined): { a?: V3[]; b?: V3[] } {
  const s = height / 1.86;
  const top = height + 0.03;
  return {
    a: headwear.kind === 'santa' ? [[0, top, -0.05], [0, top + 0.05, -0.15], [0, top - 0.03, -0.25]] : undefined,
    b: scarf ? [[0.155, 1.53 * s, -0.115], [0.165, 1.39 * s, -0.19], [0.17, 1.24 * s, -0.2]] : undefined,
  };
}

const chain = (rig: Rig, first: number, root: number, p: V3): Weights => {
  // Hand over along the chain by how close the point is to each joint.
  const d = [0, 1, 2].map((k) => Math.hypot(...([0, 1, 2] as const).map((i) => p[i] - rig.pivot[first + k]![i])));
  const along = d[0]! / (d[0]! + d[2]! + 1e-6);
  return handover([[0.04, root], [0.16, first], [0.42, first + 1], [0.62, first + 1], [0.9, first + 2]], along);
};

export function buildHeadwear(b: SkinBuilder, rig: Rig, look: HeadLook, hat: Headwear) {
  if (hat.kind === 'none') return;
  const at = (a: number, t: number, out: number) => headPoint(rig, look, a, t, out);
  const color = new Color(hat.color);

  if (hat.kind === 'cap') {
    const front = hat.backwards ? Math.PI : 0;
    const edge = 0.68;
    b.surface({ nu: 30, nv: 7, closed: true, color, gloss: 0.1, minU: 9, minV: 3 }, (u, v) => {
      const a = u * TAU;
      const seam = Math.abs(Math.sin(a * 3)) ** 0.25;
      return at(a, Math.min(0.999, mix(edge, 1, v)), 0.012 + 0.006 * Math.sin(v * Math.PI) - 0.002 * (1 - seam));
    }, onHead);
    for (const face of [0, 1]) {
      b.surface({ nu: 14, nv: 4, color: hat.brim, gloss: 0.2, flip: face === 0, minU: 6, minV: 2 }, (u, v) => {
        const side = u * 2 - 1;
        const p = at(front + side * 1.12, edge + 0.02, 0.008);
        const reach = 0.1 * Math.sqrt(Math.max(0, 1 - side * side * 0.92)) * v;
        const z = Math.cos(front);
        return [p[0] * (1 + 0.04 * v), p[1] - 0.002 - 0.05 * side * side * v - v * 0.012 - face * 0.007, p[2] + z * reach];
      }, onHead);
    }
    b.ball({ color: hat.brim, seg: 7 }, at(0, 0.999, 0.014), [0.012, 0.008, 0.012], onHead);
    return;
  }

  if (hat.kind === 'beanie') {
    const stripe = new Color(hat.stripe);
    b.surface({ nu: 36, nv: 12, closed: true, color, minU: 10, minV: 5 }, (u, v) => {
      const rib = Math.sin(u * TAU * 16) * 0.0022;
      const p = at(u * TAU, Math.min(0.999, mix(0.66, 1, v)), 0.017 + 0.012 * Math.sin(v * Math.PI) + rib);
      p[1] += 0.03 * smooth(0.55, 1, v);
      return { p, color: v > 0.42 && v < 0.64 ? stripe : color };
    }, onHead);
    b.surface({ nu: 36, nv: 4, closed: true, color: stripe, minU: 10, minV: 2 }, (u, v) => at(u * TAU, mix(0.61, 0.76, v), 0.021 + 0.011 * Math.sin(v * Math.PI) + Math.sin(u * TAU * 16) * 0.0026), onHead);
    fluff(b, at(0, 0.999, 0.06), 0.05, hat.pom, onHead);
    return;
  }

  // Santa hat: a fur band, then a cone that folds over backwards and swings.
  const [r0, r1, r2] = [0, 1, 2].map((k) => rig.pivot[BONE.tailA + k]!) as [V3, V3, V3];
  const weigh = (p: V3) => chain(rig, BONE.tailA, BONE.head, p);
  b.surface({ nu: 26, nv: 5, closed: true, color, minU: 9, minV: 3 }, (u, v) => at(u * TAU, mix(0.68, 0.97, v), 0.014 + 0.006 * v), onHead);
  b.tube({ seg: 16, steps: 14, color }, [
    { p: at(0, 0.86, 0).map((x, i) => (i === 2 ? 0 : x)) as V3, a: 0.098, b: 0.1 }, { p: r0, a: 0.076, b: 0.074 }, { p: r1, a: 0.05, b: 0.046 }, { p: r2, a: 0.026 }, { p: [r2[0], r2[1] - 0.09, r2[2] - 0.05], a: 0.012 },
  ], weigh);
  fluff(b, [r2[0], r2[1] - 0.105, r2[2] - 0.058], 0.042, hat.fur, () => [[BONE.tailA + 2, 1]]);
  const n = b.divisions(18, 9);
  for (let i = 0; i < n; i++) {
    const p = at((i / n) * TAU, 0.67, 0.018);
    const r = (0.03 * 18) / n + 0.002 * Math.sin(i * 5);
    b.ball({ color: hat.fur, seg: 8 }, p, [r, 0.03, r], onHead);
  }
}

function fluff(b: SkinBuilder, c: V3, r: number, color: string, weigh: (p: V3) => Weights) {
  b.surface({ nu: 14, nv: 9, closed: true, color, minU: 6, minV: 4 }, (u, v) => {
    const a = u * TAU;
    const q = v * Math.PI;
    const bump = 1 + 0.1 * Math.sin(a * 5) * Math.sin(q * 5);
    return [c[0] + Math.sin(q) * Math.sin(a) * r * bump, c[1] - Math.cos(q) * r * bump, c[2] + Math.sin(q) * Math.cos(a) * r * bump];
  }, weigh);
}

export function buildScarf(b: SkinBuilder, rig: Rig, scarf: Scarf) {
  const f = rig.frame;
  const y = 1.565 * rig.s;
  const main = new Color(scarf.color);
  const stripe = new Color(scarf.stripe);
  const hold = (): Weights => [[BONE.chest, 0.6], [BONE.neck, 0.4]];
  // Two loose turns round the neck, over the collar.
  for (const [lift, size, turn] of [[0, 1, 0], [0.034, 0.9, 0.5]] as const) {
    b.surface({ nu: 30, nv: 8, closed: true, color: main, minU: 6, minV: 8 }, (u, v) => {
      const ring = v * TAU + turn;
      const a = u * TAU;
      const r = 0.031 * size * (1 + 0.1 * Math.sin(ring * 3 + turn * 9));
      const reach = f.neck + 0.05 + Math.cos(a) * r;
      const front = Math.cos(ring);
      return { p: [Math.sin(ring) * reach * 1.08, y + lift - 0.016 * front + Math.sin(a) * r * 1.15, front * reach - 0.012], color: main };
    }, hold);
  }
  // Two ends down the back, which the wind takes.
  const joints = [0, 1, 2].map((k) => rig.pivot[BONE.tailB + k]!) as [V3, V3, V3];
  const end: V3 = [joints[2][0], joints[2][1] - 0.2, joints[2][2] + 0.01];
  for (const [dx, long, dz] of [[0, 1, 0], [-0.075, 0.8, 0.014]] as const) {
    const path = [joints[0], joints[1], joints[2], end].map((p, i) => [p[0] + dx * (0.45 + i * 0.12), joints[0][1] + (p[1] - joints[0][1]) * long, p[2] - dz] as V3);
    const xs = path.map((p, i) => [i / 3, p[0]] as const);
    const ys = path.map((p, i) => [i / 3, p[1]] as const);
    const zs = path.map((p, i) => [i / 3, p[2]] as const);
    b.surface({ nu: 8, nv: 30, closed: true, caps: true, color: main, minU: 4, minV: 7 }, (u, v) => {
      const a = u * TAU;
      const w = 0.05 * (0.72 + 0.28 * smooth(0, 0.3, v));
      const band = v > 0.66 && Math.floor((v - 0.66) * 24) % 2 === 0;
      return { p: [curve(xs, v) + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5 * w, curve(ys, v), curve(zs, v) + Math.sin(a) * 0.011], color: band ? stripe : main };
    }, (p) => {
      const k = Math.min(1, Math.max(0, (joints[0][1] - p[1]) / (joints[0][1] - end[1])));
      return handover([[0, BONE.chest], [0.06, BONE.tailB], [0.26, BONE.tailB], [0.44, BONE.tailB + 1], [0.56, BONE.tailB + 1], [0.76, BONE.tailB + 2]], k);
    });
  }
}
