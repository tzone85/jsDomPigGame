/**
 * Pig dice game — pure state machine.
 *
 * Rules:
 *  - 2–4 players alternate turns.
 *  - On each turn the active player rolls 1 or 2 dice any number of times,
 *    adding each roll to their ROUND score.
 *  - Any die shows 1 → round score lost, turn passes.
 *  - One die: roll a 6 twice in a row → TOTAL score wiped, turn passes.
 *  - Two dice: roll a double six → TOTAL score wiped, turn passes.
 *  - "Hold" → round score added to total, turn passes.
 *  - First player to reach `targetScore` total wins.
 *
 * No DOM access; the UI subscribes to snapshot updates.
 */
export const DEFAULT_TARGET_SCORE = 100;
export const SIDES = 6;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export class PigGame {
  #names;
  #scores;
  #roundScore = 0;
  #active = 0;
  #lastDice = null;
  #sixStreak = false; // one-die mode: previous roll this turn was a 6
  #winner = null;
  #target;
  #diceCount;
  #rng;
  #listeners = new Set();

  constructor({
    targetScore = DEFAULT_TARGET_SCORE,
    diceCount = 1,
    players,
    playerCount = MIN_PLAYERS,
    rng = Math.random,
  } = {}) {
    this.#target = clampTarget(targetScore);
    this.#diceCount = clampDiceCount(diceCount);
    this.#names = normalizeNames(players ?? playerCount);
    this.#scores = this.#names.map(() => 0);
    this.#rng = rng;
  }

  get target() { return this.#target; }
  get activePlayer() { return this.#active; }
  get isOver() { return this.#winner !== null; }
  get winner() { return this.#winner; }

  snapshot() {
    return {
      names: [...this.#names],
      scores: [...this.#scores],
      roundScore: this.#roundScore,
      activePlayer: this.#active,
      lastDice: this.#lastDice ? [...this.#lastDice] : null,
      sixStreak: this.#sixStreak,
      winner: this.#winner,
      target: this.#target,
      diceCount: this.#diceCount,
      isOver: this.#winner !== null,
    };
  }

  subscribe(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  setTarget(value) {
    if (this.#anyMovesPlayed()) {
      return { ok: false, reason: "cannot change target after a roll" };
    }
    this.#target = clampTarget(value);
    this.#emit();
    return { ok: true };
  }

  setDiceCount(value) {
    if (this.#anyMovesPlayed()) {
      return { ok: false, reason: "cannot change dice count after a roll" };
    }
    this.#diceCount = clampDiceCount(value);
    this.#emit();
    return { ok: true };
  }

  setPlayerName(index, name) {
    if (!Number.isInteger(index) || index < 0 || index >= this.#names.length) {
      return { ok: false, reason: "no such player" };
    }
    const trimmed = String(name ?? "").trim();
    this.#names[index] = trimmed || `Player ${index + 1}`;
    this.#emit();
    return { ok: true };
  }

  roll() {
    if (this.isOver) return { ok: false, reason: "game over" };
    const dice = Array.from(
      { length: this.#diceCount },
      () => Math.floor(this.#rng() * SIDES) + 1,
    );
    this.#lastDice = dice;
    const doubleSix = this.#diceCount === 2
      ? dice[0] === 6 && dice[1] === 6
      : dice[0] === 6 && this.#sixStreak;
    if (doubleSix) {
      this.#scores[this.#active] = 0;
      this.#switchPlayer();
      this.#emit();
      return { ok: true, dice, event: "double-six-wipe" };
    }
    if (dice.includes(1)) {
      this.#switchPlayer();
      this.#emit();
      return { ok: true, dice, event: "rolled-one" };
    }
    this.#sixStreak = this.#diceCount === 1 && dice[0] === 6;
    this.#roundScore += dice.reduce((a, b) => a + b, 0);
    this.#emit();
    return { ok: true, dice, event: "added" };
  }

  hold() {
    if (this.isOver) return { ok: false, reason: "game over" };
    this.#scores[this.#active] += this.#roundScore;
    this.#roundScore = 0;
    this.#sixStreak = false;
    this.#lastDice = null;
    if (this.#scores[this.#active] >= this.#target) {
      this.#winner = this.#active;
      this.#emit();
      return { ok: true, event: "won" };
    }
    this.#switchPlayer();
    this.#emit();
    return { ok: true, event: "held" };
  }

  reset({ targetScore, diceCount, players } = {}) {
    if (players !== undefined) this.#names = normalizeNames(players);
    this.#scores = this.#names.map(() => 0);
    this.#roundScore = 0;
    this.#active = 0;
    this.#lastDice = null;
    this.#sixStreak = false;
    this.#winner = null;
    if (targetScore !== undefined) this.#target = clampTarget(targetScore);
    if (diceCount !== undefined) this.#diceCount = clampDiceCount(diceCount);
    this.#emit();
  }

  #switchPlayer() {
    this.#active = (this.#active + 1) % this.#names.length;
    this.#roundScore = 0;
    this.#sixStreak = false;
  }

  #anyMovesPlayed() {
    return this.#scores.some((s) => s > 0) || this.#roundScore > 0 || this.#lastDice !== null;
  }

  #emit() {
    const snap = this.snapshot();
    for (const fn of this.#listeners) fn(snap);
  }
}

function clampTarget(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_TARGET_SCORE;
  return Math.max(10, Math.min(1000, Math.floor(n)));
}

function clampDiceCount(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(2, Math.floor(n)));
}

function normalizeNames(players) {
  const raw = Array.isArray(players)
    ? players.map((p) => String(p ?? "").trim())
    : Array.from({ length: clampPlayerCount(players) }, () => "");
  const sized = raw.slice(0, MAX_PLAYERS);
  while (sized.length < MIN_PLAYERS) sized.push("");
  return sized.map((name, i) => name || `Player ${i + 1}`);
}

function clampPlayerCount(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return MIN_PLAYERS;
  return Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(n)));
}
