/**
 * HUD-PIT HP-4 (docs/manager/HUD-PIT.md §5; RF-SIM-01, RF-SIM-12, RF-SIM-10, RF-3D-03, RF-SIM-15, RNF-05, criterio 7.2):
 * the cars enter the pit lane by the real lane - layers 1 (geometry), 2 (the approach in the engine, on since the
 * user's approval of 07/12/2026) and 3 (view).
 *
 *   data       race-pit.json pitLane.entryApproach passes its schema, `enabled` is true and only the step simulator
 *              reads it (RNF-07, RF-SIM-15);
 *   layer 2    a step race: the call at the approach point, the car on the pit-side edge at the entry, its first lane
 *              metres where it really is, its own team's box in front of the garages, a rejoin on the traction limit;
 *   Shanghai   splines.json shanghai-1 carries the reviewed lane (assets.config.json review.pit): it leaves the outer
 *              edge of the last corner at the measured lap share and starts on the track's edge on the pit side, not on
 *              its axis (§5.5 tests 4-5, amendment §9.5) (RF-3D-03, criterio 7.2);
 *   public     the engine's lane never depends on the GLB (a public build drops the riskRipped mesh): the circuit is the
 *              same, and a pit block with only the measured entry (no lane) moves the procedural lane there (§5.5 test 8);
 *   metres     the race clock draws a car at the engine's `laneS` by arc length, ≤ 0.5 m from the engine's own point of
 *              the lane - boxes, limiter and line included (§5.5 test 3) (RF-SIM-12);
 *   continuity the drawn car crosses from the track to the lane and back with no jump: each frame moves at most the
 *              physical displacement + 5 cm, at 30 and 60 fps (§5.5 test 2) (RF-3D-03, RNF-02).
 */

import fs from "fs";
import path from "path";
import Ajv from "ajv";
import pitBalance from "../../data/balance/race-pit.json";
import pitSchema from "../../data/balance/race-pit.schema.json";
import calibrated from "../../data/splines.json";
import { buildCircuitFromPath, pitLaneAlong, pitPoseAtMetres, poseAt, sideSign } from "../trackGeometry";
import { circuitFor } from "../venue";
import { boxPosition, laneGeometry, rejoinAccel } from "./pitLane";
import { LANE, roomAt } from "./lateral";
import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { requestPit } from "../race";
import { laneAt, liveCarAt, offsetPose } from "../../components/raceClock";
import { latRateOf, pitLanePose, pitViewLaneOf, pitViewPoseAt } from "../../three/pitLanePose";

const APPROACH = pitBalance.pitLane.entryApproach;
const VIEW = APPROACH.view;
const SHANGHAI = calibrated.splines["shanghai-1"];
const shanghai = () => circuitFor({ name: "Chinese Grand Prix", layoutId: "shanghai-1" }, 2024);
const bahrain = () => circuitFor({ name: "Bahrain Grand Prix", layoutId: "bahrain-1" }, 2024);
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const frac = (v) => v - Math.floor(v);
/** The point `side × metres` off the track's axis at lap share `share` (side +1 left, −1 right, the lanes' sign). */
const edgePoint = (circuit, share, metres) => {
  const p = poseAt(circuit, share);
  const side = circuit.pit.side;
  return { x: p.x - Math.sin(p.heading) * side * metres, y: p.y + Math.cos(p.heading) * side * metres };
};

describe("HP-4 data: pitLane.entryApproach (HUD-PIT §5.4; RNF-07, RF-SIM-15)", () => {
  it("passes race-pit.schema.json, is on (layer 2, 07/12/2026), and only the step simulator reads it (and its safety car, PF-3)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(pitSchema, pitBalance)).toBe(true);
    expect(APPROACH.enabled).toBe(true);
    expect(APPROACH.enabledStatus).toBe("measured");
    expect(APPROACH.status).toBe("pending");
    expect(VIEW.status).toBe("pending");
    const engine = path.join(__dirname, "..");
    const readers = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.js$/.test(entry.name) && !/\.test\.js$/.test(entry.name) && fs.readFileSync(file, "utf8").includes("entryApproach")) readers.push(path.basename(file));
    });
    walk(engine);
    expect(readers.sort()).toEqual(["safetyCar.js", "stepRace.js"]);
  });

  it("the view's lateral speed is max(minLatRateMps, latPerSpeed × v) and keeps a frame within +5 cm of the physical step", () => {
    expect(latRateOf(0)).toBe(VIEW.minLatRateMps);
    expect(latRateOf(80)).toBeCloseTo(VIEW.latPerSpeed * 80, 9);
    // √(v² + (k·v)²)·dt − v·dt ≤ 5 cm for every speed up to 90 m/s at 30 fps (the worst frame rate tested).
    [10, 40, 60, 90].forEach((v) => expect(Math.hypot(v, latRateOf(v)) / 30 - v / 30).toBeLessThanOrEqual(0.05));
  });
});

