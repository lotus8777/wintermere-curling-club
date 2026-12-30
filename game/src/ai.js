// The opposing skip. She does not use a script: for every candidate line,
// weight and turn she simulates the whole shot on a cloned sheet — frost,
// curl and collisions included — and keeps the resting position she likes
// best. Difficulty is how wide she searches and how much her hand shakes.

import { SHEET, makeStone, simulate, scoreEnd, distToButton, inHouse, isGuard } from './physics.js';

export const SKIPS = [
  { name: 'Maren Holt', club: 'Wintermere', style: 'patient draw player', skill: 0.42, colour: '#b83a48', quip: 'Ice first, heroics later.' },
  { name: 'Tomasz Rybak', club: 'Kraków Granite', style: 'heavy takeout hand', skill: 0.55, colour: '#2e6fb7', quip: 'If it stands, it can fall.' },
  { name: 'Aila Korhonen', club: 'Rovaniemi', style: 'frost reader', skill: 0.68, colour: '#2e8b74', quip: 'The blooms tell me where stones die.' },
  { name: 'June Castellan', club: 'Port Wintermere', style: 'guard-and-freeze tactician', skill: 0.8, colour: '#7a4fa3', quip: 'You may have the house. Behind my guard.' },
  { name: 'Old Fenwick', club: 'Wintermere, est. 1911', style: 'the club champion', skill: 0.93, colour: '#c98a1d', quip: 'Forty winters. Same sheet. My sheet.' },
];

// How good a resting position is for `team`, in rough points.
export function evaluate(stones, team, stonesLeftMine, stonesLeftTheirs) {
  const scored = scoreEnd(stones);
  let value = 0;
  if (scored.team === team) value += scored.points * 1.0;
  else if (scored.team === 1 - team) value -= scored.points * 1.0;
  const mine = stones.filter((s) => !s.out && s.team === team);
  const theirs = stones.filter((s) => !s.out && s.team !== team);
  for (const s of mine) {
    const d = distToButton(s);
    if (inHouse(s)) value += 0.34 * Math.max(0, 1 - d / (SHEET.houseR + 0.3));
    else if (isGuard(s)) value += 0.16;
  }
  for (const s of theirs) {
    const d = distToButton(s);
    if (inHouse(s)) value -= 0.34 * Math.max(0, 1 - d / (SHEET.houseR + 0.3));
    else if (isGuard(s)) value -= 0.16;
  }
  // Shot stone buried behind a guard is worth more than one in the open.
  const live = stones.filter((s) => inHouse(s)).sort((a, b) => distToButton(a) - distToButton(b));
  if (live.length) {
    const shot = live[0];
    const guardInFront = stones.some((g) => isGuard(g) && Math.abs(g.y - shot.y) < 0.62);
    if (guardInFront) value += shot.team === team ? 0.3 : -0.3;
  }
  // With the hammer and stones running out, a blank is better than a steal.
  if (stonesLeftMine > stonesLeftTheirs && scored.team === -1) value += 0.12;
  return value;
}

