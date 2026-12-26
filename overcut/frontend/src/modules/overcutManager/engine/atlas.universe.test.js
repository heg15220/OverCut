/** RF-CAR-02/03 RF-SIM-01 RF-3D-02/03 RNF-05/06/07 SRS §7.2.
 * Run with ATLAS_RACE_ALL=1 to validate a long calendar end to end.
 * Four entries limit CPU time without replacing the live race simulation.
 */
import { packContext } from "./sim/simTestKit";
import { createCareer, closeWeekend, completeRace, weekendRaceArgs, seasonWorld } from "./career";
import { createRaceSession } from "./worker/raceSession";
import { mirrorOf } from "./worker/raceClient";
import { baseGrid, basePoints, prepareCustomSeason, tracks } from "./customSeason";
import { decodeHalves, encodeHalves } from "./atlasPath";
import { circuitFor } from "./venue";
import { trackDataFor } from "./trackData";
import { saveLocal, loadLocal } from "./save";
import { loadSite } from "../components/atlas/atlasData";
import models from "../data/atlasModels.json";

const live = process.env.ATLAS_RACE_ALL === "1";
const rounds = tracks.filter(t => t.atlasId && !t.disabled);

test("RF-3D-03 RNF-06 | a full Atlas calendar keeps the surveyed position after a save", async () => {
  const context = await packContext();
  const year = 2013, seed = "atlas-7.2";
  const world = seasonWorld(context, year, seed);
  const grid = baseGrid(world).slice(0, 2);
  const teamId = grid[0].id;
  const calendar = rounds.map(({ id }) => ({ id, laps: 1 }));
  const personalized = await prepareCustomSeason(context, {
    world, seed, grid, calendar, points: basePoints(world), teamId, name: "Atlas"
  });
  const career = createCareer(context, { year, seed, teamId, personalized });
  expect(saveLocal(career)).toBe(true);
  const saved = loadLocal();
  expect(saved.world.races).toHaveLength(277);
  for (const [k,race] of saved.world.races.entries()) {
    const site = await loadSite(rounds[k].atlasId);
    const circuit = circuitFor(race, year);
    const data = trackDataFor(circuit);
    expect(race.atlasRevision).toEqual(site.revision);
    // RF-SIM-12 RF-3D-03 §7.2. The car, saved season and exported
    // service deck must all refer to the same registered lane.
    expect(race.atlasPit.revision).toBe(site.revision);
    expect(race.atlasPit.hash).toBe(models.models[site.id].survey.pit.hash);
    expect(circuit.pit).toMatchObject({ atlas:true, source:"atlas", kind:race.atlasPit.kind });
    expect(circuit.atlasId).toBe(site.id);
    expect(circuit.points.length).toBe(site.points.length);
    expect(circuit.simulatedLap).toBeGreaterThan(0);
    for (let i=0; i<site.points.length; i++) {
      const [x,,z] = site.points[i], p = circuit.points[i];
      if (!(Math.hypot(p.x-x,p.y-z) <= 0.071) ||
          !(Math.abs(data.line[i]) < site.width/2) ||
          !(circuit.distShare[i+1] > circuit.distShare[i])) {
        throw Error(site.name + " invalid path or racing line at " + i);
      }
    }
    // The smoke test also crosses the worker boundary. Only full calendar
    // simulation needs ATLAS_RACE_ALL.
    if (!live && k > 0) continue;
    expect(saved.round).toBe(k);
    const session = createRaceSession();
    const reply = session.handle({type:"create", args:weekendRaceArgs(saved)});
    if (reply.type !== "created") throw Error(site.name + ": " + reply.message);
    const state = mirrorOf(reply);
    // Like LiveRace.stepSource, rebuild solely from the public mirror.
    const display = circuitFor(state.race, state.year);
    expect(display.atlasId).toBe(site.id);
    expect(state.race.atlasPit.hash).toBe(race.atlasPit.hash);
    expect(display.pit.path).toEqual(circuit.pit.path);
    expect(display.points).toBe(circuit.points);
    expect(state.race.date).toBe(race.date);
    expect(session.peek()._sim.field.surface.elevations).toEqual(race.atlasElevationCm.map(y => y / 100));
    const weather = state.weather;
    const sun = weather.sunElevation[0];
    const indoor = site.id === 74;
    expect(indoor ? [weather.forecast, sun] : [weather.solarTrack, Number.isFinite(sun)])
      .toEqual(indoor ? [0, null] : [true, true]);
    const end = session.handle({type:"finish"});
    if (end.type !== "finished") throw Error(site.name + ": " + end.message);
    completeRace(saved, end.state);
    session.handle({type:"dispose"});
    closeWeekend(saved);
    const result = saved.season.results[k];
    if (!end.state.finished || result?.rows.length !== 4 || result.laps !== 1) {
      throw Error(site.name + " could not complete its race");
    }
  }
  expect(Boolean(saved.review?.champion)).toBe(live);
}, live ? 1200000 : 90000);

test("RF-3D-03 RNF-06 half widths survive the save within half a decimetre and bound the racing line", () => {
  const halves = [4.2, 5.55, 9, 12.75];
  decodeHalves(encodeHalves(halves)).forEach((v, i) => expect(Math.abs(v - halves[i])).toBeLessThanOrEqual(0.0501));
});
