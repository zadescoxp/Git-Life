import { randomInt } from 'node:crypto';
import { CASINO, CHARACTER_IDS, MACHINES, onCruise, type CharacterId, type PokerInfo, type PublicSeat } from '@commit-city/shared';
import type { Arcade } from './arcade';
import { HOUSE, type Bank } from './bank';
import type { Blackjack } from './blackjack';
import type { Poker } from './poker';
import { pokerSense } from './poker-sense';
import type { SlotMachine, Spin } from './slots';
import { basicStrategy } from './strategy';

const NAMES = ['Beep', 'Oolu', 'Tamsin 9', 'Quark', 'Mimmo', 'Zed', 'Ploof', 'Nova', 'Ixi', 'Borf', 'Kiki 7', 'Dax', 'Wub', 'Yula', 'Orrin', 'Fizz', 'Lunk', 'Pim', 'Sol', 'Echo', 'Gizmo', 'Rook', 'Tilly 4', 'Moxie', 'Bix', 'Juno', 'Klunk', 'Pogo', 'Vee', 'Snorri', 'Hush', 'Cosmo', 'Odd 1', 'Marbles', 'Tango', 'Zip', 'Nibs', 'Orla', 'Bosun 2', 'Kelp', 'Mags', 'Toot', 'Pearl', 'Skipper', 'Dotty', 'Yoyo', 'Radish', 'Boop', 'Hex', 'Clem', 'Vesper', 'Jelly 3'];
/** Computer players at the slot machines of one casino, and in the arcade. */
const AT_SLOTS = 3;
const AT_ARCADE = 3;

export type Bot = {
  id: string;
  name: string;
  character: CharacterId;
  /** Share of their chips they like to bet. */
  nerve: number;
  /** How often they ignore the textbook. */
  whim: number;
  roundsLeft: number;
  /** When they next do something. */
  thinkAt: number;
  lastTurn: number;
  /** The poker turn they are thinking about. */
  seen: number;
};

const chance = (p: number) => randomInt(1_000_000) < p * 1_000_000;
const between = (a: number, b: number) => a + randomInt(b - a + 1);

type BotsOptions = {
  bank: Bank;
  tables: { table: Blackjack; min: number; max: number }[];
  poker: { table: Poker; info: PokerInfo }[];
  machines: SlotMachine[];
  arcade: Arcade;
  /** Who is sitting at a slot machine, if anyone. */
  playerAt(machine: number): string | null;
  sitAt(machine: number, bot: Bot | null): void;
  spun(machine: number, bot: Bot, spin: Spin): void;
};

/**
 * Computer players. They bring their own chips, see only what every player sees, and go through the
 * same checks as people do. When their chips run out they leave, and somebody else walks in.
 */
export class Bots {
  readonly all = new Map<string, Bot>();
  private count = 0;
  private nextArrival = 0;

  constructor(private readonly o: BotsOptions) {}

  tick(now: number) {
    if (now >= this.nextArrival) {
      this.nextArrival = now + between(2_500, 7_000);
      this.arrive(now);
    }
    for (const { table, min, max } of this.o.tables) this.playTable(table, min, max, now);
    for (const { table, info } of this.o.poker) this.playPoker(table, info, now);
    for (const machine of this.o.machines) this.playSlots(machine, now);
    this.playArcade(now);
  }

  /** Fills the room at once, so the first visitor doesn't walk into an empty casino. */
  fill(now: number) {
    for (let i = 0; i < 50; i++) this.arrive(now);
  }

  /** A table has let somebody go. If it was one of these, they go home. */
  freed(id: string) {
    this.retire(id);
  }

