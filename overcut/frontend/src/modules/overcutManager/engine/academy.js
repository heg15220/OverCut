// RF-STF-02/04/06/08, RF-FIN-01, RNF-05/06. Reports, academy rights and race contracts are distinct.
import { substream } from "../../overcutTrayectoria/engine/rng";
import { moneyScale, roundMoney } from "./economy";
import { postTransaction } from "./finance/ledger";
import { inventPerson } from "./names";
import { refreshRating } from "./world";
import { logPaddock } from "./paddockLog";
import balance from "../data/balance/paddock.json";
import market from "../data/balance/market.json";

export const ACADEMY = balance.academy;
export const TRAINING = { pace: "cornering", consistency: "accuracy", racecraft: "overtaking", wet: "adaptability" };
const A = ACADEMY;
export const scoutingCost = (career, academy = false) => roundMoney(moneyScale(career.year) * (academy ? A.tuition : A.fee));
const available = (career, d) => d && !d.teamId && ["junior", "free"].includes(d.status)
  && d.age <= A.maxAge && !career.market.signed[d.id] && !career.market.precontracts?.[d.id];

export function newAcademy(career, previous) {
  const stream = substream(career.seed, "scouts", career.teamId);
  const a = previous || {
    scouts: Array.from({ length: A.scouts }, () => ({
      ...inventPerson(stream), quality: stream.range(A.qualityMin, A.qualityMax), assignment: null,
    })),
    reports: {}, members: {},
  };
  for (const id of Object.keys(a.reports)) {
    const d = career.world.drivers[id];
    if (!d || d.status === "retired") delete a.reports[id];
    else if (a.reports[id].complete) d.scouted = true;
  }
  for (const scout of a.scouts) if (!a.reports[scout.assignment]) scout.assignment = null;
  for (const id of Object.keys(a.members)) if (!available(career, career.world.drivers[id])) delete a.members[id];
  return a;
}

export function assignScout(career, id, index) {
  const a = career.paddock.academy;
  const scout = a.scouts[index];
  const d = career.world.drivers[id];
  if (!d || d.status === "retired" || d.teamId === career.teamId || career.ended || career.round >= career.world.races.length) return { error: "invalid" };
  if (!scout || scout.assignment || a.reports[id]) return { error: "busy" };
  const cost = scoutingCost(career);
  if (career.finances.balance < cost) return { error: "money" };
  postTransaction(career, { amount: -cost, category: "other", kind: "scouting", meta: { driverId: id } });
  scout.assignment = id;
  a.reports[id] = { scout: index, visits: 0, complete: false };
  return { ok: true };
}

export function trainJunior(career, id, focus) {
  const a = career.paddock.academy;
  const d = career.world.drivers[id];
  if (career.ended || !Object.hasOwn(TRAINING, focus) || !available(career, d) || !a.reports[id]?.complete) return { error: "invalid" };
  if (a.members[id]) {
    a.members[id].focus = focus;
    return { ok: true };
  }
  if (Object.keys(a.members).length >= A.capacity) return { error: "full" };
  const cost = scoutingCost(career, true);
  if (career.finances.balance < cost) return { error: "money" };
  postTransaction(career, { amount: -cost, category: "other", kind: "academy", meta: { driverId: id } });
  a.members[id] = { focus, sessions: 0, joined: career.year, initial: d.rating };
  // An academy affiliation is training support, not a binding F1 contract.
  for (const team of Object.values(career.paddock.teams)) {
    if (team.prospect?.driverId === id) delete team.prospect;
  }
  logPaddock(career, { topic: "enrolled", teamId: career.teamId, driverId: id, focus });
  return { ok: true };
}

export const releaseJunior = (career, id) => { delete career.paddock.academy.members[id]; };

export function eligibleYear(career, driver) {
  const first = career.mode !== "free" ? driver.debutYear || career.year : career.year;
  return Math.max(first, career.year + Math.max(0, market.signing.minAge - driver.age));
}

export function advanceAcademy(career) {
  const a = career.paddock.academy;
  for (const scout of a.scouts) {
    const d = career.world.drivers[scout.assignment];
    if (!d || d.teamId === career.teamId || d.status === "retired") {
      if (scout.assignment) delete a.reports[scout.assignment];
      scout.assignment = null;
      continue;
    }
    const report = a.reports[d.id];
    report.visits++;
    const left = Math.max(0, A.observations - report.visits);
    const uncertainty = Math.ceil(A.uncertainty * left / A.observations / scout.quality);
    // Intersect successive intervals. A later report can never rule out the real ceiling.
    const stream = substream(career.seed, "assessment", career.teamId, scout.name, d.id, report.visits);
    const low = Math.round(d.talent) - stream.int(0, uncertainty);
    report.low = Math.max(report.low ?? 0, low);
    report.high = Math.min(report.high ?? 100, low + uncertainty);
    report.complete = !left;
    if (report.complete) {
      d.scouted = true;
      scout.assignment = null;
      logPaddock(career, { topic: "report", teamId: career.teamId, driverId: d.id, scout: scout.name,
        rating: d.rating, ceiling: report.high, earliest: eligibleYear(career, d) });
    }
  }
  for (const [id, member] of Object.entries(a.members)) {
    const d = career.world.drivers[id];
    if (!available(career, d)) {
      releaseJunior(career, id);
      continue;
    }
    coach(career, career.teamId, d, member);
    if (member.sessions === A.readiness) logPaddock(career, { topic: "ready", teamId: career.teamId, driverId: id,
      gain: Math.round((d.rating - member.initial) * 10) / 10,
      earliest: eligibleYear(career, d), focus: member.focus });
  }
  advanceRivalAcademies(career);
}

function coach(c, teamId, d, member) {
  const skill = TRAINING[member.focus];
  const room = Math.max(0, d.talent - d.rating);
  const stream = substream(c.seed, "academy", teamId, d.id, c.year, c.round);
  const progress = Math.min(room, stream.range(A.qualityMin, A.qualityMax));
  member.sessions++;
  if (!progress) return;
  d.attributes[member.focus] = Math.min(99, d.attributes[member.focus] + A.pace * progress);
  d.skills[skill] = Math.min(99, d.skills[skill] + A.skill * progress);
  refreshRating(d);
}

// Each rival can back one prospect. Only affiliated after observation, and
// the same junior never receives two teams' coaching in one weekend.
function advanceRivalAcademies(c) {
  const p = c.paddock;
  const teams = Object.entries(p.teams).filter(([id]) => id !== c.teamId && !c.world.teams[id].partial)
    .sort(([, a], [, b]) => b.youth - a.youth);
  const taken = new Set(Object.keys(p.academy.members));
  for (const [, policy] of teams) {
    const id = policy.prospect?.driverId;
    if (id && !taken.has(id) && available(c, c.world.drivers[id])) taken.add(id);
    else delete policy.prospect;
  }
  const juniors = Object.values(c.world.drivers).filter(d => d.status === "junior" && available(c, d) && !taken.has(d.id));
  for (const [teamId, policy] of teams) {
    if (!policy.prospect && c.round >= A.observations && juniors.length) {
      const score = d => d.rating + policy.youth * (d.talent - d.rating);
      juniors.sort((a, b) => score(b) - score(a));
      const d = juniors.shift();
      const focus = Object.keys(TRAINING).sort((a, b) => d.attributes[a] - d.attributes[b])[0];
      policy.prospect = { driverId: d.id, focus, sessions: 0, joined: c.year };
    }
    if (policy.prospect) coach(c, teamId, c.world.drivers[policy.prospect.driverId], policy.prospect);
  }
}
