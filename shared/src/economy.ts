/**
 * How a GitHub history turns into chips. Change the numbers here and nowhere else.
 * The server does the sums; the client only reads this to explain them. The rules of the games are
 * in `casino.ts`.
 */
export const ECONOMY = {
  starting: {
    /** Everyone gets this, so somebody new to GitHub can still have fun. */
    welcomeChips: 1_000,
    /** Contributions beyond this in one day are ignored, so a script pushing all night earns nothing extra. */
    maxPerDay: 10,
    /** What endless activity would approach but never reach. */
    topChips: 20_000,
    /** Counted contributions that earn half of `topChips`. Smaller means returns shrink sooner. */
    halfwayAt: 4_000,
  },
  /**
   * Once you have signed in, only recent days can still grow. Commits dated further back than this
   * before your last visit add nothing, so nobody can fill in old years afterwards.
   */
  lateDays: 30,
  /** Saved chips all gone? The house helps out with this much, this often. */
  rescue: { chips: 200, hours: 24 },
} as const;
