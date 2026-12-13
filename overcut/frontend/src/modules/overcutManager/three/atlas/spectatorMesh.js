/**
 * Atlas grandstands, RF-3D-01/02/03/04, RNF-02/03/07, SRS §7.2.
 *
 * One occupied seat, one representation. Select on the apparent size in the
 * actual camera, including telephoto, helicopter and replay shots. Keep gaps
 * and individual silhouettes out to the subpixel limit. The layout, support
 * probe, clock, flags, attendance and stand excitement belong to crowd/.
 */
import * as THREE from "three";
import CROWD from "../../data/balance/crowd.json";
import { createFigureAtlas, createFlagTexture } from "../crowd/atlas";
import { createFigureMaterial, figureCard } from "../crowd/crowdMesh";
import { seatSupport } from "../crowd/seatSupport";
import { flagShape, spectatorShape } from "../crowd/spectators";
import { clearAisles } from "./spectatorAisles";
import { broadcastMaterial, broadcastSpectator } from "./spectatorGeometry";

// Project to a reference 1080-line frame so dynamic renderer scaling cannot
// cause a feedback loop between frame time, resolution and crowd detail.
const HALF_FRAME = 540;
const BINS = 256;

// All seats of one LOD share a draw, even across stands. Both streams are
// persistent (10 floats and 12 normalized bytes per slot). A steady TV shot
// animates entirely in the shared shader without uploading the crowd again.
function batch(group, name, shape, material, capacity, layout, dress, far = false) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = shape.index;
  Object.assign(geo.attributes, shape.attributes);
  geo.instanceCount = 0;
  const motion = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 10), 10);
  const colour = new THREE.InstancedInterleavedBuffer(new Uint8Array(capacity * 12), 12);
  for (const stream of [motion, colour]) stream.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aOffset", new THREE.InterleavedBufferAttribute(motion, 3, 0));
  geo.setAttribute("aYaw", new THREE.InterleavedBufferAttribute(motion, 1, 3));
  geo.setAttribute("aRand", new THREE.InterleavedBufferAttribute(motion, 4, 4));
  geo.setAttribute("aMisc", new THREE.InterleavedBufferAttribute(motion, 2, 8));
  for (const [j, key] of ["aShirt", "aOther", "aSkin", "aHair"].entries()) {
    geo.setAttribute(key, new THREE.InterleavedBufferAttribute(colour, 3, j * 3, true));
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.frustumCulled = false; // The base shape is at the origin. Cull its *seats* before submission.
  mesh.receiveShadow = !far;
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  group.add(mesh);
  const seats = new Int32Array(capacity).fill(-1);
  let count = 0;
  let changed = false;
  return {
    geo,
    add(i) {
      const slot = count++;
      if (seats[slot] === i) return;
      seats[slot] = i;
      changed = true;
      const f = motion.array;
      const c = colour.array;
      const k = slot * 10;
      const p = slot * 12;
      for (let j = 0; j < 3; j++) {
        const s = i * 3 + j;
        f[k + j] = layout.position[s];
        c[p + j] = dress.shirt[s];
        c[p + j + 3] = dress.other[s];
        c[p + j + 6] = dress.skin[s];
        c[p + j + 9] = dress.hair[s];
      }
      f[k + 3] = far ? 0 : layout.yaw[i];
      for (let j = 0; j < 4; j++) f[k + j + 4] = layout.random[i * 4 + j];
      f[k + 8] = dress.misc[i * 2];
      f[k + 9] = far ? -1 : dress.misc[i * 2 + 1];
    },
    finish() {
      mesh.visible = count > 0;
      geo.instanceCount = count;
      if (changed) {
        for (const stream of [motion, colour]) {
          stream.clearUpdateRanges();
          stream.addUpdateRange(0, count * stream.stride);
          stream.needsUpdate = true;
        }
      }
      count = 0;
      changed = false;
    },
    invalidate() { seats.fill(-1); },
  };
}

// A single four-vertex adjustment per camera change keeps the most distant
// silhouettes legible edge-on. Limit tilt so heads stay over their own tread.
function orientCards(geometry, camera, card) {
  const m = camera.matrixWorld.elements;
  const yaw = Math.atan2(m[8], m[10]);
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const tilt = Math.max(0, Math.min(0.65, m[9]));
  const rise = Math.sqrt(1 - tilt * tilt);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < 4; i++) {
    const x = (uv.getX(i) - 0.5) * card[0];
    const y = uv.getY(i) * card[1];
    position.setXYZ(i, cos * x - sin * tilt * y, rise * y, -sin * x - cos * tilt * y);
    normal.setXYZ(i, sin * rise, tilt, cos * rise);
  }
  position.needsUpdate = normal.needsUpdate = true;
}

