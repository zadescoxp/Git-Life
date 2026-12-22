import { avenueAngle, CITY, RING_ROADS } from '@commit-city/shared';
import { useEffect, useRef } from 'react';
import { ROSTER } from '../characters/roster';
import type { Resident } from '../mock/residents';
import { frameStats } from '../render/StatsProbe';
import { LOCAL_ID, players } from '../state/players';
import { usePreview } from '../state/preview';
import { useUi, type HourName, type Quality } from '../state/ui';
import { STICKER_GRID, stickerSheet } from '../toys/stickers';
import { LookupForm, Purse, Receipt } from './Lookup';

export function Hud({ residents, greeting, address }: { residents: readonly Resident[]; greeting: string; address: string }) {
  const started = useUi((s) => s.started);
  const showStats = useUi((s) => s.showStats);
  return (
    <div className="hud">
      {started ? (
        <>
          <StreetSign />
          <Purse />
          <MiniMap residents={residents} />
          <HomePlate />
          <Hands />
          <SettingsButton />
        </>
      ) : (
        <Welcome greeting={greeting} address={address} />
      )}
      {showStats && <Stats />}
      <Settings />
    </div>
  );
}

function Welcome({ greeting, address }: { greeting: string; address: string }) {
  const start = useUi((s) => s.start);
  const lookup = usePreview((s) => s.lookup);
  const clear = usePreview((s) => s.clear);
  if (lookup.phase === 'found') {
    return (
      <section className="welcome candy">
        <div className="paper">
          <Receipt preview={lookup.preview} address={address} />
          <button type="button" className="enter" onClick={start}>Walk into town</button>
          <p className="small">This is a preview. Nothing is saved or claimed.</p>
          <button type="button" className="plain" onClick={clear}>Look up someone else</button>
        </div>
      </section>
    );
  }
  return (
    <section className="welcome candy">
      <div className="paper">
        <Title />
        <p>{greeting}</p>
        <LookupForm />
        <Picker />
        <button type="button" className="plain" onClick={start}>Walk in as a guest</button>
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
    { id: 'arch-2', d: 'M 60 180 Q 210 128 360 180', words: 'CITY', size: 84 },
  ];
  return (
    <h1 className="title">
      <span className="sr-only">Commit City</span>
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

/** The person standing in the street changes as you choose, so there is no separate preview. */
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
      <div><dt>Click</dt><dd>Throw a snowball, or what you're holding</dd></div>
      <div><dt><kbd>E</kbd></dt><dd>Pick up, put down</dd></div>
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
      <div className="hint" role="status">{hint && <span>{hint.startsWith('Pick') && <kbd>E</kbd>}{hint}</span>}</div>
    </>
  );
}

function StreetSign() {
  const street = useUi((s) => s.street);
  return (
    <div className="street-sign" role="status" aria-label="Current street">
      <span key={street}>{street}</span>
    </div>
  );
}

function HomePlate() {
  const nearby = useUi((s) => s.nearby);
  if (!nearby) return null;
  return (
    <div className="home-plate" key={nearby.address}>
      <strong>{nearby.title}</strong>
      <span>{nearby.address}</span>
      <span>{nearby.detail}</span>
    </div>
  );
}

const TIER_FILL: Record<string, string> = {
  mudHut: '#d98a5b', cabin: '#c06a3a', smallHouse: '#ff7f6b', largeHouse: '#7fb4f0', apartment: '#ff7fae', skyscraper: '#7a4fe0',
};

function MiniMap({ residents }: { residents: readonly Resident[] }) {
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
  const mine = residents.find((r) => r.isMe);
  return (
    <svg className="map" viewBox="-170 -170 340 340" role="img" aria-label="Map of the city. The gold ring marks your home.">
      <circle r="164" className="map-land" />
      <g className="map-road">
        {RING_ROADS.map((r) => <circle key={r.radius} r={r.radius} />)}
        {Array.from({ length: CITY.avenueCount }, (_, k) => {
          const a = avenueAngle(k);
          const c = Math.cos(a);
          const s = Math.sin(a);
          return <line key={k} x1={c * 20} y1={s * 20} x2={c * CITY.avenueEnd} y2={s * CITY.avenueEnd} />;
        })}
      </g>
      <circle r={CITY.squareRadius} className="map-square" />
      <path d="M0 -15 L10 9 L-10 9 Z" className="map-tree" />
      {residents.map(({ plot, tier }) => (
        <rect key={plot.id} x="-5" y="-5" width="10" height="10" rx="2" fill={tier ? TIER_FILL[tier] : 'none'} className={tier ? undefined : 'map-empty'} transform={`translate(${plot.x.toFixed(1)} ${plot.z.toFixed(1)}) rotate(${((-plot.yaw * 180) / Math.PI).toFixed(0)})`} />
      ))}
      {mine && <circle cx={mine.plot.x} cy={mine.plot.z} r="12" className="map-mine" />}
      <g ref={me}><path d="M0 -14 L10 11 L0 5 L-10 11 Z" className="map-me" /></g>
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
  low: 'Fewer snowflakes, simpler shadows, no chimney smoke',
  medium: 'A balance for most laptops',
  high: 'Everything on, for Apple silicon or a dedicated graphics card',
};

function Settings() {
  const { settingsOpen, quality, showStats, hour, setHour, setQuality, setShowStats, toggleSettings } = useUi();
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
        <button type="button" className="enter" onClick={() => toggleSettings(false)}>Back to the city</button>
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
