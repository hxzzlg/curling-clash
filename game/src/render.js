// All drawing for Frostline Curling: arena, pebbled ice, painted house,
// granite stones, brush trail, scoreboard and overlays. Pure canvas 2D,
// no images — every texture is generated here.
import {
  W, H, SHEET, CENTER_Y, HOUSE, HACK, HOG_X, BACK_X, STONE_R,
  TEAMS, STONES_PER_END, ENDS_PER_MATCH,
} from './config.js';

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
  ring(HOUSE.r12, 'rgba(38,102,180,0.78)');
  ring(HOUSE.r8, 'rgba(244,249,255,0.92)');
  ring(HOUSE.r4, 'rgba(206,44,54,0.82)');
  ring(HOUSE.button, 'rgba(244,249,255,0.95)');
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

  // Sponsor lettering on the boards.
  c.fillStyle = 'rgba(190,225,255,0.55)';
  c.font = `800 15px ${FONT}`;
  c.textAlign = 'center';
  for (const x of [300, 640, 980]) {
    c.fillText('F R O S T L I N E', x, SHEET.top - 4);
    c.fillText('F R O S T L I N E', x, SHEET.bottom + 16);
  }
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
  // Coloured top disc and handle, rotating with the stone's spin.
  c.save();
  c.translate(s.x, s.y);
  const disc = c.createRadialGradient(-3, -4, 2, 0, 0, 11);
  disc.addColorStop(0, team.light);
  disc.addColorStop(0.6, team.color);
  disc.addColorStop(1, team.dark);
  c.beginPath();
  c.arc(0, 0, 10.5, 0, Math.PI * 2);
  c.fillStyle = disc;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 1;
  c.stroke();
  c.rotate(s.angle);
  roundRect(c, -10, -3.4, 20, 6.8, 3.4);
  const hg = c.createLinearGradient(0, -3.4, 0, 3.4);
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

function drawBroom(c, stone, t) {
  const sp = Math.hypot(stone.vx, stone.vy);
  if (sp < 8) return;
  const ux = stone.vx / sp, uy = stone.vy / sp;
  const wiggle = Math.sin(t * 26) * 7;
  const bx = stone.x + ux * (STONE_R + 15) - uy * wiggle;
  const by = stone.y + uy * (STONE_R + 15) + ux * wiggle;
  const ang = Math.atan2(uy, ux);
  c.save();
  c.translate(bx, by);
  c.rotate(ang);
  // Handle angling up-right, held by an unseen sweeper.
  c.strokeStyle = '#7a4a21';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(46, -52);
  c.stroke();
  // Brush head with bristles.
  roundRect(c, -5, -17, 10, 34, 4);
  c.fillStyle = '#e8b23a';
  c.fill();
  c.strokeStyle = 'rgba(90,55,0,0.6)';
  c.lineWidth = 1.2;
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 1.4;
  for (let i = -14; i <= 14; i += 4) {
    c.beginPath();
    c.moveTo(-5, i);
    c.lineTo(-11 - Math.abs(Math.sin(t * 26 + i)) * 3, i + 2);
    c.stroke();
  }
  c.restore();
}

