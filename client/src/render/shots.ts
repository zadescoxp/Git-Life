import { plotToWorld, SKYSCRAPER, type Plot } from '@commit-city/shared';
import { Vector3 } from 'three';
import type { CityPhysics } from '../sim/physics';
import { HOME_SETBACK } from '../world/scene';

/** Where you stand outside your own gate: far enough out for the camera to fit in behind you. */
export const DOORSTEP = { x: -2.6, z: 9.8 };
/** The crown and its mast, on top of the storeys. */
const CROWN = 9;
/** How far to turn from straight on, in the order they look best. */
const ANGLES = [-0.42, 0.42, -0.75, 0.75, 0, -1.1, 1.1];

/** Where to stand to see a plot: by the fence for the hut, far enough back to fit a whole tower. */
export function plotShot(plot: Plot, towerFloors: number | null, cardOnLeft: boolean, physics: CityPhysics) {
  const height = towerFloors === null ? 0 : SKYSCRAPER.baseHeight + towerFloors * SKYSCRAPER.floorHeight + CROWN;
  const target = new Vector3(0, height ? height * 0.5 : 2, 0);
  const home = plotToWorld(plot, 0, height ? HOME_SETBACK : 1.5);
  target.x = home.x;
  target.z = home.z;
  const wanted = height ? height * 1.42 : 14;

  const from = (angle: number) => new Vector3(Math.sin(plot.yaw + angle), height ? 0.06 : 0.1, Math.cos(plot.yaw + angle)).normalize();
  let direction = from(height ? 0 : -0.2);
  if (height) {
    // Other towers can stand in the way, so take the first angle with a clear view, or the clearest.
    let best = -1;
    for (const angle of ANGLES) {
      const clear = physics.clearDistance(target, from(angle), wanted);
      if (clear > best) {
        best = clear;
        direction = from(angle);
      }
      if (clear >= wanted) break;
    }
  }
  const position = target.clone().addScaledVector(direction, wanted);
  if (cardOnLeft) {
    // Slide everything left, so the home sits in the half of the screen the card leaves free.
    const slide = new Vector3().crossVectors(direction, new Vector3(0, 1, 0)).normalize().multiplyScalar(0.25 * wanted);
    position.add(slide);
    target.add(slide);
  }
  return { position, target };
}
