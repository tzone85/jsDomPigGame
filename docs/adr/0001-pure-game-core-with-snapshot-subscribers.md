# ADR 0001: Pure game core with snapshot subscribers

Date: 2026-07-29
Status: Accepted

## Context

The original app kept all state in module-level globals (`scores`,
`roundScore`, `activePlayer`, `gamePlaying`) inside `app.js`. Logic and DOM
code were interleaved, so nothing could be unit tested and three real bugs
(wrong win target, a winner highlight that removed itself, a typo) shipped
unnoticed.

## Decision

Game logic lives in a pure `PigGame` class (`src/game/pig-game.js`) that
never touches the DOM. Callers mutate it through methods (`roll`, `hold`,
`reset`, `setTarget`, …) and read it only through `snapshot()`. The UI and
the auto-player register with `subscribe()` and re-render from each snapshot.
Randomness is injected via an `rng` option so tests are deterministic.

## Consequences

- The state machine is unit tested without a browser (29 tests, coverage
  gated in CI).
- Computer players reuse the same public surface as the UI — `strategy.js`
  reads snapshots, `auto-player.js` calls `roll()`/`hold()`.
- The DOM layer stays thin and its bugs stay in one file (`ui.js`).
- Every render pays for a full snapshot; fine at this size, revisit if the
  state grows.
