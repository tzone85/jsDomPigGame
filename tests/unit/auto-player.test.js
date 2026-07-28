import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutoPlayer } from "../../src/game/auto-player.js";
import { PigGame } from "../../src/game/pig-game.js";

function rngFrom(seq) { let i = 0; return () => { const v = seq[i % seq.length]; i++; return v; }; }
const r = (d) => (d - 1) / 6 + 0.001;

describe("createAutoPlayer", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("plays a computer seat until the game ends", () => {
    // Both seats computer, always rolls 5s → each turn: roll to 20, hold.
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 20 });
    const auto = createAutoPlayer(g, () => "balanced", { delay: 10 });
    vi.advanceTimersByTime(1000);
    expect(g.snapshot().isOver).toBe(true);
    expect(g.snapshot().winner).toBe(0);
    auto.dispose();
  });

  it("never acts on a human seat", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]) });
    const auto = createAutoPlayer(g, (i) => (i === 1 ? "balanced" : null), { delay: 10 });
    vi.advanceTimersByTime(500);
    // player 0 (human) is active and untouched
    expect(g.snapshot().activePlayer).toBe(0);
    expect(g.snapshot().roundScore).toBe(0);
    auto.dispose();
  });

  it("takes over when the turn passes to a computer seat, then stops", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]) });
    const auto = createAutoPlayer(g, (i) => (i === 1 ? "cautious" : null), { delay: 10 });
    // human plays: roll, hold → turn passes to the computer
    g.roll();
    g.hold();
    expect(g.snapshot().activePlayer).toBe(1);
    vi.advanceTimersByTime(500);
    const s = g.snapshot();
    // computer rolled 5s to ≥14 and held, handing the turn back
    expect(s.activePlayer).toBe(0);
    expect(s.scores[1]).toBeGreaterThanOrEqual(14);
    expect(s.roundScore).toBe(0);
    auto.dispose();
  });

  it("dispose cancels pending moves", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]) });
    const auto = createAutoPlayer(g, () => "balanced", { delay: 10 });
    auto.dispose();
    vi.advanceTimersByTime(500);
    expect(g.snapshot().roundScore).toBe(0);
    expect(g.snapshot().scores).toEqual([0, 0]);
  });

  it("does nothing once the game is over", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 10 });
    g.roll(); g.roll(); g.hold(); // player 0 wins
    const auto = createAutoPlayer(g, () => "balanced", { delay: 10 });
    vi.advanceTimersByTime(500);
    expect(g.snapshot().winner).toBe(0);
    auto.dispose();
  });

  it("re-reads the seat map on every move (seats can change mid-game)", () => {
    const seats = { 0: "balanced", 1: null };
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 20 });
    const auto = createAutoPlayer(g, (i) => seats[i], { delay: 10 });
    vi.advanceTimersByTime(15); // one computer roll for player 0
    expect(g.snapshot().roundScore).toBe(5);
    seats[0] = null; // player 0 becomes human mid-turn
    vi.advanceTimersByTime(500);
    expect(g.snapshot().roundScore).toBe(5); // no further moves
    auto.dispose();
  });
});
