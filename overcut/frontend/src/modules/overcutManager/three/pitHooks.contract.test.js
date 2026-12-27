/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 2): the two hooks three/Race3D.js delegates to keep today's
 * behaviour - pitLanePose (the sideways offset, into the pit lane too; HP-4 fills it) and pitCrewRig.update (the
 * capsule crew around a stopped car or waiting for the car on air; HP-5 fills it). RF-SIM-12, RF-3D-02, RNF-02.
 */

import fs from "fs";
import path from "path";
import * as THREE from "three";
import { pitLanePose } from "./pitLanePose";
import { createPitCrewRig } from "./pitCrewRig";

describe("pitLanePose (HP-0: Race3D's inline easing, unchanged)", () => {
  it("eases towards the racing target on the road and towards 0 in the pit lane or parked", () => {
    const entry = { lateral: 2 };
    expect(pitLanePose(entry, {}, { target: 4, blend: 0.5 })).toBeCloseTo(3, 12);
    expect(entry.lateral).toBeCloseTo(3, 12);
    expect(pitLanePose(entry, { inPit: true }, { target: 4, blend: 0.5 })).toBeCloseTo(1.5, 12);
    expect(pitLanePose(entry, { parked: true }, { target: 4, blend: 1 })).toBe(0);
  });
});

describe("pitCrewRig.update (HP-0: the capsule crew of before)", () => {
  const car = { id: "a", color: "#cc0000" };
  it("builds one crew for a car stopped in its box, places it on the car and hides it once it leaves", () => {
    const scene = new THREE.Scene();
    const rig = createPitCrewRig(scene);
    expect(rig.update({}, { stopped: false, inPit: false, heading: 0 }, null, { car, focusId: null, x: 0, z: 0, ground: 0 })).toBeNull();
    const crew = rig.update({}, { stopped: true, inPit: true, heading: 1 }, null, { car, focusId: null, x: 5, z: 7, ground: 0.2 });
    expect(crew).toBeTruthy();
    expect(scene.children).toContain(crew);
    expect(crew.userData.owner).toBe("crew");
    // HUD-PIT HP-5 filled the module: one post per crew role of the era (three/pitCrew.js; capsules without the crew
    // GLB), no longer HP-0's dozen fixed capsules (24 meshes).
    expect(crew.children.filter((child) => child.name.startsWith("crew-")).length).toBeGreaterThan(0);
    expect([crew.position.x, crew.position.y, crew.position.z]).toEqual([5, 0.2, 7]);
    expect(crew.rotation.y).toBeCloseTo(-1, 12);
    rig.update({}, { stopped: false, inPit: false, heading: 0 }, null, { car, focusId: null, x: 0, z: 0, ground: 0 });
    expect(crew.visible).toBe(false);
    // The same crew comes back for the next stop (built once per car).
    expect(rig.update({}, { stopped: true, heading: 0 }, null, { car, focusId: null, x: 0, z: 0, ground: 0 })).toBe(crew);
    expect(rig.crews.size).toBe(1);
    // Never in the garage.
    rig.update({}, { stopped: true, garage: true, heading: 0 }, null, { car, focusId: null, x: 0, z: 0, ground: 0 });
    expect(crew.visible).toBe(false);
  });

  it("Race3D.js calls both hooks and no longer builds a crew of its own", () => {
    const source = fs.readFileSync(path.join(__dirname, "Race3D.js"), "utf8");
    expect(source).toMatch(/pitLanePose\(entry, pose, \{ target: lateralTarget\.get\(car\.id\) \?\? 0, blend: Math\.min\(1, smooth\(1\.6\)\), atlas: state\.circuit\?\.pit\?\.atlas \}\)/);
    expect(source).toMatch(/state\.pitCrew\.update\(entry, pose, pose\.stopPlan \?\? car\.stopPlan \?\? null, \{ car, focusId, x, z, ground, circuit: state\.circuit \}\)/);
    expect(source).not.toMatch(/const buildCrew/);
    expect(source).not.toMatch(/entry\.lateral \+=/);
  });
});
