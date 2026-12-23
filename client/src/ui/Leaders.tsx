import { GAME_NAMES, GAMES, type Leader } from '@commit-city/shared';
import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../state/account';
import { loadLeaders, useLeaders } from '../state/leaders';
import { useLive } from '../state/live';
import { useUi } from '../state/ui';

const number = new Intl.NumberFormat('en');
const SHOWN = 10;
type Tab = 'chips' | (typeof GAMES)[number];
const TABS: Tab[] = ['chips', ...GAMES];

/** Opens the boards with B, from anywhere in the game. */
export function LeadersButton() {
  const { open, toggle } = useLeaders();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement && e.target.type === 'text') return;
      if (e.code === 'KeyB' && useUi.getState().started) toggle();
      if (e.code === 'Escape' && useLeaders.getState().open) toggle(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
  return <button type="button" className="settings-button leaders-button" aria-expanded={open} onClick={() => toggle()}>Leaderboard <kbd>B</kbd></button>;
}

export function LeadersPanel() {
  const { leaders, failed, open, toggle } = useLeaders();
  const [tab, setTab] = useState<Tab>('chips');
  const saved = useLive((s) => s.saved);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    if (document.pointerLockElement) document.exitPointerLock();
    panel.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
    const id = setInterval(() => void loadLeaders(), 10_000);
    return () => clearInterval(id);
  }, [open]);
  if (!open) return null;
  const lists: [string, readonly Leader[]][] = !leaders ? []
    : tab === 'chips' ? [['Most chips', leaders.chips], ['Won this week', leaders.won]]
    : [['This week', leaders.arcade[tab].week], ['Of all time', leaders.arcade[tab].ever]];
  return (
    <div className="settings leaders candy" ref={panel} role="dialog" aria-label="Leaderboard">
      <div className="paper">
        <h2>Leaderboard</h2>
        <fieldset className="tabs">
          <legend className="sr-only">Which board</legend>
          {TABS.map((t) => (
            <label key={t}>
              <input type="radio" name="board" checked={tab === t} onChange={() => setTab(t)} />
              <span>{t === 'chips' ? 'Chips' : GAME_NAMES[t]}</span>
            </label>
          ))}
        </fieldset>
        {!leaders && <p role="status">{failed ? "The boards can't be read right now. Trying again." : 'Reading the boards.'}</p>}
        <div className="boards">{lists.map(([title, list]) => <Board key={title} title={title} list={list} />)}</div>
        <p>{saved ? 'Weeks start on Monday, 00:00 UTC. Computer players are never listed.' : 'Sign in with GitHub to be listed. Your GitHub username is what others see.'}</p>
        <button type="button" className="enter" onClick={() => toggle(false)}>Back to the game</button>
      </div>
    </div>
  );
}

function Board({ title, list }: { title: string; list: readonly Leader[] }) {
  const me = useAccount((s) => s.account?.username);
  const mine = list.findIndex((l) => l.name === me);
  // Your own place is always there, however far down it is.
  const rows = list.slice(0, SHOWN).map((l, i) => ({ ...l, place: i + 1 }));
  if (mine >= SHOWN) rows.push({ ...list[mine]!, place: mine + 1 });
  return (
    <section>
      <h3>{title}</h3>
      {rows.length === 0 ? <p>Nobody yet.</p> : (
        <ol>{rows.map((l) => (
          <li key={l.name} className={l.name === me ? 'me' : undefined}>
            <span>{l.place}</span><b>{l.name}</b><span>{number.format(l.value)}</span>
          </li>
        ))}</ol>
      )}
    </section>
  );
}
