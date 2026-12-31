/**
 * Who works in Formula One and who could work for you (RF-STF-01, RF-STF-03, RF-STF-06, RF-HIS-00). Real people come from
 * data/staff/people.json (generate_staff.py): only who, when, where and in which job, with its source. Their rating is the
 * game's own and is worked out here from how their cars did before the season being played, never typed in. Around them live
 * invented people, always marked as such, who start, grow and retire while the career goes on.
 *
 * Pure and deterministic (RNF-05): the same career sees the same people. Nothing here is saved until somebody signs.
 */

import { substream } from "../../overcutTrayectoria/engine/rng";
import balance from "../data/balance/staff-catalog.json";
import availability from "../data/staff/availability.json";
import data from "../data/staff/people.json";
import { inventPerson } from "./names";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const B = balance;
const R = B.rating;

export const STAFF_POSTS = ["technical", "aero", "engineering", "operations", "commercial"];
/** The posts of a season: nobody ran an aerodynamics department before ground effect. */
export const postsFor = (year) => STAFF_POSTS.filter((post) => post !== "aero" || year >= B.posts.aeroFrom);

export const postOfJob = (kind) => data.posts[kind];
export const teamName = (id) => data.teams[id] || id;
export const peopleCount = data.people.length;

const byId = new Map(data.people.map((person) => [person.id, person]));
export const realPerson = (id) => byId.get(id) || null;
export const isRealId = (id) => byId.has(id);

/** The job somebody held in a season: { kind, team, from, to, conf }, or null. */
export const jobIn = (person, year) => {
  const job = person.jobs.find(([, , from, to]) => from <= year && year <= to);
  return job ? { kind: job[0], team: job[1], from: job[2], to: job[3], conf: job[4] } : null;
};
/** What had happened when this season began: later jobs are nobody's business yet. */
export const careerUntil = (person, year) => person.jobs.filter(([, , from]) => from <= year).map(([kind, team, from, to, conf]) => ({ kind, team, from, to: Math.min(to, year), conf }));

/** The game's rating of a real person for a post, with how sure it is: { rating, doubt, seasons }. */
export const ratingOf = (person, post, year) => {
  let [sum, weight, seasons] = [0, 0, 0];
  person.jobs.forEach(([kind, , from, , , levels]) => levels.forEach((level, index) => {
    if (from + index >= year || level === null) return;
    const share = (B.senior[kind] ?? 0.6) * (data.posts[kind] === post ? 1 : R.other);
    sum += share * level;
    weight += share;
    seasons += 1;
  }));
  const rating = clamp(Math.round(R.base + (R.scale * sum) / (weight + R.prior)), R.min, R.max);
  return { rating, doubt: Math.max(1, Math.round(R.doubt / Math.sqrt(1 + seasons / R.doubtSeasons))), seasons };
};

/** RF-HIS-00: may this person be on a payroll in a season? Silent: the answer never says why. */
export const canWorkIn = (person, year) => year <= (availability.until[person.id] ?? Infinity) && year <= (person.stop ?? Infinity) && person.jobs[0][2] - B.real.before <= year;

/** RF-HIS-00: a real person who could see out this season and the next one, so something new may be about them. Everybody else is invented. */
export const staysAround = (id, year) => !byId.has(id) || canWorkIn(byId.get(id), year + 1);

const postsOf = (person, year) => {
  const done = person.jobs.filter(([, , from]) => from <= year);
  const near = (done.length ? done : person.jobs.slice(0, 1)).slice(-4);
  return new Set(near.map(([kind]) => data.posts[kind]));
};

const describe = (person, post, year) => {
  const known = careerUntil(person, year);
  const last = known[known.length - 1] || null;
  return {
    id: person.id, name: person.name, nat: person.nat, age: person.born ? year - person.born : null, real: true, post,
    ...ratingOf(person, post, year), job: last ? last.kind : person.jobs[0][0], last,
  };
};

/** Every real person who could take a post this season, whoever he works for: `from` is his team, if it is on the grid. */
export const realPeople = (year, post, teams = {}) => data.people
  .filter((person) => canWorkIn(person, year) && postsOf(person, year).has(post))
  .map((person) => {
    const now = jobIn(person, year);
    const from = now && teams[now.team] ? now.team : null;
    return { ...describe(person, post, year), from, boss: Boolean(person.owner && from) };
  });

const RANK = Object.keys(B.senior);
/** Who really held a post in a team that season, the highest job first; null when no source says. */
export const incumbentOf = (teamId, year, post) => {
  const held = data.people
    .map((person) => ({ person, job: jobIn(person, year) }))
    .filter(({ person, job }) => job && job.team === teamId && data.posts[job.kind] === post && canWorkIn(person, year) && !["engine", "adviser", "engineer"].includes(job.kind));
  held.sort((a, b) => RANK.indexOf(a.job.kind) - RANK.indexOf(b.job.kind) || a.job.from - b.job.from || (a.person.id < b.person.id ? -1 : 1));
  return held[0] ? describe(held[0].person, post, year) : null;
};
/** How many of a season's teams have a known person in each post: what the screen says of its own coverage. */
export const coverageOf = (year, teamIds) => {
  const posts = postsFor(year).filter((post) => post !== "commercial");
  return { known: posts.reduce((sum, post) => sum + teamIds.filter((id) => incumbentOf(id, year, post)).length, 0), of: posts.length * teamIds.length };
};

const I = B.invented;
/** One of the invented people of a career, in a season; null before he starts and once he has left. */
export const inventedPerson = (seed, post, index, year) => {
  const life = substream(seed, "staff-life", post, index);
  const starts = life.int(I.from, I.to);
  const born = starts - life.int(...I.starts);
  const leaves = born + life.int(...I.leaves);
  if (year < starts + I.ready || year >= leaves) return null;
  const talent = life.normal(...I.talent);
  const age = year - born;
  const [rise, fall] = I.peak;
  const young = Math.max(0, (rise - age) / (rise - I.starts[0] - I.ready)) * I.green;
  const old = Math.max(0, age - fall) * I.fade;
  const form = substream(seed, "staff-form", post, index, year).normal(0, I.yearly);
  return {
    id: `f-${post}-${index}`, ...inventPerson(substream(seed, "staff-name", post, index)), age, real: false, post, since: starts,
    rating: clamp(Math.round(talent - young - old + form), I.min, I.max), speciality: life.pick(B.specialities[post]),
  };
};
export const inventedPeople = (seed, post, year) => Array.from({ length: I.perPost }, (_, index) => inventedPerson(seed, post, index, year)).filter(Boolean);
