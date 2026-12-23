import { randomInt } from 'node:crypto';
import { CASINO, createRng, DECK, nameHand, POKER_TABLES, pokerSpot, rankHand, readClientMessage, type Card, type ClientMessage, type Move, type ServerMessage } from '@commit-city/shared';
import { describe, expect, it } from 'vitest';
import { Accounts } from '../accounts';
import { openLocal, type Db } from '../db';
import { Bank, HOUSE } from './bank';
import { Poker } from './poker';
import { chances } from './poker-sense';
import { Room } from './room';
import { shuffled } from './shoe';

const cards = (text: string) => text.split(' ') as Card[];

/** A second, slower referee, written another way: it sorts five cards by hand and tries every five of seven. */
function referee(seven: Card[]): number[] {
  const five = (c: Card[]) => {
    const v = c.map((x) => '..23456789TJQKA'.indexOf(x[0]!)).sort((a, b) => b - a);
    const groups = [...new Set(v)].map((r) => [v.filter((x) => x === r).length, r] as const).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const shape = groups.map((g) => g[0]).join('');
    const flush = c.every((x) => x[1] === c[0]![1]);
    const wheel = v.join() === '14,5,4,3,2';
    const straight = shape === '11111' && (v[0]! - v[4]! === 4 || wheel);
    const order = groups.map((g) => g[1]);
    if (straight) return [flush ? 8 : 4, wheel ? 5 : v[0]!];
    if (flush) return [5, ...order];
    return [{ '41': 7, '32': 6, '311': 3, '221': 2, '2111': 1, '11111': 0 }[shape]!, ...order];
  };
  let best: number[] = [-1];
  for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) {
    const hand = five(seven.filter((_, i) => i !== a && i !== b));
    if (compare(hand, best) > 0) best = hand;
  }
  return best;
}
const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  return 0;
};

describe('poker hands', () => {
  it.each([
    ['AS KS QS JS TS 2D 3C', 'Royal flush'], ['AS 2S 3S 4S 5S KD KC', 'Straight flush, Five high'], ['9S 9H 9D 9C KS KD 2C', 'Four Nines'],
    ['KS KH KD 4C 4S 4D 2H', 'Full house, Kings over Fours'], ['6S 6H 6D 3C 3S 2D 2H', 'Full house, Sixes over Threes'], ['AS 9S 7S 4S 2S AD AH', 'Flush, Ace high'],
    ['AS 2D 3H 4C 5S KD QC', 'Straight, Five high'], ['TS JD QH KC AS 2D 2C', 'Straight, Ace high'], ['7S 7D 7H KC 2S 3D 9C', 'Three Sevens'],
    ['KS KD 4H 4C 2S 2D 9C', 'Two pair, Kings and Fours'], ['6S 6D AH KC 2S 3D 9C', 'Pair of Sixes'], ['AS JD 9H 7C 5S 3D 2C', 'Ace high'], ['QS QD', 'Pair of Queens'],
  ])('%s is %s', (hand, name) => expect(nameHand(rankHand(cards(hand)))).toBe(name));

  it('agrees with a second referee on who wins, 6,000 times', () => {
    const { next: random } = createRng(7);
    const deal = () => {
      const deck = [...DECK];
      for (let i = 0; i < 9; i++) {
        const j = i + Math.floor(random() * (52 - i));
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
      }
      return deck;
    };
    const seen = new Set<number>();
    for (let n = 0; n < 6000; n++) {
      const d = deal();
      // Few suits or ranks now and then, so rare hands turn up too.
      const pool = n % 3 === 0 ? d : [...DECK].filter((c) => (n % 3 === 1 ? 'SH'.includes(c[1]!) : 'AKQJT9'.includes(c[0]!))).sort(() => random() - 0.5);
      const [a, b] = [pool.slice(0, 7), [...pool.slice(0, 5), ...pool.slice(7, 9)]];
      expect(Math.sign(rankHand(a) - rankHand(b)), `${a} | ${b}`).toBe(Math.sign(compare(referee(a), referee(b))));
      seen.add(rankHand(a) >> 20);
    }
    expect(seen.size).toBe(9);
  });
});

/**
 * A table with a stacked deck. Cards come out in the order given: one each from the button's left,
 * then a second each, then the board. The first hand has its button on seat 0.
 */
