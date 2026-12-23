import { randomInt } from 'node:crypto';
import { DECK, type Card } from '@commit-city/shared';

export type CardSource = { draw(): Card; endRound(): void };

/** Decks shuffled together, every order as likely as any other. */
export function shuffled(decks: number, random: (below: number) => number = randomInt): Card[] {
  const cards = Array.from({ length: decks }, () => DECK).flat();
  for (let i = cards.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  return cards;
}

/** Several decks shuffled together with the system's cryptographic random numbers. */
export class Shoe implements CardSource {
  private cards: Card[] = [];

  constructor(private readonly decks: number, private readonly reshuffleAt: number, private readonly random: (below: number) => number = randomInt) {
    this.shuffle();
  }

  get left() {
    return this.cards.length;
  }

  draw(): Card {
    // Cannot happen with a cut card in place, but an empty shoe must never stop a hand.
    if (this.cards.length === 0) this.shuffle();
    return this.cards.pop()!;
  }

  /** Only ever reshuffled between rounds. */
  endRound() {
    if (this.cards.length <= this.decks * DECK.length * (1 - this.reshuffleAt)) this.shuffle();
  }

  private shuffle() {
    this.cards = shuffled(this.decks, this.random);
  }
}
