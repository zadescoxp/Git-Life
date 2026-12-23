import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { fakeSignIn, startFakeGitHub } from './demo/fake-github';
import { checkKeys, idProblem, secretProblem, withSettings } from './settings';

describe('npm run setup', () => {
  it('changes only its own lines of .env', () => {
    const before = '# mine\nPORT=9000\nA=old\n\n#A=note\nDATABASE_URL=postgres://x\nA=older\n';
    expect(withSettings(before, { A: 'new', B: 'two' })).toBe('# mine\nPORT=9000\nA=new\n\n#A=note\nDATABASE_URL=postgres://x\nB=two\n');
    expect(withSettings('', { A: '1' })).toBe('A=1\n');
    // A dollar sign in a value is only a dollar sign.
    expect(withSettings('A=1', { A: '$&$1' })).toBe('A=$&$1\n');
  });

  it('notices the usual mix-ups when pasting', () => {
    expect(idProblem('Ov23liAbCdEf12345678')).toBeNull();
    expect(idProblem('0123456789abcdef0123')).toBeNull();
    expect(idProblem('a'.repeat(40))).toContain('client secret');
    expect(idProblem('ghp_0123456789')).toContain('access token');
    for (const bad of ['', 'Client ID', 'https://github.com']) expect(idProblem(bad)).not.toBeNull();
    expect(secretProblem('a'.repeat(40), 'x')).toBeNull();
    expect(secretProblem('*****12345678', 'x')).toContain('once');
    expect(secretProblem('Ov23liAbCdEf12345678', 'Ov23liAbCdEf12345678')).toContain('Client ID again');
  });

  it('asks GitHub whether the two belong together, and never calls them wrong without being told so', async () => {
    const fake = await startFakeGitHub();
    const keys = fakeSignIn(fake.url);
    expect(await checkKeys(keys.clientId, keys.clientSecret, fake.url)).toBe('good');
    expect(await checkKeys(keys.clientId, 'nope', fake.url)).toBe('wrong');
    fake.server.close();
    expect(await checkKeys(keys.clientId, keys.clientSecret, 'http://127.0.0.1:1')).toBe('unknown');
  });

  it('writes the file, keeps what was there and never shows the secret', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'casino-setup-'));
    const file = join(folder, '.env');
    writeFileSync(file, 'PORT=9000\nCOMMIT_CITY_GITHUB_CLIENT_ID=\n');
    const secret = 'f00d'.repeat(10);
    const answers = ['not an id', 'Ov23liAbCdEf12345678', secret];
    const run = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(new URL('setup.ts', import.meta.url))], { env: { ...process.env, COMMIT_CITY_ENV_FILE: file, COMMIT_CITY_GITHUB_WEB: 'http://127.0.0.1:1' } });
    let said = '';
    run.stderr.on('data', (d: Buffer) => (said += d.toString()));
    run.stdout.on('data', (d: Buffer) => (said += d.toString()));
    for (const a of answers) run.stdin.write(`${a}\n`);
    expect(await new Promise((r) => run.on('exit', r)), said).toBe(0);
    expect(parseEnv(readFileSync(file, 'utf8'))).toEqual({ PORT: '9000', COMMIT_CITY_GITHUB_CLIENT_ID: 'Ov23liAbCdEf12345678', COMMIT_CITY_GITHUB_CLIENT_SECRET: secret });
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(said).not.toContain(secret);
    expect(said).toContain("wasn't checked");
    rmSync(folder, { recursive: true });
  });
});
