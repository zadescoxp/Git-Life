import { DECK, rankHand, type Card, type Move, type PublicPoker } from '@commit-city/shared';

/** The share of the pot these two cards win against this many unknown hands, by playing it out many times. */
export function chances(hole: readonly Card[], board: readonly Card[], rivals: number, tries: number, random: () => number = Math.random): number {
  const rest = DECK.filter((c) => !hole.includes(c) && !board.includes(c));
  const need = 5 - board.length;
  let won = 0;
  for (let t = 0; t < tries; t++) {
    // Only the front of the deck has to be shuffled.
    for (let i = 0; i < need + rivals * 2; i++) {
      const j = i + Math.floor(random() * (rest.length - i));
      [rest[i], rest[j]] = [rest[j]!, rest[i]!];
    }
    const shared = [...board, ...rest.slice(0, need)];
    const mine = rankHand([...hole, ...shared]);
    let share = 1;
    for (let r = 0; r < rivals && share > 0; r++) {
      const theirs = rankHand([rest[need + r * 2]!, rest[need + r * 2 + 1]!, ...shared]);
      if (theirs > mine) share = 0;
      else if (theirs === mine) share /= 2;
    }
    won += share;
  }
  return won / tries;
}

/**
 * What a computer player does. It is given its own two cards and what everybody can see, nothing
 * more. `nerve` is how much it likes to bet, and `whim` how often it does something odd.
 */
export function pokerSense(hole: readonly Card[], view: PublicPoker, big: number, { nerve, whim }: { nerve: number; whim: number }, random: () => number = Math.random): { move: Move; to: number } {
  const turn = view.turn!;
  const me = view.seats[turn.seat]!;
  const rivals = view.seats.filter((s, i) => s && i !== turn.seat && s.cards.length > 0).length;
  const luck = (p: number) => random() < p;
  const share = chances(hole, view.board, rivals, 180, random) + (random() - 0.5) * (0.04 + whim * 0.4);
  const fair = 1 / (rivals + 1);
  const price = me.bet + turn.call;

  const raise = (eager: number): { move: Move; to: number } => {
    const wish = price + Math.max(big, (view.pot + turn.call) * eager);
    let to = Math.min(turn.max, Math.max(turn.min, Math.round(wish / 5) * 5));
    // Most of the stack might as well be all of it, but only with a hand to match.
    if (to > turn.max * 0.6) {
      if (share < 0.62) return turn.call === 0 ? { move: 'check', to: 0 } : { move: 'call', to: 0 };
      to = turn.max;
    }
    return { move: 'raise', to };
  };
  const eager = 0.4 + random() * 0.45 + nerve;

  if (turn.call === 0) {
    if (turn.max > 0 && ((share > fair * 1.4 && luck(0.7)) || luck(0.04 + nerve * 0.6))) return raise(eager);
    return { move: 'check', to: 0 };
  }
  const odds = turn.call / (view.pot + turn.call);
  // A big bet usually means a real hand, so it takes more than bare odds to call one.
  const respect = 0.2 * (turn.call / (me.stack + me.bet)) + (turn.call > view.pot * 0.4 ? 0.04 : 0);
  if (turn.max > 0 && share > Math.max(fair * 1.65, odds + respect + 0.08) && luck(0.35 + nerve * 2)) return raise(eager);
  if (share > odds + respect) return { move: 'call', to: 0 };
  if (view.board.length === 0 && price <= big && share > fair * 0.75) return { move: 'call', to: 0 };
  if (turn.call <= view.pot * 0.2 && luck(whim)) return { move: 'call', to: 0 };
  return { move: 'fold', to: 0 };
}
