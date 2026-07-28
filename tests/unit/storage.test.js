import { beforeEach, describe, expect, it } from "vitest";
import {
  createLocalStorageAdapter,
  createMemoryAdapter,
} from "../../src/storage/adapter.js";
import { HISTORY_LIMIT, createStatsStore } from "../../src/storage/stats.js";

/** Minimal Storage-contract stub (happy-dom ships no localStorage). */
function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

describe.each([
  ["memory", () => createMemoryAdapter()],
  ["localStorage", () => createLocalStorageAdapter(fakeStorage())],
])("%s adapter", (_name, make) => {
  it("round-trips JSON values and returns null for misses", () => {
    const a = make();
    expect(a.get("nope")).toBe(null);
    a.set("k", { x: 1, list: [1, 2] });
    expect(a.get("k")).toEqual({ x: 1, list: [1, 2] });
    a.remove("k");
    expect(a.get("nope")).toBe(null);
  });
});

describe("localStorage adapter resilience", () => {
  it("survives a broken backing store", () => {
    const broken = {
      getItem() { throw new Error("denied"); },
      setItem() { throw new Error("quota"); },
      removeItem() { throw new Error("denied"); },
    };
    const a = createLocalStorageAdapter(broken);
    expect(a.get("k")).toBe(null);
    expect(a.set("k", 1)).toBe(false);
    expect(() => a.remove("k")).not.toThrow();
  });

  it("returns null for corrupt JSON", () => {
    const backing = fakeStorage();
    backing.setItem("bad", "{not json");
    const a = createLocalStorageAdapter(backing);
    expect(a.get("bad")).toBe(null);
  });
});

describe("stats store", () => {
  let store;
  beforeEach(() => {
    store = createStatsStore(createMemoryAdapter());
  });

  const game = (over = {}) => ({
    names: ["Ada", "Bob"],
    scores: [100, 42],
    winner: 0,
    target: 100,
    diceCount: 1,
    finishedAt: 1750000000000,
    ...over,
  });

  it("starts empty", () => {
    expect(store.history()).toEqual([]);
    expect(store.allStats()).toEqual({});
    expect(store.statsFor("Ada")).toBe(null);
  });

  it("records per-player aggregates keyed by name", () => {
    store.recordGame(game());
    store.recordGame(game({ scores: [30, 100], winner: 1 }));
    expect(store.statsFor("Ada")).toEqual({
      games: 2, wins: 1, bestScore: 100, totalPoints: 130,
    });
    expect(store.statsFor("Bob")).toEqual({
      games: 2, wins: 1, bestScore: 100, totalPoints: 142,
    });
  });

  it("keeps history newest-first with game settings", () => {
    store.recordGame(game({ finishedAt: 1 }));
    store.recordGame(game({ finishedAt: 2, diceCount: 2 }));
    const h = store.history();
    expect(h.length).toBe(2);
    expect(h[0].finishedAt).toBe(2);
    expect(h[0].diceCount).toBe(2);
    expect(h[0].names).toEqual(["Ada", "Bob"]);
  });

  it("caps history at HISTORY_LIMIT entries", () => {
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      store.recordGame(game({ finishedAt: i }));
    }
    const h = store.history();
    expect(h.length).toBe(HISTORY_LIMIT);
    expect(h[0].finishedAt).toBe(HISTORY_LIMIT + 4);
  });

  it("supports three or four players", () => {
    store.recordGame(game({ names: ["a", "b", "c"], scores: [10, 20, 100], winner: 2 }));
    expect(store.statsFor("c")).toMatchObject({ wins: 1 });
    expect(store.statsFor("a")).toMatchObject({ games: 1, wins: 0 });
  });

  it("clear wipes everything", () => {
    store.recordGame(game());
    store.clear();
    expect(store.history()).toEqual([]);
    expect(store.statsFor("Ada")).toBe(null);
  });

  it("recovers from corrupt persisted data", () => {
    const adapter = createMemoryAdapter();
    adapter.set("pig.stats.v1", { totally: "wrong shape" });
    const s = createStatsStore(adapter);
    expect(s.history()).toEqual([]);
    s.recordGame(game());
    expect(s.statsFor("Ada")).toMatchObject({ games: 1 });
  });

  it("persists through the adapter (a second store sees the data)", () => {
    const adapter = createMemoryAdapter();
    const first = createStatsStore(adapter);
    first.recordGame(game());
    const second = createStatsStore(adapter);
    expect(second.statsFor("Ada")).toMatchObject({ games: 1, wins: 1 });
  });
});
