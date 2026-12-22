/**
 * What the network will carry in Phase 4. It has no rendering types in it, and animation is
 * derived from it on the client, so a server message and local physics produce the same thing.
 */
export type PlayerState = {
  x: number;
  y: number;
  z: number;
  /** Radians around Y. 0 faces +Z. */
  yaw: number;
  /** Horizontal speed in metres per second. */
  speed: number;
  grounded: boolean;
};

export type PlayerLook = {
  coat: string;
  accent: string;
  trousers: string;
  skin: string;
  hair: string;
};

export type PlayerProfile = {
  id: string;
  username: string;
  look: PlayerLook;
};
