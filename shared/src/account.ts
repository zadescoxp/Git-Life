import type { LookupErrorCode } from './preview';

/** What signed-in players are told about themselves. */
export type Account = {
  username: string;
  chips: number;
  /** Year they joined GitHub. */
  since: number;
  /** Everything GitHub shows for them, all years, when it was last counted. */
  contributions: number;
  /** What is left after the daily limit. */
  counted: number;
  /** Chips all their commits have earned so far, without the welcome chips. */
  earned: number;
  /** Chips the latest count added, welcome chips included. */
  added: number;
};

export type Me = {
  /** Whether this server can sign people in at all. */
  signIn: boolean;
  account: Account | null;
};

/** Why signing in didn't work. The server puts one of these in the address when it sends you back. */
export type SignInError = LookupErrorCode | 'cancelled' | 'expired' | 'server';
