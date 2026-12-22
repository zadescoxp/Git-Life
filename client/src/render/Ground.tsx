import { createRng } from '@commit-city/shared';
import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry } from 'three';
import { groundMaterial, cityMaterial } from '../gfx/materials';
import { GeoBuilder, MODE } from '../gfx/geo';
import { seaward, terrainHeight } from '../world/terrain';

/** Flat disc under the city, rising into hills. Roads and paving are drawn by the ground shader. */
function buildGround() {
  const radii = [0, 8, 16, 25, 40, 60, 85, 110, 135, 155, 162, 168, 176, 186, 198, 212, 228, 246, 268, 294, 326, 364, 410, 470, 540];
  const segments = 180;
  const pos: number[] = [];
  const index: number[] = [];
  radii.forEach((r) => {
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      pos.push(x, terrainHeight(x, z), z);
    }
  });
  const w = segments + 1;
  for (let j = 0; j < radii.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * w + i;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = pos.length / 3;
  g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aMat', new BufferAttribute(new Float32Array(n * 4), 4));
  return g;
}

/** Two jagged ranges far enough out that the haze turns them into silhouettes. */
function buildMountains() {
  const b = new GeoBuilder();
  for (const [distance, peak, steps, seed] of [[440, 78, 84, 5], [560, 145, 72, 9]] as const) {
    const rng = createRng(seed);
    const crest = Array.from({ length: steps }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      // The range sinks away where the sea is.
      const open = 1 - seaward(Math.cos(a), Math.sin(a));
      const swell = 0.55 + 0.25 * Math.sin(a * 3 + seed) + 0.2 * Math.sin(a * 7 + seed * 2);
      return open * peak * swell * (i % 2 ? rng.range(0.5, 0.75) : rng.range(0.85, 1.15));
    });
    const rows = [0, 0.35, 0.7, 1];
    const jitter = rows.map(() => crest.map(() => [rng.range(-1, 1), rng.range(-1, 1)] as const));
    const at = (i: number, row: number): [number, number, number] => {
      const k = i % steps;
      const t = rows[row]!;
      const [ja, jr] = jitter[row]![k]!;
      const a = ((k + ja * 0.3 * (row % 3 ? 1 : 0)) / steps) * Math.PI * 2;
      const r = distance + t * peak * 0.9 + jr * 7;
      return [Math.cos(a) * r, crest[k]! * t - 8 + (row === 1 || row === 2 ? jr * crest[k]! * 0.1 : 0), Math.sin(a) * r];
    };
    const points: number[] = [];
    for (let i = 0; i < steps; i++) {
      for (let row = 0; row < rows.length - 1; row++) {
        const [p, q, u, v] = [at(i, row), at(i + 1, row), at(i, row + 1), at(i + 1, row + 1)];
        points.push(...p, ...q, ...u, ...q, ...v, ...u);
      }
    }
    b.tris(points, '#7c7fd0', { mode: MODE.solid });
  }
  return b.build();
}

export function Ground() {
  const [ground, mountains] = useMemo(() => [buildGround(), buildMountains()], []);
  return (
    <>
      <mesh geometry={ground} material={groundMaterial} receiveShadow frustumCulled={false} />
      <mesh geometry={mountains} material={cityMaterial} frustumCulled={false} />
    </>
  );
}
