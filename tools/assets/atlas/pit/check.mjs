/** RF-SIM-10/12, RF-3D-02/03/04, RNF-05/07, SRS §7.2.
 * Offline extraction of the race pit path as seen by Race3D.
 * CLI entry point with geometry checks and reports: check.py.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import {
  flags as args,
  tag,
  ids,
  out,
  get,
  json,
  manager,
  sha,
  geometry,
  staging,
} from "./project-audit.mjs";
const { packContext } = await get("engine/sim/simTestKit");
const { atlasRace, baseGrid, basePoints, prepareCustomSeason, tracks } = await get("engine/customSeason");
const { circuitFor } = await get("engine/venue");
const { createCareer, seasonWorld, weekendRaceArgs } = await get("engine/career");
const { createStepRace } = await get("engine/sim/stepRace");
const { buildProfile, sampleProfile, timeAtS, PIT_LANE_BALANCE } = await get("engine/sim/pitLane");
const { dAt } = await get("engine/sim/trackTables");
const { laneAt, contractAt } = await get("components/raceClock");
const { loadSite } = await get("components/atlas/atlasData");
const { atlasSurface } = await get("three/atlas/race");
const { entryFrames, raceExitFrames } = await get("three/pitPathAudit");
const { onRacingLine } = await get("three/racingLine");
const { pitLanePose, pitBoxMetresOf, workingLaneOf } = await get("three/pitLanePose");
const { angleBetween, drawnYawTarget } = await get("three/drawnYaw");
const { carOnRoad, axisOffsetOf } = await get("three/assets/roadHeight");
const { poseAt } = await get("engine/trackGeometry");
const fps = 60,
  year = 2014,
  seed = "atlas-pit-7.2";
const cfg = PIT_LANE_BALANCE.entryApproach.view.workingLane;
const modes = ["entry", "limiter", "exit", "box"];
const columns = ["s", "x", "z", "yaw", "reference", "phase", "speed", "time", "progress", "offset"];
const { abs, min, max, hypot, sin, cos } = Math;

// Same progress as stepRace.advanceInLane. The timing tower's linear
// distance proxy trackShareAt is not the progress sent to the 3D view.
function shareAt(tables, geo, s) {
  const tau =
    s < geo.lineS
      ? min(0.999999, tables.pitEntryTau + ((1 - tables.pitEntryTau) * s) / geo.lineS)
      : (tables.pitExitTau * (s - geo.lineS)) / max(1e-9, geo.total - geo.lineS);
  return dAt(tables, tau);
}

function draw(entry, raw, c, dt) {
  const pose = onRacingLine(c, raw);
  pitLanePose(entry, pose, { target: 0, blend: 1 - Math.exp(-1.6 * dt), dt });
  const x = pose.x - sin(pose.heading) * entry.lateral,
    z = pose.y + cos(pose.heading) * entry.lateral;
  if (!entry.last) entry.yaw = pose.heading;
  else {
    const dx = x - entry.last.x,
      dz = z - entry.last.z;
    if (hypot(dx, dz) > 0.05) {
      const target = drawnYawTarget(pose, Math.atan2(dz, dx));
      entry.yaw += angleBetween(entry.yaw, target) * (1 - Math.exp(-14 * dt));
    }
  }
  entry.last = { x, z };
  entry.speed = pose.v;
  return { x, z, yaw: entry.yaw };
}

function paths(site, sim, shares) {
  const { geo, circuit: c, vLimit, baseLap, kmh } = sim.lane;
  const surface = atlasSurface(c, site.points);
  const files = [],
    values = [];
  const dt = 1 / fps;
  // Reproduce the hook on the last metres before crossing the entry line.
  const lead = entryFrames(c, year, 0.5, "race", { fps }).filter((f) => !f.pose.inPit);
  const tail = raceExitFrames(c, year, 0.5, { fps }).filter((f) => !f.pose.inPit);
  const joins = {};
  for (const boxSlot of [null, ...shares]) {
    const car = { boxSlot },
      stopping = boxSlot !== null;
    const box = stopping ? max(geo.limitFromS + 1, pitBoxMetresOf(c, car)) : null;
    const profile = buildProfile(c, { vLimit, baseLap, stopAt: box });
    const start = values.length / columns.length;
    // All teams use exactly the same fast lane. Retain the whole drive-
    // through once and the working-lane transitions for each team. Begin
    // damping before that window and keep the actual stationary position.
    const from = stopping ? max(0, box - cfg.shiftInM - cfg.queueReachM - 2) : 0;
    const to = stopping ? min(geo.total, box + cfg.shiftOutM + 2) : geo.total;
    const t0 = from <= 35 ? 0 : timeAtS(profile, from - 35);
    const t1 = to >= geo.total ? profile.T : timeAtS(profile, to);
    const entry = { last: null, lateral: 0, speed: 0, pitLaneMode: null };
    if (t0 === 0) for (const frame of lead) draw(entry, frame.pose, c, frame.dt);
    if (!stopping && lead.length) {
      const prev = lead.at(-1).pose;
      const { x, z } = entry.last;
      const across = axisOffsetOf(poseAt(c, prev.progress), x, z);
      joins.entry = { x, z, ground: carOnRoad(surface, prev.progress, across, c.length).y };
    }
    let last = null;
    const frames = new Map();
    function shot(k) {
      if (frames.has(k)) return frames.get(k);
      const time = max(0, min(profile.T, profile.tStop + k * sim.dt));
      const p = sampleProfile(profile, time);
      const s = k === 0 ? box : p.s;
      const value = {
        laneS: [time === 0 || time === profile.T ? s * 10 : Math.round(s * 10)],
        v: k === 0 ? 0 : p.v,
        time,
      };
      frames.set(k, value);
      return value;
    }
    function sample(t, standing = false) {
      // Use the same decimetre positions and time interpolation as
      // liveCarAt. The exact zero-speed point is held once at the box
      // because repeating the stationary frames adds no new footprint.
      const measurement = sampleProfile(profile, t);
      let { s, v } = measurement;
      if (stopping) {
        const k = Math.floor((t - profile.tStop) / sim.dt);
        const a = shot(k),
          b = shot(k + 1),
          f = (t - a.time) / (b.time - a.time || 1);
        s = contractAt(a, b, f, 0, f < 0.5 ? a : b).laneS;
        v = standing ? 0 : a.v + (b.v - a.v) * f;
      }
      const progress = shareAt(sim.tables, geo, s);
      const lane = laneAt(c, progress, s, { car, stopping });
      const pose = { ...lane, progress, laneS: s, inPit: true, v, stopped: standing };
      const { x, z, yaw } = draw(entry, pose, c, dt);
      if (!stopping && t === 0 && joins.entry) {
        joins.entry.distance = hypot(joins.entry.x - x, joins.entry.z - z);
      }
      if (s < from - 0.00001 || s > to + 0.00001) return;
      const reference = surface(progress);
      const mode = stopping ? 3 : s < geo.limitFromS ? 0 : s > geo.limitToS ? 2 : 1;
      values.push(s, x, z, yaw, reference, mode, v, t, progress, lane.laneOffset || 0);
      last = { x, z };
    }
    for (let i = 0; t0 + i * dt < t1 - 1e-8; i++) {
      const t = t0 + i * dt;
      if (stopping && t >= profile.tStop && t - dt < profile.tStop) sample(profile.tStop, true);
      sample(t);
    }
    sample(t1);
    if (!stopping && tail.length) {
      const first = tail[0].pose;
      const point = draw(entry, first, c, dt);
      const diff = axisOffsetOf(poseAt(c, first.progress), point.x, point.z);
      joins.exit = {
        ...point,
        ground: carOnRoad(surface, first.progress, diff, c.length).y,
        distance: hypot(last.x - point.x, last.z - point.z),
      };
    }
    files.push({
      boxSlot,
      box,
      start,
      end: values.length / columns.length,
      tStop: profile.tStop,
      T: profile.T,
    });
  }
  assert.ok(
    values.every(Number.isFinite) && files.every((f) => f.end > f.start),
    "invalid path " + site.id,
  );
  const data = new Float64Array(values);
  writeFileSync(join(out, "route-" + site.id + ".f64"), data);
  const { radius, ...lane } = geo;
  return {
    id: site.id,
    name: site.name,
    kind: site.kind,
    surface: site.surface,
    revision: site.revision,
    kmh,
    vLimit,
    baseLap,
    lane,
    working: workingLaneOf(c),
    files,
    columns,
    modes,
    joins,
    sha: sha(data),
    points: site.points.map(([x, y, z]) => [x, y, z]),
    pit: c.pit,
  };
}

const rounds = tracks.filter((t) => t.atlasId && !t.disabled).sort((a, b) => a.atlasId - b.atlasId);
if (!process.env.ATLAS_LAYOUT) assert.equal(rounds.length, staging ? 197 : 277);
const selected = rounds.map((r) => r.atlasId).filter((id) => !ids.length || ids.includes(id));
assert.equal(selected.length, ids.length || rounds.length, "unknown or duplicate ID");
const model = geometry(selected);
if (!args.includes("--reuse-routes")) {
  const context = await packContext(),
    world = seasonWorld(context, year, seed);
  const teams = baseGrid(world),
    teamId = teams[0].id;
  const personalized = await prepareCustomSeason(context, {
    world,
    seed,
    teamId,
    grid: teams,
    calendar: rounds.map(({ id }) => ({ id, laps: 4 })),
    points: basePoints(world),
    name: "Atlas pit 2014",
  });
  const career = createCareer(context, { year, seed, teamId, personalized });
  const reference = weekendRaceArgs(createCareer(context, { year, seed, teamId }));
  for (const id of selected) {
    const site = await loadSite(id);
    career.round = rounds.findIndex((r) => r.atlasId === id);
    career.weekend = null;
    const base = weekendRaceArgs(career);
    const cases = [base, { ...structuredClone(reference), race: base.race, seed: base.seed }];
    const [normal, extra] = cases.map((args) => createStepRace(structuredClone(args)));
    assert.equal(normal.cars.length, 20);
    assert.equal(extra.cars.length, 22);
    const shares = [...new Set([...normal.cars, ...extra.cars].map((c) => c.boxSlot))].sort(
      (a, b) => a - b,
    );
    assert.equal(shares.length, 19);
    const row = paths(site, normal._sim, shares);
    writeFileSync(join(out, "route-" + id + ".json"), JSON.stringify(row));
    if (id % 25 === 0 || ids.length) console.log("Profiles", id, row.lane.source, row.files.at(-1).end);
  }
  writeFileSync(
    join(out, "config.json"),
    JSON.stringify({ seed, year, fps, ids: selected, tag, columns, modes, hash: model.hash, staging }),
  );
}
if (!args.includes("--routes-only")) {
  const { extract } = await import("./mesh-audit.mjs");
  const config = json(join(out, "config.json"));
  assert.deepEqual(config.ids, selected);
  assert.equal(!!config.staging, staging);
  assert.deepEqual(config.columns, columns);
  for (const id of selected) {
    const route = json(join(out, "route-" + id + ".json"));
    if (args.includes("--reuse-routes")) {
      const circuit = circuitFor(atlasRace(await loadSite(id)), year);
      assert.deepEqual(route.pit, JSON.parse(JSON.stringify(circuit.pit)), "stale lane " + id);
      assert.deepEqual(
        route.working,
        JSON.parse(JSON.stringify(workingLaneOf(circuit))),
        "stale width " + id,
      );
    }
    await extract({ id, route, out, model: model.models[id], get, manager, sha });
    if (id % 25 === 0 || ids.length) console.log("GLB", id);
  }
  writeFileSync(join(out, "config.json"), JSON.stringify({ ...config, hash: model.hash }));
}
