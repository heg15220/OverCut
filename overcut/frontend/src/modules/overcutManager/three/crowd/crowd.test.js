/**
 * crowds (RF-3D-01, RF-3D-02, RF-3D-04, RNF-02, RNF-05, RNF-07, SRS §6): the public in the stands and its sound.
 * Data under their schemas, density by circuit, era and session, who the crowd cheers for, where everyone sits, the
 * excitement from the race log on the race clock (pause, skip, x16), the LOD without allocations, and the stands'
 * voices and one-shots.
 */

import Ajv from "ajv";
import * as THREE from "three";
import { createFlagTexture } from "./atlas";
import CROWD from "../../data/balance/crowd.json";
import crowdSchema from "../../engine/packs/schema/crowd.schema.json";
import STANDS from "../../data/crowd-stands.json";
import standsSchema from "../../engine/packs/schema/crowd-stands.schema.json";
import audioData from "../../data/balance/audio.json";
import audioSchema from "../../engine/packs/schema/audio.schema.json";
import MANIFEST from "../../data/manager-assets.json";
import { circuitFor } from "../../engine/venue";
import { createExcitement, fillFor, homeCarsOf, paletteFor, seatLayout, sessionKindOf } from "./crowdModel";
import { capacityOf, proceduralStands, proceduralStandGeometry, standSources, standsFromEntry } from "./stands";
import { createCrowd } from "./index";
import { createStandVoices, crowdShots, pickStandVoices, standDistanceGain, standVoiceLevels } from "./crowdSound";
import { publishCrowd, clearCrowd, currentCrowd } from "./registry";

const ajv = new Ajv({ allErrors: true, strict: false });

describe("crowd data under its schemas (RNF-07)", () => {
  test("crowd.json, crowd-stands.json and audio.json validate", () => {
    for (const [schema, data] of [[crowdSchema, CROWD], [standsSchema, STANDS], [audioSchema, audioData]]) {
      const validate = ajv.compile(schema);
      const ok = validate(data);
      if (!ok) throw new Error(JSON.stringify(validate.errors.slice(0, 5)));
    }
  });

  test("every circuit GLB of the manifest has its stands entry (detected or none)", () => {
    MANIFEST.circuits.forEach((circuit) => {
      expect(STANDS.circuits[circuit.splineId]).toBeDefined();
    });
  });

  test("detected stands become descriptors in metres with a capacity", () => {
    const [id, entry] = Object.entries(STANDS.circuits).find(([, e]) => e.status === "detected");
    const stands = standsFromEntry(entry);
    expect(stands.length).toBeGreaterThan(0);
    stands.forEach((stand) => {
      expect(stand.slices.length).toBeGreaterThanOrEqual(2);
      expect(stand.seats).toBe(capacityOf(stand.slices));
      // Front row lower than (or level with) the back row: the stand rises away from the track.
      stand.slices.forEach((slice) => expect(slice.b.y).toBeGreaterThanOrEqual(slice.f.y - 0.5));
    });
    expect(id).toMatch(/-\d+$/);
  });
});