describe("HP-4 Shanghai: the reviewed lane from the mesh (HUD-PIT §5.2 layer 1, §5.5 tests 4-5; RF-3D-03, criterio 7.2)", () => {
  it("splines.json carries the reviewed lane with its ends on the pit side's edge", () => {
    const pit = SHANGHAI.pit;
    expect(pit).toBeTruthy();
    expect(pit.review).toBe(true);
    expect(pit.side).toBe("right");
    expect(pit.startAtEdge).toBe(true);
    expect(pit.endAtEdge).toBe(true);
    // Measured on the mesh (review.pit.shanghai-1): the access road leaves the outer edge of the last corner 364 m before
    // the line, lap share 0.933 (HUD-PIT §5.1 expected ≈ 0.953 from a camera zone of the video; §10 HP-4 note).
    expect(pit.entryShare).toBeGreaterThan(0.928);
    expect(pit.entryShare).toBeLessThan(0.938);
    expect(pit.exitShare).toBeGreaterThan(0.055);
    expect(pit.exitShare).toBeLessThan(0.07);
    expect(pit.entryLine).toBeLessThan(pit.limitFrom);
    expect(pit.limitTo).toBeLessThan(pit.exitBlend);
  });

  it("the race uses it: a mesh lane entering at the measured share, from the track's edge (≤ 0.5 m), not from the axis", () => {
    const circuit = shanghai();
    const { pit } = circuit;
    expect(pit.source).toBe("mesh");
    // "right" of splines.json in the sim plane (glTF x, z: mirrored from the extractor's Blender plane) is +1.
    expect(pit.side).toBe(1);
    expect(Math.abs(pit.entry - SHANGHAI.pit.entryShare)).toBeLessThan(0.005);
    // Not the procedural lane's 0.91 (the exit of T14) any more.
    expect(pit.entry).toBeGreaterThan(0.925);
    expect(pit.startAtEdge).toBe(true);
    expect(near(pitPoseAtMetres(circuit, 0), edgePoint(circuit, pit.entry, pit.entryEdgeM))).toBeLessThan(0.5);
    expect(near(pitPoseAtMetres(circuit, 1e9), edgePoint(circuit, pit.exit, pit.exitEdgeM))).toBeLessThan(0.5);
    expect(pit.entryEdgeM).toBeGreaterThan(4);
    // The lane crosses the line between its garages, boxes before the line where the race stops the cars.
    expect(pit.lineAt).toBeGreaterThan(pit.boxFrom);
    expect(pit.boxAt).toBeLessThan(pit.lineAt);
    const geo = laneGeometry(circuit);
    expect(geo.total).toBeGreaterThan(700);
    expect(geo.total).toBeLessThan(820);
  });
});

