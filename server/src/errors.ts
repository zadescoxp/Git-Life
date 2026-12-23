import type { LookupErrorCode } from '@commit-city/shared';

/** A lookup that failed for a reason the player should be told about. */
export class LookupError extends Error {
  constructor(
    readonly code: LookupErrorCode,
    /** For the server log. Players never see it. */
    detail: string,
    readonly retryAfter?: number,
  ) {
    super(detail);
  }
}

/** Signing in stopped for a reason of its own. */
export class SignInProblem extends Error {
  constructor(readonly code: 'cancelled' | 'expired', detail: string) {
    super(detail);
  }
}

export const STATUS: Record<LookupErrorCode, number> = {
  badName: 400,
  notFound: 404,
  tooMany: 429,
  githubBusy: 503,
  githubDown: 502,
  notSetUp: 503,
};
