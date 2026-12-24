/** RF-3D-02/03/04, RNF-02/03/04/07, SRS §7.2.
 * Match the inner apron and the larger orthophoto in metric coordinates.
 * The actual tint stays in the source image. Both layers share a detail
 * texture and the small static occlusion field below the tree canopy.
 */
import * as THREE from "three";
import { detailTile } from "../circuitDetail/natureTile";
import { roadGrainFor } from "../circuitDetail/roadGrain";

// Sources are sampled before LOD partitions the instance buffers. Shadow
// maps supply direct sunlight where enabled. This field models lost diffuse
// skylight near a trunk and never projects a second directional shadow.
export function canopyCover(meshes) {
  const box = new THREE.Box3();
  const centre = new THREE.Vector3(), span = new THREE.Vector3();
  const placement = new THREE.Matrix4(), loc = new THREE.Vector3();
  const trees = [];
  for (const mesh of meshes) {
    if (!mesh.count) continue;
    mesh.updateWorldMatrix(true, false);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getCenter(centre);
    mesh.geometry.boundingBox.getSize(span);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, placement);
      placement.premultiply(mesh.matrixWorld);
      loc.copy(centre).applyMatrix4(placement);
      const e = placement.elements;
      const radius = 0.32 * (span.x * Math.hypot(e[0], e[2]) + span.z * Math.hypot(e[8], e[10]));
      if (!(radius > 0) || !Number.isFinite(loc.x + loc.z + radius)) continue;
      box.expandByPoint(loc);
      trees.push(loc.x, loc.z, Math.min(20, radius));
    }
  }
  if (!trees.length) return null;
  box.expandByScalar(24);
  box.getSize(span);
  const side = Math.max(span.x, span.z);
  const size = THREE.MathUtils.clamp(THREE.MathUtils.ceilPowerOfTwo(side / 1.65), 128, 2048);
  const texels = new Uint8Array(size * size);
  const scale = size / side;
  for (let t = 0; t < trees.length; t += 3) {
    const x = (trees[t] - box.min.x) * scale - 0.5;
    const z = (trees[t + 1] - box.min.z) * scale - 0.5;
    const real = trees[t + 2] * scale;
    const r = Math.max(1.25, real);
    const strength = Math.min(1, real * real / (r * r));
    const top = Math.min(size - 1, Math.floor(z+r)), right = Math.min(size - 1, Math.floor(x+r));
    for (let i = Math.max(0, Math.ceil(z-r)); i <= top; i++) {
      const row = i * size, offset = (i-z) * (i-z);
      for (let j = Math.max(0, Math.ceil(x-r)); j <= right; j++) {
        const d = 1 - (offset + (j-x) * (j-x)) / (r * r);
        if (d <= 0) continue;
        // A maximum retains contrast and is independent of tree order.
        const level = Math.round(255 * strength * d * d);
        if (level > texels[row + j]) texels[row + j] = level;
      }
    }
  }
  const map = new THREE.DataTexture(texels, size, size, THREE.RedFormat);
  map.name = "atlas-canopy-occlusion";
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return { map, transform: new THREE.Vector3(box.min.x, box.min.z, 1 / side) };
}

