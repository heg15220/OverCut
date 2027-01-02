/**
 * The race engine behind the live view (SRS 4: "el motor corre en un Web Worker"),
 * as a pure message handler: `raceWorker.js` wraps it in a real Worker, `raceClient.js`
 * runs it in-thread where there is none (jest, SSR) - the same code either way, so the
 * race is the same either way (RF-SIM-15, RNF-05).
 *
 * The full step state - typed arrays and the seeded RNG streams, which are closures and
 * would not survive postMessage - lives only here. The view gets:
 *
 *   - `created`  once: the race as plain data (toRaceState, no history yet), the
 *                orders the era allows (rules.commandsFor) and the step size;
 *   - `tick`     after every step/next/lap/command: a compact patch - the race clock,
 *                where every car is (sim.snapshot, and a compact trail of every step
 *                since the last tick for the view to draw between), each car's changing fields, the
 *                line crossings, events, duels and radio since the last tick (events stamped
 *                with the race time they reached the view, `at`), the safety-car spells
 *                (`red: true` for a red-flag neutralisation) and the local yellows;
 *   - `finished` at the flag: the full toRaceState for career.completeRace, plus the
 *                order log (every command with the race time it was applied at), so the
 *                same seed and log replay the race byte for byte (RNF-05).
 *
 * Messages in (all carry an optional `id`, echoed back):
 *   { type: "create", args }                  args as race.js createRace (career.weekendRaceArgs)
 *   { type: "step", seconds }                 RF-CMD-04: the view asks dt × speed of race time
 *   { type: "next", types? }                  RF-CMD-04: run to the next relevant event
 *   { type: "lap" }                           run until the leader starts a new lap
 *   { type: "command", name, args }           RF-CMD-01/02: one of COMMANDS (setBoost only where commandsFor(rules, car)
 *                                             offers the car a boost level: HUD-PIT HP-0, refused otherwise)
 *   { type: "finish" }                        run to the flag (headless, RNF-01)
 *   { type: "state" }                         the full toRaceState now
 *   { type: "dispose" }
 */

import {
  cancelPit, createStepRace, delayStop, requestPit, skipStop, runStepToFinish, setBoost, setDefence, setErs, setMix, setMode, setOvertakeRisk, setTactics, followPace, setTeamOrder, snapshot, stepFor, stepOnce,
  stepToNextEvent, toRaceState, weatherNow,
} from "../sim";
import { pitClockOf, setAuto, stopPlanOf } from "../sim/stepRace";
import { packDamage } from "../sim/crash";
import { commandsFor, rulesOf, setPenaltyHold, setStrategy } from "../race";
import { deployNeutralisation } from "../sim/safetyCar";

/**
 * RF-CMD-01/02: the orders the view may send, by name (the sim setters). HUD-PIT HP-0 (§7): `setBoost` (RF-CMD-01,
 * engine/turboBoost.js), checked by `ORDER_GUARDS` before it reaches the sim.
 */
export const COMMANDS = { setStrategy, setMode, setMix, setErs, setBoost, setAuto, requestPit, cancelPit, delayStop, skipStop, setPenaltyHold, setTeamOrder, setDefence, setOvertakeRisk, setTactics, followPace };

/**
 * PF-3 (docs/manager/PISTA-FLUIDA.md), development builds only: bring out a safety car (or the VSC) now, as race.js does
 * for an accident, to check its motion in the running app (window.__ocRaceCommand("devSafetyCar") in LiveRace.js).
 * Logged like any order, so the session still replays (RNF-05); never in a production build.
 */
if (process.env.NODE_ENV !== "production") {
  COMMANDS.devSafetyCar = (state, virtual = false) => {
    const sim = state._sim;
    if (!sim || state.safetyCar || state.finished) return;
    deployNeutralisation(state, { virtual: Boolean(virtual), reason: "accident", share: 0.5, corner: null, rules: sim.rules, lap: sim.leaderLap });
    state.events.push({ type: virtual ? "vsc" : "sc", lap: sim.leaderLap, dev: true });
  };
}

/**
 * HUD-PIT HP-0 (§7): orders refused before they reach the sim (no log entry, no step: the race is untouched) - the
 * reason, or null to let it through. `setBoost` only for a car commandsFor(rules, car) gives boost levels to (a turbo
 * in 1977-1988), and only one of those levels.
 */
const ORDER_GUARDS = {
  setBoost: (state, [carId, level]) => {
    const car = state.cars.find((entry) => entry.id === carId);
    if (!car) return `no car ${carId}`;
    const levels = commandsFor(rulesOf(state.era, state.year), car).boost || [];
    if (!levels.length) return `no boost for ${carId} in ${state.year}`;
    if (!levels.includes(level)) return `boost level ${level} not offered`;
    return null;
  },
};

