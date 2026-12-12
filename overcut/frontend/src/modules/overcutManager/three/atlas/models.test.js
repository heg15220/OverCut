/** RF-3D-01/02/03, RNF-02/03/04, §7.2. The release binaries live outside Git. */
import * as THREE from "three";
import catalog from "../../data/atlasCatalog.json";
import manifest from "../../data/atlasModels.json";
import { fetchCached, gltfLoader } from "../assets/loader";
import { atlasModelUrl, readAtlasModel } from "./models";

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
  expect(items).toHaveLength(real.length);
  expect(new Set(items.map(item => item.path)).size).toBe(real.length);
  for (const entry of real) {
    const model = manifest.models[entry.id];
    expect(model.bytes).toBeGreaterThan(0);
    expect(model.bytes).toBeLessThanOrEqual(60000000);
    expect(model.maxDeviationM).toBeLessThanOrEqual(2);
    expect(model.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(model.textures).toBeGreaterThan(0);
    expect(model.instances).toBeGreaterThan(0);
    expect(model.triangles).toBeGreaterThan(0);
    expect(atlasModelUrl(entry)).toContain(model.path + "?v=" + manifest.hash);
  }
  expect(atlasModelUrl({ id: 56 })).toBeNull();
  expect(atlasModelUrl({ id: 148 })).toBeNull();
});

test("incomplete responses and stale selections never enter the parser", async () => {
  fetchCached.mockResolvedValueOnce(new ArrayBuffer(23)).mockResolvedValueOnce(bytes());
  expect(await readAtlasModel(spa, {}, () => false)).toBeNull();
  expect(await readAtlasModel(spa, {}, () => true)).toBeNull();
  expect(gltfLoader).not.toHaveBeenCalled();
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
