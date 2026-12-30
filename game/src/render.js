// Broadcast view of the Wintermere sheet: a slight perspective tilt makes
// the house rings and stones ellipses, the way a rink camera sees them.
// Everything is drawn in code — pebble, granite, frost and all.

import { SHEET, weightName } from './physics.js';
import { TEAMS, seededRng } from './state.js';

export const W = 1280;
export const H = 720;
const X0 = 52;
const XSCALE = 47.6;
const CY = 400;
const YSCALE = 66;

export function sx(x) { return X0 + x * XSCALE; }
export function sy(y) { return CY + y * YSCALE; }
export function worldFromScreen(px, py) {
  return { x: (px - X0) / XSCALE, y: (py - CY) / YSCALE };
}

const pebble = (() => {
  const rng = seededRng(1911);
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({ x: rng() * SHEET.length, y: (rng() * 2 - 1) * SHEET.halfWidth, r: 0.6 + rng() * 1.5, a: 0.05 + rng() * 0.13 });
  }
  return dots;
})();

const graniteSpeck = (() => {
  const rng = seededRng(4242);
  const dots = [];
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.92;
    dots.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.5 + rng() * 1.4, light: rng() > 0.5 });
  }
  return dots;
})();

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}

export function drawHall(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0d1d33');
  grad.addColorStop(0.55, '#10263f');
  grad.addColorStop(1, '#081426');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Roof beams and hanging lamps.
  ctx.strokeStyle = 'rgba(120,160,210,0.16)';
  ctx.lineWidth = 7;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 256 - 60, 0);
    ctx.lineTo(i * 256 + 90, 118);
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const lx = 150 + i * 250;
    const flicker = 0.92 + 0.08 * Math.sin(time * 2.1 + i * 1.7);
    const glow = ctx.createRadialGradient(lx, 96, 4, lx, 96, 190);
    glow.addColorStop(0, `rgba(255,226,160,${0.20 * flicker})`);
    glow.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 190, 0, 380, 300);
    ctx.fillStyle = '#f7d98b';
    ctx.beginPath(); ctx.arc(lx, 92, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,215,240,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lx, 30); ctx.lineTo(lx, 88); ctx.stroke();
  }
  // Championship banners on the far wall.
  const years = ['1927', '1954', '1979', '2003', '2024'];
  years.forEach((year, i) => {
    const bx = 880 + i * 76;
    ctx.fillStyle = i % 2 ? '#17365c' : '#5c1730';
    ctx.fillRect(bx, 116, 58, 44);
    ctx.beginPath();
    ctx.moveTo(bx, 160); ctx.lineTo(bx + 29, 146); ctx.lineTo(bx + 58, 160);
    ctx.closePath();
    ctx.fillStyle = '#0d1d33';
    ctx.fill();
    ctx.fillStyle = '#e8d9a8';
    ctx.font = '700 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(year, bx + 29, 140);
  });
}

