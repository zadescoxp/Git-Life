import { avenueAngle, createRng, type PlayerLook, type PlayerState } from '@commit-city/shared';
import type { PlayerStore } from '../state/players';

/** Anything that can put other players in the world. Phase 4's network client implements this too. */
export interface PresenceSource {
  start(store: PlayerStore): void;
  update(dt: number): void;
}

const COATS = ['#b23a48', '#2f6690', '#3a7d5c', '#d08c3c', '#6d597a', '#46536e', '#c97b84', '#7a8b52'];
const ACCENTS = ['#f2cc6b', '#d64545', '#e8edff', '#4f86c6', '#58a67a', '#e58b4a'];
const TROUSERS = ['#2b3553', '#4a3b36', '#3a4a44', '#5b5470'];
const SKINS = ['#f2c7a2', '#d9a074', '#a86f4a', '#7a4a32', '#f6d8bd', '#c08457'];
const HAIR = ['#2a1c18', '#5a3825', '#a8652e', '#d9b26a', '#1a1a22', '#8b8791'];

type Walker = { id: string; state: PlayerState; step(dt: number, s: PlayerState): void };

/** A few townsfolk who stroll the pavements and stand about at the market. Mock data for Phase 1. */
export class MockTownsfolk implements PresenceSource {
  private walkers: Walker[] = [];
  private store: PlayerStore | null = null;

  start(store: PlayerStore) {
    this.store = store;
    const rng = createRng(4242);
    const look = (): PlayerLook => ({
      coat: rng.pick(COATS), accent: rng.pick(ACCENTS), trousers: rng.pick(TROUSERS), skin: rng.pick(SKINS), hair: rng.pick(HAIR),
    });
    const add = (state: PlayerState, step: Walker['step']) => {
      const id = `mock-${this.walkers.length + 1}`;
      this.walkers.push({ id, state, step });
      store.join({ id, username: `demo-${this.walkers.length}`, look: look() }, state);
    };

    // Shoppers at the stalls, in ones and twos.
    const third = (Math.PI * 2) / 6;
    for (const [k, share] of [[0, 0.31], [1, 0.69], [2, 0.31], [3, 0.31], [4, 0.69], [5, 0.31]] as const) {
      const a = avenueAngle(k) + third * share;
      const n = rng.int(1, 2);
      for (let i = 0; i < n; i++) {
        const angle = a + (i - (n - 1) / 2) * 0.062;
        const r = 16.15;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const home = Math.atan2(x, z) + (n === 2 ? (i ? -0.5 : 0.5) : 0);
        const seed = rng.range(0, 100);
        let t = seed;
        add({ x, y: 0, z, yaw: home, speed: 0, grounded: true }, (dt, s) => {
          t += dt;
          s.yaw = home + Math.sin(t * 0.31) * 0.22 + Math.sin(t * 0.13 + seed) * 0.2;
        });
      }
    }

    // Walkers circle the square and the ring-road pavements.
    const circle = (radius: number, start: number, speed: number, direction: 1 | -1) => {
      let a = start;
      const at = (s: PlayerState) => {
        s.x = Math.cos(a) * radius;
        s.z = Math.sin(a) * radius;
        s.yaw = Math.atan2(-Math.sin(a) * direction, Math.cos(a) * direction);
        s.speed = speed;
      };
      const state: PlayerState = { x: 0, y: 0, z: 0, yaw: 0, speed, grounded: true };
      at(state);
      add(state, (dt, s) => {
        a += (direction * speed * dt) / radius;
        at(s);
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
    for (const w of this.walkers) {
      w.step(dt, w.state);
      this.store?.receive(w.id, w.state);
    }
  }
}
