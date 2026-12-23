import { randomBytes, randomInt } from 'node:crypto';
import {
  CABINETS, CASINO, dayStart, distanceToRoad, ECONOMY, GANGWAY, MACHINES, machineSpot, onCruise, PLACE, POKER_TABLES, pokerSpot, REACH, readClientMessage, seatSpot, TABLES,
  type CharacterId, type GameId, type PlayerState, type PublicMachine, type PublicPerson, type Refusal, type ServerMessage,
} from '@commit-city/shared';
import type { SavedPlayer } from '../accounts';
import { Arcade } from './arcade';
import { Bank, HOUSE, type Entry } from './bank';
import { Blackjack } from './blackjack';
import { Bots, type Bot } from './bots';
import { Poker } from './poker';
import { Shoe, shuffled } from './shoe';
import { SlotMachine, type Spin } from './slots';

const MINUTE = 60_000;
/** How long someone's seat money and chips wait for them after the connection drops. */
const KEEP_FOR = 30 * MINUTE;
const RESCUE_EVERY = ECONOMY.rescue.hours * 60 * MINUTE;
const MAX_PEOPLE = 100;
/** Fast enough for anybody running, with room for a slow connection catching up. */
const MAX_SPEED = 11;
const MESSAGES_PER_SECOND = 40;

/** One browser. The room never sees the socket itself. */
export type Line = { send(text: string): void; close(): void };

/** Where saved chips come from, and where their moves are written down. */
export type Vault = {
  readonly saving: boolean;
  enter(id: string, arrive: (player: SavedPlayer) => void): Promise<void>;
  record(entry: Entry, player: string): void;
  scored(player: string, game: GameId, score: number, at: number): void;
  ashore(player: string, at: number): void;
};

type Person = {
  id: string;
  /** A guest's way back in, or for a signed-in player just a key nobody can send. */
  token: string;
  /** Signed in with GitHub, so their chips are kept. */
  saved: boolean;
  name: string;
  character: CharacterId;
  at: PlayerState;
  movedAt: number;
  line: Line | null;
  lostAt: number;
  machine: number | null;
  /** Holds a ticket for the ship, and is on it. */
  aboard: boolean;
  /** What the arcade has paid them, and on which day. */
  prizes: { day: number; paid: number };
  nextSpin: number;
  nextRefill: number;
};

/** The live casino: who is here, where they are, and every message that comes in. */
export class Room {
  readonly bank: Bank;
  readonly tables: Map<string, Blackjack>;
  readonly poker: Map<string, Poker>;
  readonly arcade: Arcade;
  readonly bots: Bots;
  private readonly machines: SlotMachine[];
  private readonly atMachine = new Map<number, { id: string; name: string; character: CharacterId; bot: boolean }>();
  private readonly people = new Map<string, Person>();
  private readonly byToken = new Map<string, Person>();
  private readonly dirty = new Set<string>();
  private moved = new Set<string>();
  private now: number;

  constructor(private readonly clock: () => number = Date.now, private readonly vault?: Vault) {
    this.now = clock();
    this.bank = new Bank(clock, (entry, player) => vault?.record(entry, player));
    this.machines = MACHINES.map((m) => new SlotMachine(m.id, this.bank));
    this.tables = new Map(TABLES.map((t) => [t.id, new Blackjack({
      id: t.id, min: t.min, max: t.max, bank: this.bank,
      shoe: new Shoe(CASINO.blackjack.decks, CASINO.blackjack.reshuffleAt),
      changed: () => this.dirty.add(t.id),
      freed: (id) => this.bots.freed(id),
    }, this.now)]));
    this.poker = new Map(POKER_TABLES.map((t) => [t.id, new Poker({
      ...t, bank: this.bank,
      deck: () => shuffled(1),
      mayDeal: () => !t.saved || !vault || vault.saving,
      changed: () => this.dirty.add(t.id),
      freed: (id) => this.bots.freed(id),
      dealt: (id, hand, cards) => {
        const p = this.people.get(id);
        if (p) this.tell(p, { t: 'hole', table: t.id, hand, cards });
      },
    }, this.now)]));
    this.arcade = new Arcade({
      bank: this.bank,
      tell: (message, except) => this.tellAll(message, except ? this.people.get(except) : undefined),
      allowance: (id) => {
        const p = this.people.get(id);
        return p ? CASINO.arcade.prizesPerDay - (p.prizes.day === dayStart(this.now) ? p.prizes.paid : 0) : Infinity;
      },
      finished: (id, game, score, prize) => {
        const p = this.people.get(id);
        if (!p) return;
        const day = dayStart(this.now);
        p.prizes = { day, paid: (p.prizes.day === day ? p.prizes.paid : 0) + prize };
        if (p.saved) this.vault!.scored(id, game, score, this.now);
        this.tell(p, { t: 'chips', chips: this.bank.balance(id) });
      },
    }, this.now);
    this.bots = new Bots({
      bank: this.bank,
      arcade: this.arcade,
      tables: TABLES.map((t) => ({ table: this.tables.get(t.id)!, min: t.min, max: t.max })),
      poker: POKER_TABLES.map((info) => ({ table: this.poker.get(info.id)!, info })),
      machines: this.machines,
      playerAt: (m) => this.atMachine.get(m)?.id ?? null,
      sitAt: (m, bot) => this.setMachine(m, bot ? { id: bot.id, name: bot.name, character: bot.character, bot: true } : null),
      spun: (m, bot, spin) => this.showSpin(m, bot, spin),
    });
    this.bots.fill(this.now);
  }

