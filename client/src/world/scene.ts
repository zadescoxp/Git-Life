import { CITY, createRng, homeColliders, plotToWorld, SKYSCRAPER, type HomeTier, type Plot, type Rng } from '@commit-city/shared';
import type { InstanceItem, InstanceLevel } from '../gfx/instances';
import { LIGHT, WALL_TINTS } from '../gfx/palette';
import type { Resident } from '../mock/residents';
import type { SceneParts, SetSpec, Theme } from '../theme/types';
import { buildHome, homeFeatures, HOME_KINDS, type HomeKind } from './homes';
import { bench, forSaleSign, lampPost, LAMP_HEIGHT, pine, yard } from './props';
import { planStreets } from './streets';
import { seaward, terrainHeight } from './terrain';

export type CityScene = SceneParts & {
  /** Where chimney smoke rises. */
  smoke: { x: number; y: number; z: number }[];
  /** Your own home is kept out of `sets`, because it changes while the city stands still. */
  mine: { plot: Plot; item: InstanceItem };
  homeLevels: Record<HomeKind, InstanceLevel[]>;
};

/** Homes sit back from the street, leaving room for a front garden. */
export const HOME_SETBACK = -1.6;
const HAS_YARD: readonly HomeTier[] = ['mudHut', 'cabin', 'smallHouse', 'largeHouse'];

function tintFor(tier: HomeTier, rng: Rng): string | undefined {
  return tier in WALL_TINTS ? rng.pick(WALL_TINTS[tier as keyof typeof WALL_TINTS]) : undefined;
}

/** Towers step in as they rise, like the ones on the posters. */
function stackTower(base: InstanceItem, seed: number, floors: number) {
  const step = (i: number) => (i < floors * 0.55 ? 1 : i < floors * 0.82 ? 0.84 : 0.7);
  return {
    floors: Array.from({ length: floors }, (_, i): InstanceItem => ({
      ...base, y: SKYSCRAPER.baseHeight + i * SKYSCRAPER.floorHeight, scale: [step(i), 1, step(i)], seed: (seed % 997) + i * 14,
    })),
    crown: { ...base, y: SKYSCRAPER.baseHeight + floors * SKYSCRAPER.floorHeight, scale: 0.72 } as InstanceItem,
  };
}

/** What stands on your plot: the mud hut, or a skyscraper of this many storeys to look forward to. */
export function myHomeSets({ mine, homeLevels }: Pick<CityScene, 'mine' | 'homeLevels'>, towerFloors: number | null): SetSpec[] {
  const set = (kind: HomeKind, items: InstanceItem[]): SetSpec => ({ name: `mine-${kind}`, items, levels: homeLevels[kind] });
  if (towerFloors === null) return [set('mudHut', [mine.item])];
  const base: InstanceItem = { ...mine.item, tint: WALL_TINTS.skyscraper[0], lit: 0.6 };
  const tower = stackTower(base, mine.plot.seed, towerFloors);
  return [set('towerBase', [base]), set('towerFloor', tower.floors), set('towerCrown', [tower.crown])];
}

