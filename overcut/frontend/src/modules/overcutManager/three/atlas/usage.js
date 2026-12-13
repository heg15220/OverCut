/** RF-3D-03/04, RF-SIM-10/11, RNF-02/07. Optical wear in lane metres.
 * The racing line, sector, lap and water are already interpolated by the
 * survey film. Reuse the grain texture sampled by the road finish.
 */
import * as THREE from "three";
import detail from "../../data/balance/road-detail.json";

const { rubber } = detail;
const wear = /* glsl */ `
  // Both wheel paths spread out in bends. Resolve a narrow tyre groove
  // only when it is larger than a pixel. Flakes accumulate off the line.
  float atPress = smoothstep(0.0015, 0.014, abs(vAtBend));
  float atLine = vOcLat - vOcLine;
  float atFilter = max(0.001, fwidth(atLine));
  float atSide = abs(atLine + 0.24 * ocRoadMottle);
  float atTyre = abs(atSide - ${rubber.halfTrackM});
  float atPath = (1.0 - smoothstep(0.04, ${rubber.bandWidthM} + atFilter, atTyre))
                * min(1.0, ${rubber.bandWidthM} / atFilter);
  float atSweep = 1.0 - smoothstep(0.15, ${rubber.spreadM} + atPress * 0.9, atSide);
  float atRubber = (0.32 + atPress * 0.62) * (0.69 * atSweep + 0.59 * atPath)
                  * (0.80 + 0.32 * ocRoadWear);
  float atLoose = smoothstep(1.7, 3.8, atSide) * smoothstep(0.54, 0.87, ocRoadCoarse.a);
  float atChunks = atLoose * smoothstep(0.55, 0.86, ocRoadStone.b);
  #ifdef AT_DIRT
    // Brushed, compacted clay with friable ridges outside the groove.
    float atRidge = 1.0 - smoothstep(0.0, 0.12 + atFilter, abs(atTyre - 0.26));
    atRidge *= min(1.0, 0.12 / atFilter);
    diffuseColor.rgb *= 1.0 - 0.24 * atRubber - 0.18 * atPath - 0.18 * atChunks +
      0.10 * atRidge + 0.24 * ocRoadMottle;
  #else
    // Launch rubber follows the staggered *curved* grid and its local
    // cross slope. It cannot turn into a second road across a short oval.
    float atAlong = (vOcLap - step(0.05, vOcLap)) * atGrid.x;
    float atRow = clamp(floor(0.5 + (atGrid.y - atAlong) / atGrid.z), 0.0, atGrid.w);
    float atRear = atAlong - (atGrid.y - atRow * atGrid.z);
    float atWheel = abs(abs(vOcLat - mix(atColumns.x, atColumns.y, mod(atRow, 2.0))) - ${rubber.halfTrackM});
    float atLaunch = (1.0 - smoothstep(0.065, 0.24 + atFilter, atWheel + 0.06 * ocRoadMottle))
        * smoothstep(-2.2, -1.35, atRear) * (1.0 - smoothstep(-0.2, 3.6, atRear)) * min(1.0, 0.25 / atFilter);
    diffuseColor.rgb *= 1.0 - ${rubber.deposit} * atRubber - 0.51 * atChunks * atPress
      - atLaunch * (0.27 + 0.25 * ocRoadMottle);
  #endif
`;

export function applyUsage(mat, kind, circuit, grid, slots) {
  const prior = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  const dirt = kind === "dirt";
  mat.customProgramCacheKey = () => key + "|atlas-usage:" + kind;
  mat.onBeforeCompile = (shader, renderer) => {
    prior.call(mat, shader, renderer);
    shader.uniforms.atGrid = { value: new THREE.Vector4(circuit.length, grid.poleM, grid.pitchM, Math.max(0, slots - 1)) };
    shader.uniforms.atColumns = { value: new THREE.Vector2(...grid.columns) };
    const common = "#include <common>\nvarying float vAtBend;\n";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", common + "attribute float aAtBend;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAtBend = aAtBend;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", common + (dirt ? "#define AT_DIRT\n" : "") +
        "uniform vec4 atGrid;\nuniform vec2 atColumns;")
      .replace("#include <alphatest_fragment>", wear + "\n#include <alphatest_fragment>")
      .replace("#include <normal_fragment_begin>", `
        roughnessFactor = max(0.045, roughnessFactor - ${rubber.polish} * atRubber * (1.0 - ocDamp));
        #include <normal_fragment_begin>`);
  };
}
