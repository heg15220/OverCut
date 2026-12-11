// PISTA-FLUIDA PF-4 (b) (11/12/2026): the lifts and "minifrenadas" on the straights of a step race, on the engine
// (engine/sim/liftWatch.js): straights with a lift or a brake, and their causes.
// Usage (from overcut/frontend): node scripts/overtake/lifts.js "$(pwd)" <year> <circuit|-> <laps> <seeds> [liftMps2]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { emptyLifts, watchLifts } = require(path.join(MANAGER, "engine", "sim", "liftWatch"));
const { packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const [year, circuit, laps, seeds] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 8), Number(process.argv[6] || 4)];
const LIFT = Number(process.argv[7] || 2);

(async () => {
  const context = await packContext();
  const tally = emptyLifts();
  for (let s = 1; s <= seeds; s += 1) watchLifts({ year, circuit, seed: `lifts-${s}`, laps, context, liftMps2: LIFT, tally });
  tally.drop.sort((x, y) => x - y);
  const q = (p) => (tally.drop.length ? tally.drop[Math.min(tally.drop.length - 1, Math.floor(p * tally.drop.length))].toFixed(1) : "-");
  const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${k}:${v}`).join("  ");
  const pct = (x) => ((100 * x) / Math.max(1, tally.straights)).toFixed(1);
  console.log(`${year} ${circuit || "first"} laps<=${laps} seeds ${seeds} liftMps2 ${LIFT}`);
  console.log(`  straights ${tally.straights}  with a lift ${tally.liftedStraights} (${pct(tally.liftedStraights)} %)  with a brake ${tally.brakedStraights} (${pct(tally.brakedStraights)} %)`);
  console.log(`  flat-out steps ${tally.steps}  lift steps ${tally.liftSteps}  brake steps ${tally.brakeSteps}  decel p50 ${q(0.5)} p90 ${q(0.9)} max ${q(0.999)} m/s²`);
  console.log(`  lifts by cause: ${top(tally.why)}`);
  console.log(`  brakes by cause: ${top(tally.whyBrake)}`);
})();
