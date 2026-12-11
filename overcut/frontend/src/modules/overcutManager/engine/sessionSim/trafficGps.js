/**
 * PISTA-FLUIDA PF-2 (b): the traffic «GPS» of practice and qualifying (RF-WKD-02, RF-WKD-03, RF-SIM-01, RF-SIM-07,
 * RF-SIM-15, RNF-05, RNF-07).
 *
 * Every car on a slow lap (out-lap, cool-down, fuel burn, in-lap, an aborted lap) knows where the cars behind it are,
 * what they are doing and how many seconds away they are: session.js predicts, from the lap timelines themselves, when
 * each faster car behind will reach it. When a car on a timed lap (or pushing into one from the last corner) will be on
 * it within the era's warning (sessions.json traffic.yield.warnSec, by era and circuit), the slow car moves off the
 * racing line to the side with the room (away from the line - what the timed car needs), lifts a little while it goes
 * by and comes back onto the line once it is clear. It never starts a move inside a braking zone or a corner (the trace
 * braking or a corner's span): there it waits, and a timed car that reaches it before it could move is held up - the
 * `impeding` of SES-8, with its loss as a lift of the timed car behind the slow one. The meeting's draws are SES-8's
 * (stepSession.js drawImpeding, four per meeting from the timed car's traffic stream): a slow driver who misjudges it
 * (traffic.impeding.chance) moves late (yield.reactLateSec before the car arrives) and holds the timed car up as well.
 * A car that catches another one that is not giving way (a timed car, or one that could not move) goes round it on the
 * other side where it can.
 *
 * The sideways moves are the engine's: car.lat [{at, from, to, dur}] (metres off the racing line, + to the right of
 * travel, eased with a smoothstep at most yield.latRateMps sideways), decided at a step and starting at its end, so the
 * view (components/sessionClock.js sessionCarAt → three/racingLine.js onRacingLine) draws exactly what the engine has
 * and never a move it later takes back. This file holds the pure parts: the lateral reading, the zones where a car may
 * move, the side and how far.
 */

import balance from "../../data/balance/sessions.json";
import { LATERAL, lateralSpecFor } from "../sim/lateral";
import { lineAt, roadRoomAt } from "../trackData";

export const YIELD = balance.traffic.yield;

const smooth = (u) => {
  const x = u <= 0 ? 0 : u >= 1 ? 1 : u;
  return x * x * (3 - 2 * x);
};

/** Metres off the racing line (+ right of travel) of `car` at session time `tau`, from its sideways moves. */
export const lateralAt = (car, tau) => {
  const moves = car?.lat;
  if (!moves || !moves.length) return 0;
  for (let i = moves.length - 1; i >= 0; i -= 1) {
    const move = moves[i];
    if (move.at <= tau + 1e-9) return move.from + (move.to - move.from) * smooth((tau - move.at) / move.dur);
  }
  return 0;
};

/** Where the car's last move takes it (0 without one). */
export const lateralTargetOf = (car) => (car?.lat?.length ? car.lat[car.lat.length - 1].to : 0);

/**
 * Start a sideways move of `car` at `at` towards `to` metres, at most `rate` m/s sideways (a smoothstep peaks at 1,5
 * times its mean rate) and never shorter than yield.minMoveSec. Nothing if it is already going there.
 */
export const moveLateral = (car, at, to, rate) => {
  if (!car.lat) car.lat = [];
  if (Math.abs(lateralTargetOf(car) - to) < 1e-3) return false;
  const from = lateralAt(car, at);
  const dur = Math.max(YIELD.minMoveSec, (1.5 * Math.abs(to - from)) / Math.max(1e-6, rate));
  car.lat.push({ at, from: Math.round(from * 1000) / 1000, to, dur: Math.round(dur * 1000) / 1000 });
  return true;
};

/** The era's warning row (yield.warnSec.eras) and the circuit's own, if it has one (yield.byCircuit). Seconds. */
export const warnSecOf = (year, circuitId = null) => {
  const row = YIELD.warnSec.eras.find((entry) => year >= entry.from && year <= entry.to) || YIELD.warnSec.eras[YIELD.warnSec.eras.length - 1];
  const own = circuitId ? YIELD.byCircuit[circuitId] : null;
  return own && Number.isFinite(own.warnSec) ? own.warnSec : row.sec;
};

/** How far off the line a car must be for another to pass it on the line: the era's width, the clearance and the margin. */
export const yieldOffsetOf = (year) => {
  const spec = lateralSpecFor(year);
  return spec.carWidth + LATERAL.clearanceMetres + YIELD.marginM;
};

/** The centre-to-centre gap two cars side by side need (era's width and clearance). */
export const sideBySideOf = (year) => {
  const spec = lateralSpecFor(year);
  return spec.carWidth + LATERAL.clearanceMetres;
};

