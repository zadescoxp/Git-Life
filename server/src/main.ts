import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { GitHub } from './github';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '127.0.0.1';
// Its own name, so the server never picks up a more powerful token that happens to be in the shell.
const token = process.env.COMMIT_CITY_GITHUB_TOKEN?.trim() || undefined;
const files = fileURLToPath(new URL('../../client/dist', import.meta.url));

const app = await createApp({
  source: new GitHub({ token }),
  files: existsSync(files) ? files : undefined,
  trustProxy: process.env.TRUST_PROXY === '1',
  log: true,
});
await app.listen({ port, host });

console.log(`Commit Casino server: http://${host}:${port}`);
if (!token) console.log('No GitHub token yet, so username lookup is off. See "Set up the GitHub lookup" in README.md.');

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close().then(() => process.exit(0)));