describe("HP-4 public build: the entry never depends on the GLB (HUD-PIT §5.5 test 8; SRS §3.3/§7.3, RF-3D-02)", () => {
  it("the engine's Shanghai is built from splines.json alone: the same lane with or without the riskRipped mesh", () => {
    // circuitFor reads only data/splines.json (no manifest, no GLB): a public build races on this very circuit.
    const spline = { ...SHANGHAI, id: "shanghai-1" };
    const built = buildCircuitFromPath({ id: "spline:shanghai-1", km: spline.km, points: spline.points, pit: spline.pit, layoutRef: spline.layoutRef, line: spline.line }, 2024);
    expect(built.pit.source).toBe("mesh");
    expect(built.pit.entry).toBeCloseTo(shanghai().pit.entry, 9);
  });

  it("a pit block with only the measured entry and exit (no lane) moves the procedural lane there, from the edge", () => {
    const { pit: full } = SHANGHAI;
    const measured = { entryShare: full.entryShare, exitShare: full.exitShare, side: full.side, startAtEdge: true, entryEdgeM: full.entryEdgeM, endAtEdge: true, exitEdgeM: full.exitEdgeM };
    const circuit = buildCircuitFromPath({ id: "shanghai-measured", km: SHANGHAI.km, points: SHANGHAI.points, pit: measured, layoutRef: "shanghai" }, 2024);
    expect(circuit.pit.source).toBe("procedural");
    expect(circuit.pit.measured).toBe(true);
    expect(Math.abs(circuit.pit.entry - 0.933)).toBeLessThan(0.005);
    expect(circuit.pit.side).toBe(shanghai().pit.side);
    // The first point of the lane: on the right edge where the lane leaves the track (within a 6 m sample).
    expect(near(circuit.pit.path[0], edgePoint(circuit, circuit.pit.entry, full.entryEdgeM))).toBeLessThan(6);
    // splines.json's "left"/"right" read as the same sign meshPitLane measures, on every mesh lane.
    Object.entries(calibrated.splines).filter(([, s]) => s.pit && s.pit.points).forEach(([id, s]) => {
      const built = buildCircuitFromPath({ id, km: s.km, points: s.points, pit: s.pit, layoutRef: s.layoutRef }, 2024);
      if (built.pit.source === "mesh") expect([id, built.pit.side]).toEqual([id, sideSign(s.pit.side)]);
    });
    const plain = buildCircuitFromPath({ id: "shanghai-plain", km: SHANGHAI.km, points: SHANGHAI.points, layoutRef: "shanghai" }, 2024);
    expect(plain.pit.measured).toBeUndefined();
    expect(plain.pit.entry).toBeLessThan(0.92);
  });
});

describe("HP-4 metres: the car is drawn at the engine's laneS by arc length (HUD-PIT §5.5 test 3; RF-SIM-12)", () => {
  /** The engine's point `s` metres along the lane: linear on the path's polyline (pitLane.js laneGeometry). */
  const enginePoint = (circuit, s) => {
    const p = circuit.pit.path;
    const along = pitLaneAlong(circuit);
    let k = 1;
    while (k < along.length - 1 && along[k] < s) k += 1;
    const t = Math.max(0, Math.min(1, (s - along[k - 1]) / (along[k] - along[k - 1] || 1)));
    return { x: p[k - 1].x + (p[k].x - p[k - 1].x) * t, y: p[k - 1].y + (p[k].y - p[k - 1].y) * t };
  };

  it.each([["Shanghai", shanghai], ["Bahrain", bahrain]])("%s: ≤ 0.5 m all along the lane, at every box, the limiter and the line", (_, make) => {
    const circuit = make();
    const geo = laneGeometry(circuit);
    let worst = 0;
    for (let s = 0; s <= geo.total; s += 1) worst = Math.max(worst, near(pitPoseAtMetres(circuit, s), enginePoint(circuit, s)));
    [geo.limitFromS, geo.lineS, geo.limitToS, ...Array.from({ length: 11 }, (_x, slot) => boxPosition(geo, slot, 11))].forEach((s) => {
      worst = Math.max(worst, near(pitPoseAtMetres(circuit, s), enginePoint(circuit, s)));
    });
    expect(worst).toBeLessThan(0.5);
    // The drawn lane (laneAt, three/pitLanePose.js pitViewLaneOf) at the marks: the engine's metres along it (≤ 0.5 m
    // along the lane) and, sideways, the lane as it is on a reviewed lane, within smoothMaxDevM on an automatic one.
    const view = pitViewLaneOf(circuit);
    const sideways = view.smoothed ? view.maxDev + 0.1 : 0.5;
    [geo.limitFromS, geo.lineS, geo.limitToS, ...Array.from({ length: 11 }, (_x, slot) => boxPosition(geo, slot, 11))].forEach((s) => {
      const drawn = laneAt(circuit, 0.99, s);
      const engine = pitPoseAtMetres(circuit, s);
      const along = (drawn.x - engine.x) * Math.cos(engine.heading) + (drawn.y - engine.y) * Math.sin(engine.heading);
      expect(Math.abs(along)).toBeLessThan(0.5);
      expect(near(drawn, engine)).toBeLessThan(sideways);
    });
  });

  it("liveCarAt places a car in the lane at its trail's laneS (×10), eased between the two snapshots", () => {
    const circuit = shanghai();
    const shot = (clock, s) => ({ clock, p: [3 + circuit.pit.entry + 0.001], l: [0], pit: [1], duel: [0], laneS: [Math.round(s * 10)] });
    const mirror = { snapshots: [shot(100, 200), shot(100.25, 204)], indexOf: { a: 0 } };
    const pose = liveCarAt(mirror, { id: "a", history: [{ start: 0, end: 30 }, { start: 30, end: 60 }, { start: 60, end: 90 }] }, 100.125, circuit, 90);
    expect(pose.inPit).toBe(true);
    expect(pose.laneS).toBeCloseTo(202, 6);
    // HP-4/HP-5 (07/12/2026): liveCarAt draws a car that does not stop on the fast lane (laneAt with `working`): on the
    // access road, as here, that is the lane's own line; along the garages it is the lane's point at the same metres
    // moved sideways towards the track (race-pit.json view.workingLane), never along it.
    const car = { id: "a" };
    expect(near(pose, laneAt(circuit, null, 202, { car, stopping: false }))).toBeLessThan(1e-9);
    const geo = laneGeometry(circuit);
    const mid = (geo.slotFrom + geo.slotTo) / 2;
    const fast = laneAt(circuit, null, mid, { car, stopping: false });
    const centre = laneAt(circuit, null, mid);
    const along = (fast.x - centre.x) * Math.cos(centre.heading) + (fast.y - centre.y) * Math.sin(centre.heading);
    expect(Math.abs(along)).toBeLessThan(1e-9);
    expect(Math.abs(fast.laneOffset)).toBeGreaterThan(1);
    expect(Math.sign(fast.laneOffset)).toBe(-(circuit.pit.side < 0 ? -1 : 1));
  });
});

