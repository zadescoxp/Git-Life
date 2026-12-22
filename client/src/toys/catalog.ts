/** Everything that can be picked up, thrown or knocked over. Sizes are in metres, masses in kilos. */
export type PropShape =
  | { type: 'box'; hx: number; hy: number; hz: number }
  | { type: 'ball'; r: number }
  | { type: 'drum'; r: number; hy: number };

export type PropInfo = {
  shape: PropShape;
  mass: number;
  bounce: number;
  friction: number;
  /** Rolling things need this, or they would roll for ever. */
  spinDrag: number;
};

const box = (hx: number, hy: number, hz: number, mass: number, bounce = 0.15, friction = 0.6): PropInfo =>
  ({ shape: { type: 'box', hx, hy, hz }, mass, bounce, friction, spinDrag: 0.6 });
const ball = (r: number, mass: number, bounce: number, spinDrag = 1.2): PropInfo =>
  ({ shape: { type: 'ball', r }, mass, bounce, friction: 0.7, spinDrag });
const drum = (r: number, hy: number, mass: number): PropInfo =>
  ({ shape: { type: 'drum', r, hy }, mass, bounce: 0.05, friction: 0.8, spinDrag: 1.6 });

export const PROPS = {
  giftGold: box(0.43, 0.36, 0.43, 9),
  giftCream: box(0.43, 0.36, 0.43, 9),
  boombox: box(0.36, 0.2, 0.11, 5),
  cassette: box(0.17, 0.11, 0.03, 0.8, 0.3),
  tape: box(0.21, 0.12, 0.04, 1.2, 0.25),
  handheld: box(0.12, 0.19, 0.04, 1, 0.25),
  joystick: box(0.15, 0.15, 0.15, 1.4, 0.2),
  camera: box(0.17, 0.14, 0.13, 1.6, 0.15),
  skate: box(0.09, 0.17, 0.21, 2.2, 0.2, 0.12),
  robot: box(0.17, 0.27, 0.13, 3, 0.15),
  saucer: drum(0.24, 0.09, 1.4),
  ball: ball(0.19, 1, 0.72, 0.4),
  bauble: ball(0.42, 7, 0.45, 0.5),
  snowball: ball(0.1, 0.6, 0, 0.5),
  snowmanBase: drum(0.5, 0.42, 34),
  snowmanBody: drum(0.36, 0.3, 15),
  snowmanHead: drum(0.27, 0.27, 7),
} as const satisfies Record<string, PropInfo>;

export type PropKind = keyof typeof PROPS;
export const PROP_KINDS = Object.keys(PROPS) as PropKind[];

/** What can be inside a present. */
export const TOYS = ['boombox', 'cassette', 'tape', 'handheld', 'joystick', 'camera', 'skate', 'robot', 'saucer', 'ball'] as const satisfies readonly PropKind[];

export const PROP_NAMES: Record<PropKind, string> = {
  giftGold: 'present', giftCream: 'present', boombox: 'boombox', cassette: 'mixtape', tape: 'video tape', handheld: 'pocket game',
  joystick: 'joystick', camera: 'instant camera', skate: 'roller skate', robot: 'tin robot', saucer: 'flying saucer', ball: 'bouncy ball',
  bauble: 'giant bauble', snowball: 'snowball', snowmanBase: "snowman's base", snowmanBody: "snowman's middle", snowmanHead: "snowman's head",
};

export const isGift = (kind: PropKind) => kind === 'giftGold' || kind === 'giftCream';

export type PropSpec = {
  kind: PropKind;
  /** Centre of the object. */
  x: number;
  y: number;
  z: number;
  yaw?: number;
  scale?: number;
  tint?: string;
};
