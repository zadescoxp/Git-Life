import { beside, createRng, GANGWAY, PLACE, type Spot } from '@commit-city/shared';
import type { InstanceItem } from '../gfx/instances';
import { HOUSE_TINTS, LIGHT, PALETTE as P } from '../gfx/palette';
import { GeoBuilder } from '../gfx/geo';
import type { SceneParts, SetSpec, Theme } from '../theme/types';
import { balustrade } from './architecture';
import { buildCar, CAR_KINDS, carSize } from './cars';
import { casinoColliders, casinoLights, casinoShell, ropePost } from './casino';
import { CAFE, cafe, cafeTable, FOUNTAIN, fountain, HOTEL, hotel, HOUSE, palm, townhouse } from './hotels';
import { interior } from './interior';
import { ship } from './ship';
import { bench, lampPost, LAMP_HEIGHT, pine } from './props';
import { CAFE_AT, cafeTables, HOTEL_AT, planSquare } from './square';
import { QUAY, seaward, terrainHeight } from './terrain';

const { room, round } = PLACE;

/** Puts the whole place together from the shared layout. */
export function buildScene(theme: Theme): SceneParts {
  const rng = createRng(1863);
  const plan = planSquare();
  const [inside, cruise] = [interior(), ship()];
  const seasonal = theme.scene(plan);
  const own: SceneParts = { sets: [], lights: [], occluders: [], colliders: [...casinoColliders()], props: [], stickers: [] };
  const add = (name: string, items: InstanceItem[], levels: SetSpec['levels']) => own.sets.push({ name, items, levels, zone: 'outside' });
  const decorated = theme.decorated > 0;

  // The three grand buildings.
  add('casino', [{ x: room.x, z: room.z }], [{ geometries: [casinoShell(true)], maxDistance: 75, castShadow: true }, { geometries: [casinoShell(false)], maxDistance: 1000, castShadow: true }]);
  const lit = casinoLights();
  own.lights.push(...lit.lights);
  own.occluders.push(...lit.occluders);
  const big = (name: string, at: Spot, size: { hw: number; hz: number; h: number }, model: (near: boolean) => ReturnType<typeof hotel>) => {
    add(name, [{ ...at, seed: 5, lit: 0.8 }], [{ geometries: [model(true)], maxDistance: 60, castShadow: true }, { geometries: [model(false)], maxDistance: 1000, castShadow: true }]);
    own.colliders.push({ shape: 'box', x: at.x, y: 0, z: at.z, hx: size.hw, hz: size.hz, height: size.h, yaw: at.yaw, blocksCamera: true });
    own.occluders.push({ x: at.x, z: at.z, yaw: at.yaw, hx: size.hw, hz: size.hz });
    for (let i = -2; i <= 2; i++) own.lights.push({ ...beside(at, (i * size.hw) / 2.4, size.hz + 1.5), radius: 8, reach: 5, color: LIGHT.window, strength: 1 });
  };
  big('hotel', HOTEL_AT, HOTEL, hotel);
  big('cafe', CAFE_AT, CAFE, cafe);
  for (const x of [-3.6, -1.7, 1.7, 3.6]) own.colliders.push({ shape: 'cylinder', ...beside(HOTEL_AT, x, HOTEL.hz + 3.1), y: 0, hx: 0.4, hz: 0, height: 4 });
  const tables = cafeTables();
  add('cafe-tables', tables, [{ geometries: [cafeTable()], maxDistance: 70, castShadow: true }]);
  for (const t of tables) own.colliders.push({ shape: 'cylinder', x: t.x, y: 0, z: t.z, hx: 0.5, hz: 0, height: 0.8 });

  // Cars.
  for (const kind of CAR_KINDS) {
    const { hx, hz, height } = carSize(kind);
    const items = plan.cars.filter((c) => c.kind === kind);
    add(`car-${kind}`, items.map((c, i) => ({ ...c, seed: i * 31 })), [{ geometries: [buildCar(kind, true)], maxDistance: 30, castShadow: true }, { geometries: [buildCar(kind, false)], maxDistance: 220, castShadow: true }]);
    for (const c of items) {
      own.colliders.push({ shape: 'box', x: c.x, y: 0, z: c.z, hx: hx - 0.05, hz: hz - 0.1, height: height * 0.72, yaw: c.yaw });
      if (height > 1) own.colliders.push({ shape: 'box', ...beside(c, 0, -0.25), y: 0, hx: hx * 0.72, hz: hz * 0.42, height, yaw: c.yaw });
      own.occluders.push({ x: c.x, z: c.z, yaw: c.yaw, hx: hx - 0.1, hz: hz - 0.1, strength: 1 });
      // Headlights on, to show off.
      own.lights.push({ ...beside(c, 0, hz + 1.6), radius: 3.4, reach: 1.2, color: '#ffe2a8', strength: 0.55 });
    }
  }

  // Velvet ropes down both sides of the carpet, and lamps.
  const ropes: InstanceItem[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    ropes.push({ x: s * 2.25, z: -2.6 + i * 1.9 - 1.9, yaw: -Math.PI / 2 });
    own.colliders.push({ shape: 'box', x: s * 2.25, y: 0, z: -3.55 + i * 1.9, hx: 0.05, hz: 0.95, height: 0.9 });
  }
  add('ropes', ropes.slice(0), [{ geometries: [ropePost()], maxDistance: 60, castShadow: true }]);
  const lampOverlay = theme.lampOverlay();
  add('lamps', plan.lamps.map((l, i) => ({ ...l, seed: i, scheme: 0 })), [
    { geometries: lampOverlay ? [lampPost(true), lampOverlay] : [lampPost(true)], maxDistance: 32, castShadow: true },
    { geometries: [lampPost(false)], maxDistance: 400 },
  ]);
  for (const l of plan.lamps) {
    own.lights.push({ x: l.x, z: l.z, radius: 11, reach: LAMP_HEIGHT + 0.6, color: LIGHT.lamp, strength: 1.45 });
    own.colliders.push({ shape: 'cylinder', x: l.x, y: 0, z: l.z, hx: 0.2, hz: 0, height: 4 });
    own.occluders.push({ x: l.x, z: l.z, yaw: 0, hx: 0.15, hz: 0, round: true, strength: 0.35 });
  }
  add('benches', plan.benches, [{ geometries: [bench()], maxDistance: 60, castShadow: true }]);
  for (const s of plan.benches) own.colliders.push({ shape: 'box', x: s.x, y: 0, z: s.z, hx: 0.85, hz: 0.28, height: 0.5, yaw: s.yaw });
  for (const seed of [0, 1, 2]) {
    add(`palms-${seed}`, plan.palms.filter((_, i) => i % 3 === seed).map((p, i) => ({ ...p, scale: rng.range(0.9, 1.2), decorated, seed: i * 17, scheme: 0 })), [
      { geometries: [palm('near', seed)], maxDistance: 46, castShadow: true }, { geometries: [palm('far', seed)], maxDistance: 300, castShadow: true },
    ]);
  }
  for (const p of plan.palms) {
    own.colliders.push({ shape: 'cylinder', x: p.x, y: 0, z: p.z, hx: 0.32, hz: 0, height: 5 });
    if (decorated) own.lights.push({ x: p.x, z: p.z, radius: 4.5, reach: 5, color: LIGHT.warm, strength: 0.5 });
  }

  // The fountain. The theme decides what stands in the middle of it.
  add('fountain', [{ x: round.x, z: round.z }], [{ geometries: [fountain()], maxDistance: 300, castShadow: true }]);
  own.lights.push({ x: round.x, z: round.z, radius: 13, reach: 2, color: '#6fe0ff', strength: 0.5 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    own.colliders.push({ shape: 'box', x: round.x + Math.sin(a) * FOUNTAIN.outer, y: 0, z: round.z + Math.cos(a) * FOUNTAIN.outer, hx: 1.12, hz: 0.3, height: 0.6, yaw: a });
  }

  // The railing along the sea.
  const rail = (detail: boolean) => {
    const b = new GeoBuilder();
    balustrade(b, 9.2, detail);
    return b.build();
  };
  const rails: InstanceItem[] = Array.from({ length: 10 }, (_, i) => ({ x: -41.4 + i * 9.2, z: QUAY + 0.7 }))
    // The ship's gate stands where one of them was.
    .filter((r) => Math.abs(r.x! - GANGWAY.x) > 1);
  add('sea-rail', rails, [{ geometries: [rail(true)], maxDistance: 34, castShadow: true }, { geometries: [rail(false)], maxDistance: 300 }]);
  const wall = new GeoBuilder();
  wall.box(150, 5, 3.4, 0, -4.94, QUAY - 1.2, P.ivoryShade);
  add('quay', [{ x: 0, z: 0 }], [{ geometries: [wall.build()], maxDistance: 1000 }]);
  own.colliders.push({ shape: 'box', x: 0, y: 0, z: QUAY + 0.5, hx: 60, hz: 0.35, height: 1.15 });

  // Houses: a street of them to the south, then more and more up the hills.
  const houses: InstanceItem[][] = [[], [], []];
  const house = (x: number, z: number, yaw: number, y: number, floors: number) =>
    houses[floors - 3]!.push({ x, y, z, yaw, tint: rng.pick(HOUSE_TINTS), seed: rng.int(0, 900), lit: 0.62 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const [x, z] = [s * (12.5 + i * 8.7), 67 - Math.max(0, i - 3) * 4.5];
    const yaw = Math.PI + s * Math.max(0, i - 3) * 0.3;
    house(x, z, yaw, 0, rng.int(3, 5));
    own.colliders.push({ shape: 'box', x, y: 0, z, hx: HOUSE.w / 2, hz: HOUSE.d / 2, height: 12, yaw, blocksCamera: true });
    own.occluders.push({ x, z, yaw, hx: HOUSE.w / 2, hz: HOUSE.d / 2 });
    own.lights.push({ x: x + Math.sin(yaw) * 6, z: z + Math.cos(yaw) * 6, radius: 6, reach: 4, color: LIGHT.window, strength: 0.7 });
  }
  for (const [r, n] of [[98, 34], [116, 40], [136, 44], [160, 46], [188, 44]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + rng.range(-0.3, 0.3)) / n) * Math.PI * 2;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (seaward(x, z) > 0.02 || rng.chance(0.16) || Math.abs(x) < 7) continue;
    // Set into the slope, facing down it.
    house(x, z, Math.atan2(-x, -z) + rng.range(-0.15, 0.15), Math.min(terrainHeight(x, z), terrainHeight(x * 0.95, z * 0.95)) - 0.6, rng.int(3, 5));
  }
  houses.forEach((items, i) => add(`houses-${i + 3}`, items, [{ geometries: [townhouse(true, i + 3)], maxDistance: 55, castShadow: true }, { geometries: [townhouse(false, i + 3)], maxDistance: 600 }]));

  // Trees between and above them.
  const pines: InstanceItem[][] = [[], [], []];
  for (let i = 0; i < 900; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = PLACE.edge + 5 + Math.pow(rng.next(), 1.3) * (i % 4 ? 190 : 270);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const y = terrainHeight(x, z);
    if ((y < 0.4 && seaward(x, z) > 0.2) || (Math.abs(x) < 6 && r < 120)) continue;
    if (houses.some((list) => list.some((h) => Math.hypot(h.x - x, h.z - z) < 6.5))) continue;
    pines[i % 3]!.push({ x, z, y: y - 0.15, yaw: rng.range(0, 6.3), scale: rng.range(1, 2), decorated: false });
  }
  pines.forEach((items, i) => add(`pines-${i}`, items, [
    { geometries: [pine('near', 11 + i * 7, theme.frost)], maxDistance: 30, castShadow: true },
    { geometries: [pine('mid', 11 + i * 7, theme.frost)], maxDistance: 70 },
    { geometries: [pine('far', 11 + i * 7, theme.frost)], maxDistance: 420 },
  ]));

  const all = [own, { ...seasonal, sets: seasonal.sets.map((s): SetSpec => ({ zone: 'outside', ...s })) }, inside, cruise];
  const occluders = all.flatMap((p) => p.occluders);
  for (const o of occluders) o.strength ??= 0.65;
  return {
    sets: all.flatMap((p) => p.sets), lights: all.flatMap((p) => p.lights), occluders,
    colliders: all.flatMap((p) => p.colliders), props: all.flatMap((p) => p.props), stickers: all.flatMap((p) => p.stickers),
  };
}