function drawAim(c, state, t) {
  const pts = state.preview;
  if (!pts || pts.length < 2) return;
  const team = TEAMS[state.turnTeam];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const fade = 1 - i / pts.length;
    c.beginPath();
    c.arc(p.x, p.y, 2.2 + fade * 2.4, 0, Math.PI * 2);
    c.fillStyle = team.color;
    c.globalAlpha = 0.18 + fade * 0.55;
    c.fill();
  }
  c.globalAlpha = 1;
  const end = pts[pts.length - 1];
  const pulse = 1 + Math.sin(t * 5) * 0.12;
  c.beginPath();
  c.arc(end.x, end.y, STONE_R * pulse, 0, Math.PI * 2);
  c.strokeStyle = team.color;
  c.lineWidth = 2.4;
  c.setLineDash([6, 5]);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.arc(end.x, end.y, 3, 0, Math.PI * 2);
  c.fillStyle = team.color;
  c.fill();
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
  // Logo, top-left.
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = `900 25px ${FONT}`;
  c.fillText('FROSTLINE', 24, 36);
  c.fillStyle = '#7fd8ff';
  c.font = `800 15px ${FONT}`;
  c.fillText('C U R L I N G', 25, 58);

  // Central scoreboard.
  panel(c, 372, 10, 536, 66, 16);
  const [a, b] = state.scores;
  const drawTeam = (team, score, cx, alignRight) => {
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
    c.fillText(team.name, cx + 6, 36);
    // Stones remaining pips.
    const thrown = state.thrown[team.id];
    for (let i = 0; i < STONES_PER_END; i++) {
      const px = cx - 30 + i * 20;
      c.beginPath();
      c.arc(px, 58, 6, 0, Math.PI * 2);
      if (i < STONES_PER_END - thrown) {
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
  drawTeam(TEAMS[0], a, 492, false);
  drawTeam(TEAMS[1], b, 788, true);
  // Big scores either side of the end indicator.
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = `900 36px ${FONT}`;
  c.fillText(String(a), 576, 52);
  c.fillText(String(b), 704, 52);
  c.fillStyle = '#7fd8ff';
  c.font = `800 13px ${FONT}`;
  c.fillText(`END ${Math.min(state.end, ENDS_PER_MATCH)} / ${ENDS_PER_MATCH}`, 640, 30);
  // Hammer chip under the end label.
  const hammer = TEAMS[state.hammer];
  roundRect(c, 596, 52, 88, 18, 9);
  c.fillStyle = hammer.color;
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = `800 11px ${FONT}`;
  c.fillText(`HAMMER · ${hammer.short}`, 640, 65);

  // Per-end table, top-right.
  panel(c, 1036, 10, 220, 66, 14);
  c.textAlign = 'center';
  c.fillStyle = '#7fd8ff';
  c.font = `800 11px ${FONT}`;
  c.fillText('ENDS', 1066, 28);
  for (let e = 0; e < ENDS_PER_MATCH; e++) {
    const x = 1106 + e * 34;
    c.fillStyle = e + 1 === state.end ? '#ffffff' : 'rgba(200,230,255,0.55)';
    c.font = `800 12px ${FONT}`;
    c.fillText(String(e + 1), x, 28);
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
  c.fillText('AI', 1048, 66);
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

  // Power meter with named zones.
  const px = 560, pw = 330, py = 664;
  c.fillStyle = 'rgba(200,230,255,0.8)';
  c.font = `800 11px ${FONT}`;
  c.fillText('POWER', px, py - 6);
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
  // Zone ticks: guard ~34, draw ~46, takeout ~80.
  c.fillStyle = 'rgba(220,240,255,0.85)';
  c.font = `700 10px ${FONT}`;
  c.textAlign = 'center';
  for (const [v, label] of [[34, 'GUARD'], [46, 'DRAW'], [80, 'TAKEOUT']]) {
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

  // Sweep indicator lights up while brushing.
  if (state.sweeping) {
    roundRect(c, 1108, 660, 96, 26, 13);
    c.fillStyle = '#e8b23a';
    c.fill();
    c.fillStyle = '#3a2703';
    c.font = `900 13px ${FONT}`;
    c.textAlign = 'center';
    c.fillText('SWEEP!', 1156, 678);
    c.textAlign = 'left';
  }
}

function drawOverlay(c, state, t) {
  if (state.phase === 'title') {
    c.fillStyle = 'rgba(6,18,34,0.62)';
    c.fillRect(0, 0, W, H);
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = `900 76px ${FONT}`;
    c.fillText('FROSTLINE', W / 2, 252);
    c.fillStyle = '#7fd8ff';
    c.font = `800 30px ${FONT}`;
    c.fillText('C U R L I N G', W / 2, 298);
    c.fillStyle = 'rgba(225,242,255,0.92)';
    c.font = `600 18px ${FONT}`;
    c.fillText(`${ENDS_PER_MATCH} ends · ${STONES_PER_END} stones each · closest to the button scores`, W / 2, 348);
    c.font = `600 16px ${FONT}`;
    c.fillStyle = 'rgba(200,230,255,0.85)';
    c.fillText('Mouse aims · wheel / W S sets power · Q / E sets spin · click or Space delivers', W / 2, 392);
    c.fillText('Hold mouse or Space while your stone slides to sweep: farther and straighter', W / 2, 420);
    const pulse = 0.75 + Math.sin(t * 3.4) * 0.25;
    c.globalAlpha = pulse;
    c.fillStyle = '#ffd23e';
    c.font = `900 24px ${FONT}`;
    c.fillText('CLICK OR PRESS ENTER TO PLAY', W / 2, 492);
    c.globalAlpha = 1;
    return;
  }
  if (state.phase === 'end-summary' || state.phase === 'match-over') {
    const r = state.lastResult;
    // Panel sits left of the house so the counting stones stay visible.
    panel(c, 296, 196, 480, state.phase === 'match-over' ? 300 : 258, 20);
    c.save();
    c.translate(-104, 0);
    c.textAlign = 'center';
    if (state.phase === 'match-over') {
      const winner = state.winner;
      c.fillStyle = '#7fd8ff';
      c.font = `800 16px ${FONT}`;
      c.fillText('MATCH RESULT', W / 2, 240);
      c.fillStyle = winner === -1 ? '#ffffff' : TEAMS[winner].light;
      c.font = `900 46px ${FONT}`;
      c.fillText(winner === -1 ? 'IT IS A DRAW' : winner === 0 ? 'YOU WIN!' : 'AURORA AI WINS', W / 2, 292);
      c.fillStyle = '#ffffff';
      c.font = `900 34px ${FONT}`;
      c.fillText(`${state.scores[0]} — ${state.scores[1]}`, W / 2, 344);
      c.fillStyle = 'rgba(200,230,255,0.85)';
      c.font = `600 16px ${FONT}`;
      c.fillText(winner === 0 ? 'The button was yours all match.' : 'The aurora keeps the trophy this time.', W / 2, 382);
      c.fillStyle = '#ffd23e';
      c.font = `900 19px ${FONT}`;
      c.fillText('PRESS R OR CLICK TO PLAY AGAIN', W / 2, 448);
    } else {
      c.fillStyle = '#7fd8ff';
      c.font = `800 16px ${FONT}`;
      c.fillText(`END ${state.end} COMPLETE`, W / 2, 240);
      c.fillStyle = r.team === -1 ? '#ffffff' : TEAMS[r.team].light;
      c.font = `900 40px ${FONT}`;
      c.fillText(
        r.team === -1 ? 'BLANK END' : `${TEAMS[r.team].name} SCORE${r.team === 0 ? '' : 'S'} ${r.points}`,
        W / 2, 290,
      );
      c.fillStyle = '#ffffff';
      c.font = `900 32px ${FONT}`;
      c.fillText(`${state.scores[0]} — ${state.scores[1]}`, W / 2, 340);
      c.fillStyle = 'rgba(200,230,255,0.85)';
      c.font = `600 15px ${FONT}`;
      const nextHammer = TEAMS[state.nextHammer];
      c.fillText(
        r.team === -1
          ? `Hammer stays with ${nextHammer.name}.`
          : `${nextHammer.name} take${state.nextHammer === 0 ? '' : 's'} the hammer next end.`,
        W / 2, 374,
      );
      c.fillStyle = '#ffd23e';
      c.font = `900 18px ${FONT}`;
      c.fillText('PRESS ENTER OR CLICK FOR THE NEXT END', W / 2, 420);
    }
    c.restore();
  }
}

export function render(c, state, t) {
  if (!iceCanvas) buildIce();
  c.drawImage(iceCanvas, 0, 0);

  // Stone tracks and the brush trail sit on the ice, under the stones.
  drawBrushTrail(c, state.brushTrail);
  c.strokeStyle = 'rgba(120,170,215,0.35)';
  c.lineWidth = 3;
  c.lineCap = 'round';
  for (const track of state.tracks) {
    if (track.length < 2) continue;
    c.beginPath();
    c.moveTo(track[0].x, track[0].y);
    for (const p of track) c.lineTo(p.x, p.y);
    c.stroke();
  }

  if (state.phase === 'aim' || state.phase === 'ai-aim') drawAim(c, state, t);

  const sorted = [...state.stones].filter((s) => !s.dead).sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(c, s, t, state.countingIds.has(s.id));

  if (state.sweeping && state.activeStone && !state.activeStone.dead) {
    drawBroom(c, state.activeStone, t);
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

  drawScoreboard(c, state);
  drawBottomBar(c, state);
  drawOverlay(c, state, t);
}
