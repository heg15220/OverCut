/**
 * RF-SIM-11 / RF-3D-04 / RNF-02,05,07. GPU bridge for the engine's lap × lateral field.
 * RG and BA encode depth and local rain as pairs of UNORM8 bytes. Hardware interpolation
 * is linear in both values. No float texture extensions, screen-space history or additional
 * render passes. U clamps across the road and V repeats continuously at the timing line.
 */
import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import WEATHER from "../../data/balance/race-weather.json";
import OPTICS from "../../data/balance/wet-optics.json";

const clamp = (x, max) => Math.min(max, Math.max(0, x));
const safe = (x) => Number.isFinite(x) ? x : 0;
const depthMax = WEATHER.water.maxMm;
const rainMax = OPTICS.rainFullMmH;
export const WATER_F0 = ((OPTICS.waterIOR - 1) / (OPTICS.waterIOR + 1)) ** 2;

export const validField = (field) => Boolean(
  field && Number.isInteger(field.n) && field.n > 1 && field.n <= 4096 &&
  Number.isInteger(field.width) && field.width >= 3 && field.width <= 63 && field.width % 2 === 1 &&
  field.mm && field.mm.length === field.n * field.width
);

const halfOf = (field) => Number.isFinite(field.halfM) && field.halfM > 0
  ? field.halfM : LOOK.rain.hookup.worldMask.defaultHalfM;

/** Continuous CPU sample for previews and inspection. The BRDF adds sub-cell detail on the GPU. */
export const filmSampleAt = (field, lap, sideM, rain = 0) => {
  if (!validField(field)) return null;
  const { n, width, mm } = field;
  const x = clamp((safe(sideM) / halfOf(field) + 1) * 0.5, 1) * (width - 1);
  const y = (safe(lap) - Math.floor(safe(lap))) * n;
  const i = Math.floor(x);
  const j = Math.floor(y) % n;
  const k = (j + 1) % n;
  const lerp = (a, b, t) => a + (b - a) * t;
  const cell = (r, c) => clamp(safe(mm[r * width + c]), depthMax);
  const row = (r) => lerp(cell(r, i), cell(r, Math.min(i + 1, width - 1)), x - i);
  const rate = (r) => clamp(safe(field.rain?.[r] ?? rain), rainMax);
  return { mm: lerp(row(j), row(k), y - Math.floor(y)), rain: lerp(rate(j), rate(k), y - Math.floor(y)) };
};

export const filmUniforms = (cfg) => ({
  ocField: { value: null },
  ocFieldSize: { value: new THREE.Vector3() },
  ocDepthScale: { value: new THREE.Vector4(cfg.saturationMm, cfg.filmFullMm, cfg.puddleFromMm, cfg.puddleFullMm) },
  ocRainClock: { value: 0 },
  ocRippleLayers: { value: 0 },
  ocRainGlobal: { value: 0 },
  ocFilmF0: { value: WATER_F0 },
  ocPacking: { value: new THREE.Vector2(depthMax, rainMax) },
});

export const disposeFilm = (uniforms) => {
  uniforms.ocField.value?.dispose();
  uniforms.ocField.value = null;
  uniforms.ocFieldSize.value.set(0, 0, 0);
};

const encode = (x, max) => Math.round(clamp(safe(x) / max, 1) * 65535);

/** Once per snapshot per surface, never per GLB draw. Reuse storage and skip identical GPU uploads. */
export const updateFilm = (uniforms, look) => {
  const field = look?.surface;
  uniforms.ocRainClock.value = safe(look?.timeSec);
  uniforms.ocRippleLayers.value = OPTICS.layers[look?.quality] ?? OPTICS.layers.medium;
  uniforms.ocRainGlobal.value = clamp(safe(look?.rainRate) / rainMax, 1);
  if (!field || !look.wet) {
    uniforms.ocFieldSize.value.set(0, 0, 0);
    return;
  }
  const { width, n, mm, rain } = field;
  let texture = uniforms.ocField.value;
  if (!texture || texture.image.width !== width || texture.image.height !== n) {
    disposeFilm(uniforms);
    texture = new THREE.DataTexture(new Uint8Array(width * n * 4), width, n, THREE.RGBAFormat);
    texture.name = "OverCut wet film";
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    uniforms.ocField.value = texture;
  }
  uniforms.ocFieldSize.value.set(1 / width, 1 / n, halfOf(field));
  const bytes = texture.image.data;
  let dirty = false;
  for (let j = 0; j < n; j += 1) {
    const rate = encode(rain?.[j] ?? look.rainRate, rainMax);
    for (let i = j * width; i < (j + 1) * width; i += 1) {
      const m = encode(mm[i], depthMax);
      const p = i * 4;
      if ((bytes[p] * 256 + bytes[p + 1]) === m && (bytes[p + 2] * 256 + bytes[p + 3]) === rate) continue;
      bytes[p] = m >> 8;
      bytes[p + 1] = m & 255;
      bytes[p + 2] = rate >> 8;
      bytes[p + 3] = rate & 255;
      dirty = true;
    }
  }
  if (dirty) texture.needsUpdate = true;
};

