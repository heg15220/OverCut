/** RF-3D-02/03/04, RNF-02/03/04/05, SRS §7.2.
 * Lighting for the Atlas instanced tree prototypes only. The detailed
 * sprays and their baked azimuths occupy the two halves of one KTX2.
 * Deform only the distant colour pass. CPU bounds and light-space depth
 * passes still see the four intersecting projections from the asset.
 */
import * as THREE from "three";

const varyings = /* glsl */ `
varying vec4 vOcCrownMix;
varying vec2 vOcCrownTop;
`;

const declarations = /* glsl */ `
uniform vec3 ocCrownHalf;
uniform vec3 ocCrownOrigin;

// Each pair of opposite azimuths shares an image, mirrored for its back.
vec2 ocCrownTile(float turn, vec2 st) {
  float view = mod(turn, 6.0);
  float tile = mod(view, 3.0);
  st.x = mix(st.x, 1.0 - st.x, step(3.0, view));
  return (vec2(2.0 + mod(tile, 2.0), floor(tile * 0.5)) + st) * vec2(.25, .5);
}
`;

const orient = /* glsl */ `
vOcCrownMix = vec4(0., 0., 0., -1.);
vOcCrownTop = vec2(0.);
#if defined(USE_INSTANCING) && defined(USE_MAP) && !defined(FLAT_SHADED)
  // The detailed branch texture ends half a texel before the atlas seam.
  if (uv.x >= 0.5) {
    // The four original quads make four adjacent quadrants on a rounded
    // shell. Perspective follows the tree, not the centre of the viewport.
    vec2 patchXY = vec2(uv.x * 4.0 - 3.0, 1.0 - 2.0 * uv.y);
    mat4 objectWorld = modelMatrix * instanceMatrix;
    vec3 scale = max(vec3(1e-5), vec3(length(objectWorld[0].xyz),
        length(objectWorld[1].xyz), length(objectWorld[2].xyz)));
    mat3 axes = mat3(objectWorld[0].xyz / scale.x, objectWorld[1].xyz / scale.y,
                     objectWorld[2].xyz / scale.z);
    vec3 centre = (objectWorld * vec4(ocCrownOrigin, 1.)).xyz;
    vec3 eye = normalize(cameraPosition - centre) * axes;
    vec3 side = vec3(eye.z, 0., -eye.x);
    side = dot(side, side) < 1e-7 ? vec3(1., 0., 0.) : normalize(side);
    vec3 up = cross(eye, side);
    // sprayBake leaves a six-pixel gutter on each side of a 256px tile.
    vec3 radii = ocCrownHalf * scale * (256. / 244.);
    float width = length(radii * side);
    float height = length(radii * up);
    float depth = min(width, length(radii * eye));
    float dome = .78 - .37 * dot(patchXY, patchXY);
    transformed = ocCrownOrigin + (side * (patchXY.x * width) + up * (patchXY.y * height)
                              + eye * (depth * dome)) / scale;

    // Front-to-back curvature and a sky-facing leaf bias distribute the light
    // over the crown. Vertex normals are in view space in the standard shader.
    vec3 radial = side * patchXY.x + up * patchXY.y + eye * (.38 + .47 * dome);
    vNormal = mat3(viewMatrix) * (axes * radial + vec3(0., .62, 0.));

    float turn = atan(side.z, side.x) * (3.0 / PI);
    float stage = floor(turn);
    vec2 st = vec2(.5) + patchXY * vec2(.5, -.5);
    vMapUv = ocCrownTile(stage, st);
    // A tall spruce still shows its sides from a high camera. Blend by
    // apparent aspect ratio to avoid a swollen, oval overhead projection.
    float aspect = max(1., radii.y / max(.001, .5 * (radii.x + radii.z)));
    float incline = abs(eye.y) / length(vec3(eye.xz * aspect, eye.y));
    float topMix = smoothstep(.34, .89, incline);
    vOcCrownMix = vec4(ocCrownTile(stage + 1., st),
                       smoothstep(.07, .93, fract(turn)), topMix);
    // Rotate the overhead image in the original instance basis. At the
    // zenith this cancels azimuth changes and prevents a spinning treetop.
    vec2 across = vec2(side.x, side.z);
    vec2 rotated = across * patchXY.x + vec2(across.y, -across.x) * patchXY.y * sign(eye.y);
    vOcCrownTop = vec2(.875, .75) + rotated * vec2(.125, .25);
    #ifdef USE_COLOR
      vColor.rgb *= .90 + .15 * radial.y;
    #endif
  } else {
    // Close sprays fold over each other. Share the envelope normal across
    // adjacent folds but retain each branch's roll and individual facets.
    vec3 offset = (position - ocCrownOrigin) / max(ocCrownHalf, vec3(.001));
    // Crown diameter and height are measured separately. Ignore the
    // instance stretch here so wide trees still receive skylight.
    mat3 basis = mat3(instanceMatrix);
    vec3 horizontal = (basis[0] * offset.x + basis[2] * offset.z) / max(.001, length(basis[0]));
    vec3 vertical = basis[1] / max(.001, length(basis[1]));
    vec3 outward = mat3(modelViewMatrix) * (horizontal + vertical * (.44 + .34 * offset.y));
    vNormal = mix(vNormal, normalize(outward), .6);
  }
#endif
`;

