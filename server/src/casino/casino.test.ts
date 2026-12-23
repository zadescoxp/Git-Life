import { CASINO, handValue, readClientMessage, slotLine, slotPays, TABLES, type Action, type Card, type ClientMessage, type PublicTable, type ServerMessage } from '@commit-city/shared';
import { describe, expect, it } from 'vitest';
import { Bank, HOUSE } from './bank';
import { Blackjack } from './blackjack';
import { Room } from './room';
import { Shoe } from './shoe';
import { SlotMachine } from './slots';
import { basicStrategy } from './strategy';

const who = (id: string) => ({ id, name: id, character: 'zuno' as const, bot: false });

/** A table with a stacked shoe. Cards come out in the order given: players, dealer, players, dealer, then hits. */
function game(cards: string, players: Record<string, number> = { ann: 500 }) {
  const list = cards.split(' ') as Card[];
  const bank = new Bank(() => 0);
  const table = new Blackjack({ id: 't', min: 10, max: 100, bank, shoe: { draw: () => list.shift() ?? '2S', endRound() {} }, changed() {}, freed() {} }, 0);
  Object.entries(players).forEach(([id, chips], seat) => {
    bank.open(id);
    bank.move(HOUSE, id, chips, 'practice', '');
    expect(table.sit(who(id), seat)).toBeNull();
  });
  let now = 0;
  const run = (until: PublicTable['phase']) => {
    for (let i = 0; i < 2000 && table.phase !== until; i++) table.tick((now += 100));
    expect(table.phase).toBe(until);
  };
  const act = (id: string, action: Action) => table.act(id, table.view().turn?.no ?? -1, action);
  return { bank, table, run, act, left: list };
}

describe('hand values', () => {
  it.each([['AS KD', 21, true], ['AS AD', 12, true], ['AS AD 9C', 21, true], ['AS 6D TC', 17, false], ['TS 6D 6C', 22, false], ['AS AD AC AH 7S', 21, true]])('%s is %i', (cards, total, soft) => {
    expect(handValue(cards.split(' ') as Card[])).toEqual({ total, soft });
  });
});