export function drawSheet(ctx, blooms, time) {
  const top = sy(-SHEET.halfWidth) - 26;
  const bottom = sy(SHEET.halfWidth) + 26;
  // Boards.
  roundRect(ctx, X0 - 34, top - 16, SHEET.length * XSCALE + 68, bottom - top + 32, 18, '#1b3a5f', '#3d6ea8');
  roundRect(ctx, X0 - 22, top - 6, SHEET.length * XSCALE + 44, bottom - top + 12, 12, '#27507e');
  // Ice.
  const ice = ctx.createLinearGradient(0, top, 0, bottom);
  ice.addColorStop(0, '#cfe6f7');
  ice.addColorStop(0.5, '#eaf5fd');
  ice.addColorStop(1, '#bcd9f2');
  roundRect(ctx, X0 - 12, top, SHEET.length * XSCALE + 24, bottom - top, 8, ice);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(X0 - 12, top, SHEET.length * XSCALE + 24, bottom - top, 8);
  ctx.clip();
  // Long sheen bands down the sheet.
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.10 - i * 0.02})`;
    ctx.fillRect(X0, top + 26 + i * 104, SHEET.length * XSCALE, 42);
  }
  for (const d of pebble) {
    ctx.fillStyle = `rgba(90,130,175,${d.a})`;
    ctx.beginPath(); ctx.arc(sx(d.x), sy(d.y), d.r, 0, Math.PI * 2); ctx.fill();
  }
  // Frost blooms: feathery white flowers roughening the pebble.
  for (const b of blooms) drawBloom(ctx, b, time);
  // House rings.
  const hx = sx(SHEET.teeX);
  const rings = [
    [SHEET.houseR, '#2456c8'],
    [1.22, '#f4f8fc'],
    [0.61, '#c22f42'],
    [0.15, '#f4f8fc'],
  ];
  for (const [r, colour] of rings) {
    ellipse(ctx, hx, CY, r * XSCALE, r * YSCALE, colour);
  }
  ctx.strokeStyle = 'rgba(30,60,100,0.35)';
  ctx.lineWidth = 1.5;
  for (const [r] of rings) {
    ctx.beginPath();
    ctx.ellipse(hx, CY, r * XSCALE, r * YSCALE, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Lines.
  const line = (x, colour, width, dash = []) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(sx(x), top + 6);
    ctx.lineTo(sx(x), bottom - 6);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  line(SHEET.hogX, '#c22f42', 7);
  line(SHEET.teeX, 'rgba(36,86,200,0.55)', 3);
  line(SHEET.backX, 'rgba(36,86,200,0.7)', 4);
  line(SHEET.hackX - 0.55, 'rgba(36,86,200,0.4)', 3);
  // Centre line, dashed.
  ctx.strokeStyle = 'rgba(36,86,200,0.4)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 10]);
  ctx.beginPath(); ctx.moveTo(X0, CY); ctx.lineTo(sx(SHEET.length), CY); ctx.stroke();
  ctx.setLineDash([]);
  // Side lines.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(36,86,200,0.65)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(X0, sy(side * SHEET.halfWidth));
    ctx.lineTo(sx(SHEET.length), sy(side * SHEET.halfWidth));
    ctx.stroke();
  }
  // The hack: two footholds at the delivery end.
  for (const side of [-1, 1]) {
    roundRect(ctx, sx(SHEET.hackX) - 26, CY + side * 26 - 7, 30, 14, 4, '#33465e', '#7d97b5');
  }
  // Line labels.
  ctx.fillStyle = 'rgba(24,52,88,0.75)';
  ctx.font = '700 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', sx(SHEET.hogX), top + 24);
  ctx.fillText('TEE LINE', sx(SHEET.teeX), top + 24);
  ctx.fillText('BACK LINE', sx(SHEET.backX) + 6, bottom - 12);
  ctx.fillText('FREE-GUARD ZONE', sx((SHEET.hogX + SHEET.teeX - SHEET.houseR) / 2), bottom - 12);
  ctx.restore();
}

function drawBloom(ctx, bloom, time) {
  const rng = seededRng(bloom.seed);
  const cx = sx(bloom.x);
  const cy = sy(bloom.y);
  const rx = bloom.rx * XSCALE;
  const ry = bloom.ry * YSCALE;
  const base = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
  base.addColorStop(0, 'rgba(255,255,255,0.95)');
  base.addColorStop(0.7, 'rgba(225,242,255,0.72)');
  base.addColorStop(1, 'rgba(240,248,255,0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  ctx.fillStyle = base;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Crystal fronds.
  ctx.strokeStyle = 'rgba(120,170,220,0.85)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const rr = 0.25 + rng() * 0.7;
    const fx = cx + Math.cos(a) * rx * rr;
    const fy = cy + Math.sin(a) * ry * rr;
    const len = 7 + rng() * 13;
    const sway = Math.sin(time * 0.7 + bloom.seed % 7 + i) * 1.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(a) * len + sway, fy + Math.sin(a) * len * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx + Math.cos(a) * len * 0.55, fy + Math.sin(a) * len * 0.33);
    ctx.lineTo(fx + Math.cos(a + 0.7) * len * 0.8, fy + Math.sin(a + 0.7) * len * 0.45);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(70,110,160,0.8)';
  ctx.font = 'italic 700 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ frost bloom', cx, cy + 4);
}

export function drawBrushTrail(ctx, trail) {
  for (const p of trail) {
    const a = Math.max(0, p.life) * 0.5;
    if (a <= 0.01) continue;
    ellipse(ctx, sx(p.x), sy(p.y), 30 * p.life + 8, 15 * p.life + 4, `rgba(255,255,255,${a})`);
    ctx.strokeStyle = `rgba(150,190,230,${a * 0.9})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx(p.x) - 20, sy(p.y) - 7);
    ctx.lineTo(sx(p.x) + 20, sy(p.y) + 7);
    ctx.moveTo(sx(p.x) - 20, sy(p.y) + 7);
    ctx.lineTo(sx(p.x) + 20, sy(p.y) - 7);
    ctx.stroke();
  }
}

