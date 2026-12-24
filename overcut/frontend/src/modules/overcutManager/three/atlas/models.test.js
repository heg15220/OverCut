/** RF-3D-01/02/03/04, RNF-02/03/04/05/07/09, SRS §7.2. The release binaries live outside Git. */
import * as THREE from "three";
import catalog from "../../data/atlasCatalog.json";
import manifest from "../../data/atlasModels.json";
import { fetchCached, gltfLoader } from "../assets/loader";
import { atlasModelUrl, readAtlasModel } from "./models";
import { loadAtlasPreview, loadAtlasRace } from "./race";
import { buildHeightField } from "../assets/assetCircuit";
import { loadSite } from "../../components/atlas/atlasData";
import { atlasRace } from "../../engine/customSeason";
import { circuitFor } from "../../engine/venue";

jest.mock("../assets/loader", () => ({ fetchCached: jest.fn(), gltfLoader: jest.fn() }));

const spa = catalog.find(entry => entry.id === 87);
const bytes = () => new ArrayBuffer(manifest.models[spa.id].bytes);
const makeScene = () => {
  const scene = new THREE.Group();
  scene.userData = { atlasId: spa.id, stands: [] };
  const road = new THREE.Group(), surroundings = new THREE.Group();
  road.name = "atlas-road";
  surroundings.name = "atlas-surroundings";
  for (const kind of ["terrain", "asphalt", "paint"]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
    mesh.name = "atlas-" + kind;
    road.add(mesh);
  }
  scene.add(road, surroundings);
  return scene;
};
beforeEach(() => jest.clearAllMocks());

test("one versioned GLB per geographic route, within the circuit budget and centreline tolerance", () => {
  const real = catalog.filter(entry => entry.available);
  const items = Object.values(manifest.models);
  expect(real).toHaveLength(160);
  expect(items).toHaveLength(real.length);
  expect(manifest.release).toBe("atlas-20261224-permanent");
  expect(items.filter(item => item.survey.pit?.kind === "survey")).toHaveLength(133);
  expect(items.filter(item => item.survey.pit?.kind === "apron")).toHaveLength(26);
  for (const id of [4,5,6,7,47,82,151,153,154,155,158,159,160,161,163]) {
    expect(manifest.models[id].survey.pit.kind).toBe("survey");
  }
  expect(manifest.models[162]).toBeUndefined();
  expect(manifest.models[31].survey).toMatchObject({ garageCount: 43, grandstandFrontM: 163.02 });
  expect(manifest.models[31].survey.frontageM).toBeGreaterThan(300);
  expect(manifest.models[7].survey.frontageM).toBeCloseTo(265.42, 0);
  expect(manifest.models[163].survey).toMatchObject({ garageCount: 24, frontageM: 193.94 });
  expect(items.filter(item => item.survey.frontageM > 0)).toHaveLength(23);
  expect(new Set(items.map(item => item.path)).size).toBe(real.length);
  for (const entry of real) {
    const model = manifest.models[entry.id];
    if (entry.kind === "road") {
      const { kerbs, mappedBarrierShare, barrierM } = model.survey.trackside;
      expect(kerbs.entryM).toBeGreaterThan(0);
      expect(kerbs.exitM).toBeGreaterThan(0);
      expect(kerbs.units).toBeGreaterThan(0);
      expect(mappedBarrierShare).toBeGreaterThanOrEqual(0);
      expect(mappedBarrierShare).toBeLessThanOrEqual(1);
      expect((barrierM.armco || 0) + (barrierM.concrete || 0)).toBeGreaterThan(0);
    }
    expect(model.bytes).toBeGreaterThan(0);
    expect(model.bytes).toBeLessThanOrEqual(60000000);
    expect(model.build).toBe("survey-5");
    expect(model.maxDeviationM).toBeLessThanOrEqual(0.01);
    expect(model.survey.landscapeM).toBeGreaterThanOrEqual(11000);
    expect(model.survey.sampleM).toBeGreaterThan(0);
    expect(model.survey.imageUrl).toMatch(/^https?:\/\//);
    const { trees, municipalTreeHeights, laserTreeHeights, photogrammetricTreeHeights, estimatedCanopyHeights } = model.survey;
    const vicmap = model.survey.vicmapTreeHeights || 0;
    expect(municipalTreeHeights + laserTreeHeights + photogrammetricTreeHeights + estimatedCanopyHeights + vicmap).toBeLessThanOrEqual(trees);
    expect(model.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(model.textures).toBeGreaterThan(0);
    expect(model.instances).toBeGreaterThan(0);
    expect(model.triangles).toBeGreaterThan(0);
    expect(atlasModelUrl(entry)).toContain(model.path + "?v=" + manifest.hash);
  }
  expect(manifest.models[40].survey.vicmapTreeHeights).toBeGreaterThan(0);
  for (const id of [9, 24]) {
    const { photogrammetricTreeHeights, laserTreeHeights } = manifest.models[id].survey;
    expect(photogrammetricTreeHeights).toBeGreaterThan(0);
    expect(laserTreeHeights).toBe(0);
  }
  expect(atlasModelUrl({ id: 56 })).toBeNull();
  expect(atlasModelUrl({ id: 148 })).toBeNull();
});

test("RF-3D-04 protection finishes share their tile and release it once", async () => {
  const scene = makeScene();
  const materials = ["wall-units", "steel", "tyre-barrier"].map(kind => {
    const material = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material);
    mesh.name = "atlas-" + kind;
    scene.getObjectByName("atlas-road").add(mesh);
    return material;
  });
  fetchCached.mockResolvedValueOnce(bytes());
  gltfLoader.mockReturnValueOnce({ parseAsync: async () => ({scene}) });
  const result = await readAtlasModel(spa, {}, () => false, true);
  const maps = materials.map(mat => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain("#define OC_FINISH_");
    return shader.uniforms.ocFinishMap.value;
  });
  expect(new Set(maps).size).toBe(1);
  const disposed = jest.spyOn(maps[0], "dispose");
  result.detail.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
});

