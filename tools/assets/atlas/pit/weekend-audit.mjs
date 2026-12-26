/** RF-SIM-10/12/15, RF-WKD-01/02/03/05, RF-3D-03, RNF-05/06/07, SRS §7.2.
 * Run custom weekends in isolation, crossing the actual save, worker and
 * results boundaries. The mock storage is private to this process.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { flags, ids, out, get, staging, sha } from "./project-audit.mjs";
const quick = flags.includes("--quick");
const green = flags.includes("--green");
const traffic = flags.includes("--traffic") ? await import("./traffic-audit.mjs") : null;
assert.ok(
  traffic || (!flags.includes("--double") && !flags.includes("--natural")),
  "scenario requires --traffic",
);
const { packContext } = await get("engine/sim/simTestKit");
const { baseGrid, basePoints, prepareCustomSeason, refreshAtlasRounds, tracks } =
  await get("engine/customSeason");
const {
  seasonWorld,
  createCareer,
  weekendRaceArgs,
  completeRace,
  closeWeekend,
  startWeekend,
  simulateToRace,
  createWeekendSession,
  commitPracticeSession,
  commitQualifyingSession,
} = await get("engine/career");
const { runSessionToEnd, sessionResult } = await get("engine/sessionSim/index");
const { saveLocal, loadLocal, exportLongCode, importLongCode } = await get("engine/save");
const { circuitFor } = await get("engine/venue");
const { createRaceSession } = await get("engine/worker/raceSession");
const { mirrorOf } = await get("engine/worker/raceClient");
const { stepOnce } = await get("engine/sim/stepRace");
const { PHASE_NAMES, timeAtS } = await get("engine/sim/pitLane");

const save = (name, data) => writeFileSync(join(out, name + ".json"), JSON.stringify(data, null, 2));
const table = (name, rows) => {
  const keys = Object.keys(rows[0]);
  const quote = (s) => '"' + String(s ?? "").replaceAll('"', '""') + '"';
  const lines = rows.map((r) => keys.map((k) => quote(r[k])).join(","));
  writeFileSync(join(out, name + ".csv"), "\ufeff" + [keys.join(","), ...lines].join("\n") + "\n");
};
const year = 2014,
  seed = flags.find((v) => v.startsWith("--seed="))?.slice(7) || "atlas-pit-weekend-7.2";
const laps = Number(flags.find((v) => v.startsWith("--laps="))?.slice(7) ?? 4);
assert.ok(Number.isInteger(laps) && laps >= 4, "at least four laps");
const context = await packContext(),
  world = seasonWorld(context, year, seed);
const rounds = tracks.filter((t) => t.atlasId && !t.disabled).sort((a, b) => a.atlasId - b.atlasId);
const requested = Number(flags.find((v) => v.startsWith("--teams="))?.slice(8) ?? 10);
const teams = baseGrid(world).slice(0, requested),
  teamId = teams[0]?.id;
assert.ok(requested >= 2 && teams.length === requested, "choose 2 to 10 teams");
const field = teams.length * 2;
const personalized = await prepareCustomSeason(context, {
  world,
  seed,
  teamId,
  grid: teams,
  calendar: rounds.map(({ id }) => ({ id, laps })),
  points: basePoints(world),
  name: "Atlas stops",
});
const fresh = createCareer(context, { year, seed, teamId, personalized });
const memory = new Map();
globalThis.window = {
  localStorage: { setItem: (k, v) => memory.set(k, v), getItem: (k) => memory.get(k) ?? null },
};
function roundTrip(career) {
  assert.equal(saveLocal(career), true, "saveLocal");
  const copy = loadLocal();
  assert.equal(copy.round, career.round);
  const same = (source, target) => JSON.stringify(source) === JSON.stringify(target);
  assert.ok(same(copy.world.races, career.world.races), "calendar changed on save");
  assert.ok(same(copy.weekend, career.weekend), "weekend changed on save");
  return { copy, bytes: Buffer.byteLength([...memory.values()][0], "utf8") };
}

const initial = roundTrip(fresh);
const encoded = await exportLongCode(initial.copy);
const restored = await importLongCode(encoded);
if (!process.env.ATLAS_LAYOUT) assert.equal(rounds.length, staging ? 197 : 277);
assert.equal(restored.world.races.length, rounds.length);
const roundIds = restored.world.races.map((r) => r.atlasId);
const selected = roundIds.filter((id) => !ids.length || ids.includes(id));
assert.equal(selected.length, ids.length || rounds.length, "unknown or duplicate ID");
for (let i = 0; i < rounds.length; i++) {
  const a = fresh.world.races[i],
    b = restored.world.races[i];
  assert.equal(b.atlasRevision, a.atlasRevision);
  assert.deepEqual(b.atlasPit, a.atlasPit);
  const c = circuitFor(b, year);
  assert.equal(c.atlasId, b.atlasId);
  assert.equal(Boolean(c.pit?.atlas), Boolean(b.atlasPit), "pit fallback " + b.atlasId);
}
// Mimic a legacy career. Only an unstarted future weekend can be upgraded.
if (rounds.length > 2) {
  const old = structuredClone(restored);
  old.round = 1;
  startWeekend(old);
  for (const race of old.world.races.slice(0, 3)) delete race.atlasPit;
  const oldCopy = roundTrip(old).copy;
  await refreshAtlasRounds(oldCopy);
  assert.equal(oldCopy.world.races[0].atlasPit, undefined);
  assert.equal(oldCopy.world.races[1].atlasPit, undefined);
  assert.deepEqual(oldCopy.world.races[2].atlasPit, restored.world.races[2].atlasPit);
}

function sessions(career, id) {
  if (quick) {
    simulateToRace(career);
    return { practice: 0, qualifying: 0 };
  }
  const counts = {};
  for (const kind of ["practice", "qualifying"]) {
    const session = createWeekendSession(career, kind);
    assert.ok(session, "missing " + kind + " " + id);
    runSessionToEnd(session);
    const result = sessionResult(session);
    if (kind === "practice") commitPracticeSession(career, result, {});
    else commitQualifyingSession(career, result);
    counts[kind] = session.cars.length;
    assert.equal(session.cars.length, field);
    assert.ok(
      session.cars.every((c) => !c.best || Number.isFinite(c.best)),
      "nonfinite lap " + id,
    );
  }
  assert.equal(career.weekend.stage, "strategy");
  assert.equal(career.weekend.qualifying.order.length, field);
  return counts;
}

function simulate(args) {
  const session = createRaceSession();
  const create = session.handle({ type: "create", args });
  assert.equal(create.type, "created", create.message);
  const state = session.peek(),
    sim = state._sim,
    circuit = sim.lane.circuit,
    geo = sim.lane.geo;
  const mirror = mirrorOf(create);
  const observer = traffic?.observeTraffic(session, mirror, state);
  const id = state.race.atlasId;
  assert.deepEqual(mirror.race.atlasPit, state.race.atlasPit);
  assert.equal(circuitFor(mirror.race, year).pit, circuit.pit);
  assert.equal(state.cars.length, field);
  const called = new Set(),
    pending = new Map(),
    passes = [];
  let simultaneous = 0,
    steps = 0,
    scSteps = 0,
    wetStart = false;
  const record = (i, car) => {
    const lane = sim.lane.cars;
    const prof = lane.prof[i],
      s = lane.s[i];
    let pass = pending.get(i);
    if (!pass) {
      pass = {
        id,
        driver: car.id,
        team: car.teamId,
        entryLap: sim.laps[i],
        entered: lane.enteredAt[i],
        kmhIn: prof.v[0] * 3.6,
        kmhOut: prof.v[prof.N] * 3.6,
        box: lane.boxS[i],
        afterLine: lane.boxS[i] > geo.lineS,
        onLine: lane.boxS[i] === geo.lineS,
        stop: prof.tStop >= 0,
        phases: [],
        expected: 0,
        lineS: geo.lineS,
        total: geo.total,
        scheduled: 0,
        errorBox: 0,
        crossings: 0,
        backM: 0,
        stationary: 0,
        limiterMax: 0,
        overLimit: !!lane.over[i],
        queue: lane.queue[i],
        planned: Boolean(lane.plan[i]),
        initialCount: car.stops,
        initialSet: car.tyreSet,
        initialCompound: car.compound,
        limit: sim.lane.kmh,
        lastS: 0,
        closed: false,
      };
      passes.push(pass);
      pending.set(i, pass);
    }
    assert.ok(Number.isFinite(s) && s >= 0 && s <= geo.total + 0.001, "invalid pit distance " + id);
    if (s >= geo.limitFromS && s <= geo.limitToS)
      pass.limiterMax = Math.max(pass.limiterMax, lane.v[i] * 3.6);
    const name = PHASE_NAMES[lane.phase[i]];
    if (name !== pass.phases.at(-1)) pass.phases.push(name);
    if (name === "STATIONARY") {
      pass.stationary++;
      pass.errorBox = Math.max(pass.errorBox, Math.abs(s - lane.boxS[i]));
    }
    if (pass.planned && circuit.pit.atlas && prof.flow?.booking) {
      assert.equal(car.stops, pass.initialCount, "stop counted before crew work");
      assert.equal(car.tyreSet, pass.initialSet, "set changed before crew work");
      assert.equal(car.compound, pass.initialCompound, "compound changed before crew work");
    }
    pass.queue = lane.queue[i];
    pass.delay = prof.flow?.delay || 0;
    pass.lineDelay = prof.flow?.lineDelay || 0;
    const service = lane.stopFor[i] - (prof.flow ? pass.queue : 0);
    pass.scheduled =
      pass.entered + prof.T + (prof.tStop >= 0 ? service : 0) + pass.delay + sim.side.exitWait[i];
    pass.backM = Math.max(pass.backM, pass.lastS - s);
    pass.lastS = s;
    pass.expected =
      pass.entered +
      timeAtS(prof, geo.lineS) +
      (prof.tStop >= 0 && !pass.afterLine && !(circuit.pit.atlas && pass.onLine) ? service : 0) +
      pass.lineDelay;
  };
  while (!state.finished) {
    assert.ok(++steps < 100000, "race did not finish " + id);
    if (observer) observer.advance();
    else stepOnce(state);
    if (!sim.started) continue;
    if (state.safetyCar) scSteps++;
    if (!called.size && state.lap === 0 && state.cars.some((car) => car.compound === "wet"))
      wetStart = true;
    if (observer?.scenario !== "natural" && !called.size && (!green || (!state.safetyCar && !sim.red))) {
      const reps = new Map();
      for (const car of state.cars) if (!reps.has(car.teamId)) reps.set(car.teamId, car);
      // A car from every other team, crossing the whole row of boxes.
      const ordered = Array.from(reps.values()).sort((a, b) => a.boxSlot - b.boxSlot);
      const summoned =
        observer?.scenario === "double"
          ? state.cars
          : ordered.filter((_, k) => k % 2 === 0 || k === ordered.length - 1);
      for (const car of summoned) {
        const reply = session.handle({ type: "command", name: "requestPit", args: [car.id, null] });
        assert.equal(reply.type, "tick", reply.message);
        called.add(car.id);
      }
    }
    const occupied = new Set();
    state.cars.forEach((car, i) => {
      if (sim.inPit[i] && sim.lane.cars.prof[i]) {
        record(i, car);
        occupied.add(car.teamId);
      }
      const pass = pending.get(i);
      if (!pass) return;
      const lap = sim.laps[i] - pass.entryLap;
      if (lap > pass.crossings) {
        const timing = car.history.find((h) => h.lap === sim.laps[i] && !h.retired);
        pass.crossings = lap;
        pass.at = timing?.end;
        pass.error = Math.abs(pass.at - pass.expected);
      }
      if (!sim.inPit[i] || !sim.active[i]) {
        pass.closed = !sim.inPit[i];
        pass.end = sim.clock;
        pass.early = pass.scheduled - pass.end;
        pass.status = car.status;
        pass.services = car.stops - pass.initialCount;
        pending.delete(i);
      }
    });
    simultaneous = Math.max(simultaneous, occupied.size);
  }
  const done = session.handle({ type: "finish" });
  assert.equal(done.type, "finished", done.message);
  assert.ok(done.state.finished);
  for (const car of done.state.cars) {
    const laps = car.history.filter((h) => !h.retired);
    for (let j = 0; j < laps.length; j++) {
      assert.equal(laps[j].lap, j + 1, "lap skipped " + id);
      assert.ok(Number.isFinite(laps[j].end) && laps[j].end > laps[j].start, "invalid time " + id);
    }
  }
  const interactions = observer?.close();
  session.handle({ type: "dispose" });
  return {
    done: done.state,
    interactions,
    passes,
    simultaneous,
    called: called.size,
    steps,
    geo,
    source: circuit.pit.source,
    wetStart,
    scSteps,
  };
}

const report = [];
for (const id of selected) {
  let career = structuredClone(restored);
  career.round = roundIds.indexOf(id);
  career.weekend = null;
  const counts = sessions(career, id);
  const copy = roundTrip(career);
  career = copy.copy;
  const args = weekendRaceArgs(career);
  args.preStart = { formation: "skip" };
  const result = simulate(args);
  completeRace(career, result.done);
  const finished = roundTrip(career);
  const next = finished.copy;
  closeWeekend(next);
  const after = roundTrip(next);
  const classification = after.copy.season.results.find((r) => r.round === career.round + 1);
  assert.equal(classification.rows.length, field);
  assert.equal(classification.laps, laps);
  assert.equal(after.copy.round, career.round + 1);
  const passed = result.passes;
  const closed = passed.filter((p) => p.closed && p.status === "running");
  const row = {
    id,
    name: args.race.name,
    source: result.source,
    revision: args.race.atlasRevision,
    pitHash: args.race.atlasPit?.hash ?? null,
    ...counts,
    grid: classification.rows.length,
    ...(result.interactions || {}),
    wetStart: result.wetStart,
    scSteps: result.scSteps,
    steps: result.steps,
    called: result.called,
    passes: passed.length,
    completed: closed.length,
    teams: new Set(passed.map((p) => p.team)).size,
    simultaneous: result.simultaneous,
    stationary: passed.filter((p) => p.stationary > 0).length,
    retired: passed.filter((p) => p.status === "retired").length,
    queued: passed.filter((p) => p.queue > 0).length,
    speeding: passed.filter((p) => p.limit && p.limiterMax > p.limit + 0.001).length,
    unplannedSpeeding: passed.filter((p) => p.limit && p.limiterMax > p.limit + 0.001 && !p.overLimit)
      .length,
    before: closed.filter((p) => p.stop && !p.afterLine && !p.onLine).length,
    onLine: closed.filter((p) => p.stop && p.onLine).length,
    after: closed.filter((p) => p.stop && p.afterLine).length,
    skipped: closed.filter((p) => p.crossings !== 1).length,
    timing: closed.filter((p) => p.crossings === 1 && !(p.error < 0.001)).length,
    early: closed.filter((p) => p.early > 0.001).length,
    missedService: closed.filter((p) => p.stop && p.stationary === 0).length,
    missingCounter: closed.filter((p) => result.source === "atlas" && p.planned && p.services !== 1).length,
    prematureCounter: passed.filter(
      (p) => result.source === "atlas" && p.planned && !p.stationary && p.services > 0,
    ).length,
    offBox: closed.filter((p) => p.errorBox > 0.001).length,
    reversals: passed.filter((p) => p.backM > 0.001).length,
    maxReverse: Math.max(0, ...passed.map((p) => p.backM)),
    qualifyingBytes: copy.bytes,
    resultBytes: finished.bytes,
    afterBytes: after.bytes,
  };
  save("weekend-" + id, { row, passed });
  report.push(row);
  if (ids.length || id % 10 === 0)
    console.log(id, row.teams, row.simultaneous, row.completed, row.skipped, row.timing);
}
table("audit-weekends", report);
const stats = {
  year,
  seed,
  laps,
  field,
  quick,
  green,
  staging,
  venues: report.length,
  routes: sha(JSON.stringify(report.map((r) => [r.id, r.revision, r.pitHash]))).slice(0, 16),
  initialBytes: initial.bytes,
  longCode: encoded.length,
  maxResultBytes: Math.max(...report.map((r) => r.resultBytes)),
};
for (const name of [
  "steps",
  "passes",
  "completed",
  "stationary",
  "retired",
  "queued",
  "speeding",
  "unplannedSpeeding",
  "before",
  "onLine",
  "after",
  "skipped",
  "timing",
  "early",
  "missedService",
  "missingCounter",
  "prematureCounter",
  "offBox",
  "reversals",
]) {
  stats[name] = report.reduce((acc, r) => acc + r[name], 0);
}
stats.wetBehindSC = report.filter((r) => r.wetStart && r.scSteps > 0).map((r) => r.id);
stats.noSimultaneous = report.filter((r) => r.simultaneous < 2).map((r) => r.id);
stats.procedural = report.filter((r) => r.source !== "atlas").map((r) => r.id);
save("weekend-summary", stats);
console.log(stats);
assert.equal(
  stats.skipped +
    stats.timing +
    stats.offBox +
    stats.early +
    stats.missedService +
    stats.unplannedSpeeding +
    stats.missingCounter +
    stats.prematureCounter,
  0,
  "review pit crossings, limiter and service",
);
if (flags.includes("--strict")) assert.deepEqual(stats.procedural, [], "expected Atlas lane for each site");
if (!stats.procedural.length) assert.equal(stats.reversals, 0, "reversing inside Atlas lane");
