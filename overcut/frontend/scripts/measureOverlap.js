#!/usr/bin/env node
/**
 * OVT-1 (docs/manager/OVERTAKE-AI.md §4.4, §4.5, §5.4, §5.5, §5.12; RF-SIM-06, RF-SIM-07, RF-SIM-09, RF-SIM-15, RNF-05,
 * RNF-07, SRS 4.2): the measured values of the step race's geometry that decides, with every OVT-1 flag of
 * race-physics.json duel.tactics.features on, in races of each circuit class (power / street / balanced, tactics.js
 * circuitClassOf) of a season of each era block (duel.tactics.blocks):
 *
 *   overlapOffset[class][block]  the logit shift that makes the mean of p' over the cell's attempts equal the mean of p
 *                                (executionOverlap; solved by bisection on the logged attempts: p, ovPred);
 *   wake.shareNorm[block]        the followers' mean share of the wake by side (wakeSideShare of |Δlat|), weighted by the
 *                                wake they would have without the side - so a follower loses rules.dirtyAir a lap;
 *   contact.norm[block]          the mean shape h of the attempts weighted by their touch chance (chance) and of the
 *                                attempts that ended in a touch (severity);
 *   and, per cell, passes per race in both modes (the step/quick ratio of §7.2) and per car-lap.
 *
 *   node scripts/measureOverlap.js [--races 128] [--write] [--cells power:2023-25,...] [--jobs 12] [--compare]
 *
 * --compare also runs every race with the OVT-1 flags off (the step race before OVT-1) for the passes per race the
 * recalibration of duel.tactics.eras[].stepScaleFactor aims at (§4.5: on/off in [0.8, 1.25]); with --write --calibrate
 * each era row's factor is multiplied by the geometric mean of off/on over its cells (ERA_ROW_BLOCKS) - one step of
 * the recalibration (repeat until on/off settles near 1).
 *
 * --compare --write --residual writes only duel.tactics.classes.cellFactor: each cell's residual moved by its own
 * off/on (damped), on top of the era × class factors (repeat until every cell's on/off settles near 1).
 *
 * --write puts overlapOffset, shareNorm and contact.norm (with the date) into race-physics.json, preserving the rest of
 * the file. The cells run in parallel child processes; each is deterministic (seeds ov1..ovN), so the result is the
 * same with any --jobs.
 */

const fs = require("fs");
const path = require("path");
const { fork } = require("child_process");

const FRONTEND = path.resolve(__dirname, "..");
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
const PHYSICS = path.join(MANAGER, "data", "balance", "race-physics.json");

const args = { races: 128, write: false, cells: null, jobs: 12, child: null, compare: false };
const argv = process.argv.slice(2);
for (let index = 0; index < argv.length; index += 1) {
  const flag = argv[index];
  const next = () => argv[++index]; // eslint-disable-line no-plusplus
  if (flag === "--races") args.races = Number(next());
  else if (flag === "--write") args.write = true;
  else if (flag === "--cells") args.cells = next().split(",");
  else if (flag === "--jobs") args.jobs = Number(next());
  else if (flag === "--child") args.child = next();
  else if (flag === "--compare") args.compare = true;
  else if (flag === "--calibrate") args.calibrate = true;
  else if (flag === "--residual") args.residual = true;
  // --step-quick lo,hi (decisión del usuario del 08/12/2026): with --residual, each cell's on/off target is 1 bounded so that
  // its passes step / quick stay within [lo, hi] (SRS 4.2 wins over the with/without band where the two conflict).
  else if (flag === "--step-quick") args.stepQuick = next().split(",").map(Number);
  else if (flag === "--gain") args.gain = Number(next());
  else throw new Error(`unknown flag ${flag}`);
}

/** The season measured for each era block (a playable season inside it). */
const YEAR_OF_BLOCK = { "1976-82": 1976, "1983-97": 1988, "1998-2008": 2005, "2009-16": 2012, "2017-21": 2019, "2022": 2022, "2023-25": 2024, "2026": 2026 };
const CLASSES = ["power", "street", "balanced"];
/** OVERTAKE-AI §7.2: the circuits of each class the pass band is checked at (the first the season has is measured). */
const PREFERRED = { power: ["monza"], street: ["marina_bay", "monaco"], balanced: ["bahrain"] };
/** The era blocks whose cells recalibrate each row of duel.tactics.eras (rows without a measured season take their neighbours'). */
const ERA_ROW_BLOCKS = {
  "1976-1993": ["1976-82", "1983-97"],
  "1994-2001": ["1983-97", "1998-2008"],
  "2002-2008": ["1998-2008"],
  "2009-2009": ["2009-16"],
  "2010-2010": ["2009-16"],
  "2011-2011": ["2009-16"],
  "2012-2016": ["2009-16"],
  "2017-2021": ["2017-21"],
  "2022-2025": ["2022", "2023-25"],
  "2026-2026": ["2026"],
};