function game(deck: string, stacks: number[]) {
  const bank = new Bank(() => 0);
  const told: Record<string, Card[]> = {};
  const freed: string[] = [];
  let ready = true;
  const table = new Poker({
    id: 't', small: 5, big: 10, buyIn: { min: 5, max: 5000 }, bank, deck: () => [...cards(deck), ...DECK.filter((c) => !deck.includes(c))].reverse(),
    mayDeal: () => ready, changed() {}, freed: (id) => void freed.push(id), dealt: (id, _, c) => void (told[id] = c),
  }, 0);
  const names = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay'];
  stacks.forEach((chips, i) => {
    const id = names[i]!;
    bank.open(id);
    bank.move(HOUSE, id, chips, 'practice', '');
    expect(table.sit({ id, name: id, character: 'zuno', bot: false }, i)).toBeNull();
    expect(table.buyIn(id, chips)).toBeNull();
  });
  let now = 0;
  const sound = () => {
    expect(bank.total()).toBe(0);
    const v = table.view();
    expect(bank.balance('table:t') + 0).toBe(v.seats.reduce((n, s) => n + (s?.stack ?? 0), 0) + (v.phase === 'showdown' ? 0 : v.pot) + 0 - lostEarly());
  };
  // Somebody who leaves in the middle of a hand is settled at once, and the winner when it ends.
  const lostEarly = () => (table as unknown as { abandoned: number[] }).abandoned.reduce((a, b) => a + b, 0);
  const until = (done: () => boolean) => {
    for (let i = 0; i < 3000 && !done(); i++) table.tick((now += 100));
    expect(done()).toBe(true);
    sound();
  };
  const to = (phase: string) => until(() => table.phase === phase);
  const who = () => table.view().seats[table.view().turn?.seat ?? -1]?.id;
  /** Plays moves in turn: "ann raise 40, bob fold". */
  const play = (moves: string) => {
    for (const m of moves.split(', ')) {
      const [id, move, amount] = m.split(' ');
      if (table.phase === 'street' || table.phase === 'dealing' || table.phase === 'waiting') to('playing');
      expect(who(), m).toBe(id);
      expect(table.act(id!, table.view().turn!.no, move as Move, Number(amount ?? 0)), m).toBeNull();
      sound();
    }
  };
  const chips = () => table.seats.map((s) => s?.stack ?? 0);
  return { bank, table, told, freed, to, until, who, play, chips, hold: (v: boolean) => (ready = !v), skip: (ms: number) => table.tick((now += ms)) };
}

