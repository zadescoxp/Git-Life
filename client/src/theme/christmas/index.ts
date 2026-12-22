import { avenueAngle, CITY, createRng, distanceToAvenue, RING_ROADS } from '@commit-city/shared';
import { GeoBuilder } from '../../gfx/geo';
import type { InstanceItem } from '../../gfx/instances';
import { LIGHT, PALETTE as P } from '../../gfx/palette';
import { pine } from '../../world/props';
import type { StreetPlan } from '../../world/streets';
import type { SceneParts, Theme } from '../types';
import { BIG_TREE, bigTree, gateArch, giftBox, marketStall, snowDrift, snowman } from './market';
import { homeOverlay, lampOverlay, lightString } from './overlays';

const FROST = 0.62;
const STALL_RADIUS = 18.6;

function scene(streets: StreetPlan): SceneParts {
  const rng = createRng(1224);
  const parts: SceneParts = { sets: [], lights: [], occluders: [], colliders: [] };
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
  const giftSpots: { x: number; z: number; spread: number; count: number }[] = [];
  let stallIndex = 0;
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
      giftSpots.push({ ...beside, spread: 0.65, count: 3 });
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

  // Presents under the tree and by the stalls.
  for (let i = 0; i < 16; i++) {
    const p = at((i / 16) * Math.PI * 2 + rng.range(-0.08, 0.08), rng.range(6.5, 7.3));
    if (distanceToAvenue(p.x, p.z).distance < 1.6) continue;
    giftSpots.push({ ...p, spread: 0.7, count: rng.int(2, 4) });
  }
  const papers = [P.red, P.green, '#3f6fc4', P.gold, '#e9edfb', '#a83a56'];
  const gifts: InstanceItem[][] = [[], []];
  for (const spot of giftSpots) {
    let stack = 0;
    for (let i = 0; i < spot.count; i++) {
      const s = rng.range(0.6, 1.15) * (i === spot.count - 1 && spot.count > 2 ? 0.7 : 1);
      const onTop = i === spot.count - 1 && spot.count > 2;
      const angle = rng.range(0, 6.3);
      gifts[rng.int(0, 1)]!.push({
        x: spot.x + (onTop ? 0 : Math.cos(angle + i * 2.4) * spot.spread * 0.7),
        z: spot.z + (onTop ? 0 : Math.sin(angle + i * 2.4) * spot.spread * 0.7),
        y: onTop ? stack : 0,
        yaw: rng.range(0, 1.5),
        scale: s,
        tint: rng.pick(papers),
      });
      stack = Math.max(stack, 0.7 * s);
    }
    parts.occluders.push({ x: spot.x, z: spot.z, yaw: 0, hx: spot.spread, hz: 0, round: true, strength: 0.5 });
    parts.colliders.push({ shape: 'cylinder', x: spot.x, y: 0, z: spot.z, hx: spot.spread + 0.1, hz: 0, height: 0.8 });
  }
  gifts.forEach((items, i) =>
    parts.sets.push({ name: `gifts-${i}`, items, levels: [{ geometries: [giftBox(i ? P.cream : P.gold)], maxDistance: 32, castShadow: true }] }),
  );

  // Snowmen: a few in the square, one or two along each ring road.
  const snowmen: InstanceItem[] = [];
  const scarves = [P.red, P.green, P.blue, P.gold];
  const addSnowman = (p: { x: number; z: number }, yaw: number, scale: number) => {
    snowmen.push({ ...p, yaw, scale, tint: scarves[snowmen.length % scarves.length] });
    parts.occluders.push({ ...p, yaw: 0, hx: 0.5 * scale, hz: 0, round: true, strength: 0.55 });
    parts.colliders.push({ shape: 'cylinder', ...p, y: 0, hx: 0.55 * scale, hz: 0, height: 2 * scale });
  };
  for (const k of [0, 1, 3, 4]) {
    const p = at(avenueAngle(k) + (k % 2 ? 0.3 : -0.3), 13.2);
    addSnowman(p, Math.atan2(p.x, p.z) + rng.range(-0.4, 0.4), rng.range(0.95, 1.2));
  }
  for (const ring of RING_ROADS.slice(1)) {
    for (let k = 0; k < CITY.avenueCount; k++) {
      const p = at(avenueAngle(k) + rng.range(0.3, 0.8), ring.radius + rng.pick([-6.1, 6.1]));
      addSnowman(p, Math.atan2(p.x, p.z) + (Math.hypot(p.x, p.z) > ring.radius ? Math.PI : 0), rng.range(0.8, 1.05));
    }
  }
  parts.sets.push({ name: 'snowmen', items: snowmen, levels: [{ geometries: [snowman()], maxDistance: 85, castShadow: true }] });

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
  sky: { zenith: '#091538', mid: '#1a3272', horizon: '#4a64a8', glow: '#c07a5c', glowDirection: [-0.45, 0, -1], stars: 1 },
  moon: { color: '#a3bcff', intensity: 1.75 },
  ambient: { sky: '#5b7ad0', ground: '#39406f', intensity: 1.15 },
  fogDensity: 0.0052,
  ground: { snow: 1, snowColor: '#dfe8ff', grassColor: '#39543f' },
  frost: FROST,
  snowfall: true,
  greeting: "It's snowing and the market is open.",
  halos: [{ x: 0, y: 11, z: 0, size: 46, color: [1, 0.5, 0.2], strength: 0.16 }],
  decorated: 0.8,
  homeOverlay,
  lampOverlay,
  scene,
};
