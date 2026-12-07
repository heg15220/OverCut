/**
 * The crowd in 3D (RF-3D-04, RNF-02, RNF-03): every spectator a card of the figure atlas (atlas.js), instanced in
 * runs ("chunks") of crowd.json seating.chunkM along each stand, plus one merged strip per circuit that paints the
 * crowd far away. All the per-figure work is in the shader:
 *
 *   - LOD: a chunk is drawn only within lod.figuresM of the camera (and frustum-culled by its bounding sphere); the
 *     strip discards its fragments nearer than lod.stripM. Between the two both show, so there is no pop.
 *   - Animation: each figure reads its stand's excitement from a one-row float texture (set once per frame from
 *     crowdModel.createExcitement) and picks its pose from its own thresholds - seated, clapping, standing, arms
 *     up, waving, flag - with a soft sway and a bounce when cheering; after the flag a growing share leaves.
 *   - Colour: shirt, skin, trousers/hair per figure (instance attributes), the flag of crowd.json flags from a
 *     small texture; lit and fogged as a Lambert material.
 *
 * update() allocates nothing: it copies the levels into the texture, sets uniforms and toggles chunk visibility.
 */

import * as THREE from "three";
import CROWD from "../../data/balance/crowd.json";
import { ATLAS_CELLS, FIGURE_CARD, createFigureAtlas, createFlagTexture } from "./atlas";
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
  for (let i = 0; i < n; i += 1) {
    put(shirt, i, pickWeighted(palette, random()).colour);
    put(other, i, (random() < 0.5 ? P.trousers : P.hair)[Math.floor(random() * P.trousers.length) % P.trousers.length]);
    put(skin, i, P.skin[Math.floor(random() * P.skin.length)]);
    misc[i * 2] = layout.stand[i];
    misc[i * 2 + 1] = flagRow >= 0 && random() < flagShare ? flagRow : -1;
  }
  return { shirt, other, skin, misc };
};

const VERTEX_HEAD = /* glsl */ `
attribute vec3 aOffset;
attribute float aYaw;
attribute vec4 aRand;
attribute vec3 aShirt;
attribute vec3 aOther;
attribute vec3 aSkin;
attribute vec2 aMisc;
uniform float uTime;
uniform sampler2D uExcite;
uniform float uStands;
uniform float uLeave;
uniform float uFar;
uniform vec3 uCam;
uniform vec4 uMotion;
uniform vec2 uSway;
uniform float uCells;
varying vec2 vCellUv;
varying vec3 vShirt;
varying vec3 vOther;
varying vec3 vSkin;
varying float vFlag;
varying float vPhase;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uAtlas;
uniform sampler2D uFlags;
uniform float uFlagRows;
uniform float uTime;
uniform float uFlagHz;
varying vec2 vCellUv;
varying vec3 vShirt;
varying vec3 vOther;
varying vec3 vSkin;
varying float vFlag;
varying float vPhase;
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
float hide = max(step(aRand.w, uLeave), step(uFar, distance(uCam, aOffset)));
vec3 transformed = vec3(position) * (1.0 - hide);
float hz = mix(uSway.x, uSway.y, fract(aRand.x * 7.13));
transformed.x += sin(uTime * hz * 6.2831853 + aRand.x * 40.0) * uMotion.x * (transformed.y / 1.5);
if (armsUp) transformed.y += uMotion.y * max(0.0, sin(uTime * uMotion.z * 6.2831853 + aRand.x * 31.0)) * (1.0 - hide);
transformed = vec3(cy * transformed.x + sy * transformed.z, transformed.y, -sy * transformed.x + cy * transformed.z) + aOffset;
vCellUv = vec2((uv.x + cell) / uCells, uv.y);
vShirt = aShirt;
vOther = aOther;
vSkin = aSkin;
vFlag = aMisc.y;
vPhase = aRand.x;
`;

const FRAGMENT_COLOUR = /* glsl */ `
vec4 figure = texture2D(uAtlas, vCellUv);
if (figure.a < 0.5) discard;
vec3 dress;
if (figure.b > 0.5 && vFlag >= 0.0) {
  float u = clamp(figure.r + sin(uTime * uFlagHz * 6.2831853 + figure.r * 4.0 + vPhase * 20.0) * 0.04, 0.0, 0.999);
  dress = texture2D(uFlags, vec2(u, (vFlag + clamp(figure.g, 0.0, 0.999)) / uFlagRows)).rgb;
} else {
  float rest = clamp(1.0 - figure.r - figure.g, 0.0, 1.0);
  dress = vShirt * figure.r + vSkin * figure.g + vOther * rest;
  // A little shade low on the body and under the chin.
  dress *= 0.82 + 0.18 * vCellUv.y;
}
diffuseColor.rgb *= dress;
`;

