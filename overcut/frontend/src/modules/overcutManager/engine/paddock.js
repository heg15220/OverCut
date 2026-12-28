// RF-CAR-03/05, RF-STF-04/08, RF-DEV-01..06. Only the market can confirm a deal.
import { substream } from "../../overcutTrayectoria/engine/rng";
import balance from "../data/balance/paddock.json";
import rumours from "../data/balance/rumours.json";
import { availableNextSeason } from "./availability";
import { advanceAcademy, newAcademy, eligibleYear } from "./academy";
import { teamPolicy, chooseFocus, observeDevelopment } from "./paddockPolicy";
import { logPaddock, promiseRole } from "./paddockLog";
import { lastResult, hasPromise } from "./paddockDialogue";
import { beatsMateOf, careerDesirability, MARKET } from "./marketAI";
import { advanceNegotiations, assessOffer, askingTerms, buyoutFee, marketStatusOf } from "./market";
import { continuityTable } from "./marketIntelligence";
import { aeroResourcesOf, designQuote, seatCar } from "./development";
import { partSpec, statArea } from "./development/parts";
import { buildingAvailable, hqEffect } from "./hq";

export const PADDOCK = balance.market;
const B = PADDOCK;
const marketRound = c => Math.ceil(c.world.races.length * MARKET.openShare);
const nextSeason = c => !c.customSeason && !c.ended;
const rnd = x => Math.round(x * 10) / 10;
const moving = (c, d, planned = false) => d && !c.market.signed[d.id] && !c.market.poached?.[d.id] && !c.market.precontracts?.[d.id]
  && d.status !== "retired" && availableNextSeason(c, d) && (planned || !(d.contract?.until > c.year)) && eligibleYear(c, d) <= c.year + 1;

/**
 * RF-INB-05, DF-12: what the paddock says of the rivals comes from what they really intend (gestion/intents.js). Of every
 * hundred stories in each phase, `rumours.json leads.truth` are true: some teams are seen with the driver they want and the
 * rest with one they do not, never more stories than the truth behind them allows. Which ones, by the seed of the year, so a
 * story does not change every race.
 * Returns { teamId: driverId }, where null asks for the wrong driver, or null when nobody knows the plan.
 */
function storiesOf(c, stage) {
  const intents = Object.entries(c.gestion?.intents || {});
  if (!intents.length) return null;
  const draw = (label, id) => substream(c.seed, "rumour", label, c.year, id).next();
  const wanted = Object.fromEntries(intents.map(([teamId, list]) => [teamId, list.find(entry => entry.year === c.year && moving(c, c.world.drivers[entry.driverId], true))?.driverId])
    .filter(([teamId, id]) => id && c.world.teams[teamId]));
  const truth = rumours.leads.truth[stage];
  const total = Math.min(rumours.leads.stories, Math.floor(Object.keys(wanted).length / truth));
  const right = total * truth;
  const seen = Object.keys(wanted).sort((a, b) => draw("seen", a) - draw("seen", b)).slice(0, Math.floor(right) + Number(draw("right", stage) < right % 1));
  const mistaken = Object.values(c.world.teams).filter(team => team.id !== c.teamId && !team.partial && !seen.includes(team.id))
    .map(team => team.id).sort((a, b) => draw("mistaken", a) - draw("mistaken", b)).slice(0, total - seen.length);
  return { wanted, stories: Object.fromEntries([...seen.map(id => [id, wanted[id]]), ...mistaken.map(id => [id, null])]) };
}

/** The phase of the market everybody can see: it goes with the calendar, not with who is right. */
const stageAt = c => {
  const progress = c.round / marketRound(c);
  return progress >= B.late ? "talks" : progress >= B.early ? "approach" : "rumour";
};

