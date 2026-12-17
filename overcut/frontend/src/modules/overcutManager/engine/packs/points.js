/** A season total under the dropped-scores rules: best N, or best N of each block of rounds (1976-80). */
export const counted = (byRound, scheme, lastRound) => {
  const best = (values, n) => [...values].sort((a, b) => b - a).slice(0, n).reduce((sum, value) => sum + value, 0);
  const span = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => byRound[from + index] || 0);
  if (scheme.bestResultsSplit) return scheme.bestResultsSplit.reduce((sum, block) => sum + best(span(block.fromRound, block.toRound), block.best), 0);
  if (scheme.bestResults) return best(span(1, lastRound), scheme.bestResults);
  return Object.values(byRound).reduce((sum, value) => sum + value, 0);
};

/** Second entries outside the championship. A replacement in the registered car still scores. */
export const nonScoring = (regulations, row, round) =>
  regulations?.nonScoringEntries?.some((entry) =>
    entry.teamId === row.teamId && entry.driverId === row.driverId && entry.rounds.includes(round)
  ) ?? false;
