/** Puts values into the text of a .env file. Every other line stays as it was. */
export function withSettings(text: string, values: Record<string, string>): string {
  const lines = text.replace(/\s+$/, '').split('\n');
  if (lines[0] === '') lines.length = 0;
  for (const [name, value] of Object.entries(values)) {
    const mine = (line: string) => new RegExp(`^\\s*(export\\s+)?${name}\\s*=`).test(line);
    const first = lines.findIndex(mine);
    if (first < 0) lines.push(`${name}=${value}`);
    // The last of two lines would win, so only one may stay.
    else lines.splice(0, lines.length, ...lines.flatMap((line, i) => (i === first ? [`${name}=${value}`] : mine(line) ? [] : [line])));
  }
  return `${lines.join('\n')}\n`;
}

/** What is wrong with something pasted as a Client ID, or null. */
export function idProblem(id: string): string | null {
  if (id === '') return 'Nothing was pasted.';
  if (/^[0-9a-f]{40}$/.test(id)) return 'That looks like the client secret. The Client ID is the shorter one above it.';
  if (/^gh[a-z]_|^github_pat_/.test(id)) return "That's an access token. This needs the Client ID of an OAuth App.";
  return /^[\w.-]{10,60}$/.test(id) ? null : "That doesn't look like a Client ID. It is about 20 letters and numbers.";
}

/** What is wrong with something pasted as a client secret, or null. */
export function secretProblem(secret: string, id: string): string | null {
  if (secret === '') return 'Nothing was pasted.';
  if (secret === id) return "That's the Client ID again. The secret appears after you choose Generate a new client secret.";
  if (/^gh[a-z]_|^github_pat_/.test(secret)) return "That's an access token. This needs the client secret of the OAuth App.";
  if (/^\*/.test(secret)) return 'GitHub only shows a secret in full once. Generate a new one and copy it straight away.';
  return /^[\w-]{20,100}$/.test(secret) ? null : "That doesn't look like a client secret. It is about 40 letters and numbers.";
}

/**
 * Asks GitHub whether an ID and a secret belong together, by offering a sign-in code that can't be right.
 * GitHub looks at the ID and secret first. Any answer we don't know counts as "unknown", never as wrong.
 */
export async function checkKeys(clientId: string, clientSecret: string, web = 'https://github.com'): Promise<'good' | 'wrong' | 'unknown'> {
  try {
    const response = await fetch(new URL('/login/oauth/access_token', web), {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'commit-city' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: 'setup-check' }),
      signal: AbortSignal.timeout(10_000),
    });
    const { error } = (await response.json()) as { error?: unknown };
    if (error === 'bad_verification_code') return 'good';
    return error === 'incorrect_client_credentials' ? 'wrong' : 'unknown';
  } catch {
    return 'unknown';
  }
}
