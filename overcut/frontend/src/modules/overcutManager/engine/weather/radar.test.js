/** RF-SIM-11, RF-HQ-02, RF-WKD-02/03/05, RNF-05/07. */
import Ajv from "ajv";
import R from "../../data/balance/radar.json";
import schema from "../packs/schema/radar.schema.json";
import { circuitFor } from "../venue";
import { advanceRadar, chanceAtXY, makeRadar, projectedClimate, radarEnsemble, radarForecast, rainAt, rainAtXY } from "./radar";

const circuit = circuitFor({ circuit: "spa" }, 2024);
const scan = (args = {}) => makeRadar({ circuit, seed: "rain", rainRate: 1.5, seconds: 240, ...args });
const tape = (radar) => Array.from({ length: R.samples }, (_, i) => rainAt(radar, i / R.samples));

test("RF-SIM-11 / RNF-07: valid instrument preset and ordered horizons", () => {
  const ajv = new Ajv({ strict: false });
  expect(ajv.validate(schema, R)).toBe(true);
  expect([...R.horizons].sort((a, b) => a - b)).toEqual(R.horizons);
  expect(R.cellWeights.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
});

test("RNF-05: distance sampling wraps, respects the real sectors and survives a worker round trip", () => {
  const radar = scan();
  expect(radar.cuts).toEqual(circuit.sectors.slice(1, 3));
  expect(radar.xy).toHaveLength(2 * R.samples);
  expect(radar.xy.slice(0, 2)).toEqual([Math.round(circuit.points[0].x), Math.round(circuit.points[0].y)]);
  expect(tape(JSON.parse(JSON.stringify(radar)))).toEqual(tape(radar));
  expect(rainAt(radar, 1)).toBe(rainAt(radar, 0));
  expect(rainAt(radar, -0.25)).toBe(rainAt(radar, 0.75));
  const later = advanceRadar(radar, { seconds: radar.seconds + 60 });
  expect(tape(later)).not.toEqual(tape(radar));
  expect(later).toEqual(scan({ seconds: 300 }));
  expect(radar.seconds).toBe(240);
  expect(tape(advanceRadar(later, { rainRate: 0 }))).toEqual(new Array(R.samples).fill(0));
});

test("RF-SIM-11: showers leave gaps without biasing the mean regional forcing", () => {
  let total = 0;
  let dry = 0;
  const count = 128;
  for (let seed = 0; seed < count; seed += 1) {
    for (const value of tape(scan({ seed, rainRate: 1, seconds: seed * 20 }))) {
      total += value;
      if (value === 0) dry += 1;
    }
  }
  expect(total / (count * R.samples)).toBeGreaterThan(0.9);
  expect(total / (count * R.samples)).toBeLessThan(1.1);
  expect(dry).toBeGreaterThan(0);
});

test("RF-HQ-02: investment narrows forecast drift; observations and the RNG are independent", () => {
  const poor = scan({ accuracy: 0.55 });
  const good = scan({ accuracy: 0.90 });
  const bias = (radar) => radarEnsemble(radar, 15).reduce((s, m) => s + Math.hypot(m.windX - radar.windX, m.windY - radar.windY), 0);
  expect(bias(good)).toBeLessThan(bias(poor));
  expect(tape(good)).toEqual(tape(poor));
  const before = radarForecast(good, 15);
  radarForecast(poor, 30);
  expect(radarForecast(good, 15)).toEqual(before);
  expect(radarForecast({ ...good, outlook: [999], future: "downpour" }, 15)).toEqual(before);
});

test("Sector union counts each member exactly once and the map uses the same event threshold", () => {
  const radar = scan();
  const first = radarForecast(radar, 10);
  const event = radarForecast(radar, 10, 1.5);
  const { xy } = radar;
  const hits = event.members.filter((member) => xy.some((x, i) => i % 2 === 0 && rainAtXY(member, x, xy[i + 1]) >= event.threshold));
  expect(event.chance).toBe(Math.round(100 * hits.length / R.members));
  expect(event.chance).toBeLessThanOrEqual(first.chance);
  expect(Math.max(...event.sectors)).toBeLessThanOrEqual(event.chance);
  expect(chanceAtXY(event.members, xy[0], xy[1], event.threshold)).toBeLessThanOrEqual(event.sectors[0]);
  expect(radarForecast(radar, 0).chance).toBe(100);
});

test("RF-HQ-02: forecasts integrate indirect transitions without losing probability mass", () => {
  const matrix = [[0, 1, 0], [0, 0, 1], [0, 0, 1]];
  expect(projectedClimate(matrix, 0, 0)).toEqual([1, 0, 0]);
  expect(projectedClimate(matrix, 0, 1)[2]).toBe(0);
  expect(projectedClimate(matrix, 0, 2)[2]).toBeCloseTo(1 / 3600, 12);
  for (const minutes of R.horizons) {
    const mass = projectedClimate(matrix, 0, minutes);
    expect(mass.reduce((sum, p) => sum + p, 0)).toBeCloseTo(1, 12);
    expect(mass.every(p => p >= 0 && p <= 1)).toBe(true);
  }
});

test("A dry observation can forecast a shower with climate support but never reads a future weather plan", () => {
  const matrix = Array.from({ length: 7 }, () => [0, 0, 0, 0, 0, 0, 1]);
  const dry = scan({ matrix, rainRate: 0, cloud: 1 });
  expect(radarForecast(dry, 0).chance).toBe(0);
  const members = radarEnsemble(dry, 30);
  const hitProbability = 1 - (59 / 60) ** 30;
  expect(projectedClimate(matrix, 2, 30)[6]).toBeCloseTo(hitProbability, 12);
  const hits = members.filter((m) => m.rainRate > 0).length;
  expect(Math.abs(hits - R.members * hitProbability)).toBeLessThan(1);
  expect(radarForecast(dry, 30).chance).toBeGreaterThan(0);
});
