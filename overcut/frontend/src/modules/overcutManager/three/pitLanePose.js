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
import atlasPits from "../data/balance/atlas-pits.json";
import PIT_GARAGES from "../data/pit-garages.json";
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
const roomLaneCache = new WeakMap();
export const pitViewLaneOf = (circuit, config = LANE_VIEW, { room: withRoom = true } = {}) => {
  const pit = circuit && circuit.pit;
  if (!pit || !Array.isArray(pit.path) || pit.path.length < 2) return null;
  const cache = withRoom ? roomLaneCache : viewLaneCache;
  const known = cache.get(pit.path);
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
  // PF-1 a: away from a measured wall closer than a car's half width and the margin (laneRoomOf), before the blends.
  const walls = withRoom ? laneRoomOf(circuit) : null;
  if (walls) {
    const sideSign = pit.side >= 0 ? 1 : -1;
    for (let m = 0; m <= N; m += 1) {
      const sh = walls.shift[Math.min(m, walls.shift.length - 1)];
      if (!sh) continue;
      const a = Math.max(0, m - 2);
      const b = Math.min(N, m + 2);
      const h = Math.atan2(Y[b] - Y[a], X[b] - X[a]);
      X[m] -= Math.sin(h) * sh * sideSign;
      Y[m] += Math.cos(h) * sh * sideSign;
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
  // Atlas links already include the curve joining the lane to the road.
  const capOf = (room) => pit.atlas ? 0 : Math.max(0, Math.min(config.leadInMaxM, room));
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
  // PF-1 a: a blend never cuts across the gore between the track and the lane (Shanghai's entry: 1.3 m beyond both,
  // on the grass): a blended point neither on the track (its measured half width at the share alongside) nor within
  // the lane's half width (less the margin) of the lane's own line is pulled back towards that line until it is.
  const lim = Math.max(1, workingLaneOf(circuit).width / 2 - config.edgeInsetM);
  const guard = (m, share) => {
    const p = poseAt(circuit, share);
    const lat = (X[m] - p.x) * -Math.sin(p.heading) + (Y[m] - p.y) * Math.cos(p.heading);
    if (side * lat <= halfAt(share) && side * lat >= -halfAt(share)) return;
    const dx = X[m] - ex[m];
    const dy = Y[m] - ey[m];
    const d = Math.hypot(dx, dy);
    if (d <= lim) return;
    X[m] = ex[m] + (dx * lim) / d;
    Y[m] = ey[m] + (dy * lim) / d;
  };
  const pulled = [];
  const guardAt = (m, share) => {
    const x = X[m];
    const y = Y[m];
    guard(m, share);
    if (X[m] !== x || Y[m] !== y) pulled.push(m);
  };
  for (let m = 0; m <= N && m < leadInM; m += 1) guardAt(m, pit.entry + m / length);
  for (let j = 0; j <= N && j < leadOutM; j += 1) guardAt(N - j, pit.exit - j / length);
  // The pulled points smoothed into their neighbours (no kink in the drawn heading), the ends kept on the track.
  if (pulled.length) {
    const r = 4;
    const smoothRange = (a, b) => {
      const sx = Float64Array.from(X);
      const sy = Float64Array.from(Y);
      for (let m = Math.max(1, a); m <= Math.min(N - 1, b); m += 1) {
        let wx = 0;
        let wy = 0;
        let w = 0;
        for (let j = -r; j <= r; j += 1) {
          const q = Math.max(0, Math.min(N, m + j));
          const wj = r + 1 - Math.abs(j);
          wx += sx[q] * wj;
          wy += sy[q] * wj;
          w += wj;
        }
        X[m] = wx / w;
        Y[m] = wy / w;
      }
    };
    const atEntry = pulled.filter((m) => m < N / 2);
    const atExit = pulled.filter((m) => m >= N / 2);
    for (let pass = 0; pass < 2; pass += 1) {
      if (atEntry.length) smoothRange(Math.min(...atEntry) - r, Math.max(...atEntry) + r);
      if (atExit.length) smoothRange(Math.min(...atExit) - r, Math.max(...atExit) + r);
    }
  }
  const lane = { X, Y, total, N, side, edgeIn, edgeOut, leadInM, leadOutM, smoothed: maxDev > 0 && sigma > 0, maxDev, walls };
  cache.set(path, { config, lane });
  return lane;
};

/**
 * PF-1 a (PISTA-FLUIDA.md §2; RF-3D-03, RNF-07): the walls along the lane, measured on the mesh at a car's height from
 * the line the view draws without them (data/pit-garages.json roomTrack / roomGarage, tools/assets/pit_garages.mjs),
 * one value per engine metre: `track[m]` / `garage[m]` the room (m) towards the track and towards the garages, each the
 * minimum over ±roomDilateM then smoothed (roomSigmaM; never more than the room really there), and `shift[m]` (m, +
 * towards the garages, at most maxShiftM) that keeps carHalfM + wallMarginM from a wall on the track side (the pit wall:
 * the garage side, where the crews stand, keeps the working lane's design); with walls close
 * on both sides the lane's own line runs through an obstacle and nothing is shifted or clamped there (a fault of the
 * lane for review.pit, reported by the audit's lane-raw paths). Null without a measure for this very lane (the lane's length
 * differs: a regenerated lane is measured again). Cached per lane path. Pure (RNF-05).
 */
const roomCache = new WeakMap();
export const laneRoomOf = (circuit, config = WORKING) => {
  const pit = circuit && circuit.pit;
  if (!pit || !Array.isArray(pit.path) || pit.path.length < 2) return null;
  if (roomCache.has(pit.path)) return roomCache.get(pit.path);
  const id = circuit.splineId;
  const measured = id && PIT_GARAGES.circuits ? PIT_GARAGES.circuits[id] : null;
  const along = pitLaneAlong(circuit);
  const total = along[along.length - 1];
  let out = null;
  if (measured && Array.isArray(measured.roomTrack) && Math.abs(measured.laneTotal - total) <= PIT_GARAGES.laneTolM) {
    const N = Math.max(1, Math.ceil(total));
    const keep = config.carHalfM + config.wallMarginM;
    const reach = PIT_GARAGES.roomReachM;
    const raw = (arr) => {
      const v = new Float64Array(N + 1).fill(reach);
      for (let m = 0; m <= N; m += 1) {
        const k = m - measured.roomFromS;
        if (k >= 0 && k < arr.length && Number.isFinite(arr[k])) v[m] = arr[k];
      }
      return v;
    };
    const filtered = (v) => {
      const d = Math.max(0, Math.round(config.roomDilateM + 3 * config.roomSigmaM));
      const lo = new Float64Array(N + 1);
      for (let m = 0; m <= N; m += 1) {
        let best = Infinity;
        for (let j = Math.max(0, m - d); j <= Math.min(N, m + d); j += 1) best = Math.min(best, v[j]);
        lo[m] = best;
      }
      if (!(config.roomSigmaM > 0)) return lo;
      const r = Math.ceil(3 * config.roomSigmaM);
      const sm = new Float64Array(N + 1);
      for (let m = 0; m <= N; m += 1) {
        let sum = 0;
        let w = 0;
        for (let j = -r; j <= r; j += 1) {
          const q = m + j;
          if (q < 0 || q > N) continue;
          const wj = Math.exp(-(j * j) / (2 * config.roomSigmaM * config.roomSigmaM));
          sum += lo[q] * wj;
          w += wj;
        }
        sm[m] = sum / w;
      }
      return sm;
    };
    const track = filtered(raw(measured.roomTrack));
    const garage = filtered(raw(measured.roomGarage));
    const shift = new Float64Array(N + 1);
    for (let m = 0; m <= N; m += 1) {
      const push = Math.max(0, keep - track[m]);
      const pull = Math.max(0, keep - garage[m]);
      // Walls close on both sides: the line itself runs through an obstacle (a barrier's end, the wall between an exit
      // road and the track) - a fault of the lane, not something a sideways nudge can mend (left to review.pit).
      // Only the track side moves the lane: the pit wall along the fast lane. The garage side (the working lane, where
      // the crews stand and the cars stop, three/pitCrewRig.js) keeps its design; its walls are the audit's to report.
      // Faded out continuously as the garage side closes in too (no jump where it does).
      const sh = push * (1 - smoothstep(pull / keep));
      shift[m] = Math.max(-config.maxShiftM, Math.min(config.maxShiftM, sh));
    }
    out = { track, garage, shift, keep, N };
  }
  roomCache.set(pit.path, out);
  return out;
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
  const atlas = circuit?.pit?.atlas;
  // RF-SIM-12 / RF-3D-03. The final Atlas sample can be less than a
  // metre from its predecessor. Reach the true end before rejoining.
  const t = atlas && i === lane.N - 1 ? (m - i) / (lane.total - i || 1) : m - i;
  const x = lane.X[i] + (lane.X[i + 1] - lane.X[i]) * t;
  const y = lane.Y[i] + (lane.Y[i + 1] - lane.Y[i]) * t;
  const a = Math.max(0, i - 2);
  const b = Math.min(lane.N, i + 3);
  let dx = lane.X[b] - lane.X[a], dy = lane.Y[b] - lane.Y[a];
  if (atlas) {
    // At a curved stall a snapped tangent can move the offset car
    // backwards as laneS increases. Blend secants at the two stations
    // before atan2, so the direction is continuous across ±π too.
    const u = Math.min(lane.N, i + 2), v = Math.max(0, i - 1);
    dx = (1 - t) * (lane.X[u] - lane.X[a]) + t * (lane.X[b] - lane.X[v]);
    dy = (1 - t) * (lane.Y[u] - lane.Y[a]) + t * (lane.Y[b] - lane.Y[v]);
  }
  const heading = Math.atan2(dy, dx);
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
  if (pit?.atlas) return { ...atlasPits[pit.kind], side };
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
  const offset = fast + (lanes.side * lanes.work - fast) * toWork;
  // PF-1 a: the fast lane no closer to the measured pit wall than a car's half width and the margin (laneRoomOf, the
  // room left after the drawn lane's own shift), in garage-side metres g: g ≥ keep − track. Not where the line itself
  // runs through an obstacle (walls close on both sides: a fault of the lane, review.pit).
  const walls = laneRoomOf(circuit, config);
  if (!walls) return offset;
  // Between the metres, linearly (no step from one metre to the next).
  const at = (arr) => {
    const x = Math.max(0, Math.min(walls.N, metres));
    const i = Math.min(walls.N - 1, Math.floor(x));
    return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
  };
  const lo = walls.keep - (at(walls.track) + at(walls.shift));
  const pinched = smoothstep(Math.max(0, walls.keep - at(walls.garage)) / walls.keep);
  const g = offset * lanes.side;
  // Never closer to the working lane than minSeparationM (the crews reach about 2 m out from their car).
  const clamped = g + (Math.max(Math.min(lo, lanes.work - config.minSeparationM), g) - g) * (1 - pinched);
  return clamped * lanes.side;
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
  // The stopping car's own offset there (the working lane, kept off the measured walls: pitLaneSideOffset).
  const off = pitLaneSideOffset({ circuit, metres, total: pitLaneAlong(circuit)[pitLaneAlong(circuit).length - 1], boxM: metres, stopping: true });
  return { x: at.x - Math.sin(at.heading) * off, y: at.y + Math.cos(at.heading) * off, heading: at.heading, metres };
};

/**
 * PF-1 (PISTA-FLUIDA.md §2; RF-SIM-12, RF-3D-03): the lateral (m off the racing line, + right of travel, the engine's
 * `lat`) of a car on the pit side of the road at lap share `d`: the measured half width on that side less the margin
 * (trackData lineGeometryFor wl / wr, marginM; never a kerb's reach - the pit side of a straight is often a wall), as
 * lateral.js exitLatAt puts a car out of the lane (PIT_EXIT) and lane PIT one called in. 0 without measured widths.
 */
export const pitSideLateralAt = (circuit, d) => {
  const geo = lineGeometryFor(circuit);
  if (!geo.wl || !geo.wr) return 0;
  const n = circuit.points.length;
  const f = fracOf(d) * n;
  const i = Math.floor(f) % n;
  const j = (i + 1) % n;
  const k = f - Math.floor(f);
  const side = circuit.pit && circuit.pit.side < 0 ? -1 : 1;
  // On the asphalt, its margin in (the pit side of a straight is often a wall: no kerb reach here).
  const half = side > 0 ? geo.wr[i] + (geo.wr[j] - geo.wr[i]) * k : geo.wl[i] + (geo.wl[j] - geo.wl[i]) * k;
  const edge = side * Math.max(0, half - geo.marginM);
  const line = geo.offsets[i] + (geo.offsets[j] - geo.offsets[i]) * k;
  return edge - line;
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
export const pitLanePose = (entry, pose, { target = 0, blend = 1, dt = undefined, view = VIEW, atlas = false } = {}) => {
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
      // Atlas connectors already turn into the lane. Ease away any large
      // road offset before the first stall, even when stuck in a queue.
      const ease = atlas && mode === "lane" ? Math.abs(diff) * (1 - Math.exp(-view.blendRate * seconds)) : 0;
      const step = Math.max(latRateOf(speed, view) * seconds, ease);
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
