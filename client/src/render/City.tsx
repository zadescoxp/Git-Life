import { insideCasino } from '@commit-city/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { cameraFrustum, InstanceSet } from '../gfx/instances';
import { printMaterial } from '../gfx/materials';
import { doors } from '../sim/doors';
import type { SetSpec } from '../theme/types';
import { FRAME } from './order';

/** Everything that stands still. */
export function City({ sets, distance, shadowRange }: { sets: readonly SetSpec[]; distance: number; shadowRange: number }) {
  const instances = useMemo(
    () => sets.filter((s) => s.items.length > 0).map((s) => ({ zone: s.zone, set: new InstanceSet(s.name, s.items, s.levels, s.print ? printMaterial : undefined) })),
    [sets],
  );
  useEffect(() => () => instances.forEach((i) => i.set.dispose()), [instances]);
  useFrame(({ camera }) => {
    camera.updateMatrixWorld();
    const frustum = cameraFrustum(camera);
    const here = insideCasino(camera.position.x, camera.position.z) ? 'inside' : 'outside';
    for (const { zone, set } of instances) {
      const mine = !zone || zone === here;
      set.group.visible = mine || doors.open > 0.01;
      // Each side has its own light, so only things on this side may cast a shadow in it.
      set.shadows(mine);
      if (set.group.visible) set.update(frustum, camera.position, distance, shadowRange * 0.8);
    }
  }, FRAME.world);
  return <>{instances.map(({ set }) => <primitive key={set.group.name} object={set.group} />)}</>;
}
