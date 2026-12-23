import type { Leaders } from '@commit-city/shared';
import { create } from 'zustand';

type State = {
  leaders: Leaders | null;
  failed: boolean;
  /** The panel is on the screen. */
  open: boolean;
  toggle(open?: boolean): void;
};

export const useLeaders = create<State>((set, get) => ({
  leaders: null,
  failed: false,
  open: false,
  toggle(open = !get().open) {
    set({ open });
    if (open) void loadLeaders();
  },
}));

let asking = false;
/** Fetches the boards again. What was there stays up if it doesn't work. */
export async function loadLeaders() {
  if (asking) return;
  asking = true;
  try {
    const answer = await fetch('/api/leaders');
    if (!answer.ok) throw new Error(String(answer.status));
    useLeaders.setState({ leaders: (await answer.json()) as Leaders, failed: false });
  } catch {
    useLeaders.setState({ failed: true });
  } finally {
    asking = false;
  }
}
