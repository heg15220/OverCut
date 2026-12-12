/**
 * The crowd in 3D (RF-3D-04, RNF-02, RNF-03): articulated spectators nearby, then atlas cards, instanced in
 * runs ("chunks") of crowd.json seating.chunkM along each stand, plus one merged strip per circuit that paints the
 * crowd far away. All the per-figure work is in the shader:
 *
 *   - LOD: a chunk is drawn only within lod.figuresM of the camera (and frustum-culled by its bounding sphere); the
 *     strip discards its fragments nearer than lod.stripM. Between the two both show, so there is no pop.
 *   - Animation: each figure reads its stand's excitement from a one-row float texture (set once per frame from
 *     crowdModel.createExcitement) and picks its pose from its own thresholds - seated, clapping, standing, arms
 *     up, waving, flag - with a soft sway and a bounce when cheering; after the flag a growing share leaves.
 *   - Flags: an instanced sheet and pole tied to each flag bearer's wrist (spectators.js).
 *   - Colour: shirt, skin, trousers/hair per figure (instance attributes), the flag of crowd.json flags from a
 *     small texture; lit and fogged as a Lambert material.
 *
 * update() allocates nothing: it copies the levels into the texture, sets uniforms and toggles chunk visibility.
 */

import * as THREE from "three";
import { CROWD_VERTEX, spectatorMaterial, spectatorShape, flagShape } from "./spectators";
import { seatSupport } from "./seatSupport";
import CROWD from "../../data/balance/crowd.json";
import { ATLAS_CELLS, FIGURE_CARD, VARIANTS, createFigureAtlas, createFlagTexture } from "./atlas";
import { pickWeighted, seededStream } from "./crowdModel";

const linear = (hex, colour) => colour.set(hex);

/** The card every figure is drawn on: bottom centre at the origin, facing +Z, leaning back by tiltDeg. */
export const figureCard = (data = CROWD) => {
  const [w, h] = data.figure.cardM;
  const card = new THREE.PlaneGeometry(w, h);
  card.translate(0, h / 2, 0);
  card.rotateX(-THREE.MathUtils.degToRad(data.figure.tiltDeg));
  return card;
};

/** Per-figure colours and flag rows for a seat layout (seeded): Uint8 linear RGB, and the flag row or -1. */
export const dressFigures = (layout, { palette, flag = null, flagShare = 0, flagRows = {}, seed = "crowd" }, data = CROWD) => {
  const P = data.palette;
  const random = seededStream(`${seed}::dress`);
  const n = layout.count;
  const shirt = new Uint8Array(n * 3);
  const other = new Uint8Array(n * 3);
  const hair = new Uint8Array(n * 3);
  const skin = new Uint8Array(n * 3);
  const misc = new Float32Array(n * 2);
  const colour = new THREE.Color();
  const put = (array, i, hex) => {
    linear(hex, colour);
    array[i * 3] = Math.round(colour.r * 255);
    array[i * 3 + 1] = Math.round(colour.g * 255);
    array[i * 3 + 2] = Math.round(colour.b * 255);
  };
  const flagRow = flag && Number.isFinite(flagRows[flag]) ? flagRows[flag] : -1;
  // Keep the team sentinel clear of the last national row after raster interpolation.
  const teamRow = Object.keys(flagRows).length + 0.5;
  for (let i = 0; i < n; i += 1) {
    const supporter = pickWeighted(palette, random());
    put(shirt, i, supporter.colour);
    put(other, i, P.trousers[Math.floor(random() * P.trousers.length)]);
    put(hair, i, P.hair[Math.floor(random() * P.hair.length)]);
    put(skin, i, P.skin[Math.floor(random() * P.skin.length)]);
    misc[i * 2] = layout.stand[i];
    const teamFlag = supporter.team && (flagRow < 0 || random() < P.teamFlagShare);
    const carriesFlag = random() < (flagRow < 0 ? P.flagShare : flagShare);
    misc[i * 2 + 1] = carriesFlag ? (teamFlag ? teamRow : flagRow) : -1;
  }
  return { shirt, other, hair, skin, misc };
};

const VERTEX_HEAD = CROWD_VERTEX + /* glsl */ `
attribute vec3 aHair;
uniform float uCells;
varying vec2 vCellUv;
varying vec3 vShirt;
varying vec3 vOther;
varying vec3 vSkin;
varying vec3 vHair;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uAtlas;

varying vec2 vCellUv;
varying vec3 vShirt;
varying vec3 vOther;
varying vec3 vSkin;
varying vec3 vHair;
`;

