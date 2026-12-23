import { doorZ, PLACE } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Matrix4 } from 'three';
import { LooseSet } from '../gfx/loose';
import { doors } from '../sim/doors';
import { doorLeaf } from '../world/casino';
import { FRAME } from './order';

const m = new Matrix4();
const turn = new Matrix4().makeRotationY(Math.PI);

/** Two leaves that slide away into the walls. */
export function Doors() {
  const leaves = useMemo(() => new LooseSet(doorLeaf(), 2, { shadow: true }), []);
  useEffect(() => () => leaves.dispose(), [leaves]);
  useFrame(() => {
    const e = doors.open * doors.open * (3 - 2 * doors.open);
    leaves.begin();
    leaves.push(m.makeTranslation(e * PLACE.doorHalf, 0, doorZ + PLACE.wall / 2), '#ffffff', 3);
    leaves.push(m.makeTranslation(-e * PLACE.doorHalf, 0, doorZ + PLACE.wall / 2).multiply(turn), '#ffffff', 3);
    leaves.end();
  }, FRAME.world);
  return <primitive object={leaves.mesh} />;
}
