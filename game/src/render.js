// All drawing: arena, crowd, sponsor boards, pebbled ice, house,
// stones, curlers, scoreboard, match centre and overlays. Pure canvas
// 2D, no images — every texture is generated here.
import {
  W, H, SHEET, CENTER_Y, HOUSE, HACK, HOG_X, BACK_X, STONE_R,
  TEAMS, STONES_PER_END, GAME_MODES, CHALLENGE_STONES,
  TITLE_LAYOUT, titleCardX,
} from './config.js';
import { scoreEnd } from './physics.js';
import { OPPONENTS, opponentAt } from './opponents.js';
import { ICE_CONDITIONS, iceConditionAt, powerGuideForIce, describeIce } from './ice.js';
import { summariseMatchStats, shotMapPoints, formatPercent } from './stats.js';
import { tournamentBracketLines, currentTournamentRound } from './tournament.js';
import { replayFrameAt, replayProgress } from './replay.js';

function currentModeOf(state) {
  return GAME_MODES[state.modeIndex];
}
function opponentOf(state) {
  return opponentAt(state.opponentIndex);
}
function wrapText(c, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (c.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else {
      line = trial;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  lines.forEach((l, i) => c.fillText(l, x, y + i * lineHeight));
  return lines.length;
}

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
let iceCanvas = null;

// Small deterministic RNG so the ice looks identical on every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildIce() {
  iceCanvas = document.createElement('canvas');
  iceCanvas.width = W;
  iceCanvas.height = H;
  const c = iceCanvas.getContext('2d');
  const rand = rng(20261228);

  // Arena backdrop: deep northern night.
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1626');
  bg.addColorStop(0.55, '#0d1f36');
  bg.addColorStop(1, '#081120');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  // Aurora ribbons drifting over the top of the arena.
  for (let band = 0; band < 3; band++) {
    c.beginPath();
    for (let x = -40; x <= W + 40; x += 16) {
      const y = 6 + band * 15 + Math.sin(x / 210 + band * 1.7) * 13 + Math.sin(x / 67 + band) * 4;
      if (x === -40) c.moveTo(x, y); else c.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 16) {
      const y = 34 + band * 15 + Math.sin(x / 210 + band * 1.7) * 13;
      c.lineTo(x, y);
    }
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, 90);
    g.addColorStop(0, band === 1 ? 'rgba(64,224,208,0.20)' : 'rgba(72,255,170,0.15)');
    g.addColorStop(1, 'rgba(72,255,170,0)');
    c.fillStyle = g;
    c.fill();
  }
  // Stars.
  c.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 130; i++) {
    const x = rand() * W, y = rand() * 84, r = rand() * 1.3 + 0.3;
    c.globalAlpha = 0.25 + rand() * 0.6;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;

  // Floodlight glow from the roof rigs in the top corners.
  for (const [fx, fy] of [[70, 34], [1210, 34], [640, -30]]) {
    const glow = c.createRadialGradient(fx, fy, 4, fx, fy, 240);
    glow.addColorStop(0, 'rgba(200,235,255,0.35)');
    glow.addColorStop(1, 'rgba(200,235,255,0)');
    c.fillStyle = glow;
    c.fillRect(fx - 240, fy - 240, 480, 480);
  }
  // Crowd in the stands: rows of heads behind the top boards and down
  // both side margins, in muted winter colours. The scoreboard panels
  // are drawn over the middle, so the crowd reads in the gaps.
  const crowdColors = ['#8fb6d9', '#c9a27a', '#7a9e7e', '#b57a7a', '#9a8fc9', '#d9c98f', '#6f87a8'];
  const drawCrowdHead = (x, y) => {
    c.fillStyle = crowdColors[Math.floor(rand() * crowdColors.length)];
    c.globalAlpha = 0.55 + rand() * 0.4;
    c.beginPath(); c.arc(x, y, 3.6, 0, Math.PI * 2); c.fill();
    c.fillRect(x - 4.4, y + 3.2, 8.8, 5);
  };
  for (let row = 0; row < 2; row++) {
    for (let x = 216 + row * 7; x < 1072; x += 15) {
      drawCrowdHead(x + (rand() - 0.5) * 4, 58 + row * 13 + (rand() - 0.5) * 3);
    }
  }
  for (const sideX of [15, 27, W - 27, W - 15]) {
    for (let y = 128; y < 612; y += 16) {
      drawCrowdHead(sideX + (rand() - 0.5) * 3, y + (rand() - 0.5) * 4);
    }
  }
  c.globalAlpha = 1;

  // Boards around the sheet.
  roundRect(c, SHEET.left - 18, SHEET.top - 18, SHEET.right - SHEET.left + 36, SHEET.bottom - SHEET.top + 36, 22);
  const board = c.createLinearGradient(0, SHEET.top - 18, 0, SHEET.bottom + 18);
  board.addColorStop(0, '#274b73');
  board.addColorStop(0.5, '#16324f');
  board.addColorStop(1, '#10263d');
  c.fillStyle = board;
  c.fill();
  c.strokeStyle = 'rgba(140,200,255,0.35)';
  c.lineWidth = 2;
  c.stroke();

  // The ice itself.
  const ice = c.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  ice.addColorStop(0, '#dceefb');
  ice.addColorStop(0.35, '#eef7fe');
  ice.addColorStop(0.7, '#d9ecfa');
  ice.addColorStop(1, '#e8f4fd');
  c.fillStyle = ice;
  c.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);

  // Pebbled texture: thousands of frozen droplets catching light.
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.left + rand() * (SHEET.right - SHEET.left);
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    const r = 0.6 + rand() * 1.5;
    c.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,225,0.35)';
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  // Faint skate/stone scratches along the sheet.
  c.strokeStyle = 'rgba(170,205,235,0.28)';
  c.lineWidth = 1;
  for (let i = 0; i < 90; i++) {
    const x = SHEET.left + rand() * (SHEET.right - SHEET.left);
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    const len = 24 + rand() * 130;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + len / 2, y + (rand() - 0.5) * 9, x + len, y + (rand() - 0.5) * 14);
    c.stroke();
  }
  // Diagonal sheen.
  const sheen = c.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  sheen.addColorStop(0.18, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.34, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.78, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.92, 'rgba(255,255,255,0)');
  c.fillStyle = sheen;
  c.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);

  // Mown lane stripes and arena light pools for depth.
  c.save();
  c.beginPath();
  c.rect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  c.clip();
  for (let i = 0; i < 12; i++) {
    if (i % 2 === 0) continue;
    c.fillStyle = 'rgba(120,175,230,0.07)';
    const wdt = (SHEET.right - SHEET.left) / 12;
    c.fillRect(SHEET.left + i * wdt, SHEET.top, wdt, SHEET.bottom - SHEET.top);
  }
  for (const [lx, ly, lr] of [[330, 250, 300], [700, 470, 340], [HOUSE.x, HOUSE.y, 300]]) {
    const pool = c.createRadialGradient(lx, ly, 10, lx, ly, lr);
    pool.addColorStop(0, 'rgba(255,255,255,0.34)');
    pool.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = pool;
    c.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
  }
  // Light beams slanting in from the roof rigs.
  for (const bx of [180, 640, 1100]) {
    const beam = c.createLinearGradient(bx, SHEET.top, bx + 190, SHEET.bottom);
    beam.addColorStop(0, 'rgba(190,230,255,0.13)');
    beam.addColorStop(1, 'rgba(190,230,255,0)');
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(bx - 26, SHEET.top);
    c.lineTo(bx + 26, SHEET.top);
    c.lineTo(bx + 250, SHEET.bottom);
    c.lineTo(bx + 60, SHEET.bottom);
    c.closePath();
    c.fill();
  }
  c.restore();

  // Painted centre-ice emblem under the surface, arena style.
  c.save();
  c.translate(452, CENTER_Y);
  c.strokeStyle = 'rgba(38,102,180,0.16)';
  c.lineWidth = 10;
  c.beginPath(); c.arc(0, 0, 118, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = 'rgba(206,44,54,0.13)';
  c.lineWidth = 5;
  c.beginPath(); c.arc(0, 0, 92, 0, Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(30,80,140,0.20)';
  c.font = `900 34px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('FROSTLINE', 0, -4);
  c.font = `800 17px ${FONT}`;
  c.fillStyle = 'rgba(30,80,140,0.17)';
  c.fillText('C U R L I N G   C L U B', 0, 26);
  c.restore();

  drawMarkings(c);
}

function drawMarkings(c) {
  const { left, right, top, bottom } = SHEET;
  c.save();
  c.beginPath();
  c.rect(left, top, right - left, bottom - top);
  c.clip();

  // Painted house rings, translucent so the pebble shows through.
  const ring = (r, color) => {
    c.beginPath();
    c.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  // Outer glow so the house pops as the target.
  const glow = c.createRadialGradient(HOUSE.x, HOUSE.y, HOUSE.r12 - 6, HOUSE.x, HOUSE.y, HOUSE.r12 + 34);
  glow.addColorStop(0, 'rgba(64,150,255,0.30)');
  glow.addColorStop(1, 'rgba(64,150,255,0)');
  c.fillStyle = glow;
  c.beginPath(); c.arc(HOUSE.x, HOUSE.y, HOUSE.r12 + 34, 0, Math.PI * 2); c.fill();
  const ringGrad = (r, inner, outer) => {
    const g = c.createRadialGradient(HOUSE.x - r * 0.35, HOUSE.y - r * 0.4, r * 0.1, HOUSE.x, HOUSE.y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ring(r, g);
  };
  ringGrad(HOUSE.r12, 'rgba(52,132,224,0.92)', 'rgba(18,72,150,0.94)');
  ringGrad(HOUSE.r8, 'rgba(255,255,255,0.96)', 'rgba(214,233,248,0.94)');
  ringGrad(HOUSE.r4, 'rgba(244,84,96,0.94)', 'rgba(178,24,42,0.95)');
  ringGrad(HOUSE.button, 'rgba(255,255,255,0.98)', 'rgba(220,238,252,0.96)');
  // Ring size labels, broadcast style.
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.font = `800 12px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('12 FT', HOUSE.x, HOUSE.y - HOUSE.r12 + 20);
  c.fillStyle = 'rgba(30,80,140,0.75)';
  c.fillText('8 FT', HOUSE.x, HOUSE.y - HOUSE.r8 + 18);
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fillText('4 FT', HOUSE.x, HOUSE.y - HOUSE.r4 + 16);
  for (const r of [HOUSE.r12, HOUSE.r8, HOUSE.r4, HOUSE.button]) {
    c.beginPath();
    c.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(20,50,90,0.35)';
    c.lineWidth = 1.5;
    c.stroke();
  }
  // Button cross.
  c.strokeStyle = 'rgba(20,50,90,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(HOUSE.x - 9, HOUSE.y); c.lineTo(HOUSE.x + 9, HOUSE.y);
  c.moveTo(HOUSE.x, HOUSE.y - 9); c.lineTo(HOUSE.x, HOUSE.y + 9);
  c.stroke();

  // Free guard zone shading between hog line and house front.
  c.fillStyle = 'rgba(255,196,0,0.055)';
  c.fillRect(HOG_X, top, HOUSE.x - HOUSE.r12 - HOG_X, bottom - top);
  c.fillStyle = 'rgba(138,109,0,0.55)';
  c.font = `800 10px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('FREE GUARD ZONE', (HOG_X + HOUSE.x - HOUSE.r12) / 2 + 26, bottom - 14);

  // Split-time markers down the sheet, as the timing crew paints them.
  c.strokeStyle = 'rgba(30,90,150,0.16)';
  c.lineWidth = 1.6;
  c.setLineDash([8, 8]);
  c.fillStyle = 'rgba(30,80,140,0.45)';
  c.font = `700 10px ${FONT}`;
  [360, 540, 720].forEach((x, i) => {
    c.beginPath(); c.moveTo(x, top + 10); c.lineTo(x, bottom - 10); c.stroke();
    c.fillText(`SPLIT ${i + 1}`, x, bottom - 14);
  });
  c.setLineDash([]);

  // Centre line and tee line.
  c.strokeStyle = 'rgba(206,44,54,0.55)';
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(left, CENTER_Y); c.lineTo(right, CENTER_Y); c.stroke();
  c.beginPath(); c.moveTo(HOUSE.x, top); c.lineTo(HOUSE.x, bottom); c.stroke();

  // Hog line (thick) and back line.
  c.fillStyle = 'rgba(206,44,54,0.75)';
  c.fillRect(HOG_X - 3, top, 6, bottom - top);
  c.fillStyle = 'rgba(30,70,120,0.65)';
  c.fillRect(BACK_X - 2, top, 4, bottom - top);
  c.fillStyle = 'rgba(30,70,120,0.8)';
  c.font = `700 13px ${FONT}`;
  c.textAlign = 'center';
  c.save();
  c.translate(HOG_X - 12, CENTER_Y);
  c.rotate(-Math.PI / 2);
  c.fillText('HOG LINE', 0, 0);
  c.restore();
  c.save();
  c.translate(BACK_X + 14, CENTER_Y);
  c.rotate(-Math.PI / 2);
  c.fillText('BACK LINE', 0, 0);
  c.restore();

  // Hack: the foothold the delivery starts from.
  c.fillStyle = '#274b73';
  roundRect(c, HACK.x - 34, CENTER_Y - 26, 14, 52, 5); c.fill();
  c.fillStyle = 'rgba(30,70,120,0.85)';
  c.font = `700 12px ${FONT}`;
  c.fillText('HACK', HACK.x - 27, CENTER_Y + 46);
  // Delivery lane guide dashes from hack toward the house.
  c.strokeStyle = 'rgba(30,90,150,0.30)';
  c.lineWidth = 2;
  c.setLineDash([3, 12]);
  c.beginPath();
  c.moveTo(HACK.x + 26, CENTER_Y);
  c.lineTo(HOUSE.x - HOUSE.r12 - 14, CENTER_Y);
  c.stroke();
  c.setLineDash([]);

  // Sheet edge lines.
  c.strokeStyle = 'rgba(30,70,120,0.7)';
  c.lineWidth = 3;
  c.strokeRect(left + 1.5, top + 1.5, right - left - 3, bottom - top - 3);
  c.restore();

  // Sponsor boards: coloured panels along both long sides of the sheet.
  const sponsors = [
    ['FROSTLINE', '#123a63', '#bfe9ff'],
    ['AURORA ARENA', '#0d4a4a', '#8ff5e2'],
    ['ICE COLD', '#5c4310', '#ffd23e'],
    ['NORDIC GRANITE', '#4a1f2b', '#ffb3c2'],
  ];
  const segW = (SHEET.right - SHEET.left) / sponsors.length;
  sponsors.forEach(([label, bg, fg], i) => {
    const x = SHEET.left + i * segW;
    c.fillStyle = bg;
    c.fillRect(x + 2, SHEET.top - 17, segW - 4, 15);
    c.fillRect(x + 2, SHEET.bottom + 2, segW - 4, 15);
    c.fillStyle = fg;
    c.font = `800 11.5px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(label, x + segW / 2, SHEET.top - 5.5);
    const [label2, , fg2] = sponsors[(i + 2) % sponsors.length];
    c.fillStyle = fg2;
    c.fillText(label2, x + segW / 2, SHEET.bottom + 13.5);
  });
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawStone(c, s, t, highlighted) {
  const team = TEAMS[s.team];
  // Soft shadow, offset down-right as if lit from the arena roof.
  c.beginPath();
  c.ellipse(s.x + 4, s.y + 6, STONE_R + 2, STONE_R - 3, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(15,45,80,0.30)';
  c.fill();
  if (highlighted) {
    const pulse = 3 + Math.sin(t * 4) * 1.6;
    c.beginPath();
    c.arc(s.x, s.y, STONE_R + 6 + pulse, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(255,196,0,0.95)';
    c.lineWidth = 3;
    c.stroke();
  }
  // Granite body.
  const g = c.createRadialGradient(s.x - 6, s.y - 7, 3, s.x, s.y, STONE_R + 1);
  g.addColorStop(0, '#f4f6f8');
  g.addColorStop(0.55, '#c9d1d9');
  g.addColorStop(0.85, '#8d99a6');
  g.addColorStop(1, '#67727f');
  c.beginPath();
  c.arc(s.x, s.y, STONE_R, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = 'rgba(40,55,70,0.65)';
  c.lineWidth = 1.4;
  c.stroke();
  // Granite speckle, fixed per stone.
  const rand = rng(s.id * 7919);
  c.fillStyle = 'rgba(70,85,100,0.5)';
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2, d = 4 + rand() * (STONE_R - 6);
    c.beginPath();
    c.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 0.9, 0, Math.PI * 2);
    c.fill();
  }
  // Running band groove.
  c.beginPath();
  c.arc(s.x, s.y, STONE_R - 3.5, 0, Math.PI * 2);
  c.strokeStyle = 'rgba(60,75,90,0.45)';
  c.lineWidth = 2;
  c.stroke();
  // Specular rim light from the roof rigs.
  c.beginPath();
  c.arc(s.x, s.y, STONE_R - 1.6, Math.PI * 1.05, Math.PI * 1.62);
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 2.2;
  c.stroke();
  // Coloured top disc and handle, rotating with the stone's spin.
  c.save();
  c.translate(s.x, s.y);
  const disc = c.createRadialGradient(-4, -5, 2, 0, 0, 13);
  disc.addColorStop(0, team.light);
  disc.addColorStop(0.6, team.color);
  disc.addColorStop(1, team.dark);
  c.beginPath();
  c.arc(0, 0, 12.5, 0, Math.PI * 2);
  c.fillStyle = disc;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 1;
  c.stroke();
  c.rotate(s.angle);
  roundRect(c, -12.5, -4.2, 25, 8.4, 4.2);
  const hg = c.createLinearGradient(0, -4.2, 0, 4.2);
  hg.addColorStop(0, team.light);
  hg.addColorStop(0.5, team.color);
  hg.addColorStop(1, team.dark);
  c.fillStyle = hg;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.4)';
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 2.6, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.9)';
  c.fill();
  c.restore();
}

