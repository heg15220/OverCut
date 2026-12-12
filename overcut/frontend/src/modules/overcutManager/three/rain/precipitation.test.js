/** RF-SIM-11, RF-3D-04, RNF-02/05/07. Rain, spray and the onboard lens use the simulation clock. */
import Ajv from "ajv";
import * as THREE from "three";
import pack from "../../data/balance/precipitation.json";
import schema from "../../engine/packs/schema/precipitation.schema.json";
import { streakPositions, terminalSpeed } from "./fog";
import { lensDrops } from "./lens";
import { createSprayLayer, sprayParticles, wheelBiasOf } from "./spray";

const radar = { windX: 4, windY: -7 };
const rain = { seed: 912, t: 3251.7, count: 96, rainRate: 7, radar };
const car = { seed: 62, speedMps: 72, spray: 0.8, x: 100, y: 1, z: 50, heading: 0, progress: 0.25 };
const surface = { n: 2, width: 3, halfM: 2, mm: [0, 0, 2, 0, 0, 2] };

it("RNF-07 · verifies view constants and distinguishes coarse and entrained droplets", () => {
  const ajv = new Ajv({ allErrors: true });
  expect(ajv.validate(schema, pack)).toBe(true);
  expect(pack.plume.jetWindSec).toBeGreaterThan(pack.plume.mistWindSec);
  expect(terminalSpeed(2)).toBeCloseTo(6.55, 1);
  expect(terminalSpeed(0.6)).toBeLessThan(terminalSpeed(2));
  expect(terminalSpeed(3)).toBeGreaterThan(terminalSpeed(2));
});

it("simulates shutter movement relative to wind without advecting the world with camera pans", () => {
  const out = new Float32Array(rain.count * 6);
  const colors = new Float32Array(rain.count * 8);
  expect(streakPositions({ ...rain, out, colors })).toBe(out);
  const pan = streakPositions({ ...rain, centre: { x: 0.1, y: 0, z: 0 } });
  const onboard = streakPositions({ ...rain, speedMps: 60, heading: 0 });
  let stationary = 0;
  for (let k = 0; k < rain.count; k++) {
    const o = 6 * k;
    if (out[o] === pan[o]) stationary++;
    expect(out[o + 3] - out[o]).toBeCloseTo(pack.rain.shutterSec * radar.windX, 4);
    expect(out[o + 5] - out[o + 2]).toBeCloseTo(pack.rain.shutterSec * radar.windY, 4);
    expect(onboard[o + 3] - onboard[o]).toBeCloseTo(pack.rain.onboardShutterSec * (radar.windX - 60), 4);
    expect(out[o + 4]).toBeLessThan(out[o + 1]);
    expect(colors[8 * k + 3]).toBeLessThanOrEqual(colors[8 * k + 7]);
  }
  expect(stationary).toBeGreaterThan(90);
  expect(colors.some((value, i) => i % 8 === 7 && value > 0)).toBe(true);
  expect(streakPositions({ ...rain, rainRate: 2 })).toEqual(out);
});

it("keeps emission clocks stable while local water changes, wind entrains mist and wheel films differ", () => {
  expect(wheelBiasOf(surface, 0)).toBeGreaterThan(0);
  expect(wheelBiasOf({ ...surface, mm: surface.mm.slice().reverse() }, 0)).toBeLessThan(0);
  expect(wheelBiasOf(null, 0)).toBe(0);
  const args = { ...rain, speedMps: 72, intensity: 1 };
  const heavy = sprayParticles(args);
  const light = sprayParticles({ ...args, intensity: 0.5 });
  expect(light.map(p => p.age)).toEqual(heavy.map(p => p.age));
  expect(heavy.some(p => p.jet && p.up > 0)).toBe(true);
  expect(heavy.some(p => !p.jet && p.back > 80)).toBe(true);
  expect(heavy.every(p => p.windX >= 0 && p.windZ <= 0 && p.up >= 0)).toBe(true);
  expect(light.every((p, i) => p.alpha <= heavy[i].alpha)).toBe(true);
  expect(sprayParticles({ ...args, speedMps: 0 })).toEqual([]);
});

it("reuses the instance buffer and restores the same plume after seeking backwards", () => {
  const layer = createSprayLayer({ quality: "high" });
  const camera = new THREE.PerspectiveCamera();
  const state = { camera, radar, surface, t: 933.6 };
  const cars = Array.from({ length: 22 }, (_, i) => ({ ...car, seed: i, geom: { rear: -1.7, rearHalf: 0.8 } }));
  const count = layer.update(cars, state);
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(layer.capacity);
  const buffer = layer.mesh.instanceMatrix.array;
  const original = buffer.slice(0, 16 * count);
  expect(original.every(Number.isFinite)).toBe(true);
  layer.update(cars, { ...state, t: state.t + 15 });
  expect(layer.update(cars, state)).toBe(count);
  expect(layer.mesh.instanceMatrix.array).toBe(buffer);
  expect(Buffer.from(buffer.buffer, 0, original.byteLength).equals(Buffer.from(original.buffer))).toBe(true);
  expect(layer.update([], state)).toBe(0);
  layer.dispose();
});

it("onboard droplets drift with the crosswind, retaining their positions as speed changes slightly", () => {
  const args = { seed: 57, t: 3225.6, rainRate: 22, speedMps: 55, heading: 0 };
  const calm = lensDrops(args);
  const windy = lensDrops({ ...args, radar });
  const next = lensDrops({ ...args, speedMps: 55.00001 });
  expect(windy.length).toBeGreaterThan(0);
  expect(windy.every((drop, i) => drop.u < calm[i].u)).toBe(true);
  expect(next[0].u).toBeCloseTo(calm[0].u, 5);
  expect(next[0].v).toBeCloseTo(calm[0].v, 5);
});
