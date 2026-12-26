/**
 * Practice, qualifying and the sprint shootout as sessions you play (RF-WKD-02/03/05,
 * RF-SIM-15): a state machine over a session clock that advances in fixed steps and
 * takes the pit wall's orders, the way the step race does for Sunday (engine/sim).
 *
 * Every car is in its garage until someone sends it out. A run is an out-lap, timed (or
 * push) laps - with a cool-down lap between pushes in qualifying - and an in-lap back to
 * the box; the engineers' plan (programme, laps, fuel, tyre set, style) says how many.
 * The player sends each of their cars out with a plan ("Salir a pista"), aborts a lap
 * ("Abortar vuelta": the rest of it at cool-down pace, no time) or calls the car in
 * ("Volver a boxes": this lap if it has not passed pit entry, else at the end of it - a
 * flying lap is finished first). Rival pit walls plan their own runs. At the flag a car
 * may finish the lap it started; then the segment is over, the slowest drop out of a
 * knockout, and the next segment starts on its own clock.
 *
 * Each lap's time is decided when it starts, from the same deterministic qualifying pace
 * as the quick mode (race.js qualifyingPaceOf), the tyre model (race.js tyreTime, age and
 * compound against the best tyre for the conditions), the fuel aboard, the rubber the
 * field has laid down, the driver's style and a seeded scatter. Laps are written as the
 * line-crossing records the broadcast clock draws (components/raceClock.carAt), with
 * sector times, so the view shows every car on the circuit at any instant.
 *
 * Determinism (RF-SIM-15, RNF-05): one seeded stream per car and segment for its laps and
 * one for the rival plan, lap ends processed in time order, orders taking effect at the
 * step boundary they arrive on and kept in a log. The same seed and the same orders at the
 * same session times give the same session byte for byte, however the view slices time.
 *
 * The weekend around it (F1M24-GAMEPLAY §2.12.3; RF-WKD-01/03, RF-SIM-11):
 *   localClock   the local time of day of every instant: the session's start from the pack
 *                (race.sessions, f1db) or the era's template, plus the segments and the
 *                breaks between them (sessions.json durations.*.breakMinutes), which the
 *                session does not play but the clock counts. Conditions by hour from
 *                engine/weather hourlyConditions. Read-only: nothing here draws or moves a lap.
 *   evolution    the rubber the field lays down, by era (sessions.json evolution.byEra),
 *                calibrated on f1db's Q1->Q3 improvement (scripts/measureEvolution.js).
 *   garage work  a car back in the garage leaves again only when the work its next plan asks
 *                for is done: the base turnaround, another tyre set, the fuel added and a setup
 *                change, scaled by the pit crew (sessions.json garage.work; garageWorkOf shows
 *                it before the order is confirmed).
 *
 * The physical garage (SES-2, F1M24-GAMEPLAY §2.2 salida-boxes-sesion; RF-WKD-02, RF-SIM-12):
 *   garage exit  a run starts in the team's garage: the car is rolled out into the fast lane
 *                (sessions.json garage.exit.rollOutSec, from OpenF1), drives the pit lane on the
 *                race's own physical profile from its box to the end of the white exit line
 *                (engine/sim/pitLane.js garageExitProfile, the era's limit from era-defaults.json
 *                pitLaneSpeed) and joins the track when the exit is clear: cars that reach it
 *                together queue at the light, one behind the other (race-pit.json queueOffsetMetres).
 *   in-lap       ends in the garage: the track to pit entry at in-lap pace, then the lane on the same
 *                profile down to the team's box (v = 0 there). No fixed pit-lane seconds any more.
 *   phases       carStatus(...).runPhase is the §1.7 contract: GARAGE, GARAGE_EXIT, OUT_LAP,
 *                PUSH_PREP (past the last corner before the line that starts a push lap), PUSH,
 *                IN_LAP; with `garageExit` {s, v, queued, toTrack} while leaving and `boxRequest`
 *                {distanceM} (metres to pit entry) once the car has been called in.
 * Nothing in the lane draws from a stream: the lane is geometry, the same for every seed.
 *
 * Local yellows (SES-3, F1M24-GAMEPLAY §1.5 / §1.7 `yellow`, §2.12.1 flag-header-sectors; RF-SIM-10,
 * RF-WKD-02): a mistake on a timed lap may be an off - sessions.json yellow.chance by kind, calibrated on
 * OpenF1 race_control - and the marshals wave a yellow (or a double, yellow.doubleShare) where it happened,
 * for a log-normal time from the measured durations. The event {t, type: "yellow", carId, segment, sector
 * (circuit.sectors), marshalPost, corner, double, s, until} is pushed at its own instant inside the step.
 * Its draws come from a stream of their own, so the yellows never change which laps are drawn.
 *
 * The lap under a yellow (SES-4, F1M24-GAMEPLAY §2.10 amarilla-sector; RF-SIM-10, RF-WKD-02, RNF-07):
 * every other car on a timed lap that reaches the place of a yellow while it is waved meets it, at the
 * instant it gets there (the lap's own timeline, warped like raceClock reads it). What it does is the
 * era's rule for that flag (sessions.json yellow.laps.eras): "lift" - the driver slows through the
 * marshal sector and loses some time; "delete" - the same, and the time is deleted at the line (race
 * control, 2023-2024 double yellows); "abandon" - the attempt must be given up there (the rest at
 * cool-down pace, no time). Under "lift" and "delete" the driver still gives the lap up as often as
 * OpenF1's drivers did (yellow.laps.abandonShare). Events
 * {type: "yellowLap", outcome, double, lossSec} and {type: "lapDeleted", time, reason}. The choice and
 * the loss draw from one more stream of the car's own (two draws per meeting), so the same seed and
 * orders give the same session (RF-SIM-15, RNF-05).
 *
 * Traffic (SES-8, F1M24-GAMEPLAY §2.12.3 trafico-sesion; RF-WKD-02, RF-SIM-01, RF-SIM-06, RNF-07): at the start
 * of every step the cars on the track are placed on the step race's trace and stepSession.js says what the car
 * ahead does to each timed lap over the step - the era's dirty air in the corners and tow on the straights
 * (stepRace airEffect), or a meeting with a slow car that may be in the way (`impeding`, its own stream). The
 * change is written into the lap like a lift (a warp at the step's start), so the view and the timing read it.
 * Rival pit walls hold their car in the garage while another car passes the pit exit within ai.spacingSec of the
 * moment it would join. carStatus(...).traffic {aheadId, gapSec, effect} and exitTrafficOf() only read.
 * PISTA-FLUIDA PF-2: the meetings with slow cars are the traffic GPS (trafficGps.js, applyGps below): the slow car moves
 * off the line and lifts, the timed one loses time (a lift, record.lifts) only when held up - `impeding` with its `cause`.
 *
 * Radio and events with the race's shape (SES-C1, F1M24-CHINA §1.5 «Radio en sesiones», §2.7 AUD-C3; RF-CMD-03,
 * RF-WKD-02, RNF-05, RNF-07): besides the session's own log, two events carry the car's `lap` like the race's
 * ({t, lap, type, carId, segment, ...}) -
 *   garageExit   {queueSec, laneSec, heldSec?}  the car crosses the end of the pit-exit line and joins the track
 *                (the end of GARAGE_EXIT), at that instant inside the step (the `out` event is its release);
 *   lapComplete  {kind, time, sectors, compound, improved, deleted, position, gapSec, cutoff?, dropZone?}  a timed
 *                lap finished at the line, kept or deleted (not an aborted one), with the order after it;
 * and the `flag` stays the session's chequered flag. state.radio[] (sessionRadio.js, sessions.json radio) has the
 * race's {lap, carId, kind, t} for the player's drivers at those instants and at a yellow met, an impeding, a push
 * lap starting, the flag and the end of a segment. None of it draws from a stream or moves a lap.
 */

import { clamp, createStream } from "../../../overcutTrayectoria/engine/rng";
import { fieldMomentsOf, qualifyingAnchorOf, qualifyingPaceOf, raceFuelOf, tyreTime } from "../race";
import { byYear, pitLaneSpeedFor, rulesFor } from "../rules";
import { cleanSetup, neutralSetup, satisfactionOf, setupDistance, setupLapTime } from "../setup";
import { buildProfile, circuitIdOf, garageExitAt, garageExitProfile, laneGeometry, limitSpeed, pitLinesFor, PIT_LANE_BALANCE, sampleProfile } from "../sim/pitLane";
import { distanceAtTimeShare, timeShareAtDistance } from "../trackGeometry";
import { circuitFor } from "../venue";
import { climateFor, gripRatio, hourlyConditions, sprayLevelOf, sprayLossOf, wetTyreAgeTime } from "../weather";
import { waterAt } from "../weather/surface";
import { advanceClimate, mandatoryDryTyre, sessionWetCompound, startClimateSegment } from "./sessionClimate";
import { SESSION_BALANCE as B, sessionFormat, tyreAllocation } from "./formats";
import { TRAFFIC as TRAFFIC_ALL, drawImpeding, impedingPenaltyOf, sessionAeroOf, sessionWingsOf, trafficContextOf, trafficStep } from "./stepSession";
import { YIELD, lateralAt, lateralTargetOf, mayMoveAt, moveLateral, moveZonesOf, sideBySideOf, passRoomOf, roomBesideAt, warnSecOf, yieldOffsetOf, yieldSideAt, yieldSideOver } from "./trafficGps";
import { lateralSpecFor } from "../sim/lateral";
import { lineAt, positionAt } from "../trackData";
import { pushSessionRadio } from "./sessionRadio";
import { endScaleOf, isSteadyKind, mistakeCornerOf, pushFromOf, qualifyingTraceOf, shapeRatioOf, startScaleOf, steadyShapeOf, timedShapeOf, traceLapOf } from "./lapShape";

const EPS = 1e-9;
const TRAFFIC_IMPEDING = TRAFFIC_ALL.impeding;
const round3 = (value) => Math.round(value * 1000) / 1000;
const DAY = 86400;

// ------------------------------------------------------------------ era tables

/** evolucion-q: the era's track evolution (sessions.json evolution.byEra, else its default). */
export const evolutionOf = (year) => B.evolution.byEra.find((row) => year >= row.from && year <= row.to) || B.evolution.default;

// ------------------------------------------------------------------ the local clock

const hmToSec = (text) => {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(text || ""));
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0) : null;
};
const dayIndex = (iso) => (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso) ? Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / (DAY * 1000)) : null);

/**
 * reloj-sesion (RF-WKD-01): when this session starts on the weekend's local clock. The pack's
 * calendar[].sessions[] (f1db, local time) when the race carries them, the one named
 * `sessionName` or the first of the kind; else the era's template (sessions.json clock) around
 * the circuit's race start hour (climate.json startHour, ERA5). `day` counts from race day (-1 =
 * the day before). Null when neither knows the session.
 */
export const sessionScheduleOf = ({ kind, race = {}, era, sessionName = null }) => {
  const pick = (list) => (sessionName && list.find((entry) => entry.name === sessionName)) || list[0] || null;
  const own = pick((Array.isArray(race?.sessions) ? race.sessions : []).filter((entry) => entry.kind === kind && hmToSec(entry.startLocal) !== null));
  if (own) {
    const a = dayIndex(own.date);
    const b = dayIndex(race.date);
    return { source: "pack", kind, name: own.name || null, day: a !== null && b !== null ? a - b : null, startSec: hmToSec(own.startLocal) };
  }
  const template = byYear(B.clock.templates, rulesFor(era).year);
  const row = pick((template?.sessions || []).filter((entry) => entry.kind === kind));
  if (!row) return null;
  const climate = climateFor(race || {});
  const raceHour = Number.isFinite(climate.startHour) ? climate.startHour : B.clock.fallbackRaceStartHour;
  const startSec = Math.round((raceHour + row.offsetHours) * 3600);
  return { source: "template", kind, name: row.name, day: row.day + Math.floor(startSec / DAY), startSec: ((startSec % DAY) + DAY) % DAY };
};

/** Each segment's start (s) and day offset after the session's start: segments, breaks, next days. */
const segmentStartsOf = (segments) => {
  let offset = 0;
  let day = 0;
  return segments.map((segment, index) => {
    if (index > 0) {
      const previous = segments[index - 1];
      if (segment.nextDay) {
        day += 1;
        offset = 0;
      } else offset += (previous.duration || 0) + (previous.breakAfter || 0);
    }
    return { offset, day };
  });
};

/**
 * The local clock at session time `tau` of segment `segmentIndex` (§1.7 contract `localClock`):
 * {day, seconds (of the day), hour, label "HH:MM:SS", source}. Null without a schedule. Pure.
 */
export const localClockOf = (state, tau = state.clock, segmentIndex = state.segment) => {
  const schedule = state.schedule;
  if (!schedule) return null;
  const starts = segmentStartsOf(state.segments);
  const start = starts[Math.max(0, segmentIndex)] || { offset: 0, day: 0 };
  const total = schedule.startSec + start.offset + Math.max(0, tau);
  const seconds = ((Math.floor(total) % DAY) + DAY) % DAY;
  const pad = (value) => String(value).padStart(2, "0");
  return {
    day: (schedule.day ?? 0) + start.day + Math.floor(total / DAY),
    seconds,
    hour: round3(seconds / 3600),
    label: `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`,
    source: schedule.source,
  };
};

/** The conditions at the local hour of `tau` (engine/weather hourlyConditions), or null without a clock. */
export const sessionConditions = (state, tau = state.clock) => {
  const clock = localClockOf(state, tau);
  if (!clock) return null;
  if (state.liveWeather) {
    const { airC, trackC } = state.liveWeather;
    return { ...state.climate.clock.conditions, localClock: clock, hour: clock.hour, airC: Math.round(airC * 10) / 10, trackC: Math.round(trackC * 10) / 10 };
  }
  return { localClock: clock, ...hourlyConditions({ race: state.climateRace, hour: clock.seconds / 3600, diurnal: B.clock.diurnal }) };
};

// ------------------------------------------------------------------ the garage and the lane (SES-2)

/** The built circuit of a session (not serialised with the state). */
const circuitOfState = (state) => state.qualifyingTrace || state.circuit || null;

const exitCache = new WeakMap();

/** The garage-exit profile of box share `box` (pitLane.garageExitProfile), cached per circuit. Null without a lane. */
const exitProfileOf = (state, box) => {
  const circuit = circuitOfState(state);
  if (!circuit?.pit?.path) return null;
  if (!exitCache.has(circuit)) exitCache.set(circuit, new Map());
  const memo = exitCache.get(circuit);
  const key = `${state.lane.kmh}|${state.baseLap}|${box}|${state.year}`;
  if (!memo.has(key)) memo.set(key, garageExitProfile(circuit, state.era, box, { kmh: state.lane.kmh, baseLap: state.baseLap }));
  return memo.get(key);
};

/**
 * The lane of a session: the limit (km/h, null before there was one), the pit entry and exit as
 * time shares of the lap, the last corner's braking point (where PUSH_PREP starts, PF-2) and, per box share, the
 * seconds from the release to the track and from pit entry to the box. All geometry, no stream.
 */
const laneOf = ({ circuit, race, era, baseLap, pitEntryShare }) => {
  const rules = rulesFor(era);
  const circuitId = circuitIdOf(race || {}, circuit?.ref);
  const kmh = pitLaneSpeedFor(rules, { circuitId, date: race?.date ?? null });
  const hasLane = Boolean(circuit?.pit?.path);
  const corners = (circuit?.corners || []).map((corner) => corner.apex).filter((apex) => Number.isFinite(apex) && apex > 0 && apex < 1);
  // Q-SIM: the car joins the track where its garage-exit profile ends (pitLane.garageExitProfile: the end of the white
  // exit line, PIT-2 pitLinesFor), not at the end of the lane: from there on it is on its out-lap.
  const lines = hasLane ? pitLinesFor(circuit) : null;
  const exitDistance = hasLane ? (lines ? lines.exit.toShare : circuit.pit.exit) : 0;
  const { measured, rollOutSec, fallbackRollOutSec } = B.garage.exit;
  return {
    kmh,
    hasLane,
    // The measured time depends on this particular garage row and speed-limit line.
    rollOutSec: hasLane && circuitId === measured.circuitId && kmh === measured.limitKmh ? rollOutSec : fallbackRollOutSec,
    entryShare: Number.isFinite(pitEntryShare) ? pitEntryShare : hasLane ? timeShareAtDistance(circuit, circuit.pit.entry) : 1,
    exitShare: hasLane ? timeShareAtDistance(circuit, exitDistance) : 0,
    exitDistance,
    entryDistance: hasLane ? circuit.pit.entry : 1,
    // PF-2: PUSH_PREP from the last corner before the line (where the trace brakes for it), where the push starts.
    prepFrom: corners.length ? pushFromOf(circuit) ?? Math.max(...corners) : null,
    length: circuit?.length || null,
    vLimit: hasLane ? limitSpeed(circuit, kmh, baseLap) : null,
  };
};

/** Seconds from pit entry to a stop at box share `box` on the session's lane (0 without a lane). */
const inLaneSecOf = (state, box) => {
  const circuit = circuitOfState(state);
  if (!state.lane.hasLane || !circuit) return 0;
  const geo = laneGeometry(circuit);
  const stopAt = geo.slotFrom + (geo.slotTo - geo.slotFrom) * clamp(box, 0, 1);
  return buildProfile(circuit, { vLimit: state.lane.vLimit, baseLap: state.baseLap, stopAt }).tStop;
};

/**
 * The gap two cars keep at the pit-exit light: the time to cover race-pit.json queueOffsetMetres
 * from rest at the lane's top acceleration (pitLane.accel.max). Derived, no number of its own.
 */
const queueGapSec = () => Math.sqrt((2 * PIT_LANE_BALANCE.queueOffsetMetres) / PIT_LANE_BALANCE.accel.max);

/** The earliest time from `arrival` at which the exit is clear of every car already joining this segment. */
const clearExitAt = (state, arrival) => {
  const gap = queueGapSec();
  const taken = state.exitQueue.slice().sort((a, b) => a - b);
  let at = arrival;
  for (let pass = 0; pass <= taken.length; pass += 1) {
    const clash = taken.find((other) => Math.abs(other - at) < gap - EPS);
    if (clash === undefined) break;
    at = clash + gap;
  }
  return at;
};

// ------------------------------------------------------------------ lifts (PISTA-FLUIDA PF-2)

/**
 * PF-2 (RF-SIM-01, RF-WKD-02): a lift is time a car loses over a stretch of its lap - a slow car letting a timed one by,
 * a timed car held up behind it - as `record.lifts` [{at, dur, loss}]. Over [at, at + dur] the car runs slower by a
 * raised cosine (its speed eases down and back up, never a step: at most 1 − 2 × loss / dur of its pace) and is `loss`
 * seconds later from then on. The lap's own timeline (warps, shapes, sector times) runs on the effective time
 * tau − lost(tau); record.end (and an in-lap's pit entry) carry the loss. Before PF-2 a loss was a warp: the rest of the
 * lap slower by loss / rest, with a step in the speed where it began.
 */
const liftCurve = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
/**
 * PF-2 round 2: a lift with a `ramp` (s) is a car held behind another - its pace cut by a constant share between two
 * eased ramps (down in `ramp` seconds, flat, back up in `ramp`), the time lost at `tau` (s after the lift's start).
 */
