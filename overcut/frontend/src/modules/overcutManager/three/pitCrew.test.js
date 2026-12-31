/**
 * HUD-PIT HP-5 (docs/manager/HUD-PIT.md §6.5): the pit crew on the engine's stop clock - three/pitCrew.js (pure) and
 * three/pitCrewRig.js (the view, with its capsule fallback). RF-SIM-12, RF-STF-07, RF-3D-02, RF-3D-04, RF-3D-06,
 * RNF-02, RNF-03, RNF-04, RNF-05, RNF-07, ADR-001; SRS §6 (nothing outside its era).
 */

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CrewCredit } from "./HelmetCredits";
import Ajv from "ajv";
import * as THREE from "three";
import CREW from "../data/balance/pit-crew.json";
import CREW_ASSETS from "../data/pit-crew-assets.json";
import crewSchema from "../engine/packs/schema/pit-crew.schema.json";
import assetsSchema from "../engine/packs/schema/pit-crew-assets.schema.json";
import { rulesFor } from "../engine/rules";
import { planStop, stopEvents, WHEELS } from "../engine/sim/pitStop";
import { createStream } from "../../overcutTrayectoria/engine/rng";
import { crewEraFor, crewEventsOf, crewLayoutFor, crewPoseAt, crewPoseInto, crewRolesFor, crewStateFor, genericStopPlan, releaseModeFor } from "./pitCrew";
import { carGeometryOf, createPitCrewRig, retreatInto } from "./pitCrewRig";
import CAMERAS from "../data/balance/cameras.json";
import { buildCar } from "./carModel";
import { stopPlanOf } from "../engine/sim/stepRace";

const BONES = ["root", "pelvis", "spine", "chest", "head", "upperArm.L", "upperArm.R", "foreArm.L", "foreArm.R", "hand.L", "hand.R", "thigh.L", "thigh.R", "shin.L", "shin.R"];

/** A stop plan as the engine publishes it (stopPlanOf's shape) from a planStop draw. */
const planFor = (year, { seed = "crew", tyres = true, refuelLaps = 0, crew = 60, wing = null, compound = "medium" } = {}) => {
  const rules = rulesFor(year);
  const plan = planStop({ rules, crew, tyres, refuelLaps, wing, stream: createStream(`${seed}-${year}`) });
  const wheelStage = plan.stages.find((s) => s.stage === "wheels");
  return {
    ...plan,
    wheels: wheelStage && wheelStage.wheels ? wheelStage.wheels : [],
    mistake: plan.mistake ? { ...plan.mistake, wheel: null } : null,
    tyres,
    refuelSec: (plan.stages.find((s) => s.stage === "refuel") || { duration: 0 }).duration,
    wing: plan.stages.some((s) => s.stage === "wing") ? "change" : null,
    compound,
    events: stopEvents(plan),
  };
};

/** A plan whose first wheel erred (a forced mistake on the slowest corner, as planStop places it). */
const erringPlan = (year) => {
  for (let k = 0; k < 4000; k += 1) {
    const plan = planFor(year, { seed: `err${k}`, crew: 0 });
    if (plan.mistake && plan.mistake.stage === "wheels") return plan;
  }
  throw new Error("no wheel mistake drawn");
};

const stage = (plan, name) => plan.stages.find((s) => s.stage === name);
const kindsOf = (year, extra = {}) => new Set(crewRolesFor({ year, ...extra }).map((p) => p.kind));

describe("pitCrew data (§6.4) and schemas", () => {
  it("pit-crew.json and pit-crew-assets.json pass their schemas", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(crewSchema, CREW) ? null : ajv.errors).toBeNull();
    expect(ajv.validate(assetsSchema, CREW_ASSETS) ? null : ajv.errors).toBeNull();
  });

  it("every keyframe names a pose of its role with all 15 bones as unit quaternions, and every named offset exists", () => {
    Object.entries(CREW.keyframes).forEach(([kind, frames]) => {
      if (kind === "$comment") return;
      frames.forEach((key) => {
        const pose = CREW.poses[kind] && CREW.poses[kind][key.pose];
        expect(pose).toBeTruthy();
        expect(Object.keys(pose.bones).sort()).toEqual([...BONES].sort());
        Object.values(pose.bones).forEach((q) => expect(Math.hypot(...q)).toBeCloseTo(1, 3));
        if (key.offset && key.offset !== "pull") expect(Array.isArray(CREW.offsets[key.offset])).toBe(true);
      });
    });
    expect(CREW.poses.gunner[CREW.mistake.gunner.pose]).toBeTruthy();
    // Every role of every era and of the refuelling rig has its keyframes and a post.
    [...CREW.eras, CREW.refuelRig, CREW.wingRig].forEach((era) => era.roles.forEach((role) => {
      expect(CREW.keyframes[role.kind]).toBeTruthy();
      expect(era.positions[role.kind]).toBeTruthy();
    }));
    // crewSize is the count of the era's posts with tyres and lollipop.
    CREW.eras.forEach((era) => {
      const count = era.roles.reduce((n, r) => n + (r.per === "wheel" ? 4 : r.per === "side" ? 2 : 1), 0);
      expect(era.crewSize).toBe(count);
    });
  });

  it("covers every playable season with one era and keeps each role inside its era (SRS §6, criterio 7.2)", () => {
    for (let year = 1950; year <= 2026; year += 1) {
      const hits = CREW.eras.filter((e) => year >= e.from && year <= e.to);
      expect(hits).toHaveLength(1);
      const kinds = kindsOf(year, { rules: { ...rulesFor(year), refuelling: false } });
      // One wheel changer until 1981, two men per wheel besides the gunner from 1982; stabilisers and wing men from 2010.
      ["stabiliser", "frontWing"].forEach((k) => expect(kinds.has(k)).toBe(year >= 2010));
      ["wheelOff", "wheelOn"].forEach((k) => expect(kinds.has(k)).toBe(year >= 1982));
      expect(kinds.has("wheelChanger")).toBe(year < 1982);
      expect(kinds.has("gunner") && kinds.has("jackFront") && kinds.has("jackRear")).toBe(true);
      // Lollipop or lights per year: the lollipop man exists exactly in lollipop years.
      const mode = releaseModeFor(year);
      expect(["lollipop", "lights"]).toContain(mode);
      expect(kinds.has("release")).toBe(mode === "lollipop");
    }
    expect(crewEraFor(1976).from).toBe(1950);
    expect(releaseModeFor(2008)).toBe("lollipop");
  });
});

