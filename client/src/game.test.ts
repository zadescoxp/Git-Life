import { avenueAngle, CITY, distanceToRoad, generatePlots, plotToWorld, worldToPlot, type PlayerState } from '@commit-city/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { mockResidents, type Resident } from './mock/residents';
import type { Intent } from './sim/input';
import { PlayerPhysics } from './sim/physics';
import { angleDelta } from './state/players';
import { christmasTheme } from './theme/christmas';
import { plainTheme } from './theme/plain';
import { buildScene, HOME_SETBACK, type CityScene } from './world/scene';

const SPAWN: PlayerState = { x: 0.6, y: 0, z: 40, yaw: Math.PI, speed: 0, grounded: true };
const still: Intent = { forward: 0, strafe: 0, run: false, jump: false };

let residents: Resident[];
let scene: CityScene;
beforeAll(() => {
  residents = mockResidents();
  scene = buildScene(residents, christmasTheme);
});

/** Holds "forward" towards a point until close or out of time. */
function runTo(p: PlayerPhysics, x: number, z: number, seconds: number, near = 0.8) {
  let s = p.update(1 / 60, still, 0);
  for (let t = 0; t < seconds * 60; t++) {
    if (Math.hypot(x - s.x, z - s.z) < near) return { arrived: true, state: s };
    s = p.update(1 / 60, { ...still, forward: 1, run: true }, Math.atan2(x - s.x, z - s.z));
  }
  return { arrived: false, state: s };
}

describe('city plan', () => {
  it('is the same every time', () => {
    expect(generatePlots()).toEqual(generatePlots());
    expect(generatePlots()).toHaveLength(144);
  });

  it('keeps plots off the roads and off each other', () => {
    const plots = generatePlots();
    for (const p of plots) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const c = plotToWorld(p, (sx * p.width) / 2, (sz * p.depth) / 2);
        expect(distanceToRoad(c.x, c.z)).toBeGreaterThan(0.5);
        for (const q of plots) {
          if (q.id === p.id) continue;
          const l = worldToPlot(q, c.x, c.z);
          const inside = Math.abs(l.x) < q.width / 2 - 0.25 && Math.abs(l.z) < q.depth / 2 - 0.25;
          expect(inside, `${p.address} overlaps ${q.address}`).toBe(false);
        }
      }
    }
  });

  it('gives you one mud hut', () => {
    const mine = residents.filter((r) => r.isMe);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.tier).toBe('mudHut');
  });
});

describe('themes', () => {
  it('leaves nothing seasonal behind when switched off', () => {
    const plain = buildScene(residents, plainTheme);
    const names = plain.sets.map((s) => s.name).join(' ');
    expect(names).not.toMatch(/tree|stall|arch|gift|snow|drift|canopy|crossing/);
    expect(plain.sets.flatMap((s) => s.items).some((i) => i.decorated)).toBe(false);
  });
});

describe('walking', () => {
  it('opens every avenue from the edge to the square', async () => {
    const p = await PlayerPhysics.create(scene.colliders, SPAWN);
    for (let k = 0; k < CITY.avenueCount; k++) {
      const a = avenueAngle(k);
      p.teleport(Math.cos(a) * 150, Math.sin(a) * 150);
      const { arrived, state } = runTo(p, Math.cos(a) * 21, Math.sin(a) * 21, 22);
      expect(arrived, `avenue ${k} stopped at ${state.x.toFixed(1)}, ${state.z.toFixed(1)}`).toBe(true);
    }
    p.dispose();
  });

  it('lets you up the path to every fenced home', async () => {
    const p = await PlayerPhysics.create(scene.colliders, SPAWN);
    for (const { plot, tier } of residents) {
      if (!tier || !['mudHut', 'cabin', 'smallHouse', 'largeHouse'].includes(tier)) continue;
      const street = plotToWorld(plot, 0, plot.depth / 2 + 2);
      const door = plotToWorld(plot, 0, HOME_SETBACK + 6.4);
      p.teleport(street.x, street.z);
      expect(runTo(p, door.x, door.z, 3).arrived, plot.address).toBe(true);
    }
    p.dispose();
  });

  it('stops at walls, the big tree and the edge of the world', async () => {
    const p = await PlayerPhysics.create(scene.colliders, SPAWN);
    p.teleport(0, 12);
    const tree = runTo(p, 0, 0, 4, 0.1).state;
    expect(Math.hypot(tree.x, tree.z)).toBeGreaterThan(3);

    const block = residents.find((r) => r.tier === 'apartment')!;
    const front = plotToWorld(block.plot, 3, 9);
    const inside = plotToWorld(block.plot, 3, HOME_SETBACK);
    p.teleport(front.x, front.z);
    const wall = runTo(p, inside.x, inside.z, 3, 0.1).state;
    expect(worldToPlot(block.plot, wall.x, wall.z).z).toBeGreaterThan(HOME_SETBACK + 5);

    p.teleport(0, 150);
    const edge = runTo(p, 0, 400, 5).state;
    expect(Math.hypot(edge.x, edge.z)).toBeLessThanOrEqual(CITY.edgeRadius + 0.01);
    p.dispose();
  });

  it('rests on the ground, jumps about 1.3 m and lands', async () => {
    const p = await PlayerPhysics.create(scene.colliders, SPAWN);
    let s = SPAWN;
    for (let i = 0; i < 60; i++) s = p.update(1 / 60, still, 0);
    expect(Math.abs(s.y)).toBeLessThan(0.03);
    expect(s.grounded).toBe(true);
    let top = 0;
    for (let i = 0; i < 90; i++) {
      s = p.update(1 / 60, { ...still, jump: true }, 0);
      top = Math.max(top, s.y);
    }
    expect(top).toBeGreaterThan(1);
    expect(top).toBeLessThan(1.6);
    expect(s.grounded).toBe(true);
    expect(Math.abs(s.y)).toBeLessThan(0.03);
    p.dispose();
  });

  it('covers the same ground at 30 and 120 frames a second', async () => {
    const end: number[] = [];
    for (const fps of [30, 120]) {
      const p = await PlayerPhysics.create([], SPAWN);
      let s = SPAWN;
      for (let i = 0; i < fps * 2; i++) s = p.update(1 / fps, { ...still, forward: 1 }, Math.PI);
      end.push(s.z);
      p.dispose();
    }
    expect(Math.abs(end[0]! - end[1]!)).toBeLessThan(0.08);
  });

  it('keeps the camera out of buildings', async () => {
    const p = await PlayerPhysics.create(scene.colliders, SPAWN);
    const block = residents.find((r) => r.tier === 'apartment')!;
    const at = plotToWorld(block.plot, 3, HOME_SETBACK + 5.6);
    const back = { x: -Math.sin(block.plot.yaw), y: 0, z: -Math.cos(block.plot.yaw) };
    expect(p.clearDistance({ ...at, y: 1.4 }, back, 6)).toBeLessThan(0.6);
    expect(p.clearDistance({ x: 0.6, y: 1.4, z: 40 }, { x: 0, y: 0.2, z: 1 }, 6)).toBe(6);
    p.dispose();
  });
});

it('turns the short way round', () => {
  expect(angleDelta(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
  expect(angleDelta(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
});
