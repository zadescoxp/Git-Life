import type { Collider } from '@commit-city/shared';
import type { BufferGeometry } from 'three';
import type { BakedLight, Occluder } from '../gfx/bake';
import type { InstanceItem, InstanceLevel } from '../gfx/instances';
import type { Sticker } from '../state/stickers';
import type { PropSpec } from '../toys/catalog';
import type { HomeFeatures, HomeKind } from '../world/homes';
import type { StreetPlan } from '../world/streets';

export type SetSpec = {
  name: string;
  items: InstanceItem[];
  levels: InstanceLevel[];
};

export type WorldCollider = Collider & {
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
 * Everything seasonal goes through this. The city never asks which season it is, so replacing the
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
  /** Share of homes and garden trees that put decorations up. */
  decorated: number;
  /** Extra geometry drawn with each home, such as snow on its roof. */
  homeOverlay(kind: HomeKind, features: HomeFeatures, detail: 'near' | 'far'): BufferGeometry | null;
  lampOverlay(): BufferGeometry | null;
  /** Free-standing things the theme adds to the city. */
  scene(streets: StreetPlan): SceneParts;
};
