import { arcadeSense, CABINETS, CASINO, GAMES, GANGWAY, goodLog, KEY, MACHINES, machineSpot, newGame, onCruise, POKER_TABLES, pokerSpot, prizeFor, readClientMessage, Replay, seatSpot, SHIP, TABLES, TICKS, type ClientMessage, type GameId, type ServerMessage } from '@commit-city/shared';
import { describe, expect, it } from 'vitest';
import { HOUSE } from './bank';
import { Room } from './room';

/** Plays a whole game as the computer would, and keeps the list of keys. */
function recorded(game: GameId, seed: number, nerve: number) {
  const replay = new Replay(newGame(game, seed));
  const log: number[] = [];
  while (!replay.sim.over) {
    const { tick } = replay.sim;
    const keys = arcadeSense(replay.sim, nerve);
    const change = keys === replay.keys ? [] : [tick, keys];
    log.push(...change);
    replay.run(tick + 1, change);
  }
  return { log, score: replay.sim.score, ticks: replay.sim.tick };
}

describe.each(GAMES)('the game %s', (game) => {
  it('comes out the same from the same keys, whole or in pieces', () => {
    for (let seed = 1; seed < 9; seed++) {
      const { log, score, ticks } = recorded(game, seed, 0.4);
      const whole = new Replay(newGame(game, seed));
      whole.run(ticks, log);
      expect([whole.sim.score, whole.sim.tick, whole.sim.over]).toEqual([score, ticks, true]);
      const pieces = new Replay(newGame(game, seed));
      for (let to = 0, i = 0; !pieces.sim.over; ) {
        to += 7 + (to % 23);
        const part: number[] = [];
        for (; log[i] !== undefined && log[i]! < to; i += 2) part.push(log[i]!, log[i + 1]!);
        expect(goodLog(part, pieces.sim.tick, to)).toBe(true);
        pieces.run(to, part);
      }
      expect([pieces.sim.score, pieces.sim.tick]).toEqual([score, ticks]);
    }
  });

  it('ends by itself, and pays nobody for doing nothing', () => {
    for (let seed = 1; seed < 20; seed++) {
      const sim = newGame(game, seed);
      while (!sim.over && sim.tick < 200 * TICKS) sim.step(0);
      expect(sim.over).toBe(true);
      expect(prizeFor(game, sim.score), `score ${sim.score}`).toBeLessThanOrEqual(CASINO.arcade.price);
    }
  });

  it('rewards playing well', () => {
    const mean = (nerve: number) => Array.from({ length: 12 }, (_, i) => recorded(game, i + 1, nerve).score).reduce((a, b) => a + b) / 12;
    expect(mean(0.7)).toBeGreaterThan(mean(0.05) * 1.3);
  });
});

/** Pretend browsers in a room whose clock only moves when told to. */
function casino() {
  let now = Date.parse('2026-12-23T10:00:00Z');
  const room = new Room(() => now);
  const visit = (token: string | null = null) => {
    const got: ServerMessage[] = [];
    let open = true;
    const line = room.connect({ send: (t) => void got.push(JSON.parse(t) as ServerMessage), close: () => (open = false) });
    const send = (m: ClientMessage) => line.receive(JSON.stringify(m));
    send({ t: 'hello', token, character: 'lumi' });
    const last = <T extends ServerMessage['t']>(t: T) => got.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined;
    const walk = (x: number, z: number) => send({ t: 'move', at: { x, y: 0, z, yaw: 0, speed: 0, grounded: true } });
    const hello = last('welcome')!;
    return { got, send, last, walk, line, hello, id: hello.id, get open() { return open; }, chips: () => room.bank.balance(hello.id), no: () => last('no')?.reason, at: () => { const p = room as unknown as { people: Map<string, { at: { x: number; z: number } }> }; return p.people.get(hello.id)!.at; } };
  };
  const pass = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      now = Math.min(end, now + 100);
      room.tick();
    }
  };
  /** Stands somebody at a free cabinet for this game. */
  const playing = (game: GameId) => {
    const p = visit();
    const c = room.arcade.cabinets.find((x) => x.game === game && !x.player)!;
    const spot = machineSpot(CABINETS[c.id]!);
    p.walk(spot.x, spot.z);
    p.send({ t: 'cabinet', cabinet: c.id });
    expect(p.no()).toBeUndefined();
    const run = () => p.last('cabinet')!.cabinet.run!;
    /** Pays, then plays a recorded game at the speed it was recorded. */
    const go = (nerve: number, rate = 1) => {
      p.send({ t: 'start' });
      const { no, seed } = room.arcade.view(c).run!;
      const { log, score, ticks } = recorded(game, seed, nerve);
      let i = 0;
      for (let to = 0; to < ticks && c.run; ) {
        pass(200);
        to = Math.min(ticks, to + Math.round(12 * rate));
        const part: number[] = [];
        for (; log[i] !== undefined && log[i]! < to && part.length < 40; i += 2) part.push(log[i]!, log[i + 1]!);
        p.send({ t: 'keys', no, to, log: part });
      }
      return score;
    };
    return { ...p, c, run, go };
  };
  return { room, visit, pass, playing, tomorrow: () => (now += 86_400_000) };
}

