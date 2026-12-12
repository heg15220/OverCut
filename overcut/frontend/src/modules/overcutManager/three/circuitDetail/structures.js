/**
 * RF-3D-01/03/04, RNF-02/03/07, SRS §7.2. Finish the actual wall, vinyl,
 * rail, seat and window batches. No replacement artwork or additional mesh.
 */
import * as THREE from "three";
import layouts from "../../data/circuits/structures.json";
import tuning from "../../data/balance/circuit-detail.json";

export const structureKinds = (id) => {
  const result = new Map();
  for (const [kind, names] of Object.entries(layouts[id] || {})) {
    if (Array.isArray(names)) names.forEach(name => result.set(name, kind));
  }
  return result;
};

// Preserve the original sign, vertex tint and cutout. Only sharpen magnified
// ink edges. Explicit LOD avoids undefined derivatives inside the branch.
const printDetail = /* glsl */ `
  #ifdef USE_MAP
    vec2 ocTexel = 1.0 / vec2(textureSize(map, 0));
    float ocPrintFootprint = length(fwidth(vMapUv) / ocTexel);
    float ocPrint = 1.0 - smoothstep(0.5, 1.4, ocPrintFootprint);
    if (ocPrint > 0.0) {
      vec3 ocA = textureLod(map, vMapUv + vec2(ocTexel.x, 0.), 0.).rgb;
      vec3 ocB = textureLod(map, vMapUv - vec2(ocTexel.x, 0.), 0.).rgb;
      vec3 ocC = textureLod(map, vMapUv + vec2(0., ocTexel.y), 0.).rgb;
      vec3 ocD = textureLod(map, vMapUv - vec2(0., ocTexel.y), 0.).rgb;
      vec3 ocInk = sampledDiffuseColor.rgb;
      vec3 ocEdge = ocInk - 0.25 * (ocA + ocB + ocC + ocD);
      vec3 ocLow = min(ocInk, min(min(ocA, ocB), min(ocC, ocD)));
      vec3 ocHigh = max(ocInk, max(max(ocA, ocB), max(ocC, ocD)));
      diffuseColor.rgb += diffuse * (clamp(ocInk + ocEdge * 0.6, ocLow, ocHigh) - ocInk) * ocPrint;
    }
  #endif
`;

