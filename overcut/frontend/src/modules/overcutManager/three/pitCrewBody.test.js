/**
 * The pit crew at work (docs/manager/HUD-PIT.md §11): bodies, hands, tools, loose wheels, the nose change and the place.
 * RF-SIM-12, RF-STF-07, RF-SIM-04, RF-DEV-08, RF-3D-02, RNF-02, RNF-05, RNF-07; SRS §6 (nothing outside its era).
 */
import * as THREE from "three";
import CREW from "../data/balance/pit-crew.json";
import ASSETS from "../data/pit-crew-assets.json";
import { rulesFor } from "../engine/rules";
import { planStop } from "../engine/sim/pitStop";
import { createStream } from "../../overcutTrayectoria/engine/rng";
import { buildCar } from "./carModel";
import { crewLayoutFor, crewPoseInto, crewStateFor } from "./pitCrew";
import { createBodySolver, createGrip, FIGURE_BONES, POSES } from "./pitCrewBody";
import { boxMarks, createHoses, createPitBox } from "./pitBox";
import { createPitCrewRig, carGeometryOf } from "./pitCrewRig";
import { teamKitOf } from "./crewLook";
import { gripsInto, poseTool, surveyCar, toolsOf } from "./pitCrewWork";

const { joints, hands } = ASSETS.figure;
const V = (a) => new THREE.Vector3().fromArray(a);
const PARENT = { root: null, pelvis: "root", spine: "pelvis", chest: "spine", head: "chest", "upperArm.L": "chest", "upperArm.R": "chest", "foreArm.L": "upperArm.L", "foreArm.R": "upperArm.R", "hand.L": "foreArm.L", "hand.R": "foreArm.R", "thigh.L": "pelvis", "thigh.R": "pelvis", "shin.L": "thigh.L", "shin.R": "thigh.R" };
/** Where the solved figure has a hand's grip or a shin's end, in the member's frame. */
const reach = (solved, rootY, bone, local) => {
  const chain = [];
  for (let b = bone; b; b = PARENT[b]) chain.unshift(b);
  const at = new THREE.Vector3(0, rootY, 0);
  const turn = new THREE.Quaternion();
  chain.forEach((b) => {
    const from = PARENT[b] ? V(joints[PARENT[b]].head) : new THREE.Vector3();
    at.add(V(joints[b].head).sub(from).applyQuaternion(turn));
    turn.multiply(solved[b]);
  });
  return at.add(local.clone().applyQuaternion(turn));
};
const planFor = (year, wing = null) => {
  const plan = planStop({ rules: rulesFor(year), crew: 60, tyres: true, refuelLaps: rulesFor(year).refuelling ? 12 : 0, wing, stream: createStream(`body-${year}`) });
  return { ...plan, tyres: true, wing, compound: "hard", wheels: plan.stages.find((s) => s.stage === "wheels")?.wheels || [] };
};
const canvas = () => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
  new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {}, width: 10 })), set: (target, key, value) => { target[key] = value; return true; } }));