export function buildScene(residents: readonly Resident[], theme: Theme): CityScene {
  const rng = createRng(CITY.seed + 1);
  const streets = planStreets();
  const seasonal = theme.scene(streets);
  let mine: CityScene['mine'] | null = null;
  const scene: Omit<CityScene, 'mine' | 'homeLevels'> = {
    sets: [...seasonal.sets],
    lights: [...seasonal.lights],
    occluders: [...seasonal.occluders],
    colliders: [...seasonal.colliders],
    props: [...seasonal.props],
    stickers: [...seasonal.stickers],
    smoke: [],
  };

  const homes = Object.fromEntries(HOME_KINDS.map((k) => [k, [] as InstanceItem[]])) as Record<HomeKind, InstanceItem[]>;
  const yards = new Map<number, InstanceItem[]>();
  const signs = new Map<number, InstanceItem[]>();
  const pines: InstanceItem[][] = [[], [], []];

  const addPine = (x: number, z: number, scale: number, o: Partial<InstanceItem> = {}) => {
    pines[rng.int(0, 2)]!.push({ x, z, yaw: rng.range(0, 6.3), scale, decorated: false, ...o });
  };

  for (const { plot, tier, floors, isMe } of residents) {
    const local = createRng(plot.seed);
    if (!tier) {
      const list = signs.get(plot.width) ?? [];
      list.push({ x: plot.x, z: plot.z, yaw: plot.yaw });
      signs.set(plot.width, list);
      const board = plotToWorld(plot, 0, plot.depth / 2 - 1.4);
      scene.colliders.push({ shape: 'box', ...board, y: 0, hx: 0.95, hz: 0.12, height: 1.9, yaw: plot.yaw });
      if (local.chance(0.6)) {
        const t = plotToWorld(plot, local.range(-5, 5), local.range(-7, -4));
        addPine(t.x, t.z, local.range(0.6, 1.2));
        scene.colliders.push({ shape: 'cylinder', ...t, y: 0, hx: 0.4, hz: 0, height: 4 });
      }
      continue;
    }

    const home = plotToWorld(plot, 0, HOME_SETBACK);
    const decorated = !isMe && local.chance(theme.decorated);
    const base: InstanceItem = {
      ...home,
      yaw: plot.yaw,
      tint: tintFor(tier, local),
      seed: plot.seed % 997,
      decorated,
      scheme: local.pick([0, 0, 0, 1, 1, 2, 3]),
      lit: tier === 'skyscraper' ? local.range(0.45, 0.65) : tier === 'apartment' ? 0.66 : 0.82,
    };

    const addHome = (kind: HomeKind, item: InstanceItem) => {
      if (isMe) mine = { plot, item };
      else homes[kind].push(item);
      const f = homeFeatures(kind);
      for (const g of f.glow) {
        const p = plotToWorld(plot, g.x, g.z + HOME_SETBACK);
        scene.lights.push({ ...p, radius: g.radius, reach: 3.4, color: LIGHT.window, strength: g.strength });
      }
      for (const [x, y, z] of f.chimneys) {
        if (local.chance(0.75)) scene.smoke.push({ ...plotToWorld(plot, x, z + HOME_SETBACK), y });
      }
    };

    if (tier === 'skyscraper') {
      addHome('towerBase', base);
      const tower = stackTower(base, plot.seed, floors);
      homes.towerFloor.push(...tower.floors);
      addHome('towerCrown', tower.crown);
    } else {
      addHome(tier, base);
    }

    const solids = homeColliders(tier, floors);
    for (const c of solids) {
      const p = plotToWorld(plot, c.x, c.z + HOME_SETBACK);
      scene.colliders.push({ ...c, ...p, yaw: plot.yaw, blocksCamera: c.height > 1 });
    }
    const main = solids[0]!;
    const centre = plotToWorld(plot, main.x, main.z + HOME_SETBACK);
    scene.occluders.push({ ...centre, yaw: plot.yaw, hx: main.hx, hz: main.hz, round: main.shape === 'cylinder', strength: 0.75 });

    if (HAS_YARD.includes(tier)) {
      const list = yards.get(plot.width) ?? [];
      list.push({ x: plot.x, z: plot.z, yaw: plot.yaw });
      yards.set(plot.width, list);
      const hw = plot.width / 2 - 0.3;
      const hd = plot.depth / 2 - 0.4;
      const rail = (lx: number, lz: number, hx: number, hz: number) =>
        scene.colliders.push({ shape: 'box', ...plotToWorld(plot, lx, lz), y: 0, hx, hz, height: 0.85, yaw: plot.yaw });
      const half = (hw - 1.25) / 2;
      rail(-(1.25 + half), hd, half, 0.06);
      rail(1.25 + half, hd, half, 0.06);
      rail(0, -hd, hw, 0.06);
      rail(-hw, 0, 0.06, hd);
      rail(hw, 0, 0.06, hd);

      // Front-garden trees stand clear of the path; back-garden trees fill the corners.
      const spots: [number, number, number][] = [[-hw + 1.3, hd - 1.5, 0.55], [hw - 1.3, hd - 1.5, 0.55], [-hw + 1.2, -hd + 1.2, 0.95], [hw - 1.2, -hd + 1.2, 0.95]];
      for (const [lx, lz, size] of spots) {
        if (tier === 'largeHouse' && plot.width < 14 && lz > 0) continue;
        if (!local.chance(size < 0.6 ? 0.42 : 0.62)) continue;
        const t = plotToWorld(plot, lx, lz);
        const lit = decorated && size < 0.6;
        addPine(t.x, t.z, size * local.range(0.85, 1.2), { decorated: lit, seed: plot.seed % 499, scheme: base.scheme });
        scene.colliders.push({ shape: 'cylinder', ...t, y: 0, hx: 0.35, hz: 0, height: 3 });
        if (lit) scene.lights.push({ ...t, radius: 4, reach: 2.5, color: LIGHT.warm, strength: 0.4 });
      }
    }
  }

  const homeLevels = {} as Record<HomeKind, InstanceLevel[]>;
  for (const kind of HOME_KINDS) {
    const model = buildHome(kind);
    const nearOverlay = theme.homeOverlay(kind, model.features, 'near');
    const farOverlay = theme.homeOverlay(kind, model.features, 'far');
    homeLevels[kind] = [
      { geometries: nearOverlay ? [model.near, nearOverlay] : [model.near], maxDistance: kind === 'apartment' ? 40 : 52, castShadow: true },
      { geometries: farOverlay ? [model.far, farOverlay] : [model.far], maxDistance: 1000 },
    ];
    scene.sets.push({ name: `home-${kind}`, items: homes[kind], levels: homeLevels[kind] });
  }

  // Street furniture.
  const lampOverlay = theme.lampOverlay();
  const lampItems = streets.lamps.map((l, i) => ({ ...l, seed: i, scheme: 0 }));
  scene.sets.push({
    name: 'lamps',
    items: lampItems,
    levels: [
      { geometries: lampOverlay ? [lampPost(true), lampOverlay] : [lampPost(true)], maxDistance: 32, castShadow: true },
      { geometries: [lampPost(false)], maxDistance: 400 },
    ],
  });
  for (const l of streets.lamps) {
    scene.lights.push({ x: l.x, z: l.z, radius: 11, reach: LAMP_HEIGHT + 0.6, color: LIGHT.lamp, strength: 1.55 });
    scene.colliders.push({ shape: 'cylinder', x: l.x, y: 0, z: l.z, hx: 0.2, hz: 0, height: 4 });
    scene.occluders.push({ x: l.x, z: l.z, yaw: 0, hx: 0.15, hz: 0, round: true, strength: 0.35 });
  }
  scene.sets.push({ name: 'benches', items: streets.benches, levels: [{ geometries: [bench()], maxDistance: 60, castShadow: true }] });
  for (const s of streets.benches) scene.colliders.push({ shape: 'box', x: s.x, y: 0, z: s.z, hx: 0.85, hz: 0.28, height: 0.5, yaw: s.yaw });

  for (const [width, items] of yards) {
    scene.sets.push({ name: `yard-${width}`, items, levels: [{ geometries: [yard(width, 17)], maxDistance: 62, castShadow: true }] });
  }
  for (const [width, items] of signs) {
    scene.sets.push({ name: `sign-${width}`, items, levels: [{ geometries: [forSaleSign(width, 17)], maxDistance: 80, castShadow: true }] });
  }

  // The forest that hides the edge of the world.
  for (let i = 0; i < 1500; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = CITY.edgeRadius + 1.5 + Math.pow(rng.next(), 1.5) * (i % 4 ? 150 : 270);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = terrainHeight(x, z);
    // Leave the beach clear, but let the islands have their trees.
    if (y < 0.4 && seaward(x, z) > 0.2) continue;
    addPine(x, z, rng.range(1.1, 2.3), { y: y - 0.15 });
  }
  pines.forEach((items, i) =>
    scene.sets.push({
      name: `pines-${i}`,
      items,
      levels: [
        { geometries: [pine('near', 11 + i * 7, theme.frost)], maxDistance: 34, castShadow: true },
        { geometries: [pine('mid', 11 + i * 7, theme.frost)], maxDistance: 80 },
        { geometries: [pine('far', 11 + i * 7, theme.frost)], maxDistance: 420 },
      ],
    }),
  );

  for (const o of scene.occluders) if (o.strength === undefined) o.strength = 0.65;
  if (!mine) throw new Error('nobody in the city is you');
  return { ...scene, mine, homeLevels };
}