describe("density by circuit, era and session (SRS §6)", () => {
  test("Silverstone and Monza fill more than Yeongam; Istanbul was half empty", () => {
    expect(fillFor({ circuitId: "silverstone", year: 2012 })).toBeGreaterThan(fillFor({ circuitId: "yeongam", year: 2012 }));
    expect(fillFor({ circuitId: "monza", year: 2012 })).toBeGreaterThan(0.9);
    expect(fillFor({ circuitId: "istanbul", year: 2008 })).toBeLessThan(0.5);
  });

  test("2020 behind closed doors, except the few races with spectators", () => {
    expect(fillFor({ circuitId: "monza", year: 2020 })).toBe(0);
    expect(fillFor({ circuitId: "silverstone", year: 2020 })).toBe(0);
    expect(fillFor({ circuitId: "sirius", year: 2020 })).toBeGreaterThan(0);
  });

  test("the eras of a circuit: Hockenheim full with Schumacher, thinner later", () => {
    expect(fillFor({ circuitId: "hockenheimring", year: 2004 })).toBeGreaterThan(fillFor({ circuitId: "hockenheimring", year: 2018 }));
  });

  test("practice and qualifying fill less than the race", () => {
    expect(sessionKindOf("fp1")).toBe("practice");
    expect(sessionKindOf("q2")).toBe("qualifying");
    expect(sessionKindOf("sprint")).toBe("sprint");
    const race = fillFor({ circuitId: "silverstone", year: 2012, session: "race" });
    expect(fillFor({ circuitId: "silverstone", year: 2012, session: "practice" })).toBeLessThan(fillFor({ circuitId: "silverstone", year: 2012, session: "qualifying" }));
    expect(fillFor({ circuitId: "silverstone", year: 2012, session: "qualifying" })).toBeLessThan(race);
  });
});

describe("who the crowd cheers for", () => {
  const teams = [{ id: "ferrari", color: "#dc0000" }, { id: "mclaren", color: "#ff8000" }, { id: "red-bull", color: "#1e2a5a" }];
  const shareOf = (palette, team) => palette.filter((row) => row.team === team).reduce((s, r) => s + r.weight, 0) / palette.reduce((s, r) => s + r.weight, 0);

  test("the tifosi at Monza and a local driver fill the stands with their colours", () => {
    const away = paletteFor({ teams, country: "jp" });
    const monza = paletteFor({ teams, country: "it" });
    expect(shareOf(monza, "ferrari")).toBeGreaterThan(shareOf(away, "ferrari"));
    const cars = [{ id: "c1", teamId: "red-bull", nat: "nl" }, { id: "c2", teamId: "mclaren", nat: "gb" }];
    expect(homeCarsOf(cars, "nl")).toEqual(["c1"]);
    const zandvoort = paletteFor({ teams, cars, country: "nl" });
    expect(shareOf(zandvoort, "red-bull")).toBeGreaterThan(shareOf(paletteFor({ teams, cars, country: "jp" }), "red-bull"));
  });

  test("street clothes keep their share when nobody is boosted", () => {
    const palette = paletteFor({ teams, country: "jp" });
    expect(shareOf(palette, null)).toBeCloseTo(CROWD.palette.neutralShare, 6);
  });
});

const monza = () => circuitFor({ name: "Italian Grand Prix", circuit: "monza" }, 2005);

describe("stands and seats (RF-3D-02, RF-3D-04)", () => {
  test("procedural stands: the main grandstand opposite the pits and the slow corners, clear of the track", () => {
    const circuit = monza();
    const stands = proceduralStands(circuit);
    expect(stands.length).toBeGreaterThanOrEqual(2);
    expect(stands[0].id).toMatch(/main$/);
    stands.forEach((stand) => {
      stand.slices.forEach(({ b }) => {
        let nearest = Infinity;
        circuit.points.forEach((p) => {
          nearest = Math.min(nearest, Math.hypot(p.x - b.x, p.y - b.z));
        });
        expect(nearest).toBeGreaterThan(6.5);
      });
    });
    const geometry = proceduralStandGeometry(stands);
    expect(geometry.stands.getAttribute("position").count).toBeGreaterThan(0);
    expect(geometry.roof.getAttribute("position").count).toBeGreaterThan(0);
  });

  test("seat layout: deterministic, as full as the fill, thinned to maxFigures, facing the track", () => {
    const stands = proceduralStands(monza());
    const a = seatLayout(stands, { fill: 0.8, seed: "x" });
    const b = seatLayout(stands, { fill: 0.8, seed: "x" });
    expect(Array.from(a.position.slice(0, 30))).toEqual(Array.from(b.position.slice(0, 30)));
    expect(a.count / a.capacity).toBeGreaterThan(0.7);
    expect(a.count / a.capacity).toBeLessThan(0.9);
    const thin = seatLayout(stands, { fill: 0.8, seed: "x", maxFigures: 500 });
    expect(thin.count).toBeLessThan(650);
    expect(seatLayout(stands, { fill: 0 }).count).toBe(0);
    // Facing: the card's +Z (sin yaw, cos yaw) points from the back row to the front row.
    const stand = stands[0];
    const s0 = stand.slices[0];
    const dir = { x: s0.f.x - s0.b.x, z: s0.f.z - s0.b.z };
    expect(Math.sin(a.yaw[0]) * dir.x + Math.cos(a.yaw[0]) * dir.z).toBeGreaterThan(0);
    // Chunks cover every figure exactly once.
    expect(a.chunks.reduce((sum, c) => sum + c[1], 0)).toBe(a.count);
  });
});

