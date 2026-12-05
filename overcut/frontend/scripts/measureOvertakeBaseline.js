#!/usr/bin/env node
/**
 * OVT-0 (docs/manager/OVERTAKE-AI.md §7.3; RF-SIM-07, RF-SIM-15, RNF-01, RNF-05, RNF-11, SRS 4.2): the baseline of the
 * step race's overtaking, measured before OVT-1..3 change anything, with the same races the tests use:
 *
 *   - Bahrain 2024, 128 races (equivalence.test.js seeds eq1..eq128), both modes: passes per race (switchbacks apart),
 *     passes per car-lap (duelGeometry.test.js), touches (contact events + collision retirements), and the inverted
 *     share (pairs of classified cars in reverse order at the flag against the grid, measurePasses.js) with its spread
 *     between seeds (mean, standard deviation, 95 % interval of the mean) against f1db;
 *   - how often an attempt is won with the attacker not alongside at the turn-in (duel log `outcome: "pass"` with
 *     `alongside: false`, OVERTAKE-AI §5.5.4: success without a geometric right);
 *   - orderWatch, 32 races of Bahrain 2024 (orderWatch.test.js seeds gs5-1..32): p95 and max changes per pair in 10
 *     laps, share of passes undone within a lap;
 *   - VIEW-09, 8 races of Shanghai 2024 (duelGeometry.test.js seeds spc1..8): of the DRS passes made on the straight,
 *     the share side by side ≥ duel.straightPass.minAlongsideSec, and the share ahead before the board;
 *   - RNF-01: median of 5 runs of 22 cars × 70 laps (stepRace.test.js "perf" race), in ms.
 *
 *   node scripts/measureOvertakeBaseline.js [--races 128] [--skip order,view,time] [--json out.json]
 *
 * Abandons by crash against f1db are scripts/measureIncidents.js --mode step --seasons 1.
 */

const fs = require("fs");
const path = require("path");

const FRONTEND = path.resolve(__dirname, "..");
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");

// eslint-disable-next-line import/no-extraneous-dependencies
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
/* eslint-disable global-require, import/no-dynamic-require */
const { runToFinish } = require(path.join(MANAGER, "engine", "race"));
const { entrantsFor, eraOf } = require(path.join(MANAGER, "engine", "career"));
const { createStepRace, fromQuickRace, runStepToFinish } = require(path.join(MANAGER, "engine", "sim"));
const { weekend } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { pairWindowCounts, quantileOf, rePassShareOf, watchOrder } = require(path.join(MANAGER, "engine", "sim", "orderWatch"));
const raceSim = require(path.join(MANAGER, "data", "balance", "race-sim.json"));
const drivers = require(path.join(MANAGER, "data", "balance", "driver-attributes.json"));
/* eslint-enable global-require, import/no-dynamic-require */

