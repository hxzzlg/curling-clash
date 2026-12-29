// Stone physics: sliding friction, curl from spin, elastic collisions,
// out-of-play removal, trajectory prediction and end scoring.
import {
  SHEET, HOUSE, HOG_X, BACK_X, STONE_R,
  FRICTION, SWEEP_FRICTION, SWEEP_CURL, RESTITUTION,
} from './config.js';

let nextId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: Math.random() * Math.PI * 2,
    moving: false, touched: false, thrown: false, dead: false,
  };
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

// Advance one stone by dt. `sweeping` is true while the brush is working
// the ice directly in front of this stone.
export function stepStone(s, dt, sweeping) {
  const sp = speedOf(s);
  if (sp <= 0) { s.moving = false; return; }
  const ux = s.vx / sp, uy = s.vy / sp;

  // Curl: lateral acceleration grows as the stone slows, the way a real
  // stone bites and bends late. Sweeping largely cancels it.
  const late = 0.5 + 1.05 * Math.max(0, 1 - sp / 520);
  const curl = s.spin * 12.5 * late * (sweeping ? SWEEP_CURL : 1);
  s.vx += -uy * curl * dt;
  s.vy += ux * curl * dt;

  // Friction opposes travel; sweeping melts a film of water under the
  // running band, so the stone keeps its pace.
  const decel = FRICTION * (sweeping ? SWEEP_FRICTION : 1);
  const ns = Math.max(0, speedOf(s) - decel * dt);
  if (ns <= 2.2) {
    s.vx = 0; s.vy = 0; s.moving = false;
  } else {
    const k = ns / speedOf(s);
    s.vx *= k; s.vy *= k;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.angle += s.spin * 1.5 * dt * Math.min(1, sp / 200);
}

// Equal-mass elastic collision with a little energy loss. Returns the
// impact strength (0 when the stones merely touch) for sound/particles.
export function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const min = STONE_R * 2;
  if (d2 >= min * min || d2 === 0) return 0;
  const d = Math.sqrt(d2);
  const nx = dx / d, ny = dy / d;
  // Separate the overlap so stones never interpenetrate.
  const push = (min - d) / 2 + 0.05;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const along = rvx * nx + rvy * ny;
  if (along >= 0) return 0;
  const impulse = -(1 + RESTITUTION) * along / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.moving = speedOf(a) > 2.2;
  b.moving = speedOf(b) > 2.2;
  a.touched = b.touched = true;
  // A struck stone picks up a whisper of the striker's rotation.
  b.spin += a.spin * 0.18;
  return Math.abs(along);
}

// Is this resting stone out of play and due for removal?
export function outOfPlay(s) {
  if (s.x - STONE_R > BACK_X) return 'through the house';
  if (s.y - STONE_R < SHEET.top || s.y + STONE_R > SHEET.bottom) return 'off the sheet';
  if (s.x + STONE_R < SHEET.left) return 'backwards';
  if (s.thrown && !s.touched && s.x + STONE_R < HOG_X) return 'hogged';
  return null;
}

// Simulate a delivery without collisions (stops at first contact) for the
// aim preview and for the AI's shot solver.
export function predict(x, y, vx, vy, spin, others) {
  const ghost = { x, y, vx, vy, spin, angle: 0, moving: true };
  const points = [{ x, y }];
  const dt = 1 / 60;
  let hit = null;
  for (let i = 0; i < 60 * 9; i++) {
    stepStone(ghost, dt, false);
    if (i % 4 === 0) points.push({ x: ghost.x, y: ghost.y });
    for (const o of others) {
      if (Math.hypot(o.x - ghost.x, o.y - ghost.y) < STONE_R * 2) { hit = o; break; }
    }
    if (hit || !ghost.moving) break;
    if (ghost.x > SHEET.right || ghost.y < SHEET.top - 30 || ghost.y > SHEET.bottom + 30) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, end: { x: ghost.x, y: ghost.y }, hit };
}

// Score an end: the team owning the stone nearest the button scores one
// point for each of its stones nearer than the opponent's best. Only
// stones touching the house count.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => !s.dead)
    .map((s) => ({ s, d: Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y) }))
    .filter((e) => e.d - STONE_R <= HOUSE.r12)
    .sort((a, b) => a.d - b.d);
  if (inHouse.length === 0) return { team: -1, points: 0, counting: [], ranked: inHouse };
  const best = inHouse[0].s.team;
  const counting = [];
  for (const e of inHouse) {
    if (e.s.team !== best) break;
    counting.push(e.s);
  }
  return { team: best, points: counting.length, counting, ranked: inHouse };
}
