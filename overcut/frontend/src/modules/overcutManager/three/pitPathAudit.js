/**
 * PF-1 (docs/manager/PISTA-FLUIDA.md §2 PF-1 a; RF-SIM-12, RF-3D-03, RF-3D-05, RF-WKD-02, RNF-05, RNF-07): the drawn
 * path of a car out of the pits and into them, as the view draws it frame by frame, and where it leaves the road.
 *
 * The user (11/12/2026): "on several circuits the drivers do not leave the pits along the pit lane onto the track:
 * they go through the wall". This module draws, without a running session or race, the very poses the two views draw:
 *
 *   session exit   garage → rolled out to its box → the engine's garage-exit profile along the lane (pitLane.js
 *                  garageExitProfile / garageExitAt, timed by its own speeds) → the white exit line on the track →
 *                  the out-lap; each pose through components/sessionClock.js sessionPoseOfPlace, the racing line
 *                  (three/racingLine.js onRacingLine) and the lane ↔ road hook (three/pitLanePose.js pitLanePose), as
 *                  three/Race3D.js does every frame;
 *   race exit      from the stop at its box (the same profile) through components/raceClock.js laneAt (fast lane,
 *                  working lane) and back on the road on the pit side (lateral.js PIT_EXIT: the pit-side edge of the
 *                  room) for pitExit.holdMetres, then onto the racing line;
 *   entries        the reverse: race (road on the pit side → lane → its box), session (racing line → lane → box).
 *
 * `corridorCheck` then measures every drawn point against where a car can be: on the track (the engine's measured half
 * widths wl / wr, data/splines.json, or the procedural ones) or in the pit lane (its polyline circuit.pit.path - the
 * centre of the paved lane on every reviewed mesh lane - with the measured width, race-pit.json workingLane.byCircuit).
 * The wall check against the GLB mesh is tools/assets/blender/audit_pit_paths.py on the same points
 * (tools/assets/pit_exit_audit.mjs). Pure: nothing here touches the engine (RNF-05).
 */

import pitBalance from "../data/balance/race-pit.json";
import raceBalance from "../data/balance/race-physics.json";
import AUDIT from "../data/balance/live-view.json";
import { SESSION_BALANCE } from "../engine/sessionSim/formats";
import { buildProfile, circuitIdOf, garageExitAt, garageExitProfile, laneGeometry, limitSpeed, sampleProfile } from "../engine/sim/pitLane";
import { lineGeometryFor, roadRoomAt } from "../engine/trackData";
import { pitLaneAlong, poseAt } from "../engine/trackGeometry";
import { pitLaneSpeedFor, rulesFor } from "../engine/rules";
import { laneAt } from "../components/raceClock";
import { sessionPoseOfPlace } from "../components/sessionClock";
import { onRacingLine } from "./racingLine";
import { pitBoxMetresOf, pitLanePose, pitSideLateralAt, pitViewLaneOf, workingLaneOf } from "./pitLanePose";

const CFG = AUDIT.pitAudit;
const WORKING = pitBalance.pitLane.entryApproach.view.workingLane;
const HOLD_M = raceBalance.lateral.pitExit.holdMetres;
const APPROACH_M = pitBalance.pitLane.entryApproach.approachMetres;
const frac = (x) => x - Math.floor(x);
const smooth = (u) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};

const hasLane = (circuit) => Boolean(circuit && circuit.pit && Array.isArray(circuit.pit.path) && circuit.pit.path.length > 1);
const laneTotalOf = (circuit) => {
  const along = pitLaneAlong(circuit);
  return along[along.length - 1];
};

// ------------------------------------------------------------------ drawing frame by frame, as Race3D does

/**
 * The drawn positions of a sequence of poses `[{pose, dt}]` (dt: seconds since the previous one): each pose onto the
 * racing line, then Race3D's sideways hook (pitLanePose) with its blend for that frame. Returns [{x, y, heading, phase}].
 */
