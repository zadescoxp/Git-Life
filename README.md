# Commit City

A shared browser city where your GitHub history is your starting money. You arrive with a mud hut and work up to a skyscraper.

This is Phase 1: a walkable Christmas city with made-up residents. There is no GitHub lookup, money, server or multiplayer yet.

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
| Shift | Run |
| Space | Jump |
| Mouse | Look around. Click the city first, Esc lets go |
| Scroll | Zoom |
| O | Settings |

Useful addresses: `?quality=low`, `medium` or `high` picks a graphics level, and `?theme=plain` shows the city with Christmas switched off.

## Where things are

| Path | What it holds |
|---|---|
| `shared/` | City plan, home sizes and player types. The server will use these too |
| `client/src/sim/` | Input and physics. No rendering |
| `client/src/state/` | Every player in the world, and interface settings |
| `client/src/mock/` | Made-up residents and townsfolk. Phases 3 and 4 replace these files |
| `client/src/world/` | Models and the list of what stands where |
| `client/src/theme/` | Seasonal themes. Change `ACTIVE_THEME` in `index.ts` to switch |
| `client/src/gfx/` | Shared shader, light baking and instancing |
| `client/src/render/` | Scene, camera, weather and effects |

## How the lighting works

Only two real lights exist: the moon, which casts shadows, and the sky. Every lamp, window and string light is added to a top-down light map once at start-up. All materials read that map, so walls, snow, people and falling flakes near a lamp are lit by it at almost no cost.

## Checks

```bash
npm run typecheck && npm test
```