describe("crewPoseAt on the engine's stop plan (§6.5 test 1)", () => {
  const plan = planFor(2024);
  const layout = crewLayoutFor(plan, { year: 2024 });
  const jackUp = stage(plan, "jackUp");
  const jackDown = stage(plan, "jackDown");
  const samples = [];
  for (let t = -1; t <= plan.stationary + 0.5; t += 0.005) samples.push(t);

  it("lifts the car only between the end of jackUp and the end of jackDown", () => {
    samples.forEach((t) => {
      const { lift } = crewPoseAt(plan, t, { year: 2024 });
      if (lift > 0) {
        expect(t).toBeGreaterThan(jackUp.start + jackUp.duration);
        expect(t).toBeLessThan(jackDown.start + jackDown.duration);
      }
    });
    const mid = stage(plan, "wheels");
    expect(crewPoseAt(plan, mid.start + mid.duration / 2, { year: 2024 }).lift).toBeCloseTo(CREW.lift.liftHeightM, 6);
  });

  it("takes each wheel off and puts it back inside its own window, and shows the new compound from its gunOn", () => {
    const corners = stage(plan, "wheels").wheels;
    corners.forEach((corner) => {
      let wentOut = false;
      samples.forEach((t) => {
        const w = crewPoseAt(plan, t, { year: 2024 }).wheels[corner.wheel];
        if (w.out > 0) {
          wentOut = true;
          expect(t).toBeGreaterThan(corner.start);
          expect(t).toBeLessThan(corner.start + corner.duration);
        }
        expect(w.fresh).toBe(t >= corner.start + corner.duration);
      });
      expect(wentOut).toBe(true);
      expect(crewPoseAt(plan, corner.start + corner.duration * CREW.wheelSwap.phases.pull, { year: 2024 }).wheels[corner.wheel].out).toBeCloseTo(CREW.wheelSwap.wheelPullM, 6);
    });
  });

  it("gives the wheel that erred a longer window, and its gunner loosens again inside the delay", () => {
    const bad = erringPlan(2024);
    const corners = stage(bad, "wheels").wheels;
    const longest = corners.reduce((a, b) => (b.duration > a.duration ? b : a));
    const others = corners.filter((c) => c !== longest);
    expect(longest.duration).toBeGreaterThan(Math.max(...others.map((c) => c.duration)));
    const badLayout = crewLayoutFor(bad, { year: 2024 });
    expect(badLayout.corners[longest.wheel].delay).toBeCloseTo(bad.mistake.delay, 9);
    const gunner = badLayout.members.find((m) => m.id === `gunner.${longest.wheel}`);
    const base = longest.start + badLayout.corners[longest.wheel].base;
    const inDelay = gunner.frames.filter((f) => f.t > base && f.t < longest.start + longest.duration);
    expect(inDelay.map((f) => f.pose)).toContain(CREW.mistake.gunner.pose);
    // The wheel is back on (out 0) only at the end of its own longer window's fit phase; fresh only at its gunOn.
    expect(crewPoseAt(bad, longest.start + longest.duration - 1e-6, { year: 2024 }).wheels[longest.wheel].fresh).toBe(false);
    expect(crewPoseAt(bad, longest.start + longest.duration, { year: 2024 }).wheels[longest.wheel].fresh).toBe(true);
  });

  it("is the same pose when jumping to an instant as when playing up to it (RNF-05)", () => {
    const state = crewStateFor(layout);
    const t1 = stage(plan, "wheels").start + 0.37;
    samples.filter((t) => t < t1).forEach((t) => crewPoseInto(state, layout, t));
    crewPoseInto(state, layout, t1);
    const jumped = crewPoseAt(plan, t1, { year: 2024 });
    expect(JSON.parse(JSON.stringify(state))).toEqual(JSON.parse(JSON.stringify(jumped)));
  });

  it("waits in the first pose before the car stops and holds the last one after the release", () => {
    const before = crewPoseAt(plan, null, { year: 2024 });
    before.members.forEach((m) => {
      const first = layout.members.find((x) => x.id === m.id).frames[0];
      expect(m.poseA).toBe(first.pose);
      expect(m.w).toBe(0);
    });
    expect(before.lift).toBe(0);
    const after = crewPoseAt(plan, plan.stationary + 5, { year: 2024 });
    expect(after.release.up).toBe(true);
    WHEELS.forEach((w) => expect(after.wheels[w].out).toBe(0));
  });
});

