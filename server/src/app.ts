import { cleanUsername, type LookupFailure } from '@commit-city/shared';
import rateLimit from '@fastify/rate-limit';
import serveFiles from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import { Room } from './casino/room';
import { LookupError, STATUS } from './errors';
import { Previews, type HistorySource } from './previews';

export type AppOptions = {
  source: HistorySource;
  /** Folder with the built game. Left out in development, where Vite serves it. */
  files?: string;
  /** Lookups one address can make in a minute. */
  lookupsPerMinute?: number;
  /** Turn on only behind a proxy you control. Otherwise players could fake their address. */
  trustProxy?: boolean;
  log?: boolean;
};

export async function createApp({ source, files, lookupsPerMinute = 20, trustProxy = false, log = false }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: log ? { level: 'warn' } : false, trustProxy });
  const previews = new Previews(source);

  app.setErrorHandler((error, request, reply) => {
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
  const room = new Room();
  app.get('/api/live', { websocket: true, config: { rateLimit: { max: 40, timeWindow: 60_000 } } }, (socket) => {
    const visit = room.connect({
      // Someone whose connection has stalled misses updates instead of filling the server's memory.
      send: (text) => void (socket.readyState === socket.OPEN && socket.bufferedAmount < 1_000_000 && socket.send(text)),
      close: () => socket.close(),
    });
    socket.on('message', (data, isBinary) => (isBinary ? socket.close() : visit.receive(String(data))));
    socket.on('close', visit.closed);
    socket.on('error', () => socket.close());
  });
  const beats = [setInterval(() => room.tick(), 100), setInterval(() => room.sendMoves(), 80)];
  app.addHook('onClose', () => beats.forEach(clearInterval));

  app.get('/api/health', () => ({ ok: true }));

  if (files) await app.register(serveFiles, { root: files });
  return app;
}
