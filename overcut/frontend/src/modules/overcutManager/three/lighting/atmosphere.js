/**
 * Live sky and its reflection (RF-SIM-11, RF-3D-04, RNF-02/05/07).
 * Flat local volume above the circuit. A 2D lattice shared with the solar mask carries
 * weather systems; a smaller 3D lattice erodes the edges and shapes the updrafts.
 * Front-to-back integration of extinction and approximate single scattering, with
 * hemispherical fill standing in for higher orders. No fluid solver or external textures.
 * References: pbr-book.org/4ed/Volume_Scattering/{Transmittance,Phase_Functions}
 * and Schneider & Vos, SIGGRAPH 2015, The Real-Time Volumetric Cloudscapes of Horizon Zero Dawn.
 */
import * as THREE from "three";
import A from "../../data/balance/atmosphere.json";
import NIGHT from "../../data/balance/floodlights.json";
import R from "../../data/balance/radar.json";
import LOOK from "../../data/balance/view-look.json";
import { corner } from "../../engine/weather/radar";
import { hash01 } from "../rain/seeded";

const cloud = LOOK.lighting.cloudShadow;
const air = NIGHT.air;
const skyTint = new THREE.Color();
const mix = (a, b, t) => a + (b - a) * t;
const half = A.coverageCells / 2;
const smoothstep = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

// Keep the field centred on the circuit. Wrap the sample indices, not just the positions,
// so bilinear interpolation is continuous between the last and first columns at any tau.
export const gridIndex = (i) => ((i + half) % A.coverageCells + A.coverageCells) % A.coverageCells - half;
export const cloudLattice = (seed, i, j) => Math.round(hash01(seed, (gridIndex(i) & 0xffff) * 65536 + (gridIndex(j) & 0xffff)) * 255);

const tile = (tex) => {
  tex.format = tex.isData3DTexture ? THREE.RedFormat : THREE.RGFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (tex.isData3DTexture) tex.wrapR = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
};

/** One pair of textures per view. Refill on circuit/date change without recompilation. */
export const seedVolume = (field, seed, radarKey = seed) => {
  if (field.seed === seed && field.radarKey === radarKey) return;
  const { ocCoverage, ocDetail } = field.uniforms;
  const map = ocCoverage.value.image.data;
  const noise = ocDetail.value.image.data;
  const n = A.coverageCells;
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = 2 * (j * n + i);
      map[k] = cloudLattice(seed, i, j);
      map[k + 1] = Math.round(255 * corner(gridIndex(i), gridIndex(j), radarKey));
    }
  }
  for (let i = 0; i < noise.length; i += 1) noise[i] = Math.floor(hash01(~seed, i) * 256);
  ocCoverage.value.needsUpdate = true;
  ocDetail.value.needsUpdate = true;
  field.seed = seed;
  field.radarKey = radarKey;
};

export const createVolume = () => {
  const n = A.coverageCells;
  const d = A.detailCells;
  const coverage = tile(new THREE.DataTexture(new Uint8Array(2 * n ** 2), n, n));
  const detail = tile(new THREE.Data3DTexture(new Uint8Array(d ** 3), d, d, d));
  return {
    uniforms: {
      ocCoverage: { value: coverage },
      ocDetail: { value: detail },
      ocOrigin: { value: new THREE.Vector3() },
      ocWind: { value: new THREE.Vector2() },
      ocSun: { value: new THREE.Vector3() },
      ocLayer: { value: new THREE.Vector4() },
      ocDirect: { value: new THREE.Color() },
      ocAmbient: { value: new THREE.Color() },
      ocGlow: { value: new THREE.Color() },
      ocTwilight: { value: new THREE.Color() },
      ocHaze: { value: new THREE.Color() },
      ocRain: { value: 0 },
      ocDark: { value: 0 },
      ocFair: { value: 0 },
      ocFairSky: { value: new THREE.Vector3(1, 1, 1) },
      ocAge: { value: 0 },
    },
    dispose() {
      coverage.dispose();
      detail.dispose();
    },
  };
};

