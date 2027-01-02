// Four AI skips with distinct personalities plus their shared shot
// solver. Aggression, guard bias, draw preference and sweep skill shape
// every call; plans use the player's own trajectory prediction, then
// rating-scaled human error is added.
import { HOUSE, HACK, HOG_X, CENTER_Y, STONES_PER_END, powerToSpeed } from './config.js';
import { predict, scoreEnd } from './physics.js';

export const OPPONENTS = [
  {
    id: 'pip',
    name: 'PIP THE ROOKIE',
    short: 'PIP',
    initials: 'PR',
    style: 'Draws first, asks questions later',
    rating: 1180,
    errorScale: 2.7, // execution error multiplier
    aggression: 0.25, // appetite for takeouts over draws
    guardBias: 0.15, // urge to protect a lead with guards
    drawBias: 0.9, // preference for the button over the front
    sweepSkill: 0.35, // how reliably the front end saves a short draw
    taunt: 'Pip is still learning where the hog line is.',
  },
  {
    id: 'aurora',
    name: 'AURORA AI',
    short: 'AI',
    initials: 'AA',
    style: 'Percentage curling, no free stones',
    rating: 1640,
    errorScale: 1.0,
    aggression: 0.55,
    guardBias: 0.45,
    drawBias: 0.65,
    sweepSkill: 0.75,
    taunt: 'Aurora AI reads the house like a spreadsheet.',
  },
  {
    id: 'wall',
    name: 'THE WALL',
    short: 'WALL',
    initials: 'TW',
    style: 'Guards everything it owns',
    rating: 1875,
    errorScale: 0.62,
    aggression: 0.3,
    guardBias: 0.92,
    drawBias: 0.35,
    sweepSkill: 0.85,
    taunt: 'The Wall would guard a two-point lead in July.',
  },
  {
    id: 'sniper',
    name: 'SNIPER SOL',
    short: 'SOL',
    initials: 'SS',
    style: 'Takeout machine, hammer hunter',
    rating: 2110,
    errorScale: 0.38,
    aggression: 0.95,
    guardBias: 0.2,
    drawBias: 0.5,
    sweepSkill: 0.9,
    taunt: 'Sol has never seen a stone he would not hit.',
  },
];

export function opponentAt(index) {
  const n = OPPONENTS.length;
  return OPPONENTS[((index % n) + n) % n];
}

// Solve angle + power for a draw to (tx, ty) by iterating the trajectory
// prediction, exactly as the player's preview draws it.
export function solveDrawShot(others, tx, ty, spin, ice) {
  let angle = Math.atan2(ty - HACK.y, tx - HACK.x);
  let power = 46;
  for (let i = 0; i < 8; i++) {
    const speed = powerToSpeed(power);
    // Solve weight and line on empty ice: if a guard sits on the path the
    // contact point would corrupt the iteration and send power haywire.
    // Whether the delivered stone actually gets through is the game's
    // business — guards are supposed to matter.
    const r = predict(
      HACK.x, HACK.y,
      Math.cos(angle) * speed, Math.sin(angle) * speed,
      spin, [], ice,
    );
    const dx = tx - r.end.x, dy = ty - r.end.y;
    if (Math.hypot(dx, dy) < 3) break;
    power += dx / 26; // each power point carries roughly 26px farther
    angle += dy / 850;
    power = Math.max(8, Math.min(98, power));
  }
  return { angle, power };
}

// Search spin / power / angle for a delivery whose predicted path makes
// first contact with the target stone at takeout weight.
export function solveTakeoutShot(others, target, ice) {
  let best = null;
  for (const spin of [0, 1, -1]) {
    for (let power = 74; power <= 96; power += 3) {
      for (let da = -0.055; da <= 0.055; da += 0.0025) {
        const angle = Math.atan2(target.y - HACK.y, target.x - HACK.x) + da;
        const speed = powerToSpeed(power);
        const r = predict(
          HACK.x, HACK.y,
          Math.cos(angle) * speed, Math.sin(angle) * speed,
          spin, others, ice,
        );
        if (r.hit === target) {
          // Prefer a centre hit: a delivery that merely clips the target
          // registers as contact in prediction but barely moves it in
          // the real simulation, so angle offset dominates the score.
          const score = Math.abs(da) * 60 + Math.abs(spin) * 2
            + Math.abs(power - 85) / 10;
          if (!best || score < best.score) best = { angle, power, spin, score };
        }
      }
    }
  }
  if (best) return best;
  const fallback = solveDrawShot(others, target.x, target.y, 0, ice);
  return { ...fallback, power: Math.min(97, fallback.power + 34), spin: 0 };
}

