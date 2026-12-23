import { arcadeSense, CABINETS, CASINO, doorOf, doorZ, GANGWAY, inSalon, insideCasino, MACHINES, machineSpot, newGame, onCruise, PLACE, POKER, POKER_TABLES, pokerSpot, Replay, SEAT_ANGLES, seatSpot, SHIP, STOOL_HEIGHT, TABLES, TABLE, wayTo, type PublicTable, type ServerMessage } from '@commit-city/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { arcade } from './arcade/live';
import { symbolArea } from './casino/print';
import { buildReel, REEL, restAngle } from './casino/reels';
import { BONE } from './characters/skeleton';
import { Passersby } from './mock/passersby';
import { Presence } from './net/presence';
import { Crowd } from './sim/crowd';
import type { Intent } from './sim/input';
import { CityPhysics } from './sim/physics';
import { receive, useLive } from './state/live';
import { LOCAL_ID, PlayerStore } from './state/players';
import { christmasTheme } from './theme/christmas';
import { plainTheme } from './theme/plain';
import type { SceneParts } from './theme/types';
import { isGift } from './toys/catalog';
import { buildScene } from './world/scene';
import { SPAWN } from './world/square';

const still: Intent = { forward: 0, strafe: 0, run: false, jump: false };
const SEATS = [...TABLES.flatMap((t) => SEAT_ANGLES.map((_, i) => ({ name: `${t.name} seat ${i + 1}`, ...seatSpot(t, i) }))), ...POKER_TABLES.flatMap((t) => POKER.angles.map((_, i) => ({ name: `${t.name} seat ${i + 1}`, ...pokerSpot(t, i) }))), ...MACHINES.map((m) => ({ name: `machine ${m.id + 1}`, ...machineSpot(m) })), ...CABINETS.map((c) => ({ name: `cabinet ${c.id + 1}`, ...machineSpot(c) }))];