describe("refuelling crew and fuel-only stops (§6.5 test 1, SRS §6)", () => {
  it("mounts the refuelling crew exactly when rules.refuelling is true, season by season", () => {
    for (let year = 1950; year <= 2026; year += 1) {
      const rules = rulesFor(year);
      const kinds = kindsOf(year, { rules });
      ["refuelNozzle", "refuelHose", "extinguisher"].forEach((k) => expect(kinds.has(k)).toBe(Boolean(rules.refuelling)));
    }
    // Explicit seasons: they follow the pack / era-defaults.json rule (1982-83 too, whatever the amendment decides).
    [1981, 1982, 1983, 1984, 1993, 1994, 2005, 2009, 2010].forEach((year) => {
      expect(kindsOf(year).has("refuelNozzle")).toBe(Boolean(rulesFor(year).refuelling));
    });
    expect(kindsOf(1993).has("refuelNozzle")).toBe(false);
    expect(kindsOf(1994).has("refuelNozzle")).toBe(true);
    expect(kindsOf(2008).has("refuelNozzle")).toBe(true);
    expect(kindsOf(2009).has("refuelNozzle")).toBe(true);
    expect(kindsOf(2010).has("refuelNozzle")).toBe(false);
  });

  it("engages the nozzle during the plan's refuel stage only", () => {
    const plan = planFor(2008, { refuelLaps: 20 });
    const refuel = stage(plan, "refuel");
    expect(refuel).toBeTruthy();
    expect(crewPoseAt(plan, refuel.start + refuel.duration / 2, { year: 2008 }).refuel.engaged).toBe(true);
    expect(crewPoseAt(plan, refuel.start + refuel.duration + 0.01, { year: 2008 }).refuel.engaged).toBe(false);
    expect(crewPoseAt(plan, refuel.start - 0.01, { year: 2008 }).refuel.present).toBe(true);
  });

  it("a stop without tyre changes (2005, plan.tyres false) has no wheel guns, no wheels and no jacks", () => {
    const plan = planFor(2005, { tyres: false, refuelLaps: 20 });
    expect(plan.stages.some((s) => s.stage === "jackUp")).toBe(false);
    const layout = crewLayoutFor(plan, { year: 2005 });
    const kinds = new Set(layout.members.map((m) => m.kind));
    ["gunner", "wheelChanger", "jackFront", "jackRear"].forEach((k) => expect(kinds.has(k)).toBe(false));
    expect(kinds.has("refuelNozzle")).toBe(true);
    const mid = crewPoseAt(plan, plan.stationary / 2, { year: 2005 });
    WHEELS.forEach((w) => {
      expect(mid.wheels[w].out).toBe(0);
      expect(mid.wheels[w].spare.visible).toBe(false);
    });
    expect(mid.lift).toBe(0);
  });
});

describe("the view's events are the sound's (§6.5 test 3)", () => {
  it("crewEventsOf gives stopEvents' instants for normal, erring, refuelling and fuel-only stops", () => {
    const plans = [planFor(2024), planFor(1990), planFor(2008, { refuelLaps: 15 }), planFor(2005, { tyres: false, refuelLaps: 10 }), erringPlan(2016)];
    const years = [2024, 1990, 2008, 2005, 2016];
    plans.forEach((plan, k) => {
      const view = crewEventsOf(crewLayoutFor(plan, { year: years[k] }));
      expect(view).toEqual(stopEvents(plan));
    });
  });

  it("the engine's own stop plan (stopPlanOf shape) and the generic plan of the quick replay give the same events as stopEvents", () => {
    expect(typeof stopPlanOf).toBe("function");
    const generic = genericStopPlan({ year: 2012, stopTotal: 3.1 });
    expect(generic.stationary).toBeCloseTo(3.1, 9);
    expect(crewEventsOf(crewLayoutFor(generic, { year: 2012 }))).toEqual(generic.events);
    const refuelGeneric = genericStopPlan({ year: 2006, stopTotal: 8 });
    expect(refuelGeneric.stages.some((s) => s.stage === "refuel")).toBe(true);
  });
});