export function drawStone(ctx, stone, options = {}) {
  const x = sx(stone.x);
  const y = sy(stone.y);
  const rx = SHEET.stoneR * XSCALE * 1.28;
  const ry = SHEET.stoneR * YSCALE * 0.92;
  const team = TEAMS[stone.team];
  // Shadow and ice spray.
  ellipse(ctx, x + 4, y + ry * 0.72, rx * 1.02, ry * 0.42, 'rgba(30,60,100,0.30)');
  if (options.spray) {
    const rng = seededRng(Math.floor(stone.x * 97 + stone.y * 131));
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 14; i++) {
      const a = Math.PI + (rng() - 0.5) * 1.5;
      const d = rx + rng() * 22;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55, 1 + rng() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Granite body.
  const body = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 3, x, y, rx * 1.15);
  body.addColorStop(0, '#8d99a8');
  body.addColorStop(0.55, '#5c6878');
  body.addColorStop(1, '#39434f');
  ellipse(ctx, x, y, rx, ry, body);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  for (const d of graniteSpeck) {
    ctx.fillStyle = d.light ? 'rgba(230,238,248,0.5)' : 'rgba(18,24,34,0.55)';
    ctx.beginPath();
    ctx.arc(x + d.x * rx, y + d.y * ry, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Striking band.
  ctx.strokeStyle = 'rgba(240,246,252,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // Handle: coloured grip on a steel neck, pointing along the stone's turn.
  const hx = Math.cos(stone.angle) * rx * 0.34;
  const hy = Math.sin(stone.angle) * ry * 0.34;
  ellipse(ctx, x, y, rx * 0.46, ry * 0.46, team.dark);
  ellipse(ctx, x, y, rx * 0.4, ry * 0.4, team.colour);
  ctx.strokeStyle = team.light;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - hx, y - hy);
  ctx.lineTo(x + hx, y + hy);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ellipse(ctx, x, y, 4.5, 3.6, '#e8eef6');
  if (options.ring) {
    ctx.strokeStyle = options.ring;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(x, y, rx + 7, ry + 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// Two sweepers working the brush in front of a sliding stone.
export function drawSweepers(ctx, stone, intensity, time) {
  if (intensity <= 0.03) return;
  const x = sx(stone.x);
  const y = sy(stone.y);
  for (const side of [-1, 1]) {
    const bob = Math.sin(time * 17 + side * 2.2) * 5 * intensity;
    const px = x + 34 + bob * 0.4;
    const py = y + side * 44 + bob;
    // Legs in a sliding stride.
    ctx.strokeStyle = '#22354f';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, py + 12);
    ctx.lineTo(px - 16, py + 30);
    ctx.moveTo(px, py + 12);
    ctx.lineTo(px + 13, py + 29);
    ctx.stroke();
    // Jacket in team colour.
    const team = TEAMS[stone.team];
    ellipse(ctx, px, py, 13, 17, team.colour);
    ellipse(ctx, px, py - 6, 12, 7, team.dark);
    // Head with a woollen hat.
    ellipse(ctx, px + 2, py - 22, 8.5, 8.5, '#e9c39a');
    ctx.beginPath();
    ctx.arc(px + 2, py - 25, 8.5, Math.PI, Math.PI * 2);
    ctx.fillStyle = team.dark;
    ctx.fill();
    ellipse(ctx, px + 2, py - 34, 3.4, 3.4, '#f4f8fc');
    // Arms to the brush, brush head scrubbing the ice ahead of the stone.
    const brushX = x + 30 + Math.sin(time * 23 + side) * 13 * intensity;
    const brushY = y + side * 15 + Math.cos(time * 19 + side) * 6 * intensity;
    ctx.strokeStyle = '#22354f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px + 6, py - 4);
    ctx.lineTo(brushX, brushY - 16);
    ctx.stroke();
    ctx.strokeStyle = '#8a6a3b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(brushX, brushY - 16);
    ctx.lineTo(brushX, brushY + 4);
    ctx.stroke();
    roundRect(ctx, brushX - 17, brushY + 2, 34, 9, 3, '#d8b25c', '#8a6a3b');
    ctx.lineCap = 'butt';
  }
}

export function drawAim(ctx, preview, shot) {
  const pts = preview.points;
  pts.forEach((p, i) => {
    const t = i / Math.max(1, pts.length - 1);
    const r = 7 - t * 3.2;
    ellipse(ctx, sx(p.x), sy(p.y), r, r * 0.72, `rgba(255,209,102,${0.95 - t * 0.45})`);
  });
  if (preview.hitAt) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    const hx = sx(preview.hitAt.x);
    const hy = sy(preview.hitAt.y);
    ctx.beginPath();
    ctx.arc(hx, hy, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - 21, hy); ctx.lineTo(hx - 9, hy);
    ctx.moveTo(hx + 9, hy); ctx.lineTo(hx + 21, hy);
    ctx.moveTo(hx, hy - 21); ctx.lineTo(hx, hy - 9);
    ctx.moveTo(hx, hy + 9); ctx.lineTo(hx, hy + 21);
    ctx.stroke();
  }
  if (!preview.rest.out) {
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.ellipse(sx(preview.rest.x), sy(preview.rest.y), SHEET.stoneR * XSCALE * 1.28, SHEET.stoneR * YSCALE * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  void shot;
}

function hammerIcon(ctx, x, y, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#8a6a3b';
  ctx.fillRect(-2.5, -2, 5, 17);
  roundRect(ctx, -10, -11, 20, 10, 3, colour);
  ctx.restore();
}

export function drawHud(ctx, game) {
  const m = game.match;
  // Top bar.
  roundRect(ctx, 18, 14, W - 36, 92, 14, 'rgba(10,24,44,0.88)', 'rgba(125,165,215,0.55)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2e7c9';
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText('WINTERMERE CURLING CLUB', 38, 48);
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = '#a9c4e4';
  ctx.fillText(game.subtitle, 38, 74);
  // End / hammer / ice.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2e7c9';
  ctx.font = '700 24px Georgia, serif';
  const endLabel = m.matchOver ? 'MATCH OVER' : `END ${Math.min(m.endIndex + 1, m.endsTotal)} OF ${m.endsTotal}`;
  ctx.fillText(endLabel, 640, 46);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#a9c4e4';
  const hammerTeam = TEAMS[m.hammer];
  ctx.fillText(`hammer: ${m.hammer === 0 ? game.names[0] : game.names[1]}`, 640, 72);
  hammerIcon(ctx, 640 - ctx.measureText(`hammer: ${m.hammer === 0 ? game.names[0] : game.names[1]}`).width / 2 - 20, 66, hammerTeam.colour);
  ctx.fillText(`ice ${m.temperature.toFixed(1)}°C · ${m.blooms.length} frost blooms`, 640, 94);
  // Score blocks.
  for (let t = 0; t < 2; t++) {
    const bx = t === 0 ? 902 : 1092;
    roundRect(ctx, bx, 26, 168, 68, 10, TEAMS[t].dark, TEAMS[t].light);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.names[t].toUpperCase().slice(0, 18), bx + 84, 46);
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText(String(m.scores[t]), bx + 84, 78);
    if (m.hammer === t) hammerIcon(ctx, bx + 152, 76, '#ffd166');
    // Stones remaining as pips.
    for (let i = 0; i < m.stonesPerEnd; i++) {
      const px = bx + 34 + i * 20;
      ellipse(ctx, px, 88, 7, 5, i < m.stonesLeft(t) ? TEAMS[t].light : 'rgba(255,255,255,0.18)');
    }
  }
  // Bottom bar: commentary + controls.
  roundRect(ctx, 18, H - 88, W - 36, 74, 14, 'rgba(10,24,44,0.88)', 'rgba(125,165,215,0.55)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(game.commentary, 38, H - 52);
  ctx.fillStyle = '#a9c4e4';
  ctx.font = '14.5px Georgia, serif';
  ctx.fillText(game.hint, 38, H - 26);
  // Per-end scoreboard, top-left under the bar.
  drawScoreboard(ctx, game);
}

function drawScoreboard(ctx, game) {
  const m = game.match;
  const x = 26;
  const y = 118;
  const cell = 30;
  const w = 92 + m.endsTotal * cell + 44;
  roundRect(ctx, x, y, w, 66, 9, 'rgba(10,24,44,0.82)', 'rgba(125,165,215,0.5)');
  ctx.font = '700 12.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a9c4e4';
  ctx.fillText('END', x + 46, y + 18);
  for (let e = 0; e < m.endsTotal; e++) {
    ctx.fillStyle = e === m.endIndex && !m.matchOver ? '#ffd166' : '#a9c4e4';
    ctx.fillText(String(e + 1), x + 92 + e * cell + cell / 2, y + 18);
  }
  ctx.fillText('TOT', x + 92 + m.endsTotal * cell + 22, y + 18);
  for (let t = 0; t < 2; t++) {
    const ry = y + 38 + t * 20;
    ellipse(ctx, x + 16, ry - 4, 7, 5.5, TEAMS[t].colour);
    ctx.fillStyle = '#eaf2fc';
    ctx.textAlign = 'left';
    ctx.font = '700 13px Georgia, serif';
    ctx.fillText(TEAMS[t].short, x + 28, ry);
    ctx.textAlign = 'center';
    for (let e = 0; e < m.endsTotal; e++) {
      const row = m.endScores[e];
      ctx.fillStyle = row && row[t] > 0 ? '#ffd166' : '#7d97b5';
      ctx.fillText(row ? String(row[t]) : '·', x + 92 + e * cell + cell / 2, ry);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px Georgia, serif';
    ctx.fillText(String(m.scores[t]), x + 92 + m.endsTotal * cell + 22, ry);
  }
}

// Delivery gauges: weight bar with named bands, curl dial.
export function drawGauges(ctx, aim) {
  const x = 46;
  const y = 478;
  roundRect(ctx, x - 14, y - 42, 252, 138, 12, 'rgba(10,24,44,0.88)', 'rgba(125,165,215,0.55)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2e7c9';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('WEIGHT', x, y - 16);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'italic 700 16px Georgia, serif';
  ctx.fillText(weightName(aim.speed), x + 76, y - 16);
  // Bar 2.6..10.4 m/s with band ticks.
  const bw = 224;
  const frac = (aim.speed - 2.6) / (10.4 - 2.6);
  roundRect(ctx, x, y - 6, bw, 16, 7, '#1b3a5f');
  const grad = ctx.createLinearGradient(x, 0, x + bw, 0);
  grad.addColorStop(0, '#57b6ff');
  grad.addColorStop(0.45, '#7ee2a0');
  grad.addColorStop(0.75, '#ffd166');
  grad.addColorStop(1, '#ff6b6b');
  roundRect(ctx, x, y - 6, Math.max(10, bw * frac), 16, 7, grad);
  ctx.fillStyle = '#a9c4e4';
  ctx.font = '11.5px Georgia, serif';
  ctx.fillText('guard', x, y + 24);
  ctx.fillText('draw', x + bw * 0.3, y + 24);
  ctx.fillText('takeout', x + bw * 0.62, y + 24);
  ctx.fillText('peel', x + bw - 26, y + 24);
  // Curl dial.
  ctx.fillStyle = '#f2e7c9';
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('CURL', x, y + 52);
  const cx = x + 128;
  const cy = y + 46;
  ctx.strokeStyle = '#3d6ea8';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 24, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke();
  const a = Math.PI / 2 - aim.spin * 1.05;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * 21, cy - Math.sin(a) * 21);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#a9c4e4';
  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('in-turn', cx - 52, cy + 6);
  ctx.fillText('out-turn', cx + 54, cy + 6);
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText(aim.spin < -0.12 ? 'curls left' : aim.spin > 0.12 ? 'curls right' : 'straight', cx, cy + 22);
}

// Stones still to throw, racked beside the hack, and the opposing skip
// standing in the house with her broom down as a target.
export function drawStoneRack(ctx, match) {
  ctx.fillStyle = 'rgba(24,52,88,0.8)';
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('STONES TO COME', 44, 238);
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < match.stonesLeft(t); i++) {
      const x = 58 + i * 34;
      const y = 262 + t * 42;
      ellipse(ctx, x + 2, y + 10, 15, 6, 'rgba(30,60,100,0.3)');
      ellipse(ctx, x, y, 15, 13, '#5c6878');
      ellipse(ctx, x, y, 7.5, 6.5, TEAMS[t].colour);
      ellipse(ctx, x, y, 2.6, 2.2, '#e8eef6');
    }
  }
}

export function drawSkipFigure(ctx, team, time) {
  const x = sx(SHEET.teeX) + 138;
  const y = sy(-1.95) + Math.sin(time * 1.4) * 1.5;
  ctx.strokeStyle = '#22354f';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 16); ctx.lineTo(x - 9, y + 42);
  ctx.moveTo(x, y + 16); ctx.lineTo(x + 10, y + 42);
  ctx.stroke();
  ellipse(ctx, x, y, 14, 19, TEAMS[team].colour);
  ellipse(ctx, x, y - 7, 13, 8, TEAMS[team].dark);
  ellipse(ctx, x + 1, y - 27, 9, 9, '#e9c39a');
  ctx.beginPath();
  ctx.arc(x + 1, y - 30, 9, Math.PI, Math.PI * 2);
  ctx.fillStyle = TEAMS[team].dark;
  ctx.fill();
  ellipse(ctx, x + 1, y - 40, 3.6, 3.6, '#f4f8fc');
  // Broom held down as the target.
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 6);
  ctx.lineTo(x - 30, y + 38);
  ctx.stroke();
  roundRect(ctx, x - 46, y + 36, 32, 9, 3, '#d8b25c', '#8a6a3b');
  ctx.lineCap = 'butt';
}

export function drawBoardText(ctx) {
  ctx.fillStyle = 'rgba(232,217,168,0.85)';
  ctx.font = '700 15px Georgia, serif';
  ctx.textAlign = 'center';
  const top = sy(-SHEET.halfWidth) - 42;
  const bottom = sy(SHEET.halfWidth) + 50;
  ctx.fillText('WINTERMERE GRANITE · EST. 1911 · SWEEP HARD, THROW TRUE · WINTERMERE GRANITE · EST. 1911', 640, top);
  ctx.fillText('FROST BLOOMS ON THE PEBBLE — READ THE ICE · CLUB LADDER EVERY FRIDAY · FROST BLOOMS ON THE PEBBLE', 640, bottom);
}

export function drawButton(ctx, button, hover) {
  roundRect(ctx, button.x, button.y, button.w, button.h, 11,
    hover ? '#2c5c96' : 'rgba(23,54,92,0.94)', hover ? '#ffd166' : 'rgba(125,165,215,0.7)');
  ctx.fillStyle = '#f2e7c9';
  ctx.font = `700 ${button.font ?? 18}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + (button.font ?? 18) * 0.36);
  if (button.sub) {
    ctx.fillStyle = '#a9c4e4';
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText(button.sub, button.x + button.w / 2, button.y + button.h / 2 + 24);
  }
}

export function drawPanel(ctx, x, y, w, h, title) {
  roundRect(ctx, x, y, w, h, 16, 'rgba(8,20,38,0.93)', 'rgba(255,209,102,0.65)');
  ctx.fillStyle = '#f2e7c9';
  ctx.font = '700 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, x + w / 2, y + 46);
}
