import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { CASINO, dayStart, ECONOMY, GAMES, weekStart, type Account, type GameId, type Leader, type Leaders } from '@commit-city/shared';
import { HOUSE, type Entry, type Reason } from './casino/bank';
import { earnedChips, recount } from './chips';
import type { Db, Query } from './db';
import type { GitHubHistory } from './github';

const DAY = 86_400_000;
const SESSION_DAYS = 30;
const MAX_BATCH = 500;
const TICKET_FOR = CASINO.cruise.ticketHours * 3_600_000;
/** How far down the boards go. Enough for most players to find themselves. */
const LONGEST_BOARD = 100;

/**
 * `chips` and `in_play` are only ever changed in the same step that writes the ledger, so the ledger
 * always explains them.
 */
const TABLES = `
create table if not exists players (
  id text primary key,
  github_id bigint not null unique,
  username text not null,
  joined_github timestamptz not null,
  chips bigint not null default 0 check (chips >= 0),
  in_play bigint not null default 0 check (in_play >= 0),
  contributions integer not null default 0,
  counted integer not null default 0,
  earned bigint not null default 0,
  added bigint not null default 0,
  settled_to date,
  settled_count integer not null default 0,
  created_at timestamptz not null,
  seen_at timestamptz not null
);
create table if not exists ledger (
  run text not null,
  no bigint not null,
  at timestamptz not null,
  player text not null references players (id),
  from_account text not null,
  to_account text not null,
  amount bigint not null check (amount > 0),
  reason text not null,
  ref text not null,
  primary key (run, no),
  check (from_account <> to_account)
);
create index if not exists ledger_player on ledger (player, at);
create index if not exists ledger_at on ledger (at);
alter table players add column if not exists ashore_at timestamptz;
create table if not exists scores (
  player text not null references players (id),
  game text not null,
  score integer not null check (score > 0),
  at timestamptz not null
);
create index if not exists scores_game on scores (game, score desc);
create table if not exists sessions (
  token_hash text primary key,
  player text not null references players (id),
  expires_at timestamptz not null
);`;

/** Writes moves down and changes what they change, in one step. A move that is already there counts once. */
const WRITE = `
with fresh as (
  insert into ledger (run, no, at, player, from_account, to_account, amount, reason, ref)
  select run, no, to_timestamp(at / 1000.0), player, "from", "to", amount, reason, ref
  from jsonb_to_recordset($1::text::jsonb) as r(run text, no bigint, at float8, player text, "from" text, "to" text, amount bigint, reason text, ref text)
  on conflict do nothing
  returning player, from_account, to_account, amount
), sums as (
  select player,
    sum(case when to_account = player then amount when from_account = player then -amount else 0 end) as chips,
    sum(case when to_account like 'table:%' then amount when from_account like 'table:%' then -amount else 0 end) as in_play
  from fresh group by player
)
update players p set chips = p.chips + s.chips, in_play = p.in_play + s.in_play from sums s where p.id = s.player`;

type Move = Pick<Entry, 'at' | 'from' | 'to' | 'amount' | 'reason' | 'ref' | 'no'> & { run: string; player: string };
/** A signed-in player on their way into the room. */
export type SavedPlayer = {
  id: string;
  name: string;
  chips: number;
  rescuedAt: number;
  /** Holds a ticket for the ship. */
  aboard: boolean;
  /** What the arcade has paid them today. */
  prizesToday: number;
};
type Score = { player: string; game: GameId; score: number; at: number };

export type AccountsOptions = {
  now?: () => number;
  log?: (message: string) => void;
  /** First wait before trying a failed write again. */
  retryMs?: number;
};

/** Everything that outlives the server: who has signed in, their chips, and every chip that moved. */
export class Accounts {
  /** Told when somebody's saved chips grew outside the games. */
  credited: (id: string, chips: number) => void = () => {};
  private readonly run = randomUUID();
  private pending: Move[] = [];
  private scores: Score[] = [];
  /** When people went ashore, by player. */
  private ashores = new Map<string, number>();
  private writing: Promise<void> | null = null;
  private failures = 0;
  private retry: NodeJS.Timeout | null = null;
  private closed = false;
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(private readonly db: Db, private readonly o: Required<AccountsOptions>) {}

  static async open(db: Db, options: AccountsOptions = {}): Promise<Accounts> {
    const a = new Accounts(db, { now: Date.now, log: () => {}, retryMs: 500, ...options });
    await db.transaction(async (query) => {
      for (const statement of TABLES.split(';')) if (statement.trim()) await query(statement);
    });
    await a.returnBets();
    await db.query('delete from sessions where expires_at < $1', [new Date(a.o.now())]);
    return a;
  }

  /** False while the database can't be reached. Nobody should bet chips that can't be written down. */
  get saving() {
    return this.failures === 0;
  }