export function updateLeads(c) {
  const p = c.paddock;
  if (!p || !nextSeason(c) || c.market.ai || c.round >= marketRound(c)) return;
  const plan = storiesOf(c, stageAt(c));
  const appeal = careerDesirability(c);
  const ahead = beatsMateOf(c);
  const outlook = continuityTable(c);
  const drivers = Object.values(c.world.drivers).filter(d => moving(c, d) && !p.academy.members[d.id]
    && !(c.mode !== "free" && d.status === "free" && d.lastActive < c.year));
  const demand = new Map();
  const progress = c.round / marketRound(c);
  for (const team of Object.values(c.world.teams)) {
    if (team.id === c.teamId || team.partial) continue;
    const policy = p.teams[team.id];
    if (plan && plan.stories[team.id] === undefined) { policy.lead = null; continue; }
    if (plan?.stories[team.id]) {
      const driverId = plan.stories[team.id];
      demand.set(driverId, (demand.get(driverId) || 0) + 1);
      policy.lead = { driverId, stage: stageAt(c), since: policy.lead?.driverId === driverId ? policy.lead.since : c.round };
      continue;
    }
    const vacancy = plan || team.drivers.some(id => (c.world.drivers[id]?.contract?.until ?? c.year) <= c.year) || team.drivers.length < 2;
    if (!vacancy) { policy.lead = null; continue; }
    const stream = substream(c.seed, "recruitment", c.year, team.id, plan ? "wrong" : c.round);
    const candidates = drivers.filter(d => d.teamId !== team.id && !(c.gestion?.intents[team.id] || []).some(entry => entry.driverId === d.id) && (c.mode === "free" || d.real)
      && (d.teamId !== c.teamId || c.market.leaving.includes(d.id))).map(d => {
      const room = Math.max(0, d.talent - d.rating);
      const fit = Math.max(0, (appeal[d.teamId] || 0) - appeal[team.id]);
      const continuity = policy.lead?.driverId === d.id ? B.inertia : 0;
      // Lower-budget teams pursue attainable targets. A crowded auction
      // makes alternatives attractive without ruling out bidding wars.
      const competition = (demand.get(d.id) || 0) * B.bonus * (1 - policy.ambition / 2);
      const budget = MARKET.asking.eliteRating - B.fit * (1 - appeal[team.id]);
      const stretch = Math.max(0, d.rating - budget) * (1 - policy.ambition);
      const inactivity = d.status === "free" ? B.inertia * Math.max(1,c.year - (d.lastActive || c.year)) : 0;
      const score = d.rating + policy.youth * B.talent * room - fit * B.fit
        - competition - stretch - inactivity
        + (ahead[d.id] && c.round ? B.results : 0) + continuity + stream.normal(0, B.noise)
        + MARKET.negotiation.leadWeight * (0.5 - (outlook[d.id]?.continuity ?? 0.5));
      return { driverId: d.id, score, fit };
    });
    // Even a wrong story has to sound possible: nobody says the champion's driver is off to the back of the grid.
    const likely = plan ? candidates.filter(entry => entry.fit <= rumours.leads.step) : candidates;
    const target = (likely.length ? likely : candidates).sort((a, b) => b.score - a.score)[0];
    if (!target) { policy.lead = null; continue; }
    const driverId = target.driverId;
    demand.set(driverId, (demand.get(driverId) || 0) + 1);
    const since = policy.lead?.driverId === driverId ? policy.lead.since : c.round;
    const stage = plan ? stageAt(c) : progress >= B.late && since < c.round ? "talks" : progress >= B.early ? "approach" : "rumour";
    policy.lead = { driverId, stage, since };
  }
}

function updatePlans(c, summary) {
  const teams = Object.values(c.world.teams);
  const best = Object.fromEntries(["aero", "power", "chassis", "reliability"].map(key =>
    [key, Math.max(...teams.map(t => t.car[key]))]));
  for (const team of teams) {
    const policy = c.paddock.teams[team.id];
    observeDevelopment(team, policy);
    policy.focus = chooseFocus(c, team, policy, best, summary);
  }
  updateLeads(c);
}

export function initPaddock(c) {
  if (c.spectator || !c.world?.teams?.[c.teamId]) return;
  const prev = c.paddock;
  if (prev?.year === c.year && prev.teamId === c.teamId) return;
  const same = prev?.teamId === c.teamId;
  if (prev && !same) {
    for (const id of Object.keys(prev.academy.reports)) {
      if (c.world.drivers[id]) delete c.world.drivers[id].scouted;
    }
  }
  c.paddock = {
    year: c.year, teamId: c.teamId, round: c.round, contacts: [], rapport: {},
    history: same ? prev.history : [], memory: same ? prev.memory || {} : {},
    watching: {}, academy: newAcademy(c, same ? prev.academy : null),
    teams: Object.fromEntries(Object.values(c.world.teams).map(t => [t.id, teamPolicy(c, t, prev?.teams[t.id])])),
  };
  for (const [id, policy] of Object.entries(c.paddock.teams)) {
    const previous = prev?.teams[id]?.prospect;
    const d = c.world.drivers[previous?.driverId];
    if (id !== c.teamId && d && !d.teamId && ["junior", "free"].includes(d.status)) policy.prospect = previous;
  }
  updatePlans(c, c.season.results?.[c.round - 1]);
}

