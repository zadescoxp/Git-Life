import {
  CASINO, cardValue, handValue, type Action, type Card, type CharacterId, type HandResult, type Phase, type PublicTable, type Refusal,
} from '@commit-city/shared';
import { HOUSE, type Bank } from './bank';
import type { CardSource } from './shoe';

const { blackjack: RULES, time } = CASINO;

export type Sitter = { id: string; name: string; character: CharacterId; bot: boolean };
type Hand = { cards: Card[]; bet: number; done: boolean; split: boolean; result: HandResult | null; paid: number };
type Seat = Sitter & { bet: number; hands: Hand[]; missed: number; leaving: boolean };

export type TableOptions = {
  id: string;
  min: number;
  max: number;
  bank: Bank;
  shoe: CardSource;
  /** The table has something new to show. */
  changed(): void;
  /** Somebody has been stood up, or their seat came free after they asked to leave. */
  freed(id: string): void;
};

/**
 * One blackjack table. It knows nothing about browsers: people and bots use the same few methods,
 * and each one checks the rules before anything happens. Time only moves when `tick` is called.
 */
export class Blackjack {
  readonly seats: (Seat | null)[] = Array.from({ length: RULES.seats }, () => null);
  phase: Phase = 'betting';
  round = 1;
  private dealer: Card[] = [];
  private hidden = true;
  private endsAt: number;
  private nextCardAt = 0;
  private turn: { seat: number; hand: number } | null = null;
  private turnNo = 0;
  private now: number;
  readonly account: string;

  constructor(private readonly o: TableOptions, now: number) {
    this.now = now;
    this.endsAt = now + time.bet * 1000;
    this.account = `table:${o.id}`;
    o.bank.open(this.account);
  }

  sit(who: Sitter, seat: number): Refusal | null {
    if (!(seat in this.seats)) return 'notAllowed';
    if (this.seats[seat]) return 'taken';
    if (this.seatOf(who.id) >= 0) return 'notAllowed';
    const empty = this.seats.every((s) => s === null);
    this.seats[seat] = { id: who.id, name: who.name, character: who.character, bot: who.bot, bet: 0, hands: [], missed: 0, leaving: false };
    if (empty && this.phase === 'betting') this.endsAt = this.now + time.bet * 1000;
    this.o.changed();
    return null;
  }

  /** Leaving in the middle of a hand stands on it. Bets already made stay on the table until it is over. */
  leave(id: string) {
    const i = this.seatOf(id);
    const seat = this.seats[i];
    if (!seat) return;
    if (this.phase === 'betting' || this.phase === 'settled' || seat.hands.length === 0) {
      if (this.phase === 'betting') this.returnBet(seat);
      this.free(i);
      this.o.changed();
      return;
    }
    seat.leaving = true;
    for (const h of seat.hands) h.done = true;
    if (this.phase === 'playing' && this.turn?.seat === i) this.nextTurn();
    this.o.changed();
  }

  seatOf(id: string): number {
    return this.seats.findIndex((s) => s?.id === id);
  }

  /** Puts a bet down, changes it, or takes it back with 0. */
  bet(id: string, amount: number): Refusal | null {
    const seat = this.seats[this.seatOf(id)];
    if (!seat) return 'notSeated';
    if (this.phase !== 'betting') return 'notNow';
    if (!Number.isSafeInteger(amount) || amount < 0) return 'badBet';
    if (amount !== 0 && (amount < this.o.min || amount > this.o.max || amount % RULES.betStep !== 0)) return 'badBet';
    if (amount > this.o.bank.balance(id) + seat.bet) return 'notEnoughChips';
    this.returnBet(seat);
    if (amount > 0) {
      this.o.bank.move(id, this.account, amount, 'bet', this.ref());
      seat.bet = amount;
    }
    this.o.changed();
    return null;
  }

  /** What the player whose turn it is may do. */
  options(): Action[] {
    const { seat, hand } = this.playing() ?? {};
    if (!seat || !hand) return [];
    const options: Action[] = ['hit', 'stand'];
    if (hand.cards.length === 2 && this.o.bank.balance(seat.id) >= hand.bet) {
      options.push('double');
      const [a, b] = hand.cards as [Card, Card];
      if (cardValue(a) === cardValue(b) && seat.hands.length < RULES.maxHands) options.push('split');
    }
    return options;
  }

