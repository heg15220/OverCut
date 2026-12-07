/**
 * HUD-PIT HP-4 (docs/manager/HUD-PIT.md §5.2 layer 3; RF-SIM-12, RF-3D-03, RF-SIM-15, RNF-02, RNF-05, RNF-07): the
 * hook three/Race3D.js calls once per car and frame for the car's sideways offset from its pose (`entry.lateral`,
 * metres, + = the side `x - sin(h)·m, y + cos(h)·m`) - the one place the view eases a car between the track and the
 * pit lane.
 *
 * The race clock places a car on the track at its engine lateral and, in the lane, on the lane's own path at the
 * engine's metres (raceClock.laneAt with `laneS`). Since layer 2 (07/12/2026) the engine itself brings a car called in
 * to the pit side of the road over the approach (lateral.js lane PIT) and every reviewed lane starts on that edge, so
 * the two poses meet within the car's own margin to the edge (about a metre and a half); an unreviewed lane (Sepang)
 * still starts on the track's axis. Before HP-4 the drawn car jumped that gap and then crossed it diagonally at 1.6/s
 * (§5.1). Now, on the frame the pose
 * switches between the road and the lane, the offset is set so that the drawn car stays exactly where it was (the
 * gap becomes a sideways offset from the new pose), and then it is closed at a physical lateral speed,
 * max(minLatRateMps, latPerSpeed × v) (pitLane.entryApproach.view): the car changes lane like a car, never faster
 * than its own speed allows, so the drawn displacement per frame stays within √(1 + latPerSpeed²) of the physical one.
 * Garage poses (sessions), parked cars and jumps of more than carryMaxM (a seek, a replay) are placed without a
 * transition. Away from a switch the behaviour is HP-0's: towards the racing target on the road, towards 0 parked or
 * in the lane, by `blend` this frame.
 *
 * The entry fix (07/12/2026) adds the lane the view draws (pitViewLaneOf / pitViewPoseAt). Its own approach (the
 * drawn car opening to the pit side while the engine's stayed on its line) went with layer 2: the engine does it.
 *
 * Pure apart from writing `entry.lateral` and its own fields (`pitLaneMode`, `pitLaneCarry`); reads
 * `entry.last` (the previous drawn position) and no clock of its own, so the same frames give the same picture
 * (RNF-05). No allocation per frame (RNF-02).
 */

import pitBalance from "../data/balance/race-pit.json";
import { lineGeometryFor } from "../engine/trackData";
import { pitLaneAlong, poseAt } from "../engine/trackGeometry";
import { laneGeometry } from "../engine/sim/pitLane";

const VIEW = pitBalance.pitLane.entryApproach.view;
const LANE_VIEW = VIEW.lane;

const smoothstep = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const fracOf = (v) => v - Math.floor(v);

// ------------------------------------------------------------------ the lane the view draws

/**
 * HUD-PIT HP-4 layer 3, the entry fix (07/12/2026; RF-SIM-12, RF-3D-03, RNF-02, RNF-07): the pit lane as the view
 * DRAWS it, indexed by the engine's own metres along its lane (`laneS`, pitLane.js laneGeometry on
 * `circuit.pit.path`), so a car drawn at the engine's metres is where the engine has it along the lane - its box, the
 * limiter, the white line - and only its sideways placement is the view's:
 *
 *  - automatic mesh lanes (no hand review: neither `startAtEdge` nor `endAtEdge`) carry the extraction's noise - in
 *    Bahrain ±3 m sideways with a ~60 m period, turns of up to ±18° between the garages - which a car following the
 *    polyline shows as a wiggle and a car stopping on it as a car standing across its box. The view draws them
 *    through a Gaussian smoothing along the arc (`smoothSigmaM`), each point moved at most `smoothMaxDevM`; a lane
 *    reviewed by hand (HP-4 layer 1: every mesh lane but Sepang's) keeps the snap to the ribbon's centre, whose
 *    wiggle of a few decimetres would still stand a stopped car up to 4° across its box: it gets the same smoothing,
 *    each point moved at most `reviewedMaxDevM` (well inside the 2 m of criterion 7.2);
 *  - its first `leadInM` metres blend from the track's pit-side edge (`edgeIn`: the engine's half width there less
 *    `edgeInsetM`, along the track from the entry) into the lane, so the car leaves the track from its edge and turns
 *    off it gradually, never at the angle of an extracted lane that starts on the track's axis (Bahrain: ~30° within
 *    6 m); the last `leadOutM` metres blend the same way onto the edge at the exit. leadIn ends `clearM` beyond the
 *    edge plus `leadInExtraM`, inside [leadInMinM, leadInMaxM] and `boxClearM` short of the first garage (the lead-out as far after the last).
 *
 * Returns { X, Y (Float64Array, one point per engine metre 0..N, N = ⌈total⌉), total, side, edgeIn, edgeOut, leadInM,
 * leadOutM, smoothed } or null without a lane. Cached per lane path. Pure (RNF-05): the engine never reads it.
 */
