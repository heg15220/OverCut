/**
 * The broadcast clock: where every car is at any instant of the race.
 *
 * The engine runs a Grand Prix a lap at a time and leaves, for every car, when
 * it started and finished each lap (and whether it stopped, or stopped for
 * good). The live view runs a race clock over that record. Within a lap a car
 * follows the circuit's own speed trace - slow in the hairpin, flat out down
 * the straight - so the field moves like a field; a lap with a stop leaves the
 * track at pit entry, waits in its box and rejoins at pit exit; a retirement
 * parks where it happened. Timing - gaps, intervals, who is fighting whom - is
 * read the way real timing reads it: at the line.
 *
 * A step race (engine/sim, RF-SIM-01) running live in the race worker is drawn
 * from the simulator's own positions instead: `liveCarAt` interpolates between the
 * per-step snapshots the worker sends each tick (engine/worker/raceClient mirror), and the
 * same `standingsAt` times it at the line from the crossings it has sent.
 *
 * Pure functions only; the view calls them every frame.
 */

import { distanceAtTimeShare, pitLaneAlong, pitPoseAt, pitPoseAtMetres, poseAt, timeShareAtDistance } from "../engine/trackGeometry";
import { gridSlotOf, positionAt } from "../engine/trackData";
import { onRacingLine } from "../three/racingLine";
import { pitBoxMetresOf, pitLaneSideOffset, pitViewPoseAt, stopsThisPass } from "../three/pitLanePose";
import LOOK from "../data/balance/view-look.json";

/** INCIDENTS INC-5 §5: how a retired car leaves the racing line when the engine does not place it (view-look.json fx.retired). */
const RETIRED = LOOK.fx.retired;

/**
 * INCIDENTS INC-5 §5 (RF-3D-04): a retired car with no engine pose of its own (the quick replay, an older trail) rolls
 * to the side of the road and stops instead of jumping there: `since` seconds after it stopped racing, the share
 * 0..1 of the roll (ease-out), the metres it rolled on along the road and its offset towards the side (from `fromLat`
 * to fx.retired.parkM on the side it was nearer, the right by default). Pure.
 */
export const retiredRollOf = (since, fromLat = 0, cfg = RETIRED) => {
  const u = Math.max(0, Math.min(1, since / Math.max(0.1, cfg.rollSec)));
  const ease = 1 - (1 - u) * (1 - u);
  const side = fromLat < 0 ? -1 : 1;
  return { share: u, alongM: cfg.rollM * ease, lateral: fromLat + (side * cfg.parkM - fromLat) * ease, gone: since > cfg.hideAfterSec };
};

/**
 * A car's grid slot (RF-SIM-10, RF-3D-03): the engine's (engine/trackData.js gridSlotOf - the boxes painted
 * on a calibrated circuit's mesh, else race-sim.json grid), so the grid drawn is the one the step race
 * starts from. Slot k is the car that starts (k + 1)-th.
 */
const gridSlot = (circuit, car) => gridSlotOf(circuit, Math.max(0, (car.grid ?? 1) - 1), car.grid ?? 1);

/** The pose of a car standing in its grid slot: on the engine's own placement (positionAt), facing down the road. */
const gridPose = (circuit, slot) => {
  const at = positionAt(circuit, slot.P, slot.lat);
  return { x: at.x, y: at.y, heading: poseAt(circuit, slot.P).heading };
};

const lateral = (pose, metres) => ({ ...pose, x: pose.x - Math.sin(pose.heading) * metres, y: pose.y + Math.cos(pose.heading) * metres });

