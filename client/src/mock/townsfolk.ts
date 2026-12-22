import { avenueAngle, CHARACTER_IDS, createRng, type PlayerState } from '@commit-city/shared';
import { angleDelta, LOCAL_ID, type PlayerStore } from '../state/players';
import type { Crowd } from '../sim/crowd';
import type { CityPhysics } from '../sim/physics';

/** Anything that can put other players in the world. Phase 4's network client implements this too. */
export interface PresenceSource {
  start(store: PlayerStore): void;
  update(dt: number): void;
}

type Goal = { x: number; z: number; yaw?: number };
type Townsperson = {
  id: string;
  state: PlayerState;
  pace: number;
  /** Where they want to be. `caughtUp` is false while they are still walking back to their route. */
  goal(dt: number, caughtUp: boolean): Goal;
  /** Seconds until they throw one back, or -1. */
  grudge: number;
  wasDown: boolean;
};

const VISITORS = ['Beep', 'Oolu', 'Tamsin 9', 'Quark', 'Mimmo', 'Zed', 'Ploof', 'Nova', 'Ixi', 'Borf', 'Kiki 7', 'Dax', 'Wub', 'Yula', 'Orrin', 'Fizz', 'Lunk', 'Pim', 'Sol', 'Echo'];

/**
 * Fellow visitors who stroll the pavements and stand about at the market. Knock one over and they
 * get up, find their way back, and usually throw a snowball at you first. Mock data for Phase 1.
 */
export class MockTownsfolk implements PresenceSource {
  private people: Townsperson[] = [];
  private store: PlayerStore | null = null;

  constructor(private physics?: CityPhysics, private crowd?: Crowd) {}

  start(store: PlayerStore) {
    this.store = store;
    const rng = createRng(4242);
    const add = (at: Goal, pace: number, goal: Townsperson['goal']) => {
      const n = this.people.length;
      const id = `mock-${n + 1}`;
      const state: PlayerState = { x: at.x, y: 0, z: at.z, yaw: at.yaw ?? 0, speed: 0, grounded: true };
      this.people.push({ id, state, pace, goal, grudge: -1, wasDown: false });
      store.join({ id, username: VISITORS[n % VISITORS.length]!, character: CHARACTER_IDS[(n * 5 + (n >> 2)) % CHARACTER_IDS.length]! }, state);
    };

    // Shoppers at the stalls, in ones and twos.
    const third = (Math.PI * 2) / 6;
    for (const [k, share] of [[0, 0.31], [1, 0.69], [2, 0.31], [3, 0.31], [4, 0.69], [5, 0.31]] as const) {
      const a = avenueAngle(k) + third * share;
      const n = rng.int(1, 2);
      for (let i = 0; i < n; i++) {
        const angle = a + (i - (n - 1) / 2) * 0.068;
        const x = Math.cos(angle) * 16.1;
        const z = Math.sin(angle) * 16.1;
        const facing = Math.atan2(x, z) + (n === 2 ? (i ? -0.5 : 0.5) : 0);
        let t = rng.range(0, 100);
        add({ x, z, yaw: facing }, 1.7, (dt) => {
          t += dt;
          return { x, z, yaw: facing + Math.sin(t * 0.31) * 0.22 + Math.sin(t * 0.13 + 2) * 0.2 };
        });
      }
    }

    // Walkers circle the square and the ring-road pavements.
    const circle = (radius: number, start: number, pace: number, direction: 1 | -1) => {
      let a = start;
      const at = () => ({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
      add({ ...at(), yaw: Math.atan2(-Math.sin(a) * direction, Math.cos(a) * direction) }, pace, (dt, caughtUp) => {
        if (caughtUp) a += (direction * pace * dt) / radius;
        return at();
      });
    };
    circle(11.2, 0.4, 1.35, 1);
    circle(11.9, 0.49, 1.35, 1);
    circle(9.6, 3.6, 1.6, -1);
    circle(35.7, 1.9, 1.5, 1);
    circle(35.7, 4.6, 1.4, -1);
    circle(28.2, 1.1, 1.3, -1);
    circle(75.8, 1.75, 1.5, -1);
    circle(86.2, 1.4, 1.4, 1);
    circle(125.8, 1.7, 1.5, 1);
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

  private walk(p: Townsperson, dt: number, you: PlayerState | undefined) {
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
