// Frostline Curling — game flow, input, AI opponent and shot scenes.
// You (red) play Aurora AI (blue) over four ends, four stones each per end.
// The hammer team throws last; the team nearest the button scores.
import {
  W, H, HOUSE, HACK, CENTER_Y, HOG_X, STONE_R,
  TEAMS, STONES_PER_END, ENDS_PER_MATCH, powerToSpeed, speedToPower,
} from './config.js';
import { makeStone, stepStone, collide, outOfPlay, predict, scoreEnd, speedOf } from './physics.js';
import { render } from './render.js';
import * as audio from './audio.js';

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
  stones: [],
  end: 1,
  scores: [0, 0],
  endScores: Array.from({ length: ENDS_PER_MATCH }, () => null),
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
  sweeping: false,
  activeStone: null,
  currentStone: null,
  brushTrail: [],
  tracks: [],
  particles: [],
  countingIds: new Set(),
  lastResult: null,
  winner: -1,
  difficulty: 1, // 0 Rookie, 1 Club, 2 Champion — scales Aurora AI's error
  stats: { shots: 0, inHouse: 0, takeouts: 0, button: 0, bestCm: 999 },
  banner: null, // { title, sub, team, born } shot-call banner, seconds
  confetti: [],
  impactFlash: null,
  showHelp: false,
  previewInfo: null, // { kind, distCm, hitTeam } projected outcome of the aim
  message: 'Welcome to Frostline',
  messageSub: 'Click or press Enter to start the match',
  frozen: false,
};
let aiTimer = 0;
let aiPlan = null;
let mouseDown = false;
let sweepArmed = true;
let trailTimer = 0;
let trackTimer = 0;
let settleTimer = 0;
let shotSnapshot = null; // opponent stones alive at delivery, for takeout credit
export const DIFFICULTIES = [
  { name: 'ROOKIE', err: 2.7 },
  { name: 'CLUB', err: 1.0 },
  { name: 'CHAMPION', err: 0.42 },
];

function setMessage(main, sub) {
  state.message = main;
  state.messageSub = sub;
}

function newMatch() {
  state.stats = { shots: 0, inHouse: 0, takeouts: 0, button: 0, bestCm: 999 };
  state.banner = null;
  state.confetti = [];
  state.scores = [0, 0];
  state.endScores = Array.from({ length: ENDS_PER_MATCH }, () => null);
  state.end = 1;
  state.hammer = 1; // Aurora AI holds the hammer first; you throw first.
  state.winner = -1;
  startEnd();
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
  const stone = makeStone(state.turnTeam, HACK.x, HACK.y);
  stone.angle = state.turnTeam === 0 ? 0.4 : -0.4;
  state.stones.push(stone);
  state.currentStone = stone;
  state.activeStone = null;
  state.sweeping = false;
  state.countingIds = new Set();
  const isHammerStone = state.turnTeam === state.hammer
    && state.thrown[state.turnTeam] === STONES_PER_END - 1;
  const hammerNote = isHammerStone ? ' · hammer stone' : '';
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.power = state.playerPower;
    state.spin = state.playerSpin;
    state.aimAngle = Math.atan2(HOUSE.y - HACK.y, HOUSE.x - HACK.x);
    setMessage(
      `Your stone ${state.thrown[0] + 1} of ${STONES_PER_END}${hammerNote}`,
      'Mouse aims · wheel/W S power · Q/E spin · click or Space to deliver',
    );
  } else {
    state.phase = 'ai-aim';
    aiTimer = 0;
    aiPlan = planAiShot();
    state.aimAngle = aiPlan.angle;
    state.power = aiPlan.power;
    state.spin = aiPlan.spin;
    setMessage(
      `Aurora AI stone ${state.thrown[1] + 1} of ${STONES_PER_END}${hammerNote}`,
      aiPlan.label,
    );
  }
  updatePreview();
}

function updatePreview() {
  if (!state.currentStone) { state.preview = null; return; }
  const speed = powerToSpeed(state.power);
  const others = state.stones.filter((s) => s !== state.currentStone && !s.dead);
  const result = predict(
    HACK.x, HACK.y,
    Math.cos(state.aimAngle) * speed, Math.sin(state.aimAngle) * speed,
    state.spin, others,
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
  state.previewInfo = {
    kind,
    distCm: Math.round(dist * 1.22),
    hitTeam: result.hit ? result.hit.team : -1,
  };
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
    state.stats.shots++;
    state.playerPower = state.power;
    state.playerSpin = state.spin;
  }
  sweepArmed = !mouseDown;
  state.tracks.push([{ x: stone.x, y: stone.y }]);
  audio.release();
  if (state.turnTeam === 0) {
    setMessage('Stone away!', 'Hold mouse or Space to sweep — farther, straighter');
  } else {
    setMessage('Aurora AI delivers', aiPlan ? aiPlan.label : '');
  }
}

