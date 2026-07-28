import { describe, expect, it, vi } from "vitest";
import { PigGame } from "../../src/game/pig-game.js";

/** Build an RNG that returns the next number in `sequence` each call (cycles). */
function rngFrom(sequence) {
  let i = 0;
  return () => {
    const v = sequence[i % sequence.length];
    i++;
    return v;
  };
}

// helper: convert a desired dice value (1..6) into the 0..1 RNG output PigGame uses
const r = (dice) => (dice - 1) / 6 + 0.001; // small offset to avoid boundary

describe("PigGame initial state", () => {
  it("starts with 0/0 scores, player 0 active, target 100", () => {
    const g = new PigGame();
    const s = g.snapshot();
    expect(s.scores).toEqual([0, 0]);
    expect(s.roundScore).toBe(0);
    expect(s.activePlayer).toBe(0);
    expect(s.target).toBe(100);
    expect(s.diceCount).toBe(1);
    expect(s.isOver).toBe(false);
  });

  it("clamps target between 10 and 1000", () => {
    expect(new PigGame({ targetScore: 1 }).target).toBe(10);
    expect(new PigGame({ targetScore: 9999 }).target).toBe(1000);
    expect(new PigGame({ targetScore: "abc" }).target).toBe(100);
  });

  it("defaults player names, accepts custom ones", () => {
    expect(new PigGame().snapshot().names).toEqual(["Player 1", "Player 2"]);
    const g = new PigGame({ players: ["Ada", "Grace", "Alan"] });
    expect(g.snapshot().names).toEqual(["Ada", "Grace", "Alan"]);
    expect(g.snapshot().scores).toEqual([0, 0, 0]);
  });

  it("clamps player count to 2..4 and fills blank names", () => {
    expect(new PigGame({ players: ["Solo"] }).snapshot().names).toEqual(["Solo", "Player 2"]);
    expect(new PigGame({ players: ["a", "b", "c", "d", "e"] }).snapshot().names.length).toBe(4);
    expect(new PigGame({ players: ["", "  ", "Zed"] }).snapshot().names).toEqual([
      "Player 1", "Player 2", "Zed",
    ]);
  });

  it("clamps dice count to 1 or 2", () => {
    expect(new PigGame({ diceCount: 0 }).snapshot().diceCount).toBe(1);
    expect(new PigGame({ diceCount: 2 }).snapshot().diceCount).toBe(2);
    expect(new PigGame({ diceCount: 7 }).snapshot().diceCount).toBe(2);
    expect(new PigGame({ diceCount: "x" }).snapshot().diceCount).toBe(1);
  });
});

describe("roll (one die)", () => {
  it("adds non-1 dice to round score", () => {
    const g = new PigGame({ rng: rngFrom([r(4)]) });
    const out = g.roll();
    expect(out.dice).toEqual([4]);
    expect(out.event).toBe("added");
    expect(g.snapshot().roundScore).toBe(4);
  });

  it("rolling a 1 zeros round score and passes turn", () => {
    const g = new PigGame({ rng: rngFrom([r(3), r(1)]) });
    g.roll();
    expect(g.snapshot().roundScore).toBe(3);
    g.roll();
    expect(g.snapshot().roundScore).toBe(0);
    expect(g.snapshot().activePlayer).toBe(1);
  });

  it("double 6 wipes total score and passes turn", () => {
    const g = new PigGame({ rng: rngFrom([r(6), r(6)]) });
    g.roll(); // first 6 — added to round
    expect(g.snapshot().roundScore).toBe(6);
    expect(g.snapshot().sixStreak).toBe(true);
    g.roll(); // second 6 — wipes total
    const s = g.snapshot();
    expect(s.scores[0]).toBe(0);
    expect(s.roundScore).toBe(0);
    expect(s.activePlayer).toBe(1);
    expect(s.sixStreak).toBe(false);
  });

  it("hold then double-6-on-next-turn doesn't apply (streak cleared on hold)", () => {
    const g = new PigGame({ rng: rngFrom([r(6), r(6)]) });
    g.roll();
    g.hold();
    expect(g.snapshot().scores[0]).toBe(6);
    expect(g.snapshot().activePlayer).toBe(1);
    g.roll();
    expect(g.snapshot().roundScore).toBe(6);
    expect(g.snapshot().scores[1]).toBe(0);
  });
});

describe("roll (two dice)", () => {
  it("adds the sum of both dice to round score", () => {
    const g = new PigGame({ diceCount: 2, rng: rngFrom([r(3), r(5)]) });
    const out = g.roll();
    expect(out.dice).toEqual([3, 5]);
    expect(out.event).toBe("added");
    expect(g.snapshot().roundScore).toBe(8);
  });

  it("any single 1 loses the round and passes the turn", () => {
    const g = new PigGame({ diceCount: 2, rng: rngFrom([r(4), r(4), r(1), r(5)]) });
    g.roll(); // 4+4
    const out = g.roll(); // [1, 5]
    expect(out.event).toBe("rolled-one");
    expect(g.snapshot().roundScore).toBe(0);
    expect(g.snapshot().activePlayer).toBe(1);
  });

  it("double six in one roll wipes the total", () => {
    const g = new PigGame({
      diceCount: 2,
      rng: rngFrom([r(2), r(2), r(3), r(3), r(6), r(6)]),
    });
    g.roll(); g.hold(); // p0 banks 4
    g.roll(); g.hold(); // p1 banks 6
    const out = g.roll(); // p0 rolls [6,6]
    expect(out.event).toBe("double-six-wipe");
    expect(g.snapshot().scores[0]).toBe(0);
    expect(g.snapshot().scores[1]).toBe(6);
    expect(g.snapshot().activePlayer).toBe(1);
  });

  it("snake eyes ([1,1]) is a plain bust, not a wipe", () => {
    const g = new PigGame({ diceCount: 2, rng: rngFrom([r(4), r(4), r(1), r(1)]) });
    g.roll();
    g.hold(); // p0 banks 8
    const out = g.roll(); // p1 rolls [1,1]
    expect(out.event).toBe("rolled-one");
    expect(g.snapshot().scores[1]).toBe(0);
    expect(g.snapshot().scores[0]).toBe(8);
  });

  it("a single 6 followed by another 6 next roll does NOT wipe (per-roll rule)", () => {
    const g = new PigGame({ diceCount: 2, rng: rngFrom([r(6), r(3), r(6), r(2)]) });
    g.roll(); // [6,3]
    g.roll(); // [6,2]
    expect(g.snapshot().roundScore).toBe(17);
    expect(g.snapshot().scores[0]).toBe(0);
  });
});

