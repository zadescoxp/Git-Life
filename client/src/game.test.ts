import { avenueAngle, CITY, distanceToRoad, generatePlots, plotToWorld, worldToPlot, type PlayerState } from '@commit-city/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { mockResidents, type Resident } from './mock/residents';
import type { Intent } from './sim/input';
import { CityPhysics } from './sim/physics';
import { Crowd } from './sim/crowd';
import { angleDelta, LOCAL_ID, PlayerStore } from './state/players';
import { MockTownsfolk } from './mock/townsfolk';
import { isGift } from './toys/catalog';
import { christmasTheme } from './theme/christmas';
import { plainTheme } from './theme/plain';
import { DOORSTEP, plotShot } from './render/shots';
import { buildScene, HOME_SETBACK, myHomeSets, type CityScene } from './world/scene';

const SPAWN: PlayerState = { x: 0.6, y: 0, z: 40, yaw: Math.PI, speed: 0, grounded: true };
const still: Intent = { forward: 0, strafe: 0, run: false, jump: false };

let residents: Resident[];
let scene: CityScene;
beforeAll(() => {
  residents = mockResidents();
  scene = buildScene(residents, christmasTheme);
});

/** Holds "forward" towards a point until close or out of time. */
function runTo(p: CityPhysics, x: number, z: number, seconds: number, near = 0.8) {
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

describe('your plot', () => {
  it('shows one hut, or one tower of the height the server gave', () => {
    const count = (floors: number | null) => Object.fromEntries(myHomeSets(scene, floors).map((s) => [s.name, s.items.length]));
    expect(count(null)).toEqual({ 'mine-mudHut': 1 });
    expect(count(17)).toEqual({ 'mine-towerBase': 1, 'mine-towerFloor': 17, 'mine-towerCrown': 1 });
    const huts = residents.filter((r) => r.tier === 'mudHut').length;
    expect(scene.sets.find((s) => s.name === 'home-mudHut')!.items).toHaveLength(huts - 1);
  });

  it('can be seen in full from the start screen, whatever the height', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    const { plot } = scene.mine;
    for (const floors of [null, 10, 18, 26]) {
      const { position, target } = plotShot(plot, floors, true, p);
      const d = position.distanceTo(target);
      const dir = position.clone().sub(target).normalize();
      expect(p.clearDistance(target, dir, d), `${floors} floors`).toBeGreaterThan(d * 0.98);
    }
  });

  it('gives you and the camera room outside your gate', async () => {
    const at = plotToWorld(scene.mine.plot, DOORSTEP.x, DOORSTEP.z);
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    p.teleport(at.x, at.z, scene.mine.plot.yaw);
    let s = p.update(1 / 60, still, 0);
    for (let i = 0; i < 60; i++) s = p.update(1 / 60, still, 0);
    expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeLessThan(0.1);
    const yaw = scene.mine.plot.yaw;
    expect(p.clearDistance({ x: s.x, y: 1.52, z: s.z }, { x: -Math.sin(yaw), y: 0.16, z: -Math.cos(yaw) }, 6.2)).toBeGreaterThan(5);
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
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    for (let k = 0; k < CITY.avenueCount; k++) {
      const a = avenueAngle(k);
      p.teleport(Math.cos(a) * 150, Math.sin(a) * 150);
      const { arrived, state } = runTo(p, Math.cos(a) * 21, Math.sin(a) * 21, 22);
      expect(arrived, `avenue ${k} stopped at ${state.x.toFixed(1)}, ${state.z.toFixed(1)}`).toBe(true);
    }
    p.dispose();
  });

  it('lets you up the path to every fenced home', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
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
    const p = await CityPhysics.create(scene.colliders, SPAWN);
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
    const p = await CityPhysics.create(scene.colliders, SPAWN);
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
      const p = await CityPhysics.create([], SPAWN);
      let s = SPAWN;
      for (let i = 0; i < fps * 2; i++) s = p.update(1 / fps, { ...still, forward: 1 }, Math.PI);
      end.push(s.z);
      p.dispose();
    }
    expect(Math.abs(end[0]! - end[1]!)).toBeLessThan(0.08);
  });

  it('keeps the camera out of buildings', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    const block = residents.find((r) => r.tier === 'apartment')!;
    const at = plotToWorld(block.plot, 3, HOME_SETBACK + 5.6);
    const back = { x: -Math.sin(block.plot.yaw), y: 0, z: -Math.cos(block.plot.yaw) };
    expect(p.clearDistance({ ...at, y: 1.4 }, back, 6)).toBeLessThan(0.6);
    expect(p.clearDistance({ x: 0.6, y: 1.4, z: 40 }, { x: 0, y: 0.2, z: 1 }, 6)).toBe(6);
    p.dispose();
  });
});

