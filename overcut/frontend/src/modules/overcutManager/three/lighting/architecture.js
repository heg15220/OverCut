/** RF-3D-03/04. Only the dedicated architectural and lamp batches
 * identified on these layouts. No changes to the GLB or shared textures.
 * In procedural cities the variation comes from each block's transform. */
import * as THREE from "three";
import NIGHT from "../../data/balance/floodlights.json";

export const landmarkFor = (id, material) => {
  const hints = NIGHT.landmarks[id];
  if (!hints || !material.name) return "";
  if (hints.corniche === material.name) return "corniche";
  if (hints.reflector === material.name) return "reflector";
  if (hints.shell === material.name) return "shell";
  return "";
};

/** Collect the existing groups of reflector faces in the two Yas exports.
 * Material names alone also cover supports. A bank has a measurable width
 * and vertical span. Adjacent triangles stay in the same spatial cluster. */
export function nativeBanks(root, circuit) {
  const hints = NIGHT.landmarks[circuit.splineId];
  if (!hints?.reflector) return [];
  const { bankRadiusM, minPanelM, maxPanelM } = NIGHT.install;
  const clusters = [];
  const p = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(node => {
    if (!node.isMesh || node.material?.name !== hints.reflector) return;
    const pos = node.geometry.getAttribute("position");
    let last = null;
    const near = box => box.distanceToPoint(p) < bankRadiusM;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
      if (p.y < hints.fromY) continue;
      if (!last || !near(last)) {
        last = clusters.find(near);
        if (!last) { last = new THREE.Box3(); clusters.push(last); }
      }
      last.expandByPoint(p);
    }
  });
  const fixtures = [];
  for (const box of clusters) {
    const size = box.getSize(new THREE.Vector3());
    const width = Math.hypot(size.x, size.z);
    if (size.y < minPanelM || size.y > maxPanelM || width < minPanelM || width > maxPanelM) continue;
    const { x, y, z } = box.getCenter(p);
    let at = 0;
    let d2 = Infinity;
    circuit.points.forEach((v, i) => {
      const d = (v.x - x) ** 2 + (v.y - z) ** 2;
      if (d < d2) { d2 = d; at = i; }
    });
    const dist = Math.sqrt(d2);
    if (dist < 1 || dist > NIGHT.map.borderM) continue;
    const { x: cx, y: cz } = circuit.points[at];
    fixtures.push({ native: true, x, z, hx: x, hy: y, hz: z, cx, cz, width,
      nx: (x - cx) / dist, nz: (z - cz) / dist, dist, share: at / circuit.points.length, arm: 0, gain: 1 });
  }
  return fixtures;
}

export const landmarkGLSL = (kind, id) => {
  if (kind === "corniche") return /* glsl */ `
    // The single palette in this export reflects as white everywhere.
    // Reuse the surveyed road mask to separate the lit asphalt and apron.
    #ifdef OC_ROAD_MIXED
      vec3 response = mix(vec3(0.13,0.18,0.19), vec3(0.098,0.11,0.135), ocRoadSample.a);
      outgoingLight *= mix(vec3(1.0), response, ocBankLevel.x);
    #endif
  `;
  if (kind === "reflector") return /* glsl */ `
    // The triangular arrays have separate lens faces and steel supports.
    float source = step(${NIGHT.landmarks[id].fromY.toFixed(2)}, vOcNightWorld.y)
       * (0.32 + 0.68 * smoothstep(0.0, 0.32, -nWorld.y));
    outgoingLight += ocBankColour * ocBankLevel.x * 5.0 * source;
  `;
  if (kind !== "shell") return "";
  return /* glsl */ `
    // Diagonal lattice on the curved envelope of the hotel. Cross-fade
    // individual ribs into their mean radiance beyond the Nyquist limit.
    vec3 p = vOcNightWorld;
    vec2 grid = vec2(p.x * 0.72 + p.z * 0.68, p.y) * vec2(0.42, 0.60);
    vec2 crossUV = vec2(grid.x + grid.y, grid.x - grid.y);
    vec2 footprint = max(fwidth(crossUV), vec2(0.001));
    vec2 line = 1.0 - smoothstep(0.04 - footprint, 0.04 + footprint, abs(fract(crossUV) - 0.5));
    float led = mix(max(line.x,line.y), 0.15, smoothstep(0.1,0.65,max(footprint.x,footprint.y)));
    float band = 0.5 + 0.5 * sin(grid.x * 0.16 - p.y * 0.28 + ocBankTime * 0.18);
    vec3 rgb = mix(vec3(0.018,0.22,0.95), ocBankAccent, band);
    outgoingLight = mix(outgoingLight, outgoingLight * 0.34 + rgb * (0.32 + led * 1.65),
      ocBankLevel.w * smoothstep(9.0,14.0,p.y));
  `;
};