export const drawPoses = (circuit, frames) => {
  const entry = { lateral: 0, last: null, speed: 0, pitLaneMode: null };
  const out = [];
  frames.forEach(({ pose: raw, dt, phase }) => {
    const pose = onRacingLine(circuit, raw);
    const blend = Math.min(1, 1 - Math.exp(-CFG.blendRate * Math.max(dt, 1e-6)));
    pitLanePose(entry, pose, { target: 0, blend, dt });
    const x = pose.x - Math.sin(pose.heading) * entry.lateral;
    const y = pose.y + Math.cos(pose.heading) * entry.lateral;
    if (entry.last && dt > 0) entry.speed = Number.isFinite(pose.v) ? pose.v : Math.hypot(x - entry.last.x, y - entry.last.z) / dt;
    entry.last = { x, z: y };
    out.push({ x, y, heading: pose.heading, phase, garage: Boolean(pose.garage), inPit: Boolean(pose.inPit) });
  });
  return out;
};

const lapMetresOf = (circuit) => circuit.length;

/** "blend" in the first and last metres where the drawn lane joins the track's edge (pitViewLaneOf leadIn / leadOut: where
 * review.pit puts the lane's ends), "lane" between. */
const lanePhase = (circuit, s) => {
  const lane = pitViewLaneOf(circuit);
  return lane && (s < lane.leadInM || s > lane.total - lane.leadOutM) ? "blend" : "lane";
};

/** The view's copy of a car in box share `box` (sessions: race.js boxSlot = the team's index over the teams). */
const viewCar = (box, bay = 0) => ({ id: "audit", boxSlot: box, garageBay: bay, teamCount: CFG.teams, garageBays: 2 });

/**
 * The session exit of a car in box share `box`: every frame (1/fps s) from the garage to `afterM` metres past the end
 * of the white exit line, as components/sessionClock.js draws it. Null without a lane.
 */
export const sessionExitFrames = (circuit, year, box, { fps = CFG.fps, bay = 0 } = {}) => {
  if (!hasLane(circuit)) return null;
  const profile = garageExitProfile(circuit, year, box);
  if (!profile) return null;
  const rollOut = SESSION_BALANCE.garage.exit.rollOutSec;
  const car = viewCar(box, bay);
  const dt = 1 / fps;
  const vEnd = profile.v[profile.N];
  const endShare = frac(profile.laneEndShare + Math.max(0, profile.toS - profile.laneEndS) / lapMetresOf(circuit));
  const tail = CFG.afterM / Math.max(1, vEnd);
  const frames = [];
  for (let t = 0; t <= rollOut + profile.T + tail + 1e-9; t += dt) {
    let place;
    if (t < rollOut) place = { where: "rollout", laps: 0, box, u: t / rollOut, s: profile.s0 };
    else if (t - rollOut <= profile.T) {
      const at = garageExitAt(profile, t - rollOut);
      place = at.onTrack ? { where: "track", laps: 0, d: at.share, v: at.v, exitLine: true } : { where: "lane", laps: 0, box, s: at.s, v: at.v, leaving: true };
    } else place = { where: "track", laps: 0, d: frac(endShare + (vEnd * (t - rollOut - profile.T)) / lapMetresOf(circuit)), v: vEnd, outLap: true };
    const phase = place.where === "rollout" ? "rollout" : place.where === "lane" ? lanePhase(circuit, place.s) : place.exitLine ? "exitLine" : "merge";
    frames.push({ pose: sessionPoseOfPlace(place, car, circuit), dt, phase });
  }
  return frames;
};

/** The road pose of a car `lat` metres off the racing line at lap share `d` (raceClock.liveCarAt on the road). */
const roadPose = (circuit, d, lat, v) => {
  const centre = poseAt(circuit, frac(d));
  return { x: centre.x - Math.sin(centre.heading) * lat, y: centre.y + Math.cos(centre.heading) * lat, heading: centre.heading, roadHeading: centre.heading, progress: frac(d), lateral: lat, v };
};