describe("bodies (RF-3D-02, RNF-05)", () => {
  it("puts both hands on what they hold and leaves the feet of the pose where they were", () => {
    const solver = createBodySolver({ joints, hands });
    const pose = POSES.wheelOn.fit;
    const still = { a: pose, b: pose, w: 0, ax: 0, az: 0, bx: 0, bz: 0, walk: 0, wx: 0, wz: -1 };
    solver.solve({ ...still, grips: null });
    const feet = ["L", "R"].map((s) => reach(solver.q, solver.rootY(), `shin.${s}`, V(joints[`shin.${s}`].tail).sub(V(joints[`shin.${s}`].head))));
    const grips = [createGrip(), createGrip()];
    [[-0.3, 0.42, -0.5], [0.3, 0.42, -0.5]].forEach((at, k) => {
      grips[k].on = 1;
      grips[k].at.fromArray(at);
      grips[k].axis.set(0, 1, 0);
      grips[k].palm.set(k ? -1 : 1, 0, 0);
    });
    solver.solve({ ...still, grips });
    ["L", "R"].forEach((s, k) => {
      expect(reach(solver.q, solver.rootY(), `hand.${s}`, V(hands[s].grip)).distanceTo(grips[k].at)).toBeLessThan(0.03);
      expect(reach(solver.q, solver.rootY(), `shin.${s}`, V(joints[`shin.${s}`].tail).sub(V(joints[`shin.${s}`].head))).distanceTo(feet[k])).toBeLessThan(0.03);
    });
    FIGURE_BONES.forEach((bone) => expect(solver.q[bone].length()).toBeCloseTo(1, 4));
  });

  it("keeps the hands within reach of their tool, wheel or nose through whole stops of every era", () => {
    const spy = canvas();
    const solver = createBodySolver({ joints, hands });
    [[1976, null], [1990, null], [2005, null], [2024, null], [2024, "change"]].forEach(([year, wing]) => {
      const object = buildCar({ year, shadows: false });
      const geometry = { ...CREW.defaultGeometry, ...carGeometryOf(object) };
      const survey = surveyCar(object, geometry, 1);
      const plan = planFor(year, wing);
      const layout = crewLayoutFor(plan, { year, geometry, garageSide: 1 });
      const state = crewStateFor(layout);
      const tools = layout.members.map((m) => toolsOf(m.kind, layout).map((t) => ({ ...t, object: {}, pos: new THREE.Vector3(), rot: new THREE.Quaternion(), lever: 0 })));
      const grips = [createGrip(), createGrip()];
      const missed = [];
      let held = 0;
      for (let t = 0; t < plan.stationary; t += plan.stationary / 40) {
        crewPoseInto(state, layout, t);
        const car = { survey, lift: state.lift, out: { fl: 0, fr: 0, rl: 0, rr: 0 } };
        state.members.forEach((m, k) => {
          if (!tools[k].length || (m.w > 0.02 && m.w < 0.98)) return;
          tools[k].forEach((tool) => poseTool(tool, m, car));
          const a = POSES[m.kind][m.poseA];
          const b = POSES[m.kind][m.poseB] || a;
          solver.solve({ a, b, w: m.w, ax: 0, az: 0, bx: 0, bz: 0, walk: 0, wx: 0, wz: -1, grips: gripsInto(grips, m, tools[k], car, { wheelAt: () => 0, wingAt: () => false, hose: null }) });
          ["L", "R"].forEach((s, i) => {
            if (grips[i].on < 0.98) return;
            held += 1;
            const miss = reach(solver.q, solver.rootY(), `hand.${s}`, V(hands[s].grip)).distanceTo(grips[i].at);
            if (miss > 0.06) missed.push(`${year} ${m.id} ${m.poseA}>${m.poseB} ${s} ${miss.toFixed(2)}`);
          });
        });
      }
      expect(held).toBeGreaterThan(100);
      expect([...new Set(missed)]).toEqual([]);
    });
    spy.mockRestore();
  });
});