const runCell = async (cell) => {
  // eslint-disable-next-line import/no-extraneous-dependencies, global-require, import/no-dynamic-require
  require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
  /* eslint-disable global-require, import/no-dynamic-require */
  const physics = require(PHYSICS);
  const { runToFinish } = require(path.join(MANAGER, "engine", "race"));
  const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
  const { airEffect, wakeSideShare } = require(path.join(MANAGER, "engine", "sim", "stepRace"));
  const { packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
  const { createCareer, createWeekendRace, currentRace, runPractice, runQualifyingSession } = require(path.join(MANAGER, "engine", "career"));
  const { circuitClassOf, logit, sigmoid } = require(path.join(MANAGER, "engine", "sim", "tactics"));
  const { isStreetCircuit, inCorner } = require(path.join(MANAGER, "engine", "sim", "trackTables"));
  const { circuitFor } = require(path.join(MANAGER, "engine", "venue"));
  /* eslint-enable global-require, import/no-dynamic-require */
  const features = physics.duel.tactics.features;
  // "On" is every flag race-physics.json ships on (OVT-1, and OVT-2's once it turns them on); "off" every flag off, the
  // step race before OVERTAKE-AI.
  const ON = Object.keys(features).filter((key) => features[key] === true);
  const setFlags = (value) => Object.keys(features).forEach((key) => { features[key] = value && ON.includes(key); });
  setFlags(true);
  const [cls, block] = cell.split(":");
  const year = YEAR_OF_BLOCK[block];
  const context = await packContext();
  // simTestKit.weekend by round (2026's rounds have no f1db circuit ref yet).
  const weekend = ({ seed, round }) => {
    const career = createCareer(context, { year, teamId: "ferrari", seed });
    career.round = round;
    runPractice(career, {});
    runQualifyingSession(career, {});
    return { race: currentRace(career), make: () => createWeekendRace(career) };
  };
  // The round of the class's own circuit of §7.2 (Monza; Singapore, else Monaco; Bahrain) when the season has it, else the first round
  // whose circuit is of the class (by the race's own profile and the street list).
  const races = createCareer(context, { year, teamId: "ferrari", seed: "ov-probe" }).world.races;
  let circuit = null;
  let round = -1;
  const own = PREFERRED[cls].map((ref) => races.findIndex((race) => race.circuit === ref)).find((k) => k >= 0) ?? -1;
  const order = own >= 0 ? [own, ...races.map((_, k) => k).filter((k) => k !== own)] : races.map((_, k) => k);
  for (let o = 0; o < order.length && round < 0; o += 1) {
    const k = order[o];
    const race = races[k];
    let track = null;
    try {
      track = circuitFor(race, year);
    } catch (error) {
      track = null;
    }
    if (!track) continue;
    if (circuitClassOf(isStreetCircuit(track), race.profile) === cls) {
      round = k;
      circuit = race.circuit || track.id;
    }
  }
  if (round < 0) return { cell, skipped: true };
  const rows = [];
  let passesStep = 0;
  let passesQuick = 0;
  let passesOff = 0;
  let laps = 0;
  let wakeW = 0;
  let wakeS = 0;
  const claimOverlap = 0.3;
  const sigma = physics.duel.tactics.claim.sigma[block];
  for (let s = 1; s <= args.races; s += 1) {
    const w = weekend({ seed: `ov${s}`, round });
    passesQuick += runToFinish(w.make()).events.filter((e) => e.type === "pass" && !e.switchback).length;
    if (args.compare) {
      setFlags(false);
      const off = fromQuickRace(w.make(), { race: w.race });
      while (!off.finished) stepOnce(off);
      passesOff += off.events.filter((e) => e.type === "pass" && !e.switchback).length;
      setFlags(true);
    }
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    while (!state.finished) {
      stepOnce(state);
      if (state.safetyCar || sim.red) continue;
      for (let i = 0; i < sim.n; i += 1) {
        const a = sim.ahead[i];
        if (a < 0 || !sim.active[i] || sim.inPit[i] !== 0 || sim.lapDiff[i] !== 0) continue;
        const corner = inCorner(sim.tables, sim.P[i] - Math.floor(sim.P[i]));
        const plain = Math.abs(airEffect(sim, sim.budget[i], sim.gapS[i], corner, sim.dev[i], sim.tyreQ[i]));
        if (!(plain > 0)) continue;
        wakeW += plain;
        wakeS += plain * wakeSideShare(sim.wakeSide, sim.lat[i] - sim.lat[a]);
      }
    }
    passesStep += state.events.filter((e) => e.type === "pass" && !e.switchback).length;
    laps += state.cars.reduce((sum, car) => sum + car.history.filter((h) => !h.retired).length, 0);
    state.duels.forEach((d) => { if (d.pPrime !== undefined || d.h !== undefined) rows.push({ p: d.p, ov: d.overlap, h: d.h, cc: d.cc, dPace: d.dPace, touch: d.outcome === "claim-contact" }); });
  }
  const attempts = rows.filter((r) => Number.isFinite(r.p));
  const meanP = attempts.reduce((sum, r) => sum + r.p, 0) / Math.max(1, attempts.length);
  const meanPrime = (offset) => attempts.reduce((sum, r) => sum + sigmoid(logit(r.p) + (r.ov - claimOverlap) / sigma + offset), 0) / Math.max(1, attempts.length);
  let lo = -20;
  let hi = 20;
  for (let it = 0; it < 80; it += 1) {
    const mid = (lo + hi) / 2;
    if (meanPrime(mid) < meanP) lo = mid;
    else hi = mid;
  }
  // claim.pace.norm: the mean of the pace factor exp(β·Δ) over the era's attempts (raw, before the norm divides it).
  const P = physics.duel.tactics.claim.pace;
  const paced = attempts.filter((r) => Number.isFinite(r.dPace));
  const paceNorm = paced.length ? paced.reduce((sum, r) => sum + Math.exp(P.beta * Math.max(-P.clampSec, Math.min(P.clampSec, r.dPace))), 0) / paced.length : 1;
  const shaped = rows.filter((r) => Number.isFinite(r.h) && Number.isFinite(r.cc));
  const ccSum = shaped.reduce((sum, r) => sum + r.cc, 0);
  const touches = shaped.filter((r) => r.touch);
  return {
    cell,
    year,
    circuit,
    races: args.races,
    attempts: attempts.length,
    meanP,
    offset: Math.round(((lo + hi) / 2) * 1000) / 1000,
    shareNorm: wakeW > 0 ? wakeS / wakeW : 1,
    paceNorm,
    contactChance: ccSum > 0 ? shaped.reduce((sum, r) => sum + r.cc * r.h, 0) / ccSum : 1,
    contactSeverity: touches.length ? touches.reduce((sum, r) => sum + r.h, 0) / touches.length : 1,
    touches: touches.length,
    passesPerRace: { quick: passesQuick / args.races, step: passesStep / args.races, ratio: passesQuick > 0 ? passesStep / passesQuick : null, ...(args.compare ? { off: passesOff / args.races, onOff: passesOff > 0 ? passesStep / passesOff : null } : {}) },
    passesPerCarLap: passesStep / Math.max(1, laps),
  };
};

if (args.child) {
  runCell(args.child).then((result) => {
    process.send(result);
    process.exit(0);
  });
} else {
  const cells = args.cells || CLASSES.flatMap((cls) => Object.keys(YEAR_OF_BLOCK).map((block) => `${cls}:${block}`));
  const results = [];
  let next = 0;
  const t0 = Date.now();
  const launch = () => new Promise((resolve) => {
    const run = () => {
      if (next >= cells.length) {
        resolve();
        return;
      }
      const cell = cells[next++]; // eslint-disable-line no-plusplus
      const child = fork(__filename, ["--child", cell, "--races", String(args.races), ...(args.compare ? ["--compare"] : [])], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
      child.on("message", (result) => {
        results.push(result);
        process.stderr.write(`${cell} ${JSON.stringify(result)} (${Math.round((Date.now() - t0) / 1000)} s)\n`);
      });
      child.on("exit", run);
    };
    run();
  });
  Promise.all(Array.from({ length: Math.min(args.jobs, cells.length) }, launch)).then(() => {
    results.sort((a, b) => cells.indexOf(a.cell) - cells.indexOf(b.cell));
    const r4 = (x) => Math.round(x * 10000) / 10000;
    const summary = { date: new Date().toISOString().slice(0, 10), races: args.races, cells: results };
    process.stdout.write(`${JSON.stringify(summary, null, 1)}\n`);
    if (!args.write) return;
    let text = fs.readFileSync(PHYSICS, "utf8");
    const data = JSON.parse(text);
    const T = data.duel.tactics;
    const blocks = T.blocks.map((b) => b.key);
    const measured = results.filter((r) => !r.skipped);
    const offsetOf = (cls, block) => {
      const own = measured.find((r) => r.cell === `${cls}:${block}`);
      if (own) return own.offset;
      // A class with no circuit that season: the block's mean over the classes measured.
      const same = measured.filter((r) => r.cell.endsWith(`:${block}`));
      return same.length ? Math.round((same.reduce((sum, r) => sum + r.offset, 0) / same.length) * 1000) / 1000 : 0;
    };
    const perBlock = (fn) => blocks.map((block) => {
      const same = measured.filter((r) => r.cell.endsWith(`:${block}`));
      return [block, same.length ? r4(fn(same)) : 1];
    });
    const wSum = (same, key, weight) => same.reduce((sum, r) => sum + r[key] * r[weight], 0) / Math.max(1e-9, same.reduce((sum, r) => sum + r[weight], 0));
    const offsets = Object.fromEntries(CLASSES.map((cls) => [cls, Object.fromEntries(blocks.map((block) => [block, offsetOf(cls, block)]))]));
    const share = Object.fromEntries(perBlock((same) => same.reduce((sum, r) => sum + r.shareNorm, 0) / same.length));
    const norm = Object.fromEntries(blocks.map((block) => {
      const same = measured.filter((r) => r.cell.endsWith(`:${block}`));
      return [block, { chance: same.length ? r4(wSum(same, "contactChance", "attempts")) : 1, severity: same.length && same.some((r) => r.touches) ? r4(wSum(same.filter((r) => r.touches), "contactSeverity", "touches")) : 1 }];
    }));
    const flat = (obj) => `{${Object.entries(obj).map(([k, v]) => `"${k}": ${typeof v === "object" ? JSON.stringify(v).replace(/,"/g, ", \"").replace(/":/g, "\": ") : v}`).join(", ")}}`;
    const replaceKey = (owner, key, value) => {
      const re = new RegExp(`("${key}": )\\{[^{}]*(\\{[^{}]*\\}[^{}]*)*\\}`);
      const start = text.indexOf(owner);
      if (start < 0) throw new Error(`no ${owner}`);
      const head = text.slice(0, start);
      const tail = text.slice(start).replace(re, `$1${value}`);
      text = head + tail;
    };
    const date = summary.date;
    if (args.residual) {
      // --compare --write --residual: only classes.cellFactor (and contact.norm) move, each measured cell by its own on/off (damped), the
      // era and class factors and the measured offsets, shares and norms as they are.
      // The passes answer about half a change of the factor (OVERTAKE-AI §10.3): --gain above 1 makes the step bigger.
      const DAMP_CELL = Number.isFinite(args.gain) ? args.gain : 0.9;
      const cf = JSON.parse(JSON.stringify(T.classes.cellFactor));
      results.filter((r) => !r.skipped && r.passesPerRace && r.passesPerRace.onOff > 0).forEach((r) => {
        const [cls, block] = r.cell.split(":");
        const before = cf[cls][block];
        const ppr = r.passesPerRace;
        let target = 1;
        if (args.stepQuick && ppr.quick > 0 && ppr.off > 0) {
          const [lo, hi] = args.stepQuick;
          target = Math.min((hi * ppr.quick) / ppr.off, Math.max((lo * ppr.quick) / ppr.off, 1));
        }
        cf[cls][block] = Math.round(Math.min(3, Math.max(0.005, before * Math.pow(target / ppr.onOff, DAMP_CELL))) * 1000) / 1000;
        process.stderr.write(`cellFactor ${r.cell}: ${before} -> ${cf[cls][block]} (on/off ${ppr.onOff.toFixed(3)}, target ${target.toFixed(3)}, step/quick ${ppr.ratio.toFixed(3)})
`);
      });
      const row = (obj) => `{${Object.entries(obj).map(([k, v]) => `"${k}": ${v}`).join(", ")}}`;
      text = text.replace(/("cellFactor": \{"\$comment": "[^"]*", )"power": \{[^}]*\}, "street": \{[^}]*\}, "balanced": \{[^}]*\}, "status": "measured", "date": "[^"]*", "races": \d+\}/,
        `$1"power": ${row(cf.power)}, "street": ${row(cf.street)}, "balanced": ${row(cf.balanced)}, "status": "measured", "date": "${summary.date}", "races": ${args.races}}`);
      // The touches' shape moves with the defender's decisions (OVT-2 D5): its normalisation is measured again with it.
      replaceKey("\"contact\": {\"$comment\": \"OVT-1", "norm", flat(norm));
      // claim.pace.norm per era block: the mean pace factor of its measured cells, weighted by attempts.
      const paceNorm = Object.fromEntries(blocks.map((block) => {
        const same = measured.filter((r) => r.cell.endsWith(`:${block}`) && Number.isFinite(r.paceNorm));
        return [block, same.length ? r4(wSum(same, "paceNorm", "attempts")) : 1];
      }));
      text = text.replace(/("pace": \{"beta": [0-9.]+, "clampSec": [0-9.]+, "norm": )\{[^}]*\}, "normStatus": "[a-z]+"(, "date": "[^"]*")?/, `$1${flat(paceNorm)}, "normStatus": "measured", "date": "${summary.date}"`);
      process.stderr.write(`claim.pace.norm: ${JSON.stringify(paceNorm)}
`);
      JSON.parse(text);
      fs.writeFileSync(PHYSICS, text);
      process.stderr.write(`written: classes.cellFactor, contact.norm (${summary.date})
`);
      return;
    }
    replaceKey("\"overlapOffset\": {\"$comment\"", "power", flat(offsets.power));
    replaceKey("\"overlapOffset\": {\"$comment\"", "street", flat(offsets.street));
    replaceKey("\"overlapOffset\": {\"$comment\"", "balanced", flat(offsets.balanced));
    text = text.replace(/("overlapOffset": \{"\$comment": "[^"]*", .*?"status": "measured", "date": )"[^"]*"(, "races": )\d+/, `$1"${date}"$2${args.races}`);
    text = text.replace(/("shareNorm": \{"\$comment": "[^"]*", )[^}]*\}/, `$1${Object.entries(share).map(([k, v]) => `"${k}": ${v}`).join(", ")}, "status": "measured", "date": "${date}", "races": ${args.races}}`);
    replaceKey("\"contact\": {\"$comment\": \"OVT-1", "norm", flat(norm));
    if (args.compare && args.calibrate) {
      // The class factors take the classes' departure from the mean (geometric mean 1 over the three), damped.
      const DAMP = 0.85;
      const usable = measured.filter((r) => r.passesPerRace.onOff > 0);
      const lnAll = usable.reduce((sum, r) => sum + Math.log(1 / r.passesPerRace.onOff), 0) / Math.max(1, usable.length);
      const lnClass = Object.fromEntries(CLASSES.map((cls) => {
        const own = usable.filter((r) => r.cell.startsWith(`${cls}:`));
        return [cls, own.length ? own.reduce((sum, r) => sum + Math.log(1 / r.passesPerRace.onOff), 0) / own.length - lnAll : 0];
      }));
      const lnMean = CLASSES.reduce((sum, cls) => sum + Math.log(T.classes.stepScaleFactor[cls]) + DAMP * lnClass[cls], 0) / CLASSES.length;
      const classFactor = Object.fromEntries(CLASSES.map((cls) => [cls, Math.round(Math.exp(Math.log(T.classes.stepScaleFactor[cls]) + DAMP * lnClass[cls] - lnMean) * 1000) / 1000]));
      text = text.replace(/("stepScaleFactor": )\{"power": [0-9.]+, "street": [0-9.]+, "balanced": [0-9.]+\}/, `$1{"power": ${classFactor.power}, "street": ${classFactor.street}, "balanced": ${classFactor.balanced}}`);
      process.stderr.write(`classes.stepScaleFactor: ${JSON.stringify(T.classes.stepScaleFactor)} -> ${JSON.stringify(classFactor)}\n`);
      T.eras.forEach((row) => {
        const key = `${row.from}-${row.to}`;
        const cellsOfRow = measured.filter((r) => (ERA_ROW_BLOCKS[key] || []).some((block) => r.cell.endsWith(`:${block}`)) && r.passesPerRace.onOff > 0);
        if (!cellsOfRow.length) return;
        // The row's own departure once the class factors have taken theirs.
        const g = Math.exp(DAMP * (cellsOfRow.reduce((sum, r) => sum + Math.log(1 / r.passesPerRace.onOff) - lnClass[r.cell.split(":")[0]], 0) / cellsOfRow.length));
        const factor = Math.round(Math.min(3, Math.max(0.5, row.stepScaleFactor * g)) * 1000) / 1000;
        const re = new RegExp(`(\\{"from": ${row.from}, "to": ${row.to}, "allowed".*?"stepScaleFactor": )[0-9.]+`);
        text = text.replace(re, `$1${factor}`);
        process.stderr.write(`stepScaleFactor ${key}: ${row.stepScaleFactor} -> ${factor}\n`);
      });
    }
    JSON.parse(text);
    fs.writeFileSync(PHYSICS, text);
    process.stderr.write(`written: overlapOffset, wake.shareNorm, contact.norm (${date})\n`);
  });
}
