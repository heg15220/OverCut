// node tools/train_market.cjs. RF-STF-04/06. Local f1db packs only.
// Label = same main constructor among drivers who also race the next year.
// One observation per driver-season. Exits are not transfers.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "../overcut/frontend/src/modules/overcutManager");
const { features, predict } = require(path.join(root, "engine/marketFeatures"));
const { readFileSync, writeFileSync } = fs;
function season(year) {
  const p = JSON.parse(readFileSync(path.join(root, "data/seasons", year + ".json"), "utf8"));
  const grid = new Map();
  for (const { driverId, teamId, round } of p.entries) {
    if (!grid.has(driverId)) grid.set(driverId, new Map());
    const teams = grid.get(driverId);
    if (!teams.has(teamId)) teams.set(teamId, new Set());
    teams.get(teamId).add(round);
  }
  const main = new Map([...grid].map(([id, teams]) => [id, [...teams].sort((a,b) => b[1].size - a[1].size)[0]]));
  return { p, main };
}
const train = [], test = [];
let current = season(1976);
for (let year = 1976; year <= 2024; year++) {
  const { p, main } = current;
  current = season(year + 1);
  const pts = new Map(p.standings.drivers.map(d => [d.driverId, d.points]));
  const teams = p.standings.constructors;
  for (const { id, dateOfBirth } of p.drivers) {
    if (!main.has(id) || !current.main.has(id) || !dateOfBirth) continue;
    const [team, rounds] = main.get(id);
    const rank = teams.find(t => t.teamId === team)?.position;
    if (!rank || rounds.size < 3) continue;
    const bestOther = Math.max(0, ...[...main].filter(([other, [t]]) => other !== id && t === team).map(([other]) => pts.get(other) || 0));
    const own = pts.get(id) || 0;
    const row = { year, age: year - Number(dateOfBirth.slice(0,4)),
      strength: 1 - (rank - 1) / Math.max(1, teams.length - 1),
      starts: rounds.size / p.calendar.length, advantage: (own - bestOther) / (1 + own + bestOther),
      y: Number(current.main.get(id)[0] === team) };
    if (!features(row).every(Number.isFinite)) throw new Error(String(year));
    (year < 2017 ? train : test).push(row);
  }
}
function fit(data) {
  const w = features(data[0]).map(() => 0);
  const rows = data.map(row => ({ x: features(row), y: row.y }));
  for (let it = 0; it < 1600; it++) {
    const grad = w.map((v, j) => j ? -2 * v : 0);
    for (const { x, y } of rows) {
      const error = y - 1 / (1 + Math.exp(-w.reduce((s,v,j) => s + v*x[j], 0)));
      x.forEach((value,j) => { grad[j] += error * value; });
    }
    w.forEach((v,j) => { w[j] += grad[j] / data.length; });
  }
  return w.map(v => +v.toFixed(7));
}
const weights = fit(train);
const mean = train.reduce((s,d) => s + d.y, 0) / train.length;
const brier = fn => +(test.reduce((s,d) => s + (d.y - fn(d)) ** 2, 0) / test.length).toFixed(5);
const validation = { years: [2017,2024], n: test.length, brier: brier(d => predict(weights,d)), baseline: brier(() => mean) };
const model = { source: "f1db via OverCut season packs · CC BY 4.0", years: [1976,2016], n: train.length, weights, validation };
console.log(model);
writeFileSync(path.join(root,"data/market-continuity.model.json"), JSON.stringify(model,null,2) + "\n");
