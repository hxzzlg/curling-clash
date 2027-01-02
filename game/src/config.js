// Frostline Curling — shared layout, game modes and tuning constants.
// The sheet is drawn top-down, hack on the left, house on the right.
export const W = 1280;
export const H = 720;

export const SHEET = { left: 56, right: 1224, top: 96, bottom: 628 };
export const CENTER_Y = (SHEET.top + SHEET.bottom) / 2; // 362
export const HOUSE = { x: 1006, y: CENTER_Y, r12: 150, r8: 100, r4: 50, button: 15 };
export const HACK = { x: 168, y: CENTER_Y };
export const HOG_X = 806; // a stone that stops short of here (untouched) is hogged out
export const BACK_X = HOUSE.x + HOUSE.r12; // 1156, back line through the house edge
export const STONE_R = 19;

export const FRICTION = 78; // px/s^2 of ice deceleration at rest pace
export const SWEEP_FRICTION = 0.68; // sweeping cuts friction to this fraction
export const SWEEP_CURL = 0.42; // ...and mostly straightens the curl
export const RESTITUTION = 0.93; // stone-on-stone bounciness

export const STONES_PER_END = 4; // per team
export const ENDS_PER_MATCH = 4;

export const TEAMS = [
  { id: 0, name: 'YOU', short: 'YOU', color: '#e63946', dark: '#7f1d2d', light: '#ff8fa3' },
  { id: 1, name: 'AURORA AI', short: 'AI', color: '#1f7ae0', dark: '#0d3b8c', light: '#7fd8ff' },
];

// Power 0..100 maps to release speed. A draw to the button sits near 46,
// a guard near 34, a firm takeout above 78.
export function powerToSpeed(power) {
  return 210 + power * 3.3;
}
export function speedToPower(speed) {
  return (speed - 210) / 3.3;
}

// The three ways to play, chosen on the title screen.
export const GAME_MODES = [
  {
    id: 'quick',
    name: 'QUICK MATCH',
    tagline: 'One match, your choice of opponent',
    meta: '4 ENDS · ANY SKIP',
    ends: ENDS_PER_MATCH,
  },
  {
    id: 'tournament',
    name: 'TOURNAMENT',
    tagline: 'Win three rounds, lift the trophy',
    meta: 'QF · SF · FINAL',
    ends: 3,
  },
  {
    id: 'challenge',
    name: 'BUTTON CHALLENGE',
    tagline: 'Eight draw stones, scored by ring',
    meta: '8 STONES · 40 PTS MAX',
    ends: 1,
  },
];

export const CHALLENGE_STONES = 8;

// Title-screen card geometry, shared by renderer and input hit-testing.
export const TITLE_LAYOUT = {
  modeCards: { y: 238, h: 78, w: 308, gap: 22, x0: 168 },
  opponentCards: { y: 356, h: 96, w: 222, gap: 16, x0: 172 },
  icePills: { y: 474, h: 38, w: 176, gap: 14, x0: 268 },
};

export function titleCardX(row, index) {
  return row.x0 + index * (row.w + row.gap);
}

export function hitTitleCard(row, count, x, y) {
  if (y < row.y || y > row.y + row.h) return -1;
  for (let i = 0; i < count; i++) {
    const cx = titleCardX(row, i);
    if (x >= cx && x <= cx + row.w) return i;
  }
  return -1;
}
