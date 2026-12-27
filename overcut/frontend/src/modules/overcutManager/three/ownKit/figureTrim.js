/**
 * Boots and balaclava of an own team's crew figure (RF-CAR-06, RF-3D-05, RNF-02, RNF-07). The shared figure splits its
 * body by whole triangles, so its boots and its neck end in spikes. Here the figure is cut by level planes instead:
 * the outline of each cut, pulled tight like cloth, is lofted into a boot and into a neck that goes up into the helmet.
 * It takes the place of the figure's own boots, in the same draw call. Real teams keep their figure.
 */
import * as THREE from "three";
import { KIT } from "./kit";

const F = KIT.crew.figure;

/** The convex outline of 2D points, counter-clockwise (Andrew's monotone chain). */
export const hullOf = (points) => {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => list.reduce((hull, p) => {
    while (hull.length > 1) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      hull.pop();
    }
    hull.push(p);
    return hull;
  }, []);
  const low = half(sorted);
  const high = half(sorted.reverse());
  return [...low.slice(0, -1), ...high.slice(0, -1)];
};

/** `count` points at equal steps round a hull, `grow` metres outside it, from where it crosses its middle at the back. */
export const ringOf = (hull, count, grow = 0) => {
  const n = hull.length;
  if (n < 3) return null;
  const middle = (Math.min(...hull.map((p) => p[0])) + Math.max(...hull.map((p) => p[0]))) / 2;
  const legs = hull.map((p, k) => Math.hypot(hull[(k + 1) % n][0] - p[0], hull[(k + 1) % n][1] - p[1]));
  const total = legs.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  let start = 0;
  let back = -Infinity;
  let along = 0;
  hull.forEach((p, k) => {
    const q = hull[(k + 1) % n];
    if ((p[0] - middle) * (q[0] - middle) <= 0 && p[0] !== q[0]) {
      const share = (middle - p[0]) / (q[0] - p[0]);
      const z = p[1] + (q[1] - p[1]) * share;
      if (z > back) {
        back = z;
        start = along + legs[k] * share;
      }
    }
    along += legs[k];
  });
  const at = (s) => {
    let left = ((s % total) + total) % total;
    let k = 0;
    while (k < n - 1 && left > legs[k]) {
      left -= legs[k];
      k += 1;
    }
    const share = legs[k] ? left / legs[k] : 0;
    return [hull[k][0] + (hull[(k + 1) % n][0] - hull[k][0]) * share, hull[k][1] + (hull[(k + 1) % n][1] - hull[k][1]) * share];
  };
  const step = total / count;
  return Array.from({ length: count }, (_, k) => {
    const s = start + k * step;
    const p = at(s);
    // Outwards across the chord of the neighbours: corners stay round.
    const a = at(s - step / 2);
    const b = at(s + step / 2);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + ((b[1] - a[1]) / length) * grow, p[1] - ((b[0] - a[0]) / length) * grow];
  });
};

/** The rest pose of a figure's skinned meshes in its own frame: positions, triangles and skin. */
const restOf = (mesh, toFrame) => {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const bind = new Map();
  const matrixOf = (k) => {
    if (!bind.has(k)) bind.set(k, new THREE.Matrix4().copy(toFrame).multiply(mesh.skeleton.bones[k].matrixWorld).multiply(mesh.skeleton.boneInverses[k]).multiply(mesh.bindMatrix));
    return bind.get(k);
  };
  const points = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    let best = 0;
    for (let k = 1; k < 4; k += 1) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
    v.fromBufferAttribute(position, i).applyMatrix4(matrixOf(skinIndex.getComponent(i, best)));
    points.push(v.toArray());
  }
  const { index } = mesh.geometry;
  return { points, count: index ? index.count : position.count, corner: (k) => (index ? index.getX(k) : k), skinIndex, skinWeight };
};

