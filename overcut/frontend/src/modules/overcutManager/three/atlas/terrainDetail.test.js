/** RF-3D-02/03/04, RNF-02/03/04/07, SRS §7.2. */
import * as THREE from "three";
import { applySurveyGround, canopyCover } from "./terrainDetail";

const context = () => ({ id: 8, time: { value: 0 }, wetness: { value: 0.1 } });
const material = () => new THREE.MeshStandardMaterial({ map: new THREE.Texture() });

function cluster(points) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), material(), points.length);
  const matrix = new THREE.Matrix4().makeScale(5, 14, 5);
  for (const [i, [x, z]] of points.entries()) mesh.setMatrixAt(i, matrix.setPosition(x, 0, z));
  mesh.position.set(170, 2, -40);
  return mesh;
}
function shader(mat) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const program = { uniforms: {}, vertexShader, fragmentShader };
  mat.onBeforeCompile(program);
  return program;
}

test("diffuse cover follows transformed trees, bounded and stable in either order", () => {
  const points = [[-10,3],[7,2],[6,1]];
  const first = canopyCover([cluster(points)]);
  const second = canopyCover([cluster(points.reverse())]);
  expect(first.map.image.data).toEqual(second.map.image.data);
  const { x, y, z } = first.transform;
  const { data, width } = first.map.image;
  const at = (u, v) => data[Math.floor((v-y)*z*width)*width + Math.floor((u-x)*z*width)];
  expect(at(160,-37)).toBeGreaterThan(220);
  expect(at(169,-38)).toBe(0);
  expect(canopyCover([])).toBeNull();
  const wide = canopyCover([cluster([[-14000,0],[14000,1]])]);
  expect(wide.map.image.data.length).toBeLessThanOrEqual(2048*2048);
  [first,second,wide].forEach(field => field.map.dispose());
});

test("one field across seams and just one disposal even for shared materials", () => {
  const a = material(), b = material(), ctx = context();
  const key = a.customProgramCacheKey();
  const trees = [cluster([[1, 0]])];
  applySurveyGround([a,b,a], trees, ctx);
  applySurveyGround([a,b], trees, ctx);
  expect(a.customProgramCacheKey()).not.toBe(key);
  const p = shader(a), q = shader(b);
  expect(p.uniforms.atRain).toBe(ctx.wetness);
  expect(p.vertexShader).toContain("vAtPoint = (modelMatrix");
  expect(p.fragmentShader).toContain("atTurf");
  expect(p.fragmentShader).toContain("reflectedLight.indirectDiffuse *=");
  for (const name of ["atShade","atNature","atMineral"]) {
    expect(p.uniforms[name].value).toBe(q.uniforms[name].value);
  }
  const done = jest.spyOn(p.uniforms.atShade.value, "dispose");
  a.dispose();
  a.dispose();
  expect(done).not.toHaveBeenCalled();
  b.dispose();
  expect(done).toHaveBeenCalledTimes(1);
});

test("a bare infield uses no tree texture and leaves the authored surface untouched", () => {
  const mat = material(), map = mat.map;
  applySurveyGround([mat], [], context());
  const p = shader(mat);
  expect(p.uniforms.atShade).toBeUndefined();
  expect(p.fragmentShader).not.toContain("atCover");
  expect(mat.map).toBe(map);
  expect(mat.displacementMap).toBeNull();
  mat.dispose();
});
