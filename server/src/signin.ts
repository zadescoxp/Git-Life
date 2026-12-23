import cookies from '@fastify/cookie';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Me, SignInError } from '@commit-city/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Accounts } from './accounts';
import { LookupError, SignInProblem } from './errors';
import { GitHub } from './github';

export type SignInOptions = {
  /** From the OAuth app's page on GitHub. The secret never leaves the server. */
  clientId: string;
  clientSecret: string;
  web?: string;
  api?: string;
  graphql?: string;
  now?: () => number;
};

const SESSION = 'commit_casino_session';
const ATTEMPT = 'commit_casino_attempt';
const CALLBACK = '/api/auth/callback';
const secret = () => randomBytes(32).toString('base64url');
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

export type SignInRoutes = {
  /** Who this browser belongs to, going by its cookie. */
  player(request: FastifyRequest): Promise<string | null>;
  /** Whether a request comes from the game's own pages. Browsers always say; other sites can't lie. */
  ours(request: FastifyRequest): boolean;
};

export type SignInSetup = {
  accounts: Accounts;
  options: SignInOptions | undefined;
  /** The game's address, such as https://casino.example. Only needed away from localhost. */
  publicUrl: string | undefined;
  signedOut(player: string): void;
};

/** Signing in with GitHub, and staying signed in. */
export async function addSignIn(app: FastifyInstance, { accounts, options, publicUrl, signedOut }: SignInSetup): Promise<SignInRoutes> {
  await app.register(cookies);
  const site = publicUrl ? new URL(publicUrl).origin : null;
  const secure = site?.startsWith('https:') ?? false;
  // Scripts can't read it, and other sites can't send it along with their own requests.
  const cookie = { httpOnly: true, sameSite: 'lax', secure, path: '/api' } as const;
  const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: 60_000 } } });

  /** Without a set address, only a browser on this computer can sign in. Anybody can write a Host header. */
  const home = (request: FastifyRequest): string | null => {
    const { host } = request.headers;
    return site ?? (host && LOCAL.test(host) ? `http://${host}` : null);
  };
  const ready = (request: FastifyRequest) => options !== undefined && home(request) !== null;
  const ours = (request: FastifyRequest) => {
    const { origin, host } = request.headers;
    return origin === undefined || origin === site || (site === null && (origin === `http://${host}` || origin === `https://${host}`));
  };
  const player = (request: FastifyRequest) => accounts.playerFor(request.cookies[SESSION]);

  app.get('/api/me', limit(120), async (request, reply): Promise<Me> => {
    reply.header('cache-control', 'no-store');
    const id = await player(request);
    return { signIn: ready(request), account: id ? await accounts.account(id) : null };
  });

  app.get('/api/auth/github', limit(20), async (request, reply) => {
    const back = home(request);
    if (!options || !back) throw new LookupError('notSetUp', 'signing in with GitHub is not set up');
    const [state, verifier] = [secret(), secret()];
    const to = new URL('/login/oauth/authorize', options.web ?? 'https://github.com');
    // No scope: the game only ever sees what is public.
    to.search = new URLSearchParams({
      client_id: options.clientId, redirect_uri: back + CALLBACK, state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    }).toString();
    return reply
      .setCookie(ATTEMPT, `${state}.${verifier}`, { ...cookie, path: '/api/auth', maxAge: 600 })
      .header('cache-control', 'no-store')
      .redirect(to.toString());
  });

  app.get<{ Querystring: Record<string, unknown> }>(CALLBACK, limit(20), async (request, reply) => {
    const back = home(request);
    if (!options || !back) throw new LookupError('notSetUp', 'signing in with GitHub is not set up');
    const { code, state, error } = request.query;
    const [expected, verifier] = request.cookies[ATTEMPT]?.split('.') ?? [];
    reply.clearCookie(ATTEMPT, { ...cookie, path: '/api/auth' }).header('cache-control', 'no-store').header('referrer-policy', 'no-referrer');
    // The answer has to belong to a sign-in this very browser started.
    if (typeof state !== 'string' || !expected || !verifier || !same(state, expected)) throw new SignInProblem('expired', 'the answer does not match a sign-in started here');
    if (error === 'access_denied') throw new SignInProblem('cancelled', 'cancelled on GitHub');
    if (typeof code !== 'string' || code.length > 200) throw new SignInProblem('expired', `GitHub answered ${String(error).slice(0, 60)}`);

    const token = await exchange(options, code, verifier, back + CALLBACK);
    try {
      const github = new GitHub({ token, url: options.graphql, now: options.now });
      const who = await github.viewer();
      const id = await accounts.signIn(who.id, await github.history(who.login));
      const old = request.cookies[SESSION];
      if (old) await accounts.endSession(old);
      const session = await accounts.startSession(id);
      reply.setCookie(SESSION, session.token, { ...cookie, maxAge: session.seconds });
    } finally {
      // The token has done its job. It is never stored, and GitHub is asked to forget it too.
      void forget(options, token);
    }
    return reply.redirect('/?signin=ok');
  });

  app.post('/api/auth/out', limit(20), async (request, reply) => {
    if (!ours(request)) return reply.code(403).send({ error: 'badRequest' });
    const token = request.cookies[SESSION];
    const id = await player(request);
    if (token) await accounts.endSession(token);
    reply.clearCookie(SESSION, cookie);
    if (id) signedOut(id);
    return { ok: true };
  });

  return { player, ours };
}

/** Where to send somebody whose sign-in didn't work out. */
export function signInFailure(error: unknown): `/?signin=${SignInError}` {
  const code = error instanceof LookupError || error instanceof SignInProblem ? error.code : 'server';
  return `/?signin=${code}`;
}

export const isSignIn = (request: FastifyRequest) => request.method === 'GET' && request.url.startsWith('/api/auth/');

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function exchange(o: SignInOptions, code: string, verifier: string, redirect: string): Promise<string> {
  let reply: { access_token?: unknown; error?: unknown };
  try {
    const response = await fetch(new URL('/login/oauth/access_token', o.web ?? 'https://github.com'), {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'commit-city' },
      body: JSON.stringify({ client_id: o.clientId, client_secret: o.clientSecret, code, code_verifier: verifier, redirect_uri: redirect }),
      signal: AbortSignal.timeout(12_000),
    });
    reply = (await response.json()) as typeof reply;
  } catch (error) {
    throw new LookupError('githubDown', `no usable answer to a sign-in: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof reply.access_token === 'string') return reply.access_token;
  if (reply.error === 'bad_verification_code') throw new SignInProblem('expired', 'the code was used up or too old');
  // Only the kind of error is logged, never the answer itself.
  throw new LookupError(reply.error ? 'notSetUp' : 'githubDown', `GitHub refused the sign-in: ${String(reply.error).slice(0, 60)}`);
}

async function forget(o: SignInOptions, token: string) {
  await fetch(new URL(`/applications/${encodeURIComponent(o.clientId)}/token`, o.api ?? 'https://api.github.com'), {
    method: 'DELETE',
    headers: {
      authorization: `Basic ${Buffer.from(`${o.clientId}:${o.clientSecret}`).toString('base64')}`,
      accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'commit-city',
    },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => {});
}
