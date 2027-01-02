import balance from "../data/balance/race-sim.json";

// A manual swap has a dedicated safe manoeuvre. The AI's own swap flag
// still goes through its normal tactical planner.
export const teamFightBlocked = (state, teamId) => {
  const order = state.teamOrders?.[teamId];
  return order === "hold" || (order === "swap" && Boolean(state.teamSwaps?.[teamId]));
};

// Keep the intended direction, even if a pit stop, failure or unrelated pass
// changes the classification while the instruction is pending.
export const requestTeamOrder = (state, teamId, order, rules) => {
  if (state.finished || rules.teamOrdersBanned || !["free", "hold", "swap"].includes(order)) return state;
  const pair = state.cars.filter((car) => car.teamId === teamId && car.status === "running");
  if (pair.length !== 2 && !(order === "free" && state.teamOrders[teamId])) return state;
  if (order === "swap") {
    if (state.teamOrders[teamId] === "swap" && state.teamSwaps?.[teamId]) return state;
    const sim = state._sim;
    const [front, back] = pair.sort((a, b) => {
      if (sim?.started) {
        const lead = sim.P[state.cars.indexOf(b)] - sim.P[state.cars.indexOf(a)];
        if (lead) return lead;
      }
      return a.position - b.position;
    });
    if (!state.teamSwaps) state.teamSwaps = {};
    state.teamSwaps[teamId] = { frontId: front.id, backId: back.id, stage: "requested" };
  } else if (state.teamSwaps) {
    delete state.teamSwaps[teamId];
  }
  state.teamOrders[teamId] = order;
  return state;
};

export const endSwap = (state, teamId, stage) => {
  state.teamOrders[teamId] = "free";
  state.teamSwaps[teamId].stage = stage;
  delete state.teamSwaps[teamId].engaged;
};

// Quick races resolve one lap at a time. Never move a car through intervening
// rivals or turn an undercut into an order in the opposite direction.
export const quickTeamSwap = (state, teamId, ordered, yellow) => {
  const request = state.teamSwaps[teamId];
  const front = ordered.find((car) => car.id === request.frontId);
  const back = ordered.find((car) => car.id === request.backId);
  if (!front || !back || front.status !== "running" || back.status !== "running") {
    endSwap(state, teamId, "stopped");
    return null;
  }
  const gap = back.time - front.time;
  if (gap < 0) {
    endSwap(state, teamId, "settled");
    return null;
  }
  const cfg = balance.teamOrders;
  if (state.safetyCar || yellow) request.stage = "restricted";
  else if (front.pit || back.pit || front.pitRequest || back.pitRequest) request.stage = "boxes";
  else if (ordered.indexOf(back) !== ordered.indexOf(front) + 1 ||
    ordered.some((car) => car.teamId !== teamId && car.time > front.time && car.time <= back.time)) request.stage = "traffic";
  else if (gap > cfg.swapGapSec) request.stage = "gap";
  else {
    front.time = back.time + cfg.quickClearSec;
    endSwap(state, teamId, "done");
    return { type: "swap", carId: back.id, otherId: front.id };
  }
  return null;
};
