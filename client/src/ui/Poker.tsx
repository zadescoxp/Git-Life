import { CASINO, ECONOMY, HAND_KINDS, nameHand, POKER_TABLES, rankHand, type Card, type Move } from '@commit-city/shared';
import { useEffect, useRef, useState } from 'react';
import { cardArea, printSheet } from '../casino/print';
import { connection } from '../net/connection';
import { cardsIn, useLive, type LivePoker } from '../state/live';
import { Leave, useCountdown, useKeys } from './Casino';

const number = new Intl.NumberFormat('en');
const { chip: CHIP } = CASINO.poker;
const whole = (chips: number) => Math.floor(chips / CHIP) * CHIP;

/** Everything you can do at a poker table. The server decides whether you may. */
export function PokerPanel({ table, mine }: { table: LivePoker; mine: number }) {
  const info = POKER_TABLES.find((t) => t.id === table.id)!;
  const me = table.seats[mine]!;
  const left = useCountdown(table);
  // Drawn again when my own cards arrive.
  useLive((s) => s.hole);
  const mineNow = cardsIn(table, mine).filter((c) => c !== null);
  const [acted, setActed] = useState(-1);
  const refused = useLive((s) => s.notice);
  useEffect(() => setActed(-1), [refused]);
  const turn = table.turn?.seat === mine && table.turn.no !== acted ? table.turn : null;
  const playing = me.cards.length > 0 && !me.folded && table.phase !== 'showdown';

  const play = (move: Move, to = 0) => {
    if (!turn) return;
    setActed(turn.no);
    connection.send({ t: 'play', no: turn.no, move, to });
  };

  return (
    <section className="panel poker" aria-label={`${info.name} poker table`}>
      <header>
        <strong>{info.name}</strong>
        <p role="status">{statusLine(table, mine, left)}</p>
        <Leave label={playing && me.stack > 0 ? 'Fold and leave' : 'Leave table'} />
      </header>
      {mineNow.length > 0 && !me.folded && (
        <div className="hole">
          {mineNow.map((card) => <CardFace key={card} card={card} />)}
          <div>
            <p><b>{nameHand(rankHand([...mineNow, ...table.board]))}</b></p>
            {turn && <Choices key={turn.no} table={table} turn={turn} bet={me.bet} big={info.big} play={play} />}
          </div>
        </div>
      )}
      {me.stack === 0 && !playing && table.phase !== 'showdown' && <BuyIn info={info} />}
      {me.stack > 0 && !playing && <TopUp stack={me.stack} max={info.buyIn.max} />}
      <details>
        <summary>Which hand wins</summary>
        <ol className="ranks">{HAND_KINDS.map((kind, i) => <li key={kind}><b>{kind}</b><span>{EXAMPLES[i]}</span></li>)}</ol>
      </details>
    </section>
  );
}

const EXAMPLES = ['5 6 7 8 9, one suit', '9 9 9 9', 'K K K 4 4', 'Five of one suit', '5 6 7 8 9', 'Q Q Q', 'J J 3 3', '10 10', 'Nothing else'];

function Choices({ table, turn, bet, big, play }: { table: LivePoker; turn: NonNullable<LivePoker['turn']>; bet: number; big: number; play(move: Move, to?: number): void }) {
  const canRaise = turn.max > 0;
  const [to, setTo] = useState(turn.min);
  const amount = Math.min(turn.max, Math.max(turn.min, to));
  // A raise of the pot: match the bet first, then add what would be in the middle.
  const share = (part: number) => Math.min(turn.max, Math.max(turn.min, whole(bet + turn.call + (table.pot + turn.call) * part)));
  const passive: Move = turn.call > 0 ? 'call' : 'check';
  const opening = table.seats.every((s) => !s || s.bet === 0);
  const allIn = amount === turn.max;
  useKeys({
    KeyH: () => play('fold'),
    KeyJ: () => play(passive),
    KeyK: canRaise ? () => play('raise', amount) : undefined,
  });
  return (
    <>
      {canRaise && turn.max > turn.min && (
        <div className="panel-row raise">
          <input type="range" aria-label="Raise to" aria-valuetext={`${amount} chips`} min={turn.min} max={turn.max} step={CHIP} value={amount} onChange={(e) => setTo(Number(e.target.value))} />
          <div className="bets presets">
            <button type="button" className="plain" onClick={() => setTo(turn.min)}>Min</button>
            <button type="button" className="plain" onClick={() => setTo(share(0.5))}>Half pot</button>
            <button type="button" className="plain" onClick={() => setTo(share(1))}>Pot</button>
            <button type="button" className="plain" onClick={() => setTo(turn.max)}>All in</button>
          </div>
        </div>
      )}
      <div className="panel-row">
        <button type="button" className="plain fold" onClick={() => play('fold')}>Fold <kbd>H</kbd></button>
        <button type="button" className="enter second" onClick={() => play(passive)}>{turn.call > 0 ? `Call ${number.format(turn.call)}` : 'Check'} <kbd>J</kbd></button>
        {canRaise && (
          <button type="button" className="enter" onClick={() => play('raise', amount)}>
            {allIn ? 'All in' : opening ? 'Bet' : 'Raise to'} {number.format(amount)} <kbd>K</kbd>
          </button>
        )}
      </div>
      {!canRaise && turn.call > big * 4 && <p className="small">You can call or fold here. There is nobody left to raise against, or the last all-in was too small to open the betting again.</p>}
    </>
  );
}