/** Index of the history entry under way at `tau` (the last one started). */
const entryIndex = (history, tau) => {
  let lo = 0;
  let hi = history.length - 1;
  if (hi < 0 || tau < history[0].start) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (history[mid].start <= tau) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

/**
 * Share of a lap's time gone at `tau`. A session lap aborted mid-way (engine/sessionSim
 * `warp`) keeps its pace up to the abort and covers the rest at cool-down pace, so the
 * car never jumps.
 */
const lapShareAt = (entry, tau) => {
  const warp = entry.warp;
  if (!warp) return (tau - entry.start) / (entry.end - entry.start);
  if (tau <= warp.at) return ((tau - entry.start) / Math.max(1e-6, warp.at - entry.start)) * warp.share;
  return warp.share + ((tau - warp.at) / Math.max(1e-6, entry.end - warp.at)) * (1 - warp.share);
};

/**
 * Where a car is at race time `tau` (seconds since the lights went out).
 * Returns a pose plus `progress` (laps covered, fractional) and flags.
 */
/** Distance between the two bays of a team's garage (a car is ~5 m long). */
const GARAGE_BAY_METRES = 6.5;

/**
 * HUD-PIT HP-4/HP-5 (07/12/2026): the quick replay's pit-lane pose at lane `share` (pitPoseAt's parametrisation) on
 * the fast lane, and over on the working lane round the team's box (`boxShare`) for a car that stops there - the same
 * offsets as the live race (three/pitLanePose.js pitLaneSideOffset), measured in the lane's shares × its length.
 */
const quickLanePose = (circuit, share, boxShare, stopping) => {
  const pose = pitPoseAt(circuit, share);
  if (!circuit.pit || !Array.isArray(circuit.pit.path) || circuit.pit.path.length < 2) return pose;
  const along = pitLaneAlong(circuit);
  const total = along[along.length - 1];
  const off = pitLaneSideOffset({ circuit, metres: share * total, total, boxM: boxShare * total, stopping });
  return off ? lateral(pose, off) : pose;
};

export const carAt = (car, tau, circuit, lapRef = 90) => {
  const history = car.history || [];
  const slot = car.garage ? null : gridSlot(circuit, car);
  const gridShare = slot ? -slot.P : 0;
  const index = entryIndex(history, tau);
  // Each team has its own box along the pit lane; sessions start and end in it.
  const pitBox = car.boxSlot !== undefined ? circuit.pit.lineAt * (0.22 + 0.7 * car.boxSlot) : circuit.pit.boxAt;
  // In the garage: off the pit lane, nose out towards it.
  // Garages on the side the pit lane really runs (from the mesh on calibrated circuits), else inside the loop.
  const inside = circuit.pit?.side ?? (circuit.clockwise ? 1 : -1);
  const inGarage = () => {
    const lane = pitPoseAt(circuit, pitBox);
    // Team-mates share the team's box: the second car sits in the next bay along the lane.
    const bay = (car.garageBay || 0) * GARAGE_BAY_METRES;
    const pose = lateral({ ...lane, x: lane.x + Math.cos(lane.heading) * bay, y: lane.y + Math.sin(lane.heading) * bay }, inside * 11.5);
    return { ...pose, heading: pose.heading - inside * (Math.PI / 2), progress: 0, laps: 0, inPit: true, stopped: true, stopLeft: 0, garage: true };
  };

  if (index === -1) {
    if (car.garage) return inGarage();
    return { ...gridPose(circuit, slot), progress: -gridShare, laps: 0, onGrid: true };
  }

  const entry = history[index];
  const laps = index;
  const fromGrid = (d) => (index === 0 ? -gridShare + (1 + gridShare) * d : d);

  // A lap that has ended with no next lap yet: retired, finished, or waiting for the engine.
  if (tau >= entry.end) {
    if (car.garage) return inGarage();
    if (entry.retired) {
      // INCIDENTS INC-5: it rolls to the side and stops there (no jump), hidden fx.retired.hideAfterSec later.
      const d0 = fromGrid(distanceAtTimeShare(circuit, entry.share));
      const roll = retiredRollOf(tau - entry.end, 0);
      const d = d0 + roll.alongM / circuit.length;
      const parked = lateral(poseAt(circuit, frac(d)), roll.lateral);
      return { ...parked, progress: laps + d, laps, parked: true, retiredRoll: roll.share, gone: roll.gone };
    }
    if (car.status === "finished" && index === history.length - 1) {
      // The slow-down lap after the flag.
      const d = Math.min(0.55, (tau - entry.end) / (lapRef * 1.8));
      return { ...poseAt(circuit, d), progress: laps + 1 + d, laps: laps + 1, finished: true };
    }
    return { ...poseAt(circuit, 0), progress: laps + 1, laps: laps + 1 };
  }

  const elapsed = tau - entry.start;
  const total = entry.end - entry.start;

  if (entry.retired) {
    const f = Math.max(0, elapsed / total);
    const d = fromGrid(distanceAtTimeShare(circuit, f * entry.share));
    return { ...poseAt(circuit, d), progress: laps + d, laps, stricken: true };
  }

  if (entry.pit) {
    const { lane, stationary } = entry.pit;
    const pit = circuit.pit;
    const racing = Math.max(1, total - lane - stationary);
    const toEntry = timeShareAtDistance(circuit, pit.entry) * racing;
    if (elapsed < toEntry) {
      const d = fromGrid(distanceAtTimeShare(circuit, elapsed / racing));
      return { ...poseAt(circuit, d), progress: laps + d, laps, boxing: true };
    }
    const inLane = elapsed - toEntry;
    const laneTime = Math.max(1, total - toEntry - stationary);
    const toBox = laneTime * (pitBox / pit.lineAt);
    let share;
    let stopped = false;
    if (inLane < toBox) share = (inLane / toBox) * pitBox;
    else if (entry.box) {
      // A session in-lap ends in the team's box: the car stays there until it is pushed in.
      share = pitBox;
      stopped = true;
    } else if (inLane < toBox + stationary) {
      share = pitBox;
      stopped = true;
    } else share = pitBox + ((inLane - toBox - stationary) / Math.max(0.5, laneTime - toBox)) * (pit.lineAt - pitBox);
    const pose = quickLanePose(circuit, Math.min(pit.lineAt, share), pitBox, stationary > 0 || Boolean(entry.box));
    const d = pit.entry + (share / pit.lineAt) * (1 - pit.entry);
    return { ...pose, progress: laps + d, laps, inPit: true, stopped, stopLeft: stopped ? toBox + stationary - inLane : 0 };
  }

  const d = fromGrid(distanceAtTimeShare(circuit, entry.warp ? lapShareAt(entry, tau) : elapsed / total));
  // Leaving the pits: the start of the lap after a stop is on the exit road.
  const previous = history[index - 1];
  if ((previous?.pit || (index === 0 && car.garage)) && d < circuit.pit.exit) {
    const pit = circuit.pit;
    // Out of a session garage the car starts from its own box, not from the line.
    const from = car.garage && (index === 0 || previous?.box) ? pitBox : pit.lineAt;
    const share = from + (d / pit.exit) * (1 - from);
    return { ...quickLanePose(circuit, share, pitBox, (previous?.pit?.stationary ?? 1) > 0), progress: laps + d, laps, inPit: true };
  }
  return { ...poseAt(circuit, d), progress: laps + d, laps };
};

/** The time a car crossed the line at the end of lap `lap` (1-based), if it has. */
const lineTime = (car, lap) => {
  const entry = car.history?.[lap - 1];
  return entry && !entry.retired ? entry.end : null;
};

/**
 * The running order and timing at `tau`: who is where, laps completed, the gap
 * to the leader and the interval to the car ahead, both measured at the line.
 */
export const standingsAt = (cars, tau, circuit, lapRef, poseOf = carAt) => {
  const rows = cars.map((car) => {
    const pose = poseOf(car, tau, circuit, lapRef);
    const completed = (car.history || []).filter((entry) => !entry.retired && entry.end <= tau).length;
    const out = (car.history || []).some((entry) => entry.retired && entry.end <= tau);
    return { car, pose, completed, out };
  });
  rows.sort((a, b) => {
    if (a.out !== b.out) return a.out ? 1 : -1;
    if (a.out && b.out) return (b.car.retiredLap ?? 0) - (a.car.retiredLap ?? 0);
    // Finished cars keep their finishing order.
    if (a.pose.finished && b.pose.finished) return lineTime(a.car, a.completed) - lineTime(b.car, b.completed);
    return b.pose.progress - a.pose.progress;
  });
  const leader = rows.find((row) => !row.out);
  rows.forEach((row, index) => {
    row.position = index + 1;
    if (row.out || !leader) return;
    if (row.completed === 0) {
      // Before anyone has crossed the line, time the gaps by road distance.
      const ahead = rows[index - 1];
      row.gap = Math.max(0, (leader.pose.progress - row.pose.progress) * lapRef);
      if (ahead && !ahead.out) row.interval = Math.max(0, (ahead.pose.progress - row.pose.progress) * lapRef);
      row.lapsDown = 0;
      return;
    }
    const mine = lineTime(row.car, row.completed);
    const theirs = lineTime(leader.car, row.completed);
    if (mine !== null && theirs !== null) {
      row.gap = mine - theirs;
      // Laps down: how many more laps the leader had finished when this car crossed.
      const leaderLaps = (leader.car.history || []).filter((entry) => !entry.retired && entry.end <= mine).length;
      row.lapsDown = Math.max(0, leaderLaps - row.completed);
    }
    const ahead = rows[index - 1];
    if (ahead && !ahead.out) {
      const theirLine = lineTime(ahead.car, row.completed);
      if (theirLine !== null && mine !== null) row.interval = mine - theirLine;
    }
  });
  return rows;
};

/** The lap the leader is on, 1-based, capped at the race distance. */
export const leaderLap = (rows, laps) => {
  const leader = rows.find((row) => !row.out);
  return Math.max(1, Math.min(laps, (leader?.completed ?? 0) + 1));
};

/** When the race clock reaches an event, so the commentary keeps time with the pictures. */
export const eventTime = (event, carsById, circuit, leaderId) => {
  const car = carsById[event.carId] || carsById[leaderId];
  const entry = car?.history?.[event.lap - 1];
  if (!entry) return Infinity;
  if (event.type === "pit" || event.type === "flag" || event.type === "fastest" || event.type === "lead" || event.type === "swap") return entry.end;
  if (event.type === "dnf") return entry.end;
  const corner = event.corner && circuit.corners.find((item) => item.number === event.corner);
  if (corner && !entry.retired && !entry.pit) return entry.start + (entry.end - entry.start) * timeShareAtDistance(circuit, corner.apex);
  return entry.start + (entry.end - entry.start) * 0.5;
};

/** Safety-car spells, as race-clock windows, from the event list. */
export const safetyCarWindows = (events, carsById, circuit, leaderId) => {
  const windows = [];
  let open = null;
  events.forEach((event) => {
    // RF-SIM-10: a VSC that becomes a safety car ends there, and a red flag withdraws either.
    if (open && ((event.type === "sc" && open.virtual) || event.type === "red")) {
      windows.push({ ...open, to: eventTime(event, carsById, circuit, leaderId) });
      open = null;
    }
    if ((event.type === "sc" || event.type === "vsc") && !open) open = { from: eventTime(event, carsById, circuit, leaderId), virtual: event.type === "vsc" };
    if (event.type === "sc-in" && open) {
      const leader = carsById[leaderId];
      const end = leader?.history?.[event.lap - 1]?.end ?? Infinity;
      windows.push({ ...open, to: end });
      open = null;
    }
  });
  if (open) windows.push({ ...open, to: Infinity });
  return windows;
};

/** When the last car still running takes the flag (or the race clock end of the data). */
export const raceEndTime = (state) => {
  if (!state.finished) return Infinity;
  let end = 0;
  state.cars.forEach((car) => {
    const last = car.history?.[car.history.length - 1];
    if (last) end = Math.max(end, last.end);
  });
  return end;
};

/** The earliest line crossing the engine has computed for a running car: past it, run another lap. */
export const computedUntil = (state) => {
  let until = Infinity;
  state.cars.forEach((car) => {
    if (car.status !== "running") return;
    const last = car.history?.[car.history.length - 1];
    until = Math.min(until, last ? last.end : -1);
  });
  return until;
};

/**
 * Pairs of cars close enough on the road to be racing, nearest first; the TV
 * director cuts to these.
 */
export const battlesIn = (rows) => {
  const battles = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row = rows[index];
    const ahead = rows[index - 1];
    if (row.out || ahead.out || row.pose.inPit || ahead.pose.inPit || row.pose.finished) continue;
    if (row.interval !== undefined && row.interval < 1 && row.lapsDown === 0) battles.push({ position: ahead.position, attacker: row, defender: ahead, gap: row.interval });
  }
  return battles;
};

