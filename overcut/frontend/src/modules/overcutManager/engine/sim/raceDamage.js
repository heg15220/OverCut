/**
 * INC-2 of docs/manager/INCIDENTS.md (§4.3; RF-DEV-08, RF-SIM-09, RF-SIM-10, RF-SIM-12, RF-SIM-15, RNF-05, RNF-07): the
 * damage of every car's parts during a step race.
 *
 * `car.parts` = { frontWing, rearWing, floor, sidepod: 0-3, susp: [fl, fr, rl, rr] 0-2, tyre: [fl, fr, rl, rr] 0-3 }
 * (0 perfect, 1 light, 2 heavy, 3 lost; a suspension 1 bent, 2 broken; a tyre 3 punctured), from
 *
 *   - the touches of the duels and of the first corner (race-reliability.json contact, the quick mode's draws): a wing
 *     outcome is the car's front-wing loss (car.damage, s a lap) as a state; a puncture and a broken suspension hit
 *     the wheel the pair's geometry gives (crash.js pairGeometry: nose against tail, wheel against wheel);
 *   - the barrier (crash.js impact): the part that touches from the angle of the hit in the car's frame, the state
 *     from its severity (race-damage.json wall).
 *
 * The quick mode's ledgers stay the ones the race reads (race.js read only): the front wing's loss is car.damage (the
 * pit wall changes the nose at a stop, pitStop.js stage `wing`), a puncture is car.puncture, the floor car.floorDamage.
 * What only the step race has - a bent suspension, a damaged sidepod - costs `extraLossOf` a lap on the step budget.
 * Pure helpers here; stepRace.js calls them and draws (a bent suspension breaking, a puncture driven on) on the crash
 * stream only (RNF-05).
 */

import DAMAGE from "../../data/balance/race-damage.json";

export const RACE_DAMAGE = DAMAGE;
export const WHEELS = Object.freeze(["fl", "fr", "rl", "rr"]);
const DEG = Math.PI / 180;

/** A car's parts at the start of a race: all perfect. */
export const freshParts = () => ({ frontWing: 0, rearWing: 0, floor: 0, sidepod: 0, susp: [0, 0, 0, 0], tyre: [0, 0, 0, 0] });

/** The front wing's state for a loss of `loss` s a lap (race-damage.json wing). */
export const wingStateOf = (loss, data = DAMAGE) => (!(loss > 0) ? 0 : loss <= data.wing.lightUpTo ? 1 : loss <= data.wing.heavyUpTo ? 2 : 3);

/** The floor's state for a loss of `loss` s a lap (race-damage.json floor). */
export const floorStateOf = (loss, data = DAMAGE) => (!(loss > 0) ? 0 : loss <= data.floor.lightUpTo ? 1 : 2);

/** The wheel index (WHEELS) of the front or rear axle on the right or left. */
export const wheelOf = (front, right) => (front ? 0 : 2) + (right ? 1 : 0);

/** The state reached by a severity against ascending thresholds (0 below the first). */
export const stateBy = (severity, thresholds) => {
  let state = 0;
  for (let k = 0; k < thresholds.length; k += 1) if (severity >= thresholds[k]) state = k + 1;
  return state;
};

/**
 * Which part of a car hits a barrier on side `side` (+1 the barrier is to the right of the road) with the car's yaw
 * `yaw` (rad against the road, + nose right): the direction of the hit in the car's frame - ahead within frontDeg is
 * the nose, behind within frontDeg the gearbox, otherwise the side (right or left of the car, front or rear axle).
 */
export const wallHitOf = (yaw, side, data = DAMAGE) => {
  // The hit's direction in the car's frame: forward component side·sin(yaw), rightward side·cos(yaw).
  const fwd = side * Math.sin(yaw);
  const right = side * Math.cos(yaw);
  const angle = Math.atan2(right, fwd);
  const front = data.wall.frontDeg * DEG;
  if (Math.abs(angle) <= front) return { area: "front", right: right >= 0, front: true };
  if (Math.abs(angle) >= Math.PI - front) return { area: "rear", right: right >= 0, front: false };
  return { area: "side", right: right >= 0, front: fwd >= 0 };
};

/**
 * The parts a barrier hit of `severity` on `hit` (wallHitOf) damages: [{ part, wheel?, state }], each only if it
 * makes the part worse. `running`: the car still races (its suspension at most maxSuspRunning, data.wall).
 */
export const wallDamage = (parts, hit, severity, running, data = DAMAGE) => {
  const W = data.wall;
  const out = [];
  const worse = (part, state, wheel = -1) => {
    if (state <= 0) return;
    const now = wheel >= 0 ? parts[part][wheel] : parts[part];
    if (state > now) out.push(wheel >= 0 ? { part, wheel, state } : { part, state });
  };
  const susp = (wheel) => worse("susp", Math.min(stateBy(severity, W.suspThresholds), running ? W.maxSuspRunning : 2), wheel);
  if (hit.area === "front") {
    worse("frontWing", stateBy(severity, W.wingThresholds));
    susp(wheelOf(true, hit.right));
  } else if (hit.area === "rear") {
    worse("rearWing", stateBy(severity, W.wingThresholds));
    susp(wheelOf(false, hit.right));
  } else {
    susp(wheelOf(hit.front, hit.right));
    worse("sidepod", stateBy(severity, W.sidepodThresholds));
  }
  return out;
};

/**
 * The wheel a touch hits on the victim: nose against tail, the car in front its rear wheel and the car behind its
 * front wheel, on the side of the other car's centre; wheel against wheel, the side facing the other car, the front
 * axle for the car behind and the rear for the one in front.
 */
export const touchWheelOf = ({ victimInFront, otherToRight }) => wheelOf(!victimInFront, otherToRight);

/** The seconds a lap the step race adds for the parts the quick mode does not know (bent suspension, sidepod). */
export const extraLossOf = (parts, data = DAMAGE) => {
  if (!parts) return 0;
  let loss = data.wall.sidepodLossSec[parts.sidepod] || 0;
  parts.susp.forEach((state) => {
    if (state === 1) loss += data.suspension.bentLossSec;
  });
  return loss;
};

/** Is any part of `parts` damaged? */
export const anyDamage = (parts) => Boolean(parts) && (parts.frontWing > 0 || parts.rearWing > 0 || parts.floor > 0 || parts.sidepod > 0 || parts.susp.some((s) => s > 0) || parts.tyre.some((t) => t > 0));

/** The development part (RF-DEV-08) and its state name for a race part and state (race-damage.json career), or null. */
export const careerDamageOf = (part, state, data = DAMAGE) => {
  const name = data.career.parts[part];
  const states = data.career.states[part];
  if (!name || !states || !(state > 0)) return null;
  return { part: name, severity: states[Math.min(states.length - 1, state)] };
};
