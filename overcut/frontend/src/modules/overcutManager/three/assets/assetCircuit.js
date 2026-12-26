/**
 * A processed circuit GLB and its calibrated spline (RF-3D-01, RF-3D-03).
 *
 * The spline was extracted from this very mesh and the GLB was written in the
 * same glTF coordinates, so the model goes in at the origin with no transform:
 * the simulation's (x, y) is three.js (x, z), as everywhere in the view. The
 * full spline (every 2 m, with heights) gives the height of the road under a
 * car - the engine works in the plane, the view puts the car on the asphalt.
 */

import * as THREE from "three";
import { assetUrl } from "./manifest";
import { fetchCached, loadGltf } from "./loader";
import { assetStandsFor } from "../crowd/stands";
import { heightSampler } from "./roadHeight";
import { tyreSurface } from "./tyreContact";

export { heightSampler, roadHeights } from "./roadHeight";

// RF-3D-01/03. A warm GLB still waits for the spline and the lazy stand
// descriptors. Keep only the current circuit's inputs, never a mutable scene.
let metadata;
export function circuitMetadata(asset, prefetch = false) {
  const url = assetUrl(asset.spline);
  if (metadata?.url === url) return metadata.promise;
  const promise = Promise.all([
    fetchCached(url, { prefetch }),
    assetStandsFor(asset.splineId).catch(() => []),
  ]);
  metadata = { url, promise };
  promise.catch(() => {
    if (metadata?.promise === promise) metadata = null;
  });
  return promise;
}

/**
 * Resolves to { scene, heightAt, spline, asset, stands }; rejects if either file is missing. `stands` (crowds,
 * RF-3D-04): the grandstands measured on this very mesh by tools/assets/blender/extract_stands.py
 * (data/crowd-stands.json, three/crowd/stands.js descriptors in the same glTF coordinates), [] when none were
 * detected - the view then puts procedural stands on its road (three/crowd proceduralStands). `circuit` (the
 * engine's lap the cars run on, RF-3D-03): heightAt then takes the engine's shares of the lap (roadHeight.js
 * heightSampler), as every caller of the race view passes them.
 */
export const loadCircuitAsset = async (asset, renderer, circuit = null) => {
  const [gltf, [buffer, stands]] = await Promise.all([loadGltf(asset.file, renderer), circuitMetadata(asset)]);
  const spline = JSON.parse(new TextDecoder().decode(buffer));
  const scene = gltf.scene.clone(true);
  scene.traverse((node) => {
    if (node.isMesh) node.receiveShadow = true;
  });
  scene.name = "asset-circuit";
  return { scene, heightAt: heightSampler(spline, circuit), spline, asset, stands: stands || [] };
};

const EMPTY = -1e9;

/**
 * What stands on the ground, seen from above (RF-3D-04, RNF-02): a grid with the
 * highest surface of the circuit mesh in every cell, built once when the GLB
 * arrives. The cameras ask it how high the ground (or the grandstand, or the
 * trees) is under a camera, and whether anything stands between a camera and a
 * car - a few hundred array reads per question, never a raycast against the
 * 0.1-1.4 million triangles of a circuit.
 *
 * `points` (the spline's [x, y, z] samples) bound the grid: whatever lies more
 * than `margin` metres from the road is left out, and so is anything more than
 * `ceiling` metres above the highest road (a sky dome or a stray far object
 * would otherwise cover the whole map). The work yields to the browser every
 * `chunk` triangles so the race keeps running while it is built. `crownShare` is a
 * crown's radius over the width of its instance (0.5 would be the outermost leaf).
 */