// ------------------------------------------------------------ live (step race)

const frac = (value) => value - Math.floor(value);

/** The two snapshots around `tau` and how far between them it is. */
const bracket = (snapshots, tau) => {
  const n = snapshots.length;
  if (!n) return null;
  if (tau <= snapshots[0].clock) return { a: snapshots[0], b: snapshots[0], f: 0 };
  for (let k = n - 1; k >= 0; k -= 1) {
    const a = snapshots[k];
    if (a.clock <= tau) {
      const b = snapshots[k + 1] || a;
      const span = b.clock - a.clock;
      // The snapshots either side of the pair (OVERTAKE-AI §5.4.3: the lateral's tangents), or the pair's own ends.
      return { a, b, f: span > 0 ? Math.min(1, (tau - a.clock) / span) : 0, pa: snapshots[k - 1] || a, nb: snapshots[k + 2] || b };
    }
  }
  return { a: snapshots[0], b: snapshots[0], f: 0 };
};

/**
 * Pit-lane pose for a car while it is in the lane (HUD-PIT HP-4 §5.2 layer 3; RF-SIM-12, RF-3D-03): at the engine's
 * own metres along the lane (`laneS`, the step race's trail, HP-0) - the engine's laneGeometry and
 * three/pitCameras.js measure the lane the same way, so the car is drawn at its box, the limiter and the white line
 * where the engine has it. Without `laneS` (older trails), from its road position `d` (lap share) mapped onto the
 * lane's metres as the engine maps them (`lineAt` × length before the line, the rest after it). Null off the lane.
 *
 * The entry fix (07/12/2026): the point is on the lane the view draws (three/pitLanePose.js pitViewLaneOf) - the
 * engine's metres, the extraction's sideways noise smoothed on automatic lanes, and the first and last metres blended
 * from and onto the track's pit-side edge - so the car turns off the track gradually and stands straight in its box.
 * `pitLeadIn` is true while the drawn car is still in that first blend, alongside the track's edge (the driver card's
 * title waits for it, components/DriverCard.js).
 */
export const laneAt = (circuit, d, laneS = null, working = null) => {
  const pit = circuit.pit;
  let metres = Number.isFinite(laneS) ? laneS : null;
  const along = pitLaneAlong(circuit);
  const total = along[along.length - 1];
  if (metres === null) {
    if (d >= pit.entry) metres = ((d - pit.entry) / Math.max(1e-6, 1 - pit.entry)) * pit.lineAt * total;
    else if (d <= pit.exit) metres = (pit.lineAt + (d / Math.max(1e-6, pit.exit)) * (1 - pit.lineAt)) * total;
    else return null;
  }
  const view = pitViewPoseAt(circuit, metres);
  if (!view) return pitPoseAtMetres(circuit, metres);
  const { leadIn, leadOut, ...pose } = view;
  // HUD-PIT HP-4/HP-5 (07/12/2026): with `working` = { car, stopping } the car is drawn on the fast lane and, the one
  // stopping at its box, on the working lane by the garages (three/pitLanePose.js pitLaneSideOffset); the engine's
  // metres along the lane do not change. Without it, the lane's own line (the engine's).
  if (working) {
    const off = pitLaneSideOffset({ circuit, metres, total, boxM: working.stopping ? pitBoxMetresOf(circuit, working.car) : null, stopping: Boolean(working.stopping) });
    if (off) return { ...lateral(pose, off), pitLeadIn: leadIn, laneOffset: off };
  }
  return { ...pose, pitLeadIn: leadIn };
};

/**
 * RF-SIM-01 / RF-SIM-02: the power unit's state between two snapshots (engine/sim/powertrain.js via the
 * worker trail): gear from the nearer one, rpm, pedals, g, pitch and roll interpolated. Across a gear
 * change the rpm comes from the same snapshot as the gear: blending the old gear's revs into the new
 * gear's smeared every shift over a whole snapshot (0,25 s) and paired a gear with the other gear's
 * rpm (heard as stumbles, 26/11/2026). Empty for older trails.
 */
const driveAt = (a, b, f, index, near) => {
  if (!a.g || !b.g) return {};
  const mix = (key, scale = 1) => ((a[key][index] + (b[key][index] - a[key][index]) * f) / scale);
  const shifting = a.g[index] !== b.g[index];
  return {
    gear: near.g[index],
    rpm: shifting ? Math.round(near.rpm[index]) : Math.round(mix("rpm")),
    throttle: mix("th", 100),
    brake: mix("br", 100),
    lonG: mix("lon", 100),
    latG: mix("lat", 100),
    pitch: mix("pi", 100),
    roll: mix("ro", 100),
  };
};

/**
 * RF-3D-05 / RF-SIM-08: the wing flaps' opening the engine sends per step (trail `wo` rear, `fwo`
 * front, 0..100 like the other drive fields; the engine's snapshot cars[].wingOpen / frontWingOpen),
 * eased between the two snapshots. Empty when the trail has none: the view keeps the flaps shut.
 */
export const wingsAt = (a, b, f, index) => {
  const out = {};
  if (a.wo && b.wo) out.wingOpen = (a.wo[index] + (b.wo[index] - a.wo[index]) * f) / 100;
  if (a.fwo && b.fwo) out.frontWingOpen = (a.fwo[index] + (b.fwo[index] - a.fwo[index]) * f) / 100;
  return out;
};

/**
 * RF-SIM-01 / RF-3D-05 (engine/sim/steering.js): the road-wheel and steering-wheel angles the engine sends per step
 * (trail `sr` / `sw`, mrad, + = right), eased between the two snapshots, as `steerRoad` / `steerWheel` (rad). Empty
 * when either snapshot has none for the car (older trails, pit lane): the view keeps its yaw-rate fallback.
 */
export const steerAt = (a, b, f, index) => {
  const out = {};
  const ok = (key) => a[key] && b[key] && Number.isFinite(a[key][index]) && Number.isFinite(b[key][index]);
  if (ok("sr")) out.steerRoad = (a.sr[index] + (b.sr[index] - a.sr[index]) * f) / 1000;
  if (ok("sw")) out.steerWheel = (a.sw[index] + (b.sw[index] - a.sw[index]) * f) / 1000;
  return out;
};

