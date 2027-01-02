/** SRS §7.2 · RF-CAR-03, RF-WKD-07, RF-SIM-15 */
import { game, previous, rows } from "./__fixtures__/titleWeekend";
import { titleContext, projectTitles } from "./titleRace";
import { changeFinish, finishTargets, scenarioGrid, titleRows, decider } from "./titleScenario";

describe("championship calculator", () => {
  it("uses the actual grid, moves rivals, handles DNFs, and never modifies a saved grid", () => {
    const c = game();
    const ctx = titleContext(c);
    const grid = scenarioGrid(ctx, ["b", "c", "a", "e", "b", "missing"]);
    const moved = changeFinish(grid, "a", 1);
    expect(moved.map(r => r.driverId)).toEqual(["a", "b", "c", "e"]);
    const dnf = changeFinish(moved, "a", 0);
    expect(dnf[3]).toMatchObject({ driverId: "a", position: 4, status: "retired" });
    expect(changeFinish(dnf, "a", 3)).toEqual(grid);
    expect(changeFinish(dnf, "a", 400)).toBe(dnf);
    expect(changeFinish(dnf, "missing", 2)).toBe(dnf);
    expect(grid.map(r => r.position)).toEqual([1, 2, 3, 4]);
  });

  it("computes the worst sufficient place per car, displacing rivals and holding the other car fixed", () => {
    const ctx = titleContext(game());
    const grid = rows("bacdef");
    expect(finishTargets(ctx, grid, null, "drivers").map(g => g.position)).toEqual([1, 1]);
    // Bringing either red car ahead demotes b to second. Leaving b first
    // lets blue take the team title, even though a and c are 2nd and 3rd.
    expect(finishTargets(ctx, grid, null, "constructors").map(g => g.position)).toEqual([1, 1]);
    const before = titleContext(game(3));
    const goals = finishTargets(before, rows("bacdef", "c"), null, "drivers");
    expect(goals[0]).toMatchObject({ goal: "lead", position: 1 });
    expect(goals[1].reason).toBe("retired");
  });

  it("does not promise a result that requires help from a rival", () => {
    const c = previous(game(), "befdca");
    const ctx = titleContext(c);
    expect(ctx.titles).toContain("drivers");
    expect(finishTargets(ctx, rows("abcdef"), null, "drivers")[0]).toMatchObject({ reason: "others", position: null });
    expect(finishTargets(ctx, rows("acdefb", "b"), null, "drivers")[0].position).toBe(1);
  });

  it("withholds the crown when identical points and wins give no countback advantage", () => {
    const c = previous(game(), "bacdef", "acdef");
    const ctx = titleContext(c);
    const field = rows("acdefb", "b");
    const { drivers } = projectTitles(ctx, field);
    expect(decider(drivers)).toEqual({ position: null });
    expect(drivers.winner).toBeNull();
    expect(finishTargets(ctx, field, null, "drivers")[0].position).toBeNull();
  });

  it("keeps the leader and both challengers in the three-row view and explains countback", () => {
    const ctx = titleContext(game(3));
    const live = projectTitles(ctx, rows("bedfac")).drivers;
    expect(titleRows(live).map(r => r.position)).toEqual([1, 5, 6]);
    expect(decider(live)).toBeNull();
    expect(decider(ctx.start.drivers)).toEqual({ position: null });
    expect(decider({ entries: [{ total: 14, places: [0,1,1] }, { total: 14, places: [0,1,0] }] }))
      .toEqual({ position: 2, first: 1, second: 0 });
  });

  it("removes cars outside a historical qualifying cutoff from the GP ceiling but not from a sprint", () => {
    const c = game();
    c.world.races[0].gridLimit = 3;
    c.weekend.qualifying = { order: [..."abdecf"] };
    const ctx = titleContext(c);
    expect([...ctx.current.field.byDriver.keys()].sort()).toEqual(["a","b","d"]);
    expect(ctx.start.constructors.focus.available).toBe(25);
    expect(ctx.start.constructors.entries.find(e => e.id === "blue").available).toBe(43);
    expect(titleContext(c, { sprint: true }).current.field.byDriver.size).toBe(6);
    c.customSeason = true;
    expect(titleContext(c).current.field.byDriver.size).toBe(6);
  });
});
