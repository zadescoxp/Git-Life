import { halfBeam, PLACE, SHIP } from '@commit-city/shared';
import { useEffect, useRef } from 'react';
import { ROSTER } from '../characters/roster';
import { frameStats } from '../render/StatsProbe';
import { LOCAL_ID, players } from '../state/players';
import { usePreview } from '../state/preview';
import { useUi, type HourName, type Quality } from '../state/ui';
import { STICKER_GRID, stickerSheet } from '../toys/stickers';
import { CAFE, HOTEL } from '../world/hotels';
import { CAFE_AT, HOTEL_AT } from '../world/square';
import { useLive } from '../state/live';
import { Connection, Notice, Purse, SeatPanel } from './Casino';
import { SIGN_IN, useAccount } from '../state/account';
import { GatePanel } from './Gate';
import { LeadersButton, LeadersPanel } from './Leaders';
import { LookupForm, Receipt } from './Lookup';
import { SignOut, WaysIn, YourChips } from './SignIn';

export function Hud({ greeting }: { greeting: string }) {
  const started = useUi((s) => s.started);
  const showStats = useUi((s) => s.showStats);
  const seated = useLive((s) => s.seat !== null);
  return (
    <div className="hud">
      {started ? (
        <>
          <PlaceSign />
          <Purse />
          {!seated && <MiniMap />}
          {!seated && <Hands />}
          <SeatPanel />
          <GatePanel />
          <Notice />
          <Connection />
          <LeadersButton />
          <SettingsButton />
        </>
      ) : (
        <Welcome greeting={greeting} />
      )}
      {showStats && <Stats />}
      <Settings />
      <LeadersPanel />
    </div>
  );
}

function Welcome({ greeting }: { greeting: string }) {
  const lookup = usePreview((s) => s.lookup);
  const clear = usePreview((s) => s.clear);
  const { account, canSignIn } = useAccount();
  if (lookup.phase === 'found') {
    return (
      <section className="welcome candy">
        <div className="paper">
          <Receipt preview={lookup.preview} />
          <p>Is this you? Sign in with GitHub and these chips are yours to play with.</p>
          {canSignIn && !account && <a className="enter" href={SIGN_IN}>Sign in with GitHub</a>}
          <button type="button" className="plain" onClick={clear}>Back</button>
        </div>
      </section>
    );
  }
  return (
    <section className="welcome candy">
      <div className="paper">
        <Title />
        {!account && <p>{greeting}</p>}
        <Picker />
        {account ? <YourChips account={account} /> : <WaysIn />}
        <details open={lookup.phase === 'asking' || lookup.phase === 'failed' || undefined}>
          <summary>What is a username worth?</summary>
          <LookupForm />
        </details>
        <details>
          <summary>Controls</summary>
          <Controls />
        </details>
      </div>
    </section>
  );
}

/** Lettering off a holiday special: fat yellow type on an arch, with a red block shadow. */
function Title() {
  const lines = [
    { id: 'arch-1', d: 'M 22 112 Q 210 52 398 112', words: 'COMMIT', size: 78 },
    { id: 'arch-2', d: 'M 34 182 Q 210 128 386 182', words: 'CASINO', size: 78 },
  ];
  return (
    <h1 className="title">
      <span className="sr-only">Commit Casino</span>
      <svg viewBox="0 0 420 192" aria-hidden="true">
        <defs>{lines.map((l) => <path key={l.id} id={l.id} d={l.d} />)}</defs>
        {([['title-edge', 8], ['title-block', 6], ['title-face', 0]] as const).flatMap(([layer, depth]) =>
          Array.from({ length: depth + 1 }, (_, i) => depth - i).flatMap((d) =>
            lines.map((l) => (
              <text key={`${layer}-${l.id}-${d}`} className={layer} fontSize={l.size} transform={`translate(${d} ${d})`}>
                <textPath href={`#${l.id}`} startOffset="50%" textAnchor="middle">{l.words}</textPath>
              </text>
            )),
          ),
        )}
      </svg>
    </h1>
  );
}

