/**
 * The people of the factory between one contract and the next (GESTION-VIVA §7.1, §7.2; RF-STF-01, RF-STF-04, RF-HIS-00):
 * who is on the market, who has signed and is still serving his notice, who covers meanwhile and whose contract ends.
 * The people come from staffCatalog.js: real ones, who can also be hired by an offer with no talk (§7.2), and invented
 * ones, who sit down and talk. Nothing about them is saved until they sign.
 */

import { substream } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/tables.json";
import catalog from "../../data/balance/staff-catalog.json";
import { roundMoney, staffSalary } from "../economy";
import { hqEffect } from "../hq";
import { addInbox } from "../inbox";
import { STAFF_ROLES, ledger, staffCandidates, userTeam } from "../market";
import { inventPerson } from "../names";
import { canWorkIn, incumbentOf, inventedPeople, isRealId, jobIn, postOfJob, postsFor, realPeople, realPerson } from "../staffCatalog";
import { nowTick, roundsRun } from "./clock";
import { activeObligations, conditionFor, promise } from "./obligations";
import { matter } from "./matters";
import { castable, personOf, relationWord } from "./relations";

const S = balance.staff;

const movesOf = (career) => career.gestion?.staff.moves || [];
export const pendingFor = (career, post) => movesOf(career).find((move) => move.post === post) || null;
const taken = (career, id) => Object.values(career.staff || {}).some((person) => person?.id === id) || movesOf(career).some((move) => move.person.id === id);

/** Where he works today and how long he owes them: always the same for the same person. */
const situationOf = (career, id) => {
  const stream = substream(career.seed, "staff-market", id);
  const teams = Object.keys(career.world.teams).filter((teamId) => teamId !== career.teamId).sort();
  if (!teams.length || !stream.chance(S.employed)) return { from: null, weeks: 0 };
  const from = stream.pick(teams);
  return { from, weeks: stream.int(...S.notice.find((entry) => career.year <= entry.to).weeks) };
};

const noticeOf = (career, id, from) => (from ? substream(career.seed, "staff-notice", id, career.year).int(...S.notice.find((entry) => career.year <= entry.to).weeks) : 0);
/** Who can be called for a post now, the best first: [{ …person, post, from, weeks, house?, boss? }]. */
export const candidatesFor = (career, post) => {
  if (!postsFor(career.year).includes(post)) return [];
  const priced = (person) => ({ ...person, salary: roundMoney(staffSalary(person.rating, career.year) * 1.1) });
  const real = post === "commercial" || career.customSeason ? [] : realPeople(career.year, post, career.world.teams).map((person) => {
    // Somebody of your own factory moves post without notice.
    const house = person.from === career.teamId;
    return priced({ ...person, from: house ? null : person.from, house, weeks: house ? 0 : noticeOf(career, person.id, person.from) });
  });
  const invented = inventedPeople(career.seed, post, career.year).map((person) => priced({ ...person, ...situationOf(career, person.id) }));
  return [...real, ...invented].filter((person) => !taken(career, person.id)).sort((a, b) => b.rating - a.rating || (a.id < b.id ? -1 : 1));
};

/** Somebody of the payroll, on the way or on the market: { …person, post, own?, pending?, from, weeks }, or null. */
export const staffPerson = (career, id) => {
  const own = Object.entries(career.staff || {}).find(([, person]) => person?.id === id);
  if (own) return { ...own[1], post: own[0], own: true, from: null, weeks: 0 };
  const move = movesOf(career).find((entry) => entry.person.id === id);
  if (move) return { ...move.person, post: move.post, pending: true, from: move.from, weeks: ticksToWeeks(career, move) };
  if (isRealId(id)) {
    const job = jobIn(realPerson(id), career.year) || { kind: realPerson(id).jobs[realPerson(id).jobs.length - 1][0] };
    return candidatesFor(career, postOfJob(job.kind)).find((person) => person.id === id) || null;
  }
  const [first, post] = String(id).split("-");
  if (first === "f") return (STAFF_ROLES.includes(post) && candidatesFor(career, post).find((person) => person.id === id)) || null;
  // A deal opened before the catalogue existed keeps its person.
  const old = STAFF_ROLES.includes(first) && staffCandidates(career, first).find((person) => person.id === id);
  return old && !taken(career, id) ? { ...old, post: first, real: false, ...situationOf(career, id) } : null;
};
export const ticksToWeeks = (career, move) => Math.max(0, move.due - nowTick(career)) * S.weeksPerTick;

export const marketSalary = (career, person) => staffSalary(person.rating, career.year);
export const canRenew = (career, person) => Boolean(person.own) && !person.interim && (person.contract?.until ?? career.year) - career.year <= S.renewWithin;