describe('blackjack', () => {
  it('pays 3 to 2 on a blackjack', () => {
    const { bank, table, run } = game('AS 9D KS 8D');
    expect(table.bet('ann', 50)).toBeNull();
    run('settled');
    expect(table.view().seats[0]!.hands[0]).toMatchObject({ result: 'blackjack', paid: 125 });
    expect(bank.balance('ann')).toBe(575);
    expect(bank.total()).toBe(0);
  });

  it('pays even money on a win, returns a push and keeps a loss', () => {
    for (const [cards, result, chips] of [['TS 9D 8S 9H', 'push', 500], ['TS 9D TD 9H', 'win', 550], ['TS TD 8S 9H', 'lose', 450]] as const) {
      const { bank, table, run, act } = game(cards);
      table.bet('ann', 50);
      run('playing');
      expect(act('ann', 'stand')).toBeNull();
      run('settled');
      expect(table.view().seats[0]!.hands[0]!.result).toBe(result);
      expect(bank.balance('ann')).toBe(chips);
      expect(bank.total()).toBe(0);
    }
  });

  it('makes the dealer hit 16 and stand on every 17, soft ones too', () => {
    const hits = game('TS TD 8S 6D 5C');
    hits.table.bet('ann', 10);
    hits.run('playing');
    hits.act('ann', 'stand');
    hits.run('settled');
    expect(hits.table.view().dealer).toMatchObject({ cards: ['TD', '6D', '5C'], total: 21 });
    const stands = game('TS AD 8S 6D 5C');
    stands.table.bet('ann', 10);
    stands.run('playing');
    stands.act('ann', 'stand');
    stands.run('settled');
    expect(stands.table.view().dealer).toMatchObject({ cards: ['AD', '6D'], total: 17 });
    expect(stands.table.view().seats[0]!.hands[0]!.result).toBe('win');
  });

  it('ends the round at once when the dealer has blackjack', () => {
    const { bank, table, run } = game('TS AD 9S KD');
    table.bet('ann', 100);
    run('dealer');
    expect(table.act('ann', table.view().turn?.no ?? 0, 'double')).toBe('notNow');
    run('settled');
    expect(bank.balance('ann')).toBe(400);
  });

  it('doubles for one card only, and only with the chips to cover it', () => {
    const { bank, table, run, act } = game('6S 6D 5S TD TC 9C');
    table.bet('ann', 100);
    run('playing');
    expect(act('ann', 'double')).toBeNull();
    expect(table.phase).toBe('dealer');
    run('settled');
    expect(bank.balance('ann')).toBe(700);

    const poor = game('6S 6D 5S TD TC 9C', { ann: 100 });
    poor.table.bet('ann', 100);
    poor.run('playing');
    expect(poor.table.view().turn!.options).toEqual(['hit', 'stand']);
    expect(poor.act('ann', 'double')).toBe('notAllowed');
    expect(poor.bank.balance('ann')).toBe(0);
  });

  it('splits pairs, plays each hand, and gives split aces one card each', () => {
    const eights = game('8S 6D 8D TD 3C TC TS 9H');
    eights.table.bet('ann', 50);
    eights.run('playing');
    expect(eights.act('ann', 'split')).toBeNull();
    expect(eights.table.view().seats[0]!.hands.map((h) => h.cards)).toEqual([['8S', '3C'], ['8D', 'TC']]);
    expect(eights.act('ann', 'double')).toBeNull();
    expect(eights.act('ann', 'stand')).toBeNull();
    eights.run('settled');
    // Dealer 6, 10, 9 busts: 100 on the doubled hand and 50 on the other both win.
    expect(eights.bank.balance('ann')).toBe(650);

    const aces = game('AS 6D AD TD KC 5C 9H');
    aces.table.bet('ann', 50);
    aces.run('playing');
    aces.act('ann', 'split');
    expect(aces.table.phase).toBe('dealer');
    aces.run('settled');
    // 21 after a split is an ordinary win, not a blackjack.
    expect(aces.table.view().seats[0]!.hands[0]).toMatchObject({ total: 21, result: 'win', paid: 100 });
  });

  it('refuses every bet the table does not allow', () => {
    const { bank, table } = game('', { ann: 60 });
    for (const [amount, reason] of [[5, 'badBet'], [15, 'badBet'], [110, 'badBet'], [-10, 'badBet'], [10.5, 'badBet'], [NaN, 'badBet'], [Infinity, 'badBet'], [70, 'notEnoughChips']] as const) {
      expect(table.bet('ann', amount), String(amount)).toBe(reason);
    }
    expect(table.bet('bob', 10)).toBe('notSeated');
    expect(table.bet('ann', 40)).toBeNull();
    expect(table.bet('ann', 60)).toBeNull();
    expect(bank.balance('ann')).toBe(0);
    expect(table.bet('ann', 0)).toBeNull();
    expect(bank.balance('ann')).toBe(60);
  });

  it('refuses acting out of turn, twice, or after the cards are out', () => {
    const { table, run, act, bank } = game('5S 5H TD 5C 5D 7D 2S 2H', { ann: 500, bob: 500 });
    table.bet('ann', 10);
    table.bet('bob', 10);
    run('playing');
    const { no } = table.view().turn!;
    expect(table.act('bob', no, 'hit')).toBe('notYourTurn');
    expect(table.act('eve', no, 'hit')).toBe('notYourTurn');
    expect(table.act('ann', no, 'hit')).toBeNull();
    expect(table.act('ann', no, 'hit')).toBe('notYourTurn');
    expect(table.bet('ann', 100)).toBe('notNow');
    expect(bank.balance('ann')).toBe(490);
    act('ann', 'stand');
    expect(table.act('ann', table.view().turn!.no, 'stand')).toBe('notYourTurn');
  });

  it('stands for someone who takes too long, or walks away', () => {
    const slow = game('5S TD 5C 7D');
    slow.table.bet('ann', 10);
    slow.run('playing');
    slow.run('settled');
    expect(slow.bank.balance('ann')).toBe(490);

    const gone = game('TS 5H 9D 9S 5C 9H', { ann: 500, bob: 500 });
    gone.table.bet('ann', 10);
    gone.table.bet('bob', 10);
    gone.run('playing');
    gone.table.leave('ann');
    expect(gone.table.view().turn!.seat).toBe(1);
    expect(gone.table.seatOf('ann')).toBe(0);
    gone.act('bob', 'stand');
    gone.run('betting');
    expect(gone.table.seatOf('ann')).toBe(-1);
    // Their 19 beat the dealer's 18, so they were still paid.
    expect(gone.bank.balance('ann')).toBe(510);
  });

  it('gives a bet back to someone who leaves before the deal, and frees the seat of someone who never bets', () => {
    const { table, bank, run } = game('TS 9D TD 9H TS 9D TD 9H TS 9D TD 9H', { ann: 500, bob: 500 });
    table.bet('ann', 50);
    table.leave('ann');
    expect(bank.balance('ann')).toBe(500);
    expect(table.sit(who('ann'), 1)).toBe('taken');
    table.sit(who('ann'), 0);
    for (let i = 0; i < 3; i++) {
      table.bet('ann', 10);
      run('playing');
      table.act('ann', table.view().turn!.no, 'stand');
      run('betting');
    }
    expect(table.seatOf('bob')).toBe(-1);
  });

  it('never shows the face-down card, not even in the total', () => {
    const { table, run, act } = game('5S TD 6C 7D');
    table.bet('ann', 10);
    run('playing');
    expect(table.view().dealer).toEqual({ cards: ['TD', null], total: 10 });
    expect(JSON.stringify(table.view())).not.toContain('7D');
    act('ann', 'stand');
    expect(table.view().dealer.cards).toEqual(['TD', '7D']);
  });
});

