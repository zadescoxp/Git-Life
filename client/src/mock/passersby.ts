import { CHARACTER_IDS, dealerSpot, POKER_TABLES, pokerDealerSpot, SHIP, TABLES, type PlayerState } from '@commit-city/shared';
import { angleDelta, LOCAL_ID, type PlayerStore } from '../state/players';
import type { Crowd } from '../sim/crowd';
import type { CityPhysics } from '../sim/physics';
import { BARTENDER } from '../world/interior';
import { SHIP_BARTENDER, TICKET_OFFICER } from '../world/ship';
import { onRound } from '../world/square';

type Goal = { x: number; z: number; yaw?: number };
type Passerby = {
  id: string;
  state: PlayerState;
  pace: number;
  /** Where they want to be. `caughtUp` is false while they are still walking back to their route. */
  goal(dt: number, caughtUp: boolean): Goal;
  /** Seconds until they throw one back, or -1. */
  grudge: number;
  wasDown: boolean;
};

const NAMES = ['Bram', 'Oolu', 'Tamsin', 'Quark', 'Mimmo', 'Zed', 'Ploof', 'Ixi', 'Borf', 'Dax', 'Wub', 'Yula', 'Orrin', 'Lunk', 'Pim'];

/**
 * People strolling round the square, and the casino's staff. They are scenery: each browser moves
 * its own, and they never touch a chip. Knock one over outside and they usually throw a snowball back.
 */
export class Passersby {
  private people: Passerby[] = [];
  private store: PlayerStore | null = null;

  constructor(private physics?: CityPhysics, private crowd?: Crowd) {}

  start(store: PlayerStore) {
    this.store = store;
    const add = (at: Goal, pace: number, goal: Passerby['goal']) => {
      const n = this.people.length;
      const id = `walker-${n + 1}`;
      const state: PlayerState = { x: at.x, y: 0, z: at.z, yaw: at.yaw ?? 0, speed: 0, grounded: true };
      this.people.push({ id, state, pace, goal, grudge: -1, wasDown: false });
      store.join({ id, username: NAMES[n % NAMES.length]!, character: CHARACTER_IDS[(n * 5 + (n >> 2)) % CHARACTER_IDS.length]!, bot: true }, state);
    };
    const stand = (x: number, z: number, yaw: number) => {
      let t = x * 7;
      add({ x, z, yaw }, 1.7, (dt) => {
        t += dt;
        return { x, z, yaw: yaw + Math.sin(t * 0.31) * 0.22 + Math.sin(t * 0.13 + 2) * 0.2 };
      });
    };
    /** Along a path and, unless it is a loop, back again. */
    const stroll = (path: (t: number) => { x: number; z: number }, length: number, start: number, pace: number, loop = false) => {
      let t = start;
      let way = 1;
      add(path(t), pace, (dt, caughtUp) => {
        if (caughtUp) t += (way * pace * dt) / length;
        if (loop) t %= 1;
        else if (t > 1 || t < 0) {
          way = t > 1 ? -1 : 1;
          t = Math.min(1, Math.max(0, t));
        }
        return path(t);
      });
    };
    // Admiring the cars.
    stand(16.2, 0.2, Math.PI + 0.2);
    stand(17.4, 0.3, Math.PI - 0.3);
    stand(-20, 0.2, Math.PI);
    // Shopping, and standing about outside the café.
    for (const [a, r] of [[0.33, 27.6], [0.26, 27.6], [-0.6, 27.6]] as const) stand(onRound(a, r).x, onRound(a, r).z, a);
    stand(-41.2, 21, 1.2);
    stand(-40.2, 22, -2.2);
    const south = (r: number) => (t: number) => onRound(-1.95 + t * 3.9, r);
    stroll(south(26.9), 105, 0.2, 1.4);
    stroll(south(26.9), 105, 0.75, 1.25);
    stroll((t) => onRound(t * Math.PI * 2, 13.75), 86, 0.1, 1.3, true);
    stroll((t) => onRound(-t * Math.PI * 2, 9), 56, 0.6, 1.5, true);
    stroll((t) => ({ x: -34 + t * 68, z: -60.4 }), 68, 0.3, 1.2);
    stroll((t) => ({ x: 39.6, z: -40 + t * 34 }), 34, 0.4, 1.4);

    // Taking the air on deck: once round the promenade, and somebody watching the pool.
    const lap: [number, number][] = [[-20.4, 9.7], [20.4, 9.7], [20.4, -9.7], [-20.4, -9.7]];
    const promenade = (t: number) => {
      const at = (t % 1) * 4;
      const [a, b] = [lap[Math.floor(at)]!, lap[(Math.floor(at) + 1) % 4]!];
      const k = at % 1;
      return { x: SHIP.x + a[0] + (b[0] - a[0]) * k, z: SHIP.z + a[1] + (b[1] - a[1]) * k };
    };
    stroll(promenade, 120, 0.1, 1.3, true);
    stroll(promenade, 120, 0.62, 1.2, true);
    stand(SHIP.x + 21.4, SHIP.z + 1.2, Math.PI / 2);
    stand(SHIP.x - 25.6, SHIP.z - 1.4, -1.2);

    const staff = (id: string, username: string, character: (typeof CHARACTER_IDS)[number], at: Goal) =>
      store.join({ id, username, character, bot: true }, { x: at.x, y: 0, z: at.z, yaw: at.yaw ?? 0, speed: 0, grounded: true });
    TABLES.forEach((t, i) => staff(`dealer-${t.id}`, 'Dealer', (['korr', 'lumi', 'orbo'] as const)[i % 3]!, dealerSpot(t)));
    POKER_TABLES.forEach((t, i) => staff(`dealer-${t.id}`, 'Dealer', (['vexa', 'pixa', 'zuno'] as const)[i % 3]!, pokerDealerSpot(t)));
    staff('bartender', 'Bartender', 'pixa', BARTENDER);
    staff('ship-bartender', 'Bartender', 'orbo', SHIP_BARTENDER);
    staff('ticket-officer', 'Ticket officer', 'korr', TICKET_OFFICER);
  }

