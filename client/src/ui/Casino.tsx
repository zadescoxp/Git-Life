import { CASINO, ECONOMY, slotPays, TABLES, type Action, type PublicSeat } from '@commit-city/shared';
import { useEffect, useRef, useState } from 'react';
import { printSheet, symbolArea, SYMBOLS } from '../casino/print';
import { connection } from '../net/connection';
import { REST } from '../render/Slots';
import { SIGN_IN, useAccount } from '../state/account';
import { RESULT, useLive, type LivePoker, type LiveTable } from '../state/live';
import { ArcadePanel } from './Arcade';
import { PokerPanel } from './Poker';

const number = new Intl.NumberFormat('en');
const { blackjack: RULES, slots: SLOTS } = CASINO;

/** The panel for whatever you are sitting at. */
export function SeatPanel() {
  const seat = useLive((s) => s.seat);
  const tables = useLive((s) => s.tables);
  const poker = useLive((s) => s.poker);
  if (!seat) return null;
  if (seat.kind === 'machine') return <SlotPanel machine={seat.machine} />;
  if (seat.kind === 'arcade') return <ArcadePanel key={seat.cabinet} cabinet={seat.cabinet} />;
  if (seat.kind === 'poker') return poker[seat.table] ? <PokerPanel key={seat.table} table={poker[seat.table]!} mine={seat.seat} /> : null;
  const table = tables[seat.table];
  return table ? <TablePanel key={table.id} table={table} mine={seat.seat} /> : null;
}

/** Runs a shortcut key while the panel is showing. */
export function useKeys(keys: Record<string, (() => void) | undefined>) {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const run = latest.current[e.code];
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
}

/** Whole seconds left until something runs out. */
export function useCountdown(table: LiveTable | LivePoker): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((table.left - (performance.now() - table.at)) / 1000)));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [table]);
  return left;
}

const ACTIONS: { action: Action; name: string; key: string; code: string }[] = [
  { action: 'hit', name: 'Hit', key: 'H', code: 'KeyH' },
  { action: 'stand', name: 'Stand', key: 'J', code: 'KeyJ' },
  { action: 'double', name: 'Double', key: 'K', code: 'KeyK' },
  { action: 'split', name: 'Split', key: 'L', code: 'KeyL' },
];

