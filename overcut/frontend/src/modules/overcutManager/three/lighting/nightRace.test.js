/** RF-3D-02/03/04, RF-WKD-01, RF-SIM-11, RNF-02/05/07, SRS §6 and §7.2. */
import * as THREE from "three";
import NIGHT from "../../data/balance/floodlights.json";
import LOOK from "../../data/balance/view-look.json";
import SITES from "../../data/circuits/sites.json";
import { raceStartOf } from "../../components/hudConditions";
import { circuitFor } from "../../engine/venue";
import { lookAt, lookContextFor, siteFor, solarPosition } from "../sky";
import { trackTargetOf, weatherTimeline } from "../../engine/weather";
import { createVolume, setVolume } from "./atmosphere";
import { createNightDome, environmentSceneFor, envIsStale, envKeyOf } from "./environment";
import { floodlitFor, lightRigFor, raceLightingSite } from "./rig";
import { createFloodlights } from "./floodlights";
import { installBanks, planBanks } from "./nightLayout";
import { createLightMap } from "./trackLight";
import { enableWetSurface } from "../rain/wetSurface";
import { roadContacts } from "./roadContact";
import { createSprayLayer } from "../rain/spray";
import { lightCountsOf } from "./applyLights";
import { createWetPaint, wetPaintFor } from "./wetCar";

test("RF-3D-04 §7.2 | Atlas night lighting follows the venue across car eras", () => {
  expect(raceLightingSite("atlas-157", 2014, 157)).toEqual({circuitId:"lusail", floodlit:true});
  expect(raceLightingSite("marina-bay", 1999, 155)).toEqual({circuitId:"marina-bay", floodlit:true});
  expect(raceLightingSite("atlas-159", 2014, 159)).toEqual({circuitId:"jeddah", floodlit:true});
  expect(raceLightingSite("las-vegas", 2014, 160)).toEqual({circuitId:"las-vegas", floodlit:true});
  expect(raceLightingSite("las-vegas", 1982)).toEqual({circuitId:"las-vegas", floodlit:false});
  expect(raceLightingSite("lusail", 2014)).toEqual({circuitId:"lusail", floodlit:false});
  expect(raceLightingSite("bahrain", 2013)).toEqual({circuitId:"bahrain", floodlit:false});
});

test("RF-3D-04, RF-SIM-11. Sakhir keeps the real sunset and loses the bright desert haze at night", () => {
  const at = tau => {
    const look = lookAt(lookContextFor({ circuit: { ref: "bahrain" }, year: 2024, tau }));
    return lightRigFor({ look, floodlit: true, circuitId: "bahrain" });
  };
  const dusk = at(0);
  const dark = at(4200);
  expect(dusk.mode).toBe("twilight");
  expect(dusk.sky.afterglow).toBeGreaterThan(0);
  expect(dark.sky.afterglow).toBe(0);
  expect(dark.floodWeight).toBe(1);
  expect(dark.sky.nightAlpha).toBe(1);
  expect(dark.sky.glowStrength).toBeLessThan(0.3);
  expect(Math.max(...new THREE.Color(dark.fog.colour).toArray())).toBeLessThan(0.035);
  expect(at(0).sky).toEqual(dusk.sky);
});