const heldLost = (lift, x) => {
  const r = lift.ramp;
  // VUELTA-ESTILO: back up in `rampUp` (s; the time to regain the speed at impeded.accelMps2), down in `ramp`.
  const u = lift.rampUp ?? r;
  const T = lift.dur;
  if (x <= 0) return 0;
  if (x >= T) return lift.loss;
  const rate = lift.loss / (T - (r + u) / 2);
  if (x < r) return rate * (x / 2 - (r / (2 * Math.PI)) * Math.sin((Math.PI * x) / r));
  if (x < T - u) return rate * (r / 2 + (x - r));
  const y = T - x;
  return rate * (T - (r + u) / 2 - (y / 2 - (u / (2 * Math.PI)) * Math.sin((Math.PI * y) / u)));
};
const liftLost = (lift, tau) => (lift.ramp ? heldLost(lift, tau - lift.at) : lift.loss * liftCurve((tau - lift.at) / lift.dur));
const liftLostBy = (record, tau) => {
  let lost = 0;
  const lifts = record.lifts;
  for (let i = 0; i < lifts.length; i += 1) lost += liftLost(lifts[i], tau);
  return lost;
};
const liftTotalOf = (record) => (record.lifts ? record.lifts.reduce((sum, lift) => sum + lift.loss, 0) : 0);
/**
 * VUELTA-ESTILO (RF-SIM-01, RF-WKD-02): the shape of a held lift of `loss` s from `at` over `dur` s on `record`, down in
 * `ramp` - {dur, rampUp}: back up in `rampUp`, long enough to regain the pace it cut at traffic.yield.impeded.accelMps2
 * at the speed the lap has where the lift ends, and the lift as much longer as that needs (same loss, a shallower cut).
 * Before: back up in impeded.rampSec (1 s) whatever the cut - from 143 to 280 km/h in 0,8 s, 48 m/s², Bahrain 2024 in
 * the app. The traffic planner and addLift both use it, so what the GPS predicts is what is drawn. Pure.
 */
const RAMP_PROBE_SEC = 0.1;
const heldShapeOf = (state, record, at, dur, loss, ramp) => {
  const I = B.traffic.yield.impeded;
  const a = I.accelMps2;
  const L = state.circuit?.length;
  if (!(a > 0) || !(L > 0) || !(loss > 0) || !(dur > ramp) || !record) return { dur, rampUp: ramp };
  // The speed of the lap where the lift ends (on its track timeline: an out-lap is in the lane before track.at).
  const end = Math.min(at + dur, record.end - RAMP_PROBE_SEC);
  const s0 = trackShareOf(record, end - RAMP_PROBE_SEC);
  const s1 = trackShareOf(record, end);
  const v = s0 === null || s1 === null ? 0 : Math.max(0, ((lapDistanceOf(state, record, s1) - lapDistanceOf(state, record, s0)) * L) / RAMP_PROBE_SEC);
  // The cut of its pace, rate = loss / (T − (ramp + u) / 2), never deeper than 1 − floorShare; back up in u with
  // rate × v / u <= a. The lift is as long as both need (at least dur); u found by fixed point (rate <= 1 − floor bounds it).
  const deepest = 1 - I.floorShare;
  let u = ramp;
  let T = dur;
  for (let it = 0; it < 24; it += 1) {
    T = Math.max(dur, loss / deepest + (ramp + u) / 2, ramp + u);
    const need = ((loss / (T - (ramp + u) / 2)) * v) / a;
    if (need <= u + 1e-4) break;
    u = need;
  }
  return { dur: T, rampUp: u };
};

