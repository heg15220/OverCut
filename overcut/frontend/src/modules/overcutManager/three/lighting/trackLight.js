/**
 * RF-3D-03/04, RF-SIM-11, RNF-02/05. World-space lighting for the whole
 * circuit in one RGBA8 sampler. Red = crossing beams, green = lamp positions,
 * blue = service lane, alpha = height of the illuminated road. No screen
 * history, no moving texture when the TV director cuts to a different car.
 */
import * as THREE from "three";
import NIGHT from "../../data/balance/floodlights.json";
import { landmarkFor, landmarkGLSL, lightSkyline } from "./architecture";
import { prepareReceiver } from "./receivers";
import { contactGLSL, roadContacts } from "./roadContact";

const { install: I, surface: S, map: M } = NIGHT;
const gl = number => number.toFixed(5);

export function createLightMap(points, quality) {
  const size = M[quality] || M.medium;
  const box = new THREE.Box2();
  points.forEach(p => box.expandByPoint(p));
  box.expandByScalar(M.borderM);
  const span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
  const scale = size / span;
  const bounds = new THREE.Vector3(box.min.x, box.min.y, 1 / span);
  const data = new Uint8Array(size * size * 4);
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.name = "race-night-irradiance";
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const floor = new THREE.Vector2();

  function bake(banks, profile, plans = [], heightAt = null) {
    data.fill(0);
    const levels = plans.length ? plans.map(b => heightAt?.(b.share) || 0) : banks.map(b => b.road);
    floor.x = levels.length ? Math.min(...levels) : 0;
    floor.y = levels.length ? Math.max(1, Math.max(...levels) - floor.x) : 1;
    function stamp(x, z, nx, nz, across, along, gain, channel, y, service) {
      const col = (x - bounds.x) * scale - 0.5;
      const row = (z - bounds.y) * scale - 0.5;
      const r = Math.ceil(3 * Math.max(across, along) * scale);
      for (let j = Math.max(0, Math.floor(row - r)); j <= Math.min(size - 1, row + r); ++j) {
        const dz = (j - row) / scale;
        for (let k = Math.max(0, Math.floor(col - r)); k <= Math.min(size - 1, col + r); ++k) {
          const dx = (k - col) / scale;
          const d2 = ((dx * nx + dz * nz) / across) ** 2 + ((dz * nx - dx * nz) / along) ** 2;
          if (d2 > 9) continue;
          const index = (j * size + k) * 4;
          const value = Math.round(gain * Math.exp(-0.5 * d2));
          if (channel === 0) {
            if (value > data[index] * 0.5) data[index + 3] = Math.round(255 * (y - floor.x) / floor.y);
            if (service) data[index + 2] = Math.max(data[index + 2], value);
          }
          data[index + channel] = Math.min(255, data[index + channel] + value);
        }
      }
    }
    // A soft spill along the road and pit ribbon. Where the source asset
    // has a roof or no legal mast site, the safety wash stays continuous.
    plans.forEach((b, i) => {
      const o = b.options[0];
      stamp(b.cx, b.cz, o?.nx ?? 1, o?.nz ?? 0, b.service ? I.pitClearance : profile.offset * 0.62,
        (b.service ? I.serviceSpacingM : profile.spacing) * 0.70, 61, 0, levels[i], b.service);
    });
    for (const b of banks) {
      const stride = b.service ? I.serviceSpacingM : profile.spacing;
      stamp(b.cx, b.cz, b.nx, b.nz, Math.min(profile.offset * 1.35, Math.max(b.height, b.dist)) * I.poolRadius,
        stride * I.spread, b.gain * 102, 0, b.road, b.service);
      // A filtered source footprint for tracing the specular image of the
      // fixture on the water layer. Keep it resolvable even in low quality.
      const sigma = Math.max(M.glintRadiusM, 0.85 / scale);
      stamp(b.hx, b.hz, b.nx, b.nz, sigma, sigma * 1.25, 255, 1, b.road, false);
    }
    texture.needsUpdate = true;
  }
  return { texture, bounds, floor, bake };
}

const declarations = /* glsl */ `
  varying vec3 vOcNightWorld;
  uniform sampler2D ocBankMap;
  uniform vec3 ocBankBounds;
  uniform vec2 ocBankFloor;
  uniform vec3 ocBankColour;
  uniform vec3 ocBankAccent;
  uniform vec4 ocBankLevel;
  uniform float ocBankWet;
  uniform float ocBankTime;
  vec2 ocBankUv(vec2 xz) { return (xz - ocBankBounds.xy) * ocBankBounds.z; }
`;

