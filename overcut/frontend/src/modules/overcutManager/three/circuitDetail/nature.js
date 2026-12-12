/**
 * RF-3D-01/03/04, RNF-02/03/07, SRS §7.2. Detail in metres across UV seams.
 * The GLB keeps its albedo, cutouts, shading and geometry. No displacement of
 * the calibrated mesh or animation driven by frame rate.
 */
import settings from "../../data/balance/nature-detail.json";
import optics from "../../data/balance/wet-optics.json";
import { detailTile } from "./natureTile";

// Many glTFs have a single repeated name with numbered suffixes, e.g.
// Shanghai's lake is advert_side_a_19. A substring search would shade signs.
const surfaces = new Map(Object.entries(settings.surfaces).map(([id, kinds]) => {
  const names = new Map();
  for (const [kind, materials] of Object.entries(kinds)) {
    for (const name of materials) names.set(name, kind);
  }
  return [id, names];
}));

export const natureKind = (name, id) => surfaces.get(id)?.get(name) || null;

const { ground, foliage, water } = settings;
const waterF0 = ((optics.waterIOR - 1) / (optics.waterIOR + 1)) ** 2;
const decimal = (n) => Number.isInteger(n) ? `${n}.0` : String(n);

const vertex = /* glsl */ `
vec4 ocNatPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  ocNatPosition = instanceMatrix * ocNatPosition;
#endif
vOcNature = (modelMatrix * ocNatPosition).xyz;
`;

const declarations = /* glsl */ `
varying vec3 vOcNature;
uniform sampler2D ocNatTile;
uniform float ocNatTime;
uniform float ocNatWet;
`;

// Mipmaps resolve fibres close up and leave only field-scale variation at distance.
// The two rotations separate the repeat periods of the large and fine patterns.
const groundDetail = (kind, quality) => /* glsl */ `
vec2 ocNatGround = vOcNature.xz;
mat2 ocNatTurn = mat2(0.8, 0.6, -0.6, 0.8);
vec2 ocNatField = ocNatTurn * ocNatGround;
vec4 ocNatPatch = texture2D(ocNatTile, ocNatField / ${decimal(ground.patchM)}) - 0.5;
float ocNatLight = ocNatPatch.g * ${decimal(ground.patchContrast)};
vec2 ocNatSlope = vec2(0.0);
${quality === "low" ? "" : `
vec4 ocNatTuft = texture2D(ocNatTile, ocNatGround / ${decimal(ground.tuftM)}) - 0.5;
ocNatLight += ocNatTuft.g * ${decimal(ground.patchContrast)};
ocNatSlope = ocNatTuft.ba;
`}
${kind === "soil" ? "" : `
float ocNatStripe = ocNatField.x / ${decimal(ground.mowingWidthM)};
float ocNatStripeFade = 1.0 - smoothstep(0.2, 0.8, fwidth(ocNatStripe));
ocNatLight += ocNatStripeFade * ${decimal(ground.mowingContrast)} * sin(PI * (ocNatStripe + ocNatPatch.g));
`}
${quality === "high" ? `
vec4 ocNatFibre = texture2D(ocNatTile, ocNatField / ${decimal(ground.bladeM)}) - 0.5;
ocNatLight += ocNatFibre.r * ${decimal(ground.fibreContrast)};
ocNatSlope += ocNatFibre.ba * ocNatTurn;
` : ""}
float ocNatMask = smoothstep(0.42, 0.85, (normal * mat3(viewMatrix)).y);
${kind === "mixed" ? `
// On satellite atlases restrict the grass treatment to green ground.
vec3 ocNatBase = diffuseColor.rgb;
float ocNatGreen = ocNatBase.g - max(ocNatBase.b, ocNatBase.r);
ocNatMask *= smoothstep(0.04, 0.22, ocNatGreen / max(0.001, ocNatBase.g));
` : ""}
diffuseColor.rgb *= 1.0 + ocNatLight * ocNatMask;
float ocNatMatte = mix(${decimal(ground.dryRoughness)}, ${decimal(ground.wetRoughness)}, ocNatWet);
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, ocNatMatte), ocNatMask);
metalnessFactor *= 1.0 - ocNatMask;
${quality === "low" ? "" : `
ocNatSlope *= ocNatMask * ${decimal(ground.slope)};
normal = normalize(normal + mat3(viewMatrix) * vec3(ocNatSlope.x, 0.0, ocNatSlope.y));
`}
`;