/** The record's effective time at session time `tau` (tau itself without lifts). */
const effOf = (record, tau) => (record.lifts ? tau - liftLostBy(record, tau) : tau);
/** The session time at which the record's effective time is `e` (the lifts' inverse; monotone). */
const effInverse = (record, e) => {
  if (!record.lifts) return e;
  // A lift loses time (loss > 0); a gain (loss < 0: a slow car speeding up to reach a straight first) wins it back.
  let lo = e;
  let hi = e;
  record.lifts.forEach((lift) => {
    if (lift.loss > 0) hi += lift.loss;
    else lo += lift.loss;
  });
  for (let it = 0; it < 48 && hi - lo > 1e-9; it += 1) {
    const mid = (lo + hi) / 2;
    if (effOf(record, mid) < e) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};
/** The lowest share of its pace a record would run at over `lift` with that lift added to its own (sampled). */
const PACE_PROBE_SEC = 0.05;
const minPaceWith = (record, lift) => {
  const lifts = [...record.lifts, lift];
  const lost = (tau) => lifts.reduce((sum, one) => sum + liftLost(one, tau), 0);
  let least = 1;
  let before = lost(lift.at);
  for (let tau = lift.at + PACE_PROBE_SEC; tau <= lift.at + lift.dur + EPS; tau += PACE_PROBE_SEC) {
    const now = lost(tau);
    least = Math.min(least, 1 - (now - before) / PACE_PROBE_SEC);
    before = now;
  }
  return least;
};
/** The record's end on its effective timeline (every lift ends before it). */
const effEndOf = (record) => record.end - liftTotalOf(record);

/** Where a lap record has the car on the track at `tau`: the time share of the lap (null before it is on track). */
const trackShareOf = (record, tau) => {
  const end = effEndOf(record);
  const track = record.track || { at: record.start, from: 0, pace: end - record.start };
  if (tau < track.at) return null;
  const e = effOf(record, tau);
  if (record.warp) {
    const w = effOf(record, record.warp.at);
    return clamp(record.warp.share + ((e - w) / Math.max(EPS, end - w)) * (1 - record.warp.share), 0, 1);
  }
  return clamp(track.from + (e - track.at) / Math.max(EPS, track.pace), 0, 1);
};

/**
 * Q-SIM: the time -> distance table of a lap record - the steady shape of a slow lap (lapShape.js, `record.shape` the
 * lap's ratio, fixed when it starts) or the circuit's own trace for a timed one.
 */
// Per record (its shape is fixed when it starts): the lookup is on every position read, the view's and the GPS's.
const geometryCache = new WeakMap();
// sessionPlaceAt's run on past a lap's end into the next one (its pace and shape), per record.
const bridgeCache = new WeakMap();
const lapGeometryOf = (state, record) => {
  const circuit = circuitOfState(state);
  if ((!record?.shape && !record?.drive) || !circuit) return circuit;
  const known = geometryCache.get(record);
  if (known && known.circuit === circuit) return known.geo;
  // VUELTA-ESTILO: a timed lap is driven in its pace style, its mistake at one corner (lapShape.js timedShapeOf).
  const drive = record.drive;
  const geo = record.shape
    ? steadyShapeOf(circuit, record.shape, Boolean(record.shapePrep), record.shapeScale ?? 1, record.shapeStart ?? null, record.shapeStartAt ?? 0, record.shapeStyle ?? null) || circuit
    : timedShapeOf(circuit, drive.style, { mistake: drive.mistake, at: drive.at, time: drive.time }) || circuit;
  geometryCache.set(record, { circuit, geo });
  return geo;
};

/**
 * PF-2: the speed (m/s) at which `record`'s lap crosses the line at its end, from its own timeline (shape, warp and
 * lifts) over the last LINE_PROBE_SEC. Null for a lap that ends in the pit lane or without a circuit.
 */
const LINE_PROBE_SEC = 0.05;
const lineSpeedOf = (state, record) => {
  const circuit = circuitOfState(state);
  if (!circuit?.length || !record || record.in) return null;
  const before = trackShareOf(record, record.end - LINE_PROBE_SEC);
  if (before === null) return null;
  return ((1 - lapDistanceOf(state, record, before)) * circuit.length) / LINE_PROBE_SEC;
};

/** Q-SIM: the lap distance share where `record` has the car at time share `share` of its lap. */
export const lapDistanceOf = (state, record, share) => {
  const geo = lapGeometryOf(state, record);
  if (!geo?.timeShare) return share;
  return share >= 1 ? 1 : distanceAtTimeShare(geo, share);
};

/** Q-SIM: the time share of `record`'s lap at which it reaches lap distance share `d`. */
const lapShareOfDistance = (state, record, d) => {
  const geo = lapGeometryOf(state, record);
  return geo?.timeShare ? timeShareAtDistance(geo, d) : d;
};

/** Q-SIM: a record's time share as the trace's (what the traffic model and the wings read: one trace for every car). */
const traceShareOf = (state, record, share) => {
  if (!record?.shape && !record?.drive) return share;
  const circuit = circuitOfState(state);
  return circuit?.timeShare ? timeShareAtDistance(circuit, lapDistanceOf(state, record, share)) : share;
};

/**
 * Metres to pit entry from time share `share` of the lap: on this lap (`thisLap`) or, for a car
 * that finishes the lap first, round to the line and on to the next lap's entry. Null without a lane.
 */
const metresToEntry = (state, share, thisLap, record = null) => {
  const circuit = circuitOfState(state);
  if (!circuit || !state.lane.hasLane || !state.lane.length) return null;
  const d = share >= 1 ? 1 : lapDistanceOf(state, record, share);
  const ahead = thisLap ? Math.max(0, state.lane.entryDistance - d) : 1 - d + state.lane.entryDistance;
  return Math.round(ahead * state.lane.length);
};

// ------------------------------------------------------------------ set up

/**
 * A new session. `entrants` as career.entrantsFor gives them; `practice` the weekend's
 * practice preparation (race.js qualifyingPaceOf); `raceFuel` each car's race fuel in
 * laps for a race-fuel segment (rivals' first stint); `runOrder` the single-lap order;
 * `sectorShares` the time shares of the two sector lines (trackGeometry), `pitEntryShare`
 * the time share of pit entry (default: the circuit's own); `tyres` the sets each car still has
 * (RF-WKD-05); `circuit` the built circuit (default venue.circuitFor(race, year)) whose pit lane the
 * garage exit and the in-lap drive (SES-2). Each team has its box along the lane in entry order.
 */
export const createSession = ({
  kind, entrants, race, era, seed, wetness: fixedWetness, practice = {}, raceFuel = {}, runOrder = null, sectorShares = [1 / 3, 2 / 3], pitEntryShare = null, tyres = null,
  liveClimate = false, forecastAccuracy, weatherStart = null,
  sessionName = null, setups = null, setupTargets = null, setupProfile = null, setupMode = "open", crews = null, circuit = null, traffic = true,
}) => {
  // RF-SIM-11: a numeric override is a controlled fixed-weather scenario, including a forced dry run.
  const wetness = fixedWetness ?? 0;
  const rules = rulesFor(era);
  const original = circuit || circuitFor(race, rules.year);
  // Boxes in entry order of the teams, as the view lays the garages out (share 0..1 along the slots).
  const teamOrder = [...new Set(entrants.map((entrant) => entrant.teamId))];
  const boxOf = (teamId) => (teamOrder.length > 1 ? teamOrder.indexOf(teamId) / (teamOrder.length - 1) : 0.5);
  const format = sessionFormat({ kind, era, race, field: entrants.length });
  const moments = fieldMomentsOf(entrants);
  // WP10 (RF-WKD-02): the same anchor to the real pole as the quick qualifying.
  const anchor = qualifyingAnchorOf({ entrants, race, era, moments });
  const built = kind === "practice" ? original : qualifyingTraceOf(original, rules.year, anchor?.pole ?? race.baseLap);
  if (built !== original) {
    // The shares supplied by career.js point to physical timing lines on the original trace.
    const remap = (share) => timeShareAtDistance(built, distanceAtTimeShare(original, share));
    sectorShares = sectorShares.map(remap);
    if (Number.isFinite(pitEntryShare)) pitEntryShare = remap(pitEntryShare);
  }
  const allocation = tyreAllocation(era);
  const cars = entrants.map((entrant, index) => ({
    id: entrant.id,
    index,
    teamId: entrant.teamId,
    isUser: Boolean(entrant.isUser),
    base: qualifyingPaceOf({ entrant, race, era, wetness, practice, moments, anchor }),
    tyres: (tyres?.[entrant.id] || allocation).map((set) => ({ ...set })),
    raceFuel: Number.isFinite(raceFuel[entrant.id]) ? raceFuel[entrant.id] : null,
    declaredFuel: null,
    eliminated: false,
    results: [],
    // trabajo-garaje: the setup on the car (sliders) and its crew rating, when the weekend gives them.
    setup: setupMode === "fixed" ? neutralSetup() : setups?.[entrant.id] ? { ...setups[entrant.id] } : null,
    crew: Number.isFinite(crews?.[entrant.teamId]) ? crews[entrant.teamId] : null,
    box: boxOf(entrant.teamId),
  }));
  const lane = laneOf({ circuit: built, race, era, baseLap: race.baseLap, pitEntryShare });
  const state = {
    kind, setupMode, setupTargets, setupProfile,
    format: format.format,
    combine: format.combine,
    segments: format.segments,
    seed: String(seed),
    year: rules.year,
    era,
    baseLap: race.baseLap,
    // RF-SIM-04: what a lap of fuel aboard costs a lap, the race's own number (race.js raceFuelOf, engine/energy.js).
    fuelPerLap: raceFuelOf({ race, rules }).secPerLap,
    wetness,
    volatility: era.paceVolatility ?? 1,
    sectorShares,
    pitEntryShare: lane.entryShare,
    lane,
    runOrder: runOrder || entrants.map((entrant) => entrant.id),
    dt: B.step.dt,
    segment: -1,
    clock: 0,
    cars,
    events: [],
    // SES-C1: the engineer to the player's drivers, the race's shape (sessionRadio.js).
    radio: [],
    log: [],
    carry: 0,
    done: false,
    evolution: evolutionOf(rules.year),
    // SES-8: traffic on the timed laps and the rivals' spacing at the pit exit (false: every lap as drawn, as before).
    traffic: traffic !== false,
    schedule: sessionScheduleOf({ kind, race, era, sessionName }),
    climateRace: { date: race.date || null, packCircuitId: race.packCircuitId || null, circuitId: race.circuitId || null, circuit: race.circuit || null,
      ...(race.atlasId ? { atlasId: race.atlasId } : {}) },
  };
  // The built circuit stays out of the serialised state (it is geometry, rebuilt from the race).
  Object.defineProperty(state, "circuit", { value: original, enumerable: false, writable: true });
  if (built !== original) Object.defineProperty(state, "qualifyingTrace", { value: built, enumerable: false });
  if (liveClimate && !Number.isFinite(fixedWetness)) {
    state.climate = { startState: weatherStart, accuracy: forecastAccuracy, wetSeconds: 0, seconds: 0 };
  }
  state.cars.forEach((car) => {
    const exit = exitProfileOf(state, car.box);
    car.lane = { exitSec: exit ? exit.T : 0, toLimitEnd: exit ? exit.toLimitEnd : 0, metres: exit ? exit.metres : 0, inSec: inLaneSecOf(state, car.box) };
  });
  startSegment(state, 0);
  return state;
};

const carOf = (state, id) => state.cars.find((car) => car.id === id) || null;
const currentSegment = (state) => state.segments[state.segment];
const dryCompounds = (rules) => rules.tyres.compounds;


const startSegment = (state, index) => {
  state.segment = index;
  state.clock = 0;
  state.flag = false;
  state.over = false;
  state.fieldLaps = 0;
  // SES-2: the times at which cars join the track from the pit exit this segment (the light's queue).
  state.exitQueue = [];
  state.yellowUntil = 0;
  const segment = currentSegment(state);
  // Single-lap qualifying: one car at a time, in run order, a slot each - the last one with time to
  // drive out of the garage, its out-lap and its lap.
  if (segment.singleLap) {
    const order = state.runOrder.filter((id) => !carOf(state, id)?.eliminated);
    segment.slots = Object.fromEntries(order.map((id, slot) => [id, slot * segment.spacing]));
    const garage = Math.max(0, ...state.cars.map((car) => state.lane.rollOutSec + (car.lane?.exitSec ?? 0)));
    segment.duration = order.length * segment.spacing + garage + state.baseLap * (B.laps.outLap + 1);
  }
  if (state.climate) startClimateSegment(state, segmentStartsOf(state.segments)[index]);
  state.cars.forEach((car) => {
    car.history = [];
    car.state = "garage";
    car.record = null;
    car.plan = null;
    car.boxRequest = false;
    car.laps = 0;
    car.best = null;
    car.bestLap = null;
    car.bestSectors = null;
    car.run = null;
    car.runs = [];
    car.returnedAt = null;
    car.lastRun = null;
    car.pending = null;
    car.auto = !car.isUser;
    car.stream = createStream(`${state.seed}::session::${state.kind}::${segment.name}::${car.id}`);
    // SES-3: the yellows' own stream, so the laps never depend on them.
    car.yellowStream = createStream(`${state.seed}::session::${state.kind}::${segment.name}::yellow::${car.id}`);
    // SES-4: what the car does when it meets somebody else's yellow, a stream of its own as well.
    car.yellowLapStream = createStream(`${state.seed}::session::${state.kind}::${segment.name}::yellowLap::${car.id}`);
    // SES-8: the meetings with slow cars on its timed laps, a stream of its own (the laps never depend on it).
    car.trafficStream = createStream(`${state.seed}::session::${state.kind}::${segment.name}::traffic::${car.id}`);
    car.traffic = null;
    // PF-2: the next timed lap's draws taken ahead (lapTimeOf), and the GPS of traffic (trafficGps.js): the car's
    // sideways moves off the racing line and what it is doing about the cars around it.
    car.nextScatter = null;
    car.nextJitter = null;
    car.lat = [];
    car.yield = null;
    car.held = null;
    // SES-C1: the start of the out-lap whose join to the track has been announced (garageExit).
    car.joinedFrom = null;
    car.aiPlans = car.eliminated ? [] : rivalPlans(state, car, segment);
    if (segment.singleLap && !car.eliminated) car.pending = { at: segment.slots[car.id] ?? 0, plan: null, slot: true };
  });
  state.localClock = localClockOf(state);
};

// ---------------------------------------------------------------- rival plans

/** The softest dry compound of the era (the qualifying tyre), or the right one for the water. */
const qualifyingCompound = (state) => {
  const rules = rulesFor(state.era);
  return sessionWetCompound(state) || dryCompounds(rules)[0];
};

/** What a rival pit wall plans for this segment: when each run goes out and what it does. */
const rivalPlans = (state, car, segment) => {
  const ai = B.ai;
  const stream = createStream(`${state.seed}::session::${state.kind}::${segment.name}::plan::${car.id}`);
  const duration = segment.duration;
  const rules = rulesFor(state.era);
  const dry = dryCompounds(rules);
  const wetTyre = sessionWetCompound(state);
  if (state.kind === "practice") {
    const hardest = wetTyre || dry[dry.length - 1];
    const middle = wetTyre || dry[Math.floor((dry.length - 1) / 2)];
    const programmes = ["setup", "quali", "longrun"];
    return ai.practiceRuns.map((share, index) => {
      const programme = programmes[index] || "setup";
      const spec = B.programmes[programme];
      const laps = programme === "longrun" ? stream.int(ai.practiceLaps[1], ai.practiceLaps[1] + 3) : programme === "quali" ? spec.laps : stream.int(ai.practiceLaps[0], ai.practiceLaps[1]);
      return {
        at: clamp(share + stream.range(-ai.practiceSpread, ai.practiceSpread), 0.01, 0.85) * duration,
        plan: { programme, laps, fuel: laps + spec.fuelExtra + 2, compound: programme === "quali" ? wetTyre || dry[0] : programme === "longrun" ? middle : hardest, set: "new", style: spec.style },
      };
    });
  }
  if (segment.singleLap) return [];
  const compound = mandatoryDryTyre(state) || qualifyingCompound(state);
  const pushes = () => (stream.chance(ai.twoPushChance) ? 2 : 1);
  const fuelFor = (push) => (segment.raceFuel && car.raceFuel ? car.raceFuel : 2 + push * 2);
  const attempt = (push) => ({ programme: "quali", push, fuel: fuelFor(push), compound, set: "new", style: B.programmes.quali.style });
  if (segment.duration >= 45 * 60) {
    return ai.hourRuns.map((share) => {
      const push = pushes();
      return { at: clamp(share + stream.range(-ai.hourSpread, ai.hourSpread), 0.02, 0.86) * duration, plan: attempt(push) };
    });
  }
  const isLast = state.segment === state.segments.length - 1;
  if (segment.fuelBurn) {
    // 2006-2007 Q3: out early on race fuel, burn laps at near race pace, then the attempt.
    const at = stream.range(ai.lastSegmentRuns[0][0], ai.lastSegmentRuns[0][1]) * duration;
    const burn = Math.max(0, Math.floor((duration * ai.fuelBurnShare - at) / (state.baseLap * B.laps.burnLap)) - 1);
    return [{ at, plan: { ...attempt(1), burn } }];
  }
  const runs = isLast ? ai.lastSegmentRuns : ai.qualiRuns;
  return runs.map(([from, to]) => {
    const push = pushes();
    return { at: stream.range(from, to) * duration, plan: attempt(push) };
  });
};

// ------------------------------------------------------------------ plans

const STYLES = Object.keys(B.pace.styles);

// Keep the driver's three selectable styles. Only timed qualifying/shootout attacks use the qualifying profile.
const driveStyleOf = (state, plan) => (state.kind !== "practice" && plan.style === "push" ? "qualifyingPush" : plan.style || "normal");

const attackShapeOf = (state, plan) => {
  const profile = driveStyleOf(state, plan);
  return profile === "qualifyingPush" ? timedShapeOf(circuitOfState(state), profile) : null;
};

/** A plan the engine accepts: within the limits, on a tyre set the car still has, the era's rules. */
export const sanitisePlan = (state, car, plan = {}) => {
  const segment = currentSegment(state);
  const qualifying = state.kind !== "practice";
  const programme = qualifying ? "quali" : B.programmes[plan.programme] && !String(plan.programme).startsWith("$") ? plan.programme : "setup";
  const spec = B.programmes[programme];
  const [minLaps, maxLaps] = B.limits.practiceLaps;
  const [minPush, maxPush] = B.limits.pushLaps;
  const [minFuel, maxFuel] = B.limits.fuelLaps;
  const laps = qualifying ? 0 : clamp(Math.round(plan.laps ?? spec.laps), minLaps, maxLaps);
  const push = qualifying ? clamp(Math.round(plan.push ?? 1), minPush, segment.singleLap ? 1 : maxPush) : 0;
  const burn = segment.fuelBurn ? clamp(Math.round(plan.burn ?? 0), B.limits.burnLaps[0], B.limits.burnLaps[1]) : 0;
  const needed = qualifying ? 2 + push * 2 + burn : laps + 2;
  let fuel = clamp(Math.round(plan.fuel ?? needed + (spec.fuelExtra ?? 0)), Math.max(minFuel, Math.min(needed, maxFuel)), maxFuel);
  // Race fuel (2003-2009): declared on the first run, kept to the flag (parc fermé).
  if (segment.raceFuel) fuel = car.declaredFuel ?? clamp(Math.round(plan.fuel ?? car.raceFuel ?? needed), Math.max(minFuel, needed), maxFuel);
  const compound = mandatoryDryTyre(state) || (car.tyres.some((set) => set.compound === plan.compound) ? plan.compound : defaultCompound(state));
  const out = { programme, laps, push, fuel, compound, set: segment.newTyre ? "new" : plan.set === "used" ? "used" : "new", style: STYLES.includes(plan.style) ? plan.style : spec.style };
  if (segment.fuelBurn) out.burn = burn;
  if (state.setupMode !== "fixed" && plan.setup && typeof plan.setup === "object") {
    out.setup = state.setupTargets ? cleanSetup(plan.setup) : { ...plan.setup };
  }
  return out;
};

/** The tyre a plan starts with when none is given. */
export const defaultCompound = (state) => {
  const mandatory = mandatoryDryTyre(state);
  if (mandatory) return mandatory;
  const wet = sessionWetCompound(state);
  if (wet) return wet;
  const dry = dryCompounds(rulesFor(state.era));
  return state.kind === "practice" ? dry[dry.length - 1] : dry[0];
};

/** The set a plan takes: a new one of the compound if asked and left, else the least-used one. */
const pickSet = (car, compound, choice) => {
  const ofCompound = car.tyres.filter((set) => set.compound === compound);
  if (!ofCompound.length) return null;
  const fresh = ofCompound.find((set) => set.laps === 0);
  const used = ofCompound.filter((set) => set.laps > 0).sort((a, b) => a.laps - b.laps)[0];
  if (choice === "used") return used || fresh;
  return fresh || used;
};

// ------------------------------------------------------------------ laps

/**
 * TYR-1 (RF-SIM-03, RF-WKD-03): what set `set` ({compound, laps}) has lost against a new set of its compound, in
 * seconds a lap, in `wetness` of `era` - the share of a timed lap the step session spends where grip limits the
 * car (engine/sim/stepRace.js beginSessionLap `tyreTime`); the compound's own offset stays with the rest of the lap.
 */
export const sessionTyreWearTimeOf = ({ set, wetness = 0, era }) =>
  tyreTime({ compound: set.compound, age: Math.max(1, set.laps), wetness, era }) - tyreTime({ compound: set.compound, age: 1, wetness, era });

/**
 * The clean time of a timed lap for `car` (no mistake, no scatter): its pace, style, programme, tyres (the set `ahead`
 * laps older), fuel (`ahead` laps lighter) and the rubber laid so far. lapTimeOf draws around it; PF-2 reads it ahead
 * (`ahead` = 1: the timed lap after the lap starting now) for the speed a prep lap ends at. No stream.
 */
const cleanTimedOf = (state, car, ahead = 0) => {
  const plan = car.run.plan;
  const set = car.run.set;
  const style = B.pace.styles[plan.style] || B.pace.styles.normal;
  const fuelCost = Math.max(0, car.fuel - ahead) * state.fuelPerLap;
  // Live laps start on the dry qualifying baseline. Account for tyre wear once
  // and add the physical grip cost once, corrected locally as the car moves.
  const wet = state.liveWeather ? 0 : state.wetness;
  const ref = Math.min(...[...dryCompounds(rulesFor(state.era)), "inter", "wet"].map((compound) => tyreTime({ compound, age: 1, wetness: wet, era: state.era })));
  const age = Math.max(1, set.laps + ahead);
  let tyre = tyreTime({ compound: set.compound, age, wetness: wet, era: state.era }) - ref;
  if (state.liveWeather) {
    const h = state.liveWeather.stats.line;
    if (set.compound === "wet" || set.compound === "inter") tyre = wetTyreAgeTime(set.compound, age, h);
    tyre += state.baseLap * (gripRatio(set.compound, h, state.year) - 1);
  }
  const evolution = (state.evolution.startSec ?? 0) + Math.max(state.evolution.max, state.carry + state.fieldLaps * state.evolution.perFieldLap);
  const offset = B.programmes[plan.programme]?.offset ? B.pace[B.programmes[plan.programme].offset] : 0;
  // RF-WKD-02/05: use the same integrated speed profile for the clock, the GPS and the approach to the line.
  // Scale only the car's baseline, leaving fuel, tyres, surface and subsequent losses at their full cost.
  const attack = attackShapeOf(state, plan);
  const reference = attack && traceLapOf(circuitOfState(state));
  const base = reference > 0 ? car.base * (attack.seconds / reference) : car.base + style.time;
  return base + offset + tyre + fuelCost + evolution;
};

/** The draws of a timed lap from the car's lap stream, in their fixed order: mistake, scatter, sector split, where. */
const drawTimedScatter = (state, car, style) => {
  const wet = state.wetness;
  const mistake = car.stream.chance(style.mistake * (1 + wet)) ? car.stream.range(B.pace.mistakeCost[0], B.pace.mistakeCost[1]) : 0;
  const scale = state.kind === "practice" ? B.pace.noiseScale : B.pace.qualifyingNoiseScale;
  const noise = car.stream.normal(0, state.volatility * scale * (1 + wet));
  const split = [car.stream.range(0, 1), car.stream.range(0, 1), car.stream.range(0, 1)];
  const where = car.stream.int(0, 2);
  return { mistake, noise, split, where };
};

/**
 * PISTA-FLUIDA PF-2 (RF-WKD-03, RF-SIM-15): the timed lap that should follow the lap starting now - its kind as the pit
 * wall's plan stands (nextLapKind, counting the lap starting now), or null. A forecast only: it decides whether that
 * lap's draws are taken now (they are taken from the same stream in the same order either way, and kept for the next
 * timed lap if the forecast fails).
 */
const timedNextOf = (state, car, kind) => {
  const run = car.run;
  const segment = currentSegment(state);
  if (!run || kind === "in" || car.boxRequest || state.flag || car.fuel - 1 < 1.5) return null;
  if (segment.lapLimit && segment.lapLimit - car.laps <= 1) return null;
  if (state.kind === "practice") return run.timed + (kind === "timed" ? 1 : 0) < run.plan.laps ? "timed" : null;
  if ((kind === "out" || kind === "burn") && (run.burned ?? 0) + (kind === "burn" ? 1 : 0) < (run.plan.burn ?? 0)) return null;
  if (run.pushes + (kind === "push" ? 1 : 0) >= run.plan.push) return null;
  return kind === "out" || kind === "cool" || kind === "burn" ? "push" : null;
};

/** The time of a lap of this kind starting now (and its sectors), drawn from the car's own stream. */
const lapTimeOf = (state, car, kind) => {
  const plan = car.run.plan;
  const set = car.run.set;
  const style = B.pace.styles[plan.style] || B.pace.styles.normal;
  const fuelCost = car.fuel * state.fuelPerLap;
  if (kind === "out" || kind === "cool" || kind === "in" || kind === "burn") {
    const factor = kind === "out" ? B.laps.outLap : kind === "cool" ? B.laps.coolLap : kind === "burn" ? B.laps.burnLap : B.laps.inLap;
    // PF-2: drawn at the start of the lap before when a slow lap was due next (the same draw, in the same order).
    const jitter = Number.isFinite(car.nextJitter) ? car.nextJitter : car.stream.normal(0, 0.6);
    car.nextJitter = null;
    const grip = state.liveWeather ? gripRatio(set.compound, state.liveWeather.stats.line, state.year) : 1;
    return { time: state.baseLap * factor * grip + fuelCost + jitter, sectors: null };
  }
  const wet = state.wetness;
  const clean = cleanTimedOf(state, car);
  // PF-2: drawn already, at the start of the lap before (preDrawTimed), or now - the same draws in the same order.
  const { mistake, noise, split, where } = car.nextScatter || drawTimedScatter(state, car, style);
  car.nextScatter = null;
  const time = clean + mistake + noise;
  // Keep the timing lines at the same distances. An attack gains more in the sector with the hard braking.
  const attack = attackShapeOf(state, plan);
  const circuit = circuitOfState(state);
  const [a, b] = attack && circuit.timeShare
    ? state.sectorShares.map((share) => timeShareAtDistance(attack, distanceAtTimeShare(circuit, share)))
    : state.sectorShares;
  const sum = split[0] + split[1] + split[2] || 1;
  const extra = mistake + noise;
  const shares = [a, b - a, 1 - b];
  const sectors = shares.map((share, index) => clean * share + extra * (B.pace.sectorNoiseShare * (split[index] / sum) + (index === where ? 1 - B.pace.sectorNoiseShare : 0)));
  // TYR-1: the set's wear in the lap, for the step session to spend by tyreSens (beginSessionLap).
  return { time, sectors, mistake: mistake > 0, mistakeSec: mistake, where, pick: split[where], tyreWear: sessionTyreWearTimeOf({ set, wetness: wet, era: state.era }) };
};

// ------------------------------------------------------------------ local yellows (SES-3)

/** The standard normal's 90th percentile: turns a measured median and p90 into a log-normal spread. */
const Z90 = 1.2815515655446004;

/** SES-3: the row of sessions.json yellow.eras for `year` (every year has one, measured or pending). */
export const yellowEraOf = (year) => B.yellow.eras.find((row) => year >= row.from && year <= row.to) || null;

/** The sector (1-based) of distance share `s` against the circuit's sector starts (circuit.sectors). */
const sectorOfDistance = (circuit, s) => {
  const starts = circuit?.sectors;
  if (!Array.isArray(starts) || !starts.length || !Number.isFinite(s)) return null;
  let sector = 1;
  starts.forEach((start, index) => {
    if (s >= start) sector = index + 1;
  });
  return sector;
};

/**
 * SES-3 (F1M24-GAMEPLAY §1.5, §1.7 `yellow`; RF-SIM-10): does the mistake on timed lap `record` put
 * the car off and bring out a local yellow, and where and for how long. The draws come from the car's
 * own yellow stream (four on every mistake lap, in a fixed order), never from its lap stream: the laps
 * are the same with and without yellows (RF-SIM-15, RNF-05). The place is a corner of the timing sector
 * the time was lost in (`where`), or the middle of it; the sector in the event is circuit.sectors'.
 * Null when the mistake is only a moment (no yellow).
 */
const planYellow = (state, car, record, where) => {
  const Y = B.yellow;
  const kind = Y.chance[state.kind] !== undefined ? state.kind : "qualifying";
  const stream = car.yellowStream;
  const off = stream.chance(Y.chance[kind]);
  const pick = stream.range(0, 1);
  const double = stream.chance(Y.doubleShare[kind]);
  const z = stream.normal(0, 1);
  if (!off) return null;
  const circuit = circuitOfState(state);
  const bounds = [0, ...state.sectorShares, 1];
  const from = bounds[where] ?? 0;
  const to = bounds[where + 1] ?? 1;
  const hasTrace = Boolean(circuit?.timeShare && circuit?.distShare);
  const d0 = hasTrace ? distanceAtTimeShare(circuit, from) : from;
  const d1 = to >= 1 ? 1 : hasTrace ? distanceAtTimeShare(circuit, to) : to;
  const corners = (circuit?.corners || []).filter((corner) => Number.isFinite(corner.apex) && corner.apex >= d0 && corner.apex < d1);
  const corner = corners.length ? corners[Math.min(corners.length - 1, Math.floor(pick * corners.length))] : null;
  const s = corner ? corner.apex : hasTrace ? distanceAtTimeShare(circuit, (from + to) / 2) : (from + to) / 2;
  const share = hasTrace ? timeShareAtDistance(circuit, s) : s;
  const spread = double ? Y.durationSec.double : Y.durationSec.single;
  const sigma = Math.log(spread.p90 / spread.median) / Z90;
  const duration = clamp(spread.median * Math.exp(sigma * z), spread.p10, spread.p90);
  const at = record.start + clamp(share, 0, 1) * (record.end - record.start);
  return {
    at,
    until: at + duration,
    // SES-4: the time share of the place, to move the yellow with the lap if the driver lifts before it.
    share: clamp(share, 0, 1),
    sector: sectorOfDistance(circuit, s) ?? where + 1,
    corner: corner?.number ?? null,
    s,
    double,
    waved: false,
    dropped: false,
  };
};

/** When the car's planned yellow is due (Infinity without one, or once waved or dropped). */
const yellowDue = (car) => {
  const yellow = car.record?.yellow;
  return yellow && !yellow.waved && !yellow.dropped ? yellow.at : Infinity;
};

/**
 * Wave the yellow of `car`'s lap: the §1.7 event {sector, marshalPost, double, s, until}, plus the corner
 * (the post at that corner waves it; the FIA marshal-sector numbering is not in the circuit data) and
 * the car. The view only paints it (components/tower.js sessionYellowsAt).
 */
const waveYellow = (state, car) => {
  const yellow = car.record.yellow;
  yellow.waved = true;
  state.events.push({
    t: round3(yellow.at),
    type: "yellow",
    carId: car.id,
    segment: state.segment,
    sector: yellow.sector,
    marshalPost: yellow.corner,
    corner: yellow.corner,
    double: yellow.double,
    s: Math.round(yellow.s * 10000) / 10000,
    until: round3(yellow.until),
  });
  // SES-8: until when a waved yellow may still be met, so a lap retimed by traffic looks again.
  state.yellowUntil = Math.max(state.yellowUntil ?? 0, yellow.until);
  // SES-4: the car that went off does not meet its own yellow on this lap; everybody else may.
  const record = car.record;
  record.seenYellows = [...(record.seenYellows || []), state.events.length - 1];
  state.cars.forEach((other) => planYellowHit(state, other, yellow.at));
};

/** SES-3: the yellows of the current segment still waved at session time `tau` (the events). Read-only. */
export const sessionYellows = (state, tau = state.clock) =>
  state.events.filter((event) => event.type === "yellow" && event.segment === state.segment && event.t <= tau && event.until > tau);

// ------------------------------------------------------------------ the lap under a yellow (SES-4)

/** SES-4: the row of sessions.json yellow.laps.eras for `year`: what a driver must do at a single and a double yellow. */
export const yellowLapRuleOf = (year) => B.yellow.laps.eras.find((row) => year >= row.from && year <= row.to) || null;

const isTimedLap = (record) => Boolean(record && (record.kind === "push" || record.kind === "timed") && record.flying && !record.aborted);

/** The share of `record`'s lap gone at `tau`, on its warped timeline (the same reading as components/raceClock lapShareAt). */
const lapShareAt = (record, tau) => {
  const warp = record.warp;
  const e = effOf(record, tau);
  const end = effEndOf(record);
  if (!warp) return clamp((e - record.start) / Math.max(EPS, end - record.start), 0, 1);
  const w = effOf(record, warp.at);
  if (e <= w) return clamp(((e - record.start) / Math.max(EPS, w - record.start)) * warp.share, 0, 1);
  return clamp(warp.share + ((e - w) / Math.max(EPS, end - w)) * (1 - warp.share), 0, 1);
};

/** When `record`'s lap reaches time share `share`, on the same warped timeline (and its lifts, PF-2). */
const lapTimeAtShare = (record, share) => {
  const warp = record.warp;
  const end = effEndOf(record);
  if (!warp) return effInverse(record, record.start + share * (end - record.start));
  const w = effOf(record, warp.at);
  if (share <= warp.share) return effInverse(record, record.start + (warp.share > EPS ? (share / warp.share) * (w - record.start) : 0));
  return effInverse(record, w + ((share - warp.share) / Math.max(EPS, 1 - warp.share)) * (end - w));
};

/** The time share of the lap at distance share `s` (the event's place). */
const timeShareOfPlace = (state, s) => {
  const circuit = circuitOfState(state);
  return circuit?.timeShare && circuit?.distShare ? timeShareAtDistance(circuit, s) : s;
};

/**
 * SES-4: the next yellow car `car` meets on its timed lap from `now`: the first waved yellow of the
 * segment whose place the lap reaches while it is out (t <= pass < until), not yet met on this lap.
 * Kept as record.yellowHit {at, event}; none on other laps. Pure geometry and the event list, no draw.
 */
const planYellowHit = (state, car, now) => {
  const record = car.record;
  if (!record) return;
  delete record.yellowHit;
  if (!isTimedLap(record)) return;
  const seen = record.seenYellows || [];
  let hit = null;
  state.events.forEach((event, index) => {
    if (event.type !== "yellow" || event.segment !== state.segment || seen.includes(index)) return;
    const at = lapTimeAtShare(record, clamp(record.drive ? lapShareOfDistance(state, record, event.s) : timeShareOfPlace(state, event.s), 0, 1));
    if (at < now - EPS || at < event.t - EPS || at >= event.until || at >= record.end - EPS) return;
    if (!hit || at < hit.at - EPS) hit = { at, event: index };
  });
  if (hit) record.yellowHit = hit;
};

/** When the car meets its next yellow (Infinity without one). */
const yellowHitDue = (car) => car.record?.yellowHit?.at ?? Infinity;

/** The rest of a timed lap at cool-down pace from `at`, no time (the order "Abortar vuelta" and the yellow's "abandon"). */
const abortLapAt = (state, car, at, extra = {}, easeFrom = at) => {
  const record = car.record;
  const share = lapShareAt(record, at);
  // PF-2 round 2: the rest of the flying lap at its own pace (its effective time left), before the lifts change.
  const flyingRest = Math.max(0, effEndOf(record) - effOf(record, at));
  // PF-2: lifts not begun are dropped; one under way still costs what is left of it.
  let pending = 0;
  if (record.lifts) {
    record.lifts = record.lifts.filter((lift) => lift.at < at);
    pending = liftTotalOf(record) - liftLostBy(record, at);
    if (!record.lifts.length) delete record.lifts;
  }
  record.aborted = true;
  gpsEpoch += 1;

  record.warp = { at, share };
  // SES-3: aborted before the place of the mistake - it never happens, nor does its yellow.
  if (record.yellow && !record.yellow.waved && record.yellow.at > at) record.yellow.dropped = true;
  delete record.flying;
  delete record.sectors;
  delete record.yellowHit;
  delete record.deleteFor;
  // PF-2 round 2: the rest at cool-down pace (abortRest) as before, but reached by easing off - the flying pace kept on
  // the warp and the difference taken as a lift with ramps (impeded.rampSec), not a drop of speed in one frame.
  const rest = (1 - share) * state.baseLap * B.laps.abortRest;
  const slower = rest - flyingRest;
  const ramp = B.traffic.yield.impeded.rampSec;
  if (slower > 0 && flyingRest > 2 * ramp) {
    record.end = at + flyingRest + pending;
    // (From easeFrom: an order given now eases off from the end of the step, so nothing already drawn moves.)
    const lead = Math.max(0, Math.min(easeFrom - at, flyingRest - 2 * ramp));
    if (!addLift(state, record, at + lead, flyingRest - lead + slower, slower, ramp)) record.end = at + rest + pending;
  } else record.end = at + rest + pending;
  car.state = "cool";
  state.events.push({ t: round3(at), type: "abort", carId: car.id, ...extra });
};

/** The driver lifts at `at` and the lap is `loss` seconds longer from there on (time, end and the sector it is in). */
const liftAt = (state, record, at, loss) => {
  if (!(loss > 0)) return;
  shiftLapAt(state, record, at, loss);
};

/**
 * The lap is `delta` seconds longer (> 0) or shorter (< 0) from `at` on: a warp at the car's place, the end,
 * the time and the sector it is in, and the car's own mistake further on (SES-4 lift, SES-8 traffic).
 */
const shiftLapAt = (state, record, at, delta) => {
  if (!delta) return;
  const share = lapShareAt(record, at);
  record.warp = { at, share };
  record.end += delta;
  if (Number.isFinite(record.flying)) record.flying += delta;
  const loss = delta;
  if (Array.isArray(record.sectors)) {
    const [a, b] = state.sectorShares;
    const sector = share < a ? 0 : share < b ? 1 : 2;
    record.sectors = record.sectors.map((time, index) => (index === sector ? time + loss : time));
  }
  // The car's own mistake further on comes later on the slower lap, and so does its yellow.
  const own = record.yellow;
  if (own && !own.waved && !own.dropped && own.at > at) {
    const duration = own.until - own.at;
    own.at = lapTimeAtShare(record, own.share);
    own.until = own.at + duration;
  }
};

/** The rest of a lap `added` seconds later after a lift: its end, pit entry, sectors and yellow. */
const shiftForLift = (state, record, { at, dur }, added) => {
  gpsEpoch += 1;
  const middle = lapShareAt(record, at + dur / 2);
  record.end += added;
  if (record.in && record.pit) record.pit.entryAt += added;
  if (Number.isFinite(record.flying)) record.flying += added;
  if (Array.isArray(record.sectors)) {
    const [a, b] = state.sectorShares;
    const sector = middle < a ? 0 : middle < b ? 1 : 2;
    record.sectors = record.sectors.map((time, index) => (index === sector ? time + added : time));
  }
  const own = record.yellow;
  if (own && !own.waved && !own.dropped && own.at > at) {
    const duration = own.until - own.at;
    own.at = lapTimeAtShare(record, own.share);
    own.until = own.at + duration;
  }
};

/**
 * RF-WKD-02, RF-SIM-01. A hold that starts with another one becomes part of it: the losses add up over a longer cut
 * whose recovery stays within impeded.accelMps2 (heldShapeOf). False, and nothing changes, when it does not fit.
 */
const mergeHold = (state, record, twin, loss) => {
  const rest = record.lifts.filter((lift) => lift !== twin);
  const alone = { ...record, lifts: rest, end: record.end - twin.loss };
  const total = twin.loss + loss;
  const held = heldShapeOf(state, alone, twin.at, twin.dur, total, twin.ramp);
  const trackEnd = record.in && record.pit ? record.pit.entryAt : record.end;
  if (!(held.dur <= trackEnd - EPS - twin.at)) return false;
  const lift = { ...twin, dur: round3(held.dur), loss: round3(total), rampUp: round3(held.rampUp) };
  if (rest.some((other) => other.at < lift.at + lift.dur && other.at + other.dur > lift.at) && minPaceWith(alone, lift) < YIELD.minPaceShare) return false;
  record.lifts = [...rest, lift];
  shiftForLift(state, record, lift, lift.loss - twin.loss);
  return true;
};

/**
 * PF-2: a lift of `loss` seconds over [at, at + dur] on `record` (see liftCurve): eased, never slower than
 * 1 − 2 × loss / dur of its pace, ended before the lap's track part ends (an in-lap's pit entry, else the line; shortened
 * to fit, dropped if it cannot fit `loss` that way). The end, a timed lap's time and the sector of its middle, an
 * in-lap's pit entry and the car's own mistake further on carry the loss. Returns whether it was added.
 */
const addLift = (state, record, from, span, loss, ramp = null) => {
  // Held at one moment by several cars (a queue at the pit exit): one hold with the whole loss. Equal lifts on top of
  // each other also stacked their way back up: 52 m/s2 out of the pits in Bahrain 2024.
  const twin = ramp && record.lifts ? record.lifts.find((lift) => lift.ramp && Math.abs(lift.at - Math.max(from, record.track ? record.track.at : record.start)) < state.dt / 2) : null;
  if (twin) return mergeHold(state, record, twin, loss);
  // PF-2 r3: never before the car is on the track (an out-lap still in the pit lane or queued at the light): the lap's
  // track timeline starts there, and a lift before it moved the car behind the pit exit or to the line in one frame
  // (jumps of 500 m in a frame in Melbourne 2012 with the field sent out at once). Same end, shorter.
  const onAt = record.track ? record.track.at : record.start;
  const at = Math.max(from, onAt);
  const dur = span - (at - from);
  if (!loss || !(dur > 0)) return false;
  const trackEnd = record.in && record.pit ? record.pit.entryAt : record.end;
  const room = trackEnd - EPS - at;
  let length = Math.min(dur, room);
  let rampUp = null;
  if (ramp) {
    // Held behind another car: two ramps and a flat cut of its pace no deeper than impeded.floorShare. VUELTA-ESTILO: back
    // up at the car's own acceleration, the lift longer if that needs it (heldShapeOf), within the lap's track part.
    const floor = 1 - B.traffic.yield.impeded.floorShare + 1e-9;
    if (!(length >= 2 * ramp) || loss / (length - ramp) > floor) return false;
    const held = heldShapeOf(state, record, at, length, loss, ramp);
    const longer = Math.min(held.dur, room);
    const up = longer < held.dur ? heldShapeOf(state, record, at, longer, loss, ramp).rampUp : held.rampUp;
    if (up > ramp && up < longer - ramp + 1e-9 && loss / (longer - (ramp + up) / 2) <= floor) {
      rampUp = up;
      length = longer;
    }

  } else if (loss < 0) {
    // A gain (a slow car speeding up a little): never above 1 + yield.plan.gainShare of its pace.
    if (!(length >= (2 * -loss) / B.traffic.yield.plan.gainShare - 1e-9)) return false;
  } else if (!(length >= 2.2 * loss) || !(length >= B.traffic.yield.minMoveSec)) return false;
  const lift = { at: round3(at), dur: round3(length), loss: round3(loss), ...(ramp ? { ramp: round3(ramp) } : {}), ...(rampUp ? { rampUp: round3(rampUp) } : {}) };
  // PF-2 r3: lifts that overlap add up; their sum must never take the car below yield.minPaceShare of its pace (before:
  // two deep lifts at once on an out-lap queue ran its timeline backwards - drawn reversing and jumping hundreds of
  // metres in a frame, Melbourne 2012 with the whole field sent out at once).
  if (record.lifts && record.lifts.some((other) => other.at < lift.at + lift.dur && other.at + other.dur > lift.at) && minPaceWith(record, lift) < YIELD.minPaceShare) return false;

  record.lifts = [...(record.lifts || []), lift];
  shiftForLift(state, record, lift, lift.loss);
  return true;
};

/**
 * SES-4 (RF-SIM-10, RF-WKD-02): car `car` reaches the yellow it was due to meet. The era's rule for the
 * flag decides; under "lift" the driver still gives the lap up as often as OpenF1's drivers did. Two
 * draws on every meeting, in a fixed order, from the car's yellowLap stream.
 */
const meetYellow = (state, car) => {
  const record = car.record;
  const { at, event: index } = record.yellowHit;
  const event = state.events[index];
  record.seenYellows = [...(record.seenYellows || []), index];
  delete record.yellowHit;
  const L = B.yellow.laps;
  const flag = event.double ? "double" : "single";
  const rule = yellowLapRuleOf(state.year)?.[flag] || "lift";
  const giveUp = car.yellowLapStream.range(0, 1);
  const pick = car.yellowLapStream.range(0, 1);
  // The lap is spoilt either way: drivers give it up as often as the measured ones did (forced under "abandon").
  const outcome = rule === "abandon" || giveUp < L.abandonShare[flag] ? "abandon" : rule;
  const base = { carId: car.id, segment: state.segment, double: event.double, yellowAt: event.t };
  // SES-C1: the engineer tells the player's driver what the flag costs.
  const radio = { outcome, double: event.double, sector: event.sector ?? null };
  if (outcome === "abandon") {
    state.events.push({ t: round3(at), type: "yellowLap", ...base, outcome, lossSec: null });
    pushSessionRadio(state, car, "session-yellow", at, record.lap, radio);
    abortLapAt(state, car, at, { reason: "yellow" });
    return;
  }
  const spread = L.lossSec[flag];
  const loss = spread.p25 + pick * (spread.p75 - spread.p25);
  liftAt(state, record, at, loss);
  if (outcome === "delete") record.deleteFor = event.double ? "doubleYellow" : "yellow";
  state.events.push({ t: round3(at), type: "yellowLap", ...base, outcome, lossSec: round3(loss) });
  pushSessionRadio(state, car, "session-yellow", at, record.lap, radio);
  planYellowHit(state, car, at);
};

/**
 * SES-2: make `record` the in-lap that ends in the garage. The car is on the track from `trackAt` at
 * time share `from` of the lap at `pace` seconds a lap; it reaches pit entry, then drives the lane on
 * the physical profile down to its box (v = 0 there). `pit.entryAt` is when it turns in.
 */
const toInLap = (state, car, record, trackAt, from, pace) => {
  // Q-SIM: pit entry on the lap's own shape (a slow lap is not the trace).
  const entryShare = record.shape && state.lane.hasLane ? lapShareOfDistance(state, record, state.lane.entryDistance) : state.pitEntryShare;
  let entryAt = trackAt + Math.max(0, entryShare - from) * pace;
  // PF-2: the lifts already on the lap (it was called in during an out-lap) still cost their time; one that would
  // run past pit entry is dropped.
  if (record.lifts) {
    let kept = 0;
    record.lifts = record.lifts.filter((lift) => {
      const fits = lift.at + lift.dur <= entryAt + kept;
      if (fits) kept += lift.loss;
      return fits;
    });
    if (!record.lifts.length) delete record.lifts;
    entryAt += kept;
  }
  record.in = true;
  record.box = true;
  record.track = { at: trackAt, from, pace };
  record.pit = { lane: car.lane.inSec, stationary: 0, entryAt };
  record.end = entryAt + car.lane.inSec;
  return record;
};

/** Start a lap of `kind` at session time `at` (an out-lap with its garage exit, see leave). */
const beginLap = (state, car, kind, at, garageExit = null) => {
  const { time, sectors, mistake, mistakeSec, where, pick } = lapTimeOf(state, car, kind);
  car.laps += 1;
  const previous = car.history[car.history.length - 1] || null;
  const record = { lap: car.history.length + 1, start: at, end: at + time, kind, compound: car.run.set.compound };
  // PF-2 (RF-WKD-03, RF-SIM-15): the timed lap that should follow has its draws taken now (same stream, same order), so
  // this lap knows the speed to cross the line at and the view the lap that comes (record.nextTime: its time but for
  // the rubber laid meanwhile).
  if (timedNextOf(state, car, kind)) {
    if (!car.nextScatter) car.nextScatter = drawTimedScatter(state, car, B.pace.styles[car.run.plan.style] || B.pace.styles.normal);
    record.nextTime = cleanTimedOf(state, car, 1) + car.nextScatter.mistake + car.nextScatter.noise;
    // VUELTA-ESTILO: that lap's mistake is lost at one corner; the line is crossed at the pace of the rest of it.
    const sc = car.nextScatter;
    const circuit = circuitOfState(state);
    if (sc.mistake > 0 && circuit) {
      const corner = mistakeCornerOf(circuit, { where: sc.where, pick: sc.split[sc.where] });
      const geo = Number.isInteger(corner) ? timedShapeOf(circuit, driveStyleOf(state, car.run.plan), { mistake: sc.mistake, at: corner, time: record.nextTime }) : null;
      if (geo && geo.paceShare < 1) record.nextLinePace = round3(record.nextTime * geo.paceShare);
    }
  } else if (kind !== "in") {
    // A slow lap next (a cool-down, an in-lap): its jitter now, so the view runs on into it at its own pace.
    if (!Number.isFinite(car.nextJitter)) car.nextJitter = car.stream.normal(0, 0.6);
    record.nextJitter = car.nextJitter;
  }
  // Q-SIM: a slow lap runs on the steady shape of its ratio (lapShape.js), fixed now.
  if (isSteadyKind(kind)) {
    record.shape = shapeRatioOf(time, state.baseLap);
    // An out-lap or a cool-down lap ends into a timed lap: on it from the last corner before the line (lapShape.js prep,
    // PF-2), at the speed of the lap expected next (a fuel-burn lap at its own pace).
    if (kind === "out" || kind === "cool") {
      record.shapePrep = true;
      // VUELTA-ESTILO: from the last corner it is on the timed lap as the driver will drive it (its pace style).
      if (car.run.plan.style) record.shapeStyle = driveStyleOf(state, car.run.plan);
      const burn = kind === "out" && (car.run.burned ?? 0) < (car.run.plan.burn ?? 0);
      const next = burn ? state.baseLap * B.laps.burnLap + Math.max(0, car.fuel - 1) * state.fuelPerLap : record.nextLinePace ?? record.nextTime ?? cleanTimedOf(state, car, 1);
      record.shapeScale = endScaleOf(time, record.shape, next);
    }
    // PF-2: straight after a lap on the track, from the speed it crossed the line at (not down to the cruise at once).
    if (!garageExit && previous && !previous.in && Math.abs(previous.end - at) < 1e-6) {
      const start = startScaleOf(circuitOfState(state), lineSpeedOf(state, previous), time, record.shape);
      if (start !== null) record.shapeStart = start;
    }
  }
  if (kind === "out") {
    record.out = true;
    if (garageExit) {
      // PF-2 r3: the out-lap starts where the car joins the track at the speed it comes out of the pit exit with (the
      // garage-exit profile's last speed; from a standstill when it queued at the light), not at the steady lap's speed
      // there (a drop from 39 to 30 m/s in one frame at the join in Melbourne 2012).
      const profile = state.lane.hasLane ? exitProfileOf(state, garageExit.box) : null;
      if (profile && record.shape) {
        const joinV = garageExit.queueSec > 0.05 ? 0 : garageExitAt(profile, profile.T).v;
        const start = startScaleOf(circuitOfState(state), Math.max(B.laps.shape.joinMinMps, joinV), time, record.shape, state.lane.exitDistance);
        if (start !== null) {
          record.shapeStart = start;
          record.shapeStartAt = state.lane.exitDistance;
        }
      }
      // On the track from the end of the exit line to the line only: the share of the lap after it.
      const from = state.lane.hasLane ? lapShareOfDistance(state, record, state.lane.exitDistance) : state.lane.exitShare;
      record.garageExit = garageExit;
      record.track = { at: garageExit.trackAt, from, pace: time };
      record.end = garageExit.trackAt + (1 - from) * time;
    }
  }
  if (kind === "push" || kind === "timed") {
    record.flying = time;
    record.sectors = sectors;
    if (state.liveWeather) record.grip = gripRatio(record.compound, state.liveWeather.stats.line, state.year);
    let yellow = null;
    if (mistake) {
      record.mistake = true;
      yellow = planYellow(state, car, record, where);
      if (yellow) record.yellow = yellow;
    }
    // VUELTA-ESTILO (RF-WKD-03, RF-SIM-09): the lap driven in its pace style, the mistake at one corner of the sector it
    // was lost in (by the split the lap already drew: no new draw, and the same with or without yellows, RNF-05) instead
    // of spread over the lap; a yellow it brings out is waved at that corner.
    const circuit = circuitOfState(state);
    const at = mistake && circuit ? mistakeCornerOf(circuit, { where, pick }) : null;
    record.drive = { style: driveStyleOf(state, car.run.plan), time: round3(time), ...(Number.isInteger(at) ? { mistake: round3(mistakeSec), at } : {}) };
    if (lapGeometryOf(state, record) === circuit) delete record.drive;
    if (yellow && Number.isInteger(at)) {
      const duration = yellow.until - yellow.at;
      const s = circuit.distShare[at];
      const near = (circuit.corners || []).filter((corner) => Number.isFinite(corner.apex)).reduce((best, corner) => (!best || Math.abs(corner.apex - s) < Math.abs(best.apex - s) ? corner : best), null);
      yellow.s = s;
      yellow.sector = sectorOfDistance(circuit, s) ?? yellow.sector;
      if (near && Number.isFinite(near.number)) yellow.corner = near.number;
      yellow.share = clamp(lapShareOfDistance(state, record, s), 0, 1);
      yellow.at = record.start + yellow.share * (record.end - record.start);
      yellow.until = yellow.at + duration;
    }
  }
  if (kind === "in") toInLap(state, car, record, at, 0, time);
  car.history.push(record);
  car.record = record;
  car.state = kind === "push" || kind === "timed" ? "flying" : kind;
  // SES-4: a yellow already waved ahead of the lap.
  planYellowHit(state, car, at);
  // SES-C1: a qualifying attempt starts at the line.
  if (kind === "push") pushSessionRadio(state, car, "session-push", at, record.lap, { attempt: car.run.pushes + 1, of: car.run.plan.push ?? null, compound: record.compound });
  return record;
};

/** The lap that follows the one just finished. */
const nextLapKind = (state, car, finished) => {
  const segment = currentSegment(state);
  const run = car.run;
  if (finished.kind === "in") return null;
  const limitLeft = segment.lapLimit ? segment.lapLimit - car.laps : Infinity;
  if (car.boxRequest || state.flag || car.fuel < 1.5 || limitLeft <= 1) return "in";
  if (state.kind === "practice") return run.timed < run.plan.laps ? "timed" : "in";
  // Fuel burn (2006-2007 Q3): the burn laps first, straight after the out-lap.
  if ((finished.kind === "out" || finished.kind === "burn") && (run.burned ?? 0) < (run.plan.burn ?? 0)) return "burn";
  if (run.pushes >= run.plan.push) return "in";
  // Two pushes back to back only on the out-lap's heat; between attempts a cool-down lap.
  if (finished.kind === "out" || finished.kind === "cool" || finished.kind === "burn") return "push";
  return limitLeft <= 2 ? "in" : "cool";
};

// ------------------------------------------------------------------ the race's shape (SES-C1)

/**
 * The car's place in the segment now: position (1-based, null without a time), the gap of its best to the
 * top and, in a knockout segment, the last place that goes through (`cutoff`) and whether it is below it.
 */
const standingOf = (state, car) => {
  const ranked = rankOf(state);
  const top = ranked[0]?.best ?? null;
  const position = car.best === null ? null : ranked.indexOf(car) + 1 || null;
  const out = { position, gapSec: car.best === null || top === null ? null : round3(car.best - top) };
  const drop = currentSegment(state)?.drop;
  if (drop) {
    out.cutoff = Math.max(0, ranked.length - drop);
    out.dropZone = position === null || position > out.cutoff;
  }
  return out;
};

/** SES-C1: a timed lap finished at the line (kept or deleted): the `lapComplete` event and the engineer's call. */
const lapComplete = (state, car, record, at, improved) => {
  const deleted = record.deleted ? record.deleted.reason : null;
  const time = deleted ? record.deleted.time : record.flying;
  const sectors = deleted ? record.deleted.sectors : record.sectors;
  const standing = standingOf(state, car);
  state.events.push({
    t: round3(at),
    lap: record.lap,
    type: "lapComplete",
    carId: car.id,
    segment: state.segment,
    kind: record.kind,
    time: round3(time),
    sectors: Array.isArray(sectors) ? sectors.map(round3) : null,
    compound: record.compound,
    improved: Boolean(improved),
    deleted,
    ...standing,
  });
  if (deleted) pushSessionRadio(state, car, "session-lap-deleted", at, record.lap, { time: round3(time), reason: deleted, ...standing });
  else pushSessionRadio(state, car, "session-lap", at, record.lap, { time: round3(time), improved: Boolean(improved), ...standing });
};

/** SES-C1: when the car on its way out of the garage joins the track (Infinity once announced, or without one). */
const joinDue = (car) => {
  const record = car.record;
  const exit = record?.garageExit;
  return exit && car.joinedFrom !== record.start ? exit.trackAt : Infinity;
};

/** SES-C1: the car crosses the end of the pit-exit line and joins the track: `garageExit` and the radio. */
const joinTrack = (state, car) => {
  const record = car.record;
  const exit = record.garageExit;
  car.joinedFrom = record.start;
  const event = { t: round3(exit.trackAt), lap: record.lap, type: "garageExit", carId: car.id, segment: state.segment, queueSec: round3(exit.queueSec), laneSec: round3(exit.laneSec) };
  // The wait a rival pit wall took for a gap (SES-8), noted on the release.
  for (let index = state.events.length - 1; index >= 0; index -= 1) {
    const other = state.events[index];
    if (other.type !== "out" || other.carId !== car.id) continue;
    if (other.heldSec) event.heldSec = other.heldSec;
    break;
  }
  state.events.push(event);
  pushSessionRadio(state, car, "session-garage-exit", exit.trackAt, record.lap, { queueSec: event.queueSec, compound: record.compound, inLap: Boolean(record.in) });
};

/** The chequered flag of the segment: the event, and the call to each of the player's drivers out on the track. */
const raiseFlag = (state, segment) => {
  state.flag = true;
  state.events.push({ t: round3(segment.duration), type: "flag", segment: state.segment });
  state.cars.forEach((car) => {
    const record = car.record;
    if (!record || car.eliminated) return;
    // A timed lap under way still counts; any other lap is the last one before the garage.
    pushSessionRadio(state, car, "session-flag", segment.duration, record.lap, { onLap: record.kind, counts: isTimedLap(record) });
  });
};

/** The segment is classified: through or knocked out in a knockout, else the final place, to the player's drivers. */
const segmentRadio = (state, segment, ranked) => {
  state.cars.forEach((car) => {
    if (car.eliminated) return;
    const index = ranked.indexOf(car);
    const position = index >= 0 ? index + 1 : null;
    const base = { position, time: car.best === null ? null : round3(car.best) };
    if (segment.drop) pushSessionRadio(state, car, car.out === state.segment ? "session-knocked-out" : "session-through", state.clock, car.laps, base);
    else pushSessionRadio(state, car, "session-result", state.clock, car.laps, base);
  });
};

/** A lap ends: count it, time it, and start the next one (or put the car back in the garage). */
const endLap = (state, car) => {
  const record = car.record;
  const at = record.end;
  const set = car.run.set;
  set.laps += 1;
  car.fuel = Math.max(0, car.fuel - 1);
  state.fieldLaps += 1;
  if (record.kind === "burn") car.run.burned += 1;
  const bestBefore = car.best;
  if (record.flying && !record.aborted && record.deleteFor) {
    // SES-4: a time set through a yellow the era deletes - the attempt counts, the time does not.
    record.deleted = { time: record.flying, sectors: record.sectors || null, reason: record.deleteFor };
    delete record.flying;
    delete record.sectors;
    if (record.kind === "push") car.run.pushes += 1;
    else car.run.timed += 1;
    state.events.push({ t: round3(at), type: "lapDeleted", carId: car.id, time: round3(record.deleted.time), reason: record.deleteFor, segment: state.segment });
  } else if (record.flying && !record.aborted) {
    if (record.kind === "push") car.run.pushes += 1;
    else car.run.timed += 1;
    car.run.times.push(record.flying);
    const first = car.best === null;
    if (first || record.flying < car.best) {
      car.best = record.flying;
      car.bestLap = record.lap;
      car.bestSectors = record.sectors;
      car.bestCompound = set.compound;
      const overall = state.cars.every((other) => other === car || other.best === null || other.best > record.flying);
      state.events.push({ t: round3(at), type: overall ? "best" : "pb", carId: car.id, time: round3(record.flying), segment: state.segment });
    }
  } else if (record.aborted) {
    if (record.kind === "push") car.run.pushes += 1;
    else car.run.timed += 1;
  }
  if (!record.aborted && (Number.isFinite(record.flying) || record.deleted)) lapComplete(state, car, record, at, car.best !== bestBefore);
  const kind = nextLapKind(state, car, record);
  if (!kind) {
    car.state = "garage";
    car.record = null;
    car.boxRequest = false;
    car.returnedAt = at;
    car.lastRun = { setId: set.id, fuel: car.fuel, setup: car.setup ? { ...car.setup } : null };
    const times = car.run.times;
    const summary = {
      carId: car.id,
      ...(state.kind === "practice" && car.setup ? { setup: { ...car.setup } } : {}),
      programme: car.run.plan.programme,
      compound: set.compound,
      fuel: car.run.plan.fuel,
      laps: times.length,
      best: times.length ? round3(Math.min(...times)) : null,
      average: times.length ? round3(times.reduce((sum, time) => sum + time, 0) / times.length) : null,
      times: times.map(round3),
      from: car.run.from,
      to: round3(at),
    };
    car.runs.push(summary);
    state.events.push({ t: round3(at), type: "run", ...summary });
    car.run = null;
    return;
  }
  beginLap(state, car, kind, at);
};

/** Leave the garage at `at` with a sanitised plan. */
const leave = (state, car, plan, at) => {
  const set = pickSet(car, plan.compound, plan.set);
  if (!set) return false;
  const segment = currentSegment(state);
  if (segment.raceFuel && car.declaredFuel === null) car.declaredFuel = plan.fuel;
  car.fuel = plan.fuel;
  if (plan.setup) car.setup = { ...plan.setup };
  const target = state.setupTargets?.[car.id];
  if (state.kind === "practice" && state.setupMode !== "fixed" && target && car.setup) {
    car.baseWithoutSetup ??= car.base;
    car.base = car.baseWithoutSetup + setupLapTime(satisfactionOf(car.setup, target, state.setupProfile));
  }
  car.run = { plan, set, pushes: 0, timed: 0, burned: 0, times: [], from: round3(at) };
  car.boxRequest = false;
  // SES-2: rolled out, down the lane from the box, then onto the track when the exit is clear.
  const { rollOutSec } = state.lane;
  const arrival = at + rollOutSec + car.lane.exitSec;
  const trackAt = clearExitAt(state, arrival);
  state.exitQueue.push(trackAt);
  const garageExit = { rollOutSec, laneSec: car.lane.exitSec, queueSec: trackAt - arrival, trackAt, box: car.box, metres: car.lane.metres };
  beginLap(state, car, "out", at, garageExit);
  state.events.push({ t: round3(at), type: "out", carId: car.id, compound: set.compound, fuel: plan.fuel, trackAt: round3(trackAt), queueSec: round3(trackAt - arrival) });
  return true;
};

// ------------------------------------------------------------------ the clock

/**
 * trabajo-garaje (RF-WKD-03, RF-STF-07): the seconds of work in the garage before a car can
 * leave with `plan` (sanitised), item by item: the base turnaround, another tyre set, the fuel
 * added and a setup change, all scaled by the crew. Nothing before the first run of a segment.
 */
const workOf = (state, car, plan) => {
  const w = B.garage.work;
  const last = car.lastRun;
  if (!last) return { total: 0, items: [], crewFactor: 1 };
  const items = [{ kind: "base", sec: w.baseSec }];
  const set = pickSet(car, plan.compound, plan.set);
  if (set && set.id !== last.setId) items.push({ kind: "tyres", sec: w.tyreSec });
  const fuel = Math.max(0, (plan.fuel ?? 0) - (last.fuel ?? 0));
  if (fuel > 0) items.push({ kind: "fuel", sec: fuel * w.fuelPerLapSec, laps: fuel });
  const points = plan.setup ? setupDistance(last.setup || car.setup, plan.setup) : 0;
  if (points > 0) items.push({ kind: "setup", sec: w.setup.baseSec + w.setup.perPoint * points, points });
  const crewFactor = car.crew === null || car.crew === undefined ? 1 : clamp(1 - w.crewPerPoint * (car.crew - w.crewRef), w.crewMin, w.crewMax);
  const total = items.reduce((sum, item) => sum + item.sec, 0) * crewFactor;
  return { total: round3(total), items: items.map((item) => ({ ...item, sec: round3(item.sec * crewFactor) })), crewFactor: round3(crewFactor) };
};

/** When the car can leave with `plan`: back in the garage plus the work it asks for. */
const readyFor = (state, car, plan) => (car.returnedAt === null ? 0 : car.returnedAt + workOf(state, car, sanitisePlan(state, car, plan || {})).total);

/**
 * What the garage has to do before car `carId` leaves with `plan`, for the pit wall to see before
 * it confirms (§2.12.3: the sum shown before the order): {total, items, crewFactor, readyAt}.
 */
export const garageWorkOf = (state, carId, plan = {}) => {
  const car = carOf(state, carId);
  if (!car) return null;
  const work = workOf(state, car, sanitisePlan(state, car, plan));
  return { ...work, readyAt: car.returnedAt === null ? 0 : round3(car.returnedAt + work.total) };
};

/** The next thing that happens to a car, and when (Infinity if nothing is due). */
const nextDue = (state, car) => {
  if (car.eliminated) return Infinity;
  if (car.record) return car.record.end;
  if (state.flag) return Infinity;
  if (car.pending) return Math.max(car.pending.at, readyFor(state, car, car.pending.plan || car.nextPlan || (car.auto ? car.aiPlans[0]?.plan : null)));
  if (car.auto && car.aiPlans.length) return Math.max(car.aiPlans[0].at, readyFor(state, car, car.aiPlans[0].plan));
  return Infinity;
};

const handleDue = (state, car, at) => {
  if (car.record) {
    endLap(state, car);
    return;
  }
  const segment = currentSegment(state);
  if (car.pending) {
    const { plan, slot } = car.pending;
    car.pending = null;
    leave(state, car, sanitisePlan(state, car, plan || car.nextPlan || (car.auto ? car.aiPlans[0]?.plan : null) || {}), at);
    if (slot) car.aiPlans = [];
    return;
  }
  const next = car.aiPlans[0];
  // SES-8 ai.spacingSec: the pit wall waits for a gap before it releases the car (one step at a time).
  if (next && at < segment.duration && spacingHold(state, car, at, next)) {
    next.at = at + state.dt;
    next.heldSec = round3((next.heldSec ?? 0) + state.dt);
    return;
  }
  car.aiPlans.shift();
  if (state.liveWeather && next) {
    // Re-evaluate the automated call on departure, preserving a planned dry compound on dry asphalt.
    const wet = sessionWetCompound(state);
    if (wet || ["inter", "wet"].includes(next.plan.compound)) next.plan.compound = wet || defaultCompound(state);
  }
  if (next && at < segment.duration && leave(state, car, sanitisePlan(state, car, next.plan), at) && next.heldSec) {
    // The wait for a gap shows on the departure.
    const out = state.events[state.events.length - 1];
    if (out?.type === "out" && out.carId === car.id) out.heldSec = next.heldSec;
  }
};

// ------------------------------------------------------------------ traffic (SES-8)

/** When the lap timeline of `record` reaches time share `share` of the lap on the track (null if it is past it or off the track). */
const timeAtTrackShare = (record, share) => {
  const end = effEndOf(record);
  const track = record.track || { at: record.start, from: 0, pace: end - record.start };
  const warp = record.warp;
  if (warp && share >= warp.share) {
    const w = effOf(record, warp.at);
    return effInverse(record, w + ((share - warp.share) / Math.max(EPS, 1 - warp.share)) * (end - w));
  }
  if (warp) return null;
  if (share < track.from) return null;
  return effInverse(record, track.at + (share - track.from) * track.pace);
};

/**
 * The session times at which the other cars pass the pit exit around `trackAt` (the moment a car released now
 * would join): the ones on the track, on this lap or (once past it) about a lap later, and the ones already
 * leaving the garage. Geometry and the lap timelines only, no draw.
 */
const exitPassesOf = (state, car, now) => {
  const share = state.lane.exitShare;
  const passes = [...state.exitQueue];
  state.cars.forEach((other) => {
    const record = other.record;
    if (other === car || other.eliminated || !record || record.in) return;
    if (record.garageExit && now < record.garageExit.trackAt) return; // counted in the queue
    const at = timeAtTrackShare(record, record.shape ? lapShareOfDistance(state, record, state.lane.exitDistance) : share);
    passes.push(at !== null && at >= now ? at : record.end + share * state.baseLap);
  });
  return passes;
};

/** The gaps a car released at `at` would join with: seconds to the nearest car passing the exit before and after it. */
const exitGapsOf = (state, car, at) => {
  const trackAt = clearExitAt(state, at + state.lane.rollOutSec + car.lane.exitSec);
  let ahead = null;
  let behind = null;
  exitPassesOf(state, car, at).forEach((pass) => {
    const gap = pass - trackAt;
    if (gap <= 0 && (ahead === null || -gap < ahead)) ahead = -gap;
    if (gap > 0 && (behind === null || gap < behind)) behind = gap;
  });
  return { trackAt, ahead, behind };
};

/**
 * SES-8: does a rival pit wall hold its car at `at`? While another car passes the exit within ai.spacingSec of
 * the moment it would join, for at most ai.spacingMaxHoldSec, and never so late that the push lap would start
 * after the flag (the out-lap from the exit at outLap pace has to fit before it).
 */
const spacingHold = (state, car, at, next) => {
  const { spacingSec, spacingMaxHoldSec } = B.ai;
  if (!state.traffic || !(spacingSec > 0)) return false;
  if ((next.heldSec ?? 0) + state.dt > spacingMaxHoldSec) return false;
  const latest = currentSegment(state).duration - (state.lane.rollOutSec + car.lane.exitSec + (1 - state.lane.exitShare) * state.baseLap * B.laps.outLap) - state.dt;
  if (at + state.dt > latest) return false;
  const { ahead, behind } = exitGapsOf(state, car, at);
  return (ahead !== null && ahead < spacingSec) || (behind !== null && behind < spacingSec);
};

/**
 * What the pit wall sees before it sends car `carId` out now (SES-8, read-only): when it would join the track
 * and the seconds to the nearest car passing the pit exit before (`aheadSec`) and after it (`behindSec`).
 */
export const exitTrafficOf = (state, carId) => {
  const car = carOf(state, carId);
  if (!car) return null;
  const { trackAt, ahead, behind } = exitGapsOf(state, car, state.clock);
  return { trackAt: round3(trackAt), aheadSec: ahead === null ? null : round3(ahead), behindSec: behind === null ? null : round3(behind), spacingSec: B.ai.spacingSec };
};

/** The cars on the track at `tau`, placed on the trace for stepSession: time share, lap seconds, timed or slow. */
const trackEntriesOf = (state, tau) => {
  const out = [];
  state.cars.forEach((car) => {
    const record = car.record;
    if (car.eliminated || !record || tau < record.start || tau >= record.end) return;
    if (record.in && tau >= record.pit.entryAt) return;
    const share = trackShareOf(record, tau);
    if (share === null) return;
    const timed = isTimedLap(record);
    out.push({ car, index: car.index, tau: clamp(traceShareOf(state, record, share), 0, 1 - EPS), lapSec: timed ? record.end - record.start : state.baseLap, timed, slow: !timed, met: record.metSlow || [] });
  });
  return out;
};

/**
 * SES-8 (RF-SIM-01, RF-SIM-06): one step of traffic from the step's start - the air term written into each
 * timed lap as a warp, and the meetings with slow cars. Only laps that do not end inside the step are touched.
 */
const applyTraffic = (state, to) => {
  const now = state.clock;
  state.cars.forEach((car) => {
    car.traffic = null;
  });
  if (!state.traffic) return;
  const ctx = trafficContextOf(circuitOfState(state), state.era);
  if (!ctx) return;
  const actions = trafficStep(state, ctx, trackEntriesOf(state, now), to - now);
  actions.forEach((action) => {
    const { car } = action.entry;
    const record = car.record;
    if (action.kind === "follow") {
      car.traffic = { aheadId: action.aheadId, gapSec: action.gapSec, effect: null };
      return;
    }
    if (action.kind === "air") {
      car.traffic = { aheadId: action.aheadId, gapSec: action.gapSec, effect: action.effect };
      if (action.deltaSec && record.end - to > EPS) {
        shiftLapAt(state, record, now, action.deltaSec);
        if (record.yellowHit || state.yellowUntil > now) planYellowHit(state, car, now);
      }
      return;
    }
  });
  // PF-2: the slow cars give way (or not) to the ones behind them.
  gpsMemo = true;
  gpsEpoch += 1;
  try {
    applyGps(state, now, to);
  } finally {
    gpsMemo = null;
  }
};

// ------------------------------------------------------------------ the traffic GPS (PISTA-FLUIDA PF-2)

const fracOf = (x) => x - Math.floor(x);

/** Continuous metres of `car` along the session at `tau` (laps × length + lap distance), or null off the track. */
// The GPS reads the same instants of the same cars many times a step and step after step (its probes sit on a fixed
// grid of session time): remembered per car while its timeline is the same - the same laps, the same end of the lap
// under way, the same warp and lifts, the same flag and call to the pits (what the run on past a lap's end reads).
// Only while applyGps runs (gpsMemo); geometry and timelines only, never serialised (RNF-05).
let gpsMemo = null;
const gpsCache = new WeakMap();
const sameTimeline = (memo, state, car) => {
  const record = car.record;
  return memo.len === car.history.length && memo.record === record && memo.end === (record ? record.end : null) && memo.warp === (record?.warp ? record.warp.at : null)
    && memo.lifts === (record?.lifts ? record.lifts.length : 0) && memo.flag === Boolean(state.flag) && memo.box === Boolean(car.boxRequest) && memo.segment === state.segment;
};
// Checked once per car per step (and again after a lift or an abort anywhere: gpsEpoch).
let gpsEpoch = 0;
const memoOf = (state, car) => {
  let memo = gpsCache.get(car);
  if (memo && memo.epoch === gpsEpoch) return memo;
  if (!memo || !sameTimeline(memo, state, car)) {
    const record = car.record;
    memo = { len: car.history.length, record, end: record ? record.end : null, warp: record?.warp ? record.warp.at : null, lifts: record?.lifts ? record.lifts.length : 0, flag: Boolean(state.flag), box: Boolean(car.boxRequest), segment: state.segment, map: new Map() };
    gpsCache.set(car, memo);
  }
  memo.epoch = gpsEpoch;
  return memo;
};
const metresAt = (state, car, tau) => {
  let memo = null;
  const key = Math.round(tau * 1e4);
  if (gpsMemo) {
    memo = memoOf(state, car);
    const known = memo.map.get(key);
    if (known !== undefined) return known;
  }
  const place = placeOf(state, car, tau);
  const metres = !place || place.where !== "track" ? null : (place.laps + place.d) * state.circuit.length;
  if (memo) {
    // Past instants are never asked again.
    if (memo.map.size > 4000) memo.map.clear();
    memo.map.set(key, metres);
  }
  return metres;
};

/** Metres of `ahead` in front of `behind` along the lap (0..length), or null if either is off the track. */
const gapMetres = (state, behind, ahead, tau) => {
  const a = metresAt(state, ahead, tau);
  const b = metresAt(state, behind, tau);
  if (a === null || b === null) return null;
  const L = state.circuit.length;
  return (((a - b) % L) + L) % L;
};

/** Is `car` pushing at `tau`: on a timed lap, or past the last corner before the line on a lap whose next one is timed. */
const pushingAt = (state, car, tau) => {
  const record = car.record;
  if (!record) return false;
  if (tau >= record.end) {
    const next = car.run ? nextLapKind(state, car, record) : null;
    return next === "push" || next === "timed";
  }
  if (isTimedLap(record)) return true;
  if (!record.shapePrep || state.lane.prepFrom === null) return false;
  const share = trackShareOf(record, tau);
  return share !== null && lapDistanceOf(state, record, share) >= state.lane.prepFrom && timedNextOf(state, car, record.kind) !== null;
};

/**
 * When `fast` reaches `slow` (yield.catchM behind it) within `horizon` seconds from `now`, from both lap timelines (the
 * GPS: positions and plans, no draw), or null. Sampled every GPS_PROBE_SEC and interpolated.
 */
const GPS_PROBE_SEC = 0.25;
const catchOf = (state, fast, slow, now, horizon) => {
  const catchM = YIELD.catchM;
  let prev = gapMetres(state, fast, slow, now);
  if (prev === null) return null;
  const L = state.circuit.length;
  const steps = Math.ceil(horizon / GPS_PROBE_SEC);
  // Still behind, by more than catchM, at the horizon (and not past): no catch in between (a faster car closes a gap
  // steadily; one that is not faster never gets within catchM unless it already is).
  const first = prev;
  // The gap unwrapped against the one now (a car that has gone past is behind by a negative gap).
  const gapAt = (k) => {
    const gap = gapMetres(state, fast, slow, now + k * GPS_PROBE_SEC);
    if (gap === null) return null;
    return gap > first + L / 2 ? gap - L : gap;
  };
  if (prev <= catchM) return now;
  // A catch already found on the same two timelines (nothing changed in either: the same memo of each) stands.
  const memoF = gpsMemo ? gpsCache.get(fast) : null;
  const memoS = gpsMemo ? gpsCache.get(slow) : null;
  const pairKey = fast.index * 64 + slow.index;
  const known = memoF && memoS ? pairCatches.get(pairKey) : null;
  if (known && known.f === memoF && known.s === memoS && known.at !== null && known.at >= now) return known.at;
  const last = gapAt(steps);
  if (last === null || last > catchM) return null;
  // Bisection on the probe grid for where it gets within catchM (the faster car closes steadily), then interpolated.
  let lo = 0;
  let hi = steps;
  let gLo = prev;
  let gHi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const g = gapAt(mid);
    if (g === null) return null;
    if (g <= catchM) {
      hi = mid;
      gHi = g;
    } else {
      lo = mid;
      gLo = g;
    }
  }
  const u = clamp((gLo - catchM) / Math.max(EPS, gLo - gHi), 0, 1);
  const at = now + (lo + u) * GPS_PROBE_SEC;
  if (memoF && memoS) pairCatches.set(pairKey, { f: gpsCache.get(fast), s: gpsCache.get(slow), at });
  return at;
};
// catchOf's answers per pair of cars (car index × 64 + index), valid while neither timeline changes (gpsCache memos).
const pairCatches = new Map();