describe("excitement from the race log on the race clock (RF-3D-04, RNF-05)", () => {
  const stands = [
    { id: "near", slices: [{ f: { x: 0, y: 1, z: 20 }, b: { x: 0, y: 6, z: 35 } }, { f: { x: 50, y: 1, z: 20 }, b: { x: 50, y: 6, z: 35 } }] },
    { id: "far", slices: [{ f: { x: 2000, y: 1, z: 20 }, b: { x: 2000, y: 6, z: 35 } }, { f: { x: 2050, y: 1, z: 20 }, b: { x: 2050, y: 6, z: 35 } }] },
  ];
  const at = { a: { x: 10, z: 0 } };
  const positionOf = (id) => at[id] || null;

  test("a pass lifts the stand beside it, a new leader lifts every stand", () => {
    const ex = createExcitement(stands);
    ex.step({ tau: 0, events: [] });
    const out = { levels: Array.from(ex.step({ tau: 1, events: [{ type: "pass", carId: "a" }], positionOf }).levels) };
    const later = ex.step({ tau: 2, events: [{ type: "pass", carId: "a" }], positionOf });
    expect(later.levels[0]).toBeGreaterThan(later.levels[1] + 0.3);
    expect(out.levels[1]).toBeCloseTo(CROWD.excitement.base, 3);
    const lead = ex.step({ tau: 3, events: [{ type: "pass", carId: "a" }, { type: "lead", carId: "a" }], positionOf });
    const lead2 = ex.step({ tau: 4, events: [{ type: "pass", carId: "a" }, { type: "lead", carId: "a" }], positionOf });
    expect(lead2.levels[1]).toBeGreaterThan(CROWD.excitement.base + 0.3);
    expect(lead.levels[0]).toBeLessThanOrEqual(1);
  });

  test("a pause holds the level, a skip starts afresh, and x16 never piles up", () => {
    const ex = createExcitement(stands);
    ex.step({ tau: 0, events: [] });
    ex.step({ tau: 1, events: [{ type: "lead", carId: "a" }] });
    const held = ex.step({ tau: 2, events: [{ type: "lead", carId: "a" }] }).levels[0];
    expect(ex.step({ tau: 2, events: [{ type: "lead", carId: "a" }] }).levels[0]).toBe(held);
    // A jump of a lap: no swell survives it.
    expect(ex.step({ tau: 100, events: [{ type: "lead", carId: "a" }] }).levels[0]).toBeCloseTo(CROWD.excitement.base, 6);
    // x16: 2000 events in two seconds of race time, frames of 0.3 s.
    const events = [];
    let tau = 100;
    for (let f = 0; f < 200; f += 1) {
      for (let k = 0; k < 10; k += 1) events.push({ type: "pass", carId: "a" });
      tau += 0.3;
      const out = ex.step({ tau, events, positionOf });
      expect(out.levels[0]).toBeLessThanOrEqual(1);
    }
    expect(ex.live).toBeLessThanOrEqual(CROWD.excitement.maxSwells);
  });

  test("the start and the last lap lift everyone once; after the flag the stands empty slowly", () => {
    const ex = createExcitement(stands);
    ex.step({ tau: 0, lightsOut: false });
    const start = ex.step({ tau: 1, lightsOut: true });
    const start2 = ex.step({ tau: 1.6, lightsOut: true });
    expect(start2.levels[1]).toBeGreaterThan(0.8);
    expect(start.flagged).toBe(false);
    const flag = [{ type: "flag", carId: "a" }];
    let out = ex.step({ tau: 2, events: flag, lightsOut: true });
    expect(out.cheer).toBe(1);
    let tau = 2;
    while (tau < 2 + CROWD.afterFlag.leaveFullSec + 10) {
      tau += 2;
      out = ex.step({ tau, events: flag, lightsOut: true });
    }
    expect(out.leave).toBeCloseTo(CROWD.afterFlag.maxLeaveShare, 6);
    expect(out.cheer).toBe(0);
  });

  test("a local driver's pass counts more", () => {
    const a = createExcitement(stands);
    const b = createExcitement(stands);
    a.step({ tau: 0 });
    b.step({ tau: 0 });
    a.step({ tau: 0.2, events: [{ type: "pass", carId: "a" }], positionOf });
    b.step({ tau: 0.2, events: [{ type: "pass", carId: "a" }], positionOf, homeCarIds: ["a"] });
    const plain = a.step({ tau: 0.4, events: [{ type: "pass", carId: "a" }], positionOf }).levels[0];
    const home = b.step({ tau: 0.4, events: [{ type: "pass", carId: "a" }], positionOf, homeCarIds: ["a"] }).levels[0];
    expect(home).toBeGreaterThan(plain);
  });
});

