import { CASINO, nameHand, rankHand, type Card, type Move, type PokerInfo, type PokerPhase, type PublicPoker, type Refusal } from '@commit-city/shared';
import { HOUSE, type Bank } from './bank';
import type { Sitter } from './blackjack';

const { poker: RULES } = CASINO;
const { time, chip: CHIP } = RULES;

type Seat = Sitter & {
  stack: number;
  /** Empty unless they were dealt into this hand. */
  cards: Card[];
  folded: boolean;
  /** Put in on this street, and in the whole hand. */
  bet: number;
  put: number;
  /** Has had a say since the last full raise. */
  acted: boolean;
  shown: boolean;
  said: string | null;
  won: number;
  /** Turns in a row the clock made for them. */
  idle: number;
  leaving: boolean;
  /** Missed the blinds, so the next hand starts with a big one. */
  owes: boolean;
  /** Since when they have been sitting without chips. */
  emptySince: number;
};

export type PokerOptions = Pick<PokerInfo, 'id' | 'small' | 'big' | 'buyIn'> & {
  bank: Bank;
  /** A freshly shuffled deck for every hand. The last card is dealt first. */
  deck(): Card[];
  /** False holds up the next hand, as when chips can't be written down. */
  mayDeal(): boolean;
  changed(): void;
  freed(id: string): void;
  /** Tells a player their own cards. */
  dealt(id: string, hand: number, cards: Card[]): void;
};

/**
 * One table of no-limit Texas Hold'em. Like the blackjack table it knows nothing about browsers, and
 * people and bots go through the same checks.
 *
 * Chips in front of a player are in the table's account. What a hand did to each player is written
 * down when it ends, all at once, so a server that stops halfway leaves everyone as they began it.
 */
export class Poker {
  readonly seats: (Seat | null)[] = Array.from({ length: RULES.seats }, () => null);
  phase: PokerPhase = 'waiting';
  hand = 0;
  readonly account: string;
  private button = -1;
  private deck: Card[] = [];
  private board: Card[] = [];
  /** The bet to match, and the size of the last full raise. */
  private price = 0;
  private step = 0;
  private turn = -1;
  private turnNo = 0;
  /** What people who left in the middle of the hand had already put in. */
  private abandoned: number[] = [];
  private endsAt: number;

  constructor(private readonly o: PokerOptions, private now: number) {
    this.endsAt = now;
    this.account = `table:${o.id}`;
    o.bank.open(this.account);
  }

  sit(who: Sitter, seat: number): Refusal | null {
    if (!(seat in this.seats)) return 'notAllowed';
    if (this.seats[seat]) return 'taken';
    if (this.seatOf(who.id) >= 0) return 'notAllowed';
    this.seats[seat] = {
      id: who.id, name: who.name, character: who.character, bot: who.bot, stack: 0, cards: [], folded: false, bet: 0, put: 0,
      acted: false, shown: false, said: null, won: 0, idle: 0, leaving: false, owes: true, emptySince: this.now,
    };
    this.o.changed();
    return null;
  }

