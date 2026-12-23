# Commit Casino

A live casino in the browser, on a square inspired by Monte Carlo, at Christmas, with visitors from another planet. Your GitHub commits are your chips.

Chips are only a score inside the game. They cost nothing, can't be bought, and can't be turned into money.

What works now: walk round the square, look at the cars, go into The Grand Commit, and play Texas Hold'em, blackjack and slot machines live with other people and with bots. Sign in with GitHub and your commits become chips that are saved. Without signing in you play with 500 practice chips, which are not kept.

Besides the tables there are six arcade cabinets with three games, leaderboards for signed-in players, and a second casino on The Merry Merge, a cruise ship moored behind The Grand Commit. A ticket for the ship is 500 chips.

## Run it

You need Node 22.12 or newer.

```bash
npm install
```

To try it straight away with made-up GitHub users such as `demo-new`, `demo-casual`, `demo-busy`, `demo-bot` and `demo-empty`:

```bash
npm run demo
```

Then open http://localhost:5173. To play against yourself, open it in a second tab without signing in: each tab is its own guest.

Signing in works in the demo too. It takes you to a made-up GitHub page where you pick who to be, and the chips are kept in `server/data/demo`.

### Set up GitHub sign-in

To play with your own commits, GitHub needs to know about your copy of the game. This takes a few minutes, once. One command walks you through it:

```bash
npm run setup
```

It gives you the GitHub page to open, asks for the two values that page shows you, and saves them in `.env`. Then start the game with `npm run dev` instead of `npm run demo`, and open http://localhost:5173. Use `localhost`, not `127.0.0.1`.

```bash
npm run dev
```

To do the same by hand:

1. On GitHub, open Settings, Developer settings, OAuth Apps, and choose New OAuth App: https://github.com/settings/applications/new
2. Name it what you like. For Homepage URL use `http://localhost:5173`, and for Authorization callback URL use `http://localhost:5173/api/auth/callback`.
3. Copy `.env.example` to `.env`. Paste the Client ID after `COMMIT_CITY_GITHUB_CLIENT_ID=`.
4. Choose Generate a new client secret, and paste it after `COMMIT_CITY_GITHUB_CLIENT_SECRET=`. Treat it like a password: never share it or commit it.

The game asks GitHub for no permissions, so it sees only what is public. The access GitHub hands over is used once, to count, then thrown away.

### Set up the username lookup

Optional. "What is a username worth?" needs a GitHub token of the server's own. It stays on the server and is never sent to the browser.

1. Create a classic token at https://github.com/settings/tokens/new. Leave every scope unticked, because the game only reads public activity.
2. Paste the token after `COMMIT_CITY_GITHUB_TOKEN=` in `.env`, and start the game again.

For a fair frame-rate reading, use the production build. The server then serves everything at http://localhost:8787:

```bash
npm run build && npm start
```

## Controls

| Input | Action |
|---|---|
| W A S D or arrows | Walk |
| Shift | Run. Running into people outside knocks them over |
| Space | Jump. At a slot machine, spin |
| Mouse | Look around. Click the game first, Esc lets go |
| E | Take a seat, get up, pick things up, put them down |
| Click | Throw a snowball outside, or whatever you are holding |
| F | Slap a sticker on the nearest surface |
| R | Fall over, and get up again |
| T | Day or night |
| Scroll | Zoom. Sitting down, scroll back to see yourself |
| B | Leaderboard |
| O | Settings, including who you play as |

At a blackjack table: Enter bets, H hits, J stands, K doubles, L splits.

At an arcade cabinet: Enter pays for a go, A and D (or the arrows) move, Space drops.

At a poker table: H folds, J checks or calls, K bets or raises by the amount on the slider.

Useful addresses: `?quality=low`, `medium` or `high` picks a graphics level, and `?theme=plain` shows the square with Christmas switched off.

## The rules, and who enforces them

The server shuffles, deals, spins and pays. The browser only sends wishes ("sit here", "bet 50", "hit") and shows the answers, so changing the page changes nothing. In particular:

- The dealer's hidden card is never sent before it is turned over. At poker, your two cards are sent to you alone.
- Bets are checked against the table's limits and your chips, and taken at once. There are no bets after the deal.
- Every decision carries a number, so a late or repeated message can't act twice.
- You have to walk to a table to sit at it, and the server refuses speeds nobody can walk.
- Every chip that moves is written to a ledger with two sides, which always adds up to zero.
- Typing a username never gives anyone its chips. Only signing in on GitHub as that person does.
- Saved chips can't be bet while they can't be written down, and a bet caught by a server crash goes back to its owner. A poker hand that was cut off counts as never played.
- Cards and reels use the operating system's secure random numbers.

| Blackjack | |
|---|---|
| Decks | 6, reshuffled between rounds after three quarters are dealt |
| Blackjack | Pays 3 to 2 |
| Dealer | Stands on every 17 |
| Double | Any first two cards |
| Split | Up to four hands; split aces get one card each |
| Tables | Comet 10 to 100, Eclipse 50 to 500, Nova 100 to 1,000 |
| On the ship | Halley 50 to 1,000, Solstice 250 to 5,000 |