const lighting = /* glsl */ `
  if (ocBankLevel.x > 0.0) {
    vec4 pool = texture2D(ocBankMap, ocBankUv(vOcNightWorld.xz));
    vec3 nWorld = inverseTransformDirection(normal, viewMatrix);
    float h = vOcNightWorld.y - (ocBankFloor.x + pool.a * ocBankFloor.y);
    float reach = 1.0 - smoothstep(ocBankLevel.y, ocBankLevel.y * 1.65, h);
    // Retain a continuous safety wash where the course passes under
    // buildings. The open desert and city beyond the fences fall into shade.
    float lit = mix(${gl(S.fringe)}, ${gl(S.peak)}, pool.r * reach);
    outgoingLight *= mix(1.0, lit, ocBankLevel.x);
    outgoingLight += diffuseColor.rgb * ocBankColour * ocBankLevel.x * pool.b * 0.20;

    // OC_ARCHITECTURE
    #ifndef OC_BANK_LOW
      // Trace a reflected camera ray to the plane of the fixtures. The
      // micro-normal comes from the actual aggregate and water shaders.
      vec3 eye = normalize(cameraPosition - vOcNightWorld);
      vec3 ray = reflect(-eye, nWorld);
      float yLamp = mix(ocBankLevel.y, ${gl(I.serviceHeightM)}, smoothstep(0.1, 0.55, pool.b));
      float range = (yLamp - h) / max(ray.y, 0.045);
      // The procedural road installs its water shader lazily. Both water
      // shaders expose the local film and puddle coverage as ocCoating.
      #ifdef OC_BANK_FILM
        float gloss = clamp(ocCoating, 0.0, 1.0);
      #elif defined(OC_BANK_PAVEMENT)
        float gloss = ocBankWet;
      #else
        float gloss = 0.0;
      #endif
      vec2 uv = ocBankUv(vOcNightWorld.xz + ray.xz * range);
      float glint = texture2D(ocBankMap, uv).g;
      #if defined(OC_BANK_FILM) || defined(OC_BANK_PAVEMENT)
        // The footprint of a small angular spread grows rapidly with
        // grazing angle. Filter along the ray and narrow across it.
        float extent = min(16.0, abs(range) * 0.028 / max(0.08, ray.y));
        vec2 blur = ray.xz * ocBankBounds.z * extent * smoothstep(0.0, 0.38, gloss);
        float streak = glint * 0.26;
        streak += 0.21 * (texture2D(ocBankMap, uv + blur).g + texture2D(ocBankMap, uv - blur).g);
        streak += 0.16 * (texture2D(ocBankMap, uv + 2.0 * blur).g + texture2D(ocBankMap, uv - 2.0 * blur).g);
        glint = mix(glint, streak * (0.32 + 1.9 * streak), smoothstep(0.0, 0.20, gloss));
      #endif
      float fresnel = 0.16 + 0.84 * pow(1.0 - clamp(dot(eye, nWorld), 0.0, 1.0), 3.0);
      float upMask = smoothstep(0.86, 0.98, nWorld.y) * smoothstep(0.0, 0.065, ray.y);
      float visible = upMask * (1.0 - smoothstep(0.13,0.42,ray.y)) * smoothstep(0.05, 0.38, pool.r) * (1.0 - smoothstep(2.0, 5.0, abs(h)));
      outgoingLight += ocBankColour * (visible * glint * fresnel * ocBankLevel.x *
         mix(${gl(S.dryGlint)}, ${gl(S.wetGlint)}, clamp(gloss, 0.0, 1.0)));

      // OC_CONTACT
    #ifdef OC_BANK_WINDOWS
      // Window lights on tall, vertical facades only. Anchor the grid to
      // the world so an atlas containing road AND skyline is safe to use.
      vec2 plane = vec2(abs(nWorld.x) > abs(nWorld.z) ? vOcNightWorld.z : vOcNightWorld.x, vOcNightWorld.y);
      vec2 pane = plane / vec2(${S.windowM.map(gl).join(",")});
      vec2 fw = max(fwidth(pane), vec2(0.01));
      vec2 cell = floor(pane);
      vec2 windowEdge = smoothstep(vec2(0.32,0.22) - fw, vec2(0.32,0.22) + fw, abs(fract(pane) - 0.5));
      float hash = fract(52.982 * fract(dot(cell, vec2(0.06711, 0.00584))));
      float wall = (1.0 - smoothstep(0.1, 0.26, abs(nWorld.y))) * smoothstep(${gl(S.facadeHeightM)}, ${gl(S.facadeHeightM + 5)}, h);
      float windowLight = (1.0-windowEdge.x) * (1.0-windowEdge.y) * step(hash, ocBankLevel.z);
      windowLight = mix(windowLight, ocBankLevel.z * 0.18, smoothstep(0.18, 0.9, max(fw.x,fw.y)));
      vec3 tint = mix(vec3(1.0,0.65,0.32), ocBankAccent, 0.5 + 0.5 * sin(cell.y * 0.8));
      outgoingLight += tint * wall * windowLight * ocBankLevel.w;
    #endif
    #endif
  }
`;