/**
 * The race exit of a car stopped at box share `box`: from its box (working lane) along the lane through
 * raceClock.laneAt, then on the road on the pit side for holdMetres and back onto the racing line over mergeM.
 */
export const raceExitFrames = (circuit, year, box, { fps = CFG.fps } = {}) => {
  if (!hasLane(circuit)) return null;
  const profile = garageExitProfile(circuit, year, box);
  if (!profile) return null;
  const car = viewCar(box);
  const dt = 1 / fps;
  const L = lapMetresOf(circuit);
  const vEnd = profile.v[profile.N];
  const frames = [];
  let roadFrom = null;
  const tail = (CFG.afterM + HOLD_M) / Math.max(1, vEnd);
  for (let t = 0; t <= profile.T + tail + 1e-9; t += dt) {
    const at = garageExitAt(profile, Math.min(profile.T, t));
    if (!at.onTrack && t <= profile.T) {
      const lane = laneAt(circuit, null, at.s, { car, stopping: true });
      frames.push({ pose: { ...lane, inPit: true, progress: 0, v: at.v }, dt, phase: lanePhase(circuit, at.s) });
      continue;
    }
    const d = t <= profile.T ? at.share : frac(profile.laneEndShare + (Math.max(0, profile.toS - profile.laneEndS) + vEnd * (t - profile.T)) / L);
    if (roadFrom === null) roadFrom = d;
    const along = frac(d - roadFrom) * L;
    const k = along <= HOLD_M ? 1 : Math.max(0, 1 - (along - HOLD_M) / CFG.mergeM);
    frames.push({ pose: roadPose(circuit, d, pitSideLateralAt(circuit, d) * k, t <= profile.T ? at.v : vEnd), dt, phase: along <= HOLD_M ? "exitLine" : "merge" });
  }
  return frames;
};

/** Seconds and speed of a car from pit entry to its box (the in-lap profile the engines use). */
const entryProfileOf = (circuit, year, box) => {
  const geo = laneGeometry(circuit);
  const stopAt = geo.slotFrom + (geo.slotTo - geo.slotFrom) * Math.min(1, Math.max(0, box));
  const kmh = pitLaneSpeedFor(rulesFor(year), { circuitId: circuitIdOf({}, circuit.ref) });
  return buildProfile(circuit, { vLimit: limitSpeed(circuit, kmh, circuit.simulatedLap), baseLap: circuit.simulatedLap, stopAt });
};

/**
 * The entries: `race` on the pit side of the road over the approach (lateral.js lane PIT) then laneAt to the box on
 * the working lane; `session` on the racing line (an in-lap) then sessionPoseOfPlace on the lane to the box.
 */
export const entryFrames = (circuit, year, box, mode, { fps = CFG.fps } = {}) => {
  if (!hasLane(circuit)) return null;
  const profile = entryProfileOf(circuit, year, box);
  const car = viewCar(box);
  const dt = 1 / fps;
  const L = lapMetresOf(circuit);
  const v0 = profile.v[0];
  const frames = [];
  const approach = APPROACH_M;
  const entry = circuit.pit.entry;
  for (let t = 0; t <= approach / Math.max(1, v0); t += dt) {
    const back = approach - v0 * t;
    const d = frac(entry - back / L);
    // Race: lateral.js lane PIT takes the car to the pit side over the approach (eased here; the engine at its lateral
    // rate). Session: the in-lap as components/sessionClock.js draws it.
    const pose = mode === "race" ? roadPose(circuit, d, pitSideLateralAt(circuit, d) * smooth(1 - back / approach), v0) : sessionPoseOfPlace({ where: "track", laps: 0, d, v: v0, inLap: true }, car, circuit);
    frames.push({ pose, dt, phase: "approach" });
  }
  for (let t = 0; t <= profile.tStop + 1e-9; t += dt) {
    const at = sampleProfile(profile, t);
    const pose =
      mode === "race"
        ? { ...laneAt(circuit, null, at.s, { car, stopping: true }), inPit: true, progress: 0, v: at.v }
        : sessionPoseOfPlace({ where: "lane", laps: 0, box, s: at.s, v: at.v, stopping: true }, car, circuit);
    frames.push({ pose, dt, phase: lanePhase(circuit, at.s) });
  }
  return frames;
};