export function advancePaddock(c, summary) {
  const p = c.paddock;
  if (!p || p.round === c.round) return;
  p.round = c.round;
  p.contacts = [];
  advanceAcademy(c);
  updatePlans(c, summary);
  advanceNegotiations(c);
  for (const [teamId, old] of Object.entries(p.watching)) {
    const lead = p.teams[teamId]?.lead;
    if (lead?.driverId !== old.driverId) {
      logPaddock(c, { topic: "dropped", teamId, driverId: old.driverId });
      delete p.watching[teamId];
    } else if (old.stage !== lead.stage) {
      logPaddock(c, { topic: "follow", teamId, ...lead });
      p.watching[teamId] = { ...lead };
    }
  }
  for (const item of c.rd.done.filter(x => x.year === c.year && x.round === c.round && x.part)) {
    logPaddock(c, { topic: "completed", part: item.part, failed: !!item.failed, teamId: c.teamId });
  }
}

export function marketDecisions(c) {
  const p = c.paddock;
  if (!p) return;
  p.watching = {};
  for (const [id, policy] of Object.entries(p.teams)) {
    const lead = policy.lead;
    if (lead && c.market.precontracts[lead.driverId]?.teamId !== id) {
      logPaddock(c, { topic: "dropped", teamId: id, driverId: lead.driverId });
    }
    policy.lead = null;
  }
  for (const [driverId, deal] of Object.entries(c.market.precontracts)) {
    logPaddock(c, { topic: "signed", driverId, ...deal });
    delete p.academy.members[driverId];
    for (const policy of Object.values(p.teams)) if (policy.prospect?.driverId === driverId) delete policy.prospect;
  }
  for (const driverId of c.market.ai.renewals) {
    const { teamId, until } = c.world.drivers[driverId].contract;
    logPaddock(c, { topic: "renew", driverId, teamId, until });
  }
  advanceNegotiations(c);
}

export function engineeringReport(c, teamId) {
  const team = c.world.teams[teamId];
  const p = c.paddock.teams[teamId];
  const seats = team.drivers.map((id, i) => {
    const car = seatCar(team, id, i);
    return { driverId: id, car, change: rnd(car[p.focus] - p.baseline[p.focus]) };
  });
  const own = teamId === c.teamId;
  const aero = aeroResourcesOf(own ? c : { ...c, teamId, rd: { ...c.rd, aero: p.tests } });
  const efficiency = id => buildingAvailable(id, c.year) ? Math.round(hqEffect(c, id === "cfd" ? "cfdEfficiency" : "tunnelEfficiency", { teamId }) * 100) : null;
  return { seats, aero, tunnel: efficiency("windTunnel"), cfd: efficiency("cfd"), focus: p.focus, last: p.last };
}

export function suggestedDesign(c, focus) {
  const team = c.world.teams[c.teamId];
  const requests = team.parts.list.filter(part => Object.keys(partSpec(part).stats).some(stat => statArea(stat) === focus));
  const options = requests.map(part => designQuote(c, { part })).filter(q => !q.error);
  const value = q => (q.expected.areas[focus] || 0) * (1 - q.failure) / Math.max(1, q.cost);
  return options.sort((a, b) => a.blocked.length - b.blocked.length || value(b) - value(a))[0];
}

