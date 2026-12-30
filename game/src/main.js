// Wintermere Curling Club — a complete curling match in the browser.
// Draw, guard, freeze and take out on frost-bloomed ice; sweep to save a
// stone; beat five club skips up the ladder, or share the sheet hot-seat.

import { SHEET, makeStone, stepPhysics, anyMoving, previewPath, scoreEnd, weightName, distToButton } from './physics.js';
import { Match, TEAMS, seededRng, loadLadder, saveLadder } from './state.js';
import { SKIPS, chooseShot, describeShot } from './ai.js';
import {
  W, H, sx, sy, worldFromScreen, drawHall, drawSheet, drawBrushTrail,
  drawStone, drawSweepers, drawAim, drawHud, drawGauges, drawButton, drawPanel,
  drawStoneRack, drawSkipFigure, drawBoardText,
} from './render.js';
import * as sound from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 20261228);
const shotState = params.get('shot');

const game = {
  screen: 'menu',
  phase: 'aim', // aim | charge | sliding | aiAim | settle
  match: null,
  names: ['Wintermere', 'Visitors'],
  subtitle: 'est. 1911 · frost blooms on the pebble tonight',
  commentary: 'Welcome to Wintermere. The ice is keen and the blooms are out.',
  hint: '',
  aim: { angle: 0, speed: 4.7, spin: 0.85 },
  charge: 0,
  chargeDir: 1,
  delivered: null,
  before: [],
  beforeStones: [],
  sweep: 0,
  sweepHeld: false,
  mouse: { x: 900, y: 396, down: false, moved: 0 },
  trail: [],
  buttons: [],
  hover: null,
  time: 0,
  aiTimer: 0,
  aiShot: null,
  aiPreview: null,
  ladder: loadLadder(),
  ladderIndex: 0,
  difficulty: 1, // index into SKIPS for quick match flavour
  endsChoice: 6,
  stonesChoice: 6,
  practice: null,
  lastEndResult: null,
  freeze: false,
  messageTimer: 0,
};

function say(text) {
  game.commentary = text;
  statusEl.textContent = text;
}

function newMatch(mode, skip) {
  game.match = new Match({
    mode,
    ends: game.endsChoice,
    stones: game.stonesChoice,
    skill: skip ? skip.skill : 0.68,
    opponentName: skip ? skip.name : 'Visitors',
    seed: seed + Math.floor(Math.random() * 100000),
  });
  game.names = mode === 'hotseat'
    ? ['Crimson', 'Royal']
    : ['You · Wintermere', skip ? skip.name : 'Visitors'];
  game.subtitle = skip
    ? `${skip.name} of ${skip.club} — ${skip.style}. “${skip.quip}”`
    : mode === 'hotseat'
      ? 'hot-seat: crimson and royal share the hack'
      : 'a friendly against the visitors';
  game.screen = 'playing';
  game.phase = 'aim';
  game.trail = [];
  game.practice = null;
  game.freeze = false;
  say(mode === 'hotseat'
    ? 'Royal throws first; crimson holds the hammer.'
    : `${game.names[1]} throws first; you hold the hammer in end 1.`);
  maybeAiTurn();
}

function newPractice() {
  game.match = new Match({ mode: 'practice', ends: 1, stones: 8, seed: seed + 7 });
  game.names = ['You · Wintermere', 'the empty house'];
  game.subtitle = 'practice ice: eight draws, score by the ring you finish in';
  game.practice = { thrown: 0, score: 0, best: null };
  game.screen = 'playing';
  game.phase = 'aim';
  game.trail = [];
  game.freeze = false;
  say('Practice: draw eight stones. Button 5, red ring 3, white 2, blue 1.');
}

function currentTeam() {
  if (game.practice) return 0;
  return game.match.turnTeam;
}

function isAiTurn() {
  return !game.practice && game.match.mode === 'ai' && currentTeam() === 1;
}

function maybeAiTurn() {
  if (game.screen !== 'playing' || game.match.endOver) return;
  if (isAiTurn()) {
    game.phase = 'aiAim';
    game.aiTimer = 1.05;
    game.aiShot = null;
    game.aiPreview = null;
    say(`${game.names[1]} is reading the frost blooms…`);
  } else {
    game.phase = 'aim';
    const who = game.match.mode === 'hotseat' ? game.names[currentTeam()] : 'Your stone';
    say(`${who} to throw — stone ${game.match.thrown[currentTeam()] + 1} of ${game.match.stonesPerEnd}.`);
  }
}