/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7; RF-SIM-05, RF-SIM-08, RF-SIM-12): the contract fields of the worker trail
 * (engine/worker/raceSession.js shot) between two snapshots, as pose fields:
 *   soc            the store's charge, share of its window 0..1 (trail `soc` ×1000), eased - the battery gauge
 *                  fills and empties every frame without jumps; null without an energy system for the car;
 *   storeDeployKw  the store's own deploy power (kW; trail `dk`, without the MGU-H's direct feed), eased;
 *   harvestKw      the harvest (kW; trail `hk`), eased;
 *   drsEligible    0/1 (2011-2025) and `aeroAvailable` 0/1 (2026): may the wing open now - the engine's call, from
 *                  the nearer snapshot; null in the seasons without them;
 *   laneS          metres along the pit lane (trail ×10), eased; null on the track;
 *   stopT          seconds since the stop began (trail ms), eased, and `stopTotal` its length (s); null unless the
 *                  car stands in its box.
 * Missing keys (older trails, a season or moment without them) read as null. Pure.
 */
export const contractAt = (a, b, f, index, near) => {
  const both = (key) => a[key] && b[key] && Number.isFinite(a[key][index]) && Number.isFinite(b[key][index]);
  const at = (key, scale) => {
    if (both(key)) return (a[key][index] + (b[key][index] - a[key][index]) * f) / scale;
    const v = near[key] ? near[key][index] : null;
    return Number.isFinite(v) ? v / scale : null;
  };
  const flag = (key) => (near[key] && Number.isFinite(near[key][index]) ? near[key][index] : null);
  return {
    soc: at("soc", 1000),
    storeDeployKw: at("dk", 1),
    harvestKw: at("hk", 1),
    drsEligible: flag("drsEligible"),
    aeroAvailable: flag("aeroAvailable"),
    laneS: at("laneS", 10),
    stopT: at("stopT", 1000),
    stopTotal: near.stopTotal && Number.isFinite(near.stopTotal[index]) ? near.stopTotal[index] / 1000 : null,
  };
};

/**
 * PISTA-FLUIDA PF-4 (a) (petición del usuario del 11/12/2026: los coches van a «saltitos» en recta y en curva; RF-SIM-01,
 * RF-3D-04, RNF-02): the value at share `f` of the span [t1, t2] of a curve through four samples (t0, y0) … (t3, y3) of
 * the engine (its snapshots before, at both ends and after the span) that is continuous in value, speed and acceleration
 * across every snapshot (C2): a quintic Hermite whose speed and acceleration at each end are the three-point finite
 * differences of the samples around that end - the same at the end of one span and the start of the next, so nothing
 * jumps at a snapshot. The engine's step speed `v` is the average over the step before a snapshot, not the speed at it:
 * easing each span with those averages rescaled to the span (the cubic before, 26/11/2026) left the speed different on
 * the two sides of every snapshot - 7,5 m/s in one frame where the braking starts, a 45 g frame (Bahrain 2024, flow-1).
 * `bounded`: the value stays between y1 and y2 (a car never moves back, nor beyond the next place the engine gave it);
 * `monotone`: Fritsch-Carlson speeds at the ends (for a value that turns back, like the lateral). Pure.
 */
export const quinticThrough = (t0, y0, t1, y1, t2, y2, t3, y3, f, bounded = true, monotone = false) => {
  const h = t2 - t1;
  if (!(h > 0)) return y1;
  const h0 = t1 - t0 > 0 ? t1 - t0 : h;
  const h2 = t3 - t2 > 0 ? t3 - t2 : h;
  const s0 = (y1 - y0) / h0;
  const s1 = (y2 - y1) / h;
  const s2 = (y3 - y2) / h2;
  // Three-point derivatives at the two ends (per second, per second²), scaled to the span's own parameter f.
  // `monotone` (a value that turns back, the lateral): the speed at an end is 0 where the samples turn and the harmonic
  // mean of the two slopes otherwise (Fritsch-Carlson), so the curve never swings past a turning sample.
  const slope = (left, right, hl, hr) => (monotone ? (left * right <= 0 ? 0 : (2 * left * right) / (left + right)) : (left * hr + right * hl) / (hl + hr));
  const v1 = slope(s0, s1, h0, h) * h;
  const v2 = slope(s1, s2, h, h2) * h;
  const a1 = ((2 * (s1 - s0)) / (h0 + h)) * h * h;
  const a2 = ((2 * (s2 - s1)) / (h + h2)) * h * h;
  const f2 = f * f;
  const f3 = f2 * f;
  const f4 = f3 * f;
  const f5 = f4 * f;
  const y =
    (1 - 10 * f3 + 15 * f4 - 6 * f5) * y1 +
    (f - 6 * f3 + 8 * f4 - 3 * f5) * v1 +
    (0.5 * f2 - 1.5 * f3 + 1.5 * f4 - 0.5 * f5) * a1 +
    (0.5 * f3 - f4 + 0.5 * f5) * a2 +
    (-4 * f3 + 7 * f4 - 3 * f5) * v2 +
    (10 * f3 - 15 * f4 + 6 * f5) * y2;
  if (!bounded) return y;
  const lo = y1 < y2 ? y1 : y2;
  const hi = y1 < y2 ? y2 : y1;
  return y < lo ? lo : y > hi ? hi : y;
};

/**
 * Lap progress between two snapshots, eased with the engine's speeds at both ends (cubic Hermite)
 * instead of a straight line: the position and its speed stay continuous across snapshots. With a
 * straight line the speed was constant inside each 0,25 s step and jumped at every snapshot (~40
 * km/h at a time under 5 g braking), seen and heard as the cars stumbling along (26/11/2026). The
 * end speeds are scaled so the step still covers exactly its distance (the view's lap length and
 * the engine's line differ by a few per cent), and the result never leaves the step. Linear when
 * the trail has no speeds, the car is (nearly) still, or the step goes backwards.
 */
export const easedProgress = (a, b, f, index, pa = null, nb = null) => {
  const p0 = a.p[index];
  const dp = b.p[index] - p0;
  // PISTA-FLUIDA PF-4 (a): with the snapshots either side, a C2 curve through the engine's own places (quinticThrough).
  if (pa && nb && pa !== a && nb !== b && b.clock > a.clock && dp >= 0) {
    const pp = pa.p[index];
    const pn = nb.p[index];
    if (Number.isFinite(pp) && Number.isFinite(pn) && pp <= p0 && pn >= p0 + dp) return quinticThrough(pa.clock, pp, a.clock, p0, b.clock, p0 + dp, nb.clock, pn, f, true);
  }
  if (!a.v || !b.v || !(b.clock > a.clock) || !(dp > 0)) return p0 + dp * f;
  const va = a.v[index];
  const vb = b.v[index];
  const mean = (va + vb) / 2;
  if (!(va >= 0) || !(vb >= 0) || !(mean > 0.5)) return p0 + dp * f;
  // Tangents per unit of f, scaled so that (m0 + m1) / 2 = dp: the step's distance is kept.
  const m0 = (va / mean) * dp;
  const m1 = (vb / mean) * dp;
  const f2 = f * f;
  const f3 = f2 * f;
  const p = (2 * f3 - 3 * f2 + 1) * p0 + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * (p0 + dp) + (f3 - f2) * m1;
  return Math.min(p0 + dp, Math.max(p0, p));
};

