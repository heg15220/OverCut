import { endSwap } from "../teamOrders";
import { ROLE, startPass } from "./duel";
import { fightRoomAt, fitsAbreast } from "./lateral";
import { inCorner } from "./trackTables";

const frac = (x) => x - Math.floor(x);

const fullThrottle = (sim, i) => {
  const cell = Math.floor(frac(sim.tau[i]) * sim.tables.M);
  return sim.fullBin[cell] === 1 && !inCorner(sim.tables, frac(sim.P[i]));
};
const busy = (sim, i) => sim.duelRole[i] !== ROLE.NONE || sim.spPhase[i] ||
  sim.passPending?.[i] || sim.claimTau?.[i] >= 0 || sim.tac?.ckStage[i] === 1 ||
  sim.tac?.sbsOther[i] >= 0 || sim.tac?.coverSide[i];
const unsafe = (sim, i) => sim.incident[i] || sim.offM[i] > 0 || sim.recoverUntil[i] > sim.clock ||
  sim.crash?.pullSide[i] || sim.crash?.bypassSide[i] || sim.crash?.avoid?.of[i] >= 0 || sim.delay[i] > 0;
const inYellow = (sim, i) => {
  const d = frac(sim.P[i]);
  return sim.yellows.some(({ from, to }) => from <= to ? d >= from && d <= to : d >= from || d <= to);
};

// Recheck both before the lift and after movement. A yellow, failure or
// pit entry may have started on the very step the other car went ahead.
const interrupted = (state, f, b) => {
  const sim = state._sim;
  if (!sim.active[f] || !sim.active[b] || state.cars[f].status !== "running" || state.cars[b].status !== "running") return "stopped";
  if (sim.inPit[f] || sim.inPit[b] || sim.pitCall[f] || sim.pitCall[b]) return "boxes";
  if (state.safetyCar || sim.red || inYellow(sim, f) || inYellow(sim, b) || unsafe(sim, f) || unsafe(sim, b)) return "restricted";
  return null;
};

// Only the original leader lifts. The other car still has to make up the
// distance on the road, with the usual speed, lateral and traffic limits.
const progress = (state, request, teamId) => {
  const sim = state._sim;
  const cfg = sim.balance.teamOrders;
  const f = state.cars.findIndex((car) => car.id === request.frontId);
  const b = state.cars.findIndex((car) => car.id === request.backId);
  const pause = interrupted(state, f, b);
  if (pause === "stopped") {
    endSwap(state, teamId, pause);
    return;
  }
  const engaged = request.engaged && sim.duelRole[b] === ROLE.PASSING && sim.duelOther[b] === f;
  if (!engaged || pause) request.engaged = false;
  if (!request.engaged && sim.P[b] > sim.P[f]) {
    endSwap(state, teamId, "settled");
    return;
  }
  if (pause) request.stage = pause;
  else if (!engaged && sim.ahead[b] !== f) request.stage = "traffic";
  else if (!engaged && sim.lapDiff[b] !== 0) request.stage = "lap";
  else if (!engaged && sim.gapS[b] > cfg.swapGapSec) request.stage = "gap";
  else if (!fullThrottle(sim, f) || !fullThrottle(sim, b) ||
      !fitsAbreast(sim.side, sim.P[f], 2) || !fitsAbreast(sim.side, sim.P[b], 2)) request.stage = "track";
  else if (engaged) request.stage = "passing";
  else if (busy(sim, f) || busy(sim, b)) request.stage = "track";
  else if (sim.gapS[b] > cfg.passGapSec) request.stage = "closing";
  else {
    const offset = sim.lat[b] - sim.lat[f];
    const roomier = fightRoomAt(sim.side, sim.P[b], 1) >= fightRoomAt(sim.side, sim.P[b], -1) ? 1 : -1;
    const sign = Math.abs(offset) >= sim.side.spec.carWidth ? Math.sign(offset) : roomier;
    // Reserve lateral space without a speed bonus or an early overtake event.
    startPass(state, b, f, sign, { claim: true, event: false });
    request.engaged = true;
    request.stage = "passing";
  }
};

export const teamOrderStep = (state) => {
  if (!state.teamSwaps) return;
  for (const [teamId, request] of Object.entries(state.teamSwaps)) {
    if (state.teamOrders[teamId] === "swap") progress(state, request, teamId);
  }
};

export const confirmTeamSwaps = (state, pushEvent) => {
  if (!state.teamSwaps) return;
  const sim = state._sim;
  for (const [teamId, request] of Object.entries(state.teamSwaps)) {
    if (!request.engaged || state.teamOrders[teamId] !== "swap") continue;
    const f = state.cars.findIndex((car) => car.id === request.frontId);
    const b = state.cars.findIndex((car) => car.id === request.backId);
    const pause = interrupted(state, f, b);
    if (pause) {
      request.engaged = false;
      if (pause === "stopped") endSwap(state, teamId, pause);
      else request.stage = pause;
      continue;
    }
    if ((sim.P[b] - sim.P[f]) * sim.tables.length < sim.balance.teamOrders.clearMetres) continue;
    endSwap(state, teamId, "done");
    pushEvent(state, sim.laps[b] + 1, { type: "swap", carId: request.backId, otherId: request.frontId, t: sim.clock });
  }
};