describe('a hand of poker', () => {
  it('takes the blinds from the right seats and goes round in the right order', () => {
    const g = game('', [500, 500, 500, 500]);
    g.to('playing');
    expect(g.table.view()).toMatchObject({ button: 0, pot: 15, board: [] });
    expect(g.table.view().seats.map((s) => s?.bet ?? 0)).toEqual([0, 5, 10, 0, 0, 0]);
    g.play('dan call, ann call, bob call, cat check');
    expect(g.table.view().board).toHaveLength(3);
    // After the flop the first seat left of the button starts.
    g.play('bob check, cat check, dan check, ann check, bob check, cat check, dan check, ann check');
    expect(g.table.view().board).toHaveLength(5);
    g.play('bob check, cat check, dan check, ann check');
    expect(g.table.phase).toBe('showdown');
    g.to('playing');
    expect(g.table.view().button).toBe(1);
  });

  it('with two players, puts the small blind on the button, who acts first and then last', () => {
    const g = game('', [500, 500]);
    g.to('playing');
    expect(g.table.view().seats.slice(0, 2).map((s) => s!.bet)).toEqual([5, 10]);
    g.play('ann call, bob check, bob check, ann check');
  });

  it('lets the big blind raise when everyone has only called', () => {
    const g = game('', [500, 500, 500]);
    g.play('ann call, bob call, cat raise 40, ann fold, bob call');
    expect(g.table.view().pot).toBe(90);
  });

  it('only allows raises that are big enough, affordable and in whole chips', () => {
    const g = game('', [500, 500, 500]);
    g.to('playing');
    const raise = (to: number) => g.table.act('ann', g.table.view().turn!.no, 'raise', to);
    expect(g.table.view().turn).toMatchObject({ call: 10, min: 20, max: 500 });
    expect(raise(15)).toBe('badBet');
    expect(raise(22)).toBe('badBet');
    expect(raise(505)).toBe('notEnoughChips');
    expect(raise(-20)).toBe('badBet');
    expect(raise(NaN)).toBe('notEnoughChips');
    expect(g.table.act('ann', g.table.view().turn!.no, 'check')).toBe('notAllowed');
    expect(g.table.act('bob', g.table.view().turn!.no, 'fold')).toBe('notYourTurn');
    const old = g.table.view().turn!.no;
    expect(raise(60)).toBeNull();
    // The next raise has to be by at least 50 more.
    expect(g.table.view().turn).toMatchObject({ call: 55, min: 110 });
    expect(g.table.act('bob', old, 'fold')).toBe('notYourTurn');
  });

  it('does not let a short all-in open the betting again', () => {
    const g = game('', [500, 500, 75]);
    // Ann raises to 50, Bob calls, Cat is all in for 75: 25 more, less than a full raise.
    g.play('ann raise 50, bob call, cat raise 75');
    expect(g.table.view().turn).toMatchObject({ seat: 0, call: 25, min: 0, max: 0 });
    expect(g.table.act('ann', g.table.view().turn!.no, 'raise', 500)).toBe('notAllowed');
    g.play('ann call, bob call');
    expect(g.table.view().pot).toBe(225);
  });

  it('shares main and side pots between the people who paid for them', () => {
    // Ann 50 with aces, Bob 200 with kings, Cat 500 with queens, Dan 500 with nothing.
    const g = game('KS QS 7S AS KD QD 2D AD 3C 4H 8C 9H JC', [50, 200, 500, 500]);
    g.play('dan raise 500, ann call, bob call, cat call');
    g.to('showdown');
    // Main pot 200 to Ann, 450 to Bob, and 600 to Cat.
    expect(g.table.view().seats.slice(0, 4).map((s) => s!.won)).toEqual([200, 450, 600, 0]);
    expect(g.chips().slice(0, 4)).toEqual([200, 450, 600, 0]);
    expect(g.table.view().seats[0]!.best).toBe('Pair of Aces');
  });

  it('gives back what nobody could call', () => {
    const g = game('2S AS 7D AD 3C 4H 8C 9H JC', [500, 80]);
    g.play('ann raise 500, bob call');
    g.to('showdown');
    expect(g.chips().slice(0, 2)).toEqual([580, 0]);
    const h = game('', [500, 500, 500]);
    h.play('ann raise 100, bob fold, cat fold');
    expect(h.table.phase).toBe('showdown');
    expect(h.table.view().seats[0]).toMatchObject({ won: 25, cards: [null, null], best: null });
    expect(h.chips().slice(0, 3)).toEqual([515, 495, 490]);
  });

  it('splits a tie, and gives the odd chip to the first winner left of the button', () => {
    // The board plays for Ann and Bob; Cat's five from the small... big blind makes the pot odd.
    const g = game('2S 3S 2H 2D 3D 3H AS KS QS JS TS', [500, 500, 500]);
    g.play('ann call, bob fold, cat check, cat check, ann check, cat check, ann check, cat check, ann check');
    expect(g.table.view().seats.slice(0, 3).map((s) => s!.won)).toEqual([10, 0, 15]);
  });

  it('deals the rest face up once nobody can bet any more', () => {
    const g = game('', [100, 100]);
    g.play('ann raise 100, bob call');
    expect(g.table.phase).toBe('street');
    expect(g.table.view().seats.slice(0, 2).every((s) => s!.cards.every((c) => c !== null))).toBe(true);
    g.to('showdown');
    expect(g.table.view().board).toHaveLength(5);
  });

  it('works when a blind takes the last chips', () => {
    const g = game('', [500, 500, 5]);
    // Cat's big blind is only 5, but the price is still a full one.
    g.to('playing');
    expect(g.table.view().turn).toMatchObject({ seat: 0, call: 10 });
    g.play('ann call, bob call, bob check, ann check, bob check, ann check, bob check, ann check');
    expect(g.chips().reduce((a, b) => a + b)).toBe(1005);
    // Two players, and the small blind already covers a short big one: nothing to decide.
    const h = game('', [500, 5]);
    h.to('showdown');
    expect(h.chips().reduce((a, b) => a + b)).toBe(505);
  });

  it('folds or checks for people who take too long, and gives their seat away after two', () => {
    const g = game('', [500, 500, 500]);
    g.to('playing');
    const t = CASINO.poker.time.turn * 1000 + 100;
    g.skip(t);
    expect(g.table.view().seats[0]).toMatchObject({ folded: true, said: 'Fold' });
    g.play('bob call');
    g.skip(t);
    expect(g.table.view().seats[2]!.said).not.toBe('Fold');
    g.until(() => g.freed.length > 0);
    expect(g.bank.balance(g.freed[0]!)).toBeGreaterThan(400);
  });

  it('folds for people who leave, and pays them what is left', () => {
    const g = game('', [500, 500, 500]);
    g.play('ann raise 50, bob call');
    g.table.leave('ann');
    expect(g.table.seatOf('ann')).toBe(-1);
    expect(g.bank.balance('ann')).toBe(450);
    expect(g.table.view().pot).toBe(110);
    // Even on their own turn.
    g.table.leave('cat');
    expect(g.table.phase).toBe('showdown');
    expect(g.chips()[1]).toBe(560);
    g.to('waiting');
    expect(g.bank.balance('cat')).toBe(490);
    expect(g.bank.balance('table:t')).toBe(560);
    expect(g.bank.total()).toBe(0);
  });

  it('keeps the seat of somebody who leaves all in until the hand is over', () => {
    const g = game('2S AS 7D AD 3C 4H 8C 9H JC', [500, 100]);
    g.play('ann raise 100, bob call');
    g.table.leave('ann');
    expect(g.table.seatOf('ann')).toBe(-1);
    const h = game('2S AS 7D AD 3C 4H 8C 9H JC', [100, 500]);
    h.play('ann raise 100, bob call');
    h.table.leave('ann');
    expect(h.table.seatOf('ann')).toBe(0);
    h.until(() => h.table.seatOf('ann') < 0);
    expect(h.bank.balance('ann')).toBe(200);
  });

  it('checks buy-ins, and asks newcomers for a big blind', () => {
    const g = game('', [500, 500, 500]);
    g.bank.open('dan');
    g.bank.move(HOUSE, 'dan', 600, 'practice', '');
    expect(g.table.buyIn('dan', 100)).toBe('notSeated');
    g.to('playing');
    g.table.sit({ id: 'dan', name: 'dan', character: 'zuno', bot: false }, 3);
    for (const bad of [0, -5, 3, 12, 6000, 1.5]) expect(g.table.buyIn('dan', bad)).toBe('badBuyIn');
    expect(g.table.buyIn('dan', 1000)).toBe('notEnoughChips');
    expect(g.table.buyIn('ann', 100)).toBe('notNow');
    expect(g.table.buyIn('dan', 200)).toBeNull();
    expect(g.table.view().seats[3]!.cards).toEqual([]);
    g.play('ann fold, bob fold');
    g.to('playing');
    // Button on Bob, blinds Cat and Dan. A newcomer who is the big blind pays it once.
    expect(g.table.view().seats[3]!.bet).toBe(10);
    // Somebody who never buys in doesn't keep the seat.
    const h = game('', [500]);
    h.table.sit({ id: 'eve', name: 'eve', character: 'zuno', bot: false }, 4);
    h.until(() => h.freed.includes('eve'));
  });

  it('waits when chips cannot be saved', () => {
    const g = game('', [500, 500]);
    g.hold(true);
    g.skip(60_000);
    expect(g.table.phase).toBe('waiting');
    g.hold(false);
    g.to('playing');
  });

  it('never makes or loses a chip in 1,500 wild hands', () => {
    const bank = new Bank(() => 0);
    const table = new Poker({ id: 'w', small: 5, big: 10, buyIn: { min: 5, max: 1000 }, bank, deck: () => shuffled(1), mayDeal: () => true, changed() {}, freed() {}, dealt() {} }, 0);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    for (const id of ids) {
      bank.open(id);
      bank.move(HOUSE, id, 100_000, 'practice', '');
    }
    const pick = <T>(list: readonly T[]) => list[randomInt(list.length)]!;
    const whole = () => ids.reduce((n, id) => n + bank.balance(id), 0);
    let now = 0;
    for (let step = 0; table.hand < 1500 && step < 400_000; step++) {
      const v = table.view();
      const dice = randomInt(100);
      if (dice < 3) table.sit({ id: pick(ids), name: 'x', character: 'zuno', bot: false }, randomInt(6));
      else if (dice < 8) table.buyIn(pick(ids), randomInt(1, 60) * 5);
      else if (dice < 9 && randomInt(4) === 0) table.leave(pick(ids));
      else if (v.turn && dice < 90) {
        const s = v.seats[v.turn.seat]!;
        expect(v.turn.max === 0 || v.turn.min <= v.turn.max).toBe(true);
        expect(v.turn.call).toBeLessThanOrEqual(s.stack);
        const move = pick(['fold', 'check', 'call', 'call', 'check', 'raise', 'raise'] as const);
        const to = pick([v.turn.min, v.turn.max, v.turn.min + randomInt(20) * 5, randomInt(1200)]);
        table.act(s.id, v.turn.no, move, to);
      } else table.tick((now += randomInt(30) === 0 ? 25_000 : 700));
      if (table.phase === 'waiting' || table.phase === 'showdown') {
        expect(bank.total()).toBe(0);
        const stacks = table.seats.reduce((n, s) => n + (s?.stack ?? 0), 0);
        expect(bank.balance('table:w')).toBe(stacks);
        expect(whole() + stacks).toBe(700_000);
        for (const s of table.seats) if (s) expect(s.stack % 5 === 0 && s.stack >= 0).toBe(true);
      }
    }
    expect(table.hand).toBe(1500);
  });
});

