// Match analysis for the match-centre panel: win probability from
// score, ends, hammer and lying stones; S–D shot grading against intent;
// and a coach solving the percentage shot with the aim-line prediction.
import { HOUSE, HACK, HOG_X, CENTER_Y, STONE_R, powerToSpeed } from './config.js';
import { predict, scoreEnd, distanceToButtonCm } from './physics.js';
import { solveDrawShot, solveTakeoutShot, chooseDrawTarget } from './opponents.js';

function logistic(x) {
  return 1 / (1 + Math.exp(-x));
}

// Probability team 0 eventually wins: score dominates late, hammer and
// lying score matter while stones remain.
export function estimateWinProbability(state) {
  const {
    scores, end, endsTotal, hammer, lyingTeam, lyingPoints, stonesLeftInEnd,
  } = state;
  const endsRemaining = Math.max(0, endsTotal - end); // full ends after this one
  const diff = scores[0] - scores[1];
  // Each remaining end can swing the margin, so a lead is worth less
  // with more ends to play. The current end is partially resolved.
  const leverage = 1.55 / (1 + endsRemaining * 0.85);
  let logit = diff * leverage;
  // Hammer is worth roughly a point of expectation over an end.
  logit += (hammer === 0 ? 1 : -1) * 0.34 / (1 + endsRemaining * 0.6);
  // Who is lying right now, discounted by stones still to be thrown.
  if (lyingTeam >= 0 && lyingPoints > 0) {
    const resolved = 1 - Math.min(1, stonesLeftInEnd / 8);
    logit += (lyingTeam === 0 ? 1 : -1) * lyingPoints * (0.22 + resolved * 0.5);
  }
  if (endsRemaining === 0 && stonesLeftInEnd === 0) {
    if (diff > 0) return 1;
    if (diff < 0) return 0;
    return hammer === 0 ? 0.56 : 0.44; // extra end, hammer favoured
  }
  return Math.max(0.02, Math.min(0.98, logistic(logit)));
}

// A compact read of the house: who is lying, how close shot stone sits,
// how many guards cover the front, and how crowded the rings are.
export function evaluatePosition(stones) {
  const live = stones.filter((s) => !s.dead);
  const lying = scoreEnd(live);
  const guards = live.filter(
    (s) => s.x + STONE_R >= HOG_X && s.x < HOUSE.x - HOUSE.r12
      && Math.abs(s.y - CENTER_Y) < 110,
  );
  const inHouse = [0, 0];
  for (const s of live) {
    if (Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) - STONE_R <= HOUSE.r12) {
      inHouse[s.team]++;
    }
  }
  return {
    lyingTeam: lying.team,
    lyingPoints: lying.points,
    shotStoneCm: lying.ranked.length
      ? Math.round(lying.ranked[0].d * 1.22)
      : null,
    guardCount: guards.length,
    guardsByTeam: [
      guards.filter((s) => s.team === 0).length,
      guards.filter((s) => s.team === 1).length,
    ],
    stonesInHouse: inHouse,
    countingIds: lying.counting.map((s) => s.id),
  };
}

const GRADE_BANDS = [
  [92, 'S'], [80, 'A'], [64, 'B'], [46, 'C'], [0, 'D'],
];

export function gradeFromScore(score) {
  for (const [floor, grade] of GRADE_BANDS) {
    if (score >= floor) return grade;
  }
  return 'D';
}

// Mark a delivered stone against its intent. Takeouts are graded on
// stones removed and whether the shooter stayed; draws on final
// distance to the button; guards on position in front of the house.
export function gradeDeliveredShot(outcome) {
  const {
    intent, opponentStonesRemoved, shooterAlive, distanceCm,
    inHouse, isCounting, isGuardPosition,
  } = outcome;
  let score;
  let label;
  if (!shooterAlive && opponentStonesRemoved === 0) {
    score = 8;
    label = 'Stone lost';
  } else if (intent === 'takeout') {
    score = opponentStonesRemoved >= 2
      ? 100
      : opponentStonesRemoved === 1
        ? (shooterAlive ? 94 : 82)
        : (inHouse ? 52 : 24);
    label = opponentStonesRemoved >= 2
      ? 'Double takeout'
      : opponentStonesRemoved === 1 ? 'Takeout made' : 'Takeout missed';
  } else if (intent === 'guard') {
    score = isGuardPosition ? 88 : inHouse ? 58 : 30;
    label = isGuardPosition ? 'Guard set' : 'Guard missed';
  } else {
    // Draw family: distance is king, counting is a bonus.
    if (distanceCm === null || distanceCm === undefined) {
      score = 20;
    } else {
      score = Math.max(12, 100 - distanceCm * 0.42);
      if (isCounting) score = Math.min(100, score + 8);
      if (!inHouse && !isGuardPosition) score = Math.min(score, 44);
    }
    label = distanceCm !== null && distanceCm !== undefined && distanceCm <= 32
      ? 'On the button'
      : inHouse ? 'Draw to the house' : 'Draw came up short';
  }
  score = Math.round(Math.max(0, Math.min(100, score)));
  return { score, grade: gradeFromScore(score), label };
}