// ------------------------------------------------------------------ where a car can be

const cellOf = (x, y, size) => `${Math.floor(x / size)}|${Math.floor(y / size)}`;
const corridorCache = new WeakMap();

/** Spatial index of the track's centreline samples and the lane's segments (cached per circuit). */
const corridorOf = (circuit) => {
  const known = corridorCache.get(circuit);
  if (known) return known;
  const size = CFG.cellM;
  const track = new Map();
  const n = circuit.points.length;
  for (let i = 0; i < n; i += 1) {
    const p = circuit.points[i];
    const key = cellOf(p.x, p.y, size);
    if (!track.has(key)) track.set(key, []);
    track.get(key).push(i);
  }
  const lane = new Map();
  const path = hasLane(circuit) ? circuit.pit.path : [];
  for (let k = 1; k < path.length; k += 1) {
    const a = path[k - 1];
    const b = path[k];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / size));
    const keys = new Set();
    for (let j = 0; j <= steps; j += 1) keys.add(cellOf(a.x + ((b.x - a.x) * j) / steps, a.y + ((b.y - a.y) * j) / steps, size));
    keys.forEach((key) => {
      if (!lane.has(key)) lane.set(key, []);
      lane.get(key).push(k);
    });
  }
  const id = circuit.splineId || circuit.layoutId;
  const own = WORKING.byCircuit && id ? WORKING.byCircuit[id] : null;
  const laneHalf = Math.max(WORKING.minLaneWidthM, Math.min(WORKING.maxLaneWidthM, own && Number.isFinite(own.widthM) ? own.widthM : WORKING.laneWidthM)) / 2;
  // The drawn lane smooths the extraction's noise by up to its maxDev (pitViewLaneOf): the corridor is the paved lane around
  // the engine's line widened by that much.
  const drawn = hasLane(circuit) ? pitViewLaneOf(circuit) : null;
  // The fast and working lanes the view draws (kept off the measured walls by pitLaneSideOffset; the walls themselves are
  // the mesh check's) belong to the lane even where they reach past its measured asphalt (Monaco: 5.9 m, the crews' room).
  const lanes = hasLane(circuit) ? workingLaneOf(circuit) : null;
  const reach = lanes ? Math.max(laneHalf, Math.abs(lanes.work) + WORKING.carHalfM, Math.abs(lanes.fast) + WORKING.carHalfM) : laneHalf;
  const out = { track, lane, size, laneHalf: reach + (drawn ? drawn.maxDev : 0), geo: lineGeometryFor(circuit) };
  corridorCache.set(circuit, out);
  return out;
};

const near = (map, x, y, size) => {
  const cx = Math.floor(x / size);
  const cy = Math.floor(y / size);
  const found = [];
  for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) {
    const list = map.get(`${cx + i}|${cy + j}`);
    if (list) for (let k = 0; k < list.length; k += 1) found.push(list[k]);
  }
  return found;
};

/**
 * How far point (x, y) is outside everywhere a car can be (m; 0 inside): the track at its nearest centreline sample
 * (measured half widths wl / wr; a procedural circuit, its own) and the pit lane (within laneHalf of its polyline).
 */
