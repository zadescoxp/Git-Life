import { arcadeSense, CABINETS, KEY, newGame, Replay, TICKS, type AnySim, type PublicCabinet } from '@commit-city/shared';
import { connection } from '../net/connection';
import { onLive, useLive } from '../state/live';

/** How often your keys go to the server, and how full the list may get before it goes early. */
const SEND_EVERY = 200;
const SEND_FULL = 40;
/** A frame that took longer than this pauses the game instead of rushing through what you missed. */
const MOST_AT_ONCE = TICKS / 2;
/** How long a finished game stays on the screen for people watching. */
const LINGER = 4;

type Screen = {
  replay: Replay;
  /** Which game this is, or null while the cabinet shows itself off. */
  no: number | null;
  /** Keys that have arrived but not been shown yet, and how far they go. */
  waiting: number[];
  to: number;
  /** Seconds since it ended. */
  over: number;
  clock: number;
};

/** What is on every cabinet's screen: your game, somebody else's as they play it, or a demonstration. */
class Arcade {
  readonly screens: Screen[] = CABINETS.map((c) => this.demo(c.id));
  private mine: { cabinet: number; no: number; from: number; log: number[]; sentAt: number } | null = null;
  private held = 0;
  /** Presses too quick to be there when the game next looks. */
  private tapped = 0;
  private demos = 0;

  listen() {
    return onLive((m) => {
      if (m.t === 'welcome') {
        this.mine = null;
        m.cabinets.forEach((c) => this.show(c));
      } else if (m.t === 'cabinet') this.show(m.cabinet);
      else if (m.t === 'keys') {
        const s = this.screens[m.cabinet];
        if (!s || s.no !== m.no) return;
        s.waiting.push(...m.log);
        s.to = m.to;
      } else if (m.t === 'scored' && this.mine?.no === m.no) this.mine = null;
    });
  }

  press(key: number, down: boolean) {
    if (down) this.tapped |= key;
    this.held = down ? this.held | key : this.held & ~key;
  }

  letGo() {
    this.held = this.tapped = 0;
  }

  /** The game you are in the middle of. */
  get playing() {
    return this.mine !== null;
  }

  private demo(id: number): Screen {
    const { game } = CABINETS[id]!;
    return { replay: new Replay(newGame(game, 101 + id * 37 + (this.demos = (this.demos ?? 0) + 1) * 13)), no: null, waiting: [], to: 0, over: 0, clock: 0 };
  }

  private show(c: PublicCabinet) {
    const s = this.screens[c.id]!;
    if (!c.run) {
      // Whatever is still on its way gets shown first. A game cut short simply stops.
      if (s.no !== null) s.to = Math.max(s.to, s.replay.sim.tick);
      return;
    }
    if (s.no === c.run.no) return;
    const { no, seed, to, log } = c.run;
    const { game } = CABINETS[c.id]!;
    this.screens[c.id] = { replay: new Replay(newGame(game, seed)), no, waiting: [...log], to, over: 0, clock: 0 };
    if (c.player?.id === useLive.getState().me && to === 0) {
      this.letGo();
      this.mine = { cabinet: c.id, no, from: performance.now(), log: [], sentAt: performance.now() };
    }
  }

  /** Moves one screen on by a frame. Only called for screens that somebody could see. */
  update(id: number, dt: number): AnySim {
    const s = this.screens[id]!;
    const { sim } = s.replay;
    if (this.mine?.cabinet === id) {
      this.play(s, this.mine);
      return sim;
    }
    if (s.no === null) {
      s.clock += Math.min(dt, 0.25) * TICKS;
      for (; s.clock >= 1; s.clock -= 1) if (!sim.over) sim.step(arcadeSense(sim, 0.45));
    } else {
      // A little behind, so an uneven connection doesn't show, and quicker when far behind.
      const behind = s.to - sim.tick;
      s.clock = Math.min(s.clock + Math.min(dt, 0.25) * TICKS * (behind > TICKS * 2 ? 6 : behind > TICKS * 0.7 ? 1.15 : 1), Math.max(0, behind) + 1);
      const go = Math.min(Math.floor(s.clock), behind > TICKS * 6 ? behind : Infinity, behind);
      if (go > 0) {
        s.clock -= go;
        const to = sim.tick + go;
        s.replay.run(to, s.waiting);
        while (s.waiting.length > 0 && s.waiting[0]! < to) s.waiting.splice(0, 2);
      }
    }
    const ended = sim.over || (s.no !== null && useLive.getState().cabinets[id]?.run?.no !== s.no && sim.tick >= s.to);
    // Your own last game stays up until you start another or walk away.
    const { seat } = useLive.getState();
    if (ended && !(s.no !== null && seat?.kind === 'arcade' && seat.cabinet === id)) s.over += dt;
    if (s.over > LINGER) this.screens[id] = this.demo(id);
    return this.screens[id]!.replay.sim;
  }

  private play(s: Screen, mine: NonNullable<Arcade['mine']>) {
    const { sim } = s.replay;
    const now = performance.now();
    let to = Math.floor(((now - mine.from) / 1000) * TICKS);
    if (to - sim.tick > MOST_AT_ONCE) {
      mine.from += ((to - sim.tick - MOST_AT_ONCE) / TICKS) * 1000;
      to = sim.tick + MOST_AT_ONCE;
    }
    while (sim.tick < to && !sim.over) {
      let keys = this.held | this.tapped;
      if ((keys & (KEY.left | KEY.right)) === (KEY.left | KEY.right)) keys &= KEY.drop;
      this.tapped = 0;
      const change = keys === s.replay.keys ? [] : [sim.tick, keys];
      mine.log.push(...change);
      s.replay.run(sim.tick + 1, change);
    }
    if (sim.over || mine.log.length >= SEND_FULL || now - mine.sentAt > SEND_EVERY) {
      connection.send({ t: 'keys', no: mine.no, to: sim.tick, log: mine.log });
      mine.log = [];
      mine.sentAt = now;
      if (sim.over) this.mine = null;
    }
  }
}

export const arcade = new Arcade();
