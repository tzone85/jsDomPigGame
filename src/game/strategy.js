/**
 * Computer-player strategy — pure functions over PigGame snapshots.
 * Given a snapshot and a difficulty, `decide` returns "roll" or "hold".
 * No randomness, no DOM, no game mutation.
 */
export const DIFFICULTIES = Object.freeze(["cautious", "balanced", "daring"]);

/** Round score at which each difficulty banks its points. */
export const HOLD_AT = Object.freeze({ cautious: 14, balanced: 20, daring: 27 });

/** How far behind the leader "daring" must be before pressing past its threshold. */
const PRESSURE_DEFICIT = 20;
const PRESSURE_BONUS = 6;

/** Banked+round points above which "cautious" refuses to ride a six streak. */
const STREAK_PROTECT_ABOVE = 12;

export function decide(snapshot, difficulty = "balanced") {
  if (!DIFFICULTIES.includes(difficulty)) {
    throw new Error(`unknown difficulty: ${difficulty}`);
  }
  const me = snapshot.activePlayer;
  const banked = snapshot.scores[me];
  const round = snapshot.roundScore;

  if (round === 0) return "roll";
  if (banked + round >= snapshot.target) return "hold";

  if (
    difficulty === "cautious" &&
    snapshot.diceCount === 1 &&
    snapshot.sixStreak &&
    banked + round > STREAK_PROTECT_ABOVE
  ) {
    return "hold"; // another 6 would wipe the lot
  }

  let holdAt = HOLD_AT[difficulty];
  if (difficulty === "daring") {
    const bestOther = Math.max(...snapshot.scores.filter((_, i) => i !== me));
    if (bestOther - banked >= PRESSURE_DEFICIT) holdAt += PRESSURE_BONUS;
  }
  return round >= holdAt ? "hold" : "roll";
}
