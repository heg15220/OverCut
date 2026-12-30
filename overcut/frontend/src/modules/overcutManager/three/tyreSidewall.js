/**
 * The surface that carries the compound's marking on a tyre's sidewall (RF-SIM-03, RF-3D-02, RF-3D-05; RNF-02, RNF-07).
 *
 * The sidewall is bulged, not flat: a flat ring at the tyre's widest point leaves its middle under the rubber (the
 * 2012 Ferrari onboard showed only the ring's outer edge). So the marking rides on a surface of revolution that follows
 * the sidewall's measured profile - data/car-tyres.json (tools/assets/build_assets.py tyres, blender/split_tyres.py),
 * or, for a GLB car without it, a profile measured here on the wheel node's own vertices (`measureProfile`) - a few
 * millimetres out (tyre-markings.json sidewall.offsetM).
 *
 * Texture coordinates are the sidewall's, not the plane's: the canvas (three/carModel.js compoundBandMaterial) is
 * drawn between `sidewall.rimShare` (the rim) and 1 (the tread), so the letters sit mid-sidewall on a 13-inch and an
 * 18-inch rim alike, and each face reads the right way round from its own side (`sidewallUvs`).
 *
 * Pure geometry (no materials); geometries are cached by shape, so the 4 wheels x 2 faces x 3 LODs of 22 cars share
 * a handful (RNF-02).
 */

import * as THREE from "three";
import TYRE_MARKINGS from "../data/balance/tyre-markings.json";

export const SIDEWALL = TYRE_MARKINGS.sidewall;
const AXES = ["x", "y", "z"];
const UNIT = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

/** Canvas radius (share of the canvas's half side) of a point at radius `r` of a sidewall from `rimR` to `outerR`. */
export const canvasRadiusOf = (r, rimR, outerR, rimShare = SIDEWALL.rimShare) => {
  const t = outerR > rimR ? (r - rimR) / (outerR - rimR) : 1;
  return rimShare + Math.min(1, Math.max(0, t)) * (1 - rimShare);
};

/**
 * Write the sidewall texture coordinates of `geometry` (positions in the wheel's frame, centred on `centre`): `axis`
 * the axle ("x" | "y" | "z"), `up` a radial axis; a face on the `side` (+1 / -1) of the axle reads correctly from
 * outside (right = side * up x axle).
 */
export const sidewallUvs = (geometry, { axis, up = "y", side, rimR, outerR, centre = [0, 0, 0] }) => {
  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  const a = UNIT[axis];
  const u = UNIT[up];
  const right = new THREE.Vector3().crossVectors(u, a).multiplyScalar(side);
  const c = new THREE.Vector3().fromArray(centre);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    p.fromBufferAttribute(position, i).sub(c);
    const along = p.dot(a);
    const radial = p.clone().addScaledVector(a, -along);
    const r = radial.length() || 1e-9;
    const rho = canvasRadiusOf(r, rimR, outerR);
    uv[i * 2] = 0.5 + 0.5 * rho * (radial.dot(right) / r);
    uv[i * 2 + 1] = 0.5 + 0.5 * rho * (radial.dot(u) / r);
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
};

const surfaces = new Map();

// Two imports group all eight sidewalls in one primitive, with no wheel
// pivots. Their local X and Z signs identify the four hubs even at low LOD.
// Reuse the original vertices and normals. Never edit the cached GLTF.
const welded = new WeakMap();
export function weldedSidewallGeometry(source) {
  if (welded.has(source)) return welded.get(source);
  const p = source.attributes.position;
  const hubs = Array.from({ length: 4 }, () => ({
    bounds: new THREE.Box3(), centre: new THREE.Vector3(), min: Infinity, max: 0,
  }));
  const point = new THREE.Vector3();
  const hubAt = (i) => {
    point.fromBufferAttribute(p, i);
    return hubs[(point.x > 0 ? 1 : 0) + (point.z > 0 ? 2 : 0)];
  };
  for (let i = 0; i < p.count; i++) hubAt(i).bounds.expandByPoint(point);
  for (const hub of hubs) hub.bounds.getCenter(hub.centre);
  const radius = (hub) => Math.hypot(point.y - hub.centre.y, point.z - hub.centre.z);
  for (let i = 0; i < p.count; i++) {
    const hub = hubAt(i);
    const r = radius(hub);
    hub.min = Math.min(hub.min, r);
    hub.max = Math.max(hub.max, r);
  }
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    const hub = hubAt(i);
    const r = radius(hub);
    const scale = 0.5 * canvasRadiusOf(r, hub.min, hub.max) / (r || 1);
    const face = point.x > hub.centre.x ? 1 : -1;
    uv.setXY(i, 0.5 - face * scale * (point.z - hub.centre.z), 0.5 + scale * (point.y - hub.centre.y));
  }
  const result = source.clone();
  result.setAttribute("uv", uv);
  result.userData.shared = true;
  welded.set(source, result);
  return result;
}

/**
 * The marking surface of one face of a tyre: `rows` = [[r, outMinus, outPlus], ...] from the rim to the tread
 * (data/car-tyres.json profile), `side` -1 (the axle's minus face) or +1, `centre` the tyre's centre in the wheel
 * node's frame, `axis` the axle there ("x" for the pipeline's wheel nodes). A LatheGeometry offset `offsetM` out of
 * the measured rubber, with sidewall texture coordinates; shared by shape.
 */
