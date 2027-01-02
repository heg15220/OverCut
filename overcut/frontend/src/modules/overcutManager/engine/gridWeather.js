// The grid is an observation. Beyond the first lap use the team's outlook only.
// A stop on lap n fits the tyres for lap n + 1. Require a second observation
// before committing to a crossover, except on the final lap.
export function weatherChanges({ from, laps, current, water, tyreForWetness }) {
  const changes = [];
  let kind = current;
  for (let n = from; n < laps; n++) {
    const target = tyreForWetness(water(n + 1));
    if (target !== kind && (n === laps - 1 || tyreForWetness(water(n + 2)) === target)) {
      changes.push({ n, target });
      kind = target;
    }
  }
  return changes;
}

// A mandatory wet start keeps the full wets on the car until the SC leaves.
// The grid announcement gives the SC duration. A locked fuel load can still
// require a fuel-only stop earlier, without changing tyre category.
export const firstGridChange = (state) =>
  state.safetyCar?.wetStart && state.wetStart?.mandatory ? Math.min(state.laps, state.wetStart.laps + 1) : 1;

// Build a shortlist, then let simulateWindow drive each candidate through the
// normal thermal, wear, fuel and pit models. Within one weather phase a set may
// run out before the next crossover. Optimise the number AND timing of those
// extra stops instead of treating a weather phase as a single tyre stint.
export function gridWeatherPlans({ state, car, model, changes, initial, firstCompound, fuelStop, water, rate, add }) {
  const { rules, tyreTime, tyreLifeUsed, minStint, riskCost, maxLifeShare } = model;
  const { laps, race, fuelSpec } = state;
  const tank = model.tankLapsOf(state, rules);
  const firstChange = firstGridChange(state);
  const scLaps = state.safetyCar?.wetStart ? state.wetStart.laps : 0;
  const maxStops = Math.min(laps - 1, Math.max(rules.strategy.maxStops, Math.ceil(laps / tank) - 1, 1) + changes.length);
  const rows = Array.from({ length: maxStops + 2 }, () => []);
  rows[0][0] = { score: 0 };
  let start = 0;
  let kind = initial;
  for (const { n: end, target } of [...changes, { n: laps }]) {
    const candidates = kind ? [kind] : rules.tyres.compounds;
    for (let from = start; from < end; from++) {
      if (!rows.some((row) => row[from])) continue;
      const locked = !from && fuelStop != null;
      const limit = locked ? Math.min(end, fuelStop) : Math.min(end, from + tank);
      for (const compound of candidates) {
        if (!from && firstCompound && compound !== firstCompound) continue;
        let age = 0;
        let time = 0;
        for (let to = from + 1; to <= limit; to++) {
          const length = to - from;
          age += rate * car.wearFactor * (kind ? 1 : state.planWear ?? 1) * (to <= scLaps ? model.scWear : 1);
          if (to > scLaps) time += tyreTime({ compound, age, wetness: water(to), era: rules, baseLap: race.baseLap });
          if (rules.refuelling) time += length * (fuelSpec?.secPerLap ?? 0);
          if (locked && to !== fuelStop) continue;
          if (!locked && to < firstChange) continue;
          if (!locked && length < minStint && (from !== start || to !== end) && to !== laps) continue;
          const worn = tyreLifeUsed({ compound, tyreWear: age }, rules);
          const cost = time + riskCost * Math.max(0, worn - maxLifeShare);
          for (let k = 0; k <= maxStops; k++) {
            const previous = rows[k][from];
            if (!previous) continue;
            if (!rules.tyres.changesInRace && !kind && from > start && compound !== previous.compound) continue;
            const score = previous.score + cost;
            if (score < (rows[k + 1][to]?.score ?? Infinity)) rows[k + 1][to] = { from, score, compound, previous };
          }
        }
      }
    }
    start = end;
    kind = target;
  }
  for (const row of rows) {
    const stops = [];
    const compounds = [];
    for (let node = row[laps]; node?.previous; node = node.previous) {
      compounds.unshift(node.compound);
      if (node.from) stops.unshift(node.from);
    }
    if (compounds.length) add({ stops, compounds });
  }
}
