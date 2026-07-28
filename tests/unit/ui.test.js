import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PigGame } from "../../src/game/pig-game.js";
import { createMemoryAdapter } from "../../src/storage/adapter.js";
import { createStatsStore } from "../../src/storage/stats.js";
import { mount } from "../../src/ui.js";

function rngFrom(seq) { let i = 0; return () => { const v = seq[i % seq.length]; i++; return v; }; }
const r = (d) => (d - 1) / 6 + 0.001;

describe("mount", () => {
  let root;
  let mounted;
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    document.documentElement.removeAttribute("data-theme");
    root = document.getElementById("app");
    mounted = null;
  });
  afterEach(() => mounted?.unmount());

  it("renders two player panels + controls", () => {
    mounted = mount(root, new PigGame());
    expect(root.querySelectorAll('[data-testid^="player-panel-"]').length).toBe(2);
    expect(root.querySelector("#btn-roll")).toBeTruthy();
    expect(root.querySelector("#btn-hold")).toBeTruthy();
    expect(root.querySelector("#btn-new")).toBeTruthy();
  });

  it("Roll button updates current score for active player and shows the die", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]) });
    mounted = mount(root, g);
    root.querySelector("#btn-roll").click();
    expect(root.querySelector("#current-0").textContent).toBe("5");
    expect(root.querySelector("#current-1").textContent).toBe("0");
    const dice = root.querySelectorAll("#dice-tray .dice");
    expect(dice.length).toBe(1);
    expect(dice[0].getAttribute("src")).toBe("dice-5.png");
  });

  it("Hold transfers round → total", () => {
    const g = new PigGame({ rng: rngFrom([r(4)]) });
    mounted = mount(root, g);
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-hold").click();
    expect(root.querySelector("#score-0").textContent).toBe("4");
    // active panel is now player 1
    expect(root.querySelector('[data-testid="player-panel-1"]').classList.contains("active")).toBe(true);
  });

  it("winner panel gets the winner class + Winner! label (REGRESSION: original added then removed)", () => {
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 10 });
    mounted = mount(root, g);
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-hold").click();
    expect(root.querySelector('[data-testid="player-panel-0"]').classList.contains("winner")).toBe(true);
    expect(root.querySelector("#name-0").textContent).toBe("Winner!");
    // roll/hold are dead after the game ends
    expect(root.querySelector("#btn-roll").disabled).toBe(true);
  });

  it("New game button resets and applies target, dice count and player names", () => {
    const g = new PigGame({ rng: rngFrom([r(3)]), targetScore: 50 });
    mounted = mount(root, g);
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-hold").click();
    root.querySelector("#target-input").value = "30";
    root.querySelector("#dice-count").value = "2";
    root.querySelector("#pname-0").value = "Ada";
    root.querySelector("#btn-new").click();
    expect(root.querySelector("#score-0").textContent).toBe("0");
    expect(g.target).toBe(30);
    const s = g.snapshot();
    expect(s.diceCount).toBe(2);
    expect(s.names[0]).toBe("Ada");
    expect(root.querySelector("#name-0").textContent).toBe("Ada");
  });

  it("player count select grows the game to 3 panels on new game", () => {
    const g = new PigGame();
    mounted = mount(root, g);
    const count = root.querySelector("#player-count");
    count.value = "3";
    count.dispatchEvent(new Event("change", { bubbles: true }));
    expect(root.querySelectorAll(".player-name-input").length).toBe(3);
    root.querySelector("#btn-new").click();
    expect(root.querySelectorAll('[data-testid^="player-panel-"]').length).toBe(3);
    expect(g.snapshot().names.length).toBe(3);
  });

  it("editing a name input renames the player live", () => {
    const g = new PigGame({ rng: rngFrom([r(3)]) });
    mounted = mount(root, g);
    root.querySelector("#btn-roll").click(); // mid-game
    const input = root.querySelector("#pname-1");
    input.value = "Grace";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(g.snapshot().names[1]).toBe("Grace");
    expect(root.querySelector("#name-1").textContent).toBe("Grace");
  });

  it("two-dice mode renders two dice in the tray", () => {
    const g = new PigGame({ diceCount: 2, rng: rngFrom([r(3), r(5)]) });
    mounted = mount(root, g);
    root.querySelector("#btn-roll").click();
    const dice = root.querySelectorAll("#dice-tray .dice");
    expect(dice.length).toBe(2);
    expect([...dice].map((d) => d.getAttribute("src"))).toEqual(["dice-3.png", "dice-5.png"]);
  });

  it("dark mode toggle flips the document theme and persists it", () => {
    const prefs = createMemoryAdapter();
    mounted = mount(root, new PigGame(), { prefs });
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    root.querySelector("#btn-theme").click();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(prefs.get("pig.theme.v1")).toBe("dark");
    // a fresh mount reads the stored theme back
    mounted.unmount();
    mounted = mount(root, new PigGame(), { prefs });
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("a computer seat plays its turn; roll/hold are locked meanwhile", () => {
    vi.useFakeTimers();
    try {
      const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 100 });
      mounted = mount(root, g, { autoDelay: 10 });
      const seat = root.querySelector("#seat-1");
      seat.value = "balanced";
      seat.dispatchEvent(new Event("change", { bubbles: true }));
      // human plays and hands over
      root.querySelector("#btn-roll").click();
      root.querySelector("#btn-hold").click();
      expect(root.querySelector("#btn-roll").disabled).toBe(true);
      vi.advanceTimersByTime(500);
      const s = g.snapshot();
      expect(s.scores[1]).toBeGreaterThanOrEqual(20); // balanced held at 20
      expect(s.activePlayer).toBe(0);
      expect(root.querySelector("#btn-roll").disabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("finished games land in the stats panel via the stats store", () => {
    const store = createStatsStore(createMemoryAdapter());
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 10, players: ["Ada", "Bob"] });
    mounted = mount(root, g, { statsStore: store });
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-hold").click(); // Ada wins with 10
    expect(store.statsFor("Ada")).toMatchObject({ games: 1, wins: 1 });
    expect(root.querySelector("#stats-list").textContent).toContain("Ada — 1 win");
    expect(root.querySelector("#history-list").textContent).toContain("Ada won");
    // clear wipes the panel
    root.querySelector("#btn-clear-stats").click();
    expect(root.querySelector("#stats-list").textContent).toBe("");
  });

  it("escapes player names in stats markup", () => {
    const store = createStatsStore(createMemoryAdapter());
    const g = new PigGame({ rng: rngFrom([r(5)]), targetScore: 10, players: ["<img>", "Bob"] });
    mounted = mount(root, g, { statsStore: store });
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-roll").click();
    root.querySelector("#btn-hold").click();
    expect(root.querySelector("#stats-list").innerHTML).toContain("&lt;img&gt;");
    expect(root.querySelector("#stats-list").querySelector("img")).toBe(null);
  });
});