/** The figures' material: Lambert, lit and fogged like the scene, with the crowd's own vertex and colour code. */
export const createFigureMaterial = ({ atlas, flags, excite, standCount }, data = CROWD) => {
  const A = data.animation;
  const uniforms = {
    uTime: { value: 0 },
    uExcite: { value: excite },
    uStands: { value: Math.max(1, standCount) },
    uLeave: { value: 0 },
    uFar: { value: data.lod.figuresM },
    uCam: { value: new THREE.Vector3() },
    uMotion: { value: new THREE.Vector4(A.swayM, A.bounceM, A.bounceHz, 0) },
    uSway: { value: new THREE.Vector2(A.swayHz[0], A.swayHz[1]) },
    uCells: { value: ATLAS_CELLS },
    uAtlas: { value: atlas },
    uFlags: { value: flags.texture },
    uFlagRows: { value: flags.count },
    uFlagHz: { value: A.flagWaveHz },
  };
  const material = new THREE.MeshLambertMaterial({ color: "#ffffff", side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace("#include <beginnormal_vertex>", VERTEX_BODY).replace("#include <begin_vertex>", VERTEX_TRANSFORM);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace("#include <map_fragment>", FRAGMENT_COLOUR);
  };
  material.customProgramCacheKey = () => "overcut-crowd-figures-v1";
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
const stripTexture = (palette, fill, seed) => {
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
      g.fillStyle = pickWeighted(palette, random()).colour;
      g.fillRect(x + random(), row * 8 + 2, 3, 4);
      g.fillStyle = "#d9b08c";
      g.fillRect(x + 1, row * 8, 2, 2);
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
      const u0 = along / 16;
      const u1 = (along + step) / 16;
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
 * Builds the crowd for `stands` with a seat `layout` (crowdModel.seatLayout) and its `dress` (dressFigures):
 * { group, update({ camera, time, levels, leave }), stats, dispose }.
 */
export const createCrowdMesh = ({ stands, layout, dress, palette, fill = 1, seed = "crowd" }, data = CROWD) => {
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
  const chunks = [];
  layout.chunks.forEach(([start, count, , cx, cy, cz, radius]) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = card.index;
    geometry.setAttribute("position", card.getAttribute("position"));
    geometry.setAttribute("normal", card.getAttribute("normal"));
    geometry.setAttribute("uv", card.getAttribute("uv"));
    const slice = (array, size) => array.subarray(start * size, (start + count) * size);
    geometry.setAttribute("aOffset", new THREE.InstancedBufferAttribute(slice(layout.position, 3), 3));
    geometry.setAttribute("aYaw", new THREE.InstancedBufferAttribute(slice(layout.yaw, 1), 1));
    geometry.setAttribute("aRand", new THREE.InstancedBufferAttribute(slice(layout.random, 4), 4));
    geometry.setAttribute("aShirt", new THREE.InstancedBufferAttribute(slice(dress.shirt, 3), 3, true));
    geometry.setAttribute("aOther", new THREE.InstancedBufferAttribute(slice(dress.other, 3), 3, true));
    geometry.setAttribute("aSkin", new THREE.InstancedBufferAttribute(slice(dress.skin, 3), 3, true));
    geometry.setAttribute("aMisc", new THREE.InstancedBufferAttribute(slice(dress.misc, 2), 2));
    geometry.instanceCount = count;
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius + FIGURE_CARD[1]);
    geometry.boundingBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(radius * 2, radius * 2, radius * 2));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    mesh.name = "crowd-chunk";
    group.add(mesh);
    chunks.push({ mesh, cx, cy, cz, radius });
  });
  const stripMap = stripTexture(palette || [{ colour: "#c0c0c0", weight: 1 }], fill, seed);
  const strip = new THREE.Mesh(stripGeometry(stands, data), createStripMaterial(stripMap, uniforms, data));
  strip.name = "crowd-strip";
  strip.matrixAutoUpdate = false;
  group.add(strip);
  const near = data.lod.figuresM;
  const stats = { chunks: chunks.length, figures: layout.count, visibleChunks: 0, visibleFigures: 0 };

  return {
    group,
    stats,
    /**
     * One frame: the camera (world position), the animation time in seconds (it stops with the race clock), each
     * stand's excitement (`levels`, 0-1, one per stand) and the share gone after the flag (`leave`).
     */
    update({ camera, time = 0, levels = null, leave = 0 }) {
      const cam = camera && camera.position ? camera.position : camera;
      if (cam) uniforms.uCam.value.set(cam.x, cam.y, cam.z);
      uniforms.uTime.value = time;
      uniforms.uLeave.value = leave;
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
        if (visible) {
          shown += 1;
          figures += chunk.mesh.geometry.instanceCount;
        }
      }
      stats.visibleChunks = shown;
      stats.visibleFigures = figures;
    },
    dispose() {
      chunks.forEach(({ mesh }) => mesh.geometry.dispose());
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
