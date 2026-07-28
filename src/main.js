import "./styles/main.css";
import { PigGame } from "./game/pig-game.js";
import { createLocalStorageAdapter } from "./storage/adapter.js";
import { createStatsStore } from "./storage/stats.js";
import { mount } from "./ui.js";

const root = document.getElementById("app");
if (!root) throw new Error("#app root element missing");

const adapter = createLocalStorageAdapter();
const statsStore = createStatsStore(adapter);
const game = new PigGame();

// ?autodelay=25 lets e2e tests speed up computer turns
const autoDelay = Number(new URLSearchParams(location.search).get("autodelay")) || 500;
mount(root, game, { statsStore, prefs: adapter, autoDelay });

// expose for e2e probing
if (typeof window !== "undefined") window.__pig = game;
