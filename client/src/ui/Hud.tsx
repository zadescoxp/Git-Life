import { avenueAngle, CITY, RING_ROADS } from '@commit-city/shared';
import { useEffect, useRef } from 'react';
import type { Resident } from '../mock/residents';
import { frameStats } from '../render/StatsProbe';
import { LOCAL_ID, players } from '../state/players';
import { useUi, type Quality } from '../state/ui';

export function Hud({ residents, greeting }: { residents: readonly Resident[]; greeting: string }) {
  const started = useUi((s) => s.started);
  const showStats = useUi((s) => s.showStats);
  return (
    <div className="hud">
      {started ? (
        <>
          <StreetSign />
          <MiniMap residents={residents} />
          <HomePlate />
          <SettingsButton />
        </>
      ) : (
        <Welcome greeting={greeting} />
      )}
      {showStats && <Stats />}
      <Settings />
    </div>
  );
}

function Welcome({ greeting }: { greeting: string }) {
  const start = useUi((s) => s.start);
  return (
    <section className="welcome">
      <h1>Commit City</h1>
      <p>{greeting} Your mud hut is at the end of Mainline Avenue, past the last ring road.</p>
      <button type="button" className="enter" onClick={start} autoFocus>
        Walk into town
      </button>
      <Controls />
    </section>
  );
}

function Controls() {
  return (
    <dl className="controls">
      <div><dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Walk</dd></div>
      <div><dt><kbd>Shift</kbd></dt><dd>Run</dd></div>
      <div><dt><kbd>Space</kbd></dt><dd>Jump</dd></div>
      <div><dt>Mouse</dt><dd>Look around. Click first, Esc to let go</dd></div>
      <div><dt>Scroll</dt><dd>Zoom</dd></div>
    </dl>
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
  mudHut: '#8f7a68', cabin: '#b08a5e', smallHouse: '#d3a36a', largeHouse: '#efc27c', apartment: '#ffd99a', skyscraper: '#fff3d6',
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
  const { settingsOpen, quality, showStats, setQuality, setShowStats, toggleSettings } = useUi();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (settingsOpen) panel.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, [settingsOpen]);
  if (!settingsOpen) return null;
  return (
    <div className="settings" ref={panel} role="dialog" aria-label="Settings">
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
      <button type="button" onClick={() => toggleSettings(false)}>Back to the city</button>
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
