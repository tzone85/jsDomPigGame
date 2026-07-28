# Pig Game — public surface

Game logic never touches the DOM. The UI subscribes to snapshots.

![Game states](game-states.svg)

## `src/game/pig-game.js`

`new PigGame({ targetScore, diceCount, players, playerCount, rng })`

- `players`: 2–4 names (blank names get defaults). Or pass `playerCount`.
- `diceCount`: 1 or 2. One die: two 6s in a row wipe your total. Two dice:
  a double six in one roll wipes it; any single 1 just ends the turn.
- `rng`: inject for deterministic tests.

Methods: `roll()`, `hold()`, `reset(opts)`, `setTarget(n)`, `setDiceCount(n)`,
`setPlayerName(i, name)`, `snapshot()`, `subscribe(fn)`.
Mutators return `{ ok, event?, reason? }`. `snapshot()` gives
`{ names, scores, roundScore, activePlayer, lastDice, sixStreak, winner, target, diceCount, isOver }`.
Target and dice count lock once the first roll happens; `reset` unlocks them.

## `src/game/strategy.js`

`decide(snapshot, difficulty)` → `"roll"` or `"hold"`. Pure, no randomness.
Difficulties (`DIFFICULTIES`): `cautious` banks at 14 and bails out of a
six streak, `balanced` banks at 20, `daring` banks at 27 and presses harder
when 20+ behind the leader. Thresholds are exported as `HOLD_AT`.

## `src/game/auto-player.js`

`createAutoPlayer(game, getDifficulty, { delay })` → `{ poke, dispose }`.
Subscribes to the game and plays any seat where `getDifficulty(index)`
returns a difficulty (null means human). One move per `delay` ms.
`poke()` re-checks the current seat; `dispose()` stops everything.

## `src/storage/adapter.js`

`createLocalStorageAdapter(storage?)` and `createMemoryAdapter()` share one
interface: `get(key)` (parsed value or null), `set(key, value)` (false on
failure), `remove(key)`. JSON and storage errors stay inside the adapter.

## `src/storage/stats.js`

`createStatsStore(adapter, key?)`. `recordGame({ names, scores, winner,
target, diceCount, finishedAt })` updates per-name aggregates
(`games`, `wins`, `bestScore`, `totalPoints`) and prepends to a history
capped at `HISTORY_LIMIT` (50). Read with `statsFor(name)`, `allStats()`,
`history()`; wipe with `clear()`.

## `src/ui.js`

`mount(root, game, { statsStore, prefs, autoDelay })` → `{ unmount }`.
Renders panels, settings (target, dice, players, seats), stats and the
dark-mode toggle (persisted under `pig.theme.v1` via `prefs`).
