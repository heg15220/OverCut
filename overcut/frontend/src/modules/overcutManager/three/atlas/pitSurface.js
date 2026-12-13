/**
 * RF-SIM-12, RF-3D-02/03/04/05, RNF-02/05/07, SRS §7.2.
 *
 * In the Atlas the lap share of a car in the pits is a timing coordinate.
 * The main straight and the pit road can be many metres apart vertically.
 * Index only the load-bearing surfaces in a strip around the actual lane.
 * The camera field also contains roofs, trees and fencing.
 */
import { Vector3 } from "three";
import LOOK from "../../data/balance/view-look.json";

const { bandM, maxCorrectionM } = LOOK.tyreContact;
const surfaces = new Set([
  "atlas-pit-lane", "atlas-asphalt", "atlas-dirt", "atlas-kerb", "atlas-shoulder",
  "atlas-access", "atlas-terrain", "atlas-sa-paddock", "atlas-lm-hardstand",
]);
const cellM = 4;
const tile = n => Math.floor(n / cellM);
const key = (i, j) => i * 100003 + j;
const deckGapM = 3; // same distinction between decks as assetCircuit.heightFieldFrom

// Project an indexed or unindexed primitive into the same world frame as
// the moving cars. Atlas exports normally use tightly packed world XYZ.
function verticesOf(mesh) {
  mesh.updateWorldMatrix(true, false);
  const position = mesh.geometry.attributes.position;
  if (!position.isInterleavedBufferAttribute && position.itemSize === 3 && !position.normalized &&
      mesh.matrixWorld.elements.every((v, i) => v === (i % 5 === 0 ? 1 : 0))) return position.array;
  const p = new Vector3();
  const out = new Float64Array(3 * position.count);
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  }
  return out;
}

function corridor(path) {
  const cells = new Map();
  const radius = Math.ceil(bandM / cellM);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let prevI, prevJ;
  for (let n = 1; n < path.length; n++) {
    const a = path[n - 1], b = path[n];
    const dx = b.x - a.x, dz = b.y - a.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / cellM));
    for (let k = 0; k <= steps; k++) {
      const i = tile(a.x + dx * (k / steps)), j = tile(a.y + dz * (k / steps));
      if (i === prevI && j === prevJ) continue;
      prevI = i;
      prevJ = j;
      minX = Math.min(minX, i - radius);
      maxX = Math.max(maxX, i + radius);
      minZ = Math.min(minZ, j - radius);
      maxZ = Math.max(maxZ, j + radius);
      for (let x = i - radius; x <= i + radius; x++) {
        for (let z = j - radius; z <= j + radius; z++) {
          const id = key(x, z);
          if (!cells.has(id)) cells.set(id, []);
        }
      }
    }
  }
  return { cells, minX, maxX, minZ, maxZ };
}

function addMesh(grid, mesh) {
  const { cells, minX, maxX, minZ, maxZ } = grid;
  const p = verticesOf(mesh), index = mesh.geometry.index?.array;
  const count = index?.length ?? p.length / 3;
  const lane = mesh.name === "atlas-pit-lane";
  let added = 0;
  for (let t = 0; t + 2 < count; t += 3) {
    const a = 3 * (index ? index[t] : t);
    const b = 3 * (index ? index[t + 1] : t + 1);
    const c = 3 * (index ? index[t + 2] : t + 2);
    const x = p[a], z = p[a + 2], bx = p[b], bz = p[b + 2], cx = p[c], cz = p[c + 2];
    const left = Math.max(minX, tile(Math.min(x, bx, cx)));
    const right = Math.min(maxX, tile(Math.max(x, bx, cx)));
    if (left > right) continue;
    const top = Math.max(minZ, tile(Math.min(z, bz, cz)));
    const bottom = Math.min(maxZ, tile(Math.max(z, bz, cz)));
    if (top > bottom) continue;
    const ux = bx - x, uz = bz - z, vx = cx - x, vz = cz - z;
    const det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-10) continue;
    let face;
    for (let i = left; i <= right; i++) {
      for (let j = top; j <= bottom; j++) {
        const bucket = cells.get(key(i, j));
        if (!bucket) continue;
        if (!face) {
          const y = p[a + 1];
          face = { x, z, y, ux: vz / det, uz: -vx / det, vx: -uz / det, vz: ux / det,
            dy1: p[b + 1] - y, dy2: p[c + 1] - y, lane };
          added++;
        }
        bucket.push(face);
      }
    }
  }
  return added;
}

