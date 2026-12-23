import { PLACE } from '@commit-city/shared';
import { planet } from '../world/hotels';
import type { Theme } from './types';

/** A clear autumn evening with no decorations. Mostly here to prove the season comes off cleanly. */
export const plainTheme: Theme = {
  id: 'plain',
  name: 'Plain evening',
  day: {
    sky: { zenith: '#0b3fae', mid: '#1f6ad6', horizon: '#93cdf0', glow: '#ffd9b8' },
    light: [1.18, 1.1, 0.98],
    shade: [0.47, 0.45, 0.8],
    cloud: { lit: '#fffaf0', mid: '#e6d6ee', shade: '#a99ddb' },
    water: { deep: '#0c3a9c', shallow: '#23a6a8' },
    lamps: 0.12,
    fogDensity: 0.0022,
  },
  night: {
    sky: { zenith: '#05061a', mid: '#0f1a55', horizon: '#33449f', glow: '#5a1f5a' },
    light: [0.44, 0.52, 0.98],
    shade: [0.13, 0.15, 0.4],
    cloud: { lit: '#4a5fc0', mid: '#28367f', shade: '#161d55' },
    water: { deep: '#070a2a', shallow: '#123a6b' },
    lamps: 0.95,
    fogDensity: 0.0036,
  },
  ground: { snow: 0, snowColor: '#dfe8ff', grassColor: '#4f9a4c' },
  frost: 0,
  snowfall: false,
  greeting: 'A clear, quiet evening.',
  halos: [],
  decorated: 0,
  lampOverlay: () => null,
  scene: () => ({
    sets: [{ name: 'planet', items: [{ x: PLACE.round.x, z: PLACE.round.z }], levels: [{ geometries: [planet()], maxDistance: 400, castShadow: true }] }],
    lights: [], occluders: [], props: [], stickers: [],
    colliders: [{ shape: 'cylinder', x: PLACE.round.x, y: 0, z: PLACE.round.z, hx: 2.6, hz: 0, height: 7, blocksCamera: true }],
  }),
};