function drawBrushTrail(c, trail) {
  // Melted, polished streaks: a blue-grey shadow lane with a bright core,
  // so the brush work reads clearly against the pale ice.
  for (const p of trail) {
    const a = Math.max(0, p.life);
    if (a <= 0.01) continue;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    c.fillStyle = `rgba(120,175,225,${a * 0.42})`;
    c.beginPath();
    c.ellipse(0, 2, 17, 7.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(255,255,255,${a * 0.75})`;
    c.beginPath();
    c.ellipse(0, -1, 15, 4.6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = `rgba(170,215,250,${a * 0.55})`;
    c.beginPath();
    c.ellipse(0, 7, 13, 3.2, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

// Stylised curler: thrower in the hack, skip at the far end, sweepers
// over their brushes. Small with soft shadows; sheet still reads top-down.
function drawCurler(c, x, y, teamId, pose, t, facing = 1) {
  const team = TEAMS[teamId];
  c.save();
  c.translate(x, y);
  c.scale(facing, 1);
  // Shadow.
  c.beginPath();
  c.ellipse(2, 24, 17, 5.5, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(15,45,80,0.32)';
  c.fill();
  const bob = pose === 'sweep' ? Math.sin(t * 26) * 1.6 : 0;
  c.lineCap = 'round';
  // Legs in dark trousers; the thrower trails one leg in the delivery
  // lunge, sweepers shuffle, the skip stands square.
  c.strokeStyle = '#22344a';
  c.lineWidth = 6;
  c.beginPath();
  if (pose === 'throw') {
    c.moveTo(0, 6); c.lineTo(12, 16); c.lineTo(13, 24); // bent front leg
    c.moveTo(0, 6); c.lineTo(-16, 14); c.lineTo(-27, 18); // trailing leg
  } else if (pose === 'sweep') {
    c.moveTo(0, 6 + bob); c.lineTo(8, 15); c.lineTo(9, 24);
    c.moveTo(0, 6 + bob); c.lineTo(-8, 15); c.lineTo(-11, 24);
  } else {
    c.moveTo(0, 6); c.lineTo(6, 24);
    c.moveTo(0, 6); c.lineTo(-6, 24);
  }
  c.stroke();
  // Shoes.
  c.fillStyle = '#101c2a';
  const feet = pose === 'throw' ? [[13, 24], [-27, 18]] : pose === 'sweep' ? [[9, 24], [-11, 24]] : [[6, 24], [-6, 24]];
  for (const [fx, fy] of feet) {
    c.beginPath(); c.ellipse(fx + 2, fy + 1, 5, 2.6, 0, 0, Math.PI * 2); c.fill();
  }
  // Torso in the team jacket, leaning into the pose.
  const lean = pose === 'throw' ? 0.5 : pose === 'sweep' ? 0.42 : 0.08;
  c.save();
  c.translate(0, 6 + bob);
  c.rotate(lean);
  const jacket = c.createLinearGradient(-8, -22, 8, 2);
  jacket.addColorStop(0, team.light);
  jacket.addColorStop(0.55, team.color);
  jacket.addColorStop(1, team.dark);
  roundRect(c, -8, -23, 16, 27, 7);
  c.fillStyle = jacket;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.4)';
  c.lineWidth = 1.2;
  c.stroke();
  // White chest stripe.
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.fillRect(-8, -12, 16, 3.4);
  c.restore();
  // Head with team cap.
  const headX = Math.sin(lean) * 24;
  const headY = 6 + bob - Math.cos(lean) * 27;
  c.beginPath(); c.arc(headX, headY, 7.2, 0, Math.PI * 2);
  c.fillStyle = '#f2c49b';
  c.fill();
  c.strokeStyle = 'rgba(90,55,25,0.5)';
  c.lineWidth = 1;
  c.stroke();
  c.beginPath(); c.arc(headX, headY - 1.6, 7.2, Math.PI * 1.02, Math.PI * 1.98);
  c.fillStyle = team.dark;
  c.fill();
  c.fillRect(headX + 2, headY - 4.6, 9, 2.8); // cap brim toward the house
  // Arms: thrower reaches for the handle, skip points the line,
  // sweepers grip the broom shaft.
  c.strokeStyle = team.dark;
  c.lineWidth = 5;
  c.beginPath();
  if (pose === 'throw') {
    c.moveTo(headX - 3, headY + 9);
    c.lineTo(24, 14);
  } else if (pose === 'skip') {
    c.moveTo(headX - 2, headY + 9);
    c.lineTo(22, headY + 4); // pointing at the target
    c.moveTo(headX - 4, headY + 10);
    c.lineTo(-9, 12); // other hand on the planted broom
  } else {
    c.moveTo(headX - 3, headY + 9 + bob);
    c.lineTo(16, 12 + bob);
    c.moveTo(headX - 6, headY + 11 + bob);
    c.lineTo(9, 17 + bob);
  }
  c.stroke();
  if (pose === 'skip') {
    // Planted broom beside the skip.
    c.strokeStyle = '#8a5a2b';
    c.lineWidth = 3.6;
    c.beginPath(); c.moveTo(-9, 12); c.lineTo(-12, 25); c.stroke();
    roundRect(c, -17, 23, 11, 6, 2.5);
    c.fillStyle = team.color;
    c.fill();
  }
  c.restore();
}

function drawThrowerAndSkip(c, state, t) {
  if (!['aim', 'ai-aim', 'slide'].includes(state.phase)) return;
  if (state.phase !== 'slide') {
    drawCurler(c, HACK.x - 52, HACK.y - 8, state.turnTeam, 'throw', t, 1);
  }
  // The skip watches from beyond the house, broom planted, calling line.
  drawCurler(c, HOUSE.x + 196, HOUSE.y - 74, state.turnTeam, 'skip', t, -1);
}

function drawBroom(c, stone, t, teamId) {
  const sp = Math.hypot(stone.vx, stone.vy);
  if (sp < 8) return;
  const ux = stone.vx / sp, uy = stone.vy / sp;
  const ang = Math.atan2(uy, ux);
  const team = TEAMS[teamId ?? stone.team];
  // A pair of sweepers works the ice, brushes either side of the line,
  // scrubbing in opposite phase like a real front end.
  for (const side of [-1, 1]) {
    const wiggle = Math.sin(t * 26 + (side > 0 ? Math.PI : 0)) * 8;
    const bx = stone.x + ux * (STONE_R + 17) - uy * (side * 15 + wiggle);
    const by = stone.y + uy * (STONE_R + 17) + ux * (side * 15 + wiggle);
    c.save();
    c.translate(bx, by);
    c.rotate(ang);
    c.strokeStyle = '#8a5a2b';
    c.lineWidth = 4.4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(58, side * -58);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(2, -1);
    c.lineTo(56, side * -57);
    c.stroke();
    roundRect(c, -6, -19, 12, 38, 5);
    const hg2 = c.createLinearGradient(-6, 0, 6, 0);
    hg2.addColorStop(0, team.light);
    hg2.addColorStop(0.5, team.color);
    hg2.addColorStop(1, team.dark);
    c.fillStyle = hg2;
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 1.2;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 1.5;
    for (let i = -15; i <= 15; i += 4) {
      c.beginPath();
      c.moveTo(-6, i);
      c.lineTo(-13 - Math.abs(Math.sin(t * 26 + i + side)) * 4, i + 2);
      c.stroke();
    }
    c.restore();
    // The sweeper holding this brush, leaning over the handle end.
    const hx = bx + Math.cos(ang) * 58 - Math.sin(ang) * side * -58;
    const hy = by + Math.sin(ang) * 58 + Math.cos(ang) * side * -58;
    drawCurler(c, hx, hy - 14, teamId ?? stone.team, 'sweep', t, ux >= 0 ? 1 : -1);
  }
}

function drawAim(c, state, t) {
  const pts = state.preview;
  if (!pts || pts.length < 2) return;
  const team = TEAMS[state.turnTeam];
  // Glowing flight line under the dots.
  c.save();
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) c.lineTo(p.x, p.y);
  c.strokeStyle = team.color;
  c.globalAlpha = 0.20;
  c.lineWidth = 9;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
  c.globalAlpha = 0.5;
  c.lineWidth = 2.4;
  c.stroke();
  c.restore();
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const fade = 1 - i / pts.length;
    c.beginPath();
    c.arc(p.x, p.y, 2.4 + fade * 2.8, 0, Math.PI * 2);
    c.fillStyle = i % 6 === 0 ? '#ffffff' : team.color;
    c.globalAlpha = 0.25 + fade * 0.65;
    c.fill();
  }
  c.globalAlpha = 1;
  const end = pts[pts.length - 1];
  const pulse = 1 + Math.sin(t * 5) * 0.10;
  // Ghost stone where it will come to rest (or make contact).
  c.beginPath();
  c.arc(end.x, end.y, STONE_R * pulse, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.38)';
  c.fill();
  c.strokeStyle = '#ffffff';
  c.lineWidth = 4.6;
  c.beginPath(); c.arc(end.x, end.y, STONE_R * pulse, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = '#e8a812';
  c.lineWidth = 2.8;
  c.setLineDash([7, 5]);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.arc(end.x, end.y, 3.4, 0, Math.PI * 2);
  c.fillStyle = team.color;
  c.fill();
  // Curl-direction arrow near the hack: which way the stone will bend.
  if (state.spin !== 0) {
    const dir = Math.sign(state.spin);
    const ax = 548;
    const ay = CENTER_Y + dir * 58;
    c.save();
    c.strokeStyle = '#e8a812';
    c.fillStyle = '#e8a812';
    c.lineWidth = 3.4;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(ax, ay - dir * 26, 26, dir > 0 ? Math.PI * 0.15 : -Math.PI * 0.85,
      dir > 0 ? Math.PI * 0.72 : -Math.PI * 0.28, dir < 0);
    c.stroke();
    const tipA = dir > 0 ? Math.PI * 0.72 : -Math.PI * 0.28;
    const tx = ax + Math.cos(tipA) * 26;
    const ty = ay - dir * 26 + Math.sin(tipA) * 26;
    c.beginPath();
    c.moveTo(tx + 9, ty + dir * 2);
    c.lineTo(tx - 4, ty - dir * 7);
    c.lineTo(tx - 5, ty + dir * 8);
    c.closePath();
    c.fill();
    c.font = `900 11px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(dir > 0 ? 'CURL DOWN' : 'CURL UP', ax + 4, ay + dir * 16);
    c.restore();
  }
}

function drawProjectionChip(c, state) {
  if (!state.preview || state.preview.length < 2) return;
  const end = state.preview[state.preview.length - 1];
  // Projected outcome chip: what this delivery is shaping up to be.
  const info = state.previewInfo;
  if (info) {
    const label = ['TAKEOUT', 'TAP-BACK', 'RAISE TAP'].includes(info.kind)
      ? `PROJECTED: ${info.kind}`
      : `PROJECTED: ${info.kind} · ${info.distCm} CM`;
    c.font = `900 14px ${FONT}`;
    const tw = c.measureText(label).width + 30;
    const cx = Math.max(96 + tw / 2, Math.min(W - 96 - tw / 2, end.x));
    const cy = Math.max(126, end.y - 118);
    roundRect(c, cx - tw / 2, cy - 17, tw, 34, 17);
    c.fillStyle = info.kind === 'TAKEOUT' ? 'rgba(178,24,42,0.94)' : 'rgba(9,28,50,0.92)';
    c.fill();
    c.strokeStyle = 'rgba(255,210,62,0.85)';
    c.lineWidth = 1.6;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.fillText(label, cx, cy + 5);
    // Leader line down to the ghost stone.
    c.strokeStyle = 'rgba(255,210,62,0.7)';
    c.lineWidth = 1.6;
    c.setLineDash([3, 4]);
    c.beginPath();
    c.moveTo(cx, cy + 17);
    c.lineTo(end.x, end.y - STONE_R - 4);
    c.stroke();
    c.setLineDash([]);
  }
}

function panel(c, x, y, w, h, r = 14) {
  roundRect(c, x, y, w, h, r);
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(16,38,64,0.94)');
  g.addColorStop(1, 'rgba(9,24,43,0.94)');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = 'rgba(130,195,255,0.4)';
  c.lineWidth = 1.4;
  c.stroke();
}

function drawScoreboard(c, state) {
  const mode = currentModeOf(state);
  const opponent = opponentOf(state);
  const challenge = mode.id === 'challenge';
  // Logo, top-left, with the live fixture underneath.
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = `900 25px ${FONT}`;
  c.fillText('FROSTLINE', 24, 36);
  c.fillStyle = '#7fd8ff';
  c.font = `800 15px ${FONT}`;
  c.fillText('C U R L I N G', 25, 58);
  c.fillStyle = '#ffd23e';
  c.font = `800 11px ${FONT}`;
  const fixture = challenge
    ? 'BUTTON CHALLENGE · 8 STONES'
    : mode.id === 'tournament'
      ? `${tournamentLabelOf(state)} · vs ${opponent.name}`
      : `vs ${opponent.name} · RATING ${opponent.rating}`;
  c.fillText(fixture, 25, 74);

  // Central scoreboard.
  panel(c, 372, 10, 536, 66, 16);
  const [a, b] = state.scores;
  const drawTeam = (team, label, score, cx, stonesLeft, pipTotal) => {
    c.textAlign = 'center';
    c.beginPath();
    c.arc(cx - 58, 30, 9, 0, Math.PI * 2);
    c.fillStyle = team.color;
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 1.4;
    c.stroke();
    c.fillStyle = '#dcefff';
    c.font = `800 16px ${FONT}`;
    c.fillText(label, cx + 6, 36);
    // Stones remaining pips.
    const spacing = pipTotal > 4 ? 14 : 20;
    const startX = cx - ((pipTotal - 1) * spacing) / 2;
    for (let i = 0; i < pipTotal; i++) {
      const px = startX + i * spacing;
      c.beginPath();
      c.arc(px, 58, pipTotal > 4 ? 4.6 : 6, 0, Math.PI * 2);
      if (i < stonesLeft) {
        c.fillStyle = team.color;
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.8)';
      } else {
        c.fillStyle = 'rgba(255,255,255,0.12)';
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.25)';
      }
      c.lineWidth = 1.2;
      c.stroke();
    }
  };
  if (challenge) {
    drawTeam(TEAMS[0], 'YOU', a, 492, CHALLENGE_STONES - state.thrown[0], CHALLENGE_STONES);
    drawTeam(TEAMS[1], 'TARGET', 20, 788, 0, 4);
  } else {
    drawTeam(TEAMS[0], 'YOU', a, 492, STONES_PER_END - state.thrown[0], STONES_PER_END);
    drawTeam(TEAMS[1], opponent.short, b, 788, STONES_PER_END - state.thrown[1], STONES_PER_END);
  }
  // Big scores either side of the end indicator.
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = `900 36px ${FONT}`;
  c.fillText(String(a), 576, 52);
  c.fillText(String(challenge ? 20 : b), 704, 52);
  c.fillStyle = '#7fd8ff';
  c.font = `800 13px ${FONT}`;
  const endLabel = challenge
    ? `STONE ${Math.min(state.thrown[0] + 1, CHALLENGE_STONES)} / ${CHALLENGE_STONES}`
    : state.end > state.baseEnds
      ? 'EXTRA END'
      : `END ${Math.min(state.end, state.baseEnds)} / ${state.baseEnds}`;
  c.fillText(endLabel, 640, 30);
  // Hammer chip under the end label.
  if (challenge) {
    roundRect(c, 592, 52, 96, 18, 9);
    c.fillStyle = '#e8b23a';
    c.fill();
    c.fillStyle = '#3a2703';
    c.font = `800 11px ${FONT}`;
    c.fillText(`${state.challengePoints} / 40 PTS`, 640, 65);
  } else {
    const hammer = TEAMS[state.hammer];
    roundRect(c, 592, 52, 96, 18, 9);
    c.fillStyle = hammer.color;
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = `800 11px ${FONT}`;
    c.fillText(`HAMMER · ${state.hammer === 0 ? 'YOU' : opponent.short}`, 640, 65);
  }

  // Per-end table, top-right (or the challenge target card).
  panel(c, 1036, 10, 220, 66, 14);
  if (challenge) {
    c.textAlign = 'center';
    c.fillStyle = '#7fd8ff';
    c.font = `800 11px ${FONT}`;
    c.fillText('RING POINTS', 1146, 28);
    c.fillStyle = '#ffffff';
    c.font = `800 13px ${FONT}`;
    c.fillText('BUTTON 5 · 4FT 3 · 8FT 2 · 12FT 1', 1146, 48);
    c.fillStyle = '#ffd23e';
    c.font = `800 12px ${FONT}`;
    c.fillText(`${CHALLENGE_STONES - state.thrown[0]} STONES LEFT`, 1146, 66);
    return;
  }
  const cols = Math.min(state.endsTotal, 5);
  const firstCol = Math.max(0, state.endsTotal - cols);
  c.textAlign = 'center';
  c.fillStyle = '#7fd8ff';
  c.font = `800 11px ${FONT}`;
  c.fillText('ENDS', 1066, 28);
  for (let i = 0; i < cols; i++) {
    const e = firstCol + i;
    const x = 1104 + i * (cols <= 3 ? 46 : 34);
    c.fillStyle = e + 1 === state.end ? '#ffffff' : 'rgba(200,230,255,0.55)';
    c.font = `800 12px ${FONT}`;
    c.fillText(e >= state.baseEnds ? 'X' : String(e + 1), x, 28);
    const row = state.endScores[e];
    c.font = `800 15px ${FONT}`;
    c.fillStyle = TEAMS[0].light;
    c.fillText(row ? String(row[0]) : '·', x, 48);
    c.fillStyle = TEAMS[1].light;
    c.fillText(row ? String(row[1]) : '·', x, 66);
  }
  c.textAlign = 'left';
  c.font = `800 11px ${FONT}`;
  c.fillStyle = TEAMS[0].light;
  c.fillText('YOU', 1048, 48);
  c.fillStyle = TEAMS[1].light;
  c.fillText(opponent.short, 1048, 66);
}

