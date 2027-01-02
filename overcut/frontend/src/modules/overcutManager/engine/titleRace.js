/**
 * The last three grands prix, including this one. This is a read-only view:
 * never feed the virtual finish back into the career or the worker.
 */
import { eraOf, isSprintWeekend, sundayStarters } from "./career";
import { lineupWithAbsences, raceStarters } from "./history";
import { roundLineup } from "./packs/packWorld";
import { counted, nonScoring } from "./packs/points";
import {
  bestCarOnly, comparePlaces, constructorStandings, constructorsTitleAwarded, driverScheme, driverStandings,
  emptySeason, finishCounts, recordRace, scoreSprint, scoreWeekend,
} from "./standings";

const TITLES = ["drivers", "constructors"];
const LAST_ROUNDS = 3;
const byRound = (values) => Object.fromEntries(Array.from(values, (value, i) => [i + 1, value ?? 0]));
const entryId = (row) => row.driverId ?? row.teamId;
const asResults = season => season.results || [];

function beforeRound(career) {
  const { season, round, year } = career;
  // The result screen already contains this GP. Reconstruct the start only on
  // that screen, so a title clinched last week cannot be awarded twice.
  if (asResults(season).length <= round) return season;
  return season.results.slice(0, round).reduce(recordRace, emptySeason(year));
}

function provisionalSeason(base, rows, scores, sprint) {
  const copy = {
    ...base,
    results: [...asResults(base)],
    teams: Object.fromEntries(Object.entries(base.teams).map(([id, row]) => [id, { ...row }])),
    drivers: Object.fromEntries(Object.entries(base.drivers).map(([id, row]) => [id, { ...row, points: [...row.points] }])),
  };
  return recordRace(copy, {
    round: copy.results.length + 1,
    teamPoints: scores.teamPoints,
    rows: rows.map(row => ({ ...row, points: scores.driverPoints[row.driverId] || 0,
      // A sprint earns points but never an extra Grand Prix win on countback.
      status: sprint ? "sprint" : row.status })),
  });
}

// Use the very same entries as the simulator. A replacement can score for
// the team, but their points are never credited to the regular driver.
function starters(at, qualifiedOnly) {
  const { world, teamId: userTeamId, round } = at;
  const entrants = (world.order || Object.keys(world.teams)).flatMap(teamId => {
    const team = world.teams[teamId];
    if (!team) return [];
    const isUser = userTeamId === teamId;
    const lineup = roundLineup({ world, team, race: world.races[round], isUser, userTeamId });
    const field = isUser ? lineupWithAbsences(at, team, lineup) : lineup;
    return field.map(driver => ({ driverId: driver.id, teamId }));
  });
  const byTeam = new Map(), byDriver = new Map();
  const eligible = raceStarters(at, entrants);
  const field = qualifiedOnly && at.weekend?.qualifying?.order ? sundayStarters(at, eligible) : eligible;
  for (const { driverId, teamId } of field) {
    if (!byTeam.has(teamId)) byTeam.set(teamId, []);
    byTeam.get(teamId).push(driverId);
    byDriver.set(driverId, teamId);
  }
  return { byTeam, byDriver };
}

function calendar(career, sprint) {
  return career.world.races.slice(career.round).map((_, i) => {
    const round = career.round + i;
    const at = { ...career, round };
    const era = eraOf(at);
    const finale = round === career.world.races.length - 1;
    return {
      round, era, finale, field: starters(at, !i && !sprint), factor: finale && era.doubleLastRace ? 2 : 1,
      sprint: isSprintWeekend(at) ? era.sprintPoints || [] : [],
      oneCar: era.constructorsBestCarOnly ?? bestCarOnly(career.year),
      pole: era.regulations?.pointsScheme?.personalized ? era.polePoints || 0 : 0,
      poleId: !i ? career.weekend?.qualifying?.order?.[0] : null,
    };
  });
}

// Include a zero-point entrant on a short, personalised calendar. A new
// driver must not disappear just because they missed the preceding race.
function tables(ctx, season) {
  const { career } = ctx;
  const drivers = { ...season.drivers };
  for (const [id, teamId] of ctx.seats) {
    if (!drivers[id]) drivers[id] = { driverId: id, teamId, name: career.world.drivers?.[id]?.name || id, points: [], wins: 0, podiums: 0 };
    else if (drivers[id].teamId !== teamId) drivers[id] = { ...drivers[id], teamId };
  }
  const at = { ...career, season: { ...season, drivers } };
  return { drivers: driverStandings(at), constructors: constructorStandings(at) };
}