function deliver(team, shot) {
  const m = game.match;
  game.before = m.snapshot();
  game.beforeStones = m.stones.map((s) => ({ ...s }));
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(shot.angle) * shot.speed;
  stone.vy = Math.sin(shot.angle) * shot.speed;
  stone.spin = shot.spin;
  stone.angle = shot.spin >= 0 ? 0.5 : -0.5;
  m.stones.push(stone);
  game.delivered = stone;
  game.deliveredKind = shot.kind ?? 'draw';
  if (!game.practice) m.registerThrow(team);
  else game.practice.thrown++;
  game.phase = 'sliding';
  game.sweep = 0;
  sound.stoneRumble(shot.speed);
  say(`${team === 0 || game.match.mode === 'hotseat' ? game.names[team] : game.names[1]} delivers — ${weightName(shot.speed)}, ${shot.spin >= 0 ? 'out-turn' : 'in-turn'}.`);
}

function settleShot() {
  const m = game.match;
  sound.stopRumble();
  const notes = game.practice ? [] : m.settle(game.delivered, game.before);
  if (game.practice) {
    const d = distToButton(game.delivered);
    let pts = 0;
    if (!game.delivered.out) {
      if (d < 0.3) pts = 5;
      else if (d < 0.61 + SHEET.stoneR) pts = 3;
      else if (d < 1.22 + SHEET.stoneR) pts = 2;
      else if (d < SHEET.houseR + SHEET.stoneR) pts = 1;
    }
    game.practice.score += pts;
    if (game.practice.best === null || d < game.practice.best) game.practice.best = d;
    say(pts ? `That draw scores ${pts}. Practice total ${game.practice.score}.` : 'No score on that one — watch the blooms eat the weight.');
    if (game.practice.thrown >= 8) {
      game.screen = 'practiceEnd';
    } else {
      game.phase = 'aim';
    }
    return;
  }
  const described = describeShot(game.beforeStones, m.stones, game.delivered.team);
  say(notes.length ? notes[0] : described);
  if (m.endOver) {
    game.lastEndResult = m.finishEnd();
    const r = game.lastEndResult;
    sound.endChime(r.team === 0);
    game.screen = m.matchOver ? 'matchEnd' : 'endSummary';
    if (game.screen === 'matchEnd') recordLadderResult();
  } else {
    maybeAiTurn();
  }
}

function recordLadderResult() {
  const m = game.match;
  game.ladder.matches++;
  if (m.winner === 0) {
    game.ladder.wins++;
    if (m.mode === 'ai' && game.ladderIndex !== null) {
      const skip = SKIPS[game.ladderIndex];
      if (skip && !game.ladder.beaten.includes(skip.name)) {
        game.ladder.beaten.push(skip.name);
        if (game.ladder.beaten.length >= SKIPS.length) game.ladder.trophies++;
      }
    }
  }
  saveLadder(game.ladder);
}

