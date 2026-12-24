/** RF-3D-01/03/04, RNF-02/03/07, SRS §7.2. Circuit surface coverage and wet/dry shader ordering. */
import * as THREE from "three";
import Ajv from "ajv";
import detail from "../../data/balance/road-detail.json";
import schema from "../../engine/packs/schema/road-detail.schema.json";
import { enableWorldWet } from "../rain/worldWet";
import { applyRoadDetail, roadKind } from "./road";

const compile = (material) => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader;
};

test("RNF-07 · named material assignments are unambiguous in all reviewed GLBs", () => {
  const validate = new Ajv().compile(schema);
  expect(validate(detail)).toBe(true);
  expect(Object.keys(detail.materials).length).toBeGreaterThanOrEqual(39);
  for (const [id, entries] of Object.entries(detail.materials)) {
    const names = Object.values(entries).flat();
    expect(new Set(names).size).toBe(names.length);
    for (const [kind, materials] of Object.entries(entries)) {
      for (const name of materials) expect(roadKind(name, id)).toBe(kind);
    }
  }
  expect(roadKind("ROAD1X_19", "spa-francorchamps-2")).toBe("gravel");
  expect(roadKind("ROAD1X_96", "spa-francorchamps-2")).toBeNull();
  expect(roadKind("advert_side_a_22", "shanghai-1")).toBe("asphalt");
  expect(roadKind("PaletteMaterial001", "jeddah-1")).toBe("mixed");
});

test("RF-3D-03 · tyre paths reuse the rain mask, then film covers the stone normals", () => {
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  const map = material.map;
  const wet = enableWorldWet([material], {
    data: new Uint8Array([128, 255, 128, 255]), size: 1, minX: 0, minZ: 0, span: 1, maxLineDistM: 20,
  });
  const before = material.customProgramCacheKey();
  applyRoadDetail(material, "mixed", { quality: "high" });
  applyRoadDetail(material, "mixed", { quality: "high" });
  const { fragmentShader, uniforms } = compile(material);
  expect(material.map).toBe(map);
  expect(material.customProgramCacheKey()).toContain(before);
  expect(uniforms.ocwMask.value).toBe(wet.texture);
  expect(fragmentShader.match(/uniform sampler2D ocRoadGrain/g)).toHaveLength(1);
  expect(fragmentShader).toContain("#define OC_ROAD_MIXED");
  expect(fragmentShader).toContain("#define OC_ROAD_ASPHALT");
  expect(fragmentShader.indexOf("ocRoadWeight *= ocRoadCoverage")).toBeLessThan(fragmentShader.indexOf("float ocBinder"));
  expect(fragmentShader).toContain("float ocExposed");
  expect(fragmentShader).toContain("#define OC_ROAD_LINE");
  expect(fragmentShader).toContain("#define OC_ROAD_FINE");
  expect(fragmentShader).toContain("float ocRoadDry");
  expect(fragmentShader.indexOf("float ocRoadDry")).toBeLessThan(fragmentShader.indexOf("float ocwGloss"));
  expect(fragmentShader).toContain("vec2 ocRoadSlope");
  expect(fragmentShader.indexOf("vec2 ocRoadSlope")).toBeLessThan(fragmentShader.indexOf("float ocCoating"));
  wet.dispose();
  material.dispose();
  map.dispose();
});

test("RNF-02/03 · previews share one mipmapped tile until the last material is disposed", () => {
  const kerb = new THREE.MeshPhysicalMaterial({ specularIntensity: 0 });
  const gravel = new THREE.MeshStandardMaterial();
  const mixed = new THREE.MeshStandardMaterial();
  applyRoadDetail(kerb, "kerb", { quality: "low" });
  applyRoadDetail(gravel, "gravel");
  applyRoadDetail(mixed, "mixed");
  expect(compile(mixed).uniforms.ocRoadGrain).toBeUndefined();
  const shader = compile(kerb);
  const tile = shader.uniforms.ocRoadGrain.value;
  expect(shader.vertexShader).toContain("varying vec2 vOcRoadXZ");
  expect(shader.fragmentShader).not.toContain("#define OC_ROAD_WET_MASK");
  expect(shader.fragmentShader).not.toContain("#define OC_ROAD_FINE");
  expect(shader.fragmentShader).toContain("#define OC_ROAD_LIGHT");
  expect(kerb.specularIntensity).toBe(detail.minimumSpecular);
  expect(kerb.customProgramCacheKey()).not.toBe(gravel.customProgramCacheKey());
  expect(compile(gravel).uniforms.ocRoadGrain.value).toBe(tile);
  expect(tile.image.data.byteLength).toBeLessThanOrEqual(256 * 1024);
  expect(tile.generateMipmaps).toBe(true);
  const disposed = jest.fn();
  tile.addEventListener("dispose", disposed);
  kerb.dispose();
  kerb.dispose();
  expect(disposed).not.toHaveBeenCalled();
  gravel.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
});
