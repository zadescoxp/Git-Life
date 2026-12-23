import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Accounts } from './accounts';
import { createApp } from './app';
import { openLocal, openPostgres } from './db';
import { GitHub } from './github';

const setting = (name: string) => process.env[name]?.trim() || undefined;
const inside = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
// Its own name, so the server never picks up a more powerful token that happens to be in the shell.
const token = setting('COMMIT_CITY_GITHUB_TOKEN');
const [clientId, clientSecret] = [setting('COMMIT_CITY_GITHUB_CLIENT_ID'), setting('COMMIT_CITY_GITHUB_CLIENT_SECRET')];
const publicUrl = setting('PUBLIC_URL');
const database = setting('DATABASE_URL');
const files = inside('../../client/dist');

const stop = (why: unknown): never => {
  console.error(why instanceof Error ? why.message : why);
  process.exit(1);
};
// Losing the database's lock means another server may take over, so this one has to stop.
const db = await (database ? openPostgres(database, (error) => stop(`Lost the database: ${error.message}`)) : openLocal(inside('../data'))).catch(stop);
const accounts = await Accounts.open(db, { log: (message) => console.log(message) });
const app = await createApp({
  source: new GitHub({ token }),
  accounts,
  signIn: clientId && clientSecret ? { clientId, clientSecret } : undefined,
  publicUrl,
  files: existsSync(files) ? files : undefined,
  trustProxy: process.env.TRUST_PROXY === '1',
  log: true,
});
let closing = false;
const close = () => {
  if (closing) return;
  closing = true;
  void app.close().then(() => process.exit(0));
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, close);
await app.listen({ port, host }).catch(async (error: unknown) => {
  await app.close();
  stop(error);
});

console.log(`Commit Casino server: http://${host}:${port}`);
if (!clientId || !clientSecret) console.log('Signing in with GitHub is off. To connect it, stop the game and run: npm run setup');
if (!token) console.log('No GitHub token, so looking up other usernames is off. See "Set up the username lookup" in README.md.');