function update(dt) {
  game.time += dt;
  for (const p of game.trail) p.life -= dt * 0.16;
  game.trail = game.trail.filter((p) => p.life > 0);
  if (game.freeze) return;

  if (game.screen === 'playing' && game.phase === 'charge') {
    game.charge += game.chargeDir * dt / 1.55;
    if (game.charge >= 1) { game.charge = 1; game.chargeDir = -1; }
    if (game.charge <= 0) { game.charge = 0; game.chargeDir = 1; }
    game.aim.speed = 2.7 + game.charge * 7.6;
  }

  if (game.screen === 'playing' && game.phase === 'aiAim') {
    game.aiTimer -= dt;
    if (!game.aiShot && game.aiTimer < 0.55) {
      const m = game.match;
      game.aiShot = chooseShot(m.stones, m.blooms, 1, m.skill, m.rng, m.stonesLeft(1), m.stonesLeft(0));
      game.aiPreview = previewPath(m.stones, m.blooms, { team: 1, ...game.aiShot });
      say(`${game.names[1]} calls ${game.aiShot.kind === 'takeout' ? 'the takeout' : game.aiShot.kind === 'freeze' ? 'the freeze' : game.aiShot.kind === 'guard' ? 'a guard' : 'the draw'}…`);
    }
    if (game.aiTimer <= 0 && game.aiShot) {
      const shot = game.aiShot;
      game.aiShot = null;
      game.aiPreview = null;
      deliver(1, shot);
    }
  }

  if (game.screen === 'playing' && game.phase === 'sliding') {
    const stone = game.delivered;
    const speed = Math.hypot(stone.vx, stone.vy);
    // Sweeping: the player scrubs with mouse or S; the AI sweeps her own
    // draws when they look light.
    let target = 0;
    if (isAiTurn() || (game.match.mode === 'ai' && stone.team === 1)) {
      if (game.deliveredKind !== 'takeout' && speed < 2.4 && stone.x > SHEET.hogX - 2 && !stone.out) {
        target = 0.45 + game.match.skill * 0.5;
      }
    } else if (game.sweepHeld || game.mouse.moved > 6) {
      target = Math.min(1, 0.45 + game.mouse.moved / 60);
    }
    game.mouse.moved *= Math.pow(0.02, dt);
    const wasSweeping = game.sweep > 0.25;
    game.sweep += (target - game.sweep) * Math.min(1, dt * 7);
    if (game.sweep > 0.25 && !wasSweeping) sound.brushSwish();
    if (game.sweep > 0.2 && !stone.out) {
      game.trail.push({ x: stone.x + 0.55, y: stone.y, life: 1 });
      if (game.trail.length > 90) game.trail.shift();
    }
    const events = stepPhysics(game.match.stones, game.match.blooms, dt, game.sweep, stone.id);
    for (const ev of events) {
      if (ev.speed > 0.25) sound.graniteClick(ev.speed);
    }
    sound.updateRumble(speed, game.sweep > 0.25);
    if (!anyMoving(game.match.stones)) {
      game.sweep = 0;
      settleShot();
    }
  }
}

// ---------- drawing ----------

function drawScene() {
  drawHall(ctx, game.time);
  const m = game.match;
  drawSheet(ctx, m ? m.blooms : [], game.time);
  drawBoardText(ctx);
  if (m) { drawStoneRack(ctx, m); drawSkipFigure(ctx, 1, game.time); }
  drawBrushTrail(ctx, game.trail);
  if (m) {
    const counting = scoreEnd(m.stones).counting.map((s) => s.id);
    const sorted = [...m.stones].filter((s) => !s.out).sort((a, b) => a.y - b.y);
    for (const stone of sorted) {
      const isDelivered = game.delivered && stone.id === game.delivered.id && game.phase === 'sliding';
      drawStone(ctx, stone, {
        spray: isDelivered && Math.hypot(stone.vx, stone.vy) > 1.6,
        ring: counting.includes(stone.id) && game.phase !== 'sliding' ? '#ffd166' : null,
      });
    }
    if (game.phase === 'sliding' && game.delivered && !game.delivered.out) {
      drawSweepers(ctx, game.delivered, Math.max(game.sweep, game.freeze ? 0.92 : 0), game.time);
    }
    if (game.screen === 'playing' && (game.phase === 'aim' || game.phase === 'charge') && !isAiTurn()) {
      const preview = previewPath(m.stones, m.blooms, { team: currentTeam(), ...game.aim });
      drawAim(ctx, preview, game.aim);
      // The stone waiting in the hack.
      const waiting = makeStone(currentTeam(), SHEET.hackX, 0);
      waiting.angle = game.aim.spin >= 0 ? 0.5 : -0.5;
      drawStone(ctx, waiting, { ring: 'rgba(255,209,102,0.85)' });
      drawGauges(ctx, game.aim);
    }
    if (game.phase === 'aiAim' && game.aiPreview) {
      drawAim(ctx, game.aiPreview, game.aiShot);
      const waiting = makeStone(1, SHEET.hackX, 0);
      drawStone(ctx, waiting, { ring: 'rgba(122,165,255,0.9)' });
    }
    drawHud(ctx, game);
  }
}

function addButton(label, x, y, w, h, action, sub, font) {
  game.buttons.push({ label, x, y, w, h, action, sub, font });
}

