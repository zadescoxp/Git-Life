import { CASINO } from './casino';
import { createRng, type Rng } from './rng';

/**
 * The arcade games themselves, without any drawing. The browser runs one while you play, and the
 * server runs the same one again from the same keys, so the score is worked out and never sent.
 * That only works if both get the same answer every time: nothing in here may use the clock,
 * Math.random, or anything else that differs between machines, such as Math.sin.
 */
export const GAMES = ['tower', 'meteor', 'claw'] as const;
export type GameId = (typeof GAMES)[number];
export const GAME_NAMES: Record<GameId, string> = { tower: 'Gift Stack', meteor: 'Meteor Run', claw: 'Claw Cargo' };

export const KEY = { left: 1, right: 2, drop: 4 } as const;
/** Steps in a second. */
export const TICKS = 60;
export const SCREEN = { w: 160, h: 200 } as const;
/** Nothing moves for this long, so there is time to look. */
const READY = 50;

export type Sim = {
  readonly game: GameId;
  readonly seed: number;
  tick: number;
  score: number;
  over: boolean;
  /** One sixtieth of a second with these keys held. */
  step(keys: number): void;
};

/* Gift Stack: a parcel slides over the pile. Drop it, and whatever hangs over the edge is cut off. */

export type Parcel = { x: number; w: number; no: number };
const TOWER = { wide: 72, perfect: 2, hurry: 4 * TICKS, most: 99, longest: 180 * TICKS, height: 12 } as const;

export class Tower implements Sim {
  readonly game = 'tower';
  tick = 0;
  score = 0;
  over = false;
  readonly pile: Parcel[] = [{ x: (SCREEN.w - TOWER.wide) / 2, w: TOWER.wide, no: 0 }];
  /** The one that is sliding. */
  parcel: Parcel;
  way = 1;
  streak = 0;
  /** What was cut off last, for showing it fall. */
  scrap: { x: number; w: number; no: number; floor: number; tick: number } | null = null;
  private held = 0;
  private since = 0;

  constructor(readonly seed: number) {
    this.way = createRng(seed).chance(0.5) ? 1 : -1;
    this.parcel = this.next();
  }

  get speed() {
    return Math.min(3.3, 0.95 + this.pile.length * 0.06);
  }

  step(keys: number) {
    if (this.over) return;
    this.tick += 1;
    const pressed = (keys & KEY.drop) !== 0 && (this.held & KEY.drop) === 0;
    this.held = keys;
    if (this.tick <= READY) return;
    this.since += 1;
    const p = this.parcel;
    p.x += this.way * this.speed;
    if (p.x <= 0) [p.x, this.way] = [0, 1];
    if (p.x >= SCREEN.w - p.w) [p.x, this.way] = [SCREEN.w - p.w, -1];
    if (pressed || this.since >= TOWER.hurry) this.drop();
    if (this.tick >= TOWER.longest) this.over = true;
  }

  private next(): Parcel {
    const { w } = this.pile.at(-1)!;
    this.since = 0;
    return { x: this.way > 0 ? 0 : SCREEN.w - w, w, no: this.pile.length };
  }

  private drop() {
    const [p, under] = [this.parcel, this.pile.at(-1)!];
    const off = p.x - under.x;
    const floor = this.pile.length;
    if (Math.abs(off) >= under.w) {
      this.scrap = { ...p, floor, tick: this.tick };
      this.over = true;
      return;
    }
    if (Math.abs(off) <= TOWER.perfect) {
      this.streak += 1;
      p.x = under.x;
      // Five in a row wins a little of the width back.
      if (this.streak >= 5) p.w = Math.min(TOWER.wide, p.w + 4);
      p.x = Math.min(p.x, SCREEN.w - p.w);
      this.score += 10 + 5 * Math.min(4, this.streak);
    } else {
      this.streak = 0;
      const left = Math.max(p.x, under.x);
      p.w = under.w - Math.abs(off);
      this.scrap = { x: off > 0 ? left + p.w : left - Math.abs(off), w: Math.abs(off), no: p.no, floor, tick: this.tick };
      p.x = left;
      this.score += 10;
    }
    this.pile.push(p);
    if (this.pile.length > TOWER.most) this.over = true;
    this.way = this.pile.length % 2 ? 1 : -1;
    this.parcel = this.next();
  }
}