  /** Takes down a move that has just happened. It reaches the database moments later. */
  record(entry: Entry, player: string) {
    // Whatever the tables hand back while closing is returned from the ledger at the next start.
    if (this.closed) return;
    this.pending.push({ ...entry, run: this.run, player });
    this.soon();
  }

  /** A finished arcade game, for the boards. */
  scored(player: string, game: GameId, score: number, at: number) {
    if (this.closed || score <= 0) return;
    this.scores.push({ player, game, score, at });
    this.soon();
  }

  /** The end of a ticket. Buying one is a move like any other, so the ledger already knows about that. */
  ashore(player: string, at: number) {
    if (this.closed) return;
    this.ashores.set(player, at);
    this.soon();
  }

  private soon() {
    if (!this.writing && !this.retry) void this.flush().catch(() => {});
  }

  private get waiting() {
    return this.pending.length + this.scores.length + this.ashores.size > 0;
  }

  /** Writes down everything so far. */
  async flush(): Promise<void> {
    while (this.writing || this.waiting) {
      this.writing ??= this.writeBatch().finally(() => (this.writing = null));
      await this.writing;
    }
  }

  private async writeBatch() {
    const batch = this.pending.slice(0, MAX_BATCH);
    // Moves that happen together, such as a bet and its payout, are written together.
    await null;
    try {
      if (batch.length > 0) await this.db.query(WRITE, [JSON.stringify(batch)]);
      this.pending.splice(0, batch.length);
      const scores = this.scores.slice(0, MAX_BATCH);
      if (scores.length > 0) {
        await this.db.query(
          `insert into scores (player, game, score, at) select player, game, score, to_timestamp(at / 1000.0)
           from jsonb_to_recordset($1::text::jsonb) as r(player text, game text, score integer, at float8)`, [JSON.stringify(scores)]);
      }
      this.scores.splice(0, scores.length);
      for (const [player, at] of [...this.ashores]) {
        await this.db.query('update players set ashore_at = $2 where id = $1', [player, new Date(at)]);
        if (this.ashores.get(player) === at) this.ashores.delete(player);
      }
      if (this.failures > 0) this.o.log('Chips are being saved again.');
      this.failures = 0;
    } catch (error) {
      this.failures += 1;
      if (this.failures === 1) this.o.log(`Can't save chips: ${error instanceof Error ? error.message : String(error)}. Trying again until it works.`);
      this.retry ??= setTimeout(() => {
        this.retry = null;
        void this.flush().catch(() => {});
      }, Math.min(10_000, this.o.retryMs * 2 ** Math.min(this.failures, 5)));
      throw error;
    }
  }

  /** One at a time, so nobody's chips are read while they are being changed. */
  private alone<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  /** Reads a player's chips and hands them over before anything else can change them. */
  enter(id: string, arrive: (player: SavedPlayer) => void): Promise<void> {
    return this.alone(async () => {
      await this.flush();
      const now = this.o.now();
      const [p] = await this.db.query<{ username: string; chips: number; rescued: number | null; aboard: boolean; prizes: number }>(
        `select username, chips::float8 as chips, (select extract(epoch from max(at))::float8 * 1000 from ledger where player = $1 and reason = 'rescue') as rescued,
           exists (select 1 from ledger where player = $1 and reason = 'ticket' and at > $2 and (players.ashore_at is null or at > players.ashore_at)) as aboard,
           (select coalesce(sum(amount), 0)::float8 from ledger where player = $1 and reason = 'prize' and at >= $3) as prizes
         from players where id = $1`, [id, new Date(now - TICKET_FOR), new Date(dayStart(now))]);
      if (!p) throw new Error(`no player ${id}`);
      arrive({ id, name: p.username, chips: p.chips, rescuedAt: p.rescued ?? 0, aboard: p.aboard, prizesToday: p.prizes });
    });
  }

  /** Counts somebody's commits and adds what is new. The first time, that makes their account. */
  signIn(githubId: number, history: GitHubHistory): Promise<string> {
    const id = `gh-${githubId}`;
    return this.alone(async () => {
      const now = this.o.now();
      const added = await this.db.transaction(async (query) => {
        const made = await query(
          `insert into players (id, github_id, username, joined_github, created_at, seen_at) values ($1, $2, $3, $4, $5, $5)
           on conflict (id) do nothing returning id`, [id, githubId, history.login, new Date(history.createdAt), new Date(now)]);
        const [old] = await query<{ earned: number; to: string | null; count: number }>(
          `select earned::float8 as earned, settled_to::text as "to", settled_count as count from players where id = $1 for update`, [id]);
        const { contributions, counted, settled } = recount(history, old!.to ? { to: old!.to, count: old!.count } : null, now);
        // Chips already given are never taken back, even if GitHub shows less later.
        const earned = Math.max(old!.earned, earnedChips(counted));
        const welcome = made.length > 0 ? ECONOMY.starting.welcomeChips : 0;
        const commits = earned - old!.earned;
        await query(
          `update players set username = $2, contributions = $3, counted = $4, earned = $5, added = $6, settled_to = $7::text::date, settled_count = $8, seen_at = $9 where id = $1`,
          [id, history.login, contributions, counted, earned, welcome + commits, settled.to, settled.count, new Date(now)]);
        await this.give(query, id, [['welcome', welcome], ['commits', commits]], now);
        return welcome + commits;
      });
      if (added > 0) this.credited(id, added);
      return id;
    });
  }

