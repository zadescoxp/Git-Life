import { christmasTheme } from './christmas';
import { plainTheme } from './plain';
import type { Theme } from './types';

const THEMES: Record<string, Theme> = {
  [christmasTheme.id]: christmasTheme,
  [plainTheme.id]: plainTheme,
};

/** Change this one line when the holidays are over. */
const ACTIVE_THEME = christmasTheme.id;

/** `?theme=plain` previews another theme without changing the setting. */
export function activeTheme(): Theme {
  const asked = new URLSearchParams(window.location.search).get('theme');
  return (asked && THEMES[asked]) || THEMES[ACTIVE_THEME]!;
}
