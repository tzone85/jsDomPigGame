/**
 * DOM bindings for PigGame. Pure logic stays in src/game/*; this layer
 * renders snapshots, dispatches user input, drives computer seats via
 * the auto-player, and records finished games into the stats store.
 *
 * mount(root, game, { statsStore, prefs, autoDelay }) → { unmount }
 *  - statsStore: created by createStatsStore; omit to skip stats.
 *  - prefs: storage adapter for the theme preference; omit to skip persistence.
 *  - autoDelay: ms between computer moves.
 */
import { MAX_PLAYERS, MIN_PLAYERS } from "./game/pig-game.js";
import { DIFFICULTIES } from "./game/strategy.js";
import { createAutoPlayer } from "./game/auto-player.js";

const THEME_KEY = "pig.theme.v1";

const SEAT_OPTIONS = [
  { value: "human", label: "Human" },
  ...DIFFICULTIES.map((d) => ({ value: d, label: `Computer — ${d}` })),
];

export function mount(root, game, { statsStore = null, prefs = null, autoDelay = 500 } = {}) {
  root.innerHTML = `
    <main class="wrapper">
      <header class="topbar">
        <h1 class="title">Pig Game</h1>
        <button type="button" class="btn-theme" id="btn-theme" aria-pressed="false">Dark mode</button>
      </header>
      <section class="panels" id="panels" aria-live="polite"></section>
      <div class="controls">
        <button type="button" class="btn-roll" id="btn-roll">Roll dice</button>
        <button type="button" class="btn-hold" id="btn-hold">Hold</button>
        <button type="button" class="btn-new" id="btn-new">New game</button>
        <div class="dice-tray" id="dice-tray"></div>
      </div>
      <section class="settings" data-testid="settings">
        <h2>Settings</h2>
        <div class="settings-grid">
          <label class="target-label">
            Target score
            <input id="target-input" type="number" min="10" max="1000" step="10" value="100" />
          </label>
          <label class="target-label">
            Dice
            <select id="dice-count">
              <option value="1">One die</option>
              <option value="2">Two dice</option>
            </select>
          </label>
          <label class="target-label">
            Players
            <select id="player-count">
              ${range(MIN_PLAYERS, MAX_PLAYERS).map((n) => `<option value="${n}">${n}</option>`).join("")}
            </select>
          </label>
        </div>
        <div class="player-rows" id="player-rows"></div>
        <p class="settings-hint">Dice, player and target changes apply on “New game”.</p>
      </section>
      <section class="stats" data-testid="stats">
        <h2>Stats</h2>
        <ul class="stats-list" id="stats-list"></ul>
        <h2>Recent games</h2>
        <ol class="history-list" id="history-list"></ol>
        <button type="button" class="btn-clear-stats" id="btn-clear-stats">Clear stats</button>
      </section>
    </main>
  `;

  const $ = (sel) => root.querySelector(sel);
  const panels = $("#panels");
  const tray = $("#dice-tray");
  const targetInput = $("#target-input");
  const diceCountSelect = $("#dice-count");
  const playerCountSelect = $("#player-count");
  const playerRows = $("#player-rows");
  const themeButton = $("#btn-theme");

  // --- seats (human / computer difficulty), aligned with player rows ---
  let seats = game.snapshot().names.map(() => "human");
  const seatFor = (i) => (seats[i] === "human" || seats[i] === undefined ? null : seats[i]);
  let auto = null; // assigned after mount; seat changes poke it awake

  // --- theme ---
  let theme = prefs?.get(THEME_KEY) === "dark" ? "dark" : "light";
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", theme);
    themeButton.textContent = theme === "dark" ? "Light mode" : "Dark mode";
    themeButton.setAttribute("aria-pressed", String(theme === "dark"));
  }
  themeButton.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    prefs?.set(THEME_KEY, theme);
    applyTheme();
  });
  applyTheme();

  // --- settings rows ---
  function buildPlayerRows(names) {
    playerRows.innerHTML = names
      .map(
        (name, i) => `
        <div class="player-row">
          <input class="player-name-input" id="pname-${i}" data-player="${i}"
                 type="text" maxlength="20" value="${escapeHtml(name)}" aria-label="Player ${i + 1} name" />
          <select class="player-seat" id="seat-${i}" data-player="${i}" aria-label="Player ${i + 1} seat">
            ${SEAT_OPTIONS.map(
              (o) => `<option value="${o.value}"${(seats[i] ?? "human") === o.value ? " selected" : ""}>${o.label}</option>`,
            ).join("")}
          </select>
        </div>`,
      )
      .join("");
  }

  playerRows.addEventListener("input", (e) => {
    const i = Number(e.target.dataset.player);
    if (e.target.classList.contains("player-name-input")) {
      game.setPlayerName(i, e.target.value);
    }
  });
  playerRows.addEventListener("change", (e) => {
    const i = Number(e.target.dataset.player);
    if (e.target.classList.contains("player-seat")) {
      seats[i] = e.target.value;
      render(game.snapshot()); // roll/hold enablement follows the seat
      auto?.poke();
    }
  });
  playerCountSelect.addEventListener("change", () => {
    const count = Number(playerCountSelect.value);
    const current = readRowNames();
    const names = range(1, count).map((n) => current[n - 1] ?? "");
    seats = range(1, count).map((n) => seats[n - 1] ?? "human");
    buildPlayerRows(names.map((name, i) => name || `Player ${i + 1}`));
  });

  function readRowNames() {
    return [...playerRows.querySelectorAll(".player-name-input")].map((el) => el.value.trim());
  }

  // --- game controls ---
  $("#btn-roll").addEventListener("click", () => game.roll());
  $("#btn-hold").addEventListener("click", () => game.hold());
  $("#btn-new").addEventListener("click", () => {
    const target = Number(targetInput.value);
    game.reset({
      targetScore: Number.isFinite(target) ? target : undefined,
      diceCount: Number(diceCountSelect.value),
      players: readRowNames().map((name, i) => name || `Player ${i + 1}`),
    });
  });
  targetInput.addEventListener("change", () => {
    const next = Number(targetInput.value);
    if (Number.isFinite(next)) game.setTarget(next);
  });

  // --- panels ---
  function buildPanels(count) {
    panels.innerHTML = range(0, count - 1)
      .map(
        (n) => `
        <section class="player-panel player-${n}-panel" data-testid="player-panel-${n}">
          <h2 class="player-name" id="name-${n}"></h2>
          <p class="player-score" id="score-${n}">0</p>
          <div class="player-current-box">
            <p class="player-current-label">Current</p>
            <p class="player-current-score" id="current-${n}">0</p>
          </div>
        </section>`,
      )
      .join("");
    panels.dataset.count = String(count);
  }

  function renderDice(lastDice) {
    if (!lastDice) {
      tray.innerHTML = "";
      return;
    }
    tray.innerHTML = lastDice
      .map((d) => `<img class="dice" alt="die showing ${d}" src="dice-${d}.png" />`)
      .join("");
  }

  // --- stats ---
  function renderStats() {
    if (!statsStore) return;
    const stats = statsStore.allStats();
    $("#stats-list").innerHTML = Object.entries(stats)
      .sort(([, a], [, b]) => b.wins - a.wins || b.games - a.games)
      .map(
        ([name, s]) =>
          `<li>${escapeHtml(name)} — ${s.wins} win${s.wins === 1 ? "" : "s"} in ${s.games} game${s.games === 1 ? "" : "s"}, best ${s.bestScore}</li>`,
      )
      .join("");
    $("#history-list").innerHTML = statsStore
      .history()
      .slice(0, 10)
      .map((h) => {
        const line = h.names.map((n, i) => `${escapeHtml(n)} ${h.scores[i]}`).join(" · ");
        return `<li>${escapeHtml(h.names[h.winner])} won (${line})</li>`;
      })
      .join("");
  }
  $("#btn-clear-stats").addEventListener("click", () => {
    statsStore?.clear();
    renderStats();
  });

  // --- render loop ---
  let wasOver = game.snapshot().isOver;
  function render(snap) {
    if (panels.dataset.count !== String(snap.names.length)) buildPanels(snap.names.length);
    snap.names.forEach((name, n) => {
      $(`#score-${n}`).textContent = String(snap.scores[n]);
      $(`#current-${n}`).textContent = String(snap.activePlayer === n ? snap.roundScore : 0);
      const panel = $(`[data-testid="player-panel-${n}"]`);
      panel.classList.toggle("active", snap.activePlayer === n && !snap.isOver);
      panel.classList.toggle("winner", snap.winner === n);
      $(`#name-${n}`).textContent = snap.winner === n ? "Winner!" : name;
    });
    renderDice(snap.isOver ? null : snap.lastDice);
    targetInput.value = String(snap.target);
    diceCountSelect.value = String(snap.diceCount);
    const humanLocked = snap.isOver || seatFor(snap.activePlayer) !== null;
    $("#btn-roll").disabled = humanLocked;
    $("#btn-hold").disabled = humanLocked;

    if (snap.isOver && !wasOver && statsStore) {
      statsStore.recordGame({
        names: snap.names,
        scores: snap.scores,
        winner: snap.winner,
        target: snap.target,
        diceCount: snap.diceCount,
        finishedAt: Date.now(),
      });
      renderStats();
    }
    wasOver = snap.isOver;
  }

  const initial = game.snapshot();
  buildPlayerRows(initial.names);
  playerCountSelect.value = String(initial.names.length);
  const unsubscribe = game.subscribe(render);
  render(initial);
  renderStats();

  auto = createAutoPlayer(game, seatFor, { delay: autoDelay });

  return {
    unmount() {
      unsubscribe();
      auto.dispose();
    },
  };
}

function range(from, to) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
