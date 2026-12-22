import { avenueAngle, CITY, createRng, distanceToAvenue, RING_ROADS } from '@commit-city/shared';
import { GeoBuilder } from '../../gfx/geo';
import type { InstanceItem } from '../../gfx/instances';
import { LIGHT, PALETTE as P } from '../../gfx/palette';
import { pine } from '../../world/props';
import type { StreetPlan } from '../../world/streets';
import type { SceneParts, Theme } from '../types';
import { BIG_TREE, bigTree, gateArch, marketStall, snowDrift } from './market';
import { homeOverlay, lampOverlay, lightString } from './overlays';

const FROST = 0.62;
const STALL_RADIUS = 18.6;

function scene(streets: StreetPlan): SceneParts {
  const rng = createRng(1224);
  const parts: SceneParts = { sets: [], lights: [], occluders: [], colliders: [], props: [], stickers: [] };
  const at = (angle: number, radius: number) => ({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius });
  const facingIn = (p: { x: number; z: number }) => Math.atan2(-p.x, -p.z);
  const step = (Math.PI * 2) / CITY.avenueCount;

  // The tree.
  parts.sets.push({
    name: 'big-tree',
    items: [{ x: 0, z: 0 }],
    levels: [
      { geometries: [bigTree('near')], maxDistance: 75, castShadow: true },
      { geometries: [bigTree('far')], maxDistance: 1000 },
    ],
  });
  parts.lights.push({ x: 0, z: 0, radius: 34, reach: 13, color: '#ffae5c', strength: 1.15 });
  for (let i = 0; i < 8; i++) {
    const p = at((i / 8) * Math.PI * 2, 7);
    parts.lights.push({ ...p, radius: 8, reach: 6, color: ['#ff8a4a', '#ffc46a', '#ff6a50', '#ffb860'][i % 4]!, strength: 0.42 });
  }
  parts.occluders.push({ x: 0, z: 0, yaw: 0, hx: BIG_TREE.plinthRadius, hz: 0, round: true, strength: 0.55 });
  parts.colliders.push(
    { shape: 'cylinder', x: 0, y: 0, z: 0, hx: BIG_TREE.plinthRadius + 0.1, hz: 0, height: 0.75 },
    { shape: 'cylinder', x: 0, y: 0, z: 0, hx: 3, hz: 0, height: 26, blocksCamera: true },
  );

  // Market stalls, two between each pair of avenues, facing the tree.
  const stalls: InstanceItem[][] = [[], [], []];
  const awnings = [P.red, P.green, P.red, '#2f5fa8', P.red, P.green];
  const giftSpots: { x: number; z: number; yaw: number; size: number }[] = [];
  let stallIndex = 0;
  /** Each stall's counter and side walls have picked up a few stickers over the years. */
  const addStickers = (p: { x: number; z: number }, yaw: number, seed: number) => {
    const put = (lx: number, ly: number, lz: number, nx: number, nz: number, size: number, art: number) => {
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      parts.stickers.push({
        art: art % 16, x: p.x + lx * c + lz * s, y: ly, z: p.z - lx * s + lz * c, nx: nx * c + nz * s, ny: 0, nz: -nx * s + nz * c,
        spin: rng.range(-0.35, 0.35), size,
      });
    };
    for (const i of [0, 2]) put(-1.25 + i * 1.25 + rng.range(-0.2, 0.2), rng.range(0.4, 0.58), 1.035, 0, 1, rng.range(0.5, 0.62), seed * 3 + i);
    for (const side of [-1, 1]) put(side * 1.726, rng.range(0.45, 0.6), rng.range(-0.4, 0.4), side, 0, rng.range(0.55, 0.72), seed * 5 + side + 8);
    put(rng.range(-0.8, 0.8), rng.range(1.2, 1.7), -1.095, 0, -1, 1.1, seed * 7 + 3);
  };
  for (let k = 0; k < CITY.avenueCount; k++) {
    const a = avenueAngle(k);
    for (const o of [step * 0.31, step * 0.69]) {
      const p = at(a + o, STALL_RADIUS);
      const yaw = facingIn(p);
      stalls[stallIndex % 3]!.push({ ...p, yaw, tint: awnings[stallIndex % awnings.length], seed: stallIndex });
      const front = at(a + o, STALL_RADIUS - 2);
      parts.lights.push({ ...front, radius: 7, reach: 3, color: LIGHT.warm, strength: 1.5 });
      parts.colliders.push({ shape: 'box', ...p, y: 0, hx: 1.9, hz: 1.2, height: 3, yaw, blocksCamera: true });
      parts.occluders.push({ ...p, yaw, hx: 1.8, hz: 1.1 });
      const beside = at(a + o + (o < step / 2 ? 0.155 : -0.155), STALL_RADIUS - 0.1);
      giftSpots.push({ ...beside, yaw, size: 0 });
      addStickers(p, yaw, stallIndex);
      stallIndex += 1;
    }
  }
  stalls.forEach((items, goods) =>
    parts.sets.push({
      name: `stall-${goods}`,
      items,
      levels: [
        { geometries: [marketStall('near', goods)], maxDistance: 45, castShadow: true },
        { geometries: [marketStall('far', goods)], maxDistance: 190 },
      ],
    }),
  );

  // Arches over the ways in.
  const arches: InstanceItem[] = [];
  for (let k = 0; k < CITY.avenueCount; k++) {
    const a = avenueAngle(k);
    const p = at(a, 25.4);
    const yaw = Math.atan2(p.x, p.z);
    arches.push({ ...p, yaw });
    parts.lights.push({ ...p, radius: 8, reach: 6, color: LIGHT.warm, strength: 0.5 });
    for (const s of [-1, 1]) {
      const post = { x: p.x - Math.sin(a) * 4.6 * s, z: p.z + Math.cos(a) * 4.6 * s };
      parts.colliders.push({ shape: 'box', ...post, y: 0, hx: 0.38, hz: 0.38, height: 5, yaw });
    }
  }
  parts.sets.push({
    name: 'arch',
    items: arches,
    levels: [
      { geometries: [gateArch('near')], maxDistance: 38, castShadow: true },
      { geometries: [gateArch('far')], maxDistance: 220 },
    ],
  });

  // Presents round the tree, by the stalls, and stacked inside each arch. Every one is loose.
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + rng.range(-0.05, 0.05);
    const p = at(angle, rng.range(7, 7.5));
    if (distanceToAvenue(p.x, p.z).distance < 1.4) continue;
    giftSpots.push({ ...p, yaw: facingIn(p), size: i % 3 === 0 ? 1 : 0 });
  }
  for (let k = 0; k < CITY.avenueCount; k++) {
    const p = at(avenueAngle(k) + (k % 2 ? 0.2 : -0.2), 21.4);
    giftSpots.push({ ...p, yaw: facingIn(p), size: 2 });
  }
  const papers = ['#e0312f', '#1f8f63', '#3a78e8', '#ff7fae', '#7a4fe0', '#1fa59a'];
  for (const spot of giftSpots) {
    // Bricklaid rows: 2-1, or 3-2-1 for the big stacks. Each row rests on the one below.
    const rows = spot.size === 2 ? 3 : 2;
    const s = spot.size === 1 ? 1.08 : rng.range(0.78, 0.95);
    const wide = 0.95 * s;
    for (let row = 0; row < rows; row++) {
      const n = rows - row;
      for (let i = 0; i < n; i++) {
        const along = (i - (n - 1) / 2) * wide;
        parts.props.push({
          kind: rng.chance(0.5) ? 'giftGold' : 'giftCream',
          x: spot.x + Math.cos(spot.yaw) * along,
          y: (0.36 + row * 0.725) * s,
          z: spot.z - Math.sin(spot.yaw) * along,
          yaw: spot.yaw + rng.range(-0.05, 0.05),
          scale: s,
          tint: rng.pick(papers),
        });
      }
    }
    parts.occluders.push({ x: spot.x, z: spot.z, yaw: spot.yaw, hx: (wide * rows) / 2, hz: 0.4 * s, strength: 0.4 });
  }

  // Giant chrome baubles that somebody forgot to hang.
  const chrome = ['#ff5a5a', '#ffd24a', '#7fe8d8', '#ff8fc8', '#8fb4ff', '#ffffff'];
  for (let i = 0; i < 9; i++) {
    const p = at(i * 2.4 + 0.5, 9.4 + (i % 3) * 1.3);
    const scale = rng.range(0.75, 1.25);
    parts.props.push({ kind: 'bauble', ...p, y: 0.42 * scale, scale, tint: chrome[i % chrome.length] });
  }

  // Snowmen: a few in the square, one or two along each ring road. Three loose pieces each.
  const scarves = [P.red, P.green, P.blue, P.gold];
  let built = 0;
  const addSnowman = (p: { x: number; z: number }, yaw: number, scale: number) => {
    const tint = scarves[built++ % scarves.length];
    for (const [kind, y] of [['snowmanBase', 0.42], ['snowmanBody', 1.142], ['snowmanHead', 1.714]] as const) parts.props.push({ kind, ...p, y: y * scale, yaw, scale, tint });
  };
  for (const k of [0, 1, 3, 4]) {
    const p = at(avenueAngle(k) + (k % 2 ? 0.3 : -0.3), 13.4);
    addSnowman(p, Math.atan2(p.x, p.z) + rng.range(-0.4, 0.4), rng.range(0.95, 1.2));
  }
  for (const ring of RING_ROADS.slice(1)) {
    for (let k = 0; k < CITY.avenueCount; k++) {
      const p = at(avenueAngle(k) + rng.range(0.3, 0.8), ring.radius + rng.pick([-6.1, 6.1]));
      addSnowman(p, Math.atan2(p.x, p.z) + (Math.hypot(p.x, p.z) > ring.radius ? Math.PI : 0), rng.range(0.8, 1.05));
    }
  }

  // Two lit pines flank each arch.
  const gateTrees: InstanceItem[] = [];
  for (let k = 0; k < CITY.avenueCount; k++) {
    for (const s of [-1, 1]) {
      const p = at(avenueAngle(k) + s * 0.252, 24.3);
      gateTrees.push({ ...p, yaw: rng.range(0, 6), scale: rng.range(0.62, 0.74), seed: rng.int(0, 900), scheme: 0 });
      parts.lights.push({ ...p, radius: 5, reach: 3.5, color: LIGHT.warm, strength: 0.45 });
      parts.colliders.push({ shape: 'cylinder', ...p, y: 0, hx: 0.7, hz: 0, height: 4 });
    }
  }
  parts.sets.push({
    name: 'gate-trees',
    items: gateTrees,
    levels: [
      { geometries: [pine('near', 31, FROST)], maxDistance: 70, castShadow: true },
      { geometries: [pine('mid', 31, FROST)], maxDistance: 200 },
    ],
  });

  // Snow pushed up along the kerbs, split in two shapes so it doesn't look stamped.
  const drifts: InstanceItem[][] = [[], []];
  for (const ring of RING_ROADS) {
    const n = Math.floor((Math.PI * 2 * ring.radius) / 4.2);
    for (let i = 0; i < n; i++) {
      if (rng.chance(0.3)) continue;
      const side = rng.pick([-1, 1]);
      if (ring.radius < 40 && side < 0) continue;
      const angle = ((i + rng.range(-0.3, 0.3)) / n) * Math.PI * 2;
      const p = at(angle, ring.radius + side * (rng.chance(0.6) ? 4.25 : 6.3));
      if (distanceToAvenue(p.x, p.z).distance < 6.5) continue;
      drifts[i % 2]!.push({ ...p, yaw: Math.atan2(p.x, p.z) + rng.range(-0.25, 0.25), scale: [rng.range(0.7, 1.4), rng.range(0.6, 1.2), rng.range(0.6, 1)] });
    }
  }
  for (let k = 0; k < CITY.avenueCount; k++) {
    const a = avenueAngle(k);
    for (let along = 38; along < CITY.avenueEnd; along += rng.range(2.6, 6)) {
      if (RING_ROADS.some((r) => Math.abs(along - r.radius) < 7)) continue;
      const side = rng.pick([-1, 1]) * (rng.chance(0.6) ? 4.25 : 6.3);
      drifts[k % 2]!.push({
        x: Math.cos(a) * along - Math.sin(a) * side,
        z: Math.sin(a) * along + Math.cos(a) * side,
        yaw: -a + rng.range(-0.2, 0.2),
        scale: [rng.range(0.7, 1.4), rng.range(0.6, 1.2), rng.range(0.6, 1)],
      });
    }
  }
  drifts.forEach((items, i) =>
    parts.sets.push({ name: `drifts-${i}`, items, levels: [{ geometries: [snowDrift(40 + i)], maxDistance: 75 }] }),
  );

  // Light strings: down from the tree to the square's lamps, and zigzagging over the avenues.
  const canopy = new GeoBuilder();
  streets.squareLamps.forEach((lamp, i) => {
    if (i % 3 === 1) return;
    const l = Math.hypot(lamp.x, lamp.z);
    lightString(canopy, [(lamp.x / l) * 4.4, 11.4, (lamp.z / l) * 4.4], [lamp.x, 4.45, lamp.z], { spacing: 0.7, sag: 2, size: 0.08, glow: 3.6, wire: true, round: true });
  });
  const single = [{ x: 0, z: 0, scheme: -1 }];
  parts.sets.push({ name: 'canopy', items: single, levels: [{ geometries: [canopy.build()], maxDistance: 260 }] });
  const crossingGeometry = new GeoBuilder();
  lightString(crossingGeometry, [-5.1, 4.4, 0], [5.1, 4.4, 0], { spacing: 0.55, sag: 0.75, size: 0.065, glow: 3.4, wire: true, round: true });
  parts.sets.push({
    name: 'crossings',
    items: streets.lampPairs.map(([l, r], i) => ({
      x: (l.x + r.x) / 2,
      z: (l.z + r.z) / 2,
      yaw: Math.atan2(-(r.z - l.z), r.x - l.x),
      scheme: i % 7 < 3 ? 0 : 1,
      seed: i * 3,
    })),
    levels: [{ geometries: [crossingGeometry.build()], maxDistance: 200 }],
  });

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
  greeting: "You came a long way for this. The market is open and it's snowing.",
  halos: [{ x: 0, y: 11, z: 0, size: 46, color: [1, 0.5, 0.2], strength: 0.1 }],
  decorated: 0.8,
  homeOverlay,
  lampOverlay,
  scene,
};