  /** `no` is the turn the player was looking at. An old one means they were too late. */
  act(id: string, no: number, action: Action): Refusal | null {
    const at = this.playing();
    if (this.phase !== 'playing' || !at) return 'notNow';
    if (at.seat.id !== id || no !== this.turnNo) return 'notYourTurn';
    if (!this.options().includes(action)) return 'notAllowed';
    const { seat, hand } = at;
    switch (action) {
      case 'hit':
        hand.cards.push(this.o.shoe.draw());
        break;
      case 'stand':
        hand.done = true;
        break;
      case 'double':
        this.o.bank.move(id, this.account, hand.bet, 'bet', this.ref());
        hand.bet *= 2;
        hand.cards.push(this.o.shoe.draw());
        hand.done = true;
        break;
      case 'split': {
        this.o.bank.move(id, this.account, hand.bet, 'bet', this.ref());
        const moved = hand.cards.pop()!;
        const second: Hand = { cards: [moved], bet: hand.bet, done: false, split: true, result: null, paid: 0 };
        hand.split = true;
        hand.cards.push(this.o.shoe.draw());
        second.cards.push(this.o.shoe.draw());
        seat.hands.splice(seat.hands.indexOf(hand) + 1, 0, second);
        // Split aces get one card each, and that is that.
        if (moved[0] === 'A') hand.done = second.done = true;
        break;
      }
    }
    if (handValue(hand.cards).total >= 21) hand.done = true;
    if (hand.done) this.nextTurn();
    else this.startTurn();
    this.o.changed();
    return null;
  }

  tick(now: number) {
    this.now = now;
    switch (this.phase) {
      case 'betting': {
        const sitting = this.seats.filter((s) => s !== null);
        if (sitting.length === 0) {
          this.endsAt = now + time.bet * 1000;
          return;
        }
        // Everyone in? Leave a moment for second thoughts, then deal.
        if (sitting.every((s) => s.bet > 0)) this.endsAt = Math.min(this.endsAt, now + 1500);
        if (now >= this.endsAt) this.deal();
        return;
      }
      case 'dealing':
        if (now >= this.endsAt) this.afterDeal();
        return;
      case 'playing': {
        if (now < this.endsAt) return;
        const at = this.playing();
        if (at) at.hand.done = true;
        this.nextTurn();
        this.o.changed();
        return;
      }
      case 'dealer':
        if (now >= this.nextCardAt) this.dealerStep();
        return;
      case 'settled':
        if (now >= this.endsAt) this.newRound();
    }
  }

  /** Leaves out the face-down card and everything about the shoe. */
  view(): PublicTable {
    const dealer = this.dealer.map((c, i) => (i === 1 && this.hidden ? null : c));
    return {
      id: this.o.id,
      round: this.round,
      phase: this.phase,
      left: Math.max(0, Math.round(this.endsAt - this.now)),
      seats: this.seats.map((s) => s && {
        id: s.id, name: s.name, character: s.character, bot: s.bot, chips: this.o.bank.balance(s.id), bet: s.bet,
        hands: s.hands.map((h) => ({ cards: [...h.cards], bet: h.bet, ...handValue(h.cards), done: h.done, result: h.result, paid: h.paid })),
      }),
      dealer: { cards: dealer, total: handValue(dealer.filter((c) => c !== null)).total },
      turn: this.phase === 'playing' && this.turn ? { ...this.turn, no: this.turnNo, options: this.options() } : null,
    };
  }

  private playing(): { seat: Seat; hand: Hand } | null {
    const seat = this.turn && this.seats[this.turn.seat];
    const hand = seat?.hands[this.turn!.hand];
    return seat && hand ? { seat, hand } : null;
  }

  private ref() {
    return `${this.o.id}#${this.round}`;
  }

  private returnBet(seat: Seat) {
    if (seat.bet === 0) return;
    this.o.bank.move(this.account, seat.id, seat.bet, 'betBack', this.ref());
    seat.bet = 0;
  }

  private free(i: number) {
    const { id } = this.seats[i]!;
    this.seats[i] = null;
    this.o.freed(id);
  }

