# Pig Game

Browser dice game — first player to reach the target score wins.

[![CI](https://github.com/tzone85/jsDomPigGame/actions/workflows/ci.yml/badge.svg)](https://github.com/tzone85/jsDomPigGame/actions/workflows/ci.yml)
![Node 20+](https://img.shields.io/badge/node-20%2B-339933)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

Originally a single `app.js` + `challenges.js` pair with module-level globals
(`var scores, roundScore, activePlayer, gamePlaying`) and three real bugs
(see below). The rewrite extracts a pure `PigGame` state machine and lets the
UI subscribe to snapshots.

## Bugs fixed during the port

| File / line (original)   | Bug                                                                                       |
|--------------------------|-------------------------------------------------------------------------------------------|
| `app.js:47`              | Win condition `>= 20` instead of `>= 100` (the comment on line 8 says "100 points wins"). Now configurable via `setTarget` + UI input. |
| `app.js:50-51`           | Adds `winner` class then *immediately* removes it — the winning panel never highlights. Fixed in the render layer; UI test asserts the class survives. |
| `app.js:11` (and challenges.js) | Module-level globals — untestable. Extracted into a `PigGame` class with private fields and a `subscribe()` API. |
| `app.js:105`             | Typo: `htmlm`.                                                                            |

## Game rules

- 2–4 players (editable names) alternate turns.
- The active player rolls one or two dice any number of times, adding each roll to their **round** score.
- Any die shows a **1** → round score lost, turn passes.
- One die: a **6 twice in a row** wipes your **total**. Two dice: a **double six** in one roll does.
- **Hold** → round score added to total, turn passes.
- First to reach the configurable `target` (default 100) wins.

Any seat can be a computer: **cautious**, **balanced** or **daring**
(a pure strategy module — see [docs/GAME.md](docs/GAME.md)). Per-player
stats and game history persist in localStorage. Dark mode included.

![Game states](docs/game-states.svg)

## Architecture

![Architecture overview](docs/architecture.svg)

The overview above is a hand-authored SVG — edit `docs/architecture.svg`
directly. Decisions are recorded in [docs/adr/](docs/adr/).

![Component diagram](docs/architecture/component.svg)

![Sequence — roll](docs/architecture/sequence_roll.svg)

![Deployment](docs/architecture/deployment.svg)

Diagrams are PlantUML under `docs/architecture/*.puml`; rendered SVGs are checked in. Regenerate with `./scripts/render_diagrams.sh`.

## Quick start

```
npm install
npm start            # vite dev server
npm run build        # produces dist/
npm run preview      # serves dist/
npm test             # vitest + coverage (90% gate on src/game/**)
npm run test:e2e     # playwright vs preview
npm run lint
```

## Project layout

```
src/
├── main.js               # entry — wires storage + game + UI, exposes window.__pig
├── ui.js                 # DOM bindings, settings, stats panel, theme toggle
├── game/
│   ├── pig-game.js       # PURE PigGame state machine (2-4 players, 1-2 dice)
│   ├── strategy.js       # PURE computer strategy (cautious/balanced/daring)
│   └── auto-player.js    # timer driver that plays computer seats
├── storage/
│   ├── adapter.js        # localStorage/memory key-value adapters
│   └── stats.js          # per-player stats + game history store
└── styles/main.css       # design tokens, light + dark themes
public/                   # dice-1..6.png
tests/unit/               # vitest suites per module
tests/e2e/play.spec.js    # Playwright flows (human, computer, dark mode, 4p)
docs/GAME.md              # public surface + docs/game-states.svg
docs/architecture.svg     # hand-authored module overview
docs/architecture/        # detailed PlantUML + SVGs
docs/adr/                 # architecture decision records
.github/workflows/ci.yml
```

## Tests

| Suite                            | Count   | What                                                                                |
|----------------------------------|---------|--------------------------------------------------------------------------------------|
| `tests/unit/pig-game.test.js`    | 29      | State machine: rolls, busts, wipes (1 and 2 dice), 2-4 players, names, settings      |
| `tests/unit/strategy.test.js`    | 10      | Pure decide(): thresholds, win-grab, pressure, six-streak caution                    |
| `tests/unit/auto-player.test.js` | 6       | Computer seats play, humans untouched, dispose, live seat changes                    |
| `tests/unit/storage.test.js`     | 12      | Adapters (round-trip, broken store, corrupt JSON), stats aggregates + history cap    |
| `tests/unit/ui.test.js`          | 12      | Render, controls, settings, dark mode, stats panel, name escaping, winner regression |
| `tests/e2e/play.spec.js`         | 4       | Human flow, computer-vs-computer game + persisted stats, dark mode, four players     |
| **Total**                        | **73**  | 90% line / 85% branch gate on `src/game/**` + `src/storage/**`                       |

## License

MIT — see [LICENSE](LICENSE).
