// Frostline Curling — game flow, input, modes and match orchestration:
// quick matches against four AI skips, a tournament ladder and a button
// challenge, with coach calls, win probability, commentary, shot
// grading, replay and extra ends for tied matches.
import {
  W, H, HOUSE, HACK, CENTER_Y, HOG_X, STONE_R,
  TEAMS, STONES_PER_END, GAME_MODES, CHALLENGE_STONES,
  TITLE_LAYOUT, hitTitleCard, powerToSpeed,
} from './config.js';
import {
  makeStone, stepStone, collide, outOfPlay, predict, scoreEnd, speedOf,
  distanceToButtonCm, isStoneInHouse, isGuardPosition,
} from './physics.js';
import { render } from './render.js';
import * as audio from './audio.js';
import { iceConditionAt, nextIceIndex, ICE_CONDITIONS } from './ice.js';
import { opponentAt, planOpponentShot, OPPONENTS } from './opponents.js';
import {
  CommentaryFeed, describeShotForCommentary, describeEndForCommentary,
  describeSituationForCommentary, openingCommentary, extraEndCommentary,
  challengeCommentary,
} from './commentary.js';
import {
  estimateWinProbability, evaluatePosition, gradeDeliveredShot,
  recommendCoachShot, describeDelivery,
} from './analysis.js';
import {
  createMatchStats, recordDeliveredShot, challengePointsForDistance,
  challengeGrade,
} from './stats.js';
import {
  createTournamentLadder, currentTournamentRound, recordTournamentMatch,
  tournamentRoundLabel,
} from './tournament.js';
import {
  createShotRecorder, beginShotRecording, recordReplayFrame,
  finishShotRecording, createReplayPlayer, advanceReplayPlayer,
} from './replay.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 7) >>> 0;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function gauss() {
  return (rand() + rand() + rand() - 1.5) / 1.5;
}

const state = {
  phase: 'title',
  modeIndex: 0, // 0 quick, 1 tournament, 2 challenge
  opponentIndex: 1, // Aurora AI by default
  iceIndex: 0,
  stones: [],
  end: 1,
  baseEnds: 4,
  endsTotal: 4,
  extraEnd: false,
  scores: [0, 0],
  endScores: [null, null, null, null],
  hammer: 1,
  nextHammer: 1,
  turnTeam: 0,
  thrown: [0, 0],
  aimAngle: 0,
  power: 46,
  spin: 1,
  playerPower: 46, // remembered between your turns (AI uses its own)
  playerSpin: 1,
  preview: null,
  previewInfo: null,
  currentIntent: 'draw',
  sweeping: false,
  activeStone: null,
  currentStone: null,
  brushTrail: [],
  tracks: [],
  particles: [],
  countingIds: new Set(),
  lastResult: null,
  winner: -1,
  stats: createMatchStats(),
  banner: null, // { title, sub, team, born } shot-call banner, seconds
  confetti: [],
  impactFlash: null,
  showHelp: false,
  message: 'Welcome to Frostline',
  messageSub: 'Choose a mode, an opponent and the ice — then play',
  frozen: false,
  coach: null,
  winProbability: 0.5,
  position: null,
  commentaryFeed: new CommentaryFeed(),
  shotLog: [],
  tournament: null,
  tournamentOutcome: null,
  challengePoints: 0,
  challengeResult: null,
  lastRecording: null,
  replayPlayer: null,
  replayReturnPhase: null,
};
let aiTimer = 0;
let aiPlan = null;
let mouseDown = false;
let sweepArmed = true;
let trailTimer = 0;
let trackTimer = 0;
let settleTimer = 0;
let shotSnapshot = null;
let recorder = createShotRecorder();
let recordingTime = 0;
let replayHoldTimer = 0;

export function currentMode() {
  return GAME_MODES[state.modeIndex];
}
export function currentOpponent() {
  return opponentAt(state.opponentIndex);
}
export function currentIce() {
  return iceConditionAt(state.iceIndex);
}
function teamDisplayName(team) {
  return team === 0 ? 'YOU' : currentOpponent().name;
}
function modeLabel() {
  if (currentMode().id === 'tournament') {
    return tournamentRoundLabel(state.tournament);
  }
  return currentMode().name;
}

function setMessage(main, sub) {
  state.message = main;
  state.messageSub = sub;
}

// Recompute the broadcast numbers (win probability, house position) from
// the live stones. Called whenever the situation changes.
function refreshAnalysis() {
  const placed = state.stones.filter((s) => s !== state.currentStone && !s.dead);
  state.position = evaluatePosition(placed);
  if (currentMode().id === 'challenge') {
    state.winProbability = null;
    return;
  }
  const stonesLeftInEnd = STONES_PER_END * 2
    - state.thrown[0] - state.thrown[1]
    - (state.currentStone ? 1 : 0);
  state.winProbability = estimateWinProbability({
    scores: state.scores,
    end: state.end,
    endsTotal: state.endsTotal,
    hammer: state.hammer,
    lyingTeam: state.position.lyingTeam,
    lyingPoints: state.position.lyingPoints,
    stonesLeftInEnd: Math.max(0, stonesLeftInEnd),
  });
}

function resetMatchState(endsTotal) {
  state.stats = createMatchStats();
  state.banner = null;
  state.confetti = [];
  state.scores = [0, 0];
  state.baseEnds = endsTotal;
  state.endsTotal = endsTotal;
  state.endScores = Array.from({ length: endsTotal }, () => null);
  state.end = 1;
  state.extraEnd = false;
  state.hammer = 1; // Opponent holds the hammer first; you throw first.
  state.winner = -1;
  state.shotLog = [];
  state.lastRecording = null;
  state.replayPlayer = null;
  state.challengePoints = 0;
  state.challengeResult = null;
  state.commentaryFeed.clear();
}