  private deal() {
    const players = this.seats.filter((s) => s !== null && s.bet > 0) as Seat[];
    this.seats.forEach((s, i) => {
      if (!s || s.bet > 0) return;
      s.missed += 1;
      if (s.missed >= RULES.idleRounds) this.free(i);
    });
    if (players.length === 0) {
      this.endsAt = this.now + time.bet * 1000;
      this.o.changed();
      return;
    }
    for (const s of players) {
      s.missed = 0;
      s.hands = [{ cards: [], bet: s.bet, done: false, split: false, result: null, paid: 0 }];
    }
    this.dealer = [];
    this.hidden = true;
    for (let i = 0; i < 2; i++) {
      for (const s of players) s.hands[0]!.cards.push(this.o.shoe.draw());
      this.dealer.push(this.o.shoe.draw());
    }
    for (const s of players) if (handValue(s.hands[0]!.cards).total === 21) s.hands[0]!.done = true;
    this.phase = 'dealing';
    this.endsAt = this.now + (players.length + 1) * 2 * time.dealCard * 1000 + 700;
    this.o.changed();
  }

  private afterDeal() {
    // The dealer looks under a ten or an ace, so nobody doubles into a blackjack.
    if (handValue(this.dealer).total === 21) this.startDealer();
    else {
      this.phase = 'playing';
      this.turn = null;
      this.nextTurn();
    }
    this.o.changed();
  }

  private startTurn() {
    this.turnNo += 1;
    this.endsAt = this.now + time.turn * 1000;
  }

  private nextTurn() {
    for (let seat = 0; seat < this.seats.length; seat++) {
      const hand = this.seats[seat]?.hands.findIndex((h) => !h.done) ?? -1;
      if (hand < 0) continue;
      this.turn = { seat, hand };
      this.startTurn();
      return;
    }
    this.startDealer();
  }

  private startDealer() {
    this.turn = null;
    this.phase = 'dealer';
    this.hidden = false;
    this.nextCardAt = this.now + time.dealerCard * 1000;
    this.endsAt = this.nextCardAt;
  }

  private dealerStep() {
    // Nobody left to beat means nothing to draw for.
    const alive = this.hands().some((h) => handValue(h.cards).total <= 21 && !isBlackjack(h));
    const { total } = handValue(this.dealer);
    if (alive && total < RULES.dealerStandsOn) {
      this.dealer.push(this.o.shoe.draw());
      this.nextCardAt = this.now + time.dealerCard * 1000;
      this.endsAt = this.nextCardAt;
    } else this.settle();
    this.o.changed();
  }

  private hands(): Hand[] {
    return this.seats.flatMap((s) => s?.hands ?? []);
  }

  private settle() {
    const dealer = handValue(this.dealer).total;
    const dealerBlackjack = dealer === 21 && this.dealer.length === 2;
    for (const seat of this.seats) {
      for (const h of seat?.hands ?? []) {
        const { total } = handValue(h.cards);
        if (total > 21) h.result = 'bust';
        else if (isBlackjack(h)) h.result = dealerBlackjack ? 'push' : 'blackjack';
        else if (dealerBlackjack) h.result = 'lose';
        else if (dealer > 21 || total > dealer) h.result = 'win';
        else h.result = total === dealer ? 'push' : 'lose';

        const [num, den] = RULES.blackjackPays;
        const winnings = h.result === 'blackjack' ? Math.floor((h.bet * num) / den) : h.result === 'win' ? h.bet : 0;
        const back = h.result === 'bust' || h.result === 'lose' ? 0 : h.bet;
        h.paid = back + winnings;
        if (back > 0) this.o.bank.move(this.account, seat!.id, back, 'betBack', this.ref());
        else this.o.bank.move(this.account, HOUSE, h.bet, 'bet', this.ref(), seat!.id);
        if (winnings > 0) this.o.bank.move(HOUSE, seat!.id, winnings, 'win', this.ref());
      }
      if (seat) seat.bet = 0;
    }
    this.phase = 'settled';
    this.endsAt = this.now + time.settle * 1000;
  }

  private newRound() {
    this.seats.forEach((s, i) => {
      if (!s) return;
      s.hands = [];
      if (s.leaving) this.free(i);
    });
    this.dealer = [];
    this.hidden = true;
    this.o.shoe.endRound();
    this.round += 1;
    this.phase = 'betting';
    this.endsAt = this.now + time.bet * 1000;
    this.o.changed();
  }
}

/** Two cards, straight from the deal. A 21 made after a split pays like any other. */
const isBlackjack = (h: Hand) => !h.split && h.cards.length === 2 && handValue(h.cards).total === 21;
