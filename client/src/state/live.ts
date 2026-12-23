import type { HandResult, PublicMachine, PublicPerson, PublicTable, Refusal, ServerMessage, SlotSymbol } from '@commit-city/shared';
import { create } from 'zustand';

export type Status = 'off' | 'connecting' | 'on' | 'lost' | 'full' | 'elsewhere';
export type LiveTable = PublicTable & { /** When it arrived, for counting down. */ at: number };
export type Seat = { kind: 'table'; table: string; seat: number } | { kind: 'machine'; machine: number };
export type Spin = { machine: number; id: string; bet: number; stops: number[]; line: SlotSymbol[]; paid: number; at: number };

type LiveState = {
  status: Status;
  me: string | null;
  name: string;
  /** Signed in, so the chips are kept. */
  saved: boolean;
  chips: number;
  tables: Record<string, LiveTable>;
  machines: Record<number, PublicMachine>;
  /** Everyone walking about, by the server's id. */
  people: Record<string, PublicPerson>;
  /** Where the server says I am sitting. */
  seat: Seat | null;
  /** The latest spin on my machine. */
  spin: Spin | null;
  notice: { text: string; no: number } | null;
  /** Seats near enough to take. */
  offer: { seat: Seat; label: string } | null;
};

export const useLive = create<LiveState>(() => ({
  status: 'off', me: null, name: '', saved: false, chips: 0, tables: {}, machines: {}, people: {}, seat: null, spin: null, notice: null, offer: null,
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

function seatOf(me: string | null, tables: LiveState['tables'], machines: LiveState['machines']): Seat | null {
  if (!me) return null;
  for (const t of Object.values(tables)) {
    const seat = t.seats.findIndex((s) => s?.id === me);
    if (seat >= 0) return { kind: 'table', table: t.id, seat };
  }
  for (const m of Object.values(machines)) if (m.player?.id === me) return { kind: 'machine', machine: m.id };
  return null;
}

const same = (a: Seat | null, b: Seat | null) => JSON.stringify(a) === JSON.stringify(b);

export function receive(message: ServerMessage) {
  const s = useLive.getState();
  const at = performance.now();
  const placed = (next: Partial<LiveState>) => {
    const seat = seatOf(next.me ?? s.me, next.tables ?? s.tables, next.machines ?? s.machines);
    useLive.setState({ ...next, ...(same(seat, s.seat) ? {} : { seat, spin: null, offer: null }) });
  };
  switch (message.t) {
    case 'welcome':
      placed({
        status: 'on', me: message.id, name: message.name, saved: message.saved, chips: message.chips,
        people: Object.fromEntries(message.people.map((p) => [p.id, p])),
        tables: Object.fromEntries(message.tables.map((t) => [t.id, { ...t, at }])),
        machines: Object.fromEntries(message.machines.map((m) => [m.id, m])),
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
    case 'moves':
      break;
  }
  for (const listener of listeners) listener(message);
}
