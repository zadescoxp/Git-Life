import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { checkKeys, idProblem, secretProblem, withSettings } from './settings';

/** `npm run setup`: connects the game to GitHub, so that people sign in with their real accounts. */
const inside = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const file = process.env.COMMIT_CITY_ENV_FILE ?? inside('../../.env');
const [ID, SECRET] = ['COMMIT_CITY_GITHUB_CLIENT_ID', 'COMMIT_CITY_GITHUB_CLIENT_SECRET'];
const home = 'http://localhost:5173';
const callback = `${home}/api/auth/callback`;
const form = new URL('https://github.com/settings/applications/new');
for (const [key, value] of Object.entries({ name: 'Commit Casino', url: home, callback_url: callback })) form.searchParams.set(`oauth_application[${key}]`, value);

const say = (text = '') => process.stdout.write(`${text}\n`);

// What is typed is only shown when it isn't secret.
let shown = true;
const screen = new Writable({
  write(chunk, _, done) {
    if (shown) process.stdout.write(chunk as Buffer);
    done();
  },
});
const lines = createInterface({ input: process.stdin, output: screen, terminal: process.stdin.isTTY === true, historySize: 0 });
const waiting: string[] = [];
let answer: ((line: string) => void) | null = null;
lines.on('line', (line) => {
  if (!answer) waiting.push(line);
  else {
    const give = answer;
    answer = null;
    give(line);
  }
});
let done = false;
lines.on('close', () => {
  if (done) return;
  say('\nStopped. Nothing was changed.');
  process.exit(1);
});
async function ask(question: string, secret = false): Promise<string> {
  shown = true;
  lines.setPrompt(question);
  if (process.stdin.isTTY) lines.prompt();
  else process.stdout.write(question);
  shown = !secret;
  const line = waiting.shift() ?? (await new Promise<string>((give) => (answer = give)));
  if (secret) say();
  shown = true;
  return line.trim();
}
async function askFor(question: string, problem: (value: string) => string | null, secret = false): Promise<string> {
  for (;;) {
    const value = await ask(question, secret);
    const wrong = problem(value);
    if (!wrong) return value;
    say(`  ${wrong}\n`);
  }
}

const before = existsSync(file) ? readFileSync(file, 'utf8') : null;
const now = parseEnv(before ?? '');

say('\nConnect Commit Casino to GitHub\n');
if (now[ID] && now[SECRET]) {
  const again = await ask('It is connected already. Connect it to a different GitHub app? (y/N) ');
  if (!/^y/i.test(again)) {
    done = true;
    lines.close();
    say('\nLeft as it was. Start the game with: npm run dev\n');
    process.exit(0);
  }
  say();
}
say('1. Open this page while you are signed in to GitHub:\n');
say(`   ${form}\n`);
say('2. Check that the form says this, and fill in what is missing:\n');
say('   Application name            Commit Casino (or any name you like)');
say(`   Homepage URL                ${home}`);
say(`   Authorization callback URL  ${callback}\n`);
say('3. Choose Register application. The next page shows the Client ID.\n');
for (;;) {
  const id = await askFor('   Paste the Client ID: ', idProblem);
  say('\n4. On the same page, choose Generate a new client secret, and copy it.\n');
  const secret = await askFor("   Paste the client secret (it won't show here): ", (value) => secretProblem(value, id), true);
  say('\nAsking GitHub whether they belong together.');
  const found = await checkKeys(id, secret, process.env.COMMIT_CITY_GITHUB_WEB);
  if (found === 'wrong') {
    say("GitHub says that ID and secret don't match. Copy them both again.\n");
    continue;
  }
  const example = inside('../../.env.example');
  const text = withSettings(before ?? (existsSync(example) ? readFileSync(example, 'utf8') : ''), { [ID]: id, [SECRET]: secret });
  // Written next to it and then swapped, so stopping halfway can't leave half a file.
  writeFileSync(`${file}.new`, text, { mode: 0o600 });
  chmodSync(`${file}.new`, 0o600);
  renameSync(`${file}.new`, file);
  done = true;
  lines.close();
  say(found === 'good' ? 'They do.' : "GitHub didn't give a clear answer, so this wasn't checked. Signing in will show whether it works.");
  say('\nSaved in the file .env, which Git ignores. Never share that file.\n');
  say('Start the game with:  npm run dev');
  say(`Then open:            ${home}\n`);
  say('Choose Sign in with GitHub. npm run demo still uses made-up accounts.\n');
  break;
}