  get size() {
    return [...this.people.values()].filter((p) => p.line).length;
  }

  /** Runs the tables. Call it about ten times a second. With nobody watching, the room stands still. */
  tick() {
    this.now = this.clock();
    for (const p of [...this.people.values()]) if (!p.line && this.now - p.lostAt > KEEP_FOR) this.forget(p);
    if (this.size === 0) return;
    this.bots.tick(this.now);
    for (const table of this.tables.values()) table.tick(this.now);
    for (const table of this.poker.values()) table.tick(this.now);
    this.arcade.tick(this.now);
    this.flush();
  }

  /** Sends out where everybody has moved to. */
  sendMoves() {
    if (this.moved.size === 0) return;
    const list: Extract<ServerMessage, { t: 'moves' }>['list'] = [];
    const cm = (n: number) => Math.round(n * 100) / 100;
    for (const id of this.moved) {
      const p = this.people.get(id);
      if (p?.line) list.push([id, cm(p.at.x), cm(p.at.y), cm(p.at.z), cm(p.at.yaw), cm(p.at.speed), p.at.grounded ? 1 : 0]);
    }
    this.moved = new Set();
    if (list.length > 0) this.tellAll({ t: 'moves', list });
  }

  /** Adds chips to somebody who is here, once they have been written down. */
  credit(id: string, chips: number) {
    const p = this.people.get(id);
    if (!p?.saved) return;
    this.bank.adjust(id, chips);
    this.tell(p, { t: 'chips', chips: this.bank.balance(id) });
    for (const [t, table] of this.tables) if (table.seatOf(id) >= 0) this.dirty.add(t);
  }

  /** Hangs up on somebody who has signed out. Their browser comes back as whoever it is now. */
  hangUp(id: string) {
    this.people.get(id)?.line?.close();
  }

  /**
   * A browser has connected. Returns what to do with its messages and when it goes away.
   * `account` is who the server knows this browser belongs to; the browser itself can't say.
   */
  connect(line: Line, account: string | null = null): { receive(raw: string): void; closed(): void } {
    let me: Person | null = null;
    let greeted = false;
    let gone = false;
    let windowStart = this.clock();
    let count = 0;
    return {
      receive: (raw) => {
        this.now = this.clock();
        if (this.now - windowStart > 1000) [windowStart, count] = [this.now, 0];
        count += 1;
        const message = readClientMessage(raw);
        // The game never sends rubbish or this much, so whoever does is not playing the game.
        if (!message || count > MESSAGES_PER_SECOND) {
          line.close();
          return;
        }
        if (message.t === 'hello') {
          if (greeted) return;
          greeted = true;
          const { token, character } = message;
          if (!account || !this.vault) me = this.welcome(line, token, character);
          else {
            this.vault.enter(account, (player) => {
              if (!gone) me = this.welcome(line, null, character, player);
            }).catch(() => line.close());
          }
          return;
        }
        if (!me || me.line !== line) return;
        const no = this.handle(me, message);
        if (no) this.tell(me, { t: 'no', reason: no });
        this.flush();
      },
      closed: () => {
        gone = true;
        if (!me || me.line !== line) return;
        this.now = this.clock();
        me.line = null;
        me.lostAt = this.now;
        this.standUp(me);
        this.tellAll({ t: 'gone', id: me.id });
        this.flush();
      },
    };
  }