// uMotion: sway metres, bounce metres, bounce Hz, unused; uSway: the sway frequency range (Hz).
const VERTEX_BODY = /* glsl */ `
float cy = cos(aYaw);
float sy = sin(aYaw);
vec3 objectNormal = vec3(cy * normal.x + sy * normal.z, normal.y, -sy * normal.x + cy * normal.z);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif
`;

const VERTEX_TRANSFORM = /* glsl */ `
float excite = texture2D(uExcite, vec2((aMisc.x + 0.5) / uStands, 0.5)).r;
bool standing = excite > aRand.y;
bool armsUp = excite > aRand.z;
float cell = 0.0;
if (aMisc.y >= 0.0) cell = standing ? 6.0 : 5.0;
else if (standing) cell = armsUp ? (aRand.x > 0.5 ? 3.0 : 4.0) : 2.0;
else cell = excite > aRand.y * 0.55 ? 1.0 : (aRand.w > 0.82 ? 7.0 : 0.0);
float dist = distance(uCam, aOffset);
bool hidden = aRand.w <= uLeave || dist >= uFar || detailedSeat();
vec3 transformed = hidden ? aOffset : seatPoint(position, standing && armsUp, false);
float variant = floor(fract(aRand.x * 9.3) * ${VARIANTS}.0);
vCellUv = vec2((uv.x + cell) / uCells, (uv.y + variant) / ${VARIANTS}.0);
vShirt = aShirt;
vOther = aOther;
vSkin = aSkin;
vHair = aHair;
`;

const FRAGMENT_COLOUR = /* glsl */ `
vec4 figure = texture2D(uAtlas, vCellUv);
if (figure.a < 0.5) discard;
float rest = clamp(1.0 - figure.r - figure.g - figure.b, 0.0, 1.0);
vec3 dress = vShirt * figure.r + vSkin * figure.g + vHair * figure.b + vOther * rest;
diffuseColor.rgb *= dress * (0.72 + 0.28 * fract(vCellUv.y * ${VARIANTS}.0));
`;