/** The person standing in the square changes as you choose, so there is no separate preview. */
function Picker() {
  const character = useUi((s) => s.character);
  const setCharacter = useUi((s) => s.setCharacter);
  const chosen = ROSTER.find((c) => c.id === character) ?? ROSTER[0]!;
  return (
    <fieldset className="picker">
      <legend>Who came to Earth?</legend>
      <div className="picker-row">
        {ROSTER.map((c) => (
          <label key={c.id} style={{ '--a': c.card[0], '--b': c.card[1] } as React.CSSProperties}>
            <input type="radio" name="character" value={c.id} checked={c.id === character} onChange={() => setCharacter(c.id)} />
            <span>{c.name}</span>
          </label>
        ))}
      </div>
      <p aria-live="polite">{chosen.line}</p>
    </fieldset>
  );
}

function Controls() {
  return (
    <dl className="controls">
      <div><dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Walk, <kbd>Shift</kbd> to run</dd></div>
      <div><dt><kbd>Space</kbd></dt><dd>Jump</dd></div>
      <div><dt>Mouse</dt><dd>Look. Click once to start, Esc to stop</dd></div>
      <div><dt>Click</dt><dd>Throw a snowball (outside), or what you're holding</dd></div>
      <div><dt><kbd>E</kbd></dt><dd>Take a seat, get up, pick things up</dd></div>
      <div><dt><kbd>H</kbd><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd></dt><dd>At a table: the buttons that show these keys</dd></div>
      <div><dt><kbd>A</kbd><kbd>D</kbd><kbd>Space</kbd></dt><dd>At an arcade cabinet: left, right, drop. <kbd>Enter</kbd> pays for a go</dd></div>
      <div><dt><kbd>B</kbd></dt><dd>Leaderboard</dd></div>
      <div><dt><kbd>F</kbd></dt><dd>Slap a sticker on it</dd></div>
      <div><dt><kbd>R</kbd></dt><dd>Fall over, get up</dd></div>
      <div><dt><kbd>T</kbd></dt><dd>Day or night</dd></div>
    </dl>
  );
}

/** What you could grab, and the next sticker on the roll. */
function Hands() {
  const hint = useUi((s) => s.hint);
  const sticker = useUi((s) => s.sticker);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !stickerSheet) return;
    const cell = stickerSheet.width / STICKER_GRID;
    g.clearRect(0, 0, 144, 144);
    g.drawImage(stickerSheet, (sticker % STICKER_GRID) * cell, Math.floor(sticker / STICKER_GRID) * cell, cell, cell, 0, 0, 144, 144);
  }, [sticker]);
  return (
    <>
      <div className="roll">
        <canvas key={sticker} ref={canvas} width="144" height="144" role="img" aria-label="Next sticker" />
        <kbd>F</kbd>
      </div>
      <div className="hint" role="status">{hint && <span>{!hint.startsWith('Click') && <kbd>E</kbd>}{hint}</span>}</div>
    </>
  );
}

function PlaceSign() {
  const place = useUi((s) => s.place);
  return (
    <div className="street-sign" role="status" aria-label="Where you are">
      <span key={place}>{place}</span>
    </div>
  );
}

const SHIP_OUTLINE = (() => {
  const along = Array.from({ length: 20 }, (_, i) => -SHIP.bow + (i / 19) * (SHIP.bow + SHIP.stern));
  const side = (s: number) => along.map((u) => `${SHIP.x + u} ${(SHIP.z + s * halfBeam(u)).toFixed(1)}`);
  return `M ${[...side(1), ...side(-1).reverse()].join(' L ')} Z`;
})();

