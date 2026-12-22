import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { cameraFrustum, InstanceSet } from '../gfx/instances';
import type { SetSpec } from '../theme/types';
import { FRAME } from './order';

/** Everything that stands still. */
export function City({ sets, distance, shadowRange }: { sets: readonly SetSpec[]; distance: number; shadowRange: number }) {
  const instances = useMemo(() => sets.filter((s) => s.items.length > 0).map((s) => new InstanceSet(s.name, s.items, s.levels)), [sets]);
  useEffect(() => () => instances.forEach((i) => i.dispose()), [instances]);
  useFrame(({ camera }) => {
    camera.updateMatrixWorld();
    const frustum = cameraFrustum(camera);
    for (const set of instances) set.update(frustum, camera.position, distance, shadowRange * 0.8);
  }, FRAME.world);
  return <>{instances.map((set) => <primitive key={set.group.name} object={set.group} />)}</>;
}
