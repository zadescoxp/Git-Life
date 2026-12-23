import type { Card, GameId, HandResult, PublicCabinet, PublicMachine, PublicPerson, PublicPoker, PublicTable, Refusal, ServerMessage, SlotSymbol } from '@commit-city/shared';
import { create } from 'zustand';

export type Status = 'off' | 'connecting' | 'on' | 'lost' | 'full' | 'elsewhere';
export type LiveTable = PublicTable & { /** When it arrived, for counting down. */ at: number };
export type LivePoker = PublicPoker & { at: number };
export type Seat = { kind: 'table' | 'poker'; table: string; seat: number } | { kind: 'machine'; machine: number } | { kind: 'arcade'; cabinet: number };
/** The gate to the ship: which way it would take you. */
export type Gate = 'board' | 'ashore';
export type Spin = { machine: number; id: string; bet: number; stops: number[]; line: SlotSymbol[]; paid: number; at: number };

type LiveState = {
  status: Status;
  me: string | null;
  name: string;
  /** Signed in, so the chips are kept. */
  saved: boolean;
  chips: number;
  tables: Record<string, LiveTable>;
  poker: Record<string, LivePoker>;
  /** My own two cards, which only this browser has been told. */
  hole: { table: string; hand: number; cards: Card[] } | null;
  machines: Record<number, PublicMachine>;
  cabinets: Record<number, PublicCabinet>;
  /** How my last arcade game went. */
  scored: { game: GameId; score: number; prize: number; capped: boolean } | null;
  /** Holding a ticket, and so on the ship. */
  aboard: boolean;
  /** The question at the gate, while it is on the screen. */
  asking: Gate | null;
  /** Everyone walking about, by the server's id. */
  people: Record<string, PublicPerson>;
  /** Where the server says I am sitting. */
  seat: Seat | null;
  /** The latest spin on my machine. */
  spin: Spin | null;
  notice: { text: string; no: number } | null;
  /** Seats near enough to take. */
  offer: { seat: Seat; gate?: undefined; label: string } | { gate: Gate; seat?: undefined; label: string } | null;
};

export const useLive = create<LiveState>(() => ({
  status: 'off', me: null, name: '', saved: false, chips: 0, tables: {}, poker: {}, hole: null, machines: {}, cabinets: {}, scored: null, aboard: false, asking: null, people: {}, seat: null, spin: null, notice: null, offer: null,
}));

export const SORRY: Record<Refusal, string> = {
  tooFar: 'Walk a little closer first.',
  taken: 'Somebody just took that one.',
  notSeated: 'You are not sitting down.',
  notNow: 'Too late for that. Wait for the next round.',
  badBet: 'This table does not take that bet.',
  notEnoughChips: "You don't have enough chips for that.",
  notYourTurn: "It isn't your turn any more.",
  notAllowed: "The rules don't allow that.",
  tooFast: 'Not so fast. Give it a moment.',
  full: 'The casino is full. Try again in a few minutes.',
  stillHaveChips: 'You still have chips to play with.',
  rescueLater: 'The house helps once a day. New commits add chips too.',
  signInFirst: 'This table plays for saved chips. Sign in with GitHub, or sit at a practice table.',
  practiceOnly: 'That table is for practice chips. Yours are saved, so pick a poker table that says so.',
  badBuyIn: "This table doesn't take that amount.",
  notSaving: "Chips can't be saved right now, so bets are paused. Try again soon.",
};

export const RESULT: Record<HandResult, string> = { blackjack: 'Blackjack', win: 'Win', push: 'Push', lose: 'Lose', bust: 'Bust' };