describe("Grandstand spectators and cloth (RF-3D-01/03/04, RNF-02/03/07, SRS §7.2)", () => {
  const teams = [{ id: "ferrari", color: "#dc0000" }];
  const stands = standsFromEntry(STANDS.circuits["monza-7"]).slice(0, 1);
  const context = { year: 2005, circuitId: "monza", country: "it", teams };

  test("a gap leaves neither spectators nor their flags suspended above it", () => {
    const crowd = createCrowd({ ...context, quality: "high" });
    crowd.setStands(stands);
    expect(crowd.stats.flags).toBeGreaterThan(0);
    const probe = crowd.seatProbe({ minX: -5000, minZ: -5000, size: 2, nx: 5000, nz: 5000 });
    probe.finish();
    expect(crowd.stats.figures).toBe(0);
    expect(crowd.stats.flags).toBe(0);
    const flags = crowd.group.getObjectByName("crowd-flags");
    expect(flags.geometry.attributes.aRand.getW(0)).toBe(-1);
    crowd.dispose();
  });

  test("the near body and card share measured seats, flags are drawn only for their owners", () => {
    const crowd = createCrowd({ ...context, quality: "high" });
    crowd.setStands(stands);
    const group = crowd.group.getObjectByName("crowd");
    const bodies = group.children.filter(child => child.name === "crowd-people");
    const cards = group.children.filter(child => child.name === "crowd-chunk");
    const flags = group.children.filter(child => child.name === "crowd-flags");
    expect(bodies).toHaveLength(1);
    expect(crowd.stats.flags).toBeGreaterThan(0);
    expect(flags.reduce((count, batch) => count + batch.geometry.instanceCount, 0)).toBe(crowd.stats.flags);
    const owners = new Set();
    const positionKey = (attributes, i) => attributes.aOffset.array.slice(i * 3, i * 3 + 3).join(",");
    const seats = new Set();
    cards.forEach((batch) => {
      const { attributes, instanceCount } = batch.geometry;
      for (let i = 0; i < instanceCount; i++) {
        seats.add(positionKey(attributes, i));
        if (attributes.aMisc.getY(i) >= 0) owners.add(positionKey(attributes, i));
      }
    });
    const inks = new Set();
    flags.forEach(({ geometry }) => {
      for (let i = 0; i < geometry.instanceCount; i++) {
        expect(owners.delete(positionKey(geometry.attributes, i))).toBe(true);
        inks.add(geometry.attributes.aMisc.getY(i));
      }
    });
    expect(owners.size).toBe(0);
    expect(inks.size).toBe(2); // Home country and one team's colours.
    const camera = stands[0].slices[0].f;
    crowd.update({ camera, dt: 1, simDt: 1, tau: 1 });
    expect(bodies[0].visible).toBe(true);
    const { instanceCount, attributes } = bodies[0].geometry;
    expect(instanceCount).toBeLessThanOrEqual(CROWD.lod.maxPeople.high);
    for (let i = 0; i < instanceCount; i++) expect(seats.has(positionKey(attributes, i))).toBe(true);
    const shader = () => ({ ...THREE.ShaderLib.lambert, uniforms: {} });
    const body = shader();
    const cloth = shader();
    bodies[0].material.onBeforeCompile(body);
    flags[0].material.onBeforeCompile(cloth);
    expect(body.uniforms.uExcite).toBe(cloth.uniforms.uExcite);
    expect(body.uniforms.uTime).toBe(cloth.uniforms.uTime);
    crowd.update({ camera, dt: 1, simDt: 0, tau: 1 });
    expect(cloth.uniforms.uTime.value).toBe(1);
    expect(attributes.aOffset.version).toBe(1);
    crowd.update({ camera: { ...camera, y: camera.y + 170 }, dt: 1, simDt: 16, tau: 17 });
    expect(cloth.uniforms.uTime.value).toBe(2);
    expect(bodies[0].visible).toBe(false);
    expect(cards[0].visible).toBe(true);
    const dispose = jest.fn();
    flags[0].material.addEventListener("dispose", dispose);
    crowd.setStands([]);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(crowd.stats.flags).toBe(0);
    crowd.dispose();
  });

  test("a very deep Spa stand respects the medium geometry budget and retains the other seats", () => {
    const crowd = createCrowd({ ...context, quality: "medium", circuitId: "spa-francorchamps", country: "be" });
    const spa = standsFromEntry(STANDS.circuits["spa-francorchamps-2"]);
    crowd.setStands(spa);
    const body = crowd.group.getObjectByName("crowd-people");
    const total = crowd.stats.figures;
    let peak = 0;
    for (const stand of spa) {
      crowd.update({ camera: stand.slices[0].f, dt: 0.016, tau: 1 });
      peak = Math.max(peak, body.geometry.instanceCount);
      expect(body.geometry.instanceCount).toBeLessThanOrEqual(CROWD.lod.maxPeople.medium);
      expect(crowd.stats.figures).toBe(total);
    }
    expect(peak).toBeGreaterThan(CROWD.lod.maxPeople.medium * 0.9);
    crowd.dispose();
  });

  test("low quality skips body geometry and keeps animated flags", () => {
    const crowd = createCrowd({ ...context, quality: "low" });
    crowd.setStands(stands);
    expect(crowd.group.getObjectByName("crowd-people")).toBeUndefined();
    expect(crowd.group.getObjectByName("crowd-flags")).toBeDefined();
    crowd.dispose();
  });

  test("national flags retain red at the centre of Japan and the Italian tricolour in sRGB", () => {
    const { texture, rows, count } = createFlagTexture(CROWD.flags);
    const { width, height, data } = texture.image;
    const pixel = (country, x) => {
      const index = ((rows[country] + 0.5) * (height / count) * width + Math.floor(x * width)) * 4;
      return Array.from(data.subarray(index, index + 3));
    };
    expect(pixel("jp", 0.5)).toEqual([188, 0, 45]);
    expect(pixel("jp", 0.1)).toEqual([241, 242, 241]);
    expect(pixel("it", 0.1)).toEqual([0, 146, 70]);
    expect(pixel("it", 0.9)).toEqual([206, 43, 55]);
    texture.dispose();
  });
});