// Where a draw-first skip aims: the emptiest scoring spot, biased toward
// the button for artists and toward the front of the house for walls.
export function chooseDrawTarget(placed, opponent) {
  const front = 1 - opponent.drawBias;
  const candidates = [
    [HOUSE.x, HOUSE.y],
    [HOUSE.x - 26, HOUSE.y - 44],
    [HOUSE.x - 26, HOUSE.y + 44],
    [HOUSE.x + 34, HOUSE.y - 30],
    [HOUSE.x + 34, HOUSE.y + 30],
    [HOUSE.x - 58 - front * 40, HOUSE.y],
    [HOUSE.x - 70, HOUSE.y - 58],
    [HOUSE.x - 70, HOUSE.y + 58],
  ];
  let target = candidates[0], bestScore = -Infinity;
  candidates.forEach(([cx, cy], i) => {
    let clear = 999;
    for (const s of placed) clear = Math.min(clear, Math.hypot(s.x - cx, s.y - cy));
    // Prefer clear ice; artists also prefer the button itself.
    const score = Math.min(clear, 90) - i * (2 + opponent.drawBias * 5);
    if (score > bestScore) { bestScore = score; target = [cx, cy]; }
  });
  return target;
}

// Plan one AI delivery from live stones, score, ice and match RNG;
// the same planner drives matches and the headless self-test.
export function planOpponentShot(context) {
  const {
    stones, currentStone, opponent, ice,
    scores, thrown, rand, gauss,
  } = context;
  const placed = stones.filter((s) => s !== currentStone && !s.dead);
  const lying = scoreEnd(placed);
  const aiStonesLeft = STONES_PER_END - thrown[1];
  const playerStonesLeft = STONES_PER_END - thrown[0];
  const scoreLead = scores[1] - scores[0];
  let plan;

  const playerShotStone = lying.team === 0 && lying.ranked.length > 0
    ? lying.ranked[0]
    : null;
  // Aggressive skips hit anything sitting in the house; cautious ones
  // only answer a stone that is truly shot and close to the button.
  const hitThreshold = HOUSE.r8 + 20 + opponent.aggression * 90;
  const wantsTakeout = playerShotStone
    && playerShotStone.d < hitThreshold
    && rand() < 0.35 + opponent.aggression * 0.65;

  if (wantsTakeout) {
    plan = {
      ...solveTakeoutShot(placed, playerShotStone.s, ice),
      kind: 'takeout',
      label: `${opponent.name} is lining up a takeout…`,
    };
  } else if (
    lying.team === 1 && lying.points >= 1 && aiStonesLeft > 1
    && playerStonesLeft > 0 && rand() < opponent.guardBias
    && (lying.points >= 2 || scoreLead >= 0)
  ) {
    // Protect the lying stones with a centre guard.
    const shot = lying.ranked[0].s;
    const gy = CENTER_Y + (shot.y >= CENTER_Y ? 34 : -34);
    const spin = gy > CENTER_Y ? -1 : 1;
    plan = {
      ...solveDrawShot(placed, HOG_X + 52, gy, spin, ice),
      spin,
      kind: 'guard',
      label: `${opponent.name} throws a guard to protect the house…`,
    };
  } else if (
    lying.team === 1 && aiStonesLeft === 1 && scoreLead > 0
    && opponent.guardBias > 0.7
  ) {
    // Last stone, lying shot, ahead: blank it rather than risk a steal.
    plan = {
      ...solveDrawShot(placed, HOUSE.x + 190, CENTER_Y, 0, ice),
      power: 97,
      spin: 0,
      kind: 'clear',
      label: `${opponent.name} clears the house to keep the hammer…`,
    };
  } else {
    const [tx, ty] = chooseDrawTarget(placed, opponent);
    const spin = ty >= CENTER_Y ? 1 : -1;
    plan = {
      ...solveDrawShot(placed, tx, ty, spin, ice),
      spin,
      kind: 'draw',
      label: `${opponent.name} draws toward the button…`,
    };
  }

  // Human error, scaled by the skip's rating. The plan the player sees
  // in the preview already includes it — no hidden rubber-banding.
  const err = opponent.errorScale;
  plan.angle += gauss() * 0.0038 * err;
  plan.power = Math.max(8, Math.min(98, plan.power + gauss() * 1.7 * err));
  plan.willSweep = rand() < opponent.sweepSkill;
  return plan;
}
