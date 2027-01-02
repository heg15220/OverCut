/** SRS §7.2 · RF-CAR-03, RF-WKD-01/07, RF-SIM-15 */
import { constructorStandings, driverStandings, scoreSprint } from "./standings";
import { eraOf } from "./career";
import { projectTitles, titleContext, titleOrder, titleResult } from "./titleRace";
import { game, previous, race, rows } from "./__fixtures__/titleWeekend";

describe("championship run-in", () => {
  it("counts the current GP in three, and follows a short or custom calendar", () => {
    expect(titleContext(game(4))).toBeNull();
    expect(titleContext({ ...game(1), spectator: true })).toBeNull();
    const c = game(3);
    const ctx = titleContext(c);
    expect(ctx.titles).toEqual(["drivers", "constructors"]);
    expect(ctx.start.drivers.focus.limit.max).toBe(75);
    expect(ctx.start.constructors.focus.limit.max).toBe(129);
    expect(ctx.start.drivers.focus.canSeal).toBe(false);
    expect(titleContext(game()).start.constructors.focus.canSeal).toBe(true);
    expect(titleContext({ ...c, round: 3 })).toBeNull();
  });
  it("hides settled battles, including a mathematically lost tie on wins", () => {
    const c = game(1);
    previous(c, "bdacef", "acef");
    previous(c, "bdacef", "acef");
    expect(titleContext(c)).toBeNull();
    const tied = game(1, { scheme: { race: [10, 5] } });
    previous(tied, "ba");
    previous(tied, "ba");
    expect(titleContext(tied).titles).toEqual(["constructors"]);
  });
  it("keeps a possible tie alive and sorts equal wins by seconds before thirds", () => {
    const c = game(1, { scheme: { race: [10, 5, 5] } });
    previous(c, "abecdf");
    previous(c, "becadf");
    expect(driverStandings(c)[0].driverId).toBe("b");
    const ctx = titleContext(c);
    expect(ctx.start.drivers.focus.alive).toBe(true);
    const field = rows("acbedf");
    expect(projectTitles(ctx, field).drivers.leader.id).toBe("a");
    const tie = game(1, { scheme: { race: [12, 8, 8] } });
    previous(tie, "ebacdf");
    expect(driverStandings(tie).slice(1, 3).map(row => row.driverId)).toEqual(["b", "a"]);
    previous(tie, "efabcd");
    previous(tie, "ecbfad");
    expect(driverStandings(tie).filter(r => ["a", "b"].includes(r.driverId)).map(r => r.driverId)).toEqual(["b", "a"]);
  });
  it("counts two teammates but only a historical best car, and applies split discards to the marginal score", () => {
    const c = game(1, { year: 1978, scheme: { race: [9, 6, 4, 3, 2, 1], constructorsBestCarOnly: true,
      dropScoresConstructors: true, bestResultsSplit: [{ fromRound: 1, toRound: 1, best: 1 }, { fromRound: 2, toRound: 3, best: 1 }] } });
    previous(c, "eabcdf");
    previous(c, "bacdef");
    const ctx = titleContext(c);
    expect(ctx.start.drivers.focus.available).toBe(3);
    expect(ctx.start.constructors.focus.available).toBe(3);
    const table = projectTitles(ctx, rows("acbdef"));
    expect(table.constructors.focus).toMatchObject({ total: 15, before: 12, gross: 9, gained: 3 });
    expect(table.drivers.focus).toMatchObject({ total: 15, before: 12, gross: 9, gained: 3 });
  });
  it("applies finale multipliers only at the end and keeps the constructor ceiling in sync", () => {
    const c = game(2, { year: 2014, scheme: { doubleLastRace: true } });
    let ctx = titleContext(c);
    expect(ctx.start.drivers.focus.available).toBe(25);
    expect(ctx.start.drivers.focus.limit.max).toBe(75);
    expect(ctx.start.constructors.focus.limit.max).toBe(129);
    c.world.races.pop();
    ctx = titleContext(c);
    const table = projectTitles(ctx, rows("acbdef"));
    expect(table.drivers.focus.gained).toBe(50);
    expect(table.constructors.focus.gained).toBe(86);
  });
  it("adds the sprint only once, without a GP victory, and never gives out its title again on Sunday", () => {
    const c = game(1, { year: 2024, sprint: true, scheme: { fastestLap: 1, requiresTopTen: true } });
    previous(c, "abcdef", "bcdef");
    const ctx = titleContext(c, { sprint: true });
    const field = rows("acbdef", "cbdef");
    expect(ctx.start.drivers.focus.available).toBe(8);
    expect(ctx.start.drivers.focus.limit.max).toBe(59);
    const sat = projectTitles(ctx, field);
    expect(sat.drivers.winner).toMatchObject({ id: "a", total: 33, wins: 1 });
    c.weekend.sprint = { rows: field, ...scoreSprint(field, eraOf(c)) };
    expect(titleResult(c, { sprint: true }).kind).toBe("drivers");
    const sun = titleContext(c);
    expect(sun.titles).toEqual(["constructors"]);
    expect(sun.start.constructors.focus).toMatchObject({ total: 33, available: 44 });
    const gp = projectTitles(sun, rows("acbdef"), "c");
    expect(gp.constructors.focus).toMatchObject({ before: 33, total: 77, gross: 44, gained: 44 });
    race(c, rows("acbdef"), "c");
    expect(titleResult(c).kind).toBe("constructors");
  });
  it("respects a registered non-scorer, a known pole, the fastest lap and a driver missing a round", () => {
    const c = game(1, { year: 2022, scheme: { fastestLap: 1, requiresTopTen: true, personalized: true, pole: 2 } });
    c.weekend.qualifying = { order: ["b", "a", "c"] };
    c.world.races[0].entries = { red: ["a", "c"], blue: ["b"] };
    c.world.regulations.nonScoringEntries = [{ teamId: "red", driverId: "c", rounds: [1] }];
    const ctx = titleContext(c);
    expect(ctx.start.constructors.focus.available).toBe(26);
    expect(ctx.start.constructors.entries.find(e => e.id === "blue").available).toBe(28);
    expect(ctx.start.drivers.own.map(e => e.available)).toEqual([26, 0]);
    const preview = projectTitles(ctx, rows("acb"), "b");
    expect(preview.drivers.entries.find(e => e.id === "b").total).toBe(18);
    expect(preview.constructors.focus.total).toBe(25);
  });
  it("shows a title before the finale only if no rival can still catch up", () => {
    const c = previous(game(2), "acbdef", "cbdef");
    const ctx = titleContext(c);
    expect(ctx.start.drivers.focus.canSeal).toBe(true);
    expect(projectTitles(ctx, rows("bacdef")).drivers.winner).toBeNull();
    race(c, rows("acbdef", "bdef"));
    expect(titleResult(c).kind).toBe("double");
    c.round++;
    c.weekend = {};
    expect(titleContext(c)).toBeNull();
  });
  it("never mutates a save or awards the virtual leader a title after an official DSQ", () => {
    const c = game();
    const before = JSON.stringify(c);
    const visible = titleOrder(rows("acbdef").map(row => ({ car: { ...row, status: "disqualified" },
      position: row.position, out: row.driverId === "f" })));
    expect(visible[0].status).toBe("finished");
    expect(visible[5].status).toBe("retired");
    expect(projectTitles(titleContext(c), visible).drivers.winner.id).toBe("a");
    expect(JSON.stringify(c)).toBe(before);
    const official = rows("bdcefa");
    official[5].status = "disqualified";
    race(c, official);
    const result = titleResult(c);
    expect(result.kind).toBeNull();
    expect(result.tables.drivers.winner.id).toBe(driverStandings(c)[0].driverId);
    expect(result.tables.constructors.winner.id).toBe(constructorStandings(c)[0].teamId);
  });
});
