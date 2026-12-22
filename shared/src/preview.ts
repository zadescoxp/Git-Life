/** What the server says about a GitHub username. Read-only: looking someone up never claims anything. */
export type PlotPreview = {
  /** Spelled the way GitHub spells it. */
  username: string;
  /** Year they joined GitHub. */
  since: number;
  /** Everything GitHub shows for them, all years. */
  contributions: number;
  /** What is left after the daily limit. */
  counted: number;
  coins: { welcome: number; earned: number; total: number };
  /** How many floors their skyscraper would have, for `homeColliders` and the model. */
  towerFloors: number;
};

export const LOOKUP_ERRORS = ['badName', 'notFound', 'tooMany', 'githubBusy', 'githubDown', 'notSetUp'] as const;
export type LookupErrorCode = (typeof LOOKUP_ERRORS)[number];
export type LookupFailure = {
  error: LookupErrorCode;
  /** Seconds until it is worth trying again, when known. */
  retryAfter?: number;
};

/**
 * Accepts a name, an @name or a pasted profile link, and returns the bare name, or null if GitHub
 * could never have an account called that. Company accounts can contain an underscore, and some
 * old accounts end in a hyphen.
 */
export function cleanUsername(typed: string): string | null {
  const name = typed.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[a-z\d][a-z\d_-]{0,38}$/i.test(name) ? name : null;
}
