# wintermere-curling-club

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/lotus8777/wintermere-curling-club/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/lotus8777/wintermere-curling-club/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Wintermere Curling Club** — a complete curling match for the desktop browser, played top-down on a sheet where frost blooms flower on the pebble: inside a bloom, drag rises and curl dies, so stones die early and run straight unless the sweepers polish them through. Aim with a live curl preview, set the turn, charge the weight by its skip's name (guard, draw, hack, takeout, peel), then scrub the brush while the stone slides. Full rules — ends, hammer, hog line, free-guard zone, house scoring — against an AI skip who simulates every candidate draw, guard, freeze and takeout on a cloned sheet before choosing, across a five-skip club ladder; plus hot-seat two-player and an eight-draw practice ice. Synthesised granite, brush and chime sounds, no assets, no network.

## How to play

- **Mouse** aims (the dotted line is the unswept path, curl included); **A/D** or **Q/E** set in-turn/out-turn; hold **mouse/Space** to charge weight, release to deliver.
- **Sweep** by scrubbing the mouse or holding **S** while your stone slides — brush work cuts drag and curl, carrying a light stone and holding its line through frost blooms.
- Modes: **Club Ladder** (five named skips of rising skill, progress saved), **Quick Match**, **Hot-Seat** two players, **Practice** eight draws scored by ring. Ends (4/6/8) and stones per end (4/6/8) are selectable.
- **M** mutes, **P/Esc** returns to the clubhouse, **R** restarts the match. Deterministic screenshot states: `?shot=cover|aim|summary|final&seed=11`.

## Layout

- `game/` — the static game (`index.html`, `src/physics.js`, `src/ai.js`, `src/state.js`, `src/render.js`, `src/audio.js`, `src/main.js`)
- `screenshots/` — four real 1280×720 captures of the shot states
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output`, writes `dossier.json`

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=gvm444ds&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