const args = { races: 128, skip: new Set(), json: null };
const argv = process.argv.slice(2);
for (let index = 0; index < argv.length; index += 1) {
  const flag = argv[index];
  const next = () => argv[++index]; // eslint-disable-line no-plusplus
  if (flag === "--races") args.races = Number(next());
  else if (flag === "--skip") next().split(",").forEach((key) => args.skip.add(key));
  else if (flag === "--json") args.json = next();
  else throw new Error(`unknown flag ${flag}`);
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const sd = (values) => {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length - 1));
};
const ci95 = (values) => {
  const m = mean(values);
  const half = (1.96 * sd(values)) / Math.sqrt(Math.max(1, values.length));
  return [m - half, m + half];
};
const r = (value, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;
const passesOf = (state) => state.events.filter((event) => event.type === "pass" && !event.switchback).length;
const switchbacksOf = (state) => state.events.filter((event) => event.type === "pass" && event.switchback).length;
const touchesOf = (state) => state.events.filter((event) => event.type === "contact" || (event.type === "dnf" && event.reason === "collision")).length;
const lapsOf = (state) => state.cars.reduce((sum, car) => sum + car.history.filter((entry) => !entry.retired).length, 0);
const invertedShare = (state) => {
  const rows = state.cars.filter((car) => car.status === "finished" && car.grid);
  let count = 0;
  for (let a = 0; a < rows.length; a += 1) for (let b = a + 1; b < rows.length; b += 1) if ((rows[a].grid - rows[b].grid) * (rows[a].position - rows[b].position) < 0) count += 1;
  const pairs = (rows.length * (rows.length - 1)) / 2;
  return pairs ? count / pairs : 0;
};

const out = { date: new Date().toISOString().slice(0, 10) };
const t0 = Date.now();

// ------------------------------------------------------------------ Bahrain 2024, both modes
{
  const quick = [];
  const step = [];
  for (let k = 1; k <= args.races; k += 1) {
    const w = weekend({ seed: `eq${k}` });
    quick.push(runToFinish(w.make()));
    step.push(runStepToFinish(fromQuickRace(w.make(), { race: w.race })));
    if (k % 16 === 0) process.stderr.write(`bahrain ${k}/${args.races} (${Math.round((Date.now() - t0) / 1000)} s)\n`);
  }
  const sum = (states, fn) => states.reduce((total, state) => total + fn(state), 0);
  const inv = { quick: quick.map(invertedShare), step: step.map(invertedShare) };
  const real = drivers.measured.passes.find((row) => row.era === "2022-2026" && row.circuitType === "RACE");
  const attempts = step.flatMap((state) => state.duels.filter((entry) => typeof entry.alongside === "boolean"));
  const won = attempts.filter((entry) => entry.outcome === "pass");
  const wonWithout = won.filter((entry) => entry.alongside === false);
  out.bahrain = {
    races: args.races,
    passesPerRace: { quick: r(sum(quick, passesOf) / quick.length, 2), step: r(sum(step, passesOf) / step.length, 2), ratio: r(sum(step, passesOf) / sum(quick, passesOf), 3) },
    switchbacksPerRace: r(sum(step, switchbacksOf) / step.length, 2),
    passesPerCarLap: { quick: r(sum(quick, passesOf) / sum(quick, lapsOf), 5), step: r(sum(step, passesOf) / sum(step, lapsOf), 5) },
    touches: { quick: sum(quick, touchesOf), step: sum(step, touchesOf), band: `step < 2·quick + 6 = ${2 * sum(quick, touchesOf) + 6}` },
    inverted: {
      quick: { mean: r(mean(inv.quick)), sd: r(sd(inv.quick)), ci95: ci95(inv.quick).map((x) => r(x)) },
      step: { mean: r(mean(inv.step)), sd: r(sd(inv.step)), ci95: ci95(inv.step).map((x) => r(x)) },
      f1db: real ? real.inversionShare : null,
      stepOverF1db: real ? r(mean(inv.step) / real.inversionShare, 3) : null,
    },
    attemptsAtCorner: attempts.length,
    wonAtCorner: won.length,
    wonWithoutRight: wonWithout.length,
    wonWithoutRightShareOfWon: r(wonWithout.length / Math.max(1, won.length), 3),
    wonWithoutRightShareOfAttempts: r(wonWithout.length / Math.max(1, attempts.length), 3),
    alongsideShareOfAttempts: r(attempts.filter((entry) => entry.alongside).length / Math.max(1, attempts.length), 3),
  };
  process.stderr.write(`${JSON.stringify(out.bahrain)}\n`);
}

// ------------------------------------------------------------------ orderWatch
if (!args.skip.has("order")) {
  const runs = Array.from({ length: 32 }, (_, k) => watchOrder({ seed: `gs5-${k + 1}` }));
  const ten = runs.flatMap((run) => pairWindowCounts(run.pairs, 10));
  const totals = runs.reduce((acc, run) => {
    const x = rePassShareOf(run.pairs, 1);
    return { flips: acc.flips + x.flips, undone: acc.undone + x.undone };
  }, { flips: 0, undone: 0 });
  out.orderWatch = {
    races: runs.length,
    noCause: runs.reduce((total, run) => total + run.seen.none, 0),
    p95PerPair10Laps: quantileOf(ten, 0.95),
    maxPerPair10Laps: Math.max(...ten),
    undoneWithinLap: r(totals.undone / totals.flips, 4),
  };
  process.stderr.write(`${JSON.stringify(out.orderWatch)}\n`);
}

// ------------------------------------------------------------------ VIEW-09, Shanghai 2024
if (!args.skip.has("view")) {
  const cfg = raceSim.duel.straightPass;
  const states = Array.from({ length: 8 }, (_, k) => {
    const w = weekend({ seed: `spc${k + 1}`, circuit: "shanghai" });
    return runStepToFinish(fromQuickRace(w.make(), { race: w.race }));
  });
  const drs = states.flatMap((state) => state.duels.filter((duel) => duel.outcome === "pass" && duel.drs));
  const made = drs.filter((duel) => duel.sp && duel.sp.completed);
  out.view09 = {
    races: states.length,
    drsPasses: drs.length,
    madeOnStraight: made.length,
    aheadBeforeBoardShare: r(drs.filter((duel) => duel.sp && duel.sp.completed && duel.sp.aheadBeforeBrakeM >= cfg.completeBeforeBrakeM).length / Math.max(1, drs.length), 3),
    alongsideAtLeastShare: r(made.filter((duel) => duel.sp.alongsideSec >= cfg.minAlongsideSec).length / Math.max(1, made.length), 3),
    minAlongsideSec: cfg.minAlongsideSec,
  };
  process.stderr.write(`${JSON.stringify(out.view09)}\n`);
}

// ------------------------------------------------------------------ RNF-01
if (!args.skip.has("time")) {
  const { career, race } = weekend({ seed: "perf" });
  const base = entrantsFor(career);
  const extra = base.slice(-2).map((entrant, k) => ({ ...entrant, id: `${entrant.id}-x${k}`, driverId: `${entrant.driverId}-x${k}` }));
  const entrants = [...base, ...extra];
  const raceArgs = { race: { ...race, laps: 70 }, era: eraOf(career), year: career.year, entrants, seed: "perf" };
  runStepToFinish(createStepRace({ ...raceArgs, race: { ...race, laps: 5 } }));
  const times = [];
  for (let k = 0; k < 5; k += 1) {
    const started = Date.now();
    runStepToFinish(createStepRace(raceArgs));
    times.push(Date.now() - started);
  }
  const sorted = times.slice().sort((a, b) => a - b);
  out.rnf01 = { cars: entrants.length, laps: 70, runsMs: times, medianMs: sorted[2] };
  process.stderr.write(`${JSON.stringify(out.rnf01)}\n`);
}

out.elapsedSec = Math.round((Date.now() - t0) / 1000);
const text = JSON.stringify(out, null, 2);
if (args.json) fs.writeFileSync(args.json, text);
process.stdout.write(`${text}\n`);