function tournamentLabelOf(state) {
  const round = currentTournamentRound(state.tournament);
  if (round) return `TOURNAMENT · ${round.name}`;
  if (state.tournament && state.tournament.champion) return 'TOURNAMENT · CHAMPION';
  return 'TOURNAMENT';
}

// Match-centre panel: win probability, lying score, coach call or
// commentary, graded shot log and ice report, on the empty left ice.
function drawMatchCentre(c, state, t) {
  if (!['aim', 'ai-aim', 'slide'].includes(state.phase)) return;
  const mode = currentModeOf(state);
  const opponent = opponentOf(state);
  const challenge = mode.id === 'challenge';
  const x = 76, y = 110, w = 292, h = 214;
  panel(c, x, y, w, h, 16);
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = `900 13px ${FONT}`;
  c.fillText('MATCH CENTRE', x + 16, y + 24);
  c.textAlign = 'right';
  c.fillStyle = '#ffd23e';
  c.font = `800 10.5px ${FONT}`;
  c.fillText(
    challenge ? 'BUTTON CHALLENGE' : mode.id === 'tournament' ? tournamentLabelOf(state) : 'QUICK MATCH',
    x + w - 14, y + 24,
  );
  c.textAlign = 'left';

  let cy = y + 42;
  if (challenge) {
    c.fillStyle = 'rgba(200,230,255,0.85)';
    c.font = `800 11px ${FONT}`;
    c.fillText('POINTS BANKED', x + 16, cy);
    c.textAlign = 'right';
    c.fillStyle = '#ffffff';
    c.font = `900 15px ${FONT}`;
    c.fillText(`${state.challengePoints} / 40`, x + w - 14, cy);
    c.textAlign = 'left';
    roundRect(c, x + 16, cy + 7, w - 32, 12, 6);
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.fill();
    roundRect(c, x + 16, cy + 7, (w - 32) * Math.min(1, state.challengePoints / 40), 12, 6);
    c.fillStyle = '#e8b23a';
    c.fill();
    cy += 34;
  } else if (state.winProbability !== null && state.winProbability !== undefined) {
    const pct = Math.round(state.winProbability * 100);
    c.fillStyle = 'rgba(200,230,255,0.85)';
    c.font = `800 11px ${FONT}`;
    c.fillText('WIN PROBABILITY', x + 16, cy);
    c.textAlign = 'right';
    c.fillStyle = '#ffffff';
    c.font = `900 13px ${FONT}`;
    c.fillText(`YOU ${pct}% — ${100 - pct}% ${opponent.short}`, x + w - 14, cy);
    c.textAlign = 'left';
    const barW = w - 32;
    roundRect(c, x + 16, cy + 7, barW, 12, 6);
    c.fillStyle = TEAMS[1].color;
    c.fill();
    c.save();
    roundRect(c, x + 16, cy + 7, barW, 12, 6);
    c.clip();
    c.fillStyle = TEAMS[0].color;
    c.fillRect(x + 16, cy + 7, barW * state.winProbability, 12);
    c.restore();
    cy += 34;
  }

  // Who is lying, and how the front of the house looks.
  const pos = state.position;
  c.font = `800 12px ${FONT}`;
  if (pos && pos.lyingTeam >= 0) {
    c.fillStyle = TEAMS[pos.lyingTeam].light;
    const who = pos.lyingTeam === 0 ? 'YOU' : opponent.short;
    c.fillText(
      `LYING: ${who} ${pos.lyingPoints} · shot stone ${pos.shotStoneCm} cm · guards ${pos.guardCount}`,
      x + 16, cy,
    );
  } else {
    c.fillStyle = 'rgba(200,230,255,0.8)';
    c.fillText('HOUSE EMPTY · first counter takes control', x + 16, cy);
  }
  cy += 12;

  // Coach call on your turn; commentary booth otherwise.
  roundRect(c, x + 14, cy, w - 28, 52, 10);
  c.fillStyle = 'rgba(255,255,255,0.07)';
  c.fill();
  c.strokeStyle = 'rgba(255,210,62,0.45)';
  c.lineWidth = 1.2;
  c.stroke();
  if (state.phase === 'aim' && state.coach) {
    c.fillStyle = '#ffd23e';
    c.font = `900 12.5px ${FONT}`;
    c.fillText(state.coach.headline.toUpperCase(), x + 24, cy + 19);
    c.fillStyle = 'rgba(230,244,255,0.95)';
    c.font = `600 11.5px ${FONT}`;
    wrapText(c, state.coach.detail, x + 24, cy + 36, w - 48, 14, 2);
  } else {
    const lines = state.commentaryFeed.latest(2);
    c.fillStyle = '#7fd8ff';
    c.font = `900 10.5px ${FONT}`;
    c.fillText('COMMENTARY', x + 24, cy + 16);
    c.fillStyle = 'rgba(230,244,255,0.95)';
    c.font = `italic 600 11.5px ${FONT}`;
    const text = lines.length ? lines[lines.length - 1].text : 'The booth is watching the ice.';
    wrapText(c, text, x + 24, cy + 32, w - 48, 14, 2);
  }
  cy += 62;

  // Recent shot log with grades.
  const log = state.shotLog.slice(-3);
  if (log.length) {
    log.forEach((entry, i) => {
      const ly = cy + i * 17;
      c.beginPath();
      c.arc(x + 22, ly - 4, 5, 0, Math.PI * 2);
      c.fillStyle = TEAMS[entry.team].color;
      c.fill();
      c.fillStyle = 'rgba(230,244,255,0.92)';
      c.font = `600 11.5px ${FONT}`;
      c.fillText(entry.label, x + 34, ly);
      c.textAlign = 'right';
      c.fillStyle = entry.grade === 'S' || entry.grade === 'A' ? '#ffd23e' : 'rgba(200,230,255,0.75)';
      c.font = `900 12px ${FONT}`;
      c.fillText(entry.grade, x + w - 18, ly);
      c.textAlign = 'left';
    });
    cy += log.length * 17 + 4;
  }

  // Ice report, or the sweep call while brushes are working.
  c.font = `700 10.5px ${FONT}`;
  if (state.sweeping) {
    c.fillStyle = '#ffd23e';
    c.fillText('SWEEPING — carry up, curl cut. Hold it!', x + 16, y + h - 12);
  } else {
    c.fillStyle = 'rgba(170,215,250,0.85)';
    const ice = iceConditionAt(state.iceIndex);
    c.fillText(describeIce(ice), x + 16, y + h - 12);
  }
}