const viewLaneCache = new WeakMap();
export const pitViewLaneOf = (circuit, config = LANE_VIEW) => {
  const pit = circuit && circuit.pit;
  if (!pit || !Array.isArray(pit.path) || pit.path.length < 2) return null;
  const known = viewLaneCache.get(pit.path);
  if (known && known.config === config) return known.lane;
  const path = pit.path;
  const along = pitLaneAlong(circuit);
  const total = along[along.length - 1];
  const N = Math.max(1, Math.ceil(total));
  // The engine's point at metre m: linear on the polyline (pitLane.js laneGeometry measures the same way).
  const ex = new Float64Array(N + 1);
  const ey = new Float64Array(N + 1);
  let k = 1;
  for (let m = 0; m <= N; m += 1) {
    const s = Math.min(total, m);
    while (k < along.length - 1 && along[k] < s) k += 1;
    const t = Math.max(0, Math.min(1, (s - along[k - 1]) / (along[k] - along[k - 1] || 1)));
    ex[m] = path[k - 1].x + (path[k].x - path[k - 1].x) * t;
    ey[m] = path[k - 1].y + (path[k].y - path[k - 1].y) * t;
  }
  const X = Float64Array.from(ex);
  const Y = Float64Array.from(ey);
  // Noise of an automatic extraction: smoothed, each point moved at most smoothMaxDevM (a reviewed lane: reviewedMaxDevM).
  const reviewed = Boolean(pit.startAtEdge || pit.endAtEdge) || pit.source !== "mesh";
  const sigma = config.smoothSigmaM;
  const maxDev = pit.source !== "mesh" ? 0 : reviewed ? config.reviewedMaxDevM : config.smoothMaxDevM;
  if (maxDev > 0 && sigma > 0) {
    const reach = Math.ceil(sigma * 3);
    const w = new Float64Array(reach + 1);
    for (let j = 0; j <= reach; j += 1) w[j] = Math.exp(-(j * j) / (2 * sigma * sigma));
    for (let m = 0; m <= N; m += 1) {
      let sx = 0;
      let sy = 0;
      let sw = 0;
      for (let j = -reach; j <= reach; j += 1) {
        const q = m + j;
        if (q < 0 || q > N) continue;
        const wj = w[Math.abs(j)];
        sx += ex[q] * wj;
        sy += ey[q] * wj;
        sw += wj;
      }
      let dx = sx / sw - ex[m];
      let dy = sy / sw - ey[m];
      const d = Math.hypot(dx, dy);
      if (d > maxDev) {
        dx *= maxDev / d;
        dy *= maxDev / d;
      }
      X[m] = ex[m] + dx;
      Y[m] = ey[m] + dy;
    }
  }
  // The track's pit-side edge at the entry and at the exit (the engine's measured half widths, wl/wr).
  const side = pit.side >= 0 ? 1 : -1;
  const geo = lineGeometryFor(circuit);
  const n = circuit.points.length;
  const halfAt = (share) => {
    const i = Math.floor(fracOf(share) * n) % n;
    const half = side > 0 ? geo.wr && geo.wr[i] : geo.wl && geo.wl[i];
    return Number.isFinite(half) && half > 0 ? half : 6;
  };
  const edgeIn = side * Math.max(0, halfAt(pit.entry) - config.edgeInsetM);
  const edgeOut = side * Math.max(0, halfAt(pit.exit) - config.edgeInsetM);
  const length = circuit.length;
  const roadPoint = (share, offset) => {
    const p = poseAt(circuit, share);
    return { x: p.x - Math.sin(p.heading) * offset, y: p.y + Math.cos(p.heading) * offset, heading: p.heading };
  };
  // Where the lane is clear of the road: `clearM` beyond the edge, measured against the track alongside.
  const offRoad = (m, share, edge) => {
    const p = poseAt(circuit, share);
    const lat = (X[m] - p.x) * -Math.sin(p.heading) + (Y[m] - p.y) * Math.cos(p.heading);
    return side * lat >= Math.abs(edge) + config.edgeInsetM + config.clearM;
  };
  const marks = laneGeometry(circuit);
  // Never into the garages: the blends end before the first box and start after the last one.
  const firstBox = marks && Number.isFinite(marks.boxFromS) ? marks.boxFromS : null;
  const lastBox = marks && Number.isFinite(marks.slotTo) ? Math.max(marks.slotTo, Number.isFinite(marks.boxToS) ? Math.min(marks.boxToS, marks.lineS) : marks.slotTo) : null;
  const capOf = (room) => Math.max(0, Math.min(config.leadInMaxM, room));
  let clearIn = N;
  for (let m = 0; m <= N; m += 1) if (offRoad(m, pit.entry + m / length, edgeIn)) { clearIn = m; break; }
  let clearOut = N;
  for (let m = 0; m <= N; m += 1) if (offRoad(N - m, pit.exit - m / length, edgeOut)) { clearOut = m; break; }
  const room = Math.max(0, N / 2 - config.boxClearM);
  const leadInM = capOf(Math.min(room, firstBox !== null ? firstBox - config.boxClearM : room, Math.max(config.leadInMinM, clearIn + config.leadInExtraM)));
  const leadOutM = capOf(Math.min(room, lastBox !== null ? total - lastBox - config.boxClearM : room, Math.max(config.leadInMinM, clearOut + config.leadInExtraM)));
  for (let m = 0; m <= N && m < leadInM; m += 1) {
    const r = roadPoint(pit.entry + m / length, edgeIn);
    const w = smoothstep(m / leadInM);
    X[m] = r.x + (X[m] - r.x) * w;
    Y[m] = r.y + (Y[m] - r.y) * w;
  }
  for (let j = 0; j <= N && j < leadOutM; j += 1) {
    const m = N - j;
    const r = roadPoint(pit.exit - j / length, edgeOut);
    const w = smoothstep(j / leadOutM);
    X[m] = r.x + (X[m] - r.x) * w;
    Y[m] = r.y + (Y[m] - r.y) * w;
  }
  const lane = { X, Y, total, N, side, edgeIn, edgeOut, leadInM, leadOutM, smoothed: maxDev > 0 && sigma > 0, maxDev };
  viewLaneCache.set(path, { config, lane });
  return lane;
};