describe('the arcade', () => {
  it('charges for a go, works the score out itself, and pays the prize', () => {
    for (const game of GAMES) {
      const { room, playing } = casino();
      const p = playing(game);
      const score = p.go(0.6);
      const done = p.last('scored')!;
      expect(done).toMatchObject({ id: p.id, game, score, prize: prizeFor(game, score), capped: false });
      expect(p.chips()).toBe(CASINO.practiceChips - CASINO.arcade.price + prizeFor(game, score));
      expect(room.arcade.view(p.c).last).toMatchObject({ score });
      expect(room.bank.total()).toBe(0);
    }
  });

  it('shows everybody watching the same game', () => {
    const { room, playing, visit } = casino();
    const p = playing('claw');
    const early = visit();
    const score = p.go(0.5);
    const start = early.got.flatMap((m) => (m.t === 'cabinet' && m.cabinet.id === p.c.id && m.cabinet.run ? [m.cabinet.run] : []))[0]!;
    const seen = new Replay(newGame('claw', start.seed));
    for (const m of early.got) if (m.t === 'keys' && m.cabinet === p.c.id && m.no === start.no) seen.run(m.to, m.log);
    expect(seen.sim).toMatchObject({ score, over: true });
    expect(room.bank.total()).toBe(0);
  });

  it('never takes a score from the browser, and stops a game whose keys cannot be right', () => {
    expect(readClientMessage('{"t":"scored","score":99999}')).toBeNull();
    for (const bad of ['{"t":"keys","no":1,"to":5}', '{"t":"keys","no":1,"to":5,"log":[1.5,1]}', '{"t":"keys","no":1,"to":-1,"log":[]}', `{"t":"keys","no":1,"to":9,"log":[${Array(60).fill(1).join()}]}`]) expect(readClientMessage(bad)).toBeNull();
    const tries: [string, (no: number) => ClientMessage][] = [
      ['faster than the clock', (no) => ({ t: 'keys', no, to: 1000, log: [] })],
      ['keys out of order', (no) => ({ t: 'keys', no, to: 60, log: [30, 4, 20, 0] })],
      ['keys after the end', (no) => ({ t: 'keys', no, to: 60, log: [70, 4] })],
      ['a key that is not there', (no) => ({ t: 'keys', no, to: 60, log: [30, 9] })],
      ['half a change', (no) => ({ t: 'keys', no, to: 60, log: [30] })],
    ];
    for (const [what, message] of tries) {
      const { playing, pass, room } = casino();
      const p = playing('tower');
      p.send({ t: 'start' });
      pass(1500);
      p.send(message(room.arcade.view(p.c).run!.no));
      expect(p.no(), what).toBe('notAllowed');
      expect(p.last('scored'), what).toMatchObject({ score: 0, prize: 0 });
      expect(p.c.run).toBeNull();
    }
  });

  it('does not let anybody play the same moment twice, or in slow motion', () => {
    const { playing, pass, room } = casino();
    const p = playing('meteor');
    p.send({ t: 'start' });
    const { no } = room.arcade.view(p.c).run!;
    pass(2000);
    p.send({ t: 'keys', no, to: 100, log: [60, KEY.left] });
    p.send({ t: 'keys', no, to: 110, log: [70, KEY.right] });
    expect(p.no()).toBe('notAllowed');
    const slow = casino();
    const q = slow.playing('meteor');
    q.go(0.9, 0.25);
    expect(q.last('scored')!.score).toBeLessThan(60);
    // Late keys for a game that is over change nothing.
    const chips = q.chips();
    q.send({ t: 'keys', no: q.last('scored')!.no, to: 5000, log: [] });
    expect(q.chips()).toBe(chips);
  });

  it('stops paying after the most anyone can win in a day, and starts again the next', () => {
    const { playing, room, tomorrow } = casino();
    const p = playing('claw');
    const most = CASINO.arcade.prizesPerDay;
    let paid = 0;
    for (let i = 0; i < 20 && paid < most; i++) {
      p.go(1);
      paid += p.last('scored')!.prize;
    }
    expect(paid).toBe(most);
    p.go(1);
    expect(p.last('scored')).toMatchObject({ prize: 0, capped: true });
    expect(p.last('scored')!.score).toBeGreaterThan(500);
    tomorrow();
    p.walk(0, 0);
    p.send({ t: 'cabinet', cabinet: p.c.id });
    p.go(1);
    expect(p.last('scored')!.prize).toBeGreaterThan(0);
    expect(room.bank.total()).toBe(0);
  }, 20_000);

  it('has one player at a time, who must be standing there and able to pay', () => {
    const { playing, visit, room } = casino();
    const p = playing('tower');
    const q = visit();
    q.send({ t: 'cabinet', cabinet: p.c.id });
    expect(q.no()).toBe('tooFar');
    const spot = machineSpot(CABINETS[p.c.id]!);
    q.walk(spot.x, spot.z);
    q.send({ t: 'cabinet', cabinet: p.c.id });
    expect(q.no()).toBe('taken');
    q.send({ t: 'start' });
    expect(q.no()).toBe('notSeated');
    room.bank.move(p.id, HOUSE, 495, 'left', '');
    p.send({ t: 'start' });
    expect(p.no()).toBe('notEnoughChips');
    // Closing the page in the middle of a game ends it and frees the cabinet.
    room.bank.move(HOUSE, p.id, 50, 'refill', '');
    p.send({ t: 'start' });
    p.line.closed();
    expect(p.c).toMatchObject({ player: null, run: null });
  });

  it('is played by computer players too, who pay like everyone else', () => {
    const { room, pass, visit } = casino();
    const p = visit();
    for (const game of GAMES) expect(room.arcade.cabinets.some((c) => c.game === game && !c.player)).toBe(true);
    pass(180_000);
    const scored = p.got.filter((m) => m.t === 'scored');
    expect(scored.length).toBeGreaterThan(3);
    expect(room.arcade.cabinets.filter((c) => c.player?.bot).length).toBeLessThanOrEqual(3);
    expect(room.bank.ledger.some((e) => e.reason === 'play' && e.from.startsWith('bot-'))).toBe(true);
    expect(room.bank.total()).toBe(0);
  });
});