// A private introduction changes the first offer. Re-reading reports or reopening
// the panel does not consume any random draws or stack a relationship bonus.
export function askPaddock(c, teamId, topic, driverId = null) {
  const p = c.paddock;
  const policy = p.teams[teamId];
  if (!policy || c.ended) return { error: "invalid" };
  const entry = { teamId, topic };
  let evidence;
  if (topic === "verify" || topic === "agent") {
    const id = topic === "verify" ? policy.lead?.driverId : driverId;
    const d = c.world.drivers[id];
    if (!d || d.status === "retired" || c.market.signed[id] || c.market.precontracts?.[id]) return { error: "closed" };
    const key = topic + ":" + (topic === "verify" ? teamId : id);
    if (p.contacts.includes(key) || p.contacts.length >= B.contacts) return { error: "busy" };
    if (topic === "agent" && teamId !== c.teamId) return { error: "invalid" };
    p.contacts.push(key);
    entry.driverId = id;
    if (topic === "verify") {
      Object.assign(entry, policy.lead);
      p.watching[teamId] = { ...policy.lead };
      entry.until = d.contract?.until ?? null;
      entry.rivals = Object.entries(p.teams).filter(([team, other]) => team !== teamId && other.lead?.driverId === id)
        .map(([team]) => c.world.teams[team].name);
    }
    else {
      const talks = c.market.talks[id];
      const ask = talks?.ask || askingTerms(c, d);
      if (ask.willing && !c.market.talks[id]) p.rapport[id] = true;
      const terms = c.market.talks[id]?.ask || askingTerms(c, d);
      evidence = terms;
      const status = marketStatusOf(c, d);
      const next = ["contracted", "expiring", "own"].includes(status) || ["review", "offseason"].includes(c.phase);
      Object.assign(entry, { willing: terms.willing, role: terms.role, salary: terms.salary, years: terms.years,
        fee: status === "contracted" ? buyoutFee(c, d) : 0, reason: terms.reason,
        walked: !!c.market.talks[id]?.walked, earliest: Math.max(c.year + Number(next), eligibleYear(c, d)) });
      const current = talks?.agreed || talks?.counter;
      if (current && !talks.walked) Object.assign(entry, { status: talks.agreed ? "accepted" : "counter",
        salary: current.salary, role: current.role, years: current.years });
    }
  } else if (topic === "role") {
    const driver = c.world.drivers[driverId];
    if (!driver || !p.rapport[driverId] || c.market.signed[driverId] || c.market.precontracts?.[driverId]) return { error: "closed" };
    if (teamId !== c.teamId) return { error: "invalid" };
    const talks = c.market.talks[driverId];
    const ask = talks?.ask || askingTerms(c, driver);
    if (talks?.walked || talks?.agreed || !ask.willing) return { error: "closed" };
    // At the requested term, price the trade between salary and status with
    // the very same acceptance function as an offer. This is not an offer.
    const role = ask.role === "equal" ? (hasPromise(c, driverId) ? "first" : "second") : "equal";
    const price = assessOffer(c, driver, ask, { ...ask, role }, talks?.rounds).salary;
    Object.assign(entry, { driverId, role, years: ask.years,
      salary: price == null ? null : Math.max(price, ask.salary),
      remaining: ask.patience - (talks?.rounds || 0) });
  } else if (topic === "debrief" || topic === "promise") {
    const driver = c.world.drivers[driverId];
    if (teamId !== c.teamId || !c.world.teams[teamId].drivers.includes(driverId) || !driver) return { error: "closed" };
    if (topic === "promise") return promiseRole(c, driverId) ? { ok: true } : { error: "closed" };
    const row = lastResult(c, driverId);
    if (!row && driver.contract?.role !== "second") return { error: "closed" };
    const mate = c.season.results[c.round - 1]?.rows.find(r => r.teamId === c.teamId && r.driverId !== driverId);
    Object.assign(entry, { driverId, role: driver.contract?.role, pending: hasPromise(c, driverId),
      mate: mate?.status === "finished" ? { position: mate.position, name: c.world.drivers[mate.driverId]?.name } : null,
      result: row ? { status: row.status, position: row.position, points: row.points } : null });
  } else if (topic === "factory" || topic === "resources") {
    const r = engineeringReport(c, teamId);
    evidence = r;
    if (topic === "factory") {
      const project = teamId === c.teamId ? c.rd.designs[0] : null;
      const done = teamId === c.teamId && c.rd.done.find(x => x.year === c.year && x.round === c.round && x.part);
      Object.assign(entry, { focus: r.focus, last: r.last, change: r.seats.map(s => s.change),
        gap: rnd(Math.max(...Object.values(c.world.teams).map(t => t.car[r.focus])) - c.world.teams[teamId].car[r.focus]),
        project: project ? { part: project.part, left: project.roundsLeft } : null,
        done: done ? { part: done.part, failed: !!done.failed } : null });
    } else Object.assign(entry, { tunnel: r.tunnel, cfd: r.cfd, left: r.aero.left || null, percent: r.aero.percent || null,
      used: r.aero.used ? { ...r.aero.used } : null });
  } else return { error: "invalid" };
  return logPaddock(c, entry, evidence) ? { ok: true } : { error: "invalid" };
}