/**
 * The drawn pose `metres` along the lane (the engine's laneS): position on pitViewLaneOf, linear between its metres,
 * heading from the points `headingSpanM` around it (the lane's own direction, so a car stopped in its box stands along
 * it). `leadIn`/`leadOut` say whether the point is in the blend from or onto the track's edge.
 */
export const pitViewPoseAt = (circuit, metres, lane = pitViewLaneOf(circuit)) => {
  if (!lane) return null;
  const m = Math.max(0, Math.min(lane.total, Number.isFinite(metres) ? metres : 0));
  const i = Math.min(lane.N - 1, Math.floor(m));
  const t = m - i;
  const x = lane.X[i] + (lane.X[i + 1] - lane.X[i]) * t;
  const y = lane.Y[i] + (lane.Y[i + 1] - lane.Y[i]) * t;
  const a = Math.max(0, i - 2);
  const b = Math.min(lane.N, i + 3);
  const heading = Math.atan2(lane.Y[b] - lane.Y[a], lane.X[b] - lane.X[a]);
  return { x, y, heading, leadIn: m < lane.leadInM, leadOut: m > lane.total - lane.leadOutM };
};

// ------------------------------------------------------------------ fast lane and working lane

const WORKING = VIEW.workingLane;
const STOP_PHASES = new Set(["BOX_APPROACH", "QUEUE", "STATIONARY", "RELEASE"]);

/**
 * HUD-PIT HP-4/HP-5, the working lane (07/12/2026; RF-SIM-12, RF-3D-03, RF-3D-04, RNF-07): a real pit lane has two
 * lanes - the FAST lane, where cars drive at the limiter, and the WORKING lane next to the garages, where the crews
 * wait in their boxes. The engine has one line (its metres along circuit.pit.path, the centre of the lane's asphalt on
 * every reviewed mesh lane); the view draws a car on the fast lane, `fast` metres from that line towards the track,
 * and only the car stopping at its box moves over to the working lane, `work` metres towards the garages, in the
 * last `shiftInM` before it and back over `shiftOutM` after it. The two lanes exist only along the garages: off them
 * (the access road, the exit road) the car is drawn on the lane's own line. Widths: race-pit.json
 * pitLane.entryApproach.view.workingLane - the lane's measured asphalt width per circuit (extract_pitlane.py widthM,
 * capped at maxLaneWidthM: the wider measures take in the garage apron) and, where the mesh was measured, the room
 * from the lane's line to the first wall, fence or post on each side along the garages (trackRoomM, garageRoomM):
 * neither lane comes closer to them than carHalfM + wallMarginM. Signs: + = the garage side (circuit.pit.side).
 * Returns { fast, work, side, width }. Pure.
 */