function newMatch() {
  const round = currentMode().id === 'tournament'
    ? currentTournamentRound(state.tournament)
    : null;
  if (round) {
    state.opponentIndex = round.opponentIndex;
    resetMatchState(round.ends);
  } else {
    resetMatchState(currentMode().ends);
  }
  state.tournamentOutcome = null;
  openingCommentary(
    state.commentaryFeed, modeLabel(),
    currentOpponent().name, currentIce().name,
  );
  state.commentaryFeed.push(currentOpponent().taunt, 'info');
  startEnd();
}

function startChallenge() {
  resetMatchState(1);
  state.tournament = null;
  state.tournamentOutcome = null;
  state.stones = [];
  state.thrown = [0, 0];
  state.brushTrail = [];
  state.tracks = [];
  state.particles = [];
  state.countingIds = new Set();
  state.turnTeam = 0;
  state.commentaryFeed.push(
    `Button Challenge on ${currentIce().name.toLowerCase()} ice — eight stones, ring points, forty on the table.`,
    'info',
  );
  beginTurn();
}

function startSelectedMode() {
  const mode = currentMode();
  if (mode.id === 'tournament') {
    state.tournament = createTournamentLadder();
    newMatch();
  } else if (mode.id === 'challenge') {
    startChallenge();
  } else {
    state.tournament = null;
    newMatch();
  }
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.brushTrail = [];
  state.tracks = [];
  state.particles = [];
  state.countingIds = new Set();
  state.turnTeam = 1 - state.hammer;
  beginTurn();
}

function beginTurn() {
  const challenge = currentMode().id === 'challenge';
  const stone = makeStone(state.turnTeam, HACK.x, HACK.y);
  stone.angle = state.turnTeam === 0 ? 0.4 : -0.4;
  state.stones.push(stone);
  state.currentStone = stone;
  state.activeStone = null;
  state.sweeping = false;
  state.countingIds = new Set();
  const isHammerStone = !challenge
    && state.turnTeam === state.hammer
    && state.thrown[state.turnTeam] === STONES_PER_END - 1;
  const hammerNote = isHammerStone ? ' · hammer stone' : '';
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.power = state.playerPower;
    state.spin = state.playerSpin;
    state.aimAngle = Math.atan2(HOUSE.y - HACK.y, HOUSE.x - HACK.x);
    state.coach = recommendCoachShot({
      stones: state.stones,
      currentStone: stone,
      ice: currentIce(),
      playerStonesLeft: challenge
        ? CHALLENGE_STONES - state.thrown[0]
        : STONES_PER_END - state.thrown[0],
    });
    if (challenge) {
      setMessage(
        `Challenge stone ${state.thrown[0] + 1} of ${CHALLENGE_STONES} · ${state.challengePoints} pts`,
        'Mouse aims · wheel/W S power · Q/E spin · click or Space to deliver',
      );
    } else {
      setMessage(
        `Your stone ${state.thrown[0] + 1} of ${STONES_PER_END}${hammerNote}`,
        'Mouse aims · wheel/W S power · Q/E spin · click or Space to deliver',
      );
    }
  } else {
    state.phase = 'ai-aim';
    state.coach = null;
    aiTimer = 0;
    aiPlan = planOpponentShot({
      stones: state.stones,
      currentStone: stone,
      opponent: currentOpponent(),
      ice: currentIce(),
      scores: state.scores,
      thrown: state.thrown,
      rand,
      gauss,
    });
    state.aimAngle = aiPlan.angle;
    state.power = aiPlan.power;
    state.spin = aiPlan.spin;
    setMessage(
      `${currentOpponent().name} stone ${state.thrown[1] + 1} of ${STONES_PER_END}${hammerNote}`,
      aiPlan.label,
    );
  }
  if (!challenge) {
    describeSituationForCommentary(state.commentaryFeed, {
      isHammerStone,
      scores: state.scores,
      end: state.end,
      endsTotal: state.endsTotal,
      turnTeamName: teamDisplayName(state.turnTeam),
      teamNames: ['YOU', currentOpponent().name],
    });
  }
  updatePreview();
  refreshAnalysis();
}

function intentFromPreviewKind(kind) {
  if (kind === 'TAKEOUT' || kind === 'TAP-BACK') return 'takeout';
  if (kind === 'GUARD') return 'guard';
  return 'draw';
}

function updatePreview() {
  if (!state.currentStone) { state.preview = null; return; }
  const speed = powerToSpeed(state.power);
  const others = state.stones.filter((s) => s !== state.currentStone && !s.dead);
  const result = predict(
    HACK.x, HACK.y,
    Math.cos(state.aimAngle) * speed, Math.sin(state.aimAngle) * speed,
    state.spin, others, currentIce(),
  );
  state.preview = result.points;
  const end = result.end;
  const dist = Math.hypot(end.x - HOUSE.x, end.y - HOUSE.y);
  let kind;
  if (result.hit) kind = result.hit.team !== state.turnTeam ? (state.power >= 65 ? 'TAKEOUT' : 'TAP-BACK') : 'RAISE TAP';
  else if (dist <= 26) kind = 'BUTTON DRAW';
  else if (dist - STONE_R <= HOUSE.r12) kind = 'DRAW TO HOUSE';
  else if (end.x > HOUSE.x + HOUSE.r12) kind = 'THROUGH THE HOUSE';
  else if (end.x + STONE_R >= HOG_X) kind = 'GUARD';
  else kind = 'SHORT — HOG RISK';
  const delivery = describeDelivery(state.power, result.points);
  state.previewInfo = {
    kind,
    distCm: Math.round(dist * 1.22),
    hitTeam: result.hit ? result.hit.team : -1,
    releaseKmh: delivery.releaseKmh,
    hogSplitSec: delivery.hogSplitSec,
    challengePoints: challengePointsForDistance(dist, STONE_R),
  };
  state.currentIntent = state.turnTeam === 0
    ? intentFromPreviewKind(kind)
    : (aiPlan ? aiPlan.kind : 'draw');
}

