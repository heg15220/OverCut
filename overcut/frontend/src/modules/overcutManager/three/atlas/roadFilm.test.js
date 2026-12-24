/** RF-3D-02/03/04 RF-SIM-10/11 RNF-02/05/07 SRS §7.2. */
import * as THREE from "three";
import { loadSite } from "../../components/atlas/atlasData";
import { atlasRace } from "../../engine/customSeason";
import { circuitFor } from "../../engine/venue";
import { lineAt } from "../../engine/trackData";
import { wetLookFor } from "../rain/wetSurface";
import { filmSampleAt } from "../rain/surfaceFilm";
import { applyRoadDetail } from "../circuitDetail/road";
import { buildRoad, ribbonFrames } from "./road";
import { raceSurface } from "./roadFilm";

const setup = async (id, cast = false) => {
  const site = await loadSite(id);
  const circuit = circuitFor(atlasRace(site), 2014);
  const road = buildRoad(site, ribbonFrames(site));
  // Restore fresh GLTF material instances, as in the race loader.
  for (const mesh of road.children) {
    mesh.material.map?.dispose();
    mesh.material.dispose();
    mesh.material = new THREE.MeshStandardMaterial();
  }
  if (cast) {
    const kerb = road.getObjectByName("atlas-kerb");
    kerb.geometry.dispose();
    kerb.geometry = new THREE.BoxGeometry(0.35, 0.08, 0.15);
    kerb.position.set(...site.points[50]);
  }
  const film = raceSurface(site, circuit, road, 22);
  const get = kind => road.getObjectByName("atlas-" + kind);
  const dispose = () => {
    const materials = new Set();
    road.children.forEach(m => {
      m.geometry.dispose();
      m.dispose?.();
      materials.add(m.material);
    });
    materials.forEach(m => m.dispose());
  };
  return { film, get, site, circuit, dispose };
};

const field = {
  n:144, width:9, halfM:8,
  rain:Array.from({length:144}, (_,i)=>i/10),
  mm:Array.from({length:144*9}, (_,i)=>Math.floor(i/9)/100 + 0.1 * Math.abs(i%9 - 4)),
};
const rain = wetLookFor({ surface:field, rainRate:2, waterMm:{line:0.1, off:2}, timeSec:7 });

test.each([106, 116])("underpass and bridge %i get distinct rain and elevation coordinates", async id => {
  const { get, circuit, site, dispose } = await setup(id);
  const { position, aOcLap:lap, aOcLat:lat, aOcLine:line } = get("asphalt").geometry.attributes;
  expect(lap.getX(0)).toBe(0);
  expect(lap.getX(lap.count - 1)).toBe(1);
  const stations = [];
  let s = 0;
  for (let k=1; k<position.count; k+=3) {
    const p = site.points[s];
    if (p && Math.hypot(position.getX(k)-p[0], position.getY(k)-p[1], position.getZ(k)-p[2]) < 0.001) {
      expect(lap.getX(k)).toBeCloseTo(circuit.distShare[s], 6);
      expect(lat.getX(k-1)).toBeCloseTo(-site.width/2);
      expect(lat.getX(k+1)).toBeCloseTo(site.width/2);
      expect(line.getX(k)).toBeCloseTo(lineAt(circuit,circuit.distShare[s]).line, 4);
      stations.push(k);
      s++;
    }
  }
  expect(s).toBe(site.points.length);
  const pair = stations.map(i => [i, stations.find(j => Math.abs(position.getY(i)-position.getY(j)) > 4 &&
    Math.hypot(position.getX(i)-position.getX(j),position.getZ(i)-position.getZ(j)) < 4.5)]).find(r=>r[1]);
  expect(pair).toBeDefined();
  const [a,b] = pair.map(i=>filmSampleAt(field, lap.getX(i), 0));
  expect(Math.abs(a.mm-b.mm)).toBeGreaterThan(0.1);
  expect(Math.abs(a.rain-b.rain)).toBeGreaterThan(1);
  dispose();
});

test("a separately cast kerb uses its own transform and the nearest road station", async () => {
  const { get, circuit, dispose } = await setup(106, true);
  const { position, aOcLap:lap } = get("kerb").geometry.attributes;
  expect(lap.count).toBe(position.count);
  for (let k=0; k<lap.count; k++) expect(lap.getX(k)).toBeCloseTo(circuit.distShare[50], 3);
  dispose();
});

test("wet asphalt, dirt, grid and paint share the same texture through a dry transition", async () => {
  const { get, film, dispose } = await setup(147);
  film.update(rain);
  const texture = film.uniforms.ocField.value;
  expect(texture.image.width).toBe(9);
  expect(texture.image.height).toBe(144);
  expect(film.uniforms.ocFieldSize.value.z).toBe(8);
  const version = texture.version;
  const released = jest.fn();
  texture.addEventListener("dispose", released);
  for (const kind of ["asphalt","dirt","paint","extra-grid"]) {
    const mesh = get(kind);
    expect(mesh.geometry.attributes.aOcLap.count).toBe(mesh.geometry.attributes.position.count);
    applyRoadDetail(mesh.material, kind === "dirt" ? "gravel" : kind, { quality:"high" });
    const shader = { ...THREE.ShaderLib.standard, uniforms:{} };
    mesh.material.onBeforeCompile(shader);
    expect(shader.uniforms.ocField.value).toBe(texture);
    const f = shader.fragmentShader;
    expect(f.indexOf("vec2 ocRoadSlope")).toBeGreaterThan(0);
    expect(f.indexOf("vec2 ocRoadSlope")).toBeLessThan(f.indexOf("float ocCoating"));
    if (["asphalt","dirt"].includes(kind)) {
      expect(f).toContain("float atRubber");
      expect(f).toContain("float ocRoadMottle");
      expect(f.indexOf("float ocRoadMottle")).toBeLessThan(f.indexOf("float atRubber"));
    }
  }
  film.update(rain);
  expect(texture.version).toBe(version);
  film.update(wetLookFor({}));
  expect(film.uniforms.ocWetOn.value).toBe(0);
  expect(film.uniforms.ocFieldSize.value.z).toBe(0);
  dispose();
  expect(released).toHaveBeenCalledTimes(1);
});

test("Chili Bowl has wheel paths on clay and never binds outdoor rainfall", async () => {
  const { get, film, dispose } = await setup(74);
  expect(film).toBeNull();
  expect(get("dirt").geometry.attributes.aAtBend).toBeDefined();
  expect(get("dirt").material.userData.ocWet.uniforms.ocField.value).toBeNull();
  expect(get("extra-grid")).toBeUndefined();
  dispose();
});