// Project vertically too, so crossed cards have variation up the whole crown.
// Ripple the lit leaf facets in gusts while keeping the tree silhouette rooted.
const foliageDetail = (quality) => /* glsl */ `
vec2 ocNatTree = vec2(dot(vOcNature.xz, vec2(0.8, 0.6)), vOcNature.y);
vec4 ocNatCrown = texture2D(ocNatTile, ocNatTree / ${decimal(foliage.crownM)}) - 0.5;
float ocNatLight = ocNatCrown.g * ${decimal(foliage.contrast)};
${quality === "low" ? "" : `
float ocNatPhase = PI2 * ${decimal(foliage.swayHz)} * ocNatTime;
float ocNatGust = sin(ocNatPhase + ocNatTree.x + ocNatCrown.g * PI);
vec4 ocNatLeaf = texture2D(ocNatTile, ocNatTree / ${decimal(foliage.leafM)}) - 0.5;
ocNatLight += ocNatLeaf.g * ${decimal(foliage.contrast)} + ocNatLeaf.r * ocNatGust * ${decimal(foliage.flutter)};
vec3 ocNatFacet = vec3(ocNatLeaf.b, ocNatLeaf.a, ocNatCrown.b * ocNatGust);
normal = normalize(normal + mat3(viewMatrix) * ocNatFacet * ${decimal(foliage.slope)});
`}
diffuseColor.rgb *= 1.0 + ocNatLight;
roughnessFactor = mix(${decimal(foliage.dryRoughness)}, ${decimal(foliage.wetRoughness)}, ocNatWet);
metalnessFactor = 0.0;
`;

// Transport each slope in its sampling frame and rotate it back to world space.
// Broaden the specular lobe when the camera cannot resolve individual waves.
const waterDetail = (quality) => /* glsl */ `
vec2 ocNatLake = vOcNature.xz;
vec2 ocNatFlow = vec2(0.8, 0.6) * ocNatTime;
vec2 ocNatSwell = (ocNatLake - ocNatFlow * ${decimal(water.swellMps)}) / ${decimal(water.swellM)};
vec4 ocNatWave = texture2D(ocNatTile, ocNatSwell) - 0.5;
vec2 ocNatSlope = ocNatWave.ba;
${quality === "low" ? "" : `
mat2 ocNatTurn = mat2(0.6, -0.8, 0.8, 0.6);
vec2 ocNatChop = (ocNatTurn * ocNatLake - ocNatFlow * ${decimal(water.chopMps)}) / ${decimal(water.chopM)};
ocNatSlope += (texture2D(ocNatTile, ocNatChop).ba - 0.5) * ocNatTurn;
`}
${quality === "high" ? `
vec2 ocNatRipple = (ocNatLake.yx + ocNatFlow * ${decimal(water.rippleMps)}) / ${decimal(water.rippleM)};
ocNatSlope += (texture2D(ocNatTile, ocNatRipple).ab - 0.5) * (0.5 + ocNatWet);
` : ""}
ocNatSlope *= ${decimal(water.slope)} * (1.0 + ocNatWet);
normal = normalize(normal + mat3(viewMatrix) * vec3(ocNatSlope.x, 0.0, ocNatSlope.y));
float ocNatFar = smoothstep(0.05, 0.8, length(fwidth(ocNatLake)));
roughnessFactor = mix(${decimal(water.calmRoughness)}, ${decimal(water.stormRoughness)}, ocNatWet)
                + ocNatFar * ${decimal(water.unresolvedRoughness)};
metalnessFactor = 0.0;
float ocNatGrazing = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0);
diffuseColor.rgb *= (1.0 + 0.14 * ocNatWave.g) * (1.0 - ocNatGrazing);
`;

const detailFor = (kind, quality) => {
  if (kind === "water") return waterDetail(quality);
  if (kind === "foliage") return foliageDetail(quality);
  return groundDetail(kind, quality);
};

export const applyNatureDetail = (material, kind, context) => {
  if (!kind || !material?.isMeshStandardMaterial || material.userData.ocNature) return;
  const { quality, time, wetness } = context;
  const tile = detailTile(material, context);
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.userData.ocNature = kind;
  material.customProgramCacheKey = () => `${key}|ocNature:${kind}:${quality}`;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.ocNatTile = { value: tile };
    shader.uniforms.ocNatTime = time;
    shader.uniforms.ocNatWet = wetness;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOcNature;")
      .replace("#include <project_vertex>", `#include <project_vertex>\n${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${declarations}`)
      .replace("#include <clearcoat_normal_fragment_begin>", `${detailFor(kind, quality)}\n#include <clearcoat_normal_fragment_begin>`);
    if (kind === "water") {
      // Some source maps suppress specular entirely. Use the same dielectric as the live film.
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
material.specularColor = vec3(${decimal(waterF0)});
material.specularF90 = 1.0;`);
    }
  };
  material.needsUpdate = true;
};