let scene: SceneParts;
beforeAll(() => {
  scene = buildScene(christmasTheme);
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

describe('themes', () => {
  it('leaves nothing seasonal behind when switched off', () => {
    const plain = buildScene(plainTheme);
    const names = plain.sets.map((s) => s.name).join(' ');
    expect(names).not.toMatch(/tree|stall|arch|gift|snow|drift|canopy|bauble/);
    expect(plain.sets.flatMap((s) => s.items).some((i) => i.decorated)).toBe(false);
  });
});

describe('the casino', () => {
  it('can be walked into from where you start', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    p.teleport(SPAWN.x, SPAWN.z);
    expect(runTo(p, 0, doorZ + 3, 6).arrived).toBe(true);
    expect(runTo(p, 0, doorZ - 5, 4).arrived).toBe(true);
    p.dispose();
  });

  it('leaves room to reach every seat from the door', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    for (const seat of SEATS) {
      // The way the computer players walk, on foot.
      const { inside } = doorOf(seat);
      p.aboard = onCruise(seat.x, seat.z);
      p.teleport(inside.x, inside.z - (p.aboard ? 0 : 2.4));
      const steps = wayTo(seat);
      for (const at of steps) {
        const { arrived, state } = runTo(p, at.x, at.z, 9, 0.6);
        expect(arrived, `${seat.name} stopped at ${state.x.toFixed(1)}, ${state.z.toFixed(1)}`).toBe(true);
      }
      const { state } = runTo(p, seat.x, seat.z, 1, 1.2);
      expect(Math.hypot(state.x - seat.x, state.z - seat.z), seat.name).toBeLessThan(1.3);
    }
    p.dispose();
  });

  it('has walls that hold, from both sides', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    const { room } = PLACE;
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      // The doorway itself is the one way through.
      const out = { x: room.x + Math.sin(a) * (room.hx + 12), z: room.z + Math.cos(a) * (room.hz + 12) };
      const { x, z } = (p.teleport(room.x + Math.sin(a) * 6, room.z + Math.cos(a) * 5), runTo(p, out.x, out.z, 5, 0.1).state);
      if (Math.abs(x) > PLACE.doorHalf + 0.5) expect(insideCasino(x, z), `left at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
    }
    p.teleport(room.x + 8, doorZ + 2.5);
    expect(insideCasino(runTo(p, room.x + 8, doorZ - 4, 3, 0.1).state.x, runTo(p, room.x + 8, doorZ - 4, 3, 0.1).state.z)).toBe(false);
    p.dispose();
  });

  it('keeps the camera on your side of the wall', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    expect(p.clearDistance({ x: 9, y: 1.5, z: doorZ - 1.2 }, { x: 0, y: 0, z: 1 }, 6)).toBeLessThan(1.4);
    expect(p.clearDistance({ x: SPAWN.x, y: 1.5, z: SPAWN.z }, { x: 0, y: 0.17, z: 0.985 }, 3.9)).toBeGreaterThan(3.8);
    p.dispose();
  });
});

describe('the ship', () => {
  const along = (p: CityPhysics, points: readonly (readonly [number, number])[]) => {
    for (const [x, z] of points) {
      const { arrived, state } = runTo(p, x, z, 14, 0.6);
      expect(arrived, `on the way to ${x}, ${z} stopped at ${state.x.toFixed(1)}, ${state.z.toFixed(1)}`).toBe(true);
    }
  };

  it('can be reached on foot, up to the gate, and not past it', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    p.teleport(0, -60.4);
    along(p, [[GANGWAY.quay.x, GANGWAY.quay.z]]);
    // Running and jumping at the railing all along the terrace gets nobody across.
    for (const x of [-30, 5, 18, GANGWAY.x, 26, 40]) {
      p.teleport(x, -62.5);
      for (let i = 0; i < 240; i++) {
        const s = p.update(1 / 60, { ...still, forward: 1, run: true, jump: i % 30 < 15 }, Math.PI);
        expect(onCruise(s.x, s.z), `over the railing at ${x}`).toBe(false);
      }
    }
    p.dispose();
  });

  it('lets you walk from the gangway into the salon and right round the deck', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    p.aboard = true;
    p.teleport(GANGWAY.deck.x, GANGWAY.deck.z, Math.PI);
    along(p, [[SHIP.x, SHIP.z + 9.6], [SHIP.x, SHIP.z + 5]]);
    expect(inSalon(p.update(1 / 60, still, 0).x, SHIP.z + 5)).toBe(true);
    along(p, [[SHIP.x, SHIP.z + 9.7], [SHIP.x - 21, SHIP.z + 9.2], [SHIP.x - 30, SHIP.z + 3], [SHIP.x - 30, SHIP.z - 3], [SHIP.x - 21, SHIP.z - 9.2], [SHIP.x + 21, SHIP.z - 9.4], [SHIP.x + 31.4, SHIP.z], [SHIP.x + 21, SHIP.z + 9.4], [SHIP.x, SHIP.z + 9.7], [GANGWAY.deck.x, GANGWAY.deck.z]]);
    p.dispose();
  });

  it('never lets you over the side', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    p.aboard = true;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      p.teleport(SHIP.x + (k % 2 ? 21 : -23), SHIP.z);
      for (let i = 0; i < 200; i++) {
        const s = p.update(1 / 60, { ...still, forward: 1, run: true, jump: i % 30 < 15 }, a);
        // The same test the server makes.
        expect(onCruise(s.x, s.z)).toBe(true);
      }
    }
    p.dispose();
  });
});

describe('walking', () => {
  it('stops at the tree, the parked cars and the edge of the world', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    p.teleport(PLACE.round.x, PLACE.round.z + 14);
    const tree = runTo(p, PLACE.round.x, PLACE.round.z, 5, 0.1).state;
    expect(Math.hypot(tree.x - PLACE.round.x, tree.z - PLACE.round.z)).toBeGreaterThan(5);
    p.teleport(0, 60);
    const edge = runTo(p, 0, 400, 8).state;
    expect(Math.hypot(edge.x, edge.z)).toBeLessThanOrEqual(PLACE.edge + 0.01);
    p.dispose();
  });

  it('goes all the way round the casino', async () => {
    const p = await CityPhysics.create(scene.colliders, SPAWN);
    const { loop } = PLACE;
    const [x, z] = [loop.hx - 3, loop.hz - 3];
    p.teleport(loop.x, loop.z + loop.hz);
    for (const [a, b] of [[x, z], [loop.hx, 0], [x, -z], [0, -loop.hz], [-x, -z], [-loop.hx, 0], [-x, z], [0, loop.hz]] as const) {
      const { arrived, state } = runTo(p, loop.x + a, loop.z + b, 12, 1);
      expect(arrived, `stopped at ${state.x.toFixed(1)}, ${state.z.toFixed(1)}`).toBe(true);
    }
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
  it('leaves every stack in the square standing until somebody touches it', async () => {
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

  it('has passers-by walk back to where they were and throw one back', async () => {
    const { physics, store, crowd, tick } = await party();
    const folk = new Passersby(physics, crowd);
    folk.start(store);
    const s = store.entries.get('walker-1')!.state;
    const home = { x: s.x, z: s.z };
    physics.teleport(home.x, home.z + 9);
    const step = () => {
      folk.update(1 / 60);
      store.ease(1 / 60, LOCAL_ID);
      tick();
    };
    for (let i = 0; i < 30; i++) step();
    physics.knock('walker-1', { x: 6, y: 2, z: 0 });
    let returned = false;
    for (let i = 0; i < 14 * 60; i++) {
      step();
      returned ||= physics.props.list.some((x) => x.kind === 'snowball' && x.thrownBy === 'walker-1');
    }
    expect(returned).toBe(true);
    expect(Math.hypot(s.x - home.x, s.z - home.z)).toBeLessThan(0.6);
    physics.dispose();
  });
});

describe('sitting down', () => {
  it('puts you on the stool with your hands at the table', async () => {
    const { store, crowd, tick, physics } = await party();
    const pal = store.entries.get('pal')!;
    store.receive('pal', { ...pal.state, seat: STOOL_HEIGHT });
    for (let i = 0; i < 90; i++) {
      store.ease(1 / 60, LOCAL_ID);
      tick();
    }
    const at = (b: number) => crowd.people.get('pal')!.pose.world[b]!.elements;
    // The pal faces -Z, so the table is that way.
    expect(at(BONE.hips)[13]!).toBeGreaterThan(STOOL_HEIGHT);
    expect(at(BONE.hips)[13]!).toBeLessThan(STOOL_HEIGHT + 0.25);
    for (const hand of [BONE.handL, BONE.handR]) {
      expect(at(hand)[13]!).toBeGreaterThan(TABLE.height - 0.05);
      expect(at(hand)[13]!).toBeLessThan(TABLE.height + 0.3);
      expect(at(hand)[14]!).toBeLessThan(5.75);
    }
    // Nobody can be knocked off a stool.
    physics.knock('pal', { x: 9, y: 3, z: 0 });
    expect(physics.isDown('pal')).toBe(false);
    physics.dispose();
  });
});

describe('slot machines', () => {
  it('come to rest showing the symbol the server chose', () => {
    const v = new Vector3();
    CASINO.slots.reels.forEach((strip, reel) => {
      const uv = buildReel(reel).getAttribute('uv');
      const pos = buildReel(reel).getAttribute('position');
      const artOf = (face: number) => [uv.getX(face * 6), uv.getY(face * 6)].join();
      strip.forEach((symbol, stop) => {
        const turn = new Matrix4().makeRotationX(restAngle(stop));
        let front = -1;
        for (let face = 0; face < strip.length; face++) {
          const mid = [0, 1, 2, 5].map((i) => v.fromBufferAttribute(pos, face * 6 + i).applyMatrix4(turn).clone()).reduce((a, b) => a.add(b)).divideScalar(4);
          if (mid.z > REEL.radius * 0.95 && Math.abs(mid.y) < REEL.symbol * 0.2) front = face;
        }
        expect(strip[front], `reel ${reel}, stop ${stop}`).toBe(symbol);
        expect(artOf(front)).toBe(artOf(strip.indexOf(symbol)));
        expect(symbolArea(symbol)).toBeDefined();
      });
    });
  });
});

describe('the live game', () => {
  const table = (over: Partial<PublicTable> = {}): PublicTable => ({ id: 'comet', round: 1, phase: 'betting', left: 9000, seats: [null, null, null, null, null], dealer: { cards: [], total: 0 }, turn: null, ...over });
  const player = (id: string, bot = false) => ({ id, name: id, character: 'orbo' as const, bot, chips: 500, bet: 0, hands: [] });
  const welcome = (tables: PublicTable[]): ServerMessage => ({ t: 'welcome', id: 'me', token: 'x', saved: false, name: 'Guest 1', chips: 500, people: [{ id: 'ann', name: 'ann', character: 'lumi', bot: false, at: { x: 3, y: 0, z: 3, yaw: 0, speed: 0, grounded: true } }], tables, poker: [], machines: [{ id: 0, player: null, stops: [0, 0, 0] }], aboard: false, cabinets: [{ id: 0, player: null, run: null, last: null }] });
  beforeEach(() => useLive.setState({ status: 'off', me: null, seat: null, people: {}, tables: {}, poker: {}, hole: null, machines: {}, cabinets: {}, aboard: false, asking: null, scored: null }));

  it('only sits you where the server says you are', () => {
    receive(welcome([table()]));
    expect(useLive.getState().seat).toBeNull();
    receive({ t: 'table', table: table({ seats: [null, null, player('me'), null, null] }) });
    expect(useLive.getState().seat).toEqual({ kind: 'table', table: 'comet', seat: 2 });
    receive({ t: 'table', table: table() });
    expect(useLive.getState().seat).toBeNull();
    receive({ t: 'machine', machine: { id: 0, player: player('me'), stops: [0, 0, 0] } });
    expect(useLive.getState().seat).toEqual({ kind: 'machine', machine: 0 });
    receive({ t: 'machine', machine: { id: 0, player: null, stops: [0, 0, 0] } });
    receive({ t: 'cabinet', cabinet: { id: 0, player: player('me'), run: null, last: null } });
    expect(useLive.getState().seat).toEqual({ kind: 'arcade', cabinet: 0 });
  });

  it('puts you on the ship only when the server says so', () => {
    receive(welcome([table()]));
    useLive.setState({ asking: 'board' });
    receive({ t: 'cruise', aboard: true });
    expect(useLive.getState()).toMatchObject({ aboard: true, asking: null });
    receive({ t: 'cruise', aboard: false });
    expect(useLive.getState().aboard).toBe(false);
  });

  it('plays somebody else\'s arcade game move for move', () => {
    const stop = arcade.listen();
    const real = new Replay(newGame('tower', 77));
    receive(welcome([table()]));
    receive({ t: 'cabinet', cabinet: { id: 0, player: player('ann'), run: { no: 5, seed: 77, to: 0, log: [] }, last: null } });
    for (let to = 18; !real.sim.over; to += 18) {
      const log: number[] = [];
      while (real.sim.tick < to && !real.sim.over) {
        const keys = arcadeSense(real.sim, 0.3);
        const change = keys === real.keys ? [] : [real.sim.tick, keys];
        log.push(...change);
        real.run(real.sim.tick + 1, change);
      }
      receive({ t: 'keys', cabinet: 0, no: 5, to: real.sim.tick, log });
      for (let i = 0; i < 18; i++) arcade.update(0, 1 / 60);
    }
    for (let i = 0; i < 120; i++) arcade.update(0, 1 / 60);
    expect(real.sim.score).toBeGreaterThan(0);
    expect(arcade.screens[0]!.replay.sim).toMatchObject({ score: real.sim.score, tick: real.sim.tick, over: true });
    // Then it goes back to showing itself off.
    receive({ t: 'cabinet', cabinet: { id: 0, player: null, run: null, last: null } });
    for (let i = 0; i < 300; i++) arcade.update(0, 1 / 60);
    expect(arcade.screens[0]!.no).toBeNull();
    stop();
  });

  it('shows everyone else walking, sitting, and gone', () => {
    const store = new PlayerStore();
    const presence = new Presence(store);
    const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        presence.update(1 / 60);
        store.ease(1 / 60, LOCAL_ID);
      }
    };
    const comet = TABLES[0]!;
    receive(welcome([table({ seats: [player('bot-1', true), null, player('me'), null, null] })]));
    run(0.1);
    expect([...store.entries.keys()].sort()).toEqual(['ann', 'bot-1']);
    expect(store.entries.get('bot-1')!.state.seat).toBe(STOOL_HEIGHT);

    // A person takes a seat; a new bot walks in from the door to its own.
    receive({ t: 'table', table: table({ seats: [player('bot-1', true), player('ann'), player('me'), player('bot-2', true), null] }) });
    run(0.5);
    expect(store.entries.get('ann')!.state.seat).toBe(STOOL_HEIGHT);
    expect(store.entries.get('bot-2')!.state.seat).toBeUndefined();
    expect(store.entries.get('bot-2')!.state.z).toBeGreaterThan(doorZ - 4);
    run(14);
    const at = seatSpot(comet, 3);
    const { state } = store.entries.get('bot-2')!;
    expect(state.seat).toBe(STOOL_HEIGHT);
    expect(Math.hypot(state.x - at.x, state.z - at.z)).toBeLessThan(0.05);

    // Bots walk out again. People who leave are gone at once.
    receive({ t: 'table', table: table({ seats: [null, null, player('me'), null, null] }) });
    receive({ t: 'gone', id: 'ann' });
    run(0.2);
    expect(store.entries.has('ann')).toBe(false);
    expect(store.entries.has('bot-1')).toBe(true);
    run(16);
    expect(store.entries.size).toBe(0);
  });
});
