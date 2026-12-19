// RF-STF-04/06. Shared by the offline trainer and the browser. No driver or team identifiers.
function features({ year, age, strength, starts, advantage }) {
  return [1, (year - 2000) / 25, (age - 28) / 10, Math.max(0, age - 32) / 10,
    strength - 0.5, starts - 1, advantage, advantage * strength];
}
function predict(weights, row) {
  const x = features(row);
  return 1 / (1 + Math.exp(-weights.reduce((sum, w, i) => sum + w * x[i], 0)));
}
module.exports = { features, predict };
