/**
 * The two championships, under the rules of the year.
 *
 * Two historical rules change who wins and are kept:
 *
 *   dropped scores   until 1990 only a driver's best results counted
 *                    (Trayectoria's `countingRoundsFor`).
 *   one car counts   until 1978 a constructor scored only with its best-placed
 *                    car in each race.
 *
 * The constructors' title was first awarded in 1958; earlier seasons still keep
 * the table, because a team principal is judged by it, but it is unofficial.
 */

import { counted, nonScoring } from "./packs/points";
import { countingRoundsFor, eraProfileFor } from "../../overcutTrayectoria/engine/eras";
import { adjustConstructorStandings, adjustDriverStandings } from "./history";

export const emptySeason = (year) => ({ year, results: [], drivers: {}, teams: {} });

export const constructorsTitleAwarded = (year) => year >= 1958;
export const bestCarOnly = (year) => year < 1979;

// Both the television graphics and the classified result must score the same
// session. Sprint points belong to this round, outside the GP multiplier.
export const scoreSprint = (rows, era) => {
  const driverPoints = {};
  const teamPoints = {};
  for (const row of rows) {
    const points = row.status === "finished" ? era.sprintPoints?.[row.position - 1] : 0;
    if (!points) continue;
    driverPoints[row.driverId] = (driverPoints[row.driverId] || 0) + points;
    teamPoints[row.teamId] = (teamPoints[row.teamId] || 0) + points;
  }
  return { driverPoints, teamPoints };
};

export const scoreWeekend = (race, sprint) => {
  const scores = scoreRace(race);
  if (sprint) {
    for (const key of ["driverPoints", "teamPoints"]) {
      for (const [id, value] of Object.entries(sprint[key] || {})) scores[key][id] = (scores[key][id] || 0) + value;
    }
  }
  return scores;
};

/**
 * Points for one classification. `rows` are in finishing order with a status;
 * returns driverId -> points and teamId -> points.
 */
export const scoreRace = ({ rows, fastestLapDriverId, poleDriverId, finalRound = false, round, year, era: given = null }) => {
  // A pack season brings its own points scheme (RF-CAR-02); otherwise the era's.
  const era = given || eraProfileFor(year);
  const oneCar = era.constructorsBestCarOnly ?? bestCarOnly(year);
  const driverPoints = {};
  const teamPoints = {};
  const scoredTeams = new Set();
  rows.forEach((row) => {
    if (row.status !== "finished" || nonScoring(era.regulations, row, round)) return;
    const value = era.points[row.position - 1] ?? 0;
    if (!value) return;
    driverPoints[row.driverId] = (driverPoints[row.driverId] || 0) + value;
    if (!oneCar || !scoredTeams.has(row.teamId)) {
      teamPoints[row.teamId] = (teamPoints[row.teamId] || 0) + value;
      scoredTeams.add(row.teamId);
    }
  });
  const rule = era.fastestLap;
  if (rule.point > 0 && fastestLapDriverId) {
    const row = rows.find((entry) => entry.driverId === fastestLapDriverId);
    if (row && row.status !== "disqualified" && !nonScoring(era.regulations, row, round) && (!rule.requiresTopTen || (row.status === "finished" && row.position <= 10))) {
      driverPoints[row.driverId] = (driverPoints[row.driverId] || 0) + rule.point;
      if (!oneCar) teamPoints[row.teamId] = (teamPoints[row.teamId] || 0) + rule.point;
    }
  }
  if (era.regulations?.pointsScheme?.personalized) {
    const pole = rows.find(row => row.driverId === poleDriverId);
    if (pole && pole.status !== "disqualified" && era.polePoints) {
      driverPoints[pole.driverId] = (driverPoints[pole.driverId] || 0) + era.polePoints;
      teamPoints[pole.teamId] = (teamPoints[pole.teamId] || 0) + era.polePoints;
    }
  }
  // RF-CAR-02. In 2014 the multiplier follows the finale, even at a different venue.
  if (finalRound && era.doubleLastRace) {
    for (const table of [driverPoints, teamPoints]) Object.keys(table).forEach(id => { table[id] *= 2; });
  }
  return { driverPoints, teamPoints };
};