function deliver() {
  const stone = state.currentStone;
  if (!stone) return;
  const speed = powerToSpeed(state.power);
  stone.vx = Math.cos(state.aimAngle) * speed;
  stone.vy = Math.sin(state.aimAngle) * speed;
  stone.spin = state.spin;
  stone.moving = true;
  stone.thrown = true;
  state.thrown[state.turnTeam]++;
  state.activeStone = stone;
  state.currentStone = null;
  state.phase = 'slide';
  state.preview = null;
  state.previewInfo = null;
  state.banner = null;
  shotSnapshot = new Set(
    state.stones.filter((x) => x !== stone && !x.dead && x.team !== stone.team).map((x) => x.id),
  );
  if (stone.team === 0) {
    state.playerPower = state.power;
    state.playerSpin = state.spin;
  }
  sweepArmed = !mouseDown;
  state.tracks.push([{ x: stone.x, y: stone.y }]);
  recorder = createShotRecorder();
  recordingTime = 0;
  beginShotRecording(
    recorder, state.stones,
    `${teamDisplayName(stone.team)} · end ${state.end}`,
  );
  audio.release();
  if (state.turnTeam === 0) {
    setMessage('Stone away!', 'Hold mouse or Space to sweep — farther, straighter');
  } else {
    setMessage(`${currentOpponent().name} delivers`, aiPlan ? aiPlan.label : '');
  }
  refreshAnalysis();
}

// --- Simulation -----------------------------------------------------------
function spawnSpray(x, y, n, spread) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x, y,
      vx: (rand() - 0.5) * spread,
      vy: (rand() - 0.5) * spread - 18,
      r: 1 + rand() * 2.2,
      life: 0.55 + rand() * 0.5,
    });
  }
}

function updateSlide(dt) {
  const active = state.activeStone;
  const ice = currentIce();
  // Who is sweeping? The player holds mouse/Space; the AI sweeps a draw
  // that looks short, if its front end is good enough to judge it.
  if (state.turnTeam === 0) {
    state.sweeping = sweepArmed && (mouseDown || keys.has(' ')) && active && !active.dead && speedOf(active) > 30;
  } else if (active && !active.dead && aiPlan) {
    const sp = speedOf(active);
    state.sweeping = aiPlan.willSweep
      && (aiPlan.kind === 'draw' || aiPlan.kind === 'guard')
      && !active.touched && sp > 40 && sp < 275 && active.x < HOUSE.x - 60;
  } else {
    state.sweeping = false;
  }

  const steps = 4;
  const sdt = dt / steps;
  for (let k = 0; k < steps; k++) {
    for (const s of state.stones) {
      if (s.dead || !s.moving) continue;
      stepStone(s, sdt, state.sweeping && s === active, ice);
    }
    for (let i = 0; i < state.stones.length; i++) {
      for (let j = i + 1; j < state.stones.length; j++) {
        const a = state.stones[i], b = state.stones[j];
        if (a.dead || b.dead) continue;
        const impact = collide(a, b);
        if (impact > 26) {
          audio.clack(impact);
          spawnSpray((a.x + b.x) / 2, (a.y + b.y) / 2, Math.min(22, 5 + impact / 11), 150);
          if (impact > 140) {
            state.impactFlash = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, life: 1 };
          }
        }
      }
    }
    // Stones knocked fully out of the playing area leave at once.
    for (const s of state.stones) {
      if (s.dead || !s.moving) continue;
      if (s.x - STONE_R > HOUSE.x + HOUSE.r12 + 8
        || s.y - STONE_R < 96 || s.y + STONE_R > 628) {
        s.dead = true;
        s.moving = false;
        spawnSpray(s.x, Math.max(110, Math.min(614, s.y)), 10, 90);
      }
    }
  }

  recordingTime += dt;
  recordReplayFrame(recorder, state.stones, recordingTime);

  if (active && !active.dead && speedOf(active) > 12) {
    trackTimer -= dt;
    if (trackTimer <= 0) {
      trackTimer = 0.05;
      const track = state.tracks[state.tracks.length - 1];
      if (track) track.push({ x: active.x, y: active.y });
    }
    if (state.sweeping) {
      trailTimer -= dt;
      if (trailTimer <= 0) {
        trailTimer = 0.028;
        const sp = speedOf(active);
        const ux = active.vx / sp, uy = active.vy / sp;
        const wiggle = Math.sin(performance.now() / 38) * 7;
        state.brushTrail.push({
          x: active.x + ux * (STONE_R + 15) - uy * wiggle,
          y: active.y + uy * (STONE_R + 15) + ux * wiggle,
          angle: Math.atan2(uy, ux),
          life: 1,
        });
        if (state.brushTrail.length > 420) state.brushTrail.splice(0, 60);
        spawnSpray(active.x + ux * 30, active.y + uy * 30, 2, 70);
      }
    }
  }
  audio.slide(active && !active.dead ? Math.min(1, speedOf(active) / 480) : 0, state.sweeping);

  const anyMoving = state.stones.some((s) => !s.dead && s.moving);
  if (!anyMoving) {
    settleTimer += dt;
    if (settleTimer > 0.45) {
      settleTimer = 0;
      finishShot();
    }
  } else {
    settleTimer = 0;
  }
}

