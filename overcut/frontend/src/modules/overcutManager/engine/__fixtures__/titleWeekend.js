import { emptySeason, recordRace, scoreWeekend } from "../standings";
import { eraOf } from "../career";

const roster = { a: "red", b: "blue", c: "red", d: "blue", e: "gold", f: "gold" };

export function game(left = 1, { year = 2013, scheme = {}, sprint = false } = {}) {
  const teams = Object.fromEntries(["red", "blue", "gold"].map(id =>
    [id, { id, name: id, short: id.toUpperCase(), color: "#cc1122", drivers: Object.keys(roster).filter(key => roster[key] === id) }]));
  const drivers = Object.fromEntries(Object.keys(roster).map(id => [id, { id, name: id, teamId: roster[id], status: "grid" }]));
  const pointsScheme = { race: [25, 18, 15, 12, 10, 8], sprint: [8, 7, 6, 5, 4, 3], fastestLap: 0, ...scheme };
  const races = Array.from({ length: left }, (_, i) => ({ name: "GP de prueba", laps: 55, sprint: !i && sprint }));
  return {
    year, mode: "free", round: 0, teamId: "red", season: emptySeason(year),
    world: { teams, drivers, races, regulations: { pointsScheme } }, weekend: {},
  };
}
export function rows(order, out = "") {
  return [...order].map((driverId, i) => ({ driverId, name: driverId, teamId: roster[driverId], position: i + 1,
    status: out.includes(driverId) ? "retired" : "finished" }));
}
export function race(c, field, fastestLapDriverId = null) {
  const { driverPoints, teamPoints } = scoreWeekend({ year: c.year, round: c.round + 1, era: eraOf(c), rows: field,
    fastestLapDriverId, finalRound: c.round === c.world.races.length - 1 }, c.weekend.sprint);
  const summary = { round: c.round + 1, rows: field.map(r => ({ ...r, points: driverPoints[r.driverId] || 0 })), teamPoints };
  recordRace(c.season, summary);
  c.weekend.result = summary;
}
export function previous(c, order, out = "") {
  c.world.races.splice(c.round, 0, { laps: 55 });
  race(c, rows(order, out));
  c.weekend = {};
  c.round++;
  return c;
}