/** What sending the present one home costs. A stand-in goes back to his job for nothing. */
export const severanceFor = (career, post) => {
  const current = career.staff[post];
  return current && !current.interim ? roundMoney(current.salary * S.severance) : 0;
};

/** The post is not left empty: somebody from inside covers it. */
const cover = (career, post) => {
  const old = career.staff[post];
  if (!old || old.interim) return;
  const stream = substream(career.seed, "staff-deputy", post, career.year, nowTick(career));
  career.staff[post] = {
    id: `deputy-${post}-${nowTick(career)}`, role: post, ...inventPerson(stream), rating: Math.max(S.deputy.floor, old.rating + S.deputy.rating), age: stream.int(...S.deputy.age),
    salary: roundMoney(old.salary * S.deputy.salary), interim: true, real: false, contract: { from: career.year, until: career.year + 1, clauses: [] },
  };
};

const settleIn = (career, move) => {
  career.staff[move.post] = { ...move.person };
  const to = `staff:${move.person.id}`;
  (move.promises || []).forEach(({ kind, value }) => promise(career, { kind, to, cond: conditionFor(kind, to, value === null ? {} : { value }), src: "deal:staff_deal" }));
};

/** Somebody signs. With notice to serve he comes later; without it, now. */
export const signStaff = (career, person, { salary, years, notice = 0 }, promises = []) => {
  const winter = ["review", "offseason"].includes(career.phase);
  const { id, name, nat, rating, age, post, doubt = null, real = false } = person;
  const move = {
    post, from: person.from, due: nowTick(career) + Math.ceil(notice / S.weeksPerTick), promises,
    person: { id, role: post, name, nat, rating, age, salary, real, ...(doubt ? { doubt } : {}), contract: { from: career.year, until: career.year + years - (winter ? 0 : 1), clauses: [] } },
  };
  if (move.due <= nowTick(career)) settleIn(career, move);
  else {
    cover(career, post);
    career.gestion.staff.moves.push(move);
  }
  return move;
};

export const renewStaff = (career, person, { salary, years }) => {
  const own = career.staff[person.post];
  own.salary = salary;
  own.contract = { ...own.contract, until: Math.max(career.year, own.contract?.until ?? career.year) + years };
};

/** Those whose notice has ended take their post. */
export const staffArrivals = (career) => {
  if (!career.staff) return;
  const now = nowTick(career);
  const [here, later] = [movesOf(career).filter((move) => move.due <= now), movesOf(career).filter((move) => move.due > now)];
  if (!here.length) return;
  career.gestion.staff.moves = later;
  here.forEach((move) => {
    settleIn(career, move);
    addInbox(career, { kind: "staff-arrived", post: move.post, name: move.person.name });
  });
};

/** Half way through the year other people are on the market. */
export const staffAfterRace = (career) => {
  staffArrivals(career);
  if (!career.customSeason && roundsRun(career) === Math.ceil(career.world.races.length * S.refreshShare)) career.market.staffRefresh = (career.market.staffRefresh || 0) + 1;
};
/** Steps the present candidates will still be there. */
export const poolTicks = (career) => {
  const half = Math.ceil(career.world.races.length * S.refreshShare);
  return roundsRun(career) < half ? half - roundsRun(career) : Infinity;
};

/** How the player's team looks from outside, against theirs: 0..1. A team that looks after its people is harder to refuse. */
export const appealOf = (career) => hqEffect(career, "staffAppeal") * catalog.real.ask.appeal;

const leaves = (career, person) => ["broken", "tense"].includes(relationWord(career, `staff:${person.id}`));

/** A contract nobody spoke about goes on a year, unless he does not want to be here. */
export const staffNewSeason = (career) => STAFF_ROLES.forEach((post) => {
  const person = career.staff?.[post];
  if (person?.real && !canWorkIn(realPerson(person.id), career.year)) {
    cover(career, post);
    addInbox(career, { kind: "staff-gone", post, name: person.name });
    return;
  }
  if (!person?.contract || person.contract.until >= career.year) return;
  if (!person.interim && leaves(career, person)) {
    // It is he who goes: what he was promised is nobody's debt.
    activeObligations(career, `staff:${person.id}`).forEach((entry) => {
      entry.state = "void";
    });
    cover(career, post);
    addInbox(career, { kind: "staff-left", post, name: person.name });
  } else person.contract.until = career.year;
});

