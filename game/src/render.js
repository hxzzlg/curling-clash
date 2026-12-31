// All drawing for Frostline Curling: arena, pebbled ice, painted house,
// granite stones, brush trail, scoreboard and overlays. Pure canvas 2D,
// no images — every texture is generated here.
import {
  W, H, SHEET, CENTER_Y, HOUSE, HACK, HOG_X, BACK_X, STONE_R,
  TEAMS, STONES_PER_END, ENDS_PER_MATCH,
} from './config.js';
import { scoreEnd } from './physics.js';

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
  const ads = [['F R O S T L I N E', 'rgba(190,225,255,0.60)'],
    ['A U R O R A   A R E N A', 'rgba(127,216,255,0.55)'],
    ['I C E   C O L D', 'rgba(255,210,62,0.50)']];
  [300, 640, 980].forEach((x, i) => {
    c.fillStyle = ads[i][1];
    c.fillText(ads[i][0], x, SHEET.top - 4);
    c.fillStyle = ads[(i + 1) % 3][1];
    c.fillText(ads[(i + 1) % 3][0], x, SHEET.bottom + 16);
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
  // Logo, top-left.
  c.textAlign = 'left';
  c.fillStyle = '#ffffff';
  c.font = `900 25px ${FONT}`;
  c.fillText('FROSTLINE', 24, 36);
  c.fillStyle = '#7fd8ff';
  c.font = `800 15px ${FONT}`;
  c.fillText('C U R L I N G', 25, 58);
  c.fillStyle = '#ffd23e';
  c.font = `800 11px ${FONT}`;
  c.fillText(`vs AURORA AI · ${['ROOKIE', 'CLUB', 'CHAMPION'][state.difficulty]}`, 25, 74);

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
    c.fillText(`LYING: ${TEAMS[lying.team].short} ${lying.points}`, x + w - 14, y + 25);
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
  const tw = Math.max(c.measureText(b.title).width, 320) + 72;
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
  panel(c, 320, 92, 640, 536, 20);
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = `900 34px ${FONT}`;
  c.fillText('HOW TO PLAY', W / 2, 148);
  c.fillStyle = '#7fd8ff';
  c.font = `700 15px ${FONT}`;
  c.fillText('Four ends · four stones each · closest to the button scores', W / 2, 176);
  const rows = [
    ['Aim', 'Mouse, or ← / →'],
    ['Power', 'Mouse wheel, or W / S — guard ≈34, draw ≈46, takeout 80+'],
    ['Spin', 'Q / E sets curl from −2 to +2; stones bend late'],
    ['Deliver', 'Click or Space'],
    ['Sweep', 'Hold mouse / Space while sliding: farther, straighter'],
    ['Difficulty', '1 / 2 / 3 on the title screen'],
    ['Other', 'H help · M mute · R restart match'],
  ];
  c.textAlign = 'left';
  rows.forEach(([k, v], i) => {
    const y = 222 + i * 40;
    c.fillStyle = '#ffd23e';
    c.font = `900 16px ${FONT}`;
    c.fillText(k.toUpperCase(), 380, y);
    c.fillStyle = 'rgba(230,244,255,0.94)';
    c.font = `600 16px ${FONT}`;
    c.fillText(v, 520, y);
  });
  c.fillStyle = 'rgba(200,230,255,0.85)';
  c.font = `600 15px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('The hammer team throws last. Stones short of the hog line,', W / 2, 522);
  c.fillText('through the house or off the sheet are removed.', W / 2, 546);
  c.fillStyle = '#ffd23e';
  c.font = `900 16px ${FONT}`;
  c.fillText('PRESS H OR CLICK TO CLOSE', W / 2, 592);
}

function drawOverlay(c, state, t) {
  if (state.phase === 'title') {
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(5,16,32,0.78)');
    shade.addColorStop(0.55, 'rgba(6,20,40,0.66)');
    shade.addColorStop(1, 'rgba(4,12,26,0.86)');
    c.fillStyle = shade;
    c.fillRect(0, 0, W, H);
    // Animated aurora ribbons.
    for (let band = 0; band < 3; band++) {
      c.beginPath();
      for (let x = -40; x <= W + 40; x += 18) {
        const y = 26 + band * 26 + Math.sin(x / 230 + t * 0.7 + band * 1.7) * 18
          + Math.sin(x / 71 - t * 0.4 + band) * 5;
        if (x === -40) c.moveTo(x, y); else c.lineTo(x, y);
      }
      for (let x = W + 40; x >= -40; x -= 18) {
        const y = 84 + band * 26 + Math.sin(x / 230 + t * 0.7 + band * 1.7) * 18;
        c.lineTo(x, y);
      }
      c.closePath();
      const g = c.createLinearGradient(0, 0, 0, 170);
      g.addColorStop(0, band === 1 ? 'rgba(64,224,208,0.30)' : 'rgba(72,255,170,0.24)');
      g.addColorStop(1, 'rgba(72,255,170,0)');
      c.fillStyle = g;
      c.fill();
    }
    // Hero stones framing the title.
    drawHeroStone(c, 118, 548, 96, 0, 0.5);
    drawHeroStone(c, 1172, 142, 78, 1, -0.7);
    drawHeroStone(c, 1128, 612, 44, 0, 2.1);
    c.textAlign = 'center';
    const titleGrad = c.createLinearGradient(0, 120, 0, 215);
    titleGrad.addColorStop(0, '#ffffff');
    titleGrad.addColorStop(0.65, '#bfe9ff');
    titleGrad.addColorStop(1, '#5ec8ff');
    c.shadowColor = 'rgba(64,180,255,0.75)';
    c.shadowBlur = 26;
    c.fillStyle = titleGrad;
    c.font = `900 98px ${FONT}`;
    c.fillText('FROSTLINE', W / 2, 208);
    c.shadowBlur = 0;
    c.fillStyle = '#ffd23e';
    c.font = `900 34px ${FONT}`;
    c.fillText('C U R L I N G', W / 2, 256);
    c.fillStyle = 'rgba(230,244,255,0.95)';
    c.font = `700 18px ${FONT}`;
    c.fillText('Out-draw, out-hit and out-sweep Aurora AI over four ends', W / 2, 294);
    // Feature chips.
    const chips = ['AI OPPONENT', 'SPIN & CURL', 'SWEEP THE ICE', 'BUTTON CAM', 'SHOT PROJECTION'];
    c.font = `900 13px ${FONT}`;
    const widths = chips.map((label) => c.measureText(label).width + 34);
    let chipX = W / 2 - (widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 12) / 2;
    chips.forEach((label, i) => {
      roundRect(c, chipX, 316, widths[i], 34, 17);
      c.fillStyle = 'rgba(16,44,74,0.88)';
      c.fill();
      c.strokeStyle = 'rgba(127,216,255,0.55)';
      c.lineWidth = 1.4;
      c.stroke();
      c.fillStyle = '#cfeeff';
      c.fillText(label, chipX + widths[i] / 2, 338);
      chipX += widths[i] + 12;
    });
    c.fillStyle = 'rgba(210,235,255,0.92)';
    c.font = `600 16px ${FONT}`;
    c.fillText('Mouse aims · wheel / W S power · Q / E spin · click or Space delivers', W / 2, 392);
    c.fillText('Hold mouse or Space while your stone slides to sweep: farther and straighter', W / 2, 418);
    // Difficulty selector.
    c.fillStyle = '#7fd8ff';
    c.font = `900 13px ${FONT}`;
    c.fillText('AURORA AI DIFFICULTY — CLICK OR PRESS 1 / 2 / 3', W / 2, 460);
    ['ROOKIE', 'CLUB', 'CHAMPION'].forEach((label, i) => {
      const cx = 440 + i * 200;
      const selected = state.difficulty === i;
      roundRect(c, cx - 92, 478, 184, 44, 22);
      c.fillStyle = selected ? '#e8b23a' : 'rgba(16,44,74,0.88)';
      c.fill();
      c.strokeStyle = selected ? '#ffd23e' : 'rgba(127,216,255,0.5)';
      c.lineWidth = selected ? 2.6 : 1.4;
      c.stroke();
      c.fillStyle = selected ? '#3a2703' : '#dcefff';
      c.font = `900 17px ${FONT}`;
      c.fillText(`${i + 1} · ${label}`, cx, 506);
    });
    const pulse = 0.72 + Math.sin(t * 3.4) * 0.28;
    c.globalAlpha = pulse;
    c.fillStyle = '#ffd23e';
    c.font = `900 25px ${FONT}`;
    c.fillText('CLICK OR PRESS ENTER TO PLAY', W / 2, 578);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(190,220,245,0.75)';
    c.font = `600 13px ${FONT}`;
    c.fillText('H help · M mute · R restart · runs fully offline', W / 2, 614);
    return;
  }
  if (state.phase === 'end-summary' || state.phase === 'match-over') {
    const r = state.lastResult;
    if (state.phase === 'match-over') {
      const winner = state.winner;
      panel(c, 250, 118, 520, 464, 22);
      c.textAlign = 'center';
      if (winner === 0) drawTrophy(c, 510, 196, 1.05);
      c.fillStyle = '#7fd8ff';
      c.font = `900 15px ${FONT}`;
      c.fillText(winner === 0 ? 'CHAMPION OF THE AURORA ARENA' : 'MATCH RESULT', 510, winner === 0 ? 268 : 176);
      c.fillStyle = winner === -1 ? '#ffffff' : TEAMS[winner].light;
      c.font = `900 52px ${FONT}`;
      c.shadowColor = winner >= 0 ? TEAMS[winner].color : 'transparent';
      c.shadowBlur = 20;
      c.fillText(winner === -1 ? 'IT IS A DRAW' : winner === 0 ? 'YOU WIN!' : 'AURORA AI WINS', 510, winner === 0 ? 322 : 232);
      c.shadowBlur = 0;
      c.fillStyle = '#ffffff';
      c.font = `900 38px ${FONT}`;
      c.fillText(`${state.scores[0]} — ${state.scores[1]}`, 510, winner === 0 ? 368 : 284);
      // Match stats grid.
      const st = state.stats;
      const acc = st.shots ? Math.round(100 * st.inHouse / st.shots) : 0;
      const boxes = [
        ['HOUSE ACCURACY', `${st.inHouse}/${st.shots} · ${acc}%`],
        ['TAKEOUTS', String(st.takeouts)],
        ['BUTTON STONES', String(st.button)],
        ['CLOSEST STONE', st.bestCm >= 999 ? '—' : `${st.bestCm} CM`],
      ];
      boxes.forEach(([label, value], i) => {
        const bx = 292 + (i % 2) * 224;
        const by = 392 + Math.floor(i / 2) * 66;
        roundRect(c, bx, by, 208, 56, 12);
        c.fillStyle = 'rgba(255,255,255,0.08)';
        c.fill();
        c.strokeStyle = 'rgba(130,195,255,0.35)';
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = '#7fd8ff';
        c.font = `900 11px ${FONT}`;
        c.fillText(label, bx + 104, by + 20);
        c.fillStyle = '#ffffff';
        c.font = `900 22px ${FONT}`;
        c.fillText(value, bx + 104, by + 46);
      });
      c.fillStyle = '#ffd23e';
      c.font = `900 19px ${FONT}`;
      c.fillText('PRESS R OR CLICK TO PLAY AGAIN', 510, 556);
    } else {
      panel(c, 270, 180, 500, 310, 20);
      c.textAlign = 'center';
      c.fillStyle = '#7fd8ff';
      c.font = `900 16px ${FONT}`;
      c.fillText(`END ${state.end} COMPLETE`, 520, 228);
      c.fillStyle = r.team === -1 ? '#ffffff' : TEAMS[r.team].light;
      c.font = `900 44px ${FONT}`;
      c.fillText(
        r.team === -1 ? 'BLANK END' : `${TEAMS[r.team].name} SCORE${r.team === 0 ? '' : 'S'} ${r.points}`,
        520, 282,
      );
      c.fillStyle = '#ffffff';
      c.font = `900 34px ${FONT}`;
      c.fillText(`${state.scores[0]} — ${state.scores[1]}`, 520, 332);
      c.fillStyle = 'rgba(210,235,255,0.92)';
      c.font = `600 15px ${FONT}`;
      if (r.counting.length > 0) {
        const dists = r.ranked.slice(0, r.counting.length)
          .map((e) => `${Math.round(e.d * 1.22)} cm`).join(' · ');
        c.fillText(`Counting stones: ${dists} from the button`, 520, 366);
      }
      const nextHammer = TEAMS[state.nextHammer];
      c.fillText(
        r.team === -1
          ? `Hammer stays with ${nextHammer.name}.`
          : `${nextHammer.name} take${state.nextHammer === 0 ? '' : 's'} the hammer next end.`,
        520, 394,
      );
      c.fillStyle = '#ffd23e';
      c.font = `900 18px ${FONT}`;
      c.fillText('PRESS ENTER OR CLICK FOR THE NEXT END', 520, 448);
    }
  }
}

export function render(c, state, t) {
  if (!iceCanvas) buildIce();
  c.drawImage(iceCanvas, 0, 0);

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

  // Ice spray particles.
  for (const p of state.particles) {
    c.globalAlpha = Math.max(0, p.life);
    c.beginPath();
    c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();
  }
  c.globalAlpha = 1;

  drawHouseCam(c, state, t);
  if (state.phase !== 'title') {
    drawScoreboard(c, state);
    drawBottomBar(c, state);
  }
  drawBanner(c, state, t);
  drawOverlay(c, state, t);
  drawConfetti(c, state);
  drawHelp(c, state);
}