test("incomplete responses and stale selections never enter the parser", async () => {
  fetchCached.mockResolvedValueOnce(new ArrayBuffer(23)).mockResolvedValueOnce(bytes());
  expect(await readAtlasModel(spa, {}, () => false)).toBeNull();
  expect(await readAtlasModel(spa, {}, () => true)).toBeNull();
  expect(gltfLoader).not.toHaveBeenCalled();
});

test("RF-3D-03 §7.2 race adapter keeps elevation, cross slope and single ownership of the crowd", async () => {
  const site = await loadSite(87);
  const circuit = circuitFor(atlasRace(site),2024);
  const scene = makeScene();
  fetchCached.mockResolvedValueOnce(bytes());
  gltfLoader.mockReturnValueOnce({ parseAsync: async () => ({scene}) });
  const result = await loadAtlasRace(circuit,{},()=>false);
  expect(result.scene).toBe(scene);
  expect(scene.getObjectByName("crowd-root")).toBeUndefined();
  const i = 41;
  expect(result.heightAt(circuit.distShare[i],2)).toBeCloseTo(site.points[i][1]+2*Math.tan(site.points[i][3]*Math.PI/180));
  expect(result.heightAt(1)).toBeCloseTo(result.heightAt(0));
  expect(result.spline.points[i]).toEqual(site.points[i].slice(0, 3));
  const field = await buildHeightField(scene, result.spline.points);
  expect(field.tyreHeight).toEqual(expect.any(Function));
  result.detail.dispose();
});

test("RF-3D-03 mismatched saved routes keep their own track even when their sample counts match", async () => {
  const site = await loadSite(87);
  const old = circuitFor(atlasRace(site), 2024);
  const moved = { ...old, points: old.points.map((p, i) => i ? p : { ...p, x: p.x + 5 }) };
  expect(await loadAtlasRace(moved, {}, () => false)).toBeNull();
  expect(fetchCached).not.toHaveBeenCalled();
});

test("RF-SIM-12 RF-3D-03 §7.2 | don't place a saved pit stop over a newer service lane", async () => {
  const site = await loadSite(79);
  const current = atlasRace(site);
  const circuit = circuitFor(current, 2024);
  expect(circuit.pit.hash).toEqual(manifest.models[79].survey.pit.hash);
  for (const pit of [{ ...circuit.pit, hash:"old" }, { ...circuit.pit, kind:"apron", hash:undefined }]) {
    const saved = { ...circuit, pit };
    expect(await loadAtlasRace(saved, {}, () => false)).toBeNull();
    expect(await loadAtlasPreview(saved, {}, () => false)).toBeNull();
  }
  expect(fetchCached).not.toHaveBeenCalled();
});

test("RF-3D-04 TV cameras avoid transformed crowns and ignore cutaway roofs and invisible prototypes", async () => {
  const scene = new THREE.Group();
  scene.position.x = 5;
  const crowns = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 8, 6), new THREE.MeshStandardMaterial(), 1);
  crowns.userData.cameraVolume = true;
  crowns.setMatrixAt(0, new THREE.Matrix4().makeTranslation(40, 8, 43));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(60, 2, 60));
  roof.position.y = 31;
  roof.userData.cameraCutaway = true;
  scene.add(crowns, roof);
  const field = await buildHeightField(scene, [[0, 0, 0], [52, 4, 56]]);
  expect(field.topNear(45, 43)).toBeCloseTo(12);
  expect(field.topNear(5, 0)).toBeNull();
});

test("restore the GLB with the original surface detail and live spectators", async () => {
  const scene = makeScene();
  fetchCached.mockResolvedValueOnce(bytes());
  gltfLoader.mockReturnValueOnce({ parseAsync: async () => ({ scene }) });
  const result = await readAtlasModel(spa, {}, () => false);
  expect(result.road.getObjectByName("atlas-paint").material.polygonOffset).toBe(true);
  expect(result.surroundings.getObjectByName("crowd-root")).toBeTruthy();
  result.surroundings.userData.dispose();
  expect(result.surroundings.getObjectByName("crowd-root")).toBeUndefined();
});

test("a late or mismatched scene releases its geometry instead of replacing the next selection", async () => {
  for (const late of [false, true]) {
    const scene = makeScene();
    scene.userData.atlasId = 99;
    const free = jest.spyOn(scene.getObjectByName("atlas-terrain").geometry, "dispose");
    let cancelled = false;
    fetchCached.mockResolvedValueOnce(bytes());
    gltfLoader.mockReturnValueOnce({ parseAsync: async () => {
      cancelled = late;
      return { scene };
    } });
    const load = readAtlasModel(spa, {}, () => cancelled);
    const result = await load.catch(error => error.message);
    expect(result).toBe(late ? null : "Atlas model does not match route");
    expect(free).toHaveBeenCalledTimes(1);
  }
});