export const workingLaneOf = (circuit, config = WORKING) => {
  const pit = circuit && circuit.pit;
  const side = pit && pit.side < 0 ? -1 : 1;
  const id = circuit && (circuit.splineId || circuit.layoutId);
  const own = config.byCircuit && id ? config.byCircuit[id] : null;
  const measured = own && Number.isFinite(own.widthM) ? own.widthM : config.laneWidthM;
  const width = Math.max(config.minLaneWidthM, Math.min(config.maxLaneWidthM, measured));
  const keep = config.carHalfM + config.wallMarginM;
  const trackRoom = own && Number.isFinite(own.trackRoomM) ? own.trackRoomM : Infinity;
  const garageRoom = own && Number.isFinite(own.garageRoomM) ? own.garageRoomM : Infinity;
  // The fast lane keeps off the pit wall: negative (towards the garages) where the lane's line itself runs closer to
  // it than a car's half width and the margin (Spa, Monaco). The working lane is at least minSeparationM from the
  // fast lane (a stop's crew reaches about 2 m out from its car), never closer to the garages than `keep`.
  const fast = Math.min(config.fastShare * width, trackRoom - keep);
  const work = Math.max(0, Math.min(Math.max(config.workShare * width, config.minSeparationM - fast), garageRoom - keep));
  return { fast, work, side, width };
};

/**
 * The engine's box of `car` in metres along the lane: race.js boxSlot spread over laneGeometry's measured garages
 * (stepRace.js laneSetup: slotFrom + (slotTo − slotFrom) × boxSlot), the middle garage without one. Null off a lane.
 */
export const pitBoxMetresOf = (circuit, car) => {
  if (!circuit || !Array.isArray(circuit.points) || !circuit.pit || !Array.isArray(circuit.pit.path) || circuit.pit.path.length < 2) return null;
  const geo = laneGeometry(circuit);
  if (!geo || !Number.isFinite(geo.slotFrom)) return null;
  const share = car && Number.isFinite(car.boxSlot) ? Math.min(1, Math.max(0, car.boxSlot)) : 0.5;
  return geo.slotFrom + (geo.slotTo - geo.slotFrom) * share;
};

/**
 * The sideways offset (m, + right of travel) of a car `metres` along the lane: towards the track on the fast lane
 * along the garages (in full from `shiftInM + shiftOutM` short of the first box to as far past the last one, eased
 * over `fastRampM` outside that and never past the lane's ends, so the car leaves and rejoins the road where the lane
 * does and drives the access and exit roads on the lane's line), over to the working lane for the car `stopping` at
 * its box `boxM` - reached `queueReachM` short of the box (0: a car queueing behind its team-mate, pitLane.queueOffsetMetres
 * short of the box, waits half way over; with more, the car entering the next box swung across the crew of the box
 * before it where the garages are 18 m apart, Spa) and kept while it stands
 * there - and back after it. `total` = the lane's length. Pure (RNF-05: the same metres give the same picture).
 */
export const pitLaneSideOffset = ({ circuit, metres, total, boxM = null, stopping = false, config = WORKING, queueOffsetM = config.queueReachM }) => {
  if (!Number.isFinite(metres)) return 0;
  const lanes = workingLaneOf(circuit, config);
  const end = Number.isFinite(total) ? total : Infinity;
  const geo = circuit && Array.isArray(circuit.points) && circuit.pit && Array.isArray(circuit.pit.path) && circuit.pit.path.length > 1 ? laneGeometry(circuit) : null;
  let ramp = 1;
  if (config.fastRampM > 0) {
    const pad = config.shiftInM + config.shiftOutM;
    const from = geo && Number.isFinite(geo.slotFrom) ? geo.slotFrom - pad : 0;
    const to = geo && Number.isFinite(geo.slotTo) ? geo.slotTo + pad : end;
    ramp = smoothstep((metres - (from - config.fastRampM)) / config.fastRampM) * smoothstep((to + config.fastRampM - metres) / config.fastRampM);
    // Both ends of the lane on its own line, whatever the garages' place.
    ramp *= smoothstep(metres / config.minRampM) * (Number.isFinite(end) ? smoothstep((end - metres) / config.minRampM) : 1);
  }
  let toWork = 0;
  if (stopping && Number.isFinite(boxM)) {
    const reach = boxM - queueOffsetM;
    if (metres <= reach) toWork = config.shiftInM > 0 ? smoothstep((metres - (reach - config.shiftInM)) / config.shiftInM) : 1;
    else if (metres <= boxM) toWork = 1;
    else toWork = config.shiftOutM > 0 ? 1 - smoothstep((metres - boxM) / config.shiftOutM) : 0;
  }
  const fast = -lanes.side * lanes.fast * ramp;
  return fast + (lanes.side * lanes.work - fast) * toWork;
};

