/**
 * The house rules. The server enforces every one of them; the client reads them only to explain them.
 * Chips are whole numbers and exist only in the game.
 */
export const CASINO = {
  /** Chips lent to someone who has not signed in. They are for practice and are not kept. */
  practiceChips: 500,
  /** Out of chips? The house lends you a fresh stack, but not more often than this. */
  refillMinutes: 3,
  /**
   * What the computer players bring to the table. Each one brings its own amount in this range. At
   * the dearest tables, where that wouldn't last, they bring up to twice what it takes to sit down.
   */
  botChips: { from: 500, to: 1_000 },
  blackjack: {
    decks: 6,
    /** The shoe is reshuffled between rounds once this share of it has been dealt. */
    reshuffleAt: 0.75,
    seats: 5,
    /** Bets go up in these steps, so a 3 to 2 payout is always a whole number of chips. */
    betStep: 10,
    /** Paid on a two-card 21, as a fraction. */
    blackjackPays: [3, 2],
    dealerStandsOn: 17,
    maxHands: 4,
    /** Miss this many rounds in a row and the seat goes to somebody else. */
    idleRounds: 3,
  },
  poker: {
    seats: 6,
    /** The smallest chip on the table. Every bet, buy-in and share of a pot is a multiple of it. */
    chip: 5,
    /** Computer players at each table. They make room when people come. */
    bots: 3,
    /** Let the clock run out this many turns in a row and the seat goes to somebody else. */
    idleTurns: 2,
    /** Seconds. */
    time: { turn: 22, card: 0.22, street: 1.5, runOut: 2.4, showdown: 7, quiet: 3, between: 1.2, buyIn: 60 },
  },
  slots: {
    bets: [5, 10, 25, 50],
    /** Shortest time between two spins by one player. */
    spinSeconds: 2.4,
    /** What is printed on each reel, top to bottom. Every stop is equally likely. */
    reels: [
      ['cane', 'star', 'gift', 'cherry', 'cane', 'bell', 'star', 'gift', 'cane', 'planet', 'star', 'cherry', 'gift', 'cane', 'bell', 'star', 'cane', 'gift', 'seven', 'cane'],
      ['gift', 'cane', 'bell', 'star', 'cane', 'cherry', 'gift', 'star', 'cane', 'seven', 'gift', 'star', 'cane', 'planet', 'star', 'cane', 'bell', 'gift', 'cane', 'cherry'],
      ['star', 'cane', 'gift', 'bell', 'cane', 'star', 'gift', 'cane', 'cherry', 'star', 'cane', 'gift', 'planet', 'cane', 'bell', 'star', 'cane', 'gift', 'cane', 'seven'],
    ],
    /** Three of a kind on the line, in multiples of the bet. */
    pays: { seven: 300, planet: 120, bell: 40, cherry: 30, star: 12, gift: 10, cane: 5 },
    /** Cherries also pay when only one or two show. */
    cherries: [0, 2, 5],
  },
  arcade: {
    /** Chips for one go. */
    price: 10,
    /** The best prize whose score you reached, highest first. */
    prizes: {
      tower: [[800, 80], [500, 50], [320, 30], [200, 15], [110, 5]],
      meteor: [[1_200, 80], [900, 50], [650, 30], [450, 15], [280, 5]],
      claw: [[1_500, 80], [1_100, 50], [800, 30], [550, 15], [350, 5]],
    },
    /** The most one player can win here in a day (UTC), so nobody can set a program to it and get rich. */
    prizesPerDay: 500,
    /** Seconds a game may fall behind the clock before it is stopped. */
    patience: 10,
  },
  cruise: {
    /** Chips to come aboard. The ticket lasts until you go ashore. */
    fare: 500,
    /** Hours a ticket waits for somebody who left without going ashore. */
    ticketHours: 12,
  },
  /** Seconds. */
  time: { bet: 14, turn: 16, settle: 5, dealCard: 0.32, dealerCard: 0.95 },
} as const;

export type SlotSymbol = keyof typeof CASINO.slots.pays;

/** What a line of three symbols pays, in multiples of the bet. */
export function slotPays(line: readonly SlotSymbol[]): number {
  const [a, b, c] = line;
  if (a === b && b === c) return CASINO.slots.pays[a!];
  return CASINO.slots.cherries[line.filter((s) => s === 'cherry').length] ?? 0;
}

/** The three symbols on the line when the reels stop here. */
export const slotLine = (stops: readonly number[]): SlotSymbol[] => CASINO.slots.reels.map((reel, i) => reel[stops[i]! % reel.length]!);
