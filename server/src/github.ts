import { LookupError } from './errors';

export type GitHubHistory = {
  login: string;
  createdAt: string;
  /** Contributions by date, such as "2024-12-25". Days with none are left out. */
  days: Map<string, number>;
};

export type GitHubOptions = {
  token: string | undefined;
  url?: string;
  timeoutMs?: number;
  now?: () => number;
};

/** GitHub only answers for a year at a time, so several years go in each request. */
const YEARS_PER_REQUEST = 4;
/** Stop asking while this much of the hourly allowance is left, so a lookup never stops halfway. */
const RESERVE = 50;

type Calendar = { contributionCalendar: { weeks: { contributionDays: { date: string; contributionCount: number }[] }[] } };
type Limit = { remaining: number; resetAt: string };
type Reply = {
  data?: { user?: Record<string, unknown> | null; viewer?: Record<string, unknown> | null; rateLimit?: Limit | null } | null;
  errors?: { type?: string; message?: string }[];
};

const VIEWER = `query {
  rateLimit { remaining resetAt }
  viewer { login databaseId }
}`;

const ABOUT = `query($login: String!) {
  rateLimit { remaining resetAt }
  user(login: $login) { login createdAt contributionsCollection { contributionYears } }
}`;

const calendars = (years: readonly number[]) => `query($login: String!) {
  rateLimit { remaining resetAt }
  user(login: $login) {
    ${years.map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }`).join('\n    ')}
  }
}`;

/** Reads public contribution history with one token: the server's own, or that of somebody signing in. */
export class GitHub {
  private readonly url: string;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  /** Set when GitHub says to stop; no request goes out until then. */
  private waitUntil = 0;

  constructor(private readonly options: GitHubOptions) {
    this.url = options.url ?? 'https://api.github.com/graphql';
    this.timeoutMs = options.timeoutMs ?? 12_000;
    this.now = options.now ?? Date.now;
  }

  /** Whose token this is. The number stays the same if they change their username. */
  async viewer(): Promise<{ id: number; login: string }> {
    const { databaseId, login } = await this.ask(VIEWER, null);
    if (!Number.isSafeInteger(databaseId) || typeof login !== 'string') throw new LookupError('githubDown', 'the answer did not say who this is');
    return { id: databaseId as number, login };
  }

  async history(login: string): Promise<GitHubHistory> {
    const about = await this.ask(ABOUT, login);
    const createdAt = String(about.createdAt);
    const { contributionYears } = about.contributionsCollection as { contributionYears: number[] };
    // Backdated commits can add years from before the account existed. The first day of an account
    // can fall in the year before, depending on the time zone.
    const joined = new Date(Date.parse(createdAt) - 86_400_000).getUTCFullYear();
    const years = contributionYears.filter((y) => Number.isInteger(y) && y >= joined && y <= new Date(this.now()).getUTCFullYear() + 1);

    const days = new Map<string, number>();
    for (let i = 0; i < years.length; i += YEARS_PER_REQUEST) {
      const user = await this.ask(calendars(years.slice(i, i + YEARS_PER_REQUEST)), login);
      for (const year of Object.values(user) as Calendar[]) {
        for (const week of year.contributionCalendar.weeks) {
          for (const day of week.contributionDays) if (day.contributionCount > 0) days.set(day.date, day.contributionCount);
        }
      }
    }
    return { login: String(about.login), createdAt, days };
  }

  /** One request, with one more try if GitHub stumbles. */
  private async ask(query: string, login: string | null): Promise<Record<string, unknown>> {
    try {
      return await this.send(query, login);
    } catch (error) {
      if (!(error instanceof LookupError) || error.code !== 'githubDown') throw error;
      return this.send(query, login);
    }
  }

  private async send(query: string, login: string | null): Promise<Record<string, unknown>> {
    if (!this.options.token) throw new LookupError('notSetUp', 'COMMIT_CITY_GITHUB_TOKEN is not set');
    const wait = this.waitUntil - this.now();
    if (wait > 0) throw new LookupError('githubBusy', 'waiting for the GitHub limit to reset', Math.ceil(wait / 1000));

    let response: Response;
    let reply: Reply;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.options.token}`, 'content-type': 'application/json', 'user-agent': 'commit-city' },
        body: JSON.stringify({ query, variables: login === null ? {} : { login } }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const text = await response.text();
      reply = response.headers.get('content-type')?.includes('json') ? (JSON.parse(text) as Reply) : {};
    } catch (error) {
      throw new LookupError('githubDown', `no usable answer: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (response.status === 401) throw new LookupError('notSetUp', 'GitHub rejected the token');
    const limited = reply.errors?.some((e) => e.type === 'RATE_LIMITED' || e.type === 'RATE_LIMIT');
    if (limited || response.status === 429 || (response.status === 403 && isLimit(response.headers))) throw this.pause(response.headers);
    if (response.status === 403) throw new LookupError('notSetUp', 'GitHub refused the token (403)');
    if (!response.ok) throw new LookupError('githubDown', `GitHub answered ${response.status}`);

    const limit = reply.data?.rateLimit;
    if (limit && limit.remaining < RESERVE) this.waitUntil = Date.parse(limit.resetAt);
    if (reply.errors?.some((e) => e.type === 'NOT_FOUND')) throw new LookupError('notFound', `no user called ${login}`);
    // GitHub can return half an answer with an error. Chips must never be based on that.
    if (reply.errors?.length) throw new LookupError('githubDown', reply.errors.map((e) => e.message).join('; '));
    const person = login === null ? reply.data?.viewer : reply.data?.user;
    if (person === null) throw new LookupError('notFound', `no user called ${login}`);
    if (!person) throw new LookupError('githubDown', 'the answer had no user in it');
    return person;
  }

  private pause(headers: Headers): LookupError {
    const after = Number(headers.get('retry-after'));
    const reset = Number(headers.get('x-ratelimit-reset')) * 1000 - this.now();
    const ms = after > 0 ? after * 1000 : headers.get('x-ratelimit-remaining') === '0' && reset > 0 ? reset : 60_000;
    this.waitUntil = this.now() + ms;
    return new LookupError('githubBusy', 'GitHub rate limit reached', Math.ceil(ms / 1000));
  }
}

const isLimit = (headers: Headers) => headers.has('retry-after') || headers.get('x-ratelimit-remaining') === '0';
