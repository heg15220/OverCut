/**
 * HUD-PIT HP-5 (docs/manager/HUD-PIT.md §6.3, §6.5 test 3): the pit-stop sound reads the stop's one-shots from the
 * engine's plan `pose.stopPlan.events` - the same list the pit-crew view shows (three/pitCrew.js crewEventsOf) - on the
 * engine's stop clock `pose.stopT`. RF-SIM-12, RF-3D-04, RNF-05. With the plan the sound adds its own events
 * (stopSoundEvents: carDrop, a retry, the refuel hose); the engine's ones keep their instants.
 */

import { pitSoundStep, pitStageEvents, createPitSoundState, STOP_EVENT_KINDS } from "./ambience";
import { planStop, stopEvents } from "../../engine/sim/pitStop";
import { rulesFor } from "../../engine/rules";
import { createStream } from "../../../overcutTrayectoria/engine/rng";
import { crewEventsOf, crewLayoutFor } from "../pitCrew";

const planOf = (year) => {
  const plan = planStop({ rules: rulesFor(year), crew: 60, tyres: true, stream: createStream(`amb-${year}`) });
  return { ...plan, tyres: true, events: stopEvents(plan) };
};
const engineKind = (event) => STOP_EVENT_KINDS.includes(event.kind);

describe("ambience on the stop plan (HP-5)", () => {
  it("places every one-shot of pose.stopPlan.events at stop start + event.t, with the stop clock stopT", () => {
    const plan = planOf(2024);
    const tau = 100;
    const stopT = 0.4;
    const pose = { pitPhase: "STATIONARY", stopT, stopPlan: plan };
    const events = pitStageEvents({ name: "wheels", t: 0.1, start: 0.3, duration: 2 }, tau, pose).filter(engineKind);
    expect(events).toHaveLength(plan.events.length);
    events.forEach((event, k) => {
      expect(event.kind).toBe(plan.events[k].kind);
      expect(event.at).toBeCloseTo(tau - stopT + plan.events[k].t, 9);
    });
    // A string stage (the engine's of before) with the plan and the clock: the same instants.
    const fromString = pitStageEvents("wheels", tau, pose).filter(engineKind);
    expect(fromString.map((e) => e.at)).toEqual(events.map((e) => e.at));
  });

  it("hears each one-shot once per stop at the instants the crew view shows them", () => {
    const plan = planOf(2016);
    const view = crewEventsOf(crewLayoutFor(plan, { year: 2016 }));
    const memo = createPitSoundState();
    const heard = [];
    const start = 50;
    for (let t = 0; t <= plan.stationary + 0.2; t += 0.05) {
      const pose = { pitPhase: "STATIONARY", pitStage: "wheels", stopT: t, stopPlan: plan };
      heard.push(...pitSoundStep(memo, "a", pose, start + t));
    }
    const shared = heard.filter(engineKind);
    expect(shared.map((e) => `${e.kind}:${e.wheel || ""}`).sort()).toEqual(view.map((e) => `${e.kind}:${e.wheel || ""}`).sort());
    shared.forEach((event) => {
      const match = view.find((v) => v.kind === event.kind && (v.wheel || null) === event.wheel);
      expect(event.at).toBeCloseTo(start + match.t, 9);
    });
  });

  it("keeps reading pitStage.events / pose.pitEvents when there is no plan (older trails)", () => {
    const plan = planOf(2012);
    const pose = { pitPhase: "STATIONARY", pitEvents: plan.events };
    const events = pitStageEvents({ name: "jackUp", t: 0, start: plan.stages[1].start, duration: plan.stages[1].duration }, 10, pose);
    expect(events).toHaveLength(plan.events.length);
  });
});