function drawMenu() {
  game.buttons = [];
  const nextSkip = SKIPS.find((s) => !game.ladder.beaten.includes(s.name)) ?? SKIPS[SKIPS.length - 1];
  game.ladderIndex = SKIPS.indexOf(nextSkip);
  drawPanel(ctx, 340, 128, 600, 470, 'WINTERMERE CURLING CLUB');
  ctx.fillStyle = '#a9c4e4';
  ctx.font = 'italic 16.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Frost blooms roughen the pebble: stones die early and run straight in them.', 640, 196);
  ctx.fillText('Sweep to polish the path — brush work saves weight and holds the line.', 640, 220);
  const bx = 440;
  const bw = 400;
  addButton(`Club Ladder — vs ${nextSkip.name}`, bx, 240, bw, 52, () => newMatch('ai', nextSkip),
    `${nextSkip.club} · ${nextSkip.style} · beaten ${game.ladder.beaten.length}/${SKIPS.length}`);
  addButton('Quick Match vs AI', bx, 308, bw, 46, () => newMatch('ai', SKIPS[game.difficulty]));
  addButton('Hot-Seat — Two Players', bx, 364, bw, 46, () => newMatch('hotseat', null));
  addButton('Practice Ice — Eight Draws', bx, 420, bw, 46, () => newPractice());
  addButton('How to Play', bx, 476, bw, 46, () => { game.screen = 'help'; });
  // Options row.
  addButton(`Ends: ${game.endsChoice}`, bx, 534, 126, 40, () => {
    game.endsChoice = game.endsChoice === 4 ? 6 : game.endsChoice === 6 ? 8 : 4;
    sound.uiTick();
  }, null, 15);
  addButton(`Stones: ${game.stonesChoice}`, bx + 137, 534, 126, 40, () => {
    game.stonesChoice = game.stonesChoice === 4 ? 6 : game.stonesChoice === 6 ? 8 : 4;
    sound.uiTick();
  }, null, 15);
  addButton(`AI: ${SKIPS[game.difficulty].name.split(' ')[0]}`, bx + 274, 534, 126, 40, () => {
    game.difficulty = (game.difficulty + 1) % SKIPS.length;
    sound.uiTick();
  }, null, 15);
  for (const b of game.buttons) drawButton(ctx, b, game.hover === b);
  if (game.ladder.trophies > 0) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(`Club champion ×${game.ladder.trophies} · ${game.ladder.wins} wins in ${game.ladder.matches} matches`, 640, 622);
  }
}

function drawHelp() {
  game.buttons = [];
  drawPanel(ctx, 290, 118, 700, 492, 'HOW TO PLAY');
  const lines = [
    ['Aim', 'Move the mouse: the dotted line is the unswept path, curl included.'],
    ['Curl', 'A / D (or Q / E) sets the turn. Out-turn curls right, in-turn left.'],
    ['Weight', 'Hold mouse or Space to charge, release to deliver. The gauge names'],
    ['', 'the weight — guard, draw, hack, takeout, peel.'],
    ['Sweep', 'While your stone slides, scrub the mouse or hold S. Sweeping cuts'],
    ['', 'drag and curl: it carries a light stone and holds its line.'],
    ['Frost blooms', 'White flowers on the ice. Inside one, drag rises and curl dies.'],
    ['', 'Play around them, or sweep hard through them.'],
    ['Scoring', 'Only the team with the stone closest to the button scores — one'],
    ['', 'point per stone closer than the opponent’s best.'],
    ['Hammer', 'The team that did not score throws last next end. Blank ends keep it.'],
    ['Rules', 'Hog line: a stone that stops short is removed. Free-guard zone:'],
    ['', 'in the first four stones, guards may not be removed from play.'],
    ['Keys', 'Arrows aim · M mute · P pause/menu · R restart match'],
  ];
  ctx.textAlign = 'left';
  lines.forEach(([head, text], i) => {
    const y = 196 + i * 26;
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(head, 340, y);
    ctx.fillStyle = '#eaf2fc';
    ctx.font = '16px Georgia, serif';
    ctx.fillText(text, 480, y);
  });
  addButton('Back', 540, 548, 200, 44, () => { game.screen = 'menu'; });
  for (const b of game.buttons) drawButton(ctx, b, game.hover === b);
}