function commentaryKindFor(outcome) {
  if (outcome.opponentStonesRemoved >= 2) return 'double';
  if (outcome.opponentStonesRemoved === 1) return 'takeout';
  if (!outcome.shooterAlive) return 'lost';
  if (outcome.distanceCm !== null && outcome.distanceCm <= 32) return 'button';
  if (outcome.isCounting) return 'shotStone';
  if (outcome.isGuardPosition) return 'guard';
  if (outcome.inHouse) return 'inHouse';
  return 'lost';
}

function finishShot() {
  state.sweeping = false;
  audio.slide(0, false);
  const thrownStone = state.activeStone;
  const thrower = state.turnTeam;
  const challenge = currentMode().id === 'challenge';
  const removed = [];
  for (const s of state.stones) {
    if (s.dead) continue;
    const why = outOfPlay(s);
    if (why) {
      s.dead = true;
      removed.push(why);
    }
  }

  if (shotSnapshot && thrownStone) {
    const oppRemoved = [...shotSnapshot].filter((id) => {
      const st = state.stones.find((x) => x.id === id);
      return !st || st.dead;
    }).length;
    const distPx = Math.hypot(thrownStone.x - HOUSE.x, thrownStone.y - HOUSE.y);
    const alive = !thrownStone.dead;
    const lying = scoreEnd(state.stones);
    const outcome = {
      intent: state.currentIntent === 'clear' ? 'takeout' : state.currentIntent,
      opponentStonesRemoved: oppRemoved,
      shooterAlive: alive,
      distanceCm: alive ? distanceToButtonCm(thrownStone) : null,
      inHouse: alive && isStoneInHouse(thrownStone),
      isCounting: alive && lying.counting.includes(thrownStone),
      isGuardPosition: alive && isGuardPosition(thrownStone),
    };
    const graded = gradeDeliveredShot(outcome);

    // Broadcast banner, shot log, commentary and (for the player) stats.
    let title = null, sub = '';
    if (oppRemoved >= 2) { title = 'DOUBLE TAKEOUT!'; sub = 'Two opponent stones cleared'; }
    else if (oppRemoved === 1) { title = 'TAKEOUT!'; sub = 'Opponent stone removed from play'; }
    else if (alive && distPx <= 26) { title = 'ON THE BUTTON!'; sub = `${outcome.distanceCm} cm from the pin`; }
    else if (outcome.isCounting) {
      title = 'SHOT STONE';
      sub = `${teamDisplayName(thrower)} lying ${lying.points}`;
    } else if (outcome.inHouse) {
      title = 'IN THE HOUSE'; sub = `${outcome.distanceCm} cm from the button`;
    } else if (outcome.isGuardPosition) {
      title = 'GUARD SET'; sub = 'Covering the front of the house';
    } else if (!alive) {
      title = 'STONE LOST';
      sub = removed.length ? `Removed: ${removed.join(', ')}` : 'Out of play';
    }
    if (title) {
      if (thrower === 0) sub += ` · shot grade ${graded.grade}`;
      state.banner = { title, sub, team: thrower, born: performance.now() / 1000 };
    }
    state.shotLog.push({ team: thrower, label: graded.label, grade: graded.grade });
    if (state.shotLog.length > 8) state.shotLog.shift();
    describeShotForCommentary(state.commentaryFeed, {
      kind: commentaryKindFor(outcome),
      teamName: thrower === 0 ? 'You' : currentOpponent().name,
    });
    if (thrower === 0) {
      recordDeliveredShot(state.stats, {
        end: state.end,
        intent: outcome.intent,
        grade: graded.grade,
        gradeScore: graded.score,
        label: graded.label,
        opponentStonesRemoved: oppRemoved,
        distanceCm: outcome.distanceCm,
        inHouse: outcome.inHouse,
        isGuardPosition: outcome.isGuardPosition,
        x: thrownStone.x,
        y: thrownStone.y,
        alive,
      });
      if (graded.grade === 'S' || graded.grade === 'A') audio.applause(graded.grade === 'S' ? 1.4 : 0.8);
      else if (!alive) audio.gasp();
    } else if (alive && distPx <= 26) {
      audio.gasp(); // opponent parks one on the button
    }
    state.lastRecording = finishShotRecording(
      recorder,
      title ? `${teamDisplayName(thrower)} — ${title}` : `${teamDisplayName(thrower)} delivery`,
    );
    shotSnapshot = null;
  }

  if (challenge) {
    state.challengePoints = state.stones
      .filter((s) => !s.dead)
      .reduce(
        (sum, s) => sum + challengePointsForDistance(
          Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y), STONE_R,
        ),
        0,
      );
    state.scores[0] = state.challengePoints;
    challengeCommentary(
      state.commentaryFeed,
      state.challengePoints,
      CHALLENGE_STONES - state.thrown[0],
    );
    refreshAnalysis();
    if (state.thrown[0] >= CHALLENGE_STONES) {
      finishChallenge();
    } else {
      state.turnTeam = 0;
      beginTurn();
    }
    return;
  }

  const totalThrown = state.thrown[0] + state.thrown[1];
  if (totalThrown >= STONES_PER_END * 2) {
    finishEnd();
    return;
  }
  state.turnTeam = 1 - state.turnTeam;
  beginTurn();
  if (removed.length > 0) {
    state.messageSub = `Removed: ${removed.join(', ')}. ` + state.messageSub;
  }
}