/* Meteor Run: steer between falling rocks and catch the presents. Three hits and it is over. */

export type Falling = { x: number; y: number; r: number; vx: number; vy: number; gift: boolean; no: number };
export const METEOR = { y: 176, r: 6, speed: 2.1, lives: 3, safe: 90, longest: 150 * TICKS } as const;

export class Meteor implements Sim {
  readonly game = 'meteor';
  tick = 0;
  score = 0;
  over = false;
  x = SCREEN.w / 2;
  lives: number = METEOR.lives;
  /** Which way the ship leans. */
  lean = 0;
  hitAt = -METEOR.safe;
  readonly falling: Falling[] = [];
  private readonly rng: Rng;
  private rock = READY + 20;
  private gift = READY + 90;
  private count = 0;

  constructor(readonly seed: number) {
    this.rng = createRng(seed);
  }

  get safe() {
    return this.tick - this.hitAt < METEOR.safe;
  }

  step(keys: number) {
    if (this.over) return;
    this.tick += 1;
    this.lean = (keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0);
    this.x = Math.min(SCREEN.w - 8, Math.max(8, this.x + this.lean * METEOR.speed));
    if (this.tick <= READY) return;
    const hard = this.tick / (20 * TICKS);
    if (this.tick >= this.rock) {
      this.rock = this.tick + Math.max(8, Math.floor(32 - hard * 5));
      this.add(false, this.rng.pick([5, 7, 7, 10]), 1.1 + hard * 0.22 + this.rng.next() * 0.8);
    }
    if (this.tick >= this.gift) {
      this.gift = this.tick + 80;
      this.add(true, 6, 1.3 + hard * 0.1);
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i]!;
      f.x += f.vx;
      f.y += f.vy;
      const [dx, dy, near] = [f.x - this.x, f.y - METEOR.y, f.r + METEOR.r];
      const touching = dx * dx + dy * dy < near * near;
      if (touching && f.gift) this.score += 15;
      if (touching && !f.gift && !this.safe) {
        this.lives -= 1;
        this.hitAt = this.tick;
      } else if (!(touching && f.gift) && f.y < SCREEN.h + 14) continue;
      this.falling.splice(i, 1);
    }
    if (this.tick % 6 === 0) this.score += 1;
    if (this.lives <= 0 || this.tick >= METEOR.longest) this.over = true;
  }

  private add(gift: boolean, r: number, vy: number) {
    this.falling.push({ x: this.rng.int(8, SCREEN.w - 8), y: -12, r, vx: gift ? 0 : this.rng.range(-0.35, 0.35), vy, gift, no: (this.count += 1) });
  }
}

/* Claw Cargo: toys ride past on two belts. Line the claw up, drop it, and mind the coal. */

export const TOYS = {
  bear: { grip: 7, points: 20, odds: 8 },
  robot: { grip: 6, points: 30, odds: 6 },
  duck: { grip: 5, points: 50, odds: 4 },
  star: { grip: 4, points: 100, odds: 1 },
  coal: { grip: 7, points: -30, odds: 5 },
} as const;
export type ToyId = keyof typeof TOYS;
export type RidingToy = { x: number; belt: number; kind: ToyId; no: number };
export const CLAW = { top: 34, belts: [118, 168], down: 2.6, up: 3.2, speed: 1.6, time: 45 * TICKS } as const;
const HAT = (Object.keys(TOYS) as ToyId[]).flatMap((k) => Array.from({ length: TOYS[k].odds }, () => k));

export class Claw implements Sim {
  readonly game = 'claw';
  tick = 0;
  score = 0;
  over = false;
  x = SCREEN.w / 2;
  y: number = CLAW.top;
  state: 'moving' | 'down' | 'up' = 'moving';
  caught: ToyId | null = null;
  streak = 0;
  /** What the last catch was worth, for showing it. */
  got: { points: number; tick: number; x: number } | null = null;
  readonly toys: RidingToy[] = [];
  private readonly rng: Rng;
  private readonly due: [number, number] = [0, 20];
  private count = 0;
  private held = 0;

