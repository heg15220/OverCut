/** RF-SIM-03, RF-3D-04. Read the lap being shown, even when the worker or a quick race
 * has already computed subsequent laps. The engine charges wear once per lap. Its
 * distance interpolation here never feeds back into the physics or the strategy. */
import { tyreLifeUsed } from "../engine/race";
import HUD from "../data/balance/hud.json";

// The worker plans a lap before driving it, while quick mode appends a completed
// lap before drawing it. Keep their observations outside the serialised engine.
// The history array survives carAtPose's shallow copy and belongs to just one race.
const runsByHistory = new WeakMap();

export const observeTyres = (cars, steps) => {
  for (const car of cars) {
    const { history, tyreAge, compound, tyreWear } = car;
    if (!history || car.status !== "running" || !Number.isFinite(tyreWear)) continue;
    const index = history.length - (steps ? 0 : 1);
    if (index < 0) continue;
    if (!runsByHistory.has(history)) runsByHistory.set(history, []);
    const runs = runsByHistory.get(history);
    const previous = runs[index - 1];
    if (tyreAge === 0) {
      // The stop resets the engine at pit entry. Until the pictures reach it
      // retain the old set, even when the new compound is identical.
      if (car.lastPitLap === index + 1) {
        // Quick mode can deliver the whole in-lap and stop together. Use the
        // preceding lap's rate until the car enters the lane in that case.
        const run = runs[index] || (previous && {
          compound: previous.compound,
          age: previous.age + 1,
          from: previous.to,
          to: previous.to + (previous.to - previous.from),
        });
        if (run) {
          run.fitted = compound;
          runs[index] = run;
        }
      }
      continue;
    }
    if (runs[index]?.to === tyreWear && runs[index].compound === compound) continue;
    const age = tyreAge - 1;
    const contiguous = previous && !previous.fitted && previous.compound === compound && previous.age + 1 === age;
    // A seek can skip observations. In that case use the mean wear of this set.
    const from = contiguous ? previous.to : tyreWear * age / tyreAge;
    runs[index] = { age, compound, from, to: tyreWear };
  }
};

export const tyresAt = (car, pose, rules) => {
  const progress = pose?.progress;
  const done = Math.max(0, pose?.laps ?? Math.floor(progress));
  const run = runsByHistory.get(car.history)?.[done];
  if (!run || !Number.isFinite(progress) || pose.finished) {
    return { compound: car.compound, age: car.tyreAge, life: Math.max(0, 1 - tyreLifeUsed(car, rules)) };
  }
  if (pose.inPit && run.fitted) return { compound: run.fitted, age: 0, life: 1 };
  const share = Math.max(0, Math.min(1, progress - done));
  const set = { compound: run.compound, tyreAge: run.age + share, tyreWear: run.from + share * (run.to - run.from) };
  return { compound: set.compound, age: set.tyreAge, life: Math.max(0, 1 - tyreLifeUsed(set, rules)) };
};

export const lifePercent = (life) => (life * 100).toFixed(1).replace(/\.0$/, "");

// Time the passage of the reference car at the follower's current position. Progress
// counts whole laps, so crossing the finish line never wraps the measured distance.
const passageGap = (trace, at, progress, lapRef) => {
  let lo = 0;
  let hi = trace.length - 1;
  if (trace[hi].progress <= progress) return 0;
  // Grid or a seek without sufficient history. Same road-distance estimate as standingsAt.
  if (trace[0].progress > progress) return (trace[hi].progress - progress) * lapRef;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (trace[mid].progress >= progress) hi = mid;
    else lo = mid;
  }
  const a = trace[lo];
  const b = trace[hi];
  const share = b.progress > a.progress ? (progress - a.progress) / (b.progress - a.progress) : 0;
  return Math.max(0, at - (a.at + share * (b.at - a.at)));
};

/** RF-3D-04 / RNF-05. One bounded timing trace per car on the picture clock.
 * Cache by pair, never by position. Retiming a changed pair immediately prevents
 * showing another driver's interval after a pass. Official results stay at the line. */
export const createTowerTiming = (lapRef) => {
  const traces = new Map();
  const readings = new Map();
  let last = -Infinity;
  return (rows, at) => {
    const period = HUD.tower.relativeRefreshSec;
    const tick = Math.floor(at / period);
    if (at < last || at - last > period) {
      traces.clear();
      readings.clear();
    }
    last = at;
    for (const { car, pose, out } of rows) {
      if (out) continue;
      if (!traces.has(car.id)) traces.set(car.id, []);
      const trace = traces.get(car.id);
      const n = trace.length;
      // Keep the newest sample plus four samples per second for two reference laps.
      if (n && trace[n - 1].at === at) trace.pop();
      else if (n > 1 && at - trace[n - 2].at < 0.25) trace.pop();
      trace.push({ at, progress: pose.progress });
      while (trace.length > 2 && trace[1].at < at - 2 * lapRef) trace.shift();
    }
    return rows.map((row, i) => {
      const { car, pose, out, lapsDown } = row;
      if (!i || out || pose.finished || pose.inPit || lapsDown > 0) {
        readings.delete(car.id);
        return row;
      }
      const leader = rows[0].car.id;
      const ahead = rows[i - 1].car.id;
      const prev = readings.get(car.id);
      if (prev?.tick === tick && prev.leader === leader && prev.ahead === ahead) return prev;
      const gapTo = (id) => passageGap(traces.get(id), at, pose.progress, lapRef);
      const gap = gapTo(leader);
      const interval = ahead === leader ? gap : gapTo(ahead);
      const next = { leader, ahead, tick, gap, interval };
      readings.set(car.id, next);
      return next;
    });
  };
};