function drawEndSummary() {
  game.buttons = [];
  const m = game.match;
  const r = game.lastEndResult;
  drawPanel(ctx, 390, 210, 500, 300, `END ${m.endIndex} COMPLETE`);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf2fc';
  ctx.font = '21px Georgia, serif';
  if (r.team === -1) {
    ctx.fillText('A blank end — no score.', 640, 300);
    ctx.fillText(`${game.names[m.hammer]} keeps the hammer.`, 640, 332);
  } else {
    ctx.fillStyle = TEAMS[r.team].light;
    ctx.font = '700 30px Georgia, serif';
    ctx.fillText(`${game.names[r.team]} score ${r.points}`, 640, 306);
    ctx.fillStyle = '#eaf2fc';
    ctx.font = '19px Georgia, serif';
    ctx.fillText(`Hammer passes to ${game.names[m.hammer]}.`, 640, 340);
  }
  ctx.font = '700 26px Georgia, serif';
  ctx.fillStyle = '#f2e7c9';
  ctx.fillText(`${game.names[0]}  ${m.scores[0]} — ${m.scores[1]}  ${game.names[1]}`, 640, 388);
  addButton(`Start End ${m.endIndex + 1}`, 490, 420, 300, 50, () => {
    m.startEnd();
    game.trail = [];
    game.screen = 'playing';
    maybeAiTurn();
  });
  for (const b of game.buttons) drawButton(ctx, b, game.hover === b);
}

function drawMatchEnd() {
  game.buttons = [];
  const m = game.match;
  const w = m.winner;
  drawPanel(ctx, 360, 196, 560, 330, w === -1 ? 'A DRAWN MATCH' : w === 0 ? 'WINTERMERE WINS' : `${game.names[1].toUpperCase()} WINS`);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 54px Georgia, serif';
  ctx.fillText(`${m.scores[0]} — ${m.scores[1]}`, 640, 322);
  ctx.fillStyle = '#eaf2fc';
  ctx.font = '19px Georgia, serif';
  const line = w === -1
    ? 'Honours even. The club buys both skips a round.'
    : w === 0
      ? (m.mode === 'ai' ? `You beat ${game.names[1]}. The ladder remembers.` : 'Crimson takes the match.')
      : (m.mode === 'ai' ? `${game.names[1]} holds the sheet this time.` : 'Royal takes the match.');
  ctx.fillText(line, 640, 362);
  if (game.ladder.beaten.length >= SKIPS.length) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText('★ Club champion — every skip beaten ★', 640, 396);
  }
  addButton('Rematch', 440, 428, 190, 50, () => {
    const skip = m.mode === 'ai' ? SKIPS[game.ladderIndex] : null;
    newMatch(m.mode, skip);
  });
  addButton('Clubhouse (Menu)', 650, 428, 190, 50, () => { game.screen = 'menu'; });
  for (const b of game.buttons) drawButton(ctx, b, game.hover === b);
}

function drawPracticeEnd() {
  game.buttons = [];
  drawPanel(ctx, 390, 210, 500, 300, 'PRACTICE COMPLETE');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 54px Georgia, serif';
  ctx.fillText(`${game.practice.score} pts`, 640, 322);
  ctx.fillStyle = '#eaf2fc';
  ctx.font = '19px Georgia, serif';
  ctx.fillText(`Closest draw: ${(game.practice.best ?? 0).toFixed(2)} m from the button`, 640, 362);
  ctx.fillText(game.practice.score >= 24 ? 'Championship touch.' : game.practice.score >= 15 ? 'Club-level weight control.' : 'The blooms are winning — sweep earlier.', 640, 392);
  addButton('Again', 460, 428, 170, 48, () => newPractice());
  addButton('Menu', 650, 428, 170, 48, () => { game.screen = 'menu'; });
  for (const b of game.buttons) drawButton(ctx, b, game.hover === b);
}

function draw() {
  game.hint = game.screen === 'playing'
    ? (game.phase === 'sliding'
      ? 'Scrub the mouse or hold S — brush work carries the stone and holds its line.'
      : isAiTurn()
        ? `${game.names[1]} to throw. Watch her line — she simulates every candidate shot.`
        : 'Mouse aims · A/D curl · hold mouse/Space for weight, release to deliver · M mute')
    : 'Wintermere Curling Club · offline · every stone simulated, frost and all';
  game.buttons = game.screen === 'playing' ? [] : game.buttons;
  drawScene();
  if (game.screen === 'menu') drawMenu();
  else if (game.screen === 'help') drawHelp();
  else if (game.screen === 'endSummary') drawEndSummary();
  else if (game.screen === 'matchEnd') drawMatchEnd();
  else if (game.screen === 'practiceEnd') drawPracticeEnd();
  void sx; void sy;
}