export const profileSurface = (rows, side, { centre = [0, 0, 0], axis = "x", offsetM = SIDEWALL.offsetM, segments = SIDEWALL.segments } = {}) => {
  if (!Array.isArray(rows) || rows.length < 2) return null;
  const key = `${axis}|${side}|${centre.map((v) => v.toFixed(4)).join(",")}|${offsetM}|${segments}|${rows.map((row) => `${row[0]},${row[side < 0 ? 1 : 2]}`).join(";")}`;
  if (surfaces.has(key)) return surfaces.get(key);
  const points = rows.map((row) => new THREE.Vector2(row[0], side * (row[side < 0 ? 1 : 2] + offsetM)));
  const geometry = new THREE.LatheGeometry(points, segments);
  // LatheGeometry turns about +Y: the axle goes to `axis`.
  if (axis === "x") geometry.rotateZ(-Math.PI / 2);
  else if (axis === "z") geometry.rotateX(Math.PI / 2);
  geometry.translate(centre[0], centre[1], centre[2]);
  const up = axis === "y" ? "z" : "y";
  sidewallUvs(geometry, { axis, up, side, rimR: rows[0][0], outerR: rows[rows.length - 1][0], centre });
  geometry.userData.sidewall = { side, axis, rimR: rows[0][0], outerR: rows[rows.length - 1][0] };
  geometry.userData.shared = true;
  surfaces.set(key, geometry);
  return geometry;
};

/**
 * A profile measured on a GLB wheel node's own vertices, for a car without data/car-tyres.json (tools not run on it):
 * the axle is the node box's shortest side, the tyre's radius half its largest, the rim `rimShare` of it (the era's,
 * three/carBody.js carSpec); in `samples` radius bands from the rim to the tread, each face's axial extreme from the
 * tyre's centre, capped at half the tread's width plus `maxBulgeM` (whatever stands further in is the upright or a
 * brake duct). Returns { axis, centre, rows } in the node's frame, or null for a node without geometry.
 */
export const measureProfile = (node, rimShare, { samples = SIDEWALL.fallback.profileSamples, maxBulgeM = SIDEWALL.fallback.maxBulgeM, skip = () => false } = {}) => {
  node.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const meshes = [];
  node.traverse((child) => {
    if (!child.isMesh || !child.geometry || !child.geometry.attributes.position || skip(child)) return;
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
    local.multiplyMatrices(inverse, child.matrixWorld);
    box.union(part.copy(child.geometry.boundingBox).applyMatrix4(local));
    meshes.push({ child, matrix: local.clone() });
  });
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const axis = size.x <= size.y && size.x <= size.z ? "x" : size.y <= size.z ? "y" : "z";
  const radial = AXES.filter((k) => k !== axis);
  const radius = Math.max(size[radial[0]], size[radial[1]]) / 2;
  if (!(radius > 0.05)) return null;
  const rimR = radius * rimShare;
  const step = (radius - rimR) / (samples - 1);
  const out = [new Array(samples).fill(-Infinity), new Array(samples).fill(-Infinity)];
  let tread = 0;
  let treadLo = Infinity;
  let treadHi = -Infinity;
  const v = new THREE.Vector3();
  const points = [];
  meshes.forEach(({ child, matrix }) => {
    const position = child.geometry.attributes.position;
    const stride = Math.max(1, Math.floor(position.count / 8000));
    for (let i = 0; i < position.count; i += stride) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      const r = Math.hypot(v[radial[0]] - centre[radial[0]], v[radial[1]] - centre[radial[1]]);
      if (r >= radius * 0.97) {
        treadLo = Math.min(treadLo, v[axis]);
        treadHi = Math.max(treadHi, v[axis]);
        tread += 1;
      }
      if (r >= rimR - step / 2) points.push(r, v[axis]);
    }
  });
  // The tyre's centre on the axle is the tread's middle (the node also holds the upright, off to one side).
  const mid = tread ? (treadLo + treadHi) / 2 : centre[axis];
  const cap = tread ? (treadHi - treadLo) / 2 + maxBulgeM : Infinity;
  for (let k = 0; k < points.length; k += 2) {
    const r = points[k];
    const d = points[k + 1] - mid;
    const index = Math.round((r - rimR) / step);
    if (index < 0 || index >= samples || Math.abs(d) > cap) continue;
    const s = d < 0 ? 0 : 1;
    if (Math.abs(d) > out[s][index]) out[s][index] = Math.abs(d);
  }
  const fill = (values) => {
    const known = values.map((value, index) => (Number.isFinite(value) ? index : -1)).filter((index) => index >= 0);
    if (!known.length) return null;
    return values.map((value, index) => {
      if (Number.isFinite(value)) return value;
      const before = known.filter((k) => k < index).pop();
      const after = known.find((k) => k > index);
      if (before === undefined) return values[after];
      if (after === undefined) return values[before];
      return values[before] + ((values[after] - values[before]) * (index - before)) / (after - before);
    });
  };
  const minus = fill(out[0]);
  const plus = fill(out[1]);
  if (!minus && !plus) return null;
  const rows = out[0].map((_, index) => [rimR + step * index, (minus || plus)[index], (plus || minus)[index]]);
  const centreArray = [centre.x, centre.y, centre.z];
  centreArray[AXES.indexOf(axis)] = mid;
  return { axis, centre: centreArray, rows, radius };
};
