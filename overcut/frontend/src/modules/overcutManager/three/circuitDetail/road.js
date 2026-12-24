/**
 * RF-3D-01/03/04, RNF-02/03/07, SRS §7.2. Finish the GLB in circuit metres.
 * The vertex positions, original liveries, albedo maps and calibrated spline
 * stay authoritative. Wear follows the very same lateral coordinate as rain.
 */
import * as THREE from "three";
import DETAIL from "../../data/balance/road-detail.json";
import { roadGrainFor } from "./roadGrain";
import { gridOf, gridSlotOf, positionAt } from "../../engine/trackData";
import raceSim from "../../data/balance/race-sim.json";

// Some exports name every material after an unrelated object. For example,
// ROAD1X_19 is gravel at Spa, and advert_side_a_22 is Shanghai's asphalt.
export const roadKind = (name, id) => {
  const table = DETAIL.materials[id];
  if (table) {
    for (const [kind, names] of Object.entries(table)) {
      if (names.includes(name)) return kind;
    }
    return null;
  }
  if (/^(asphalt|asph|tarmac|road)(?:[_. -]|$)/i.test(name)) return "asphalt";
  if (/^(kerbs?|curbs?|cordoli)(?:[_. -]|$)/i.test(name)) return "kerb";
  if (/^(whitelines?|white_line|track_paint)(?:[_. -]|$)/i.test(name)) return "paint";
  if (/^run[_-]?off(?:[_. -]|$)/i.test(name)) return "runoff";
  if (/^(gravel|sand)(?:[_. -]|$)/i.test(name)) return "gravel";
  return null;
};

const previewVertex = /* glsl */ `
  vec4 ocRoadPos = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    ocRoadPos = instanceMatrix * ocRoadPos;
  #endif
  vOcRoadXZ = (modelMatrix * ocRoadPos).xz;
`;

const roadHead = /* glsl */ `
uniform sampler2D ocRoadGrain;
uniform vec4 ocRoadProfile;
#ifdef OC_START_RUBBER
  uniform vec4 ocGridAxis;
  uniform vec4 ocGridShape;
#endif
#ifndef OC_ROAD_WET_MASK
  varying vec2 vOcRoadXZ;
#endif
`;