export function createTrackLight(circuit, profile, quality) {
  const map = createLightMap(circuit.points, quality);
  const contacts = roadContacts(quality);
  const level = new THREE.Vector4(0, profile.height, profile.facades, 0);
  const uniforms = {
    ocBankMap: { value: map.texture }, ocBankBounds: { value: map.bounds },
    ocBankFloor: { value: map.floor }, ocBankLevel: { value: level },
    ocBankColour: { value: new THREE.Color() }, ocBankAccent: { value: new THREE.Color(profile.accent) },
    ocBankWet: { value: 0 }, ocBankTime: { value: 0 },
  };
  const attached = new WeakSet();
  function attach(root) {
    root.traverse(node => {
      if (node.userData.cityLights && !attached.has(node)) {
        lightSkyline(node, level, profile.accent);
        attached.add(node);
      }
      if (!node.isMesh || node.isInstancedMesh || node.isSkinnedMesh) return;
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
        if (!mat?.isMeshStandardMaterial || attached.has(mat)) continue;
        attached.add(mat);
        const receiver = prepareReceiver(mat);
        const previous = mat.onBeforeCompile;
        const pavement = Boolean(node.geometry?.getAttribute("aOcLine"));
        const kind = landmarkFor(circuit.splineId, mat);
        const receives = contacts && (pavement || mat.userData.ocWorldWet || mat.userData.nightSurface === "paint");
        const windows = !kind && circuit.splineId === "marina-bay-1";
        const key = mat.customProgramCacheKey() + "|bank:" + quality + ":" + kind + ":" + (mat.userData.nightSurface || "") +
          (pavement ? ":road" : "") + (windows ? ":windows" : "") + (receives ? ":contact" : "");
        mat.customProgramCacheKey = () => key;
        mat.onBeforeCompile = function (shader, renderer) {
          previous.call(this, shader, renderer);
          receiver?.(shader);
          Object.assign(shader.uniforms, uniforms);
          const flags = (quality === "low" ? "#define OC_BANK_LOW\n" : "") +
            (windows ? "#define OC_BANK_WINDOWS\n" : "") +
            (pavement ? "#define OC_BANK_PAVEMENT\n" : "") +
            (mat.userData.ocWet || shader.fragmentShader.includes("float ocCoating =") ? "#define OC_BANK_FILM\n" : "");
          shader.vertexShader = "varying vec3 vOcNightWorld;\n" + shader.vertexShader.replace(
            "#include <project_vertex>", "#include <project_vertex>\n vOcNightWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;"
          );
          if (receives) Object.assign(shader.uniforms, contacts.uniforms);
          const finish = lighting.replace("// OC_ARCHITECTURE", landmarkGLSL(kind, circuit.splineId))
            .replace("// OC_CONTACT", receives ? contactGLSL : "");
          shader.fragmentShader = flags + declarations + (receives ? contacts.declarations : "") +
            shader.fragmentShader.replace("#include <opaque_fragment>", finish + "\n#include <opaque_fragment>");
        };
        mat.needsUpdate = true;
      }
    });
  }
  return {
    attach, bake: (banks, plans, heightAt) => map.bake(banks, profile, plans, heightAt),
    setCars: contacts?.update,
    update(rig) {
      level.x = rig?.flood?.weight || 0;
      level.w = rig?.cityLights || 0;
      if (rig?.flood) uniforms.ocBankColour.value.set(rig.flood.colour);
    },
    setSurface(w, seconds) {
      uniforms.ocBankWet.value = w;
      uniforms.ocBankTime.value = seconds;
    },
    dispose() { map.texture.dispose(); },
  };
}
