import type { GameId } from './arcade';
import type { Card } from './cards';
import type { SlotSymbol } from './casino';
import { CHARACTER_IDS, type CharacterId, type PlayerState } from './player';

/** Everything the browser and the server say to each other while playing. */
export const ACTIONS = ['hit', 'stand', 'double', 'split'] as const;
export type Action = (typeof ACTIONS)[number];

export type HandResult = 'blackjack' | 'win' | 'push' | 'lose' | 'bust';
export type PublicHand = { cards: Card[]; bet: number; total: number; soft: boolean; done: boolean; result: HandResult | null; paid: number };
export type PublicSeat = {
  id: string;
  name: string;
  character: CharacterId;
  bot: boolean;
  chips: number;
  bet: number;
  hands: PublicHand[];
};
export type Phase = 'betting' | 'dealing' | 'playing' | 'dealer' | 'settled';
/** What anybody in the room may know about a table. A face-down card is null: its value is never sent. */
export type PublicTable = {
  id: string;
  round: number;
  phase: Phase;
  /** Milliseconds until the phase or the turn runs out. */
  left: number;
  seats: (PublicSeat | null)[];
  dealer: { cards: (Card | null)[]; total: number };
  /** Whose turn it is. `no` goes up with every decision, so a late click cannot count for the next one. */
  turn: { seat: number; hand: number; no: number; options: Action[] } | null;
};

export const MOVES = ['fold', 'check', 'call', 'raise'] as const;
export type Move = (typeof MOVES)[number];
export type PokerPhase = 'waiting' | 'dealing' | 'playing' | 'street' | 'showdown';
export type PublicPokerSeat = {
  id: string;
  name: string;
  character: CharacterId;
  bot: boolean;
  /** Chips on the table that aren't in the pot. */
  stack: number;
  /** Put in since the last shared card. */
  bet: number;
  /** Face-down cards are null. Their owner hears what they are in a message of their own. */
  cards: (Card | null)[];
  folded: boolean;
  /** The last thing they did in this hand. */
  said: string | null;
  won: number;
  /** What they turned over at the end. */
  best: string | null;
};
export type PublicPoker = {
  id: string;
  hand: number;
  phase: PokerPhase;
  /** Milliseconds until the phase or the turn runs out. */
  left: number;
  /** The seat with the dealer button, or -1. */
  button: number;
  seats: (PublicPokerSeat | null)[];
  board: Card[];
  /** Everything put in during this hand. */
  pot: number;
  /** `call` is what it costs to stay in. Raises go from `min` to `max`, counted as the whole bet; both are 0 when there is no raising. */
  turn: { seat: number; no: number; call: number; min: number; max: number } | null;
};

export type PublicPerson = { id: string; name: string; character: CharacterId; bot: boolean; at: PlayerState };
export type PublicMachine = { id: number; player: { id: string; name: string; character: CharacterId; bot: boolean } | null; stops: number[] };

/**
 * An arcade cabinet. With `run`, anybody can follow the game as it is played: the seed, every change
 * of keys so far, and how far it has got.
 */
export type PublicCabinet = {
  id: number;
  player: PublicMachine['player'];
  run: { no: number; seed: number; to: number; log: number[] } | null;
  /** The last game finished here. */
  last: { name: string; score: number; prize: number } | null;
};

export type Refusal =
  | 'tooFar' | 'taken' | 'notSeated' | 'notNow' | 'badBet' | 'notEnoughChips' | 'notYourTurn' | 'notAllowed' | 'tooFast' | 'full' | 'stillHaveChips' | 'rescueLater' | 'notSaving' | 'signInFirst' | 'practiceOnly' | 'badBuyIn';

export type ClientMessage =
  | { t: 'hello'; token: string | null; character: CharacterId }
  | { t: 'character'; character: CharacterId }
  | { t: 'move'; at: PlayerState }
  | { t: 'sit'; table: string; seat: number }
  | { t: 'machine'; machine: number }
  | { t: 'leave' }
  | { t: 'bet'; amount: number }
  | { t: 'act'; no: number; action: Action }
  /** Puts chips on a poker table, in front of you. */
  | { t: 'buyIn'; amount: number }
  | { t: 'play'; no: number; move: Move; to: number }
  | { t: 'spin'; bet: number }
  | { t: 'refill' }
  /** Stands you at an arcade cabinet, and pays for a go on it. */
  | { t: 'cabinet'; cabinet: number }
  | { t: 'start' }
  /** What you pressed, up to a tick of the game. There is no way to send a score. */
  | { t: 'keys'; no: number; to: number; log: number[] }
  /** Buys a ticket at the ship's gate, and gives it up again. */
  | { t: 'board' }
  | { t: 'ashore' };

