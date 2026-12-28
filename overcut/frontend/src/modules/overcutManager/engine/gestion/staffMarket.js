/**
 * The people of the factory between one contract and the next (GESTION-VIVA §7.1, §7.2; RF-STF-01, RF-STF-04, RF-HIS-00):
 * who is on the market, who has signed and is still serving his notice, who covers meanwhile and whose contract ends.
 * Everybody here is fictional. The candidates are the ones market.js draws, so nothing about them is saved until they sign.
 */

import { substream } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/tables.json";
import { roundMoney, staffSalary } from "../economy";
import { addInbox } from "../inbox";
import { STAFF_ROLES, staffCandidates, userTeam } from "../market";
import { inventPerson } from "../names";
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

/** Who can be called for a post now: [{ …person, post, from, weeks }]. */
export const candidatesFor = (career, post) => staffCandidates(career, post).filter((person) => !taken(career, person.id)).map((person) => ({ ...person, post, real: false, ...situationOf(career, person.id) }));

/** Somebody of the payroll, on the way or on the market: { …person, post, own?, pending?, from, weeks }, or null. */
export const staffPerson = (career, id) => {
  const own = Object.entries(career.staff || {}).find(([, person]) => person?.id === id);
  if (own) return { ...own[1], post: own[0], own: true, from: null, weeks: 0 };
  const move = movesOf(career).find((entry) => entry.person.id === id);
  if (move) return { ...move.person, post: move.post, pending: true, from: move.from, weeks: ticksToWeeks(career, move) };
  const post = String(id).split("-")[0];
  return (STAFF_ROLES.includes(post) && candidatesFor(career, post).find((person) => person.id === id)) || null;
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
  const { id, name, nat, rating, age, post } = person;
  const move = {
    post, from: person.from, due: nowTick(career) + Math.ceil(notice / S.weeksPerTick), promises,
    person: { id, role: post, name, nat, rating, age, salary, real: false, contract: { from: career.year, until: career.year + years - (winter ? 0 : 1), clauses: [] } },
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

const leaves = (career, person) => ["broken", "tense"].includes(relationWord(career, `staff:${person.id}`));

/** A contract nobody spoke about goes on a year, unless he does not want to be here. */
export const staffNewSeason = (career) => STAFF_ROLES.forEach((post) => {
  const person = career.staff?.[post];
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

/** How the player's team looks from outside, against theirs: 0..1. */
export const outsideOption = (career, teamId) => 0.5 + S.alt.spread * ((career.world.teams[teamId]?.prestige ?? 0.4) - (userTeam(career).prestige ?? 0.4));