function TablePanel({ table, mine }: { table: LiveTable; mine: number }) {
  const info = TABLES.find((t) => t.id === table.id)!;
  const me = table.seats[mine]!;
  const left = useCountdown(table);
  const [wish, setWish] = useState(0);
  const [last, setLast] = useState(info.min);
  const betting = table.phase === 'betting';
  const most = Math.min(info.max, me.chips + me.bet);
  // A new round starts with nothing down.
  useEffect(() => setWish(0), [table.round]);
  const amount = Math.min(most - (most % RULES.betStep), wish);
  // One press for each decision. The next one comes with a new number.
  const [acted, setActed] = useState(-1);
  const refused = useLive((s) => s.notice);
  useEffect(() => setActed(-1), [refused]);
  const myTurn = table.turn?.seat === mine && table.turn.no !== acted ? table.turn : null;

  const place = (chips: number) => {
    if (!betting || chips < info.min) return;
    setLast(chips);
    connection.send({ t: 'bet', amount: chips });
  };
  const again = Math.min(most, Math.max(info.min, last));
  const canBet = betting && most >= info.min;
  const act = (action: Action) => {
    if (!myTurn) return;
    setActed(myTurn.no);
    connection.send({ t: 'act', no: myTurn.no, action });
  };
  useKeys({
    Enter: canBet && me.bet === 0 ? () => place(amount || again) : undefined,
    ...Object.fromEntries(ACTIONS.map(({ action, code }) => [code, myTurn?.options.includes(action) ? () => act(action) : undefined])),
  });

  return (
    <section className="panel" aria-label={`${info.name} table`}>
      <header>
        <strong>{info.name}</strong>
        <p role="status">{statusLine(table, mine, left, most < info.min)}</p>
        <Leave label="Leave table" />
      </header>
      {canBet && me.bet === 0 && (
        <div className="panel-row">
          {[10, 50, 100, 500].filter((v) => v <= info.max).map((v) => (
            <button key={v} type="button" className={`chip chip-${v}`} disabled={amount + v > most} onClick={() => setWish(amount + v)} aria-label={`Add ${v}`}>{v}</button>
          ))}
          <output className="stake">{number.format(amount)}</output>
          <button type="button" className="plain" disabled={amount === 0} onClick={() => setWish(0)}>Clear</button>
          <button type="button" className="enter" disabled={amount > 0 && amount < info.min} onClick={() => place(amount || again)}>
            Bet {number.format(amount || again)} <kbd>Enter</kbd>
          </button>
        </div>
      )}
      {betting && me.bet > 0 && (
        <div className="panel-row">
          <output className="stake">{number.format(me.bet)} on the table</output>
          <button type="button" className="plain" onClick={() => connection.send({ t: 'bet', amount: 0 })}>Take it back</button>
        </div>
      )}
      {myTurn && (
        <div className="panel-row">
          {ACTIONS.map(({ action, name, key }) => (
            <button key={action} type="button" className={action === 'hit' ? 'enter' : 'enter second'} disabled={!myTurn.options.includes(action)} onClick={() => act(action)}>
              {name} <kbd>{key}</kbd>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function statusLine(table: LiveTable, mine: number, left: number, broke: boolean): string {
  const me = table.seats[mine]!;
  switch (table.phase) {
    case 'betting':
      if (me.bet > 0) return table.seats.every((s) => !s || s.bet > 0) ? 'All bets are in.' : `Waiting for the others. ${left} s`;
      return broke ? 'Your chips are below this table’s smallest bet.' : `Place your bet. ${left} s`;
    case 'dealing': return me.hands.length ? 'Cards are coming.' : 'You sat this round out.';
    case 'playing': {
      const turn = table.turn!;
      if (turn.seat !== mine) return `${table.seats[turn.seat]?.name ?? 'Someone'} is deciding. ${left} s`;
      const hand = me.hands[turn.hand]!;
      return `Your turn: ${hand.soft ? 'soft ' : ''}${hand.total} against ${table.dealer.total}. ${left} s`;
    }
    case 'dealer': return `Dealer has ${table.dealer.total}.`;
    case 'settled': return outcome(me, table.dealer.total);
  }
}

function outcome(me: PublicSeat, dealer: number): string {
  if (me.hands.length === 0) return `Dealer had ${dealer}. Next round in a moment.`;
  const [bet, paid] = me.hands.reduce(([b, p], h) => [b + h.bet, p + h.paid], [0, 0]);
  const words = me.hands.map((h) => RESULT[h.result ?? 'push']).join(', ');
  if (paid > bet) return `${words}! You win ${number.format(paid - bet)}.`;
  if (paid === bet) return `${words}. You keep your ${number.format(bet)}.`;
  return `${words}. ${number.format(bet - paid)} to the house.`;
}

export function Leave({ label }: { label: string }) {
  return <button type="button" className="plain" onClick={() => connection.send({ t: 'leave' })}>{label} <kbd>E</kbd></button>;
}

function SlotPanel({ machine }: { machine: number }) {
  const chips = useLive((s) => s.chips);
  const spin = useLive((s) => s.spin);
  const [bet, setBet] = useState<number>(10);
  const [turning, setTurning] = useState(false);
  useEffect(() => {
    if (!spin) return;
    setTurning(true);
    const id = setTimeout(() => setTurning(false), Math.max(CASINO.slots.spinSeconds, REST[2]) * 1000 + 30);
    return () => clearTimeout(id);
  }, [spin]);
  const ready = !turning && chips >= bet;
  const pull = ready ? () => {
    setTurning(true);
    connection.send({ t: 'spin', bet });
    // If the answer never comes, let them try again.
    setTimeout(() => useLive.getState().spin === spin && setTurning(false), 3000);
  } : undefined;
  useKeys({ Space: pull });
  const line = turning ? 'Round they go.'
    : !spin ? 'Pick a bet and pull the lever.'
    : spin.paid > 0 ? `${number.format(spin.paid)} chips! ${slotPays(spin.line)} times your bet.` : 'Nothing this time.';
  return (
    <section className="panel" aria-label="Slot machine">
      <header>
        <strong>Rocket Reels {machine + 1}</strong>
        <p role="status">{line}</p>
        <Leave label="Leave" />
      </header>
      <div className="panel-row">
        <fieldset className="bets">
          <legend className="sr-only">Bet for each spin</legend>
          {SLOTS.bets.map((b) => (
            <label key={b}>
              <input type="radio" name="slot-bet" checked={bet === b} disabled={turning} onChange={() => setBet(b)} />
              <span>{b}</span>
            </label>
          ))}
        </fieldset>
        <button type="button" className="enter" disabled={!ready} onClick={pull}>Spin <kbd>Space</kbd></button>
      </div>
      <details>
        <summary>What it pays</summary>
        <Pays />
      </details>
    </section>
  );
}

/** What each line pays, from the same table the server uses. */
function Pays() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !printSheet) return;
    SYMBOLS.forEach((s, i) => {
      const a = symbolArea(s);
      g.drawImage(printSheet!, a.x, a.y, a.w, a.h, i * 72, 0, 64, 64);
    });
  }, []);
  return (
    <div className="pays">
      <canvas ref={canvas} width={SYMBOLS.length * 72} height="64" role="img" aria-label="Three of a kind pays" />
      <ol>{SYMBOLS.map((s) => <li key={s}><span className="sr-only">{s} </span>{SLOTS.pays[s]}</li>)}</ol>
      <p>Three of a kind, times your bet. One or two cherries pay {SLOTS.cherries[1]} and {SLOTS.cherries[2]}.</p>
    </div>
  );
}

/** Your chips. They come from the server, and nothing here can change them. */
export function Purse() {
  const { chips: loose, name, status, seat, saved, poker } = useLive();
  // Chips in front of you at poker are still yours.
  const stack = seat?.kind === 'poker' ? poker[seat.table]?.seats[seat.seat]?.stack ?? 0 : 0;
  const chips = loose + stack;
  const canSignIn = useAccount((s) => s.canSignIn);
  const spin = useLive((s) => s.spin);
  const [shown, setShown] = useState(chips);
  // Winnings show up when the reels have stopped, not before.
  useEffect(() => {
    const wait = seat?.kind === 'machine' && spin && spin.paid > 0 ? Math.max(0, spin.at + REST[2] * 1000 - performance.now()) : 0;
    if (wait === 0) {
      setShown(chips);
      return;
    }
    const id = setTimeout(() => setShown(chips), wait);
    return () => clearTimeout(id);
  }, [chips, spin, seat]);
  if (status !== 'on') return null;
  const broke = chips < TABLES[0]!.min && (!seat || seat.kind === 'machine' || seat.kind === 'arcade');
  return (
    <div className="purse">
      <strong>{number.format(shown)} chips</strong>
      {stack > 0 && <span>{number.format(stack)} of them on the table</span>}
      <span>{saved ? `${name}, saved` : `${name}, playing with practice chips`}</span>
      {broke && <button type="button" className="plain" onClick={() => connection.send({ t: 'refill' })}>{saved ? `Ask the house for ${ECONOMY.rescue.chips}` : `Borrow ${CASINO.practiceChips} more`}</button>}
      {!saved && canSignIn && !seat && <a className="plain" href={SIGN_IN}>Sign in and play with my commits</a>}
    </div>
  );
}

const STATUS = {
  connecting: 'Finding you a place.',
  lost: 'Lost the connection. Trying again.',
  full: 'The casino is full.',
  elsewhere: 'You are playing in another window.',
} as const;

export function Connection() {
  const status = useLive((s) => s.status);
  if (status === 'on' || status === 'off') return null;
  return (
    <div className="line" role="alert">
      <span>{STATUS[status]}</span>
      {(status === 'full' || status === 'elsewhere') && <button type="button" className="plain" onClick={() => connection.again()}>{status === 'full' ? 'Try again' : 'Play here'}</button>}
    </div>
  );
}

/** Short answers from the server when something wasn't allowed. */
export function Notice() {
  const notice = useLive((s) => s.notice);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => useLive.setState({ notice: null }), 3200);
    return () => clearTimeout(id);
  }, [notice]);
  return <div className="notice-line" role="status">{notice && <span key={notice.no}>{notice.text}</span>}</div>;
}
