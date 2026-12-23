import { CASINO, type Account, type SignInError } from '@commit-city/shared';
import { useEffect, useRef, useState } from 'react';
import { SIGN_IN, signOut, useAccount } from '../state/account';
import { useUi } from '../state/ui';
import { CountUp, explain } from './Lookup';

const number = new Intl.NumberFormat('en');

const PROBLEM: Record<SignInError, string> = {
  cancelled: 'You cancelled on GitHub, so nothing happened. You can still play with practice chips.',
  expired: 'That sign-in took too long or was already used. Please start again.',
  tooMany: "That's a lot of sign-ins. Try again in a minute.",
  githubBusy: 'GitHub has asked us to slow down. Try again in a few minutes.',
  githubDown: 'GitHub is having trouble answering. Try again in a minute.',
  notSetUp: import.meta.env.DEV ? "GitHub didn't accept this game's Client ID and secret. Stop the game, run npm run setup, and paste them again." : "Signing in isn't set up properly on this server yet.",
  server: 'Something went wrong on our side. Please try again.',
  badName: 'GitHub sent an answer we could not read. Please try again.',
  notFound: 'GitHub sent an answer we could not read. Please try again.',
};

/** The two ways in for somebody who isn't signed in. */
export function WaysIn() {
  const start = useUi((s) => s.start);
  const { known, canSignIn, back } = useAccount();
  const practice = `Play with ${CASINO.practiceChips} practice chips`;
  return (
    <>
      {back && back !== 'ok' && <p className="problem" role="alert">{PROBLEM[back] ?? PROBLEM.server}</p>}
      {back === 'ok' && known && <p className="problem" role="alert">You signed in, but your browser didn't keep the cookie. Allow cookies for this page and try again.</p>}
      {known && canSignIn ? (
        <>
          <a className="enter" href={SIGN_IN}>Sign in with GitHub</a>
          <p className="small">Your commits become your chips, and they are saved. The game only sees what is public.</p>
          <button type="button" className="plain" onClick={start}>{practice}</button>
        </>
      ) : (
        <>
          <button type="button" className="enter" onClick={start}>{practice}</button>
          {known && (import.meta.env.DEV
            ? <p className="small">To play with your own commits, connect GitHub: stop the game, run <code>npm run setup</code>, then <code>npm run dev</code>.</p>
            : <p className="small">Signing in with GitHub isn't switched on here yet.</p>)}
        </>
      )}
    </>
  );
}

/** What you have, for somebody who is signed in. */
export function YourChips({ account }: { account: Account }) {
  const start = useUi((s) => s.start);
  const back = useAccount((s) => s.back);
  const heading = useRef<HTMLHeadingElement>(null);
  const fresh = back === 'ok';
  useEffect(() => {
    if (fresh) heading.current?.focus();
  }, [fresh]);
  return (
    <>
      {back && back !== 'ok' && <p className="problem" role="alert">{PROBLEM[back] ?? PROBLEM.server}</p>}
      <div className="receipt">
        <h2 ref={heading} tabIndex={-1}>
          <span className="receipt-name">{account.username}</span>
          <span className="receipt-total"><CountUp to={account.chips} /> chips</span>
        </h2>
        {fresh && <News account={account} />}
      </div>
      <button type="button" className="enter" onClick={start}>Walk in</button>
      <div className="choices">
        {!fresh && <a className="plain" href={SIGN_IN}>Count my new commits</a>}
        <SignOut />
      </div>
    </>
  );
}

/** What the count that just finished found. */
function News({ account }: { account: Account }) {
  const { added, earned, contributions, counted, since } = account;
  const first = added > earned;
  if (first) {
    return (
      <>
        <dl>
          <div><dt>Welcome chips</dt><dd>{number.format(added - earned)}</dd></div>
          <div><dt>{`${number.format(contributions)} contributions since ${since}`}</dt><dd>{number.format(earned)}</dd></div>
        </dl>
        <p>{explain(contributions, counted)}</p>
      </>
    );
  }
  return <p>{added > 0 ? `Your new commits earned ${number.format(added)} chips.` : 'No new chips this time. Commit something and count again.'}</p>;
}

export function SignOut() {
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" className="plain" onClick={() => void signOut().then((ok) => setFailed(!ok))}>
      {failed ? "Couldn't sign out. Try again" : 'Sign out'}
    </button>
  );
}