// ---------- input ----------

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const p = canvasPos(event);
  game.mouse.moved += Math.hypot(p.x - game.mouse.x, p.y - game.mouse.y);
  game.mouse.x = p.x;
  game.mouse.y = p.y;
  game.hover = game.buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) ?? null;
  if (game.screen === 'playing' && (game.phase === 'aim' || game.phase === 'charge') && !isAiTurn()) {
    const world = worldFromScreen(p.x, p.y);
    const angle = Math.atan2(world.y, Math.max(2, world.x - SHEET.hackX));
    game.aim.angle = Math.max(-0.16, Math.min(0.16, angle));
  }
});

canvas.addEventListener('mousedown', (event) => {
  const p = canvasPos(event);
  game.mouse.down = true;
  const button = game.buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (button && game.screen !== 'playing') {
    sound.uiTick();
    button.action();
    return;
  }
  if (game.screen === 'playing' && game.phase === 'aim' && !isAiTurn()) {
    game.phase = 'charge';
    game.charge = 0;
    game.chargeDir = 1;
  }
});

window.addEventListener('mouseup', () => {
  game.mouse.down = false;
  if (game.screen === 'playing' && game.phase === 'charge' && !isAiTurn()) {
    deliver(currentTeam(), { ...game.aim, kind: 'draw' });
  }
});

canvas.addEventListener('wheel', (event) => {
  if (game.screen === 'playing' && game.phase === 'aim') {
    game.aim.spin = Math.max(-1, Math.min(1, game.aim.spin + (event.deltaY > 0 ? -0.12 : 0.12)));
    event.preventDefault();
  }
}, { passive: false });

const keys = new Set();
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if (key === 'm') {
    sound.setMuted(!sound.isMuted());
    say(sound.isMuted() ? 'Sound off.' : 'Sound on — granite and brushes.');
  }
  if (key === 'p' || key === 'escape') game.screen = 'menu';
  if (key === 's') game.sweepHeld = true;
  if (game.screen !== 'playing') return;
  if (key === 'a' || key === 'q') game.aim.spin = Math.max(-1, game.aim.spin - 0.18);
  if (key === 'd' || key === 'e') game.aim.spin = Math.min(1, game.aim.spin + 0.18);
  if (key === 'arrowleft') game.aim.angle = Math.max(-0.16, game.aim.angle - 0.004);
  if (key === 'arrowright') game.aim.angle = Math.min(0.16, game.aim.angle + 0.004);
  if (key === 'arrowup') game.aim.spin = Math.min(1, game.aim.spin + 0.12);
  if (key === 'arrowdown') game.aim.spin = Math.max(-1, game.aim.spin - 0.12);
  if (key === ' ' && game.phase === 'aim' && !isAiTurn()) {
    game.phase = 'charge';
    game.charge = 0;
    game.chargeDir = 1;
    event.preventDefault();
  }
  if (key === 'r' && game.match) {
    const skip = game.match.mode === 'ai' ? SKIPS[game.ladderIndex] : null;
    newMatch(game.match.mode, skip);
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key === 's') game.sweepHeld = false;
  if (key === ' ' && game.screen === 'playing' && game.phase === 'charge' && !isAiTurn()) {
    deliver(currentTeam(), { ...game.aim, kind: 'draw' });
  }
});

// ---------- staged screenshot states (real renders of this code) ----------

function placeStone(team, x, y, angle = 0.6) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  game.match.stones.push(s);
  return s;
}

