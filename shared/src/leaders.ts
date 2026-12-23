import type { GameId } from './arcade';

/** Only signed-in players are ever on a board. */
export type Leader = { name: string; value: number };
export type Leaders = {
  /** When this week began: Monday at midnight, UTC. */
  since: string;
  /** Most chips, counting the ones on a table. */
  chips: Leader[];
  /** Won at the games since then, less what was lost. */
  won: Leader[];
  arcade: Record<GameId, { week: Leader[]; ever: Leader[] }>;
};

export function weekStart(now: number): number {
  const day = 86_400_000;
  const today = Math.floor(now / day);
  // Day 0 was a Thursday.
  return (today - ((today + 3) % 7)) * day;
}
export const dayStart = (now: number) => Math.floor(now / 86_400_000) * 86_400_000;
