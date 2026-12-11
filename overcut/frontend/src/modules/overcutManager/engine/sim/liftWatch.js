/**
 * PISTA-FLUIDA PF-4 (b) (petición del usuario del 11/12/2026: minifrenadas al final de las rectas yendo a fondo; RF-SIM-01,
 * RF-SIM-06, RF-SIM-07, RNF-05): the lifts and brakes on the straights of a step race, on the engine. A straight is a
 * run of time-share cells where the reference trace is flat out (stepRace.js fullBin). A car on one - in green, from
 * the leader's lap 2, on the road and not in an episode - that slows by more than `liftMps2` in a step while the trace
 * does not slow there lifts; it brakes when it slows more than drag and engine braking can (pedals: brake > 0). Each
 * is tagged with what held or slowed it: the cap of the traffic (sim.heldBy, HELD_BY), what cut its pace (sim.liftBy,
 * LIFT_BY), a claim, the tow ending, the flap shutting. Reads only (RNF-05).
 */

import { fromQuickRace, stepOnce } from "./index";
import { HELD_BY, LIFT_BY } from "./stepRace";
import { weekend } from "./simTestKit";

const frac = (x) => x - Math.floor(x);
const HELD = Object.fromEntries(Object.entries(HELD_BY).map(([k, v]) => [v, k]));

export const emptyLifts = () => ({ straights: 0, liftedStraights: 0, brakedStraights: 0, liftSteps: 0, brakeSteps: 0, steps: 0, why: {}, whyBrake: {}, drop: [] });

/** Watch the first `laps` laps of one race (`seed`) of `year` at `circuit` (null: the season's first) into `tally`. */
export const watchLifts = ({ year, circuit = null, seed, laps = 8, context = null, liftMps2 = 2, tally = emptyLifts() }) => {
  const w = weekend({ year, circuit, seed, context });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  const n = sim.n;
  const prevV = new Float64Array(n).fill(NaN);
  const prevCell = new Int32Array(n).fill(-1);
  const onStraight = new Uint8Array(n);
  const lifted = new Uint8Array(n);
  const braked = new Uint8Array(n);
  while (!state.finished && sim.leaderLap <= laps) {
    const pre = [];
    for (let i = 0; i < n; i += 1) pre.push({ dv: sim.wakePhys ? sim.wakePhys.dv[i] : 0, drs: sim.drsOpen[i] > 0, sp: sim.spPhase ? sim.spPhase[i] : 0, ck: sim.ovt && sim.tac ? sim.tac.ckStage[i] : 0 });
    stepOnce(state);
    const green = !state.safetyCar && !sim.red && sim.leaderLap >= 2;
    for (let i = 0; i < n; i += 1) {
      const ok = green && sim.active[i] && sim.inPit[i] === 0 && !(sim.crash && sim.crash.off[i]) && !sim.incident[i];
      const cell = Math.min(sim.tables.M - 1, (frac(sim.tau[i]) * sim.tables.M) | 0);
      const full = sim.fullBin[cell] === 1 && prevCell[i] >= 0 && sim.fullBin[prevCell[i]] === 1;
      if (ok && full) {
        if (!onStraight[i]) {
          onStraight[i] = 1;
          lifted[i] = 0;
          braked[i] = 0;
          tally.straights += 1;
        }
        tally.steps += 1;
        const vRef = sim.tables.vRef;
        const refA = vRef ? (vRef[cell] - vRef[prevCell[i]]) / sim.dt : 0;
        const a = (sim.v[i] - prevV[i]) / sim.dt;
        if (a < -liftMps2 && refA > -liftMps2) {
          const p = pre[i];
          const tags = [];
          if (sim.heldBy[i]) tags.push(HELD[sim.heldBy[i]]);
          if (sim.drive.lifted[i]) tags.push("coast");
          Object.entries(LIFT_BY).forEach(([name, bit]) => {
            if (sim.liftBy[i] & bit) tags.push(name);
          });
          if (p.dv > 0 && sim.wakePhys && sim.wakePhys.dv[i] === 0) tags.push("towReset");
          if (p.drs && !(sim.drsOpen[i] > 0)) tags.push("drsShut");
          if (p.sp) tags.push("straightPass");
          if (p.ck) tags.push("claim");
          if (!tags.length) tags.push("other");
          const key = tags.join("+");
          tally.liftSteps += 1;
          tally.why[key] = (tally.why[key] || 0) + 1;
          tally.drop.push(-a);
          if (!lifted[i]) tally.liftedStraights += 1;
          lifted[i] = 1;
          if (sim.drive.brake[i] > 0) {
            tally.brakeSteps += 1;
            tally.whyBrake[key] = (tally.whyBrake[key] || 0) + 1;
            if (!braked[i]) tally.brakedStraights += 1;
            braked[i] = 1;
          }
        }
      } else onStraight[i] = 0;
      prevV[i] = sim.v[i];
      prevCell[i] = cell;
    }
  }
  return tally;
};

/** Is a cause key a car truly there (the traffic's caps, its dirty air, a fight) or a yellow flag? */
export const trafficCause = (key) => /^(LEVEL|SECOND|YIELD|MIN_GAP|SETTLED|GATE)/.test(key) || ["YELLOW", "BAND", "claim", "straightPass", "DIRTY", "DUEL", "BLUE"].some((tag) => key.includes(tag));
