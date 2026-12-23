import { randomInt } from 'node:crypto';
import { CASINO, slotLine, slotPays, type Refusal, type SlotSymbol } from '@commit-city/shared';
import { HOUSE, type Bank } from './bank';

const { slots: RULES } = CASINO;
export type Spin = { bet: number; stops: number[]; line: SlotSymbol[]; paid: number };

/** The result is settled here before the reels on screen start to turn. */
export class SlotMachine {
  stops: number[] = RULES.reels.map((reel, i) => (this.id * 7 + i * 5) % reel.length);

  constructor(readonly id: number, private readonly bank: Bank, private readonly random: (below: number) => number = randomInt) {}

  spin(player: string, bet: number): Spin | Refusal {
    if (!(RULES.bets as readonly number[]).includes(bet)) return 'badBet';
    const ref = `slot:${this.id}`;
    if (this.bank.balance(player) < bet) return 'notEnoughChips';
    this.bank.move(player, HOUSE, bet, 'spin', ref);
    this.stops = RULES.reels.map((reel) => this.random(reel.length));
    const line = slotLine(this.stops);
    const paid = slotPays(line) * bet;
    if (paid > 0) this.bank.move(HOUSE, player, paid, 'slotWin', ref);
    return { bet, stops: this.stops, line, paid };
  }
}
