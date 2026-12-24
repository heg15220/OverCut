/** RF-SIM-01/07 RF-3D-03/04 RNF-05/07 SRS §7.2.
 * Measure the actual lateral path, including a change of decision, a squeeze
 * or release after overlap. Internal steering velocity alone misses these.
 */
import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { inFight, LANE } from "./lateral";
import { lineAt } from "../trackData";
import { straightPassSetup, straightGapOf } from "./duel";
import raceSim from "../../data/balance/race-sim.json";

test("a DRS zone crossing the line has one decision and never borrows braking distance", () => {
  const length = 5000;
  const tables = {
    length, M: 1, dOfTau: [0, 1], tauAt: d => d,
    attacks: [{ drs: 0, tau: (300 - raceSim.duel.approachMetres) / length }],
    drsZones: [{ from: 0.95 }],
  };
  // Neither 250 m before the line nor 300 m after it can host the pass alone.
  const plan = straightPassSetup(2, tables, raceSim);
  expect(plan.spTau[0]).toBeCloseTo(0.95);
  expect(plan.spEndD[0]).toBeCloseTo(0.04);
  const sim = {
    ...plan, tables, gapS: [0.5], tau: [0.95], budget: [100],
    aero: { drs: { zoneGain: [0.02] } }, drsOpen: [1, 0],
  };
  expect(straightGapOf(sim, 0, 0, 1)).toBeCloseTo(0.32);
  sim.drsOpen[1] = 1;
  expect(straightGapOf(sim, 0, 0, 1)).toBe(0.5);
  // With a full approach after the line, read the new lap's pace plan.
  tables.attacks[0].tau += 300 / length;
  expect(straightPassSetup(2, tables, raceSim).spTau[0]).toBeCloseTo(0.01);
});

test("road-frame motion across attacks, covers and running side by side", async () => {
  const context = await packContext();
  const jerks = [], accel = [], rate = [];
  let attacks=0, covers=0, alongside=0;
  for (const [year,circuit] of [[2011,"istanbul"],[2024,"bahrain"],[2013,"shanghai"],[1988,null]]) {
    const w=weekend({year,circuit,context,seed:"oc-road-test"});
    const state=fromQuickRace(w.make(), {race:w.race});
    const sim=state._sim, track=sim.side.track;
    const hist=Array.from({length:sim.n},()=>({}));
    while (!state.finished && sim.leaderLap<=3) {
      stepOnce(state);
      for (let i=0;i<sim.n;i++) {
        const h=hist[i], dt=sim.dt;
        if (!sim.active[i] || sim.inPit[i] || sim.clock<5 || sim.crash?.motion?.[i]) {
          hist[i]={};
          continue;
        }
        const lane=sim.latState[i], fight=inFight(sim,i);
        const x=sim.lat[i]+lineAt(track,sim.P[i],sim.lat[i]).offset;
        const v=(x-h.x)/dt, a=(v-h.v)/dt, j=(a-h.a)/dt;
        if ((fight || h.fight) && Number.isFinite(j)) {
          jerks.push(Math.abs(j));
          accel.push(Math.abs(a));
          rate.push(Math.abs(v));
          if (lane===LANE.ATTACK_IN || lane===LANE.ATTACK_OUT) attacks++;
          if (lane===LANE.DEFEND || lane===LANE.COVER) covers++;
          if (lane===LANE.SIDE_BY_SIDE || lane===LANE.ALONGSIDE) alongside++;
        }
        h.x=x; h.v=v; h.a=a; h.fight=fight;
      }
    }
  }
  const percentile = (a,p) => a.sort((x,y)=>x-y)[Math.floor(a.length*p)];
  const metrics={attacks,covers,alongside,samples:jerks.length,rate95:percentile(rate,.95),
    accel95:percentile(accel,.95),jerk95:percentile(jerks,.95),jerk99:percentile(jerks,.99)};
  // eslint-disable-next-line no-console
  console.log("road-duels",JSON.stringify(metrics));
  expect(Math.min(attacks,covers,alongside)).toBeGreaterThan(0);
  expect(metrics.accel95).toBeLessThan(14);
  expect(metrics.jerk95).toBeLessThan(80);
  expect(metrics.jerk99).toBeLessThan(120);
},180000);