/** Add a race to the season's tallies. */
export const recordRace = (season, summary) => {
  season.results.push(summary);
  const index = season.results.length - 1;
  summary.rows.forEach((row) => {
    const driver = (season.drivers[row.driverId] ||= {
      driverId: row.driverId, name: row.name, teamId: row.teamId, points: [], wins: 0, podiums: 0, poles: 0, fastest: 0, dnfs: 0, starts: 0, best: null,
    });
    driver.teamId = row.teamId;
    driver.name = row.name;
    while (driver.points.length < index) driver.points.push(0);
    driver.points.push(row.points || 0);
    driver.starts += 1;
    if (row.status === "finished") {
      if (row.position === 1) driver.wins += 1;
      if (row.position <= 3) driver.podiums += 1;
      driver.best = driver.best === null ? row.position : Math.min(driver.best, row.position);
    } else if (row.status === "disqualified") driver.disqualifications = (driver.disqualifications || 0) + 1;
    else driver.dnfs += 1;
    if (row.grid === 1) driver.poles += 1;
    if (row.driverId === summary.fastestLap) driver.fastest += 1;

    const team = (season.teams[row.teamId] ||= { teamId: row.teamId, points: 0, wins: 0, podiums: 0, best: null });
    if (row.status === "finished") {
      if (row.position === 1) team.wins += 1;
      if (row.position <= 3) team.podiums += 1;
      team.best = team.best === null ? row.position : Math.min(team.best, row.position);
    }
  });
  Object.entries(summary.teamPoints || {}).forEach(([teamId, points]) => {
    (season.teams[teamId] ||= { teamId, points: 0, wins: 0, podiums: 0, best: null }).points += points;
  });
  return season;
};

// A second and a third are both podiums, but they are not interchangeable
// on countback. Keep the aggregate fallback for legacy saves without rows.
export const finishCounts = (season, key) => {
  const counts = new Map();
  for (const race of season.results || []) {
    for (const row of race.rows || []) {
      if (row.status !== "finished" || !row.position) continue;
      const id = row[key];
      if (!counts.has(id)) counts.set(id, []);
      const places = counts.get(id);
      places[row.position] = (places[row.position] || 0) + 1;
    }
  }
  return counts;
};

export function comparePlaces(a = [], b = []) {
  for (let i = 1; i < Math.max(a.length, b.length); i++) {
    const difference = (b[i] || 0) - (a[i] || 0);
    if (difference) return difference;
  }
  return 0;
}

const byChampionship = (season, key) => {
  let records;
  return (a, b) => {
    const lead = b.total - a.total || b.wins - a.wins;
    if (lead) return lead;
    records ||= finishCounts(season, key);
    return comparePlaces(records.get(a[key]), records.get(b[key])) || b.podiums - a.podiums || (a.best ?? 99) - (b.best ?? 99);
  };
};

export const driverScheme = (career) => career.customSeason ? {} : career.world.regulations?.pointsScheme ||
  { bestResults: countingRoundsFor(career.season.year, career.world.races.length || 1) };

export const driverStandings = (career) => {
  const season = career.season;
  const rounds = career.world.races.length;
  const scheme = driverScheme(career);
  const rows = Object.values(season.drivers)
    .map((row) => {
      const total = counted(Object.fromEntries(row.points.map((value, i) => [i + 1, value])), scheme, rounds);
      const gross = row.points.reduce((sum, value) => sum + value, 0);
      return { ...row, total, gross, dropped: gross - total };
    })
    .sort(byChampionship(season, "driverId"))
    .map((row, index) => ({ ...row, position: index + 1 }));
  // SRS 6.4: real exclusions (1997 Schumacher, only if the situation reproduces; strict mode only).
  return adjustDriverStandings(career, rows);
};

export const constructorStandings = (career) => {
  const season = career.season;
  const rows = Object.keys(career.world.teams)
    .map((teamId) => {
      const row = season.teams[teamId] || { teamId, points: 0, wins: 0, podiums: 0, best: null };
      const scheme = career.world.regulations?.pointsScheme;
      const total = !career.customSeason && scheme?.dropScoresConstructors
        ? counted(Object.fromEntries(season.results.map((race, i) => [i + 1, race.teamPoints?.[teamId] || 0])), scheme, season.results.length)
        : row.points;
      return { ...row, teamId, total };
    })
    .sort(byChampionship(season, "teamId"))
    .map((row, index) => ({ ...row, position: index + 1 }));
  // SRS 6.4: real exclusions (2007 McLaren from the constructors', strict mode only).
  return adjustConstructorStandings(career, rows);
};
