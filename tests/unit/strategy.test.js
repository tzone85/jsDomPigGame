import { describe, expect, it } from "vitest";
import { DIFFICULTIES, HOLD_AT, decide } from "../../src/game/strategy.js";

/** Minimal snapshot with sane defaults; override what the test cares about. */
function snap(overrides = {}) {
  return {
    names: ["a", "b"],
    scores: [0, 0],
    roundScore: 0,
    activePlayer: 0,
    lastDice: null,
    sixStreak: false,
    winner: null,
    target: 100,
    diceCount: 1,
    isOver: false,
    ...overrides,
  };
}

describe("decide", () => {
  it("exports the three difficulties", () => {
    expect(DIFFICULTIES).toEqual(["cautious", "balanced", "daring"]);
  });

  it("throws on an unknown difficulty", () => {
    expect(() => decide(snap(), "reckless")).toThrow(/unknown difficulty/);
  });

  it("always rolls with an empty round score", () => {
    for (const d of DIFFICULTIES) {
      expect(decide(snap(), d)).toBe("roll");
    }
  });

  it("holds as soon as the round score would win the game", () => {
    for (const d of DIFFICULTIES) {
      expect(decide(snap({ scores: [96, 0], roundScore: 4 }), d)).toBe("hold");
    }
  });

  it("each difficulty holds at its own threshold", () => {
    for (const d of DIFFICULTIES) {
      expect(decide(snap({ roundScore: HOLD_AT[d] - 1 }), d)).toBe("roll");
      expect(decide(snap({ roundScore: HOLD_AT[d] }), d)).toBe("hold");
    }
  });

  it("cautious holds below its threshold — thresholds are ordered", () => {
    expect(HOLD_AT.cautious).toBeLessThan(HOLD_AT.balanced);
    expect(HOLD_AT.balanced).toBeLessThan(HOLD_AT.daring);
  });

  it("daring keeps rolling past its threshold when far behind", () => {
    const behind = snap({ scores: [10, 40], roundScore: HOLD_AT.daring });
    expect(decide(behind, "daring")).toBe("roll");
    // …but not forever
    expect(decide(snap({ scores: [10, 40], roundScore: HOLD_AT.daring + 6 }), "daring")).toBe("hold");
  });

  it("daring pressure rule compares against the best OTHER player", () => {
    // active player 1 is themselves the leader — no pressure, normal threshold
    const leading = snap({ activePlayer: 1, scores: [5, 60], roundScore: HOLD_AT.daring });
    expect(decide(leading, "daring")).toBe("hold");
  });

  it("cautious banks a six-streak round rather than risk the wipe (one die)", () => {
    const risky = snap({ scores: [30, 0], roundScore: 6, sixStreak: true });
    expect(decide(risky, "cautious")).toBe("hold");
    // balanced shrugs it off
    expect(decide(risky, "balanced")).toBe("roll");
    // with nothing banked and a tiny round there is nothing to protect
    const nothingToLose = snap({ scores: [0, 0], roundScore: 6, sixStreak: true });
    expect(decide(nothingToLose, "cautious")).toBe("roll");
  });

  it("six-streak caution does not apply in two-dice mode", () => {
    const twoDice = snap({ scores: [30, 0], roundScore: 6, sixStreak: false, diceCount: 2 });
    expect(decide(twoDice, "cautious")).toBe("roll");
  });
});