  private async give(query: Query, player: string, gifts: [Reason, number][], at: number) {
    const run = randomUUID();
    const moves: Move[] = gifts.filter(([, amount]) => amount > 0).map(([reason, amount], no) => ({ run, no, at, player, from: HOUSE, to: player, amount, reason, ref: '' }));
    if (moves.length > 0) await query(WRITE, [JSON.stringify(moves)]);
  }

  async account(id: string): Promise<Account | null> {
    const [p] = await this.db.query<Account>(
      `select username, (chips + in_play)::float8 as chips, extract(year from joined_github at time zone 'utc')::int as since,
         contributions, counted, earned::float8 as earned, added::float8 as added from players where id = $1`, [id]);
    return p ?? null;
  }

  /** The boards. Everything on them was worked out here, from the ledger and from games played again. */
  async leaders(): Promise<Leaders> {
    await this.flush();
    const since = weekStart(this.o.now());
    const start = new Date(since);
    const chips = await this.db.query<Leader>('select username as name, (chips + in_play)::float8 as value from players order by value desc, name limit $1', [LONGEST_BOARD]);
    // Chips only join or leave a player's own when the house is on the other side.
    const won = await this.db.query<Leader>(
      `select p.username as name, sum(case when l.from_account = $1 then l.amount when l.to_account = $1 then -l.amount else 0 end)::float8 as value
       from ledger l join players p on p.id = l.player
       where l.at >= $2 and l.reason not in ('welcome', 'commits', 'rescue', 'ticket')
       group by p.id, p.username having sum(case when l.from_account = $1 then l.amount when l.to_account = $1 then -l.amount else 0 end) > 0
       order by value desc, name limit $3`, [HOUSE, start, LONGEST_BOARD]);
    const best = async (game: GameId, from: Date | null) => this.db.query<Leader>(
      `select name, value from (
         select p.username as name, s.score::float8 as value, s.at, row_number() over (partition by s.player order by s.score desc, s.at) as nth
         from scores s join players p on p.id = s.player where s.game = $1 and ($2::timestamptz is null or s.at >= $2::timestamptz)
       ) as tries where nth = 1 order by value desc, at limit $3`, [game, from, LONGEST_BOARD]);
    const arcade = {} as Leaders['arcade'];
    for (const game of GAMES) arcade[game] = { week: await best(game, start), ever: await best(game, null) };
    return { since: start.toISOString(), chips, won, arcade };
  }

  /** Starts a session and returns its secret. Only a hash is stored, so a leaked database signs nobody in. */
  async startSession(player: string): Promise<{ token: string; seconds: number }> {
    const token = randomBytes(32).toString('base64url');
    await this.db.query('insert into sessions (token_hash, player, expires_at) values ($1, $2, $3)', [hash(token), player, new Date(this.o.now() + SESSION_DAYS * DAY)]);
    return { token, seconds: SESSION_DAYS * 86_400 };
  }

  async playerFor(token: string | undefined): Promise<string | null> {
    if (!token || token.length > 100) return null;
    const [s] = await this.db.query<{ player: string }>('select player from sessions where token_hash = $1 and expires_at > $2', [hash(token), new Date(this.o.now())]);
    return s?.player ?? null;
  }

  async endSession(token: string) {
    await this.db.query('delete from sessions where token_hash = $1', [hash(token)]);
  }

  /** A server that stopped in the middle of a hand left bets on the tables. They go back to their owners. */
  private async returnBets() {
    const open = await this.db.query<{ player: string; from: string; amount: number }>(
      `select player, account as "from", sum(amount)::float8 as amount from (
         select player, to_account as account, amount from ledger where to_account like 'table:%' and player in (select id from players where in_play > 0)
         union all
         select player, from_account, -amount from ledger where from_account like 'table:%' and player in (select id from players where in_play > 0)
       ) as moves group by player, account having sum(amount) > 0`);
    if (open.length === 0) return;
    const run = randomUUID();
    const at = this.o.now();
    await this.db.query(WRITE, [JSON.stringify(open.map((b, no): Move => ({ run, no, at, player: b.player, from: b.from, to: b.player, amount: b.amount, reason: 'betBack', ref: 'restart' })))]);
    this.o.log(`Returned ${open.length} bets left on the tables.`);
  }

  async close() {
    await this.flush().catch(() => this.o.log(`${this.pending.length} chip moves could not be saved.`));
    this.closed = true;
    if (this.retry) clearTimeout(this.retry);
    await this.db.close();
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