describe('computer players at poker', () => {
  it('judge their cards about right', () => {
    const { next } = createRng(3);
    expect(chances(cards('AS AD'), [], 1, 4000, next)).toBeCloseTo(0.85, 1);
    expect(chances(cards('7S 2D'), [], 1, 4000, next)).toBeCloseTo(0.35, 1);
    expect(chances(cards('AS KS'), cards('QS JS TS'), 5, 200, next)).toBe(1);
  });
});

const lasting = (db: Db): Db => ({ ...db, close: async () => {} });
/** A pretend browser that has already walked up to a poker table. */
function visit(room: Room, table: string, seat: number, account: string | null = null) {
  const got: ServerMessage[] = [];
  const line = room.connect({ send: (t) => void got.push(JSON.parse(t) as ServerMessage), close() {} }, account);
  const send = (m: ClientMessage) => line.receive(JSON.stringify(m));
  const last = <T extends ServerMessage['t']>(t: T) => got.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined;
  send({ t: 'hello', token: null, character: 'vexa' });
  const sit = () => {
    const spot = pokerSpot(POKER_TABLES.find((t) => t.id === table)!, seat);
    send({ t: 'move', at: { x: spot.x, y: 0, z: spot.z, yaw: 0, speed: 0, grounded: true } });
    send({ t: 'sit', table, seat });
  };
  const arrived = async () => {
    for (let i = 0; i < 400 && !last('welcome'); i++) await new Promise((r) => setTimeout(r, 5));
    return last('welcome')!;
  };
  return { got, send, last, sit, line, arrived };
}
const freeSeats = (room: Room, table: string) => room.poker.get(table)!.seats.flatMap((s, i) => (s ? [] : [i]));

