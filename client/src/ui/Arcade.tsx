import { CABINETS, CASINO, GAME_NAMES, KEY, type GameId } from '@commit-city/shared';
import { useEffect, useState } from 'react';
import { arcade } from '../arcade/live';
import { connection } from '../net/connection';
import { useLive } from '../state/live';
import { useUi } from '../state/ui';
import { Leave, useKeys } from './Casino';

const number = new Intl.NumberFormat('en');
const { price: PRICE, prizes: PRIZES, prizesPerDay: MOST } = CASINO.arcade;

const HOW: Record<GameId, { text: string; buttons: [number, string, string][] }> = {
  tower: { text: 'Drop each gift on the one below. What hangs over is cut off.', buttons: [[KEY.drop, 'Drop', 'Space']] },
  meteor: { text: 'Dodge the rocks and catch the gifts. You have three lives.', buttons: [[KEY.left, 'Left', 'A'], [KEY.right, 'Right', 'D']] },
  claw: { text: 'Line the claw up over a toy and drop it. Coal costs points.', buttons: [[KEY.left, 'Left', 'A'], [KEY.right, 'Right', 'D'], [KEY.drop, 'Drop', 'Space']] },
};
const KEYS: Record<string, number> = { KeyA: KEY.left, ArrowLeft: KEY.left, KeyD: KEY.right, ArrowRight: KEY.right, Space: KEY.drop, KeyS: KEY.drop, ArrowDown: KEY.drop };

/** The panel for an arcade cabinet. The keys go to the game, and the game's moves go to the server. */
export function ArcadePanel({ cabinet }: { cabinet: number }) {
  const { game } = CABINETS[cabinet]!;
  const running = useLive((s) => s.cabinets[cabinet]?.run != null);
  const scored = useLive((s) => s.scored);
  const chips = useLive((s) => s.chips);
  const saved = useLive((s) => s.saved);
  const refused = useLive((s) => s.notice);
  const [asked, setAsked] = useState(false);
  useEffect(() => setAsked(false), [running, refused, scored]);
  const ready = !running && !asked && chips >= PRICE;
  const start = ready ? () => {
    setAsked(true);
    useLive.setState({ scored: null });
    connection.send({ t: 'start' });
  } : undefined;
  useKeys({ Enter: start });

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const key = KEYS[e.code];
      if (!key || e.metaKey || e.ctrlKey || e.altKey || useUi.getState().settingsOpen) return;
      e.preventDefault();
      if (!e.repeat) arcade.press(key, e.type === 'keydown');
    };
    const letGo = () => arcade.letGo();
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', press);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', press);
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, []);

  return (
    <section className="panel" aria-label={`${GAME_NAMES[game]} cabinet`}>
      <header>
        <strong>{GAME_NAMES[game]}</strong>
        <p role="status">{running || !scored ? HOW[game].text : outcome(scored)}</p>
        <Leave label={running ? 'Give up' : 'Leave'} />
      </header>
      <div className="panel-row">
        {running ? HOW[game].buttons.map(([key, name, cap]) => (
          <button
            key={key} type="button" className="enter second" tabIndex={-1}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              arcade.press(key, true);
            }}
            onPointerUp={() => arcade.press(key, false)}
            onPointerCancel={() => arcade.press(key, false)}
          >
            {name} <kbd>{cap}</kbd>
          </button>
        )) : (
          <button type="button" className="enter" disabled={!ready} onClick={start}>{scored ? 'Play again' : 'Play'} for {PRICE} chips <kbd>Enter</kbd></button>
        )}
      </div>
      {!running && (
        <details>
          <summary>Prizes</summary>
          <table className="prizes">
            <thead><tr><th scope="col">Score</th><th scope="col">Chips</th></tr></thead>
            <tbody>{PRIZES[game].map(([score, chips]) => <tr key={score}><td>{number.format(score)} or more</td><td>{chips}</td></tr>)}</tbody>
          </table>
          <p>The arcade pays each player up to {MOST} chips a day.{saved ? '' : ' Sign in with GitHub to get your scores on the leaderboard.'}</p>
        </details>
      )}
    </section>
  );
}

function outcome({ game, score, prize, capped }: NonNullable<ReturnType<typeof useLive.getState>['scored']>): string {
  const points = `${number.format(score)} points.`;
  if (capped) return `${points} ${prize > 0 ? `You win ${prize}, and that` : 'That'} is all the arcade pays today. Scores still count.`;
  if (prize > 0) return `${points} You win ${prize} chips!`;
  return `${points} ${number.format(PRIZES[game].at(-1)![0])} wins a prize.`;
}