function drawBottomBar(c, state) {
  panel(c, 56, 648, 1168, 60, 16);
  // Turn / message on the left.
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = `800 17px ${FONT}`;
  c.fillText(state.message, 80, 676);
  c.fillStyle = 'rgba(200,230,255,0.75)';
  c.font = `600 13px ${FONT}`;
  c.fillText(state.messageSub, 80, 696);

  // Power meter with named zones, ticked for the current ice.
  const px = 560, pw = 330, py = 664;
  c.fillStyle = 'rgba(200,230,255,0.8)';
  c.font = `800 11px ${FONT}`;
  c.fillText('POWER', px, py - 6);
  if (state.previewInfo && state.phase === 'aim') {
    c.fillStyle = 'rgba(170,215,250,0.9)';
    c.font = `700 10.5px ${FONT}`;
    const split = state.previewInfo.hogSplitSec
      ? ` · hog split ~${state.previewInfo.hogSplitSec.toFixed(1)}s`
      : '';
    c.fillText(`release ${state.previewInfo.releaseKmh.toFixed(1)} km/h${split}`, px + 52, py - 6);
  }
  c.fillStyle = '#ffffff';
  c.font = `900 17px ${FONT}`;
  c.textAlign = 'right';
  c.fillText(String(Math.round(state.power)), px + pw, py - 5);
  c.textAlign = 'left';
  roundRect(c, px, py, pw, 16, 8);
  const grad = c.createLinearGradient(px, 0, px + pw, 0);
  grad.addColorStop(0, '#3ecf8e');
  grad.addColorStop(0.45, '#ffd23e');
  grad.addColorStop(0.75, '#ff8a3e');
  grad.addColorStop(1, '#e5484d');
  c.fillStyle = 'rgba(255,255,255,0.14)';
  c.fill();
  c.save();
  roundRect(c, px, py, pw, 16, 8);
  c.clip();
  c.fillStyle = grad;
  c.fillRect(px, py, pw * state.power / 100, 16);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.lineWidth = 1.2;
  roundRect(c, px, py, pw, 16, 8);
  c.stroke();
  // Zone ticks move with the ice: keen ice needs less weight, heavy more.
  const guide = powerGuideForIce(iceConditionAt(state.iceIndex));
  c.fillStyle = 'rgba(220,240,255,0.85)';
  c.font = `700 10px ${FONT}`;
  c.textAlign = 'center';
  for (const [v, label] of [[guide.guard, 'GUARD'], [guide.draw, 'DRAW'], [guide.takeout, 'TAKEOUT']]) {
    const x = px + pw * v / 100;
    c.fillRect(x - 0.75, py - 3, 1.5, 22);
    c.fillText(label, x, py + 32);
  }
  c.textAlign = 'left';

  // Spin indicator: a dial from -2 (curl up) to +2 (curl down).
  const sx = 968, sy = 678;
  c.fillStyle = 'rgba(200,230,255,0.8)';
  c.font = `800 11px ${FONT}`;
  c.fillText('SPIN  Q / E', sx - 34, 658);
  c.beginPath();
  c.arc(sx, sy, 21, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.10)';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.stroke();
  const ang = -Math.PI / 2 + state.spin * 0.9;
  c.strokeStyle = '#ffd23e';
  c.lineWidth = 3.4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(sx + Math.cos(ang) * 16, sy + Math.sin(ang) * 16);
  c.stroke();
  c.beginPath();
  c.arc(sx, sy, 3.4, 0, Math.PI * 2);
  c.fillStyle = '#ffffff';
  c.fill();
  const spinLabel = state.spin === 0 ? 'straight' : state.spin > 0 ? `curl down ${state.spin}` : `curl up ${-state.spin}`;
  c.fillStyle = '#ffffff';
  c.font = `700 13px ${FONT}`;
  c.fillText(spinLabel, sx + 30, sy + 5);
  // Segmented spin pips -2..+2 under the label.
  for (let i = -2; i <= 2; i++) {
    const pxp = sx + 32 + (i + 2) * 15;
    roundRect(c, pxp, sy + 11, 11, 5, 2.5);
    c.fillStyle = i === state.spin ? '#ffd23e' : 'rgba(255,255,255,0.20)';
    c.fill();
  }

  // Live stone speed; the chip flashes gold while sweeping.
  if (state.phase === 'slide' && state.activeStone && !state.activeStone.dead) {
    const kmh = (Math.hypot(state.activeStone.vx, state.activeStone.vy) * 0.045).toFixed(1);
    roundRect(c, 1068, 654, 140, 40, 12);
    c.fillStyle = state.sweeping ? '#e8b23a' : 'rgba(255,255,255,0.10)';
    c.fill();
    c.strokeStyle = state.sweeping ? '#ffd23e' : 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.4;
    c.stroke();
    c.textAlign = 'center';
    c.fillStyle = state.sweeping ? '#3a2703' : '#ffffff';
    c.font = `900 16px ${FONT}`;
    c.fillText(state.sweeping ? `SWEEP! ${kmh}` : `${kmh} km/h`, 1138, 674);
    c.font = `800 9px ${FONT}`;
    c.fillStyle = state.sweeping ? 'rgba(58,39,3,0.8)' : 'rgba(200,230,255,0.7)';
    c.fillText('STONE SPEED', 1138, 688);
    c.textAlign = 'left';
  }
}