test("RF-3D-05. Wing highlights are isolated from the nose, also after a wet LOD swap", () => {
  const view = createWetPaint();
  const paint = new THREE.MeshPhysicalMaterial({ roughness: 0, clearcoat: 1, clearcoatRoughness: 0.02 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(), paint);
  const nose = new THREE.Group();
  nose.add(body);
  const map = new THREE.Texture();
  view.trackCar(nose);
  view.update(wetPaintFor(1), { map, intensity: 1 });
  const wing = new THREE.Mesh(body.geometry, paint);
  const flap = new THREE.Mesh(body.geometry, paint);
  nose.add(wing, flap);
  nose.userData.damageNodes = { wing: { node: wing }, flaps: [flap] };
  view.trackCar(nose);
  view.trackCar(nose);
  view.update(wetPaintFor(1), { map, intensity: 1 });
  expect(wing.material).not.toBe(paint);
  expect(wing.material).toBe(flap.material);
  expect(wing.material.roughness).toBeGreaterThanOrEqual(LOOK.lighting.frontWing.roughWet);
  expect(wing.material.envMapIntensity).toBeLessThan(paint.envMapIntensity);
  expect(wing.material.color.equals(paint.color)).toBe(true);
  const shader = { fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  wing.material.onBeforeCompile(shader);
  expect(shader.fragmentShader).toContain("ocRollOff");
  view.update(wetPaintFor(0), { map, intensity: 1 });
  expect(wing.material.roughness).toBe(LOOK.lighting.frontWing.roughDry);
  expect(paint.roughness).toBe(0);
  view.restore();
  expect(paint.envMap).toBeNull();
  map.dispose();
  paint.dispose();
  body.geometry.dispose();
});

const refs = { "marina-bay": "marina_bay", "yas-marina": "yas_marina", bahrain: "bahrain", jeddah: "jeddah", lusail: "losail", "las-vegas": "vegas" };
const editions = Object.entries(SITES.races).flatMap(([year, rows]) =>
  rows.filter(([id]) => floodlitFor(id, Number(year))).map(([id, date]) => [id, date, Number(year)]));

test("every eligible GP has a lighting profile and finishes in artificial light", () => {
  expect(Object.keys(NIGHT.sites).sort()).toEqual(Object.keys(refs).sort());
  expect(new Set(editions.map(([id]) => id))).toEqual(new Set(Object.keys(refs)));
  expect(editions.length).toBeGreaterThanOrEqual(62);
  for (const [id, date, year] of editions) {
    const site = siteFor({ circuitId: id, date, year });
    const clock = raceStartOf({ packCircuitId: id, date });
    const ctx = lookContextFor({ circuit: { ref: refs[id] }, session: { date }, year });
    expect(ctx.hour * 3600).toBeCloseTo(clock.startSec, 4);
    expect(ctx.tzHours).toBe(site.tzHours);
    const race = { packCircuitId: id, date, baseLap: 90 };
    const thermal = weatherTimeline({ race, laps: 60, liveClimate: true, startState: 0 });
    expect(thermal.solarTrack).toBe(true);
    expect(thermal.sunElevation[0]).toBeCloseTo(solarPosition(ctx).trueElevationDeg, 1);
    expect(trackTargetOf(thermal, 60)).toBe(thermal.track[60]);
    const look = lookAt({ ...ctx, hour: ctx.hour + 1.5 });
    const rig = lightRigFor({ look, floodlit: true, circuitId: id });
    expect(rig.key.from).toBe("flood");
    expect(rig.floodWeight).toBeGreaterThan(0.95);
  }
});

test("race schedules resolve repeated venues, civil dates and dusk without overriding other sessions", () => {
  const hour = (ref, year, date) => lookContextFor({ circuit: { ref }, year, session: { date } }).hour;
  expect(hour("bahrain", 2020, "2020-11-29")).toBeCloseTo(17 + 10 / 60);
  expect(hour("bahrain", 2020, "2020-12-06")).toBeCloseTo(20 + 10 / 60);
  expect(hour("losail", 2021)).toBe(17);
  expect(hour("losail", 2023)).toBe(20);
  expect(hour("jeddah", 2021)).toBe(20.5);
  expect(lookContextFor({ circuit: { ref: "vegas" }, year: 2023 })).toMatchObject({ date: "2023-11-18", hour: 22 });
  expect(lookContextFor({ circuit: { ref: "vegas" }, year: 2024 })).toMatchObject({ date: "2024-11-23", hour: 22 });
  expect(lookContextFor({ circuit: { ref: "vegas" }, year: 2025 })).toMatchObject({ date: "2025-11-22", hour: 20 });
  expect(raceStartOf({ packCircuitId: "lusail", date: "2021-11-21", sessions: [{ kind: "race", startLocal: "16:30" }] }).startSec).toBe(16.5 * 3600);
  expect(lookContextFor({ circuit: { ref: "losail" }, year: 2021, session: { date: "2021-11-21", startLocal: "13:45" } }).hour).toBe(13.75);
  expect(floodlitFor("bahrain", 2013)).toBe(false);
  expect(floodlitFor("caesars-palace", 1982)).toBe(false);
  expect(floodlitFor("sepang", 2009)).toBe(false);
});

test("thermal inertia follows sunset and leaves historic afternoon starts alone", () => {
  const race = { packCircuitId: "yas-marina", date: "2024-12-08", baseLap: 95 };
  const make = r => weatherTimeline({ race: r, seed: "night", startState: 0, laps: 60, liveClimate: true });
  const result = make(race);
  expect(result.sunElevation[0]).toBeGreaterThan(0);
  expect(result.sunElevation[60]).toBeLessThan(0);
  expect(result.track[0]).toBeGreaterThan(result.track[60]);
  expect(make(race)).toEqual(result);
  expect(make({ ...race, sessions: [{ kind: "race", startLocal: "13:45" }] }).solarTrack).toBeUndefined();
  expect(make({ packCircuitId: "bahrain", date: "2013-04-21" }).solarTrack).toBeUndefined();
  expect(weatherTimeline({ race, laps: 60 }).solarTrack).toBeUndefined();
});

// RF-3D-04, RF-SIM-11, RNF-05/07. Compare sites at equal cloud and
// rainfall, independently of the different local hours on the calendar.
const nightAt = (id, tau, rainMmH = 0, cloud = 0) => {
  const ctx = lookContextFor({ circuit: { ref: refs[id] }, year: 2024, tau });
  const look = lookAt({ ...ctx, cover: cloud });
  return lightRigFor({ look, floodlit: true, circuitId: id, rainMmH });
};

test("a dark sky leaves the track lit and the city glow local to its venue", () => {
  const dome = createNightDome();
  const haze = new Set();
  const wetHaze = new Set();
  const stars = {};
  for (const id of Object.keys(refs)) {
    const dry = nightAt(id, 6000);
    const wet = nightAt(id, 6000, 7, 1);
    expect(dry.mode).toBe("night");
    expect(dry.sky.afterglow).toBe(0);
    expect(dry.floodWeight).toBe(1);
    expect(wet.flood.keyIntensity).toBe(dry.flood.keyIntensity);
    expect(wet.flood.headEmissive).toBe(dry.flood.headEmissive);
    haze.add(dry.fog.colour);
    wetHaze.add(wet.fog.colour);
    dome.update(dry);
    const u = dome.material.uniforms;
    stars[id] = u.ocSkyPhase.value.z;
    expect(u.alpha.value).toBe(1);
    expect(Math.max(...u.top.value.toArray())).toBeLessThan(0.01);
    const reflection = environmentSceneFor(dry);
    const probe = reflection.scene.children[0].material.uniforms;
    expect(probe.glowStrength.value).toBe(u.glowStrength.value);
    expect(probe.ocSkyPhase.value.z).toBe(0);
    reflection.dispose();
    dome.update(wet);
    expect(u.ocSkyPhase.value.z).toBe(0);
    dome.update(dry);
    expect(u.ocSkyPhase.value.z).toBe(stars[id]);
  }
  expect(haze.size).toBe(Object.keys(refs).length);
  expect(wetHaze.size).toBe(Object.keys(refs).length);
  for (const id of ["las-vegas", "marina-bay"]) {
    expect(stars[id]).toBeLessThan(stars.lusail);
    const city = nightAt(id, 6000, 7, 1);
    expect(city.sky.cloudGain).toBeGreaterThan(city.sky.glowStrength);
    expect(nightAt(id, 6000).sky.glowStrength).toBeGreaterThan(nightAt("lusail", 6000).sky.glowStrength);
  }
  dome.dispose();
});

test("a replay of the Yas Marina sunset preserves its warm phase and then loses it monotonically", () => {
  const dusk = nightAt("yas-marina", 1800);
  expect(dusk.sky.afterglow).toBeGreaterThan(0.9);
  expect(dusk.sky.duskMist).toBe(LOOK.lighting.nightSky.byCircuit["yas-marina"].duskMist);
  let prev = dusk;
  for (let tau = 1860; tau <= 6000; tau += 60) {
    const rig = nightAt("yas-marina", tau);
    expect(rig.sky.afterglow).toBeLessThanOrEqual(prev.sky.afterglow);
    expect(rig.sky.nightAlpha).toBeGreaterThanOrEqual(prev.sky.nightAlpha);
    expect(rig.floodWeight).toBeGreaterThanOrEqual(prev.floodWeight);
    prev = rig;
  }
  expect(prev.sky.afterglow).toBe(0);
  expect(nightAt("yas-marina", 1800).sky).toEqual(dusk.sky);
});

test("wet nights keep the upper sky dark, with spill under the clouds and reflected tarmac below", () => {
  const look = lookAt(lookContextFor({ circuit: { ref: "marina_bay" }, year: 2024 }));
  const rig = (rainMmH, film) => lightRigFor({ look: { ...look, film, cloud: 1 }, floodlit: true, rainMmH, circuitId: "marina-bay" });
  const volume = createVolume();
  const camera = new THREE.PerspectiveCamera();
  const apply = r => setVolume(volume, r, camera, { x: 0, z: 0 }, 400);
  const a = rig(0, 0), b = rig(7, 1);
  apply(a);
  const u = volume.uniforms;
  const glow = u.ocGlow.value.r;
  expect(u.ocDirect.value.r).toBe(0);
  expect(u.ocAmbient.value.r).toBeLessThan(glow);
  apply(b);
  expect(u.ocGlow.value.r).toBeGreaterThan(glow);
  expect(b.fog.colour).not.toEqual(a.fog.colour);
  expect(b.sky.afterglow).toBe(0);
  expect(envIsStale(envKeyOf(a), rig(0, 1))).toBe(true);
  const dry = environmentSceneFor(a), wet = environmentSceneFor(b);
  const ground = env => env.scene.children[0].material.uniforms.ground.value;
  expect(ground(wet).r).toBeLessThan(ground(dry).r);
  dry.dispose();
  wet.dispose();
  volume.dispose();
});

test.each(Object.entries(refs))("%s has full-lap coverage, including the grid and the service lane", (id, ref) => {
  const circuit = circuitFor({ circuit: ref }, 2024);
  const profile = NIGHT.sites[id];
  const plans = planBanks(circuit, profile);
  const banks = installBanks(plans, profile, null, null, () => true);
  expect(banks.length).toBeGreaterThan(90);
  expect(banks.some(b => b.share === 0)).toBe(true);
  expect(banks.some(b => b.service)).toBe(true);
  const map = createLightMap(circuit.points, "low");
  map.bake(banks, profile, plans);
  const { data, width } = map.texture.image;
  const { x, y, z } = map.bounds;
  const light = circuit.points.map(p => {
    const i = Math.floor((p.x - x) * z * width);
    const j = Math.floor((p.y - y) * z * width);
    return data[(j * width + i) * 4];
  });
  expect(Math.min(...light)).toBeGreaterThan(0);
  expect(Math.max(...light)).toBeGreaterThan(180);
  expect(light[0]).toBeGreaterThan(70);
  map.texture.dispose();
});

test("a roof vetoes the first candidate and a blocked site leaves no floating light", () => {
  const c = circuitFor({ circuit: "vegas" }, 2024);
  const profile = NIGHT.sites["las-vegas"];
  const plans = planBanks(c, profile).slice(0, 1);
  const { x, z } = plans[0].options[0];
  const field = { floorNear: () => 6 };
  const b = installBanks(plans, profile, () => 5, field, p => p.x !== x || p.z !== z);
  expect(b).toHaveLength(1);
  expect(b[0].y).toBe(6);
  expect(b[0].hy).toBe(5 + profile.height);
  expect(installBanks(plans, profile, () => 5, field, () => false)).toHaveLength(0);
});

test("Jeddah keeps its lit skyline above the bare deck and releases it on teardown", () => {
  const c = circuitFor({ circuit: "jeddah" }, 2024);
  const city = new THREE.Group();
  const fallback = new THREE.Group();
  fallback.add(city);
  const flood = createFloodlights(c, { circuitId: "jeddah", quality: "low" });
  flood.attach(fallback);
  expect(city.parent).toBe(fallback);
  flood.attach(new THREE.Group(), city);
  flood.place({ heightAt: () => 2.5 });
  expect(city.parent).toBe(flood.group);
  const wall = flood.group.children.find(n => Array.isArray(n.material));
  expect(wall.geometry.index.count).toBeGreaterThan(c.points.length);
  expect(wall.geometry.attributes.position.getY(2)).toBeCloseTo(2.5 + NIGHT.landmarks[c.splineId].wallHeightM);
  flood.dispose();
  expect(city.parent).toBe(fallback);
});

test("contact shadows and red scatter use the drawn pose and lamp switch, including replay seeks", () => {
  const box = { width: 1.8, length: 4.9 };
  const make = x => {
    const object = new THREE.Object3D();
    object.position.set(x, 1, 0);
    return { object, yaw: Math.PI / 2, rainLights: { lit: false } };
  };
  const cars = [make(31), make(2), make(19), make(9), make(45), make(25)];
  cars[2].object.visible = false;
  const layer = roadContacts("medium");
  const frame = () => layer.update({ x: 0, z: 0 }, cars, box);
  frame();
  const u = layer.uniforms;
  expect(roadContacts("low")).toBeNull();
  expect(u.ocCarCount.value).toBe(NIGHT.contact.limit.medium);
  expect([...u.ocCars.value].filter((_, i) => i % 4 === 0)).toEqual([2, 9, 25, 31]);
  expect(u.ocAxes.value[1]).toBeCloseTo(1);
  expect(u.ocAxes.value[2]).toBe(0);
  cars[1].rainLights.lit = true;
  frame();
  expect(u.ocAxes.value[2]).toBe(1);
  layer.update(null);
  expect(u.ocCarCount.value).toBe(0);
  const wake = createSprayLayer({ quality: "high" });
  const particle = { x: 0, y: 1, z: 0, heading: 0, speedMps: 60, seed: 82, spray: 0.9 };
  const scatter = tailLight => {
    const n = wake.update([{ ...particle, tailLight }], { t: 1.5 });
    const data = wake.mesh.geometry.getAttribute("aOcMist");
    return Math.max(...Array.from({ length: n }, (_, i) => data.getY(i)));
  };
  expect(scatter(0)).toBe(0);
  const on = scatter(1);
  expect(on).toBeGreaterThan(0);
  expect(scatter(0)).toBe(0);
  expect(scatter(1)).toBe(on);
  wake.dispose();
});

test("wet shader installed after the first dry frame supplies local water to the reflections", () => {
  const c = circuitFor({ circuit: "vegas" }, 2024);
  const flood = createFloodlights(c, { circuitId: "las-vegas" });
  const mat = new THREE.MeshStandardMaterial();
  const road = new THREE.Mesh(new THREE.PlaneGeometry(), mat);
  road.geometry.setAttribute("aOcLine", new THREE.Float32BufferAttribute([0,0,0,0], 1));
  flood.attach(road);
  const compile = () => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    mat.onBeforeCompile(shader);
    return shader.fragmentShader;
  };
  const key = mat.customProgramCacheKey();
  expect(compile()).not.toContain("#define OC_BANK_FILM");
  enableWetSurface(mat);
  expect(mat.customProgramCacheKey()).not.toBe(key);
  const wet = compile();
  expect(wet).toContain("#define OC_BANK_FILM");
  expect(wet).toContain("float ocCoating =");
  expect(wet.match(/uniform sampler2D ocBankMap/g)).toHaveLength(1);
  flood.dispose();
  road.geometry.dispose();
  mat.dispose();
});

test.each(["low", "medium", "high"])("%s preserves the light budget through a sunset, rain and a replay seek", quality => {
  const c = circuitFor({ circuit: "yas_marina" }, 2024);
  const id = "yas-marina";
  const pointCount = LOOK.lighting.flood.pointLights[quality];
  const flood = createFloodlights(c, { circuitId: id, quality, pointCount });
  const scene = new THREE.Scene();
  scene.add(flood.group);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  scene.add(mesh);
  const prior = jest.fn();
  mesh.material.onBeforeCompile = prior;
  flood.attach(mesh);
  flood.attach(mesh);
  const makeShader = () => ({ ...THREE.ShaderLib.standard, uniforms: {} });
  const shader = makeShader();
  mesh.material.onBeforeCompile(shader);
  expect(prior).toHaveBeenCalledTimes(1);
  expect(shader.fragmentShader.match(/uniform sampler2D ocBankMap/g)).toHaveLength(1);
  expect(shader.fragmentShader.includes("#define OC_BANK_LOW")).toBe(quality === "low");
  const frame = tau => {
    const look = lookAt(lookContextFor({ circuit: c, year: 2024, tau }));
    const rig = lightRigFor({ look, quality, floodlit: true, circuitId: id, rainMmH: tau > 3000 ? 8 : 0 });
    flood.update(rig);
    flood.setSurface(tau > 3000 ? 0.6 : 0, tau);
    flood.focus({ x: c.points[0].x, z: c.points[0].y });
    expect(lightCountsOf(scene).point).toBe(pointCount);
    expect(lightCountsOf(scene).pointShadows).toBe(0);
    return [shader.uniforms.ocBankLevel.value.x, ...flood.pointLights.map(l => l.intensity)];
  };
  const a = frame(0);
  const mist = flood.group.getObjectByName("lamp-mist");
  expect(Boolean(mist)).toBe(quality !== "low");
  const clear = mist?.material.uniforms.mist.value;
  const b = frame(6600);
  expect(mist?.count).toBe(quality === "low" ? undefined : flood.standingCount());
  expect(mist?.material.depthWrite).toBe(quality === "low" ? undefined : false);
  expect(mist?.material.uniforms.mist.value > clear).toBe(quality !== "low");
  expect(b[0]).toBeGreaterThan(a[0]);
  expect(frame(0)).toEqual(a);
  const disposed = jest.fn();
  shader.uniforms.ocBankMap.value.addEventListener("dispose", disposed);
  flood.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