/**
 * OVERTAKE-AI §5.4.3 (petición del usuario del 08/12/2026: movimientos que se entrecortan; RF-3D-04): the lateral offset
 * between two snapshots as a monotone cubic (Fritsch-Carlson tangents from the snapshots either side) instead of a
 * straight line - the sideways speed no longer jumps at every 0,25 s snapshot (a kink four times a second in every
 * lane change), and the curve never leaves the two snapshots' values (no overshoot into a car alongside). A pair with
 * no neighbours, a pit snapshot or a missing value eases linearly as before. Pure.
 */
export const easedLateral = ({ a, b, f, pa = a, nb = b }, index) => {
  const l0 = a.l[index];
  const l1 = b.l[index];
  const d = l1 - l0;
  const lin = l0 + d * f;
  const lp = pa.l ? pa.l[index] : l0;
  const ln = nb.l ? nb.l[index] : l1;
  if (!Number.isFinite(lp) || !Number.isFinite(ln) || !Number.isFinite(d) || (a.pit && a.pit[index]) || (b.pit && b.pit[index])) return lin;
  if (Math.abs(d) < 1e-9 && Math.abs(lp - l0) < 1e-9 && Math.abs(ln - l1) < 1e-9) return l0;
  // PISTA-FLUIDA PF-4 (a): with real neighbours, the C2 quintic with Fritsch-Carlson speeds - the sideways speed and
  // acceleration continuous across the snapshots (the cubic kept the speed but not the acceleration: a lateral jerk
  // spike four times a second), still never past the two snapshots' values.
  if (pa !== a && nb !== b && pa.clock < a.clock && nb.clock > b.clock) return quinticThrough(pa.clock, lp, a.clock, l0, b.clock, l1, nb.clock, ln, f, true, true);
  if (Math.abs(d) < 1e-9) return l0;
  const tangent = (left, right) => (left * right <= 0 ? 0 : (2 * left * right) / (left + right));
  // Slopes per step on each side (monotone: a tangent is 0 where the motion turns, harmonic mean otherwise).
  const m0 = tangent(l0 - lp, d);
  const m1 = tangent(d, ln - l1);
  const f2 = f * f;
  const f3 = f2 * f;
  const v = (2 * f3 - 3 * f2 + 1) * l0 + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * l1 + (f3 - f2) * m1;
  return Math.min(Math.max(l0, l1), Math.max(Math.min(l0, l1), v));
};

/**
 * Where a car of a live step race is at race time `tau`: between the two worker
 * snapshots around it (progress and lateral offset eased linearly), on the pit lane
 * while it is in it, parked where it stopped, rolling on after the flag. `mirror` is
 * the raceClient mirror (cars, snapshots, indexOf).
 */
export const liveCarAt = (mirror, car, tau, circuit, lapRef = 90) => {
  const history = car.history || [];
  const last = history[history.length - 1];
  const around = bracket(mirror.snapshots, tau);
  const index = mirror.indexOf[car.id];
  // Before the lights (or before the first step): on the grid, as the quick replay draws it.
  if (!around || around.b.clock <= 0 || tau <= 0) return carAt({ ...car, history: [] }, -1, circuit, lapRef);
  const { a, b, f } = around;
  const done = history.filter((entry) => !entry.retired && entry.end <= tau).length;
  const retiredNow = Boolean(last && last.retired && last.end <= tau);
  // INCIDENTS §3: with the contract in the trail the engine places the retired car itself (LIMP, then PARKED where it
  // can stand, or CRASHED where it stopped), so it is drawn from the snapshots like any other; without it, it rolls to
  // the side and stops (retiredRollOf) instead of jumping 10 m (INC-5).
  const contract = hasIncidentContract(a, b, index);
  // RF-SIM-12 / RF-3D-03. A DNF in the Atlas lane clears the pit
  // flag, just like a rejoin. It must not be interpolated across all
  // remaining garages and onto the track in the last quarter-second.
  // Read only existing trail fields, including when seeking a replay.
  if (circuit.pit?.atlas && last?.retired && b.clock >= last.end && tau - last.end <= RETIRED.hideAfterSec) {
    const prior = retiredNow ? bracket(mirror.snapshots, last.end)?.pa : a;
    if (prior?.pit?.[index] && prior.clock < last.end && Number.isFinite(prior.laneS?.[index])) {
      const laneS = prior.laneS[index] / 10;
      const pitPhase = prior.ph?.[index];
      const progress = prior.p[index];
      const lane = laneAt(circuit, frac(progress), laneS, { car, stopping: stopsThisPass({ pitPhase }) });
      if (lane) return { ...lane, progress, laps: done, inPit: !retiredNow, laneS, pitPhase, lateral: 0, v: 0, parked: retiredNow, gone: retiredNow };
    }
  }
  if (retiredNow && !contract) {
    const roll = retiredRollOf(tau - last.end, b.l ? b.l[index] || 0 : 0);
    const progressNow = b.p[index] + roll.alongM / circuit.length;
    const parked = lateral(poseAt(circuit, frac(progressNow)), roll.lateral);
    return { ...parked, progress: progressNow, laps: done, parked: true, retiredRoll: roll.share, gone: roll.gone };
  }
  const over = car.status === "finished" && last && !last.retired && last.end <= tau && done >= history.length;
  // SIM-3 / RF-3D-04: past the flag the engine drives the car round one more lap (stepRace.js coolStep: its own speed, the
  // pit wall, the weave) and its places are in the trail; without them (an older trail) it rolls on along the line.
  if (over && !(b.p[index] >= done)) {
    const d = Math.min(0.55, (tau - last.end) / (lapRef * 1.8));
    return { ...poseAt(circuit, d), progress: done + d, laps: done, finished: true };
  }
  // GS-01: the first step after the start leaves from the grid slot the view drew until then. The worker's
  // `created` shot (clock 0) carries no positions yet (p = 0, on the line for everyone): interpolated from
  // it, the whole field slid back from the line to its slots in a quarter of a second (141 m for P18 in
  // China 2013, the jump the capture showed).
  // A grid past the finish line (the start line ahead of it, measured on the mesh) starts at p > 0.
  const fromGrid = a.clock <= 0 && a !== b && !history.length && a.p[index] === 0 && b.p[index] !== 0;
  const slot = gridSlot(circuit, car);
  const gridShare = -slot.P;
  // PISTA-FLUIDA PF-4 (a): through the snapshots either side too (C2: no jump in speed at a snapshot), unless one of the
  // four is in the pit lane (its `p` is then the lane's own parametrisation).
  const pitNear = (shot) => Boolean(shot.pit && shot.pit[index]);
  const fourOnRoad = !pitNear(around.pa) && !pitNear(a) && !pitNear(b) && !pitNear(around.nb) && around.pa.clock > 0;
  let progress = fromGrid ? -gridShare + (b.p[index] + gridShare) * f : easedProgress(a, b, f, index, fourOnRoad ? around.pa : null, fourOnRoad ? around.nb : null);
  // Never ahead of a line crossing the view has not reached yet. PISTA-FLUIDA PF-4 (a): the engine times the crossing
  // inside its step by the time share and the view draws the step's curve through the places, so the two can disagree
  // by a fraction of a step - within one step's travel the drawn car goes on (held at the line, it stopped there and
  // jumped a few metres a frame later, a 300 000 m/s³ frame at every crossing).
  if (progress > done + 1 + (b.clock - a.clock) * Math.max(a.v ? a.v[index] : 0, b.v ? b.v[index] : 0, 1) / circuit.length) progress = done + 0.9999;
  const gridLat = slot.lat;
  let lat = fromGrid ? gridLat + (b.l[index] - gridLat) * f : easedLateral(around, index);
  let d = frac(progress);
  let inPit = (f < 0.5 ? a.pit[index] : b.pit[index]) === 1;
  // The entry fix (07/12/2026): across the step in which the car leaves the track for the lane (or comes back), one
  // coordinate in metres from the lane's start - negative on the road before it, beyond the lane's length on the road
  // after it - eased between the two snapshots, so the drawn car crosses the lane's end where and when it really does
  // (and `inPit` turns on there, not at the nearer snapshot: the card's title follows the picture).
  const across = laneCrossingAt(circuit, a, b, f, index);
  let laneMetres = null;
  if (across) {
    if (across.inLane) {
      inPit = true;
      laneMetres = across.metres;
    } else {
      inPit = false;
      progress = across.progress;
      d = frac(progress);
      // The road snapshot's own lateral (the lane snapshot's is not a place on the road).
      lat = a.pit[index] === 1 ? b.l[index] : a.l[index];
    }
  }
  // WP9: the engine's own speed (m/s), pit-lane phase and stop stage, error being paid (older trails lack them).
  const v = a.v && b.v ? a.v[index] + (b.v[index] - a.v[index]) * f : undefined;
  const near = f < 0.5 ? a : b;
  const sim = { v, pitPhase: near.ph ? near.ph[index] : null, pitStage: near.st ? near.st[index] : null, incident: near.inc ? near.inc[index] : null, ...driveAt(a, b, f, index, near), ...wingsAt(a, b, f, index), ...steerAt(a, b, f, index) };
  // VIEW-19: the engine's instantaneous harvest (trail `hv`, raceSession.js) for the rain light; absent in older trails.
  if (near.hv) sim.harvesting = near.hv[index] === 1;
  // RF-SIM-10: the blue flag shown to this car (trail `bf`, sent only while somebody has one).
  sim.blueFlag = Boolean(near.bf && near.bf[index] === 1);
  // HUD-PIT HP-0 (§7): battery, wing flags, pit-lane metres and the stop's clock (contractAt).
  Object.assign(sim, contractAt(a, b, f, index, near));
  if (inPit) {
    // HUD-PIT HP-0 (§7): the stop's plan (raceSession car patch `stopPlan`, once per stop) and its one-shots - the
    // same list for the sound (three/audio/ambience.js reads `pose.pitEvents`) and the pit-crew view.
    sim.stopPlan = car.stopPlan || null;
    sim.pitEvents = car.stopPlan ? car.stopPlan.events : null;
    if (laneMetres !== null) sim.laneS = laneMetres;
    const lane = laneAt(circuit, d, sim.laneS, { car, stopping: stopsThisPass(sim) });
    if (lane) return { ...lane, progress, laps: done, inPit: true, lateral: 0, ...sim };
  }
  // HP-4 capa 2: a car called in is already on the pit side of the road in the engine (lateral.js lane PIT, its `l`
  // in the trail), so the view draws it where the engine has it - no approach of its own any more.
  if (across) sim.laneS = null;
  // INCIDENTS §3.1 (INC-5): motion, yaw, surface, smoke, damage and limp from the trail; the road's own heading so the
  // view adds the engine's yaw to it (three/drawnYaw.js); a retired car past fx.retired.hideAfterSec is gone.
  Object.assign(sim, incidentAt(a, b, f, index));
  const centre = poseAt(circuit, d);
  if (retiredNow) {
    sim.retired = true;
    const blocking = (sim.motion === MOTION.CRASHED || sim.motion === MOTION.STOPPED || sim.motion === MOTION.PARKED) &&
      (sim.surface === 0 || sim.surface === 1);
    if (tau - last.end > (blocking ? RETIRED.blockedSec : RETIRED.hideAfterSec)) sim.gone = true;
  }
  if (over) sim.finished = true;
  return { ...lateral(centre, lat), roadHeading: centre.heading, progress, laps: done, lateral: lat, duel: b.duel[index], ...sim };
};