const detail = /* glsl */ `
  // Grass and gravel share an apron chart. Confidence falls smoothly near
  // painted areas, so a change of material cannot trace out a UV seam.
  vec3 atBase = diffuseColor.rgb;
  float atGreen = atBase.g - max(atBase.b, atBase.r);
  float atTurf = smoothstep(0.035, 0.31, atGreen / max(atBase.g, 0.01));
  atTurf *= 1.0 - smoothstep(0.45, 0.75, atBase.g);
  float atSand = smoothstep(0.012, 0.11, atBase.r - atBase.b) * (1.0 - smoothstep(0.10, 0.28, atBase.r - atBase.g));
  vec2 atField = mat2(0.8, 0.6, -0.6, 0.8) * vAtPoint.xz;
  vec4 atPatch = texture2D(atNature, atField / 48.5) - 0.5;
  vec2 atGround = vAtPoint.xz + atPatch.ba * 0.09;
  vec4 atTuft = texture2D(atNature, atGround / 9.3) - 0.5;
  vec4 atBlade = texture2D(atNature, atField / 2.4) - 0.5;
  vec4 atPebble = texture2D(atMineral, atGround / 2.1) - 0.5;
  // At grazing angles a pixel can cover decimetres and the fine samples
  // are already filtered to their mean. Keep the 15–25 cm scale visible.
  vec4 atClod = texture2D(atMineral, atField / 14.3) - 0.5;
  float atMid = texture2D(atNature, atField / 21.7 + atTuft.ba * 0.006).r - 0.5;
  float atUp = smoothstep(0.24, 0.82, abs((normal * mat3(viewMatrix)).y));
  float atFibre = 0.51 * atTuft.g + 0.85 * atBlade.r + 0.61 * atTuft.r + 0.40 * atMid + 0.19 * atClod.b;
  float atStone = (0.55 + 0.30 * atSand) * atPebble.b + (0.26 + 0.23 * atSand) * atClod.b +
    0.16 * atTuft.g - 0.21 * smoothstep(0.18, 0.48, -atPebble.b);
  float atContrast = atUp * (mix(atStone, atFibre, atTurf) + (0.15 + 0.20 * atTurf) * atPatch.g);
  // Terrain only. Distinguish exposed rock on cut slopes from flat verges.
  // Filter the contours in screen space and retain actual orthophoto hue.
  float atSlope = 1.0 - smoothstep(0.63, 0.94, abs((normal * mat3(viewMatrix)).y));
  float atRock = atSlope * (1.0 - atTurf);
  float atStratum = vAtPoint.y * 1.85 + atPatch.g * 0.55 + atMid * 0.25;
  float atFilter = 1.0 - smoothstep(0.12, 0.48, fwidth(atStratum));
  atContrast += atRock * (0.48 * atClod.b + 0.095 * atFilter * sin(6.2831853 * atStratum));
  atContrast -= atRain * (0.045 + 0.14 * atSand + 0.08 * atTurf) * (0.8 + atPatch.g);
  diffuseColor.rgb *= max(0.43, 1.0 + atContrast);
  // Keep the subtle yellow tips on the sunlit part of a tuft.
  diffuseColor.rgb *= vec3(1.0 + 0.18 * atBlade.r, 1.0, 1.0 - 0.14 * atBlade.r) * atTurf + (1.0 - atTurf);
  vec2 atRidge = mix(atPebble.rg * (0.24 + atSand * 0.19) + 0.09 * atClod.rg, (atTuft.ba + atBlade.ba) * 0.34, atTurf);
  normal = normalize(normal + mat3(viewMatrix) * vec3(atRidge.x, 0.0, atRidge.y) * atUp);
  roughnessFactor = mix(roughnessFactor, mix(0.87, 0.95, atTurf) - atRain * mix(0.24, 0.13, atTurf), atUp);
  metalnessFactor *= 1.0 - atUp;
`;

const shade = /* glsl */ `
  vec2 atUV = (vAtPoint.xz - atBounds.xy) * atBounds.z;
  float atCover = texture2D(atShade, atUV).r;
  float atMargin = min(min(atUV.x, atUV.y), min(1.0 - atUV.x, 1.0 - atUV.y));
  reflectedLight.indirectDiffuse *= 1.0 - 0.46 * atCover * smoothstep(0.0, 0.003, atMargin);
`;

export function applySurveyGround(materials, meshes, context) {
  const unique = [...new Set(materials)].filter(m => m?.isMeshStandardMaterial && !m.userData.ocSurvey);
  if (!unique.length) return;
  const cover = canopyCover(meshes);
  let refs = unique.length;
  for (const mat of unique) {
    const nature = detailTile(mat, context);
    nature.anisotropy = 4;
    const mineral = roadGrainFor(mat);
    if (cover) {
      const release = () => {
        mat.removeEventListener("dispose", release);
        if (--refs === 0) cover.map.dispose();
      };
      mat.addEventListener("dispose", release);
    }
    const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.userData.ocSurvey = true;
    mat.customProgramCacheKey = () => key + "|atlas-survey:" + !!cover;
    mat.onBeforeCompile = (shader, renderer) => {
      previous.call(mat, shader, renderer);
      Object.assign(shader.uniforms, {
        atNature: { value: nature }, atMineral: { value: mineral }, atRain: context.wetness,
      });
      const common = "#include <common>\nvarying vec3 vAtPoint;";
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", common)
        .replace("#include <project_vertex>", "vAtPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
      let uniforms = "uniform sampler2D atNature, atMineral;\nuniform float atRain;";
      if (cover) {
        uniforms += "\nuniform sampler2D atShade;\nuniform vec3 atBounds;";
        shader.uniforms.atShade = { value: cover.map };
        shader.uniforms.atBounds = { value: cover.transform };
        shader.fragmentShader = shader.fragmentShader.replace("#include <aomap_fragment>", "#include <aomap_fragment>\n" + shade);
      }
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", common + "\n" + uniforms)
        .replace("#include <clearcoat_normal_fragment_begin>", detail + "\n#include <clearcoat_normal_fragment_begin>");
    };
  }
}
