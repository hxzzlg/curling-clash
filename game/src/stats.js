// Match statistics: every delivery logged with intent, grade and
// resting place for the champion report — accuracy splits, average
// distance, shot map and overall match grade.
import { HOUSE } from './config.js';
import { gradeFromScore } from './analysis.js';

export function createMatchStats() {
  return {
    shots: 0,
    inHouse: 0,
    takeouts: 0,
    button: 0,
    bestCm: 999,
    drawAttempts: 0,
    drawHits: 0,
    takeoutAttempts: 0,
    takeoutHits: 0,
    guardAttempts: 0,
    guardHits: 0,
    distanceTotalCm: 0,
    distanceSamples: 0,
    gradeScoreTotal: 0,
    records: [], // one entry per player delivery, in order
  };
}

// Record one finished player delivery. `record` carries the intent the
// preview projected, the grade the analysis module awarded, and where
// the stone came to rest (for the shot map).
export function recordDeliveredShot(stats, record) {
  stats.shots++;
  if (record.inHouse) stats.inHouse++;
  stats.takeouts += record.opponentStonesRemoved || 0;
  if (record.distanceCm !== null && record.distanceCm <= 32) stats.button++;
  if (record.distanceCm !== null && record.alive) {
    stats.bestCm = Math.min(stats.bestCm, record.distanceCm);
    stats.distanceTotalCm += record.distanceCm;
    stats.distanceSamples++;
  }
  if (record.intent === 'takeout') {
    stats.takeoutAttempts++;
    if (record.opponentStonesRemoved > 0) stats.takeoutHits++;
  } else if (record.intent === 'guard') {
    stats.guardAttempts++;
    if (record.isGuardPosition) stats.guardHits++;
  } else {
    stats.drawAttempts++;
    if (record.inHouse) stats.drawHits++;
  }
  stats.gradeScoreTotal += record.gradeScore || 0;
  stats.records.push({
    end: record.end,
    intent: record.intent,
    grade: record.grade,
    label: record.label,
    distanceCm: record.distanceCm,
    x: record.x,
    y: record.y,
    alive: record.alive,
  });
  return stats;
}

function percent(hit, attempts) {
  return attempts ? Math.round((100 * hit) / attempts) : null;
}

export function summariseMatchStats(stats) {
  const averageGradeScore = stats.shots
    ? stats.gradeScoreTotal / stats.shots
    : 0;
  return {
    shots: stats.shots,
    houseAccuracyPct: percent(stats.inHouse, stats.shots),
    drawPct: percent(stats.drawHits, stats.drawAttempts),
    takeoutPct: percent(stats.takeoutHits, stats.takeoutAttempts),
    guardPct: percent(stats.guardHits, stats.guardAttempts),
    takeouts: stats.takeouts,
    buttonStones: stats.button,
    closestCm: stats.bestCm >= 999 ? null : stats.bestCm,
    averageDistanceCm: stats.distanceSamples
      ? Math.round(stats.distanceTotalCm / stats.distanceSamples)
      : null,
    matchGrade: stats.shots ? gradeFromScore(averageGradeScore) : '—',
    averageGradeScore: Math.round(averageGradeScore),
    gradeCounts: countGrades(stats.records),
  };
}

export function countGrades(records) {
  const counts = { S: 0, A: 0, B: 0, C: 0, D: 0 };
  for (const r of records) {
    if (counts[r.grade] !== undefined) counts[r.grade]++;
  }
  return counts;
}

// Final resting places relative to the button, for the shot-map diagram
// on the champion screen. Only stones that finished near the house are
// plotted; the rest are counted as off-map.
export function shotMapPoints(stats) {
  const points = [];
  let offMap = 0;
  for (const r of stats.records) {
    if (!r.alive) { offMap++; continue; }
    const dx = r.x - HOUSE.x;
    const dy = r.y - HOUSE.y;
    if (Math.hypot(dx, dy) > HOUSE.r12 + 30) { offMap++; continue; }
    points.push({ dx, dy, grade: r.grade });
  }
  return { points, offMap };
}

// Button Challenge scoring: ring value of a resting stone. The button
// itself is worth five, the 4-foot three, the 8-foot two, the 12-foot
// one — eight stones, forty points on the table.
export function challengePointsForDistance(distancePx, stoneRadius) {
  const edge = distancePx - stoneRadius;
  if (distancePx <= 26) return 5;
  if (edge <= HOUSE.r4) return 3;
  if (edge <= HOUSE.r8) return 2;
  if (edge <= HOUSE.r12) return 1;
  return 0;
}

export function challengeGrade(totalPoints) {
  if (totalPoints >= 26) return { grade: 'S', title: 'BUTTON MASTER' };
  if (totalPoints >= 20) return { grade: 'A', title: 'HOUSE SPECIALIST' };
  if (totalPoints >= 14) return { grade: 'B', title: 'CLUB DRAW ARTIST' };
  if (totalPoints >= 8) return { grade: 'C', title: 'ICE APPRENTICE' };
  return { grade: 'D', title: 'STILL SWEEPING' };
}

export function formatPercent(value) {
  return value === null || value === undefined ? '—' : `${value}%`;
}