/** The engine's motion states (INCIDENTS §3.1 `motion`). */
export const MOTION = { NORMAL: 0, SLIDE: 1, OFF: 2, STOPPED: 3, CRASHED: 4, LIMP: 5, PARKED: 6 };

/** Whether the two snapshots carry the INCIDENTS §3 contract for the car (the trail's `mo`). */
export const hasIncidentContract = (a, b, index) => Boolean((a.mo && Number.isFinite(a.mo[index])) || (b.mo && Number.isFinite(b.mo[index])));

/**
 * The packed damage of the trail (INCIDENTS §3.1 `dm`), least significant bits first in the order of the contract:
 * frontWing (2 bits), rearWing (2), floor (2), susp fl, fr, rl, rr (2 each), puncture fl, fr, rl, rr (1 each). An
 * object (the snapshot's own `damage`) passes through; null for none. Pure.
 */
export const unpackDamage = (packed) => {
  if (packed && typeof packed === "object") return packed;
  if (!Number.isFinite(packed) || packed <= 0) return null;
  const bits = (shift, width) => Math.floor(packed / 2 ** shift) % 2 ** width;
  return {
    frontWing: bits(0, 2),
    rearWing: bits(2, 2),
    floor: bits(4, 2),
    susp: [bits(6, 2), bits(8, 2), bits(10, 2), bits(12, 2)],
    puncture: [bits(14, 1), bits(15, 1), bits(16, 1), bits(17, 1)].map(Boolean),
  };
};

/** The inverse of unpackDamage (tests, the development injection). */
export const packDamage = (damage) => {
  if (!damage) return 0;
  const lv = (v, max) => Math.max(0, Math.min(max, Math.round(v || 0)));
  const susp = damage.susp || [];
  const punc = damage.puncture || [];
  let out = lv(damage.frontWing, 3) + lv(damage.rearWing, 3) * 4 + lv(damage.floor, 2) * 16;
  for (let k = 0; k < 4; k += 1) out += lv(susp[k], 2) * 2 ** (6 + 2 * k);
  for (let k = 0; k < 4; k += 1) out += (punc[k] ? 1 : 0) * 2 ** (14 + k);
  return out;
};

/**
 * INCIDENTS §3.1 (INC-5; RF-3D-04, RF-SIM-09): the incident fields of the worker trail between two snapshots, as pose
 * fields - `motion` (last reached sample), `yaw` (rad, trail centi-rad, eased by the shortest arc: a spin at 200 °/s
 * turns 50° per 0,25 s snapshot), `surface`, `smoke` {kind, rate} (rate from `skr`: the contract's `sr` is already the
 * trail's road-wheel steer, raceClock.js steerAt; a kind without a rate reads as null and the view uses its default),
 * `damage` (unpackDamage of `dm`) and `limp` (0..1; a value over 1 is read as a percentage). Empty for trails without
 * the contract. Pure.
 */
