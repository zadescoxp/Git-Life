export const SUITS = ['S', 'H', 'D', 'C'] as const;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const;
export type Card = `${(typeof RANKS)[number]}${(typeof SUITS)[number]}`;

export const DECK: readonly Card[] = SUITS.flatMap((s) => RANKS.map((r) => `${r}${s}` as Card));

/** What a card counts for. An ace is 11 here; `handValue` lowers it to 1 when it has to. */
export function cardValue(card: Card): number {
  const rank = card[0]!;
  return rank === 'A' ? 11 : 'TJQK'.includes(rank) ? 10 : Number(rank);
}

/** `soft` means an ace is still counting as 11. */
export function handValue(cards: readonly Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c);
    if (c[0] === 'A') aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}
