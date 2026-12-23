import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CASINO, ECONOMY, type ClientMessage, type Me, type ServerMessage } from '@commit-city/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Accounts } from './accounts';
import { createApp, type AppOptions } from './app';
import { HOUSE, type Reason } from './casino/bank';
import { Room } from './casino/room';
import { earnedChips, recount } from './chips';
import { openLocal, openPostgres, type Db } from './db';
import { fakeSignIn, startFakeGitHub } from './demo/fake-github';
import { GitHub, type GitHubHistory } from './github';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const DAY = 86_400_000;
const { welcomeChips, maxPerDay } = ECONOMY.starting;
const day = (ago: number) => new Date(NOW - ago * DAY).toISOString().slice(0, 10);
const history = (days: Record<string, number>, login = 'ann'): GitHubHistory => ({ login, createdAt: '2020-01-10T00:00:00Z', days: new Map(Object.entries(days)) });

/** What the ledger says somebody has must be what their account says, to the chip. */
async function check(db: Db) {
  const rows = await db.query<{ id: string; chips: number; in_play: number; ledger: number; table: number }>(
    `select p.id, p.chips::float8 as chips, p.in_play::float8 as in_play,
       coalesce(sum(case when to_account = p.id then amount when from_account = p.id then -amount else 0 end), 0)::float8 as ledger,
       coalesce(sum(case when to_account like 'table:%' then amount when from_account like 'table:%' then -amount else 0 end), 0)::float8 as "table"
     from players p left join ledger l on l.player = p.id group by p.id`);
  for (const r of rows) expect([r.chips, r.in_play], r.id).toEqual([r.ledger, r.table]);
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}
/** A database whose rows survive `close`, so a restart can be acted out. */
const lasting = (db: Db): Db => ({ ...db, close: async () => {} });

/** Pretend browsers, as in the casino tests, but signed in. */
function visit(room: Room, account: string | null) {
  const got: ServerMessage[] = [];
  let open = true;
  const line = room.connect({ send: (t) => void got.push(JSON.parse(t) as ServerMessage), close: () => (open = false) }, account);
  const send = (m: ClientMessage) => line.receive(JSON.stringify(m));
  const last = <T extends ServerMessage['t']>(t: T) => got.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined;
  send({ t: 'hello', token: null, character: 'vexa' });
  const arrived = async () => {
    for (let i = 0; i < 400 && !last('welcome') && open; i++) await new Promise((r) => setTimeout(r, 5));
    return last('welcome')!;
  };
  return { send, last, line, arrived, get open() { return open; }, chips: () => (last('chips') ?? last('welcome')!).chips };
}

describe('counting commits again', () => {
  it('adds what is new and nothing for the same days twice', () => {
    const first = recount(history({ [day(200)]: 5, [day(3)]: 2 }), null, NOW);
    expect(first.counted).toBe(7);
    const again = recount(history({ [day(200)]: 5, [day(3)]: 2 }), first.settled, NOW);
    expect(again.counted).toBe(7);
    const later = recount(history({ [day(200)]: 5, [day(3)]: 6, [day(-1)]: 4 }), first.settled, NOW + DAY);
    expect(later.counted).toBe(5 + 6 + 4);
  });
  it('gives nothing for old days filled in after signing in', () => {
    const first = recount(history({ [day(200)]: 5 }), null, NOW);
    const forged = Object.fromEntries(Array.from({ length: 1500 }, (_, i) => [day(i + 40), 50]));
    expect(recount(history(forged), first.settled, NOW).counted).toBe(5);
    expect(recount(history({ ...forged, [day(5)]: 50 }), first.settled, NOW).counted).toBe(5 + maxPerDay);
  });
  it('settles days once, however often and in whatever order it is asked', () => {
    let settled = recount(history({ [day(0)]: 1 }), null, NOW).settled;
    const days: Record<string, number> = { [day(0)]: 1 };
    for (let i = 1; i <= 120; i++) {
      days[day(-i)] = 1;
      const r = recount(history(days), settled, NOW + i * DAY);
      expect(r.counted).toBe(i + 1);
      expect(r.settled.to >= settled.to).toBe(true);
      settled = r.settled;
    }
  });
});