/** The figures' material: Lambert, lit and fogged like the scene, with the crowd's own vertex and colour code. */
export const createFigureMaterial = ({ atlas, flags, excite, standCount }, data = CROWD) => {
  const A = data.animation;
  const uniforms = {
    uTime: { value: 0 },
    uExcite: { value: excite },
    uStands: { value: Math.max(1, standCount) },
    uLeave: { value: 0 },
    uPeople: { value: 0 },
    uDetailOrigin: { value: new THREE.Vector3() },
    uFar: { value: data.lod.figuresM },
    uCam: { value: new THREE.Vector3() },
    uMotion: { value: new THREE.Vector4(A.swayM, A.bounceM, A.bounceHz, 0) },
    uSway: { value: new THREE.Vector2(A.swayHz[0], A.swayHz[1]) },
    uCells: { value: ATLAS_CELLS },
    uAtlas: { value: atlas },
    uFlags: { value: flags.texture },
    uFlagRows: { value: flags.count },
    uFlagHz: { value: A.flagWaveHz },
    uCardTilt: { value: THREE.MathUtils.degToRad(data.figure.tiltDeg) },
  };
  const material = new THREE.MeshLambertMaterial({ color: "#ffffff", side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace("#include <beginnormal_vertex>", VERTEX_BODY).replace("#include <begin_vertex>", VERTEX_TRANSFORM);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace("#include <map_fragment>", FRAGMENT_COLOUR);
  };
  material.customProgramCacheKey = () => "overcut-crowd-figures-v2";
  material.userData.uniforms = uniforms;
  return material;
};

/** A plain mask atlas (all shirt, opaque) where no 2D canvas exists (tests). */
const fallbackAtlas = () => {
  const texture = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
};

/** The far strip's texture: rows of people in the palette's colours on the stand's grey, as full as `fill`. */
const stripTexture = (palette, fill, seed, data) => {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext && canvas.getContext("2d");
  if (!g) return null;
  const random = seededStream(`${seed}::strip`);
  g.fillStyle = "#6d7178";
  g.fillRect(0, 0, 256, 64);
  for (let row = 0; row < 8; row += 1) {
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(0, row * 8 + 7, 256, 1);
    for (let x = 0; x < 256; x += 4) {
      if (random() > fill) continue;
      const top = row * 8 + random();
      const left = x + random();
      const shirt = pickWeighted(palette, random()).colour;
      const { hair, skin } = data.palette;
      g.fillStyle = shirt;
      g.fillRect(left, top + 2, 3, 4);
      g.fillStyle = skin[Math.floor(random() * skin.length)];
      g.fillRect(left + 0.5, top, 2, 2);
      g.fillStyle = random() < 0.5 ? shirt : hair[Math.floor(random() * hair.length)];
      g.fillRect(left + 0.5, top, 2, 1);
      g.fillStyle = "rgba(0,0,0,0.42)";
      g.fillRect(left, top + 5, 3, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** The strip geometry: one quad per stand cut pair from front to back row, lifted stripLiftM above the treads. */
export const stripGeometry = (stands, data = CROWD) => {
  const lift = data.lod.stripLiftM;
  const pos = [];
  const uv = [];
  stands.forEach((stand) => {
    let along = 0;
    for (let k = 0; k + 1 < stand.slices.length; k += 1) {
      const a = stand.slices[k];
      const b = stand.slices[k + 1];
      const step = Math.hypot(b.f.x - a.f.x, b.f.z - a.f.z);
      const da = Math.hypot(a.b.x - a.f.x, a.b.z - a.f.z) / (data.seating.rowPitchM * 8);
      const db = Math.hypot(b.b.x - b.f.x, b.b.z - b.f.z) / (data.seating.rowPitchM * 8);
      const stripLength = data.seating.seatPitchM * 64;
      const u0 = along / stripLength;
      const u1 = (along + step) / stripLength;
      const q = [
        [a.f, u0, 0], [b.f, u1, 0], [b.b, u1, db],
        [a.f, u0, 0], [b.b, u1, db], [a.b, u0, da],
      ];
      q.forEach(([p, u, v]) => {
        pos.push(p.x, p.y + lift, p.z);
        uv.push(u, v);
      });
      along += step;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
};

const createStripMaterial = (map, uniforms, data = CROWD) => {
  const material = new THREE.MeshLambertMaterial({ color: map ? "#ffffff" : "#7d7480", map, side: THREE.DoubleSide });
  const own = { uNear: { value: data.lod.stripM }, uCam: uniforms.uCam };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = "varying vec3 vCrowdWorld;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCrowdWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader =
      "uniform float uNear;\nuniform vec3 uCam;\nvarying vec3 vCrowdWorld;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\n{ float d = distance(vCrowdWorld, uCam); float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (d < uNear * (0.85 + 0.15 * n)) discard; }",
      );
  };
  material.customProgramCacheKey = () => "overcut-crowd-strip-v1";
  return material;
};

/**
 * Keep the articulated LOD to a single bounded draw, even when a deep stand
 * has thousands of seats in one chunk. An eighth-metre histogram finds a
 * common cut for the body, card and flag shaders without sorting or allocating.
 * The body buffers change only when the camera moves another half metre.
 */
const closeAudience = ({ instances, uniforms, chunks, makeBatch, capacity, detail }) => {
  const [offsets] = instances.aOffset;
  const [random] = instances.aRand;
  const seats = new Uint32Array(offsets.length / 3);
  const distances = new Uint32Array(seats.length);
  const histogram = new Uint32Array(Math.ceil(detail * 8));
  const attributes = {};
  const streams = Object.entries(instances).map(([name, [source, size]]) => {
    const target = new source.constructor(capacity * size);
    const attribute = new THREE.InstancedBufferAttribute(target, size, source instanceof Uint8Array);
    attribute.setUsage(THREE.DynamicDrawUsage);
    attributes[name] = attribute;
    return { source, target, attribute, size };
  });
  const origin = uniforms.uDetailOrigin.value;
  const sphere = new THREE.Sphere(origin, detail + FIGURE_CARD[1]);
  const shape = spectatorShape();
  const mesh = makeBatch(shape, spectatorMaterial(uniforms), "crowd-people", attributes, 0, sphere);
  let initial = true;
  return {
    invalidate() {
      initial = true;
    },
    update(camera) {
      if (!initial && origin.distanceToSquared(camera) < 0.25) return;
      initial = false;
      origin.copy(camera);
      histogram.fill(0);
      let candidates = 0;
      for (let k = 0; k < chunks.length; k++) {
        const { cx, cy, cz, radius, start, count } = chunks[k];
        if (Math.hypot(cx - camera.x, cy - camera.y, cz - camera.z) >= radius + detail) continue;
        for (let i = start; i < start + count; i++) {
          if (random[i * 4 + 3] < 0) continue;
          const x = offsets[i * 3] - camera.x;
          const y = offsets[i * 3 + 1] - camera.y;
          const z = offsets[i * 3 + 2] - camera.z;
          // Inverse of detailedSeat() in spectators.js. Stagger the seam by spectator.
          const distance = Math.sqrt(x * x + y * y + z * z) / (0.78 + 0.22 * random[i * 4 + 3]);
          if (distance >= detail) continue;
          const bin = Math.floor(distance * 8);
          seats[candidates] = i;
          distances[candidates++] = bin;
          histogram[bin]++;
        }
      }
      let cut = 0;
      let count = 0;
      while (cut < histogram.length && count + histogram[cut] <= capacity) count += histogram[cut++];
      uniforms.uPeople.value = Math.min(detail, cut / 8);
      mesh.geometry.instanceCount = count;
      mesh.visible = count > 0;
      if (!count) return;
      let selected = 0;
      for (let i = 0; i < candidates; i++) {
        if (distances[i] < cut) seats[selected++] = seats[i];
      }
      for (let k = 0; k < streams.length; k++) {
        const { source, target, size, attribute } = streams[k];
        for (let i = 0; i < count; i++) {
          const start = seats[i] * size;
          for (let j = 0; j < size; j++) target[i * size + j] = source[start + j];
        }
        attribute.needsUpdate = true;
      }
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
      shape.dispose();
    },
  };
};

/**
 * Builds the crowd for `stands` with a seat `layout` (crowdModel.seatLayout) and its `dress` (dressFigures):
 * { group, update({ camera, time, levels, leave }), stats, dispose }.
 */
export const createCrowdMesh = ({ stands, layout, dress, palette, quality = "medium", fill = 1, seed = "crowd" }, data = CROWD) => {
  const group = new THREE.Group();
  group.name = "crowd";
  const atlas = createFigureAtlas() || fallbackAtlas();
  const flags = createFlagTexture(data.flags);
  const standCount = Math.max(1, stands.length);
  const exciteData = new Float32Array(standCount);
  const excite = new THREE.DataTexture(exciteData, standCount, 1, THREE.RedFormat, THREE.FloatType);
  excite.magFilter = THREE.NearestFilter;
  excite.minFilter = THREE.NearestFilter;
  excite.needsUpdate = true;
  const material = createFigureMaterial({ atlas, flags, excite, standCount }, data);
  const uniforms = material.userData.uniforms;
  const card = figureCard(data);
  const flag = flagShape();
  const flagMaterial = spectatorMaterial(uniforms, true);
  const instances = {
    aOffset: [layout.position, 3], aYaw: [layout.yaw, 1], aRand: [layout.random, 4],
    aMisc: [dress.misc, 2], aShirt: [dress.shirt, 3], aOther: [dress.other, 3],
    aSkin: [dress.skin, 3], aHair: [dress.hair, 3],
  };
  const makeBatch = (shape, material, name, attributes, count, sphere) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = shape.index;
    Object.assign(geometry.attributes, shape.attributes, attributes);
    geometry.instanceCount = count;
    geometry.boundingSphere = sphere;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = shape !== card;
    group.add(mesh);
    return mesh;
  };
  const chunks = [];
  let flagCount = 0;
  layout.chunks.forEach(([start, count, , cx, cy, cz, radius]) => {
    const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius + FIGURE_CARD[1]);
    const attributes = {};
    for (const [key, [array, size]] of Object.entries(instances)) {
      const slice = array.subarray(start * size, (start + count) * size);
      attributes[key] = new THREE.InstancedBufferAttribute(slice, size, array instanceof Uint8Array);
    }
    const mesh = makeBatch(card, material, "crowd-chunk", attributes, count, sphere);
    // Compact the flag bearers once, so the GPU only transforms cloth that exists.
    const bearers = [];
    for (let i = start; i < start + count; i++) {
      if (dress.misc[i * 2 + 1] >= 0) bearers.push(i);
    }
    let fabric = null;
    if (bearers.length) {
      const picked = {};
      for (const key of ["aOffset", "aYaw", "aRand", "aMisc", "aShirt"]) {
        const [array, size] = instances[key];
        const values = new array.constructor(bearers.length * size);
        bearers.forEach((seat, index) => {
          for (let j = 0; j < size; j++) values[index * size + j] = array[seat * size + j];
        });
        picked[key] = new THREE.InstancedBufferAttribute(values, size, array instanceof Uint8Array);
      }
      fabric = makeBatch(flag, flagMaterial, "crowd-flags", picked, bearers.length, sphere);
      flagCount += bearers.length;
    }
    chunks.push({ mesh, fabric, bearers, cx, cy, cz, radius, start, count });
  });
  const detail = data.lod.peopleM[quality] ?? data.lod.peopleM.medium;
  const capacity = Math.min(layout.count, data.lod.maxPeople[quality] ?? data.lod.maxPeople.medium);
  const bodies = capacity && detail ? closeAudience({ instances, uniforms, chunks, makeBatch, capacity, detail }) : null;
  const stripMap = stripTexture(palette || [{ colour: "#c0c0c0", weight: 1 }], fill, seed, data);
  const strip = new THREE.Mesh(stripGeometry(stands, data), createStripMaterial(stripMap, uniforms, data));
  strip.name = "crowd-strip";
  strip.matrixAutoUpdate = false;
  group.add(strip);
  const near = data.lod.figuresM;
  const stats = { flags: flagCount, chunks: chunks.length, figures: layout.count, visibleChunks: 0, visibleFigures: 0 };

  return {
    group,
    stats,
    seatProbe(grid, report) {
      return seatSupport(layout, grid, data.lod.supportToleranceM, deltas => {
        let removed = 0;
        let removedFlags = 0;
        for (let i = 0; i < deltas.length; i++) {
          if (Number.isFinite(deltas[i])) layout.position[i * 3 + 1] += deltas[i];
          else {
            // The leave test is common to the card, the body and its flag.
            layout.random[i * 4 + 3] = -1;
            removed++;
            if (dress.misc[i * 2 + 1] >= 0) removedFlags++;
          }
        }
        for (const chunk of chunks) {
          const { mesh, fabric, bearers, start, count } = chunk;
          chunk.supported = 0;
          for (let i = start; i < start + count; i++) {
            if (Number.isFinite(deltas[i])) chunk.supported++;
          }
          const cards = mesh.geometry.attributes;
          cards.aOffset.needsUpdate = cards.aRand.needsUpdate = true;
          if (!fabric) continue;
          const flags = fabric.geometry.attributes;
          bearers.forEach((seat, i) => {
            flags.aOffset.setY(i, layout.position[seat * 3 + 1]);
            flags.aRand.setW(i, layout.random[seat * 4 + 3]);
          });
          flags.aOffset.needsUpdate = flags.aRand.needsUpdate = true;
        }
        bodies?.invalidate();
        report(removed, removedFlags);
      });
    },
    /**
     * One frame: the camera (world position), the animation time in seconds (it stops with the race clock), each
     * stand's excitement (`levels`, 0-1, one per stand) and the share gone after the flag (`leave`).
     */
    update({ camera, time = 0, levels = null, leave = 0 }) {
      const cam = camera && camera.position ? camera.position : camera;
      if (cam) uniforms.uCam.value.set(cam.x, cam.y, cam.z);
      uniforms.uTime.value = time;
      uniforms.uLeave.value = leave;
      if (bodies) bodies.update(uniforms.uCam.value);
      if (levels) {
        for (let i = 0; i < standCount; i += 1) exciteData[i] = levels[i] ?? 0;
        excite.needsUpdate = true;
      }
      let shown = 0;
      let figures = 0;
      for (let k = 0; k < chunks.length; k += 1) {
        const chunk = chunks[k];
        const d = cam ? Math.hypot(chunk.cx - cam.x, chunk.cy - cam.y, chunk.cz - cam.z) - chunk.radius : 0;
        const visible = d < near;
        chunk.mesh.visible = visible;
        if (chunk.fabric) chunk.fabric.visible = visible;
        if (visible) {
          shown += 1;
          figures += chunk.supported ?? chunk.count;
        }
      }
      stats.visibleChunks = shown;
      stats.visibleFigures = figures;
    },
    dispose() {
      chunks.forEach(({ mesh, fabric }) => {
        mesh.geometry.dispose();
        fabric?.geometry.dispose();
      });
      flag.dispose();
      flagMaterial.dispose();
      bodies?.dispose();
      card.dispose();
      material.dispose();
      atlas.dispose();
      flags.texture.dispose();
      excite.dispose();
      strip.geometry.dispose();
      strip.material.dispose();
      if (stripMap) stripMap.dispose();
    },
  };
};