// Keep the seeded team colours. Vary fabric reflectance and soften saturated
// shirts in linear light, with less skylight below the measured canopy.
function shadeDress(stands, layout, dress) {
  let flags = 0;
  for (let i = 0; i < layout.count; i++) {
    const stand = stands[layout.stand[i]];
    // A negative rise threshold keeps hillside spectators on their feet
    // at every distance. The magnitude still controls applause and dress.
    if (stand.surface === "lawn") {
      const threshold = i * 4 + 1;
      layout.random[threshold] = -Math.max(0.001, Math.abs(layout.random[threshold]));
    }
    const shade = stand.roof ? 0.79 : 1;
    const k = i * 3;
    const cloth = 0.95 - layout.random[i * 4] * 0.22;
    const s = dress.shirt;
    const grey = (0.22 * s[k] + 0.70 * s[k + 1] + 0.08 * s[k + 2]) * 0.16;
    for (let j = k; j < k + 3; j++) {
      s[j] = Math.round(shade * cloth * (s[j] * 0.84 + grey));
      dress.skin[j] = Math.round(shade * dress.skin[j]);
    }
    if (dress.misc[i * 2 + 1] >= 0) flags++;
  }
  return flags;
}

export function createAtlasCrowdMesh({ stands, layout, dress, quality = "medium" }, data = CROWD) {
  const group = new THREE.Group();
  group.name = "crowd";
  clearAisles(stands, layout, dress, data.seating);
  const { count, position, random, chunks } = layout;
  const flags = createFlagTexture(data.flags);
  const standCount = Math.max(1, stands.length);
  const excitement = new Float32Array(standCount);
  const excite = new THREE.DataTexture(excitement, standCount, 1, THREE.RedFormat, THREE.FloatType);
  excite.magFilter = excite.minFilter = THREE.NearestFilter;
  excite.needsUpdate = true;

  const atlas = createFigureAtlas();
  const figures = createFigureMaterial({ atlas, flags, excite, standCount }, data);
  const uniforms = figures.userData.uniforms;
  uniforms.uFar.value = 1e7; // CPU selection owns the far cutoff for every lens.
  const bodies = broadcastMaterial(uniforms);
  // Only articulated figures carry cloth. Their flag must follow their true
  // wrist even when the TV lens resolves them from a kilometre away.
  const fabric = broadcastMaterial({ ...uniforms, uPeople: { value: 1e7 } }, true);
  const flagCount = shadeDress(stands, layout, dress);
  const stats = { flags: flagCount, chunks: chunks.length, figures: count, visibleChunks: 0, visibleFigures: 0 };

  const peopleM = data.lod.peopleM[quality] ?? data.lod.peopleM.medium;
  const quota = data.lod.maxPeople[quality] ?? data.lod.maxPeople.medium;
  const closeLimit = peopleM > 0 ? Math.min(count, quota) : 0;
  const midLimit = Math.min(count, Math.max(512, 4 * quota));
  const bannerLimit = Math.min(flagCount, midLimit + closeLimit);
  const close = closeLimit ? batch(group, "crowd-people", spectatorShape(), bodies, closeLimit, layout, dress) : null;
  const mid = batch(group, "crowd-broadcast", broadcastSpectator(), bodies, midLimit, layout, dress);
  const far = batch(group, "crowd-silhouettes", figureCard(data), figures, count, layout, dress, true);
  const cloth = bannerLimit ? batch(group, "crowd-flags", flagShape(), fabric, bannerLimit, layout, dress) : null;
  const batches = [close, mid, far, cloth].filter(Boolean);

  // Reference focal length for the close budget (~37° vertical FOV).
  const closeMin = close ? Math.min(BINS - 1, Math.ceil(1600 / peopleM)) : BINS;
  const midMin = quality === "low" ? 14 : 9;
  const visible = new Uint32Array(count);
  const scores = new Uint8Array(count);
  const rank = new Uint32Array(BINS);
  const frustum = new THREE.Frustum();
  const bounds = new THREE.Sphere();
  const current = new THREE.Matrix4();
  const previous = new THREE.Matrix4();
  let valid = false;
  let lastLeave = -1;

  function select(camera, leave) {
    const world = camera?.isCamera;
    const eye = uniforms.uCam.value;
    if (world) {
      // Race3D calls this before renderer.render updates the camera matrices.
      camera.updateWorldMatrix(true, false);
      current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (valid && lastLeave === leave && previous.equals(current)) return;
      previous.copy(current);
      eye.setFromMatrixPosition(camera.matrixWorld);
      frustum.setFromProjectionMatrix(current);
    } else {
      eye.copy(camera?.position || camera || group.position);
    }
    valid = world;
    lastLeave = leave;
    const clip = current.elements;
    const projection = world && camera.projectionMatrix.elements;
    const view = world && camera.matrixWorld.elements;
    const px = world ? Math.abs(projection[0]) + 1 : 0;
    const py = world ? Math.abs(projection[5]) + 1 : 0;
    const focal = world ? HALF_FRAME * Math.abs(projection[5]) : 935;
    const ortho = world && camera.isOrthographicCamera;
    let requested = 0;
    stats.visibleChunks = 0;
    rank.fill(0);
    for (let k = 0; k < chunks.length; k++) {
      const [start, size, , cx, cy, cz, radius] = chunks[k];
      if (world) {
        bounds.center.set(cx, cy + 1, cz);
        bounds.radius = radius + data.lod.supportToleranceM + 0.6;
        if (!frustum.intersectsSphere(bounds)) continue;
      }
      const before = requested;
      for (let i = start; i < start + size; i++) {
        const chance = random[4 * i + 3];
        if (chance <= leave) continue;
        const x = position[3 * i];
        const y = position[3 * i + 1] + 1;
        const z = position[3 * i + 2];
        const bearer = dress.misc[2 * i + 1] >= 0;
        const r = bearer ? 2.45 : 1.37;
        let depth;
        if (world) {
          depth = ortho ? 1 : clip[3] * x + clip[7] * y + clip[11] * z + clip[15];
          const sx = clip[0] * x + clip[4] * y + clip[8] * z + clip[12];
          const sy = clip[1] * x + clip[5] * y + clip[9] * z + clip[13];
          if (depth < -r || Math.abs(sx) > depth + r * px || Math.abs(sy) > depth + r * py) continue;
          const distance = ortho ? (eye.x - x) * view[8] + (eye.y - y) * view[9] + (eye.z - z) * view[10] : depth;
          if (distance + r < camera.near || distance - r > camera.far) continue;
        } else {
          depth = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        }
        const scale = focal / Math.max(1, depth);
        if (scale < 0.65) continue;
        // At this projected scale even the most favourable angle and a
        // flag cannot reach the broadcast threshold. Skip trigonometry.
        if (scale * 1.6 < midMin) {
          visible[requested] = i;
          scores[requested] = 0;
          rank[0]++;
          requested++;
          continue;
        }
        // A grazing view reveals the sides of each chair and arm. Prioritize
        // their volume and flag bearers. Seeded variation staggers transitions
        // within one row without temporal noise or dependence on camera history.
        const yaw = layout.yaw[i];
        const facing = world ? Math.abs(view[8] * Math.sin(yaw) + view[10] * Math.cos(yaw)) : 1;
        const factor = 0.9 + 0.2 * chance + 0.22 * (1 - facing) + (bearer ? 0.28 : 0);
        const score = Math.min(BINS - 1, Math.floor(scale * factor));
        visible[requested] = i;
        scores[requested] = score;
        rank[score]++;
        requested++;
      }
      if (before !== requested) stats.visibleChunks++;
    }

    // Counting ranks, stable in seating order. Visible bodies have priority
    // over nearer people behind the TV camera or outside a narrow shot.
    let ahead = 0;
    for (let i = BINS - 1; i >= 0; i--) {
      const size = rank[i];
      rank[i] = ahead;
      ahead += size;
    }
    const detailed = close ? Math.min(closeLimit, rank[closeMin - 1]) : 0;
    for (let j = 0; j < requested; j++) {
      const i = visible[j];
      const score = scores[j];
      const order = rank[score]++;
      if (order < detailed) close.add(i);
      else if (score >= midMin && order < detailed + midLimit) mid.add(i);
      else {
        far.add(i);
        continue;
      }
      if (dress.misc[2 * i + 1] >= 0) cloth.add(i);
    }
    stats.visibleFigures = requested;
    for (const pool of batches) pool.finish();
    if (world && far.geo.instanceCount) orientCards(far.geo, camera, data.figure.cardM);
  }

  return {
    group,
    stats,
    seatProbe(grid, report) {
      return seatSupport(layout, grid, data.lod.supportToleranceM, deltas => {
        let removed = 0;
        let removedFlags = 0;
        for (let i = 0; i < deltas.length; i++) {
          if (Number.isFinite(deltas[i])) position[i * 3 + 1] += deltas[i];
          else {
            random[4 * i + 3] = -1;
            removed++;
            if (dress.misc[i * 2 + 1] >= 0) removedFlags++;
          }
        }
        valid = false;
        for (const pool of batches) pool.invalidate();
        report(removed, removedFlags);
      });
    },
    update({ camera, time = 0, levels = null, leave = 0 }) {
      uniforms.uTime.value = time;
      uniforms.uLeave.value = leave;
      if (levels) {
        for (let i = 0; i < standCount; i++) excitement[i] = levels[i] ?? 0;
        excite.needsUpdate = true;
      }
      select(camera, leave);
    },
    dispose() {
      for (const pool of batches) pool.geo.dispose();
      figures.dispose();
      bodies.dispose();
      fabric.dispose();
      atlas?.dispose();
      flags.texture.dispose();
      excite.dispose();
      group.clear();
    },
  };
}