export const incidentAt = (a, b, f, index) => {
  // A discrete state (impact, smoke, limp, damage or repair) cannot start
  // half a step before its timestamp. Only the yaw is interpolated.
  const near = f >= 1 ? b : a;
  const mo = near.mo && Number.isFinite(near.mo[index]) ? near.mo[index] : a.mo && Number.isFinite(a.mo[index]) ? a.mo[index] : b.mo && Number.isFinite(b.mo[index]) ? b.mo[index] : null;
  if (mo === null) return {};
  const out = { motion: mo };
  const ya = a.yw && Number.isFinite(a.yw[index]) ? a.yw[index] / 100 : null;
  const yb = b.yw && Number.isFinite(b.yw[index]) ? b.yw[index] / 100 : null;
  if (ya !== null && yb !== null) out.yaw = ya + Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya)) * f;
  else if (ya !== null || yb !== null) out.yaw = f < 0.5 ? ya ?? yb : yb ?? ya;
  else out.yaw = 0;
  if (near.sf && Number.isFinite(near.sf[index])) out.surface = near.sf[index];
  const kind = near.sk && Number.isFinite(near.sk[index]) ? near.sk[index] : 0;
  const rate = near.skr && Number.isFinite(near.skr[index]) ? near.skr[index] : null;
  out.smoke = kind ? { kind, rate } : null;
  out.damage = unpackDamage(near.dm?.[index]);
  if (near.lp && Number.isFinite(near.lp[index])) out.limp = near.lp[index] > 1 ? near.lp[index] / 100 : near.lp[index];
  return out;
};

/**
 * The step across a lane's end (the entry fix, 07/12/2026): one of the two snapshots on the road, the other in the
 * lane with its `laneS`. Metres from the lane's start for both - the road snapshot's distance to the entry along the
 * lap (negative), or past the exit (beyond the lane's length) - interpolated at `f`. Returns { inLane, metres } in the
 * lane, { inLane: false, progress } on the road (laps, fractional), null when the step does not cross an end or the
 * trail lacks `laneS` (older trails keep the nearer snapshot).
 */
const laneCrossingAt = (circuit, a, b, f, index) => {
  const pit = circuit.pit;
  if (!pit || !a.pit || !b.pit || a === b) return null;
  const pa = a.pit[index] === 1;
  const pb = b.pit[index] === 1;
  if (pa === pb) return null;
  const inner = pb ? b : a;
  const metresIn = inner.laneS && Number.isFinite(inner.laneS[index]) ? inner.laneS[index] / 10 : null;
  if (metresIn === null) return null;
  const length = circuit.length;
  const along = pitLaneAlong(circuit);
  const total = along[along.length - 1];
  if (pb) {
    // Into the lane: the road snapshot `toEntry` metres before the entry.
    const toEntry = frac(pit.entry - frac(a.p[index])) * length;
    if (toEntry > length / 2) return null;
    // HP-4 capa 2: the engine's first snapshot in the lane already says where the car is (stepRace.js intoLane drives
    // the rest of the step it crossed the entry in), so no estimate of its own.
    const m = -toEntry + (metresIn + toEntry) * f;
    return m >= 0 ? { inLane: true, metres: m } : { inLane: false, progress: a.p[index] + (m + toEntry) / length };
  }
  // Out of it: the road snapshot `past` metres beyond the exit.
  const past = frac(frac(b.p[index]) - pit.exit) * length;
  if (past > length / 2) return null;
  const m = metresIn + (total + past - metresIn) * f;
  return m <= total ? { inLane: true, metres: m } : { inLane: false, progress: b.p[index] - (total + past - m) / length };
};

/** Safety-car spells of a live step race, as race-clock windows (`red` for a red-flag neutralisation). */
export const liveSafetyCarWindows = (mirror) =>
  (mirror.safetyCarSpells || []).map((spell) => ({ from: spell.from, to: spell.to ?? Infinity, virtual: Boolean(spell.virtual), red: Boolean(spell.red) }));

/**
 * HUD-5 (F1M24-GAMEPLAY §1.7 `sc`, SIM-5): the safety car of a live step race at race time `tau`, as the
 * engine places it - `{ phase, s, v, lap, lightsOn }` with `s` the lap share (as yellow.s). From the worker's
 * per-step snapshots when they carry `sc` (eased forward between the two around `tau`, the phase and lights
 * of the nearer one), else the last tick's (`mirror.sc`) if it is within `staleSec` of the pictures. Null when
 * the engine sends none: the view never places a safety car of its own.
 */
export const liveSafetyCarAt = (mirror, tau, staleSec = Infinity) => {
  const shots = (mirror.snapshots || []).filter((shot) => shot.sc !== undefined);
  if (shots.length) {
    const around = bracket(shots, tau);
    if (!around || Math.abs(tau - (around.f < 0.5 ? around.a : around.b).clock) > staleSec) return null;
    const { a, b, f } = around;
    const near = f < 0.5 ? a : b;
    if (!near.sc || !Number.isFinite(near.sc.s)) return null;
    if (!a.sc || !b.sc || !Number.isFinite(a.sc.s) || !Number.isFinite(b.sc.s)) return { ...near.sc, s: frac(near.sc.s) };
    // Forward round the lap (it never reverses), across the line too.
    const ds = frac(b.sc.s - a.sc.s);
    const hasV = Number.isFinite(a.sc.v) && Number.isFinite(b.sc.v);
    const v = hasV ? a.sc.v + (b.sc.v - a.sc.v) * f : near.sc.v;
    // PF-3 (PISTA-FLUIDA; RF-3D-04, RNF-02): cubic Hermite on the engine's speeds at both ends - the tangents ds·2v/(va+vb)
    // so the stretch is still covered exactly - so the drawn speed is continuous across snapshots: linear in between,
    // the speed jumped at every snapshot (up to 380 m/s² drawn at 60 fps).
    let s = a.sc.s + ds * f;
    if (hasV && a.sc.v + b.sc.v > 0) {
      const m0 = (ds * 2 * a.sc.v) / (a.sc.v + b.sc.v);
      const m1 = (ds * 2 * b.sc.v) / (a.sc.v + b.sc.v);
      const f2 = f * f;
      const f3 = f2 * f;
      s = a.sc.s + (f3 - 2 * f2 + f) * m0 + (-2 * f3 + 3 * f2) * ds + (f3 - f2) * m1;
    }
    const out = { ...near.sc, s: frac(s), v };
    // Its acceleration, offset and pit-lane metres eased the same way when both snapshots carry them.
    ["a", "lat", "latV", "laneS"].forEach((key) => {
      if (Number.isFinite(a.sc[key]) && Number.isFinite(b.sc[key])) out[key] = a.sc[key] + (b.sc[key] - a.sc[key]) * f;
      else if (Number.isFinite(a.sc[key]) || Number.isFinite(b.sc[key])) out[key] = Number.isFinite(a.sc[key]) ? a.sc[key] : b.sc[key];
    });
    // Out of the pit lane or into it between the two: its metres along the lane carried on (or back) by the distance
    // driven, so the view moves it from the lane to the road where the lane ends (three/safetyCarView.js scPoseOf)
    // instead of freezing it for half a step and then jumping.
    const laneA = Number.isFinite(a.sc.laneS);
    if (hasV && laneA !== Number.isFinite(b.sc.laneS)) {
      const span = b.clock - a.clock;
      const t = f * span;
      const along = a.sc.v * t + (0.5 * (b.sc.v - a.sc.v) * t * t) / Math.max(1e-9, span);
      const whole = 0.5 * (a.sc.v + b.sc.v) * span;
      out.laneS = laneA ? a.sc.laneS + along : b.sc.laneS - (whole - along);
      out.inPit = true;
      out.laneEdge = true;
    }
    return out;
  }
  const sc = mirror.sc;
  if (!sc || !Number.isFinite(sc.s)) return null;
  if (Number.isFinite(mirror.scClock) && Math.abs(tau - mirror.scClock) > staleSec) return null;
  return { ...sc, s: frac(sc.s) };
};

