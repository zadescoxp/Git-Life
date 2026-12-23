import type { PlayerProfile, PlayerState } from '@commit-city/shared';

export type PlayerEntry = {
  profile: PlayerProfile;
  /** What gets drawn. */
  state: PlayerState;
  /** Latest state received. Remote players ease towards it; the local player sets both. */
  target: PlayerState;
};

/**
 * Every player in the world, local and remote. It has no React or Three.js in it: physics, passers-by
 * and the live connection write to it, and the renderer only reads.
 */
export class PlayerStore {
  readonly entries = new Map<string, PlayerEntry>();
  /** Goes up when someone joins or leaves, so the renderer knows to refresh colours. */
  roster = 0;

  join(profile: PlayerProfile, state: PlayerState) {
    this.entries.set(profile.id, { profile, state: { ...state }, target: { ...state } });
    this.roster += 1;
  }

  leave(id: string) {
    if (this.entries.delete(id)) this.roster += 1;
  }

  /** For the local player: takes effect at once. */
  set(id: string, state: PlayerState) {
    const e = this.entries.get(id);
    if (!e) return;
    Object.assign(e.state, state, { seat: state.seat });
    Object.assign(e.target, state, { seat: state.seat });
  }

  /** For everyone else: smoothed by `ease`. */
  receive(id: string, state: PlayerState) {
    const e = this.entries.get(id);
    if (e) Object.assign(e.target, state, { seat: state.seat });
  }

  ease(dt: number, localId: string) {
    const k = 1 - Math.exp(-12 * dt);
    for (const [id, { state, target }] of this.entries) {
      if (id === localId) continue;
      state.x += (target.x - state.x) * k;
      state.y += (target.y - state.y) * k;
      state.z += (target.z - state.z) * k;
      state.yaw += angleDelta(state.yaw, target.yaw) * k;
      state.speed += (target.speed - state.speed) * k;
      state.grounded = target.grounded;
      state.seat = target.seat;
    }
  }
}

export function angleDelta(from: number, to: number): number {
  return ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
}

export const players = new PlayerStore();
export const LOCAL_ID = 'local';
