export type Reason = 'practice' | 'botStake' | 'refill' | 'bet' | 'betBack' | 'win' | 'spin' | 'slotWin' | 'left';
export type Entry = { no: number; at: number; from: string; to: string; amount: number; reason: Reason; ref: string };

export const HOUSE = 'house';
const KEEP = 20_000;

/**
 * Every chip in the casino. Chips only ever move from one account to another, so nothing can create
 * or destroy them, and each move is written down. Only the house may go below zero.
 */
export class Bank {
  private readonly balances = new Map<string, number>([[HOUSE, 0]]);
  readonly ledger: Entry[] = [];
  private count = 0;

  constructor(private readonly now: () => number = Date.now) {}

  open(id: string) {
    if (this.balances.has(id)) throw new Error(`account ${id} is already open`);
    this.balances.set(id, 0);
  }

  /** Closes an account. Whatever is left goes back to the house. */
  close(id: string) {
    const left = this.balance(id);
    if (left > 0) this.move(id, HOUSE, left, 'left', '');
    this.balances.delete(id);
  }

  balance(id: string): number {
    const chips = this.balances.get(id);
    if (chips === undefined) throw new Error(`no account ${id}`);
    return chips;
  }

  /** Moves chips, or returns false and changes nothing if there aren't enough. */
  move(from: string, to: string, amount: number, reason: Reason, ref: string): boolean {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`cannot move ${amount} chips`);
    if (from === to) throw new Error('cannot move chips to the same account');
    const [a, b] = [this.balance(from), this.balance(to)];
    if (from !== HOUSE && a < amount) return false;
    this.balances.set(from, a - amount);
    this.balances.set(to, b + amount);
    this.ledger.push({ no: (this.count += 1), at: this.now(), from, to, amount, reason, ref });
    if (this.ledger.length > KEEP) this.ledger.splice(0, KEEP / 2);
    return true;
  }

  /** Always zero. Anything else means chips appeared from nowhere. */
  total(): number {
    let sum = 0;
    for (const n of this.balances.values()) sum += n;
    return sum;
  }
}
