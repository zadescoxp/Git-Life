/**
 * Where somebody is. It has no rendering types in it, and animation is derived from it on the
 * client, so a server message and local physics produce the same thing.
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
  /** Height of the seat they are on, when they are sitting. */
  seat?: number;
};

export type PlayerProfile = {
  id: string;
  username: string;
  character: CharacterId;
  /** Played by the computer. */
  bot?: boolean;
};

/** Everyone you can play as. The server checks a player's choice against this list. */
export const CHARACTER_IDS = ['zuno', 'vexa', 'orbo', 'lumi', 'korr', 'pixa'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
