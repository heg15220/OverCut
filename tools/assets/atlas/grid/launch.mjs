/** RF-SIM-10, RF-3D-02/03/04, RNF-05/07, SRS §7.2.
 * Run the engine and a second independent race through the worker adapter.
 * No saves are created. The 22-car control uses the 2014 opening event.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import {
  config,
  dir,
  get,
  grid,
  save,
  tracks as selected,
  year,
  seed,
  fieldSizes,
  fps,
} from "./project.mjs";
const { circuitFor } = await get("engine/venue");
const { gridSlotOf, positionAt, gridOf, roadRoomAt } = await get("engine/trackData");
const { poseAt } = await get("engine/trackGeometry");
const { baseGrid, basePoints, prepareCustomSeason, tracks } = await get("engine/customSeason");
const { packContext } = await get("engine/sim/simTestKit");
const { createCareer, seasonWorld, weekendRaceArgs } = await get("engine/career");
const { createStepRace, stepOnce, snapshot } = await get("engine/sim/stepRace");
const { createRaceSession } = await get("engine/worker/raceSession");
const { mirrorOf, applyTick } = await get("engine/worker/raceClient");
const { liveCarAt, carAt } = await get("components/raceClock");
const { onRacingLine } = await get("three/racingLine");
const { createSafetyPass, boxSpecFor, wakePullOuts } = await get("three/viewOverlap");
const { drawnYawTarget, engineYawOf, angleBetween } = await get("three/drawnYaw");
const { default: pitLanePose } = await get("three/pitLanePose");
const { axisOffsetOf, carOnRoad } = await get("three/assets/roadHeight");
const { atlasSurface } = await get("three/atlas/race");
const { loadSite } = await get("components/atlas/atlasData");
const dt = 1 / fps;
const smooth = (k) => 1 - Math.exp(-k * dt);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function parked(c, slot, surface) {
  const g = gridSlotOf(c, slot, slot + 1);
  const calc = positionAt(c, g.P, g.lat);
  const center = carAt({ grid: slot + 1 }, -1, c);
  assert.ok(center.onGrid && Math.hypot(center.x - calc.x, center.y - calc.y) < 1e-6);
  assert.ok(Math.abs(calc.axisOffset - g.axis) < 1e-5, "a slot was clipped at the track edge");
  center.road = carOnRoad(surface, g.P, calc.axisOffset, c.length);

  // Comparison with the generic grid from race-sim.json before the Atlas
  // correction. It was offset from the fast line instead of the road axis.
  const q = -(grid.poleBackMetres + grid.gapMetres * slot) / c.length;
  const prev = positionAt(c, q, (slot % 2 ? 1 : -1) * grid.staggerMetres);
  prev.heading = poseAt(c, q).heading;
  prev.road = carOnRoad(surface, q, prev.axisOffset, c.length);
  return { center, prev };
}

function engine(args, site, n) {
  const state = createStepRace(args),
    sim = state._sim,
    c = sim.side.track;
  assert.equal(state.cars.length, n);
  assert.equal(c.atlasId, site.id);
  const options = gridOf(c);
  assert.ok(options.fromCentre && options.source === "atlas");
  const surface = atlasSurface(c, site.points);
  const start = state.cars.map((car, i) => {
    const p = carAt(car, -1, c),
      q = positionAt(c, sim.P[i], sim.lat[i]);
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6, "pre-start position differs from engine");
    return { id: car.id, grid: car.grid, team: car.teamId };
  });
  let count = 0;
  while (!sim.started && count++ < 200) stepOnce(state);
  assert.ok(sim.started, "start did not advance");
  const samples = [];
  for (let step = 1; step <= 8; step++) {
    assert.ok(Math.abs(sim.clock - step * 0.25) < 1e-6);
    const publicSnapshot = snapshot(state);
    const row = state.cars.map((car, i) => {
      const P = sim.P[i],
        lat = sim.lat[i],
        p = positionAt(c, P, lat);
      const road = carOnRoad(surface, P, p.axisOffset, c.length);
      const weave = publicSnapshot[i].weave || 0;
      const view = positionAt(c, P, lat + weave);
      return { x: p.x, y: p.y, vx: view.x, vz: view.y, weave, heading: p.heading, road };
    });
    samples.push({ t: sim.clock, row });
    if (step < 8) stepOnce(state);
  }
  assert.ok(
    !state.events.some((e) => ["impact", "contact", "partDamage", "collision"].includes(e.type)),
    "launch contact at " + site.id,
  );
  const slots = Array.from({ length: n }, (_, k) => parked(c, k, surface));
  return { n, start, samples, slots, wet: !!state.wetStart };
}

// Mirror the Race3D pose calculation at 60 Hz. In particular, account for
// yaw damping, acceleration pitch/roll and the final visual safety pass.
function interpolated(args, site, n) {
  const id = site.id;
  const session = createRaceSession();
  const res = session.handle({ type: "create", args });
  if (res.type !== "created") throw Error("session failed " + res.message);
  const mirror = mirrorOf(res);
  const c = circuitFor(mirror.race, year);
  if (c.atlasId !== id || mirror.cars.length !== n) throw Error("bad setup " + id);
  let attempts = 0;
  while (mirror.clock < 2.25) {
    if (++attempts > 200) throw Error("worker start stalled at " + id);
    const t = session.handle({ type: "step", seconds: 2.25 });
    if (t.type !== "tick") throw Error(t.message || t.type);
    applyTick(mirror, t);
  }
  const surface = atlasSurface(c, site.points);
  const safety = createSafetyPass();
  const entries = mirror.cars.map(() => ({ lateral: 0, latAcc: 0, lonAcc: 0 }));
  const data = new Float32Array(fps * 2 * n * 8);
  let at = 0,
    fixes = 0,
    peakPush = 0,
    firstMotion = 0;
  const field = mirror.cars.map((t) => [t.grid, t.id, t.teamId]);
  for (let frame = 0; frame <= 2 * fps; frame++) {
    const tau = frame / fps;
    const items = mirror.cars.map((car) => ({
      car,
      pose: onRacingLine(c, liveCarAt(mirror, car, tau, c)),
    }));
    const ordered = items
      .map((v) => ({ ...v, metres: v.pose.progress * c.length }))
      .sort((a, b) => b.metres - a.metres);
    const target = wakePullOuts(ordered);
    const drawn = [];
    for (let i = 0; i < n; i++) {
      const { car, pose } = items[i];
      const e = entries[i];
      if (pose.gone || pose.inPit || pose.parked || pose.garage || engineYawOf(pose))
        throw Error(
          "nonstandard motion " + id + " " + JSON.stringify([i, frame, car.id, car.status, pose]),
        );
      pitLanePose(e, pose, { target: target.get(car.id) ?? 0, blend: smooth(1.6) });
      const x = pose.x - Math.sin(pose.heading) * e.lateral,
        z = pose.y + Math.cos(pose.heading) * e.lateral;
      if (!frame) {
        e.yaw = pose.heading;
        e.pitch = e.roll = 0;
      } else {
        const dx = x - e.last.x,
          dz = z - e.last.z,
          travel = Math.hypot(dx, dz);
        if (frame === 1) firstMotion = Math.max(firstMotion, travel);
        const speed = Number.isFinite(pose.v) ? pose.v : travel / dt;
        const impacted = engineYawOf(pose),
          yaw = drawnYawTarget(pose, Math.atan2(dz, dx));
        const dyaw = travel > 0.05 || impacted ? angleBetween(e.yaw, yaw) * smooth(impacted ? 40 : 14) : 0;
        e.yaw += dyaw;
        e.latAcc += ((speed * dyaw) / dt - e.latAcc) * smooth(5);
        e.lonAcc += ((speed - (e.speed ?? speed)) / dt - e.lonAcc) * smooth(4);
        e.speed = speed;
        e.pitch = Number.isFinite(pose.pitch)
          ? clamp((-pose.pitch * Math.PI) / 180, -0.06, 0.04)
          : clamp(e.lonAcc * 0.0016, -0.045, 0.03);
        e.roll = Number.isFinite(pose.roll)
          ? -Math.sign(e.latAcc) * Math.min(0.09, (Math.abs(pose.roll) * Math.PI) / 180)
          : clamp(-e.latAcc * 0.0028, -0.075, 0.075);
      }
      e.last = { x, z };
      const center = poseAt(c, pose.progress);
      const axis = axisOffsetOf(center, x, z);
      const room = roadRoomAt(c, pose.progress);
      const road = carOnRoad(surface, pose.progress, axis, c.length);
      const lane = {
        nx: -Math.sin(center.heading),
        nz: Math.cos(center.heading),
        axis,
        lo: room.lo,
        hi: room.hi,
      };
      if (frame)
        drawn.push({
          id: car.id,
          x,
          z,
          heading: e.yaw,
          along: (((pose.progress % 1) + 1) % 1) * c.length,
          road: lane,
        });
      e.road = road;
    }
    if (!frame) continue;
    const corrections = safety.frame(drawn, { ...boxSpecFor(year), time: tau }, dt);
    for (let i = 0; i < n; i++) {
      const e = entries[i],
        p = drawn[i],
        r = e.road;
      const { dx, dz } = corrections.get(p.id) || { dx: 0, dz: 0 };
      const push = Math.hypot(dx, dz);
      if (push > 0.0001) fixes++;
      peakPush = Math.max(peakPush, push);
      data.set(
        [p.x + dx, p.z + dz, p.heading, r.y, r.pitch + e.pitch, r.roll - e.roll, push, p.road.axis],
        at,
      );
      at += 8;
    }
  }
  if (!data.every(Number.isFinite) || at !== data.length) throw Error("NaN " + id);

  writeFileSync(join(dir, "view-" + id + "-" + n + ".f32"), data);
  session.handle({ type: "dispose" });
  return { field, fixes, peakPush, firstMotion };
}

const context = await packContext();
const rounds = tracks.filter((t) => t.atlasId && !t.disabled).sort((a, b) => a.atlasId - b.atlasId);
// The calendar stays complete even in a subset test, keeping per-round
// seeds unchanged when reproducing a single launch.
const calendar = rounds.map(({ id }) => ({ id, laps: 4 }));
const world = seasonWorld(context, year, seed);
const teams = baseGrid(world),
  teamId = teams[0].id;
const personalized = await prepareCustomSeason(context, {
  world,
  seed,
  grid: teams,
  calendar,
  points: basePoints(world),
  teamId,
  name: "Atlas 2014",
});
const career = createCareer(context, { year, seed, teamId, personalized });
const reference = weekendRaceArgs(createCareer(context, { year, seed, teamId }));
assert.equal(reference.grid.length, 22);
save("config", config);
for (const { id, name, kind, surface, width } of selected) {
  career.round = rounds.findIndex((r) => r.atlasId === id);
  assert.ok(career.round >= 0, "missing round " + id);
  career.weekend = null;
  const site = await loadSite(id);
  const base = weekendRaceArgs(career);
  const games = [];
  for (const n of fieldSizes) {
    const args = n === 22 ? { ...structuredClone(reference), race: base.race, seed: base.seed } : base;
    args.preStart = { formation: "skip" };
    const start = engine(structuredClone(args), site, n);
    const view = interpolated(structuredClone(args), site, n);
    assert.deepEqual(
      start.start.map((r) => r.id),
      view.field.map((t) => t[1]),
    );
    games.push({ ...start, ...view });
  }
  assert.deepEqual(games[0].slots, games[1].slots.slice(0, 20));
  save("race-" + id, { id, name, kind, surface, width, games });
  if (id % 25 === 0) console.log("Launch samples", id);
}