function heightOn(face, x, z) {
  const dx = x - face.x, dz = z - face.z;
  const u = dx * face.ux + dz * face.uz;
  if (u < -1e-7 || u > 1.0000001) return -Infinity;
  const v = dx * face.vx + dz * face.vz;
  if (v < -1e-7 || u + v > 1.0000001) return -Infinity;
  return face.y + u * face.dy1 + v * face.dy2;
}

export function pitSurface(circuit, scene) {
  const path = circuit?.pit?.path;
  if (!circuit?.atlasId || !scene || !Array.isArray(path) || path.length < 2 ||
      path.some(p => !Number.isFinite(p?.x) || !Number.isFinite(p?.y))) return null;
  const grid = corridor(path);
  let count = 0;
  scene.traverse(mesh => {
    if (mesh.isMesh && surfaces.has(mesh.name) && mesh.geometry?.attributes?.position) {
      count += addMesh(grid, mesh);
    }
  });
  if (!count) return null;

  // Return the upper visible support, including kerbs at the joins. Only
  // use the lap reference to resolve genuinely separate bridge decks.
  // An authored pit lane is authoritative if it runs under another road.
  function height(x, z, reference) {
    const faces = grid.cells.get(key(tile(x), tile(z)));
    if (!faces) return null;
    let upper = -Infinity, lower = Infinity, lane = -Infinity;
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i], y = heightOn(f, x, z);
      if (!Number.isFinite(y)) continue;
      upper = Math.max(upper, y);
      lower = Math.min(lower, y);
      if (f.lane) lane = Math.max(lane, y);
    }
    if (!Number.isFinite(upper)) return null;
    if (upper - lower < deckGapM) return upper;
    const guide = Number.isFinite(lane) ? lane : reference;
    if (!Number.isFinite(guide)) return upper;
    let under = -Infinity;
    for (let i = 0; i < faces.length; i++) {
      const y = heightOn(faces[i], x, z);
      if (upper - y >= deckGapM) under = Math.max(under, y);
    }
    return Math.abs(guide - under) < Math.abs(guide - upper) ? under : upper;
  }

  // The pit crew applies the jacks after the pose is set. Fit the body to
  // the four contact patches here and pass only the residuals to the hubs.
  function contact(x, z, reference, yaw, axles, offsets) {
    const y = height(x, z, reference);
    if (y === null) return null;
    const fx = Math.cos(yaw), fz = Math.sin(yaw);
    const { front, rear, frontHalf, rearHalf } = axles;
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? front : rear;
      const side = (i < 2 ? frontHalf : rearHalf) * (i % 2 ? 1 : -1);
      const h = height(x + along * fx - side * fz, z + along * fz + side * fx, y);
      // A missing corner or a vertical drop to another deck cannot tip
      // the chassis over the edge. Leave that wheel on the local level.
      offsets[i] = h !== null && Math.abs(h - y) < Math.hypot(along, side) ? h - y : 0;
    }
    let slope = (offsets[0] + offsets[1] - offsets[2] - offsets[3]) / (2 * (front - rear));
    let bankSlope = (offsets[1] - offsets[0] + offsets[3] - offsets[2]) / (2 * (frontHalf + rearHalf));
    // Preserve a continuous steep ramp or bank. If the wheels lie on
    // incompatible planes (the edge of an old apron), an outlying contact
    // must not lever the body through more than the suspension travel.
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? front : rear;
      const side = (i < 2 ? frontHalf : rearHalf) * (i % 2 ? 1 : -1);
      if (Math.abs(offsets[i] - along * slope - side * bankSlope) > maxCorrectionM) {
        const limit = maxCorrectionM / Math.max(front, -rear);
        const cross = maxCorrectionM / Math.max(frontHalf, rearHalf);
        slope = Math.max(-limit, Math.min(limit, slope));
        bankSlope = Math.max(-cross, Math.min(cross, bankSlope));
        break;
      }
    }
    const pitch = Math.atan(slope), roll = Math.atan(bankSlope);
    const rise = Math.sin(pitch), bank = Math.sin(roll);
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? front : rear;
      const side = (i < 2 ? frontHalf : rearHalf) * (i % 2 ? 1 : -1);
      const delta = offsets[i] - along * rise - side * bank;
      offsets[i] = Math.max(-maxCorrectionM, Math.min(maxCorrectionM, delta));
    }
    return { y, pitch, roll };
  }
  return { height, contact };
}