describe('the shoe', () => {
  it('holds six full decks and shuffles them evenly', () => {
    const shoe = new Shoe(6, 0.75);
    const seen = new Map<string, number>();
    for (let i = 0; i < 312; i++) {
      const c = shoe.draw();
      seen.set(c, (seen.get(c) ?? 0) + 1);
    }
    expect(seen.size).toBe(52);
    expect([...seen.values()].every((n) => n === 6)).toBe(true);
    let tens = 0;
    for (let i = 0; i < 4000; i++) if ('TJQK'.includes(new Shoe(1, 0.75).draw()[0]!)) tens += 1;
    expect(tens / 4000).toBeGreaterThan(0.27);
    expect(tens / 4000).toBeLessThan(0.345);
  });
});

describe('slot machines', () => {
  it('return about 96 chips in every 100, worked out over every possible stop', () => {
    const [a, b, c] = CASINO.slots.reels;
    let paid = 0;
    let wins = 0;
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) for (let k = 0; k < c.length; k++) {
      const pays = slotPays(slotLine([i, j, k]));
      paid += pays;
      if (pays > 0) wins += 1;
    }
    const n = a.length * b.length * c.length;
    expect(paid / n).toBeCloseTo(0.9565, 4);
    expect(wins / n).toBeGreaterThan(0.25);
  });

  it('take the bet, pay what the line says, and refuse anything else', () => {
    const bank = new Bank(() => 0);
    bank.open('ann');
    bank.move(HOUSE, 'ann', 60, 'practice', '');
    const seven = CASINO.slots.reels.map((r) => (r as readonly string[]).indexOf('seven'));
    let i = 0;
    const machine = new SlotMachine(0, bank, () => seven[i++ % 3]!);
    expect(machine.spin('ann', 7)).toBe('badBet');
    expect(machine.spin('ann', 1000)).toBe('badBet');
    expect(machine.spin('ann', 50)).toMatchObject({ paid: 15_000 });
    expect(bank.balance('ann')).toBe(15_010);
    bank.move('ann', HOUSE, 15_006, 'left', '');
    expect(machine.spin('ann', 5)).toBe('notEnoughChips');
    expect(bank.total()).toBe(0);
  });
});

describe('the bank', () => {
  it('never makes, loses or splits a chip', () => {
    const bank = new Bank(() => 0);
    bank.open('a');
    expect(bank.move('a', HOUSE, 1, 'bet', '')).toBe(false);
    for (const n of [0, -5, 1.5, NaN, Infinity]) expect(() => bank.move(HOUSE, 'a', n, 'win', '')).toThrow();
    expect(() => bank.move(HOUSE, 'nobody', 5, 'win', '')).toThrow();
    bank.move(HOUSE, 'a', 40, 'practice', '');
    bank.close('a');
    expect(bank.balance(HOUSE)).toBe(0);
    expect(bank.ledger.map((e) => e.reason)).toEqual(['practice', 'left']);
  });
});

describe('messages from browsers', () => {
  it('are thrown away unless every part makes sense', () => {
    for (const bad of [
      '', 'null', '[]', '{}', '{"t":"win","amount":5}', '{"t":"bet"}', '{"t":"bet","amount":"50"}', '{"t":"bet","amount":1.5}', '{"t":"bet","amount":-10}', '{"t":"bet","amount":1e99}',
      '{"t":"act","no":1,"action":"peek"}', '{"t":"act","action":"hit"}', '{"t":"sit","table":"comet","seat":-1}', '{"t":"hello","token":"x","character":"zuno"}', '{"t":"hello","token":null,"character":"octocat"}',
      '{"t":"move","at":{"x":null,"y":0,"z":0,"yaw":0,"speed":0,"grounded":true}}', `{"t":"leave","pad":"${'x'.repeat(600)}"}`,
    ]) expect(readClientMessage(bad), bad.slice(0, 60)).toBeNull();
    expect(readClientMessage('{"t":"bet","amount":50,"chips":9999}')).toEqual({ t: 'bet', amount: 50 });
  });
});

