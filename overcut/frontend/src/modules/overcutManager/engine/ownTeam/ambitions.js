/**
 * The owner's own objectives (RF-CAR-06, RF-FIN-04): three ambitions picked from a list, each with a target and a number
 * of seasons, counted from the real results. The investors' yearly objectives (board.js) are a separate thing.
 */

import { roundMoney } from "../economy";
import { adjustConfidence } from "../board";
import { postTransaction } from "../finance/ledger";
import { eraWithRegulations } from "../packs/packWorld";
import { addNews } from "../inbox";
import { clamp } from "../../../overcutTrayectoria/engine/rng";
import { BACKERS } from "../identity";
import { balance } from "./build";
import { gainFans } from "./fans";

const { list, pick, penalty, repeatReward } = balance.ambitions;
export const AMBITIONS = Object.keys(list);
export const AMBITION_PICKS = pick;

const backerIndex = (id) => Math.max(0, Object.keys(BACKERS).indexOf(id));

/** Is there a Grand Prix in the team's country this season? */
const racesAtHome = (world, country) => world.races.some((race) => race.country && race.country === country);

/** What an ambition pays: less each time the team has already fulfilled it. `state` is career.ownTeam. */
export const rewardOf = (id, state = null) => {
  const { reward } = list[id];
  const times = state ? [...(state.pastAmbitions || []), ...(state.ambitions || [])].filter((entry) => entry.id === id && entry.status === "done").length : 0;
  if (!times) return reward;
  const share = repeatReward ** times;
  return Object.fromEntries(Object.entries(reward).map(([key, value]) => [key, Math.round(value * share * (key === "cash" ? 10000 : 10)) / (key === "cash" ? 10000 : 10)]));
};

/** One ambition as this team would get it now: { id, target, seasons, deadline, reward, available }. */
export const ambitionTerms = ({ id, world, year, team, state = null }) => {
  const spec = list[id];
  const index = backerIndex(team.backer);
  // Championship points are worth what a win gives in the era: 9, 10 or 25.
  const target = spec.perPoint ? Math.max(1, Math.round((spec.target[index] * eraWithRegulations(year, world.regulations).points[0]) / 25)) : spec.target[index];
  return {
    id, target, seasons: spec.seasons[index], deadline: year + spec.seasons[index] - 1, reward: rewardOf(id, state),
    ...(spec.maxAge ? { maxAge: spec.maxAge } : {}), ...(spec.position ? { position: spec.position } : {}),
    // No Grand Prix at home this year: nothing to win there.
    available: id !== "home" || racesAtHome(world, team.country),
  };
};

/** The whole list for the form, or for a team with a past (`state`: career.ownTeam) (RF-CAR-06). */
export const ambitionsFor = ({ world, year, team, state = null }) => AMBITIONS.map((id) => ambitionTerms({ id, world, year, team, state }));

const started = (terms, year) => ({ id: terms.id, target: terms.target, from: year, deadline: terms.deadline, progress: 0, status: "active" });

/** The chosen ambitions, valid and without repeats; none chosen is none tracked. */
export const startAmbitions = ({ chosen, world, year, team }) =>
  [...new Set(chosen || [])].filter((id) => list[id]).map((id) => ambitionTerms({ id, world, year, team })).filter((terms) => terms.available)
    .slice(0, pick).map((terms) => started(terms, year));

const BETWEEN = new Set(["review", "offseason", "preseason"]);

/**
 * Between seasons an owner may take a new ambition in place of one that ended, or in a free slot. In the winter it runs
 * from next season. { ok, ambition } or { error: "season" | "invalid" | "slots" }.
 */
export const takeAmbition = (career, id) => {
  const state = career.ownTeam;
  if (!state || state.teamId !== career.teamId || !list[id]) return { error: "invalid" };
  if (!BETWEEN.has(career.phase) || career.weekend) return { error: "season" };
  if (state.ambitions.some((entry) => entry.id === id && entry.status === "active")) return { error: "invalid" };
  const year = career.phase === "preseason" ? career.year : career.year + 1;
  const terms = ambitionTerms({ id, world: career.world, year, team: career.world.teams[career.teamId] });
  if (!terms.available) return { error: "invalid" };
  const active = state.ambitions.filter((entry) => entry.status === "active");
  if (active.length >= pick) return { error: "slots" };
  const ended = state.ambitions.filter((entry) => entry.status !== "active");
  const ambition = started(terms, year);
  // The ones that ended make room, oldest first; what they were stays in the team's history.
  while (ended.length && active.length + ended.length >= pick) state.pastAmbitions.push(ended.shift());
  state.ambitions = [...active, ...ended, ambition];
  return { ok: true, ambition };
};

const settle = (career, ambition, status) => {
  const reward = rewardOf(ambition.id, career.ownTeam); // before this one counts
  ambition.status = status;
  ambition.year = career.year;
  let paid = 0;
  if (status === "done") {
    paid = roundMoney(reward.cash * career.finances.seasonIncome);
    postTransaction(career, { amount: paid, category: "sponsorship", kind: "ambition-reward", meta: { ambition: ambition.id } });
    ambition.paid = paid;
    gainFans(career.ownTeam, reward.fans);
    career.reputation = clamp(career.reputation + reward.reputation, 1, 100);
  }
  adjustConfidence(career, status === "done" ? reward.confidence : penalty, "ambition");
  addNews(career, { kind: status === "done" ? "ambition-done" : "ambition-failed", teamId: career.teamId, ambition: ambition.id, target: ambition.target });
  return paid;
};

const advance = (career, counts) => {
  let paid = 0;
  career.ownTeam.ambitions.forEach((ambition) => {
    if (ambition.status !== "active" || ambition.from > career.year || !counts[ambition.id]) return;
    ambition.progress = Math.min(ambition.target, ambition.progress + counts[ambition.id]);
    if (ambition.progress >= ambition.target) paid += settle(career, ambition, "done");
  });
  return paid;
};

const pointsOf = (rows) => rows.reduce((sum, row) => sum + row.points, 0);

/** After a Grand Prix. Returns the rewards paid. */
export const ambitionsAfterRace = (career, { rows, home }) => {
  const scoring = rows.filter((row) => row.points > 0);
  const finished = rows.filter((row) => row.status === "finished");
  return advance(career, {
    finish: finished.length,
    points: pointsOf(scoring),
    podium: finished.filter((row) => row.position <= 3).length,
    win: finished.filter((row) => row.position === 1).length,
    home: home ? scoring.length : 0,
    youngster: pointsOf(scoring.filter((row) => career.world.drivers[row.driverId]?.age <= list.youngster.maxAge)),
  });
};

/** At the end of a season: the yearly ones, then the deadlines. */
export const ambitionsAtSeasonEnd = (career, { position, titles }) => {
  const { income, spend } = career.finances.season;
  advance(career, { title: titles, profit: income > spend ? 1 : 0, topfive: position && position <= list.topfive.position ? 1 : 0 });
  career.ownTeam.ambitions.forEach((ambition) => {
    if (ambition.status === "active" && ambition.deadline <= career.year) settle(career, ambition, "failed");
  });
};
