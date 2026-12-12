/** RF-3D-01/03/04, RNF-02/03/05/07, SRS §7.2. Real three shaders and merged GLB names. */
import * as THREE from "three";
import Ajv from "ajv";
import settings from "../../data/balance/nature-detail.json";
import schema from "../../engine/packs/schema/nature-detail.schema.json";
import { patchWorldWetShader } from "../rain/worldWet";
import { natureKind, applyNatureDetail } from "./nature";

const scene = (quality) => ({ id: "shanghai-1", quality, time: { value: 42 }, wetness: { value: 0.3 } });

const compile = (material) => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
};

test("RNF-07: independent masks for grass, water and mixed terrain are unambiguous in the GLB of each layout", () => {
  const validate = new Ajv().compile(schema);
  expect(validate(settings)).toBe(true);
  for (const [id, kinds] of Object.entries(settings.surfaces)) {
    const names = Object.values(kinds).flat();
    expect(new Set(names).size).toBe(names.length);
    for (const [kind, list] of Object.entries(kinds)) {
      for (const name of list) expect(natureKind(name, id)).toBe(kind);
    }
  }
  expect(natureKind("advert_side_a_19", "shanghai-1")).toBe("water");
  expect(natureKind("advert_side_a_19", "austin-1")).toBeNull();
  expect(natureKind("asphalt_patch.001", "zolder-2")).toBeNull();
  expect(natureKind("tree_shadow.005", "monza-7")).toBeNull();
  expect(natureKind("PaletteMaterial001", "jeddah-1")).toBeNull();
});

test.each(["low", "medium", "high"])("RF-3D-04: %s composes with the live wet film and shares one mipmapped tile until teardown", quality => {
  const context = scene(quality);
  const materials = ["grass", "soil", "mixed", "foliage", "water"].map(kind => {
    const material = new THREE.MeshStandardMaterial({ color: 0xa2aede, map: new THREE.Texture(), alphaTest: 0.37 });
    const map = material.map;
    material.onBeforeCompile = shader => patchWorldWetShader(shader, {});
    material.customProgramCacheKey = () => "wet";
    applyNatureDetail(material, kind, context);
    const key = material.customProgramCacheKey();
    applyNatureDetail(material, kind, context);
    expect(material.customProgramCacheKey()).toBe(key);
    expect(key).toContain("wet|ocNature:" + kind + ":" + quality);
    expect(material.map).toBe(map);
    expect(material.color.getHex()).toBe(0xa2aede);
    expect(material.alphaTest).toBe(0.37);
    return material;
  });
  const shaders = materials.map(compile);
  const tile = shaders[0].uniforms.ocNatTile.value;
  expect(tile.generateMipmaps).toBe(true);
  expect(tile.wrapS).toBe(THREE.RepeatWrapping);
  expect(tile.image.data.byteLength).toBeLessThanOrEqual(256 * 256 * 4);
  for (const shader of shaders) {
    expect(shader.uniforms.ocNatTile.value).toBe(tile);
    expect(shader.uniforms.ocNatTime).toBe(context.time);
    expect(shader.uniforms.ocNatWet).toBe(context.wetness);
    expect(shader.vertexShader).toContain("vOcNature =");
    expect(shader.fragmentShader).toContain("ocWaterLayers(");
    expect(shader.fragmentShader.match(/uniform sampler2D ocNatTile;/g)).toHaveLength(1);
    expect(shader.fragmentShader).not.toMatch(/undefined|NaN/);
    const samples = shader.fragmentShader.match(/texture2D\(ocNatTile/g);
    expect(samples.length).toBeLessThanOrEqual({ low: 1, medium: 2, high: 3 }[quality]);
  }
  expect(shaders[2].fragmentShader).toContain("ocNatGreen");
  expect(shaders[4].fragmentShader).toContain("ocNatSwell");
  const release = jest.fn();
  tile.addEventListener("dispose", release);
  materials.slice(1).forEach(material => material.dispose());
  expect(release).not.toHaveBeenCalled();
  materials[0].dispose();
  expect(release).toHaveBeenCalledTimes(1);
});