/** Lit windows, cornices and neon accents. Replace only the procedural
 * emissive window map. The original daylight diffuse shader stays intact. */
export function lightSkyline(root, level, accent) {
  const material = root.userData.cityLights?.material;
  if (!material?.isMeshStandardMaterial) return;
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey() + "|city-night";
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.ocCity = { value: level };
    shader.uniforms.ocNeon = { value: new THREE.Color(accent) };
    shader.vertexShader = "varying vec4 vOcFacade;\n" + shader.vertexShader.replace("#include <project_vertex>", /* glsl */ `
      #include <project_vertex>
      vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      float seed = fract(dot(instanceMatrix[3].xz, vec2(0.05281, 0.04672)));
      vOcFacade = vec4(uv * vec2(abs(normal.x) > 0.5 ? size.z : size.x, size.y), seed, size.y);
    `);
    shader.fragmentShader = "varying vec4 vOcFacade; uniform vec4 ocCity; uniform vec3 ocNeon;\n" + shader.fragmentShader.replace(
      "#include <emissivemap_fragment>", /* glsl */ `
      float seed = vOcFacade.z;
      vec2 cell = vOcFacade.xy / vec2(1.7 + seed, 3.2);
      vec2 fw = max(fwidth(cell), vec2(0.001));
      float hotel = step(0.56,seed);
      vec2 grid = vec2(0.28 + 0.14 * hotel, 0.26);
      vec2 mask = 1.0 - smoothstep(grid - fw, grid + fw, abs(fract(cell)-0.5));
      // Vary occupancy by floor, warmth by room, mullions by distance.
      vec3 room = fract(vec3(floor(cell),seed) * vec3(0.1031,0.0973,1.0));
      room += dot(room,room.yzx + 33.33);
      float k = fract((room.x + room.y) * room.z);
      float floorUse = fract(13.71 * fract(0.317 * floor(cell.y) + seed));
      float mullion = smoothstep(0.02,0.055, abs(fract(cell.x)-0.5));
      float shade = mix(mullion, 1.0, smoothstep(0.025,0.15,fw.x));
      float windows = mask.x * mask.y * shade * step(0.28 + floorUse * 0.38, k) * k * k;
      windows = mix(windows, 0.095, smoothstep(0.24, 0.65, max(fw.x,fw.y)));
      vec3 light = mix(vec3(0.46,0.68,1.0), vec3(1.0,0.55,0.24), fract(seed * 3.0 + 0.37 * floorUse + k * 0.22));
      vec3 trim = mix(ocNeon, vec3(0.05,0.6,1.0), step(0.45,seed));
      float roof = vOcFacade.w - vOcFacade.y;
      float edge = min(1.0-abs(2.0*vMapUv.x-1.0),1.0);
      float strip = exp(-abs(roof - 0.8)*1.8) + hotel * exp(-edge*34.0);
      float cornice = exp(-abs(fract(cell.y*0.25)-0.5)*35.0) * hotel;
      float floorBand = smoothstep(0.29,0.38,abs(fract(cell.y)-0.5));
      float floorDetail = mix(floorBand,0.33,smoothstep(0.08,0.32,fw.y));
      totalEmissiveRadiance = ocCity.w * (light * windows * 0.76 + trim * (strip + 0.26 * cornice));
      diffuseColor.rgb *= 1.0 - (0.76 + 0.18 * floorDetail) * ocCity.w;
      `
    );
  };
  material.needsUpdate = true;
}