export const buildHeightField = async (scene, points, { seatProbe = null, cell = 2, margin = 320, ceiling = 150, maxCells = 3.5e6, chunk = 120000, ySampleM = 0.5, underSlackM = 0.6, crownShare = 0.46, yieldTo = () => new Promise((resolve) => setTimeout(resolve, 0)) } = {}) => {
  if (!points?.length) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let roadTop = -Infinity;
  points.forEach(([x, y, z]) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    roadTop = Math.max(roadTop, y);
  });
  minX -= margin;
  minZ -= margin;
  maxX += margin;
  maxZ += margin;
  let size = cell;
  while (((maxX - minX) / size) * ((maxZ - minZ) / size) > maxCells) size *= 1.25;
  const nx = Math.ceil((maxX - minX) / size) + 1;
  const nz = Math.ceil((maxZ - minZ) / size) + 1;
  // Per cell: the highest surface (top), the lowest (low, the floor) and the lowest one more than
  // underSlackM above the floor (under): a bridge or a gantry over the road leaves a gap between low
  // and under that a line of sight can pass through; a wall or a fence (sampled every ySampleM up its
  // height) does not (RF-3D-04: a camera looking down a straight under a sponsor arch).
  const top = new Float32Array(nx * nz).fill(EMPTY);
  const low = new Float32Array(nx * nz).fill(-EMPTY);
  const under = new Float32Array(nx * nz).fill(-EMPTY);
  const limit = roadTop + ceiling;
  let sample = null;
  const pass1 = (k, y) => {
    if (y > top[k]) top[k] = y;
    if (y < low[k]) low[k] = y;
  };
  const pass2 = (k, y) => {
    if (y > low[k] + underSlackM && y < under[k]) under[k] = y;
  };
  const mark = (x, z, y) => {
    const i = Math.floor((x - minX) / size);
    const j = Math.floor((z - minZ) / size);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return;
    sample(j * nx + i, y);
  };
  const edge = (x0, y0, z0, x1, y1, z1) => {
    // Along the ground every half cell and up a wall every ySampleM: a vertical edge is a column.
    const steps = Math.min(512, Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (size * 0.5)), Math.ceil(Math.abs(y1 - y0) / ySampleM)));
    for (let s = 0; s <= steps; s += 1) {
      const k = s / steps;
      mark(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, y0 + (y1 - y0) * k);
    }
  };

  scene.updateMatrixWorld(true);
  const meshes = [];
  const volumes = [];
  const world = new THREE.Matrix4();
  const bounds = new THREE.Box3();
  scene.traverse((node) => {
    if (!node.isMesh || !node.geometry?.attributes?.position || node.userData.cameraCutaway) return;
    if (node.isInstancedMesh && node.userData.cameraVolume) {
      // Atlas foliage is stored once per species. The prototype at the
      // origin is invisible. Rasterise the actual crowns and stems without
      // copying millions of instance triangles to the main thread.
      const geo = node.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, world);
        bounds.copy(geo.boundingBox).applyMatrix4(world.premultiply(node.matrixWorld));
        const { min, max } = bounds;
        if (min.y > limit || min.x > maxX || max.x < minX || min.z > maxZ || max.z < minZ) continue;
        volumes.push([(min.x + max.x) / 2, (min.z + max.z) / 2, min.y, max.y,
          (max.x - min.x) * crownShare, (max.z - min.z) * crownShare]);
      }
    } else meshes.push(node);
  });
  const v = new THREE.Vector3();
  const worlds = meshes.map((mesh) => {
    const attr = mesh.geometry.attributes.position;
    const world = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i += 1) {
      v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
      world[i * 3] = v.x;
      world[i * 3 + 1] = v.y;
      world[i * 3 + 2] = v.z;
    }
    return world;
  });
  let done = 0;
  const asphalt = tyreSurface(points);
  let support = seatProbe?.({ minX, minZ, size, nx, nz });
  const rasterize = async () => {
    for (const [x, z, bottom, peak, rx, rz] of volumes) {
      const di = Math.floor(rx / size), dj = Math.floor(rz / size);
      for (let i = -di; i <= di; i++) {
        for (let j = -dj; j <= dj; j++) {
          const d = (i * size / (rx || 1)) ** 2 + (j * size / (rz || 1)) ** 2;
          if (d >= 1) continue;
          const inset = (1 - Math.sqrt(1 - d)) * .5 * (peak - bottom);
          const u = x + i * size, v = z + j * size;
          edge(u, bottom + inset, v, u, peak - inset, v);
        }
      }
    }
    for (let m = 0; m < meshes.length; m += 1) {
      const mesh = meshes[m];
      const world = worlds[m];
      // Some foliage includes horizontal alpha cards across a gap in a stand.
      const surface = mesh.material?.userData?.ocNature;
      const seats = surface === "foliage" || surface === "water" ? null : support;
      const count = mesh.geometry.attributes.position.count;
      const index = mesh.geometry.index;
      const triangles = Math.floor(index ? index.count / 3 : count / 3);
      for (let t = 0; t < triangles; t += 1) {
        const a = (index ? index.getX(t * 3) : t * 3) * 3;
        const b = (index ? index.getX(t * 3 + 1) : t * 3 + 1) * 3;
        const c = (index ? index.getX(t * 3 + 2) : t * 3 + 2) * 3;
        const ax = world[a];
        const ay = world[a + 1];
        const az = world[a + 2];
        const bx = world[b];
        const by = world[b + 1];
        const bz = world[b + 2];
        const cx = world[c];
        const cy = world[c + 1];
        const cz = world[c + 2];
        done += 1;
        if (done % chunk === 0) await yieldTo();
        if (Math.min(ay, by, cy) > limit) continue;
        if (Math.max(ax, bx, cx) < minX || Math.min(ax, bx, cx) > maxX || Math.max(az, bz, cz) < minZ || Math.min(az, bz, cz) > maxZ) continue;
        if (sample === pass1 && surface !== "foliage" && surface !== "water") asphalt.add(ax, ay, az, bx, by, bz, cx, cy, cz);
        // RF-3D-03/04. Most small fittings lie wholly inside one cell.
        // Linear interpolation cannot extend past any of the three vertex
        // heights. Keep the full face for seat probes and for a possible gap.
        const ix = Math.floor((ax - minX) / size);
        const iz = Math.floor((az - minZ) / size);
        if (ix >= 0 && ix < nx && iz >= 0 && iz < nz &&
            ix === Math.floor((bx - minX) / size) && ix === Math.floor((cx - minX) / size) &&
            iz === Math.floor((bz - minZ) / size) && iz === Math.floor((cz - minZ) / size)) {
          const k = iz * nx + ix;
          const ymin = Math.min(ay, by, cy);
          const ymax = Math.max(ay, by, cy);
          if (sample === pass1 && !seats) {
            pass1(k, ymin);
            pass1(k, ymax);
            continue;
          }
          if (sample === pass2) {
            const cut = low[k] + underSlackM;
            if (ymax <= cut || ymin >= under[k]) continue;
            if (ymin > cut) {
              pass2(k, ymin);
              continue;
            }
          }
        }
        // The edges (a wall seen from above is only its edges), then every cell whose centre the triangle covers.
        edge(ax, ay, az, bx, by, bz);
        edge(bx, by, bz, cx, cy, cz);
        edge(cx, cy, cz, ax, ay, az);
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - minX) / size));
        const i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - minX) / size));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - minZ) / size));
        const j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - minZ) / size));
        // A steep face (a wall, a fence, a building's side): sampled over its surface every ySampleM,
        // so every cell it crosses holds its whole height, not just its top and bottom edges.
        const ux = bx - ax;
        const uy = by - ay;
        const uz = bz - az;
        const wx = cx - ax;
        const wy = cy - ay;
        const wz = cz - az;
        const nxv = uy * wz - uz * wy;
        const nyv = uz * wx - ux * wz;
        const nzv = ux * wy - uy * wx;
        // Only a slope test needs the area. Avoid a square root and
        // three calls to Math.hypot per vertical triangle in both passes.
        const area2 = nxv * nxv + nyv * nyv + nzv * nzv;
        const steep = 4 * nyv * nyv < area2;
        if (area2 > 1e-18 && steep) {
          const n = Math.min(40, Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, wx * wx + wy * wy + wz * wz)) / ySampleM));
          if (n > 1) {
            for (let p = 0; p <= n; p += 1) {
              for (let q = 0; q <= n - p; q += 1) {
                const f = p / n;
                const g = q / n;
                mark(ax + ux * f + wx * g, az + uz * f + wz * g, ay + uy * f + wy * g);
              }
            }
          }
        }
        // The seating samples also need small faces entirely inside one cell.
        if (seats && area2 > 1e-18 && !steep) {
          seats.triangle(i0, i1, j0, j1, ax, ay, az, ux, uy, uz, wx, wy, wz, -nyv);
        }
        if (i1 === i0 && j1 === j0) continue;
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(det) < 1e-9) continue;
        for (let j = j0; j <= j1; j += 1) {
          const pz = minZ + (j + 0.5) * size;
          for (let i = i0; i <= i1; i += 1) {
            const px = minX + (i + 0.5) * size;
            const w0 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det;
            const w1 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det;
            const w2 = 1 - w0 - w1;
            if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
            sample(j * nx + i, w0 * ay + w1 * by + w2 * cy);
          }
        }
      }
    }
  };
  sample = pass1;
  await rasterize();
  support?.finish();
  support = null;
  sample = pass2;
  await rasterize();
  return { ...heightFieldFrom({ top, low, under, nx, nz, minX, minZ, size }), tyreHeight: asphalt.height };
};