const blend = /* glsl */ `
vec4 ocCrownBlend(vec4 a, vec4 b, float t) {
  // Transparent gutters are padded for mip filtering. Mix the contributing
  // leaves only, so empty texels cannot paint a pale fringe over the edge.
  float alpha = mix(a.a, b.a, t);
  return vec4(mix(a.rgb * a.a, b.rgb * b.a, t) / max(alpha, .001), alpha);
}
`;

const albedo = /* glsl */ `
#ifdef USE_MAP
  vec4 leaf = texture2D(map, vMapUv);
  if (vOcCrownMix.w >= 0.) {
    leaf = ocCrownBlend(leaf, texture2D(map, vOcCrownMix.xy), vOcCrownMix.z);
    if (vOcCrownMix.w > 0.) {
      vec2 topUV = clamp(vOcCrownTop, vec2(.752, .504), vec2(.998, .996));
      leaf = ocCrownBlend(leaf, texture2D(map, topUV), vOcCrownMix.w);
    }
  } else {
    // Fine leaves can reach the edge of a spray's UV tile. Taper their
    // coverage around the leader instead of exposing a square tip up close.
    float lateral = abs(vMapUv.x * 4. - 1.);
    float taper = min(1., .07 + 4.2 * vMapUv.y);
    float margin = taper - lateral + .18 * (leaf.g - .5);
    leaf.a *= smoothstep(.005, .15, margin);
  }
  diffuseColor *= leaf;
#endif
`;

const normals = /* glsl */ `
// These normals describe leaf clusters, not the two faces of a sheet.
// Flipping them on back faces turns half the canopy away from the sky.
#if defined(DOUBLE_SIDED) && !defined(FLAT_SHADED)
  normal *= faceDirection;
  nonPerturbedNormal = normal;
#endif
`;

const scattering = /* glsl */ `
// A small two-sided diffuse term for light transmitted through leaves.
// It follows the real main light, with no emissive floor at night.
#if NUM_DIR_LIGHTS > 0
  float through = saturate(-dot(normal, directionalLights[0].direction));
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color *
      vec3(.14, .20, .09) * through * RECIPROCAL_PI;
#endif
`;

const gloss = /* glsl */ `
// Each facet stands for many independently tilted leaves. Limit the
// coherent grazing reflection while keeping the wetness-dependent lobe.
material.specularF90 = mix(.38, .12, roughnessFactor);
material.specularColor *= .65;
`;

export function applyCanopyLighting(material, bounds) {
  if (!material?.isMeshStandardMaterial || !material.map || material.userData.ocCanopyLighting) return;
  const radius = bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
  const centre = bounds.getCenter(new THREE.Vector3());
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.userData.ocCanopyLighting = true;
  material.alphaToCoverage = true;
  material.customProgramCacheKey = () => key + "|atlas-crown-shell-v1";
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.ocCrownHalf = { value: radius };
    shader.uniforms.ocCrownOrigin = { value: centre };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + varyings + declarations)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + orient);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + varyings + blend)
      .replace("#include <map_fragment>", albedo)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + normals)
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n" + gloss)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + scattering);
  };
  material.needsUpdate = true;
}