function seriesOf(season, category, row) {
  return category === "drivers" ? row.points : asResults(season).map(race => race.teamPoints?.[row.teamId] || 0);
}

// A separate best possible finish for *each* challenger. Add the available
// points round by round BEFORE discards, including the 1970s split seasons.
// In a sprint projection the Grand Prix still belongs to this very round.
function ceiling(ctx, category, row, series, places, remaining) {
  const driver = category === "drivers";
  const values = [...series];
  const finishes = [...places];
  let gross = 0;
  for (const slot of remaining) {
    const { round, era, factor, oneCar, sprint, pole, poleId, sprintOnly, gpOnly } = slot;
    const teamId = driver ? slot.field.byDriver.get(row.driverId) : row.teamId;
    const seats = driver ? (teamId ? [row.driverId] : []) : slot.field.byTeam.get(teamId) || [];
    const nCars = seats.length;
    if (!nCars) continue;
    const allowed = seats.filter(driverId => !nonScoring(era.regulations, { teamId, driverId }, round + 1)).length;
    const takesPole = !poleId || seats.includes(poleId);
    let award = gpOnly ? 0 : sprint.slice(0, nCars).reduce((a, b) => a + b, 0);
    if (!sprintOnly) {
      const racePoints = era.points.slice(0, oneCar ? Math.min(allowed, 1) : allowed).reduce((a, b) => a + b, 0);
      const fastest = allowed && (driver || !oneCar) ? era.fastestLap?.point || 0 : 0;
      award += factor * (racePoints + fastest + (takesPole ? pole : 0));
      for (let pos = 1; pos <= nCars; pos++) finishes[pos] = (finishes[pos] || 0) + 1;
    }
    gross += award;
    values[round] = (values[round] || 0) + award;
  }
  const scheme = ctx.schemes[category];
  const max = scheme ? counted(byRound(values), scheme, ctx.career.world.races.length) : row.total + gross;
  return { max, finishes };
}

const reachable = (limit, leader) => limit.max > leader.total ||
  (limit.max === leader.total && comparePlaces(limit.finishes, leader.places) <= 0);

function fight(ctx, category, season, standings, remaining, official) {
  const driver = category === "drivers";
  const counts = finishCounts(season, driver ? "driverId" : "teamId");
  const previous = ctx.start?.[category];
  const entries = standings.filter(row => !row.excluded).map(row => {
    const id = entryId(row);
    const prior = previous?.entries.find(entry => entry.id === id);
    const places = counts.get(id) || [];
    const series = seriesOf(season, category, row);
    const limit = ceiling(ctx, category, row, series, places, remaining);
    return {
      id, driverId: row.driverId, teamId: row.teamId, name: driver ? row.name : ctx.career.world.teams[id]?.name || id,
      mine: row.teamId === ctx.career.teamId, position: row.position, total: row.total, wins: row.wins,
      places, limit, before: prior?.total ?? row.total, gained: row.total - (prior?.total ?? row.total),
      movement: (prior?.position ?? row.position) - row.position,
      gross: prior ? (series[ctx.career.round] || 0) - (prior.roundPoints || 0) : 0,
      roundPoints: series[ctx.career.round] || 0,
    };
  });
  const leader = entries[0];
  if (!leader) return null;
  for (const entry of entries) {
    entry.alive = entry === leader || reachable(entry.limit, leader);
    entry.gap = leader.total - entry.total;
  }
  const chasers = entries.slice(1);
  const own = entries.filter(row => row.mine);
  const focus = own.find(row => row.alive) || own[0];
  const decided = (official && !remaining.length) || !chasers.some(row => row.alive);
  const winner = decided && (leader.total > 0 || leader.wins > 0) ? leader : null;
  const danger = chasers.reduce((best, row) => !best || row.limit.max > best.limit.max ? row : best, null);
  return {
    category, entries, leader, winner, focus, danger, own,
    contested: Boolean(!winner && entries.length > 1 && own.some(row => row.alive)),
    margin: leader.total - (entries[1]?.total || 0),
    remaining: Math.max(0, ...entries.map(row => row.limit.max - row.total)),
    changed: Boolean(previous && previous.leader.id !== leader.id),
  };
}

function snapshot(ctx, season, remaining, official = false) {
  const tablesNow = tables(ctx, season);
  return Object.fromEntries(TITLES.map(category => [category, fight(ctx, category, season, tablesNow[category], remaining, official)]));
}

