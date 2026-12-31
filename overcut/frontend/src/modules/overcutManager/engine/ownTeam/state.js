/**
 * What a career keeps about the player's own team, `career.ownTeam` (plain JSON, RNF-06), and the points of the career
 * loop that move it:
 *
 *   { teamId, entered, fans (thousands), merchandising, ambitions, pastAmbitions, rebrands, history }
 *
 * An owner who takes a job elsewhere keeps the record, but it stops moving. A real team has none.
 */

import { postTransaction } from "../finance/ledger";
import { brandForYear, emphasiseParts, foundTeam, foundingFans, outOfReachDrivers, balance } from "./build";
import { ambitionsAfterRace, ambitionsAtSeasonEnd, startAmbitions } from "./ambitions";
import { fansAfterRace, gainFans, merchandisingFor } from "./fans";
import { emptyHistory, historyAfterRace, historyAtSeasonEnd, historyNewSeason } from "./history";

/** The record, while the player runs the team he founded; null otherwise. */
export const ownTeamOf = (career) => (career?.ownTeam && career.ownTeam.teamId === career.teamId ? career.ownTeam : null);

/**
 * RF-CAR-06, RF-STF-04: a driver without a race seat who would not sign at the founding does not negotiate either until
 * the team's first season is over; from that winter on, the market's own rules decide.
 */
export const refusesNewTeam = (career, driver) =>
  ownTeamOf(career)?.entered === career.year && !["review", "offseason"].includes(career.phase) &&
  driver.status !== "grid" && driver.contract?.teamId !== career.teamId && outOfReachDrivers(career.world).has(driver.id);

const emptyState = (team, entered) => ({ teamId: team.id, entered, fans: foundingFans(team), merchandising: 0, ambitions: [], pastAmbitions: [], rebrands: [], history: emptyHistory() });

/** createCareer, once staff, HQ, parts and books exist. */
export const createOwnTeam = (career, chosen) => {
  const team = career.world.teams[career.teamId];
  foundTeam(career);
  career.ownTeam = { ...emptyState(team, career.year), ambitions: startAmbitions({ chosen, world: career.world, year: career.year, team }) };
  return career.ownTeam;
};

const facts = (career, summary) => {
  const rows = summary.rows.filter((row) => row.teamId === career.teamId);
  return { rows, pole: rows.some((row) => row.driverId === summary.pole), home: Boolean(summary.country) && summary.country === career.world.teams[career.teamId].country };
};

/** closeWeekend, after the books of the race: what it brought in, for the race report. */
export const ownTeamAfterRace = (career, summary) => {
  const state = ownTeamOf(career);
  if (!state) return 0;
  const race = facts(career, summary);
  const sales = merchandisingFor(career, race.home);
  if (sales) postTransaction(career, { amount: sales, category: "hospitality", kind: "merchandising" });
  state.merchandising += sales;
  fansAfterRace(state, race);
  historyAfterRace(career, summary);
  return sales + ambitionsAfterRace(career, race);
};

/** endSeason. `row` is the team's constructors' standing, `titles` the championships it won. */
export const ownTeamSeasonEnd = (career, { row, drivers, titles }) => {
  const state = ownTeamOf(career);
  if (!state) return;
  gainFans(state, titles.length * balance.fans.title);
  historyAtSeasonEnd(career, { row, drivers, titles });
  ambitionsAtSeasonEnd(career, { position: row?.position, titles: titles.length });
};

/** startNextSeason, once the new year's parts are seeded. */
export const ownTeamNewSeason = (career) => {
  if (!ownTeamOf(career)) return;
  const team = career.world.teams[career.teamId];
  emphasiseParts(team, career.year);
  historyNewSeason(career);
};

/**
 * RNF-06, v8 -> v9: an own team saved before this mode. Its two colours become a brand, and its past comes from what the
 * career already kept: the yearly table and the races of the last season, over (winter) or in progress. No ambitions, no
 * founder, nothing paid.
 */
export const migrateOwnTeam = (career) => {
  const team = Object.values(career.world.teams).find((entry) => entry.custom);
  if (!team) return career;
  const entered = career.startYear;
  if (!team.brand) team.brand = brandForYear({ colors: { primary: team.color, secondary: team.color2 } }, career.year);
  if (career.ownTeam) return career;
  const state = (career.ownTeam = emptyState(team, entered));
  const { history } = state;
  const raced = (career.teamId === team.id && career.season.results) || [];
  const replay = () => raced.forEach((summary) => {
    fansAfterRace(state, facts(career, summary));
    historyAfterRace(career, summary, { quiet: true });
  });
  let replayed = false;
  (career.history || []).filter((row) => row.teamId === team.id).sort((a, b) => a.year - b.year).forEach((row) => {
    const titles = (career.trophies || []).filter((entry) => entry.year === row.year && entry.teamName === row.teamName).map((entry) => entry.kind);
    const known = row.year === career.year && raced.length > 0; // a winter save still holds these races
    if (known) {
      replay();
      replayed = true;
    }
    const best = known ? Math.min(...raced.flatMap((summary) => summary.rows.filter((entry) => entry.teamId === team.id && entry.status === "finished" && entry.position).map((entry) => entry.position))) : null;
    if (!known) gainFans(state, row.wins * balance.fans.gain.win + row.podiums * balance.fans.gain.podium);
    gainFans(state, titles.length * balance.fans.title);
    history.seasons.push({ year: row.year, name: row.teamName, position: row.position, points: row.points, wins: row.wins, podiums: row.podiums, best: known ? (Number.isFinite(best) ? best : null) : row.wins ? 1 : null, races: known ? raced.length : null, fans: known ? state.fans : null, drivers: row.drivers || [], titles });
    if (row.position && (!history.best.constructors || row.position < history.best.constructors.position)) history.best.constructors = { position: row.position, year: row.year };
    const first = (id, reached) => {
      if (reached && !history.milestones.some((entry) => entry.id === id)) history.milestones.push({ id, year: row.year });
    };
    ["start", "finish"].forEach((id) => first(id, true));
    first("points", row.points > 0);
    first("podium", row.podiums > 0);
    first("win", row.wins > 0);
    first("title", titles.length > 0);
    if (row.wins && history.best.race?.position !== 1) history.best.race = { position: 1, year: row.year };
  });
  if (!replayed) replay();
  if (career.teamId === team.id) history.races = career.globalRound;
  return career;
};
