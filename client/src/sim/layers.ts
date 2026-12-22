/** Which things can touch which. */
export const LAYER = {
  solid: 1,
  /** Pulls the camera in instead of letting it look through. */
  camera: 2,
  player: 4,
  probe: 8,
  prop: 16,
  ragdoll: 32,
  person: 64,
  /** Props too heavy to walk straight through. */
  heavy: 128,
  held: 256,
  shot: 512,
} as const;

export const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