describe('poker in the live room', () => {
  it('never sends anybody a card they may not see', () => {
    let now = 1_000_000;
    const room = new Room(() => now);
    const [a, b] = freeSeats(room, 'orion');
    const [ann, bob] = [visit(room, 'orion', a!), visit(room, 'orion', b!)];
    for (const p of [ann, bob]) {
      p.sit();
      p.send({ t: 'buyIn', amount: 300 });
    }
    const table = room.poker.get('orion')!;
    const secrets = new Map<string, Card[]>();
    for (let i = 0; i < 9000 && table.hand < 25; i++) {
      room.tick();
      now += 100;
      for (const s of table.seats) if (s && s.cards.length > 0) secrets.set(`${table.hand}/${s.id}`, [...s.cards]);
      for (const p of [ann, bob]) {
        const me = p.last('welcome')!.id;
        const v = table.view();
        if (v.turn && v.seats[v.turn.seat]!.id === me) p.send({ t: 'play', no: v.turn.no, move: v.turn.call > 0 ? 'call' : 'check', to: 0 });
        if (v.phase === 'waiting' && table.seatOf(me) >= 0 && table.seats[table.seatOf(me)]!.stack === 0) {
          p.send({ t: 'refill' });
          p.send({ t: 'buyIn', amount: 200 });
        }
      }
    }
    expect(table.hand).toBeGreaterThanOrEqual(20);
    let holes = 0;
    for (const p of [ann, bob]) {
      const me = p.last('welcome')!.id;
      for (const m of p.got) {
        if (m.t === 'hole') {
          holes += 1;
          expect(m.cards).toEqual(secrets.get(`${m.hand}/${me}`));
        }
        if (m.t !== 'poker' || m.table.id !== 'orion') continue;
        const { seats, phase, board } = m.table;
        const live = seats.filter((s) => s && s.cards.length > 0);
        const able = live.filter((s) => s!.stack > 0);
        for (const s of seats) {
          // Cards are only turned over at the end, or when all the betting is over.
          if (s?.cards.some((c) => c !== null)) expect(phase === 'showdown' || (phase === 'street' && able.length < 2)).toBe(true);
        }
        if (phase === 'dealing') expect(board).toEqual([]);
      }
    }
    expect(holes).toBeGreaterThan(20);
    expect(room.bank.total()).toBe(0);
  });

  it('keeps practice chips and saved chips at different tables', async () => {
    const db = await openLocal();
    const now = Date.parse('2026-12-22T12:00:00Z');
    const accounts = await Accounts.open(lasting(db), { now: () => now });
    const id = await accounts.signIn(1, { login: 'ann', createdAt: '2020-01-01T00:00:00Z', days: new Map() });
    const room = new Room(() => now, accounts);
    const seat = (t: string) => freeSeats(room, t)[0]!;
    const guest = visit(room, 'vega', seat('vega'));
    guest.sit();
    expect(guest.last('no')?.reason).toBe('signInFirst');
    const ann = visit(room, 'orion', seat('orion'), id);
    await ann.arrived();
    ann.sit();
    expect(ann.last('no')?.reason).toBe('practiceOnly');
    await accounts.close();
    await db.close();
  });

  it('writes every hand down, and voids one the server did not finish', async () => {
    const db = await openLocal();
    let now = Date.parse('2026-12-22T12:00:00Z');
    const day = { createdAt: '2020-01-01T00:00:00Z', days: new Map<string, number>() };
    let accounts = await Accounts.open(lasting(db), { now: () => now });
    const ids = [await accounts.signIn(1, { login: 'ann', ...day }), await accounts.signIn(2, { login: 'bob', ...day })];
    const room = new Room(() => now, accounts);
    const free = freeSeats(room, 'vega');
    const people = ids.map((id, i) => visit(room, 'vega', free[i]!, id));
    for (const p of people) {
      await p.arrived();
      p.sit();
      p.send({ t: 'buyIn', amount: 400 });
      expect(p.last('chips')!.chips).toBe(600);
    }
    // Whatever is in front of you still counts as yours.
    await accounts.flush();
    expect((await accounts.account(ids[0]!))!.chips).toBe(1000);
    const table = room.poker.get('vega')!;
    const inFront = (id: string) => table.seats[table.seatOf(id)]?.stack ?? 0;
    const start = new Map<string, number>();
    let hand = 0;
    for (let i = 0; i < 60_000 && !(table.hand >= 40 && table.phase === 'playing' && table.view().pot > 60); i++) {
      room.tick();
      now += 100;
      if (table.hand !== hand) {
        hand = table.hand;
        for (const id of ids) start.set(id, inFront(id) + (table.seats[table.seatOf(id)]?.put ?? 0) + room.bank.balance(id));
      }
      const v = table.view();
      ids.forEach((id, k) => {
        if (v.turn && v.seats[v.turn.seat]!.id === id) people[k]!.send({ t: 'play', no: v.turn.no, move: v.turn.call > 0 ? 'call' : 'check', to: 0 });
        if (v.phase === 'waiting' && table.seatOf(id) >= 0 && inFront(id) === 0 && room.bank.balance(id) >= 200) people[k]!.send({ t: 'buyIn', amount: 200 });
      });
      if (i % 500 === 0) await accounts.flush();
    }
    expect(room.bank.total()).toBe(0);
    await accounts.flush();
    // The plug is pulled in the middle of a hand, and a new server starts.
    accounts = await Accounts.open(lasting(db), { now: () => now });
    for (const id of ids) {
      const [row] = await db.query<{ chips: number; in_play: number }>('select chips::float8 as chips, in_play::float8 as in_play from players where id = $1', [id]);
      expect(row).toEqual({ chips: start.get(id), in_play: 0 });
    }
    await accounts.close();
    await db.close();
  }, 30_000);

  it('reads poker messages strictly', () => {
    const read = (m: unknown) => readClientMessage(JSON.stringify(m));
    expect(read({ t: 'play', no: 4, move: 'raise', to: 40, extra: 1 })).toEqual({ t: 'play', no: 4, move: 'raise', to: 40 });
    for (const bad of [{ t: 'play', no: 4, move: 'steal', to: 0 }, { t: 'play', no: 4, move: 'raise', to: -5 }, { t: 'play', no: 4, move: 'raise' }, { t: 'buyIn', amount: 0 }, { t: 'buyIn', amount: '200' }, { t: 'buyIn', amount: 2.5 }]) expect(read(bad)).toBeNull();
  });
});