/**
 * HUD-PIT HP-0 (§7): the trail keys the contract adds (soc, dk, hk, drsEligible, aeroAvailable, laneS, stopT,
 * stopTotal). Each goes only where it can have a value - the energy keys in a season with an energy system, the
 * wing flags in their seasons, the pit keys while a car is in the lane - so the message per step grows ≤ 10 %
 * (§7 test 6). Missing reads as null (raceClock.js).
 */
export const HP0_TRAIL_KEYS = ["soc", "dk", "hk", "drsEligible", "aeroAvailable", "laneS", "stopT", "stopTotal"];

/**
 * INC-1 (INCIDENTS §3.1): the trail keys of the incidents - yaw (centi-rad), motion, surface, smoke kind and rate
 * (`skr`: `sr` is already the steering's road-wheel angle, see INCIDENTS §8), damage packed (crash.js packDamage) and
 * limp (×100). Sent only while some car has one of them away from its default (all NORMAL, no smoke, no damage), so a
 * clean race's message does not grow.
 */
export const INC_TRAIL_KEYS = ["yw", "mo", "sf", "sk", "skr", "dm", "lp"];

/** Events "saltar al siguiente evento" stops at (RF-CMD-04): passes, stops, incidents, flags. */
export const NEXT_EVENT_TYPES = ["pass", "pit", "dnf", "sc", "vsc", "sc-in", "rain", "lead", "contact", "mistake", "flag", "yellow", "red", "restart", "penalty", "penalty-warning", "black-flag", "swap"];

/** Car fields the view keeps on its side; history goes as new line crossings only. */
const carPatch = (car) => {
  const { history, ...rest } = car;
  return rest;
};

/** A deep copy of plain race data (no closures reach here: toRaceState strips them). */
const plain = (value) => JSON.parse(JSON.stringify(value));

/**
 * The snapshot's fields that hang on the array itself (snapshot.start, sc, vsc, debris, weather, spray: F1M24-GAMEPLAY
 * §1.7, F1M24-CHINA §1.5): JSON drops an array's own non-index keys, so they are copied back after `plain`. The
 * structured clone of postMessage keeps them.
 */
const plainSnapshot = (cars) => {
  const out = plain(cars);
  Object.keys(cars).forEach((key) => {
    if (!/^\d+$/.test(key) && cars[key] !== undefined) out[key] = plain(cars[key]);
  });
  return out;
};