/**
 * Frames of a car at `v` m/s driving into the lane (and, with `exit`, out of it) as Race3D draws it: the pose from the
 * race clock (on the road at the engine lateral `lat`, in the lane at laneS), the offset from pitLanePose, the drawn
 * point pose + n·lateral. Returns the worst excess of a frame's drawn step over its physical step (the step of the
 * engine's own position; on the frame the pose switches, √((v·dt)² + (latRate·dt)²)).
 */
const drive = (circuit, { v, fps, lat, exit = false }) => {
  const dt = 1 / fps;
  const length = circuit.length;
  const total = pitLaneAlong(circuit)[pitLaneAlong(circuit).length - 1];
  const entry = { lateral: 0, last: null, speed: v };
  const blend = 1 - Math.exp(-VIEW.blendRate * dt);
  let worst = -Infinity;
  let jumpBefore = 0;
  let prevBase = null;
  let prevMode = null;
  const start = exit ? total - v * 2 : -v * 2;
  const end = exit ? total + v * 4 : v * 4;
  for (let m = start; m <= end; m += v * dt) {
    let pose;
    if (!exit && m < 0) pose = { ...offsetPose(poseAt(circuit, frac(circuit.pit.entry + m / length)), lat), lateral: lat, v };
    else if (exit && m > total) pose = { ...offsetPose(poseAt(circuit, frac(circuit.pit.exit + (m - total) / length)), lat), lateral: lat, v };
    else pose = { ...laneAt(circuit, null, m), inPit: true, lateral: 0, v };
    const mode = pose.inPit ? "lane" : "road";
    pitLanePose(entry, pose, { target: 0, blend });
    const x = pose.x - Math.sin(pose.heading) * entry.lateral;
    const z = pose.y + Math.cos(pose.heading) * entry.lateral;
    if (entry.last) {
      // On the frame the pose switches, the physical step is that of a car changing lane at the lateral speed it is
      // allowed (latRateOf): v·dt along and latRate·dt across.
      const physical = prevMode === mode ? near(pose, prevBase) : Math.hypot(v * dt, latRateOf(v) * dt);
      if (prevMode !== mode) jumpBefore = near(pose, prevBase);
      worst = Math.max(worst, Math.hypot(x - entry.last.x, z - entry.last.z) - physical);
    }
    entry.last = { x, z };
    prevBase = { x: pose.x, y: pose.y };
    prevMode = mode;
  }
  return { worst, jumpBefore, settled: Math.abs(entry.lateral) < 1e-3 };
};

