/** RF-3D-02/03/04, RNF-02/03/05, SRS §7.2.
 * Finishes for vertical faces already built by architecture.py and the
 * Atlas landmarks. Joint spacing, wear and reflection are visual estimates.
 * The noise and slope channels are shared with the circuit's own foliage.
 */
import { detailTile } from "../circuitDetail/natureTile";
import { facadeMetrics } from "./facadeMetrics";

const finishes = new Map([
  ["atlas-landmark-masonry", 0], ["atlas-masonry", 8],
  ["atlas-landmark-enamel", 1], ["atlas-landmark-curtain-wall", 2],
  ["atlas-landmark-steel", 3], ["atlas-clapboard", 4],
  ["atlas-facades", 5], ["atlas-windows", 6], ["atlas-pit-bays", 7],
]);

const varyings = /* glsl */ `
varying vec4 vOcPanel;
varying vec2 vOcPanelOrigin;
`;

const declarations = /* glsl */ `
uniform int ocPanelFinish;
uniform sampler2D ocPanelTile;
uniform float ocPanelWet;

// Filter the physical width of a reveal over the projected pixel. Stop
// repeating a detail before its pitch becomes unresolved in a long TV shot.
float ocPanelLine(float d, float width, float footprint) {
  return saturate((.5 * (width + footprint) - abs(d)) / footprint)
      * min(1., width / footprint);
}

float ocPanelSeam(float s, float pitch, float width, float footprint) {
  float distanceM = (fract(s / pitch + .5) - .5) * pitch;
  return ocPanelLine(distanceM, width, footprint)
      * (1. - smoothstep(.21, .53, footprint / pitch));
}
`;

const vertex = /* glsl */ `
vOcPanel = ocPanel;
vOcPanelOrigin = vec2(dot(position.xz, normal.xz), position.y - ocPanel.y);
`;

