/** RF-CAR-02/03 RF-SIM-01 RF-3D-02/03 RNF-05/06/07 SRS §7.2.
 * Run with ATLAS_RACE_ALL=1 to validate a long calendar end to end.
 * Four entries limit CPU time without replacing the live race simulation.
 */
import { packContext } from "./sim/simTestKit";
import { createCareer, closeWeekend, completeRace, weekendRaceArgs, seasonWorld } from "./career";
import { createRaceSession } from "./worker/raceSession";
import { mirrorOf } from "./worker/raceClient";
import { baseGrid, basePoints, prepareCustomSeason, tracks } from "./customSeason";
import { circuitFor } from "./venue";
import { trackDataFor } from "./trackData";
import { saveLocal, loadLocal } from "./save";
import { loadSite } from "../components/atlas/atlasData";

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
  expect(saved.world.races).toHaveLength(149);
  for (const [k,race] of saved.world.races.entries()) {
    const site = await loadSite(rounds[k].atlasId);
    const circuit = circuitFor(race, year);
    const data = trackDataFor(circuit);
    expect(race.atlasRevision).toEqual(site.revision);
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
    if (live || k === 0) {
      expect(saved.round).toBe(k);
      const session = createRaceSession();
      const reply = session.handle({type:"create", args:weekendRaceArgs(saved)});
      if (reply.type !== "created") throw Error(site.name + ": " + reply.message);
      const state = mirrorOf(reply);
      // Like LiveRace.stepSource, rebuild solely from the public mirror.
      const display = circuitFor(state.race, state.year);
      expect(display.atlasId).toBe(site.id);
      expect(display.points).toBe(circuit.points);
      expect(state.race.date).toBe(race.date);
      expect(session.peek()._sim.field.surface.elevations).toEqual(race.atlasElevationCm.map(y => y / 100));
      if (site.id === 74) {
        expect(state.weather.forecast).toBe(0);
        expect(state.weather.sunElevation[0]).toBeNull();
      } else {
        expect(state.weather.solarTrack).toBe(true);
        expect(Number.isFinite(state.weather.sunElevation[0])).toBe(true);
      }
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
  }
  if (live) expect(saved.review.champion).toBeTruthy();
}, live ? 900000 : 60000);
