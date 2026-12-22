import type { Theme } from './types';

/** A clear autumn evening with no decorations. Mostly here to prove the season comes off cleanly. */
export const plainTheme: Theme = {
  id: 'plain',
  name: 'Plain evening',
  sky: { zenith: '#0a1130', mid: '#1b2c5e', horizon: '#4c5a8e', glow: '#b8623c', glowDirection: [-0.35, 0, -1], stars: 1 },
  moon: { color: '#a9bcff', intensity: 1.5 },
  ambient: { sky: '#5870b8', ground: '#2a3040', intensity: 1.1 },
  fogDensity: 0.0042,
  ground: { snow: 0, snowColor: '#dfe8ff', grassColor: '#3c5a45' },
  frost: 0,
  snowfall: false,
  greeting: 'A clear, quiet evening.',
  halos: [],
  decorated: 0,
  homeOverlay: () => null,
  lampOverlay: () => null,
  scene: () => ({ sets: [], lights: [], occluders: [], colliders: [] }),
};