// One periodic height tile per scene. RG store derivatives (no neighbour
// samples in the fragment shader), B the aggregate and A fine grain. Wider
// streaks use a second, stretched read. Mipmaps filter both at grazing angles.
function makeFinishMap() {
  const { size } = tuning.detail;
  const pixels = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  let seed = 0x76a49b;
  for (let i = 0; i < height.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    height[i] = seed / 4294967296;
  }
  const sample = (x, y) => height[(y & (size - 1)) * size + (x & (size - 1))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = sample(x + 1, y) - sample(x - 1, y);
      const dy = sample(x, y + 1) - sample(x, y - 1);
      const grain = sample(x, y);
      const pores = grain < 0.045 ? 0 : (grain * 2 + sample(x, y + 1) + sample(x + 1, y)) * 0.25;
      pixels[i] = 128 + dx * 127;
      pixels[i + 1] = 128 + dy * 127;
      pixels[i + 2] = 255 * pores;
      pixels[i + 3] = 255 * grain;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const fragment = /* glsl */ `
  // Orient the finish in metres even on packed, mirrored or tiny atlas UVs.
  vec3 ocFace = normalize(cross(dFdx(vFinishPosition), dFdy(vFinishPosition)));
  vec3 ocAxis = abs(ocFace.x) > abs(ocFace.z) ? vec3(0.,0.,1.) : vec3(1.,0.,0.);
  vec3 ocAcross = abs(ocFace.y) > 0.78 ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
  if (abs(ocFace.y) > 0.78) ocAxis = vec3(1.,0.,0.);
  vec2 ocSurface = vec2(dot(vFinishPosition, ocAxis), dot(vFinishPosition, ocAcross));
  vec2 ocPanel = ocSurface * ocFinish.x;
  vec4 ocGrit = texture2D(ocFinishMap, ocPanel);
  vec4 ocRun = texture2D(ocFinishMap, ocPanel * vec2(0.082, 0.009));
  float ocDetail = 1.0 - smoothstep(ocFinishFade.x, ocFinishFade.y, length(vViewPosition));
  float ocAge = ocGrit.b - 0.5;
  vec2 ocSlope = ocGrit.rg * 2.0 - 1.0;
  float ocShine = 0.0;
  #ifdef OC_FINISH_MIXED
    ocDetail *= 1.0 - smoothstep(0.22, 0.65, abs(ocFace.y));
  #elif defined(OC_FINISH_WALL)
    // Casting joints and tie recesses, attenuated below pixel size.
    vec2 ocForm = fract(ocPanel * vec2(0.40, 1.2));
    vec2 ocTie = min(ocForm, 1.0 - ocForm) - vec2(0.055, 0.18);
    float ocHole = length(ocTie * vec2(2.5, 0.833));
    float ocJoint = min(ocForm.x, 1.0 - ocForm.x);
    float ocResolved = 1.0 - smoothstep(0.004, 0.028, length(fwidth(ocPanel)));
    ocAge += (ocRun.b - 0.53) * 0.65;
    ocAge -= ocResolved * (1.45 * (1.0 - smoothstep(0.005, 0.012, ocHole)) +
                           0.88 * (1.0 - smoothstep(0.0007, 0.0025, ocJoint)));
    ocSlope.x += ocResolved * (0.5 - ocForm.x) * (1.0 - smoothstep(0.001, 0.004, ocJoint));
  #elif defined(OC_FINISH_SIGN)
    // Stretched printed vinyl: tension ripples and a finer woven backing.
    vec2 ocWeave = sin(ocPanel * 1050.0) * (1.0 - smoothstep(vec2(0.001), vec2(0.004), fwidth(ocPanel)));
    ocSlope = vec2(ocRun.r - 0.5, ocRun.g * 0.15) + 0.28 * ocWeave;
    ocAge += 0.2 * (ocWeave.x + ocWeave.y);
    ocShine = (ocRun.a - 0.5) * 0.12;
  #elif defined(OC_FINISH_METAL)
    // Horizontal brushing on rails, steel grilles and corrugated sheeting.
    float ocBrush = texture2D(ocFinishMap, ocPanel * vec2(0.032, 2.5)).a - 0.5;
    ocSlope = vec2(ocSlope.x * 0.1, ocBrush * 1.5);
    ocAge += ocBrush;
    ocShine = 0.2 * ocBrush;
  #elif defined(OC_FINISH_TYRES)
    // Monaco shares the tyre atlas with painted horizontal kerbs.
    ocDetail *= 1.0 - smoothstep(0.55, 0.9, abs(ocFace.y));
    ocAge += min(0.0, ocGrit.a - 0.28) * 1.7;
  #elif defined(OC_FINISH_GLASS)
    ocSlope = ocRun.rg - 0.5;
    ocShine = 0.045 * (ocRun.b - 0.5);
  #elif defined(OC_FINISH_STAND)
    ocAge += 0.45 * (ocRun.b - 0.5);
  #endif
  diffuseColor.rgb *= 1.0 + ocAge * ocFinish.z * ocDetail;
  roughnessFactor = clamp(roughnessFactor + ocDetail * (ocShine + ocFinish.z * ocAge * 0.35)
    - ocFinish.w * ocStructureWet * (0.38 + ocRun.b) * (1.0 - abs(ocFace.y)), 0.05, 1.0);
  vec3 ocRelief = (ocAxis * ocSlope.x + ocAcross * ocSlope.y) * ocFinish.y * ocDetail;
  normal = normalize(normal + mat3(viewMatrix) * ocRelief);
`;

export function applyStructureDetail(material, kind, context) {
  const finish = tuning.finishes[kind];
  if (kind !== "mixed") {
    material.roughness = finish.roughness;
    material.metalness = finish.metalness;
    if (material.isMeshPhysicalMaterial) {
      material.specularIntensity = Math.max(material.specularIntensity, tuning.detail.minimumSpecular);
    }
  }
  if (context.quality === "low") return;
  if (!context.finishMap) context.finishMap = makeFinishMap();
  const previous = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  const sharpen = kind === "sign" && context.quality === "high";
  material.customProgramCacheKey = () => `${cacheKey}|structure:${kind}:${sharpen}`;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    if (sharpen) {
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\n${printDetail}`);
    }
    const { fadeStartM, fadeEndM } = tuning.detail;
    shader.uniforms.ocFinishMap = { value: context.finishMap };
    shader.uniforms.ocFinishFade = { value: new THREE.Vector2(fadeStartM, fadeEndM) };
    shader.uniforms.ocStructureWet = context.wetness;
    shader.uniforms.ocFinish = {
      value: new THREE.Vector4(1 / finish.tileM, finish.relief, finish.grain, finish.roughness * 0.38),
    };
    shader.vertexShader = `varying vec3 vFinishPosition;\n${shader.vertexShader}`
      .replace("#include <project_vertex>", `#include <project_vertex>
        vFinishPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `
      #define OC_FINISH_${kind.toUpperCase()}
      varying vec3 vFinishPosition;
      uniform sampler2D ocFinishMap;
      uniform vec4 ocFinish;
      uniform vec2 ocFinishFade;
      uniform float ocStructureWet;
      ${shader.fragmentShader}`
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${fragment}`);
  };
}
