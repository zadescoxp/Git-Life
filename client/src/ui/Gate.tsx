import { CASINO, SHIP } from '@commit-city/shared';
import { useEffect, useRef } from 'react';
import { connection } from '../net/connection';
import { useLive } from '../state/live';
import { useKeys } from './Casino';

const { fare, ticketHours } = CASINO.cruise;

/** What the officer at the gangway asks before anybody crosses. */
export function GatePanel() {
  const asking = useLive((s) => s.asking);
  return asking ? <Question key={asking} board={asking === 'board'} /> : null;
}

function Question({ board }: { board: boolean }) {
  const chips = useLive((s) => s.chips);
  const yes = useRef<HTMLButtonElement>(null);
  const short = board && chips < fare;
  const no = () => useLive.setState({ asking: null });
  const go = short ? undefined : () => {
    connection.send({ t: board ? 'board' : 'ashore' });
    no();
  };
  useEffect(() => yes.current?.focus(), []);
  useKeys({ Enter: go, Escape: no });
  return (
    <section className="panel" role="dialog" aria-label={board ? 'Board the ship' : 'Go ashore'}>
      <header>
        <strong>{SHIP.name}</strong>
        <p>{!board ? `Going ashore ends your ticket. Coming back costs ${fare} chips.`
          : short ? `A ticket is ${fare} chips and you have ${chips}.`
          : `A ticket is ${fare} chips, which leaves you ${chips - fare}. It lasts until you go ashore, or ${ticketHours} hours.`}</p>
        <button type="button" className="plain" onClick={no}>Not now <kbd>E</kbd></button>
      </header>
      {go && (
        <div className="panel-row">
          <button ref={yes} type="button" className="enter" onClick={go}>{board ? `Pay ${fare} and board` : 'Go ashore'} <kbd>Enter</kbd></button>
        </div>
      )}
    </section>
  );
}
