/**
 * RF-SIM-03/11/12/13. The pit wall's counterfactual races. The caller supplies
 * race.js physics. No stream, future tyre state or actual future water here.
 * Lap N means the instant BEFORE stopping at the end of N. In the step engine
 * the in-progress lap's wear is already booked, including fuel and temperature.
 */
import strategy from "../data/balance/race-strategy.json";

import { firstGridChange, gridWeatherPlans, weatherChanges } from "./gridWeather";

const W = strategy.window;
// Expected time behind a train on tracks with very few passing opportunities.
// Only used outside the horizon where actual rejoin gaps are available.
export const trafficAllowance = (profile) =>
  W.trafficLaps * W.positionValueSec * Math.max(0, 1 - (profile?.overtaking ?? 1) / W.passingFloor);
const wet = (c) => c === "inter" || c === "wet";
const clip = (n, limit) => Math.min(limit, Math.max(-limit, n));
const key = (plan) => plan.stops.join(",") + "|" + plan.compounds.join(",");

export function validSequence(plan, rules, earliest, laps, fitted, used, mandatory) {
  const { stops, compounds } = plan || {};
  if (!Array.isArray(stops) || !Array.isArray(compounds) || stops.length + 1 !== compounds.length || compounds[0] !== fitted) return false;
  if (stops.some((lap, i) => !Number.isInteger(lap) || lap < earliest || lap >= laps || (i && lap <= stops[i - 1]))) return false;
  if (compounds.some((c, i) => !rules.tyres.compounds.includes(c) && !wet(c))) return false;
  if (!rules.tyres.changesInRace && compounds.some((c, i) => i && !wet(c) && !wet(compounds[i - 1]) && c !== compounds[i - 1])) return false;
  return compounds.some(wet) || used.some(wet) || new Set([...used, ...compounds]).size >= mandatory;
}

// Time relative to our car, positive behind. Use physical progress instead of
// stale lap times across the line. Fold lapped cars only for traffic, not rank.
function fieldOf(state, car, lap, progress) {
  if (!lap) return [];
  const base = state.race.baseLap;
  const at = (c, i) => progress?.[c.id] ?? state._sim?.P?.[i];
  const here = at(car, state.cars.indexOf(car));
  const result = [];
  state.cars.forEach((other, i) => {
    if (other.id === car.id || other.status !== "running" || state._sim?.inPit?.[i] || other.stopPlan) return;
    const there = at(other, i);
    const gap = Number.isFinite(here) && Number.isFinite(there) ? (here - there) * base : other.time - car.time;
    const pace = (c) => c.expected ?? c.lastLap ?? base;
    result.push({ car: other, gap, drift: clip(pace(other) - pace(car), W.paceCapSec),
      box: other.lastPitLap === lap ? null : other.pitRequest ? lap : other.plan?.stops.find((v) => v >= lap) });
  });
  return result.sort((a, b) => a.gap - b.gap);
}

function rejoin(field, car, base, delay, stop, lane, service) {
  let queue = 0;
  let gap = Infinity;
  let position = 1;
  let ahead = null;
  let train = 0;
  for (const rival of field) {
    const arrival = rival.gap + rival.drift * delay;
    if (rival.car.teamId === car.teamId && rival.box === stop && arrival <= 0) queue = Math.max(queue, service + arrival);
  }
  for (const rival of field) {
    const otherLoss = rival.box && rival.box <= stop ? lane + service : 0;
    const difference = lane + service + queue - (rival.gap + rival.drift * delay + otherLoss);
    if (difference > 0) position++;
    const interval = ((difference % base) + base) % base;
    if (interval < W.trainGapSec) train++;
    if (interval < gap) {
      ahead = rival;
      gap = interval;
    }
  }
  return { position, gap, ahead, train, queue };
}