function stageShot(name) {
  const rng = seededRng(seed);
  game.match = new Match({ mode: 'ai', ends: 6, stones: 6, skill: 0.8, seed });
  game.names = ['You · Wintermere', 'June Castellan'];
  game.subtitle = 'June Castellan of Port Wintermere — guard-and-freeze tactician';
  const m = game.match;
  if (name === 'cover') {
    m.endIndex = 3;
    m.scores = [4, 3];
    m.endScores = [[2, 0], [0, 2], [2, 1]];
    m.hammer = 0;
    m.temperature = -3.4;
    m.thrown = [4, 5];
    m.shotNumber = 9;
    placeStone(1, SHEET.teeX - 0.55, 0.42, 1.1);
    placeStone(0, SHEET.teeX + 0.62, -0.55, 2.2);
    placeStone(1, SHEET.teeX + 1.15, 0.72, 0.2);
    placeStone(0, SHEET.teeX - 2.75, -0.3, 1.7);
    placeStone(1, SHEET.teeX - 3.5, 0.55, 2.9);
    placeStone(0, SHEET.teeX - 1.25, 0.95, 0.9);
    placeStone(1, SHEET.teeX - 0.95, -1.05, 2.0);
    placeStone(0, SHEET.teeX + 1.5, 0.15, 1.3);
    const sliding = placeStone(0, 16.9, -0.62, 0.5);
    sliding.vx = 2.1; sliding.vy = 0.12; sliding.spin = 0.85;
    game.delivered = sliding;
    game.phase = 'sliding';
    game.sweep = 0.92;
    for (let i = 0; i < 26; i++) {
      game.trail.push({ x: 16.9 - i * 0.42, y: -0.62 - Math.sin(i * 0.35) * 0.1, life: 1 - i / 30 });
    }
    say('Sweep! Your draw is curling around the guard toward the button.');
    game.freeze = true;
  } else if (name === 'aim') {
    m.endIndex = 1;
    m.scores = [2, 0];
    m.endScores = [[2, 0]];
    m.hammer = 1;
    m.temperature = -4.6;
    m.thrown = [2, 2];
    m.shotNumber = 4;
    placeStone(1, SHEET.teeX - 0.3, -0.5, 1.4);
    placeStone(0, SHEET.teeX + 0.85, 0.6, 2.6);
    placeStone(1, SHEET.teeX - 2.9, 0.28, 0.4);
    placeStone(0, SHEET.teeX - 3.6, -0.42, 1.9);
    game.aim = { angle: 0.014, speed: 6.9, spin: -0.85 };
    game.phase = 'aim';
    say('Your stone: in-turn takeout weight, threading past the frost bloom.');
    game.freeze = true;
  } else if (name === 'summary') {
    m.endIndex = 4;
    m.scores = [6, 4];
    m.endScores = [[2, 0], [0, 2], [2, 1], [2, 1]];
    m.hammer = 1;
    m.temperature = -3.8;
    m.thrown = [6, 6];
    m.shotNumber = 12;
    placeStone(0, SHEET.teeX - 0.22, 0.18, 0.8);
    placeStone(0, SHEET.teeX + 0.72, -0.66, 2.1);
    placeStone(1, SHEET.teeX + 1.3, 0.55, 1.2);
    placeStone(1, SHEET.teeX - 2.6, -0.35, 2.8);
    placeStone(0, SHEET.teeX - 3.3, 0.48, 0.3);
    for (let i = 0; i < 18; i++) {
      game.trail.push({ x: 20.4 - i * 0.34, y: -1.35 + Math.sin(i * 0.3) * 0.08, life: 1 - i / 24 });
    }
    game.lastEndResult = { team: 0, points: 2, counting: [] };
    game.screen = 'endSummary';
    say('End 4: Wintermere scores two behind the guard.');
    game.freeze = true;
  } else if (name === 'final') {
    m.endIndex = 5;
    m.scores = [6, 6];
    m.endScores = [[2, 0], [0, 2], [2, 1], [0, 2], [2, 1]];
    m.hammer = 0;
    m.temperature = -2.6;
    m.thrown = [5, 6];
    m.shotNumber = 11;
    placeStone(1, SHEET.teeX - 0.42, 0.3, 1.6);
    placeStone(0, SHEET.teeX + 0.95, -0.8, 2.4);
    placeStone(1, SHEET.teeX - 2.45, -0.22, 0.7);
    placeStone(0, SHEET.teeX - 3.15, 0.6, 1.1);
    placeStone(1, SHEET.teeX + 1.45, 0.85, 2.9);
    game.aim = { angle: -0.078, speed: 4.45, spin: 0.85 };
    game.phase = 'aim';
    say('Last stone of the match, scores level: the hammer draw for the club title.');
    game.freeze = true;
  }
  if (game.screen !== 'endSummary') game.screen = 'playing';
  void rng;
}

if (shotState) stageShot(shotState);
else {
  // A living sheet behind the menu.
  stageShot('cover');
  game.screen = 'menu';
  game.freeze = true;
  game.phase = 'sliding';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