function drawHeroStone(c, x, y, r, teamId, angle) {
  const team = TEAMS[teamId];
  c.beginPath();
  c.ellipse(x + r * 0.14, y + r * 0.24, r * 1.02, r * 0.82, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.fill();
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.12, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, '#ccd6df');
  g.addColorStop(0.85, '#8d99a6');
  g.addColorStop(1, '#5d6875');
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(20,35,50,0.7)'; c.lineWidth = 2; c.stroke();
  const rand = rng(teamId * 104729 + 17);
  c.fillStyle = 'rgba(70,85,100,0.45)';
  for (let i = 0; i < 60; i++) {
    const a = rand() * Math.PI * 2, d = r * 0.25 + rand() * r * 0.68;
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + rand() * 2.2, 0, Math.PI * 2);
    c.fill();
  }
  c.beginPath(); c.arc(x, y, r * 0.82, 0, Math.PI * 2);
  c.strokeStyle = 'rgba(60,75,90,0.5)'; c.lineWidth = r * 0.07; c.stroke();
  c.beginPath(); c.arc(x, y, r * 0.94, Math.PI * 1.05, Math.PI * 1.6);
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = r * 0.06; c.stroke();
  const disc = c.createRadialGradient(x - r * 0.18, y - r * 0.2, 4, x, y, r * 0.66);
  disc.addColorStop(0, team.light);
  disc.addColorStop(0.6, team.color);
  disc.addColorStop(1, team.dark);
  c.beginPath(); c.arc(x, y, r * 0.64, 0, Math.PI * 2);
  c.fillStyle = disc; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 2; c.stroke();
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  roundRect(c, -r * 0.66, -r * 0.2, r * 1.32, r * 0.4, r * 0.2);
  const hg = c.createLinearGradient(0, -r * 0.2, 0, r * 0.2);
  hg.addColorStop(0, team.light);
  hg.addColorStop(0.5, team.color);
  hg.addColorStop(1, team.dark);
  c.fillStyle = hg; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.13, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.95)'; c.fill();
  c.restore();
}

function drawTrophy(c, x, y, scale) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  const gold = c.createLinearGradient(-34, -40, 34, 46);
  gold.addColorStop(0, '#ffe98a');
  gold.addColorStop(0.5, '#f5b921');
  gold.addColorStop(1, '#c47f08');
  c.fillStyle = gold;
  c.strokeStyle = 'rgba(120,70,0,0.65)';
  c.lineWidth = 2;
  // Handles.
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(side * 36, -18, 15, side > 0 ? -1.2 : Math.PI - 1.9, side > 0 ? 1.9 : Math.PI + 1.2, side < 0);
    c.lineWidth = 6;
    c.strokeStyle = '#e8a812';
    c.stroke();
  }
  // Cup.
  c.beginPath();
  c.moveTo(-34, -42);
  c.lineTo(34, -42);
  c.quadraticCurveTo(32, 6, 10, 18);
  c.lineTo(-10, 18);
  c.quadraticCurveTo(-32, 6, -34, -42);
  c.closePath();
  c.fillStyle = gold;
  c.fill();
  c.strokeStyle = 'rgba(120,70,0,0.65)';
  c.lineWidth = 2;
  c.stroke();
  // Stem and base.
  c.fillRect(-6, 18, 12, 14);
  roundRect(c, -24, 32, 48, 10, 3); c.fill(); c.stroke();
  // Star on the cup.
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const r = i % 2 === 0 ? 13 : 5.5;
    const px = Math.cos(a) * r, py = -16 + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill();
  c.restore();
}

