import { createRng } from '@commit-city/shared';
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

const ID = 'demo-app';
const SECRET = 'demo-secret';
/** What the server needs to sign people in here instead of on GitHub. */
export const fakeSignIn = (url: string) => ({ clientId: ID, clientSecret: SECRET, web: url, api: url, graphql: url });

type Person = { login: string; createdAt: string; day: (date: Date, roll: () => number) => number };

const weekday = (d: Date) => d.getUTCDay() % 6 !== 0;

/** Made-up people who cover the cases worth looking at. None of them is a real account's history. */
export const PEOPLE: Record<string, Person> = {
  'demo-new': { login: 'demo-new', createdAt: '2026-11-20T10:00:00Z', day: (_, roll) => (roll() < 0.4 ? 2 : 0) },
  'demo-empty': { login: 'demo-empty', createdAt: '2025-03-01T10:00:00Z', day: () => 0 },
  'demo-casual': { login: 'Demo-Casual', createdAt: '2021-06-15T10:00:00Z', day: (d, roll) => (weekday(d) && roll() < 0.25 ? 1 + Math.floor(roll() * 5) : 0) },
  'demo-busy': { login: 'demo-busy', createdAt: '2015-02-01T10:00:00Z', day: (d, roll) => (roll() < (weekday(d) ? 0.7 : 0.15) ? 1 + Math.floor(roll() * 14) : 0) },
  // A script that commits 500 times a day, backdated to before the account existed.
  'demo-bot': { login: 'demo-bot', createdAt: '2024-01-01T10:00:00Z', day: () => 500 },
};

type Grant = { login: string; challenge: string; redirect: string };