describe("the 3D crowd: LOD by distance, nothing allocated per frame (RNF-02)", () => {
  test("procedural stands seated, chunks shown near the camera only, levels updated in place", () => {
    const circuit = monza();
    const crowd = createCrowd({ circuit, circuitId: "monza", year: 2005, teams: [{ id: "ferrari", color: "#dc0000" }], country: "it", quality: "medium" });
    crowd.setStands(proceduralStands(circuit), { geometry: true });
    expect(crowd.stats.figures).toBeGreaterThan(1000);
    const stand = crowd.stands[0].slices[0];
    const near = { position: { x: stand.f.x, y: stand.f.y + 5, z: stand.f.z } };
    const far = { position: { x: stand.f.x + 50000, y: 100, z: stand.f.z } };
    crowd.update({ camera: near, dt: 0.016, tau: 0 });
    expect(crowd.stats.visibleChunks).toBeGreaterThan(0);
    crowd.update({ camera: far, dt: 0.016, tau: 0.016 });
    expect(crowd.stats.visibleChunks).toBe(0);
    const first = crowd.update({ camera: near, dt: 0.016, tau: 0.032 });
    const children = crowd.group.children.length;
    const begin = process.hrtime.bigint();
    let out = first;
    for (let f = 0; f < 600; f += 1) out = crowd.update({ camera: f % 2 ? near : far, dt: 0.016, tau: 0.05 + f * 0.016 });
    const ms = Number(process.hrtime.bigint() - begin) / 1e6;
    // The same arrays every frame, no new meshes, and well under a millisecond a frame.
    expect(out.levels).toBe(first.levels);
    expect(crowd.group.children.length).toBe(children);
    expect(ms / 600).toBeLessThan(1);
    crowd.dispose();
  });

  test("an empty year seats nobody (2020)", () => {
    const circuit = monza();
    const crowd = createCrowd({ circuit, circuitId: "monza", year: 2020 });
    crowd.setStands(proceduralStands(circuit));
    expect(crowd.stats.figures).toBe(0);
    crowd.dispose();
  });
});