const databases: [string, () => Promise<Db>][] = [['the built-in database', () => openLocal()]];
if (process.env.TEST_DATABASE_URL) {
  databases.push(['a Postgres server', async () => {
    const db = await openPostgres(process.env.TEST_DATABASE_URL!, () => {});
    await db.query('drop table if exists sessions, ledger, scores, players');
    return db;
  }]);
}

describe.each(databases)('saved chips in %s', (_, make) => {
  let db: Db;
  let now = NOW;
  beforeAll(async () => {
    db = await make();
  });
  afterAll(() => db.close());
  const start = () => Accounts.open(lasting(db), { now: () => now, retryMs: 5 });

  it('are given once for signing in, and later only for new commits', async () => {
    const a = await start();
    const days = { [day(100)]: 8, [day(2)]: 3 };
    const id = await a.signIn(1, history(days));
    expect((await a.account(id))!).toMatchObject({ username: 'ann', chips: welcomeChips + earnedChips(11), added: welcomeChips + earnedChips(11), counted: 11 });
    // Two windows signing in at once are still one player.
    await Promise.all([a.signIn(1, history(days)), a.signIn(1, history(days))]);
    expect((await a.account(id))!).toMatchObject({ chips: welcomeChips + earnedChips(11), added: 0 });
    // A new name is the same person, and fewer commits take nothing back.
    expect(await a.signIn(1, history({ [day(1)]: 9 }, 'ann-renamed'))).toBe(id);
    expect((await a.account(id))!).toMatchObject({ username: 'ann-renamed', chips: welcomeChips + earnedChips(17) });
    await a.signIn(1, history({}, 'ann-renamed'));
    expect((await a.account(id))!.chips).toBe(welcomeChips + earnedChips(17));
    await check(db);
    await a.close();
  });

  it('survive a restart, with every spin written down', async () => {
    let a = await start();
    const id = await a.signIn(2, history({}, 'bo'));
    let room = new Room(() => now, a);
    const p = visit(room, id);
    expect(await p.arrived()).toMatchObject({ name: 'bo', chips: welcomeChips, saved: true, token: null });
    const machine = p.last('welcome')!.machines.find((m) => !m.player)!.id;
    const { machineSpot, MACHINES } = await import('@commit-city/shared');
    const s = machineSpot(MACHINES[machine]!);
    p.send({ t: 'move', at: { x: s.x, y: 0, z: s.z, yaw: 0, speed: 0, grounded: true } });
    p.send({ t: 'machine', machine });
    for (let i = 0; i < 40; i++) {
      p.send({ t: 'spin', bet: 5 });
      now += 3000;
    }
    const chips = p.chips();
    expect(chips).not.toBe(welcomeChips);
    expect(room.bank.total()).toBe(0);
    await a.close();
    expect((await check(db))[id]!.chips).toBe(chips);

    a = await start();
    room = new Room(() => now, a);
    expect((await visit(room, id).arrived()).chips).toBe(chips);
    await a.close();
  });

  it('come back from the table when the server stops in the middle of a hand', async () => {
    let a = await start();
    const id = await a.signIn(3, history({}, 'cy'));
    const room = new Room(() => now, a);
    await visit(room, id).arrived();
    const table = room.tables.get('comet')!;
    expect(table.sit({ id, name: 'cy', character: 'orbo', bot: false }, table.seats.findIndex((x) => !x))).toBeNull();
    for (let i = 0; i < 600 && table.phase !== 'betting'; i++) table.tick((now += 100));
    expect(table.bet(id, 100)).toBeNull();
    await a.flush();
    expect((await check(db))[id]).toMatchObject({ chips: welcomeChips - 100, in_play: 100 });
    // The plug is pulled: nothing else is written, and a new server starts.
    a = await start();
    expect((await check(db))[id]).toMatchObject({ chips: welcomeChips, in_play: 0 });
    await a.close();
    a = await start();
    expect((await check(db))[id]!.chips).toBe(welcomeChips);
    await a.close();
  });

  it('add up over an hour at the table, and reach someone already playing', async () => {
    const a = await start();
    const id = await a.signIn(4, history({}, 'di'));
    const room = new Room(() => now, a);
    a.credited = (who, chips) => room.credit(who, chips);
    const p = visit(room, id);
    await p.arrived();
    const table = room.tables.get('comet')!;
    table.sit({ id, name: 'di', character: 'orbo', bot: false }, table.seats.findIndex((x) => !x));
    const before = p.chips();
    await a.signIn(4, history({ [day(1)]: 5 }, 'di'));
    expect(room.bank.balance(id)).toBe(before + earnedChips(5));
    for (let i = 0; i < 36_000; i++) {
      now += 100;
      room.tick();
      const view = table.view();
      const me = table.seatOf(id);
      if (me < 0) break;
      if (view.phase === 'betting' && view.seats[me]!.bet === 0) table.bet(id, 10);
      if (view.turn?.seat === me) table.act(id, view.turn.no, view.turn.options.includes('split') ? 'split' : view.turn.options.includes('double') ? 'double' : 'stand');
    }
    await a.flush();
    expect(room.bank.total()).toBe(0);
    expect((await check(db))[id]!.chips).toBe(room.bank.balance(id));
    await a.close();
  }, 30_000);

  it('pay the fare to the ship once, whatever happens to the server or the connection', async () => {
    const { GANGWAY } = await import('@commit-city/shared');
    const { fare, ticketHours } = CASINO.cruise;
    let a = await start();
    const id = await a.signIn(20, history({ [day(5)]: 40 }, 'cy'));
    const chips = (await a.account(id))!.chips;
    expect(chips).toBeGreaterThan(fare);
    let room = new Room(() => now, a);
    let p = visit(room, id);
    expect((await p.arrived()).aboard).toBe(false);
    const at = (z: number): ClientMessage => ({ t: 'move', at: { x: GANGWAY.x, y: 0, z, yaw: 0, speed: 0, grounded: true } });
    p.send(at(GANGWAY.quay.z));
    p.send({ t: 'board' });
    expect(p.last('cruise')!.aboard).toBe(true);
    // The server stops dead and starts again.
    await a.flush();
    now += 60_000;
    a = await start();
    room = new Room(() => now, a);
    p = visit(room, id);
    expect(await p.arrived()).toMatchObject({ aboard: true, chips: chips - fare });
    now += 1000;
    p.send(at(GANGWAY.deck.z));
    p.send({ t: 'ashore' });
    expect(p.last('cruise')!.aboard).toBe(false);
    await a.flush();
    a = await start();
    room = new Room(() => now, a);
    p = visit(room, id);
    expect(await p.arrived()).toMatchObject({ aboard: false, chips: chips - fare });
    // A ticket nobody used up runs out in the end.
    room.bank.move(HOUSE, id, fare, 'slotWin', 'slot:0');
    now += 1000;
    p.send(at(GANGWAY.quay.z));
    p.send({ t: 'board' });
    expect(p.last('cruise')!.aboard).toBe(true);
    await a.flush();
    now += (ticketHours * 60 + 1) * 60_000;
    expect((await visit(new Room(() => now, await start()), id).arrived()).aboard).toBe(false);
    await check(db);
    await a.close();
  });

  it('put players on the boards for what they really did, this week and ever', async () => {
    const { dayStart, weekStart } = await import('@commit-city/shared');
    expect(new Date(weekStart(NOW)).toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(weekStart(Date.parse('2026-12-20T23:59:59Z'))).toBe(Date.parse('2026-12-14T00:00:00Z'));
    now = NOW + 7 * DAY;
    const a = await start();
    const [ola, pat] = [await a.signIn(30, history({ [day(9)]: 50 }, 'ola')), await a.signIn(31, history({}, 'pat'))];
    let no = 0;
    const move = (player: string, from: string, to: string, amount: number, reason: Reason, at = now) => a.record({ no: 90_000 + (no += 1), at, from, to, amount, reason, ref: 'x' }, player);
    // Last week doesn't count, nor do gifts, fares, or chips that are only on a table.
    move(ola, HOUSE, ola, 5000, 'slotWin', now - 8 * DAY);
    move(ola, HOUSE, ola, 200, 'rescue');
    move(ola, ola, HOUSE, 500, 'ticket');
    move(ola, ola, 'table:vega', 100, 'buyIn');
    move(ola, HOUSE, 'table:vega', 60, 'potWon');
    move(ola, ola, HOUSE, 10, 'play');
    move(pat, HOUSE, pat, 80, 'prize');
    move(pat, pat, HOUSE, 90, 'spin');
    a.scored(ola, 'claw', 900, now - 8 * DAY);
    a.scored(ola, 'claw', 300, now);
    a.scored(pat, 'claw', 650, now);
    a.scored(pat, 'claw', 120, now);
    a.scored(pat, 'tower', 0, now);
    const boards = await a.leaders();
    expect(boards.since).toBe('2026-12-28T00:00:00.000Z');
    expect(boards.won).toContainEqual({ name: 'ola', value: 50 });
    expect(boards.won.map((x) => x.name)).not.toContain('pat');
    expect(boards.arcade.claw.week).toEqual([{ name: 'pat', value: 650 }, { name: 'ola', value: 300 }]);
    expect(boards.arcade.claw.ever).toEqual([{ name: 'ola', value: 900 }, { name: 'pat', value: 650 }]);
    expect(boards.arcade.tower.ever).toEqual([]);
    const rich = boards.chips.find((x) => x.name === 'ola')!;
    expect(rich.value).toBe((await a.account(ola))!.chips);
    expect(boards.chips.map((x) => x.value)).toEqual(boards.chips.map((x) => x.value).sort((x, y) => y - x));
    // What the arcade has paid today comes back with the player.
    let prizes = -1;
    await a.enter(pat, (x) => (prizes = x.prizesToday));
    expect([prizes, dayStart(now)]).toEqual([80, Date.parse('2026-12-29T00:00:00Z')]);
    await check(db);
    await a.close();
  });

  it('put a game played in the room on the board, and a guest never', async () => {
    const { arcadeSense, CABINETS, KEY, machineSpot, newGame } = await import('@commit-city/shared');
    const a = await start();
    const id = await a.signIn(33, history({}, 'quin'));
    const room = new Room(() => now, a);
    const people = [visit(room, id), visit(room, null)];
    for (const p of people) {
      await p.arrived();
      const c = room.arcade.cabinets.find((x) => x.game === 'meteor' && !x.player)!;
      p.send({ t: 'move', at: { ...machineSpot(CABINETS[c.id]!), y: 0, speed: 0, grounded: true } });
      p.send({ t: 'cabinet', cabinet: c.id });
      p.send({ t: 'start' });
      const { no, seed } = c.run!;
      const sim = newGame('meteor', seed);
      expect([KEY.left, 0, KEY.right]).toContain(arcadeSense(sim, 1));
      while (!sim.over) sim.step(0);
      for (let to = 0; c.run; ) {
        now += 500;
        room.tick();
        p.send({ t: 'keys', no, to: (to = Math.min(sim.tick, to + 30)), log: [] });
      }
      expect(p.last('scored')!.score).toBe(sim.score);
      p.send({ t: 'leave' });
    }
    const boards = await a.leaders();
    expect(boards.arcade.meteor.ever.map((x) => x.name)).toEqual(['quin']);
    await check(db);
    await a.close();
  });

  it('are one pile, however many windows are open', async () => {
    const a = await start();
    const id = await a.signIn(5, history({}, 'ed'));
    const room = new Room(() => now, a);
    const [one, two] = [visit(room, id), visit(room, id)];
    await Promise.all([one.arrived(), two.arrived()]);
    await new Promise((r) => setTimeout(r, 20));
    expect(one.last('elsewhere')).toBeDefined();
    expect(one.open).toBe(false);
    expect(room.size).toBe(1);
    // Away long enough to be put away, then back.
    room.bank.move(id, HOUSE, 300, 'spin', 'slot:0');
    two.line.closed();
    now += 31 * 60_000;
    room.tick();
    expect(() => room.bank.balance(id)).toThrow();
    expect(room.bank.total()).toBe(0);
    expect((await visit(room, id).arrived()).chips).toBe(welcomeChips - 300);
    await a.close();
  });

  it('get one helping hand a day when they run out, restarts included', async () => {
    let a = await start();
    const id = await a.signIn(6, history({}, 'fi'));
    let room = new Room(() => now, a);
    let p = visit(room, id);
    await p.arrived();
    room.bank.move(id, HOUSE, welcomeChips, 'spin', 'slot:0');
    p.send({ t: 'refill' });
    expect(p.chips()).toBe(ECONOMY.rescue.chips);
    room.bank.move(id, HOUSE, ECONOMY.rescue.chips, 'spin', 'slot:0');
    p.send({ t: 'refill' });
    expect(p.last('no')?.reason).toBe('rescueLater');
    await a.close();
    a = await start();
    room = new Room(() => now, a);
    p = visit(room, id);
    await p.arrived();
    p.send({ t: 'refill' });
    expect(p.last('no')?.reason).toBe('rescueLater');
    now += ECONOMY.rescue.hours * 3_600_000 + 1000;
    p.send({ t: 'refill' });
    expect(p.chips()).toBe(ECONOMY.rescue.chips);
    await a.close();
  });

  it('are not risked while the database is away, and nothing is written twice', async () => {
    let down = false;
    let lie = false;
    const flaky: Db = {
      ...lasting(db),
      query: async (sql, params) => {
        if (down) throw new Error('connection refused');
        const rows = await db.query(sql, params);
        // It worked, but the answer got lost on the way.
        if (lie && sql.includes('insert into ledger')) {
          lie = false;
          throw new Error('connection reset');
        }
        return rows as never;
      },
    };
    const a = await Accounts.open(flaky, { now: () => now, retryMs: 2 });
    const id = await a.signIn(7, history({}, 'gus'));
    const room = new Room(() => now, a);
    const p = visit(room, id);
    await p.arrived();
    lie = true;
    room.bank.move(id, HOUSE, 50, 'spin', 'slot:0');
    await new Promise((r) => setTimeout(r, 60));
    expect(a.saving).toBe(true);
    down = true;
    room.bank.move(id, HOUSE, 50, 'spin', 'slot:0');
    await new Promise((r) => setTimeout(r, 30));
    expect(a.saving).toBe(false);
    const table = room.tables.get('comet')!;
    table.sit({ id, name: 'gus', character: 'orbo', bot: false }, table.seats.findIndex((x) => !x));
    p.send({ t: 'bet', amount: 10 });
    expect(p.last('no')?.reason).toBe('notSaving');
    down = false;
    await new Promise((r) => setTimeout(r, 250));
    expect(a.saving).toBe(true);
    expect((await check(db))[id]!.chips).toBe(welcomeChips - 100);
    await a.close();
  });
});

describe('the folder on disk', () => {
  it('keeps chips, and lets only one server in', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'commit-casino-'));
    try {
      let a = await Accounts.open(await openLocal(folder));
      const id = await a.signIn(9, history({}, 'hal'));
      await a.close();
      a = await Accounts.open(await openLocal(folder));
      expect((await a.account(id))!.chips).toBe(welcomeChips);
      await a.close();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('signing in with GitHub', () => {
  let fake: Awaited<ReturnType<typeof startFakeGitHub>>;
  let db: Db;
  beforeAll(async () => {
    [fake, db] = await Promise.all([startFakeGitHub(() => NOW), openLocal()]);
  });
  afterAll(async () => {
    fake.server.close();
    await db.close();
  });
  const HOST = 'localhost:5173';
  const make = async (options: Partial<AppOptions> = {}) => createApp({
    source: new GitHub({ token: 'demo', url: fake.url }), accounts: await Accounts.open(lasting(db), { now: () => NOW }),
    signIn: { ...fakeSignIn(fake.url), now: () => NOW }, ...options,
  });
  type App = Awaited<ReturnType<typeof make>>;
  /** A browser that keeps cookies and follows the trip to GitHub and back by hand. */
  const browser = (app: App, host = HOST) => {
    const jar = new Map<string, string>();
    const ask = async (url: string, method: 'GET' | 'POST' = 'GET', headers: Record<string, string> = {}) => {
      const reply = await app.inject({ url, method, headers: { host, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers } });
      for (const c of reply.cookies) (c.maxAge === 0 || (c.expires && c.expires.getTime() < 1e12) ? jar.delete(c.name) : jar.set(c.name, c.value));
      return reply;
    };
    const toGitHub = async (as: string) => {
      const there = String((await ask('/api/auth/github')).headers.location);
      const back = await fetch(`${there}&as=${as}`, { redirect: 'manual' });
      return new URL(back.headers.get('location')!);
    };
    const signIn = async (as: string) => {
      const back = await toGitHub(as);
      return String((await ask(back.pathname + back.search)).headers.location);
    };
    const me = async () => (await ask('/api/me')).json<Me>();
    return { jar, ask, toGitHub, signIn, me };
  };

  it('turns commits into saved chips, and forgets the token', async () => {
    const app = await make();
    const b = browser(app);
    expect(await b.me()).toEqual({ signIn: true, account: null });
    expect(await b.signIn('demo-casual')).toBe('/?signin=ok');
    const { account } = await b.me();
    expect(account).toMatchObject({ username: 'Demo-Casual', since: 2021 });
    expect(account!.chips).toBe(welcomeChips + account!.earned);
    await new Promise((r) => setTimeout(r, 50));
    expect(fake.forgotten).toHaveLength(1);
    // The session can't be read by scripts, and nothing secret is ever shown.
    const again = await b.ask('/api/auth/github');
    expect(String(again.headers['set-cookie'])).toMatch(/HttpOnly.*SameSite=Lax/i);
    expect(JSON.stringify(await b.me())).not.toMatch(/visitor-|demo-secret/);
    expect((await b.ask('/api/auth/out', 'POST', { origin: `http://${HOST}` })).statusCode).toBe(200);
    expect((await b.me()).account).toBeNull();
    await app.close();
  });

  it('has a made-up GitHub that shrugs off whatever else a browser asks for', async () => {
    const ask = async (path: string, init?: RequestInit) => (await fetch(fake.url + path, { signal: AbortSignal.timeout(2000), ...init })).status;
    expect(await ask('/favicon.ico')).toBe(404);
    expect(await ask('/')).toBe(404);
    expect(await ask('/', { method: 'HEAD' })).toBe(404);
    expect(await ask('/.well-known/appspecific/com.chrome.devtools.json')).toBe(404);
    for (const path of ['/', '/graphql', '/login/oauth/access_token', '/applications/demo-app/token']) {
      for (const body of ['', '{', 'null', '[]', '{}']) expect(await ask(path, { method: 'POST', body }), `${path} ${body}`).toBeGreaterThanOrEqual(200);
    }
    expect(await ask('/applications/demo-app/token', { method: 'DELETE' })).toBe(400);
    expect(await ask('/login/oauth/authorize?as=x')).toBe(400);
    expect(await ask('//')).toBe(400);
  });

  it('refuses answers it did not ask for', async () => {
    const app = await make();
    const [victim, attacker] = [browser(app), browser(app)];
    // Somebody else's finished sign-in can't be slipped to a visitor.
    const stolen = await attacker.toGitHub('demo-busy');
    expect((await victim.ask(stolen.pathname + stolen.search)).headers.location).toBe('/?signin=expired');
    await victim.toGitHub('demo-busy');
    expect((await victim.ask(stolen.pathname + stolen.search)).headers.location).toBe('/?signin=expired');
    expect((await victim.me()).account).toBeNull();
    // A code works once.
    const back = await attacker.toGitHub('demo-busy');
    const cookie = [...attacker.jar].map(([k, v]) => `${k}=${v}`).join('; ');
    expect((await attacker.ask(back.pathname + back.search)).headers.location).toBe('/?signin=ok');
    expect((await attacker.ask(back.pathname + back.search, 'GET', { cookie })).headers.location).toBe('/?signin=expired');
    await app.close();
  });

  it('explains every way it can go wrong, and gives nobody an account', async () => {
    const app = await make();
    const b = browser(app);
    expect(await b.signIn('')).toBe('/?signin=cancelled');
    expect(await b.signIn('demo-down')).toBe('/?signin=githubDown');
    expect((await b.me()).account).toBeNull();
    await app.close();
    const wrong = await make({ signIn: { ...fakeSignIn(fake.url), clientSecret: 'nope' } });
    expect(await browser(wrong).signIn('demo-new')).toBe('/?signin=notSetUp');
    await wrong.close();
    const off = await make({ signIn: undefined });
    expect((await browser(off).ask('/api/auth/github')).headers.location).toBe('/?signin=notSetUp');
    expect((await browser(off).me()).signIn).toBe(false);
    await off.close();
  });

  it('only trusts an address it was given, away from this computer', async () => {
    const app = await make();
    expect((await browser(app, 'evil.example').ask('/api/auth/github')).headers.location).toBe('/?signin=notSetUp');
    await app.close();
    const live = await make({ publicUrl: 'https://casino.example' });
    const reply = await browser(live, 'evil.example').ask('/api/auth/github');
    expect(new URL(String(reply.headers.location)).searchParams.get('redirect_uri')).toBe('https://casino.example/api/auth/callback');
    expect(String(reply.headers['set-cookie'])).toMatch(/Secure/);
    await live.close();
  });

  it('plays with saved chips over a real socket, but not from another site', async () => {
    const app = await make();
    const address = new URL(await app.listen({ port: 0, host: '127.0.0.1' }));
    const b = browser(app, address.host);
    await b.signIn('demo-casual');
    const { account } = await b.me();
    const cookie = [...b.jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const { WebSocket } = await import('ws');
    const dial = (origin: string) => new Promise<ServerMessage | 'refused' | 'closed'>((done) => {
      const socket = new WebSocket(`ws://${address.host}/api/live`, { headers: { cookie, origin } });
      socket.on('open', () => socket.send(JSON.stringify({ t: 'hello', token: null, character: 'orbo' })));
      socket.once('message', (m: Buffer) => {
        done(JSON.parse(m.toString()) as ServerMessage);
        socket.close();
      });
      socket.on('error', () => done('refused'));
      socket.on('close', () => done('closed'));
    });
    expect(await dial('https://evil.example')).toBe('refused');
    expect(await dial(`http://${address.host}`)).toMatchObject({ t: 'welcome', name: 'Demo-Casual', chips: account!.chips, saved: true, token: null });
    expect((await b.ask('/api/auth/out', 'POST', { origin: 'https://evil.example' })).statusCode).toBe(403);
    expect((await b.me()).account).not.toBeNull();
    await app.close();
  });
});