/** The page where GitHub would ask for permission. It is plain about being made up. */
const chooser = (address: URL) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Made-up GitHub</title>
<style>body{font:18px/1.5 system-ui,sans-serif;max-width:30rem;margin:12vh auto;padding:0 1.5rem;color:#1c1838;background:#fff3dc}a{display:block;margin:.6rem 0;padding:.7rem 1rem;border:2px solid #1c1838;border-radius:10px;background:#fff;color:inherit;font-weight:650}a:hover{background:#ffe04a}</style>
<h1>Made-up GitHub</h1><p>This stands in for GitHub in the demo. No real account is involved. Who do you want to be?</p>
${[...Object.keys(PEOPLE), 'demo-down'].map((name) => `<a href="${next(address, { as: name })}">${name}</a>`).join('')}<p><a href="${next(address, { as: '' })}">Cancel</a></p><p>To play with your own commits, stop the demo, run <code>npm run setup</code> once, then <code>npm run dev</code>.</p>`;

const next = (address: URL, extra: Record<string, string>) => {
  const to = new URL(address);
  for (const [k, v] of Object.entries(extra)) to.searchParams.set(k, v);
  return `${to.pathname}${to.search}`.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
};

/** Answers the questions the server asks GitHub, in GitHub's format, and can pretend to be in trouble. */
export async function startFakeGitHub(now: () => number = Date.now): Promise<{ url: string; server: Server; requests: string[]; forgotten: string[] }> {
  const requests: string[] = [];
  const forgotten: string[] = [];
  const codes = new Map<string, Grant>();
  const tokens = new Map<string, string>();

  /** The sign-in pages. Returns false for anything else. */
  const signIn = (request: IncomingMessage, response: ServerResponse, body: string): boolean => {
    const address = new URL(request.url ?? '/', 'http://fake');
    const q = address.searchParams;
    const json = (status: number, value: unknown) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(value === null ? undefined : JSON.stringify(value));
      return true;
    };
    if (address.pathname === '/login/oauth/authorize') {
      const redirect = q.get('redirect_uri') ?? '';
      if (q.get('client_id') !== ID || !/^http:\/\/(localhost|127\.0\.0\.1):\d+\/api\/auth\/callback$/.test(redirect) || q.get('code_challenge_method') !== 'S256') return json(400, { error: 'bad request' });
      const as = q.get('as');
      if (as === null) {
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(chooser(address));
        return true;
      }
      const to = new URL(redirect);
      to.searchParams.set('state', q.get('state') ?? '');
      if (as === '') to.searchParams.set('error', 'access_denied');
      else {
        const code = randomBytes(10).toString('hex');
        codes.set(code, { login: as, challenge: q.get('code_challenge') ?? '', redirect });
        to.searchParams.set('code', code);
      }
      response.writeHead(302, { location: to.toString() });
      response.end();
      return true;
    }
    if (address.pathname === '/login/oauth/access_token') {
      const sent = JSON.parse(body) as Record<string, string>;
      const grant = codes.get(sent.code ?? '');
      codes.delete(sent.code ?? '');
      if (sent.client_id !== ID || sent.client_secret !== SECRET) return json(200, { error: 'incorrect_client_credentials' });
      const proven = grant && createHash('sha256').update(sent.code_verifier ?? '').digest('base64url') === grant.challenge && sent.redirect_uri === grant.redirect;
      if (!proven) return json(200, { error: 'bad_verification_code' });
      const token = `visitor-${randomBytes(10).toString('hex')}`;
      tokens.set(token, grant.login);
      return json(200, { access_token: token, token_type: 'bearer', scope: '' });
    }
    if (request.method === 'DELETE' && address.pathname === `/applications/${ID}/token`) {
      const { access_token: token } = JSON.parse(body) as { access_token: string };
      tokens.delete(token);
      forgotten.push(token);
      return json(204, null);
    }
    return false;
  };

  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      try {
        answer(request, response, body);
      } catch {
        // Nothing anybody sends may stop the demo.
        if (!response.headersSent) response.writeHead(400);
        response.end();
      }
    });
  });
  const answer = (request: IncomingMessage, response: ServerResponse, body: string) => {
    if (signIn(request, response, body)) return;
    // Real browsers also ask for things like the tab's icon.
    if (request.method !== 'POST') {
      response.writeHead(404);
      response.end();
      return;
    }
    const { query, variables } = JSON.parse(body) as { query: string; variables: { login?: string } };
    const visitor = tokens.get(request.headers.authorization?.replace('Bearer ', '') ?? '');
    const login = (variables.login ?? visitor ?? '').toLowerCase();
    requests.push(login);
    const send = (status: number, value: unknown, headers: Record<string, string> = {}) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
      response.end(JSON.stringify(value));
    };
    const rateLimit = { remaining: 4900, resetAt: new Date(now() + 3_600_000).toISOString() };

    if (request.headers.authorization !== 'Bearer demo' && !visitor) return send(401, { message: 'Bad credentials' });
    if (login === 'demo-down') return send(502, { message: 'Server Error' });
    if (login === 'demo-limit') return send(200, { errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] }, { 'retry-after': '20' });
    if (login === 'demo-half') return send(200, { data: { user: { login } }, errors: [{ message: 'Something went wrong' }] });
    const person = PEOPLE[login];
    if (!person) {
      return send(200, { data: { user: null, rateLimit }, errors: [{ type: 'NOT_FOUND', path: ['user'], message: `Could not resolve to a User with the login of '${login}'.` }] });
    }

    if (query.includes('viewer')) return send(200, { data: { rateLimit, viewer: { login: person.login, databaseId: 1000 + Object.keys(PEOPLE).indexOf(login) } } });

    const today = new Date(now());
    const joined = login === 'demo-bot' ? 2009 : new Date(person.createdAt).getUTCFullYear();
    if (query.includes('contributionYears')) {
      const contributionYears = Array.from({ length: today.getUTCFullYear() - joined + 1 }, (_, i) => today.getUTCFullYear() - i);
      return send(200, { data: { rateLimit, user: { login: person.login, createdAt: person.createdAt, contributionsCollection: { contributionYears } } } });
    }
    const user: Record<string, unknown> = {};
    for (const [, alias, year] of query.matchAll(/(y(\d{4})): contributionsCollection/g)) {
      const rng = createRng(Number(year));
      const contributionDays = [];
      for (let d = new Date(`${year}-01-01T00:00:00Z`); d.getUTCFullYear() === Number(year) && d <= today; d = new Date(d.getTime() + 86_400_000)) {
        const early = login !== 'demo-bot' && d < new Date(person.createdAt);
        contributionDays.push({ date: d.toISOString().slice(0, 10), contributionCount: early ? 0 : person.day(d, rng.next) });
      }
      const weeks = [];
      for (let i = 0; i < contributionDays.length; i += 7) weeks.push({ contributionDays: contributionDays.slice(i, i + 7) });
      user[alias!] = { contributionCalendar: { weeks } };
    }
    send(200, { data: { rateLimit, user } });
  };
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server, requests, forgotten };
}