function finishChallenge() {
  state.phase = 'match-over';
  state.winner = 0;
  state.challengeResult = challengeGrade(state.challengePoints);
  state.lastResult = scoreEnd(state.stones);
  state.countingIds = new Set(state.lastResult.counting.map((s) => s.id));
  setMessage('Challenge complete', 'Press R or click to play again · V replays the last stone');
  audio.chime(state.challengePoints >= 14);
  if (state.challengePoints >= 20) {
    spawnConfetti(150);
    audio.cheer();
  }
  refreshAnalysis();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastResult = result;
  state.countingIds = new Set(result.counting.map((s) => s.id));
  const row = [0, 0];
  if (result.team >= 0) {
    row[result.team] = result.points;
    state.scores[result.team] += result.points;
  }
  state.endScores[state.end - 1] = row;
  state.nextHammer = result.team === -1 ? state.hammer : 1 - result.team;
  describeEndForCommentary(
    state.commentaryFeed, result, state.hammer,
    ['YOU', currentOpponent().name],
  );
  const tied = state.scores[0] === state.scores[1];
  if (state.end >= state.endsTotal && tied) {
    // Real curling never draws: play an extra end, hammer to the team
    // that did not score (a blank keeps it where it is).
    state.extraEnd = true;
    state.endsTotal++;
    state.phase = 'end-summary';
    extraEndCommentary(state.commentaryFeed);
    setMessage(
      `Tied ${state.scores[0]} — ${state.scores[1]} after ${state.end} ends`,
      'Press Enter or click for the extra end',
    );
    audio.chime(true);
  } else if (state.end >= state.endsTotal) {
    state.phase = 'match-over';
    state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
    if (currentMode().id === 'tournament' && state.tournament) {
      state.tournamentOutcome = recordTournamentMatch(
        state.tournament,
        state.winner === 0,
        `${state.scores[0]}–${state.scores[1]}`,
      );
    }
    setMessage('Match complete', 'Press R or click to continue · V replays the last stone');
    audio.chime(state.winner === 0);
    if (state.winner === 0) { spawnConfetti(170); audio.cheer(); }
  } else {
    state.phase = 'end-summary';
    setMessage(`End ${state.end} complete`, 'Press Enter or click for the next end');
    audio.chime(result.team === 0);
    if (result.team === 0 && result.points >= 2) audio.cheer();
  }
  refreshAnalysis();
}

function spawnConfetti(n) {
  const colors = ['#ffd23e', '#e63946', '#1f7ae0', '#3ecf8e', '#ff8fa3', '#7fd8ff', '#ffffff'];
  for (let i = 0; i < n; i++) {
    state.confetti.push({
      x: rand() * W, y: -20 - rand() * 260,
      vx: (rand() - 0.5) * 46, vy: 62 + rand() * 105,
      rot: rand() * Math.PI, vr: (rand() - 0.5) * 7,
      w: 6 + rand() * 7, h: 3 + rand() * 5,
      color: colors[i % colors.length],
    });
  }
}

function backToTitle() {
  state.phase = 'title';
  state.tournament = null;
  state.tournamentOutcome = null;
  state.banner = null;
  dressTitleSheet();
  setMessage('Welcome to Frostline', 'Choose a mode, an opponent and the ice — then play');
}

function advance() {
  if (state.phase === 'title') { startSelectedMode(); return; }
  if (state.phase === 'end-summary') {
    state.end++;
    state.hammer = state.nextHammer;
    startEnd();
    return;
  }
  if (state.phase === 'match-over') {
    if (currentMode().id === 'tournament') {
      if (state.tournamentOutcome === 'advance') {
        newMatch(); // next ladder round, fresh sheet
      } else {
        backToTitle();
      }
    } else if (currentMode().id === 'challenge') {
      startChallenge();
    } else {
      newMatch();
    }
  }
}

// --- Replay ---------------------------------------------------------------
function startReplay() {
  if (!state.lastRecording || state.lastRecording.frames.length < 8) return false;
  if (!['aim', 'end-summary', 'match-over'].includes(state.phase)) return false;
  state.replayReturnPhase = state.phase;
  state.replayPlayer = createReplayPlayer(state.lastRecording);
  state.phase = 'replay';
  replayHoldTimer = 0;
  return true;
}

function endReplay() {
  state.phase = state.replayReturnPhase || 'aim';
  state.replayPlayer = null;
  state.replayReturnPhase = null;
}

// --- Input ----------------------------------------------------------------
const keys = new Set();
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * W / rect.width,
    y: (ev.clientY - rect.top) * H / rect.height,
  };
}

function handleTitleClick(p) {
  const modeHit = hitTitleCard(TITLE_LAYOUT.modeCards, GAME_MODES.length, p.x, p.y);
  if (modeHit >= 0) {
    state.modeIndex = modeHit;
    audio.uiClick();
    return true;
  }
  const opponentHit = hitTitleCard(TITLE_LAYOUT.opponentCards, OPPONENTS.length, p.x, p.y);
  if (opponentHit >= 0) {
    state.opponentIndex = opponentHit;
    // Picking a skip means a quick match against them.
    if (currentMode().id !== 'quick') state.modeIndex = 0;
    audio.uiClick();
    return true;
  }
  const iceHit = hitTitleCard(TITLE_LAYOUT.icePills, ICE_CONDITIONS.length, p.x, p.y);
  if (iceHit >= 0) {
    state.iceIndex = iceHit;
    audio.uiClick();
    return true;
  }
  return false;
}