export function simulateWindow(state, car, options, model) {
  const { lap, grid = false, ai = false, progress, firstCompound, fuelLocked, earliest = Math.max(1, lap) } = options;
  const { rules, tyreForWetness, tyreLifeUsed, dryCompoundFor } = model;
  const { laps, race, weather, safetyCar } = state;
  const dry = rules.tyres.compounds;
  const wetness = options.wetness ?? state.weatherNow?.wetness ?? weather?.wetness?.[lap] ?? 0;
  const trackTemp = state.weatherNow?.trackTemp ?? state.trackTemp ?? 30;
  const evolution = state.weatherNow?.rubber ?? state.evolution ?? 0;
  const now = { ...state, weather: { air: [model.airOf(state, lap)] }, trackTemp, evolution };
  // RF-HQ-02: rivals plan on their own service, the player on the team's weather centre.
  const expected = car.isUser ? weather?.outlook : weather?.rivalOutlook ?? weather?.outlook;
  const water = (n) => n <= lap + 1 ? wetness : expected?.[n] ?? wetness;
  const mandatory = state.sprint || wetness >= 0.2 || weather?.wetness?.slice(0, lap + 1).some((n) => n >= 0.2) ? 0 : rules.tyres.mandatoryDryCompounds;
  const used = grid ? [] : car.compoundsUsed || [];
  const mode = model.modes.includes(options.mode) ? options.mode : car.mode;
  const paceWear = model.modeEffect(mode).wear;
  const field = fieldOf(state, car, lap, progress);
  const ahead = field.filter((f) => f.gap < 0).pop();
  const gridSC = grid && safetyCar?.wetStart ? state.wetStart?.laps ?? 0 : 0;
  const laneAt = (n) => model.pitLaneLoss(state, n === lap || (gridSC && n <= gridSC) ? safetyCar : null);
  const serviceFor = (refuel, tyres = rules.tyres.changesInRace) => model.stationaryTime({ era: rules, crew: car.crew, refuel: rules.refuelling ? refuel : 0,
    fuelOnly: !tyres, kgPerLap: state.fuelSpec?.kgPerLap });
  const loss = laneAt(lap) + serviceFor(laps - lap);
  const path = (driver, n, gap, world) => {
    const sc = n === lap + 1 || n <= gridSC ? safetyCar : null;
    const rain = water(n);
    driver.gapAhead = gap;
    model.restoreKers(rules, driver);
    const budget = model.lapBudget(world, driver, { lap: n, wetness: rain, sc, rules });
    model.endLapWear(world, driver, budget, { lap: n, wetness: rain, sc, rules });
    world.evolution = model.nextRubber(world.evolution, rain, laps);
    return sc ? race.baseLap : budget.expected + budget.wake;
  };
  const life = (d) => Math.max(0, 1 - tyreLifeUsed(d, rules));
  // Continuous, unchanged set, including the lap that reaches the cliff.
  const trends = ai || options.plansOnly ? [] : model.modes.map((value) => {
    const d = { ...car, mode: value };
    if (options.trendsOnly && d.tacticPins) model.refreshPace(state, d, lap);
    const world = { ...now };
    const curve = [life(d)];
    let time = 0;
    let first = 0;
    let cliff = curve[0] <= 0 ? 0 : null;
    let reserve = d.fuel;
    for (let n = lap + 1; n <= laps; n++) {
      const elapsed = path(d, n, n - lap <= W.trafficLaps ? car.gapAhead : null, world);
      if (n === lap + 1) first = elapsed;
      if (n - lap <= W.lookAhead) {
        time += elapsed;
        reserve = d.fuel;
      }
      curve.push(life(d));
      if (options.trendsOnly) break;
      if (cliff == null && !curve[curve.length - 1]) cliff = n - lap;
      if (cliff != null && n - lap >= W.lookAhead) break;
    }
    return { mode: value, curve, cliff, time, first, reserve };
  });
  const normal = trends.find((t) => t.mode === "normal");
  trends.forEach((t) => {
    t.delta = t.first - normal.first;
    t.net = t.time - normal.time;
    t.fuelDelta = t.reserve - normal.reserve;
  });

  if (options.trendsOnly) return trends;

  const base = { stops: [], compounds: [car.compound] };
  car.plan.stops.forEach((stop, i) => {
    if (stop < earliest || stop >= laps) return;
    base.stops.push(stop);
    base.compounds.push(car.plan.compounds[(car.stint || 0) + base.stops.length] ?? car.plan.compounds[i + 1] ?? dry[dry.length - 1]);
  });
  const next = base.stops[0];
  const tank = grid ? Infinity : Math.max(model.tankLapsOf(state, rules), ...base.stops.map((stop, i) => (base.stops[i + 1] ?? laps) - stop));
  const initial = wet(car.compound) ? car.compound : null;
  const changeFrom = grid ? Math.max(earliest, firstGridChange(state), fuelLocked ? next ?? 0 : 0) : earliest;
  const cross = weatherChanges({ from: changeFrom, laps, current: initial, water, tyreForWetness });
  const gridTank = grid && rules.refuelling ? model.tankLapsOf(state, rules) : Infinity;
  const plans = new Map();
  const add = (p) => {
    if (!p || (fuelLocked && p.stops[0] !== next) || (grid && firstCompound && !wet(car.compound) && p.compounds[0] !== firstCompound)) return;
    if (grid && initial && p.compounds[0] !== initial) return;
    if (grid && p.stops.some((stop, i) => stop < changeFrom && !(i === 0 && fuelLocked && p.compounds[1] === initial))) return;
    if (grid && rules.refuelling && p.compounds.some(wet) && [...p.stops, laps].some((stop, i) =>
      (i || !fuelLocked) && stop - (p.stops[i - 1] ?? 0) > gridTank)) return;
    if (rules.refuelling && !grid && (p.stops[0] ?? laps) - lap > car.fuel + 1e-6) return;
    if (rules.refuelling && !grid && p !== base && p.stops.some((stop, i) => (p.stops[i + 1] ?? laps) - stop > tank)) return;
    if (!validSequence(p, rules, earliest, laps, grid ? p.compounds[0] : car.compound, used, mandatory)) return;
    plans.set(key(p), { stops: p.stops, compounds: p.compounds });
  };
  // A dry template with its first tyre replaced is not a rain strategy.
  if (!grid || !initial || car.plan.weatherPlan) add(base);
  if (grid && (initial || cross.length)) {
    for (const margin of ai ? [1] : W.gridWearMargins) {
      gridWeatherPlans({ state, car, model, changes: cross, initial, firstCompound: initial || firstCompound,
        fuelStop: fuelLocked ? next : null, water, rate: paceWear * margin, add });
    }
  }
  // In a one-set season ordinary fuel stops do not reset wear. Offer a
  // safety replacement when the *same* rain set would reach the wear limit.
  if (grid && initial && !rules.tyres.changesInRace) {
    const d = { ...car, mode };
    const world = { ...now };
    for (let n = 1; n < (cross[0]?.n ?? laps); n++) {
      path(d, n, null, world);
      if (n < changeFrom || !model.wetSetWorn(d, rules)) continue;
      for (const p of [...plans.values()]) {
        if (p.stops.includes(n)) continue;
        const i = p.stops.filter((stop) => stop < n).length;
        const stops = [...p.stops];
        const compounds = [...p.compounds];
        stops.splice(i, 0, n);
        compounds.splice(i, 0, initial);
        add({ stops, compounds });
      }
      break;
    }
  }
  if (grid && !initial) {
    const seen = new Set();
    // The desk also looks at plans laid for harder wear: the heavy first stint costs more than the average lap.
    const laid = (ai ? [1] : W.gridWearMargins).flatMap((margin) => model.ranked(paceWear * margin).map(({ plan: p }) => ({ p, margin })));
    for (const { p, margin } of laid) {
      const type = margin + "/" + p.stops.length + "/" + p.compounds[0];
      if (seen.has(type)) continue;
      seen.add(type);
      add({ stops: p.stops.map((n, i) => !i && fuelLocked ? next : n), compounds: p.compounds });
    }
  }
  // Where cars refuel, how many stops are left and how much goes in at each are open again at every stop: the best of
  // each count, stopping now or running on. A stint the tank cannot hold is left out.
  const rival = ai && rules.refuelling;
  const priced = rival ? state.stopScale ?? 1 : 1;
  if (!grid && rules.refuelling && !wet(car.compound)) {
    const replan = model.refuelPlansFrom(state, car, { lap, rules, paceWear, stopScale: priced });
    if (replan) {
      // The desk shows the best of every count; a rival weighs the two best and those that keep its number of stops.
      const left = base.stops.length;
      const of = (plans, best, count) => (ai ? [best, plans.find((p) => p.stops.length === count)].filter(Boolean) : plans);
      of(replan.stays, replan.stay, left).forEach(add);
      of(replan.nows, replan.now, left - 1).forEach((now) => add({ stops: [lap, ...now.stops], compounds: [car.compound, ...now.compounds] }));
    }
  }
  if (!grid && !rules.refuelling && rules.tyres.changesInRace && !wet(car.compound) && (!ai || !next || next - lap > W.lookAhead)) {
    const replan = model.replanFrom(state, car, { lap, rules, paceWear });
    if (replan) {
      add(replan.stay);
      add({ stops: [lap, ...replan.now.stops], compounds: [car.compound, ...replan.now.compounds] });
    }
  }
  const replace = (n, c) => add({ stops: [n, ...base.stops.slice(1)], compounds: [car.compound, c, ...base.compounds.slice(2)] });
  if (next && rules.tyres.changesInRace && !wet(car.compound)) {
    const start = grid ? next - W.lookAhead : earliest;
    const last = Math.min(laps - 1, (base.stops[1] ?? laps) - model.minStint, start + W.lookAhead + (grid ? W.lookAhead : 0));
    for (let n = Math.max(start, earliest); n <= last; n++) {
      if (ai && n !== lap && n !== next && n !== lap + strategy.pitCalls.overcutLaps && n !== lap + 1) continue;
      for (const c of dry) {
        if (ai && n !== lap && c !== base.compounds[1]) continue;
        replace(n, c);
      }
    }
  }
  // During a race also compare changing a lap early or late.
  if (!grid && cross.length && !ai) {
    for (const shift of [0, -1, 1]) {
      const stops = cross.map(({ n }, i) => n + (i ? 0 : shift));
      const compounds = [car.compound, ...cross.map(({ target }, i) => target || dryCompoundFor((stops[i + 1] ?? laps) - stops[i], rules, car.wearFactor))];
      add({ stops, compounds });
    }
  }

  const recentlyPitted = field.filter((f) => f.car.lastPitLap > 0 && f.car.lastPitLap >= lap - 1 && Math.abs(f.gap - loss) <= W.lookAhead)
    .sort((a, b) => Math.abs(a.gap - loss) - Math.abs(b.gap - loss))[0];
  const run = (plan) => {
    const { stops, compounds } = plan;
    const first = stops[0] ?? laps;
    const world = { ...now };
    const d = { ...car, mode, compound: compounds[0] };
    if (grid && rules.refuelling) d.fuel = first;
    let traffic = null;
    let elapsed = 0;
    // What a rival that refuels charges beyond the seconds: a stop's worth (stopScale), the risk of a worn set and the
    // doubt of leaving its number of stops. It ranks plans, it is never shown as time.
    let charged = rival && stops.length !== base.stops.length ? strategy.refuel.countMarginSec : 0;
    let blocked = 0;
    let exitLoss = 0;
    let atStop = life(d);
    let atRisk = 0;
    // The life of each set, lap by lap, for the desk's chart (RNF-09). The rivals' calls do not need it.
    const stints = ai || options.plansOnly ? null : [{ compound: compounds[0], from: lap, life: [atStop] }];
    let gap = car.gapAhead;
    let index = 0;
    let margin = null;
    let reason = "pace";
    let target = null;
    let undercut = 0;
    const chase = ahead && !wet(ahead.car.compound) && ahead.box > first && first === lap && !safetyCar
      && -ahead.gap <= W.lookAhead && !wet(compounds[1]) ? { ...ahead.car } : null;
    const rivalWorld = { ...world };
    for (let n = lap; n <= laps; n++) {
      if (n > lap) {
        if (ai && n - lap > W.lookAhead) d.mode = "normal";
        const time = path(d, n, gap, world);
        elapsed += time;
        if (stints) stints[stints.length - 1].life.push(life(d));
        if (tyreLifeUsed(d, rules) > 1 && (grid || !wet(d.compound))) atRisk++;
        if (rival && !wet(d.compound)) charged += model.wornCost(d);
        if (n === first) atStop = life(d);
        if (chase && n <= Math.min(ahead.box, first + strategy.pitCalls.undercutLookLaps)) {
          undercut += path(chase, n, null, rivalWorld) - time;
        }
        if (traffic && n - first <= W.trafficLaps && gap != null) {
          const closing = clip((traffic.ahead.car.expected ?? race.baseLap) - time, W.paceCapSec);
          const lossToTrain = Math.max(0, Math.min(1, 1 - gap / W.trainGapSec)) * (W.passCostSec + Math.max(0, closing));
          blocked += lossToTrain;
          elapsed += lossToTrain;
          gap = Math.max(0, gap + lossToTrain - closing);
        } else if (n - lap >= W.trafficLaps || (ahead && ahead.box === n)) gap = null;
      }
      if (n !== stops[index]) continue;
      const fuel = (stops[index + 1] ?? laps) - n;
      const changeSet = rules.tyres.changesInRace || compounds[index + 1] !== d.compound || model.wetSetWorn(d, rules);
      const service = serviceFor(rules.refuelling ? model.fuelToAdd(d.fuel, fuel) : fuel, changeSet);
      const lane = laneAt(n);
      elapsed += lane + service;
      charged += (priced - 1) * (lane + service);
      if (grid || index > 0 || !field.length || n - lap > W.lookAhead) elapsed += trafficAllowance(race.profile);
      gap = null;
      if (!index) {
        exitLoss = lane + service;
        if (field.length && n - lap <= W.lookAhead) {
          traffic = rejoin(field, car, race.baseLap, n - lap, n, lane, service);
          elapsed += traffic.queue;
          exitLoss += traffic.queue;
          gap = traffic.ahead ? traffic.gap : null;
        }
      }
      index++;
      if (rules.refuelling) d.fuel = Math.max(d.fuel, fuel);
      if (changeSet) {
        d.compound = compounds[index];
        d.tyreAge = d.tyreWear = 0;
        model.fitFreshSet(world, d, rules, n);
      }
      if (stints) stints.push({ compound: d.compound, from: n, life: [life(d)] });
    }
    const trafficTime = blocked + (traffic?.queue || 0);
    if (cross.length && compounds.some(wet)) reason = "weather";
    else if (safetyCar && first === lap) reason = "neutral";
    else if (chase && first < next) {
      margin = undercut + ahead.gap - trafficTime;
      if (margin > strategy.pitCalls.undercutMarginSec) {
        reason = "undercut";
        target = chase.name;
      }
    } else if (recentlyPitted && stops.length && first - lap <= W.lookAhead && !wet(recentlyPitted.car.compound)) {
      const gain = model.overcutGainOf(state, car, recentlyPitted.car, { rules, laps: Math.max(1, first - lap) });
      const lead = recentlyPitted.gap - exitLoss;
      if (first > lap && gain > strategy.pitCalls.overcutMarginSec && lead + gain > 0) {
        reason = "overcut";
        margin = lead + gain;
      } else if (first === lap && lead > 0 && lead + gain < 0) {
        reason = "cover";
        margin = lead;
      }
      if (margin != null) target = recentlyPitted.car.name;
    }
    if (reason === "pace" && first === lap && traffic && traffic.gap >= W.trainGapSec && car.gapAhead != null && car.gapAhead < W.trainGapSec) reason = "clearAir";
    const positionGain = target ? W.positionValueSec : 0;
    // The rank protects viable sets. Never present the safety penalty as time.
    const reserve = rules.refuelling ? null : d.fuel;
    return { plan, stints, elapsed, charged, score: elapsed + charged - positionGain + (rival ? 0 : model.riskCost * atRisk), reserve, reason, target, margin, atStop, atRisk, exitLoss, trafficTime,
      exit: traffic && { position: traffic.position, gap: traffic.gap, name: traffic.ahead?.car.name, train: traffic.train, queue: traffic.queue } };
  };
  const existing = key(base);
  const reference = run(base);
  const choices = Array.from(plans.values(), (p) => key(p) === existing ? reference : run(p));
  choices.forEach((item) => {
    item.current = item === reference;
    item.delta = item.elapsed - reference.elapsed;
    item.gain = reference.elapsed + reference.charged - item.elapsed - item.charged + (item.target ? W.positionValueSec : 0) - (reference.target ? W.positionValueSec : 0);
    if (item.reason === "pace" && item.exit && reference.trafficTime - item.trafficTime > W.marginSec) item.reason = "traffic";
  });
  choices.sort((a, b) => a.score - b.score);
  return { lap, earliest, wornFrom: model.wornFrom, mode, wetness, trackTemp, evolution, loss, trends, horizon: Math.min(laps - lap, W.lookAhead),
    cross, choices, reference, valid: plans.has(existing), best: choices[0] };
}