  /** Puts chips in front of a player, between hands or after folding. */
  buyIn(id: string, amount: number): Refusal | null {
    const seat = this.seats[this.seatOf(id)];
    if (!seat || seat.leaving) return 'notSeated';
    if (this.inHand(seat) && this.phase !== 'showdown') return 'notNow';
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount % CHIP !== 0) return 'badBuyIn';
    if (seat.stack + amount < this.o.buyIn.min || seat.stack + amount > this.o.buyIn.max) return 'badBuyIn';
    if (!this.o.bank.move(id, this.account, amount, 'buyIn', this.ref())) return 'notEnoughChips';
    seat.stack += amount;
    this.o.changed();
    return null;
  }

  /** Leaving folds. Somebody who is all in keeps their seat until the hand is over. */
  leave(id: string) {
    const i = this.seatOf(id);
    const seat = this.seats[i];
    if (!seat) return;
    if (!this.inHand(seat) || this.phase === 'showdown') this.free(i);
    else if (seat.stack === 0) seat.leaving = true;
    else {
      seat.folded = true;
      const turn = this.turn === i;
      this.free(i);
      this.afterFold(turn, i);
    }
    this.o.changed();
  }

  seatOf(id: string): number {
    return this.seats.findIndex((s) => s?.id === id);
  }

  /** A player's own cards. Only ever for that player. */
  hole(id: string): Card[] {
    return [...(this.seats[this.seatOf(id)]?.cards ?? [])];
  }

  /** `no` is the turn the player was looking at, and `to` the whole bet they are raising to. */
  act(id: string, no: number, move: Move, to = 0): Refusal | null {
    const i = this.seatOf(id);
    const seat = this.seats[i];
    if (!seat) return 'notSeated';
    if (this.phase !== 'playing') return 'notNow';
    if (this.turn !== i || no !== this.turnNo) return 'notYourTurn';
    const { call, min, max } = this.choices(seat);
    if (move === 'check' && call > 0) return 'notAllowed';
    if (move === 'call' && call === 0) return 'notAllowed';
    if (move === 'raise') {
      if (max === 0) return 'notAllowed';
      if (!Number.isSafeInteger(to) || to > max) return 'notEnoughChips';
      if (to < min || to % CHIP !== 0) return 'badBet';
    }
    seat.idle = 0;
    this.play(i, move, to);
    this.o.changed();
    return null;
  }

  tick(now: number) {
    this.now = now;
    switch (this.phase) {
      case 'waiting': {
        this.seats.forEach((s, i) => {
          if (s && s.stack === 0 && now - s.emptySince > time.buyIn * 1000) {
            this.free(i);
            this.o.changed();
          }
        });
        if (now >= this.endsAt && this.seats.filter((s) => s && s.stack > 0).length > 1 && this.o.mayDeal()) this.start();
        return;
      }
      case 'dealing':
        if (now < this.endsAt) return;
        this.open(this.turn);
        break;
      case 'playing': {
        if (now < this.endsAt) return;
        const seat = this.seats[this.turn]!;
        seat.idle += 1;
        this.play(this.turn, this.choices(seat).call > 0 ? 'fold' : 'check');
        break;
      }
      case 'street':
        if (now < this.endsAt) return;
        if (this.able().length < 2) this.nextStreet();
        else this.open(this.after(this.button, (s) => this.inHand(s) && s.stack > 0));
        break;
      case 'showdown':
        if (now < this.endsAt) return;
        this.clear();
        break;
    }
    this.o.changed();
  }

  /** What anybody may see: no cards but the ones turned over. */
  view(): PublicPoker {
    const seat = this.phase === 'playing' ? this.seats[this.turn] : null;
    return {
      id: this.o.id, hand: this.hand, phase: this.phase, left: Math.max(0, Math.round(this.endsAt - this.now)), button: this.button,
      seats: this.seats.map((s) => s && {
        id: s.id, name: s.name, character: s.character, bot: s.bot, stack: s.stack, bet: s.bet,
        cards: s.folded ? [] : s.cards.map((c) => (s.shown ? c : null)), folded: s.folded, said: s.said, won: s.won,
        best: this.phase === 'showdown' && s.shown ? nameHand(rankHand([...s.cards, ...this.board])) : null,
      }),
      board: [...this.board],
      pot: this.pot(),
      turn: seat ? { seat: this.turn, no: this.turnNo, ...this.choices(seat) } : null,
    };
  }

  private inHand(s: Seat | null | undefined): s is Seat {
    return !!s && s.cards.length > 0 && !s.folded;
  }

  private live(): Seat[] {
    return this.seats.filter((s) => this.inHand(s));
  }

  /** Still in, with chips left to bet. */
  private able(): Seat[] {
    return this.live().filter((s) => s.stack > 0);
  }

  private pot(): number {
    return this.seats.reduce((sum, s) => sum + (s?.put ?? 0), 0) + this.abandoned.reduce((a, b) => a + b, 0);
  }

  private ref() {
    return `${this.o.id}#${this.hand}`;
  }

  /** The next seat clockwise that fits, coming round to the first one last. */
  private after(from: number, fits: (s: Seat) => boolean): number {
    for (let k = 1; k <= this.seats.length; k++) {
      const i = (from + k + this.seats.length) % this.seats.length;
      const s = this.seats[i];
      if (s && fits(s)) return i;
    }
    return -1;
  }

  /** What it costs to stay in, and the smallest and largest whole bet a raise may make. */
  private choices(seat: Seat): { call: number; min: number; max: number } {
    const rivals = this.able().filter((s) => s !== seat);
    // Against people who are all in, matching the biggest of them is enough.
    const biggest = Math.max(0, ...this.live().filter((s) => s !== seat).map((s) => s.bet));
    const price = rivals.length > 0 ? this.price : Math.min(this.price, biggest);
    const call = Math.max(0, Math.min(seat.stack, price - seat.bet));
    // Somebody who has already acted may only raise again after a full raise, not a short all-in.
    const open = !seat.acted || this.price - seat.bet >= this.step;
    const max = seat.bet + seat.stack;
    if (rivals.length === 0 || !open || max <= this.price) return { call, min: 0, max: 0 };
    return { call, min: Math.min(max, this.price + this.step), max };
  }

  private pay(seat: Seat, amount: number) {
    const chips = Math.min(seat.stack, amount);
    seat.stack -= chips;
    seat.bet += chips;
    seat.put += chips;
  }

  private start() {
    const playing = (s: Seat) => s.stack > 0 && !s.leaving;
    this.hand += 1;
    this.deck = this.o.deck();
    this.board = [];
    this.abandoned = [];
    const count = this.seats.filter((s) => s && playing(s)).length;
    this.button = this.after(this.button, playing);
    // With two players the button posts the small blind and acts first.
    const small = count === 2 ? this.button : this.after(this.button, playing);
    const big = this.after(small, playing);
    // At a table where everyone is new, nobody has missed anything.
    const fresh = this.seats.every((s) => !s || !playing(s) || s.owes);
    this.price = this.step = this.o.big;
    this.seats.forEach((s, i) => {
      if (!s) return;
      if (!playing(s)) {
        s.owes = true;
        return;
      }
      if (i === small) {
        this.pay(s, this.o.small);
        s.said = `Small blind ${s.bet}`;
      } else if (i === big || (s.owes && !fresh)) {
        this.pay(s, this.o.big);
        s.said = i === big ? `Big blind ${s.bet}` : `Joins with ${s.bet}`;
      }
      s.owes = false;
    });
    for (let round = 0; round < 2; round++) for (let k = 1; k <= this.seats.length; k++) {
      const s = this.seats[(this.button + k) % this.seats.length];
      if (s && !s.owes) s.cards.push(this.deck.pop()!);
    }
    for (const s of this.live()) this.o.dealt(s.id, this.hand, [...s.cards]);
    this.phase = 'dealing';
    this.turn = big;
    this.endsAt = this.now + (count * 2 * time.card + 0.6) * 1000;
    this.o.changed();
  }

  /** Starts the betting with the first player after `from` who has a decision to make. */
  private open(from: number) {
    this.phase = 'playing';
    // Between streets `from` is itself the first to act. Before the flop it is the big blind.
    this.next(this.board.length > 0 ? from - 1 : from);
  }

  private next(from: number) {
    const i = this.after(from, (s) => this.inHand(s) && s.stack > 0 && this.mustAct(s));
    if (i < 0) {
      this.closeStreet();
      return;
    }
    this.turn = i;
    this.turnNo += 1;
    this.endsAt = this.now + time.turn * 1000;
  }

  private mustAct(s: Seat): boolean {
    // With everyone else all in and paid for, there is nothing left to decide.
    if (this.able().length === 1) return this.choices(s).call > 0;
    return !s.acted || s.bet < this.price;
  }

  private play(i: number, move: Move, to = 0) {
    const seat = this.seats[i]!;
    const { call } = this.choices(seat);
    seat.acted = true;
    const allIn = () => (seat.stack === 0 ? 'All in' : null);
    switch (move) {
      case 'fold':
        seat.folded = true;
        seat.said = 'Fold';
        this.afterFold(true, i);
        return;
      case 'check':
        seat.said = 'Check';
        break;
      case 'call':
        this.pay(seat, call);
        seat.said = allIn() ?? `Call ${call}`;
        break;
      case 'raise': {
        const first = this.price === 0;
        this.pay(seat, to - seat.bet);
        const by = to - this.price;
        if (by >= this.step) {
          this.step = by;
          for (const s of this.live()) if (s !== seat) s.acted = false;
        }
        this.price = to;
        seat.said = allIn() ?? (first ? `Bet ${to}` : `Raise to ${to}`);
        break;
      }
    }
    this.next(i);
  }

  private afterFold(wasTurn: boolean, i: number) {
    if (this.live().length === 1) this.finish();
    else if (wasTurn && this.phase === 'playing') this.next(i);
  }

  private closeStreet() {
    if (this.able().length < 2) {
      this.returnExtra();
      // Nobody can bet any more, so everyone turns their cards over and the rest is dealt.
      for (const s of this.live()) s.shown = true;
    }
    for (const s of this.seats) {
      if (!s) continue;
      s.bet = 0;
      s.acted = false;
    }
    this.price = 0;
    this.step = this.o.big;
    this.nextStreet();
  }

  private nextStreet() {
    if (this.board.length === 5) {
      this.finish();
      return;
    }
    for (const s of this.live()) if (s.stack > 0) s.said = null;
    for (let n = this.board.length === 0 ? 3 : 1; n > 0; n--) this.board.push(this.deck.pop()!);
    this.phase = 'street';
    this.endsAt = this.now + (this.able().length < 2 ? time.runOut : time.street) * 1000;
  }

  /** The part of a bet that nobody could match goes back. */
  private returnExtra() {
    const top = this.seats.reduce<Seat | null>((best, s) => (s && s.put > (best?.put ?? 0) ? s : best), null);
    if (!top || top.folded) return;
    const extra = top.put - Math.max(0, ...this.abandoned, ...this.seats.map((s) => (s && s !== top ? s.put : 0)));
    if (extra <= 0) return;
    top.put -= extra;
    top.bet = Math.max(0, top.bet - extra);
    top.stack += extra;
  }

  /** The main pot and any side pots: who may win each, and how much is in it. */
  private pots(): { amount: number; seats: number[] }[] {
    const puts = [...this.abandoned, ...this.seats.map((s) => s?.put ?? 0)];
    const live = this.seats.flatMap((s, i) => (this.inHand(s) ? [i] : []));
    const levels = [...new Set(live.map((i) => this.seats[i]!.put))].sort((a, b) => a - b);
    let below = 0;
    return levels.map((level, k) => {
      // Whatever folded players put in above the last level is in the last pot.
      const top = k === levels.length - 1 ? Infinity : level;
      const amount = puts.reduce((sum, p) => sum + Math.max(0, Math.min(p, top) - below), 0);
      below = level;
      return { amount, seats: live.filter((i) => this.seats[i]!.put >= level) };
    });
  }

  private finish() {
    this.returnExtra();
    const live = this.live();
    const contested = live.length > 1;
    if (contested) for (const s of live) s.shown = true;
    const scores = this.seats.map((s) => (contested && this.inHand(s) ? rankHand([...s.cards, ...this.board]) : 0));
    for (const pot of this.pots()) {
      const best = Math.max(...pot.seats.map((i) => scores[i]!));
      const fromButton = (i: number) => (i - this.button - 1 + this.seats.length) % this.seats.length;
      const winners = pot.seats.filter((i) => scores[i] === best).sort((a, b) => fromButton(a) - fromButton(b));
      const units = pot.amount / CHIP;
      // A chip that can't be split goes to the first winner left of the button.
      winners.forEach((i, k) => (this.seats[i]!.won += (Math.floor(units / winners.length) + (k < units % winners.length ? 1 : 0)) * CHIP));
    }
    const { bank } = this.o;
    const results = this.seats.filter((s) => s !== null).map((s) => ({ s, net: s.won - s.put }));
    for (const { s, net } of results) if (net < 0) bank.move(this.account, HOUSE, -net, 'potLost', this.ref(), s.id);
    for (const { s, net } of results) if (net > 0) bank.move(HOUSE, this.account, net, 'potWon', this.ref(), s.id);
    for (const { s } of results) {
      s.stack += s.won;
      s.put = s.bet = 0;
    }
    this.abandoned = [];
    this.phase = 'showdown';
    this.turn = -1;
    this.endsAt = this.now + (contested ? time.showdown : time.quiet) * 1000;
  }

  /** Clears the table for the next hand, and lets go of whoever is leaving or not there. */
  private clear() {
    this.seats.forEach((s, i) => {
      if (!s) return;
      Object.assign(s, { cards: [], folded: false, shown: false, acted: false, said: null, won: 0 });
      if (s.stack === 0) s.emptySince = this.now;
      if (s.leaving || s.idle >= RULES.idleTurns) this.free(i);
    });
    this.board = [];
    this.phase = 'waiting';
    this.endsAt = this.now + time.between * 1000;
  }

  /** Takes somebody off the table, with the chips in front of them. What they put in the pot stays there. */
  private free(i: number) {
    const s = this.seats[i]!;
    if (s.put > 0) {
      this.o.bank.move(this.account, HOUSE, s.put, 'potLost', this.ref(), s.id);
      this.abandoned.push(s.put);
    }
    if (s.stack > 0) this.o.bank.move(this.account, s.id, s.stack, 'cashOut', this.ref());
    this.seats[i] = null;
    this.o.freed(s.id);
  }
}