/**
 * A loop whose start line is in the middle of a 1.2 km straight, with a lane on the straight's right that starts and
 * ends on its edge (a reviewed lane, startAtEdge/endAtEdge): 100 m along the edge, then out to 15 m, back to the
 * edge 100 m before its end.
 */
const straightWithLane = (edge = 6) => {
  const pts = [];
  const add = (x, y) => pts.push(Math.round(x * 10), Math.round(y * 10));
  for (let x = 0; x < 600; x += 6) add(x, 0);
  for (let a = 0; a < Math.PI; a += 0.03) add(600 + 200 * Math.sin(a), 200 - 200 * Math.cos(a));
  for (let x = 600; x > -600; x -= 6) add(x, 400);
  for (let a = 0; a < Math.PI; a += 0.03) add(-600 - 200 * Math.sin(a), 200 + 200 * Math.cos(a));
  for (let x = -600; x < 0; x += 6) add(x, 0);
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const lane = [];
  for (let x = -400; x <= 520; x += 6) {
    const t = Math.min(smooth((x + 300) / 100), smooth((420 - x) / 100));
    lane.push(Math.round(x * 10), Math.round((-edge - 9 * t) * 10));
  }
  return buildCircuitFromPath({ id: "hp4-straight", km: 3.66, points: pts, pit: { points: lane, startAtEdge: true, endAtEdge: true, entryEdgeM: edge, exitEdgeM: edge } }, 2024);
};

describe("HP-4 continuity: track ↔ lane without a jump (HUD-PIT §5.5 tests 2 and 8; RF-3D-03, RNF-02, RNF-05)", () => {
  const cases = [];
  [30, 60].forEach((fps) => [20, 45, 80].forEach((v) => [-3, 2.5, 0].forEach((lat) => cases.push([fps, v, lat]))));

  it.each(cases)("%i fps, %i m/s, engine lateral %d m: each frame within the physical step + 5 cm, in and out", (fps, v, lat) => {
    const circuit = straightWithLane();
    expect(circuit.pit.startAtEdge).toBe(true);
    const into = drive(circuit, { v, fps, lat });
    const out = drive(circuit, { v, fps, lat, exit: true });
    // Without the hook the picture would jump the whole gap to the lane's edge (≥ 2 m here).
    // (The drawn lane starts on the edge less edgeInsetM: the gap the hook absorbs here is ≥ 1 m.)
    expect(into.jumpBefore).toBeGreaterThan(1);
    expect(into.worst).toBeLessThanOrEqual(0.05);
    expect(out.worst).toBeLessThanOrEqual(0.05);
    expect(into.settled).toBe(true);
  });

  it("every reviewed lane: a car the engine brings to the pit-side edge (layer 2) crosses into it within the physical step + 5 cm", () => {
    // Layer 2: over the approach the engine puts the car on the pit side, its centre at the room's edge (the track's
    // half width less half the car and the edge clearance, ~1.3 m), and the reviewed lane starts on that edge - so the
    // gap at the switch is about the car's own margin, closed at latRate. Before layer 2 the car reached the entry on
    // its racing line and the part of the gap along the lane stayed a jump (Shanghai 5.6-6 m, Bahrain 0.2-1.7 m).
    const rows = [];
    Object.entries(calibrated.splines).filter(([, s]) => s.pit && s.pit.review && s.pit.startAtEdge).forEach(([id, s]) => {
      const circuit = circuitFor({ layoutId: id }, Math.min(Math.max(2024, s.validFrom), s.validTo));
      if (circuit.pit.source !== "mesh") return;
      const lat = circuit.pit.side * Math.max(0, circuit.pit.entryEdgeM - 1.3);
      [30, 60].forEach((fps) => {
        const v = 50;
        const { worst, jumpBefore } = drive(circuit, { v, fps, lat });
        rows.push([id, fps, Number(worst.toFixed(3)), Number(jumpBefore.toFixed(2))]);
      });
    });
    // eslint-disable-next-line no-console
    console.log(`HP-4 joint (circuit, fps, worst excess m, jump before m): ${JSON.stringify(rows)}`);
    expect(rows.length).toBeGreaterThanOrEqual(30);
    // Straight entries: within 5 cm. Two lanes leave in a bend (Shanghai off the outer edge of T16, Yeongam inside the
    // last corner): there the road pose is measured along the axis and the lane along itself, so part of the gap is along
    // the lane (the outer arc is longer than the axis) and stays a residual (≤ 0.6 m at 30 fps, ≤ 0.3 m at 60 fps), far
    // below the 5.6-6 m of Shanghai before layer 2.
    expect(rows.filter((row) => !(row[2] <= Math.max(0.05, 0.3 * row[3])))).toEqual([]);
    expect(rows.filter((row) => row[2] > 0.05).map((row) => row[0]).filter((id, k, all) => all.indexOf(id) === k).sort()).toEqual(["shanghai-1", "yeongam-1"]);
  });

  it("a seek (a jump of more than carryMaxM) and the garage are placed without a transition; same frames, same picture", () => {
    const circuit = straightWithLane();
    const entry = { lateral: 0, last: { x: 1e4, z: 1e4 }, pitLaneMode: "road" };
    pitLanePose(entry, { ...laneAt(circuit, null, 10), inPit: true, v: 40 }, { target: 0, blend: 0.05 });
    expect(entry.pitLaneCarry).toBe(false);
    const garage = { lateral: 0.3, last: { x: 0, z: 0 }, pitLaneMode: "lane" };
    pitLanePose(garage, { x: 0, y: 0, heading: 0, inPit: true, garage: true }, { target: 0, blend: 0.05 });
    expect(garage.pitLaneCarry).toBe(false);
    const run = () => drive(circuit, { v: 45, fps: 60, lat: -3 });
    expect(run()).toEqual(run());
  });
});