function drawHouseCam(c, state, t) {
  if (!['aim', 'ai-aim', 'slide'].includes(state.phase)) return;
  const x = 76, y = 392, w = 300, h = 220;
  const lying = scoreEnd(state.stones.filter((st) => st !== state.currentStone));
  panel(c, x, y, w, h, 16);
  // Header: live bug + who is lying shot.
  c.beginPath(); c.arc(x + 22, y + 20, 5, 0, Math.PI * 2);
  c.fillStyle = '#e63946'; c.fill();
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = `900 13px ${FONT}`;
  c.fillText('BUTTON CAM ×1.6', x + 34, y + 25);
  c.textAlign = 'right';
  if (lying.team >= 0) {
    c.fillStyle = TEAMS[lying.team].light;
    c.font = `900 13px ${FONT}`;
    c.fillText(`LYING: ${lying.team === 0 ? 'YOU' : opponentOf(state).short} ${lying.points}`, x + w - 14, y + 25);
  } else {
    c.fillStyle = 'rgba(200,230,255,0.7)';
    c.font = `800 12px ${FONT}`;
    c.fillText('HOUSE EMPTY', x + w - 14, y + 25);
  }
  // Zoomed house, clipped to the inset.
  const ix = x + 12, iy = y + 36, iw = w - 24, ih = h - 48;
  c.save();
  roundRect(c, ix, iy, iw, ih, 10);
  c.clip();
  const iceG = c.createLinearGradient(ix, iy, ix + iw, iy + ih);
  iceG.addColorStop(0, '#e6f3fd');
  iceG.addColorStop(1, '#cfe7f8');
  c.fillStyle = iceG;
  c.fillRect(ix, iy, iw, ih);
  c.translate(ix + iw / 2, iy + ih / 2);
  c.scale(1.6, 1.6);
  c.translate(-HOUSE.x, -HOUSE.y);
  const ring = (r, color) => {
    c.beginPath(); c.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
    c.fillStyle = color; c.fill();
  };
  ring(HOUSE.r12, 'rgba(24,92,180,0.94)');
  ring(HOUSE.r8, 'rgba(248,252,255,0.97)');
  ring(HOUSE.r4, 'rgba(210,36,54,0.95)');
  ring(HOUSE.button, 'rgba(255,255,255,0.98)');
  c.strokeStyle = 'rgba(206,44,54,0.6)';
  c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(HOUSE.x - 170, HOUSE.y); c.lineTo(HOUSE.x + 170, HOUSE.y); c.stroke();
  c.beginPath(); c.moveTo(HOUSE.x, HOUSE.y - 120); c.lineTo(HOUSE.x, HOUSE.y + 120); c.stroke();
  const counting = new Set(lying.counting.map((st) => st.id));
  const sorted = [...state.stones].filter((st) => !st.dead && st !== state.currentStone)
    .sort((a, b) => a.y - b.y);
  for (const st of sorted) drawStone(c, st, t, counting.has(st.id));
  if (state.preview && state.preview.length > 1) {
    const end = state.preview[state.preview.length - 1];
    c.beginPath(); c.arc(end.x, end.y, STONE_R, 0, Math.PI * 2);
    c.strokeStyle = '#e8a812';
    c.lineWidth = 2.4;
    c.setLineDash([6, 5]);
    c.stroke();
    c.setLineDash([]);
  }
  c.restore();
  roundRect(c, ix, iy, iw, ih, 10);
  c.strokeStyle = lying.team === 0 ? 'rgba(255,210,62,0.8)' : 'rgba(130,195,255,0.45)';
  c.lineWidth = 1.6;
  c.stroke();
}

function drawBanner(c, state, t) {
  const b = state.banner;
  if (!b) return;
  const age = t - b.born;
  if (age < 0 || age > 2.4) return;
  const pop = age < 0.28 ? 0.7 + 0.3 * (1 - Math.pow(1 - age / 0.28, 3)) : 1;
  const alpha = age > 1.9 ? Math.max(0, (2.4 - age) / 0.5) : 1;
  c.save();
  c.globalAlpha = alpha;
  c.translate(W / 2, 152);
  c.scale(pop, pop);
  c.font = `900 46px ${FONT}`;
  const titleW = c.measureText(b.title).width;
  c.font = `700 15px ${FONT}`;
  const subW = c.measureText(b.sub).width;
  c.font = `900 46px ${FONT}`;
  const tw = Math.max(titleW, subW, 320) + 72;
  roundRect(c, -tw / 2, -42, tw, 88, 18);
  const g = c.createLinearGradient(0, -42, 0, 46);
  g.addColorStop(0, 'rgba(14,36,62,0.95)');
  g.addColorStop(1, 'rgba(8,20,38,0.95)');
  c.fillStyle = g; c.fill();
  c.strokeStyle = TEAMS[b.team].color;
  c.lineWidth = 2.6; c.stroke();
  c.textAlign = 'center';
  c.shadowColor = TEAMS[b.team].color;
  c.shadowBlur = 18;
  c.fillStyle = TEAMS[b.team].light;
  c.fillText(b.title, 0, 8);
  c.shadowBlur = 0;
  c.fillStyle = 'rgba(225,242,255,0.92)';
  c.font = `700 15px ${FONT}`;
  c.fillText(b.sub, 0, 32);
  c.restore();
}

function drawImpact(c, state) {
  const f = state.impactFlash;
  if (!f) return;
  c.save();
  c.translate(f.x, f.y);
  c.globalAlpha = Math.max(0, f.life);
  c.strokeStyle = '#ffd23e';
  c.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + 0.26;
    const r0 = 22, r1 = 36 + f.life * 30 + (i % 3) * 8;
    c.lineWidth = i % 2 === 0 ? 4 : 2.4;
    c.beginPath();
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    c.stroke();
  }
  c.beginPath();
  c.arc(0, 0, 26 + (1 - f.life) * 74, 0, Math.PI * 2);
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

function drawConfetti(c, state) {
  for (const cf of state.confetti) {
    c.save();
    c.translate(cf.x, cf.y);
    c.rotate(cf.rot);
    c.fillStyle = cf.color;
    c.globalAlpha = 0.92;
    c.fillRect(-cf.w / 2, -cf.h / 2, cf.w, cf.h);
    c.restore();
  }
  c.globalAlpha = 1;
}