/** May `car` move sideways from `at` for `dur` seconds: never starting into, or across, a braking zone or a corner. */
const mayMoveOver = (state, car, zones, at, dur) => {
  const L = state.circuit.length;
  for (let k = 0; k <= 4; k += 1) {
    // On the GPS probe grid (remembered between steps).
    const m = metresAt(state, car, Math.round((at + (dur * k) / 4) / GPS_PROBE_SEC) * GPS_PROBE_SEC);
    if (m === null || !mayMoveAt(zones, fracOf(m / L))) return false;
  }
  return true;
};

/**
 * Will `fast` find `slow` in its way as it goes by: centre to centre across the road under `need` metres at the catch
 * or over the next yield.passSec (side by side while it passes), with the moves already decided.
 */
const blockedOver = (state, fast, slow, catchAt, need) => {
  // How far the slow car is off the racing line where it is (the faster one comes by on the line): measured at the
  // slow car's own place - 12 m further back the line may already be elsewhere in a corner.
  const circuit = circuitOfState(state);
  const L = circuit.length;
  for (let k = 0; k <= 3; k += 1) {
    const t = catchAt + (YIELD.passSec * k) / 3;
    const m = metresAt(state, slow, t);
    if (m === null) continue;
    const d = fracOf(m / L);
    const across = Math.abs(positionAt(circuit, d, lateralAt(slow, t)).axisOffset - lineAt(circuit, d, 0).offset);
    if (across < need) return true;
  }
  return false;
};

