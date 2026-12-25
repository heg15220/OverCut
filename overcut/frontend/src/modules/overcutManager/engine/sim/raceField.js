// RF-SIM-11. The race owns the live field in _sim. Use distance along the
// circuit, never the equal-time bins of the pace trace, for all tyre contacts.
import { createLiveWeather, issueGuidance, liveView, stepLiveWeather } from "../weather/live";
import { waterAt } from "../weather/surface";
import { STATES, depthOfWetness, gripRatio, sprayLevelOf } from "../weather";

export const raceField = ({ weather: w, seed, trackTemp }, circuit, race) => {
  const live = createLiveWeather({
    circuit, race, seed, accuracy: w.forecastAccuracy, state: w.states[0],
    line: w.water[0], off: w.offLine[0], sectors: w.sectors[0], offSectors: w.offSectors[0],
    airC: w.air[0], trackC: trackTemp,
  });
  publishGuidance(live, w);
  return live;
};

// The scenarios of this lap (weather/index.js refreshOutlook), once per update.
const publishGuidance = (live, weather) => {
  if (!weather.guidance || (live.issued === weather.guidance.issued && live.radar.guidance)) return;
  issueGuidance(live, weather.guidance);
  live.issued = weather.guidance.issued;
};

export const contactDepth = (sim, i) => {
  const { surface, hasWater } = sim.field;
  return hasWater ? waterAt(surface, sim.P[i], sim.lat[i] / surface.halfM) : 0;
};

// The lap budget already paid gripRatio at the mean water depth. Replace
// that one factor by the local one, including the tyre generation's capacity.
export const planFieldGrip = (sim, i, compound) => {
  sim.sectorF.fill(1, i * 3, i * 3 + 3);
  sim.offPen[i] = 0;
  sim.fieldGrip[i] = gripRatio(compound, depthOfWetness(sim.field.wetness));
  sim.sprayH[i] = contactDepth(sim, i);
};

export const stepRaceField = ({ _sim: sim, cars, weather, trackTemp, laps }) => {
  const live = sim.field;
  const k = Math.min(laps, sim.leaderLap);
  publishGuidance(live, weather);
  const passes = [];
  if (live.hasWater || live.forcing > 0) {
    for (let i = 0; i < sim.n; i++) {
      if (!sim.active[i] || sim.inPit[i] || sim.cool[i] || sim.offM[i] || sim.crash?.off[i]) continue;
      const span = sim.P[i] - sim.P0[i];
      // A restart / relocation to a grid slot must not sweep the intervening road.
      if (!(span > 0 && sim.v[i] > 0) || span * sim.tables.length > sim.v[i] * sim.dt + 1e-5) continue;
      passes.push({
        from: sim.P0[i], to: sim.P[i], lateral: sim.lat[i] / live.surface.halfM,
        speed: sim.v[i], compound: cars[i].compound,
      });
    }
  }
  stepLiveWeather(live, { dt: sim.dt, passes, state: weather.states[k], airC: weather.air[k], trackC: trackTemp });
};

// Full raster crosses the worker boundary once per tick, never once per
// car or per interpolation sample. The compact snapshot carries means.
export const fieldReport = (live, report) => {
  const w = liveView(live);
  const { line, off, sectors, offSectors } = live.stats;
  return {
    ...report, state: w.state, stateIndex: live.state, rainMmPerHour: live.rainRate,
    rainIntensity: Math.min(1, live.rainRate / STATES[STATES.length - 1].rainMmPerHour),
    waterMm: line, offLineMm: off, sectorsMm: sectors, offSectorsMm: offSectors,
    wetness: w.wetness, spray: sprayLevelOf(line), airC: live.airC, humidity: w.humidity,
    radar: w.radar, surface: w.surface,
  };
};