function MiniMap() {
  const me = useRef<SVGGElement>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const s = players.entries.get(LOCAL_ID)?.state;
      if (s && me.current) me.current.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.z.toFixed(1)}) rotate(${(180 - (s.yaw * 180) / Math.PI).toFixed(0)})`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const { room, loop, round, edge } = PLACE;
  const block = (at: { x: number; z: number }, size: { hw: number; hz: number }) => <rect x={at.x - size.hz} y={at.z - size.hw} width={size.hz * 2} height={size.hw * 2} rx="2" className="map-building" />;
  return (
    <svg className="map" viewBox="-88 -99 176 187" role="img" aria-label="Map of the square. The casino is in the middle, with the sea and the cruise ship to the north.">
      <circle r={edge} className="map-land" />
      <path d={`M ${-Math.sqrt(edge ** 2 - 67 ** 2)} -67 A ${edge} ${edge} 0 0 1 ${Math.sqrt(edge ** 2 - 67 ** 2)} -67 Z`} className="map-sea" />
      <g className="map-road">
        <rect x={loop.x - loop.hx} y={loop.z - loop.hz} width={loop.hx * 2} height={loop.hz * 2} rx={loop.corner} />
        <circle cx={round.x} cy={round.z} r={round.radius} />
        <line x1="0" y1={round.z + round.radius} x2="0" y2="82" />
      </g>
      {block(HOTEL_AT, HOTEL)}
      {block(CAFE_AT, CAFE)}
      <rect x={room.x - room.hx} y={room.z - room.hz} width={room.hx * 2} height={room.hz * 2} rx="3" className="map-casino" />
      <path d={SHIP_OUTLINE} className="map-ship" />
      <path d={`M ${round.x} ${round.z - 9} l6 13 h-12 Z`} className="map-tree" />
      <g ref={me}><path d="M0 -8 L6 7 L0 3 L-6 7 Z" className="map-me" /></g>
    </svg>
  );
}

function SettingsButton() {
  const toggle = useUi((s) => s.toggleSettings);
  const open = useUi((s) => s.settingsOpen);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyO' && !e.metaKey && !e.ctrlKey) toggle();
      if (e.code === 'Escape' && useUi.getState().settingsOpen) toggle(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
  return (
    <button type="button" className="settings-button" aria-expanded={open} onClick={() => toggle()}>
      Settings <kbd>O</kbd>
    </button>
  );
}

const QUALITY_NOTES: Record<Quality, string> = {
  low: 'Fewer snowflakes, simpler shadows, plainer models',
  medium: 'A balance for most laptops',
  high: 'Everything on, for Apple silicon or a dedicated graphics card',
};

function Settings() {
  const { settingsOpen, quality, showStats, hour, setHour, setQuality, setShowStats, toggleSettings } = useUi();
  const account = useAccount((s) => s.account);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (settingsOpen) panel.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, [settingsOpen]);
  if (!settingsOpen) return null;
  return (
    <div className="settings candy" ref={panel} role="dialog" aria-label="Settings">
      <div className="paper">
        <Picker />
        <fieldset className="hours">
          <legend>Time of day</legend>
          {(['day', 'night'] as const satisfies readonly HourName[]).map((h) => (
            <label key={h}>
              <input type="radio" name="hour" checked={hour === h} onChange={() => setHour(h)} />
              <span><b>{h === 'day' ? 'Day' : 'Night'}</b></span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Graphics quality</legend>
          {(['low', 'medium', 'high'] as const).map((q) => (
            <label key={q}>
              <input type="radio" name="quality" checked={quality === q} onChange={() => setQuality(q)} />
              <span><b>{q[0]!.toUpperCase() + q.slice(1)}</b>{QUALITY_NOTES[q]}</span>
            </label>
          ))}
        </fieldset>
        <label className="toggle">
          <input type="checkbox" checked={showStats} onChange={(e) => setShowStats(e.target.checked)} />
          <span>Show frame rate</span>
        </label>
        <Controls />
        <button type="button" className="enter" onClick={() => toggleSettings(false)}>Back to the game</button>
        {account && <SignOut />}
      </div>
    </div>
  );
}

function Stats() {
  const el = useRef<HTMLOutputElement>(null);
  const quality = useUi((s) => s.quality);
  useEffect(() => {
    const id = setInterval(() => {
      if (!el.current) return;
      const { fps, ms, calls, triangles } = frameStats;
      el.current.textContent = `${fps.toFixed(0)} fps  ${ms.toFixed(1)} ms  ${calls} draws  ${(triangles / 1000).toFixed(0)}k triangles  ${quality}`;
    }, 500);
    return () => clearInterval(id);
  }, [quality]);
  return <output className="stats" ref={el} />;
}