const detail = /* glsl */ `
float ocGlazing = 0.;
if (vOcPanel.z > .02) {
  vec2 p = vOcPanel.xy, sizeM = vOcPanel.zw;
  vec2 pixel = max(fwidth(p), vec2(.001));
  vec2 edge = min(p, sizeM - p);
  float head = sizeM.y - p.y;
  vec2 seed = vOcPanelOrigin * vec2(.31, .19);
  vec4 streak = texture2D(ocPanelTile, p * vec2(.42,.057) + seed) - .5;
  vec4 grain = texture2D(ocPanelTile, p * vec2(1.02,1.24) + seed.yx) - .5;
  float under = 1. - smoothstep(0., min(sizeM.y * .45, .54), head);
  float base = 1. - smoothstep(0., min(sizeM.y * .44, .7), p.y);
  float corner = 1. - smoothstep(0., min(sizeM.x * .32, .24), edge.x);
  float light = .975 + .12 * streak.g + .09 * grain.g;
  vec2 slope = .075 * grain.ba;
  float wet = saturate(ocPanelWet);

  if (ocPanelFinish == 0 || ocPanelFinish == 8) {
    // At a shallow viewing angle the exposed returns of the garage
    // piers can occupy nearly all of the lower storey. pitblock.py builds
    // these 2.52 m deep, with a projecting slab above the recess.
    bool pier = ocPanelFinish == 0 && abs(sizeM.x - 2.52) < .02 && sizeM.y > 3.1;
    float foot = 1. - smoothstep(.49, 1.4, p.y + streak.g * .23);
    light *= (1. - .42 * under) * (1. - .39 * foot);
    light += .26 * streak.g + .2 * grain.g;
    if (pier) {
      float recess = smoothstep(.012, .244, edge.x);
      light *= 1. - .75 * recess;
      diffuseColor.rgb *= mix(vec3(1.), vec3(.73,.83,.94), recess);
      light += .12 * ocPanelLine(edge.x - .009, .014, pixel.x);
      light -= .13 * ocPanelLine(edge.x - .072, .011, pixel.x);
    }
    light *= 1. - .25 * ocPanelSeam(head, 1.22, .014, pixel.y)
                - .21 * ocPanelSeam(p.x, 2.44, .015, pixel.x);
    slope += .19 * grain.ba;
  } else if (ocPanelFinish == 1 || ocPanelFinish == 3) {
    // Short returns and steel mullions have a narrow painted lip. On the
    // long fascias use folded sheets with a recessed drip edge underneath.
    light *= 1. - .34 * under - .17 * base;
    if (sizeM.x < .33) {
      light *= .37 + .57 * smoothstep(.0, sizeM.x * .79, p.x);
      light *= 1. - .45 * under - .27 * base;
      light += .14 * ocPanelLine(edge.x - .006, .012, pixel.x);
      slope.x += .23 * (.5 - p.x / sizeM.x);
    } else if (max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) < .024) {
      // Service recesses and unlit panels have no shutter slats.
      light *= 1. - .48 * corner - .24 * under;
    } else if (sizeM.x > 2.45 && sizeM.x < 11.6 && sizeM.y > .72 && sizeM.y < 5.65) {
      // Folded sheet between uprights. Keep the tracks in shadow and
      // place the final seal against the bottom edge of the moving sheet.
      float pitch = ocPanelFinish == 3 ? .157 : .089;
      float cycle = p.y / pitch;
      float resolve = 1. - smoothstep(.16, .55, pixel.y / pitch);
      float fold = cos(PI2 * cycle) * resolve;
      light += .077 * fold - .19 * ocPanelSeam(p.y, pitch, .008, pixel.y);
      light *= (1. - .47 * corner) * (1. - .39 * under);
      light *= 1. - .65 * ocPanelLine(edge.x - .042, .036, pixel.x)
                  - .68 * ocPanelLine(p.y - .064, .045, pixel.y);
      slope.y += .16 * sin(PI2 * cycle) * resolve;
    } else {
      float pitch = sizeM.x / max(1., floor(sizeM.x / 2.4 + .5));
      float joint = ocPanelSeam(p.x, pitch, .021, pixel.x);
      float lip = ocPanelLine(p.y - .062, .024, pixel.y);
      light *= 1. - .34 * joint - .37 * lip;
      light += .025 * cos(PI2 * p.y / .23) * (1. - smoothstep(.048, .11, pixel.y));
    }
  } else {
    // Preserve every source window, blind, roller and shutter opening.
    // The blue-neutral glass texels in frontage.py differ from the
    // surrounding trim. The landmark glass batch has no texture.
    ocGlazing = ocPanelFinish == 2 ? 1. : 0.;
    #ifdef USE_MAP
      if (ocPanelFinish != 5) {
        ocGlazing = smoothstep(.19, .45, (diffuseColor.b - diffuseColor.r)
            / max(.016, diffuseColor.b)) * smoothstep(.012, .043, diffuseColor.g);
      }
    #endif
    light *= (1. - .30 * under - .19 * base) * (1. - .23 * corner);
    #ifdef USE_MAP
      if (ocPanelFinish == 4 || ocPanelFinish == 6) {
        // The GLB repeats either two low-rise windows or eight sections
        // of a storey. Keep recess shadows registered to the authored UVs.
        bool low = ocPanelFinish == 4;
        vec2 modules = vMapUv * (low ? vec2(2., 1.) : vec2(8., 4.));
        vec2 st = fract(modules);
        float row = floor(modules.y);
        float pad = low ? .328 : (row == 2. ? .18 : .042);
        float lintel = low ? .23 : (row == 1. ? .02 : (row == 2. ? .195 : .14));
        float depth = min(st.x - pad, st.y - lintel);
        float contact = 1. - smoothstep(.0, .11, depth);
        float ripple = sin(floor(modules.x) * 7.13 + row * 1.75 + seed.x);
        float fade = 1. - smoothstep(.12, .43, fwidth(modules.x));
        light *= 1. + (.11 * ripple - .46 * contact) * ocGlazing * fade;
        float lengthM = low ? .242 : .093;
        light -= .095 * (1. - ocGlazing) * ocPanelSeam(p.y, lengthM, .011, pixel.y);
      }
    #endif
    if (ocPanelFinish == 5 || ocPanelFinish == 7) {
      float pitch = ocPanelFinish == 5 ? .226 : .127;
      float axis = ocPanelFinish == 5 ? p.x : p.y;
      float footprint = ocPanelFinish == 5 ? pixel.x : pixel.y;
      float roll = sin(PI2 * axis / pitch) * (1. - smoothstep(.16, .52, footprint / pitch));
      slope += (ocPanelFinish == 5 ? vec2(roll,0.) : vec2(0.,roll)) * .2;
    }
  }

  vec3 up = mat3(viewMatrix)[1];
  vec3 lateral = cross(up, normal);
  normal = normalize(normal + (lateral * slope.x + up * slope.y) * (1. - .91 * ocGlazing));
  if (ocGlazing > 0.) {
    // Sky and ground response on top of the scene's existing environment
    // reflection. Use a reflected ray so highlights move with the viewer.
    vec3 ray = reflect(-normalize(vViewPosition), normal) * mat3(viewMatrix);
    float sky = smoothstep(-.045, .12, ray.y + .036 * streak.g);
    float fresnel = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
    vec3 skyColour = mix(vec3(.024,.033,.042), vec3(.21,.31,.38), sky);
    float sheen = .37 + .41 * fresnel + .13 * wet;
    diffuseColor.rgb = mix(diffuseColor.rgb, skyColour, sheen * ocGlazing);
    light *= 1. - (.34 * under + .18 * base) * ocGlazing;
    roughnessFactor = mix(roughnessFactor, .235 + .048 * streak.g, ocGlazing);
    metalnessFactor = mix(metalnessFactor, .32, ocGlazing);
  }
  roughnessFactor = max(.13, roughnessFactor - wet * .11);
  diffuseColor.rgb *= clamp(light, .09, 1.24) * (1. - wet * .10 * (1. - ocGlazing));
}
`;

export function applyFacadeDetail(mesh, context) {
  const finish = finishes.get(mesh.name);
  const mat = mesh.material;
  if (finish === undefined || !mat?.isMeshStandardMaterial || mesh.isInstancedMesh ||
      mat.userData.ocFacade || mesh.geometry.getAttribute("ocPanel")) return;
  const panel = facadeMetrics(mesh.geometry);
  if (!panel) return;
  mesh.geometry.setAttribute("ocPanel", panel);
  const tile = detailTile(mat, context);
  const previous = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.userData.ocFacade = true;
  mat.customProgramCacheKey = () => key + "|atlas-facade-v1";
  mat.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.ocPanelFinish = { value: finish };
    shader.uniforms.ocPanelTile = { value: tile };
    shader.uniforms.ocPanelWet = context.wetness;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 ocPanel;\n" + varyings)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + vertex);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + varyings + declarations)
      .replace("#include <clearcoat_normal_fragment_begin>", detail + "\n#include <clearcoat_normal_fragment_begin>");
  };
  mat.needsUpdate = true;
}