const roadColour = /* glsl */ `
#ifdef OC_ROAD_WET_MASK
  vec2 ocRoadXZ = vOcWorld.xz;
  float ocRoadWeight = smoothstep(0.42, 0.86, abs(vOcUp));
#else
  vec2 ocRoadXZ = vOcRoadXZ;
  float ocRoadWeight = 1.0;
#endif

// Trilinear mips remove sub-pixel shimmer, including the slope perturbation.
// Three unrelated scales break up repetition without extra map downloads.
vec4 ocRoadStone = texture2D(ocRoadGrain, ocRoadXZ / ocRoadProfile.x);
#ifdef OC_ROAD_LIGHT
  vec4 ocRoadCoarse = ocRoadStone;
#else
  vec4 ocRoadCoarse = texture2D(ocRoadGrain, mat2(0.8, 0.6, -0.6, 0.8) * ocRoadXZ / 19.7);
#endif
float ocRoadPore = ocRoadStone.b - 0.5;
float ocRoadMottle = ocRoadCoarse.b - 0.5;
float ocRoadWear = ocRoadCoarse.a;
#ifdef OC_ROAD_FINE
  vec4 ocRoadBase = texture2D(ocRoadGrain, mat2(0.28, -0.96, 0.96, 0.28) * ocRoadXZ / 167.0);
  ocRoadMottle += 0.5 * (ocRoadBase.b - 0.5);
  ocRoadWear = mix(ocRoadWear, ocRoadBase.a, 0.38);
#endif

float ocRoadTone = ocRoadPore * ocRoadProfile.z + 0.12 * ocRoadMottle;
float ocRoadRough = -0.12 * ocRoadPore + 0.10 * ocRoadMottle;
float ocRoadLift = ocRoadProfile.y;
#ifdef OC_ROAD_LINE
  // The R channel is a signed distance, premultiplied by coverage at edges.
  // Read the mask even in dry weather, when the wet shader skips its sample.
  vec2 ocRoadUV = (ocRoadXZ - ocwMin) / ocwSpan;
  vec4 ocRoadSample = texture2D(ocwMask, ocRoadUV);
  float ocRoadCoverage = smoothstep(0.35, 0.85, ocRoadSample.a);
  float ocRoadLat = (ocRoadSample.r * 255.0 / max(ocRoadSample.a, 0.01) - 128.0) * (ocwMaxD / 127.0);
  #ifdef OC_ROAD_MIXED
    ocRoadWeight *= ocRoadCoverage;
  #endif
  // The two polished tyre paths wander inside a wider rubbered-in corridor.
  float ocRoadOffset = abs(ocRoadLat + 0.26 * ocRoadMottle);
  float ocRoadBand = abs(ocRoadOffset - ${DETAIL.rubber.halfTrackM});
  float ocRoadFootprint = fwidth(ocRoadOffset);
  float ocRoadTrail = (1.0 - smoothstep(0.0, ${DETAIL.rubber.bandWidthM} + ocRoadFootprint, ocRoadBand))
    * (${DETAIL.rubber.bandWidthM} / (${DETAIL.rubber.bandWidthM} + ocRoadFootprint));
  float ocRoadLine = 1.0 - smoothstep(0.0, ${DETAIL.rubber.spreadM}, ocRoadOffset);
  float ocRoadRubber = ocRoadCoverage * (0.65 * ocRoadLine + 0.35 * ocRoadTrail) * (0.75 + 0.5 * ocRoadWear);
  ocRoadTone -= ${DETAIL.rubber.deposit} * ocRoadRubber;
  #ifdef OC_START_RUBBER
    // On the unpainted straight, worn launch marks sit under the two
    // columns, not on the fast line at the left edge of the road.
    vec2 ocGridDelta = ocRoadXZ - ocGridAxis.xy;
    float ocGridAlong = dot(ocGridDelta, ocGridAxis.zw);
    float ocGridSide = dot(ocGridDelta, vec2(-ocGridAxis.w, ocGridAxis.z));
    float ocGridRight = step(ocGridShape.z * 0.5, ocGridSide);
    float ocGridRow = ocGridAlong + ocGridRight * ocGridShape.x;
    float ocGridBack = ocGridShape.x * 2.0;
    float ocGridT = mod(ocGridRow + 3.0, ocGridBack) - 3.0;
    float ocGridWidth = abs(ocGridSide - ocGridShape.z * ocGridRight);
    float ocGridFade = smoothstep(-ocGridShape.y, -ocGridShape.y + 6.0, ocGridAlong)
                     * (1.0 - smoothstep(4.0, 14.0, ocGridAlong));
    float ocScuff = abs(ocGridWidth - ${DETAIL.rubber.halfTrackM} + ocRoadMottle * 0.09);
    float ocGridWear = (1.0 - smoothstep(0.055, 0.33, ocScuff))
                     * smoothstep(-2.2, -1.35, ocGridT) * (1.0 - smoothstep(-0.2, 6.2, ocGridT));
    ocRoadTone -= ocGridFade * ocRoadCoverage * (0.32 + ocRoadMottle * 0.35) * ocGridWear;
    // Anti-aliased box corners, slightly chipped along the front edge.
    float ocMarkX = ocGridT - ocGridShape.w;
    float ocEnd = max(abs(ocMarkX), ocGridWidth - 1.15);
    float ocWing = max(abs(ocGridWidth - 1.1), abs(ocMarkX + 0.43) - 0.43);
    float ocAA = clamp(0.5 * fwidth(ocGridAlong), 0.015, 0.45);
    float ocInk = (1.0 - smoothstep(0.06 - ocAA, 0.06 + ocAA, min(ocEnd, ocWing))) * min(1.0, 0.09 / ocAA);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78), ocRoadWeight * ocGridFade *
      ocRoadCoverage * ocInk * (0.78 + 0.28 * ocRoadMottle));
  #endif
  ocRoadRough -= ${DETAIL.rubber.polish} * ocRoadRubber;
  ocRoadLift *= 1.0 - 0.35 * ocRoadRubber;
  #ifdef OC_ROAD_FINE
    // Loose, irregular rubber fragments collect outside the swept corridor.
    float ocRoadLoose = smoothstep(1.7, 3.8, ocRoadOffset) * ocRoadCoverage;
    float ocRoadMarbles = smoothstep(0.72, 0.92, ocRoadCoarse.a) * smoothstep(0.68, 0.93, ocRoadStone.b);
    ocRoadTone -= 0.64 * ocRoadLoose * ocRoadMarbles;
  #endif
#endif
#ifdef OC_ROAD_ASPHALT
  // Keep the baked lighting, white grid paint and coloured markings. Relieve
  // chroma noise and oversized gravel in legacy diffuse maps on tarmac only.
  float ocLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float ocChroma = length(diffuseColor.rgb - vec3(ocLuma));
  float ocBinder = ocRoadWeight * (1.0 - smoothstep(0.22, 0.43, ocLuma))
    * (1.0 - smoothstep(0.045, 0.13, ocChroma)) * smoothstep(0.008, 0.044, ocLuma);
  vec3 ocNeutral = vec3(0.98, 0.995, 1.0) * (ocLuma * 0.72 + 0.032);
  diffuseColor.rgb = mix(diffuseColor.rgb, ocNeutral, 0.66 * ocBinder);
  #ifndef OC_ROAD_LIGHT
    // An intermediate aggregate between individual pores and repaired
    // patches. Reuse the mip chain at grazing angles and in chase views.
    float ocPixelM = length(fwidth(ocRoadXZ));
    float ocResolved = 1.0 - smoothstep(0.025, 0.19, ocPixelM);
    vec4 ocChip = texture2D(ocRoadGrain, mat2(0.6, -0.8, 0.8, 0.6) * ocRoadXZ / 3.17);
    float ocExposed = (ocChip.b - 0.5) * ocResolved;
    float ocPatch = smoothstep(0.27, 0.72, ocRoadWear) - 0.5;
    ocRoadTone += ocBinder * (0.25 * ocExposed + 0.095 * ocPatch);
    ocRoadRough += ocBinder * (0.08 * ocPatch - 0.12 * ocExposed);
    ocRoadStone.rg = mix(ocRoadStone.rg, ocChip.rg, 0.32 * ocBinder * ocResolved);
  #endif
#endif
#ifdef OC_ROAD_PAINT
  // Scuff the high spots of the painted ridges, keeping their original stripe pattern.
  float ocRoadChips = smoothstep(0.45, 0.8, ocRoadWear) * smoothstep(0.08, 0.38, -ocRoadPore);
  ocRoadTone -= 0.46 * ocRoadChips;
  ocRoadRough += 0.21 * ocRoadChips;
#endif
#ifdef OC_ROAD_GRAVEL
  ocRoadTone += 0.24 * ocRoadMottle - 0.24 * smoothstep(0.18, 0.48, -ocRoadPore);
#endif
#if defined(OC_ROAD_FINE) && (defined(OC_ROAD_KERB) || defined(OC_ROAD_APRON) || defined(OC_ROAD_GRAVEL))
  // Use the physical pixel footprint on the ground, also in oblique TV
  // views. Fine features disappear before they alias. No additional tile.
  float ocEdgeDetail = 1.0 - smoothstep(0.015, 0.135, length(fwidth(ocRoadXZ)));
  vec4 ocEdge = texture2D(ocRoadGrain, (ocRoadXZ + 0.012 * ocRoadCoarse.rg) / 0.52);
  float ocEdgeGrain = ocEdge.b - 0.5;
  #ifdef OC_ROAD_KERB
    // Exposed concrete shows through the coloured skin on scuffed blocks.
    float ocSpall = smoothstep(0.49, 0.82, ocRoadWear) *
                    smoothstep(0.15, 0.39, -ocEdgeGrain - 0.26 * ocRoadPore) * ocEdgeDetail;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.315, 0.29, 0.265), ocSpall * ocRoadWeight);
    ocRoadRough += 0.18 * ocSpall;
    ocRoadTone += 0.12 * ocEdgeGrain * ocEdgeDetail;
  #elif defined(OC_ROAD_APRON)
    // Loose rubber takes the sheen off the painted escape road.
    float ocPickup = smoothstep(0.60, 0.95, ocRoadCoarse.a) * smoothstep(0.79, 0.98, ocEdge.a);
    ocRoadTone -= ocEdgeDetail * ocPickup * 0.68;
    ocRoadRough += 0.08 * ocEdgeDetail * ocPickup;
  #else
    // Separate warm stone highlights from the fines in the gaps.
    ocRoadTone += ocEdgeDetail * (0.25 * ocEdgeGrain - 0.16 * smoothstep(0.23, 0.42, -ocEdgeGrain));
    ocRoadStone.rg = mix(ocRoadStone.rg, ocEdge.rg, 0.34 * ocEdgeDetail);
  #endif
#endif
diffuseColor.rgb *= 1.0 + ocRoadWeight * ocRoadTone;
`;

