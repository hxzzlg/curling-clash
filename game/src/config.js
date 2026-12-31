// Frostline Curling — shared layout and tuning constants.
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
