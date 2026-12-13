/** RF-3D-02/03/04, RNF-02/03/05, SRS §7.2. */
import * as THREE from "three";
import { applyFacadeDetail } from "./facadeDetail";
import { facadeMetrics } from "./facadeMetrics";

function wall(name = "atlas-landmark-enamel", rise = 0) {
  const geo = new THREE.BufferGeometry();
  // Five metres along an oblique row. Each upright is three metres high,
  // even where one end of the slab is above the other end's lintel.
  geo.setAttribute("position", new THREE.Float32BufferAttribute([
    17, 1, 21, 17, 4, 21, 20, 4 + rise, 25, 20, 1 + rise, 25,
  ], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  mesh.name = name;
  return mesh;
}

const weather = () => ({ id: 105, time: { value: 0 }, wetness: { value: .65 } });
function shader(mat) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const program = { uniforms: {}, vertexShader, fragmentShader };
  mat.onBeforeCompile(program);
  return program;
}

test("derives metric panel edges along sloping pit floors despite triangle reordering", () => {
  const expected = [0,0,5,3, 0,3,5,3, 5,3,5,3, 5,0,5,3];
  for (const rise of [-4, 0, .28, 4]) {
    const { geometry } = wall("atlas-landmark-masonry", rise);
    for (const order of [[0,1,2, 0,2,3], [2,3,0, 1,2,0], [1,2,3, 3,0,1]]) {
      geometry.setIndex(order);
      const data = facadeMetrics(geometry);
      expect(data.count).toBe(4);
      data.array.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 4));
    }
  }
});

test("incomplete walls, sloped braces and roofs retain their own materials", () => {
  const { geometry } = wall();
  expect(facadeMetrics(geometry.toNonIndexed())).toBeNull();
  geometry.setIndex([0, 1, 2]);
  expect(facadeMetrics(geometry)).toBeNull();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.attributes.position.setZ(1, 21.3);
  expect(facadeMetrics(geometry)).toBeNull();
  geometry.attributes.position.setZ(1, 21);
  geometry.rotateX(Math.PI / 2);
  expect(facadeMetrics(geometry)).toBeNull();
});

test("finishes reuse the circuit tile, weather and existing GLB shading without extra geometry", () => {
  const ctx = weather();
  const a = wall("atlas-landmark-curtain-wall"), b = wall("atlas-pit-bays");
  const { material: mat, geometry: geo } = a;
  const indices = geo.index, positions = geo.attributes.position, map = mat.map;
  const previous = jest.fn();
  mat.onBeforeCompile = previous;
  const key = mat.customProgramCacheKey();
  applyFacadeDetail(a, ctx);
  const channel = geo.attributes.ocPanel;
  applyFacadeDetail(a, ctx);
  applyFacadeDetail(b, ctx);
  expect(geo.index).toBe(indices);
  expect(geo.attributes.position).toBe(positions);
  expect(geo.attributes.ocPanel).toBe(channel);
  expect(a.children).toHaveLength(0);
  expect(mat.map).toBe(map);
  expect(mat.customProgramCacheKey()).toContain(key);
  const first = shader(mat), second = shader(b.material);
  expect(previous).toHaveBeenCalledTimes(1);
  expect(first.uniforms.ocPanelWet).toBe(ctx.wetness);
  expect(first.uniforms.ocPanelFinish.value).not.toBe(second.uniforms.ocPanelFinish.value);
  expect(first.vertexShader).toContain("vOcPanel = ocPanel");
  expect(first.fragmentShader).toContain("#include <map_fragment>");
  expect(first.fragmentShader).toContain("ocPanelSeam");
  expect(first.fragmentShader).toContain("reflect(-normalize(vViewPosition)");
  const tile = first.uniforms.ocPanelTile.value;
  expect(tile).toBe(second.uniforms.ocPanelTile.value);
  const done = jest.spyOn(tile, "dispose");
  mat.dispose();
  mat.dispose();
  expect(done).not.toHaveBeenCalled();
  b.material.dispose();
  expect(done).toHaveBeenCalledTimes(1);
});

test.each(["atlas-asphalt", "atlas-frames", "atlas-landmark-led", "atlas-wire",
  "atlas-steel", "atlas-paint", "atlas-roofing", "atlas-broad", "garage", "windows"])(
  "leaves %s untouched", name => {
    const mesh = wall(name);
    const original = mesh.material.onBeforeCompile;
    applyFacadeDetail(mesh, weather());
    expect(mesh.material.onBeforeCompile).toBe(original);
    expect(mesh.geometry.attributes.ocPanel).toBeUndefined();
  },
);
