/** RF-CAR-02/03, RF-INB-01/02, RF-HIS-00, RNF-05/06, SRS `7.2. */
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { substream } from "../../overcutTrayectoria/engine/rng";
import { reference } from "../data/reference";
import { createCareer, createContext, closeWeekend, simulateWeekend, nextAction, startWeekend } from "./career";
import { resolveEvent } from "./events";
import { historyClock } from "./history";
import { validateCareer } from "./save";
import { advanceInterval, beginInterval, needsAdvance, pendingDecision, shiftDay } from "./interval";

const context = createContext(fallbackBootstrap, reference);
const seedFor = shouldRoll => Array.from({ length: 60 }, (_, i) => "diary-" + i)
  .find(seed => substream(seed, "event", 2024, 1).chance(0.42) === shouldRoll);
const game = roll => createCareer(context, {year:2024, teamId:"ferrari", seed:seedFor(roll)});
const reload = c => validateCareer(JSON.parse(JSON.stringify(c)));
const gap = (roll, events = []) => {
  const career = game(roll);
  career.round = 1;
  career.world.races[0].date = "2024-02-25";
  career.world.races[1].date = "2024-03-10";
  career.world.events = events;
  expect(beginInterval(career)).toBe(true);
  return career;
};

it("RF-INB-02 advances in UTC through leap day, stops on news once, and never previews a GP result", () => {
  const c = gap(false, [
    {id:"one", kind:"note", date:"2024-02-29"},
    {id:"two", kind:"note", date:"2024-02-29"},
    {id:"weekend", kind:"constraint", date:"2024-03-10", round:2},
  ]);
  expect(historyClock(c)).toBe("2024-02-25");
  expect(c.inbox.some(x => x.eventId === "one")).toBe(false);
  advanceInterval(c, "2024-02-27");
  expect(historyClock(c)).toBe("2024-02-27");
  expect(advanceInterval(c, "2024-03-06")).toHaveLength(2);
  expect(historyClock(c)).toBe("2024-02-29");
  const saved = reload(c);
  expect(advanceInterval(saved)).toEqual([]);
  expect(historyClock(saved)).toBe("2024-03-07");
  expect(saved.inbox.filter(x => x.eventId === "one")).toHaveLength(1);
  expect(saved.inbox.some(x => x.eventId === "weekend")).toBe(false);
  expect(nextAction(saved).kind).toBe("race");
  expect(startWeekend(saved).round).toBe(1);
  expect(saved.interval).toBeUndefined();
});

it("RF-INB-01 a decision survives saving, blocks both race paths and can only be settled once", () => {
  const c = gap(true);
  const step = reload(c);
  const [stop] = advanceInterval(c);
  const waiting = pendingDecision(c);
  expect(stop.id).toBe(waiting.id);
  while (step.interval.today < c.interval.today) advanceInterval(step, shiftDay(step.interval.today, 1));
  expect(pendingDecision(step)).toEqual(waiting);
  const saved = reload(c);
  expect(advanceInterval(saved)).toEqual([stop]);
  expect(startWeekend(saved)).toBeNull();
  expect(simulateWeekend(saved)).toBeNull();
  expect(saved.interval.today).toBe(waiting.date);
  expect(resolveEvent(saved, waiting.id, waiting.event.options[0])).toBeTruthy();
  expect(resolveEvent(saved, waiting.id, waiting.event.options[0])).toBeNull();
  advanceInterval(saved);
  expect(needsAdvance(saved)).toBe(false);
  expect(saved.inbox.filter(x => x.kind === "event")).toHaveLength(1);
});

it("RF-HIS-00 a sensitive historical note appears without a decision or a modal", () => {
  const c = gap(false, [{id:"memory", kind:"note", date:"2024-03-01", sensitive:true}]);
  expect(advanceInterval(c)).toEqual([]);
  expect(historyClock(c)).toBe("2024-03-01");
  expect(c.inbox.find(x => x.eventId === "memory").sensitive).toBe(true);
  expect(pendingDecision(c)).toBeFalsy();
});

it("RF-CAR-03 a played interval does not tick the team's finances or development twice", () => {
  const c = game(false);
  simulateWeekend(c);
  closeWeekend(c, context, {interactive:true});
  expect(nextAction(c).kind).toBe("calendar");
  const snapshot = () => JSON.stringify([c.finances, c.rd, c.round, c.globalRound, c.paddock.round]);
  const before = snapshot();
  while (needsAdvance(c)) advanceInterval(c);
  expect(snapshot()).toBe(before);
  expect(c.round).toBe(1);
  expect(nextAction(c).kind).toBe("race");
});

it("RF-CAR-03 does not create fictitious days at the end of the year or in a short gap", () => {
  const c = game(false);
  c.round = 1;
  c.world.races[1].date = shiftDay(c.world.races[0].date, 3);
  expect(beginInterval(c)).toBe(false);
  c.round = c.world.races.length;
  expect(beginInterval(c)).toBe(false);
  expect(advanceInterval(c)).toEqual([]);
});