/**
 * From when `slow` leaves room for a car on the racing line beside it (`need` metres centre to centre) for
 * yield.passSec, at or after `from`: with its moves decided so far and, if it has not moved over yet, the move it
 * makes at its next chance (moveSec long). Null within lookSec.
 */
const freeAt = (state, slow, from, need, zones, moveSec) => {
  const circuit = circuitOfState(state);
  const L = circuit.length;
  let moved = lateralTargetOf(slow) !== 0;
  let readyAt = from;
  if (!moved) {
    for (let t = from; t <= from + YIELD.lookSec; t += state.dt) {
      if (mayMoveOver(state, slow, zones, t, moveSec)) {
        readyAt = t + moveSec;
        moved = true;
        break;
      }
    }
    if (!moved) return null;
  }
  let run = null;
  for (let t = readyAt; t <= from + YIELD.lookSec; t += state.dt) {
    const m = metresAt(state, slow, t);
    if (m === null) return t;
    const d = fracOf(m / L);
    const line = lineAt(circuit, d, 0).offset;
    // Where the slow car will be: its decided lateral, or (a move still to come) the side with room at the yield offset.
    const lat = lateralTargetOf(slow) !== 0 ? lateralAt(slow, t) : yieldSideAt(circuit, d) * yieldOffsetOf(state.year);
    const across = Math.abs(positionAt(circuit, d, lat).axisOffset - line);
    if (across >= need) {
      if (run === null) run = t;
      if (t - run >= YIELD.passSec - EPS) return run;
    } else run = null;
  }
  return null;
};