describe("pitCrewRig: capsule fallback, procedural car (§6.5 test 5)", () => {
  const emptyManifest = { ...CREW_ASSETS, figure: null, tools: [] };
  const plan = planFor(2024, { compound: "hard" });
  const wheels = stage(plan, "wheels");
  // The procedural car paints its livery on a canvas: jsdom has none (the same stub as aeroFlaps.test.js).
  let getContext;
  beforeEach(() => {
    getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {} })), set: (target, key, value) => { target[key] = value; return true; } }),
    );
  });
  afterEach(() => getContext.mockRestore());

  const setup = () => {
    const scene = new THREE.Scene();
    const object = buildCar({ year: 2024, color: "#cc0000", compound: "medium", shadows: false });
    scene.add(object);
    const rig = createPitCrewRig(scene, { manifest: emptyManifest });
    const car = { id: "a", color: "#cc0000", compound: "medium" };
    const ctx = { car, focusId: null, x: 3, z: 4, ground: 0 };
    const frame = (pose, entry = { object }) => {
      object.position.set(3, 0, 4);
      return rig.update(entry, pose, pose.stopPlan || null, ctx);
    };
    return { scene, object, rig, car, frame };
  };

  it("runs a stop with an empty crew manifest: capsules at the posts, the car lifted, wheels out and back, no errors", () => {
    const { object, rig, car, frame } = setup();
    frame({ inPit: false, heading: 0 });
    car.compound = "hard";
    const restZ = object.userData.wheels.map((w) => w.pivot.position.z);
    const lifted = [];
    const wheelOut = [];
    for (let t = 0; t <= plan.stationary; t += 0.02) {
      const crew = frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: t, stopPlan: plan });
      expect(crew).toBeTruthy();
      lifted.push(object.position.y);
      wheelOut.push(Math.max(...object.userData.wheels.map((w, k) => Math.abs(w.pivot.position.z) - Math.abs(restZ[k]))));
    }
    const crew = rig.crews.get("a");
    const layout = crewLayoutFor(plan, { year: 2024 });
    // One capsule pair (body + head) per post, plus the spare and old wheel of each corner.
    const posts = crew.children.filter((c) => c.name.startsWith("crew-"));
    expect(posts).toHaveLength(layout.members.length);
    posts.forEach((p) => expect(p.children.some((c) => c.geometry && c.geometry.type === "CapsuleGeometry")).toBe(true));
    expect(Math.max(...lifted)).toBeCloseTo(CREW.lift.liftHeightM, 3);
    expect(Math.max(...wheelOut)).toBeGreaterThan(CREW.wheelSwap.wheelPullM * 0.9);
    // Back at rest after the stop: wheels in place.
    frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: plan.stationary + 0.1, stopPlan: plan });
    object.userData.wheels.forEach((w, k) => expect(w.pivot.position.z).toBeCloseTo(restZ[k], 9));
    frame({ inPit: false, heading: 0 });
    expect(crew.visible).toBe(false);
  });

  it("services both P34 front axles in each LOD and restores the six hubs on release", () => {
    const { object, frame } = setup();
    const metrics = { wheelbaseM: 2.453, trackFrontM: 1.234, trackRearM: 1.473, wheelHubs: {}, wheelRadiusM: {} };
    object.userData.asset = { metrics };
    const lod = new THREE.LOD();
    object.add(lod);
    for (const distance of [0, 25]) {
      const level = new THREE.Group();
      const nodes = {};
      for (const key of ["fl", "fr", "rl", "rr", "ml", "mr"]) {
        const name = "wheel_" + key;
        const hub = new THREE.Object3D();
        const rear = key[0] === "r";
        const radius = rear ? 0.3275 : 0.2025;
        const track = rear ? metrics.trackRearM : metrics.trackFrontM;
        hub.position.set((key[1] === "l" ? -1 : 1) * track / 2, radius, rear ? 0 : key[0] === "m" ? -1.993 : -metrics.wheelbaseM);
        metrics.wheelHubs[name] = hub.position.toArray();
        metrics.wheelRadiusM[name] = radius;
        nodes[name] = hub;
        level.add(hub);
      }
      level.userData.wheelNodes = nodes;
      lod.addLevel(level, distance);
    }
    expect(carGeometryOf(object).tandem.x).toBeCloseTo(1.993 - 2.453 / 2, 6);
    let maxTravel = 0;
    for (let t = wheels.start; t < plan.stationary; t += 0.025) {
      frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: t, stopPlan: plan });
      for (const level of lod.levels) {
        const hubs = level.object.userData.wheelNodes;
        expect(hubs.wheel_ml.position.x).toBeCloseTo(hubs.wheel_fl.position.x, 8);
        expect(hubs.wheel_mr.position.x).toBeCloseTo(hubs.wheel_fr.position.x, 8);
        maxTravel = Math.max(maxTravel, hubs.wheel_mr.position.x - metrics.trackFrontM / 2);
      }
    }
    expect(maxTravel).toBeGreaterThan(0.1);
    frame({ inPit: false, heading: 0 });
    for (const level of lod.levels) {
      for (const [name, node] of Object.entries(level.object.userData.wheelNodes)) {
        expect(node.position.toArray()).toEqual(metrics.wheelHubs[name]);
      }
    }
  });

  it("shares the capsule geometry between every post and every team (RNF-02)", () => {
    const { frame } = setup();
    frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: wheels.start, stopPlan: plan });
    const scene2 = new THREE.Scene();
    const rig2 = createPitCrewRig(scene2, { manifest: emptyManifest });
    const crew2 = rig2.update({}, { inPit: true, stopped: true, heading: 0, stopT: 0.1, stopPlan: plan }, plan, { car: { id: "b", color: "#0000cc" }, focusId: null, x: 0, z: 0, ground: 0 });
    const geomsOf = (group) => new Set(group.children.flatMap((c) => c.children).filter((m) => m.geometry && m.geometry.type === "CapsuleGeometry").map((m) => m.geometry));
    expect(geomsOf(crew2).size).toBe(1);
  });

  it("shows the old compound until the last gun is on and the new one after (procedural car)", () => {
    const { object, car, frame } = setup();
    const shown = [];
    const original = object.userData.setCompound;
    object.userData.setCompound = (c) => {
      shown.push(c);
      original(c);
    };
    frame({ inPit: false, heading: 0 });
    car.compound = "hard";
    const lastGunOn = Math.max(...wheels.wheels.map((c) => c.start + c.duration));
    frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: lastGunOn - 0.01, stopPlan: plan });
    expect(shown[shown.length - 1]).toBe("medium");
    frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: lastGunOn + 0.001, stopPlan: plan });
    expect(shown[shown.length - 1]).toBe("hard");
  });

  it("a stop-go of the step race (pitPhase, no plan) gets no crew work: no guns, no jacks, the car stays down", () => {
    const { object, rig, frame } = setup();
    for (let t = 0; t <= 5; t += 0.25) frame({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: t, stopTotal: 5 });
    expect(object.position.y).toBe(0);
    const names = rig.crews.get("a").children.map((c) => c.name);
    expect(names.some((n) => n.startsWith("crew-gunner"))).toBe(false);
    expect(names.some((n) => n.startsWith("crew-jack"))).toBe(false);
  });

  it("holds the old compound from the moment the live race fits the new one (before the pit entry) until the last gun is on (07/12/2026)", () => {
    // The order of the live race: race.js applyPitStop sets car.compound and the worker sends car.stopPlan in the same
    // tick, at the engine's pit entry - while the race clock still draws the car on the track; Race3D repaints the car
    // as soon as car.compound changes (entry.compound).
    const { object, car, frame } = setup();
    const shown = [];
    const original = object.userData.setCompound;
    object.userData.setCompound = (c) => {
      shown.push(c);
      original(c);
    };
    const entry = { object, compound: "medium" };
    const race3d = (pose) => {
      if (entry.compound !== car.compound) {
        object.userData.setCompound(car.compound);
        entry.compound = car.compound;
      }
      return frame(pose, entry);
    };
    race3d({ inPit: false, heading: 0 });
    car.compound = "hard";
    car.stopPlan = plan;
    race3d({ inPit: false, heading: 0 });
    expect(shown[shown.length - 1]).toBe("medium");
    race3d({ inPit: true, pitPhase: "ENTRY_ROAD", heading: 0, stopPlan: plan });
    expect(shown[shown.length - 1]).toBe("medium");
    const lastGunOn = Math.max(...wheels.wheels.map((c) => c.start + c.duration));
    race3d({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: lastGunOn - 0.01, stopPlan: plan });
    expect(shown[shown.length - 1]).toBe("medium");
    race3d({ inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: lastGunOn + 0.01, stopPlan: plan });
    expect(shown[shown.length - 1]).toBe("hard");
    // The live car leaves the lane before the drawn one: still the new tyres, and after the exit too.
    car.stopPlan = null;
    race3d({ inPit: true, pitPhase: "EXIT_ROAD", heading: 0 });
    race3d({ inPit: false, heading: 0 });
    expect(shown[shown.length - 1]).toBe("hard");
  });

  it("a view that jumps past the box (RELEASE / EXIT_ROAD) shows the new compound without seeing the stop (RNF-05)", () => {
    const { object, car, frame } = setup();
    const entry = { object, compound: "medium" };
    frame({ inPit: false, heading: 0 }, entry);
    car.compound = "hard";
    car.stopPlan = plan;
    frame({ inPit: true, pitPhase: "BOX_APPROACH", heading: 0, v: 30 }, entry);
    const shown = [];
    object.userData.setCompound = (c) => shown.push(c);
    frame({ inPit: true, pitPhase: "EXIT_ROAD", heading: 0 }, entry);
    expect(shown[shown.length - 1]).toBe("hard");
  });

  it("waits at the box on the pit lane's path (laneS + braking distance), not on a straight line from the car", () => {
    const { rig, car } = setup();
    // A lane bending left: the straight-line estimate along the car's heading would land off the lane.
    const path = Array.from({ length: 41 }, (_, k) => ({ x: k * 5, y: k < 20 ? 0 : (k - 20) * 1.5 }));
    const circuit = { pit: { path } };
    const v = 15;
    const laneS = 60;
    const crew = rig.update({}, { inPit: true, pitPhase: "BOX_APPROACH", heading: 0, x: laneS, y: 0, v, laneS, stopPlan: plan }, plan, { car, x: laneS, z: 0, ground: 0, circuit });
    expect(crew.visible).toBe(true);
    const box = laneS + (v * v) / (2 * 12);
    const along = [0];
    for (let k = 1; k < path.length; k += 1) along.push(along[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
    const k = along.findIndex((a) => a > box) - 1;
    const f = (box - along[k]) / (along[k + 1] - along[k]);
    const want = { x: path[k].x + (path[k + 1].x - path[k].x) * f, y: path[k].y + (path[k + 1].y - path[k].y) * f };
    expect(Math.hypot(crew.position.x - want.x, crew.position.z - want.y)).toBeLessThan(0.5);
  });

  it("the new wheel waits in its fitter's hands and the old one leaves in its remover's, never lying by the box", () => {
    const layout = crewLayoutFor(plan, { year: 2024 });
    const state = crewStateFor(layout);
    const g = layout.geometry;
    const memberOf = (kind, wheel) => state.members.find((m) => m.kind === kind && m.wheel === wheel);
    const at = (slot, wheel) => ({ x: (wheel[0] === "f" ? g.frontX : g.rearX) + slot.dx, z: (wheel[1] === "l" ? -1 : 1) * (g.trackHalf + slot.out), y: slot.y });
    crewPoseInto(state, layout, null);
    WHEELS.forEach((wheel) => {
      const ws = state.wheels[wheel];
      expect(ws.spare.visible).toBe(true);
      expect(ws.old.visible).toBe(false);
      const fitter = memberOf("wheelOn", wheel);
      const p = at(ws.spare, wheel);
      expect(Math.hypot(p.x - fitter.x, p.z - fitter.z)).toBeLessThan(CREW.wheelSwap.holdM + 0.05);
      expect(p.y).toBeGreaterThan(g.wheelRadius);
    });
    // After the release (and while the crew lingers, stopT = Infinity) each old wheel is with the man who took it off.
    [plan.stationary + 0.01, Infinity].forEach((t) => {
      crewPoseInto(state, layout, t);
      WHEELS.forEach((wheel) => {
        const ws = state.wheels[wheel];
        expect(ws.spare.visible).toBe(false);
        expect(ws.old.visible).toBe(true);
        const remover = memberOf("wheelOff", wheel);
        const p = at(ws.old, wheel);
        expect(Math.hypot(p.x - remover.x, p.z - remover.z)).toBeLessThan(CREW.wheelSwap.holdM + 0.05);
      });
    });
  });

  it("keeps every post apart and clear of the car at every instant of the stop (no pile of figures), 1976-2026", () => {
    const MIN_APART = 0.5;
    [1976, 1983, 1990, 1995, 2005, 2012, 2024, 2026].flatMap((year) => [null, "change"].map((wing) => [year, wing])).forEach(([year, wing]) => {
      const object = buildCar({ year, shadows: false });
      const geometry = carGeometryOf(object);
      const body = new THREE.Box3().setFromObject(object);
      const p = planFor(year, { refuelLaps: rulesFor(year).refuelling ? 10 : 0, wing });
      const layout = crewLayoutFor(p, { year, geometry });
      const state = crewStateFor(layout);
      const instants = [null];
      for (let t = 0; t <= p.stationary + 0.5; t += 0.05) instants.push(t);
      instants.push(Infinity);
      instants.forEach((t) => {
        crewPoseInto(state, layout, t);
        const m = state.members;
        for (let i = 0; i < m.length; i += 1) {
          for (let j = i + 1; j < m.length; j += 1) {
            const d = Math.hypot(m[i].x - m[j].x, m[i].z - m[j].z);
            if (d < MIN_APART) throw new Error(`${year} ${wing} t=${t}: ${m[i].id} and ${m[j].id} ${d.toFixed(2)} m apart`);
          }
          // Nobody stands inside the car's footprint (between its wheels' outer faces and its nose and tail).
          const inside = m[i].x > body.min.x && m[i].x < body.max.x && Math.abs(m[i].z) < geometry.trackHalf;
          if (inside) throw new Error(`${year} ${wing} t=${t}: ${m[i].id} inside the car at ${m[i].x.toFixed(2)}, ${m[i].z.toFixed(2)}`);
        }
      });
    });
  });

  it("the quick replay (no plan, only stopLeft) gets the generic plan of the era stretched to the stop", () => {
    const { object, frame } = setup();
    const restY = 0;
    let maxLift = 0;
    for (let left = 2.4; left >= 0; left -= 0.02) {
      frame({ inPit: true, stopped: true, heading: 0, stopLeft: left });
      maxLift = Math.max(maxLift, object.position.y - restY);
    }
    expect(maxLift).toBeGreaterThan(0);
  });
});