export const outsideBy = (circuit, x, y) => {
  const c = corridorOf(circuit);
  let best = Infinity;
  const ids = near(c.track, x, y, c.size);
  const n = circuit.points.length;
  for (let k = 0; k < ids.length; k += 1) {
    const i = ids[k];
    const p = circuit.points[i];
    const q = circuit.points[(i + 1) % n];
    const h = Math.atan2(q.y - p.y, q.x - p.x);
    const along = (x - p.x) * Math.cos(h) + (y - p.y) * Math.sin(h);
    if (Math.abs(along) > CFG.cellM) continue;
    const lat = -(x - p.x) * Math.sin(h) + (y - p.y) * Math.cos(h);
    // The asphalt's edge or, where a kerb runs, as far as the engine lets a car's centre go (one wheel on the track,
    // OVERTAKE-AI §5.4.2: trackData roadRoomAt).
    const room = roadRoomAt(circuit, i / n);
    const wr = Math.max(c.geo.wr ? c.geo.wr[i] : CFG.defaultHalfM, room ? room.hi : 0);
    const wl = Math.max(c.geo.wl ? c.geo.wl[i] : CFG.defaultHalfM, room ? -room.lo : 0);
    const out = lat >= 0 ? lat - wr : -lat - wl;
    if (out < best) best = out;
  }
  if (best <= 0) return 0;
  const path = hasLane(circuit) ? circuit.pit.path : [];
  const segs = near(c.lane, x, y, c.size);
  for (let k = 0; k < segs.length; k += 1) {
    const a = path[segs[k] - 1];
    const b = path[segs[k]];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const out = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) - c.laneHalf;
    if (out < best) best = out;
  }
  return Math.max(0, best);
};

/**
 * Points of a drawn path outside the corridor by more than `tolM`: { crossings (runs), worstM, metres, at: [{phase,
 * x, y, by}] (the worst of each run) }. Garage poses are left to the garage check.
 */
export const corridorCheck = (circuit, points, tolM = CFG.toleranceM) => {
  const runs = [];
  let run = null;
  let metres = 0;
  let prev = null;
  points.forEach((p) => {
    if (p.garage || p.phase === "rollout") {
      run = null;
      prev = p;
      return;
    }
    const by = outsideBy(circuit, p.x, p.y);
    const step = prev ? Math.hypot(p.x - prev.x, p.y - prev.y) : 0;
    prev = p;
    if (by > tolM) {
      metres += step;
      if (!run) {
        run = { phase: p.phase, x: p.x, y: p.y, by };
        runs.push(run);
      } else if (by > run.by) Object.assign(run, { phase: p.phase, x: p.x, y: p.y, by });
    } else run = null;
  });
  return { crossings: runs.length, worstM: runs.reduce((m, r) => Math.max(m, r.by), 0), metres, at: runs };
};

/**
 * The points of a drawn path the mesh check casts between (tools/assets/blender/audit_pit_paths.py): one every ~0.5 m,
 * garage poses left out, rounded to the centimetre: [[x, y, phase], ...].
 */
export const meshSamplesOf = (points) => {
  const out = [];
  let last = null;
  points.forEach((p) => {
    if (p.garage) return;
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 0.5) {
      out.push([Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, p.phase]);
      last = p;
    }
  });
  return out;
};

/** The print of a circuit's audited paths (the sum of their mesh samples' coordinates), as the mesh check records it. */
export const meshPrintOf = (paths) => paths.reduce((sum, { points }) => sum + meshSamplesOf(points).reduce((s, p) => s + p[0] + p[1], 0), 0);

/** Box shares the audit draws: the first, the middle and the last garage. */
export const AUDIT_BOXES = CFG.boxes;

/** Every audited path of a circuit: { name, points } (drawn), for the corridor check and the mesh check. */
export const auditPathsOf = (circuit, year) => {
  if (!hasLane(circuit)) return [];
  const out = [];
  AUDIT_BOXES.forEach((box) => {
    const add = (name, frames) => frames && out.push({ name: `${name}@${box}`, points: drawPoses(circuit, frames) });
    add("session-exit", sessionExitFrames(circuit, year, box));
    add("race-exit", raceExitFrames(circuit, year, box));
    add("race-entry", entryFrames(circuit, year, box, "race"));
    add("session-entry", entryFrames(circuit, year, box, "session"));
  });
  return out;
};

export { pitBoxMetresOf, workingLaneOf };
