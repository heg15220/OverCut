/** RF-SIM-10/15, RF-CAR-02, RF-CMD-02/03/04, RNF-05/07, SRS 7.2. */
import {
  classificationOf, decideInvestigations, duePitPenalty, finishRace, investigate,
  penaltyCrossing, requestPit, setPenaltyHold, stepLap,
} from "./race";
import { rulesFor } from "./rules";
import { recordRace, scoreRace } from "./standings";
import { completeRace, completeSprint } from "./career";
import { weekend, packContext } from "./sim/simTestKit";
import { fromQuickRace, stepOnce } from "./sim";
import { COMMANDS, NEXT_EVENT_TYPES } from "./worker/raceSession";

function booked(lap = 4, kmh = 88) {
  const car = { id: "a", driverId: "a", teamId: "t", isUser: true, status: "running", time: 600, penalties: [], bestLap: 82 };
  const state = { year: 2026, lap, laps: 12, race: { baseLap: 90 }, sprint: true, events: [], radio: [],
    cars: [car, { ...car, id: "b", driverId: "b", teamId: "u", time: 602, bestLap: 83, penalties: [] }],
    fastestLap: { carId: "a", time: 82, lap: 1 } };
  investigate(state, car, "pitSpeeding", null, lap - 1, { kmh, limit: 80 });
  decideInvestigations(state, rulesFor(state.year), lap);
  return { car, state, p: car.penalties[0] };
}

test.each([88, 98])("two green line crossings, third means DSQ, speed %i", kmh => {
  const { car, state, p } = booked(4, kmh);
  expect(p.remaining).toBe(3);
  expect(duePitPenalty(state, car)).toBe(p);
  expect(COMMANDS.setPenaltyHold).toBe(setPenaltyHold);
  setPenaltyHold(state, "a", p.caseId, true);
  expect(duePitPenalty(state, car)).toBeNull();
  for (const lap of [5, 5]) expect(penaltyCrossing(state, car, lap)).toBe(false);
  expect(p.remaining).toBe(2);
  for (const virtual of [false, true]) {
    state.safetyCar = { virtual };
    expect(penaltyCrossing(state, car, virtual ? 7 : 6)).toBe(false);
    expect(duePitPenalty(state, car)).toBeNull();
  }
  state.safetyCar = null;
  expect(p.remaining).toBe(2);
  expect(penaltyCrossing(state, car, 8)).toBe(false);
  expect(p.remaining).toBe(1);
  expect(penaltyCrossing(state, car, 9)).toBe(true);
  expect(penaltyCrossing(state, car, 10)).toBe(false);
  expect(state.events.filter(e => e.type === "black-flag")).toHaveLength(1);
  expect(state.radio.at(-1).kind).toBe("tia-dsq");
  expect(state.fastestLap.carId).toBe("b");
  expect(NEXT_EVENT_TYPES).toContain("black-flag");
  finishRace(state);
  expect(state.carriedGridPenalties?.a).toBeUndefined();
  expect(state.events.some(e => e.type === "penalty-applied")).toBe(false);
  const rows = classificationOf(state);
  expect(rows[0]).toMatchObject({ driverId: "b", position: 1, status: "finished" });
  expect(rows[1]).toMatchObject({ driverId: "a", status: "disqualified" });
  const points = scoreRace({ rows, year: 2026, fastestLapDriverId: "a", poleDriverId: "a",
    era: { points: [25,18], fastestLap: { point: 1 }, polePoints: 2, regulations: { pointsScheme: { personalized: true } } } });
  expect(points.driverPoints).toEqual({ b: 25 });
  expect(points.teamPoints).toEqual({ u: 25 });
  const season = { results: [], drivers: {}, teams: {} };
  recordRace(season, { rows, teamPoints: points.teamPoints });
  expect(season.drivers.a).toMatchObject({ disqualifications: 1, dnfs: 0, wins: 0, points: [0] });
});

test("a delayed order never touches another file and the next entry can still serve", () => {
  const { car, state, p } = booked();
  setPenaltyHold(state, "a", 900, true);
  expect(duePitPenalty(state, car)).toBe(p);
  setPenaltyHold(state, "a", p.caseId, true);
  penaltyCrossing(state, car, 5);
  penaltyCrossing(state, car, 6);
  setPenaltyHold(state, "a", p.caseId, false);
  state.safetyCar = { virtual: true };
  expect(duePitPenalty(state, car)).toBeNull();
  state.safetyCar = null;
  expect(duePitPenalty(state, car)).toBe(p);
  p.serving = true;
  expect(penaltyCrossing(state, car, 7)).toBe(false);
  expect(p.remaining).toBe(1);
});