  private handle(p: Person, m: Exclude<ReturnType<typeof readClientMessage>, null | { t: 'hello' }>): Refusal | null {
    switch (m.t) {
      case 'move':
        this.move(p, m.at);
        return null;
      case 'character':
        if (this.sitting(p)) return 'notNow';
        p.character = m.character;
        this.tellAll({ t: 'person', person: this.publicPerson(p) });
        return null;
      case 'sit': {
        const table = this.tables.get(m.table) ?? this.poker.get(m.table);
        if (!table || !(m.seat in table.seats)) return 'notAllowed';
        if (this.sitting(p)) return 'notNow';
        const poker = POKER_TABLES.find((t) => t.id === m.table);
        const spot = poker ? pokerSpot(poker, m.seat) : seatSpot(TABLES.find((t) => t.id === m.table)!, m.seat);
        if (Math.hypot(p.at.x - spot.x, p.at.z - spot.z) > REACH) return 'tooFar';
        // Practice chips are free, so they must never be won by somebody whose chips are kept.
        if (poker && poker.saved !== p.saved) return p.saved ? 'practiceOnly' : 'signInFirst';
        const no = table.sit({ id: p.id, name: p.name, character: p.character, bot: false }, m.seat);
        if (!no) p.at = { ...p.at, ...spot, speed: 0 };
        return no;
      }
      case 'machine': {
        const machine = MACHINES[m.machine];
        if (!machine) return 'notAllowed';
        if (this.sitting(p)) return 'notNow';
        const spot = machineSpot(machine);
        if (Math.hypot(p.at.x - spot.x, p.at.z - spot.z) > REACH) return 'tooFar';
        if (this.atMachine.has(m.machine)) return 'taken';
        p.machine = m.machine;
        p.at = { ...p.at, ...spot, speed: 0 };
        this.setMachine(m.machine, { id: p.id, name: p.name, character: p.character, bot: false });
        return null;
      }
      case 'cabinet': {
        const cabinet = CABINETS[m.cabinet];
        if (!cabinet) return 'notAllowed';
        if (this.sitting(p)) return 'notNow';
        const spot = machineSpot(cabinet);
        if (Math.hypot(p.at.x - spot.x, p.at.z - spot.z) > REACH) return 'tooFar';
        const no = this.arcade.sit(cabinet.id, { id: p.id, name: p.name, character: p.character, bot: false });
        if (!no) p.at = { ...p.at, ...spot, speed: 0 };
        return no;
      }
      case 'start': {
        if (!this.safe(p)) return 'notSaving';
        const no = this.arcade.start(p.id, this.now);
        if (!no) this.tell(p, { t: 'chips', chips: this.bank.balance(p.id) });
        return no;
      }
      case 'keys':
        return this.arcade.keys(p.id, m.no, m.to, m.log, this.now);
      case 'board': {
        if (p.aboard || this.sitting(p)) return 'notNow';
        if (Math.hypot(p.at.x - GANGWAY.quay.x, p.at.z - GANGWAY.quay.z) > REACH) return 'tooFar';
        if (!this.safe(p)) return 'notSaving';
        if (!this.bank.move(p.id, HOUSE, CASINO.cruise.fare, 'ticket', 'merry-merge')) return 'notEnoughChips';
        this.cross(p, true);
        this.tell(p, { t: 'chips', chips: this.bank.balance(p.id) });
        return null;
      }
      case 'ashore': {
        if (!p.aboard || this.sitting(p)) return 'notNow';
        if (Math.hypot(p.at.x - GANGWAY.deck.x, p.at.z - GANGWAY.deck.z) > REACH) return 'tooFar';
        this.cross(p, false);
        if (p.saved) this.vault!.ashore(p.id, this.now);
        return null;
      }
      case 'leave':
        this.standUp(p);
        return null;
      case 'bet':
      case 'act': {
        const table = this.blackjackOf(p.id);
        if (!table) return 'notSeated';
        if (m.t === 'bet' && m.amount > 0 && !this.safe(p)) return 'notSaving';
        return m.t === 'bet' ? table.bet(p.id, m.amount) : table.act(p.id, m.no, m.action);
      }
      case 'buyIn':
      case 'play': {
        const table = this.pokerOf(p.id);
        if (!table) return 'notSeated';
        if (m.t === 'play') return table.act(p.id, m.no, m.move, m.to);
        return this.safe(p) ? table.buyIn(p.id, m.amount) : 'notSaving';
      }
      case 'spin': {
        if (p.machine === null) return 'notSeated';
        if (this.now < p.nextSpin) return 'tooFast';
        if (!this.safe(p)) return 'notSaving';
        const spin = this.machines[p.machine]!.spin(p.id, m.bet);
        if (typeof spin === 'string') return spin;
        p.nextSpin = this.now + CASINO.slots.spinSeconds * 1000;
        this.showSpin(p.machine, p, spin);
        this.tell(p, { t: 'chips', chips: this.bank.balance(p.id) });
        return null;
      }
      case 'refill': {
        const poker = this.pokerOf(p.id);
        const stack = poker?.seats[poker.seatOf(p.id)];
        if (stack && stack.stack > 0) return 'stillHaveChips';
        if (stack && stack.cards.length > 0) return 'notNow';
        const table = this.blackjackOf(p.id);
        const betting = table?.seats[table.seatOf(p.id)];
        if (betting && (betting.bet > 0 || betting.hands.length > 0)) return 'notNow';
        if (this.bank.balance(p.id) >= TABLES[0]!.min) return 'stillHaveChips';
        if (this.now < p.nextRefill) return p.saved ? 'rescueLater' : 'tooFast';
        if (!this.safe(p)) return 'notSaving';
        p.nextRefill = this.now + (p.saved ? RESCUE_EVERY : CASINO.refillMinutes * MINUTE);
        if (p.saved) this.bank.move(HOUSE, p.id, ECONOMY.rescue.chips, 'rescue', '');
        else this.bank.move(HOUSE, p.id, CASINO.practiceChips, 'refill', p.id);
        this.tell(p, { t: 'chips', chips: this.bank.balance(p.id) });
        if (table) for (const [id, t] of this.tables) if (t === table) this.dirty.add(id);
        return null;
      }
    }
  }