canvas.addEventListener('mousemove', (ev) => {
  const p = canvasPos(ev);
  if (state.phase === 'aim' && p.x > HACK.x + 30) {
    state.aimAngle = Math.max(-0.34, Math.min(0.34, Math.atan2(p.y - HACK.y, p.x - HACK.x)));
    updatePreview();
  }
});
canvas.addEventListener('mousedown', (ev) => {
  audio.unlockAudio();
  mouseDown = true;
  if (state.showHelp) { state.showHelp = false; return; }
  if (state.phase === 'replay') { endReplay(); return; }
  if (state.phase === 'title') {
    if (handleTitleClick(canvasPos(ev))) return;
    advance();
    return;
  }
  if (state.phase === 'aim') deliver();
  else if (state.phase !== 'slide' && state.phase !== 'ai-aim') advance();
});
window.addEventListener('mouseup', () => {
  mouseDown = false;
  sweepArmed = true;
});
canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  if (state.phase === 'aim') {
    state.power = Math.max(5, Math.min(100, state.power - Math.sign(ev.deltaY) * 2));
    updatePreview();
  }
}, { passive: false });

window.addEventListener('keydown', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (key === ' ') ev.preventDefault();
  if (keys.has(key)) return;
  keys.add(key);
  audio.unlockAudio();
  if (key === 'm') { audio.setMuted(!audio.isMuted()); return; }
  if (key === 'h') { state.showHelp = !state.showHelp; return; }
  if (key === 'Escape') {
    state.showHelp = false;
    if (state.phase === 'replay') endReplay();
    return;
  }
  if (state.phase === 'replay') {
    if (key === 'v' || key === 'Enter' || key === ' ') endReplay();
    return;
  }
  if (key === 'v') { startReplay(); return; }
  if (state.phase === 'title') {
    if (['1', '2', '3', '4'].includes(key)) {
      state.opponentIndex = Number(key) - 1;
      if (currentMode().id !== 'quick') state.modeIndex = 0;
      audio.uiClick();
      return;
    }
    if (key === 't') {
      state.modeIndex = (state.modeIndex + 1) % GAME_MODES.length;
      audio.uiClick();
      return;
    }
    if (key === 'i') {
      state.iceIndex = nextIceIndex(state.iceIndex);
      audio.uiClick();
      return;
    }
  }
  if (key === 'r' && state.phase !== 'title') {
    if (state.phase === 'match-over') advance();
    else if (currentMode().id === 'challenge') startChallenge();
    else newMatch();
    return;
  }
  if (state.phase === 'aim') {
    if (key === 'q' || key === 'a') state.spin = Math.max(-2, state.spin - 1);
    if (key === 'e' || key === 'd') state.spin = Math.min(2, state.spin + 1);
    if (key === ' ') { deliver(); return; }
    updatePreview();
  } else if (key === 'Enter' || key === ' ') {
    if (state.phase !== 'slide' && state.phase !== 'ai-aim') advance();
  }
});
window.addEventListener('keyup', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  keys.delete(key);
  if (key === ' ') sweepArmed = true;
});

function pollKeys(dt) {
  if (state.phase !== 'aim') return;
  let changed = false;
  if (keys.has('ArrowLeft')) { state.aimAngle -= 0.14 * dt; changed = true; }
  if (keys.has('ArrowRight')) { state.aimAngle += 0.14 * dt; changed = true; }
  if (keys.has('ArrowUp') || keys.has('w')) { state.power = Math.min(100, state.power + 26 * dt); changed = true; }
  if (keys.has('ArrowDown') || keys.has('s')) { state.power = Math.max(5, state.power - 26 * dt); changed = true; }
  state.aimAngle = Math.max(-0.34, Math.min(0.34, state.aimAngle));
  if (changed) updatePreview();
}

// --- Deterministic screenshot scenes --------------------------------------
// ?shot=title|aim|takeout|end|champion freezes a composed moment of a real
// tournament run so screenshots are reproducible renders of this game.
function place(team, x, y, angle) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  s.thrown = true;
  s.touched = true;
  state.stones.push(s);
  return s;
}
function brushArc(x0, y0, x1, y1, bend) {
  for (let i = 0; i <= 46; i++) {
    const f = i / 46;
    const x = x0 + (x1 - x0) * f;
    const y = y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * bend + Math.sin(f * 40) * 5;
    state.brushTrail.push({ x, y, angle: Math.atan2(y1 - y0, x1 - x0), life: 0.35 + f * 0.65 });
  }
}
function dressTitleSheet() {
  state.stones = [];
  state.brushTrail = [];
  state.tracks = [];
  state.currentStone = null;
  state.activeStone = null;
  place(1, HOUSE.x - 16, HOUSE.y - 24, 0.7);
  place(0, HOUSE.x + 36, HOUSE.y + 30, 2.2);
  place(1, HOG_X + 56, CENTER_Y - 62, 1.4);
  place(0, HOUSE.x - 92, HOUSE.y + 56, -0.5);
  place(0, HOUSE.x - 58, HOUSE.y - 78, 1.0);
  place(1, HOUSE.x + 84, HOUSE.y - 60, 2.9);
  brushArc(480, 404, 850, 326, -24);
  refreshAnalysis();
}

