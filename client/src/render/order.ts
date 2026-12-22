/** Order of work inside one frame. Negative numbers leave rendering to the post-processing pass. */
export const FRAME = { simulate: -30, camera: -20, world: -10 } as const;