  /** Through the gate, one way or the other. */
  private cross(p: Person, aboard: boolean) {
    p.aboard = aboard;
    p.at = onBoard(p.at, aboard);
    p.movedAt = 0;
    this.moved.add(p.id);
    this.tell(p, { t: 'cruise', aboard });
  }

  /** Saved chips are only at stake while they can be written down. */
  private safe(p: Person) {
    return !p.saved || this.vault!.saving;
  }

  private welcome(line: Line, token: string | null, character: CharacterId, player?: SavedPlayer): Person | null {
    let p = player ? this.people.get(player.id) : token ? this.byToken.get(token) : undefined;
    if (p) {
      // The same visit opened twice. The newer window wins.
      if (p.line) {
        p.line.send(JSON.stringify({ t: 'elsewhere' } satisfies ServerMessage));
        p.line.close();
        this.standUp(p);
      }
      p.line = line;
      if (player) p.name = player.name;
      if (!this.sitting(p)) p.character = character;
    } else {
      if (this.size >= MAX_PEOPLE) {
        line.send(JSON.stringify({ t: 'no', reason: 'full' } satisfies ServerMessage));
        line.close();
        return null;
      }
      const id = player?.id ?? `p-${randomBytes(6).toString('hex')}`;
      p = {
        id, token: randomBytes(32).toString('hex'), saved: player !== undefined, name: player?.name ?? `Guest ${randomInt(1000, 10000)}`, character, line,
        at: { x: 0, y: 0, z: 0, yaw: Math.PI, speed: 0, grounded: true },
        aboard: player?.aboard ?? false, prizes: { day: dayStart(this.now), paid: player?.prizesToday ?? 0 },
        movedAt: 0, lostAt: 0, machine: null, nextSpin: 0, nextRefill: player && player.rescuedAt > 0 ? player.rescuedAt + RESCUE_EVERY : 0,
      };
      this.people.set(id, p);
      this.byToken.set(p.token, p);
      if (player) this.bank.load(id, player.chips);
      else {
        this.bank.open(id);
        this.bank.move(HOUSE, id, CASINO.practiceChips, 'practice', id);
      }
    }
    // Whoever holds a ticket is on the ship, even after reloading the page.
    if (onCruise(p.at.x, p.at.z) !== p.aboard) p.at = onBoard(p.at, p.aboard);
    // They start wherever their browser puts them, so the first move may be a long one.
    p.movedAt = 0;
    this.tell(p, {
      t: 'welcome', id: p.id, token: p.saved ? null : p.token, saved: p.saved, name: p.name, chips: this.bank.balance(p.id), aboard: p.aboard,
      people: [...this.people.values()].filter((o) => o.line && o !== p).map((o) => this.publicPerson(o)),
      tables: [...this.tables.values()].map((t) => t.view()),
      poker: [...this.poker.values()].map((t) => t.view()),
      machines: this.machines.map((m) => this.publicMachine(m.id)),
      cabinets: this.arcade.cabinets.map((c) => this.arcade.view(c)),
    });
    this.tellAll({ t: 'person', person: this.publicPerson(p) }, p);
    return p;
  }

