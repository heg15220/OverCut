/** RF-INB-01, RF-FIN-04, RNF-06, §7.2. The classified result already lives
 * in season.results. Only store the figures that change after each round. */
import { constructorStandings } from "./standings";
import { addInbox } from "./inbox";
import { driversOf } from "./world";

export function fileWelcome(career) {
  const { teamId, world, owner, finances } = career;
  return addInbox(career, {
    kind: "welcome", teamId, owner, team: world.teams[teamId].name,
    balance: finances.balance, drivers: driversOf(world, teamId).map(d => d.name),
  });
}

export function fileRaceReport(career, settlement, before) {
  const { teamId, world, round, board, finances } = career;
  const table = constructorStandings(career);
  const own = table.find(row => row.teamId === teamId);
  const ahead = table.find(row => row.position === own.position - 1);
  return addInbox(career, {
    kind: "race-report", date: world.races[round].date,
    settlement: {
      income: settlement.income, costs: settlement.costs, balance: finances.balance,
      confidence: Math.round(board.confidence * 10) / 10,
      change: Math.round((board.confidence - before) * 10) / 10,
      position: own.position, total: own.total,
      ...(own.excluded && { excluded: true }),
      ...(ahead && !own.excluded && { chase: { team: world.teams[ahead.teamId].name, gap: ahead.total - own.total } }),
    },
  });
}

export function raceReportOf(career, item) {
  if (item.report) return item.report;
  const { teamId, world } = career;
  const summary = career.season.results.find(r => r.round === item.round + 1);
  const name = id => summary.rows.find(row => row.driverId === id)?.name || world.drivers[id]?.name;
  const winner = summary.rows.find(row => row.position === 1 && row.status === "finished");
  return {
    ...item.settlement,
    team: world.teams[teamId].name, race: summary.name,
    rows: summary.rows.filter(row => row.teamId === teamId),
    winner: winner && name(winner.driverId),
    fastest: summary.fastestLap ? name(summary.fastestLap) : null,
    pole: summary.pole ? name(summary.pole) : null,
    weather: summary.weather, safetyCars: summary.safetyCars, laps: summary.laps,
    points: summary.teamPoints[teamId] ?? 0, sprint: !!summary.sprint,
  };
}

// Freeze only the team's results before replacing the season, including job changes.
export function archiveRaceReports(career) {
  for (const item of career.inbox) {
    if (item.kind !== "race-report" || item.report) continue;
    item.report = raceReportOf(career, item);
    delete item.settlement;
  }
}
