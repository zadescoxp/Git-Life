# Commit City

A shared browser city where your GitHub history is your starting money. You arrive from another planet, for Christmas, with a mud hut, and work up to a skyscraper.

This is Phase 1: a walkable Christmas city with made-up residents, drawn like an old printed poster and full of things to throw. There is no GitHub lookup, money, server or multiplayer yet.

## Run it

You need Node 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints, normally http://localhost:5173. For a fair frame-rate reading, use the production build instead:

```bash
npm run build && npm run preview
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
| `shared/` | City plan, home sizes and player types. The server will use these too |
| `client/src/sim/` | Input, physics, ragdolls, animation and cloth. No rendering |
| `client/src/characters/` | The six playable visitors: skeleton, clothes, helmets and painted art |
| `client/src/toys/` | Presents, toys and stickers |
| `client/src/state/` | Every player in the world, and interface settings |
| `client/src/mock/` | Made-up residents and townsfolk. Phases 3 and 4 replace these files |
| `client/src/world/` | Models and the list of what stands where |
| `client/src/theme/` | Seasonal themes. Change `ACTIVE_THEME` in `index.ts` to switch |
| `client/src/gfx/` | Shared shader, light baking and instancing |
| `client/src/render/` | Scene, camera, weather and effects |

## How the look works

One real light, the sun or moon, decides whether a point is lit or in shadow. Those are two flat colours, with printed dots where they meet. Lamps and windows are added to a top-down light map once at start-up, so they cost almost nothing. A screen pass then draws ink lines at edges, and the last pass adds paper grain. [docs/art-direction.md](docs/art-direction.md) has the reasons and the sources.

## Checks

```bash
npm run typecheck && npm test
```