  /** Positions only decide who can reach a table. Impossible ones are ignored. */
  private move(p: Person, at: PlayerState) {
    if (this.sitting(p)) return;
    // The gate is a wall to everybody: only a ticket puts you on the other side of it, and only giving it up brings you back.
    if (p.aboard ? !onCruise(at.x, at.z) : at.z < GANGWAY.gate || Math.hypot(at.x, at.z) > PLACE.edge + 1) return;
    if (at.y < -1 || at.y > 12 || !Number.isFinite(distanceToRoad(at.x, at.z))) return;
    const seconds = (this.now - p.movedAt) / 1000;
    if (p.movedAt > 0 && Math.hypot(at.x - p.at.x, at.z - p.at.z) > MAX_SPEED * Math.min(seconds, 3) + 1.5) return;
    const same = at.x === p.at.x && at.y === p.at.y && at.z === p.at.z && at.yaw === p.at.yaw && at.speed === p.at.speed;
    p.at = at;
    p.movedAt = this.now;
    if (!same) this.moved.add(p.id);
  }

  private blackjackOf(id: string): Blackjack | null {
    for (const t of this.tables.values()) if (t.seatOf(id) >= 0) return t;
    return null;
  }

  private pokerOf(id: string): Poker | null {
    for (const t of this.poker.values()) if (t.seatOf(id) >= 0) return t;
    return null;
  }

  private tableOf(id: string): Blackjack | Poker | null {
    return this.blackjackOf(id) ?? this.pokerOf(id);
  }

  private sitting(p: Person) {
    return p.machine !== null || this.arcade.of(p.id) !== null || this.tableOf(p.id) !== null;
  }

  private standUp(p: Person) {
    this.tableOf(p.id)?.leave(p.id);
    this.arcade.leave(p.id);
    if (p.machine !== null) {
      this.setMachine(p.machine, null);
      p.machine = null;
    }
    // Getting up puts you back on your feet a step away.
    p.movedAt = 0;
  }

  private setMachine(id: number, player: PublicMachine['player']) {
    if (player) this.atMachine.set(id, player);
    else this.atMachine.delete(id);
    this.tellAll({ t: 'machine', machine: this.publicMachine(id) });
  }

  private showSpin(machine: number, who: Pick<Person | Bot, 'id'>, { bet, stops, line, paid }: Spin) {
    this.tellAll({ t: 'spun', machine, id: who.id, bet, stops, line, paid });
  }

  private forget(p: Person) {
    if (this.tableOf(p.id)) return;
    this.people.delete(p.id);
    this.byToken.delete(p.token);
    if (p.saved) this.bank.release(p.id);
    else this.bank.close(p.id);
  }

  private publicPerson(p: Person): PublicPerson {
    return { id: p.id, name: p.name, character: p.character, bot: false, at: p.at };
  }

  private publicMachine(id: number): PublicMachine {
    return { id, player: this.atMachine.get(id) ?? null, stops: this.machines[id]!.stops };
  }

  /** Tables that changed go to everyone, and players there hear what they have left. */
  private flush() {
    for (const id of this.dirty) {
      const table = this.tables.get(id);
      const poker = this.poker.get(id);
      if (table) this.tellAll({ t: 'table', table: table.view() });
      if (poker) this.tellAll({ t: 'poker', table: poker.view() });
      for (const s of (table ?? poker)!.seats) {
        const p = s && this.people.get(s.id);
        if (p) this.tell(p, { t: 'chips', chips: this.bank.balance(p.id) });
      }
    }
    this.dirty.clear();
  }

  private tell(p: Person, message: ServerMessage) {
    p.line?.send(JSON.stringify(message));
  }

  private tellAll(message: ServerMessage, except?: Person) {
    const text = JSON.stringify(message);
    for (const p of this.people.values()) if (p !== except) p.line?.send(text);
  }
}

const onBoard = (at: PlayerState, aboard: boolean): PlayerState => ({ ...at, ...(aboard ? GANGWAY.deck : GANGWAY.quay), y: 0, yaw: aboard ? Math.PI : 0, speed: 0 });