describe("multiplayer rotation", () => {
  it("turn passes 0 → 1 → 2 → 0 with three players", () => {
    const g = new PigGame({ players: ["a", "b", "c"], rng: rngFrom([r(3)]) });
    g.roll(); g.hold();
    expect(g.snapshot().activePlayer).toBe(1);
    g.roll(); g.hold();
    expect(g.snapshot().activePlayer).toBe(2);
    g.roll(); g.hold();
    expect(g.snapshot().activePlayer).toBe(0);
    expect(g.snapshot().scores).toEqual([3, 3, 3]);
  });

  it("any of four players can win", () => {
    const g = new PigGame({ playerCount: 4, targetScore: 10, rng: rngFrom([r(5)]) });
    g.roll(); g.hold(); // p0: 5
    g.roll(); g.hold(); // p1: 5
    g.roll(); g.hold(); // p2: 5
    g.roll(); g.roll(); g.hold(); // p3: 10 → wins
    const s = g.snapshot();
    expect(s.isOver).toBe(true);
    expect(s.winner).toBe(3);
  });
});

describe("player names", () => {
  it("setPlayerName renames a player at any time", () => {
    const g = new PigGame({ rng: rngFrom([r(3)]) });
    g.roll();
    expect(g.setPlayerName(1, "  Bea ").ok).toBe(true);
    expect(g.snapshot().names[1]).toBe("Bea");
  });

  it("rejects bad index and falls back to default for empty names", () => {
    const g = new PigGame();
    expect(g.setPlayerName(9, "x").ok).toBe(false);
    g.setPlayerName(0, "   ");
    expect(g.snapshot().names[0]).toBe("Player 1");
  });
});

describe("hold", () => {
  it("commits round score to total + passes turn", () => {
    const g = new PigGame({ rng: rngFrom([r(4), r(2)]) });
    g.roll(); g.roll();
    expect(g.snapshot().roundScore).toBe(6);
    g.hold();
    const s = g.snapshot();
    expect(s.scores[0]).toBe(6);
    expect(s.activePlayer).toBe(1);
  });

  it("hitting target on hold ends the game (REGRESSION: original capped at 20 not 100)", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]) , targetScore: 10 });
    g.roll(); g.roll(); g.hold();
    const s = g.snapshot();
    expect(s.isOver).toBe(true);
    expect(s.winner).toBe(0);
  });

  it("further roll/hold after game over is rejected", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 10 });
    g.roll(); g.roll(); g.hold();
    expect(g.roll().ok).toBe(false);
    expect(g.hold().ok).toBe(false);
  });
});

describe("setTarget", () => {
  it("allowed before any move is made", () => {
    const g = new PigGame();
    expect(g.setTarget(50).ok).toBe(true);
    expect(g.target).toBe(50);
  });

  it("rejected after a roll", () => {
    const g = new PigGame({ rng: rngFrom([r(3)]) });
    g.roll();
    expect(g.setTarget(50).ok).toBe(false);
  });

  it("allowed again after reset", () => {
    const g = new PigGame({ rng: rngFrom([r(3)]) });
    g.roll(); g.hold();
    g.reset();
    expect(g.setTarget(50).ok).toBe(true);
  });
});

describe("setDiceCount", () => {
  it("allowed before any move, rejected after", () => {
    const g = new PigGame({ rng: rngFrom([r(3)]) });
    expect(g.setDiceCount(2).ok).toBe(true);
    expect(g.snapshot().diceCount).toBe(2);
    g.roll();
    expect(g.setDiceCount(1).ok).toBe(false);
  });
});

describe("reset", () => {
  it("zeros everything, sends back to player 0, optionally changes settings", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 50 });
    g.roll(); g.roll(); g.hold();
    g.reset({ targetScore: 30, diceCount: 2, players: ["x", "y", "z"] });
    const s = g.snapshot();
    expect(s.scores).toEqual([0, 0, 0]);
    expect(s.names).toEqual(["x", "y", "z"]);
    expect(s.activePlayer).toBe(0);
    expect(s.target).toBe(30);
    expect(s.diceCount).toBe(2);
    expect(s.isOver).toBe(false);
  });

  it("keeps players and settings when called with no options", () => {
    const g = new PigGame({ players: ["a", "b", "c"], targetScore: 40 });
    g.reset();
    const s = g.snapshot();
    expect(s.names).toEqual(["a", "b", "c"]);
    expect(s.target).toBe(40);
  });
});

describe("subscribe", () => {
  it("fires listener after every state-changing op", () => {
    const g = new PigGame({ rng: rngFrom([r(4)]) });
    const fn = vi.fn();
    g.subscribe(fn);
    g.roll();
    g.hold();
    g.reset();
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("returns an unsubscribe function", () => {
    const g = new PigGame({ rng: rngFrom([r(4)]) });
    const fn = vi.fn();
    const off = g.subscribe(fn);
    g.roll();
    off();
    g.roll();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
