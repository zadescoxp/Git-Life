import { cleanUsername, ECONOMY } from '@commit-city/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Accounts } from './accounts';
import { createApp } from './app';
import { earnedChips, previewFor } from './chips';
import { startFakeGitHub } from './demo/fake-github';
import { openLocal } from './db';
import { LookupError } from './errors';
import { GitHub, type GitHubHistory } from './github';
import { Previews } from './previews';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const { welcomeChips, maxPerDay, topChips, halfwayAt } = ECONOMY.starting;
const history = (days: Record<string, number>, createdAt = '2024-01-10T00:00:00Z'): GitHubHistory => ({ login: 'someone', createdAt, days: new Map(Object.entries(days)) });

let fake: Awaited<ReturnType<typeof startFakeGitHub>>;
beforeAll(async () => {
  fake = await startFakeGitHub(() => NOW);
});
afterAll(() => {
  fake.server.close();
});
const github = (token: string | undefined = 'demo', url = fake.url) => new GitHub({ token, url, now: () => NOW });
const memory = async () => Accounts.open(await openLocal());
const failure = (p: Promise<unknown>) => p.then(() => 'worked', (e: unknown) => (e instanceof LookupError ? e.code : String(e)));

describe('usernames', () => {
  it('accepts names, @names and pasted links', () => {
    for (const typed of ['octo-cat', ' @octo-cat ', 'https://github.com/octo-cat', 'github.com/octo-cat/repo?tab=x']) expect(cleanUsername(typed)).toBe('octo-cat');
    expect(cleanUsername('ada_company')).toBe('ada_company');
  });
  it('refuses what GitHub could never have', () => {
    for (const typed of ['', '-a', 'two words', 'a"b', 'é', 'x'.repeat(40), '../etc']) expect(cleanUsername(typed)).toBeNull();
  });
});

describe('chips from commits', () => {
  it('gives someone new the welcome chips', () => {
    const p = previewFor(history({}), NOW);
    expect(p).toMatchObject({ contributions: 0, counted: 0, chips: { welcome: welcomeChips, earned: 0, total: welcomeChips } });
  });
  it('limits what one day can count for', () => {
    expect(previewFor(history({ '2025-05-01': 5_000, '2025-05-02': 3 }), NOW)).toMatchObject({ contributions: 5_003, counted: maxPerDay + 3 });
  });
  it('ignores days before the account or in the future', () => {
    expect(previewFor(history({ '2010-05-01': 9, '2024-01-10': 1, '2027-06-01': 9 }), NOW).contributions).toBe(1);
  });
  it('always goes up, in whole chips, by less and less', () => {
    const steps = Array.from({ length: 40 }, (_, i) => earnedChips(i * 1000));
    const gains = steps.slice(1).map((c, i) => c - steps[i]!);
    expect(steps.every(Number.isInteger)).toBe(true);
    expect(gains.every((g) => g > 0)).toBe(true);
    expect(gains.every((g, i) => i === 0 || g <= gains[i - 1]!)).toBe(true);
    expect(earnedChips(halfwayAt)).toBe(topChips / 2);
    expect(earnedChips(1e9)).toBeLessThanOrEqual(topChips);
  });
});

describe('asking GitHub', () => {
  it('adds up every year and uses the real spelling', async () => {
    const h = await github().history('demo-casual');
    expect(h.login).toBe('Demo-Casual');
    expect(new Set([...h.days.keys()].map((d) => d.slice(0, 4)))).toEqual(new Set(['2021', '2022', '2023', '2024', '2025', '2026']));
  });
  it('gives a backdating script no more than its real days', async () => {
    const p = previewFor(await github().history('demo-bot'), NOW);
    const days = Math.round((NOW - Date.parse('2024-01-01T10:00:00Z')) / 86_400_000) + 2;
    expect(p.counted).toBeLessThanOrEqual(days * maxPerDay);
    expect(p.chips.total).toBeLessThan(welcomeChips + topChips * 0.8);
  });
  it('tells each kind of trouble apart', async () => {
    expect(await failure(github().history('nobody-here'))).toBe('notFound');
    expect(await failure(github().history('demo-down'))).toBe('githubDown');
    expect(await failure(github().history('demo-half'))).toBe('githubDown');
    expect(await failure(github('wrong').history('demo-new'))).toBe('notSetUp');
    expect(await failure(github('').history('demo-new'))).toBe('notSetUp');
    expect(await failure(github('demo', 'http://127.0.0.1:9').history('demo-new'))).toBe('githubDown');
  });
  it('stops asking once GitHub says to wait', async () => {
    const g = github();
    expect(await failure(g.history('demo-limit'))).toBe('githubBusy');
    const before = fake.requests.length;
    expect(await failure(g.history('demo-new'))).toBe('githubBusy');
    expect(fake.requests.length).toBe(before);
  });
});

