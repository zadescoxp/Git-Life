/** One palette for the whole city. Everything warm is a light or painted wood; everything else is cold. */
export const PALETTE = {
  snow: '#f6f3ff',
  snowShade: '#cfd0f5',

  mud: '#d98a5b',
  mudDark: '#a85a3c',
  thatch: '#f0bf5b',
  thatchDark: '#c98c36',
  log: '#c06a3a',
  logLight: '#dc8a4e',
  logEnd: '#f4c98c',
  woodDark: '#6d3626',
  wood: '#b0613a',
  stone: '#b9b2d0',
  stoneDark: '#7d77a3',
  trim: '#fff3dc',
  roofSlate: '#3a4a9a',
  roofRed: '#d8383a',
  metal: '#2b2a55',
  brass: '#f6b83c',
  concrete: '#f0dccb',
  glass: '#2f5fc0',

  pine: '#1f7f62',
  pineDark: '#145c50',
  pineLight: '#36a27a',

  red: '#e0312f',
  green: '#1f8f63',
  gold: '#ffc233',
  blue: '#3a78e8',
  cream: '#fff0d0',
  carrot: '#ff8a2a',
  coal: '#1c1838',
} as const;

export const LIGHT = {
  /** Lamp and window light: tungsten orange, not yellow. */
  warm: '#ffb25e',
  window: '#ffc070',
  lamp: '#ffae55',
  bulbRed: '#ff4b3e',
  bulbGreen: '#3fe07c',
  bulbBlue: '#4f9bff',
  bulbGold: '#ffc55a',
} as const;

/** Painted walls for the homes that take a tint. */
export const WALL_TINTS = {
  smallHouse: ['#ff7f6b', '#ffd06a', '#6fc6d8', '#ffc2cf', '#8fd6b0', '#ffa45e'],
  largeHouse: ['#ffd9c2', '#7fb4f0', '#ff9aa2', '#a6dcc0', '#ffcf7a'],
  apartment: ['#ff9d86', '#ffcfa6', '#9fd8d2', '#f7b3cc'],
  skyscraper: ['#ee8a62', '#e9a27c', '#d98aa0', '#f0b27a'],
} as const;