function BuyIn({ info }: { info: (typeof POKER_TABLES)[number] }) {
  const chips = useLive((s) => s.chips);
  const saved = useLive((s) => s.saved);
  const { min, max } = info.buyIn;
  const most = Math.min(max, whole(chips));
  if (most < min) {
    return (
      <div className="panel-row">
        <p>You need at least {number.format(min)} chips for this table.</p>
        {chips < CHIP * 2 && <button type="button" className="enter" onClick={() => connection.send({ t: 'refill' })}>{saved ? `Ask the house for ${ECONOMY.rescue.chips}` : `Borrow ${CASINO.practiceChips} more`}</button>}
      </div>
    );
  }
  const amounts = [...new Set([min, whole((min + most) / 2), most])];
  return (
    <div className="panel-row">
      <p>How many chips do you put on the table?</p>
      {amounts.map((n, i) => <button key={n} type="button" className={i === amounts.length - 1 ? 'enter' : 'enter second'} onClick={() => connection.send({ t: 'buyIn', amount: n })}>{number.format(n)}</button>)}
    </div>
  );
}

function TopUp({ stack, max }: { stack: number; max: number }) {
  const chips = useLive((s) => s.chips);
  const amount = Math.min(max - stack, whole(chips));
  if (amount < CHIP * 4) return null;
  return <div className="panel-row"><button type="button" className="plain" onClick={() => connection.send({ t: 'buyIn', amount })}>Add {number.format(amount)} chips</button></div>;
}

/** The same card that lies on the table, big enough to read at once. */
function CardFace({ card }: { card: Card }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !printSheet) return;
    const a = cardArea(card);
    g.clearRect(0, 0, a.w, a.h);
    g.drawImage(printSheet, a.x, a.y, a.w, a.h, 0, 0, a.w, a.h);
  }, [card]);
  return <canvas ref={canvas} width={156} height={218} role="img" aria-label={sayCard(card)} />;
}

const RANK: Record<string, string> = { A: 'Ace', K: 'King', Q: 'Queen', J: 'Jack', T: '10' };
const SUIT: Record<string, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const sayCard = (c: Card) => `${RANK[c[0]!] ?? c[0]} of ${SUIT[c[1]!]}`;

function statusLine(table: LivePoker, mine: number, left: number): string {
  const me = table.seats[mine]!;
  if (table.phase === 'showdown') return outcome(table, mine);
  if (me.stack === 0 && me.cards.length === 0) return 'Buy in to play.';
  if (table.phase === 'waiting') return table.seats.filter((s) => s && s.stack > 0).length < 2 ? 'Waiting for another player.' : 'Next hand in a moment.';
  if (me.cards.length === 0) return 'You are in from the next hand.';
  if (table.phase === 'dealing') return 'Cards are coming.';
  if (table.turn) {
    if (table.turn.seat === mine) return table.turn.call > 0 ? `Your turn: ${number.format(table.turn.call)} to call. ${left} s` : `Your turn. ${left} s`;
    return `${table.seats[table.turn.seat]?.name ?? 'Someone'} is deciding. ${left} s`;
  }
  if (me.stack === 0 && !me.folded) return 'You are all in.';
  return ['', '', '', 'The flop.', 'The turn.', 'The river.'][table.board.length] ?? '';
}

function outcome(table: LivePoker, mine: number): string {
  const winners = table.seats.filter((s) => s && s.won > 0);
  const me = table.seats[mine]!;
  const lead = winners.sort((a, b) => b!.won - a!.won)[0];
  if (!lead) return 'Next hand in a moment.';
  const which = me.won > 0 ? me : lead;
  const name = which === me ? 'You' : which.name;
  const verb = winners.length > 1 && which === me ? 'get' : which === me ? 'win' : 'wins';
  return `${name} ${verb} ${number.format(which.won)}${which === me ? '!' : '.'}${which.best ? ` ${which.best}.` : ''}`;
}