/** Only who would really leave is a matter. */
export const staffMatters = (career) => {
  if (career.customSeason || !career.staff || roundsRun(career) < career.world.races.length * S.expiringShare) return [];
  return STAFF_ROLES.map((post) => career.staff[post]).filter((person) => person?.contract?.until <= career.year && !person.interim && leaves(career, person) && castable(career, `staff:${person.id}`)).map((person) => {
    const ref = `staff:${person.id}`;
    return matter(career, "contract_expiring", person.id, { from: ref, title: { slots: { person: personOf(career, ref), year: person.contract.until } }, ticks: Math.max(0, career.world.races.length - roundsRun(career)), open: { section: "talk", params: { type: "staff_deal", actor: ref } } });
  });
};

export const outsideOption = (career, teamId) => 0.5 - appealOf(career) + S.alt.spread * ((career.world.teams[teamId]?.prestige ?? 0.4) - (userTeam(career).prestige ?? 0.4));

// ------------------------------------------------- real people, by offer

const X = catalog.real;
const triesOf = (career, id) => career.gestion?.staff.offers?.[id] || null;

/**
 * What a real person would sign for (RF-STF-04): { salary, years, weeks, blocked }. Worked out, for an offer without a conversation: from how your
 * team looks against theirs, what they are asked to become and how you look after your people. `blocked` is why nobody would
 * answer at all: "boss" (it is their own team), "refuse" (your team is too far below), "closed" (you have tried enough).
 */
export const askOf = (career, person) => {
  const own = career.staff[person.post]?.id === person.id;
  const mine = userTeam(career).prestige ?? 0.4;
  const theirs = person.from ? career.world.teams[person.from]?.prestige ?? 0.4 : mine;
  const promotion = (catalog.senior[person.job] ?? 1) < 0.86 ? X.ask.promotion : 0;
  const factor = Math.max(X.ask.min, X.ask.base + X.ask.prestige * Math.max(-0.2, theirs - mine) + (person.from ? X.ask.employed : 0) + promotion - appealOf(career));
  const market = staffSalary(person.rating, career.year);
  const tried = triesOf(career, person.id);
  const blocked = person.boss ? "boss" : !own && person.from && theirs - mine - appealOf(career) > X.refuse ? "refuse" : tried?.year === career.year && tried.n >= X.tries ? "closed" : null;
  return { salary: roundMoney(market * factor), years: (person.age ?? 45) >= X.wantsYears.oldFrom ? X.wantsYears.old : X.wantsYears.young, weeks: person.weeks || 0, blocked, left: X.tries - (tried?.year === career.year ? tried.n : 0) };
};

/** An offer to a real person, or a new contract for one you have: { ok } or { error: "low", left } | boss | refuse | closed | busy | money. */
export const offerReal = (career, { id, post, salary, years }) => {
  const own = career.staff[post]?.id === id;
  const person = own ? { ...career.staff[post], post, from: null, weeks: 0, own } : candidatesFor(career, post).find((entry) => entry.id === id && entry.real);
  if (!person) return { error: "gone" };
  if (!Number.isFinite(salary) || !Number.isInteger(years) || years < X.years[0] || years > X.years[1]) return { error: "invalid" };
  if (own ? !canRenew(career, person) : pendingFor(career, post)) return { error: "busy" };
  const ask = askOf(career, person);
  if (ask.blocked) return { error: ask.blocked };
  // A longer contract than they want has to pay for itself.
  if (salary < ask.salary * (1 + 0.05 * Math.max(0, years - ask.years))) {
    career.gestion.staff.offers = { ...(career.gestion.staff.offers || {}), [id]: { year: career.year, n: X.tries - ask.left + 1 } };
    return { error: "low", left: ask.left - 1 };
  }
  if (own) {
    renewStaff(career, person, { salary: roundMoney(salary), years });
    return { ok: true, renewed: true };
  }
  const severance = severanceFor(career, post);
  if (severance > career.finances.balance) return { error: "money" };
  if (severance) {
    career.finances.balance -= severance;
    ledger(career, -severance, "severance");
  }
  const move = signStaff(career, person, { salary: roundMoney(salary), years, notice: person.weeks });
  return { ok: true, weeks: ticksToWeeks(career, move) };
};

/** Up to so many people to compare, kept in the career: [{ id, post }]. */
export const SHORTLIST = 12;
export const shortlistOf = (career) => career.gestion?.staff.shortlist || [];
export const toggleShortlist = (career, { id, post }) => {
  const list = shortlistOf(career);
  const without = list.filter((entry) => entry.id !== id || entry.post !== post);
  if (without.length === list.length && list.length >= SHORTLIST) return { error: "full" };
  career.gestion.staff.shortlist = without.length === list.length ? [...list, { id, post }] : without;
  return { ok: true };
};
/** The rivals' people in the posts of this season, those a source knows. */
export const rivalStaff = (career, teamId) => postsFor(career.year).map((post) => ({ post, person: incumbentOf(teamId, career.year, post) })).filter(({ person }) => person && !taken(career, person.id));