test.each([[88,20],[98,30]])("last three laps convert %i km/h once without disqualification", (kmh, seconds) => {
  const { state, car, p } = booked(10, kmh);
  expect(p.convertSeconds).toBe(seconds);
  expect(duePitPenalty(state, car)).toBeNull();
  for (const lap of [10,11,12]) expect(penaltyCrossing(state, car, lap)).toBe(false);
  finishRace(state);
  expect(car.time).toBe(600 + seconds);
  expect(state.events.filter(e => e.type === "penalty-applied")).toHaveLength(1);
  expect(booked(9, kmh).p.remaining).toBe(3);
  expect(rulesFor(2012).raceControl.pitConversionLaps).toBe(5);
  expect(rulesFor(2014).raceControl.pitConversionLaps).toBe(3);
});

const dt = () => ({ caseId: 99, type: "driveThrough", kind: "pit", seconds: 0, lap: 0, remaining: 3, served: false });

test("quick service is a separate transit even with a tyre call", () => {
  // A seed with no safety car on lap 1: nobody serves a penalty behind it.
  const state = weekend({ seed: "penalty-lane-2" }).make();
  const car = state.cars.find(c => c.isUser);
  const p = dt();
  car.penalties.push(p);
  requestPit(state, car.id, car.compound);
  stepLap(state);
  expect(p.served).toBe(true);
  expect(car.history.at(-1).pit).toMatchObject({ penalty: p.type, stationary: 0 });
  expect(state.events.filter(e => e.carId === car.id && e.type === "pit")).toHaveLength(0);
});

test("RF-SIM-15 · quick mode enforces a held sanction on track too", () => {
  const state = weekend({ seed: "penalty-lane" }).make();
  const car = state.cars.find(c => c.isUser);
  car.penalties.push(dt());
  setPenaltyHold(state, car.id, 99, true);
  for (let k=0; k<10 && car.status === "running"; k++) stepLap(state);
  expect(car.retireReason).toBe("disqualified");
  expect(state.events.filter(e => e.type === "black-flag" && e.carId === car.id)).toHaveLength(1);
});

test("RF-CAR-02 · an exclusion costs only that session's points, including sprint weekends", async () => {
  const w = weekend({ seed: "penalty-lane", year: 2024, circuit: "shanghai", context: await packContext() });
  expect(w.race.sprint).toBe(true);
  const sprint = w.make();
  const excluded = sprint.cars[0].id;
  for (const car of sprint.cars) car.time = car.id === excluded ? 90 : 110 + car.grid;
  sprint.sprint = true;
  finishRace(sprint);
  const saturday = completeSprint(w.career, sprint);
  const state = w.make();
  const car = state.cars.find(c => c.id === excluded);
  car.penalties.push(dt());
  for (const lap of [1,2,3]) penaltyCrossing(state, car, lap);
  for (const other of state.cars) other.compoundsUsed = ["hard", "medium"];
  finishRace(state);
  const result = completeRace(w.career, state);
  const row = result.rows.find(r => r.driverId === excluded);
  expect(saturday.driverPoints[excluded]).toBe(8);
  expect(row.status).toBe("disqualified");
  expect(row.points).toBe(saturday.driverPoints[excluded]);
  expect(result.decisions.some(e => e.type === "black-flag" && e.carId === excluded)).toBe(true);
});

test("RF-SIM-10 · the last green opportunity can be used without changing tyres", () => {
  const w = weekend({ seed: "penalty-lane" });
  const state = fromQuickRace(w.make(), { race: w.race });
  const car = state.cars.find(c => c.isUser);
  const p = dt();
  car.penalties.push(p);
  setPenaltyHold(state, car.id, p.caseId, true);
  for (let k=0; k<4000 && p.remaining > 1; k++) stepOnce(state);
  expect(p.remaining).toBe(1);
  setPenaltyHold(state, car.id, p.caseId, false);
  for (let k=0; k<2000 && !p.served; k++) stepOnce(state);
  expect(p.served).toBe(true);
  expect(state.events.filter(e => e.carId === car.id && e.type === "penalty-served")).toHaveLength(1);
  expect(state.events.some(e => e.carId === car.id && ["black-flag", "pit"].includes(e.type))).toBe(false);
}, 30000);

test("the actual driver line removes a held car from traffic without a crash", () => {
  const w = weekend({ seed: "penalty-lane" });
  const state = fromQuickRace(w.make(), { race: w.race });
  const car = state.cars.find(c => c.isUser);
  const p = dt();
  car.penalties.push(p);
  setPenaltyHold(state, car.id, p.caseId, true);
  for (let k=0; k<4500 && car.status === "running"; k++) stepOnce(state);
  expect(car.retireReason).toBe("disqualified");
  expect(state._sim.active[state.cars.indexOf(car)]).toBe(0);
  expect(state.events.filter(e => e.carId === car.id && e.type === "penalty-warning").map(e => e.remaining)).toEqual([2,1]);
  expect(state.events.filter(e => e.carId === car.id && e.type === "dnf")).toHaveLength(0);
  expect(car.history.at(-1).retired).toBe(true);
}, 30000);