/** The questions a height grid answers (see buildHeightField). */
export const heightFieldFrom = ({ top, low = null, under = null, nx, nz, minX, minZ, size, gapMinM = 3 }) => {
  const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? EMPTY : top[j * nx + i]);
  /** The free gap under something over the road in a cell ([floor, underside]), or null. */
  const gapAt = (i, j) => {
    if (!low || !under || i < 0 || j < 0 || i >= nx || j >= nz) return null;
    const k = j * nx + i;
    return under[k] - low[k] >= gapMinM && under[k] < top[k] + 1e-6 ? [low[k], under[k]] : null;
  };
  const cellOf = (x, z) => [Math.floor((x - minX) / size), Math.floor((z - minZ) / size)];
  /** Highest surface within `radius` cells of (x, z), or null where the mesh has nothing. */
  const topNear = (x, z, radius = 0) => {
    const [i, j] = cellOf(x, z);
    let best = EMPTY;
    for (let dj = -radius; dj <= radius; dj += 1) for (let di = -radius; di <= radius; di += 1) best = Math.max(best, at(i + di, j + dj));
    return best > EMPTY / 2 ? best : null;
  };
  /**
   * The road under a car off the racing line (the pit lane): the lowest of the
   * highest surfaces in the 3x3 cells around (x, z), so a pit wall or a kerb in
   * the next cell does not lift it; null when that is more than `tolerance`
   * metres from `reference` (a roof, a bridge) or there is no mesh.
   */
  const floorNear = (x, z, reference, tolerance = 2.5) => {
    const [i, j] = cellOf(x, z);
    let best = Infinity;
    for (let dj = -1; dj <= 1; dj += 1)
      for (let di = -1; di <= 1; di += 1) {
        const y = at(i + di, j + dj);
        if (y > EMPTY / 2) best = Math.min(best, y);
      }
    if (!Number.isFinite(best)) return null;
    return reference === undefined || reference === null || Math.abs(best - reference) <= tolerance ? best : null;
  };
  /**
   * Is the straight line from a to b ({x, y, z}) clear of the mesh? The first
   * `skipStart` and the last `skipEnd` metres are not checked: the camera's own
   * mount, and the kerb and barrier right beside the car. Where something stands
   * over the road with a gap of gapMinM under it (a bridge, a gantry, an arch),
   * a line through that gap is clear.
   */
  const sight = (a, b, { skipStart = 2, skipEnd = 4, slack = 0.3 } = {}) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dy, dz);
    const steps = Math.ceil(Math.hypot(dx, dz) / (size * 0.5));
    for (let s = 1; s < steps; s += 1) {
      const k = s / steps;
      const travelled = k * length;
      if (travelled < skipStart || length - travelled < skipEnd) continue;
      const [i, j] = cellOf(a.x + dx * k, a.z + dz * k);
      const y = a.y + dy * k;
      if (at(i, j) > y + slack) {
        // Under a bridge, a gantry or a sponsor arch: through the gap between the floor and its underside.
        const gap = gapAt(i, j);
        if (!gap || y < gap[0] + slack || y > gap[1] - slack) return false;
      }
    }
    return true;
  };
  return { topNear, floorNear, sight, size };
};
