/**
 * RF-3D-02/03/04, RNF-02, SRS §7.2. The circuit coordinates are authoritative.
 * Reserve every segment, including the closing edge, before placing any scenery.
 */
import * as THREE from "three";
import { groundHeight, roadProfile } from "./roadTerrain";
import { coverAt } from "./cover";

const gridStep = 48;
const key = (i, j) => i + j * 1048576;

// Conservative segment / oriented footprint test. Expand the footprint by the
// clearance instead of testing just its centre or the nearest circuit vertex.
const cutsRoad = (plot, edge) => {
  const x = edge.a[0] - plot.x;
  const z = edge.a[2] - plot.z;
  const dx = edge.b[0] - edge.a[0];
  const dz = edge.b[2] - edge.a[2];
  const gap = edge.margin;
  const u = x * plot.cos - z * plot.sin;
  const v = x * plot.sin + z * plot.cos;
  const du = dx * plot.cos - dz * plot.sin;
  const dv = dx * plot.sin + dz * plot.cos;
  const w = plot.w + gap;
  const d = plot.d + gap;
  if (Math.abs(u + du * 0.5) > w + Math.abs(du) * 0.5) return false;
  if (Math.abs(v + dv * 0.5) > d + Math.abs(dv) * 0.5) return false;
  return Math.abs(u * dv - v * du) <= w * Math.abs(dv) + d * Math.abs(du);
};

const separates = (a, b) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const cos = Math.abs(a.cos * b.cos + a.sin * b.sin);
  const sin = Math.abs(a.cos * b.sin - a.sin * b.cos);
  return Math.abs(dx * a.cos - dz * a.sin) > a.w + b.w * cos + b.d * sin ||
    Math.abs(dx * a.sin + dz * a.cos) > a.d + b.w * sin + b.d * cos;
};

export const localPoint = (plot, x, z) => ({
  x: plot.x + x * plot.cos + z * plot.sin,
  z: plot.z - x * plot.sin + z * plot.cos,
});

export const layoutFor = (site) => {
  const cells = new Map();
  const points = site.points;
  const visit = (x, z, w, d, callback) => {
    for (let i = Math.floor((x - w) / gridStep); i <= Math.floor((x + w) / gridStep); i++) {
      for (let j = Math.floor((z - d) / gridStep); j <= Math.floor((z + d) / gridStep); j++) {
        const cell = key(i, j);
        if (!callback(cell)) return false;
      }
    }
    return true;
  };
  const insert = (item) => (cell) => {
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(item);
    return true;
  };
  const { frames } = roadProfile(site);
  const margins = frames.map(({ left, right }) => Math.max(left, right, site.width / 2) + 2);
  for (let i = 0; i < points.length - (site.closed ? 0 : 1); i++) {
    const j = (i + 1) % points.length;
    const a = points[i];
    const b = points[j];
    const margin = Math.max(margins[i], margins[j]);
    visit((a[0] + b[0]) / 2, (a[2] + b[2]) / 2,
      Math.abs(b[0] - a[0]) / 2 + margin, Math.abs(b[2] - a[2]) / 2 + margin,
      insert({ a, b, margin }));
  }

  const reserve = (x, z, yaw, width, depth, maxSlope) => {
    if (coverAt(site.terrain, x, z) === 7) return null;
    const plot = { x, z, yaw, w: width / 2, d: depth / 2, cos: Math.cos(yaw), sin: Math.sin(yaw) };
    const w = Math.abs(plot.cos) * plot.w + Math.abs(plot.sin) * plot.d;
    const d = Math.abs(plot.sin) * plot.w + Math.abs(plot.cos) * plot.d;
    const terrain = site.terrain;
    if (terrain && (x - w < terrain.x || z - d < terrain.z ||
      x + w > terrain.x + (terrain.n - 1) * terrain.step || z + d > terrain.z + (terrain.n - 1) * terrain.step)) return null;
    const clear = visit(x, z, w, d, (cell) => {
      const items = cells.get(cell);
      if (!items) return true;
      for (const other of items) {
        if (other.a ? cutsRoad(plot, other) : !separates(plot, other) && !separates(other, plot)) return false;
      }
      return true;
    });
    if (!clear) return null;
    plot.y = groundHeight(site, x, z);
    plot.base = plot.y;
    if (maxSlope !== undefined) {
      for (const u of [-plot.w, 0, plot.w]) {
        for (const v of [-plot.d, 0, plot.d]) {
          const corner = localPoint(plot, u, v);
          const height = groundHeight(site, corner.x, corner.z);
          plot.y = Math.max(plot.y, height);
          plot.base = Math.min(plot.base, height);
        }
      }
      if (plot.y - plot.base > maxSlope) return null;
    }
    visit(x, z, w, d, insert(plot));
    return plot;
  };

  const beside = (index, side, offset, width, depth, maxSlope) => {
    const { x, z, nx, nz } = frames[index];
    // The local +Z axis looks back at the track from either verge.
    const yaw = Math.atan2(-side * nx, -side * nz);
    const spacing = margins[index] + depth / 2 + offset;
    return reserve(x - spacing * Math.sin(yaw), z - spacing * Math.cos(yaw), yaw, width, depth, maxSlope);
  };
  return { beside, reserve, margins, frames };
};

// One instance buffer per shared geometry/material pair. All positions are
// baked here once, including braces or roof trusses with their own rotation.
export const batchesFor = (group) => {
  const batches = [];
  const lods = [];
  const local = new THREE.Object3D();
  const frame = new THREE.Matrix4();
  const batch = (name, geometry, material, castShadow = false, distant = null) => {
    const matrices = [];
    const colours = [];
    batches.push(() => {
      if (!matrices.length) {
        geometry.dispose();
        distant?.dispose();
        material.dispose();
        material.map?.dispose();
        return;
      }
      const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
      mesh.name = name;
      for (let i = 0; i < matrices.length; i++) {
        mesh.setMatrixAt(i, matrices[i]);
        mesh.setColorAt(i, colours[i]);
      }
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      if (distant) {
        mesh.computeBoundingBox();
        // Aerial views can contain thousands of crowns. Swap only the shared
        // geometry, leaving colours, transforms and instance buffers intact.
        lods.push(camera => {
          const threshold = mesh.geometry === distant ? 205 : 240;
          mesh.geometry = mesh.boundingBox.distanceToPoint(camera.position) > threshold ? distant : geometry;
        });
        mesh.addEventListener("dispose", () => (mesh.geometry === distant ? geometry : distant).dispose());
      }
      group.add(mesh);
    });
    return (plot, colour, x, y, z, width, height, depth, pitch = 0, roll = 0, yaw = 0) => {
      local.position.set(x, y, z);
      local.rotation.set(pitch, yaw, roll, "YXZ");
      local.scale.set(width, height, depth);
      local.updateMatrix();
      frame.makeRotationY(plot.yaw).setPosition(plot.x, plot.y, plot.z);
      matrices.push(new THREE.Matrix4().multiplyMatrices(frame, local.matrix));
      colours.push(new THREE.Color(colour));
    };
  };
  const finish = () => {
    batches.forEach(build => build());
    batches.length = 0;
  };
  return { batch, finish, updateLOD: camera => lods.forEach(update => update(camera)) };
};
