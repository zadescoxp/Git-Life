import { cleanUsername, LOOKUP_ERRORS, type LookupErrorCode, type LookupFailure, type PlotPreview } from '@commit-city/shared';
import { create } from 'zustand';

/** `offline` is the client's own: the server never answered. */
export type LookupProblem = LookupErrorCode | 'offline';

export type Lookup =
  | { phase: 'idle' }
  | { phase: 'asking'; name: string }
  | { phase: 'found'; preview: PlotPreview }
  | { phase: 'failed'; name: string; problem: LookupProblem; retryAfter?: number };

/** What to stand on the plot while looking at it. */
export type PlotView = 'hut' | 'tower';

type PreviewState = {
  lookup: Lookup;
  view: PlotView;
  ask(typed: string): Promise<void>;
  setView(view: PlotView): void;
  clear(): void;
};

const NAME_KEY = 'commit-city:username';
let current: AbortController | null = null;

export const usePreview = create<PreviewState>((set) => ({
  lookup: { phase: 'idle' },
  view: 'hut',
  async ask(typed) {
    current?.abort();
    const name = cleanUsername(typed);
    if (!name) {
      set({ lookup: { phase: 'failed', name: typed.trim(), problem: 'badName' } });
      return;
    }
    const mine = new AbortController();
    current = mine;
    set({ lookup: { phase: 'asking', name }, view: 'hut' });
    const lookup = await fetchPreview(name, mine.signal);
    // Only the latest question gets to answer.
    if (mine.signal.aborted) return;
    if (lookup.phase === 'found') rememberName(lookup.preview.username);
    set({ lookup });
  },
  setView: (view) => set({ view }),
  clear: () => {
    current?.abort();
    set({ lookup: { phase: 'idle' }, view: 'hut' });
  },
}));

async function fetchPreview(name: string, signal: AbortSignal): Promise<Lookup> {
  try {
    const response = await fetch(`/api/preview/${encodeURIComponent(name)}`, { signal });
    const body = (await response.json()) as PlotPreview | LookupFailure;
    if (response.ok && 'coins' in body) return { phase: 'found', preview: body };
    const problem = 'error' in body && LOOKUP_ERRORS.includes(body.error) ? body.error : 'offline';
    return { phase: 'failed', name, problem, retryAfter: 'error' in body ? body.retryAfter : undefined };
  } catch {
    return { phase: 'failed', name, problem: 'offline' };
  }
}

/** Fills in the box next time. Only the name is kept: coins always come from the server. */
function rememberName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Typing it again is fine.
  }
}

export function lastName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}