/** HUD-5 (§1.7 `vsc` {deltaSec[i], ending}, SIM-5): the VSC state of a live step race at `tau`, or null. */
export const liveVscAt = (mirror, tau) => {
  const shots = (mirror.snapshots || []).filter((shot) => shot.vsc !== undefined);
  if (shots.length) {
    const around = bracket(shots, tau);
    if (!around) return null;
    return (around.f < 0.5 ? around.a : around.b).vsc || null;
  }
  return mirror.vsc || null;
};

/** Local yellows (RF-SIM-10) of a live step race still waved at race time `tau`. */
export const liveYellowsAt = (mirror, tau) => (mirror.yellowZones || []).filter((zone) => zone.until === undefined || zone.until === null || zone.until > tau);

/** Offset a pose sideways (positive = right of travel). */
export const offsetPose = lateral;

// ------------------------------------------------------------ continuity (GS-01)

/**
 * GS-01 (F1M24-CHINA §2.1; RF-SIM-01, RF-3D-03, RNF-02, RNF-05): what the pictures are doing with the race
 * clock. `live` = the clock runs forward with the race; `replay` = a replay is on air, drawn from its own
 * clock (the race clock is held); `seek` = an explicit jump (next event, one lap, to the flag) - the only
 * time a car may teleport. The capture of China 2013 had a 205 m jump and the clock going back 10 s that
 * could not be told apart from a replay: with the mode on every frame it can.
 */
export const CLOCK_MODES = ["live", "replay", "seek"];

/** The clock's mode this frame. */
export const clockModeOf = ({ replay = false, seeking = false } = {}) => (seeking ? "seek" : replay ? "replay" : "live");

/**
 * The live race clock one frame on: `dt` real seconds at `rate`, never past what the engine has computed
 * (`limit`, the source's), and never back (RNF-05: τ is monotone in `live`; a held engine holds it).
 */
export const nextLiveTau = (tau, dt, rate, limit = (value) => value) => Math.max(tau, limit(tau + Math.max(0, dt) * Math.max(0, rate)));

/**
 * The most a car may move between two frames `dt` race seconds apart at `speed` m/s:
 * `speed·dt·k + marginM` (live-view.json continuity).
 */
export const continuityLimit = (speed, dt, config) => Math.max(0, speed) * Math.max(0, dt) * config.k + config.marginM;

const onRoad = (pose) => pose && Number.isFinite(pose.progress) && !pose.inPit && !pose.garage && !pose.parked && !pose.onGrid;

/**
 * How far a car moved from `prev` to `next`, in metres: along the lap on the road (progress in laps ×
 * the lap's length), straight-line otherwise (pit lane, garage, grid, parking).
 */
export const movedMetres = (prev, next, circuit) => {
  if (onRoad(prev) && onRoad(next)) return (next.progress - prev.progress) * circuit.length;
  // PISTA-FLUIDA PF-2 r3: between the lane and the road, where each is drawn - a road pose on its racing line
  // (three/racingLine.js onRacingLine), not its centreline pose: 5,4 m apart at Melbourne's pit exit, read as a jump,
  // held back one frame and let go the next (2,6 m in one frame on every out-lap in the app).
  const a = drawnAt(prev, circuit);
  const b = drawnAt(next, circuit);
  return Math.hypot((b.x ?? 0) - (a.x ?? 0), (b.y ?? 0) - (a.y ?? 0));
};
/** Where a pose is drawn: on the road, on its racing line; anywhere else, as it is. */
const drawnAt = (pose, circuit) => (onRoad(pose) && circuit ? onRacingLine(circuit, pose) : pose);

/**
 * GS-01: the view's continuity guard. In `live`, a car drawn at τ never moves more than
 * `continuityLimit(v, Δτ)` from where it was drawn at the previous τ: a jump in the engine's trail (a lap
 * crossing that arrives late, a parked car set 10 m aside, a pit-lane joint) is drawn as a catch-up at the
 * limit, never as a teleport; the speed is the engine's (`pose.v`) or, without one (quick replay), the lap's
 * mean speed × `fallbackSpeedFactor`. In `seek` the guard takes the new pose as it is and starts again; in
 * `replay` it lets the pose through and keeps its memory (the race clock is held, so the live picture comes
 * back where it was). Only poses at the frame's τ are guarded (`frame(tau, mode)` first): the replay buffer
 * samples other instants and gets the engine's own pose. Counts what it had to correct (`stats`), so a test
 * or the telemetry can tell a correction from a replay. Reads only; it never touches the engine (RNF-05).
 */
export const createContinuity = ({ circuit, lapRef = 90, config }) => {
  const memory = new Map();
  const stats = { frames: 0, corrected: 0, seeks: 0, tauBack: 0, maxExcessM: 0 };
  let frameTau = null;
  let frameMode = "live";
  let lastTau = null;
  const fallbackSpeed = (circuit.length / Math.max(1, lapRef)) * config.fallbackSpeedFactor;
  const speedOf = (pose) => (Number.isFinite(pose?.v) ? pose.v : fallbackSpeed);
  const guard = {
    stats,
    get mode() {
      return frameMode;
    },
    /** Start a frame at race time `tau` in `mode` (CLOCK_MODES). */
    frame: (tau, mode = "live") => {
      if (!config.enabled) return;
      frameMode = mode;
      if (mode === "seek") {
        memory.clear();
        stats.seeks += 1;
      } else if (mode === "live" && lastTau !== null && tau < lastTau) stats.tauBack += 1;
      if (mode === "live" && tau !== frameTau) stats.frames += 1;
      frameTau = tau;
      if (mode !== "replay") lastTau = tau;
    },
    /** The pose to draw for `car` at `tau`, from the engine's `raw` pose. */
    pose: (car, tau, raw) => {
      if (!config.enabled || !raw || tau !== frameTau || frameMode === "replay") return raw;
      const prev = memory.get(car.id);
      if (frameMode === "seek" || !prev || tau < prev.tau) {
        memory.set(car.id, { tau, pose: raw });
        return raw;
      }
      if (tau === prev.tau) return prev.pose;
      const dt = tau - prev.tau;
      const allowed = continuityLimit(Math.max(speedOf(raw), speedOf(prev.pose)), dt, config);
      const moved = movedMetres(prev.pose, raw, circuit);
      let shown = raw;
      if (Math.abs(moved) > allowed + 1e-9) {
        stats.corrected += 1;
        stats.maxExcessM = Math.max(stats.maxExcessM, Math.abs(moved) - allowed);
        if (onRoad(prev.pose) && onRoad(raw)) {
          const progress = prev.pose.progress + (Math.sign(moved) * allowed) / circuit.length;
          const lat = Number.isFinite(raw.lateral) ? raw.lateral : 0;
          shown = { ...raw, ...lateral(poseAt(circuit, frac(progress)), lat), progress, continuity: "catchUp" };
        } else {
          // Between the lane and the road: eased where they are drawn, handed back without the line's offset (the view
          // adds it again).
          const share = allowed / Math.max(1e-9, Math.abs(moved));
          const a = drawnAt(prev.pose, circuit);
          const b = drawnAt(raw, circuit);
          shown = { ...raw, x: a.x + (b.x - a.x) * share - (b.x - raw.x), y: a.y + (b.y - a.y) * share - (b.y - raw.y), continuity: "catchUp" };
        }
      }
      memory.set(car.id, { tau, pose: shown });
      return shown;
    },
    /** Forget everything (a new race). */
    reset: () => {
      memory.clear();
      frameTau = null;
      lastTau = null;
    },
  };
  return guard;
};
