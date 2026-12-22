/**
 * Every number that decides what things are worth. Change them here and nowhere else.
 * The server does the sums; the client only reads this to explain them.
 */
export const ECONOMY = {
  starting: {
    /** Everyone gets this, so somebody new to GitHub can still have fun. */
    welcomeCoins: 1_000,
    /** Contributions beyond this in one day are ignored, so a script pushing all night earns nothing extra. */
    maxPerDay: 10,
    /** What endless activity would approach but never reach. */
    topCoins: 20_000,
    /** Counted contributions that earn half of `topCoins`. Smaller means returns shrink sooner. */
    halfwayAt: 4_000,
  },
  tower: {
    /** Counted contributions that reach the middle of the skyscraper height range. */
    halfwayAt: 3_000,
  },
} as const;
