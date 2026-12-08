// OVERTAKE-AI §10.7 (08/12/2026): how fights look on the road. Two measures over real races of the step mode:
//  1. "missed dives": a follower whose nose has reached the car ahead's rear wheel (overlap ≥ --ov car lengths) on the
//     inside of the next braking zone's corner, between its attack point and the turn-in, with no duel between the two -
//     and why (an attempt already made at that zone, a guard of openDuel, nothing at all);
//  2. "smoothness": lateral jerk, reversals of the lateral speed and target flips undone within a second for the cars in
//     a fight, and longitudinal jolts (|accel| over --jolt m/s²) of pairs side by side.
// Usage (from overcut/frontend): node scripts/overtake/fights.js "$(pwd)" <year> <circuit|-> <laps> <seeds> [--off name,..] [--on name,..]
const path = require("path");
const FRONTEND = process.argv[2];
const MANAGER = path.join(FRONTEND, "src", "modules", "overcutManager");
require(path.join(FRONTEND, "node_modules", "sucrase", "register"));
const physics = require(path.join(MANAGER, "data", "balance", "race-physics.json"));
const { fromQuickRace, stepOnce } = require(path.join(MANAGER, "engine", "sim"));
const { weekend, packContext } = require(path.join(MANAGER, "engine", "sim", "simTestKit"));
const { dAt } = require(path.join(MANAGER, "engine", "sim", "trackTables"));
const { inFight, LANE_NAMES } = require(path.join(MANAGER, "engine", "sim", "lateral"));
const { trackDataFor } = require(path.join(MANAGER, "engine", "trackData"));
const { rePassHeld } = require(path.join(MANAGER, "engine", "sim", "duel"));
const args = process.argv.slice(3);
const flag = (name, def) => {
  const k = args.indexOf(name);
  return k >= 0 ? args[k + 1] : def;
};
const [year, circuit, laps, seeds] = [Number(args[0]), args[1] === "-" ? null : args[1], Number(args[2] || 8), Number(args[3] || 4)];
const OV = Number(flag("--ov", 0.15));
const JOLT = Number(flag("--jolt", 12));
// From the leader's lap (2 leaves the start out: OVT-4's, §5.13).
const FROM = Number(flag("--from", 2));
const ZIG = Number(flag("--zig", 1.5));
const F = physics.duel.tactics.features;
(flag("--off", "") || "").split(",").filter(Boolean).forEach((k) => { F[k] = false; });
(flag("--on", "") || "").split(",").filter(Boolean).forEach((k) => { F[k] = true; });
const frac = (x) => x - Math.floor(x);
let dtG = 0.25;
(async () => {
  const context = await packContext();
  const miss = { situations: 0, attempted: 0, duelLater: 0, reasons: {} };
  const sm = { fightSec: 0, jerkSum: 0, jerkN: 0, jerkP95: [], reversals: 0, flips: 0, alongSec: 0, jolts: 0, latJumps: 0, pairs: 0, pairRev: 0 };
  let passes = 0, attempts = 0;
  for (let s = 1; s <= seeds; s += 1) {
    const w = weekend({ year, circuit, seed: `fights-${s}`, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    const n = sim.n;
    const L = sim.side.spec.carLength;
    const W = sim.side.spec.carWidth;
    const len = sim.tables.length;
    const dt = sim.dt;
    const attacks = sim.tables.attacks;
    const seen = new Set();
    const pend = [];
    const vLat = new Float64Array(n).fill(NaN);
    const aLat = new Float64Array(n).fill(NaN);
    const v = new Float64Array(n).fill(NaN);
    const lastSign = new Int8Array(n);
    const tgtSign = new Int8Array(n);
    const tgtAt = new Float64Array(n);
    const prevLat = new Float64Array(n).fill(NaN);
    const relPrev = new Float64Array(n * n).fill(NaN);
    const relSign = new Int8Array(n * n);
    const tDirPrev = new Int8Array(n);
    const lanePrev = new Int8Array(n);
    const tgtPrev = new Float64Array(n).fill(NaN);
    // Zigzag in the road's frame (racing line + lateral, so a car held on an edge that the line runs along is still):
    // turning points of the across-the-road place with a 0.25 m hysteresis; two within ZIG s is a zig-zag.
    const td = trackDataFor(sim.side.track);
    const roadAt = (i) => {
      const x = frac(sim.P[i]) * td.line.length;
      const k = Math.floor(x) % td.line.length;
      const k1 = (k + 1) % td.line.length;
      return td.line[k] + (td.line[k1] - td.line[k]) * (x - Math.floor(x)) + sim.lat[i];
    };
    const ext = new Float64Array(n).fill(NaN);
    const extDir = new Int8Array(n);
    const extAt = new Float64Array(n).fill(-1e9);
    const extLat = new Float64Array(n);
    const legLat = new Uint8Array(n);
    const hist = Array.from({ length: n }, () => []);
    let dumped = 0;
    // What each car had at the attack point it crossed last (gap to the car ahead, its role, the car).
    const atAP = new Map();
    const tauPrev = new Float64Array(n).fill(NaN);
    while (!state.finished && sim.leaderLap <= laps) {
      stepOnce(state);
      if (state.safetyCar || sim.red || sim.leaderLap < FROM) { prevLat.fill(NaN); v.fill(NaN); continue; }
      for (let i = 0; i < n; i += 1) {
        const t0 = tauPrev[i];
        tauPrev[i] = frac(sim.tau[i]);
        if (Number.isFinite(t0)) for (let k = 0; k < attacks.length; k += 1) {
          const at = attacks[k].tau;
          const t1 = frac(sim.tau[i]);
          if (t1 >= t0 ? at > t0 && at <= t1 : at > t0 || at <= t1) atAP.set(`${i}:${k}`, { gap: sim.gapS[i], gapM: sim.gapM[i], ahead: sim.ahead[i], role: sim.duelRole[i], lat: sim.lat[i] - (sim.ahead[i] >= 0 ? sim.lat[sim.ahead[i]] : 0), cool: sim.cooldownUntil[i] > sim.clock, pc: sim.pairCool && sim.ahead[i] >= 0 ? sim.pairCool[i * n + sim.ahead[i]] > sim.clock : false, why: sim.ahead[i] < 0 ? "" : [sim.duelRole[sim.ahead[i]] ? `aheadRole${sim.duelRole[sim.ahead[i]]}` : "", state.cars[i].teamId === state.cars[sim.ahead[i]].teamId ? "mates" : "", rePassHeld(state, i, sim.ahead[i]) ? "rePassHeld" : "", state.cars[i].tactics && state.cars[i].tactics.cleanAir ? "cleanAir" : "", sim.incident[i] !== null || sim.recoverUntil[i] > sim.clock || sim.offM[i] > 0 ? "recovering" : "", sim.claimTau[i] >= 0 ? "claimTau" : "", sim.tac && sim.tac.ckStage[i] === 1 ? "ck" : "", sim.tac && sim.tac.sbsOther[i] >= 0 ? "sbs" : "", sim.yellows.length ? "yellow" : "", sim.lapDiff[i] ? "lapDiff" : ""].filter(Boolean).join(",") });
        }
        if (!sim.active[i] || sim.inPit[i]) { prevLat[i] = NaN; v[i] = NaN; continue; }
        const lat = sim.lat[i];
        const fight = inFight(sim, i);
        if (fight) {
          const r = roadAt(i);
          if (!Number.isFinite(ext[i])) { ext[i] = r; extDir[i] = 0; }
          else if (extDir[i] === 0) { if (Math.abs(r - ext[i]) > 0.25) { extDir[i] = r > ext[i] ? 1 : -1; ext[i] = r; } }
          else if (extDir[i] > 0 ? r > ext[i] : r < ext[i]) { ext[i] = r; legLat[i] = legLat[i] || (Math.sign(sim.lat[i] - extLat[i]) === extDir[i] && Math.abs(sim.lat[i] - extLat[i]) > 0.25 ? 1 : 0); }
          else if (extDir[i] > 0 ? r < ext[i] - 0.25 : r > ext[i] + 0.25) {
            // Only legs the car's own lateral made (not a constant offset carried by the racing line's swing).
            const own = legLat[i];
            legLat[i] = 0;
            extLat[i] = sim.lat[i];
            // A turning point at ext[i]: the direction flips.
            if (sim.clock - extAt[i] < ZIG) sm.zigRaw = (sm.zigRaw || 0) + 1;
            if (own && sm.lastOwn && sm.lastOwn[i] && sim.clock - extAt[i] < ZIG) {
              sm.zig = (sm.zig || 0) + 1;
              if (process.env.ZTRACE && (sm.zd = (sm.zd || 0) + 1) <= Number(process.env.ZTRACE)) {
                console.log(`--- zig car ${i} t=${sim.clock.toFixed(2)} road ${r.toFixed(2)}`);
                hist[i].slice(-9).forEach((h) => console.log("   ", h));
              }
            }
            sm.turns = (sm.turns || 0) + 1;
            sm.lastOwn = sm.lastOwn || new Uint8Array(n);
            sm.lastOwn[i] = own;
            extAt[i] = sim.clock;
            extDir[i] = -extDir[i];
            ext[i] = r;
          }
        } else { ext[i] = NaN; extDir[i] = 0; }
        if (Number.isFinite(prevLat[i])) {
          const vl = (lat - prevLat[i]) / dt;
          if (fight) {
            sm.fightSec += dt;
            if (Number.isFinite(vLat[i])) {
              const al = (vl - vLat[i]) / dt;
              if (Number.isFinite(aLat[i])) {
                const j = Math.abs(al - aLat[i]) / dt;
                sm.jerkSum += j; sm.jerkN += 1; sm.jerkP95.push(j);
              }
              aLat[i] = al;
            }
            // A reversal: the lateral speed changes sign with more than 0.3 m/s each way.
            const sg = vl > 0.3 ? 1 : vl < -0.3 ? -1 : 0;
            const tgt = sim.side.target[i];
            const tDir = tgt - prevLat[i] > 0.05 ? 1 : tgt - prevLat[i] < -0.05 ? -1 : 0;
            if (sg !== 0 && lastSign[i] !== 0 && sg !== lastSign[i]) {
              sm.reversals += 1;
              const why = tDir !== 0 && tDir === sg && Math.abs(tgt - tgtPrev[i]) > 0.3 ? `target:${LANE_NAMES[lanePrev[i]]}>${LANE_NAMES[sim.latState[i]]}` : tDir === sg ? "steer-overshoot/line" : `solver(${LANE_NAMES[sim.latState[i]]})`;
              sm.why = sm.why || {};
              sm.why[why] = (sm.why[why] || 0) + 1;
              if (process.env.TRACE && why.startsWith(process.env.TRACE) && dumped < 4 && s === 1) {
                dumped += 1;
                console.log(`--- ${why} car ${i} t=${sim.clock.toFixed(2)}`);
                hist[i].slice(-10).forEach((h) => console.log("   ", h));
                console.log("    now lat", lat.toFixed(2), "tgt", tgt.toFixed(2), LANE_NAMES[sim.latState[i]], "role", sim.duelRole[i]);
              }
            }
            tDirPrev[i] = tDir;
            if (sg !== 0) lastSign[i] = sg;
            if (Math.abs(lat - prevLat[i]) > 2.5 * dt * 6) sm.latJumps += 1;
            // A target flip: the side of the target changes and changes back within a second.
            const t = sim.side.target[i];
            const ts = t > 0.5 ? 1 : t < -0.5 ? -1 : 0;
            if (ts !== tgtSign[i]) {
              if (sim.clock - tgtAt[i] < 1 && ts !== 0 && tgtSign[i] !== 0) sm.flips += 1;
              tgtSign[i] = ts; tgtAt[i] = sim.clock;
            }
          } else { aLat[i] = NaN; lastSign[i] = 0; }
          vLat[i] = vl;
        }
        prevLat[i] = lat;
        if (process.env.TRACE || process.env.ZTRACE) { const a0 = sim.ahead[i], b0 = sim.behind[i]; hist[i].push(`t=${sim.clock.toFixed(2)} road ${roadAt(i).toFixed(2)} lat ${lat.toFixed(2)} tgt ${sim.side.target[i].toFixed(2)} ${LANE_NAMES[sim.latState[i]]} role ${sim.duelRole[i]} other ${sim.duelOther[i]} | ahead ${a0} lat ${a0 >= 0 ? sim.lat[a0].toFixed(2) : "-"} d ${a0 >= 0 ? (frac(sim.P[a0] - sim.P[i]) * len).toFixed(1) : "-"} | behind ${b0} lat ${b0 >= 0 ? sim.lat[b0].toFixed(2) : "-"} d ${b0 >= 0 ? (frac(sim.P[i] - sim.P[b0]) * len).toFixed(1) : "-"} tow ${sim.tac.towSide[i]} cov ${sim.tac.coverSide[i]}`); if (hist[i].length > 12) hist[i].shift(); }
        lanePrev[i] = sim.latState[i];
        tgtPrev[i] = sim.side.target[i];
        // Longitudinal jolts of cars side by side with the car ahead.
        const a = sim.ahead[i];
        if (Number.isFinite(v[i]) && a >= 0 && sim.lapDiff[i] === 0) {
          const along = frac(sim.P[a] - sim.P[i]) * len;
          if (along < L && Math.abs(sim.lat[a] - sim.lat[i]) >= W) {
            sm.alongSec += dt;
            const acc = (sim.v[i] - v[i]) / dt;
            if (Math.abs(acc) > JOLT) sm.jolts += 1;
            if (sim.heldStep[i]) sm.held = (sm.held || 0) + 1;
            if (sim.heldStep[i] !== (sm.hPrev && sm.hPrev[i])) sm.hToggle = (sm.hToggle || 0) + 1;
            sm.hPrev = sm.hPrev || new Uint8Array(n);
            sm.hPrev[i] = sim.heldStep[i];
            // The car's own acceleration against the trace's: a jolt is the step's speed off its neighbours'.
            sm.accHist = sm.accHist || [];
            sm.accHist.push(Math.abs(acc));
            // The pair's relative speed changing sign: one car surging and dropping back alternately.
            const key = i * n + a;
            const rel = sim.v[i] - sim.v[a];
            const sg = rel > 0.5 ? 1 : rel < -0.5 ? -1 : 0;
            if (Number.isFinite(relPrev[key])) { sm.pairs += 1; if (sg !== 0 && relSign[key] !== 0 && sg !== relSign[key]) sm.pairRev += 1; }
            if (sg !== 0) relSign[key] = sg;
            relPrev[key] = rel;
          }
        }
        v[i] = sim.v[i];
        // Missed dives.
        if (a < 0 || sim.lapDiff[i] !== 0 || sim.inPit[a]) continue;
        const gapC = frac(sim.P[a] - sim.P[i]) * len;
        const ov = 1 - gapC / L;
        if (!(ov >= OV) || ov > 1.2) continue;
        const pi = frac(sim.P[i]);
        // The zone whose window (its attack point, 160 m before braking, to its turn-in) the car is in.
        let z = -1, toBrake = 0;
        for (let k = 0; k < attacks.length; k += 1) {
          const brake = frac(dAt(sim.tables, attacks[k].tau) + 160 / len);
          const entryM = attacks[k].entryTau !== undefined ? frac(dAt(sim.tables, attacks[k].entryTau) - brake) * len : 0;
          const since = frac(pi - brake) * len;
          if (since >= len - 160 || since <= Math.min(entryM, 200)) { z = k; toBrake = since >= len - 160 ? len - since : -since; break; }
        }
        if (z < 0) continue;
        const zone = attacks[z];
        const dLat = sim.lat[i] - sim.lat[a];
        if (Math.abs(dLat) < 0.5 * W || Math.sign(dLat) !== (zone.sign || 1)) continue;
        const key = `${i}:${a}:${z}:${sim.laps[i]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        miss.situations += 1;
        const id = state.cars[i].id;
        const lap = sim.laps[i] + 1;
        const tried = state.duels.some((d) => d.attacker === id && d.corner === zone.corner && d.lap === lap && d.chance !== undefined);
        const inDuel = sim.duelOther[i] === a && sim.duelRole[i] !== 0;
        if (tried || inDuel) {
          miss.attempted += 1;
          pend.push({ i, a, z, lap, id, corner: zone.corner, ov, tried });
          continue;
        }
        const r = [];
        if (sim.cooldownUntil[i] > sim.clock) r.push("cooldown");
        if (sim.pairCool && sim.pairCool[i * n + a] > sim.clock) r.push("pairCool");
        if (sim.claimTau && sim.claimTau[i] >= 0) r.push("claimTau");
        if (sim.tac && sim.tac.ckStage[i] === 1) r.push("ckStage");
        if (sim.tac && sim.tac.sbsOther[i] >= 0) r.push("sbs");
        if (sim.duelRole[i] !== 0) r.push(`role${sim.duelRole[i]}`);
        r.push(toBrake < 0 ? "inBraking" : "approach");
        const ap = atAP.get(`${i}:${z}`);
        if (ap) {
          if (ap.ahead !== a) r.push("otherCarAtAP");
          else if (ap.role !== 0) r.push("duelAtAP");
          else if (ap.cool || ap.pc) r.push("coolAtAP");
          else if (ap.gap > 0.5) r.push(`gapAtAP>${ap.gap > 1 ? 1 : 0.5}`);
          else r.push(`closeAtAP:${ap.why || "?"}`);
          if (process.env.DBG) console.log(JSON.stringify({ toBrake: Math.round(toBrake), ov: +ov.toFixed(2), dLat: +dLat.toFixed(2), ap: { gap: +ap.gap.toFixed(3), gapM: +ap.gapM.toFixed(1), lat: +ap.lat.toFixed(2) }, kind: zone.kind, corner: zone.corner, lap, t: +sim.clock.toFixed(1) }));
        }
        const reason = r.join("+");
        miss.reasons[reason] = (miss.reasons[reason] || 0) + 1;
      }
    }
    // How the attempts of those situations ended (the logged row: outcome, owner at the apex, overlap achieved).
    pend.forEach((p) => {
      const rows = state.duels.filter((d) => d.attacker === p.id && d.corner === p.corner && d.lap === p.lap && d.chance !== undefined);
      const d = rows[rows.length - 1];
      const k = d ? `${d.outcome}${d.owner !== undefined ? `/owner${d.owner}` : ""}${d.ovAch !== undefined ? (d.ovAch >= 0.3 ? "/ach≥0.3" : "/ach<0.3") : ""}` : "inDuelNoRow";
      miss.outcomes = miss.outcomes || {};
      miss.outcomes[k] = (miss.outcomes[k] || 0) + 1;
    });
    if (sim.tac && sim.tac.diveStats) {
      const D = sim.tac.diveStats;
      miss.dive = miss.dive || { situations: 0, dived: 0, opened: 0, straight: 0, upgraded: 0, upgradedPass: 0, reasons: {} };
      ["situations", "dived", "opened", "straight", "upgraded", "upgradedPass"].forEach((k) => { miss.dive[k] += D[k]; });
      Object.entries(D.reasons).forEach(([k, v]) => { miss.dive.reasons[k] = (miss.dive.reasons[k] || 0) + v; });
      miss.dive.waits = miss.dive.waits || {};
      Object.entries(D.waits || {}).forEach(([k, v]) => { miss.dive.waits[k] = (miss.dive.waits[k] || 0) + v; });
      miss.diveRows = (miss.diveRows || []).concat(state.duels.filter((d) => d.dive));
    }
    attempts += state.duels.filter((d) => d.chance !== undefined).length;
    passes += state.events.filter((e) => e.type === "pass" && !e.switchback).length;
  }
  sm.jerkP95.sort((x, y) => x - y);
  const p95 = sm.jerkP95.length ? sm.jerkP95[Math.floor(sm.jerkP95.length * 0.95)] : 0;
  console.log(`${year} ${circuit || "first"} laps≤${laps} seeds ${seeds} ov≥${OV}  attempts ${attempts} passes ${passes}`);
  console.log(`missed-dive situations ${miss.situations}: attempted ${miss.attempted}; not attempted ${miss.situations - miss.attempted}`, JSON.stringify(miss.reasons));
  console.log("  attempted ->", JSON.stringify(miss.outcomes));
  if (miss.dive) {
    const rows = miss.diveRows || [];
    const by = {};
    rows.forEach((d) => { const k = `${d.dive}:${d.outcome}${d.owner !== undefined ? `/owner${d.owner}` : ""}`; by[k] = (by[k] || 0) + 1; });
    console.log("  dive planner:", JSON.stringify(miss.dive), "rows", JSON.stringify(by));
  }
  console.log(`fight ${sm.fightSec.toFixed(0)} s: jerk mean ${(sm.jerkSum / Math.max(1, sm.jerkN)).toFixed(1)} p95 ${p95.toFixed(1)} m/s³; reversals ${(sm.reversals / Math.max(1, sm.fightSec)).toFixed(3)}/s; target flips <1 s ${(sm.flips / Math.max(1, sm.fightSec) * 60).toFixed(2)}/min; lateral jumps ${sm.latJumps}; zigzags (road frame, two turns < ${ZIG} s) ${(((sm.zig || 0) / Math.max(1, sm.fightSec)) * 60).toFixed(2)}/min (any ${(((sm.zigRaw || 0) / Math.max(1, sm.fightSec)) * 60).toFixed(2)}/min); turns ${(((sm.turns || 0) / Math.max(1, sm.fightSec)) * 60).toFixed(1)}/min`);
  console.log("  reversals by cause", JSON.stringify(Object.entries(sm.why || {}).sort((x, y) => y[1] - x[1]).slice(0, 14)));
  const ah = (sm.accHist || []).sort((x, y) => x - y);
  console.log(`  alongside: held ${(((sm.held || 0) * dtG) / Math.max(1, sm.alongSec)).toFixed(3)} of the time, held/free toggles ${(((sm.hToggle || 0)) / Math.max(1, sm.alongSec)).toFixed(3)}/s, |acc| p50 ${ah.length ? ah[Math.floor(ah.length / 2)].toFixed(1) : 0} p95 ${ah.length ? ah[Math.floor(ah.length * 0.95)].toFixed(1) : 0}`);
  console.log(`alongside ${sm.alongSec.toFixed(0)} s: jolts >${JOLT} m/s² ${(sm.jolts / Math.max(1, sm.alongSec)).toFixed(3)}/s; relative-speed reversals ${(sm.pairRev / Math.max(1, sm.alongSec)).toFixed(3)}/s`);
})();