function seedBroadcastState() {
  state.commentaryFeed.clear();
  state.commentaryFeed.push('Semi-final at the Aurora Arena — you against Aurora AI on standard ice.', 'info');
  state.commentaryFeed.push('Aurora AI reads the house like a spreadsheet.', 'info');
  state.commentaryFeed.push('You sit shot stone with the hammer to come — Aurora is in trouble.', 'play');
  state.shotLog = [
    { team: 0, label: 'Draw to the house', grade: 'A' },
    { team: 1, label: 'Guard set', grade: 'B' },
    { team: 0, label: 'Takeout made', grade: 'S' },
    { team: 1, label: 'Draw to the house', grade: 'B' },
  ];
}

function setupShot(name) {
  state.frozen = true;
  document.body.classList.add('shot');
  state.iceIndex = 0;
  if (name === 'title') {
    state.phase = 'title';
    state.modeIndex = 0;
    state.opponentIndex = 1;
    state.scores = [0, 0];
    state.endScores = [null, null, null, null];
    state.baseEnds = 4;
    state.endsTotal = 4;
    state.end = 1;
    state.hammer = 1;
    dressTitleSheet();
    setMessage('Welcome to Frostline', 'Choose a mode, an opponent and the ice — then play');
    return;
  }

  // Tournament story: Pip beaten in the quarter-final, Aurora AI in the
  // semi-final at 2–2 in the last end, Sniper Sol waiting in the final.
  state.modeIndex = 1;
  state.tournament = createTournamentLadder();
  state.tournament.rounds[0].result = { won: true, scoreLine: '4–1' };
  state.tournament.current = 1;
  state.opponentIndex = 1;
  state.scores = [2, 2];
  state.endScores = [[2, 0], [0, 2], null];
  state.baseEnds = 3;
  state.endsTotal = 3;
  state.end = 3;
  state.hammer = 0;
  seedBroadcastState();
  state.stats = createMatchStats();
  Object.assign(state.stats, {
    shots: 11, inHouse: 8, takeouts: 2, button: 2, bestCm: 14,
    drawAttempts: 7, drawHits: 6, takeoutAttempts: 3, takeoutHits: 2,
    guardAttempts: 1, guardHits: 1, distanceTotalCm: 640,
    distanceSamples: 10, gradeScoreTotal: 880,
  });

  if (name === 'aim' || name === 'start') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.thrown = [3, 4]; // last stone of the end, and it is yours: the hammer
    place(1, HOUSE.x - 40, HOUSE.y - 38, 0.7);
    place(0, HOUSE.x + 34, HOUSE.y + 30, 2.2);
    place(1, HOG_X + 58, CENTER_Y - 66, 1.4);
    place(0, HOUSE.x - 96, HOUSE.y + 58, -0.5);
    place(1, HOUSE.x + 82, HOUSE.y - 64, 2.9);
    place(0, HOG_X + 30, CENTER_Y + 88, 1.1);
    place(1, HOUSE.x - 124, HOUSE.y + 96, 0.2);
    const mine = makeStone(0, HACK.x, HACK.y);
    mine.angle = 0.4;
    state.stones.push(mine);
    state.currentStone = mine;
    state.power = 46;
    state.spin = 1;
    state.aimAngle = -0.06; // aim wide, let the curl bend it onto the button
    state.coach = recommendCoachShot({
      stones: state.stones, currentStone: mine,
      ice: currentIce(), playerStonesLeft: 1,
    });
    brushArc(520, 402, 842, 322, -26);
    state.tracks.push([{ x: 300, y: 386 }, { x: 520, y: 398 }, { x: 720, y: 372 }, { x: 864, y: 330 }]);
    setMessage('Your stone 4 of 4 · hammer stone', 'Mouse aims · wheel/W S power · Q/E spin · click or Space to deliver');
    updatePreview();
    refreshAnalysis();
  } else if (name === 'takeout' || name === 'play') {
    state.phase = 'slide';
    state.turnTeam = 0;
    state.thrown = [4, 4];
    const struck = place(1, HOUSE.x + 38, HOUSE.y - 44, 0.7);
    struck.vx = 268; struck.vy = -148; struck.moving = true;
    place(0, HOUSE.x + 44, HOUSE.y + 40, 2.2);
    place(1, HOG_X + 52, CENTER_Y + 70, 1.4);
    place(0, HOUSE.x - 88, HOUSE.y - 64, -0.5);
    place(1, HOUSE.x + 88, HOUSE.y - 52, 2.9);
    place(0, HOG_X + 34, CENTER_Y - 84, 1.1);
    const active = place(0, HOUSE.x - 54, HOUSE.y - 6, 1.1);
    active.vx = 196; active.vy = 34; active.spin = 1; active.moving = true;
    state.activeStone = active;
    state.sweeping = true;
    state.power = 86;
    state.spin = 1;
    state.impactFlash = { x: HOUSE.x - 14, y: HOUSE.y - 24, life: 0.92 };
    state.banner = { title: 'TAKEOUT!', sub: 'Aurora shot stone smashed out of the button · shot grade S', team: 0, born: 0.55 };
    state.commentaryFeed.push('Granite on granite, and You win the exchange.', 'play');
    state.shotLog.push({ team: 0, label: 'Takeout made', grade: 'S' });
    brushArc(430, 380, 905, 336, -20);
    state.tracks.push([{ x: HACK.x, y: HACK.y }, { x: 430, y: 356 }, { x: 700, y: 344 }, { x: 905, y: 350 }, { x: active.x, y: active.y }]);
    for (let i = 0; i < 44; i++) {
      const a = rand() * Math.PI * 2, d = 8 + rand() * 58;
      state.particles.push({
        x: HOUSE.x - 4 + Math.cos(a) * d, y: HOUSE.y - 22 + Math.sin(a) * d * 0.72,
        vx: 0, vy: 0, r: 1.1 + rand() * 2.8, life: 0.4 + rand() * 0.6,
      });
    }
    setMessage('Hammer stone — takeout!', 'Hold mouse or Space to sweep — farther, straighter');
    refreshAnalysis();
    state.winProbability = 0.68;
  } else if (name === 'end' || name === 'match' || name === 'champion') {
    place(0, HOUSE.x - 10, HOUSE.y - 14, 0.5);
    place(0, HOUSE.x + 30, HOUSE.y + 26, 2.0);
    place(1, HOUSE.x - 62, HOUSE.y + 40, 1.2);
    place(1, HOUSE.x + 84, HOUSE.y - 70, 2.8);
    place(0, HOG_X + 54, CENTER_Y - 58, -0.8);
    place(1, HOUSE.x - 118, HOUSE.y - 30, 0.1);
    place(0, HOUSE.x + 112, HOUSE.y + 84, 1.7);
    place(1, HOG_X + 20, CENTER_Y + 96, 2.4);
    state.thrown = [4, 4];
    state.turnTeam = 0;
    brushArc(560, 398, 920, 330, -22);
    const result = scoreEnd(state.stones);
    state.lastResult = result;
    state.countingIds = new Set(result.counting.map((s) => s.id));
    if (name === 'end') {
      state.phase = 'end-summary';
      state.nextHammer = 1;
      state.scores = [4, 2];
      state.endScores = [[2, 0], [0, 2], [2, 0]];
      setMessage('End 3 complete', 'Press Enter or click for the next end');
    } else {
      // The final, won against Sniper Sol: full bracket, full report.
      state.phase = 'match-over';
      state.opponentIndex = 3;
      state.tournament.current = 2;
      state.tournament.rounds[1].result = { won: true, scoreLine: '3–2' };
      state.tournament.rounds[2].result = { won: true, scoreLine: '5–2' };
      state.tournament.champion = true;
      state.tournamentOutcome = 'champion';
      state.baseEnds = 4;
      state.endsTotal = 4;
      state.end = 4;
      state.endScores = [[2, 0], [0, 2], [2, 0], [1, 0]];
      state.scores = [5, 2];
      state.winner = 0;
      state.stats = createMatchStats();
      Object.assign(state.stats, {
        shots: 16, inHouse: 12, takeouts: 4, button: 3, bestCm: 9,
        drawAttempts: 9, drawHits: 8, takeoutAttempts: 5, takeoutHits: 4,
        guardAttempts: 2, guardHits: 2, distanceTotalCm: 880,
        distanceSamples: 14, gradeScoreTotal: 1360,
      });
      const mapSpots = [
        [-10, -14], [30, 26], [-44, 30], [52, -38], [-70, -52], [18, -64],
        [-24, 72], [76, 44], [-96, 8], [8, 96], [-58, -88], [104, -16],
      ];
      const grades = ['S', 'A', 'A', 'B', 'A', 'S', 'B', 'A', 'B', 'A', 'C', 'A'];
      state.stats.records = mapSpots.map(([dx, dy], i) => ({
        end: 1 + Math.floor(i / 3),
        intent: 'draw',
        grade: grades[i],
        label: 'Draw to the house',
        distanceCm: Math.round(Math.hypot(dx, dy) * 1.22),
        x: HOUSE.x + dx,
        y: HOUSE.y + dy,
        alive: true,
      }));
      state.commentaryFeed.push('A steal for YOU — scoring without the hammer hurts twice.', 'score');
      spawnConfetti(110);
      for (const cf of state.confetti) cf.y = rand() * H;
      setMessage('Match complete', 'Press R or click to continue · V replays the last stone');
    }
    refreshAnalysis();
  }
}