/** Where the triangles of `parts` cross the level `y`, as [x, z]; `side` keeps one leg (-1, 1) or both (0). */
const cutAt = (parts, y, side) => {
  const out = [];
  parts.forEach(({ points, count, corner }) => {
    for (let k = 0; k + 2 < count; k += 3) {
      for (let e = 0; e < 3; e += 1) {
        const a = points[corner(k + e)];
        const b = points[corner(k + ((e + 1) % 3))];
        if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
        const t = (y - a[1]) / (b[1] - a[1]);
        const x = a[0] + (b[0] - a[0]) * t;
        if (!side || x * side > 0) out.push([x, a[2] + (b[2] - a[2]) * t]);
      }
    }
  });
  return out;
};

const trims = new WeakMap();
/**
 * The boots and the balaclava of `frame`'s figure as one geometry for `mesh` (its boots), made once per figure and
 * level of detail. Null when the figure cannot be cut (then it keeps the boots it has).
 */
export const trimGeometry = (mesh, frame) => {
  const source = mesh.geometry;
  if (trims.has(source)) return trims.get(source);
  if (!mesh.skeleton || !source.attributes.skinIndex) return null;
  frame.updateWorldMatrix(true, true);
  const toFrame = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  const cloth = [];
  frame.traverse((node) => {
    if (node.isSkinnedMesh && KIT.crew.slots[node.material.name] === "suit") cloth.push(restOf(node, toFrame));
  });
  const feet = restOf(mesh, toFrame);
  const near = source.index && source.index.count / 3 > F.nearTriangles;
  const position = [];
  const skinIndex = [];
  const skinWeight = [];
  const index = [];
  // Each new point moves with the cloth it covers: the skin of the nearest vertex.
  const push = (parts, x, y, z) => {
    let best = Infinity;
    let from = null;
    let at = 0;
    parts.forEach((part) => part.points.forEach((p, i) => {
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2;
      if (d < best) {
        best = d;
        from = part;
        at = i;
      }
    }));
    position.push(x, y, z);
    for (let k = 0; k < 4; k += 1) {
      skinIndex.push(from.skinIndex.getComponent(at, k));
      skinWeight.push(from.skinWeight.getComponent(at, k));
    }
    return position.length / 3 - 1;
  };
  const loft = (spec, parts, side) => {
    const around = near ? spec.around[0] : spec.around[1];
    const levels = near ? spec.levels : spec.levels.filter((_, k) => k % 2 === 0 || k >= spec.levels.length - 2);
    const rings = levels.map(([y, cut, grow]) => {
      const outline = ringOf(hullOf(cutAt(parts, cut, side)), around, grow);
      return outline && outline.map(([x, z]) => push(parts, x, y, z));
    });
    if (!rings.length || rings.some((ring) => !ring)) return false;
    for (let r = 0; r + 1 < rings.length; r += 1) {
      for (let k = 0; k < around; k += 1) {
        const next = (k + 1) % around;
        index.push(rings[r][k], rings[r + 1][k], rings[r][next], rings[r][next], rings[r + 1][k], rings[r + 1][next]);
      }
    }
    if (spec.sole) {
      // Its own points, so the edge of the sole stays sharp.
      const under = rings[0].map((i) => push(parts, position[i * 3], position[i * 3 + 1], position[i * 3 + 2]));
      for (let k = 1; k + 1 < around; k += 1) index.push(under[0], under[k], under[k + 1]);
    }
    return true;
  };
  const legs = [...cloth, feet];
  const made = cloth.length && loft(F.boot, legs, -1) && loft(F.boot, legs, 1) && loft(F.balaclava, cloth, 0);
  if (!made) {
    trims.set(source, null);
    return null;
  }
  // Back from the figure's frame to the mesh's: at rest every bone gives the same matrix.
  const heavy = skinIndex[0];
  const back = new THREE.Matrix4().copy(toFrame).multiply(mesh.skeleton.bones[heavy].matrixWorld).multiply(mesh.skeleton.boneInverses[heavy]).multiply(mesh.bindMatrix).invert();
  const geometry = new THREE.BufferGeometry();
  geometry.name = `${source.name}-own`;
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3).applyMatrix4(back));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeight, 4));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  trims.set(source, geometry);
  return geometry;
};