/** A car's metres at any `tau`, from the GPS probe grid (remembered) interpolated between its two probes. */
const gridMetres = (state, car, tau) => {
  const k = Math.floor(tau / GPS_PROBE_SEC + 1e-9);
  const a = metresAt(state, car, k * GPS_PROBE_SEC);
  const u = tau / GPS_PROBE_SEC - k;
  if (u < 1e-6 || a === null) return a;
  const b = metresAt(state, car, (k + 1) * GPS_PROBE_SEC);
  return b === null ? a : a + (b - a) * u;
};

/** `car`'s metres at `tau` if it took the lift {at, dur, loss} (null: as it is). */
const liftedMetres = (state, car, tau, lift) => gridMetres(state, car, lift ? tau - liftLost(lift, tau) : tau);

/**
 * PF-2 round 2 (RF-SIM-07, RF-WKD-02): where the slow car lets the faster one by. With no lift, then with a lift a
 * little longer each time (yield.plan.lossStepSec, up to lift.maxLossSec, over the time to the catch and never slower
 * than plan.floorShare of its pace), it finds the catch (the faster car yield.catchM behind it) and keeps the first one
 * that falls where the pass fits: from moveSec before the catch (time to move over) to passSec after it, no braking
 * zone or corner entry, and room beside the racing line for the two cars side by side (trafficGps passRoomOf) on one
 * side all the way. {loss, lift, catchAt, side, moveAt} or null (no such place within the budget: it gives way where
 * it can and the faster car follows it until then). Geometry and the lap timelines, no draw (RNF-05).
 */
const planPass = (state, slow, fast, to, zones, rooms, needRoom, moveOver) => {
  // Already over on one side: going to the other one is a crossing twice as long.
  const moveSec = lateralTargetOf(slow) !== 0 ? 2 * moveOver : moveOver;
  const L = state.circuit.length;
  const P = YIELD.plan;
  const steps = Math.ceil(YIELD.lookSec / GPS_PROBE_SEC);
  // Losses 0, +step, −step, +2 step... (a slow car may also speed up a little, down to −plan.maxGainSec, to reach a
  // straight before the faster one: its pace never above 1 + plan.gainShare of its own).
  const tries = [0];
  for (let k = 1; k * P.lossStepSec <= Math.max(YIELD.lift.maxLossSec, P.maxGainSec) + EPS; k += 1) {
    if (k * P.lossStepSec <= YIELD.lift.maxLossSec + EPS) tries.push(k * P.lossStepSec);
    if (k * P.lossStepSec <= P.maxGainSec + EPS) tries.push(-k * P.lossStepSec);
  }
  for (const loss of tries) {
    const lift = loss > 0 ? { at: to, dur: Math.max(YIELD.lift.durSec, (2 * loss) / (1 - P.floorShare)), loss }
      : loss < 0 ? { at: to, dur: Math.max(YIELD.lift.durSec, (2 * -loss) / P.gainShare), loss } : null;
    let catchAt = null;
    let prev = null;
    for (let k = 0; k <= steps && catchAt === null; k += 1) {
      const t = to + k * GPS_PROBE_SEC;
      const s = liftedMetres(state, slow, t, lift);
      const f = gridMetres(state, fast, t);
      if (s === null || f === null) return null;
      const gap = (((s - f) % L) + L) % L;
      if (gap <= YIELD.catchM || (prev !== null && gap > prev + L / 2)) catchAt = t;
      prev = gap;
    }
    if (catchAt === null) {
      if (loss !== 0) continue;
      return null;
    }
    // Already over on one side (for the car before): if the room holds on that side until this one is by, stay.
    const aside = Math.sign(lateralTargetOf(slow));
    if (aside !== 0 && loss === 0) {
      let room = Infinity;
      for (let t = to; t <= catchAt + YIELD.passSec + EPS; t += GPS_PROBE_SEC) {
        const m = gridMetres(state, slow, t);
        if (m === null) continue;
        const r = roomBesideAt(rooms, fracOf(m / L));
        room = Math.min(room, aside > 0 ? r.right : r.left);
      }
      if (room >= needRoom) return { loss: 0, lift: null, catchAt, side: aside, moveAt: to };
    }
    if (catchAt - moveSec < to - EPS) {
      if (loss < 0) continue;
      return null;
    }
    // Room beside the line on each side from an instant to the end of the pass (aside all that time).
    const passEnd = catchAt + YIELD.passSec;
    let right = Infinity;
    let left = Infinity;
    let gone = false;
    for (let t = passEnd; t >= catchAt - P.marginSec - EPS; t -= GPS_PROBE_SEC) {
      const m = liftedMetres(state, slow, t, lift);
      if (m === null) continue;
      const room = roomBesideAt(rooms, fracOf(m / L));
      right = Math.min(right, room.right);
      left = Math.min(left, room.left);
    }
    // The move over: the latest start before the catch whose whole move is off braking zones and corner entries, with
    // the room still there from it to the end of the pass (it may hold its side through a wide corner).
    // (Starts on the steps' ends, where applyGps can start a move, sampled as mayMoveOver samples it.)
    // Of the starts that work, the earliest within plan.earlySec of the latest one: the move is done with time to spare
    // (a step's delay or a timeline that moves does not leave it half-way across when the faster car arrives).
    const dt = state.dt;
    let best = null;
    let latest = null;
    for (let start = to + Math.floor((catchAt - P.marginSec - moveSec - to) / dt + EPS) * dt; start >= to - EPS && !gone; start -= dt) {
      if (latest !== null && latest - start > P.earlySec + EPS) break;
      let free = true;
      for (let k = 0; k <= 4 && free; k += 1) {
        const m = liftedMetres(state, slow, Math.round((start + (moveSec * k) / 4) / GPS_PROBE_SEC) * GPS_PROBE_SEC, lift);
        if (m === null || !mayMoveAt(zones, fracOf(m / L))) free = false;
      }
      if (free && Math.max(right, left) >= needRoom) {
        best = { loss: round3(loss), lift, catchAt, side: right >= left ? 1 : -1, moveAt: start };
        if (latest === null) latest = start;
      }
      // Earlier starts keep the car aside longer: the room over the move counts too.
      for (let t = start + moveSec; t >= start - EPS; t -= GPS_PROBE_SEC) {
        const m = liftedMetres(state, slow, t, lift);
        if (m === null) continue;
        const room = roomBesideAt(rooms, fracOf(m / L));
        right = Math.min(right, room.right);
        left = Math.min(left, room.left);
      }
      if (Math.max(right, left) < needRoom) gone = true;
    }
    if (best) return best;
  }
  return null;
};

/**
 * The lift that keeps `fast` behind `slow` (car length plus yield.followGapM, centre to centre along the lap) until
 * `free` (when the slow car leaves it room) - found by bisection on its own predicted timeline, so the faster car is
 * never drawn through the slower one. 0 when it needs none; capped at yield.impeded.maxLossSec.
 */
const followLossOf = (state, fast, slow, from, free, to) => {
  const L = state.circuit.length;
  const gapNeeded = lateralSpecFor(state.year).carLength + YIELD.followGapM;
  const until = free;
  // Held: its pace cut between two ramps of impeded.rampSec, from now until the slow car leaves room.
  const ramp = YIELD.impeded.rampSec;
  const dur = Math.max(2 * ramp, until - to + ramp);
  const most = Math.min(YIELD.impeded.maxLossSec, (dur - ramp) * (1 - YIELD.impeded.floorShare));
  // VUELTA-ESTILO: the same lift addLift will draw (heldShapeOf: ramp back up and length), so the prediction holds.
  const floor = 1 - YIELD.impeded.floorShare + 1e-9;
  const liftOf = (loss) => {
    if (!(loss > 0)) return { at: to, dur, loss, ramp };
    const held = heldShapeOf(state, fast.record, to, dur, loss, ramp);
    const up = held.rampUp;
    return up > ramp && up < held.dur - ramp + 1e-9 && loss / (held.dur - (ramp + up) / 2) <= floor ? { at: to, dur: held.dur, loss, ramp, rampUp: up } : { at: to, dur, loss, ramp };
  };
  const durOf = () => dur;
  const tooClose = (loss) => {
    const lift = loss > 0 ? liftOf(loss) : null;
    for (let t = to; t <= until + EPS; t += GPS_PROBE_SEC) {
      const f = liftedMetres(state, fast, t, lift);
      const s = gridMetres(state, slow, t);
      if (f === null || s === null) continue;
      let gap = (((s - f) % L) + L) % L;
      if (gap > L / 2) gap -= L;
      if (gap < gapNeeded) return true;
    }
    return false;
  };
  if (!tooClose(0)) return { loss: 0, dur: durOf(), ramp };
  let lo = 0;
  let hi = most;
  if (tooClose(hi)) return { loss: hi, dur: durOf(), ramp, short: true };
  for (let it = 0; it < 12; it += 1) {
    const mid = (lo + hi) / 2;
    if (tooClose(mid)) lo = mid;
    else hi = mid;
  }
  return { loss: hi, dur: durOf(), ramp };
};

/** A timed car held up behind a slow one: the impeding event, the radio, and its lift (or the attempt given up). */
const impede = (state, fast, slow, meeting, catchAt, gapM, now, to, cause, freeSec = 0, held = null) => {
  const record = fast.record;
  const penalty = impedingPenaltyOf(state.year);
  state.events.push({
    t: round3(now),
    type: "impeding",
    carId: slow.id,
    victimId: fast.id,
    segment: state.segment,
    outcome: meeting.outcome,
    lossSec: meeting.outcome === "abandon" ? null : meeting.lossSec,
    gapM: Math.round(gapM),
    noted: meeting.noted,
    // PF-2: the slow driver misjudged it (moved late) or had nowhere to go before the timed car reached it.
    cause,
    // The stewards' decision: the era's penalty once its FIA text is copied; until then only noted.
    penalty: meeting.noted && penalty?.status === "source" ? penalty.value : null,
  });
  // SES-C1: the engineer to the player's driver held up on a timed lap.
  pushSessionRadio(state, fast, "session-impeded", now, record.lap, { otherId: slow.id, outcome: meeting.outcome, lossSec: meeting.outcome === "abandon" ? null : round3(meeting.lossSec) });
  fast.traffic = { aheadId: slow.id, gapSec: round3(Math.max(0, catchAt - now)), effect: "impeded" };
  if (record.end - to <= EPS) return;
  if (meeting.outcome === "abandon") {
    abortLapAt(state, fast, to, { reason: "impeding" });
    return;
  }
  // Behind the slow car until it has room (freeSec after the catch): down to impeded.floorShare of its pace at most.
  const I = YIELD.impeded;
  if (held !== null) addLift(state, record, to, Math.max(held.dur, meeting.lossSec / (1 - I.floorShare) + held.ramp), meeting.lossSec, held.ramp);
  else addLift(state, record, Math.max(to, catchAt - I.minSec / 2), Math.max(I.minSec, (2 * meeting.lossSec) / (1 - I.floorShare), freeSec + I.minSec), meeting.lossSec);
  if (record.yellowHit || state.yellowUntil > now) planYellowHit(state, fast, now);
};

/**
 * PF-2 (b): one step of the traffic GPS, decided at the step's start `now` and acting from its end `to` (trafficGps.js).
 * Cars in car order; each pair is looked at once per lap of the faster car (record.metSlow, as SES-8's meetings).
 */