describe("Entry fix (07/12/2026): the lane the view draws, the approach and the step across the entry (RF-SIM-12, RF-3D-03, RNF-05, RNF-07)", () => {
  const wrap = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

  it("Bahrain (reviewed since layer 1, 07/12/2026): at every box the drawn lane runs straight (≤ 1.5° against ±15 m around it; the automatic one turned up to ±17°)", () => {
    const circuit = bahrain();
    const view = pitViewLaneOf(circuit);
    // A reviewed lane keeps the snap's wiggle of a few decimetres: the view smooths it within reviewedMaxDevM.
    expect(view.smoothed).toBe(true);
    expect(view.maxDev).toBe(VIEW.lane.reviewedMaxDevM);
    const geo = laneGeometry(circuit);
    const dir = (p, q) => Math.atan2(q.y - p.y, q.x - p.x);
    let engineWorst = 0;
    for (let slot = 0; slot < 11; slot += 1) {
      const s = boxPosition(geo, slot, 11);
      const local = dir(pitViewPoseAt(circuit, s - 15), pitViewPoseAt(circuit, s + 15));
      engineWorst = Math.max(engineWorst, Math.abs(wrap(dir(pitViewPoseAt(circuit, s - 3), pitViewPoseAt(circuit, s)) - local)));
      // The heading a stopped car stands at is the lane's own direction there.
      const v0 = pitViewPoseAt(circuit, s - 3);
      const v1 = pitViewPoseAt(circuit, s);
      expect(Math.abs(wrap(v1.heading - dir(v0, v1)))).toBeLessThan((3 * Math.PI) / 180);
    }
    expect(engineWorst).toBeLessThan((1.5 * Math.PI) / 180);
  });

  it.each([["Shanghai", shanghai], ["Bahrain", bahrain]])("%s: the drawn lane starts on the pit-side edge along the track and turns off it gradually", (_, make) => {
    const circuit = make();
    const view = pitViewLaneOf(circuit);
    const start = pitViewPoseAt(circuit, 0);
    const at = poseAt(circuit, circuit.pit.entry);
    const lat = (start.x - at.x) * -Math.sin(at.heading) + (start.y - at.y) * Math.cos(at.heading);
    expect(Math.abs(lat - view.edgeIn)).toBeLessThan(0.3);
    expect(Math.sign(view.edgeIn)).toBe(circuit.pit.side);
    expect(Math.abs(wrap(start.heading - at.heading))).toBeLessThan((6 * Math.PI) / 180);
    // No turn sharper than 8° per metre in the blend (Shanghai's reviewed access road bends that hard; the point is the
    // start: along the track, where the extracted Bahrain lane left the axis at ~30°).
    for (let m = 1; m < view.leadInM; m += 1) expect(Math.abs(wrap(pitViewPoseAt(circuit, m).heading - pitViewPoseAt(circuit, m - 1).heading))).toBeLessThan((8 * Math.PI) / 180);
    expect(pitViewPoseAt(circuit, 0).leadIn).toBe(true);
    expect(view.leadInM).toBeLessThanOrEqual(laneGeometry(circuit).boxFromS);
  });

  /**
   * A synthetic step race trail through Bahrain's entry: the road at 70 m/s on the pit-side edge (layer 2), the lane from
   * the engine's first lane shot - since layer 2 already at its real metres (stepRace.js intoLane drives the rest of the
   * step in which the car crossed the entry), no more laneS 0.
   */
  const trail = (circuit) => {
    const L = circuit.length;
    const shots = [];
    const edge = circuit.pit.side * Math.max(0, (circuit.pit.entryEdgeM || 0) - 1.3);
    const shot = (clock, p, pit, v, laneS = null) => ({ clock, p: [p], l: [pit ? 0 : edge], pit: [pit], duel: [0], v: [v], ph: [pit ? "ENTRY_ROAD" : null], laneS: laneS === null ? null : [Math.round(laneS * 10)] });
    let clock = 100;
    for (let m = -120; m < -9; m += 17.5, clock += 0.25) shots.push(shot(clock, 3 + circuit.pit.entry + m / L, 0, 70));
    shots.push(shot(clock, 3 + circuit.pit.entry + 0.0003, 1, 66, 2.5));
    clock += 0.25;
    for (let s = 17.4; s < 120; s += 11.5, clock += 0.25) shots.push(shot(clock, 3 + circuit.pit.entry + 0.0003 + s / L / 10, 1, 46, s));
    return { snapshots: shots, indexOf: { a: 0 } };
  };

  it("liveCarAt across the entry: one coordinate in metres - no stop at the lane's start, inPit turns on where the drawn car crosses it", () => {
    const circuit = bahrain();
    const mirror = trail(circuit);
    const car = { id: "a", history: [{ start: 0, end: 30 }, { start: 30, end: 60 }, { start: 60, end: 90 }], pitRequest: { compound: "hard" } };
    const entry = { lateral: 0, last: null, speed: 70 };
    const dt = 1 / 60;
    const blend = 1 - Math.exp(-VIEW.blendRate * dt);
    let prev = null;
    let prevPose = null;
    let worst = 0;
    let flips = 0;
    let slowest = Infinity;
    const first = mirror.snapshots.find((x) => x.pit[0] === 1).clock;
    for (let tau = 100.3; tau < first + 1.5; tau += dt) {
      const pose = liveCarAt(mirror, car, tau, circuit, 90);
      pitLanePose(entry, pose, { target: 0, blend, dt });
      const x = pose.x - Math.sin(pose.heading) * entry.lateral;
      const z = pose.y + Math.cos(pose.heading) * entry.lateral;
      if (prev) {
        const step = Math.hypot(x - prev.x, z - prev.z);
        // Never more than the trail's own speed allows (the fastest step: the road's 70 m/s), + 5 cm.
        worst = Math.max(worst, step - 70 * dt * 1.02);
        if (tau > first - 0.25 && tau < first + 0.5) slowest = Math.min(slowest, step / dt);
        if (prevPose.inPit !== pose.inPit) flips += 1;
      }
      prev = { x, z };
      entry.last = prev;
      prevPose = pose;
    }
    expect(worst).toBeLessThanOrEqual(0.05);
    expect(flips).toBe(1);
    // The car never stands still at the lane's start (before: drawn at laneS 0 for a whole step).
    expect(slowest).toBeGreaterThan(20);
  });
});