// --- Main loop --------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (!state.frozen) {
    pollKeys(dt);
    if (state.phase === 'ai-aim') {
      aiTimer += dt;
      const settle = Math.max(0, 1 - aiTimer / 1.15);
      state.aimAngle = aiPlan.angle + Math.sin(aiTimer * 9) * 0.012 * settle;
      updatePreview();
      if (aiTimer > 1.25) deliver();
    } else if (state.phase === 'slide') {
      updateSlide(dt);
    } else if (state.phase === 'replay' && state.replayPlayer) {
      advanceReplayPlayer(state.replayPlayer, dt);
      if (!state.replayPlayer.playing) {
        replayHoldTimer += dt;
        if (replayHoldTimer > 0.5) endReplay();
      }
    }
    for (const p of state.brushTrail) p.life -= dt * 0.16;
    state.brushTrail = state.brushTrail.filter((p) => p.life > 0);
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      p.life -= dt * 1.4;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const cf of state.confetti) {
      cf.x += cf.vx * dt + Math.sin(now / 320 + cf.rot) * 22 * dt;
      cf.y += cf.vy * dt;
      cf.rot += cf.vr * dt;
      if (cf.y > H + 24) { cf.y = -18; cf.x = rand() * W; }
    }
    if (state.impactFlash) {
      state.impactFlash.life -= dt * 2.4;
      if (state.impactFlash.life <= 0) state.impactFlash = null;
    }
  }
  render(ctx, state, state.frozen ? 1.25 : t);
  requestAnimationFrame(frame);
}

// Exposed for automated play-testing; harmless in normal play.
window.__frostlineState = state;

if (shot) {
  setupShot(shot);
} else {
  dressTitleSheet();
  setMessage('Welcome to Frostline', 'Choose a mode, an opponent and the ice — then play');
}
requestAnimationFrame(frame);