describe('remembering lookups', () => {
  it('asks once for the same name, whatever the capitals', async () => {
    let calls = 0;
    const previews = new Previews({ history: async () => (calls++, history({ '2025-01-01': 4 })) }, () => NOW);
    await Promise.all([previews.get('someone'), previews.get('SomeOne'), previews.get('someone')]);
    await previews.get('SOMEONE');
    expect(calls).toBe(1);
  });
  it('falls back to an old answer when GitHub is down, but not to a made-up one', async () => {
    let time = NOW;
    let down = false;
    const previews = new Previews({
      history: async () => {
        if (down) throw new LookupError('githubDown', 'test');
        return history({ '2025-01-01': 4 });
      },
    }, () => time);
    await previews.get('someone');
    down = true;
    time += 24 * 3_600_000;
    expect((await previews.get('someone')).counted).toBe(4);
    expect(await failure(previews.get('stranger'))).toBe('githubDown');
  });
});

describe('the server', () => {
  it('answers with a preview and never with the token', async () => {
    const app = await createApp({ source: github(), accounts: await memory() });
    const ok = await app.inject('/api/preview/demo-busy');
    expect(ok.statusCode).toBe(200);
    expect(ok.json().chips.total).toBeGreaterThan(welcomeChips);
    expect(ok.body).not.toContain('Bearer');
    const missing = await app.inject('/api/preview/nobody-here');
    expect([missing.statusCode, missing.json().error]).toEqual([404, 'notFound']);
    const bad = await app.inject('/api/preview/two%20words');
    expect([bad.statusCode, bad.json().error]).toEqual([400, 'badName']);
    await app.close();
  });
  it('slows down anyone who asks too often', async () => {
    const app = await createApp({ source: github(), accounts: await memory(), lookupsPerMinute: 2 });
    await app.inject('/api/preview/demo-new');
    await app.inject('/api/preview/demo-new');
    const third = await app.inject('/api/preview/demo-new');
    expect(third.statusCode).toBe(429);
    expect(third.json()).toMatchObject({ error: 'tooMany' });
    expect(third.json().retryAfter).toBeGreaterThan(0);
    await app.close();
  });
});

describe('the boards', () => {
  it('can be read by anyone', async () => {
    const app = await createApp({ source: github(), accounts: await memory() });
    const answer = await app.inject('/api/leaders');
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ chips: [], won: [], arcade: { tower: { week: [], ever: [] } } });
    await app.close();
  });
});

describe('live connection', () => {
  it('lets a browser in over a real socket and hangs up on nonsense', async () => {
    const app = await createApp({ source: { history: () => Promise.reject(new LookupError('notFound', 'x')) }, accounts: await memory() });
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const socket = new WebSocket(`${address.replace('http', 'ws')}/api/live`);
    const next = () => new Promise<Record<string, unknown>>((done) => socket.addEventListener('message', (e) => done(JSON.parse(String(e.data)) as Record<string, unknown>), { once: true }));
    await new Promise((done) => socket.addEventListener('open', done, { once: true }));
    const welcome = next();
    socket.send(JSON.stringify({ t: 'hello', token: null, character: 'orbo' }));
    expect(await welcome).toMatchObject({ t: 'welcome', chips: 500 });
    const closed = new Promise((done) => socket.addEventListener('close', done, { once: true }));
    socket.send('give me chips');
    await closed;
    await app.close();
  });
});
