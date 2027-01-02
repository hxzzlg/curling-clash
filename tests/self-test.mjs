// Frostline Curling self-test: physics, scoring, ice conditions, AI
// personalities, analysis, stats, tournament ladder, replay and full
// headless AI-vs-AI matches. Run with: node tests/self-test.mjs
import {
  HOUSE, HACK, CENTER_Y, HOG_X, STONE_R, powerToSpeed,
} from '../game/src/config.js';
import {
  makeStone, stepStone, collide, outOfPlay, predict, scoreEnd,
  simulateDeliveryToRest, distanceToButtonCm, isGuardPosition,
} from '../game/src/physics.js';
import { ICE_CONDITIONS, powerGuideForIce, describeIce } from '../game/src/ice.js';
import {
  OPPONENTS, planOpponentShot, solveDrawShot, solveTakeoutShot,
} from '../game/src/opponents.js';
import {
  CommentaryFeed, describeShotForCommentary, describeEndForCommentary,
} from '../game/src/commentary.js';
import {
  estimateWinProbability, evaluatePosition, gradeDeliveredShot,
  recommendCoachShot,
} from '../game/src/analysis.js';
import {
  createMatchStats, recordDeliveredShot, summariseMatchStats,
  challengePointsForDistance, challengeGrade,
} from '../game/src/stats.js';
import {
  createTournamentLadder, recordTournamentMatch, tournamentBracketLines,
  currentTournamentRound,
} from '../game/src/tournament.js';
import {
  createShotRecorder, beginShotRecording, recordReplayFrame,
  finishShotRecording, replayFrameAt, replayDuration,
} from '../game/src/replay.js';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name} ${detail}`);
  }
}
function seededRng(seedStart) {
  let seed = seedStart >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;
  return { rand, gauss };
}
function deliverStone(team, angle, power, spin, others = [], ice = ICE_CONDITIONS[0]) {
  const stone = makeStone(team, HACK.x, HACK.y);
  const speed = powerToSpeed(power);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.thrown = true;
  return simulateDeliveryToRest([stone, ...others], stone, ice);
}

// --- Physics: weight, curl, sweeping, collisions -------------------------
{
  const draw = deliverStone(0, -0.06, 46, 1);
  const dist = Math.hypot(draw.active.x - HOUSE.x, draw.active.y - HOUSE.y);
  check('draw weight 46 finishes in the house', dist - STONE_R <= HOUSE.r12, `dist=${dist.toFixed(0)}`);
  check('draw weight 46 is not hogged', !draw.active.dead);

  const guard = deliverStone(0, 0, 34, 0);
  check('guard weight 34 stops in guard position', isGuardPosition(guard.active),
    `x=${guard.active.x.toFixed(0)}`);

  const through = deliverStone(0, 0, 92, 0);
  check('takeout weight through empty house is removed', through.active.dead);

  const short = deliverStone(0, 0, 18, 0);
  check('short stone is hogged out', short.active.dead && outOfPlay({ ...short.active, dead: false }) === 'hogged');

  const curlDown = deliverStone(0, 0, 46, 2);
  const curlUp = deliverStone(0, 0, 46, -2);
  const straight = deliverStone(0, 0, 46, 0);
  check('positive spin curls down-sheet', curlDown.active.y > straight.active.y + 18,
    `${curlDown.active.y.toFixed(0)} vs ${straight.active.y.toFixed(0)}`);
  check('negative spin curls up-sheet', curlUp.active.y < straight.active.y - 18);

  // Sweeping: same delivery, brushed the whole way, travels farther.
  const swept = makeStone(0, HACK.x, HACK.y);
  swept.vx = powerToSpeed(42); swept.moving = true; swept.thrown = true;
  const unswept = { ...swept };
  for (let i = 0; i < 60 * 12 && (swept.moving || unswept.moving); i++) {
    stepStone(swept, 1 / 60, true);
    stepStone(unswept, 1 / 60, false);
  }
  check('sweeping carries the stone farther', swept.x > unswept.x + 40,
    `${swept.x.toFixed(0)} vs ${unswept.x.toFixed(0)}`);

  // Head-on collision transfers momentum and removes the target.
  const target = makeStone(1, HOUSE.x, HOUSE.y);
  target.thrown = true; target.touched = true;
  const hit = deliverStone(0, 0, 86, 0, [target]);
  check('takeout removes the target stone', hit.opponentStonesRemoved === 1);
  const struck = hit.stones.find((s) => s.id === target.id);
  check('struck stone is driven out of the house',
    struck.dead || Math.hypot(struck.x - HOUSE.x, struck.y - HOUSE.y) > HOUSE.r12);

  const a = makeStone(0, 500, CENTER_Y); a.vx = 300; a.moving = true;
  const b = makeStone(1, 536, CENTER_Y);
  const impact = collide(a, b);
  check('collision reports impact and moves target', impact > 100 && b.vx > 200);
}

// --- Scoring --------------------------------------------------------------
{
  const at = (team, dx, dy) => {
    const s = makeStone(team, HOUSE.x + dx, HOUSE.y + dy);
    s.thrown = true; s.touched = true;
    return s;
  };
  check('empty house scores nothing', scoreEnd([]).points === 0);
  const two = scoreEnd([at(0, 10, 0), at(0, 40, 20), at(1, 80, -30)]);
  check('two counters score two', two.team === 0 && two.points === 2);
  const blocked = scoreEnd([at(0, 10, 0), at(1, 30, 0), at(0, 50, 0)]);
  check('opponent second stone blocks the count', blocked.points === 1);
  const outside = scoreEnd([at(0, HOUSE.r12 + STONE_R + 5, 0)]);
  check('stone outside the house does not count', outside.points === 0);
  const touching = scoreEnd([at(1, HOUSE.r12 + STONE_R - 2, 0)]);
  check('stone touching the 12-foot counts', touching.team === 1 && touching.points === 1);
  check('distance to button is reported in cm',
    distanceToButtonCm(at(0, 50, 0)) === 61);
}

// --- Ice conditions ---------------------------------------------------------
{
  const [standard, keen, heavy, swingy] = ICE_CONDITIONS;
  const runOn = (ice) => deliverStone(0, 0, 44, 0, [], ice).active.x;
  check('keen ice runs longer than standard', runOn(keen) > runOn(standard) + 30);
  check('heavy ice runs shorter than standard', runOn(heavy) < runOn(standard) - 30);
  const bendOn = (ice) => deliverStone(0, 0, 46, 2, [], ice).active.y;
  check('swingy ice bends more than standard', bendOn(swingy) > bendOn(standard) + 14);
  const guideKeen = powerGuideForIce(keen);
  const guideHeavy = powerGuideForIce(heavy);
  check('power guide drops on keen ice', guideKeen.draw < 46);
  check('power guide rises on heavy ice', guideHeavy.draw > 46);
  check('every ice has a scouting report',
    ICE_CONDITIONS.every((ice) => describeIce(ice).includes(ice.name)));
  // The draw solver adapts: solved power differs by ice, result lands close.
  for (const ice of ICE_CONDITIONS) {
    const solved = solveDrawShot([], HOUSE.x, HOUSE.y, 1, ice);
    const result = deliverStone(0, solved.angle, solved.power, 1, [], ice);
    const dist = Math.hypot(result.active.x - HOUSE.x, result.active.y - HOUSE.y);
    check(`draw solver lands near button on ${ice.id} ice`, dist < 46,
      `power=${solved.power.toFixed(1)} dist=${dist.toFixed(0)}`);
  }
}

// --- Opponents --------------------------------------------------------------
{
  check('roster has four distinct skips', OPPONENTS.length === 4
    && new Set(OPPONENTS.map((o) => o.id)).size === 4);
  const sniper = OPPONENTS.find((o) => o.id === 'sniper');
  const wall = OPPONENTS.find((o) => o.id === 'wall');
  check('sniper is more aggressive than the wall',
    sniper.aggression > wall.aggression && wall.guardBias > sniper.guardBias);

  // Personality shows in shot selection over many seeded decisions.
  const countKinds = (opponent) => {
    const { rand, gauss } = seededRng(4242);
    const counts = {};
    for (let i = 0; i < 60; i++) {
      const mine = makeStone(1, HACK.x, HACK.y);
      const playerShot = makeStone(0, HOUSE.x - 14, HOUSE.y - 10);
      playerShot.thrown = true; playerShot.touched = true;
      const plan = planOpponentShot({
        stones: [mine, playerShot], currentStone: mine, opponent,
        ice: ICE_CONDITIONS[0], scores: [2, 2], thrown: [3, 2], rand, gauss,
      });
      counts[plan.kind] = (counts[plan.kind] || 0) + 1;
      if (!(plan.power >= 8 && plan.power <= 98)) counts.invalid = 1;
    }
    return counts;
  };
  const sniperKinds = countKinds(sniper);
  const wallKinds = countKinds(wall);
  check('sniper hunts takeouts', (sniperKinds.takeout || 0) >= 40, JSON.stringify(sniperKinds));
  check('wall hits far less often', (wallKinds.takeout || 0) < (sniperKinds.takeout || 0));
  check('all plans have sane power', !sniperKinds.invalid && !wallKinds.invalid);

  const target = makeStone(0, HOUSE.x, HOUSE.y);
  const solved = solveTakeoutShot([target], target, ICE_CONDITIONS[0]);
  const result = deliverStone(1, solved.angle, solved.power, solved.spin,
    [{ ...target }]);
  check('takeout solver removes a button stone', result.opponentStonesRemoved === 1);
}

// --- Analysis: win probability, grading, coach ------------------------------
{
  const base = {
    scores: [2, 2], end: 2, endsTotal: 4, hammer: 0,
    lyingTeam: -1, lyingPoints: 0, stonesLeftInEnd: 8,
  };
  const tied = estimateWinProbability(base);
  check('tied game with hammer is near even', tied > 0.5 && tied < 0.65, tied.toFixed(3));
  const leadingLate = estimateWinProbability({ ...base, scores: [5, 2], end: 4, stonesLeftInEnd: 2 });
  const leadingEarly = estimateWinProbability({ ...base, scores: [5, 2], end: 1 });
  check('a late lead is worth more than an early lead', leadingLate > leadingEarly);
  const lyingTwo = estimateWinProbability({ ...base, lyingTeam: 0, lyingPoints: 2, stonesLeftInEnd: 1 });
  check('lying two late lifts win probability', lyingTwo > tied + 0.12);
  const decided = estimateWinProbability({ ...base, scores: [5, 2], end: 4, stonesLeftInEnd: 0 });
  check('finished match is decided', decided === 1);

  const position = evaluatePosition([
    Object.assign(makeStone(0, HOUSE.x + 20, HOUSE.y), { thrown: true }),
    Object.assign(makeStone(1, HOG_X + 40, CENTER_Y), { thrown: true }),
  ]);
  check('position evaluation reads lying and guards',
    position.lyingTeam === 0 && position.guardCount === 1);

  const buttonGrade = gradeDeliveredShot({
    intent: 'draw', opponentStonesRemoved: 0, shooterAlive: true,
    distanceCm: 12, inHouse: true, isCounting: true, isGuardPosition: false,
  });
  check('button draw grades S', buttonGrade.grade === 'S');
  const lostGrade = gradeDeliveredShot({
    intent: 'draw', opponentStonesRemoved: 0, shooterAlive: false,
    distanceCm: null, inHouse: false, isCounting: false, isGuardPosition: false,
  });
  check('lost stone grades D', lostGrade.grade === 'D');
  const doubleGrade = gradeDeliveredShot({
    intent: 'takeout', opponentStonesRemoved: 2, shooterAlive: true,
    distanceCm: 90, inHouse: true, isCounting: false, isGuardPosition: false,
  });
  check('double takeout grades S', doubleGrade.grade === 'S');

  const mine = makeStone(0, HACK.x, HACK.y);
  const coachDraw = recommendCoachShot({
    stones: [mine], currentStone: mine, ice: ICE_CONDITIONS[0], playerStonesLeft: 4,
  });
  check('coach recommends a draw on empty ice',
    coachDraw.kind === 'draw' && coachDraw.power >= 38 && coachDraw.power <= 56,
    JSON.stringify(coachDraw));
  const oppOnButton = makeStone(1, HOUSE.x - 8, HOUSE.y + 6);
  oppOnButton.thrown = true; oppOnButton.touched = true;
  const coachHit = recommendCoachShot({
    stones: [mine, oppOnButton], currentStone: mine,
    ice: ICE_CONDITIONS[0], playerStonesLeft: 1,
  });
  check('coach recommends the takeout against a button stone',
    coachHit.kind === 'takeout' && coachHit.power >= 65);
}

// --- Stats and challenge scoring ---------------------------------------------
{
  const stats = createMatchStats();
  recordDeliveredShot(stats, {
    end: 1, intent: 'draw', grade: 'S', gradeScore: 98, label: 'On the button',
    opponentStonesRemoved: 0, distanceCm: 10, inHouse: true,
    isGuardPosition: false, x: HOUSE.x + 8, y: HOUSE.y, alive: true,
  });
  recordDeliveredShot(stats, {
    end: 1, intent: 'takeout', grade: 'A', gradeScore: 94, label: 'Takeout made',
    opponentStonesRemoved: 1, distanceCm: 120, inHouse: true,
    isGuardPosition: false, x: HOUSE.x + 90, y: HOUSE.y, alive: true,
  });
  const summary = summariseMatchStats(stats);
  check('stats summarise accuracy and grades',
    summary.houseAccuracyPct === 100 && summary.takeoutPct === 100
    && summary.closestCm === 10 && summary.matchGrade === 'S');
  check('challenge ring points', challengePointsForDistance(10, STONE_R) === 5
    && challengePointsForDistance(HOUSE.r4, STONE_R) === 3
    && challengePointsForDistance(HOUSE.r12 + STONE_R + 4, STONE_R) === 0);
  check('challenge grades', challengeGrade(28).grade === 'S'
    && challengeGrade(4).grade === 'D');
}

// --- Commentary, tournament, replay -------------------------------------------
{
  const feed = new CommentaryFeed(4);
  for (let i = 0; i < 6; i++) {
    describeShotForCommentary(feed, { kind: 'takeout', teamName: 'You' });
  }
  check('commentary feed is capped and rotates lines',
    feed.lines.length === 4 && new Set(feed.lines.map((l) => l.text)).size > 1);
  describeEndForCommentary(feed, { team: 0, points: 2 }, 1, ['YOU', 'AURORA AI']);
  check('steal is called a steal', /steal/i.test(feed.latest(1)[0].text));

  const ladder = createTournamentLadder();
  check('ladder starts at the quarter-final',
    currentTournamentRound(ladder).name === 'QUARTER-FINAL');
  check('winning advances the ladder',
    recordTournamentMatch(ladder, true, '4–1') === 'advance'
    && currentTournamentRound(ladder).name === 'SEMI-FINAL');
  recordTournamentMatch(ladder, true, '3–2');
  check('winning the final makes a champion',
    recordTournamentMatch(ladder, true, '5–2') === 'champion' && ladder.champion);
  check('bracket lines tell the story',
    tournamentBracketLines(ladder).every((l) => l.status === 'WON'));
  const loser = createTournamentLadder();
  check('losing eliminates', recordTournamentMatch(loser, false, '1–4') === 'eliminated');

  const recorder = createShotRecorder();
  const stone = makeStone(0, 200, CENTER_Y);
  beginShotRecording(recorder, [stone], 'test');
  stone.x = 400;
  recordReplayFrame(recorder, [stone], 1);
  stone.x = 600;
  recordReplayFrame(recorder, [stone], 2);
  const recording = finishShotRecording(recorder, 'test shot');
  const mid = replayFrameAt(recording, 1.5);
  check('replay interpolates between frames',
    replayDuration(recording) === 2 && Math.abs(mid[0].x - 500) < 1);
}

// --- Full headless matches: AI vs AI on every ice ----------------------------
function simulateMatch(opponentA, opponentB, ice, seedStart, ends = 4) {
  const { rand, gauss } = seededRng(seedStart);
  const scores = [0, 0];
  let hammer = 1;
  let deliveries = 0;
  for (let end = 1; end <= ends; end++) {
    let stones = [];
    const thrown = [0, 0];
    let turn = 1 - hammer;
    for (let i = 0; i < 8; i++) {
      const mine = makeStone(turn, HACK.x, HACK.y);
      stones.push(mine);
      const opponent = turn === 0 ? opponentA : opponentB;
      // The planner always plans for "team 1" in the live game; mirror
      // scores/thrown so either side can use it in this harness.
      const mirrored = turn === 0
        ? stones.map((s) => ({ ...s, team: 1 - s.team }))
        : stones;
      const plan = planOpponentShot({
        stones: mirrored,
        currentStone: mirrored[mirrored.length - 1],
        opponent, ice,
        scores: turn === 0 ? [scores[1], scores[0]] : scores,
        thrown: turn === 0 ? [thrown[1], thrown[0]] : thrown,
        rand, gauss,
      });
      const speed = powerToSpeed(plan.power);
      mine.vx = Math.cos(plan.angle) * speed;
      mine.vy = Math.sin(plan.angle) * speed;
      mine.spin = plan.spin;
      mine.moving = true;
      mine.thrown = true;
      thrown[turn]++;
      deliveries++;
      const sim = simulateDeliveryToRest(stones, mine, ice);
      stones = sim.stones;
      turn = 1 - turn;
    }
    const result = scoreEnd(stones);
    if (result.team >= 0) scores[result.team] += result.points;
    hammer = result.team === -1 ? hammer : 1 - result.team;
    if (stones.some((s) => Number.isNaN(s.x) || Number.isNaN(s.y))) {
      return { scores, deliveries, nan: true };
    }
  }
  return { scores, deliveries, nan: false };
}

{
  let allSane = true;
  let totalPoints = 0;
  for (const ice of ICE_CONDITIONS) {
    for (let i = 0; i < OPPONENTS.length; i++) {
      const match = simulateMatch(
        OPPONENTS[i], OPPONENTS[(i + 1) % OPPONENTS.length],
        ice, 1000 + i * 77 + ice.frictionScale * 100,
      );
      totalPoints += match.scores[0] + match.scores[1];
      if (match.nan || match.deliveries !== 32
        || match.scores.some((s) => s < 0 || s > 16)) allSane = false;
    }
  }
  check('16 AI-vs-AI matches complete sanely on all ice', allSane);
  check('AI matches actually score points', totalPoints >= 24, `total=${totalPoints}`);

  // Stronger skips should outscore the rookie over a set of matches.
  let rookiePoints = 0;
  let sniperPoints = 0;
  for (let i = 0; i < 6; i++) {
    const match = simulateMatch(OPPONENTS[0], OPPONENTS[3], ICE_CONDITIONS[0], 5000 + i * 131);
    rookiePoints += match.scores[0];
    sniperPoints += match.scores[1];
  }
  check('sniper outscores rookie over six matches', sniperPoints > rookiePoints,
    `rookie=${rookiePoints} sniper=${sniperPoints}`);
}

// --- Challenge simulation: coach-guided draws bank points ---------------------
{
  let stones = [];
  let points = 0;
  for (let i = 0; i < 8; i++) {
    const mine = makeStone(0, HACK.x, HACK.y);
    stones.push(mine);
    const coach = recommendCoachShot({
      stones, currentStone: mine, ice: ICE_CONDITIONS[0],
      playerStonesLeft: 8 - i,
    });
    const speed = powerToSpeed(coach.power);
    mine.vx = Math.cos(coach.angle) * speed;
    mine.vy = Math.sin(coach.angle) * speed;
    mine.spin = coach.spin;
    mine.moving = true;
    mine.thrown = true;
    stones = simulateDeliveryToRest(stones, mine, ICE_CONDITIONS[0]).stones;
  }
  points = stones.filter((s) => !s.dead).reduce(
    (sum, s) => sum + challengePointsForDistance(
      Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y), STONE_R,
    ),
    0,
  );
  check('coach-guided challenge banks real points', points >= 8, `points=${points}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
