import type { V3 } from './surface';

/** Bones in an order where parents come first. Left is +X; everyone faces +Z. */
export const BONE = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10,
  thighL: 11, shinL: 12, footL: 13, thighR: 14, shinR: 15, footR: 16,
  /** Six coat chains of three, then two loose tails of three (hair and scarf). */
  coat: 17,
  tailA: 35,
  tailB: 38,
} as const;

export const BONE_COUNT = 41;
export const COAT_CHAINS = 6;
export const CHAIN_LINKS = 3;
/** Where each coat chain hangs, as an angle from the front. The gap at 0 is the coat's opening. */
export const COAT_ANGLES = [0.42, 1.35, 2.55, -2.55, -1.35, -0.42] as const;

export const PARENT: readonly number[] = [
  -1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15,
  ...Array.from({ length: COAT_CHAINS * CHAIN_LINKS }, (_, i) => (i % CHAIN_LINKS === 0 ? 0 : 16 + i)),
  4, 35, 36, 2, 38, 39,
];

/** The proportions that tell one body from another, in metres. */
export type Frame = {
  height: number;
  shoulder: number;
  chest: number;
  waist: number;
  hip: number;
  arm: number;
  leg: number;
  neck: number;
};

export type Rig = {
  frame: Frame;
  /** Scale from the 1.86 m reference. */
  s: number;
  pivot: V3[];
  chinY: number;
  headHeight: number;
  waistY: number;
  hemY: number;
};

export const HEAD_HEIGHT = 0.282;

/** Joint positions for a body standing with arms a little away from its sides. */
export function buildRig(frame: Frame, hem: number, tails: { a?: V3[]; b?: V3[] }): Rig {
  const s = frame.height / 1.86;
  const y = (v: number) => v * s;
  const pivot: V3[] = [];
  const sh = frame.shoulder - 0.012;
  const hipX = frame.hip * 0.56;
  pivot[BONE.hips] = [0, y(0.98), 0];
  pivot[BONE.spine] = [0, y(1.1), 0];
  pivot[BONE.chest] = [0, y(1.28), 0];
  pivot[BONE.neck] = [0, y(1.555), -0.012];
  pivot[BONE.head] = [0, y(1.635), 0.004];
  for (const [side, arm, fore, hand, thigh, shin, foot] of [
    [1, BONE.armL, BONE.foreL, BONE.handL, BONE.thighL, BONE.shinL, BONE.footL],
    [-1, BONE.armR, BONE.foreR, BONE.handR, BONE.thighR, BONE.shinR, BONE.footR],
  ] as const) {
    pivot[arm] = [side * sh, y(1.49), -0.008];
    pivot[fore] = [side * (sh + 0.05), y(1.205), -0.018];
    pivot[hand] = [side * (sh + 0.074), y(0.95), 0.01];
    pivot[thigh] = [side * hipX, y(0.95), 0];
    pivot[shin] = [side * (hipX + 0.006), y(0.515), 0.008];
    pivot[foot] = [side * (hipX + 0.01), y(0.092), -0.012];
  }
  const waistY = y(1.06);
  const hemY = hem;
  const rig: Rig = { frame, s, pivot, chinY: y(1.86) - HEAD_HEIGHT + 0.02, headHeight: HEAD_HEIGHT, waistY, hemY };
  COAT_ANGLES.forEach((angle, c) => {
    for (let k = 0; k < CHAIN_LINKS; k++) pivot[BONE.coat + c * CHAIN_LINKS + k] = skirtPoint(rig, angle, k / CHAIN_LINKS);
  });
  const spare: V3[] = [[0, y(1.7), -0.1], [0, y(1.6), -0.12], [0, y(1.5), -0.13]];
  for (let k = 0; k < 3; k++) {
    pivot[BONE.tailA + k] = tails.a?.[k] ?? spare[k]!;
    pivot[BONE.tailB + k] = tails.b?.[k] ?? spare[k]!;
  }
  return rig;
}

/** The hanging part of a coat: `v` runs from the waist (0) to the hem (1). */
export function skirtPoint(rig: Rig, angle: number, v: number, out = 0): V3 {
  const f = rig.frame;
  const flare = v ** 0.8;
  const rx = f.waist + 0.026 + (f.hip + 0.03 - f.waist) * Math.min(1, v * 3.2) + 0.075 * flare + out;
  const rz = f.waist * 0.74 + 0.03 + (f.hip * 0.2) * Math.min(1, v * 3.2) + 0.1 * flare + out;
  return [Math.sin(angle) * rx, rig.waistY + (rig.hemY - rig.waistY) * v, Math.cos(angle) * rz - 0.004];
}
