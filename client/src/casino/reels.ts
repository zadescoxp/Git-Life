import { CASINO } from '@commit-city/shared';
import { BufferAttribute, BufferGeometry } from 'three';
import { onto, symbolArea } from './print';

const STOPS = CASINO.slots.reels[0].length;
export const REEL = { symbol: 0.135, width: 0.165, gap: 0.178, radius: (0.135 * STOPS) / (Math.PI * 2), y: 1.36, z: 0.27 } as const;

/** How far a drum has turned when it rests on a stop. */
export const restAngle = (stop: number) => (stop * Math.PI * 2) / STOPS;

/** A drum with one flat facet per symbol. At rest, stop 0 faces +Z; turning it by k steps brings stop k round. */
export function buildReel(reel: number): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const step = (Math.PI * 2) / STOPS;
  const strip = CASINO.slots.reels[reel]!;
  strip.forEach((symbol, i) => {
    // Later stops are higher up, so a drum rolling towards you counts upwards.
    const edge = (a: number, x: number) => [x, Math.sin(a) * REEL.radius, Math.cos(a) * REEL.radius] as const;
    const [a0, a1] = [(i - 0.5) * step, (i + 0.5) * step];
    const w = REEL.width / 2;
    const quad = [edge(a0, -w), edge(a0, w), edge(a1, w), edge(a0, -w), edge(a1, w), edge(a1, -w)];
    const face = new BufferGeometry();
    face.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
    onto(face, symbolArea(symbol), 2);
    for (const p of quad) {
      pos.push(...p);
      nor.push(0, Math.sin(i * step), Math.cos(i * step));
    }
    uv.push(...(face.getAttribute('uv').array as Float32Array));
  });
  return printed(pos, nor, uv);
}

/** Geometry with everything the shared material expects, printed on rather than painted. */
export function printed(pos: number[], nor: number[], uv: number[], shifts = 0): BufferGeometry {
  const g = new BufferGeometry();
  const n = pos.length / 3;
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aMat', new BufferAttribute(new Float32Array(Array.from({ length: n }, () => [0, 0, shifts, 4]).flat()), 4));
  return g;
}