  private arrive(now: number) {
    for (const { table, min } of this.o.tables) {
      const people = table.seats.filter((s) => s && !s.bot).length;
      const bots = table.seats.filter((s) => s?.bot).length;
      const free = table.seats.flatMap((s, i) => (s ? [] : [i]));
      // There is always a chair for a person.
      if (bots >= Math.min(3, table.seats.length - people - 2) || free.length < 2) continue;
      const bot = this.create(now, min * 5);
      if (!bot) return;
      if (table.sit({ ...bot, bot: true }, free[randomInt(free.length)]!) !== null) this.retire(bot.id);
      return;
    }
    for (const { table, info } of this.o.poker) {
      const free = table.seats.flatMap((s, i) => (s ? [] : [i]));
      const bots = table.seats.filter((s) => s?.bot).length;
      if (bots >= CASINO.poker.bots || free.length < 2) continue;
      const bot = this.create(now, info.buyIn.min);
      if (!bot) return;
      if (table.sit({ ...bot, bot: true }, free[randomInt(free.length)]!) !== null) this.retire(bot.id);
      else table.buyIn(bot.id, Math.min(info.buyIn.max, this.o.bank.balance(bot.id)));
      return;
    }
    for (const ship of [false, true]) {
      const here = this.o.machines.filter((m) => onCruise(MACHINES[m.id]!.x, MACHINES[m.id]!.z) === ship);
      const busy = here.filter((m) => this.all.has(this.o.playerAt(m.id) ?? '')).length;
      const free = here.filter((m) => this.o.playerAt(m.id) === null);
      if (busy >= (ship ? 2 : AT_SLOTS) || free.length < 4) continue;
      const bot = this.create(now, 0);
      if (bot) this.o.sitAt(free[randomInt(free.length)]!.id, bot);
      return;
    }
    const { cabinets } = this.o.arcade;
    // Two cabinets have each game, and a person can always have one of them.
    const free = cabinets.filter((c) => !c.player && cabinets.every((x) => x.game !== c.game || !x.player));
    if (cabinets.filter((c) => c.player?.bot).length >= AT_ARCADE || free.length === 0) return;
    const bot = this.create(now, 0);
    if (!bot) return;
    bot.roundsLeft = between(3, 7);
    if (this.o.arcade.sit(free[randomInt(free.length)]!.id, { ...bot, bot: true }) !== null) this.retire(bot.id);
  }

  private create(now: number, atLeast: number): Bot | null {
    const taken = new Set([...this.all.values()].map((b) => b.name));
    const names = NAMES.filter((n) => !taken.has(n));
    if (names.length === 0) return null;
    const { from, to } = CASINO.botChips;
    const bot: Bot = {
      id: `bot-${(this.count += 1)}`,
      name: names[randomInt(names.length)]!,
      character: CHARACTER_IDS[randomInt(CHARACTER_IDS.length)]!,
      nerve: between(2, 12) / 100,
      whim: between(0, 14) / 100,
      roundsLeft: between(8, 30),
      thinkAt: now + between(1_500, 5_000),
      lastTurn: 0,
      seen: -1,
    };
    this.o.bank.open(bot.id);
    this.o.bank.move(HOUSE, bot.id, between(Math.max(from, atLeast) / 10, (atLeast > to ? atLeast * 2 : to) / 10) * 10, 'botStake', bot.id);
    this.all.set(bot.id, bot);
    return bot;
  }

  private retire(id: string) {
    if (this.all.delete(id)) this.o.bank.close(id);
  }

