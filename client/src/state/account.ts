import type { Account, Me, SignInError } from '@commit-city/shared';
import { create } from 'zustand';

/** Where signing in starts. The server sends the browser on to GitHub. */
export const SIGN_IN = '/api/auth/github';

type AccountState = {
  /** False until the server has said who this is. */
  known: boolean;
  /** Whether this server can sign people in. */
  canSignIn: boolean;
  account: Account | null;
  /** Set when the page has just come back from GitHub. */
  back: 'ok' | SignInError | null;
};

export const useAccount = create<AccountState>(() => ({ known: false, canSignIn: false, account: null, back: null }));

/** Reads how signing in went, takes it out of the address, and asks the server who this is. */
export async function findAccount() {
  const address = new URL(location.href);
  const back = address.searchParams.get('signin') as AccountState['back'];
  if (back) {
    address.searchParams.delete('signin');
    history.replaceState(null, '', address);
    useAccount.setState({ back });
  }
  // In development the game can be up a few seconds before its server.
  for (let wait = 500; wait <= 8_000; wait *= 2) {
    try {
      const response = await fetch('/api/me');
      if (response.ok) {
        const me = (await response.json()) as Me;
        useAccount.setState({ known: true, canSignIn: me.signIn, account: me.account });
        return;
      }
    } catch {
      // Tried again below.
    }
    await new Promise((done) => setTimeout(done, wait));
  }
  useAccount.setState({ known: true });
}

/** Starts over as nobody in particular. */
export async function signOut(): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/out', { method: 'POST' });
    if (response.ok) location.reload();
    return response.ok;
  } catch {
    return false;
  }
}