// The coach: takeout against a reachable shot stone, guard when lying
// two, otherwise the best draw — always with concrete power/spin.
export function recommendCoachShot(context) {
  const { stones, currentStone, ice, playerStonesLeft } = context;
  const placed = stones.filter((s) => s !== currentStone && !s.dead);
  const position = evaluatePosition(placed);
  const lying = scoreEnd(placed);

  if (position.lyingTeam === 1 && lying.ranked.length > 0
    && lying.ranked[0].d < HOUSE.r8 + 46) {
    const target = lying.ranked[0].s;
    const solved = solveTakeoutShot(placed, target, ice);
    return {
      kind: 'takeout',
      headline: 'Coach: hit the shot stone',
      detail: `Takeout weight — power ${Math.round(solved.power)}, spin ${formatSpin(solved.spin)}. Remove it and sit shot.`,
      power: Math.round(solved.power),
      spin: solved.spin,
      angle: solved.angle,
    };
  }

  if (position.lyingTeam === 0 && position.lyingPoints >= 2
    && playerStonesLeft > 1) {
    const shot = lying.ranked[0].s;
    const gy = CENTER_Y + (shot.y >= CENTER_Y ? 34 : -34);
    const spin = gy > CENTER_Y ? -1 : 1;
    const solved = solveDrawShot(placed, HOG_X + 52, gy, spin, ice);
    return {
      kind: 'guard',
      headline: 'Coach: guard the two',
      detail: `Centre guard — power ${Math.round(solved.power)}, spin ${formatSpin(spin)}. Make them draw around it.`,
      power: Math.round(solved.power),
      spin,
      angle: solved.angle,
    };
  }

  const [tx, ty] = chooseDrawTarget(placed, { drawBias: 0.75 });
  const spin = ty >= CENTER_Y ? 1 : -1;
  const solved = solveDrawShot(placed, tx, ty, spin, ice);
  const speed = powerToSpeed(solved.power);
  const check = predict(
    HACK.x, HACK.y,
    Math.cos(solved.angle) * speed, Math.sin(solved.angle) * speed,
    spin, [], ice,
  );
  const finishCm = Math.round(
    Math.hypot(check.end.x - HOUSE.x, check.end.y - HOUSE.y) * 1.22,
  );
  return {
    kind: 'draw',
    headline: position.lyingTeam === 0
      ? 'Coach: add another counter'
      : 'Coach: draw to the button',
    detail: `Draw weight — power ${Math.round(solved.power)}, spin ${formatSpin(spin)}, finishing ~${finishCm} cm out.`,
    power: Math.round(solved.power),
    spin,
    angle: solved.angle,
  };
}

export function formatSpin(spin) {
  if (spin === 0) return 'straight';
  return spin > 0 ? `curl down ${spin}` : `curl up ${-spin}`;
}

// Release speed and hog-line split for the aim readout, derived from the
// predicted path so the numbers match the dotted line on the ice.
export function describeDelivery(power, previewPoints) {
  const releaseKmh = powerToSpeed(power) * 0.045;
  let hogSplitSec = null;
  if (previewPoints) {
    // Preview points are sampled every 4 physics frames at 60 fps.
    const idx = previewPoints.findIndex((p) => p.x >= HOG_X);
    if (idx > 0) hogSplitSec = (idx * 4) / 60;
  }
  return { releaseKmh, hogSplitSec };
}

export function shotStoneDistanceCm(stones) {
  const lying = scoreEnd(stones.filter((s) => !s.dead));
  if (!lying.ranked.length) return null;
  return distanceToButtonCm(lying.ranked[0].s);
}