/**
 * HUD-PIT HP-5, the user's complaint of 07/12/2026 (Albert Park 2012, Ferrari, onboard "Cabina alta": the screen went
 * red with mechanics inside the car and in the camera). RF-SIM-12, RF-STF-07, RF-3D-04, RNF-07; SRS §6 (by era).
 * Every pose of every post, by forward kinematics on the nominal skeleton of tools/assets/pit_crew_poses.py
 * (NOMINAL_JOINTS: the figure the build measures is the same 1,78 m adult), against the car of each era.
 */
describe("no mechanic inside the car or the onboard camera (07/12/2026)", () => {
  const JOINTS = {
    root: [0, 0, 0], pelvis: [0, 0.98, 0], spine: [0, 1.08, 0], chest: [0, 1.3, 0], head: [0, 1.5, 0],
    "upperArm.L": [-0.19, 1.43, 0], "upperArm.R": [0.19, 1.43, 0], "foreArm.L": [-0.22, 1.13, 0], "foreArm.R": [0.22, 1.13, 0],
    "hand.L": [-0.24, 0.86, 0], "hand.R": [0.24, 0.86, 0], "thigh.L": [-0.1, 0.93, 0], "thigh.R": [0.1, 0.93, 0], "shin.L": [-0.1, 0.5, 0], "shin.R": [0.1, 0.5, 0],
  };
  const TAILS = { head: [0, 1.78, 0], "hand.L": [-0.25, 0.68, 0], "hand.R": [0.25, 0.68, 0], "shin.L": [-0.1, 0.08, 0], "shin.R": [0.1, 0.08, 0] };
  const PARENT = { root: null, pelvis: "root", spine: "pelvis", chest: "spine", head: "chest", "upperArm.L": "chest", "upperArm.R": "chest", "foreArm.L": "upperArm.L", "foreArm.R": "upperArm.R", "hand.L": "foreArm.L", "hand.R": "foreArm.R", "thigh.L": "pelvis", "thigh.R": "pelvis", "shin.L": "thigh.L", "shin.R": "thigh.R" };
  const C = CREW.clearance;
  const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  /** Bone heads and tails of `pose` (figure frame: X right, Y up, Z back), root at the origin. */
  const pointsOf = (pose) => {
    const world = {};
    const head = {};
    const out = [];
    BONES.forEach((bone) => {
      const q = new THREE.Quaternion().fromArray((pose && pose.bones[bone]) || [0, 0, 0, 1]);
      const parent = PARENT[bone];
      if (!parent) {
        world[bone] = q;
        head[bone] = v3(JOINTS[bone]);
      } else {
        head[bone] = head[parent].clone().add(v3(JOINTS[bone]).sub(v3(JOINTS[parent])).applyQuaternion(world[parent]));
        world[bone] = world[parent].clone().multiply(q);
      }
      out.push({ bone, p: head[bone] });
      if (TAILS[bone]) out.push({ bone, p: head[bone].clone().add(v3(TAILS[bone]).sub(v3(JOINTS[bone])).applyQuaternion(world[bone])) });
    });
    return out;
  };
  /** Signed distance (xz) from a point to an axis-aligned box [x0, x1] × [-half, half] (negative inside). */
  const outside = (x, z, x0, x1, half) => {
    const dx = Math.max(x0 - x, x - x1);
    const dz = Math.abs(z) - half;
    return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
  };
  let getContext;
  beforeEach(() => {
    getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {} })), set: (target, key, value) => { target[key] = value; return true; } }),
    );
  });
  afterEach(() => getContext.mockRestore());

  it("keeps every body, hand and the onboard cameras clear at every instant of the stop, 1976-2026 (era footprint)", () => {
    const cameraList = CAMERAS.onboard.filter((c) => c.mount.anchor === "head");
    [1976, 1988, 1995, 2005, 2009, 2012, 2017, 2024, 2026].forEach((year) => {
      const object = buildCar({ year, shadows: false });
      const geometry = carGeometryOf(object);
      const body = new THREE.Box3().setFromObject(object);
      const head = object.userData.spec.head || [0.1, 0.72];
      const cams = cameraList.map((c) => ({ id: c.id, x: head[0] + c.mount.ahead, y: head[1] + c.mount.up }));
      const p = planFor(year, { refuelLaps: rulesFor(year).refuelling ? 10 : 0, wing: year >= 2010 ? "change" : null });
      [1, -1].forEach((garageSide) => {
        const layout = crewLayoutFor(p, { year, geometry, garageSide });
        const state = crewStateFor(layout);
        const instants = [null];
        for (let t = 0; t <= p.stationary + 0.5; t += 0.05) instants.push(t);
        instants.forEach((t) => {
          crewPoseInto(state, layout, t);
          state.members.forEach((m) => {
            const table = CREW.poses[m.kind] || {};
            const pose = table[m.w > 0.5 ? m.poseB : m.poseA] || null;
            const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 - m.yaw);
            pointsOf(pose).forEach(({ bone, p: local }) => {
              const w = local.clone().applyQuaternion(turn).add(new THREE.Vector3(m.x, m.rootY, m.z));
              const where = `${year} t=${t} ${m.id} ${bone}`;
              cams.forEach((cam) => {
                const d = Math.hypot(w.x - cam.x, w.y - cam.y, w.z);
                if (d < C.cameraClearM) throw new Error(`${where}: ${d.toFixed(2)} m from the onboard camera ${cam.id}`);
              });
              if (bone.startsWith("hand") || bone.startsWith("foreArm")) {
                const gap = outside(w.x, w.z, geometry.rearX, geometry.frontX, geometry.trackHalf - C.coreInsetM) - C.handRadiusM;
                if (gap < 0) throw new Error(`${where}: hand ${gap.toFixed(2)} m inside the monocoque`);
              } else {
                // Over the wheels and over the front wing there is only air: who leans above them is not inside the car.
                const bodyHalf = geometry.trackHalf - C.coreInsetM;
                const radius = bone.startsWith("shin") ? C.handRadiusM : C.bodyRadiusM;
                const overWheels = w.y > geometry.wheelRadius * 2 + radius && Math.abs(w.z) > bodyHalf + radius;
                const overWing = w.y > geometry.wheelRadius * 1.5 + radius && w.x > geometry.frontX + geometry.wheelRadius && Math.abs(w.z) > 0.3;
                const gap = outside(w.x, w.z, body.min.x, body.max.x, body.max.z) - radius;
                if (gap < 0 && !overWheels && !overWing && w.y < body.max.y + radius) throw new Error(`${where}: ${gap.toFixed(2)} m inside the car`);
              }
            });
          });
        });
      });
    });
  });

  it("lays the crew of a GLB car out on its measured wheelbase and track, not on its wheel proxies at the origin", () => {
    const proxies = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"].map((name) => ({ name, pivot: new THREE.Object3D(), spin: new THREE.Object3D(), radius: 0.33 }));
    const asset = { id: "2012-ferrari", metrics: { wheelbaseM: 3.42, trackFrontM: 1.46, trackRearM: 1.41, wheelRadiusM: { wheel_fl: 0.33, wheel_fr: 0.33, wheel_rl: 0.34, wheel_rr: 0.34 } } };
    const object = { userData: { asset, wheels: proxies, spec: { front: 1.71, rear: -1.71 } } };
    expect(carGeometryOf(object)).toEqual({ frontX: 1.71, rearX: -1.71, trackHalf: 0.73, wheelRadius: 0.34 });
    // Without metrics, proxies with no wheelbase fall back to the spec's axles (and the defaults for the rest).
    expect(carGeometryOf({ userData: { wheels: proxies, spec: { front: 1.6, rear: -1.6 } } })).toEqual({ frontX: 1.6, rearX: -1.6 });
    const layout = crewLayoutFor(planFor(2012), { year: 2012, geometry: carGeometryOf(object) });
    layout.members.filter((m) => m.wheel).forEach((m) => expect(Math.abs(m.z)).toBeGreaterThan(0.73 + 0.5));
  });

  it("walks the crew back to the garage after the release and leaves no wheel in the lane", () => {
    const plan = planFor(2024);
    const layout = crewLayoutFor(plan, { year: 2024, garageSide: 1 });
    const state = crewStateFor(layout);
    crewPoseInto(state, layout, Infinity);
    const before = state.members.map((m) => m.z);
    const oldOut = WHEELS.map((w) => state.wheels[w].old.out);
    retreatInto(state, 1, 1);
    state.members.forEach((m, k) => expect(m.z - before[k]).toBeCloseTo(CREW.retreat.walkM, 6));
    // Each old wheel goes with the man carrying it (towards the garage: out on the right, in on the left).
    WHEELS.forEach((w, k) => expect(state.wheels[w].old.out - oldOut[k]).toBeCloseTo((w[1] === "l" ? -1 : 1) * CREW.retreat.walkM, 6));
  });

  it("mounts the refuelling crew on the garage side of the lane, whichever side that is", () => {
    const plan = planFor(2005, { refuelLaps: 10 });
    [1, -1].forEach((garageSide) => {
      const layout = crewLayoutFor(plan, { year: 2005, garageSide });
      ["refuelNozzle", "refuelHose", "extinguisher"].forEach((kind) => expect(Math.sign(layout.members.find((m) => m.kind === kind).z)).toBe(garageSide));
    });
  });
});

describe("RF-3D-06, criterion 7.2 · the crew's credit", () => {
  it("shows author, licence and that the model is modified", () => {
    const markup = renderToStaticMarkup(<CrewCredit />);
    ["Miopass", "MakeHuman", "CC-BY-4.0", "sketchfab.com"].forEach((text) => expect(markup).toContain(text));
  });
});