  constructor(readonly seed: number) {
    this.rng = createRng(seed);
    // The belts are already full when you arrive.
    for (const belt of [0, 1]) for (let x = 20 + belt * 14; x < SCREEN.w; x += 44) this.load(belt, x);
  }

  /** How far the belts go in one step. */
  get pace() {
    return 0.45 + (this.tick / CLAW.time) * 0.65;
  }

  get left() {
    return Math.max(0, READY + CLAW.time - this.tick);
  }

  step(keys: number) {
    if (this.over) return;
    this.tick += 1;
    const pressed = (keys & KEY.drop) !== 0 && (this.held & KEY.drop) === 0;
    this.held = keys;
    this.belts();
    if (this.tick <= READY) return;
    if (this.state === 'moving') {
      const go = (keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0);
      this.x = Math.min(SCREEN.w - 12, Math.max(12, this.x + go * CLAW.speed));
      if (pressed) this.state = 'down';
    } else if (this.state === 'down') {
      const before = this.y;
      this.y += CLAW.down;
      CLAW.belts.forEach((at, belt) => {
        if (this.state === 'down' && before < at - 8 && this.y >= at - 8) this.grab(belt);
      });
      if (this.y >= CLAW.belts[1] - 6) this.state = 'up';
    } else {
      this.y -= CLAW.up;
      if (this.y <= CLAW.top) this.land();
    }
    if (this.left === 0) this.over = true;
  }

  private belts() {
    const pace = this.pace;
    for (let i = this.toys.length - 1; i >= 0; i--) {
      const t = this.toys[i]!;
      t.x += t.belt === 0 ? pace : -pace;
      if (t.x < -12 || t.x > SCREEN.w + 12) this.toys.splice(i, 1);
    }
    for (const belt of [0, 1] as const) {
      this.due[belt] -= pace;
      if (this.due[belt] > 0) continue;
      this.load(belt, belt === 0 ? -11 : SCREEN.w + 11);
      this.due[belt] = this.rng.int(26, 48);
    }
  }

  private load(belt: number, x: number) {
    this.toys.push({ x, belt, kind: this.rng.pick(HAT), no: (this.count += 1) });
  }

  private grab(belt: number) {
    let best = -1;
    let near = Infinity;
    this.toys.forEach((t, i) => {
      const d = Math.abs(t.x - this.x);
      if (t.belt === belt && d <= TOYS[t.kind].grip && d < near) [best, near] = [i, d];
    });
    if (best < 0) return;
    this.caught = this.toys[best]!.kind;
    this.toys.splice(best, 1);
    this.state = 'up';
  }

  private land() {
    this.y = CLAW.top;
    this.state = 'moving';
    const { caught } = this;
    this.caught = null;
    this.streak = caught && caught !== 'coal' ? this.streak + 1 : 0;
    if (!caught) return;
    // Every catch in a row is worth a bit more.
    const points = TOYS[caught].points + 5 * Math.min(6, Math.max(0, this.streak - 1));
    this.score = Math.max(0, this.score + points);
    this.got = { points, tick: this.tick, x: this.x };
  }
}

export type AnySim = Tower | Meteor | Claw;
export function newGame(game: GameId, seed: number): AnySim {
  return game === 'tower' ? new Tower(seed) : game === 'meteor' ? new Meteor(seed) : new Claw(seed);
}

/** Chips for a score. */
export function prizeFor(game: GameId, score: number): number {
  return CASINO.arcade.prizes[game].find(([least]) => score >= least)?.[1] ?? 0;
}

/**
 * Plays a game from a list of key changes: a tick, the keys held from then on, the next tick, and so
 * on. Handing it the list in pieces gives the same game as handing it over at once.
 */
export class Replay {
  keys = 0;
  constructor(readonly sim: AnySim) {}