export const setVolume = (field, rig, camera, drift, tau) => {
  const u = field.uniforms;
  const { sun, hemi, flood, rainShare: rain } = rig;
  u.ocOrigin.value.copy(camera.position);
  u.ocWind.value.set(drift.x, drift.z);
  u.ocSun.value.set(sun.dir.x, sun.dir.y, sun.dir.z);
  u.ocLayer.value.set(mix(A.baseM, A.rainBaseM, rain), mix(A.depthM, A.rainDepthM, rain),
    mix(A.extinction, A.rainExtinction, rain), rig.cloud);
  u.ocRain.value = rain;
  u.ocAge.value = tau;
  u.ocHaze.value.set(rig.fog.colour);
  u.ocDirect.value.set(sun.colour).multiplyScalar(A.direct * sun.intensity / LOOK.sky.sun.intensityMax);
  // The hemisphere used on paint includes the reflector banks. Its
  // artificial component does not light kilometres of cloud like a sun.
  const dark = 1 - rig.dayWeight;
  const dusk = 4 * rig.dayWeight * dark * rig.sky.afterglow * (1 - rain);
  u.ocHaze.value.lerp(skyTint.set(rig.sky.duskMist ?? air.duskMist), dusk * 0.59);
  u.ocDark.value = dark;
  // A sunny day: small white cumulus, a deeper blue and haze only at the horizon.
  u.ocFair.value = (1 - smoothstep(A.fairFrom, A.fairTo, rig.cloud)) * rig.dayWeight * (1 - rain);
  // The analytic dome washes out in the tone mapper. A low sun keeps its own colours.
  const blue = u.ocFair.value * smoothstep(...A.fairSkySunSin, sun.dir.y);
  u.ocFairSky.value.set(...A.fairSkyGain.map((gain) => mix(1, gain, blue)));
  u.ocAmbient.value.set(hemi.sky).lerp(skyTint.set(air.moonFill), dark).lerp(skyTint.set(air.duskSky), dusk)
    .multiplyScalar(A.ambient * hemi.intensity / LOOK.sky.hemi.intensity * mix(1, air.ambientShare, dark));
  u.ocGlow.value.set(flood.colour).lerp(skyTint.set(rig.sky.glow), air.cloudTint)
    .multiplyScalar(A.floodBounce * flood.weight * air.bounceShare * (rig.sky.cloudGain ?? 1) * (1 + rain));
  u.ocTwilight.value.set(air.lastLight).multiplyScalar(A.twilightScatter * dusk);
};

