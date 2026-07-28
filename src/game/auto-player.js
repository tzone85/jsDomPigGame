/**
 * Drives computer seats on a PigGame. DOM-free: subscribes to the game,
 * and whenever the active player maps to a difficulty it schedules one
 * move (via strategy.decide) after `delay` ms. Each move's emit re-arms
 * the next one, so a computer turn plays out step by step.
 *
 * `getDifficulty(playerIndex)` returns a difficulty string for computer
 * seats and null/undefined for humans. It is re-read before every move,
 * so seats may change mid-game.
 */
import { decide } from "./strategy.js";

export function createAutoPlayer(game, getDifficulty, { delay = 500 } = {}) {
  let pending = null;
  let disposed = false;

  function consider(snapshot) {
    if (disposed || pending !== null || snapshot.isOver) return;
    if (!getDifficulty(snapshot.activePlayer)) return;
    pending = setTimeout(() => {
      pending = null;
      const s = game.snapshot();
      if (disposed || s.isOver) return;
      const difficulty = getDifficulty(s.activePlayer);
      if (!difficulty) return;
      if (decide(s, difficulty) === "hold") game.hold();
      else game.roll();
      // the move's emit calls consider() again and schedules the next step
    }, delay);
  }

  const unsubscribe = game.subscribe(consider);
  consider(game.snapshot());

  return {
    /** Re-check the current seat now (e.g. after a human→computer seat change). */
    poke() {
      consider(game.snapshot());
    },
    dispose() {
      disposed = true;
      if (pending !== null) clearTimeout(pending);
      pending = null;
      unsubscribe();
    },
  };
}