| Texas Hold'em | |
|---|---|
| Orion | Practice chips. Blinds 5 and 10, buy in with 200 to 1,000 |
| Vega | Saved chips. Blinds 5 and 10, buy in with 200 to 1,000 |
| Lyra | Saved chips. Blinds 25 and 50, buy in with 1,000 to 5,000 |
| Mira, on the ship | Practice chips. Blinds 5 and 10, buy in with 200 to 2,000 |
| Altair, on the ship | Saved chips. Blinds 50 and 100, buy in with 2,000 to 10,000 |
| Betting | No limit, in steps of 5. A raise is at least as big as the last one |
| All in | You can only win from each player as much as you put in; the rest goes to a side pot |
| Time | 22 seconds a turn, then you check or fold. After two in a row you lose your seat |
| Leaving | Folds your hand and gives you back what is in front of you |
| House | Takes nothing. The pot goes to the winners |

Practice chips are free, so they never share a poker table with saved ones. Otherwise anyone could lose free chips to a friend on purpose. People with several real GitHub accounts could still do that between them.

| Arcade | |
|---|---|
| Gift Stack | Drop each gift on the one below. What hangs over the edge is cut off |
| Meteor Run | Dodge the rocks and catch the gifts, with three lives |
| Claw Cargo | Grab toys off two moving belts in 45 seconds. Coal costs points |
| Price | 10 chips a go. A good score wins 5 to 80 |
| Most a day | 500 chips in prizes for each player, counted from 00:00 UTC. Scores count after that too |

The browser never sends an arcade score. It sends which keys you pressed and when, and the server plays the same game again from those keys to get the score. It refuses keys that arrive faster than the clock allows, and ends a game that falls more than 10 seconds behind. It can't tell whether a person or a program pressed the keys, which is one reason for the daily limit.

| The ship | |
|---|---|
| Ticket | 500 chips, paid at the gate on the Sea Terrace behind the casino |
| How long | Until you go ashore, or 12 hours. Losing the connection, reloading or a server restart doesn't cost you the ticket |
| Without one | The server refuses every position past the gate, so nobody can sit there either |

The leaderboards show most chips, most won this week, and the best arcade scores of the week and of all time. Only signed-in players are on them, under their GitHub username. Weeks start on Monday at 00:00 UTC. Gifts from the house and tickets don't count as winnings or losses.

The slot machines give back 95.65% of what is bet, on average over a very long time.

Bots sit down with 500 to 1,000 chips each, or up to twice what it takes to sit down at the dearest tables, play by the same rules through the same code as everyone else, and leave when they run low. They are marked "(bot)", and there is always room left for people.

## How commits turn into chips

- Everyone who signs in gets 1,000 welcome chips, once.
- At most 10 contributions a day count. Days before the account existed don't.
- What is left earns chips that shrink as they add up: 4,000 counted contributions earn 10,000 chips, and nobody can earn more than 20,000.
- Counting again adds only what is new, and never takes chips away.
- After you first sign in, old days are closed. Filling in commits more than 30 days back adds nothing.
- If you drop below 10 saved chips, the house gives you 200, at most once in 24 hours.

One limit to know about: commits backdated before somebody first signs in can't be told from real ones. The daily limit and the cap keep what they earn small.

The server remembers each answer for 6 hours, in memory, and limits how often one address can ask.

## Where things are

| Path | What it holds |
|---|---|
| `shared/src/casino.ts` | Every house rule, bet, payout and timer |
| `shared/src/poker.ts` | Which poker hand beats which |
| `shared/src/arcade.ts` | The three arcade games, played by the browser and again by the server |
| `shared/src/economy.ts` | How commits turn into chips |
| `shared/src/place.ts` | Where the walls, tables, seats and machines are, for client and server alike |
| `shared/src/protocol.ts` | Every message between browser and server |
| `server/src/casino/` | The live room: ledger, shoe, blackjack, poker, slots, arcade and bots |
| `server/src/setup.ts` | `npm run setup`, which connects the game to GitHub |
| `server/src/signin.ts` | Signing in with GitHub, and the session cookie |
| `server/src/accounts.ts` | Saved players, their chips and the ledger on disk |
| `server/src/db.ts` | The database: a folder on this computer, or Postgres |
| `server/src/github.ts` | Asks GitHub for contribution history |
| `server/src/demo/` | The made-up GitHub behind `npm run demo` and the tests |
| `client/src/net/` | The connection, and putting everyone else into the scene |
| `client/src/arcade/` | Drawing the arcade games, and following other people's |
| `client/src/casino/` | The printed sheet: cards, felts, reels and signs |
| `client/src/world/` | The casino, cruise ship, cars, hotel, café and square, all built in code |
| `client/src/sim/` | Input, physics, ragdolls, animation and cloth. No rendering |
| `client/src/characters/` | The six playable visitors |
| `client/src/render/` | Scene, camera, tables, weather and effects |
| `client/src/theme/` | Seasonal themes. Change `ACTIVE_THEME` in `index.ts` to switch |

## How the look works

One real light, the sun or moon, decides whether a point is lit or in shadow. Those are two flat colours, with printed dots where they meet. Lamps and windows are added to a top-down light map once at start-up, so they cost almost nothing. A screen pass then draws ink lines at edges, and the last pass adds paper grain. [docs/art-direction.md](docs/art-direction.md) has the reasons and the sources.

## Checks

```bash
npm run typecheck && npm test
```

The saved-chips tests also run against a Postgres server if `TEST_DATABASE_URL` names one. They delete its game tables, so never point it at real chips.
