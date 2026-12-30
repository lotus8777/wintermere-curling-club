// Wintermere sheet physics: a shortened club sheet in metres, x down the
// sheet from the hack, y across it. Stones curl toward their spin as they
// slow, frost blooms roughen the ice, and sweeping polishes a stone's path.

export const SHEET = {
  length: 24.6,          // hack to back boards
  halfWidth: 2.42,       // centre line to side line
  hackX: 1.1,            // delivery point
  hogX: 14.6,            // far hog line
  teeX: 20.9,            // house centre
  backX: 22.95,          // back line
  houseR: 1.83,          // 12-foot ring
  stoneR: 0.29,
  friction: 0.52,        // m/s^2 of ice drag on clean pebble
  restitution: 0.94,
};

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, spin: 0, angle: Math.random() * 6.28,
    moving: false, out: false, touched: false, id: Math.random().toString(36).slice(2, 8),
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

// Frost blooms: rough patches where hoar frost has flowered on the pebble.
// Inside one, drag rises and curl dies — a stone dies early and runs straight.
export function frostAt(blooms, x, y) {
  let f = 0;
  for (const b of blooms) {
    const dx = (x - b.x) / b.rx;
    const dy = (y - b.y) / b.ry;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1) f = Math.max(f, (1 - d2) * b.strength);
  }
  return f;
}

export function makeBlooms(rng, endIndex, count) {
  const blooms = [];
  for (let i = 0; i < count; i++) {
    blooms.push({
      x: 8.5 + rng() * 12.5,
      y: (rng() * 2 - 1) * 1.55,
      rx: 1.1 + rng() * 1.7,
      ry: 0.42 + rng() * 0.5,
      strength: 0.55 + rng() * 0.75,
      seed: Math.floor(rng() * 1e9),
      endIndex,
    });
  }
  return blooms;
}

// One physics step. `sweep` is 0..1 of brush work in front of `sweptId`.
// Returns collision events [{a, b, speed}] for sound and commentary.
export function stepPhysics(stones, blooms, dt, sweep = 0, sweptId = null) {
  const events = [];
  const sub = 2;
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (s.out) continue;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed < 0.004) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      s.moving = true;
      const frost = frostAt(blooms, s.x, s.y);
      const brushed = s.id === sweptId ? sweep : 0;
      let drag = SHEET.friction * (1 + frost * 0.62) * (1 - brushed * 0.38);
      // Curl: lateral acceleration toward the spin side, growing as the
      // stone slows, killed by frost and by sweeping.
      const curl = s.spin * 0.062 * (3.4 / Math.max(speed, 0.85))
        * (1 - frost * 0.85) * (1 - brushed * 0.62);
      const px = -s.vy / speed;
      const py = s.vx / speed;
      s.vx += px * curl * h;
      s.vy += py * curl * h;
      const ns = Math.max(0, speed - drag * h);
      const scale = speed > 0 ? ns / speed : 0;
      s.vx *= scale; s.vy *= scale;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * (0.55 + speed * 0.16);
      s.spin *= Math.pow(0.86, h);
      if (Math.abs(s.y) > SHEET.halfWidth + SHEET.stoneR * 0.4 || s.x > SHEET.backX + SHEET.stoneR) {
        s.out = true; s.moving = false; s.vx = 0; s.vy = 0;
      }
    }
    // Stone-stone collisions: equal masses, near-elastic, a little spin
    // handed across the contact.
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (a.out) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (b.out) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = SHEET.stoneR * 2;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (min - d) / 2 + 0.0005;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const along = rvx * nx + rvy * ny;
        if (along < 0) {
          const impulse = -(1 + SHEET.restitution) * along / 2;
          a.vx -= impulse * nx; a.vy -= impulse * ny;
          b.vx += impulse * nx; b.vy += impulse * ny;
          const handed = a.spin * 0.22;
          b.spin += handed;
          a.spin -= handed * 0.6;
          a.touched = true; b.touched = true;
          events.push({ a, b, speed: -along });
        }
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && Math.hypot(s.vx, s.vy) > 0.01);
}

// Run a cloned position to rest; used by the AI and the aim preview.
export function simulate(stones, blooms, maxSeconds = 26) {
  const sim = cloneStones(stones);
  const dt = 1 / 60;
  let t = 0;
  while (t < maxSeconds && anyMoving(sim)) {
    stepPhysics(sim, blooms, dt);
    t += dt;
  }
  for (const s of sim) { s.vx = 0; s.vy = 0; s.moving = false; }
  return sim;
}

// The dotted line a skip sees: where this delivery would run, unswept.
export function previewPath(stones, blooms, shot) {
  const sim = cloneStones(stones);
  const stone = makeStone(shot.team, SHEET.hackX, 0);
  stone.vx = Math.cos(shot.angle) * shot.speed;
  stone.vy = Math.sin(shot.angle) * shot.speed;
  stone.spin = shot.spin;
  sim.push(stone);
  const points = [{ x: stone.x, y: stone.y }];
  const dt = 1 / 60;
  let t = 0;
  let hitAt = null;
  while (t < 26 && anyMoving(sim)) {
    const ev = stepPhysics(sim, blooms, dt);
    if (ev.length && !hitAt) hitAt = { x: stone.x, y: stone.y };
    t += dt;
    if (points.length === 0 || Math.hypot(stone.x - points[points.length - 1].x, stone.y - points[points.length - 1].y) > 0.55) {
      points.push({ x: stone.x, y: stone.y });
    }
    if (stone.out) break;
  }
  return { points, rest: { x: stone.x, y: stone.y, out: stone.out }, hitAt, final: sim };
}

export function distToButton(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return !s.out && distToButton(s) <= SHEET.houseR + SHEET.stoneR;
}

export function isGuard(s) {
  return !s.out && s.x < SHEET.teeX - SHEET.houseR && s.x > SHEET.hogX && Math.abs(s.y) < 1.5;
}

// End scoring: only the team owning the closest stone scores, one point per
// stone closer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((s) => inHouse(s)).sort((a, b) => distToButton(a) - distToButton(b));
  if (!live.length) return { team: -1, points: 0, counting: [] };
  const team = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}

// Shot weight vocabulary a skip actually uses, for the gauge and commentary.
export function weightName(speed) {
  if (speed < 3.4) return 'guard weight';
  if (speed < 4.15) return 'front-house weight';
  if (speed < 4.85) return 'draw weight';
  if (speed < 5.6) return 'hack weight';
  if (speed < 6.6) return 'control weight';
  if (speed < 7.8) return 'normal takeout';
  if (speed < 9.2) return 'peel weight';
  return 'board weight';
}