const applyGps = (state, now, to) => {
  const circuit = circuitOfState(state);
  if (!circuit?.length || !circuit.speed) return;
  const L = circuit.length;
  const zones = moveZonesOf(circuit);
  const rooms = passRoomOf(circuit);
  const offset = yieldOffsetOf(state.year);
  const pairGap = sideBySideOf(state.year);
  const warn = warnSecOf(state.year, state.climateRace?.circuitId ?? null);
  const on = [];
  state.cars.forEach((car) => {
    if (car.eliminated) return;
    // In the garage (no lap under way) or past pit entry: off the track without placing it.
    const record = car.record;
    const off = !record || (record.in && record.pit && now >= record.pit.entryAt);
    const m = off ? null : metresAt(state, car, now);
    if (m === null) {
      // In the lane or the garage: back on the line for the next time it joins the track.
      if (lateralTargetOf(car) !== 0 || (car.lat?.length && lateralAt(car, to) !== 0)) {
        if (!car.lat) car.lat = [];
        car.lat.push({ at: to, from: 0, to: 0, dur: YIELD.minMoveSec });
      }
      car.yield = null;
      car.pass = null;
      return;
    }
    on.push({ car, m });
  });
  let top = 0;
  for (let i = 0; i < circuit.speed.length; i += 1) top = Math.max(top, circuit.speed[i]);
  const byId = new Map(on.map((entry) => [entry.car.id, entry]));
  const aheadBy = (me, other) => (((me.m - other.m) % L) + L) % L;
  // `a` is past `b`: ahead of it by clearAfterM or more (and less than half a lap).
  const isPast = (a, b) => {
    const gap = aheadBy(a, b);
    return gap >= YIELD.clearAfterM && gap < L / 2;
  };
  const moveSec = Math.max(YIELD.minMoveSec, (1.5 * offset) / YIELD.latRateMps);
  const lengthGap = lateralSpecFor(state.year).carLength + YIELD.followGapM;
  const need0 = pairGap * YIELD.clearShare;
  on.forEach((me) => {
    const car = me.car;
    // Two slow cars in a queue need room to react before their gap shrinks to one car length.
    if (car.record && !isTimedLap(car.record)) {
      on.forEach((other) => {
        if (other === me) return;
        const gap = aheadBy(other, me);
        const spacing = isTimedLap(other.car.record) ? lengthGap : Math.max(lengthGap, YIELD.catchM);
        if (!(gap > 0 && gap < spacing) || Math.abs(lateralAt(other.car, now) - lateralAt(car, now)) >= need0) return;
        const key = `${other.car.id}|${car.record.lap}`;
        if (car.record.separated === key) return;
        car.record.separated = key;
        const pace = car.record.track?.pace ?? effEndOf(car.record) - car.record.start;
        const v = L / Math.max(1, pace);
        const loss = (spacing - gap) / Math.max(5, v);
        const ramp = YIELD.impeded.rampSec;
        addLift(state, car.record, to, 2 * ramp + loss / (1 - YIELD.impeded.floorShare), loss, ramp);
      });
    }
    // A car with nothing going on looks behind every yield.scanSteps steps (in turn by car); one giving way, going round
    // another or over on one side, every step.
    const scan = YIELD.scanSteps;
    if (!car.yield && !car.pass && lateralTargetOf(car) === 0 && (Math.round(now / state.dt) + car.index) % scan !== 0) return;
    const fullLook = (Math.round(now / state.dt) + car.index) % 2 === 0 || !car.yield;
    // The GPS: who is coming - the cars behind that reach it within lookSec, from their lap timelines (not from their
    // speed now: in a corner the timed car may be the slower one).
    let threat = null;
    on.forEach((other) => {
      if (other === me) return;
      // Between full looks a car giving way only follows the one it gives way to.
      if (!fullLook && other.car.id !== car.yield?.forId) return;
      const gap = aheadBy(me, other);
      if (gap > L / 2 || gap > YIELD.lookSec * top) return;
      // (catchOf answers the far ones from two probes; no guess from the speeds now: a car on a prep lap is slow until
      // its last corner, a slow car slows in every corner.)
      const at = catchOf(state, other.car, car, now, YIELD.lookSec);
      if (at === null) return;
      // A group on out/in laps can catch one another repeatedly. Give the approaching flying lap
      // priority over those swaps, including the final corner of its preparation lap.
      const attacking = pushingAt(state, other.car, at);
      if (!threat || (attacking && !threat.attacking) || (attacking === threat.attacking && at < threat.at - EPS)) {
        threat = { other, at, gap, attacking };
      }
    });
    // Pushing or not where the faster car reaches it (a timed lap that ends before is a slow lap by then).
    const pushingThen = threat ? pushingAt(state, car, threat.at) : false;
    const need = pairGap * YIELD.clearShare;
    if (threat && !pushingThen && threat.attacking) {
      // A slow car with a faster one coming: it plans where to let it by (planPass), and gives way there.
      const fast = threat.other.car;
      const fastRecord = fast.record;
      if (!car.yield || car.yield.forId !== fast.id || car.yield.lap !== fastRecord?.lap) {
        let meeting = null;
        if (isTimedLap(fastRecord) && !(fastRecord.metSlow || []).includes(car.id)) {
          fastRecord.metSlow = [...(fastRecord.metSlow || []), car.id];
          meeting = drawImpeding(state, fast.trafficStream);
        }
        car.yield = { forId: fast.id, lap: fastRecord?.lap ?? null, meeting, settled: false, lifted: false, plan: null };
        // The plan: how much to lift now, where the pass happens, which side and when to move over.
        const plan = planPass(state, car, fast, to, zones, rooms, need, moveSec);
        car.yield.plan = plan;
        if (plan?.lift && car.record && !isTimedLap(car.record) && addLift(state, car.record, to, plan.lift.dur, plan.loss)) car.yield.lifted = plan.loss >= YIELD.lift.lossSec;
      }
      const y = car.yield;
      y.catchAt = threat.at;
      // The timelines moved (other lifts, the tow, the faster car held by someone else): plan again, a few times at most.
      if (!y.settled && (y.replans ?? 0) < YIELD.plan.replans && (!y.plan || Math.abs(threat.at - y.plan.catchAt) > YIELD.plan.replanSec)) {
        y.replans = (y.replans ?? 0) + 1;
        const plan = planPass(state, car, fast, to, zones, rooms, need, moveSec);
        if (plan) {
          y.plan = plan;
          if (plan.lift && car.record && !isTimedLap(car.record)) addLift(state, car.record, to, plan.lift.dur, plan.loss);
        }
      }
      const late = Boolean(y.meeting?.inWay);
      const target = lateralTargetOf(car);
      const due = late ? threat.at - to <= YIELD.reactLateSec : y.plan ? to >= y.plan.moveAt - EPS || threat.at - to <= moveSec : threat.at - to <= warn;
      // Over to the planned side (from the line, or from the other side if it was still there for another car).
      const wrongSide = y.plan && target !== 0 && Math.sign(target) !== y.plan.side;
      if ((target === 0 || wrongSide) && due && mayMoveOver(state, car, zones, to, moveSec)) {
        let side = y.plan?.side;
        if (!side) {
          // No planned place: the side with room all the way until the faster car is by.
          const ds = [];
          for (let t = to; t <= Math.max(to, threat.at) + YIELD.passSec + EPS; t += state.dt) {
            const m = metresAt(state, car, t);
            if (m !== null) ds.push(fracOf(m / L));
          }
          side = yieldSideOver(circuit, ds).side;
        }
        moveLateral(car, to, side * offset, YIELD.latRateMps);
      }
      // It lifts while the faster car goes by (a slow lap only; an in-lap before its pit entry).
      if (!y.lifted && car.record && !isTimedLap(car.record) && threat.at - to <= YIELD.lift.durSec / 2 + state.dt) {
        y.lifted = true;
        // A train passing in one gap needs one lift. Stacking the same lift for each car also
        // stacks the accelerations when the driver goes back on the power.
        const from = Math.max(to, threat.at - YIELD.lift.durSec / 2);
        const lifting = car.record.lifts?.some((lift) => lift.loss >= YIELD.lift.lossSec && lift.at <= threat.at && lift.at + lift.dur >= threat.at);
        if (!lifting) addLift(state, car.record, from, YIELD.lift.durSec, YIELD.lift.lossSec);
      }
      // When it is about to happen: room enough, or the faster car is held up behind it.
      if (!y.settled && threat.at - to <= YIELD.impeded.minSec) {
        y.settled = true;
        holdUp(state, fast, car, y.meeting, late, threat, now, to, zones, need, moveSec);
      }
      return;
    }
    if (threat) {
      // Only a flying lap gets priority. Otherwise the faster car goes round where it can or follows.
      const fast = threat.other.car;
      if (threat.at - to <= YIELD.impeded.minSec && !(fast.pass && fast.pass.ofId === car.id) && !(fast.held && fast.held.ofId === car.id && fast.held.lap === fast.record?.lap)) {
        holdUp(state, fast, car, null, false, threat, now, to, zones, need, moveSec);
      }
    }
    // Nobody coming: back onto the line once the car it gave way to is clear of it (and where it may move).
    const y = car.yield;
    if (y && !threat) {
      const other = byId.get(y.forId);
      if (!other || isPast(other, me)) {
        if (lateralTargetOf(car) === 0) car.yield = null;
        else if (mayMoveOver(state, car, zones, to, YIELD.minMoveSec)) {
          moveLateral(car, to, 0, YIELD.latRateMps);
          car.yield = null;
        }
      }
    } else if (!y && !car.pass && lateralTargetOf(car) !== 0 && mayMoveOver(state, car, zones, to, YIELD.minMoveSec)) moveLateral(car, to, 0, YIELD.latRateMps);
    // A car that went round another: back onto the line once past it.
    const pass = car.pass;
    if (pass) {
      const other = byId.get(pass.ofId);
      if ((!other || isPast(me, other)) && mayMoveOver(state, car, zones, to, YIELD.minMoveSec)) {
        moveLateral(car, to, 0, YIELD.passLatRateMps);
        car.pass = null;
      }
    }
  });
};

/**
 * PF-2 round 2: the faster car reaches the slower one. If it has room beside it (the slow car over on its side), nothing;
 * if not and it can go round on the other side, it does; else it follows it (followLossOf: never drawn through it)
 * until the slow car leaves it room - on a timed lap an `impeding` (cause misjudged: the slow driver moved late, the
 * drawn loss at least; noRoom: nowhere to go, if it costs impeding.lossSec.p25 or more).
 */
const holdUp = (state, fast, slow, meeting, misjudged, threat, now, to, zones, need, moveSec) => {
  const blocked = blockedOver(state, fast, slow, threat.at, need);
  if (!misjudged && !blocked) return;
  if (!misjudged && passAround(state, fast, slow, threat.at, zones, to)) return;
  if (!fast.record || fast.record.end - to <= EPS) return;
  const free = freeAt(state, slow, threat.at, need, zones, moveSec) ?? threat.at + YIELD.lookSec;
  const follow = followLossOf(state, fast, slow, threat.at, free, to);
  fast.held = { ofId: slow.id, lap: fast.record.lap };
  const loss = misjudged && meeting ? Math.max(follow.loss, meeting.lossSec) : follow.loss;
  if (meeting && (misjudged || loss >= TRAFFIC_IMPEDING.lossSec.p25)) {
    impede(state, fast, slow, { ...meeting, lossSec: round3(loss) }, threat.at, threat.gap, now, to, misjudged ? "misjudged" : "noRoom", free - threat.at, follow);
  } else if (loss > 0) addLift(state, fast.record, to, follow.dur, loss, follow.ramp);
};

/** `fast` goes round `slow` on the other side, where it may move (its own sideways move, yield.passLatRateMps). */
const passAround = (state, fast, slow, catchAt, zones, to) => {
  const circuit = circuitOfState(state);
  const L = circuit.length;
  const dur = Math.max(YIELD.minMoveSec, catchAt - to);
  if (!mayMoveOver(state, fast, zones, to, dur)) return false;
  const latSlow = lateralAt(slow, catchAt);
  const m = metresAt(state, fast, to);
  const side = Math.abs(latSlow) > 0.05 ? -Math.sign(latSlow) : yieldSideAt(circuit, fracOf(m / L));
  const want = side * Math.max(0.5, sideBySideOf(state.year) + YIELD.marginM - Math.abs(latSlow));
  // Only with the road for it on that side all the way past (else it would be drawn into the slow car at the edge).
  const rooms = passRoomOf(circuit);
  for (let t = to; t <= catchAt + YIELD.passSec + EPS; t += GPS_PROBE_SEC) {
    const mf = metresAt(state, fast, Math.round(t / GPS_PROBE_SEC) * GPS_PROBE_SEC);
    if (mf === null) return false;
    const room = roomBesideAt(rooms, fracOf(mf / L));
    if ((side > 0 ? room.right : room.left) < Math.abs(want)) return false;
  }
  if (!moveLateral(fast, to, want, YIELD.passLatRateMps)) return false;
  fast.pass = { ofId: slow.id };
  return true;
};

/**
 * RF-SIM-11. Sample every car against the SAME film, then advance the field
 * once. The GPS is in metres along the lap and metres off the racing line.
 * A stationary car, a garage exit and the pit lane displace no track water.
 * Lens/audio layers multiply spray level by speed, so publish depth only.
 */
const applyClimate = (state, to) => {
  const live = state.liveWeather;
  const length = state.circuit.length;
  const passes = [];
  for (const car of state.cars) {
    car.spray = 0;
    const record = car.record;
    if (!record || (!live.hasWater && !(record.grip > 1))) continue;
    const at = state.clock;
    if (record.garageExit?.trackAt > at) continue;
    const start = metresAt(state, car, at);
    if (start === null) continue;
    const from = start / length;
    const lateral = clamp(lateralAt(car, at) / live.surface.halfM, -1, 1);
    const h = waterAt(live.surface, fracOf(from), lateral);
    if (isTimedLap(record) && record.end > to + EPS) {
      // Fraction of this tick lost relative to the film budgeted at
      // lap start. The timing warp also moves the sector and any yellow.
      const local = gripRatio(record.compound, h, state.year) + sprayLossOf(h, car.traffic?.gapSec, state.year) / state.baseLap;
      const delta = state.dt * (1 - record.grip / local);
      if (Math.abs(delta) > EPS) {
        shiftLapAt(state, record, at, delta);
        if (record.yellowHit || state.yellowUntil > at) planYellowHit(state, car, at);
      }
    }
    const end = metresAt(state, car, to);
    if (end === null || !(end > start)) continue;
    car.spray = sprayLevelOf(h, state.year);
    passes.push({ from, to: end / length, lateral, speed: (end - start) / state.dt, compound: record.compound });
  }
  advanceClimate(state, passes);
};

/** One fixed step of session time: every lap end and departure inside it, in time order. */
export const stepOnce = (state) => {
  if (state.over || state.done) return state;
  const segment = currentSegment(state);
  const to = state.clock + state.dt;
  // SES-8: what the traffic does to the timed laps over this step, before anything inside it happens.
  applyTraffic(state, to);
  if (state.liveWeather) applyClimate(state, to);
  for (let guard = 0; guard < 400; guard += 1) {
    let pick = null;
    let when = Infinity;
    let wave = false;
    let meet = false;
    let join = false;
    state.cars.forEach((car) => {
      const lap = nextDue(state, car);
      // SES-3: a yellow planned on the lap under way is waved at its instant, before the lap ends.
      const flagAt = yellowDue(car);
      // SES-4: and somebody else's yellow is met where it is waved, before the lap ends too.
      const hitAt = yellowHitDue(car);
      // SES-C1: a car leaving the garage joins the track (no lap of its own changes there).
      const joinAt = joinDue(car);
      const due = Math.min(lap, flagAt, hitAt, joinAt);
      if (due <= to + EPS && (due < when - EPS || (Math.abs(due - when) <= EPS && pick && car.index < pick.index))) {
        pick = car;
        when = due;
        join = joinAt <= lap && joinAt <= flagAt && joinAt <= hitAt;
        wave = !join && flagAt <= lap && flagAt <= hitAt;
        meet = !join && !wave && hitAt <= lap;
      }
    });
    if (!pick) break;
    // The chequered flag falls between: from then on nobody starts a new timed lap.
    if (!state.flag && when >= segment.duration) {
      raiseFlag(state, segment);
      continue;
    }
    if (join) {
      joinTrack(state, pick);
      continue;
    }
    if (wave) {
      waveYellow(state, pick);
      continue;
    }
    if (meet) {
      meetYellow(state, pick);
      continue;
    }
    handleDue(state, pick, Math.max(when, state.clock));
  }
  state.clock = to;
  state.localClock = localClockOf(state);
  if (!state.flag && state.clock >= segment.duration) raiseFlag(state, segment);
  if (state.flag && state.cars.every((car) => !car.record)) closeSegment(state);
  return state;
};

/** Run the clock up to session time `target` (the view's clock), a whole step at a time. */
export const advanceTo = (state, target) => {
  while (!state.over && !state.done && state.clock + state.dt <= target + EPS) stepOnce(state);
  return state;
};

/** The flag has fallen and every car is in: classify the segment. */
const closeSegment = (state) => {
  if (state.over) return;
  state.over = true;
  const ranked = rankOf(state);
  state.cars.forEach((car) => {
    car.results[state.segment] = { best: car.best, compound: car.bestCompound ?? null, laps: car.laps };
  });
  const segment = currentSegment(state);
  state.classification = ranked.map((car) => ({ id: car.id, time: car.best }));
  if (segment.drop) {
    const alive = ranked.filter((car) => !car.eliminated);
    alive.slice(alive.length - segment.drop).forEach((car) => {
      car.out = state.segment;
      state.events.push({ t: round3(state.clock), type: "eliminated", carId: car.id, segment: state.segment });
    });
  }
  segmentRadio(state, segment, ranked);
  state.events.push({ t: round3(state.clock), type: "segment-over", segment: state.segment });
  if (state.segment >= state.segments.length - 1) state.done = true;
};

/** The order of the current segment: best lap first, cars without a time after, in entry order. */
export const rankOf = (state) =>
  state.cars
    .filter((car) => !car.eliminated)
    .slice()
    .sort((a, b) => {
      if (a.best !== null && b.best !== null) return a.best - b.best || a.index - b.index;
      if (a.best !== null) return -1;
      if (b.best !== null) return 1;
      return a.index - b.index;
    });

/** On to the next segment (knockout: without those who dropped out; single lap: reversed order). */
export const nextSegment = (state) => {
  if (!state.over || state.segment >= state.segments.length - 1) return state;
  state.cars.forEach((car) => {
    if (car.out !== undefined && car.out === state.segment) car.eliminated = true;
  });
  // The rubber stays, the evening cools a little of it off.
  state.carry = Math.max(state.evolution.max, state.carry + state.fieldLaps * state.evolution.perFieldLap) * state.evolution.carryBetweenSegments;
  if (currentSegment(state).singleLap) {
    // Aggregate (2005): the second session runs in reverse order of the first.
    state.runOrder = rankOf(state).map((car) => car.id).reverse();
  }
  state.log.push({ clock: state.clock, segment: state.segment, name: "nextSegment", args: [] });
  startSegment(state, state.segment + 1);
  return state;
};

/** Skip: the engineers run your cars too, and the clock runs to the end of the segment (RF-WKD-02). */
export const runSegmentToEnd = (state, { autopilot = true } = {}) => {
  if (autopilot) {
    state.cars.forEach((car) => {
      if (car.isUser && !car.auto && !car.eliminated) command(state, "autopilot", car.id);
    });
  }
  let guard = 0;
  while (!state.over && guard < 200000) {
    stepOnce(state);
    guard += 1;
  }
  return state;
};

/** Every segment to the end (headless; tests and "simulate the rest"). */
export const runSessionToEnd = (state, options) => {
  for (let guard = 0; guard < 10; guard += 1) {
    runSegmentToEnd(state, options);
    if (state.done) break;
    nextSegment(state);
  }
  return state;
};

// ------------------------------------------------------------------ orders

/**
 * RF-WKD-03 and the qualifying pit wall: the orders a session takes. Each is applied at
 * the current step boundary and logged; see COMMANDS.
 */
const ORDERS = {
  /** "Salir a pista": out of the garage now (or as soon as the crew is done) with this plan. */
  sendOut: (state, car, plan) => {
    const segment = currentSegment(state);
    if (car.eliminated || car.record || state.flag || state.over || segment.singleLap) return false;
    car.pending = { at: state.clock, plan: sanitisePlan(state, car, plan) };
    return true;
  },
  /** The plan for the next run (single-lap qualifying: fuel, tyre and style for the car's slot). */
  setPlan: (state, car, plan) => {
    car.nextPlan = sanitisePlan(state, car, plan);
    if (car.pending?.slot) car.pending.plan = car.nextPlan;
    return true;
  },
  /** Stay in: a queued departure is cancelled. */
  hold: (state, car) => {
    if (!car.pending || car.pending.slot) return false;
    car.pending = null;
    return true;
  },
  /** "Abortar vuelta": the rest of a timed lap at cool-down pace, no time. */
  abortLap: (state, car) => {
    const record = car.record;
    if (!record || !record.flying || record.aborted) return false;
    abortLapAt(state, car, state.clock, {}, state.clock + state.dt);
    return true;
  },
  /** "Volver a boxes": in this lap if pit entry is still ahead on an out/cool lap, else at the end of it. */
  boxNow: (state, car) => {
    const record = car.record;
    if (!record) return ORDERS.hold(state, car);
    if (record.in) return false;
    // Still leaving the garage: the car is in the lane and turns in at the end of its out-lap.
    const track = record.track || { at: record.start, from: 0, pace: record.end - record.start };
    const share = trackShareOf(record, state.clock) ?? track.from;
    if (!record.flying && !record.warp && (record.shape ? lapDistanceOf(state, record, share) < state.lane.entryDistance : share < state.pitEntryShare)) {
      record.kind = "in";
      delete record.out;
      toInLap(state, car, record, track.at, track.from, track.pace);
      car.state = "in";
      car.boxRequest = { at: state.clock, distanceM: metresToEntry(state, share, true, record) };
      return true;
    }
    car.boxRequest = { at: state.clock, distanceM: metresToEntry(state, share, false, record) };
    return true;
  },
  /** Push style for the coming laps: safe, normal or push. */
  setStyle: (state, car, style) => {
    if (!STYLES.includes(style)) return false;
    if (car.run) car.run.plan = { ...car.run.plan, style };
    if (car.nextPlan) car.nextPlan = { ...car.nextPlan, style };
    return true;
  },
  /** The engineers take the car for the rest of the segment (skip). */
  autopilot: (state, car, setup) => {
    car.auto = true;
    const segment = currentSegment(state);
    if (!segment.singleLap && car.best === null && !car.record && !car.aiPlans.length) {
      const programme = state.kind === "practice" ? "setup" : "quali";
      car.aiPlans = [{ at: state.clock, plan: { programme, push: 1, compound: defaultCompound(state), set: "new", style: B.programmes[programme].style, laps: 4 } }];
    } else {
      car.aiPlans = car.aiPlans.filter((plan) => plan.at >= state.clock);
    }
    if (setup && state.kind === "practice" && state.setupMode !== "fixed") {
      for (const entry of car.aiPlans) entry.plan.setup = cleanSetup(setup);
    }
    return true;
  },
};

