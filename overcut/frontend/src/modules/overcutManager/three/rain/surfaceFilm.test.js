/** RF-SIM-11, RF-3D-04, RNF-02/05/07. The same field drives the tyres, the GLB and the fallback ribbon. */
import * as THREE from "three";
import { createSurface, waterAt } from "../../engine/weather/surface";
import { WATER_F0, filmSampleAt } from "./surfaceFilm";
import { wetLookFor, wetAttributes, surfaceAt, enableWetSurface } from "./wetSurface";
import { worldMaskFor, maskAt, worldSurfaceAt, enableWorldWet } from "./worldWet";

const track = {
  ref: "square",
  points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }],
  dist: [0, 100, 200, 300],
  length: 400,
};
const line = { offsets: [1, 1, 1, 1] };
const field = () => ({
  n: 4, width: 3, halfM: 4, rain: [0, 4, 12, 0],
  mm: [0, 0, 2, 0, 0, 2, 0.1, 0.2, 0.3, 0.1, 0.4, 0.2],
});

describe("RF-SIM-11 · mixed water field", () => {
  it("interpolates the same cells as the tyre model, including the seam and both verges", () => {
    const grid = createSurface({ line: 0.04, off: 1.2 });
    grid.mm = grid.mm.map((h, i) => h * (((i * 13) % 31) / 31));
    for (const lap of [-0.002, 0, 0.053, 0.427, 0.73, 0.998, 1, 1.84]) {
      for (const side of [-8, -4.7, -1.6, 0, 1.6, 5, 9]) {
        expect(filmSampleAt(grid, lap, side).mm).toBeCloseTo(waterAt(grid, lap, side / grid.halfM), 10);
      }
    }
    expect(filmSampleAt(field(), 0.125, 3).rain).toBe(2);
    expect(filmSampleAt(field(), 1, 0)).toEqual(filmSampleAt(field(), 0, 0));
    expect(filmSampleAt({ ...field(), mm: [] }, 0, 0)).toBeNull();
  });

  it("keeps local puddles with a dry lap average and a shifted dry line on both road types", () => {
    const look = wetLookFor({ surface: field(), waterMm: { line: 0, off: 0 } });
    const mask = worldMaskFor(track, { line });
    expect(look.wet).toBe(true);
    expect(maskAt(mask, 50, 5).signedM).toBeGreaterThan(3);
    expect(maskAt(mask, 50, -3).signedM).toBeLessThan(-3);
    expect(maskAt(mask, 50, 1).lap).toBeCloseTo(0.125, 2);
    expect(worldSurfaceAt(mask, { x: 50, z: 5 }, look).puddle).toBeGreaterThan(0.9);
    expect(worldSurfaceAt(mask, { x: 50, z: -3 }, look).film).toBe(0);
    expect(worldSurfaceAt(mask, { x: 50, z: 5, up: 0 }, look).puddle).toBe(0);
    const puddle = surfaceAt({ lat: 5, lineLat: 1, lap: 0.125 }, look);
    expect(puddle.metalness).toBe(0);
    expect(puddle.puddle).toBe(1);
    expect(surfaceAt({ lat: 1, lineLat: 1, lap: 0.125 }, look).film).toBe(0);
    expect(surfaceAt({ lat: 5, lineLat: 1, lap: 0.5 }, look).puddle).toBe(0);
    expect(Array.from(wetAttributes(track, { half: 6 }).aOcLap)).toEqual([0, 0, 0.25, 0.25, 0.5, 0.5, 0.75, 0.75, 1, 1]);
  });

  it.each(["glb", "ribbon"])("%s · reuses linear field texture, pauses with simulation, updates in-place and releases", (kind) => {
    const m = new THREE.MeshStandardMaterial();
    const handle = kind === "glb" ? enableWorldWet([m], worldMaskFor(track, { line })) : enableWetSurface(m);
    const f = field();
    const u = handle.uniforms;
    const set = (quality) => handle.update(wetLookFor({ surface: f, quality, timeSec: 8.25 }));
    set("high");
    const tex = u.ocField.value;
    const version = tex.version;
    expect(tex.wrapT).toBe(THREE.RepeatWrapping);
    expect(tex.image.data.byteLength).toBe(4 * f.width * f.n);
    expect(u.ocRippleLayers.value).toBe(2);
    expect(u.ocRainClock.value).toBe(8.25);
    expect(u.ocFilmF0.value).toBeCloseTo(0.0204, 4);
    expect(WATER_F0).toBeGreaterThan(0);
    set("low");
    expect(u.ocRippleLayers.value).toBe(0);
    expect(u.ocField.value.version).toBe(version);
    f.mm[0] = 0.4215;
    set("medium");
    expect(u.ocRippleLayers.value).toBe(1);
    expect(u.ocField.value).toBe(tex);
    expect(tex.version).toBe(version + 1);
    const bytes = tex.image.data;
    const decode = (p) => ((bytes[p] * 256 + bytes[p + 1]) / 65535);
    expect(decode(0) * u.ocPacking.value.x).toBeCloseTo(f.mm[0], 4);
    expect(decode(4 * f.width + 2) * u.ocPacking.value.y).toBeCloseTo(f.rain[1], 3);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    m.onBeforeCompile(shader);
    const code = shader.fragmentShader;
    expect(code).toContain("ocWaterLayers(");
    expect(code).toContain("ocImpact(");
    expect(code.indexOf("#include <normal_fragment_maps>")).toBeLessThan(code.indexOf("float ocCoating"));
    expect(code.indexOf("material.specularColor = mix")).toBeLessThan(code.indexOf("#include <lights_fragment_begin>"));
    expect(shader.uniforms.ocField.value).toBe(tex);
    handle.update(wetLookFor(null));
    expect(u.ocFieldSize.value.z).toBe(0);
    if (kind === "glb") handle.dispose();
    m.dispose();
    expect(u.ocField.value).toBeNull();
  });
});