/** A small world with one neighbour, stepped the way the game steps it. */
async function party(props: Parameters<typeof CityPhysics.create>[2] = []) {
  const physics = await CityPhysics.create([], { ...SPAWN, x: 0, z: 0, yaw: 0 }, props);
  const store = new PlayerStore();
  const crowd = new Crowd();
  physics.connect(store, crowd);
  store.join({ id: LOCAL_ID, username: 'you', character: 'zuno' }, { ...SPAWN, x: 0, z: 0, yaw: 0 });
  store.join({ id: 'pal', username: 'pal', character: 'orbo' }, { ...SPAWN, x: 0, z: 6, yaw: Math.PI });
  const tick = (intent: Partial<Intent> = {}, seconds = 1 / 60) => {
    for (let t = 0; t < Math.round(seconds * 60); t++) {
      const now = t === 0 ? intent : { ...intent, throw: false, grab: false, stick: false, flop: false };
      store.set(LOCAL_ID, physics.update(1 / 60, { ...still, ...now }, 0));
      for (const [id, e] of store.entries) crowd.get(id, e.profile.character).update(e, 1 / 60, physics.alpha, { x: 0, z: 0 }, { carrying: physics.held !== null, posing: false });
    }
  };
  const aim = (x: number, y: number, z: number) => {
    const from = { x: store.entries.get(LOCAL_ID)!.state.x, y: 1.6, z: store.entries.get(LOCAL_ID)!.state.z };
    const d = Math.hypot(x - from.x, y - from.y, z - from.z);
    physics.aim = { from, dir: { x: (x - from.x) / d, y: (y - from.y) / d, z: (z - from.z) / d } };
  };
  tick({}, 0.2);
  return { physics, store, crowd, tick, aim };
}

