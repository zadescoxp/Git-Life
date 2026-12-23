import { RANKS, SUITS, type Card } from './cards';

const WORDS = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
const many = (rank: number) => (rank === 6 ? 'Sixes' : `${WORDS[rank]}s`);
const rankOf = (card: Card) => (card[0] === 'A' ? 14 : RANKS.indexOf(card[0] as (typeof RANKS)[number]) + 1);

/** The top of the best run of five in a set of ranks, or 0. An ace also counts as a one. */
function run(ranks: number): number {
  const set = ranks & (1 << 14) ? ranks | 2 : ranks;
  for (let top = 14; top >= 5; top--) if (((set >> (top - 4)) & 31) === 31) return top;
  return 0;
}

const pack = (kind: number, ranks: number[]) => ranks.slice(0, 5).reduce((n, r, i) => n | (r << (16 - i * 4)), kind << 20);

/**
 * How good the best five of these cards are. A higher number wins and equal numbers split.
 * The kind of hand is in the top bits, then its ranks in order of importance.
 */
export function rankHand(cards: readonly Card[]): number {
  const count = new Uint8Array(15);
  const suits = [0, 0, 0, 0];
  const inSuit = [0, 0, 0, 0];
  let all = 0;
  for (const c of cards) {
    const r = rankOf(c);
    const s = SUITS.indexOf(c[1] as (typeof SUITS)[number]);
    count[r]! += 1;
    suits[s]! |= 1 << r;
    inSuit[s]! += 1;
    all |= 1 << r;
  }
  const flush = inSuit.findIndex((n) => n >= 5);
  if (flush >= 0) {
    const top = run(suits[flush]!);
    if (top) return pack(8, [top]);
  }
  const of = (n: number) => {
    const list: number[] = [];
    for (let r = 14; r >= 2; r--) if (count[r]! === n) list.push(r);
    return list;
  };
  const [fours, threes, twos] = [of(4), of(3), of(2)];
  const rest = (...used: number[]) => {
    const list: number[] = [];
    for (let r = 14; r >= 2; r--) if (count[r]! > 0 && !used.includes(r)) list.push(r);
    return list;
  };
  if (fours.length > 0) return pack(7, [fours[0]!, ...rest(fours[0]!).slice(0, 1)]);
  const pair = Math.max(threes[1] ?? 0, twos[0] ?? 0);
  if (threes.length > 0 && pair > 0) return pack(6, [threes[0]!, pair]);
  if (flush >= 0) {
    const list: number[] = [];
    for (let r = 14; r >= 2; r--) if (suits[flush]! & (1 << r)) list.push(r);
    return pack(5, list);
  }
  const top = run(all);
  if (top) return pack(4, [top]);
  if (threes.length > 0) return pack(3, [threes[0]!, ...rest(threes[0]!).slice(0, 2)]);
  if (twos.length > 1) return pack(2, [twos[0]!, twos[1]!, ...rest(twos[0]!, twos[1]!).slice(0, 1)]);
  if (twos.length > 0) return pack(1, [twos[0]!, ...rest(twos[0]!).slice(0, 3)]);
  return pack(0, rest());
}

/** What people call it. */
export function nameHand(score: number): string {
  const [a, b] = [(score >> 16) & 15, (score >> 12) & 15];
  switch (score >> 20) {
    case 8: return a === 14 ? 'Royal flush' : `Straight flush, ${WORDS[a]} high`;
    case 7: return `Four ${many(a)}`;
    case 6: return `Full house, ${many(a)} over ${many(b)}`;
    case 5: return `Flush, ${WORDS[a]} high`;
    case 4: return `Straight, ${WORDS[a]} high`;
    case 3: return `Three ${many(a)}`;
    case 2: return `Two pair, ${many(a)} and ${many(b)}`;
    case 1: return `Pair of ${many(a)}`;
    default: return `${WORDS[a]} high`;
  }
}

/** Every kind of hand, best first, for explaining the game. */
export const HAND_KINDS = ['Straight flush', 'Four of a kind', 'Full house', 'Flush', 'Straight', 'Three of a kind', 'Two pair', 'Pair', 'High card'] as const;
