# Commit Casino

A live casino in the browser, on a square inspired by Monte Carlo, at Christmas, with visitors from another planet. Your GitHub commits will be your chips.

Chips are only a score inside the game. They cost nothing, can't be bought, and can't be turned into money.

What works now: walk round the square, look at the cars, go into The Grand Commit, and play blackjack and slot machines live with other people and with bots. Everyone plays with 500 practice chips, which are not kept. You can type a GitHub username to see what its history is worth. Signing in, so those chips are really yours, comes next; poker, arcade games and leaderboards come after that.

## Run it

You need Node 22.12 or newer.

```bash
npm install
```

To try it straight away with made-up GitHub users such as `demo-new`, `demo-casual`, `demo-busy`, `demo-bot` and `demo-empty`:

```bash
npm run demo
```

Then open http://localhost:5173. To play against yourself, open it in a second tab: each tab is its own guest.

### Set up the GitHub lookup

Real usernames need a GitHub token. It stays on the server and is never sent to the browser.

1. Create a classic token at https://github.com/settings/tokens/new. Leave every scope unticked, because the game only reads public activity.
2. Copy `.env.example` to `.env` and paste the token after `COMMIT_CITY_GITHUB_TOKEN=`.
3. Start the game:

```bash
npm run dev
```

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
| O | Settings, including who you play as |

At a blackjack table: Enter bets, H hits, J stands, K doubles, L splits.

Useful addresses: `?quality=low`, `medium` or `high` picks a graphics level, and `?theme=plain` shows the square with Christmas switched off.

## The rules, and who enforces them

The server shuffles, deals, spins and pays. The browser only sends wishes ("sit here", "bet 50", "hit") and shows the answers, so changing the page changes nothing. In particular:

- The dealer's hidden card is never sent before it is turned over.
- Bets are checked against the table's limits and your chips, and taken at once. There are no bets after the deal.
- Every decision carries a number, so a late or repeated message can't act twice.
- You have to walk to a table to sit at it, and the server refuses speeds nobody can walk.
- Every chip that moves is written to a ledger with two sides, which always adds up to zero.
- Cards and reels use the operating system's secure random numbers.

| Blackjack | |
|---|---|
| Decks | 6, reshuffled between rounds after three quarters are dealt |
| Blackjack | Pays 3 to 2 |
| Dealer | Stands on every 17 |
| Double | Any first two cards |
| Split | Up to four hands; split aces get one card each |
| Tables | Comet 10 to 100, Eclipse 50 to 500, Nova 100 to 1,000 |

The slot machines give back 95.65% of what is bet, on average over a very long time.

Bots sit down with 500 to 1,000 chips each, play by the same rules through the same code as everyone else, and leave when they run low. They are marked "(bot)", and there is always room left for people.

## How commits turn into chips

- Everyone gets 1,000 welcome chips.
- At most 10 contributions a day count. Days before the account existed don't.
- What is left earns chips that shrink as they add up: 4,000 counted contributions earn 10,000 chips, and nobody can earn more than 20,000.

The server remembers each answer for 6 hours, in memory, and limits how often one address can ask.

## Where things are

| Path | What it holds |
|---|---|
| `shared/src/casino.ts` | Every house rule, bet, payout and timer |
| `shared/src/economy.ts` | How commits turn into chips |
| `shared/src/place.ts` | Where the walls, tables, seats and machines are, for client and server alike |
| `shared/src/protocol.ts` | Every message between browser and server |
| `server/src/casino/` | The live room: ledger, shoe, blackjack, slots and bots |
| `server/src/github.ts` | Asks GitHub for contribution history. The only code that holds the token |
| `server/src/demo/` | The made-up GitHub behind `npm run demo` and the tests |
| `client/src/net/` | The connection, and putting everyone else into the scene |
| `client/src/casino/` | The printed sheet: cards, felts, reels and signs |
| `client/src/world/` | The casino, cars, hotel, café and square, all built in code |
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