describe('the cruise', () => {
  const { quay, deck } = GANGWAY;
  const { fare } = CASINO.cruise;

  it('costs 500 chips to board, once, and a new ticket after going ashore', () => {
    const { visit, room } = casino();
    const p = visit();
    p.walk(quay.x, quay.z);
    p.send({ t: 'board' });
    expect(p.last('cruise')).toEqual({ t: 'cruise', aboard: true });
    expect(p.chips()).toBe(CASINO.practiceChips - fare);
    expect(onCruise(p.at().x, p.at().z)).toBe(true);
    p.send({ t: 'board' });
    expect(p.no()).toBe('notNow');
    expect(p.chips()).toBe(0);
    p.send({ t: 'ashore' });
    expect(p.last('cruise')).toEqual({ t: 'cruise', aboard: false });
    p.send({ t: 'board' });
    expect(p.no()).toBe('notEnoughChips');
    expect(p.at().z).toBeGreaterThan(GANGWAY.gate);
    expect(room.bank.ledger.filter((e) => e.reason === 'ticket')).toHaveLength(1);
    expect(room.bank.total()).toBe(0);
  });

  it('lets nobody aboard, or near a seat there, without a ticket', () => {
    const { visit, pass, room } = casino();
    const p = visit();
    p.send({ t: 'board' });
    expect(p.no()).toBe('tooFar');
    // Straight there with the free first jump, over the rail, and round the side.
    for (const [x, z] of [[deck.x, deck.z], [SHIP.x, SHIP.z], [quay.x, GANGWAY.gate - 0.1], [-60, -80], [SHIP.x - 12, SHIP.z]] as const) {
      p.walk(x, z);
      expect(onCruise(p.at().x, p.at().z), `${x}, ${z}`).toBe(false);
    }
    p.walk(quay.x, quay.z);
    pass(500);
    p.walk(deck.x, GANGWAY.gate - 0.2);
    expect(p.at().z).toBe(quay.z);
    const aboard = [...TABLES.filter((t) => onCruise(t.x, t.z)).map((t) => ({ m: { t: 'sit', table: t.id, seat: 4 } as ClientMessage, at: seatSpot(t, 4) })), ...POKER_TABLES.filter((t) => onCruise(t.x, t.z)).map((t) => ({ m: { t: 'sit', table: t.id, seat: 5 } as ClientMessage, at: pokerSpot(t, 5) })), ...MACHINES.filter((m) => onCruise(m.x, m.z)).map((m) => ({ m: { t: 'machine', machine: m.id } as ClientMessage, at: machineSpot(m) }))];
    expect(aboard.length).toBe(10);
    for (const { m, at } of aboard) {
      p.walk(at.x, at.z);
      p.send(m);
      expect(p.no()).toBe('tooFar');
    }
    expect(room.bank.balance(p.id)).toBe(CASINO.practiceChips);
  });

  it('keeps people with a ticket on the ship until they give it up', () => {
    const { visit, pass } = casino();
    const p = visit();
    p.walk(quay.x, quay.z);
    p.send({ t: 'board' });
    p.walk(quay.x, quay.z);
    expect(onCruise(p.at().x, p.at().z)).toBe(true);
    p.walk(SHIP.x, SHIP.z);
    pass(300);
    p.send({ t: 'ashore' });
    expect(p.no()).toBe('tooFar');
    // Dropping out and coming back is not a second trip.
    p.line.closed();
    pass(60_000);
    const back = visit(p.hello.token);
    expect(back.hello).toMatchObject({ id: p.id, aboard: true, chips: 0 });
    expect(onCruise(back.at().x, back.at().z)).toBe(true);
  });

  it('lets people with a ticket play at its tables and machines', () => {
    const { visit, pass, room } = casino();
    const p = visit();
    p.walk(quay.x, quay.z);
    p.send({ t: 'board' });
    p.send({ t: 'refill' });
    /** Up the gangway, in through the door, and on to a seat, at a run. */
    const go = (points: readonly (readonly [number, number])[]) => {
      for (const [x, z] of points) for (let from = p.at(), d = Math.hypot(x - from.x, z - from.z), k = 0.6; ; k += 0.6) {
        const t = Math.min(1, k / (d || 1));
        pass(100);
        p.walk(from.x + (x - from.x) * t, from.z + (z - from.z) * t);
        if (t === 1) break;
      }
    };
    const table = TABLES.find((t) => t.id === 'halley')!;
    const seat = room.tables.get('halley')!.seats.findIndex((s) => !s);
    const at = seatSpot(table, seat);
    go([[SHIP.x, SHIP.z + 5], [at.x, SHIP.z + 3.6], [at.x, at.z + 0.6]]);
    p.send({ t: 'sit', table: 'halley', seat });
    expect(p.no()).toBeUndefined();
    expect(room.tables.get('halley')!.seatOf(p.id)).toBe(seat);
    // Not from a chair.
    p.send({ t: 'ashore' });
    expect(p.no()).toBe('notNow');
    p.send({ t: 'leave' });
    expect(room.bank.total()).toBe(0);
  });

  it('has computer players of its own, with more to spend', () => {
    const { visit } = casino();
    const { hello } = visit();
    for (const id of ['halley', 'solstice']) expect(hello.tables.find((t) => t.id === id)!.seats.filter((s) => s?.bot).length, id).toBeGreaterThan(1);
    for (const s of hello.tables.find((t) => t.id === 'solstice')!.seats) if (s) expect(s.chips).toBeGreaterThanOrEqual(1250);
    for (const id of ['mira', 'altair']) expect(hello.poker.find((t) => t.id === id)!.seats.filter((s) => s && s.stack > 0).length, id).toBeGreaterThan(1);
  });
});