export const createRaceSession = () => {
  let state = null;
  let sent = null; // what the view already has: counts of events, radio, history per car
  let log = [];

  /** Where every car is now, compactly: one entry of the view's interpolation trail. */
  const shot = () => {
    const cars = snapshot(state);
    const out = {
      clock: state.clock,
      p: cars.map((car) => car.progress),
      // SIM-C4 (F1M24-CHINA AUD-C9, §1.6): the weave behind the safety car is the view's only (snapshot[i].weave, m):
      // the line the view draws is the engine's lateral plus it; the simulation's own line does not move.
      l: cars.map((car) => (car.lateral ?? 0) + (car.weave || 0)),
      pit: cars.map((car) => (car.inPit ? 1 : 0)),
      duel: cars.map((car) => car.duel),
      // WP9 (SIM-FISICA §3.7-3.9): speed on the road (m/s), the pit-lane phase and stop stage, an error being paid.
      v: cars.map((car) => Math.round((car.v ?? 0) * 100) / 100),
      ph: cars.map((car) => (car.pit ? car.pit.phase : null)),
      st: cars.map((car) => (car.pit && car.pit.stage ? car.pit.stage : null)),
      inc: cars.map((car) => car.incident || null),
      // RF-SIM-01 / RF-SIM-02 (engine/sim/powertrain.js): gear, rpm, throttle and brake (0..100), g ×100, pitch and roll (deg ×100).
      g: cars.map((car) => car.gear ?? 0),
      rpm: cars.map((car) => car.rpm ?? 0),
      th: cars.map((car) => Math.round((car.throttle ?? 0) * 100)),
      br: cars.map((car) => Math.round((car.brake ?? 0) * 100)),
      lon: cars.map((car) => Math.round((car.lonG ?? 0) * 100)),
      lat: cars.map((car) => Math.round((car.latG ?? 0) * 100)),
      pi: cars.map((car) => Math.round((car.pitch ?? 0) * 100)),
      ro: cars.map((car) => Math.round((car.roll ?? 0) * 100)),
      // RF-SIM-08 / RF-SIM-05 (engine/sim/aero.js): rear and front flap opening (0..100), read by raceClock.js wingsAt.
      wo: cars.map((car) => Math.round((car.wingOpen ?? 0) * 100)),
      fwo: cars.map((car) => Math.round((car.frontWingOpen ?? 0) * 100)),
      // VIEW-19 (RF-SIM-05; three/lighting/carLights.js harvestingOf): 1 while the energy store harvests now
      // (snapshot energy.harvestKw > 0), for the hybrid-era rain light; 0 without an energy system.
      hv: cars.map((car) => (car.energy && car.energy.harvestKw > 0 ? 1 : 0)),
      // RF-SIM-01 / RF-3D-05 (engine/sim/steering.js): road-wheel and steering-wheel angle (mrad, + = right), null
      // where the engine gives none (pit lane, retired), read by raceClock.js steerAt.
      sr: cars.map((car) => (Number.isFinite(car.steerRoad) ? Math.round(car.steerRoad * 1000) : null)),
      sw: cars.map((car) => (Number.isFinite(car.steerWheel) ? Math.round(car.steerWheel * 1000) : null)),
    };
    // HUD-PIT HP-0 (§7; RF-SIM-05): the store's charge (share ×1000), its own deploy power and the harvest (kW,
    // rounded): what the battery gauge fills and empties with between ticks. Null for a car without the system.
    const energy = state._sim.ers ? cars.map((car) => car.energy) : null;
    if (energy && energy.some(Boolean)) {
      out.soc = energy.map((e) => (e ? Math.round(e.share * 1000) : null));
      out.dk = energy.map((e) => (e ? Math.round(e.storeDeployKw) : null));
      out.hk = energy.map((e) => (e ? Math.round(e.harvestKw) : null));
    }
    // HUD-PIT HP-0 (§7; RF-SIM-08, SRS §6.2): may the wing open now (snapshot drsEligible / aeroAvailable, 0/1).
    const aero = state._sim.aero;
    if (aero && aero.active) out.aeroAvailable = cars.map((car) => car.aeroAvailable);
    else if (aero && aero.drs) out.drsEligible = cars.map((car) => car.drsEligible);
    // RF-SIM-10: who is shown the blue flag (snapshot blueFlag), only while somebody is.
    if (cars.some((car) => car.blueFlag)) out.bf = cars.map((car) => (car.blueFlag ? 1 : 0));
    // INC-1 (INCIDENTS §3.1): the incident keys, only while some car has one (INC_TRAIL_KEYS).
    if (state._sim.crash && cars.some((car) => car.motion || car.surface || (car.smoke && car.smoke.kind) || (car.damage && car.damage.states) || car.limp < 1)) {
      out.yw = cars.map((car) => Math.round((car.yaw || 0) * 100));
      out.mo = cars.map((car) => car.motion || 0);
      out.sf = cars.map((car) => car.surface || 0);
      out.sk = cars.map((car) => (car.smoke ? car.smoke.kind : 0));
      out.skr = cars.map((car) => (car.smoke ? car.smoke.rate : 0));
      out.dm = cars.map((car) => (car.damage && car.damage.states ? packDamage(car.damage.states) : 0));
      out.lp = cars.map((car) => Math.round((car.limp ?? 1) * 100));
    }
    // PF-3 (RF-3D-04, RNF-02): the safety car in every step's shot (snapshot.sc, null once it is gone), so the view
    // eases it step by step (raceClock.liveSafetyCarAt); before, only the tick carried it and the drawn car stood
    // still for a tick and then jumped 6-20 m. Only once a neutralisation has been out (no key in a green race).
    if (cars.sc || (state.safetyCarSpells && state.safetyCarSpells.length)) out.sc = cars.sc || null;
    // HUD-PIT HP-0 (§7; RF-SIM-12): metres along the pit lane (×10) and the stop's clock (ms) while it stands.
    if (cars.some((car) => car.inPit)) {
      const clocks = cars.map((car, i) => pitClockOf(state, i));
      out.laneS = clocks.map((c) => (c.laneS === null ? null : Math.round(c.laneS * 10)));
      out.stopT = clocks.map((c) => (c.stopT === null ? null : Math.round(c.stopT * 1000)));
      out.stopTotal = clocks.map((c) => (c.stopTotal === null ? null : Math.round(c.stopTotal * 1000)));
    }
    return out;
  };

  const tick = (trail = []) => {
    const at = Math.round(state.clock * 1000) / 1000;
    // A worker tick can span several physics samples. Replay and the HUD
    // must use the impact sample, even at accelerated playback speeds.
    const events = state.events.slice(sent.events).map((event) => {
      const incident = event.confirmed || event.type === "impact" || event.type === "partDamage" || event.type === "partLost";
      return { ...event, at: incident && Number.isFinite(event.t) ? event.t : at };
    });
    const radio = state.radio.slice(sent.radio).map((message) => ({ ...message, at }));
    const duels = (state.duels || []).slice(sent.duels).map((duel) => ({ ...duel, at }));
    sent.duels = (state.duels || []).length;
    sent.events = state.events.length;
    sent.radio = state.radio.length;
    const now = snapshot(state);
    const cars = state.cars.map((car, index) => {
      const patch = carPatch(car);
      const history = car.history.slice(sent.history[index]);
      sent.history[index] = car.history.length;
      // RF-SIM-04 / RF-SIM-05: the fuel on board and the energy store right now, for the pit wall.
      const out = { ...patch, fuelLive: now[index].fuel || null, energyLive: now[index].energy || null, newHistory: history };
      if (car.isUser) out.pitCommitted = Boolean(state._sim.pitCall[index] || state._sim.inPit[index]);
      // HUD-PIT HP-0 (§7; RF-SIM-12): the stop's plan once per stop (stopPlanOf: stages, wheels, mistake, events), and
      // null once when the car is out of the lane again; the mirror keeps the last one sent (raceClient applyTick).
      const plan = state._sim.lane && state._sim.inPit[index] !== 0 ? state._sim.lane.cars.plan[index] : null;
      if (plan !== sent.plans[index]) {
        out.stopPlan = plan ? stopPlanOf(state, index) : null;
        sent.plans[index] = plan;
      }
      return out;
    });
    const message = plain({
      type: "tick",
      clock: state.clock,
      lap: state.lap,
      finished: Boolean(state.finished),
      safetyCar: state.safetyCar || null,
      safetyCarSpells: state.safetyCarSpells || [],
      yellowZones: state.yellowZones || [],
      fastestLap: state.fastestLap || null,
      teamOrders: state.teamOrders || {},
      teamSwaps: state.teamSwaps || {},
      restartLap: state.restartLap || 0,
      snapshot: now,
      // RF-SIM-11: the weather now for the rain visuals and the sound agent's rain ambience.
      weather: weatherNow(state),
      trail: trail.length && trail[trail.length - 1].clock === state.clock ? trail : [...trail, shot()],
      cars,
      events,
      radio,
      duels,
    });
    message.snapshot = plainSnapshot(now);
    return message;
  };

  const finished = () => ({ type: "finished", state: plain(toRaceState(state)), commands: log.slice() });

  const handlers = {
    create: ({ args }) => {
      state = createStepRace(args);
      log = [];
      const race = plain(toRaceState(state));
      sent = { duels: 0, events: state.events.length, radio: state.radio.length, history: state.cars.map((car) => car.history.length), plans: state.cars.map(() => null) };
      const rules = rulesOf(state.era, state.year);
      return { type: "created", state: race, commands: commandsFor(rules), dt: state._sim.dt, view: tick() };
    },
    // In pieces of one step, so the view gets every step's positions to draw between
    // (stepFor adds the pieces up exactly as it would the whole).
    step: ({ seconds }) => {
      const sim = state._sim;
      const trail = [];
      let left = seconds > 0 ? seconds : 0;
      while (left > 1e-12 && !state.finished) {
        const piece = Math.min(sim.dt, left);
        const before = sim.steps;
        stepFor(state, piece);
        left -= piece;
        if (sim.steps !== before) trail.push(shot());
      }
      return tick(trail);
    },
    next: ({ types }) => {
      stepToNextEvent(state, types && types.length ? types : NEXT_EVENT_TYPES);
      return tick();
    },
    lap: () => {
      const from = state.lap;
      const sim = state._sim;
      while (!state.finished && state.lap === from) stepOnce(state);
      sim.requested = sim.steps * sim.dt;
      return tick();
    },
    command: ({ name, args = [] }) => {
      const fn = COMMANDS[name];
      if (!fn) throw new Error(`unknown race command: ${name}`);
      const refused = ORDER_GUARDS[name] ? ORDER_GUARDS[name](state, args) : null;
      if (refused) throw new Error(`refused race command ${name}: ${refused}`);
      fn(state, ...args);
      log.push({ clock: state.clock, name, args });
      return tick();
    },
    finish: () => {
      runStepToFinish(state);
      return { ...finished(), view: tick() };
    },
    state: () => ({ type: "state", state: plain(toRaceState(state)) }),
    dispose: () => {
      state = null;
      sent = null;
      return { type: "disposed" };
    },
  };

  /** One message in, one reply out (both structured-clone safe). */
  const handle = (message) => {
    const { id, type } = message || {};
    try {
      const fn = handlers[type];
      if (!fn) throw new Error(`unknown race message: ${type}`);
      if (type !== "create" && type !== "dispose" && !state) throw new Error("no race: send create first");
      const reply = fn(message);
      // At the flag the view is told once, with the full state for the career.
      if (reply.type === "tick" && state && state.finished && !sent.flagged) {
        sent.flagged = true;
        return { id, ...reply, final: finished() };
      }
      if (reply.type === "finished") sent.flagged = true;
      return { id, ...reply };
    } catch (error) {
      return { id, type: "error", message: String(error && error.message ? error.message : error) };
    }
  };

  return { handle, peek: () => state };
};
