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

export type PlayerProfile = {
  id: string;
  username: string;
  character: CharacterId;
};

/** Everyone you can play as. The server will check a player's choice against this list. */
export const CHARACTER_IDS = ['zuno', 'vexa', 'orbo', 'lumi', 'korr', 'pixa'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
