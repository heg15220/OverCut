/**
 * HUD-PIT HP-4 (docs/manager/HUD-PIT.md §5; RF-SIM-01, RF-SIM-12, RF-SIM-10, RF-3D-03, RF-SIM-15, RNF-05, criterio 7.2):
 * the cars enter the pit lane by the real lane - layers 1 (geometry) and 3 (view). Layer 2 (the approach in the
 * engine) waits for OVT-3 (§8.1 wave 3): its data block exists and is off.
 *
 *   data       race-pit.json pitLane.entryApproach passes its schema, `enabled` is false and no engine module reads it
 *              (so the §7 fingerprints stay byte for byte) (RNF-07, RF-SIM-15);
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
import { boxPosition, laneGeometry } from "./pitLane";
import { laneAt, liveCarAt, offsetPose, pitApproachOf, pitBoundOf } from "../../components/raceClock";
import { approachOffsetOf, latRateOf, pitLanePose, pitViewLaneOf, pitViewPoseAt } from "../../three/pitLanePose";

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
  it("passes race-pit.schema.json, is off, and no engine module reads it yet (layer 2 waits for OVT-3)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(pitSchema, pitBalance)).toBe(true);
    expect(APPROACH.enabled).toBe(false);
    expect(APPROACH.enabledStatus).toBe("measured");
    expect(APPROACH.status).toBe("pending");
    expect(VIEW.status).toBe("pending");
    const engine = path.join(__dirname, "..");
    const readers = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.js$/.test(entry.name) && !/\.test\.js$/.test(entry.name) && fs.readFileSync(file, "utf8").includes("entryApproach")) readers.push(file);
    });
    walk(engine);
    expect(readers).toEqual([]);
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
    const sideways = view.smoothed ? VIEW.lane.smoothMaxDevM + 1e-6 : 0.5;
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
    expect(near(pose, laneAt(circuit, null, 202))).toBeLessThan(1e-9);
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

  it("Shanghai (reviewed lane) and Bahrain (lane on the axis, before HP-4): the joint jump is at least halved", () => {
    // With layer 2 off the engine's car reaches the lane's entry on its racing line, metres from the lane's start; the
    // hook absorbs the part of that gap across the lane (a lane change at latRate) but not the part along it, which
    // on a lane leaving at an angle (Shanghai's access road goes straight on where the last corner turns) stays a jump
    // until layer 2 brings the car to the edge before the switch (§5.2). Before HP-4 the picture jumped the whole gap.
    const rows = [];
    [shanghai(), bahrain()].forEach((circuit) => {
      [30, 60].forEach((fps) => {
        [-4, 4].forEach((lat) => {
          const v = 50;
          const { worst, jumpBefore } = drive(circuit, { v, fps, lat });
          rows.push([circuit.splineId, fps, lat, Number(worst.toFixed(2)), Number(jumpBefore.toFixed(2))]);
          expect(worst).toBeLessThanOrEqual(0.5 * jumpBefore + 0.05);
        });
      });
    });
    // eslint-disable-next-line no-console
    console.log(`HP-4 joint (circuit, fps, engine lateral, worst excess m, jump before m): ${JSON.stringify(rows)}`);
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

  it("Bahrain (automatic lane): smoothed, every garage straight (≤ 3° from the garages' chord; the polyline turns up to ±17°)", () => {
    const circuit = bahrain();
    const view = pitViewLaneOf(circuit);
    expect(view.smoothed).toBe(true);
    const geo = laneGeometry(circuit);
    const a = pitViewPoseAt(circuit, geo.boxFromS);
    const b = pitViewPoseAt(circuit, geo.slotTo);
    const chord = Math.atan2(b.y - a.y, b.x - a.x);
    let engineWorst = 0;
    let viewWorst = 0;
    for (let slot = 0; slot < 11; slot += 1) {
      const s = boxPosition(geo, slot, 11);
      const e0 = pitPoseAtMetres(circuit, s - 3);
      const e1 = pitPoseAtMetres(circuit, s);
      const v0 = pitViewPoseAt(circuit, s - 3);
      const v1 = pitViewPoseAt(circuit, s);
      engineWorst = Math.max(engineWorst, Math.abs(wrap(Math.atan2(e1.y - e0.y, e1.x - e0.x) - chord)));
      viewWorst = Math.max(viewWorst, Math.abs(wrap(Math.atan2(v1.y - v0.y, v1.x - v0.x) - chord)));
      // The heading a stopped car stands at is the lane's own direction there.
      expect(Math.abs(wrap(v1.heading - Math.atan2(v1.y - v0.y, v1.x - v0.x)))).toBeLessThan((2 * Math.PI) / 180);
    }
    expect(engineWorst).toBeGreaterThan((10 * Math.PI) / 180);
    expect(viewWorst).toBeLessThan((3 * Math.PI) / 180);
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

  it("the approach: only a car the view knows stops this lap, only in the last approachM metres; it reaches the drawn lane's edge", () => {
    const circuit = bahrain();
    const car = { pitRequest: { compound: "hard", lap: 1 }, plan: { stops: [19] } };
    const before = (m) => frac(circuit.pit.entry - m / circuit.length);
    expect(pitBoundOf(car, 0)).toBe(true);
    expect(pitBoundOf({ plan: { stops: [19] } }, 0)).toBe(false);
    expect(pitBoundOf({ plan: { stops: [19] } }, 18)).toBe(true);
    expect(pitApproachOf(circuit, before(VIEW.lane.approachM + 20), car, 0)).toBeNull();
    expect(pitApproachOf(circuit, before(100), { plan: { stops: [] } }, 0)).toBeNull();
    const near0 = pitApproachOf(circuit, before(0.01), car, 0);
    expect(near0.edge).toBeCloseTo(pitViewLaneOf(circuit).edgeIn, 1);
    // At the entry the offset puts a car on the racing line (lateral + lineOffset from the axis) on that edge.
    const pose = { lateral: -1, lineOffset: -3, pitApproach: near0 };
    expect(-1 - 3 + approachOffsetOf(pose, 0)).toBeCloseTo(near0.edge, 2);
    expect(approachOffsetOf({ lateral: 0, lineOffset: 2, pitApproach: { ...near0, toEntryM: near0.approachM } }, 0)).toBeCloseTo(0, 9);
  });

  /** A synthetic step race trail through Bahrain's entry: the road at 70 m/s, the lane from laneS 0 (the engine's first lane shot). */
  const trail = (circuit) => {
    const L = circuit.length;
    const shots = [];
    const shot = (clock, p, pit, v, laneS = null) => ({ clock, p: [p], l: [0], pit: [pit], duel: [0], v: [v], ph: [pit ? "ENTRY_ROAD" : null], laneS: laneS === null ? null : [Math.round(laneS * 10)] });
    let clock = 100;
    for (let m = -120; m < -9; m += 17.5, clock += 0.25) shots.push(shot(clock, 3 + circuit.pit.entry + m / L, 0, 70));
    shots.push(shot(clock, 3 + circuit.pit.entry + 0.0003, 1, 46, 0));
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