export type ServerMessage =
  /** `token` is a guest's way back to their practice chips. Signed-in players don't need one. */
  | { t: 'welcome'; id: string; token: string | null; saved: boolean; name: string; chips: number; aboard: boolean; people: PublicPerson[]; tables: PublicTable[]; poker: PublicPoker[]; machines: PublicMachine[]; cabinets: PublicCabinet[] }
  | { t: 'person'; person: PublicPerson }
  | { t: 'gone'; id: string }
  | { t: 'moves'; list: [id: string, x: number, y: number, z: number, yaw: number, speed: number, grounded: 0 | 1][] }
  | { t: 'table'; table: PublicTable }
  | { t: 'poker'; table: PublicPoker }
  /** Your own two cards. Nobody else is ever sent this. */
  | { t: 'hole'; table: string; hand: number; cards: Card[] }
  | { t: 'machine'; machine: PublicMachine }
  | { t: 'chips'; chips: number }
  | { t: 'spun'; machine: number; id: string; bet: number; stops: number[]; line: SlotSymbol[]; paid: number }
  | { t: 'cabinet'; cabinet: PublicCabinet }
  | { t: 'keys'; cabinet: number; no: number; to: number; log: number[] }
  /** A game is over. `capped` means the day's most stood in the way of the whole prize. */
  | { t: 'scored'; cabinet: number; no: number; id: string; game: GameId; score: number; prize: number; capped: boolean }
  /** Whether you hold a ticket. You are on the ship if and only if you do. */
  | { t: 'cruise'; aboard: boolean }
  | { t: 'no'; reason: Refusal }
  | { t: 'elsewhere' };

/** Longest list of keys in one message. More than fast fingers fill in half a second. */
export const MOST_KEYS = 48;

const whole = (v: unknown, from: number, to: number): v is number => Number.isSafeInteger(v) && (v as number) >= from && (v as number) <= to;
const real = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

/** Turns raw text into a message, or null if anything at all about it is off. Extra fields are dropped. */
export function readClientMessage(raw: string): ClientMessage | null {
  if (raw.length > 512) return null;
  let m: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    m = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (m.t) {
    case 'hello':
      if (!oneOf(CHARACTER_IDS, m.character)) return null;
      if (m.token !== null && !(typeof m.token === 'string' && /^[0-9a-f]{64}$/.test(m.token))) return null;
      return { t: 'hello', token: m.token, character: m.character };
    case 'character':
      return oneOf(CHARACTER_IDS, m.character) ? { t: 'character', character: m.character } : null;
    case 'move': {
      const at = m.at as Partial<PlayerState> | null;
      if (typeof at !== 'object' || at === null) return null;
      const { x, y, z, yaw, speed, grounded } = at;
      if (!real(x, 200) || !real(y, 60) || !real(z, 200) || !real(yaw, 1e6) || !real(speed, 20) || typeof grounded !== 'boolean') return null;
      return { t: 'move', at: { x, y, z, yaw, speed, grounded } };
    }
    case 'sit':
      return typeof m.table === 'string' && whole(m.seat, 0, 20) ? { t: 'sit', table: m.table, seat: m.seat } : null;
    case 'machine':
      return whole(m.machine, 0, 1000) ? { t: 'machine', machine: m.machine } : null;
    case 'bet':
      return whole(m.amount, 0, 1e9) ? { t: 'bet', amount: m.amount } : null;
    case 'act':
      return whole(m.no, 0, Number.MAX_SAFE_INTEGER) && oneOf(ACTIONS, m.action) ? { t: 'act', no: m.no, action: m.action } : null;
    case 'buyIn':
      return whole(m.amount, 1, 1e9) ? { t: 'buyIn', amount: m.amount } : null;
    case 'play':
      return whole(m.no, 0, Number.MAX_SAFE_INTEGER) && oneOf(MOVES, m.move) && whole(m.to, 0, 1e9) ? { t: 'play', no: m.no, move: m.move, to: m.to } : null;
    case 'spin':
      return whole(m.bet, 1, 1e9) ? { t: 'spin', bet: m.bet } : null;
    case 'cabinet':
      return whole(m.cabinet, 0, 1000) ? { t: 'cabinet', cabinet: m.cabinet } : null;
    case 'keys': {
      const { no, to, log } = m;
      if (!whole(no, 0, Number.MAX_SAFE_INTEGER) || !whole(to, 0, 1e5) || !Array.isArray(log) || log.length > MOST_KEYS || !log.every((n) => whole(n, 0, 1e5))) return null;
      return { t: 'keys', no, to, log };
    }
    case 'start':
    case 'board':
    case 'ashore':
    case 'leave':
    case 'refill':
      return { t: m.t };
    default:
      return null;
  }
}