type Listener = (message: ServerMessage) => void;
const listeners = new Set<Listener>();
/** For things that happen once, such as a spin, rather than things that are so. */
export function onLive(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let notices = 0;
export const notify = (text: string) => useLive.setState({ notice: { text, no: (notices += 1) } });

function seatOf(me: string | null, tables: LiveState['tables'], poker: LiveState['poker'], machines: LiveState['machines'], cabinets: LiveState['cabinets']): Seat | null {
  if (!me) return null;
  for (const t of Object.values(tables)) {
    const seat = t.seats.findIndex((s) => s?.id === me);
    if (seat >= 0) return { kind: 'table', table: t.id, seat };
  }
  for (const t of Object.values(poker)) {
    const seat = t.seats.findIndex((s) => s?.id === me);
    if (seat >= 0) return { kind: 'poker', table: t.id, seat };
  }
  for (const m of Object.values(machines)) if (m.player?.id === me) return { kind: 'machine', machine: m.id };
  for (const c of Object.values(cabinets)) if (c.player?.id === me) return { kind: 'arcade', cabinet: c.id };
  return null;
}

const same = (a: Seat | null, b: Seat | null) => JSON.stringify(a) === JSON.stringify(b);

export function receive(message: ServerMessage) {
  const s = useLive.getState();
  const at = performance.now();
  const placed = (next: Partial<LiveState>) => {
    const seat = seatOf(next.me ?? s.me, next.tables ?? s.tables, next.poker ?? s.poker, next.machines ?? s.machines, next.cabinets ?? s.cabinets);
    useLive.setState({ ...next, ...(same(seat, s.seat) ? {} : { seat, spin: null, scored: null, offer: null, asking: null }) });
  };
  switch (message.t) {
    case 'welcome':
      placed({
        status: 'on', me: message.id, name: message.name, saved: message.saved, chips: message.chips,
        people: Object.fromEntries(message.people.map((p) => [p.id, p])),
        tables: Object.fromEntries(message.tables.map((t) => [t.id, { ...t, at }])),
        poker: Object.fromEntries(message.poker.map((t) => [t.id, { ...t, at }])),
        hole: null,
        machines: Object.fromEntries(message.machines.map((m) => [m.id, m])),
        cabinets: Object.fromEntries(message.cabinets.map((c) => [c.id, c])),
        aboard: message.aboard,
      });
      break;
    case 'person':
      if (message.person.id !== s.me) useLive.setState({ people: { ...s.people, [message.person.id]: message.person } });
      break;
    case 'gone': {
      const { [message.id]: _, ...people } = s.people;
      useLive.setState({ people });
      break;
    }
    case 'table':
      placed({ tables: { ...s.tables, [message.table.id]: { ...message.table, at } } });
      break;
    case 'poker':
      placed({ poker: { ...s.poker, [message.table.id]: { ...message.table, at } } });
      break;
    case 'hole':
      useLive.setState({ hole: { table: message.table, hand: message.hand, cards: message.cards } });
      break;
    case 'machine':
      placed({ machines: { ...s.machines, [message.machine.id]: message.machine } });
      break;
    case 'spun': {
      const { t: _, ...spin } = message;
      useLive.setState({
        machines: { ...s.machines, [spin.machine]: { ...s.machines[spin.machine]!, stops: spin.stops } },
        ...(spin.id === s.me ? { spin: { ...spin, at } } : {}),
      });
      break;
    }
    case 'cabinet':
      placed({ cabinets: { ...s.cabinets, [message.cabinet.id]: message.cabinet } });
      break;
    case 'scored': {
      const { id, game, score, prize, capped } = message;
      if (id === s.me) useLive.setState({ scored: { game, score, prize, capped } });
      break;
    }
    case 'cruise':
      useLive.setState({ aboard: message.aboard, asking: null, offer: null });
      break;
    case 'chips':
      useLive.setState({ chips: message.chips });
      break;
    case 'no':
      if (message.reason === 'full') useLive.setState({ status: 'full' });
      else notify(SORRY[message.reason]);
      break;
    case 'elsewhere':
      useLive.setState({ status: 'elsewhere', seat: null });
      break;
    case 'keys':
    case 'moves':
      break;
  }
  for (const listener of listeners) listener(message);
}

/** The cards I may see in a seat: my own, or whatever has been turned over. */
export function cardsIn(table: PublicPoker, seat: number): (Card | null)[] {
  const { me, hole } = useLive.getState();
  const s = table.seats[seat];
  if (!s) return [];
  return s.id === me && hole && hole.table === table.id && hole.hand === table.hand && s.cards.length > 0 ? hole.cards : s.cards;
}