// --- AI shot solver -------------------------------------------------------
// The AI picks a target, then uses the same trajectory prediction as the
// player's aim preview to solve angle and power, with a little human error.
function solveDraw(tx, ty, spin) {
  let angle = Math.atan2(ty - HACK.y, tx - HACK.x);
  let power = 46;
  const others = state.stones.filter((s) => s !== state.currentStone && !s.dead);
  for (let i = 0; i < 7; i++) {
    const speed = powerToSpeed(power);
    const r = predict(HACK.x, HACK.y, Math.cos(angle) * speed, Math.sin(angle) * speed, spin, others);
    const dx = tx - r.end.x, dy = ty - r.end.y;
    if (Math.hypot(dx, dy) < 3) break;
    power += dx / 26; // each power point carries roughly 26px farther
    angle += dy / 850;
    power = Math.max(8, Math.min(98, power));
  }
  return { angle, power };
}

function solveTakeout(target) {
  const others = state.stones.filter((s) => s !== state.currentStone && !s.dead);
  let best = null;
  for (const spin of [0, 1, -1]) {
    for (let power = 76; power <= 94; power += 3) {
      for (let da = -0.055; da <= 0.055; da += 0.0025) {
        const angle = Math.atan2(target.y - HACK.y, target.x - HACK.x) + da;
        const speed = powerToSpeed(power);
        const r = predict(HACK.x, HACK.y, Math.cos(angle) * speed, Math.sin(angle) * speed, spin, others);
        if (r.hit === target) {
          const score = Math.abs(spin) * 2 + Math.abs(power - 84) / 10;
          if (!best || score < best.score) best = { angle, power, spin, score };
        }
      }
    }
  }
  if (best) return best;
  const fallback = solveDraw(target.x, target.y, 0);
  return { ...fallback, power: Math.min(96, fallback.power + 34), spin: 0 };
}

