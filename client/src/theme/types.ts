import type { BufferGeometry } from 'three';
import type { BakedLight, Occluder } from '../gfx/bake';
import type { InstanceItem, InstanceLevel } from '../gfx/instances';
import type { Sticker } from '../state/stickers';
import type { PropSpec } from '../toys/catalog';
import type { SquarePlan } from '../world/square';

export type SetSpec = {
  name: string;
  items: InstanceItem[];
  levels: InstanceLevel[];
  /** Which side of the walls it is on: in the casino, in the ship's salon, or out of doors. What can't be seen from where you are is skipped. */
  zone?: 'inside' | 'outside' | 'salon';
  /** Uses the printed sheet for its colours. */
  print?: boolean;
};

export type WorldCollider = {
  shape: 'box' | 'cylinder';
  /** The middle of its base. */
  x: number;
  y: number;
  z: number;
  /** Half size. For a cylinder, `hx` is the radius. */
  hx: number;
  hz: number;
  height: number;
  yaw?: number;
  /** The camera pulls in rather than looking through these. */
  blocksCamera?: boolean;
};

export type SceneParts = {
  sets: SetSpec[];
  lights: BakedLight[];
  occluders: Occluder[];
  colliders: WorldCollider[];
  /** Things that can be pushed, carried and thrown. */
  props: PropSpec[];
  /** Stickers already in town. */
  stickers: Sticker[];
};

/** The look of one time of day. The sky, both light tones, the clouds and the sea all come from here. */
export type Hour = {
  sky: { zenith: string; mid: string; horizon: string; glow: string };
  /** Direct light and shadow. Surfaces are multiplied by one or the other. */
  light: [number, number, number];
  shade: [number, number, number];
  cloud: { lit: string; mid: string; shade: string };
  water: { deep: string; shallow: string };
  /** Strength of street lamps and windows on their surroundings. */
  lamps: number;
  fogDensity: number;
};

/**
 * Everything seasonal goes through this. The town never asks which season it is, so replacing the
 * holidays means writing another object like this one and changing ACTIVE_THEME.
 */
export type Theme = {
  id: string;
  name: string;
  day: Hour;
  night: Hour;
  ground: { snow: number; snowColor: string; grassColor: string };
  /** 0 to 1: how white the tips of the pines are. */
  frost: number;
  snowfall: boolean;
  /** One line on the start screen. */
  greeting: string;
  /** Wide soft glows around landmarks. */
  halos: { x: number; y: number; z: number; size: number; color: [number, number, number]; strength: number }[];
  /** 0 or 1: whether the palms have lights on. */
  decorated: number;
  lampOverlay(): BufferGeometry | null;
  /** Free-standing things the theme adds, including whatever stands in the fountain. */
  scene(plan: SquarePlan): SceneParts;
};