describe("the stands' sound (RF-3D-04, RF-SIM-15, SRS §6)", () => {
  const CS = audioData.ambience.crowd.stands;
  const sources = [
    { x: 0, y: 2, z: 30, seats: 8000 },
    { x: 400, y: 2, z: 30, seats: 8000 },
    { x: 3000, y: 2, z: 30, seats: 20000 },
    { x: 60, y: 2, z: 30, seats: 300 },
  ];

  test("the nearest and biggest stands get the voices; distance and engines turn them down", () => {
    const picks = pickStandVoices(sources, { x: 0, y: 0 }, 1, 2);
    expect(picks).toHaveLength(2);
    expect(picks[0].index).toBe(0);
    // The big stand 3 km away is past maxDistanceM: never a voice.
    expect(pickStandVoices(sources, { x: 0, y: 0 }, 1, 4).map((p) => p.index)).not.toContain(2);
    expect(standDistanceGain(CS.maxDistanceM + 1)).toBe(0);
    expect(standDistanceGain(10)).toBe(1);
    const quiet = standVoiceLevels({ loud: 1, excite: 0.5, duck: 1 });
    const loud = standVoiceLevels({ loud: 1, excite: 0.5, duck: 0 });
    expect(quiet.cheer).toBeLessThan(loud.cheer);
    expect(standVoiceLevels({ loud: 1, excite: 0.5, home: true }).murmur).toBeGreaterThan(loud.murmur);
    expect(standVoiceLevels({ loud: 1, excite: audioData.ambience.crowd.base }).cheer).toBe(0);
  });

  test("one-shots: seeded, none while paused, capped per frame, no air horns before their year", () => {
    const seeded = (s) => {
      let v = s;
      return () => {
        v = (v * 16807) % 2147483647;
        return (v - 1) / 2147483646;
      };
    };
    const voices = [{ loud: 1, excite: 1, jump: 0.6 }, { loud: 1, excite: 1, jump: 0.6 }];
    expect(crowdShots(seeded(7), voices, { dt: 0.016, year: 2012, playing: false })).toEqual([]);
    const a = crowdShots(seeded(7), voices, { dt: 0.016, year: 2012 });
    const b = crowdShots(seeded(7), voices, { dt: 0.016, year: 2012 });
    expect(a).toEqual(b);
    expect(a.length).toBeLessThanOrEqual(CS.maxShotsPerFrame);
    // x16 or a stalled tab: a huge dt is clipped, so no backlog.
    expect(crowdShots(seeded(9), voices, { dt: 30, year: 2012 }).length).toBeLessThanOrEqual(CS.maxShotsPerFrame);
    const old = [];
    for (let k = 0; k < 200; k += 1) old.push(...crowdShots(seeded(k + 1), voices, { dt: 0.1, year: CS.airHorn.fromYear - 4 }));
    expect(old.some((s) => s.kind === "airHorn")).toBe(false);
    const modern = [];
    for (let k = 0; k < 200; k += 1) modern.push(...crowdShots(seeded(k + 1), voices, { dt: 0.1, year: 2012 }));
    expect(modern.some((s) => s.kind === "airHorn")).toBe(true);
    expect(modern.some((s) => s.kind === "clap")).toBe(true);
  });

  test("the registry hands the view's stands to the sound and forgets them with their owner", () => {
    const owner = {};
    const stands = proceduralStands(monza());
    publishCrowd({ owner, sources: standSources(stands), fill: 0.9, levels: new Float32Array(stands.length) });
    expect(currentCrowd().sources.length).toBe(stands.length);
    clearCrowd({});
    expect(currentCrowd()).not.toBeNull();
    clearCrowd(owner);
    expect(currentCrowd()).toBeNull();
  });

  test("the voices' graph: each stand on its panner, levels set, one-shots scheduled, stopped cleanly", () => {
    const param = () => ({ value: 0, setTargetAtTime: jest.fn(), setValueAtTime: jest.fn(), linearRampToValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() });
    const node = (extra = {}) => ({ connect: jest.fn((t) => t), disconnect: jest.fn(), start: jest.fn(), stop: jest.fn(), ...extra });
    const made = { sources: 0, oscillators: 0 };
    const ctx = {
      createPanner: () => node({ positionX: param(), positionY: param(), positionZ: param() }),
      createBufferSource: () => {
        made.sources += 1;
        return node({ buffer: null, loop: false });
      },
      createBiquadFilter: () => node({ frequency: param(), Q: param() }),
      createGain: () => node({ gain: param() }),
      createOscillator: () => {
        made.oscillators += 1;
        return node({ frequency: param() });
      },
    };
    const bus = node();
    const voices = createStandVoices(ctx, bus, { duration: 2 }, 3);
    voices.update({ time: 1, voices: [{ x: 10, y: 20, z: 3, murmur: 0.2, cheer: 0.1 }, null, null] });
    const before = { ...made };
    expect(voices.shot({ voice: 0, kind: "clap", delay: 0, gain: 0.2, duration: 0.01, offset: 0.3 }, 1)).toBe(true);
    expect(voices.shot({ voice: 0, kind: "whistle", delay: 0, gain: 0.1, hz: 2500, duration: 0.4 }, 1)).toBe(true);
    expect(voices.shot({ voice: 1, kind: "airHorn", delay: 0, gain: 0.1, hz: 400, duration: 1 }, 1)).toBe(true);
    expect(voices.shot({ voice: 7, kind: "clap", delay: 0, gain: 0.2, duration: 0.01 }, 1)).toBe(false);
    expect(made.sources - before.sources).toBe(1);
    expect(made.oscillators - before.oscillators).toBe(3);
    expect(() => voices.stop()).not.toThrow();
  });
});
