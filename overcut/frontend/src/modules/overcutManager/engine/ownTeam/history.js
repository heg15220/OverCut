/** The memory of an own team (RF-CAR-06): its seasons, its best results, its firsts and its anniversaries. */

import { addNews } from "../inbox";
import { brandOf } from "./brand";
import { balance } from "./build";
import { loseFans } from "./fans";

export const MILESTONES = ["start", "finish", "points", "podium", "pole", "win", "title"];
/** The firsts the paddock talks about. */
const NEWSWORTHY = new Set(["points", "podium", "pole", "win", "title"]);

export const emptyHistory = () => ({ races: 0, poles: 0, seasons: [], best: { race: null, grid: null, constructors: null }, milestones: [], anniversaries: [] });

const reach = (career, history, id, fields, quiet) => {
  if (history.milestones.some((entry) => entry.id === id)) return;
  history.milestones.push({ id, year: career.year, ...fields });
  if (!quiet && NEWSWORTHY.has(id)) addNews(career, { kind: "team-milestone", teamId: career.teamId, milestone: id, ...fields });
};

const better = (old, value, fields) => (value && (!old || value < old.position) ? { position: value, ...fields } : old);

/** One Grand Prix of the team. `quiet` rebuilds an old save without filing news. */
export const historyAfterRace = (career, summary, { quiet = false } = {}) => {
  const { history } = career.ownTeam;
  const rows = summary.rows.filter((row) => row.teamId === career.teamId);
  if (!rows.length) return;
  history.races += 1;
  const at = { round: summary.round, race: summary.name };
  const finished = rows.filter((row) => row.status === "finished" && row.position).sort((a, b) => a.position - b.position);
  const mark = (id, row) => row && reach(career, history, id, { ...at, driverId: row.driverId, name: row.name }, quiet);
  mark("start", rows[0]);
  mark("finish", finished[0]);
  mark("points", rows.filter((row) => row.points > 0).sort((a, b) => b.points - a.points)[0]);
  mark("podium", finished.find((row) => row.position <= 3));
  const pole = rows.find((row) => row.driverId === summary.pole);
  if (pole) history.poles += 1;
  mark("pole", pole);
  mark("win", finished.find((row) => row.position === 1));
  const when = { year: career.year, ...at };
  history.best.race = better(history.best.race, finished[0]?.position, { ...when, driverId: finished[0]?.driverId, name: finished[0]?.name });
  const front = rows.filter((row) => row.grid).sort((a, b) => a.grid - b.grid)[0];
  history.best.grid = better(history.best.grid, front?.grid, { ...when, driverId: front?.driverId, name: front?.name });
  if (!quiet && balance.history.races.includes(history.races)) anniversary(career, "races", history.races);
};

const anniversary = (career, kind, count) => {
  const { history } = career.ownTeam;
  if (history.anniversaries.some((entry) => entry.kind === kind && entry.count === count)) return;
  history.anniversaries.push({ kind, count, year: career.year });
  loseFans(career.ownTeam, -balance.fans.anniversary); // a party brings people in
  addNews(career, { kind: "team-anniversary", teamId: career.teamId, of: kind, count });
};

/** The line of one season. `row` is the constructors' standing. */
export const historyAtSeasonEnd = (career, { row, drivers, titles }) => {
  const { history } = career.ownTeam;
  history.seasons.push({
    year: career.year, name: career.world.teams[career.teamId].name, position: row?.position ?? null, points: row?.total ?? 0,
    wins: row?.wins ?? 0, podiums: row?.podiums ?? 0, best: row?.best ?? null, races: career.season.results.length,
    fans: career.ownTeam.fans, drivers, titles,
  });
  history.best.constructors = better(history.best.constructors, row?.position, { year: career.year });
  if (titles.length) reach(career, history, "title", { title: titles[0] }, false);
};

/** A new season: does the team turn a round number of years? */
export const historyNewSeason = (career) => {
  const founded = brandOf(career.world.teams[career.teamId])?.founded || career.ownTeam.entered;
  const age = career.year - founded;
  if (balance.history.years.includes(age)) anniversary(career, "years", age);
};