export function titleContext(career, { sprint = false } = {}) {
  const races = career?.world?.races;
  const left = races?.length - career?.round;
  if (!(left >= 1 && left <= LAST_ROUNDS) || !career?.season?.teams || !career.season.drivers ||
      !career.world.drivers || !career.world.teams || !career.teamId || career.spectator) return null;
  const base = beforeRound(career);
  const slots = calendar(career, sprint);
  const [current, ...future] = slots;
  const completedSprint = !sprint && career.weekend?.sprint;
  const seats = new Map();
  for (const slot of slots) {
    for (const [id, teamId] of slot.field.byDriver) if (!seats.has(id)) seats.set(id, teamId);
  }
  const scheme = career.world.regulations?.pointsScheme;
  const ctx = {
    career, base, current, left, sprint, seats, completedSprint,
    schemes: { drivers: driverScheme(career), constructors: !career.customSeason && scheme?.dropScoresConstructors ? scheme : null },
    after: sprint ? [{ ...current, gpOnly: true }, ...future] : future,
  };
  const atStart = completedSprint ? provisionalSeason(base, completedSprint.rows, completedSprint, true) : base;
  const toGo = [{ ...current, gpOnly: Boolean(completedSprint) }, ...future];
  ctx.start = snapshot(ctx, atStart, toGo);
  ctx.titles = TITLES.filter(category => ctx.start[category]?.contested && (category === "drivers" || constructorsTitleAwarded(career.year)));
  // A rival can be eliminated by the grid cut or a personalised pole
  // bonus on Saturday. Keep this weekend's result and distinguish it from
  // a championship already secured before the weekend.
  if (!sprint && !completedSprint && career.weekend?.qualifying?.order &&
      TITLES.some(key => ctx.start[key]?.winner && (key === "drivers" || constructorsTitleAwarded(career.year)))) {
    const beforeGrid = { ...current, field: starters(career, false), poleId: null };
    const arrival = snapshot({ ...ctx, start: null }, base, [beforeGrid, ...future]);
    ctx.titles = TITLES.filter(key => ctx.titles.includes(key) || (ctx.start[key]?.winner &&
      arrival[key]?.contested && (key === "drivers" || constructorsTitleAwarded(career.year))));
  }
  if (!ctx.titles.length) return null;
  for (const category of ctx.titles) {
    const table = ctx.start[category];
    for (const entry of table.entries) {
      const scores = seriesOf(atStart, category, category === "drivers" ? atStart.drivers[entry.id] || { points: [] } : entry);
      const limit = ceiling(ctx, category, entry, scores, entry.places, [{ ...current, gpOnly: !sprint, sprintOnly: sprint }]);
      const later = ceiling(ctx, category, entry, scores, entry.places, ctx.after);
      entry.available = limit.max - entry.total;
      entry.bestFinish = limit.finishes;
      entry.afterLimit = later;
    }
    for (const entry of table.own) {
      const maximum = entry.total + entry.available;
      entry.canSeal = entry.alive && table.entries.every(other => other === entry || other.afterLimit.max < maximum ||
        (other.afterLimit.max === maximum && comparePlaces(entry.bestFinish, other.afterLimit.finishes) < 0));
    }
  }
  return ctx;
}

// Never read the worker's future classification while the broadcast lags
// behind. Rows are the running order visible on the timing tower.
export function titleOrder(rows) {
  return rows.map(({ car, out, position }) => ({
    driverId: car.driverId ?? car.id, teamId: car.teamId, name: car.name, position,
    status: out ? car.retireReason || "retired" : "finished",
  }));
}

export function projectTitles(ctx, rows, fastestLapDriverId) {
  const { career, current, base, sprint, completedSprint } = ctx;
  const scores = sprint ? scoreSprint(rows, current.era) : scoreWeekend({
    round: career.round + 1, rows, fastestLapDriverId, year: career.year, era: current.era,
    poleDriverId: current.poleId, finalRound: current.finale,
  }, completedSprint);
  return snapshot(ctx, provisionalSeason(base, rows, scores, sprint), ctx.after);
}

export function titleResult(career, { sprint = false } = {}) {
  const ctx = titleContext(career, { sprint });
  const summary = sprint ? career.weekend?.sprint : career.weekend?.result;
  if (!ctx || !summary) return null;
  const season = sprint ? provisionalSeason(ctx.base, summary.rows, summary, true) : career.season;
  const tables = snapshot(ctx, season, ctx.after, true);
  const won = ctx.titles.filter(key => tables[key]?.winner?.mine);
  return { ctx, tables, won, kind: won.length === 2 ? "double" : won[0] || null };
}
