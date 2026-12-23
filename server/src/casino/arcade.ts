import { randomInt } from 'node:crypto';
import { arcadeSense, CABINETS, CASINO, goodLog, newGame, prizeFor, Replay, TICKS, type CharacterId, type GameId, type PublicCabinet, type Refusal, type ServerMessage } from '@commit-city/shared';
import { HOUSE, type Bank } from './bank';

const { price: PRICE, patience: PATIENCE } = CASINO.arcade;
/** Half a second, for clocks that don't quite agree. */
const EARLY = TICKS / 2;

type Player = { id: string; name: string; character: CharacterId; bot: boolean };
type Run = { no: number; seed: number; replay: Replay; log: number[]; from: number };
type Cabinet = { id: number; game: GameId; player: Player | null; run: Run | null; last: PublicCabinet['last'] };

export type ArcadeOptions = {
  bank: Bank;
  /** For everyone, or everyone but one. */
  tell(message: ServerMessage, except?: string): void;
  /** How much more this player may win today. */
  allowance(id: string): number;
  /** A game is over and this is what it came to. */
  finished(id: string, game: GameId, score: number, prize: number): void;
  seed?: () => number;
};

/**
 * The arcade cabinets. Browsers send the keys that were pressed and nothing else. The game is played
 * again here from those keys, at the speed it was really played, and that decides the score.
 */
export class Arcade {
  readonly cabinets: Cabinet[] = CABINETS.map(({ id, game }) => ({ id, game, player: null, run: null, last: null }));
  private runs = 0;

  constructor(private readonly o: ArcadeOptions, private now: number) {}

  sit(id: number, player: Player): Refusal | null {
    const c = this.cabinets[id];
    if (!c) return 'notAllowed';
    if (c.player) return 'taken';
    c.player = player;
    this.show(c);
    return null;
  }

  /** Walking away ends the game with whatever it had come to. */
  leave(player: string) {
    const c = this.of(player);
    if (!c) return;
    if (c.run) this.finish(c);
    c.player = null;
    this.show(c);
  }

  of(player: string): Cabinet | null {
    return this.cabinets.find((c) => c.player?.id === player) ?? null;
  }

  start(player: string, now: number): Refusal | null {
    this.now = now;
    const c = this.of(player);
    if (!c) return 'notSeated';
    if (c.run) return 'notNow';
    if (!this.o.bank.move(player, HOUSE, PRICE, 'play', `arcade:${c.game}`)) return 'notEnoughChips';
    const seed = (this.o.seed ?? (() => randomInt(2 ** 31)))();
    c.run = { no: (this.runs += 1), seed, replay: new Replay(newGame(c.game, seed)), log: [], from: now };
    this.show(c);
    return null;
  }

  /** Plays on up to tick `to`. Keys that can't be right end the game where it was. */
  keys(player: string, no: number, to: number, log: number[], now: number): Refusal | null {
    this.now = now;
    const c = this.of(player);
    if (!c?.run) return null;
    const { run } = c;
    // Left over from a game that has already ended.
    if (run.no !== no) return null;
    const { sim } = run.replay;
    if (!goodLog(log, sim.tick, to) || to > this.ticks(run) + EARLY) {
      this.finish(c);
      return 'notAllowed';
    }
    this.play(c, run, to, log);
    return null;
  }

  /** Stops games that have fallen behind the clock. Nobody gets to play in slow motion. */
  tick(now: number) {
    this.now = now;
    for (const c of this.cabinets) if (c.run && !c.player?.bot && this.ticks(c.run) - c.run.replay.sim.tick > PATIENCE * TICKS) this.finish(c);
  }

  /** Plays a computer player's game up to now. */
  drive(player: string, nerve: number, now: number) {
    this.now = now;
    const c = this.of(player);
    if (!c?.run) return;
    const { run } = c;
    const { replay } = run;
    const to = Math.min(this.ticks(run), replay.sim.tick + 5 * TICKS);
    const log: number[] = [];
    while (replay.sim.tick < to && !replay.sim.over) {
      const { tick } = replay.sim;
      const keys = arcadeSense(replay.sim, nerve);
      const change = keys === replay.keys ? [] : [tick, keys];
      log.push(...change);
      replay.run(tick + 1, change);
    }
    this.pass(c, run, replay.sim.tick, log);
  }

  view(c: Cabinet): PublicCabinet {
    const { id, player, run, last } = c;
    return { id, player, run: run && { no: run.no, seed: run.seed, to: run.replay.sim.tick, log: run.log }, last };
  }

  /** How far a game could have got by now. */
  private ticks(run: Run) {
    return Math.floor(((this.now - run.from) / 1000) * TICKS);
  }

  private play(c: Cabinet, run: Run, to: number, log: number[]) {
    run.replay.run(to, log);
    this.pass(c, run, to, log);
  }

  /** Lets everybody watching see the same moves. */
  private pass(c: Cabinet, run: Run, to: number, log: number[]) {
    run.log.push(...log);
    this.o.tell({ t: 'keys', cabinet: c.id, no: run.no, to, log }, c.player!.id);
    if (run.replay.sim.over) this.finish(c);
  }

  private finish(c: Cabinet) {
    const { player, run } = c;
    if (!player || !run) return;
    c.run = null;
    const { score } = run.replay.sim;
    const earned = prizeFor(c.game, score);
    const prize = Math.min(earned, Math.max(0, this.o.allowance(player.id)));
    if (prize > 0) this.o.bank.move(HOUSE, player.id, prize, 'prize', `arcade:${c.game}`);
    c.last = { name: player.name, score, prize };
    this.o.finished(player.id, c.game, score, prize);
    this.o.tell({ t: 'scored', cabinet: c.id, no: run.no, id: player.id, game: c.game, score, prize, capped: prize < earned });
    this.show(c);
  }

  private show(c: Cabinet) {
    this.o.tell({ t: 'cabinet', cabinet: this.view(c) });
  }
}