function drawHelp(c, state) {
  if (!state.showHelp) return;
  c.fillStyle = 'rgba(4,12,24,0.72)';
  c.fillRect(0, 0, W, H);
  panel(c, 300, 76, 680, 568, 20);
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = `900 34px ${FONT}`;
  c.fillText('HOW TO PLAY', W / 2, 132);
  c.fillStyle = '#7fd8ff';
  c.font = `700 15px ${FONT}`;
  c.fillText('Quick match, tournament ladder or button challenge — closest to the button scores', W / 2, 160);
  const rows = [
    ['Aim', 'Mouse, or ← / → — the dotted line is the true path'],
    ['Power', 'Mouse wheel, or W / S — zone ticks follow the ice'],
    ['Spin', 'Q / E sets curl from −2 to +2; stones bend late'],
    ['Deliver', 'Click or Space'],
    ['Sweep', 'Hold mouse / Space while sliding: farther, straighter'],
    ['Coach', 'Match centre calls the percentage shot every turn'],
    ['Replay', 'V replays your last delivery in slow motion'],
    ['Title', 'T mode · 1–4 choose skip · I ice conditions'],
    ['Other', 'H help · M mute · R restart · tied matches: extra end'],
  ];
  c.textAlign = 'left';
  rows.forEach(([k, v], i) => {
    const y = 214 + i * 36;
    c.fillStyle = '#ffd23e';
    c.font = `900 16px ${FONT}`;
    c.fillText(k.toUpperCase(), 356, y);
    c.fillStyle = 'rgba(230,244,255,0.94)';
    c.font = `600 16px ${FONT}`;
    c.fillText(v, 496, y);
  });
  c.fillStyle = 'rgba(200,230,255,0.85)';
  c.font = `600 15px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('The hammer team throws last. Stones short of the hog line,', W / 2, 556);
  c.fillText('through the house or off the sheet are removed.', W / 2, 580);
  c.fillStyle = '#ffd23e';
  c.font = `900 16px ${FONT}`;
  c.fillText('PRESS H OR CLICK TO CLOSE', W / 2, 618);
}

function drawTitleCard(c, x, y, w, h, selected, dimmed) {
  c.save();
  if (dimmed) c.globalAlpha = 0.5;
  roundRect(c, x, y, w, h, 14);
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, selected ? 'rgba(58,44,10,0.92)' : 'rgba(16,44,74,0.88)');
  g.addColorStop(1, selected ? 'rgba(38,28,6,0.92)' : 'rgba(9,28,50,0.88)');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = selected ? '#ffd23e' : 'rgba(127,216,255,0.45)';
  c.lineWidth = selected ? 2.6 : 1.3;
  c.stroke();
  c.restore();
}

function drawTitleOverlay(c, state, t) {
  const shade = c.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(5,16,32,0.80)');
  shade.addColorStop(0.55, 'rgba(6,20,40,0.68)');
  shade.addColorStop(1, 'rgba(4,12,26,0.88)');
  c.fillStyle = shade;
  c.fillRect(0, 0, W, H);
  // Animated aurora ribbons.
  for (let band = 0; band < 3; band++) {
    c.beginPath();
    for (let x = -40; x <= W + 40; x += 18) {
      const y = 20 + band * 24 + Math.sin(x / 230 + t * 0.7 + band * 1.7) * 16
        + Math.sin(x / 71 - t * 0.4 + band) * 5;
      if (x === -40) c.moveTo(x, y); else c.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 18) {
      const y = 74 + band * 24 + Math.sin(x / 230 + t * 0.7 + band * 1.7) * 16;
      c.lineTo(x, y);
    }
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, band === 1 ? 'rgba(64,224,208,0.30)' : 'rgba(72,255,170,0.24)');
    g.addColorStop(1, 'rgba(72,255,170,0)');
    c.fillStyle = g;
    c.fill();
  }
  drawHeroStone(c, 88, 108, 50, 0, 0.5);
  drawHeroStone(c, 1204, 626, 44, 1, -0.7);

  c.textAlign = 'center';
  const titleGrad = c.createLinearGradient(0, 56, 0, 140);
  titleGrad.addColorStop(0, '#ffffff');
  titleGrad.addColorStop(0.65, '#bfe9ff');
  titleGrad.addColorStop(1, '#5ec8ff');
  c.shadowColor = 'rgba(64,180,255,0.75)';
  c.shadowBlur = 24;
  c.fillStyle = titleGrad;
  c.font = `900 82px ${FONT}`;
  c.fillText('FROSTLINE', W / 2, 134);
  c.shadowBlur = 0;
  c.fillStyle = '#ffd23e';
  c.font = `900 30px ${FONT}`;
  c.fillText('C U R L I N G', W / 2, 176);
  c.fillStyle = 'rgba(230,244,255,0.95)';
  c.font = `700 16.5px ${FONT}`;
  c.fillText('Out-draw, out-hit and out-sweep four AI skips at the Aurora Arena', W / 2, 206);

  // Mode cards.
  const modeRow = TITLE_LAYOUT.modeCards;
  GAME_MODES.forEach((mode, i) => {
    const x = titleCardX(modeRow, i);
    const selected = state.modeIndex === i;
    drawTitleCard(c, x, modeRow.y, modeRow.w, modeRow.h, selected, false);
    c.fillStyle = selected ? '#ffd23e' : '#ffffff';
    c.font = `900 19px ${FONT}`;
    c.fillText(mode.name, x + modeRow.w / 2, modeRow.y + 30);
    c.fillStyle = 'rgba(220,240,255,0.92)';
    c.font = `600 13px ${FONT}`;
    c.fillText(mode.tagline, x + modeRow.w / 2, modeRow.y + 52);
    c.fillStyle = selected ? '#ffe98a' : '#7fd8ff';
    c.font = `800 11px ${FONT}`;
    c.fillText(mode.meta, x + modeRow.w / 2, modeRow.y + 69);
  });
  c.fillStyle = 'rgba(190,220,245,0.8)';
  c.font = `700 11.5px ${FONT}`;
  c.fillText('MODE — CLICK A CARD OR PRESS T', W / 2, modeRow.y - 10);

  // Opponent cards with personality ratings.
  const oppRow = TITLE_LAYOUT.opponentCards;
  const challengeMode = currentModeOf(state).id === 'challenge';
  c.fillStyle = '#7fd8ff';
  c.font = `900 12px ${FONT}`;
  c.fillText(
    currentModeOf(state).id === 'tournament'
      ? 'TOURNAMENT LADDER — PIP, THEN AURORA AI, THEN SNIPER SOL'
      : 'CHOOSE YOUR SKIP — CLICK OR PRESS 1–4',
    W / 2, oppRow.y - 12,
  );
  OPPONENTS.forEach((opponent, i) => {
    const x = titleCardX(oppRow, i);
    const selected = state.opponentIndex === i && !challengeMode;
    drawTitleCard(c, x, oppRow.y, oppRow.w, oppRow.h, selected, challengeMode);
    c.save();
    if (challengeMode) c.globalAlpha = 0.55;
    // Avatar disc with initials.
    const disc = c.createRadialGradient(x + 34, oppRow.y + 26, 4, x + 38, oppRow.y + 30, 24);
    disc.addColorStop(0, TEAMS[1].light);
    disc.addColorStop(1, TEAMS[1].dark);
    c.beginPath(); c.arc(x + 38, oppRow.y + 30, 22, 0, Math.PI * 2);
    c.fillStyle = disc; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 1.4; c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `900 15px ${FONT}`;
    c.fillText(opponent.initials, x + 38, oppRow.y + 36);
    c.textAlign = 'left';
    c.fillStyle = selected ? '#ffd23e' : '#ffffff';
    c.font = `900 14.5px ${FONT}`;
    c.fillText(opponent.name, x + 68, oppRow.y + 26);
    c.fillStyle = '#7fd8ff';
    c.font = `800 11px ${FONT}`;
    c.fillText(`RATING ${opponent.rating}`, x + 68, oppRow.y + 43);
    c.fillStyle = 'rgba(220,240,255,0.9)';
    c.font = `600 11.5px ${FONT}`;
    c.textAlign = 'center';
    wrapText(c, opponent.style, x + oppRow.w / 2, oppRow.y + 62, oppRow.w - 22, 13, 1);
    // Personality bars: aggression vs guarding.
    const bar = (label, value, by) => {
      c.textAlign = 'left';
      c.fillStyle = 'rgba(200,230,255,0.8)';
      c.font = `800 9px ${FONT}`;
      c.fillText(label, x + 16, by + 3);
      roundRect(c, x + 58, by - 4, oppRow.w - 76, 7, 3.5);
      c.fillStyle = 'rgba(255,255,255,0.16)';
      c.fill();
      roundRect(c, x + 58, by - 4, (oppRow.w - 76) * value, 7, 3.5);
      c.fillStyle = label === 'HIT' ? '#ff8fa3' : '#7fd8ff';
      c.fill();
    };
    bar('HIT', opponent.aggression, oppRow.y + 76);
    bar('GUARD', opponent.guardBias, oppRow.y + 88);
    c.restore();
    c.textAlign = 'center';
  });

  // Ice condition pills.
  const iceRow = TITLE_LAYOUT.icePills;
  c.fillStyle = '#7fd8ff';
  c.font = `900 12px ${FONT}`;
  c.fillText('ICE CONDITIONS — CLICK OR PRESS I', W / 2, iceRow.y - 10);
  ICE_CONDITIONS.forEach((ice, i) => {
    const x = titleCardX(iceRow, i);
    const selected = state.iceIndex === i;
    roundRect(c, x, iceRow.y, iceRow.w, iceRow.h, 19);
    c.fillStyle = selected ? '#e8b23a' : 'rgba(16,44,74,0.88)';
    c.fill();
    c.strokeStyle = selected ? '#ffd23e' : 'rgba(127,216,255,0.5)';
    c.lineWidth = selected ? 2.4 : 1.3;
    c.stroke();
    c.fillStyle = selected ? '#3a2703' : '#dcefff';
    c.font = `900 14px ${FONT}`;
    c.fillText(`${ice.name} · ${ice.temperatureC.toFixed(1)}°C`, x + iceRow.w / 2, iceRow.y + 24);
  });
  c.fillStyle = 'rgba(210,235,255,0.92)';
  c.font = `600 13.5px ${FONT}`;
  c.fillText(iceConditionAt(state.iceIndex).tagline, W / 2, iceRow.y + iceRow.h + 24);

  const pulse = 0.72 + Math.sin(t * 3.4) * 0.28;
  c.globalAlpha = pulse;
  c.fillStyle = '#ffd23e';
  c.font = `900 24px ${FONT}`;
  c.fillText('CLICK OR PRESS ENTER TO PLAY', W / 2, 592);
  c.globalAlpha = 1;
  c.fillStyle = 'rgba(190,220,245,0.8)';
  c.font = `600 12.5px ${FONT}`;
  c.fillText(
    'Mouse aims · wheel power · Q/E spin · sweep with mouse/Space · coach, button cam, commentary & replay (V) · H help · M mute',
    W / 2, 620,
  );
}

function drawShotMap(c, state, cx, cy, radius) {
  const { points, offMap } = shotMapPoints(state.stats);
  c.save();
  c.beginPath(); c.arc(cx, cy, radius + 8, 0, Math.PI * 2);
  c.fillStyle = 'rgba(230,244,253,0.97)';
  c.fill();
  c.strokeStyle = 'rgba(130,195,255,0.5)';
  c.lineWidth = 1.4;
  c.stroke();
  const scale = radius / (HOUSE.r12 + 24);
  const ring = (r, color) => {
    c.beginPath(); c.arc(cx, cy, r * scale, 0, Math.PI * 2);
    c.fillStyle = color; c.fill();
  };
  ring(HOUSE.r12, 'rgba(24,92,180,0.94)');
  ring(HOUSE.r8, 'rgba(248,252,255,0.97)');
  ring(HOUSE.r4, 'rgba(210,36,54,0.95)');
  ring(HOUSE.button, 'rgba(255,255,255,0.98)');
  for (const point of points) {
    const px = cx + point.dx * scale;
    const py = cy + point.dy * scale;
    c.beginPath(); c.arc(px, py, 6.5, 0, Math.PI * 2);
    c.fillStyle = TEAMS[0].color;
    c.fill();
    c.strokeStyle = point.grade === 'S' ? '#ffd23e' : 'rgba(255,255,255,0.9)';
    c.lineWidth = point.grade === 'S' ? 2.6 : 1.4;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `900 8px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(point.grade, px, py + 2.8);
  }
  c.restore();
  c.textAlign = 'center';
  c.fillStyle = '#7fd8ff';
  c.font = `900 11px ${FONT}`;
  c.fillText(`SHOT MAP · YOUR FINISHES${offMap ? ` · ${offMap} OFF MAP` : ''}`, cx, cy + radius + 26);
}

