import { climateFor, refreshOutlook, tyreForWetness, weatherTimeline, WEATHER_BALANCE as W } from "./index";
import { changesOf, guidanceOf, rainWithin, skillAt, stateOf } from "./guidance";
import { createLiveWeather, issueGuidance } from "./live";
import { radarForecast } from "./radar";
import { circuitFor } from "../venue";

const race = { circuit: "spa", date: "2024-08-12", baseLap: 105, year: 2024, lengthKm: 7 };
const climate = climateFor(race);
const rainy = (state) => state >= W.states.rainFrom;
// Dry, rain, dry, rain: a quarter of an hour each, one state a minute.
const mixed = Array.from({ length: 121 }, (_, minute) => (Math.floor(minute / 15) % 2 ? 4 : 2));
const issue = (index, options) => guidanceOf({ states: mixed, index, stepMinutes: 1, climate, accuracy: 0.8, key: 7, steps: 40, ...options });
const chance = (guidance, n) => Array.from({ length: guidance.members }, (_, m) => rainy(stateOf(guidance, m, n))).filter(Boolean).length / guidance.members;
const mean = (rows) => rows.reduce((sum, value) => sum + value, 0) / rows.length;
const keys = Array.from({ length: 200 }, (_, i) => (i * 2654435761) | 0);

describe("RF-SIM-11 / RF-HQ-02 · forecast of changeable weather", () => {
  it("follows dry, rain, dry, rain: each change is seen coming", () => {
    for (const onset of [15, 45, 75]) {
      expect(mean(keys.map((key) => chance(issue(onset - 3, { key }), 6)))).toBeGreaterThan(0.65);
      expect(mean(keys.map((key) => chance(issue(onset + 12, { key }), 6)))).toBeLessThan(0.35);
    }
  });

  it("sharpens as the weather nears and with the weather centre", () => {
    const miss = (index, at, accuracy) => mean(keys.map((key) => (chance(issue(index, { key, accuracy }), at - index) - Number(rainy(mixed[at]))) ** 2));
    // The rain of minute 48, 6 and 12 minutes ahead.
    expect(miss(42, 48, 0.7)).toBeLessThan(miss(36, 48, 0.7));
    expect(miss(38, 48, 0.9)).toBeLessThan(miss(38, 48, 0.5));
    expect(skillAt(0, 1)).toBeLessThan(1);
  });

  it("announces the calibrated chance: what is given 60 % happens about 60 % of the time", () => {
    const bins = [[], [], []];
    for (let i = 0; i < 500; i += 1) {
      const t = weatherTimeline({ race, laps: 44, seed: `cal${i}`, accuracy: 0.6 });
      for (let lap = 0; lap < 40; lap += 13) {
        refreshOutlook(t, lap, { race });
        const p = chance(t.guidance, 4);
        bins[p < 0.2 ? 0 : p < 0.8 ? 1 : 2].push([p, Number(rainy(t.states[lap + 4]))]);
      }
    }
    bins.forEach((rows) => {
      expect(rows.length).toBeGreaterThan(20);
      expect(Math.abs(mean(rows.map(([p]) => p)) - mean(rows.map(([, y]) => y)))).toBeLessThan(0.14);
    });
  });

  it("is deterministic, plain data, and starts from the present", () => {
    const guidance = issue(12);
    expect(JSON.parse(JSON.stringify(guidance))).toEqual(issue(12));
    for (let m = 0; m < guidance.members; m += 1) expect(stateOf(guidance, m, 0)).toBe(mixed[12]);
  });

  it("orders the changes: the rain stops, then comes back", () => {
    const [stop, back] = changesOf(issue(25, { accuracy: 1, key: 8 }), 40);
    expect(stop.p).toBeGreaterThanOrEqual(back.p);
    expect(stop.rain).toBe(false);
    expect(back.rain).toBe(true);
    expect(back.from).toBeGreaterThan(stop.from);
    expect(back.peak).toBeGreaterThanOrEqual(W.states.rainFrom);
    expect(stop.to).toBeGreaterThanOrEqual(stop.from);
  });

  it("the radar and the scenarios agree", () => {
    const live = createLiveWeather({ seed: "mix", circuit: circuitFor(race), race, accuracy: 0.8, state: 1 });
    const guidance = issue(5, { accuracy: 0.8 });
    issueGuidance(live, guidance);
    expect(Math.abs(radarForecast(live.radar, 15).chance / 100 - chance(guidance, 15))).toBeLessThan(0.15);
    expect(Math.abs(radarForecast(live.radar, 30).chance / 100 - chance(guidance, 30))).toBeLessThan(0.15);
  });
});

describe("RF-SIM-11 · the radar at a change of state", () => {
  it("does not announce a dry track while the measured rain is still rising", () => {
    const live = createLiveWeather({ seed: "mix", circuit: circuitFor(race), race, accuracy: 0.9, state: 1 });
    issueGuidance(live, issue(18, { accuracy: 1 }));
    expect(live.radar.rainRate).toBe(0);
    expect(radarForecast(live.radar, 5).chance).toBeGreaterThan(80);
    expect(rainWithin(live.radar.guidance, 5)).toBeGreaterThan(80);
  });
});

describe("RF-SIM-11/13 · the strategists' water", () => {
  const changeable = (accuracy) => {
    for (let i = 0; ; i += 1) {
      const t = weatherTimeline({ race, laps: 44, seed: `mix${i}`, accuracy });
      const classes = t.wetness.map((w) => tyreForWetness(w)).filter((c, k, all) => c !== all[k - 1]);
      if (classes.length >= 3) return t;
    }
  };

  it("starts from the water on the road and is issued again every lap", () => {
    const t = changeable(0.7);
    const first = t.outlook;
    const right = (plan, lap) => [1, 2, 3].filter((k) => tyreForWetness(plan[lap + k]) === tyreForWetness(t.wetness[lap + k])).length;
    let fresh = 0;
    let old = 0;
    for (let lap = 1; lap < 41; lap += 1) {
      refreshOutlook(t, lap, { race });
      expect(t.outlook[lap]).toBe(t.wetness[lap]);
      expect(t.outlook).toHaveLength(45);
      fresh += right(t.outlook, lap);
      old += right(first, lap);
    }
    expect(fresh).toBeGreaterThan(old);
    expect(fresh / 120).toBeGreaterThan(0.8);
  });

  it("RF-HQ-02: the rivals do not read the player's weather centre", () => {
    const rich = weatherTimeline({ race, laps: 44, seed: "same", accuracy: 0.9 });
    const poor = weatherTimeline({ race, laps: 44, seed: "same", accuracy: 0.55 });
    expect(rich.rivalOutlook).toEqual(poor.rivalOutlook);
    expect(rich.states).toEqual(poor.states);
  });
});
