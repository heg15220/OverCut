// RF-HQ-02, RF-SIM-11/13, RNF-05/07, SRS §7.2. Calibration and skill of the forecast (engine/weather/guidance.js)
// against the weather the engine then produces, on every race drawn (no picking) and on the changeable ones apart.
// Internal reliability of the game, not a claim about observed rainfall.
//   node tools/assets/forecast_validation.mjs [races per circuit = 1500] [split = validation]
import "./engine_loader.mjs";
const root = "../../overcut/frontend/src/modules/overcutManager/engine/weather/";
const { weatherTimeline, refreshOutlook, climateFor, tyreForWetness, WEATHER_BALANCE: W } = await import(root + "index.js");
const { stateOf } = await import(root + "guidance.js");
const { projectedClimate } = await import(root + "radar.js");

const races = Number(process.argv[2] || 1500);
const split = process.argv[3] || "validation";
const LEADS = [5, 10, 15, 30, 45];
const rainy = (s) => s >= W.states.rainFrom;
const table = new Map();
const row = (key) => table.get(key) || table.set(key, { n: 0, p: 0, y: 0, brier: 0, climate: 0, persistence: 0 }).get(key);
const bins = new Map();
const record = (keys, p, y, climate, now) => keys.forEach((key) => {
  const r = row(key);
  r.n += 1; r.p += p; r.y += y;
  r.brier += (p - y) ** 2; r.climate += (climate - y) ** 2; r.persistence += (now - y) ** 2;
});
const weekend = new Map();
const tyre = {};
let changeable = 0;

for (const [circuit, month] of [["silverstone", "07"], ["spa", "08"], ["montreal", "06"], ["interlagos", "11"]]) {
  const race = { circuit, date: `2024-${month}-12`, baseLap: 85, year: 2024, lengthKm: 5 };
  const climate = climateFor(race);
  for (let i = 0; i < races; i += 1) {
    const accuracy = [0.5, 0.7, 0.9][i % 3];
    const laps = 62;
    const t = weatherTimeline({ race, laps, seed: `${split}/${circuit}/${i}`, accuracy });
    let changes = 0;
    for (let k = 1; k <= laps; k += 1) changes += rainy(t.states[k]) !== rainy(t.states[k - 1]);
    changeable += changes >= 2;
    const bin = Math.min(9, Math.floor(t.forecast / 10));
    const w = weekend.get(bin) || weekend.set(bin, [0, 0, 0]).get(bin);
    w[0] += 1; w[1] += t.forecast / 100; w[2] += t.states.some(rainy) || t.wetness[0] >= W.kinds.mixedFrom ? 1 : 0;
    // Nothing ever happens and nothing is forecast to: a few laps are enough. Changeable races, every other lap.
    for (let lap = i % 4; lap < laps - 1; lap += changes ? 2 : 9) {
      refreshOutlook(t, lap, { race });
      const step = t.guidance.stepSec / 60;
      const now = Number(rainy(t.states[lap]));
      const weight = changes ? 2 : 9;
      for (const lead of LEADS) {
        const n = Math.floor(lead / step);
        if (lap + n > laps) continue;
        let p = 0;
        for (let m = 0; m < t.guidance.members; m += 1) p += rainy(stateOf(t.guidance, m, n));
        p /= t.guidance.members;
        const y = Number(rainy(t.states[lap + n]));
        const c = projectedClimate(climate.matrix, t.states[lap], n * step).reduce((sum, v, j) => sum + (rainy(j) ? v : 0), 0);
        for (let r = 0; r < weight; r += 1) {
          record([`${lead} min`, `${lead} min · accuracy ${accuracy}`], p, y, c, now);
          const b = bins.get(Math.min(9, Math.floor(p * 10))) || bins.set(Math.min(9, Math.floor(p * 10)), [0, 0, 0]).get(Math.min(9, Math.floor(p * 10)));
          b[0] += 1; b[1] += p; b[2] += y;
        }
        if (changes >= 2) record([`changeable ${lead} min`, `changeable ${lead} min · ${now ? "raining" : "dry"} → ${y ? "rain" : "dry"}`], p, y, c, now);
      }
      if (changes >= 2) for (const [name, plan] of [["player", t.outlook], ["rival", t.rivalOutlook]]) for (const ahead of [2, 5, 10]) {
        if (lap + ahead > laps) continue;
        const key = `${name} ${accuracy} +${ahead}`;
        const s = (tyre[key] ||= [0, 0]);
        s[0] += 1; s[1] += tyreForWetness(plan[lap + ahead]) === tyreForWetness(t.wetness[lap + ahead]);
      }
    }
  }
}
const f = (v) => Number(v.toFixed(3));
const rows = Object.fromEntries([...table].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })).map(([key, r]) => [key, {
  n: r.n, announced: f(r.p / r.n), happened: f(r.y / r.n), skillVsClimate: f(1 - r.brier / r.climate), skillVsPersistence: f(1 - r.brier / r.persistence) }]));
const reliability = (map) => Object.fromEntries([...map].sort(([a], [b]) => a - b).map(([b, [n, p, y]]) => [`${b * 10}-${b * 10 + 10} %`, { n, announced: f(p / n), happened: f(y / n) }]));
console.log("RESULT " + JSON.stringify({ split, races: races * 4, changeable, reliability: reliability(bins), weekend: reliability(weekend) }));
Object.entries(rows).forEach(([key, r]) => console.log(key.padEnd(38), JSON.stringify(r)));
console.log("tyre class right", JSON.stringify(Object.fromEntries(Object.entries(tyre).sort().map(([k, [n, ok]]) => [k, f(ok / n)]))));
