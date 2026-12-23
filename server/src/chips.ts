import { ECONOMY, type ChipPreview } from '@commit-city/shared';
import type { GitHubHistory } from './github';

const DAY = 86_400_000;
const { starting } = ECONOMY;

/** Climbs fast at first, then flattens out: 0 at 0, a half at `halfway`, never quite 1. */
const levelOff = (n: number, halfway: number) => n / (n + halfway);

/** Whole chips for contributions that have already been through the daily limit. */
export function earnedChips(counted: number): number {
  return Math.floor(starting.topChips * levelOff(counted, starting.halfwayAt));
}

/**
 * Commits can be backdated to any day. Days before the account existed or after today can't be
 * real, so they are dropped, with a day's slack each way for time zones.
 */
export function believableDays(history: GitHubHistory, now: number): [date: string, count: number][] {
  const first = isoDay(Date.parse(history.createdAt) - DAY);
  const last = isoDay(now + DAY);
  return [...history.days].filter(([date]) => date >= first && date <= last);
}

export function previewFor(history: GitHubHistory, now: number): ChipPreview {
  const days = believableDays(history, now);
  const contributions = days.reduce((sum, [, n]) => sum + n, 0);
  const counted = countDays(days);
  const earned = earnedChips(counted);
  return {
    username: history.login,
    since: new Date(history.createdAt).getUTCFullYear(),
    contributions,
    counted,
    chips: { welcome: starting.welcomeChips, earned, total: starting.welcomeChips + earned },
  };
}

const countDays = (days: [string, number][]) => days.reduce((sum, [, n]) => sum + Math.min(n, starting.maxPerDay), 0);

/** Days up to and including `to` are settled: they were worth `count`, and nothing can add to them. */
export type Settled = { to: string; count: number };

/** Counts a returning player's commits. Days already settled keep the count they had. */
export function recount(history: GitHubHistory, settled: Settled | null, now: number): { contributions: number; counted: number; settled: Settled } {
  const days = believableDays(history, now);
  const open = days.filter(([date]) => !settled || date > settled.to);
  const before = settled?.count ?? 0;
  const latest = isoDay(now - ECONOMY.lateDays * DAY);
  const to = settled && settled.to > latest ? settled.to : latest;
  return {
    contributions: days.reduce((sum, [, n]) => sum + n, 0),
    counted: before + countDays(open),
    settled: { to, count: before + countDays(open.filter(([date]) => date <= to)) },
  };
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
