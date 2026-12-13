/** RF-SIM-12, RF-3D-02/03/04, RNF-05/07, SRS §7.2.
 * Recreate the local Web scene used by buildHeightField and export the
 * very same triangles for an independent vertical and clearance audit.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { webPath } from "./project-audit.mjs";
import { NodeIO } from "@gltf-transform/core";
import {
  EXTMeshGPUInstancing,
  EXTMeshoptCompression,
  KHRTextureBasisu,
  KHRMeshQuantization,
  KHRMaterialsSpecular,
} from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import assert from "node:assert/strict";
const io = new NodeIO()
  .registerExtensions([
    EXTMeshGPUInstancing,
    EXTMeshoptCompression,
    KHRTextureBasisu,
    KHRMeshQuantization,
    KHRMaterialsSpecular,
  ])
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
await MeshoptDecoder.ready;
const THREE = await import(
  new URL("../../../../overcut/frontend/node_modules/three/build/three.module.js", import.meta.url)
);
const { min, max, floor } = Math;

// Cover every 3x3 cell that contributes to floorNear. Include the
// neighbours of each sampled tile, and check the bound after the build.
function corridor(data, stride, cell = 16) {
  const cells = new Set();
  const key = (a, b) => a * 100000 + b;
  for (let k = 0; k < data.length; k += stride) {
    const x = floor(data[k + 1] / cell),
      z = floor(data[k + 2] / cell);
    for (let i = x - 1; i <= x + 1; i++) for (let j = z - 1; j <= z + 1; j++) cells.add(key(i, j));
  }
  return function near(x0, z0, x1, z1) {
    const top = floor(z0 / cell),
      bottom = floor(z1 / cell),
      left = floor(x0 / cell),
      right = floor(x1 / cell);
    for (let i = left; i <= right; i++)
      for (let j = top; j <= bottom; j++) if (cells.has(key(i, j))) return true;
    return false;
  };
}

function vegetation(scene, geo, mat, inst, name, near, save) {
  const trans = inst.getAttribute("TRANSLATION"),
    rot = inst.getAttribute("ROTATION"),
    scale = inst.getAttribute("SCALE");
  const matrix = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3();
  const box = new THREE.Box3();
  const matrices = [];
  geo.computeBoundingBox();
  for (let i = 0; i < trans.getCount(); i++) {
    p.fromArray(trans.getElement(i, []));
    q.fromArray(rot.getElement(i, []));
    s.fromArray(scale.getElement(i, []));
    matrix.compose(p, q, s);
    box.copy(geo.boundingBox).applyMatrix4(matrix);
    if (!near(box.min.x, box.min.z, box.max.x, box.max.z)) continue;
    matrices.push(matrix.clone());
    if (name === "trunks") {
      const stem = geo.clone().applyMatrix4(matrix);
      const points = stem.attributes.position.array;
      const idx = stem.index.array;
      for (let j = 0; j < idx.length; j += 3) save(points, 3 * idx[j], 3 * idx[j + 1], 3 * idx[j + 2]);
      stem.dispose();
    }
  }
  if (matrices.length) {
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    mesh.userData.cameraVolume = true;
    mesh.name = "atlas-" + name;
    matrices.forEach((value, i) => mesh.setMatrixAt(i, value));
    scene.add(mesh);
  }
}

export async function extract({ id, route, out, model, get, manager, sha }) {
  const { buildHeightField } = await get("three/assets/assetCircuit");
  const { pitSurface } = await get("three/atlas/pitSurface");
  const { extendGridPaint } = await get("three/atlas/road");
  const { loadSite } = await get("components/atlas/atlasData");
  const site = await loadSite(id);
  assert.equal(site.revision, route.revision, "stale path " + id);
  const data = readFileSync(webPath(model));
  assert.equal(sha(data), model.sha256, "stale Web GLB " + id);
  const root = (await io.readBinary(data)).getRoot();
  assert.equal(root.getDefaultScene().getExtras().atlasId, id);
  const raw = readFileSync(join(out, "route-" + id + ".f64"));
  assert.equal(sha(raw), route.sha, "stale positions " + id);
  const poses = new Float64Array(raw.buffer, raw.byteOffset, raw.length / 8);
  const stride = route.columns.length;
  const near = corridor(poses, stride);
  const scene = new THREE.Group(),
    ranges = {},
    faces = [];
  const save = (p, a, b, c) => {
    for (const k of [a, b, c]) faces.push(p[k], p[k + 2], p[k + 1]);
  };
  for (const nd of root.listNodes()) {
    if (!nd.getMesh()) continue;
    const name = nd.getName().replace(/^atlas-/, "");
    assert.ok(
      nd.getWorldMatrix().every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-5),
      "transformed mesh " + id + " " + name,
    );
    // Same cutaways as three/atlas/models.restore.
    if (
      name === "hills" ||
      (id === 74 && ["expo-ceiling", "expo-truss", "expo-lamps"].includes(name)) ||
      (id === 116 && name === "crossover-ties")
    )
      continue;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
    if (["broad", "conifer", "palm", "hedge"].includes(name)) mat.userData.ocNature = "foliage";
    if (name === "water") mat.userData.ocNature = "water";
    const start = faces.length / 9;
    for (const prim of nd.getMesh().listPrimitives()) {
      const p = prim.getAttribute("POSITION").getArray(),
        idx = prim.getIndices().getArray();
      assert.ok(p instanceof Float32Array, "unexpected quantization " + name);
      const inst = nd.getExtension("EXT_mesh_gpu_instancing");
      if (inst) {
        assert.ok(["broad", "palm", "conifer", "trunks"].includes(name));
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        vegetation(scene, geo, mat, inst, name, near, save);
        continue;
      }
      const first = faces.length;
      for (let k = 0; k < idx.length; k += 3) {
        const a = 3 * idx[k],
          b = 3 * idx[k + 1],
          c = 3 * idx[k + 2];
        if (
          !near(
            min(p[a], p[b], p[c]),
            min(p[a + 2], p[b + 2], p[c + 2]),
            max(p[a], p[b], p[c]),
            max(p[a + 2], p[b + 2], p[c + 2]),
          )
        )
          continue;
        save(p, a, b, c);
      }
      if (first === faces.length && name !== "paint") continue;
      const points = new Float32Array(faces.length - first);
      for (let i = 0; i < points.length; i += 3) {
        points[i] = faces[first + i];
        points[i + 1] = faces[first + i + 2];
        points[i + 2] = faces[first + i + 1];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = "atlas-" + name;
      scene.add(mesh);
    }
    if (faces.length / 9 > start) {
      assert.ok(!ranges[name], "duplicate mesh " + name);
      ranges[name] = [start, faces.length / 9];
    }
  }
  assert.ok(ranges.terrain && (ranges.asphalt || ranges.dirt), "missing pavement or terrain " + id);
  extendGridPaint(site, scene, 20);
  const field = await buildHeightField(scene, route.points, { yieldTo: async () => {} });
  assert.ok(field && 2 * field.size < 16, "enlarge pit corridor " + id);
  const builtAt = performance.now();
  const deck = pitSurface({ atlasId: id, pit: route.pit }, scene);
  assert.ok(deck, "missing pit surface " + id);
  const builtMs = performance.now() - builtAt;
  const cars = JSON.parse(readFileSync(new URL("data/manager-assets.json", manager))).cars.filter(
    (c) => c.season === 2014,
  );
  const metrics = cars.map((c) => c.metrics);
  const front = Math.max(...metrics.map((m) => m.wheelbaseM)) * 0.5;
  const frontHalf = Math.max(...metrics.map((m) => m.trackFrontM)) * 0.5;
  const rearHalf = Math.max(...metrics.map((m) => m.trackRearM)) * 0.5;
  const axles = { front, rear: -front, frontHalf, rearHalf };
  const offsets = new Float64Array(4);
  const fields = ["ground", "floor", "usedSurface", "previous", "pitch", "roll", "fl", "fr", "rl", "rr"];
  const heights = new Float64Array((poses.length / stride) * fields.length);
  let missing = 0,
    noSupport = 0;
  for (let k = 0; k < poses.length; k += stride) {
    const x = poses[k + 1],
      z = poses[k + 2],
      reference = poses[k + 4];
    const floor = field.floorNear(x, z, reference);
    if (floor == null) missing++;
    const road = deck.contact(x, z, reference, poses[k + 3], axles, offsets);
    if (!road) {
      noSupport++;
      offsets.fill(0);
    }
    const previous = floor ?? reference;
    heights.set(
      [
        road?.y ?? previous,
        floor ?? NaN,
        road ? 1 : 0,
        previous,
        road?.pitch ?? 0,
        road?.roll ?? 0,
        ...offsets,
      ],
      (fields.length * k) / stride,
    );
  }
  const mesh = new Float32Array(faces);
  writeFileSync(join(out, "mesh-" + id + ".f32"), mesh);
  writeFileSync(join(out, "height-" + id + ".f64"), heights);
  const info = {
    id,
    cell: field.size,
    missing,
    noSupport,
    fields,
    axles,
    builtMs,
    ranges,
    sha256: model.sha256,
    route: route.sha,
    positions: sha(mesh),
    heights: sha(heights),
  };
  writeFileSync(join(out, "mesh-" + id + ".json"), JSON.stringify(info));
}
