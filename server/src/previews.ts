import type { ChipPreview } from '@commit-city/shared';
import { previewFor } from './chips';
import { LookupError } from './errors';
import type { GitHubHistory } from './github';

const MINUTE = 60_000;
/** How long an answer is used without asking GitHub again. */
const FRESH = 6 * 60 * MINUTE;
/** Someone may sign up for GitHub right after a failed lookup, so "no such user" is kept briefly. */
const MISSING = 10 * MINUTE;
/** An old answer beats none while GitHub is having trouble. */
const STALE = 7 * 24 * 60 * MINUTE;
const MAX_ENTRIES = 5_000;

type Entry = { at: number; preview: ChipPreview | null };
export type HistorySource = { history(login: string): Promise<GitHubHistory> };

/** Remembers lookups in memory, so refreshing or a popular name doesn't use up the GitHub limit. */
export class Previews {
  private readonly entries = new Map<string, Entry>();
  private readonly pending = new Map<string, Promise<ChipPreview>>();

  constructor(private readonly source: HistorySource, private readonly now: () => number = Date.now) {}

  async get(username: string): Promise<ChipPreview> {
    const key = username.toLowerCase();
    const entry = this.entries.get(key);
    const age = entry ? this.now() - entry.at : Infinity;
    if (entry?.preview && age < FRESH) return entry.preview;
    if (entry && !entry.preview && age < MISSING) throw new LookupError('notFound', `${username} was missing a moment ago`);

    // Ten people asking for the same name at once is one request to GitHub.
    let request = this.pending.get(key);
    if (!request) {
      request = this.fetch(key, username).finally(() => this.pending.delete(key));
      this.pending.set(key, request);
    }
    try {
      return await request;
    } catch (error) {
      const trouble = error instanceof LookupError && (error.code === 'githubBusy' || error.code === 'githubDown');
      if (trouble && entry?.preview && age < STALE) return entry.preview;
      throw error;
    }
  }

  private async fetch(key: string, username: string): Promise<ChipPreview> {
    try {
      const preview = previewFor(await this.source.history(username), this.now());
      this.remember(key, preview);
      return preview;
    } catch (error) {
      if (error instanceof LookupError && error.code === 'notFound') this.remember(key, null);
      throw error;
    }
  }

  private remember(key: string, preview: ChipPreview | null) {
    this.entries.delete(key);
    this.entries.set(key, { at: this.now(), preview });
    // A Map keeps insertion order, so the first key is the oldest.
    if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
  }
}
