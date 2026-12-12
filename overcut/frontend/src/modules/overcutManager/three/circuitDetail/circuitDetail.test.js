/** RF-3D-01/03/04, RNF-02/03/07, SRS §7.2. Cross-surface and scene lifecycle tests. */
import * as THREE from "three";
import Ajv from "ajv";
import settings from "../../data/balance/circuit-detail.json";
import schema from "../../engine/packs/schema/circuit-detail.schema.json";
import layouts from "../../data/circuits/structures.json";
import road from "../../data/balance/road-detail.json";
import { enableWorldWet } from "../rain/worldWet";
import { detailCircuit } from "./index";
import { applyStructureDetail, structureKinds } from "./structures";
import { buildSignalBridge, signalMaterials } from "./gantry";

const renderer = { capabilities: { getMaxAnisotropy: () => 4 } };
const compile = material => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader, renderer);
  return shader;
};

test("RNF-07 · all reviewed layouts have distinct, calibrated structure assignments", () => {
  expect(new Ajv().validate(schema, settings)).toBe(true);
  expect(settings.detail.fadeEndM).toBeGreaterThan(settings.detail.fadeStartM);
  const ids = Object.keys(layouts).filter(key => key !== "$comment");
  expect(ids.sort()).toEqual(Object.keys(road.materials).sort());
  expect(ids.length).toBeGreaterThanOrEqual(39);
  for (const id of ids) {
    const kinds = structureKinds(id);
    expect(kinds.size).toBeGreaterThan(0);
    expect(kinds.size).toEqual(Object.values(layouts[id]).flat().length);
    for (const kind of new Set(kinds.values())) expect(settings.finishes[kind]).toBeDefined();
  }
  expect(structureKinds("shanghai-1").has("advert_side_a_22")).toBe(false);
  expect(structureKinds("new-layout").size).toBe(0);
});

test("RF-3D-01 · preview, live copy and shared glTF keep independent material state", () => {
  const map = new THREE.Texture();
  const original = new THREE.MeshBasicMaterial({ name: "cota_pits_4", map, alphaTest: 0.4, vertexColors: true });
  const grass = new THREE.MeshStandardMaterial({ name: "cota_pits_33", map });
  const source = new THREE.Mesh(new THREE.BoxGeometry(), [original, original, grass]);
  const live = source.clone();
  const preview = source.clone();
  const raceDetail = detailCircuit(live, { id: "austin-1", quality: "high", renderer });
  const previewDetail = detailCircuit(preview, { id: "austin-1", quality: "low", renderer });
  const [vinyl, second, terrain] = live.material;
  expect(vinyl).toBe(second);
  expect(vinyl.isMeshStandardMaterial).toBe(true);
  expect(vinyl.alphaTest).toBe(original.alphaTest);
  expect(vinyl.vertexColors).toBe(true);
  expect(vinyl.map).toBe(terrain.map);
  expect(vinyl.map.anisotropy).toBe(4);
  expect(preview.material[0].map.anisotropy).toBe(2);
  expect(vinyl.map.source).toBe(map.source);
  expect(live.geometry).toBe(source.geometry);
  expect(compile(preview.material[0]).uniforms.ocFinishMap).toBeUndefined();
  const sign = compile(vinyl);
  const turf = compile(terrain);
  expect(sign.fragmentShader).toContain("ocPrintFootprint");
  raceDetail.update(12, 0.62);
  expect(sign.uniforms.ocStructureWet.value).toBe(0.62);
  expect(turf.uniforms.ocNatTime.value).toBe(12);
  expect(turf.uniforms.ocNatWet).toBe(sign.uniforms.ocStructureWet);
  expect(compile(preview.material[2]).uniforms.ocNatWet.value).toBe(0);
  const disposed = jest.fn();
  const disposedSource = jest.fn();
  for (const resource of [vinyl, vinyl.map, sign.uniforms.ocFinishMap.value, turf.uniforms.ocNatTile.value]) {
    resource.addEventListener("dispose", disposed);
  }
  map.addEventListener("dispose", disposedSource);
  previewDetail.dispose();
  expect(disposed).not.toHaveBeenCalled();
  raceDetail.dispose();
  expect(disposed).toHaveBeenCalledTimes(4);
  expect(disposedSource).not.toHaveBeenCalled();
  expect(map.anisotropy).toBe(1);
  expect(original.map).toBe(map);
  expect(source.material[0]).toBe(original);
});

test("RF-3D-04 · two simultaneous views have separate rain masks and compatible print shaders", () => {
  const makeView = () => {
    const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const wet = enableWorldWet([material], {
      data: new Uint8Array(4), size: 1, minX: 0, minZ: 0, span: 1, maxLineDistM: 20,
    });
    const context = { quality: "high", wetness: { value: 0 } };
    applyStructureDetail(material, "sign", context);
    const shader = compile(material);
    expect(shader.fragmentShader.match(/float ocFootprint\b/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain("OC_FINISH_SIGN");
    return { wet, shader, release() {
      wet.dispose();
      context.finishMap.dispose();
      material.map.dispose();
      material.dispose();
    } };
  };
  const a = makeView();
  const b = makeView();
  expect(a.shader.uniforms.ocwMask.value).toBe(a.wet.texture);
  b.release();
  expect(a.shader.uniforms.ocwMask.value).toBe(a.wet.texture);
  a.release();
  expect(a.shader.uniforms.ocwMask.value).toBeNull();
});

test("RF-3D-03 · five lamps still have paired faces and share one mipmapped lens", () => {
  const materials = { ...signalMaterials(), steel: new THREE.MeshStandardMaterial() };
  const group = new THREE.Group();
  const lights = buildSignalBridge(group, materials, { halfSpanM: 8 }, [-2, -1, 0, 1, 2], { heightM: 7, faceOffsetM: 0.41 });
  expect(lights.map(lamp => lamp.index)).toEqual([0,0,1,1,2,2,3,3,4,4]);
  expect(materials.lightOn.emissiveMap).toBe(materials.lightOff.map);
  expect(materials.lightOff.map.generateMipmaps).toBe(true);
  expect(group.children).toHaveLength(12);
  for (const { mesh, index } of lights) {
    expect(mesh.position.z).toBe(index - 2);
    expect(Math.abs(mesh.position.x)).toBe(0.41);
    expect(mesh.position.y).toBe(7);
  }
  new Set(group.children.map(node => node.geometry)).forEach(geometry => geometry.dispose());
  materials.lightOff.map.dispose();
  Object.values(materials).forEach(material => material.dispose());
});
