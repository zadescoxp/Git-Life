import { CHARACTER_IDS, type CharacterId } from '@commit-city/shared';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { skirtWeights } from './characters/outfit';
import { rigFor } from './characters/roster';
import { BONE, COAT_ANGLES, skirtPoint } from './characters/skeleton';
import { Person } from './sim/crowd';
import type { PlayerEntry } from './state/players';

/** How far the drawn coat is inside a drawn leg, in metres. Zero or less means it is clear. */
function depth(person: Person, id: CharacterId): number {
  const rig = rigFor(id);
  const { world } = person.pose;
  const l = rig.frame.leg;
  const [p, q, bone, a, b] = Array.from({ length: 5 }, () => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3];
  let worst = -1;
  for (const side of [0, 1]) for (let i = 0; i <= 22; i++) for (let j = 2; j <= 13; j++) {
    const angle = COAT_ANGLES[0] + (COAT_ANGLES[5]! - COAT_ANGLES[0]) * (i / 22);
    const at = skirtPoint(rig, side ? -angle : angle, j / 13);
    p.set(0, 0, 0);
    // The same sum the graphics card does.
    for (const [k, w] of skirtWeights(side, angle, j / 13)) p.addScaledVector(q.set(...at).sub(bone.set(...rig.pivot[k]!)).applyMatrix4(world[k]!), w);
    for (const [from, to, r0, r1] of [[BONE.thighL, BONE.shinL, 1.15, 0.8], [BONE.thighR, BONE.shinR, 1.15, 0.8], [BONE.shinL, BONE.footL, 0.82, 0.62], [BONE.shinR, BONE.footR, 0.82, 0.62]] as const) {
      a.setFromMatrixPosition(world[from]!);
      b.setFromMatrixPosition(world[to]!).sub(a);
      q.copy(p).sub(a);
      const t = Math.min(1, Math.max(0, q.dot(b) / b.lengthSq()));
      worst = Math.max(worst, l * (r0 + (r1 - r0) * t) - q.addScaledVector(b, -t).length());
    }
  }
  return worst;
}

describe('coats', () => {
  for (const [name, speed] of [['standing', 0], ['walking', 3.4], ['running', 7.4]] as const) {
    it(`never let a leg through while ${name}`, () => {
      for (const id of CHARACTER_IDS) {
        const person = new Person(id, 1);
        const entry = { state: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, grounded: true } } as PlayerEntry;
        let worst = -1;
        let through = 0;
        for (let f = 0; f < 420; f++) {
          // Set off, run a curve, then stop dead.
          entry.state.speed = f > 30 && f < 340 ? speed : 0;
          entry.state.yaw += entry.state.speed > 0 ? Math.sin(f / 40) * 0.03 : 0;
          entry.state.x += Math.sin(entry.state.yaw) * entry.state.speed / 60;
          entry.state.z += Math.cos(entry.state.yaw) * entry.state.speed / 60;
          person.update(entry, 1 / 60, 0, { x: 1, z: 0.5 }, { carrying: false, posing: false });
          if (f <= 5) continue;
          const d = depth(person, id);
          worst = Math.max(worst, d);
          if (d > 0.004) through += 1;
        }
        // A hard stop from a run may graze for a frame, by less than the cloth is thick.
        expect(through, id).toBeLessThan(5);
        expect(worst, id).toBeLessThan(0.018);
      }
    });
  }
});
