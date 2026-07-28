/**
 * Match statistics and game history, persisted through a storage adapter.
 * Aggregates are keyed by player name; history keeps the newest
 * HISTORY_LIMIT games. All reads re-load from the adapter, so multiple
 * stores over the same adapter stay consistent.
 */
export const HISTORY_LIMIT = 50;
export const DEFAULT_KEY = "pig.stats.v1";

export function createStatsStore(adapter, key = DEFAULT_KEY) {
  function load() {
    const data = adapter.get(key);
    if (
      data && typeof data === "object" &&
      data.players && typeof data.players === "object" &&
      Array.isArray(data.history)
    ) {
      return data;
    }
    return { players: {}, history: [] };
  }

  return {
    /** Record a finished game: names/scores aligned by index, winner is an index. */
    recordGame({ names, scores, winner, target, diceCount, finishedAt = null }) {
      const data = load();
      names.forEach((name, i) => {
        const p = data.players[name] ?? { games: 0, wins: 0, bestScore: 0, totalPoints: 0 };
        p.games += 1;
        if (i === winner) p.wins += 1;
        p.bestScore = Math.max(p.bestScore, scores[i]);
        p.totalPoints += scores[i];
        data.players[name] = p;
      });
      data.history.unshift({
        names: [...names],
        scores: [...scores],
        winner,
        target,
        diceCount,
        finishedAt,
      });
      data.history = data.history.slice(0, HISTORY_LIMIT);
      adapter.set(key, data);
    },
    statsFor(name) {
      return load().players[name] ?? null;
    },
    allStats() {
      return load().players;
    },
    history() {
      return load().history;
    },
    clear() {
      adapter.remove(key);
    },
  };
}
