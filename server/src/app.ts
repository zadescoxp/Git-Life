import { cleanUsername, type Leaders, type LookupFailure } from '@commit-city/shared';
import rateLimit from '@fastify/rate-limit';
import serveFiles from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Accounts } from './accounts';
import { Room } from './casino/room';
import { LookupError, SignInProblem, STATUS } from './errors';
import { Previews, type HistorySource } from './previews';
import { addSignIn, isSignIn, signInFailure, type SignInOptions } from './signin';

export type AppOptions = {
  source: HistorySource;
  /** Saved players and their chips. The app closes it when it closes. */
  accounts: Accounts;
  /** Left out while signing in with GitHub isn't set up. */
  signIn?: SignInOptions;
  publicUrl?: string;
  /** Folder with the built game. Left out in development, where Vite serves it. */
  files?: string;
  /** Lookups one address can make in a minute. */
  lookupsPerMinute?: number;
  /** Turn on only behind a proxy you control. Otherwise players could fake their address. */
  trustProxy?: boolean;
  log?: boolean;
};

export async function createApp({ source, accounts, signIn, publicUrl, files, lookupsPerMinute = 20, trustProxy = false, log = false }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: log ? { level: 'warn' } : false, trustProxy });
  const previews = new Previews(source);

  app.setErrorHandler((error, request, reply) => {
    // Whoever is signing in is looking at the browser's address bar, not at JSON.
    if (isSignIn(request)) {
      const expected = error instanceof SignInProblem || (error instanceof LookupError && error.code === 'tooMany');
      if (!expected) request.log.warn(`Sign-in failed: ${error instanceof Error ? error.message : String(error)}`);
      return reply.redirect(signInFailure(error));
    }
    if (error instanceof LookupError) {
      // Typos are normal. The rest is something whoever runs the server should see.
      if (error.code === 'notSetUp' || error.code === 'githubDown' || error.code === 'githubBusy') request.log.warn(error.message);
      if (error.retryAfter) reply.header('retry-after', error.retryAfter);
      const body: LookupFailure = { error: error.code, retryAfter: error.retryAfter };
      return reply.code(STATUS[error.code]).send(body);
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    return reply.code(status).send({ error: status >= 500 ? 'server' : 'badRequest' });
  });

  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) => new LookupError('tooMany', 'too many lookups from one address', Math.ceil(context.ttl / 1000)),
  });

  app.get<{ Params: { username: string } }>(
    '/api/preview/:username',
    { config: { rateLimit: { max: lookupsPerMinute, timeWindow: 60_000 } } },
    async (request, reply) => {
      const username = cleanUsername(request.params.username);
      if (!username) throw new LookupError('badName', 'not a possible username');
      reply.header('cache-control', 'no-store');
      return previews.get(username);
    },
  );
  await app.register(websocket, { options: { maxPayload: 1024 } });
  const room = new Room(Date.now, accounts);
  accounts.credited = (id, chips) => room.credit(id, chips);
  const visitors = await addSignIn(app, { accounts, options: signIn, publicUrl, signedOut: (id) => room.hangUp(id) });
  // Worked out before the connection opens, so no early message is missed.
  const owners = new WeakMap<object, string | null>();
  app.get('/api/live', {
    websocket: true,
    config: { rateLimit: { max: 40, timeWindow: 60_000 } },
    preValidation: async (request, reply) => {
      // Another site must not be able to play with a visitor's chips.
      if (!visitors.ours(request)) return reply.code(403).send({ error: 'badRequest' });
      owners.set(request, await visitors.player(request));
    },
  }, (socket, request) => {
    const visit = room.connect({
      // Someone whose connection has stalled misses updates instead of filling the server's memory.
      send: (text) => void (socket.readyState === socket.OPEN && socket.bufferedAmount < 1_000_000 && socket.send(text)),
      close: () => socket.close(),
    }, owners.get(request) ?? null);
    socket.on('message', (data, isBinary) => (isBinary ? socket.close() : visit.receive(String(data))));
    socket.on('close', visit.closed);
    socket.on('error', () => socket.close());
  });
  const beats = [setInterval(() => room.tick(), 100), setInterval(() => room.sendMoves(), 80)];
  app.addHook('onClose', async () => {
    beats.forEach(clearInterval);
    await accounts.close();
  });

  // Everyone sees the same boards, so they are only worked out now and then.
  let boards: { at: number; leaders: Promise<Leaders> } | null = null;
  app.get('/api/leaders', { config: { rateLimit: { max: 60, timeWindow: 60_000 } } }, async (_request, reply) => {
    if (!boards || Date.now() - boards.at > 5_000) {
      const mine = { at: Date.now(), leaders: accounts.leaders() };
      boards = mine;
      mine.leaders.catch(() => boards === mine && (boards = null));
    }
    reply.header('cache-control', 'no-store');
    return boards.leaders;
  });

  app.get('/api/health', () => ({ ok: true }));

  if (files) await app.register(serveFiles, { root: files });
  return app;
}