export const filmHead = /* glsl */ `
uniform sampler2D ocField;
uniform vec3 ocFieldSize;
uniform vec4 ocDepthScale;
uniform float ocRainClock;
uniform float ocRippleLayers;
uniform float ocRainGlobal;
uniform float ocFilmF0;
uniform vec2 ocPacking;

// Screen-independent value noise in circuit metres, stable across cameras and replays.
float ocTextureHash(vec2 c) {
  vec3 t = fract(c.xyx * vec3(0.1031, 0.11369, 0.13787));
  t += dot(t, t.yzx + 19.19);
  return fract((t.x + t.y) * t.z);
}
float ocRelief(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ocTextureHash(i), ocTextureHash(i + vec2(1.0, 0.0)), f.x),
             mix(ocTextureHash(i + vec2(0.0, 1.0)), ocTextureHash(i + 1.0), f.x), f.y);
}
// Return damp, film, standing water and local drop activity. The sub-grid relief only
// affects optical coverage. A zero-depth cell can never create a puddle.
vec4 ocWaterLayers(float lap, float lateral, vec2 world, float footprint) {
  float side = clamp(lateral / ocFieldSize.z, -1.0, 1.0);
  vec2 st = vec2(0.5 + 0.5 * side * (1.0 - ocFieldSize.x), lap + 0.5 * ocFieldSize.y);
  vec4 sampleBytes = texture2D(ocField, st);
  vec2 d = (256.0 * sampleBytes.rb + sampleBytes.ga) / 257.0;
  float mm = d.x * ocPacking.x;
  vec2 p = world / ${OPTICS.patchMetres};
  float relief = 0.0;
  if (ocRippleLayers > 0.5 && mm > 0.0 && footprint < 1.0) {
    relief = (ocRelief(p) - 0.5) * (1.0 - smoothstep(0.2, 1.0, footprint));
    if (ocRippleLayers > 1.5 && footprint < 0.2) {
      relief += 0.35 * (ocRelief(mat2(3.0, 4.0, -4.0, 3.0) * p) - 0.5) * (1.0 - smoothstep(0.04, 0.2, footprint));
    }
  }
  float h = max(0.0, mm + ${OPTICS.puddleReliefMm} * relief * smoothstep(0.0, ocDepthScale.z, mm));
  float damp = 1.0 - exp(-h / ocDepthScale.x);
  float film = clamp(h / ocDepthScale.y, 0.0, 1.0);
  return vec4(damp, film, smoothstep(ocDepthScale.z, ocDepthScale.w, h), d.y);
}

// One travelling, damped wave packet per impact. Centres and birth times are deterministic.
// The ring dies before reaching a cell boundary. A second rotated grid hides repetition.
vec2 ocImpact(vec2 p, float clockSec, float rain) {
  vec2 cell = floor(p);
  float phase = clockSec / ${OPTICS.rippleDurationSec} + ocTextureHash(cell);
  float age = fract(phase);
  float id = floor(phase);
  float pick = ocTextureHash(cell + vec2(id, -id));
  float chance = 1.0 - smoothstep(0.0, 0.16, pick + 0.16 - sqrt(rain) * 1.16);
  vec2 centre = 0.5 + 0.28 * (vec2(ocTextureHash(cell + id + 3.1), ocTextureHash(cell - id + 6.7)) - 0.5);
  vec2 delta = fract(p) - centre;
  float r = length(delta);
  float wave = (r - age * 0.30) * 25.0;
  float envelope = exp(-wave * wave) * smoothstep(0.0, 0.08, age) * (1.0 - age) * (1.0 - age);
  return chance * envelope * sin(wave * 3.5) * delta / max(0.005, r);
}
`;

// Both procedural and GLB variants use Three's direct lighting, GGX and environment maps.
// Rotate world-space slopes into view space before the direct and image-based lighting loops.
export const patchFilmLighting = (source, world, film, puddle, road) => source
  .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
float ocCoating = ${road} * max(${film}, ${puddle});
if (ocCoating > 0.0) {
  vec3 ocBaseNormal = normalize(mix(normal, nonPerturbedNormal, ocCoating));
  vec2 ocSlope = vec2(0.0);
  float ocResolve = 1.0 - smoothstep(0.005, 0.035, ocFootprint);
  if (ocRippleLayers > 0.5 && ocLocalRain > 0.0 && ocResolve > 0.0) {
    vec2 ocCell = ${world} / ${OPTICS.rippleCellM};
    ocSlope = ocImpact(ocCell, ocRainClock, ocLocalRain);
    if (ocRippleLayers > 1.5) {
      mat2 ocRotation = mat2(0.8, 0.6, -0.6, 0.8);
      ocSlope += ocImpact(ocRotation * ocCell * 1.31, ocRainClock + 0.29, ocLocalRain) * ocRotation;
    }
    ocSlope *= ${OPTICS.rippleSlope} * ocResolve * ocCoating;
  }
  normal = normalize(ocBaseNormal + mat3(viewMatrix) * vec3(ocSlope.x, 0.0, ocSlope.y));
  // Unresolved impacts broaden the lobe instead of aliasing in a distant camera.
  roughnessFactor = min(1.0, roughnessFactor + ${OPTICS.rainRoughness} * ocCoating * ocLocalRain * (1.0 - step(0.5, ocRippleLayers) * ocResolve));
}`)
  .replace("#include <lights_physical_fragment>", /* glsl */ `#include <lights_physical_fragment>
if (ocCoating > 0.0) {
  material.specularColor = mix(material.specularColor, vec3(ocFilmF0), ocCoating);
  material.specularF90 = mix(material.specularF90, 1.0, ocCoating);
}`);