// The view and light loop counts are compile-time constants per quality. Derivatives
// are undefined inside divergent loops, so sample explicitly at LOD 0 (WebGL 2).
const f = (value) => Number(value).toFixed(8);
const volumeGLSL = (quality) => /* glsl */ `
  #define OC_STEPS ${A.viewSteps[quality] ?? A.viewSteps.medium}
  #define OC_LIGHT ${A.lightSteps[quality] ?? A.lightSteps.medium}
  uniform highp sampler2D ocCoverage;
  uniform highp sampler3D ocDetail;
  uniform vec3 ocOrigin, ocSun, ocDirect, ocAmbient, ocGlow, ocHaze, ocTwilight, ocFairSky;
  uniform vec4 ocLayer;
  uniform vec2 ocWind;
  uniform float ocRain, ocAge, ocDark, ocFair;

  vec2 ocLattice(vec2 p) {
    vec2 uv = floor(p) + smoothstep(vec2(0.0), vec2(1.0), fract(p)) + 0.5;
    return textureLod(ocCoverage, uv / ${f(A.coverageCells)}, 0.0).rg;
  }

  float ocShape(vec3 p) {
    float h = (p.y - ocLayer.x) / ocLayer.y;
    if (h <= 0.0 || h >= 1.0) return 0.0;
    vec2 column = (p.xz - ocWind) / ${f(cloud.cellM)};
    // Shear the vertical boundary progressively with height. Keep the
    // mid-layer aligned with the solar shadow sampled on the CPU.
    column += ocDark * (h - 0.5) * vec2(0.52, -0.29);
    float large = ocLayer.w - ocLattice(column).r;
    if (large < -0.32) return 0.0;
    // Condensation near the base. The narrower top erodes first except in a rain deck.
    float shell = smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(0.56, 1.0, h));
    vec3 advected = p - vec3(ocWind.x, ocAge * (1.0 + ocRain), ocWind.y);
    vec3 uvw = advected / ${f(A.detailM * A.detailCells)};
    float billow = textureLod(ocDetail, uvw, 0.0).r - 0.5;
    float textureGain = ${f(A.detailGain)} * billow;
    #if OC_STEPS > 3
      textureGain += ${f(A.erosionGain)} * (textureLod(ocDetail, uvw.zxy * 3.13, 0.0).r - 0.5);
      #if OC_STEPS > 8
        vec3 wisps = uvw.yzx * 7.31 + vec3(billow * 0.059);
        textureGain += ocDark * ${f(A.erosionGain)} * (textureLod(ocDetail, wisps, 0.0).r - 0.5);
      #endif
    #endif
    float shape = large + textureGain - (1.0 - shell) * (0.25 - 0.12 * ocRain) - ocFair * ${f(A.fairErosion)};
    float cover = smoothstep(-${f(cloud.edge)}, ${f(cloud.edge)}, shape);
    float body = mix(0.45, 1.0, smoothstep(-0.15, 0.52, large + textureGain));
    return shell * mix(cover, 1.0, ocRain * 0.42) * body * (0.8 + 0.4 * billow);
  }

  float ocLighting(vec3 p, float h, float density) {
    #if OC_LIGHT > 0
      float stride = ocLayer.y * 0.65 / float(OC_LIGHT);
      float depth = 0.0;
      for (int j = 0; j < OC_LIGHT; ++j) {
        vec3 probe = p + ocSun * (float(j) + 0.5) * stride;
        depth += ocShape(probe);
      }
      return exp(-depth * stride * ocLayer.z);
    #else
      return exp(-density * (1.0 - h) * ocLayer.y * ocLayer.z);
    #endif
  }

  vec3 ocAtmosphere(vec3 rd, vec3 background) {
    // At ground level the sky converges to the same haze as distant geometry.
    // Only the reflection probe has meaningful below-horizon radiance.
    #if OC_STEPS == ${A.viewSteps.reflection}
      if (rd.y <= 0.0) return background;
    #endif
    background *= ocFairSky;
    vec3 clearSky = mix(ocHaze, background, smoothstep(0.0, mix(mix(0.18, ${f(A.fairHazeSin)}, ocFair), 0.39, ocDark), rd.y));
    float glow = pow(max(dot(rd,ocSun),0.0), 8.0);
    clearSky += ocTwilight * glow * exp(-abs(rd.y) * 5.0);
    if (rd.y <= 0.0 || ocLayer.w <= 0.0) return clearSky;
    const float limit = ${f(A.maxRangeM)};
    float entry = max(0.0, (ocLayer.x - ocOrigin.y) / rd.y);
    float last = min(limit, (ocLayer.x + ocLayer.y - ocOrigin.y) / rd.y);
    if (last <= entry) return clearSky;
    float delta = (last - entry) / float(OC_STEPS);
    // Henyey-Greenstein scaled by 4pi, positive cosine when looking into the light.
    float mu = clamp(dot(ocSun, rd), -1.0, 1.0);
    const float g = ${f(A.asymmetry)};
    float denom = 1.0 + g * g - 2.0 * g * mu;
    float phase = (1.0 - g * g) / (denom * sqrt(denom));
    vec3 key = ocDirect * (1.0 + ${f(A.rim)} * phase);
    vec3 twilight = ocTwilight * (0.32 + pow(max(0.0, mu), 3.0));
    // Large-scale storm contrast follows the radar's first octave exactly inside
    // its local tile. Finer drops remain the simulation's responsibility.
    vec2 baseXZ = ocOrigin.xz + rd.xz * entry;
    float cell = ocLattice((baseXZ - ocWind * ${f(R.cellDrift[0])}) / ${f(R.cellSpacingM[0])}).g;
    float storm = 1.0 - ocRain * ${f(A.rainContrast)} * smoothstep(0.07, 0.92, cell);
    // Lamp bounce is local to the circuit. Cloud directly overhead can
    // catch it, distant clouds have only the cool diffuse illumination.
    vec2 radial = baseXZ / ${f(air.bounceReachM)};
    float local = 1.0 / (1.0 + dot(radial,radial));
    // Vary the underside with the advected storm cell. The exposed deck is
    // brighter than the dense cores, even under diffuse light at full cover.
    #if OC_STEPS > 3
      vec2 deck = (baseXZ - ocWind) / ${f(A.detailM)};
      float folds = textureLod(ocDetail, vec3(deck * 0.6, ocAge * 0.01) / ${f(A.detailCells)}, 0.0).r;
      float eddies = textureLod(ocDetail, vec3(deck.yx * 2.4, ocAge * 0.02) / ${f(A.detailCells)}, 0.0).r;
      float relief = (folds - 0.5) + 0.38 * (eddies - 0.5);
      storm *= 1.0 - max(ocRain, ocDark) * ${f(A.rainContrast)} * relief;
    #endif
    float jitter = 0.5;
    #if OC_STEPS > 3
      // Deterministic sub-sample offsets suppress contour bands at grazing angles.
      float dither = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
      float quiet = smoothstep(0.0,0.5,ocDark);
      jitter += (dither - 0.5) * mix(mix(0.76, 0.27, ocRain), ${f(air.rayJitter)}, quiet);
    #endif
    float T = 1.0;
    vec3 integrated = vec3(0.0);
    for (int i = 0; i < OC_STEPS; ++i) {
      vec3 p = ocOrigin + rd * (entry + (float(i) + jitter) * delta);
      float density = ocShape(p);
      if (density <= 0.001) continue;
      float h = (p.y - ocLayer.x) / ocLayer.y;
      float light = 0.0;
      if (ocSun.y > 0.0) light = ocLighting(p, h, density);
      vec3 ambient = (ocAmbient * mix(1.0, ${f(A.fairWhite)}, ocFair) * mix(mix(0.55, ${f(A.fairBase)}, ocFair), 1.12, h) + ocGlow * local * (1.0 - h)) * storm;
      ambient *= 1.1 - 0.36 * density * (1.0 - ocFair);
      float through = exp(-ocLayer.z * delta * density);
      integrated += T * (1.0 - through) * (ambient + key * light + twilight * (0.5 + h));
      T *= through;
      if (T < 0.002) break;
    }
    #if OC_STEPS > 3
      // Thin, sheared ice above the low deck, obscured by the lower layer.
      vec2 q = ocOrigin.xz + rd.xz * ((${f(A.cirrusM)} - ocOrigin.y) / rd.y) - ocWind * ${f(A.cirrusWindScale)};
      vec3 iceUv = vec3(q.x + q.y * 0.65, q.y * 1.8, ocAge) / ${f(A.detailM * A.detailCells * 7)};
      float shear = textureLod(ocDetail, iceUv.yzx * 0.51, 0.0).r;
      iceUv.y += 0.048 * shear;
      float ice = smoothstep(0.49, 0.86, textureLod(ocDetail, iceUv, 0.0).r) * shear;
      float resolved = smoothstep(0.13, 0.46, rd.y);
      clearSky = mix(clearSky, ocAmbient + key + twilight, ice * resolved * ${f(A.cirrusOpacity)} * (1.0 - ocRain));
    #endif
    vec3 sky = integrated + clearSky * T;
    // Aerial perspective suppresses stair-stepping of distant, grazing view rays.
    float air = exp(-entry * (1.0 + 1.7 * ocRain + 3.4 * ocDark) / limit);
    vec3 distant = mix(ocHaze, sky, air);
    return mix(clearSky, distant, (1.0 - smoothstep(0.25, 1.0, entry / limit)) * smoothstep(0.0, 0.1, ocLayer.w));
  }
`;

/** Insert before display transforms, once per material. The shader is shared by day,
 * evening, night and the downsampled PMREM source, all in linear light. */
export const attachVolume = (material, field, quality, isDay = false) => {
  if (!material || material.uniforms.ocCoverage) return;
  const hook = "#include <tonemapping_fragment>";
  if (!material.fragmentShader.includes(hook)) return;
  const ray = isDay ? "normalize(vWorldPosition - cameraPosition)" : "normalize(vDir)";
  Object.assign(material.uniforms, field.uniforms);
  material.fragmentShader = volumeGLSL(quality) + material.fragmentShader.replace(hook,
    `gl_FragColor.rgb = ocAtmosphere(${ray}, gl_FragColor.rgb);\n    ${hook}`);
  material.needsUpdate = true;
};