  run(to: number, log: readonly number[]) {
    let i = 0;
    while (this.sim.tick < to && !this.sim.over) {
      if (log[i] === this.sim.tick) {
        this.keys = log[i + 1]!;
        i += 2;
      }
      this.sim.step(this.keys);
    }
  }
}

/** A list is only good if it goes forward, one change to a tick, from `from` up to `to`. */
export function goodLog(log: readonly number[], from: number, to: number): boolean {
  if (log.length % 2 !== 0 || to < from) return false;
  let last = from - 1;
  for (let i = 0; i < log.length; i += 2) {
    const [tick, keys] = [log[i]!, log[i + 1]!];
    if (tick <= last || tick >= to || keys < 0 || keys > 7) return false;
    last = tick;
  }
  return true;
}

/** A small fixed "random" number from 0 to 1, for a player's slips. */
const slip = (n: number) => createRng(n * 7919 + 13).next();

/**
 * How the computer plays, one tick at a time. It sees what is on the screen and nothing else.
 * `nerve` goes from 0, hopeless, to 1, very good.
 */
export function arcadeSense(sim: AnySim, nerve: number): number {
  if (sim.tick < READY) return 0;
  switch (sim.game) {
    case 'tower': {
      const { parcel: p, pile } = sim;
      const wide = (1 - nerve) * 15 + 1;
      const aim = pile.at(-1)!.x + (slip(pile.length * 31 + (sim.seed % 9973)) - 0.5) * 2 * wide;
      return Math.abs(p.x + sim.way * sim.speed - aim) <= sim.speed / 2 + 0.01 ? KEY.drop : 0;
    }
    case 'meteor': {
      const cost = (x: number) => {
        let sum = Math.abs(x - SCREEN.w / 2) * 0.004;
        for (const f of sim.falling) {
          const t = (METEOR.y - f.y) / f.vy;
          if (t < -8 || t > 34 + nerve * 42) continue;
          const off = Math.abs(f.x + f.vx * t - x);
          const near = f.r + METEOR.r + 5;
          if (f.gift) sum -= Math.max(0, 1 - off / 40) * 0.5;
          else if (off < near) sum += (1.4 - off / near) * (90 / (t + 14));
        }
        return sum;
      };
      const here = cost(sim.x);
      let best = 0;
      let least = here - 0.05;
      for (const way of [-1, 1]) for (const far of [8, 18, 32]) {
        const x = sim.x + way * far;
        if (x < 8 || x > SCREEN.w - 8) continue;
        const c = cost(x) + far * 0.004;
        if (c < least) [best, least] = [way, c];
      }
      // Now and then it freezes.
      if (slip(Math.floor(sim.tick / 20) * 13 + (sim.seed % 9973)) > 0.55 + nerve * 0.45) return 0;
      return best < 0 ? KEY.left : best > 0 ? KEY.right : 0;
    }
    case 'claw': {
      if (sim.state !== 'moving') return 0;
      let [best, gain] = [null as { x: number } | null, 0];
      for (const t of sim.toys) {
        const { points } = TOYS[t.kind];
        if (points < 0) continue;
        const ticks = (CLAW.belts[t.belt]! - 8 - CLAW.top) / CLAW.down;
        const ride = (t.belt === 0 ? 1 : -1) * sim.pace;
        // Where it will be once the claw has walked over and come down.
        const walk = Math.abs(t.x + ride * ticks - sim.x) / CLAW.speed;
        const x = t.x + ride * (ticks + walk * 0.8);
        if (x < 14 || x > SCREEN.w - 14) continue;
        const worth = points / (walk + 90);
        if (worth > gain) [best, gain] = [{ x: t.x + ride * ticks }, worth];
      }
      if (!best) return 0;
      const off = best.x - sim.x + (slip(sim.toys.length + sim.streak * 7 + sim.score) - 0.5) * 2 * (1 - nerve) * 12;
      return Math.abs(off) <= 1.6 ? KEY.drop : off < 0 ? KEY.left : KEY.right;
    }
  }
}