/** Pretend browsers in a room whose clock only moves when told to. */
function casino() {
  let now = 1_000_000;
  const room = new Room(() => now);
  const visit = (token: string | null = null) => {
    const got: ServerMessage[] = [];
    let open = true;
    const line = room.connect({ send: (t) => void got.push(JSON.parse(t) as ServerMessage), close: () => (open = false) });
    const send = (m: ClientMessage) => line.receive(JSON.stringify(m));
    send({ t: 'hello', token, character: 'vexa' });
    const last = <T extends ServerMessage['t']>(t: T) => got.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined;
    const walk = (x: number, z: number) => send({ t: 'move', at: { x, y: 0, z, yaw: 0, speed: 0, grounded: true } });
    return { got, send, last, walk, line, get open() { return open; }, chips: () => (last('chips') ?? last('welcome')!).chips, hello: last('welcome')! };
  };
  const pass = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      now += 100;
      room.tick();
      each?.();
    }
  };
  return { room, visit, pass };
}

describe('the live room', () => {
  it('starts with bots at the tables, each with 500 to 1,000 chips, and room for people', () => {
    const { room, visit } = casino();
    const { hello } = visit();
    expect(hello.chips).toBe(CASINO.practiceChips);
    // The dearest table on the ship takes more than that to sit down at.
    const bots = hello.tables.filter((t) => TABLES.find((x) => x.id === t.id)!.min <= 200).flatMap((t) => t.seats.filter((s) => s !== null));
    expect(bots.length).toBeGreaterThanOrEqual(6);
    for (const b of bots) {
      expect(b.bot).toBe(true);
      expect(b.chips).toBeGreaterThanOrEqual(500);
      expect(b.chips).toBeLessThanOrEqual(1000);
    }
    for (const t of hello.tables) expect(t.seats.filter((s) => s === null).length).toBeGreaterThanOrEqual(2);
    expect(room.bank.total()).toBe(0);
  });

  it('lets two people play the same table and see the same cards', () => {
    const { room, visit, pass } = casino();
    const [a, b] = [visit(), visit()];
    const table = room.tables.get('comet')!;
    for (const p of [a, b]) {
      p.walk(-8, -21);
      p.send({ t: 'sit', table: 'comet', seat: table.seats.findIndex((s) => s === null) });
      expect(p.last('no')).toBeUndefined();
    }
    expect(table.seats.filter((s) => s && !s.bot)).toHaveLength(2);
    let rounds = 0;
    pass(240, () => {
      for (const p of [a, b]) {
        const view = p.last('table')!.table;
        if (view.id !== 'comet') continue;
        const me = view.seats.findIndex((s) => s?.id === p.hello.id);
        if (view.phase === 'betting' && me >= 0 && view.seats[me]!.bet === 0 && view.seats[me]!.chips >= 10) p.send({ t: 'bet', amount: 10 });
        if (view.turn?.seat === me) p.send({ t: 'act', no: view.turn.no, action: basicStrategy(view.seats[me]!.hands[view.turn.hand]!, view.dealer.cards[0]!, view.turn.options) });
        if (view.phase === 'settled' && view.round > rounds) rounds = view.round;
      }
    });
    expect(rounds).toBeGreaterThan(4);
    const seen = (p: typeof a) => p.got.filter((m) => m.t === 'table').map((m) => JSON.stringify(m));
    expect(seen(a).slice(-50)).toEqual(seen(b).slice(-50));
    // No face-down card ever left the server, in any message to anyone.
    for (const m of a.got) if (m.t === 'table' && ['dealing', 'playing'].includes(m.table.phase)) expect(m.table.dealer.cards[1]).toBeNull();
    expect(room.bank.total()).toBe(0);
  });

  it('only seats people who have walked there, once each', () => {
    const { visit, room } = casino();
    const p = visit();
    const seat = room.tables.get('comet')!.seats.findIndex((s) => s === null);
    p.send({ t: 'sit', table: 'comet', seat });
    expect(p.last('no')?.reason).toBe('tooFar');
    p.walk(-8, -21);
    p.send({ t: 'sit', table: 'comet', seat: room.tables.get('comet')!.seats.findIndex((s) => s !== null) });
    expect(p.last('no')?.reason).toBe('taken');
    p.send({ t: 'sit', table: 'comet', seat });
    p.send({ t: 'machine', machine: 0 });
    expect(p.last('no')?.reason).toBe('notNow');
  });

  it('ignores jumping across the room', () => {
    const { visit, pass, room } = casino();
    const p = visit();
    p.walk(0, 10);
    pass(0.2);
    p.walk(-8, -21);
    p.send({ t: 'sit', table: 'comet', seat: room.tables.get('comet')!.seats.findIndex((s) => s === null) });
    expect(p.last('no')?.reason).toBe('tooFar');
  });

  it('takes a position it turned down once enough time has passed, and does not repeat one that is the same', () => {
    const { visit, pass, room } = casino();
    const [p, other] = [visit(), visit()];
    p.walk(0, 0);
    pass(0.2);
    p.walk(-8, -21);
    const seat = room.tables.get('comet')!.seats.findIndex((s) => s === null);
    p.send({ t: 'sit', table: 'comet', seat });
    expect(p.last('no')?.reason).toBe('tooFar');
    pass(3);
    p.walk(-8, -21);
    pass(0.5);
    const told = () => other.got.filter((m) => m.t === 'moves' && JSON.stringify(m).includes(p.hello.id)).length;
    const before = told();
    p.walk(-8, -21);
    pass(0.5);
    expect(told()).toBe(before);
    p.send({ t: 'sit', table: 'comet', seat });
    expect(room.tables.get('comet')!.seatOf(p.hello.id)).toBe(seat);
  });

  it('keeps chips and winnings for someone who drops out and comes back', () => {
    const { visit, pass, room } = casino();
    const p = visit();
    p.walk(-18, -13.2);
    const free = p.hello.machines.find((m) => !m.player && m.id < 3)?.id ?? 0;
    p.send({ t: 'machine', machine: free });
    p.send({ t: 'spin', bet: 50 });
    p.send({ t: 'spin', bet: 50 });
    expect(p.last('no')?.reason).toBe('tooFast');
    const after = p.chips();
    p.line.closed();
    pass(1);
    const back = visit(p.hello.token);
    expect(back.hello.id).toBe(p.hello.id);
    expect(back.hello.chips).toBe(after);
    expect(room.size).toBe(1);
    // Opening the same visit twice moves it, instead of doubling the chips.
    const twice = visit(p.hello.token);
    expect(twice.hello.chips).toBe(after);
    expect(back.last('elsewhere')).toBeDefined();
    expect(back.open).toBe(false);
    expect(room.size).toBe(1);
  });

  it('refills an empty stack, but not on demand', () => {
    const { visit, room, pass } = casino();
    const p = visit();
    p.send({ t: 'refill' });
    expect(p.last('no')?.reason).toBe('stillHaveChips');
    room.bank.move(p.hello.id, HOUSE, 500, 'left', '');
    p.send({ t: 'refill' });
    expect(p.chips()).toBe(500);
    room.bank.move(p.hello.id, HOUSE, 500, 'left', '');
    p.send({ t: 'refill' });
    expect(p.last('no')?.reason).toBe('tooFast');
    pass(CASINO.refillMinutes * 60 + 1);
    p.send({ t: 'refill' });
    expect(p.chips()).toBe(500);
  });

  it('hangs up on rubbish and floods', () => {
    const { visit } = casino();
    const a = visit();
    a.line.receive('{"t":"bet","amount":"all of it"}');
    expect(a.open).toBe(false);
    const b = visit();
    for (let i = 0; i < 60; i++) b.send({ t: 'leave' });
    expect(b.open).toBe(false);
  });

  it('runs for two hours with bots coming and going, and every chip still adds up', () => {
    const { room, visit, pass } = casino();
    const p = visit();
    const seen = new Set<string>();
    pass(2 * 3600, () => {
      for (const id of room.bots.all.keys()) seen.add(id);
      p.got.length = 0;
    });
    expect(room.bank.total()).toBe(0);
    expect(seen.size).toBeGreaterThan(20);
    for (const id of room.bots.all.keys()) expect(room.bank.balance(id)).toBeGreaterThanOrEqual(0);
    for (const t of TABLES) {
      const table = room.tables.get(t.id)!;
      expect(table.round).toBeGreaterThan(60);
      const bets = table.seats.reduce((n, s) => n + (s && s.hands.length === 0 ? s.bet : 0), 0);
      if (table.phase === 'betting') expect(room.bank.balance(table.account)).toBe(bets);
    }
  }, 30_000);
});