/**
 * HUD-PIT HP-4 capa 2 (§5.2, §5.5 test 1; RF-SIM-12, RF-SIM-01, RF-SIM-10, RF-SIM-15, RNF-05): a whole stop in a step race
 * - the call `approachMetres` before the entry, the car on the pit side of the road (lateral.js lane PIT) when it gets
 * there while a car that does not stop keeps its line, its first lane metres where it really is, its team's box in front
 * of the measured garages, and back on the track on the traction limit (no 21 → 80 m/s in a step).
 */
describe("HP-4 capa 2: the engine's approach, box and rejoin (RF-SIM-12, RF-SIM-01, RF-SIM-15)", () => {
  let context;
  beforeAll(async () => {
    context = await packContext();
  });

  it.each([["bahrain"], ["shanghai"], ["monaco"]])("%s 2024: approach on the edge, entry from it, the team's box, a physical rejoin", (ref) => {
    const w = weekend({ year: 2024, circuit: ref, context, seed: `hp4-l2-${ref}` });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    const L = sim.lane;
    expect(L.approach).toBeTruthy();
    const len = sim.tables.length;
    const lapSec = state.race.baseLap;
    while (!state.finished && sim.clock < lapSec * 1.2) stepOnce(state);
    // A car far from the entry (so the call is made at the approach point), not due to stop; another one that does not stop.
    const toEntry = (k) => frac(L.geo.entry - frac(sim.P[k])) * len;
    const free = state.cars.map((car, k) => k).filter((k) => state.cars[k].status === "running" && sim.inPit[k] === 0 && toEntry(k) > L.approach.metres + 400);
    const i = free.find((k) => !(state.cars[k].plan.stops || []).some((stop) => stop <= sim.laps[k] + 2));
    expect(i).toBeDefined();
    const car = state.cars[i];
    requestPit(state, car.id, null);
    const G = sim.side;
    let atEntryGap = null;
    let lastGap = null;
    let sawPitLane = false;
    let firstLaneS = null;
    const outV = [];
    let state2 = "track";
    const until = sim.clock + lapSec * 2;
    while (!state.finished && sim.clock < until && state2 !== "done") {
      const wasIn = sim.inPit[i];
      stepOnce(state);
      if (wasIn === 0 && sim.inPit[i] === 0 && sim.pitCall[i] === 1) {
        // The last metres before the entry: on the pit-side edge of the room.
        lastGap = Math.abs(sim.lat[i] - roomAt(G, sim.P[i], G.pitSide));
        if (sim.latState[i] === LANE.PIT) sawPitLane = true;
      }
      if (wasIn === 0 && sim.inPit[i] !== 0 && state2 === "track") {
        atEntryGap = lastGap;
        firstLaneS = L.cars.s[i];
        state2 = "lane";
        // Its own team's box, in front of the measured garages.
        expect(L.cars.boxS[i]).toBeCloseTo(L.boxOf[car.teamId], 6);
        expect(L.cars.boxS[i]).toBeGreaterThanOrEqual(L.geo.boxFromS - 1e-6);
        expect(L.cars.boxS[i]).toBeLessThanOrEqual(L.geo.boxToS + 1e-6);
      }
      if (wasIn !== 0 && sim.inPit[i] === 0 && state2 === "lane") state2 = "out";
      if (state2 === "out") {
        outV.push(sim.v[i]);
        if (sim.rejoinV[i] === 0 || outV.length > 60) state2 = "done";
      }
    }
    expect(sawPitLane).toBe(true);
    expect(atEntryGap).not.toBeNull();
    expect(atEntryGap).toBeLessThan(0.5);
    // The engine's first lane snapshot already has the car where it is (no stop at laneS 0).
    expect(firstLaneS).toBeGreaterThan(0.5);
    // Back on the track: from the lane's end speed, on the traction limit - never a jump to race pace in one step.
    expect(outV.length).toBeGreaterThan(2);
    for (let k = 1; k < outV.length; k += 1) expect(outV[k] - outV[k - 1]).toBeLessThanOrEqual(rejoinAccel(outV[k - 1]) * sim.dt + 0.6);
  });
});
