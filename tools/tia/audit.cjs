/** RF-SIM-09/10, RNF-05/07, SRS 7.2. Run the actual step worker engine, never injected rulings. */
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "../../overcut/frontend");
const engine = path.join(root, "src/modules/overcutManager/engine");
require(path.join(root, "node_modules/sucrase/register"));
const { weekend, packContext } = require(path.join(engine, "sim/simTestKit"));
const { fromQuickRace, runStepToFinish } = require(path.join(engine, "sim"));

async function audit() {
  const count = Number(process.argv[2] || 12);
  assert(Number.isSafeInteger(count) && count > 0);
  const context = await packContext();
  const stats = { races: 0, files: 0, decisions: {}, offences: {}, carried: 0 };
  const add = (bag, key) => { bag[key] = (bag[key] || 0) + 1; };
  for (let i = 0; i < count; i++) {
    const year = [2024, 2025, 2026, 2014, 2005, 1993][i % 6];
    const w = weekend({ year, context, seed: `tia-audit-${i}` });
    const state = runStepToFinish(fromQuickRace(w.make(), { race: w.race }));
    assert.equal(state.investigations.length, 0);
    const open = new Map();
    const seen = new Set();
    for (const e of state.events.filter(e => e.tia)) {
      if (e.type === "investigation") {
        assert(e.caseId > 0 && !seen.has(e.caseId));
        seen.add(e.caseId);
        open.set(e.caseId, e);
        if (e.offence === "collision") assert(e.cause.contact && e.otherId !== e.carId);
        if (e.offence === "unsafeRelease") {
          assert(e.otherId && e.otherId !== e.carId);
          assert(e.cause.distance > 0 && e.cause.distance < e.cause.metres);
        }
        add(stats.offences, e.offence);
        stats.files++;
        continue;
      }
      if (e.caseId) {
        const original = open.get(e.caseId);
        assert(original && e.lap >= original.incidentLap);
        assert.equal(e.offence, original.offence);
        assert.equal(e.corner, original.corner);
        assert.equal(e.incidentLap, original.lap);
        assert.deepEqual(new Set([original.carId,original.otherId]),new Set([e.carId,e.otherId]));
        assert(e.type === "penalty" || e.type === "no-action");
        if (e.type === "penalty" && e.offence === "collision") {
          const index = e.carId === original.carId ? 1 : 2;
          if (e.scores) {
            assert.equal(e.scores.length, 3);
            assert.equal(Math.max(...e.scores), e.scores[index]);
          } else {
            // Ruled on the approach: the penalised car is always the one that came from behind.
            assert(["lunge", "rear"].includes(e.finding));
            assert.equal(original.cause.approach.behind, index === 1 ? "a" : "b");
          }
        }
        open.delete(e.caseId);
      }
      if (e.type === "penalty") assert(state._sim.rules.raceControl.penaltyTypes.includes(e.penalty));
      if (e.type === "penalty-carried") stats.carried++;
      add(stats.decisions, e.finding || e.type);
    }
    assert.equal(open.size, 0);
    stats.races++;
  }
  console.log(JSON.stringify(stats));
}
audit().catch(error => { console.error(error); process.exitCode = 1; });