  private playTable(table: Blackjack, min: number, max: number, now: number) {
    // They read the table the way the browser does: no face-down card in here.
    let view: ReturnType<Blackjack['view']> | null = null;
    for (const seat of table.seats) {
      const bot = seat && this.all.get(seat.id);
      if (!bot || now < bot.thinkAt) continue;
      view ??= table.view();
      if (view.phase === 'betting') {
        const chips = this.o.bank.balance(bot.id);
        const me = view.seats.find((s) => s?.id === bot.id);
        if (!me || me.bet > 0) continue;
        const people = view.seats.filter((s) => s && !s.bot).length;
        const crowded = view.seats.every((s) => s !== null) && people < view.seats.length;
        if (chips < min || bot.roundsLeft <= 0 || crowded) {
          table.leave(bot.id);
          return;
        }
        const wish = Math.round((chips * bot.nerve * between(60, 150)) / 100 / 10) * 10;
        table.bet(bot.id, Math.max(min, Math.min(max, wish, chips - (chips % 10))));
        bot.roundsLeft -= 1;
        bot.thinkAt = now + between(700, 2_200);
        view = null;
      } else if (view.phase === 'playing' && view.turn) {
        const { seat: at, hand, no, options } = view.turn;
        const me: PublicSeat | null = view.seats[at] ?? null;
        if (me?.id !== bot.id) continue;
        if (bot.lastTurn !== no) {
          // Seen it, now think about it.
          bot.lastTurn = no;
          bot.thinkAt = now + between(900, 2_400);
          continue;
        }
        const best = basicStrategy(me.hands[hand]!, view.dealer.cards[0]!, options);
        const action = chance(bot.whim) ? (options[randomInt(2)] ?? 'stand') : best;
        table.act(bot.id, no, action);
        bot.thinkAt = now + between(700, 1_500);
        view = null;
      } else if (view.phase === 'settled') bot.thinkAt = now + between(300, 900);
    }
  }

  private playPoker(table: Poker, info: PokerInfo, now: number) {
    if (table.phase === 'waiting') {
      const full = table.seats.every((s) => s !== null);
      for (const seat of [...table.seats]) {
        const bot = seat && this.all.get(seat.id);
        if (!bot) continue;
        if (bot.lastTurn !== table.hand) {
          bot.lastTurn = table.hand;
          bot.roundsLeft -= 1;
        }
        // Out of chips, ready to go home, or giving a person their chair.
        if (seat.stack < info.big || bot.roundsLeft <= 0 || full) {
          table.leave(bot.id);
          return;
        }
      }
      return;
    }
    if (table.phase !== 'playing') return;
    const view = table.view();
    const id = view.seats[view.turn!.seat]!.id;
    const bot = this.all.get(id);
    if (!bot || now < bot.thinkAt) return;
    const { no } = view.turn!;
    if (bot.seen !== no) {
      bot.seen = no;
      bot.thinkAt = now + between(900, 2_600);
      return;
    }
    const { move, to } = pokerSense(table.hole(id), view, info.big, bot);
    if (table.act(id, no, move, to) !== null) table.act(id, no, view.turn!.call > 0 ? 'fold' : 'check');
  }

  private playArcade(now: number) {
    const { arcade } = this.o;
    for (const c of arcade.cabinets) {
      const bot = this.all.get(c.player?.id ?? '');
      if (!bot) continue;
      if (c.run) {
        // Some are good at it and some are not.
        if (now >= bot.thinkAt) {
          bot.thinkAt = now + 250;
          arcade.drive(bot.id, 0.1 + bot.whim * 3, now);
          if (!c.run) bot.thinkAt = now + between(4_000, 9_000);
        }
        continue;
      }
      if (now < bot.thinkAt) continue;
      const crowded = arcade.cabinets.every((x) => x.game !== c.game || x.player);
      if (bot.roundsLeft-- <= 0 || crowded || arcade.start(bot.id, now) !== null) {
        arcade.leave(bot.id);
        this.retire(bot.id);
      }
    }
  }

  private playSlots(machine: SlotMachine, now: number) {
    const bot = this.all.get(this.o.playerAt(machine.id) ?? '');
    if (!bot || now < bot.thinkAt) return;
    bot.thinkAt = now + between(4_200, 9_000);
    const chips = this.o.bank.balance(bot.id);
    if (bot.roundsLeft-- <= -20 || chips < CASINO.slots.bets[0]) {
      this.o.sitAt(machine.id, null);
      this.retire(bot.id);
      return;
    }
    const bets = CASINO.slots.bets.filter((b) => b <= chips * 0.1);
    const spin = machine.spin(bot.id, bets.at(-1 - randomInt(Math.max(1, bets.length))) ?? CASINO.slots.bets[0]);
    if (typeof spin !== 'string') this.o.spun(machine.id, bot, spin);
  }
}
