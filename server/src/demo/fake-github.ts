import { createRng } from '@commit-city/shared';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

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

/** Answers the two questions the server asks GitHub, in GitHub's format, and can pretend to be in trouble. */
export async function startFakeGitHub(now: () => number = Date.now): Promise<{ url: string; server: Server; requests: string[] }> {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => (body += chunk.toString()));
    request.on('end', () => {
      const { query, variables } = JSON.parse(body) as { query: string; variables: { login: string } };
      const login = variables.login.toLowerCase();
      requests.push(login);
      const send = (status: number, value: unknown, headers: Record<string, string> = {}) => {
        response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
        response.end(JSON.stringify(value));
      };
      const rateLimit = { remaining: 4900, resetAt: new Date(now() + 3_600_000).toISOString() };

      if (request.headers.authorization !== 'Bearer demo') return send(401, { message: 'Bad credentials' });
      if (login === 'demo-down') return send(502, { message: 'Server Error' });
      if (login === 'demo-limit') return send(200, { errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] }, { 'retry-after': '20' });
      if (login === 'demo-half') return send(200, { data: { user: { login } }, errors: [{ message: 'Something went wrong' }] });
      const person = PEOPLE[login];
      if (!person) {
        return send(200, { data: { user: null, rateLimit }, errors: [{ type: 'NOT_FOUND', path: ['user'], message: `Could not resolve to a User with the login of '${login}'.` }] });
      }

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
    });
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server, requests };
}
