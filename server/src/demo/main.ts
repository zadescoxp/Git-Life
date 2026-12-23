import { fileURLToPath } from 'node:url';
import { Accounts } from '../accounts';
import { createApp } from '../app';
import { openLocal } from '../db';
import { GitHub } from '../github';
import { fakeSignIn, PEOPLE, startFakeGitHub } from './fake-github';

/** The real server talking to a made-up GitHub, for playing without setting anything up. */
const db = await openLocal(fileURLToPath(new URL('../../data/demo', import.meta.url))).catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
const accounts = await Accounts.open(db, { log: (message) => console.log(message) });
const fake = await startFakeGitHub();
const app = await createApp({ source: new GitHub({ token: 'demo', url: fake.url }), accounts, signIn: fakeSignIn(fake.url), log: true });
let closing = false;
const close = () => {
  if (closing) return;
  closing = true;
  void app.close().then(() => process.exit(0));
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, close);
await app.listen({ port: Number(process.env.PORT ?? 8787), host: '127.0.0.1' });
console.log(`Made-up GitHub is on. Names to try: ${Object.keys(PEOPLE).join(', ')}, demo-limit, demo-down.`);
console.log('To play as yourself instead, run npm run setup once, then npm run dev.');