const roadNormal = /* glsl */ `
vec2 ocRoadSlope = (ocRoadStone.rg * 2.0 - 1.0) * ocRoadWeight * ocRoadLift;
normal = normalize(normal + mat3(viewMatrix) * vec3(ocRoadSlope.x, 0.0, ocRoadSlope.y));
`;

const targets = new WeakSet();

/** Install on an owned material clone, after worldWet when present. Its film
 * then smooths the aggregate normals and scales the new dry roughness. */
export function applyRoadDetail(material, kind, context = {}) {
  const mixed = kind === "mixed";
  const profile = DETAIL.surface[mixed ? "asphalt" : kind];
  const masked = Boolean(material?.userData?.ocWorldWet);
  if (!material?.isMeshStandardMaterial || !profile || (mixed && !masked) || targets.has(material)) return;
  targets.add(material);

  // Several exports zero out KHR_materials_specular. On a dedicated
  // dielectric surface that erases the entire dry roughness response.
  if (!mixed && material.isMeshPhysicalMaterial) {
    material.specularIntensity = Math.max(material.specularIntensity, DETAIL.minimumSpecular);
  }
  const grain = roadGrainFor(material);
  const props = new THREE.Vector4(profile.grainM, profile.relief, profile.contrast, profile.roughness);
  const features = [];
  if (kind === "asphalt" || mixed) features.push("OC_ROAD_ASPHALT");
  if (masked) features.push("OC_ROAD_WET_MASK");
  if (masked && (kind === "asphalt" || mixed)) features.push("OC_ROAD_LINE");
  const grid = context.id === "sepang-1" && context.circuit && kind === "asphalt" && masked
    ? gridOf(context.circuit) : null;
  if (grid?.source === "default" && grid.fromCentre) features.push("OC_START_RUBBER");
  if (mixed) features.push("OC_ROAD_MIXED");
  if (kind === "kerb" || kind === "paint") features.push("OC_ROAD_PAINT");
  if (kind === "kerb") features.push("OC_ROAD_KERB");
  if (kind === "runoff") features.push("OC_ROAD_APRON");
  if (kind === "gravel") features.push("OC_ROAD_GRAVEL");
  if (context.quality === "low") features.push("OC_ROAD_LIGHT");
  if (context.quality === "high") features.push("OC_ROAD_FINE");
  const defines = features.map((name) => `#define ${name}\n`).join("");
  const previous = material.onBeforeCompile;
  // Three's default key stringifies the current hook. Capture it before
  // replacing that hook so distinct previous shaders keep distinct programs.
  const key = `${material.customProgramCacheKey()}|road:${features.join(",")}`;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.ocRoadGrain = { value: grain };
    shader.uniforms.ocRoadProfile = { value: props };
    if (features.includes("OC_START_RUBBER")) {
      const slot = index => {
        const { P, lat } = gridSlotOf(context.circuit, index);
        return positionAt(context.circuit, P, lat);
      };
      const pole = slot(0);
      const back = slot(20);
      const axis = new THREE.Vector2(pole.x - back.x, pole.y - back.y).normalize();
      shader.uniforms.ocGridAxis = { value: new THREE.Vector4(pole.x, pole.y, axis.x, axis.y) };
      shader.uniforms.ocGridShape = {
        value: new THREE.Vector4(grid.pitchM, grid.pitchM * raceSim.grid.fitSlots, grid.columns[1] - grid.columns[0], raceSim.grid.carToFrontLineM),
      };
    }
    if (!masked) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vOcRoadXZ;")
        .replace("#include <project_vertex>", `#include <project_vertex>\n${previewVertex}`);
    }
    // Insert right after the original Three chunks and before worldWet's
    // coating. Albedo modulation preserves the map, alpha and vertex paint.
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${defines}${roadHead}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${roadColour}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float ocRoadDry = mix(ocRoadProfile.w, roughnessFactor, 0.16) + ocRoadRough;
        roughnessFactor = mix(roughnessFactor, clamp(ocRoadDry, 0.30, 1.0), ocRoadWeight);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - ocRoadWeight;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${roadNormal}`);
  };
  material.needsUpdate = true;
}