  update(dt: number) {
    const you = this.store?.entries.get(LOCAL_ID)?.state;
    for (const p of this.people) {
      const { state: s } = p;
      if (this.physics?.isDown(p.id)) {
        p.wasDown = true;
        continue;
      }
      if (p.wasDown) {
        // Carry on from where they landed, and remember who did it.
        p.wasDown = false;
        p.grudge = 1.5;
        Object.assign(s, this.store!.entries.get(p.id)!.state);
      }
      if (p.grudge >= 0 && you) {
        const before = p.grudge;
        p.grudge -= dt;
        const away = Math.hypot(you.x - s.x, you.z - s.z);
        s.speed = 0;
        s.yaw += angleDelta(s.yaw, Math.atan2(you.x - s.x, you.z - s.z)) * (1 - Math.exp(-6 * dt));
        if (before > 0.55 && p.grudge <= 0.55 && away < 26) {
          const motion = this.crowd?.people.get(p.id)?.motion;
          if (motion) motion.throwing = 0;
        }
        if (before > 0.4 && p.grudge <= 0.4 && away < 26) {
          const [fx, fz] = [Math.sin(s.yaw), Math.cos(s.yaw)];
          this.physics?.throwAt(p.id, { x: s.x + fx * 0.5, y: s.y + 1.75, z: s.z + fz * 0.5 }, { x: you.x, y: you.y + 1.3, z: you.z });
        }
        this.store!.receive(p.id, s);
        continue;
      }
      this.walk(p, dt, you);
      this.store?.receive(p.id, s);
    }
  }

  private walk(p: Passerby, dt: number, you: PlayerState | undefined) {
    const { state: s } = p;
    const inWay = you && Math.hypot(you.x - s.x, you.z - s.z) < 1.15
      && Math.abs(angleDelta(s.yaw, Math.atan2(you.x - s.x, you.z - s.z))) < 1.1;
    const near = p.goal(0, false);
    const caughtUp = Math.hypot(near.x - s.x, near.z - s.z) < 0.25;
    const goal = p.goal(dt, caughtUp && !inWay);
    const [dx, dz] = [goal.x - s.x, goal.z - s.z];
    const d = Math.hypot(dx, dz);
    if (inWay || d < 0.004) {
      s.speed = 0;
      if (!inWay && goal.yaw !== undefined) s.yaw += angleDelta(s.yaw, goal.yaw) * (1 - Math.exp(-4 * dt));
      return;
    }
    const step = Math.min(d, p.pace * dt * (caughtUp ? 1.2 : 1));
    s.x += (dx / d) * step;
    s.z += (dz / d) * step;
    s.y += (0 - s.y) * Math.min(1, dt * 4);
    s.speed = dt > 0 ? step / dt : 0;
    s.yaw += angleDelta(s.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-7 * dt));
  }
}
