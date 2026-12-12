/**
 * RF-3D-02/04, RF-SIM-11. The generated track has a repeating road map
 * and plain concrete. At grazing angles a wet clear coat magnifies both.
 * Keep aggregate, expansion joints and wires in track metres, using the
 * same mipmapped stone as the calibrated surfaces.
 */
import { roadGrainFor } from "../circuitDetail/roadGrain";
import NIGHT from "../../data/balance/floodlights.json";

const S = NIGHT.surface;
const grainFor = role => ["asphalt", "paint", "wall", "terrain"].includes(role);

const base = /* glsl */ `
  vec2 groundUV = vOcNightWorld.xz;
  vec4 chips = texture2D(ocNightStone, groundUV / 2.8);
  vec4 patches = texture2D(ocNightStone, mat2(0.8,0.6,-0.6,0.8) * groundUV / 25.0);
  float tooth = chips.b - 0.5;
  float tone = 1.0 + 0.62 * tooth + 0.32 * (patches.b - 0.5);
`;

const pavement = /* glsl */ `
  // Two polished strips follow the driven line. The paint and the rubber
  // remain under the water layer when the rain shader joins mid-session.
  float lane = abs(vOcLane + 0.09 * (patches.a - 0.5));
  float path = abs(lane - 0.82);
  float tyres = (1.0 - smoothstep(0.12,0.55 + fwidth(lane),path)) * (0.72 + 0.28 * patches.a);
  float rubber = 0.105 * (1.0 - smoothstep(0.2,2.1,lane)) + 0.14 * tyres;
  vec3 aggregate = vec3(0.071,0.074,0.080) * max(0.24, tone - rubber);
  diffuseColor.rgb *= aggregate;
`;

const wall = /* glsl */ `
  vec2 wallUV = vUv;
  vec4 grit = texture2D(ocNightStone, wallUV * vec2(2.4,0.72));
  float seam = abs(fract(wallUV.x + 0.5) - 0.5);
  float fw = max(0.001, fwidth(wallUV.x));
  float joint = 1.0 - smoothstep(0.003-fw,0.003+fw,seam);
  float dirt = exp(-7.0 * max(0.0,wallUV.y));
  float cap = smoothstep(0.94,1.0,wallUV.y);
  float panel = fract(17.37 * fract(floor(wallUV.x) * 0.618));
  diffuseColor.rgb *= mix(1.0, ${S.wallGain}, ocBankLevel.w) * (0.86 + 0.2 * panel + 0.33 * (grit.b-0.5))
    * (1.0 - 0.62 * dirt - 0.38 * joint * (1.0-smoothstep(0.02,0.12,fw)) + 0.3 * cap);
`;

// Fine wire disappears into its pixel coverage at distance. Keep the steel
// posts and top rail readable even against the glow of a hotel facade.
const fence = /* glsl */ `
  vec2 grid = vec2(vMapUv.x, vMapUv.y * 0.8);
  vec2 mesh = vec2(grid.x + grid.y, grid.x - grid.y) * 21.0;
  vec2 fw = max(fwidth(mesh), vec2(0.01));
  vec2 wire = 1.0 - smoothstep(vec2(0.022) - fw, vec2(0.022) + fw, abs(fract(mesh) - 0.5));
  wire = mix(wire, vec2(0.044), smoothstep(vec2(0.1), vec2(0.5), fw));
  float post = abs(fract(grid.x + 0.5) - 0.5);
  float rail = min(0.8 - grid.y, grid.y);
  float span = min(post, rail);
  float w = min(0.04, max(0.001, fwidth(span)));
  float steel = 1.0 - smoothstep(0.009-w,0.009+w,span);
  diffuseColor = vec4(vec3(0.12,0.142,0.16) * (1.0 + 0.42 * steel), max(steel,max(wire.x,wire.y)));
`;

export function prepareReceiver(material) {
  const role = material.userData.nightSurface;
  if (!role) return null;
  const grain = grainFor(role) ? roadGrainFor(material) : null;
  // Geometry has a UV channel, including the untextured concrete.
  if (role === "wall") material.defines = { ...material.defines, USE_UV: "" };
  if (role === "asphalt") material.map = null;
  return shader => {
    const asphalt = role === "asphalt";
    const declarations = grain ? "uniform sampler2D ocNightStone;\n" : "";
    if (grain) shader.uniforms.ocNightStone = { value: grain };
    if (asphalt) {
      const attrib = material.userData.ocWet ? "" : "attribute float aOcLat; attribute float aOcLine;\n";
      shader.vertexShader = attrib + "varying float vOcLane;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\n vOcLane = aOcLat - aOcLine;");
      shader.fragmentShader = "varying float vOcLane;\n" + shader.fragmentShader;
    }
    const detail = {
      terrain: base + `diffuseColor.rgb *= mix(1.0, tone * ${S.sandGain}, ocBankLevel.w);`,
      hills: `diffuseColor.rgb *= mix(1.0, ${S.hillGain}, ocBankLevel.w);`,
      paint: base + `diffuseColor.rgb *= mix(1.0, tone * ${S.paintGain}, ocBankLevel.w);`,
      asphalt: base + pavement,
      wall,
      fence,
    }[role];
    if (!detail) return;
    const map = "#include <map_fragment>";
    shader.fragmentShader = declarations + shader.fragmentShader.replace(map, role === "fence" ? detail : detail + "\n" + map);
    if (asphalt) {
      shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", `
        #include <normal_fragment_maps>
        vec2 grit = (chips.rg - 0.5) * mix(0.080,0.015,ocBankWet);
        normal = normalize(normal + mat3(viewMatrix) * vec3(grit.x,0.0,grit.y));
      `);
    }
  };
}