describe('physics', () => {
  it('leaves every stack in town standing until somebody touches it', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN, scene.props, 1);
    // Wake everything, which is harsher than anything the game does.
    for (const prop of p.props.list) prop.body.wakeUp();
    const before = p.props.list.map((x) => ({ ...x.to.p }));
    for (let i = 0; i < 240; i++) p.update(1 / 60, still, 0);
    expect(p.props.list).toHaveLength(scene.props.length);
    const moved = p.props.list.filter((x, i) => Math.hypot(x.to.p.x - before[i]!.x, x.to.p.y - before[i]!.y, x.to.p.z - before[i]!.z) > 0.12);
    expect(moved.map((x) => `${x.kind} ${x.to.p.x.toFixed(1)},${x.to.p.z.toFixed(1)}`)).toEqual([]);
    expect(p.props.list.filter((x) => x.moving).length).toBeLessThan(scene.props.length * 0.1);
    p.dispose();
  });

  it('lets you pick up a present, and opens it when you throw it hard', async () => {
    const { physics, tick, aim } = await party([{ kind: 'giftGold', x: 0.9, y: 0.36, z: 1 }]);
    tick({ grab: true }, 0.8);
    expect(physics.held?.kind).toBe('giftGold');
    expect(physics.held!.to.p.y).toBeGreaterThan(0.7);
    aim(12, 0.2, 12);
    tick({ throw: true }, 2.5);
    expect(physics.held).toBeNull();
    expect(physics.props.list.some((x) => isGift(x.kind))).toBe(false);
    expect(physics.props.list.length).toBeGreaterThan(0);
    physics.dispose();
  });

  it('knocks someone down with a snowball, and they get up where they fell', async () => {
    const { physics, store, crowd, tick, aim } = await party();
    aim(0, 1.3, 6);
    tick({ throw: true }, 0.8);
    expect(physics.isDown('pal')).toBe(true);
    const doll = crowd.people.get('pal')!;
    for (const m of doll.pose.world) for (const n of m.elements) expect(Number.isFinite(n)).toBe(true);
    let lowest = 9;
    for (let i = 0; i < 9 * 60 && physics.isDown('pal'); i++) {
      tick();
      if (doll.ragdoll) lowest = Math.min(lowest, doll.ragdoll.hips.y);
    }
    expect(lowest).toBeLessThan(0.45);
    expect(lowest).toBeGreaterThan(0.05);
    expect(physics.isDown('pal')).toBe(false);
    const { state } = store.entries.get('pal')!;
    expect(Math.hypot(state.x, state.z - 6)).toBeLessThan(5);
    expect(Math.abs(state.y)).toBeLessThan(0.05);
    physics.dispose();
  });

  it('bowls people over at a run but not at a walk', async () => {
    for (const run of [false, true]) {
      const { physics, tick } = await party();
      let down = false;
      for (let i = 0; i < 150; i++) {
        tick({ forward: 1, run });
        down ||= physics.isDown('pal');
      }
      expect(down).toBe(run);
      physics.dispose();
    }
  });

  it('flops on request and gets back up', async () => {
    const { physics, store, tick } = await party();
    tick({ flop: true }, 0.3);
    expect(physics.flopped).toBe(true);
    tick({ flop: true }, 0.1);
    expect(physics.flopped).toBe(true);
    tick({}, 1.5);
    tick({ flop: true }, 1);
    expect(physics.flopped).toBe(false);
    expect(Math.abs(store.entries.get(LOCAL_ID)!.state.y)).toBeLessThan(0.05);
    physics.dispose();
  });

  it('keeps knees and elbows bending the right way, whatever happens', async () => {
    const { physics, crowd, tick } = await party();
    for (let round = 0; round < 6; round++) {
      physics.knock('pal', { x: Math.sin(round * 2.1) * 9, y: 4, z: Math.cos(round * 2.1) * 9 });
      for (let i = 0; i < 90; i++) {
        tick();
        const { world } = crowd.people.get('pal')!.pose;
        const p = (b: number) => world[b]!.elements;
        for (const [a, b, c, max] of [[11, 12, 13, 0.95], [14, 15, 16, 0.95]] as const) {
          // Hip to knee to ankle: bones keep their length.
          const l = Math.hypot(p(a)[12]! - p(b)[12]!, p(a)[13]! - p(b)[13]!, p(a)[14]! - p(b)[14]!) + Math.hypot(p(b)[12]! - p(c)[12]!, p(b)[13]! - p(c)[13]!, p(b)[14]! - p(c)[14]!);
          expect(l).toBeLessThan(max);
          expect(l).toBeGreaterThan(0.8);
        }
      }
      for (let i = 0; i < 600 && physics.isDown('pal'); i++) tick();
    }
    physics.dispose();
  });

  it('has townsfolk walk home and throw one back', async () => {
    const { physics, store, crowd, tick } = await party();
    const folk = new MockTownsfolk(physics, crowd);
    folk.start(store);
    const s = store.entries.get('mock-1')!.state;
    const home = { x: s.x, z: s.z };
    physics.teleport(home.x * 0.6, home.z * 0.6);
    const step = () => {
      folk.update(1 / 60);
      store.ease(1 / 60, LOCAL_ID);
      tick();
    };
    for (let i = 0; i < 30; i++) step();
    physics.knock('mock-1', { x: 6, y: 2, z: 0 });
    let returned = false;
    for (let i = 0; i < 14 * 60; i++) {
      step();
      returned ||= physics.props.list.some((x) => x.kind === 'snowball' && x.thrownBy === 'mock-1');
    }
    expect(returned).toBe(true);
    expect(Math.hypot(s.x - home.x, s.z - home.z)).toBeLessThan(0.6);
    physics.dispose();
  });
});

it('turns the short way round', () => {
  expect(angleDelta(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
  expect(angleDelta(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
});
