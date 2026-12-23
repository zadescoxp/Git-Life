import { doorZ, PLACE } from '@commit-city/shared';
import { players } from '../state/players';

const REACH = 4.4;

/** The casino's sliding doors. They open for anybody who comes near. */
export const doors = {
  /** 0 shut, 1 open. */
  open: 0,
  update(dt: number) {
    let near = false;
    const z = doorZ + PLACE.wall / 2;
    for (const { state } of players.entries.values()) if (Math.abs(state.x) < 4 && Math.abs(state.z - z) < REACH && state.seat === undefined) near = true;
    this.open = Math.min(1, Math.max(0, this.open + (near ? 1 : -1) * dt * 1.7));
  },
};