export const COMMANDS = Object.keys(ORDERS);

/** Apply one order to a car (by id) at the current session time, and log it (RNF-05). */
export const command = (state, name, carId, ...args) => {
  const fn = ORDERS[name];
  const car = carOf(state, carId);
  if (!fn || !car) return false;
  const applied = fn(state, car, ...args);
  if (applied) state.log.push({ clock: state.clock, segment: state.segment, name, args: [carId, ...args] });
  return applied;
};

/**
 * Replay a session from its seed and order log (RNF-05): the same orders at the same
 * session times give the same session.
 */
export const replaySession = (options, log) => {
  const state = createSession(options);
  log.forEach((entry) => {
    while (state.segment < entry.segment) {
      runSegmentToEnd(state, { autopilot: false });
      nextSegment(state);
    }
    if (entry.name === "nextSegment") return;
    advanceTo(state, entry.clock);
    command(state, entry.name, ...entry.args);
  });
  return state;
};

// ------------------------------------------------------------------ reading it

/**
 * SES-2, §1.7 contract `phase[i]`: GARAGE, GARAGE_EXIT, OUT_LAP (also cool-down and fuel-burn laps),
 * PUSH_PREP (past the last corner's braking point on a lap whose next one is timed, PF-2), PUSH (a timed lap not
 * aborted) or IN_LAP, with `garageExit` and `boxRequest` details. Read-only.
 */
export const RUN_PHASES = ["GARAGE", "GARAGE_EXIT", "OUT_LAP", "PUSH_PREP", "PUSH", "IN_LAP"];

const runPhaseOf = (state, car, live, tau) => {
  if (!live) return { runPhase: "GARAGE", garageExit: null, boxRequest: null };
  const share = trackShareOf(live, tau);
  if (live.in) {
    const onTrack = tau < live.pit.entryAt;
    return { runPhase: "IN_LAP", garageExit: null, boxRequest: onTrack ? { distanceM: metresToEntry(state, share ?? live.track.from, true, live) } : { distanceM: 0 } };
  }
  const boxRequest = car.boxRequest && car.record === live ? { distanceM: metresToEntry(state, share ?? live.track?.from ?? 0, false, live) } : null;
  if ((live.kind === "push" || live.kind === "timed") && !live.aborted) return { runPhase: "PUSH", garageExit: null, boxRequest };
  const exit = live.garageExit;
  if (exit && tau < exit.trackAt) {
    const elapsed = tau - live.start;
    const profile = exitProfileOf(state, exit.box);
    let at = { s: profile ? profile.s0 : 0, v: 0 };
    if (elapsed >= exit.rollOutSec && profile) at = garageExitAt(profile, elapsed - exit.rollOutSec);
    const queued = elapsed >= exit.rollOutSec + exit.laneSec;
    return { runPhase: "GARAGE_EXIT", garageExit: { elapsed, s: at.s, v: queued ? 0 : at.v, rolling: elapsed < exit.rollOutSec, queued, toTrack: exit.trackAt - tau }, boxRequest };
  }
  const prepFrom = state.lane.prepFrom;
  const next = car.record === live && car.run ? nextLapKind(state, car, live) : null;
  const prep = prepFrom !== null && share !== null && (next === "push" || next === "timed") && lapDistanceOf(state, live, Math.min(share, 1 - EPS)) >= prepFrom;
  return { runPhase: prep ? "PUSH_PREP" : "OUT_LAP", garageExit: null, boxRequest };
};

const WINGS_CLOSED = Object.freeze({ wingOpen: 0, frontWingOpen: 0 });

/**
 * HUD-PIT HP-3 (RF-SIM-08, SRS 6.2, enmienda §9.3): the moving wings of car `carId` at session time `tau`, for the
 * view's sample (SessionLive.js copies them onto the pose, as the race's trail does with wo / fwo): the era's rule
 * for practice or qualifying (rules.drs.sessions, era-defaults.json drsSessions) through stepSession.js
 * sessionWingsOf on the step race's own flap tables, at the car's time share of the trace on its lap record. Closed
 * in the garage, on the way out of it and in the pit lane, in the wet, and in every year without a rule (before 2011).
 * Read-only: nothing here draws a number or touches the state (RNF-05).
 */
export const sessionWingsAt = (state, carId, tau = state.clock) => {
  const car = carOf(state, carId);
  // Newest record first, without copying the history (the view samples every car on every frame, RNF-02).
  let record = null;
  for (let i = (car ? car.history.length : 0) - 1; i >= 0; i -= 1) {
    if (car.history[i].start <= tau) { record = car.history[i]; break; }
  }
  if (!record || tau >= record.end) return WINGS_CLOSED;
  const inPit = Boolean(record.in && record.pit && tau >= record.pit.entryAt);
  const share = inPit ? null : trackShareOf(record, tau);
  if (share === null) return WINGS_CLOSED;
  const onTrace = traceShareOf(state, record, share);
  const aero = sessionAeroOf(circuitOfState(state), state.era);
  return sessionWingsOf(aero, state.kind === "practice" ? "practice" : "quali", onTrace, { inPit, wetness: state.wetness || 0 });
};

/** Where a car is at session time `tau`, for the view: state, current lap clock, sector times so far. */
export const carStatus = (state, carId, tau = state.clock) => {
  const car = carOf(state, carId);
  if (!car) return null;
  const record = [...car.history].reverse().find((entry) => entry.start <= tau);
  const live = record && tau < record.end ? record : null;
  let phase = "garage";
  if (live) {
    if (live.in) phase = tau >= live.pit.entryAt ? "pitlane" : "in";
    else phase = live.kind === "push" || live.kind === "timed" ? (live.aborted ? "cool" : "flying") : live.kind === "burn" ? "cool" : live.kind;
  } else if (car.pending && !car.pending.slot) phase = "queued";
  const { runPhase, garageExit, boxRequest } = runPhaseOf(state, car, live, tau);
  // Only a confirmed departure has a committed work order. Its clock starts on
  // return to the garage, exactly as in readyFor(), not when the button is pressed.
  const work = phase === "queued" && !state.flag && !state.over && car.lastRun
    ? garageWorkOf(state, carId, car.pending.plan) : null;
  const elapsed = live ? tau - live.start : null;
  // Sector lines passed on a timed lap.
  const sectors = [];
  if (live && live.sectors) {
    let sum = 0;
    live.sectors.forEach((sector, index) => {
      sum += sector;
      if (elapsed >= sum && index < 2) sectors.push(sector);
    });
  }
  const done = car.history.filter((entry) => entry.end <= tau);
  const timed = done.filter((entry) => entry.flying);
  const bestSoFar = timed.length ? Math.min(...timed.map((entry) => entry.flying)) : null;
  return {
    car, phase, runPhase, garageExit, boxRequest, localClock: localClockOf(state, tau),
    ...(work && work.readyAt > tau ? { garageWork: { ...work, remaining: work.readyAt - tau } } : {}),
    // SES-8: the car ahead within the traffic window at the last step, and what it does to this lap.
    traffic: live && car.record === live ? car.traffic : null,
    record: live, elapsed, sectors, laps: done.length, timedLaps: timed.length, best: bestSoFar, lastLap: timed.length ? timed[timed.length - 1].flying : null,
  };
};

// ------------------------------------------------------------------ where the view draws a car (Q-SIM)

const inLaneCache = new WeakMap();

/** The in-lap's lane profile down to box share `box` (the same buildProfile inLaneSecOf times), cached per circuit. */
const inLaneProfileOf = (state, box) => {
  const circuit = circuitOfState(state);
  if (!state.lane.hasLane || !circuit) return null;
  if (!inLaneCache.has(circuit)) inLaneCache.set(circuit, new Map());
  const memo = inLaneCache.get(circuit);
  const key = `${state.lane.vLimit}|${state.baseLap}|${box}`;
  if (!memo.has(key)) {
    const geo = laneGeometry(circuit);
    const stopAt = geo.slotFrom + (geo.slotTo - geo.slotFrom) * clamp(box, 0, 1);
    memo.set(key, buildProfile(circuit, { vLimit: state.lane.vLimit, baseLap: state.baseLap, stopAt }));
  }
  return memo.get(key);
};

/**
 * Q-SIM (QUALI-DRIVERS.md §2 Q-SIM a, c; RF-WKD-02, RF-SIM-12, RF-3D-03): where car `carId` is at session time `tau`,
 * as the engine has it, for the view (components/sessionClock.js draws it). Read-only, no stream (RNF-05).
 *   {where: "garage", laps, box, since}     in its garage (`since`: seconds since an in-lap stopped at the box, null
 *                                            before the first run)
 *   {where: "rollout", laps, box, u, s}     being rolled out of the garage to its box on the lane (u 0..1, s metres)
 *   {where: "lane", laps, box, s, v}        on the pit lane `s` metres from its entry (circuit.pit.path, the engine's
 *                                            laneS): on the garage-exit profile to the end of the lane, or on the in-lap
 *                                            from pit entry to the box (`stopping`)
 *   {where: "track", laps, d, v?}           on the track at lap distance share `d` (the garage exit's run along the
 *                                            white line, then the lap's own shape: lapShape.js for a slow lap, the
 *                                            trace for a timed one); `laps` laps done before this one; `lat` metres
 *                                            off the racing line (+ right of travel): the traffic GPS's sideways
 *                                            moves (PF-2, trafficGps.js); `outLap` / `inLap` (PF-1) on the lap that
 *                                            leaves the pits / ends in them
 * A lap that has ended before the step that starts the next one has run (the view draws between steps) carries on
 * from the line at the same pace instead of jumping to the garage.
 */
export const sessionPlaceAt = (state, carId, tau) => {
  const car = carOf(state, carId);
  if (!car) return null;
  const place = placeOf(state, car, tau);
  // PF-2: the traffic GPS's sideways move off the racing line (none on the white exit line).
  if (place.where === "track") place.lat = place.exitLine ? 0 : lateralAt(car, tau);
  return place;
};

/** sessionPlaceAt without the lateral, from the car itself (the GPS reads it many times a step). */
const placeOf = (state, car, tau) => {
  const history = car.history;
  let index = -1;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].start <= tau) {
      index = i;
      break;
    }
  }
  if (index < 0) return { where: "garage", laps: 0, box: car.box, since: null };
  const record = history[index];
  const circuit = circuitOfState(state);
  if (tau >= record.end) {
    if (record.in || !circuit?.timeShare) return { where: "garage", laps: index + 1, box: car.box, since: tau - record.end, rollOutSec: state.lane.rollOutSec };
    // The next lap as it will start at the line (the step that starts it has not run yet): its kind's pace and shape.
    const next = car.record === record && car.run ? nextLapKind(state, car, record) : null;
    const factor = next === "out" ? B.laps.outLap : next === "cool" ? B.laps.coolLap : next === "in" ? B.laps.inLap : next === "burn" ? B.laps.burnLap : 1;
    // PF-2: a timed lap at the time already drawn for it (record.nextTime; before, car.base alone left out the tyres,
    // fuel, rubber and scatter and the car stepped back at the first step of the lap: 35 m/s in one frame in Shanghai
    // 2024); a slow lap from the speed this one crosses the line at, as beginLap will start it.
    const timed = factor === 1 && Number.isFinite(car.base) && next !== "burn";
    const cached = bridgeCache.get(record);
    let pace;
    let geo;
    if (cached && cached.next === next && cached.end === record.end) ({ pace, geo } = cached);
    else {
      pace = timed ? record.nextLinePace ?? record.nextTime ?? (car.run ? cleanTimedOf(state, car, 1) : car.base) : state.baseLap * factor + Math.max(0, car.fuel - 1) * state.fuelPerLap + (record.nextJitter ?? 0);
      geo = circuit;
      // VUELTA-ESTILO: into a timed lap as its style drives it (the view runs on into the lap beginLap will start).
      if (timed && car.run) geo = timedShapeOf(circuit, driveStyleOf(state, car.run.plan)) || circuit;
      if (isSteadyKind(next)) {
        const ratio = shapeRatioOf(pace, state.baseLap);
        geo = steadyShapeOf(circuit, ratio, next === "out" || next === "cool", 1, startScaleOf(circuit, lineSpeedOf(state, record), pace, ratio)) || circuit;
      }
      bridgeCache.set(record, { next, end: record.end, pace, geo });
    }
    const d = distanceAtTimeShare(geo, Math.min(0.5, (tau - record.end) / Math.max(EPS, pace)));
    return { where: "track", laps: index + 1, d };
  }
  const exit = record.garageExit;
  if (exit && tau < exit.trackAt) {
    const profile = exitProfileOf(state, exit.box);
    const elapsed = tau - record.start;
    if (!profile) return { where: "garage", laps: index, box: car.box, since: null };
    if (elapsed < exit.rollOutSec) return { where: "rollout", laps: index, box: car.box, u: elapsed / Math.max(EPS, exit.rollOutSec), s: profile.s0 };
    const queued = elapsed >= exit.rollOutSec + exit.laneSec;
    const at = garageExitAt(profile, Math.min(profile.T, elapsed - exit.rollOutSec));
    if (!at.onTrack) return { where: "lane", laps: index, box: car.box, s: at.s, v: queued ? 0 : at.v, leaving: true };
    // PF-2 r3: `past` - metres past the end of the lane, for the view to ease its lane-end gap out from there.
    return { where: "track", laps: index, d: at.share, v: queued ? 0 : at.v, exitLine: true, past: Number.isFinite(profile.laneEndS) ? Math.max(0, at.s - profile.laneEndS) : null };
  }
  if (record.in && record.pit && tau >= record.pit.entryAt) {
    const profile = inLaneProfileOf(state, car.box);
    if (!profile) return { where: "garage", laps: index, box: car.box, since: null };
    const at = sampleProfile(profile, Math.min(profile.tStop, tau - record.pit.entryAt));
    return { where: "lane", laps: index, box: car.box, s: at.s, v: tau - record.pit.entryAt >= profile.tStop ? 0 : at.v, stopping: true };
  }
  const share = trackShareOf(record, tau);
  // PF-1: whether this lap leaves the pits (its out-lap) or ends in them (its in-lap), for the view's pit-side merge.
  return { where: "track", laps: index, d: lapDistanceOf(state, record, share ?? 0), outLap: Boolean(record.garageExit), inLap: Boolean(record.in) };
};

/** Session-best sectors among laps finished by `tau` (purple), for the live deltas. */
export const sessionBestSectors = (state, tau = state.clock) => {
  const bestSectors = [Infinity, Infinity, Infinity];
  state.cars.forEach((car) =>
    car.history.forEach((entry) => {
      if (!entry.sectors || entry.end > tau) return;
      entry.sectors.forEach((sector, index) => {
        if (sector < bestSectors[index]) bestSectors[index] = sector;
      });
    }),
  );
  return bestSectors;
};

/**
 * The session's result in the shape career.weekend.qualifying keeps (race.js
 * runQualifying's): format, order, times and each segment's laps, plus what a playable
 * session adds - the race fuel each car declared and the tyre the top ten qualified on.
 */
export const sessionResult = (state) => {
  const segments = state.segments.map((segment, index) =>
    state.cars
      .filter((car) => car.results[index] && (car.out === undefined || car.out >= index))
      .map((car) => ({ id: car.id, time: car.results[index].best }))
      .filter((row) => row.time !== null)
      .sort((a, b) => a.time - b.time),
  );
  const timeOf = (car) => {
    const times = car.results.map((entry) => entry?.best ?? null);
    if (state.combine === "sum") return times.length === state.segments.length && times.every((time) => time !== null) ? times.reduce((sum, time) => sum + time, 0) : null;
    if (state.combine === "knockout") return times[car.out ?? state.segments.length - 1] ?? null;
    const valid = times.filter((time) => time !== null);
    return valid.length ? Math.min(...valid) : null;
  };
  let order;
  if (state.combine === "knockout") {
    const reached = (car) => (car.out === undefined ? state.segments.length - 1 : car.out);
    order = state.cars
      .slice()
      .sort((a, b) => {
        const ra = reached(a);
        const rb = reached(b);
        if (ra !== rb) return rb - ra;
        const ta = timeOf(a);
        const tb = timeOf(b);
        if (ta !== null && tb !== null) return ta - tb || a.index - b.index;
        if (ta !== null) return -1;
        if (tb !== null) return 1;
        return a.index - b.index;
      })
      .map((car) => car.id);
  } else {
    order = state.cars
      .slice()
      .sort((a, b) => {
        const ta = timeOf(a);
        const tb = timeOf(b);
        if (ta !== null && tb !== null) return ta - tb || a.index - b.index;
        if (ta !== null) return -1;
        if (tb !== null) return 1;
        return a.index - b.index;
      })
      .map((car) => car.id);
  }
  const times = Object.fromEntries(state.cars.map((car) => [car.id, timeOf(car) ?? NaN]));
  const fuel = Object.fromEntries(state.cars.filter((car) => car.declaredFuel !== null).map((car) => [car.id, car.declaredFuel]));
  const tyres = Object.fromEntries(state.cars.map((car) => [car.id, car.tyres.map((set) => ({ ...set }))]));
  // The tyre of each car's best lap in the segment the era's top-ten start-tyre rule names.
  const rule = rulesFor(state.era).tyres.topTenStartTyres;
  const ruleSegment = rule === "Q2" ? 1 : rule === "Q3" ? 2 : -1;
  const startTyres = {};
  if (state.kind === "qualifying" && state.combine === "knockout" && ruleSegment >= 0 && ruleSegment < state.segments.length) {
    order.slice(0, 10).forEach((id) => {
      const compound = carOf(state, id)?.results[ruleSegment]?.compound;
      if (compound) startTyres[id] = compound;
    });
  }
  return {
    format: state.combine === "knockout" ? "knockout" : "single",
    sessionFormat: state.format,
    order,
    times,
    sessions: state.combine === "knockout" ? segments : null,
    segments: segments.map((rows, index) => ({ name: state.segments[index].name, rows })),
    fuel,
    startTyres,
    tyres,
    runs: Object.fromEntries(state.cars.map((car) => [car.id, car.runs])),
    live: true,
    ...(state.climate ? { wetness: state.climate.seconds ? round3(state.climate.wetSeconds / state.climate.seconds) : state.wetness } : {}),
    log: state.log.slice(),
  };
};

/**
 * evolucion-q (RF-WKD-02, RF-SIM-11): a whole playable knockout qualifying from `options`
 * (createSession's), the engineers driving every car, and the statistic scripts/measureEvolution.js
 * measures in f1db: the median over the cars that reached the last segment of their Q1 best
 * minus their best in the last segment (and in Q2). Nulls outside a three-segment knockout.
 */
export const evolutionImprovement = (options) => {
  const state = runSessionToEnd(createSession(options));
  const last = state.segments.length - 1;
  if (state.combine !== "knockout" || last !== 2) return { q1ToQ3: null, q1ToQ2: null, cars: 0, q1ToQ2Iqr: null };
  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const finalists = state.cars.filter((car) => car.out === undefined && Number.isFinite(car.results[0]?.best) && Number.isFinite(car.results[last]?.best));
  const q3 = median(finalists.map((car) => car.results[0].best - car.results[last].best));
  const q2 = median(finalists.filter((car) => Number.isFinite(car.results[1]?.best)).map((car) => car.results[0].best - car.results[1].best));
  // SES-8: the scatter of what each driver gains Q1 -> Q2 (IQR over every car with both times, >= 8 of them).
  const quantile = (values, q) => {
    const sorted = [...values].sort((a, b) => a - b);
    const at = (sorted.length - 1) * q;
    const lo = Math.floor(at);
    return sorted[lo] + (sorted[Math.min(sorted.length - 1, lo + 1)] - sorted[lo]) * (at - lo);
  };
  const gains = state.cars.filter((car) => Number.isFinite(car.results[0]?.best) && Number.isFinite(car.results[1]?.best)).map((car) => car.results[0].best - car.results[1].best);
  const iqr = gains.length >= 8 ? quantile(gains, 0.75) - quantile(gains, 0.25) : null;
  return { q1ToQ3: q3 === null ? null : round3(q3), q1ToQ2: q2 === null ? null : round3(q2), cars: finalists.length, q1ToQ2Iqr: iqr === null ? null : round3(iqr) };
};
