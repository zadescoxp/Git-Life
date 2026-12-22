# Commit City

A shared browser city where your GitHub history is your starting money. You arrive from another planet, for Christmas, with a mud hut, and work up to a skyscraper.

This is Phase 2: type a GitHub username to see its starting coins and a preview of its plot, then walk around a Christmas city with made-up residents, drawn like an old printed poster and full of things to throw. Nothing is saved, spent or claimed yet, and there is no multiplayer.

## Run it

You need Node 22.12 or newer.

```bash
npm install
```

To try it straight away with made-up GitHub users such as `demo-new`, `demo-casual`, `demo-busy`, `demo-bot` and `demo-empty`:

```bash
npm run demo
```

Then open http://localhost:5173.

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
| Shift | Run. Running into people knocks them over |
| Space | Jump |
| Mouse | Look around. Click the city first, Esc lets go |
| Click | Throw a snowball, or whatever you are holding |
| E | Pick up or put down |
| F | Slap a sticker on the nearest surface |
| R | Fall over, and get up again |
| T | Day or night |
| Scroll | Zoom |
| O | Settings, including who you play as |

Presents burst open when they hit something hard.

Useful addresses: `?quality=low`, `medium` or `high` picks a graphics level, and `?theme=plain` shows the city with Christmas switched off.

## Where things are

| Path | What it holds |
|---|---|
| `shared/src/economy.ts` | Every number that decides what things are worth |
| `shared/` | City plan, home sizes, and the types the client and server share |
| `server/src/github.ts` | Asks GitHub for contribution history. The only code that holds the token |
| `server/src/coins.ts` | Turns that history into coins and a tower height |
| `server/src/demo/` | The made-up GitHub behind `npm run demo` and the tests |
| `client/src/sim/` | Input, physics, ragdolls, animation and cloth. No rendering |
| `client/src/characters/` | The six playable visitors: skeleton, clothes, helmets and painted art |
| `client/src/toys/` | Presents, toys and stickers |
| `client/src/state/` | Every player in the world, and interface settings |
| `client/src/mock/` | Made-up residents and townsfolk. Phases 3 and 4 replace these files |
| `client/src/world/` | Models and the list of what stands where |
| `client/src/theme/` | Seasonal themes. Change `ACTIVE_THEME` in `index.ts` to switch |
| `client/src/gfx/` | Shared shader, light baking and instancing |
| `client/src/render/` | Scene, camera, weather and effects |

## How starting coins work

- Everyone gets a welcome gift of 1,000 coins.
- At most 10 contributions a day count. Days before the account existed don't.
- What is left earns coins that shrink as they add up: 4,000 counted contributions earn 10,000 coins, and nobody can earn more than 20,000.

The server remembers each answer for 6 hours, in memory, and limits how often one address can ask.

## How the look works

One real light, the sun or moon, decides whether a point is lit or in shadow. Those are two flat colours, with printed dots where they meet. Lamps and windows are added to a top-down light map once at start-up, so they cost almost nothing. A screen pass then draws ink lines at edges, and the last pass adds paper grain. [docs/art-direction.md](docs/art-direction.md) has the reasons and the sources.

## Checks

```bash
npm run typecheck && npm test
```