function planAiShot() {
  const placed = state.stones.filter((s) => s !== state.currentStone && !s.dead);
  const result = scoreEnd(placed);
  const aiStonesLeft = STONES_PER_END - state.thrown[1];
  let plan;
  if (result.team === 0 && result.ranked.length > 0 && result.ranked[0].d < HOUSE.r8 + 26) {
    // Player is sitting shot stone: try to remove it.
    plan = { ...solveTakeout(result.ranked[0].s), kind: 'takeout', label: 'Aurora AI is lining up a takeout…' };
  } else if (result.team === 1 && result.points >= 2 && aiStonesLeft > 1) {
    // Protect a healthy lead with a guard in front of the house.
    const gy = CENTER_Y + (rand() > 0.5 ? -64 : 64);
    plan = { ...solveDraw(HOG_X + 46, gy, gy > CENTER_Y ? -1 : 1), kind: 'guard', label: 'Aurora AI throws a guard to protect the house…' };
  } else {
    // Draw toward the button, favouring the emptier side of the house.
    const candidates = [
      [HOUSE.x, HOUSE.y], [HOUSE.x - 26, HOUSE.y - 44], [HOUSE.x - 26, HOUSE.y + 44],
      [HOUSE.x + 34, HOUSE.y - 30], [HOUSE.x + 34, HOUSE.y + 30], [HOUSE.x - 58, HOUSE.y],
    ];
    let target = candidates[0], bestClear = -1;
    for (const [cx, cy] of candidates) {
      let clear = 999;
      for (const s of placed) clear = Math.min(clear, Math.hypot(s.x - cx, s.y - cy));
      if (clear > bestClear) { bestClear = clear; target = [cx, cy]; }
    }
    const spin = target[1] >= CENTER_Y ? 1 : -1;
    plan = { ...solveDraw(target[0], target[1], spin), spin, kind: 'draw', label: 'Aurora AI draws toward the button…' };
  }
  const err = DIFFICULTIES[state.difficulty].err;
  plan.angle += gauss() * 0.0038 * err;
  plan.power = Math.max(8, Math.min(98, plan.power + gauss() * 1.7 * err));
  return plan;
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
  // Who is sweeping? The player holds mouse/Space; the AI sweeps a draw
  // that looks like it will come up short.
  if (state.turnTeam === 0) {
    state.sweeping = sweepArmed && (mouseDown || keys.has(' ')) && active && !active.dead && speedOf(active) > 30;
  } else if (active && !active.dead && aiPlan) {
    const sp = speedOf(active);
    state.sweeping = aiPlan.kind === 'draw' && !active.touched && sp > 40 && sp < 275 && active.x < HOUSE.x - 60;
  } else {
    state.sweeping = false;
  }

  const steps = 4;
  const sdt = dt / steps;
  for (let k = 0; k < steps; k++) {
    for (const s of state.stones) {
      if (s.dead || !s.moving) continue;
      stepStone(s, sdt, state.sweeping && s === active);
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
      if (s.x - STONE_R > HOUSE.x + HOUSE.r12 + 8 || s.y - STONE_R < 96 || s.y + STONE_R > 628) {
        s.dead = true;
        s.moving = false;
        spawnSpray(s.x, Math.max(110, Math.min(614, s.y)), 10, 90);
      }
    }
  }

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

function finishShot() {
  state.sweeping = false;
  audio.slide(0, false);
  const thrownStone = state.activeStone;
  const thrower = state.turnTeam;
  const removed = [];
  for (const s of state.stones) {
    if (s.dead) continue;
    const why = outOfPlay(s);
    if (why) {
      s.dead = true;
      removed.push(why);
    }
  }
  // Shot call: credit takeouts, track accuracy, flash a broadcast banner.
  if (shotSnapshot && thrownStone) {
    const oppRemoved = [...shotSnapshot].filter((id) => {
      const st = state.stones.find((x) => x.id === id);
      return !st || st.dead;
    }).length;
    const dist = Math.hypot(thrownStone.x - HOUSE.x, thrownStone.y - HOUSE.y);
    const lying = scoreEnd(state.stones);
    let title = null, sub = '';
    if (oppRemoved >= 2) { title = 'DOUBLE TAKEOUT!'; sub = 'Two opponent stones cleared'; }
    else if (oppRemoved === 1) { title = 'TAKEOUT!'; sub = 'Opponent stone removed from play'; }
    else if (!thrownStone.dead && dist <= 26) { title = 'ON THE BUTTON!'; sub = `${Math.round(dist * 1.22)} cm from the pin`; }
    else if (!thrownStone.dead && lying.counting.includes(thrownStone)) {
      title = 'SHOT STONE'; sub = `${TEAMS[thrower].name} lying ${lying.points}`;
    } else if (!thrownStone.dead && dist - STONE_R <= HOUSE.r12) {
      title = 'IN THE HOUSE'; sub = `${Math.round(dist * 1.22)} cm from the button`;
    } else if (!thrownStone.dead && thrownStone.x + STONE_R >= HOG_X
      && Math.abs(thrownStone.y - CENTER_Y) < 95) {
      title = 'GUARD SET'; sub = 'Covering the front of the house';
    } else if (thrownStone.dead) { title = 'STONE LOST'; sub = removed.length ? `Removed: ${removed.join(', ')}` : 'Out of play'; }
    if (title) state.banner = { title, sub, team: thrower, born: performance.now() / 1000 };
    if (thrower === 0) {
      state.stats.takeouts += oppRemoved;
      if (!thrownStone.dead && dist - STONE_R <= HOUSE.r12) state.stats.inHouse++;
      if (!thrownStone.dead && dist <= 26) state.stats.button++;
      if (!thrownStone.dead) state.stats.bestCm = Math.min(state.stats.bestCm, Math.round(dist * 1.22));
    }
    shotSnapshot = null;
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
  if (state.end >= ENDS_PER_MATCH) {
    state.phase = 'match-over';
    state.winner = state.scores[0] === state.scores[1] ? -1 : state.scores[0] > state.scores[1] ? 0 : 1;
    setMessage('Match complete', 'Press R or click to play again');
    audio.chime(state.winner === 0);
    if (state.winner === 0) { spawnConfetti(170); audio.cheer(); }
  } else {
    state.phase = 'end-summary';
    setMessage(`End ${state.end} complete`, 'Press Enter or click for the next end');
    audio.chime(result.team === 0);
    if (result.team === 0 && result.points >= 2) audio.cheer();
  }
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

function advance() {
  if (state.phase === 'title') { newMatch(); return; }
  if (state.phase === 'end-summary') {
    state.end++;
    state.hammer = state.nextHammer;
    startEnd();
    return;
  }
  if (state.phase === 'match-over') { newMatch(); }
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
  if (state.phase === 'title') {
    // Difficulty pills on the title screen (centres 440/640/840, y 478..522).
    const p = canvasPos(ev);
    if (p.y >= 472 && p.y <= 528) {
      const idx = [440, 640, 840].findIndex((cx) => Math.abs(p.x - cx) <= 92);
      if (idx >= 0) { state.difficulty = idx; return; }
    }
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
  if (key === 'Escape') { state.showHelp = false; return; }
  if (state.phase === 'title' && ['1', '2', '3'].includes(key)) {
    state.difficulty = Number(key) - 1;
    return;
  }
  if (key === 'r' && state.phase !== 'title') { newMatch(); return; }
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
// ?shot=title|aim|takeout|end|champion freezes a composed moment of a real match so
// screenshots are reproducible renders of this game's own code.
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
function setupShot(name) {
  state.frozen = true;
  document.body.classList.add('shot');
  // Match story so far: you took end 1 by two, Aurora answered in end 2,
  // end 3 is live at 2-2 with the hammer in your hand.
  state.scores = [2, 2];
  state.endScores = [[2, 0], [0, 2], null, null];
  state.end = 3;
  state.hammer = 0;
  state.difficulty = 1;
  state.stats = { shots: 11, inHouse: 8, takeouts: 2, button: 2, bestCm: 14 };
  if (name === 'title') {
    state.phase = 'title';
    state.scores = [0, 0];
    state.endScores = [null, null, null, null];
    state.end = 1;
    state.hammer = 1;
    place(1, HOUSE.x - 16, HOUSE.y - 24, 0.7);
    place(0, HOUSE.x + 36, HOUSE.y + 30, 2.2);
    place(1, HOG_X + 56, CENTER_Y - 62, 1.4);
    place(0, HOUSE.x - 92, HOUSE.y + 56, -0.5);
    place(0, HOUSE.x - 58, HOUSE.y - 78, 1.0);
    place(1, HOUSE.x + 84, HOUSE.y - 60, 2.9);
    brushArc(480, 404, 850, 326, -24);
    setMessage('Welcome to Frostline', 'Click or press Enter to start the match');
  } else if (name === 'aim' || name === 'start') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.thrown = [3, 4]; // last stone of the end, and it is yours: the hammer
    place(1, HOUSE.x - 18, HOUSE.y - 26, 0.7); // AI sitting near the button
    place(0, HOUSE.x + 34, HOUSE.y + 30, 2.2); // red in the 8-foot
    place(1, HOG_X + 58, CENTER_Y - 66, 1.4); // blue guard
    place(0, HOUSE.x - 96, HOUSE.y + 58, -0.5); // red on the edge
    place(1, HOUSE.x + 82, HOUSE.y - 64, 2.9); // blue in the 12-foot
    place(0, HOG_X + 30, CENTER_Y + 88, 1.1); // red guard low
    place(1, HOUSE.x - 124, HOUSE.y + 96, 0.2); // blue short of the house
    const mine = makeStone(0, HACK.x, HACK.y);
    mine.angle = 0.4;
    state.stones.push(mine);
    state.currentStone = mine;
    state.power = 46;
    state.spin = 1;
    state.aimAngle = -0.06; // aim wide, let the curl bend it onto the button
    brushArc(520, 402, 842, 322, -26);
    state.tracks.push([{ x: 300, y: 386 }, { x: 520, y: 398 }, { x: 720, y: 372 }, { x: 864, y: 330 }]);
    setMessage('Your stone 4 of 4 · hammer stone', 'Mouse aims · wheel/W S power · Q/E spin · click or Space to deliver');
    updatePreview();
  } else if (name === 'takeout' || name === 'play') {
    // The hammer takeout, frozen a heartbeat after contact: your red has
    // just smashed Aurora's shot stone out of the button.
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
    state.banner = { title: 'TAKEOUT!', sub: 'Aurora shot stone smashed out of the button', team: 0, born: 0.55 };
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
      state.endScores = [[2, 0], [0, 2], [2, 0], null];
      setMessage('End 3 complete', 'Press Enter or click for the next end');
    } else {
      state.phase = 'match-over';
      state.end = 4;
      state.endScores = [[2, 0], [0, 2], [2, 0], [1, 0]];
      state.scores = [5, 2];
      state.winner = 0;
      state.stats = { shots: 16, inHouse: 12, takeouts: 4, button: 3, bestCm: 9 };
      spawnConfetti(110);
      for (const cf of state.confetti) cf.y = rand() * H; // already falling in frame
      setMessage('Match complete', 'Press R or click to play again');
    }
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
      // The AI visibly settles its aim before delivering.
      const settle = Math.max(0, 1 - aiTimer / 1.15);
      state.aimAngle = aiPlan.angle + Math.sin(aiTimer * 9) * 0.012 * settle;
      updatePreview();
      if (aiTimer > 1.25) deliver();
    } else if (state.phase === 'slide') {
      updateSlide(dt);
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
  // A dressed sheet behind the title screen.
  state.scores = [0, 0];
  place(1, HOUSE.x - 16, HOUSE.y - 24, 0.7);
  place(0, HOUSE.x + 36, HOUSE.y + 30, 2.2);
  place(1, HOG_X + 56, CENTER_Y - 62, 1.4);
  place(0, HOUSE.x - 92, HOUSE.y + 56, -0.5);
  brushArc(480, 404, 850, 326, -24);
  setMessage('Welcome to Frostline', 'Click or press Enter to start the match');
}
requestAnimationFrame(frame);
