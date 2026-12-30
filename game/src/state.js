// Match rules: ends, hammer, hog line, the free-guard zone, and scoring.
// Team 0 is the player (crimson), team 1 the opponent (royal blue) unless a
// hot-seat game renames them.

import { SHEET, makeBlooms, scoreEnd, isGuard } from './physics.js';

export const TEAMS = [
  { name: 'Wintermere', short: 'WIN', colour: '#c22f42', light: '#ff7a8a', dark: '#7d1626' },
  { name: 'Visitors', short: 'VIS', colour: '#2456c8', light: '#7aa5ff', dark: '#142f73' },
];

export function seededRng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Match {
  constructor(options = {}) {
    this.endsTotal = options.ends ?? 6;
    this.stonesPerEnd = options.stones ?? 6; // per team
    this.mode = options.mode ?? 'ai'; // 'ai' | 'hotseat' | 'practice'
    this.skill = options.skill ?? 0.68;
    this.opponentName = options.opponentName ?? 'Aila Korhonen';
    this.rng = seededRng(options.seed ?? 20261228);
    this.endIndex = 0; // 0-based
    this.scores = [0, 0];
    this.endScores = []; // per end: [a, b]
    this.hammer = 0; // team throwing last this end
    this.temperature = -4.5;
    this.startEnd();
  }

  startEnd() {
    this.stones = [];
    this.thrown = [0, 0];
    // Frost blooms thicken as the match wears on and the hall warms.
    const bloomCount = 3 + Math.min(4, this.endIndex);
    this.blooms = makeBlooms(this.rng, this.endIndex, bloomCount);
    this.temperature = -5.2 + this.endIndex * 0.55 + this.rng() * 0.4;
    this.shotNumber = 0;
    this.lastCall = '';
  }

  get totalShots() { return this.stonesPerEnd * 2; }
  get endOver() { return this.shotNumber >= this.totalShots; }
  get matchOver() { return this.endIndex >= this.endsTotal; }

  // Non-hammer throws first; teams alternate.
  get turnTeam() {
    const first = 1 - this.hammer;
    return this.shotNumber % 2 === 0 ? first : this.hammer;
  }

  stonesLeft(team) {
    return this.stonesPerEnd - this.thrown[team];
  }

  registerThrow(team) {
    this.thrown[team]++;
    this.shotNumber++;
  }

  // After a stone rests: hog-line removal and the free-guard zone.
  // `before` is a snapshot of {id, x, y, out} from before the delivery.
  settle(delivered, before) {
    const notes = [];
    if (delivered && !delivered.out && !delivered.touched && delivered.x < SHEET.hogX) {
      delivered.out = true;
      notes.push('Hogged — the stone never crossed the hog line and is removed.');
    }
    // Free-guard zone: in the first four stones of the end, an opponent's
    // guard may not be removed from play; if it is, it is replaced and the
    // delivered stone is taken off.
    if (this.shotNumber <= 4 && delivered) {
      for (const prev of before) {
        if (prev.team === delivered.team || prev.out) continue;
        const now = this.stones.find((s) => s.id === prev.id);
        const wasGuard = prev.x > SHEET.hogX && prev.x < SHEET.teeX - SHEET.houseR && Math.abs(prev.y) < 1.5;
        if (wasGuard && now && now.out) {
          now.out = false;
          now.x = prev.x; now.y = prev.y; now.vx = 0; now.vy = 0;
          delivered.out = true;
          notes.push('Free-guard zone: the guard is replaced and the delivered stone comes off.');
        }
      }
    }
    for (const s of this.stones) { s.vx = 0; s.vy = 0; s.moving = false; }
    return notes;
  }

  finishEnd() {
    const result = scoreEnd(this.stones);
    const row = [0, 0];
    if (result.team >= 0) {
      row[result.team] = result.points;
      this.scores[result.team] += result.points;
      this.hammer = 1 - result.team;
    }
    // A blank end keeps the hammer where it is.
    this.endScores.push(row);
    this.endIndex++;
    return result;
  }

  get winner() {
    if (this.scores[0] === this.scores[1]) return -1;
    return this.scores[0] > this.scores[1] ? 0 : 1;
  }

  snapshot() {
    return this.stones.map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y, out: s.out }));
  }

  guardCount(team) {
    return this.stones.filter((s) => s.team === team && isGuard(s)).length;
  }
}

// Club ladder progress, kept in localStorage by main.js.
export const LADDER_KEY = 'wintermere-ladder-v1';
export function loadLadder() {
  try {
    const raw = localStorage.getItem(LADDER_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* private mode */ }
  return { beaten: [], trophies: 0, matches: 0, wins: 0 };
}
export function saveLadder(ladder) {
  try { localStorage.setItem(LADDER_KEY, JSON.stringify(ladder)); } catch { /* ignore */ }
}
