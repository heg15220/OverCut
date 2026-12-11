// PISTA-FLUIDA PF-4 (a) (11/12/2026): how smoothly the live view draws a step race at 60 fps (three/drawnFlow.js):
// speed and sideways jumps, acceleration and jerk of the drawn cars on straights, in corners and in fights.
// Usage (from overcut/frontend): node scripts/overtake/flow.js "$(pwd)" <year> <circuit|-> <seeds> [from] [seconds]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { watchDrawnFlow, flowSummary } = require(path.join(MANAGER, "three", "drawnFlow"));
const [year, circuit, seeds, from, seconds] = [Number(process.argv[3]), process.argv[4] === "-" ? null : process.argv[4], Number(process.argv[5] || 2), Number(process.argv[6] || 150), Number(process.argv[7] || 60)];
(async () => {
  const context = await packContext();
  const runs = [];
  for (let s = 1; s <= seeds; s += 1) runs.push(watchDrawnFlow({ year, circuit, seed: `flow-${s}`, context, from, seconds }));
  console.log(`${year} ${runs[0].circuit} seeds ${seeds} window ${from}+${seconds}s @60fps`);
  ["straight", "corner", "fight"].forEach((key) => console.log(`  ${key.padEnd(8)} ${JSON.stringify(flowSummary(runs.map((run) => run.contexts[key])))}`));
  runs.forEach((run) => console.log(`  worst ${run.worst.at}  pass ${JSON.stringify(run.overlap)}${process.env.FLOW_TRAIL ? `\n    ${run.worst.trail.join("\n    ")}` : ""}`));
})();