function drawMatchOverOverlay(c, state, t) {
  const mode = currentModeOf(state);
  const opponent = opponentOf(state);
  const challenge = mode.id === 'challenge';
  const winner = state.winner;
  const summary = summariseMatchStats(state.stats);
  panel(c, 180, 92, 640, 520, 22);
  c.textAlign = 'center';
  if (winner === 0 && !challenge) drawTrophy(c, 500, 162, 0.92);
  if (challenge) drawTrophy(c, 500, 162, 0.92);

  // Match grade badge, top-right of the panel.
  const grade = challenge && state.challengeResult
    ? state.challengeResult.grade
    : summary.matchGrade;
  c.beginPath(); c.arc(748, 150, 34, 0, Math.PI * 2);
  c.fillStyle = 'rgba(58,44,10,0.95)';
  c.fill();
  c.strokeStyle = '#ffd23e';
  c.lineWidth = 2.6;
  c.stroke();
  c.fillStyle = '#ffd23e';
  c.font = `900 34px ${FONT}`;
  c.fillText(grade, 748, 163);
  c.font = `800 9.5px ${FONT}`;
  c.fillText('MATCH GRADE', 748, 196);

  c.fillStyle = '#7fd8ff';
  c.font = `900 14px ${FONT}`;
  const kicker = challenge
    ? 'BUTTON CHALLENGE COMPLETE'
    : state.tournamentOutcome === 'champion'
      ? 'TOURNAMENT CHAMPION OF THE AURORA ARENA'
      : state.tournamentOutcome === 'eliminated'
        ? 'TOURNAMENT RUN ENDED'
        : winner === 0
          ? 'CHAMPION OF THE AURORA ARENA'
          : 'MATCH RESULT';
  c.fillText(kicker, 500, 228);
  c.font = `900 46px ${FONT}`;
  c.shadowBlur = 18;
  if (challenge) {
    c.fillStyle = '#ff8fa3';
    c.shadowColor = TEAMS[0].color;
    c.fillText(state.challengeResult ? state.challengeResult.title : 'CHALLENGE DONE', 500, 274);
  } else {
    c.fillStyle = winner === 0 ? TEAMS[0].light : TEAMS[1].light;
    c.shadowColor = TEAMS[winner].color;
    c.fillText(winner === 0 ? 'YOU WIN!' : `${opponent.name} WINS`, 500, 274);
  }
  c.shadowBlur = 0;
  c.fillStyle = '#ffffff';
  c.font = `900 34px ${FONT}`;
  c.fillText(
    challenge ? `${state.challengePoints} / 40 PTS` : `${state.scores[0]} — ${state.scores[1]}`,
    500, 316,
  );

  // Performance tiles, left column.
  const tiles = [
    ['HOUSE ACCURACY', `${state.stats.inHouse}/${summary.shots} · ${formatPercent(summary.houseAccuracyPct)}`],
    ['DRAW SUCCESS', formatPercent(summary.drawPct)],
    ['TAKEOUTS', `${summary.takeouts} · ${formatPercent(summary.takeoutPct)}`],
    ['GUARD SUCCESS', formatPercent(summary.guardPct)],
    ['BUTTON STONES', String(summary.buttonStones)],
    ['CLOSEST / AVG', summary.closestCm === null ? '—' : `${summary.closestCm} / ${summary.averageDistanceCm} CM`],
  ];
  tiles.forEach(([label, value], i) => {
    const bx = 212 + (i % 2) * 168;
    const by = 338 + Math.floor(i / 2) * 62;
    roundRect(c, bx, by, 156, 52, 11);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();
    c.strokeStyle = 'rgba(130,195,255,0.35)';
    c.lineWidth = 1.2;
    c.stroke();
    c.fillStyle = '#7fd8ff';
    c.font = `900 10px ${FONT}`;
    c.fillText(label, bx + 78, by + 18);
    c.fillStyle = '#ffffff';
    c.font = `900 19px ${FONT}`;
    c.fillText(value, bx + 78, by + 42);
  });

  // Shot map, right column.
  drawShotMap(c, state, 684, 404, 82);

  // Tournament bracket strip, or end-by-end line for other modes.
  if (mode.id === 'tournament' && state.tournament) {
    const lines = tournamentBracketLines(state.tournament);
    c.font = `800 12.5px ${FONT}`;
    lines.forEach((line, i) => {
      const y = 534 + i * 19;
      c.textAlign = 'left';
      c.fillStyle = line.won === true ? '#8ff5c8' : line.won === false ? '#ff8fa3' : 'rgba(210,235,255,0.85)';
      c.fillText(line.text, 232, y);
      c.textAlign = 'right';
      c.fillText(line.status, 768, y);
    });
    c.textAlign = 'center';
  } else if (!challenge) {
    c.fillStyle = 'rgba(210,235,255,0.9)';
    c.font = `700 13px ${FONT}`;
    const endsLine = state.endScores
      .map((row, i) => (row ? `E${i + 1} ${row[0]}–${row[1]}` : null))
      .filter(Boolean)
      .join('   ·   ');
    c.fillText(endsLine, 500, 548);
  }

  c.fillStyle = '#ffd23e';
  c.font = `900 17px ${FONT}`;
  let prompt = 'PRESS R OR CLICK TO PLAY AGAIN · V FOR REPLAY';
  if (mode.id === 'tournament') {
    if (state.tournamentOutcome === 'advance') {
      const next = currentTournamentRound(state.tournament);
      prompt = `PRESS ENTER FOR THE ${next ? next.name : 'NEXT ROUND'} · V FOR REPLAY`;
    } else {
      prompt = 'PRESS ENTER TO RETURN TO THE TITLE · V FOR REPLAY';
    }
  }
  c.fillText(prompt, 500, 598);
}

function drawEndSummaryOverlay(c, state, t) {
  const r = state.lastResult;
  const opponent = opponentOf(state);
  panel(c, 270, 168, 500, 344, 20);
  c.textAlign = 'center';
  c.fillStyle = '#7fd8ff';
  c.font = `900 16px ${FONT}`;
  c.fillText(
    state.end > state.baseEnds || state.extraEnd && state.end >= state.baseEnds
      ? `END ${state.end} COMPLETE`
      : `END ${state.end} COMPLETE`,
    520, 216,
  );
  c.fillStyle = !r || r.team === -1 ? '#ffffff' : TEAMS[r.team].light;
  c.font = `900 42px ${FONT}`;
  c.fillText(
    !r || r.team === -1
      ? 'BLANK END'
      : r.team === 0
        ? `YOU SCORE ${r.points}`
        : `${opponent.short} SCORES ${r.points}`,
    520, 268,
  );
  c.fillStyle = '#ffffff';
  c.font = `900 34px ${FONT}`;
  c.fillText(`${state.scores[0]} — ${state.scores[1]}`, 520, 316);
  c.fillStyle = 'rgba(210,235,255,0.92)';
  c.font = `600 14.5px ${FONT}`;
  let y = 350;
  if (r && r.counting.length > 0) {
    const dists = r.ranked.slice(0, r.counting.length)
      .map((e) => `${Math.round(e.d * 1.22)} cm`).join(' · ');
    c.fillText(`Counting stones: ${dists} from the button`, 520, y);
    y += 26;
  }
  const tied = state.scores[0] === state.scores[1];
  if (state.extraEnd && tied && state.end >= state.baseEnds) {
    c.fillStyle = '#ffd23e';
    c.font = `900 16px ${FONT}`;
    c.fillText('TIED — EXTRA END, WINNER TAKES THE MATCH', 520, y);
    y += 26;
  } else {
    c.fillText(
      !r || r.team === -1
        ? `Hammer stays with ${state.nextHammer === 0 ? 'YOU' : opponent.name}.`
        : `${state.nextHammer === 0 ? 'YOU take' : `${opponent.name} takes`} the hammer next end.`,
      520, y,
    );
    y += 26;
  }
  if (state.winProbability !== null && state.winProbability !== undefined) {
    const pct = Math.round(state.winProbability * 100);
    c.fillStyle = 'rgba(170,215,250,0.95)';
    c.font = `800 13px ${FONT}`;
    c.fillText(`WIN PROBABILITY — YOU ${pct}% · ${opponent.short} ${100 - pct}%`, 520, y);
    y += 24;
  }
  const lines = state.commentaryFeed.latest(1);
  if (lines.length) {
    c.fillStyle = 'rgba(230,244,255,0.9)';
    c.font = `italic 600 13.5px ${FONT}`;
    wrapText(c, lines[0].text, 520, y, 440, 17, 2);
  }
  c.fillStyle = '#ffd23e';
  c.font = `900 17px ${FONT}`;
  c.fillText(
    state.extraEnd && tied ? 'PRESS ENTER FOR THE EXTRA END' : 'PRESS ENTER OR CLICK FOR THE NEXT END',
    520, 486,
  );
}

function drawOverlay(c, state, t) {
  if (state.phase === 'title') {
    drawTitleOverlay(c, state, t);
  } else if (state.phase === 'match-over') {
    drawMatchOverOverlay(c, state, t);
  } else if (state.phase === 'end-summary') {
    drawEndSummaryOverlay(c, state, t);
  }
}

function drawReplayBug(c, state) {
  if (state.phase !== 'replay' || !state.replayPlayer) return;
  const label = `REPLAY · ${state.replayPlayer.recording.label}`;
  c.font = `900 14px ${FONT}`;
  const tw = c.measureText(label).width + 64;
  roundRect(c, W / 2 - tw / 2, 88, tw, 36, 18);
  c.fillStyle = 'rgba(9,28,50,0.94)';
  c.fill();
  c.strokeStyle = '#ffd23e';
  c.lineWidth = 1.8;
  c.stroke();
  c.beginPath(); c.arc(W / 2 - tw / 2 + 22, 106, 6, 0, Math.PI * 2);
  c.fillStyle = '#e63946';
  c.fill();
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.fillText(label, W / 2 + 12, 111);
  // Progress bar along the bottom of the sheet.
  roundRect(c, 340, 632, 600, 7, 3.5);
  c.fillStyle = 'rgba(255,255,255,0.25)';
  c.fill();
  roundRect(c, 340, 632, 600 * replayProgress(state.replayPlayer), 7, 3.5);
  c.fillStyle = '#ffd23e';
  c.fill();
  c.fillStyle = 'rgba(230,244,255,0.9)';
  c.font = `700 12px ${FONT}`;
  c.fillText('CLICK OR PRESS V TO EXIT REPLAY', W / 2, 624);
}

export function render(c, state, t) {
  if (!iceCanvas) buildIce();
  c.drawImage(iceCanvas, 0, 0);
  const replaying = state.phase === 'replay' && state.replayPlayer;

  // Stone tracks and the brush trail sit on the ice, under the stones.
  drawBrushTrail(c, state.brushTrail);
  c.strokeStyle = 'rgba(110,165,215,0.40)';
  c.lineWidth = 3.4;
  c.lineCap = 'round';
  for (const track of state.tracks) {
    if (track.length < 2) continue;
    c.beginPath();
    c.moveTo(track[0].x, track[0].y);
    for (const p of track) c.lineTo(p.x, p.y);
    c.stroke();
  }

  if (state.phase === 'aim' || state.phase === 'ai-aim') drawAim(c, state, t);
  drawThrowerAndSkip(c, state, t);

  if (replaying) {
    // Ghost stones from the recording, over a dimmed live sheet.
    c.fillStyle = 'rgba(6,18,36,0.28)';
    c.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
    const ghosts = replayFrameAt(state.replayPlayer.recording, state.replayPlayer.time)
      .map((g) => ({ ...g, dead: false }))
      .sort((a, b) => a.y - b.y);
    for (const ghost of ghosts) drawStone(c, ghost, t, false);
  } else {
    // Gold rings mark the stones currently counting, live during play.
    const lying = scoreEnd(state.stones.filter((st) => st !== state.currentStone));
    const highlight = new Set([...state.countingIds, ...lying.counting.map((st) => st.id)]);
    const sorted = [...state.stones].filter((st) => !st.dead).sort((a, b) => a.y - b.y);
    for (const st of sorted) drawStone(c, st, t, highlight.has(st.id));
    if (state.phase === 'aim' || state.phase === 'ai-aim') drawProjectionChip(c, state);
    drawImpact(c, state);
    if (state.sweeping && state.activeStone && !state.activeStone.dead) {
      drawBroom(c, state.activeStone, t, state.turnTeam);
    }
  }

  // Ice spray particles.
  for (const p of state.particles) {
    c.globalAlpha = Math.max(0, p.life);
    c.beginPath();
    c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();
  }
  c.globalAlpha = 1;

  if (!replaying) {
    drawHouseCam(c, state, t);
    drawMatchCentre(c, state, t);
  }
  if (state.phase !== 'title') {
    drawScoreboard(c, state);
    drawBottomBar(c, state);
  }
  if (!replaying) drawBanner(c, state, t);
  drawOverlay(c, state, t);
  drawReplayBug(c, state);
  drawConfetti(c, state);
  drawHelp(c, state);
}
