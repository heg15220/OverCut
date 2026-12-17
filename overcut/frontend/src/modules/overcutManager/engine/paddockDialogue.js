// RF-STF-04/08, RF-DEV-04, RNF-05/06. Rank only paraphrases of the same fact.
import { substream } from "../../overcutTrayectoria/engine/rng";
import model from "../data/paddock-dialogue.model.json";
import balance from "../data/balance/paddock.json";

const B = balance.dialogue;
export const ambitionOf = (c, id) => substream(c.seed, "ambition", id).pick(["sport", "stability", "status"]);
export const lastResult = (c, id) => c.season.results[c.round - 1]?.rows.find(r => r.driverId === id && r.teamId === c.teamId);
export const hasPromise = (c, id) => (c.promises || []).some(p => p.kind === "role" && p.year === c.year && p.driverId === id);
export const canPromise = (c, d) => d?.contract?.teamId === c.teamId && d.contract.role === "second"
  && c.world.teams[c.teamId].drivers.includes(d.id) && !hasPromise(c, d.id)
  && !c.ended && c.round < c.world.races.length && !["review", "offseason"].includes(c.phase);

export function intentOf(e, own) {
  switch (e.topic) {
    case "verify": case "follow": return ["rumour", "approach", "talks"].includes(e.stage) ? e.stage : null;
    case "agent":
      if (e.walked) return "walked";
      if (e.status) return ["accepted", "counter"].includes(e.status) ? e.status : null;
      return e.willing ? "terms" : e.reason === "protected" ? "protected" : "unwilling";
    case "offer":
      if (e.status === "not-interested") return "unwilling";
      return ["accepted", "counter", "walked", "rejected", "protected"].includes(e.status) ? e.status : null;
    case "role": return e.salary ? "alternative" : "fixed";
    case "factory": return e.teamId === own ? "factory" : "rival";
    case "resources": return e.left ? "quota" : "open";
    case "completed": return e.failed ? "failed" : "completed";
    case "debrief": return e.role === "second" ? "concern" : "debrief";
    case "dropped": case "design": case "ready": case "enrolled": case "report":
    case "promise": case "kept": case "broken": case "renew": case "signed": return e.topic;
    default: return null;
  }
}

const sameTerms = (a, b) => a && a.salary === b.salary && a.role === b.role && a.years === b.years;
export function supported(c, e, intent, evidence) {
  const id = e.driverId;
  const d = c.world.drivers[id];
  const p = c.paddock;
  const team = p.teams[e.teamId];
  if (!intent || !team || (id && !d)) return false;
  const rival = c.market.precontracts?.[id];
  const deal = c.market.signed[id];
  const talks = c.market.talks[id];
  const member = p.academy.members[id];
  const report = p.academy.reports[id];
  if (["agent", "offer", "role", "verify", "follow"].includes(e.topic) && (!d || rival || deal || d.status === "retired")) return false;
  switch (intent) {
    case "signed": case "renew":
      if (!Number.isInteger(e.until)) return false;
      if (intent === "signed" && rival) return rival.teamId === e.teamId && rival.until === e.until;
      if (intent === "signed" && deal) return e.teamId === c.teamId && e.until === c.year + deal.years && deal.seat === e.seat;
      return d?.contract?.teamId === e.teamId && d.contract.until === e.until;
    case "approach": case "talks": case "rumour": return team.lead?.driverId === id && team.lead.stage === intent;
    case "dropped": return !!d && rival?.teamId !== e.teamId;
    case "accepted": return sameTerms(talks?.agreed, e);
    case "counter": return !talks?.walked && !talks?.agreed && sameTerms(talks?.counter, e);
    case "walked": return !!talks?.walked;
    case "rejected": return !!talks?.last && !talks.walked && !talks.agreed && !talks.counter;
    case "terms": return !talks?.agreed && !talks?.walked && !talks?.counter && evidence?.willing && sameTerms(evidence, e);
    case "protected": return (talks?.ask || evidence)?.reason === "protected";
    case "unwilling": return (talks?.ask || evidence)?.willing === false;
    case "fixed": case "alternative": return p.rapport[id] && !talks?.agreed && !talks?.walked;
    case "report": return report?.complete && report.high === e.ceiling && e.rating === d.rating;
    case "enrolled": case "ready": return member?.focus === e.focus && (intent !== "ready" || member.sessions >= balance.academy.readiness);
    case "design": return c.rd.designs.some(x => x.part === e.part && x.cost === e.cost && x.rounds === e.rounds);
    case "failed": case "completed": return c.rd.done.some(x => x.year === c.year && x.round === c.round && x.part === e.part && !!x.failed === e.failed);
    case "rival": case "factory": return team.focus === e.focus && evidence?.focus === e.focus
      && e.gap === Math.round((Math.max(...Object.values(c.world.teams).map(t => t.car[e.focus])) - c.world.teams[e.teamId].car[e.focus]) * 10) / 10;
    case "quota": return evidence?.aero.active && evidence.aero.percent === e.percent
      && e.left.windTunnelRuns === evidence.aero.left.windTunnelRuns && e.left.cfdItems === evidence.aero.left.cfdItems;
    case "open": return evidence?.aero.active === false && !e.left;
    case "concern": case "debrief": return d?.contract?.teamId === c.teamId && d.contract.role === e.role
      && (intent === "concern" || !!lastResult(c, id))
      && ["status", "position", "points"].every(key => lastResult(c, id)?.[key] === e.result?.[key]);
    case "promise": return hasPromise(c, id) && d?.contract?.role === "second";
    case "kept": case "broken": return hasPromise(c, id) && (intent === "kept") === roleDelivered(c, d);
    default: return false;
  }
}

export const roleDelivered = (c, d) => d?.contract?.teamId === c.teamId && ["first", "equal"].includes(d.contract.role);

export function selectLine(c, e, intent, memory) {
  const cues = [ambitionOf(c, e.driverId || e.teamId)];
  if (memory?.trust < 0) cues.push("tense");
  else if (memory?.count) cues.push("familiar");
  if (c.round >= c.world.races.length * B.deadline) cues.push("deadline");
  if (e.rivals?.length || (e.driverId && Object.values(c.paddock.teams).some(x => x.lead?.driverId === e.driverId && x.lead.stage === "talks"))) cues.push("contest");
  const recent = c.paddock.history.filter(x => x.intent === intent);
  if (recent.some(x => x.driverId === e.driverId && x.teamId === e.teamId)) cues.push("repeat");
  const avoid = recent.slice(0, B.avoidRecent).map(x => x.line);
  const stream = substream(c.seed, "paddock-line", c.year, c.round, e.teamId, e.driverId, intent, memory?.count, recent.length);
  const w = model.weights[intent];
  const scores = w[cues[0]].map((_, i) => avoid.includes(i) ? -Infinity
    : cues.reduce((s, key) => s + w[key][i], 0) + stream.gumbel() * B.variation);
  return scores.indexOf(Math.max(...scores));
}