/** Whether a pose in the lane is a car that stops at its box this pass (its plan, or a stopping phase of the engine). */
export const stopsThisPass = (pose) => Boolean(pose && (pose.stopPlan || pose.stopped || STOP_PHASES.has(pose.pitPhase)));

/**
 * Where `car`'s crew waits and its car stops: the box on the working lane - the drawn lane at the engine's box metres,
 * moved `work` towards the garages - with the lane's heading. { x, y, heading, metres } or null without a lane.
 */
export const pitBoxPoseOf = (circuit, car) => {
  const metres = pitBoxMetresOf(circuit, car);
  if (metres === null) return null;
  const at = pitViewPoseAt(circuit, metres);
  if (!at) return null;
  const lanes = workingLaneOf(circuit);
  const off = lanes.side * lanes.work;
  return { x: at.x - Math.sin(at.heading) * off, y: at.y + Math.cos(at.heading) * off, heading: at.heading, metres };
};

/** The frame's seconds from Race3D's blend `1 − e^(−blendRate·dt)` (null when the blend is total). */
export const frameDtOf = (blend, rate = VIEW.blendRate) => {
  if (!(blend < 1)) return null;
  if (!(blend > 0)) return 0;
  return -Math.log(1 - blend) / rate;
};

/** The lateral speed (m/s) a drawn car closes a road ↔ lane gap at: max(minLatRateMps, latPerSpeed × v). */
export const latRateOf = (speed, view = VIEW) => Math.max(view.minLatRateMps, view.latPerSpeed * Math.max(0, Number.isFinite(speed) ? speed : 0));

/** Where the pose puts the car: the road, the pit lane or (sessions) the garage; null when it is not drawn moving. */
export const poseModeOf = (pose) => {
  if (!pose || pose.parked || pose.gone || pose.onGrid) return null;
  if (pose.garage) return "garage";
  return pose.inPit ? "lane" : "road";
};

/**
 * @param {object} entry  Race3D's per-car record (reads `last` {x, z}, `speed`; writes `lateral`, `pitLaneMode`, `pitLaneCarry`)
 * @param {object} pose   the car's pose this frame (raceClock.liveCarAt / carAt: x, y, heading, `inPit`, `garage`, `parked`, `v`)
 * @param {{target?: number, blend?: number, dt?: number, view?: object}} opts  the racing target (m), this frame's blend
 *        (0..1) and, if the caller knows it, the frame's seconds (else recovered from the blend)
 * @returns {number} the new `entry.lateral`
 */
export const pitLanePose = (entry, pose, { target = 0, blend = 1, dt = undefined, view = VIEW } = {}) => {
  const mode = poseModeOf(pose);
  const was = entry.pitLaneMode;
  entry.pitLaneMode = mode;
  const want = pose.parked || pose.inPit ? 0 : target;
  const switched = (was === "road" && mode === "lane") || (was === "lane" && mode === "road");
  if (switched && entry.last && Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.heading)) {
    // Keep the drawn car where it was: the gap to the new pose, as a sideways offset from it.
    const nx = -Math.sin(pose.heading);
    const ny = Math.cos(pose.heading);
    const dx = entry.last.x - pose.x;
    const dz = entry.last.z - pose.y;
    if (Math.hypot(dx, dz) <= view.carryMaxM) {
      entry.lateral = dx * nx + dz * ny;
      entry.pitLaneCarry = true;
    } else entry.pitLaneCarry = false;
  } else if (mode !== "road" && mode !== "lane") entry.pitLaneCarry = false;

  if (entry.pitLaneCarry) {
    const seconds = Number.isFinite(dt) ? dt : frameDtOf(blend, view.blendRate);
    const speed = Number.isFinite(pose.v) ? pose.v : entry.speed;
    const diff = want - entry.lateral;
    if (seconds === null) entry.lateral = want;
    else {
      const step = latRateOf(speed, view) * seconds;
      entry.lateral += Math.max(-step, Math.min(step, diff));
    }
    if (Math.abs(want - entry.lateral) < 1e-3) {
      entry.lateral = want;
      entry.pitLaneCarry = false;
    }
    return entry.lateral;
  }
  entry.lateral += (want - entry.lateral) * blend;
  return entry.lateral;
};

export default pitLanePose;
