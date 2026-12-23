import { createRng, PLACE } from '@commit-city/shared';
import { GeoBuilder } from '../../gfx/geo';
import type { InstanceItem } from '../../gfx/instances';
import { LIGHT, PALETTE as P } from '../../gfx/palette';
import { onRoad, onRound, type SquarePlan } from '../../world/square';
import type { SceneParts, Theme } from '../types';
import { BIG_TREE, bigTree, marketStall, snowDrift } from './market';
import { lampOverlay, lightString } from './overlays';

const FROST = 0.62;
const TREE_SIZE = 0.8;
const { round } = PLACE;

function scene(plan: SquarePlan): SceneParts {
  const rng = createRng(1224);
  const parts: SceneParts = { sets: [], lights: [], occluders: [], colliders: [], props: [], stickers: [] };

  // The tree stands in the fountain.
  const tree = { x: round.x, z: round.z };
  const plinth = BIG_TREE.plinthRadius * TREE_SIZE;
  parts.sets.push({
    name: 'big-tree', items: [{ ...tree, scale: TREE_SIZE }],
    levels: [{ geometries: [bigTree('near')], maxDistance: 60, castShadow: true }, { geometries: [bigTree('far')], maxDistance: 1000, castShadow: true }],
  });
  parts.lights.push({ ...tree, radius: 26, reach: 12, color: '#ffae5c', strength: 1.05 });
  for (let i = 0; i < 6; i++) parts.lights.push({ ...onRound((i / 6) * Math.PI * 2, 9.5), radius: 7, reach: 6, color: ['#ff8a4a', '#ffc46a', '#ff6a50'][i % 3]!, strength: 0.4 });
  parts.occluders.push({ ...tree, yaw: 0, hx: plinth, hz: 0, round: true, strength: 0.55 });
  parts.colliders.push(
    { shape: 'cylinder', ...tree, y: 0, hx: plinth, hz: 0, height: 0.75 },
    { shape: 'cylinder', ...tree, y: 0, hx: 2.6, hz: 0, height: 22, blocksCamera: true },
  );

  // Four market stalls on the south side of the square, facing the tree.
  const awnings = [P.red, P.green, '#2f5fa8', P.red];
  const gifts: { x: number; z: number; yaw: number; size: number }[] = [];
  const stalls: InstanceItem[][] = [[], [], []];
  [-0.62, -0.3, 0.3, 0.62].forEach((a, i) => {
    const p = onRound(a, round.radius + 9.2);
    const yaw = a + Math.PI;
    stalls[i % 3]!.push({ ...p, yaw, tint: awnings[i], seed: i });
    parts.lights.push({ ...onRound(a, round.radius + 7), radius: 7, reach: 3, color: LIGHT.warm, strength: 1.4 });
    parts.colliders.push({ shape: 'box', ...p, y: 0, hx: 1.9, hz: 1.2, height: 3, yaw, blocksCamera: true });
    parts.occluders.push({ ...p, yaw, hx: 1.8, hz: 1.1 });
    gifts.push({ ...onRound(a + 0.105, round.radius + 8.6), yaw, size: i % 2 });
    // The counters and side walls have picked up a few stickers over the years.
    const put = (lx: number, ly: number, lz: number, nx: number, nz: number, size: number, art: number) => {
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      parts.stickers.push({
        art: art % 16, x: p.x + lx * c + lz * s, y: ly, z: p.z - lx * s + lz * c, nx: nx * c + nz * s, ny: 0, nz: -nx * s + nz * c,
        spin: rng.range(-0.35, 0.35), size,
      });
    };
    for (const k of [0, 2]) put(-1.25 + k * 1.25, rng.range(0.4, 0.58), 1.035, 0, 1, 0.56, i * 3 + k);
    for (const side of [-1, 1]) put(side * 1.726, rng.range(0.45, 0.6), rng.range(-0.4, 0.4), side, 0, 0.64, i * 5 + side + 8);
  });
  stalls.forEach((items, goods) => parts.sets.push({
    name: `stall-${goods}`, items,
    levels: [{ geometries: [marketStall('near', goods)], maxDistance: 40, castShadow: true }, { geometries: [marketStall('far', goods)], maxDistance: 160 }],
  }));

  // Presents on the island, and by the casino's front door. Every one is loose.
  for (let i = 0; i < 9; i++) gifts.push({ ...onRound((i / 9) * Math.PI * 2 + 0.35, 9.55), yaw: (i / 9) * Math.PI * 2 + 0.35, size: i % 3 });
  for (const s of [-1, 1]) gifts.push({ x: s * 7.4, z: -5.6, yaw: s * -0.3, size: 2 });
  const papers = ['#e0312f', '#1f8f63', '#3a78e8', '#ff7fae', '#7a4fe0', '#1fa59a'];
  for (const spot of gifts) {
    // Bricklaid rows: 2-1, or 3-2-1 for the big stacks. Each row rests on the one below.
    const rows = spot.size === 2 ? 3 : 2;
    const s = spot.size === 1 ? 1.08 : rng.range(0.78, 0.95);
    const wide = 0.95 * s;
    for (let row = 0; row < rows; row++) for (let i = 0; i < rows - row; i++) {
      const along = (i - (rows - row - 1) / 2) * wide;
      parts.props.push({
        kind: rng.chance(0.5) ? 'giftGold' : 'giftCream', x: spot.x + Math.cos(spot.yaw) * along, y: (0.36 + row * 0.725) * s, z: spot.z - Math.sin(spot.yaw) * along,
        yaw: spot.yaw + rng.range(-0.05, 0.05), scale: s, tint: rng.pick(papers),
      });
    }
    parts.occluders.push({ x: spot.x, z: spot.z, yaw: spot.yaw, hx: (wide * rows) / 2, hz: 0.4 * s, strength: 0.4 });
  }

  // Giant chrome baubles that somebody forgot to hang.
  const chrome = ['#ff5a5a', '#ffd24a', '#7fe8d8', '#ff8fc8', '#8fb4ff', '#ffffff'];
  for (let i = 0; i < 7; i++) {
    const scale = rng.range(0.75, 1.2);
    parts.props.push({ kind: 'bauble', ...onRound(i * 0.9 + 0.75, 11.2 + (i % 3) * 0.7), y: 0.42 * scale, scale, tint: chrome[i % chrome.length] });
  }

  // Snowmen. Three loose pieces each.
  const scarves = [P.red, P.green, P.blue, P.gold];
  const snowmen: [number, number, number][] = [[7.5, 11.2, 0.3], [-7.5, 11.2, -0.3], [27, 44, 2.6], [-28, 43, 3.6], [12, -61, 0.2], [-20, -61.4, 0], [39.5, -12, 1.4], [-39.5, -28, -1.4]];
  snowmen.forEach(([x, z, yaw], i) => {
    const scale = rng.range(0.9, 1.15);
    for (const [kind, y] of [['snowmanBase', 0.42], ['snowmanBody', 1.142], ['snowmanHead', 1.714]] as const) parts.props.push({ kind, x, z, y: y * scale, yaw, scale, tint: scarves[i % 4] });
  });

  // Snow pushed up along the kerbs, split in two shapes so it doesn't look stamped.
  const drifts: InstanceItem[][] = [[], []];
  const drift = (x: number, z: number, yaw: number) => {
    if (rng.chance(0.35) || onRoad(x, z, 0.25)) return;
    drifts[drifts[0]!.length % 2]!.push({ x, z, yaw: yaw + rng.range(-0.25, 0.25), scale: [rng.range(0.7, 1.4), rng.range(0.6, 1.2), rng.range(0.6, 1)] });
  };
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    drift(onRound(a, round.radius - 4.3).x, onRound(a, round.radius - 4.3).z, a);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    drift(s * (PLACE.loop.hx + 4.3), -44 + i * 5, Math.PI / 2);
    drift(s * (4 + i * 4.4), -55.4, 0);
    if (i < 6) drift(s * 4.3, 53 + i * 5, Math.PI / 2);
  }
  drifts.forEach((items, i) => parts.sets.push({ name: `drifts-${i}`, items, levels: [{ geometries: [snowDrift(40 + i)], maxDistance: 75 }] }));

  // Strings of lights from the tree down to every other lamp round the drive.
  const canopy = new GeoBuilder();
  plan.roundLamps.forEach((lamp, i) => {
    if (i % 2) return;
    const [dx, dz] = [lamp.x - round.x, lamp.z - round.z];
    const l = Math.hypot(dx, dz);
    lightString(canopy, [round.x + (dx / l) * 3.4, 9.6, round.z + (dz / l) * 3.4], [lamp.x, 4.45, lamp.z], { spacing: 0.75, sag: 2, size: 0.08, glow: 3.6, wire: true, round: true });
  });
  parts.sets.push({ name: 'canopy', items: [{ x: 0, z: 0, scheme: -1 }], levels: [{ geometries: [canopy.build()], maxDistance: 260 }] });
  return parts;
}

export const christmasTheme: Theme = {
  id: 'christmas',
  name: 'Christmas',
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
  ground: { snow: 1, snowColor: '#f4f2ff', grassColor: '#39543f' },
  frost: FROST,
  snowfall: true,
  greeting: "You came a long way for this. The tables are open and it's snowing.",
  halos: [{ x: round.x, y: 9, z: round.z, size: 46, color: [1, 0.5, 0.2], strength: 0.1 }],
  decorated: 1,
  lampOverlay,
  scene,
};
