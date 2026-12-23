import { cardValue, type Action, type Card, type PublicHand } from '@commit-city/shared';

/** The textbook play for these rules, from what everyone at the table can see. */
export function basicStrategy(hand: Pick<PublicHand, 'cards' | 'total' | 'soft'>, up: Card, options: readonly Action[]): Action {
  const d = cardValue(up);
  const { total, soft, cards } = hand;
  const double = (otherwise: Action): Action => (options.includes('double') ? 'double' : otherwise);

  if (options.includes('split')) {
    const v = cardValue(cards[0]!);
    const split = v === 11 || v === 8
      || (v === 9 && d !== 7 && d < 10)
      || (v === 7 && d <= 7)
      || (v === 6 && d <= 6)
      || (v === 4 && (d === 5 || d === 6))
      || ((v === 2 || v === 3) && d <= 7);
    if (split) return 'split';
  }
  if (soft) {
    if (total >= 19) return 'stand';
    if (total === 18) return d >= 3 && d <= 6 ? double('stand') : d >= 9 ? 'hit' : 'stand';
    const from = total === 17 ? 3 : total >= 15 ? 4 : 5;
    return d >= from && d <= 6 ? double('hit') : 'hit';
  }
  if (total >= 17) return 'stand';
  if (total >= 13) return d <= 6 ? 'stand' : 'hit';
  if (total === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
  if (total === 11) return d <= 10 ? double('hit') : 'hit';
  if (total === 10) return d <= 9 ? double('hit') : 'hit';
  if (total === 9) return d >= 3 && d <= 6 ? double('hit') : 'hit';
  return 'hit';
}
