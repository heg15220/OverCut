// Tow train (OVERTAKE-AI §3.1 A1): three equal-ish cars a few tenths apart on a straight without DRS; per follower, the
// steps it spends pulled out of the tow and how far across from the car ahead it gets (|Δlat| ≥ car width = out of its wake).
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const { runScenario, scenarioContext } = require(path.join(MANAGER, "engine", "sim", "scenarioKit"));
const [year, circuit, at, seeds] = [Number(process.argv[3] || 2010), process.argv[4] || "monza", Number(process.argv[5] || 0.9), Number(process.argv[6] || 8)];
(async () => {
  const context = await scenarioContext();
  let towSteps = 0; let clearSteps = 0; let sameSide = 0; let sameSideClear = 0; let passes = 0; let racing = 0;
  for (let s = 1; s <= seeds; s += 1) {
    const r = runScenario({ year, circuit, seed: `train${s}`, lap: 3, at, laps: 1, snapshots: true, cars: [{}, { gapSec: 0.3, expectedDelta: -0.4 }, { gapSec: 0.3, expectedDelta: -0.8 }] }, context);
    const W = r.state._sim.side.spec.carWidth;
    passes += r.counts.passes;
    r.snapshots.forEach((shot) => {
      if (shot.neutral) return;
      racing += 1;
      const [, mid, last] = shot.cars;
      if (last.towSide !== 0) {
        towSteps += 1;
        if (Math.abs(last.lat - mid.lat) >= W) clearSteps += 1;
        if (mid.towSide === last.towSide) { sameSide += 1; if (Math.abs(last.lat - mid.lat) >= W) sameSideClear += 1; }
      }
    });
  }
  console.log(`${year} ${circuit} at ${at}: last car pulled out ${towSteps} steps, clear of the middle car ${clearSteps}; both out to the same side ${sameSide}, clear ${sameSideClear}; passes ${passes}; racing steps ${racing}`);
})();