function candidateShots(stones, team, skill) {
  const shots = [];
  const targets = [];
  // Draws to spots in and around the house.
  const spots = [
    [SHEET.teeX, 0], [SHEET.teeX - 0.7, 0.45], [SHEET.teeX - 0.7, -0.45],
    [SHEET.teeX + 0.8, 0.5], [SHEET.teeX + 0.8, -0.5], [SHEET.teeX - 1.35, 0],
    [SHEET.teeX - 2.6, 0.35], [SHEET.teeX - 2.6, -0.35], [SHEET.teeX - 3.4, 0],
  ];
  for (const [x, y] of spots) targets.push({ x, y, kind: 'draw' });
  // Takeouts and freezes on every opposing stone that matters, plus taps
  // on our own.
  for (const s of stones) {
    if (s.out) continue;
    if (s.team !== team && (inHouse(s) || isGuard(s))) {
      targets.push({ x: s.x, y: s.y, kind: 'takeout' });
      targets.push({ x: s.x - 0.62, y: s.y, kind: 'freeze' });
    }
    if (s.team === team && inHouse(s)) targets.push({ x: s.x, y: s.y, kind: 'tap' });
  }
  const speedFor = (tx) => Math.sqrt(2 * SHEET.friction * Math.max(1, tx - SHEET.hackX));
  for (const t of targets) {
    const baseAngle = Math.atan2(t.y, t.x - SHEET.hackX);
    const drawSpeed = speedFor(t.x);
    const speeds = t.kind === 'takeout'
      ? [drawSpeed + 1.6, drawSpeed + 2.6, drawSpeed + 3.8]
      : t.kind === 'freeze'
        ? [drawSpeed + 0.25, drawSpeed + 0.55]
        : t.kind === 'tap'
          ? [drawSpeed + 0.7, drawSpeed + 1.3]
          : [drawSpeed - 0.12, drawSpeed + 0.1, drawSpeed + 0.34];
    const angleSteps = skill > 0.75 ? [-0.011, -0.005, 0, 0.005, 0.011] : [-0.009, 0, 0.009];
    for (const speed of speeds) {
      for (const da of angleSteps) {
        for (const spin of [-0.85, 0.85]) {
          // Aim off by the curl the turn will add, roughly.
          const curlDrift = spin * 0.028 * (t.x - SHEET.hackX) / Math.max(speed, 2);
          shots.push({
            angle: baseAngle + da - Math.atan2(curlDrift, t.x - SHEET.hackX),
            speed, spin, kind: t.kind,
          });
        }
      }
    }
  }
  return shots;
}

// Choose a shot. `rng` is seeded by the caller so screenshot states and
// replays are deterministic.
export function chooseShot(stones, blooms, team, skill, rng, stonesLeftMine = 0, stonesLeftTheirs = 0) {
  const candidates = candidateShots(stones, team, skill);
  let best = null;
  for (const shot of candidates) {
    const trial = stones.map((s) => ({ ...s }));
    const stone = makeStone(team, SHEET.hackX, 0);
    stone.vx = Math.cos(shot.angle) * shot.speed;
    stone.vy = Math.sin(shot.angle) * shot.speed;
    stone.spin = shot.spin;
    trial.push(stone);
    const rest = simulate(trial, blooms);
    let value = evaluate(rest, team, stonesLeftMine, stonesLeftTheirs);
    if (stone.out) value -= 0.55;
    if (!best || value > best.value) best = { ...shot, value };
  }
  // The hand shakes: weaker skips miss their line and weight by more.
  const shake = (1 - skill) * 0.016;
  best.angle += (rng() * 2 - 1) * shake;
  best.speed *= 1 + (rng() * 2 - 1) * (1 - skill) * 0.075;
  best.spin += (rng() * 2 - 1) * (1 - skill) * 0.3;
  return best;
}

// A name for what just happened, for the commentary line.
export function describeShot(before, after, team) {
  const was = scoreEnd(before);
  const now = scoreEnd(after);
  const removed = before.filter((s) => !s.out && s.team !== team).length
    - after.filter((s) => !s.out && s.team !== team).length;
  const mine = after.filter((s) => inHouse(s) && s.team === team)
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (removed >= 2) return 'Double takeout! The house breathes again.';
  if (removed === 1 && now.team === team) return 'Takeout made — shot stone changes hands.';
  if (removed === 1) return 'A stone is cleared out of the rings.';
  if (mine.length && distToButton(mine[0]) < 0.34 && was.team !== team) return 'Drawn to the button. Beautiful weight.';
  if (mine.length && distToButton(mine[0]) < 0.34) return 'Buried on the button.';
  if (now.team === team && now.points >= 3) return `Lying ${now.points}. The end is tilting.`;
  if (now.team === team && was.team !== team) return 'Shot stone taken.';
  const guard = after.some((s) => s.team === team && isGuard(s));
  if (guard && !mine.length) return 'A guard goes up in front of the house.';
  return 'The stone settles; the skips study the rings.';
}
