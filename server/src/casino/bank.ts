export type Reason = 'practice' | 'botStake' | 'refill' | 'bet' | 'betBack' | 'win' | 'spin' | 'slotWin' | 'left' | 'buyIn' | 'cashOut' | 'potLost' | 'potWon' | 'welcome' | 'commits' | 'rescue' | 'play' | 'prize' | 'ticket';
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
  /** Accounts that outlive the server. */
  private readonly saved = new Set<string>();

  /** `record` is handed every move that concerns a saved account, and whose it is. */
  constructor(private readonly now: () => number = Date.now, private readonly record: (entry: Entry, player: string) => void = () => {}) {}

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

  /** Brings in chips that are already written down elsewhere. */
  load(id: string, chips: number) {
    this.open(id);
    this.saved.add(id);
    this.adjust(id, chips);
  }

  /** Puts a saved account away. Its chips stay its own. */
  release(id: string) {
    this.adjust(id, -this.balance(id));
    this.saved.delete(id);
    this.balances.delete(id);
  }

  /** Matches a change to a saved account that has already been written down. */
  adjust(id: string, chips: number) {
    const next = this.balance(id) + chips;
    if (!this.saved.has(id) || !Number.isSafeInteger(next) || next < 0) throw new Error(`cannot adjust ${id} by ${chips}`);
    this.balances.set(id, next);
    this.balances.set(HOUSE, this.balance(HOUSE) - chips);
  }

  balance(id: string): number {
    const chips = this.balances.get(id);
    if (chips === undefined) throw new Error(`no account ${id}`);
    return chips;
  }

  /**
   * Moves chips, or returns false and changes nothing if there aren't enough. `owner` says whose
   * chips they are when neither side is a player, as when a lost bet goes from the table to the house.
   */
  move(from: string, to: string, amount: number, reason: Reason, ref: string, owner?: string): boolean {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`cannot move ${amount} chips`);
    if (from === to) throw new Error('cannot move chips to the same account');
    const [a, b] = [this.balance(from), this.balance(to)];
    if (from !== HOUSE && a < amount) return false;
    this.balances.set(from, a - amount);
    this.balances.set(to, b + amount);
    const entry: Entry = { no: (this.count += 1), at: this.now(), from, to, amount, reason, ref };
    this.ledger.push(entry);
    const player = [owner, from, to].find((id) => id !== undefined && this.saved.has(id));
    if (player) this.record(entry, player);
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
