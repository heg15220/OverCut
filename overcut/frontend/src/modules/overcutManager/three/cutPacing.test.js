/**
 * The cut governor (three/cutPacing.js; RF-3D-04, RF-CMD-04, RNF-05, RNF-07; docs/manager/TV-DIRECTOR.md):
 * switches between TV sources paced in real seconds, top-priority events with a cooldown.
 */

import Ajv from "ajv";
import schema from "../engine/packs/schema/broadcast.schema.json";
import broadcast from "../data/balance/broadcast.json";
import { PACING, isTopCut, paceCut } from "./cutPacing";

const cfg = PACING.events;

/** Runs a list of wanted sources ({ at, key, kind, top? }) at 60 frames a second; returns the cuts on air. */
const run = (wants, untilSec, opts = {}) => {
  let state = null;
  const cuts = [];
  for (let i = 0; i <= untilSec * 60; i += 1) {
    const now = i / 60;
    const want = wants.filter((w) => w.at <= now).pop();
    if (!want) continue;
    state = paceCut(state, { key: want.key, kind: want.kind, now, top: Boolean(want.top), holdable: want.holdable !== false, ...opts });
    if (!cuts.length || cuts[cuts.length - 1].key !== state.key) cuts.push({ key: state.key, at: now });
  }
  return cuts;
};

describe("cut governor (RF-3D-04, RNF-07)", () => {
  it("broadcast.json pacing passes its schema and keeps the shots long enough to watch", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(schema, broadcast)).toBe(true);
    expect(PACING.minShotSec).toBeGreaterThanOrEqual(3.5);
    expect(PACING.maxShotSec).toBeGreaterThan(PACING.minShotSec);
    expect(cfg.minShotSec).toBeGreaterThanOrEqual(3.5);
    expect(cfg.cooldownSec).toBeGreaterThanOrEqual(cfg.minShotSec);
    ["start", "finish", "sc"].forEach((kind) => expect(isTopCut(kind)).toBe(true));
    ["pit", "tv", "script"].forEach((kind) => expect(isTopCut(kind)).toBe(false));
  });

  it("a race-time sequence at ×4 (shots of 0.4 s on screen) is paced to minShotSec of real time", () => {
    // The pit sequence's six shots of 1.5 s of race time at ×4: one every 0.375 s of wall clock.
    const wants = ["pitEntry", "pitLaneHigh", "garage", "boxExit", "pitExit", "merge"].map((cam, k) => ({ at: k * 0.375, key: `pit:${cam}`, kind: "pit" }));
    wants.push({ at: 6 * 0.375, key: "tv", kind: "tv" });
    const cuts = run(wants, 20);
    const lengths = cuts.slice(0, -1).map((cut, k) => cuts[k + 1].at - cut.at);
    lengths.forEach((length) => expect(length).toBeGreaterThanOrEqual(cfg.minShotSec - 1e-9));
    // Fewer shots than wanted (the ones in between are dropped), and back to the TV in the end.
    expect(cuts.length).toBeLessThan(wants.length);
    expect(cuts[cuts.length - 1].key).toBe("tv");
  });

  it("a top-priority event cuts at once, but two of them cannot chain inside the cooldown", () => {
    const wants = [
      { at: 0, key: "tv", kind: "tv" },
      { at: 1, key: "script:startFront", kind: "start", top: true },
      { at: 1.5, key: "sc:merge", kind: "sc", top: true },
    ];
    const cuts = run(wants, 12);
    expect(cuts[1]).toEqual({ key: "script:startFront", at: 1 });
    // The second event waits for minShotSec of the first.
    expect(cuts[2].key).toBe("sc:merge");
    expect(cuts[2].at).toBeCloseTo(1 + cfg.minShotSec, 1);
    // Past the cooldown a new event cuts at once again.
    const pitAt = 1 + cfg.minShotSec + cfg.cooldownSec + 1;
    const later = run([...wants, { at: pitAt, key: "pit:pitEntry", kind: "pit" }, { at: pitAt + 1, key: "script:lineHigh", kind: "finish", top: true }], pitAt + 2);
    expect(later.slice(-2)).toEqual([{ key: "pit:pitEntry", at: pitAt }, { key: "script:lineHigh", at: pitAt + 1 }]);
    // ...whereas a plain switch 1 s into a shot is held.
    const held = run([...wants, { at: pitAt, key: "pit:pitEntry", kind: "pit" }, { at: pitAt + 1, key: "pit:garage", kind: "pit" }], pitAt + 2);
    expect(held[held.length - 1]).toEqual({ key: "pit:pitEntry", at: pitAt });
  });

  it("the trackside TV's own shot clock is the age; a shot that cannot be drawn is left at once", () => {
    // The TV cut to a new tower 1 s ago (age 1): the pit sequence waits.
    let state = paceCut(null, { key: "tv", kind: "tv", now: 0 });
    state = paceCut(state, { key: "pit:pitEntry", kind: "pit", now: 10, age: 1 });
    expect(state).toMatchObject({ key: "tv", held: true });
    state = paceCut(state, { key: "pit:pitEntry", kind: "pit", now: 13.5, age: cfg.minShotSec });
    expect(state).toMatchObject({ key: "pit:pitEntry", held: false, since: 13.5 });
    // The garage shot of a car parked in it can always be left (holdable false).
    state = paceCut(state, { key: "garage", kind: "garage", now: 14, holdable: false });
    expect(state.key).toBe("pit:pitEntry");
    const cuts = run([{ at: 0, key: "garage", kind: "garage", holdable: false }, { at: 0.5, key: "tv", kind: "tv" }], 2);
    expect(cuts.map((cut) => cut.key)).toEqual(["garage", "tv"]);
  });

  it("a pit shot with an appointment (punctual) cuts after punctualMinSec, not before (RF-SIM-12)", () => {
    const crew = { key: "pit:garage", kind: "pit", punctual: true };
    let state = paceCut(null, { key: "tv", kind: "tv", now: 0 });
    state = paceCut(state, { key: "pit:lane", kind: "pit", now: 10, age: 5 });
    state = paceCut(state, { ...crew, now: 10 + cfg.punctualMinSec - 0.1 });
    expect(state).toMatchObject({ key: "pit:lane", held: true });
    state = paceCut(state, { ...crew, now: 10 + cfg.punctualMinSec });
    expect(state).toMatchObject({ key: "pit:garage", held: false });
  });

  it("is deterministic: the same wants give the same cuts (RNF-05)", () => {
    const wants = [0, 0.7, 1.1, 4, 4.2, 9].map((at, k) => ({ at, key: `s${k}`, kind: k === 3 ? "sc" : "pit", top: k === 3 }));
    expect(run(wants, 20)).toEqual(run(wants, 20));
  });
});