describe("the place, by era (SRS §6, RF-SIM-12, RF-SIM-04)", () => {
  let spy;
  beforeEach(() => { spy = canvas(); });
  afterEach(() => spy.mockRestore());
  const boxOf = (year, extra = {}) => {
    const layout = crewLayoutFor(planFor(year, extra.wing || null), { year, garageSide: extra.side || 1, team: extra.team });
    const asked = [];
    const tool = (id) => {
      asked.push(id);
      return new THREE.Group();
    };
    const box = createPitBox({ layout, geometry: layout.geometry, brand: teamKitOf({ color: "#c81e1e", teamName: "Prueba" }), tool, guns: {}, nozzle: null, hoseHands: null, own: false });
    return { box, asked, layout };
  };

  it("marks nothing until 1981, tapes the floor until 2009 and paints it after", () => {
    const g = CREW.defaultGeometry;
    expect(boxMarks(1978, g)).toBeNull();
    const taped = boxMarks(1995, g).geometry.attributes.position.count;
    expect(boxMarks(2020, g).geometry.attributes.position.count).toBeGreaterThan(taped);
    // Every mark faces up.
    const { position } = boxMarks(2020, g).geometry.attributes;
    for (let k = 0; k < position.count; k += 3) {
      const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(position, k + i));
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
    }
  });

  it("has air bottles before the booms, a rig only in years with refuelling and a stand for the new nose only when it is changed", () => {
    expect(boxOf(1985).box.group.getObjectByName("box-gantry")).toBeUndefined();
    expect(boxOf(1985).asked).toContain("airBottles");
    expect(boxOf(2005).box.group.getObjectByName("box-gantry")).toBeTruthy();
    [1978, 1985, 1983, 1993, 1994, 2009, 2010, 2024].forEach((year) => {
      const { asked } = boxOf(year);
      expect(asked.some((id) => id === "fuelRig" || id === "fuelKeg")).toBe(Boolean(rulesFor(year).refuelling));
      expect(asked).not.toContain("noseStand");
    });
    expect(boxOf(2005).asked).toContain("fuelRig");
    expect(boxOf(2024, { wing: "change" }).asked).toContain("noseStand");
  });

  it("stands on the garage side, whichever that is", () => {
    [1, -1].forEach((side) => {
      const bounds = new THREE.Box3().setFromObject(boxOf(2024, { side }).box.group.getObjectByName("box-gantry"));
      expect(side > 0 ? bounds.max.z : -bounds.min.z).toBeGreaterThan(CREW.box.gantry.postM - 0.1);
      expect(side > 0 ? -bounds.min.z : bounds.max.z).toBeLessThan(CREW.box.gantry.postM);
    });
  });

  it("bends a hose from end to end, above the ground, in the same buffers", () => {
    const hoses = createHoses([{ radius: 0.02, segments: 12, sides: 6, color: "#000000" }]);
    const array = hoses.mesh.geometry.attributes.position.array;
    hoses.set(0, [new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, -1, 1), new THREE.Vector3(0, 0.5, 2)]);
    hoses.commit();
    expect(hoses.mesh.geometry.attributes.position.array).toBe(array);
    expect(array.some(Number.isNaN)).toBe(false);
    const box = new THREE.Box3().setFromBufferAttribute(hoses.mesh.geometry.attributes.position);
    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(box.max.y).toBeCloseTo(2, 1);
    expect(box.max.z).toBeCloseTo(2, 1);
  });
});

describe("the car's own wheels and nose (RF-SIM-12, RF-DEV-08)", () => {
  let spy;
  beforeEach(() => { spy = canvas(); });
  afterEach(() => spy.mockRestore());

  it("takes the damaged nose off, leaves the car without one, fits a whole one and gives everything back", () => {
    const plan = planFor(2024, "change");
    const wing = plan.stages.find((s) => s.stage === "wing");
    const scene = new THREE.Scene();
    const object = buildCar({ year: 2024, shadows: false, compound: "medium" });
    scene.add(object);
    const looks = [];
    object.userData.setDamage = (look) => looks.push(look);
    const rig = createPitCrewRig(scene, { manifest: { ...ASSETS, figure: null, tools: [] } });
    const car = { id: "w", color: "#c81e1e", compound: "hard" };
    const broken = { key: "broken" };
    const entry = { object, compound: "hard", damageLook: broken };
    const frame = (t) => {
      object.position.set(0, 0, 0);
      return rig.update(entry, { inPit: true, stopped: true, pitPhase: "STATIONARY", heading: 0, stopT: t, stopPlan: plan }, plan, { car, x: 0, z: 0, ground: 0 });
    };
    const node = object.userData.frontWingNode;
    const { offAt, onAt } = CREW.wingSwap;
    frame(0.01);
    expect(node.visible).toBe(true);
    // The copies were taken with the car's damage and without it, and the car kept its own look.
    expect(looks[looks.length - 1]).toBe(broken);
    frame(wing.start + wing.duration * (offAt + onAt) / 2);
    expect(node.visible).toBe(false);
    frame(wing.start + wing.duration * (onAt + 0.02));
    expect(node.visible).toBe(true);
    expect(looks[looks.length - 1]).not.toBe(broken);
    frame(wing.start + wing.duration * 0.01);
    expect(looks[looks.length - 1]).toBe(broken);
    rig.update(entry, { inPit: false, heading: 0 }, null, { car, x: 80, z: 0, ground: 0 });
    expect(node.visible).toBe(true);
    object.userData.wheels.forEach((w) => expect(w.pivot.visible).toBe(true));
  });
});
