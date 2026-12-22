import { SKYSCRAPER_EXTRA_FLOORS, type PlotPreview } from '@commit-city/shared';
import { useEffect, useRef, useState } from 'react';
import { lastName, usePreview, type Lookup } from '../state/preview';

const number = new Intl.NumberFormat('en');

export function LookupForm() {
  const lookup = usePreview((s) => s.lookup);
  const ask = usePreview((s) => s.ask);
  const [typed, setTyped] = useState(() => (lookup.phase === 'failed' ? lookup.name : lastName()));
  const asking = lookup.phase === 'asking';
  return (
    <form
      className="lookup"
      onSubmit={(e) => {
        e.preventDefault();
        void ask(typed);
      }}
    >
      <label htmlFor="username">Your GitHub username</label>
      <div className="lookup-row">
        <input
          id="username" value={typed} onChange={(e) => setTyped(e.target.value)} required maxLength={120}
          autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-invalid={lookup.phase === 'failed'} aria-describedby="lookup-note"
        />
        <button type="submit" className="enter" disabled={asking}>{asking ? 'Counting' : 'See my coins'}</button>
      </div>
      <p id="lookup-note" className={lookup.phase === 'failed' ? 'lookup-problem' : 'lookup-note'} role="status">
        {noteFor(lookup)}
      </p>
    </form>
  );
}

function noteFor(lookup: Lookup): string {
  if (lookup.phase === 'asking') return `Counting ${lookup.name}'s contributions. Long histories take a few seconds.`;
  if (lookup.phase !== 'failed') return 'Your GitHub history is your starting money. This only reads public activity.';
  const wait = lookup.retryAfter ? `in ${spell(lookup.retryAfter)}` : 'in a minute';
  switch (lookup.problem) {
    case 'badName': return "That can't be a GitHub username. They only use letters, numbers and hyphens.";
    case 'notFound': return `There is no "${lookup.name}" on GitHub. Check the spelling. Organisations don't get a plot, only people do.`;
    case 'tooMany': return `That's a lot of lookups. Try again ${wait}.`;
    case 'githubBusy': return `GitHub has asked us to slow down. Try again ${wait}.`;
    case 'githubDown': return 'GitHub is having trouble answering. Try again in a minute.';
    case 'notSetUp': return "Username lookup isn't switched on here yet. You can still walk in as a guest.";
    case 'offline': return "Can't reach the city's server. Try again, or walk in as a guest.";
  }
}

function spell(seconds: number): string {
  if (seconds < 90) return seconds === 1 ? '1 second' : `${seconds} seconds`;
  return `${Math.ceil(seconds / 60)} minutes`;
}

/** What someone starts with, how it adds up, and what could stand on their plot. */
export function Receipt({ preview, address }: { preview: PlotPreview; address: string }) {
  const view = usePreview((s) => s.view);
  const setView = usePreview((s) => s.setView);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const { coins, contributions, counted } = preview;
  return (
    <div className="receipt">
      <h2 ref={heading} tabIndex={-1}>
        <span className="receipt-name">{preview.username}</span>
        <span className="receipt-total"><CountUp to={coins.total} /> coins</span>
      </h2>
      <dl>
        <div><dt>Welcome gift</dt><dd>{number.format(coins.welcome)}</dd></div>
        <div><dt>{`${number.format(contributions)} contributions since ${preview.since}`}</dt><dd>{number.format(coins.earned)}</dd></div>
      </dl>
      <p>{explain(contributions, counted)}</p>
      <fieldset className="plot-view">
        <legend>{address}</legend>
        <label><input type="radio" name="view" checked={view === 'hut'} onChange={() => setView('hut')} /><span>Your mud hut</span></label>
        <label><input type="radio" name="view" checked={view === 'tower'} onChange={() => setView('tower')} /><span>Your tower, one day</span></label>
      </fieldset>
      <p aria-live="polite">
        {view === 'tower'
          ? `With this history it could reach ${preview.towerFloors + SKYSCRAPER_EXTRA_FLOORS} floors. More activity makes it taller.`
          : 'Everyone starts in one of these.'}
      </p>
    </div>
  );
}

function explain(contributions: number, counted: number): string {
  if (contributions === 0) return 'No public contributions yet, so you start with the welcome gift. If your work is private, you can turn on private contributions in your GitHub profile.';
  if (counted < contributions) return `${number.format(counted)} of them count, because one busy day can only do so much. The first ones are worth the most.`;
  return 'All of them count. The first ones are worth the most.';
}

function CountUp({ to }: { to: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const show = (n: number) => el.current && (el.current.textContent = number.format(Math.round(n)));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(to);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - began) / 1100);
      show(to * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return (
    <>
      <span className="sr-only">{number.format(to)}</span>
      <span ref={el} aria-hidden="true" />
    </>
  );
}

/** Coins in the corner while walking around. They come from the server and nothing here can change them. */
export function Purse() {
  const lookup = usePreview((s) => s.lookup);
  if (lookup.phase !== 'found') return null;
  return (
    <div className="purse">
      <strong>{number.format(lookup.preview.coins.total)} coins</strong>
      <span>Preview for {lookup.preview.username}</span>
    </div>
  );
}
