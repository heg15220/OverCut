// RF-CAR-05, RF-DEV-04/05, RF-SIM-15. Seeded utility policy with an online
// bandit per constructor. Learn from delivered gains, not reported rumours.
import { clamp, substream } from "../../overcutTrayectoria/engine/rng";
import balance from "../data/balance/paddock.json";
import { hqEffect } from "./hq";
import { aeroCostOf, aeroStatus } from "./development/aero";
import { canDevelop } from "./development/supply";
import { roundCar } from "./car";

const B = balance.strategy;
const fields = ["aero", "chassis", "reliability", "power"];
const unit = value => Math.round(value * 1000) / 1000;
const areas = team => fields.filter(key => key !== "power" || canDevelop(team.parts?.supply, "engine"));

export function teamPolicy(career, team, prior) {
  const stream = substream(career.seed, "paddock", career.year, team.id);
  return {
    youth: unit(stream.next()), ambition: unit(stream.next()), specialty: stream.pick(areas(team)),
    estimates: prior?.estimates || {}, visits: {}, baseline: { ...team.car }, last: null, tests: null,
  };
}

export function chooseFocus(career, team, policy, best, summary) {
  const stream = substream(career.seed, "priorities", career.year, career.round, team.id);
  const failure = summary?.rows.some(row => row.teamId === team.id && row.component);
  const choices = areas(team).map(area => {
    const gap = Math.max(0, best[area] - team.car[area]);
    const visits = policy.visits[area] || 0;
    const exploration = Math.sqrt(Math.log(2 + career.round) / (1 + visits));
    const score = B.weakness * gap / 100 + (area === policy.specialty ? B.specialty : 0)
      + (failure && area === "reliability" ? B.reliabilityRisk : 0)
      + B.reward * (policy.estimates[area] || 0)
      + B.explore * (exploration + stream.gumbel());
    return { area, score };
  });
  return choices.sort((a, b) => b.score - a.score)[0].area;
}

// Reserve runs only for an additional aero package. Ordinary upgrades still use
// the game's aggregate ATR elasticity. Never give a customer its own engine programme.
export function allocateDevelopment(career, team, next, era, position) {
  const p = career.paddock?.teams[team.id];
  if (!p || career.spectator) return;
  const area = p.focus;
  const stream = substream(career.seed, "correlation", career.year, career.round, team.id);
  const status = aeroStatus({ state: p.tests, era, year: career.year, round: career.round,
    raceCount: career.world.races.length, position, winter: false });
  let blocked = false;
  let part = null;
  let efficiency = 1;
  if (area === "aero") {
    const candidates = team.parts.list.filter(id => aeroCostOf(id, "normal"));
    const feasible = candidates.filter(id => {
      const cost = aeroCostOf(id, "normal");
      return !status.active || Object.keys(cost).every(key => cost[key] <= status.left[key]);
    });
    blocked = !feasible.length;
    if (!blocked) {
      part = stream.pick(feasible);
      const cost = aeroCostOf(part, "normal");
      if (status.active) {
        const used = Object.fromEntries(Object.keys(cost).map(key => [key, status.used[key] + cost[key]]));
        p.tests = { year: career.year, period: status.period, used };
      }
      efficiency = hqEffect(career, "tunnelEfficiency", { teamId: team.id }) * hqEffect(career, "cfdEfficiency", { teamId: team.id });
    }
  }
  const missed = !blocked && stream.chance(B.correlationRisk * p.ambition / efficiency);
  // RF-CAR-05: pre-ATR historical packs keep the original progression exactly.
  const shift = B.shift * p.ambition * (career.mode === "free" ? 1 : status.active ? B.historical : 0);
  const donors = areas(team).filter(key => key !== area && next[key] > team.car[key]);
  let redirected = 0;
  if (!blocked) for (const key of donors) {
    const budget = (next[key] - team.car[key]) * shift / donors.length;
    next[key] -= budget;
    redirected += budget;
  }
  if (!missed && !blocked) next[area] = Math.min(area === "reliability" ? 99 : 100, next[area] + redirected * efficiency);
  if (shift) Object.assign(next, roundCar(next));
  p.pending = { area, missed, blocked, part, before: team.car[area] };
}

export function observeDevelopment(team, policy) {
  if (!policy.pending) return;
  const { area, before, missed, blocked, part } = policy.pending;
  const gain = unit(team.car[area] - before);
  policy.last = { area, gain, missed, blocked, part };
  delete policy.pending;
  policy.visits[area] = (policy.visits[area] || 0) + 1;
  const old = policy.estimates[area] || 0;
  const reward = missed || blocked ? -1 : clamp(gain, -1, 1);
  policy.estimates[area] = unit(old + B.learn * (reward - old));
}
