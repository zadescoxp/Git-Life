import { Color } from 'three';
import { BONE, HEAD_HEIGHT, type Rig } from './skeleton';
import { curve, mix, smooth, type SkinBuilder, type V3, type Weights } from './surface';

export type HeadLook = {
  /** A ranger helmet, or a bare alien head. */
  kind: 'helmet' | 'alien';
  color: string;
  /** Alien skin, seen at the neck and on antennae. */
  skin: string;
  chrome?: boolean;
  jaw: number;
  crest: 'fin' | 'starburst' | 'antennae' | 'horns' | 'ears' | 'none';
  crestColor: string;
};

export type Cell = { u: number; v: number; w: number; h: number };
/** Half the width of the painted face, in metres. */
export const FACE_HALF = 0.128;

const HELMET = {
  width: [[0, 0.046], [0.08, 0.07], [0.2, 0.089], [0.4, 0.106], [0.6, 0.112], [0.78, 0.103], [0.9, 0.077], [0.97, 0.041], [1, 0.001]],
  front: [[0, 0.066], [0.08, 0.104], [0.2, 0.121], [0.35, 0.124], [0.55, 0.127], [0.75, 0.111], [0.9, 0.074], [0.97, 0.038], [1, 0.001]],
  back: [[0, 0.02], [0.1, 0.06], [0.25, 0.092], [0.5, 0.12], [0.7, 0.118], [0.88, 0.081], [0.97, 0.04], [1, 0.001]],
} as const;
const ALIEN = {
  width: [[0, 0.016], [0.07, 0.04], [0.2, 0.063], [0.4, 0.092], [0.6, 0.115], [0.78, 0.112], [0.9, 0.083], [0.97, 0.043], [1, 0.001]],
  front: [[0, 0.06], [0.07, 0.09], [0.2, 0.1], [0.4, 0.104], [0.6, 0.112], [0.78, 0.102], [0.9, 0.07], [0.97, 0.036], [1, 0.001]],
  back: [[0, -0.01], [0.1, 0.03], [0.25, 0.066], [0.5, 0.115], [0.7, 0.126], [0.88, 0.09], [0.97, 0.044], [1, 0.001]],
} as const;

/** A point on the head. `angle` is 0 at the front, `t` runs from chin (0) to crown (1). */
export function headPoint(rig: Rig, look: Pick<HeadLook, 'kind' | 'jaw'>, angle: number, t: number, out = 0): V3 {
  const shape = look.kind === 'alien' ? ALIEN : HELMET;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const w = curve(shape.width, t) * mix(look.jaw, 1, smooth(0.1, 0.5, t)) + out;
  const d = curve(c > 0 ? shape.front : shape.back, t) + out;
  const k = 2 / 2.2;
  return [Math.sign(s) * Math.abs(s) ** k * w, rig.chinY + rig.headHeight * t, Math.sign(c) * Math.abs(c) ** k * d + 0.004];
}

export const onHead = (): Weights => [[BONE.head, 1]];

