/**
 * HUD-PIT HP-4 (docs/manager/HUD-PIT.md §5.2 layer 3; RF-SIM-12, RF-3D-03, RF-SIM-15, RNF-02, RNF-05, RNF-07): the
 * hook three/Race3D.js calls once per car and frame for the car's sideways offset from its pose (`entry.lateral`,
 * metres, + = the side `x - sin(h)·m, y + cos(h)·m`) - the one place the view eases a car between the track and the
 * pit lane.
 *
 * The race clock places a car on the track at its engine lateral and, in the lane, on the lane's own path at the
 * engine's metres (raceClock.laneAt with `laneS`). Where one ends and the other begins the two poses are apart: the
 * engine's car is on its racing line when it reaches the lane's entry (the approach to the pit side, layer 2, is off:
 * race-pit.json pitLane.entryApproach.enabled), and a lane extracted before HP-4 starts on the track's axis. Before
 * HP-4 the drawn car jumped that gap and then crossed it diagonally at 1.6/s (§5.1). Now, on the frame the pose
 * switches between the road and the lane, the offset is set so that the drawn car stays exactly where it was (the
 * gap becomes a sideways offset from the new pose), and then it is closed at a physical lateral speed,
 * max(minLatRateMps, latPerSpeed × v) (pitLane.entryApproach.view): the car changes lane like a car, never faster
 * than its own speed allows, so the drawn displacement per frame stays within √(1 + latPerSpeed²) of the physical one.
 * Garage poses (sessions), parked cars and jumps of more than carryMaxM (a seek, a replay) are placed without a
 * transition. Away from a switch the behaviour is HP-0's: towards the racing target on the road, towards 0 parked or
 * in the lane, by `blend` this frame.
 *
 * The entry fix (07/12/2026) adds the lane the view draws (pitViewLaneOf / pitViewPoseAt) and the approach
 * (approachOffsetOf: a car that stops this lap opens to the pit side before the lane leaves the track).
 *
 * Pure apart from writing `entry.lateral` and its own fields (`pitLaneMode`, `pitLaneCarry`, `pitApproachHold`); reads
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
 *    reviewed by hand (Shanghai) is drawn as it is;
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
  // Noise of an automatic extraction: smoothed, each point moved at most smoothMaxDevM.
  const reviewed = Boolean(pit.startAtEdge || pit.endAtEdge) || pit.source !== "mesh";
  const sigma = config.smoothSigmaM;
  if (!reviewed && sigma > 0) {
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
      if (d > config.smoothMaxDevM) {
        dx *= config.smoothMaxDevM / d;
        dy *= config.smoothMaxDevM / d;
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
  const lane = { X, Y, total, N, side, edgeIn, edgeOut, leadInM, leadOutM, smoothed: !reviewed && sigma > 0 };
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

/**
 * The approach (07/12/2026): a car the view knows stops this lap (raceClock.liveCarAt `pitApproach`) opens to the pit
 * side over the last `approachM` metres before the lane leaves the track, smoothstep in metres, to the edge the drawn
 * lane starts on (pitViewLaneOf `edgeIn`, from the track's axis). The pose already holds the engine's lateral and the
 * racing line (`lateral` + `lineOffset` = its distance from the axis), so the offset that puts it there is
 * edge − that; blended with the racing target by the same weight. Null when the pose is not approaching.
 */
export const approachOffsetOf = (pose, target = 0) => {
  const a = pose && pose.pitApproach;
  if (!a || !Number.isFinite(a.toEntryM) || !Number.isFinite(a.edge) || !(a.approachM > 0)) return null;
  const w = smoothstep(1 - a.toEntryM / a.approachM);
  const axis = (Number.isFinite(pose.lateral) ? pose.lateral : 0) + (Number.isFinite(pose.lineOffset) ? pose.lineOffset : 0);
  return w * (a.edge - axis) + (1 - w) * target;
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
  if (mode !== "road") entry.pitApproachHold = false;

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
  // The approach to the lane (and, if the car did not pit after all, the way back to its line): followed at the
  // physical lateral speed, never jumped (the smoothstep in metres keeps it well under that speed).
  const approach = mode === "road" ? approachOffsetOf(pose, target) : null;
  if (approach !== null || (entry.pitApproachHold && mode === "road")) {
    const goal = approach !== null ? approach : want;
    const seconds = Number.isFinite(dt) ? dt : frameDtOf(blend, view.blendRate);
    const speed = Number.isFinite(pose.v) ? pose.v : entry.speed;
    if (seconds === null) entry.lateral = goal;
    else {
      const step = latRateOf(speed, view) * seconds;
      entry.lateral += Math.max(-step, Math.min(step, goal - entry.lateral));
    }
    entry.pitApproachHold = approach !== null || Math.abs(goal - entry.lateral) >= 1e-3;
    return entry.lateral;
  }
  entry.pitApproachHold = false;
  entry.lateral += (want - entry.lateral) * blend;
  return entry.lateral;
};

export default pitLanePose;
