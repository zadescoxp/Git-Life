import { createApp } from '../app';
import { GitHub } from '../github';
import { PEOPLE, startFakeGitHub } from './fake-github';

/** The real server talking to a made-up GitHub, for playing without a token. */
const fake = await startFakeGitHub();
const app = await createApp({ source: new GitHub({ token: 'demo', url: fake.url }), log: true });
await app.listen({ port: Number(process.env.PORT ?? 8787), host: '127.0.0.1' });
console.log(`Made-up GitHub is on. Names to try: ${Object.keys(PEOPLE).join(', ')}, demo-limit, demo-down.`);