const zoneCache = new WeakMap();

/**
 * Where on the lap a car may move sideways (1) or not (0): not where the era's trace brakes (a braking zone) nor from a
 * numbered corner's entry to its apex (on the way out of a corner, on the power, a driver does move over). One flag per
 * trace sample, cached per circuit. Pure.
 */
export const moveZonesOf = (circuit) => {
  if (zoneCache.has(circuit)) return zoneCache.get(circuit);
  const v = circuit?.speed;
  if (!v || !circuit.distShare) return null;
  const n = v.length;
  const ok = new Uint8Array(n).fill(1);
  for (let i = 0; i < n; i += 1) if (v[(i + 1) % n] < v[i] - 1e-3) ok[i] = 0;
  (circuit.corners || []).forEach((corner) => {
    const until = Number.isFinite(corner.apex) ? corner.apex : corner.to;
    if (!Number.isFinite(corner.from) || !Number.isFinite(until)) return;
    for (let i = 0; i < n; i += 1) {
      const d = circuit.distShare[i];
      // A corner may run across the line (from < 0 or past 1).
      if ((d >= corner.from && d <= until) || d + 1 <= until || (corner.from < 0 && d - 1 >= corner.from)) ok[i] = 0;
    }
  });
  const table = { n, ok, distShare: circuit.distShare };
  zoneCache.set(circuit, table);
  return table;
};

/** Whether a car at lap distance share `d` may move sideways. */
export const mayMoveAt = (zones, d) => {
  if (!zones) return true;
  const f = d - Math.floor(d);
  const ds = zones.distShare;
  let lo = 0;
  let hi = Math.min(ds.length, zones.n) - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (ds[mid] <= f) lo = mid;
    else hi = mid;
  }
  return zones.ok[lo] === 1;
};

/**
 * The side a slow car moves to at lap distance share `d` (+1 right, −1 left of travel): the one with more road beside
 * the racing line - away from the line the faster car is on. With the road's measured edges (trackData roadRoomAt);
 * without them, away from the line's own offset.
 */
export const yieldSideAt = (circuit, d) => {
  const line = lineAt(circuit, d, 0).line;
  const room = roadRoomAt(circuit, d);
  if (!room) return line > 0 ? -1 : 1;
  return room.hi - line >= line - room.lo ? 1 : -1;
};

const roomCache = new WeakMap();

/**
 * PF-2 round 2: the room beside the racing line on each side (m from the line to where a car's centre may go, trackData
 * roadRoomAt and lineAt), one pair per trace sample, cached per circuit. Infinity without measured edges. Pure.
 */
export const passRoomOf = (circuit) => {
  if (roomCache.has(circuit)) return roomCache.get(circuit);
  const ds = circuit?.distShare;
  const n = circuit?.speed ? circuit.speed.length : 0;
  if (!ds || !n) return null;
  const right = new Float64Array(n);
  const left = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const d = ds[i];
    const line = lineAt(circuit, d, 0).line;
    const room = roadRoomAt(circuit, d);
    right[i] = room ? room.hi - line : Infinity;
    left[i] = room ? line - room.lo : Infinity;
  }
  const table = { n, distShare: ds, right, left };
  roomCache.set(circuit, table);
  return table;
};

/** The room beside the line at lap distance share `d` ({right, left}, m). */
export const roomBesideAt = (table, d) => {
  if (!table) return { right: Infinity, left: Infinity };
  const f = d - Math.floor(d);
  const ds = table.distShare;
  let lo = 0;
  let hi = Math.min(ds.length, table.n) - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (ds[mid] <= f) lo = mid;
    else hi = mid;
  }
  return { right: table.right[lo], left: table.left[lo] };
};

/**
 * The side to move to for a whole stretch (`ds`: the lap distance shares the slow car covers until the faster one is
 * by): the one whose narrowest room beside the racing line over the stretch is wider - the line swings across the road
 * in a corner, so the side with room now may be the line's own side a few seconds later. {side, room} (m beside the
 * line on that side, the narrowest).
 */
export const yieldSideOver = (circuit, ds) => {
  let right = Infinity;
  let left = Infinity;
  let measured = false;
  ds.forEach((d) => {
    const line = lineAt(circuit, d, 0).line;
    const room = roadRoomAt(circuit, d);
    if (!room) return;
    measured = true;
    right = Math.min(right, room.hi - line);
    left = Math.min(left, line - room.lo);
  });
  if (!measured) return { side: yieldSideAt(circuit, ds[0] ?? 0), room: Infinity };
  return right >= left ? { side: 1, room: right } : { side: -1, room: left };
};