export function buildHead(b: SkinBuilder, rig: Rig, look: HeadLook, cell: Cell) {
  const base = new Color(look.color);
  b.surface(
    { nu: 40, nv: 24, closed: true, color: base, gloss: look.chrome ? 1 : look.kind === 'helmet' ? 0.6 : 0.2, minU: 10, minV: 8 },
    (u, v) => {
      const p = headPoint(rig, look, (u * 2 - 1) * Math.PI, v);
      return {
        p,
        uv: [cell.u + (p[0] / FACE_HALF * 0.5 + 0.5) * cell.w, cell.v + v * cell.h] as [number, number],
        face: smooth(0.1, 0.24, Math.cos((u * 2 - 1) * Math.PI)),
      };
    },
    onHead,
  );

  const f = rig.frame;
  const y = (v: number) => v * rig.s;
  b.tube({ seg: 12, steps: 5, color: look.skin }, [
    { p: [0, rig.chinY + 0.07, -0.014], a: f.neck * 0.98 },
    { p: [0, y(1.6), -0.014], a: f.neck * 0.94 },
    { p: [0, y(1.555), -0.012], a: f.neck * 1.1 },
    { p: [0, y(1.5), -0.008], a: f.neck * 1.7, b: f.neck * 1.25 },
  ], (p) => [[BONE.head, smooth(y(1.6), y(1.66), p[1])], [BONE.neck, 1 - smooth(y(1.6), y(1.66), p[1])], [BONE.chest, smooth(y(1.58), y(1.52), p[1])]]);

  const at = (angle: number, t: number, out = 0) => headPoint(rig, look, angle, t, out);
  const from = (angle: number, t: number, d: V3, length: number, sink = 0.02): V3 => {
    const p = at(angle, t, -sink);
    return [p[0] + d[0] * length, p[1] + d[1] * length, p[2] + d[2] * length];
  };
  if (look.kind === 'helmet') {
    // Round ear caps, where the two halves of the helmet meet.
    for (const s of [-1, 1]) {
      const p = at((s * Math.PI) / 2, 0.44);
      b.tube({ seg: 12, steps: 2, color: look.crestColor, gloss: 0.6, across: [0, 1, 0] }, [
        { p: [p[0] - s * 0.012, p[1], p[2]], a: 0.036 }, { p: [p[0] + s * 0.012, p[1], p[2]], a: 0.034 }, { p: [p[0] + s * 0.02, p[1], p[2]], a: 0.022 },
      ], onHead);
    }
  }
  if (look.crest === 'fin') {
    b.tube({ seg: 6, steps: 10, color: look.crestColor, gloss: 0.6, power: 1.4 }, [
      { p: at(0, 0.8, 0.002), a: 0.012, b: 0.008 }, { p: at(0, 0.95, 0.02), a: 0.014, b: 0.03 },
      { p: at(Math.PI, 0.96, 0.034), a: 0.013, b: 0.042 }, { p: at(Math.PI, 0.72, 0.046), a: 0.01, b: 0.035 }, { p: at(Math.PI, 0.5, 0.06), a: 0.002, b: 0.006 },
    ], onHead);
  }
  if (look.crest === 'starburst') {
    // Long chrome points, like a light catching on polished metal.
    const spikes: [number, number, V3, number, number][] = [
      [0.95, 0.72, [0.72, 0.62, 0.05], 0.3, 0.027], [-0.95, 0.72, [-0.72, 0.62, 0.05], 0.3, 0.027],
      [1.5, 0.5, [0.98, 0.12, -0.12], 0.27, 0.024], [-1.5, 0.5, [-0.98, 0.12, -0.12], 0.27, 0.024],
      [0, 0.93, [0, 0.93, -0.34], 0.24, 0.024], [1.4, 0.26, [0.78, -0.42, -0.2], 0.15, 0.015], [-1.4, 0.26, [-0.78, -0.42, -0.2], 0.15, 0.015],
    ];
    for (const [a, t, d, length, r] of spikes) {
      b.tube({ seg: 5, steps: 3, color: look.crestColor, gloss: 1, power: 1.5 }, [
        { p: from(a, t, d, 0), a: r }, { p: from(a, t, d, length * 0.35), a: r * 0.72 }, { p: from(a, t, d, length), a: 0.0006 },
      ], onHead);
    }
  }
  if (look.crest === 'antennae') {
    for (const s of [-1, 1]) {
      const d: V3 = [s * 0.4, 0.9, -0.1];
      const tip = from(s * 0.9, 0.9, [s * 0.62, 0.8, 0.12], 0.23);
      b.tube({ seg: 6, steps: 8, color: look.skin }, [{ p: from(s * 0.9, 0.9, d, 0), a: 0.009 }, { p: from(s * 0.9, 0.9, d, 0.1), a: 0.0075 }, { p: tip, a: 0.006 }], onHead);
      b.ball({ color: look.crestColor, glow: 1.3, gloss: 0.6, seg: 10 }, tip, [0.023, 0.023, 0.023], onHead);
    }
  }
  if (look.crest === 'horns') {
    for (const s of [-1, 1]) {
      b.tube({ seg: 8, steps: 10, color: look.crestColor, gloss: 0.6 }, [
        { p: from(s * 1.45, 0.74, [s, 0.1, 0], 0), a: 0.031 }, { p: from(s * 1.45, 0.74, [s, 0.3, -0.05], 0.09), a: 0.026 },
        { p: from(s * 1.45, 0.74, [s * 0.85, 0.95, 0.05], 0.15), a: 0.016 }, { p: from(s * 1.45, 0.74, [s * 0.52, 1.0, 0.24], 0.22), a: 0.0012 },
      ], onHead);
    }
  }
  if (look.crest === 'ears') {
    for (const s of [-1, 1]) {
      b.tube({ seg: 7, steps: 7, color: look.color, tip: look.crestColor, across: [0, 1, 0] }, [
        { p: from(s * 1.55, 0.42, [s, 0, 0], 0), a: 0.026, b: 0.01 }, { p: from(s * 1.55, 0.42, [s, 0.18, -0.3], 0.08), a: 0.034, b: 0.009 }, { p: from(s * 1.55, 0.42, [s * 0.95, 0.42, -0.6], 0.19), a: 0.001 },
      ], onHead);
    }
  }
}

export { HEAD_HEIGHT };
