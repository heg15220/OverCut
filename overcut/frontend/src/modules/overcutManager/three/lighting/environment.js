/**
 * Reflections and the night sky of the live view (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-07).
 *
 * The scene used to reflect three's RoomEnvironment (a bright studio) by day, by night and in the rain, so
 * at night cars and wet asphalt shone with a lit room. `createEnvironmentBaker` builds the environment from
 * the rig instead: a gradient of the sky above, the haze at the horizon and the ground below, the sun's disc
 * by day and, on a floodlit circuit with the lamps on, a ring of lamps low on the horizon, so the paint and
 * the wet asphalt reflect the sky and streaks of floodlight. It is a PMREM of a small scene (three r170
 * renders it at 256), regenerated only when `envIsStale` (the sun moved lighting.env.regenDeg, the cloud
 * regenCloud, the floodlights regenFlood, the rain's share regenRain, or the mode changed) - never per frame.
 * One PMREMGenerator per renderer for the whole view (review 5): its blur shader compiles once and its
 * ping-pong target is reused; each bake returns a new render target the caller disposes when it swaps it.
 *
 * `createNightDome` is the sky over the Preetham dome as the day goes: the twilight's and then the night's
 * gradient with the city and floodlight glow at the horizon, opacity 1 − dayWeight. Its shader ends with
 * three's tone mapping and colour space chunks (review 8), so without the post chain (low quality, drawn
 * straight to the screen) it is tone mapped and encoded like every other material.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import NIGHT from "../../data/balance/floodlights.json";
import { attachVolume } from "./atmosphere";

const E = LOOK.lighting.env;

/** Whether the environment must be rebuilt for a rig (pure). */
export const envIsStale = (last, rig, cfg = E) => {
  if (!rig) return false;
  if (!last) return true;
  return (
    Math.abs(last.elevationDeg - rig.elevationDeg) >= cfg.regenDeg ||
    Math.abs(last.cloud - rig.cloud) >= cfg.regenCloud ||
    Math.abs(last.floodWeight - rig.floodWeight) >= cfg.regenFlood ||
    Math.abs(last.rainShare - (rig.rainShare ?? 0)) >= cfg.regenRain ||
    Math.abs((last.film ?? 0) - (rig.film ?? 0)) >= cfg.regenRain ||
    last.mode !== rig.env.mode
  );
};

/** What envIsStale compares, kept after a rebuild. */
export const envKeyOf = (rig) => ({ elevationDeg: rig.elevationDeg, cloud: rig.cloud, floodWeight: rig.floodWeight, rainShare: rig.rainShare ?? 0, film: rig.film ?? 0, mode: rig.env.mode });

const GRADIENT_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// The two smoothstep spans (0.6 of the zenith, 0.15 below the horizon) shape the gradient, as the
// Preetham dome's own: geometry of the picture, not a balance figure.
export const GRADIENT_FRAGMENT = /* glsl */ `
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 ground;
  uniform vec3 glow;
  uniform float glowStrength;
  uniform float glowHeight;
  uniform float alpha;
  uniform vec3 ocSolarBearing;
  uniform vec4 ocSkyPhase;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 sky = mix(horizon, top, smoothstep(0.0, 0.6, h));
    float g = glowStrength * exp(-max(h, 0.0) / max(glowHeight, 1e-3));
    // The amber belt follows the western sky. The opposite horizon
    // cools towards the blue hour. Later only the city dome remains.
    float west = max(0.0, dot(dir, ocSolarBearing));
    float lobe = pow(west, 5.0);
    float belt = exp(-abs(h - 0.035) * 7.0) * ocSkyPhase.x;
    sky = mix(sky, vec3(0.022,0.038,0.105), (1.0 - lobe) * belt * 0.86);
    sky += vec3(1.0,0.265,0.063) * belt * (0.15 * lobe + pow(west, 75.0));
    // Angular variation in urban skyglow, stable across replay and camera cuts.
    vec2 p = dir.xz;
    float district = 0.64 + 0.24 * sin(dot(p,vec2(8.7,14.2))) + 0.12 * sin(dot(p,vec2(27.5,-13.1)));
    sky += glow * g * district * ocSkyPhase.y;
    // Sparse stars on a direction grid. Fade them before subpixel
    // scintillation, in haze, and behind the cloud field applied below.
    vec2 star = dir.xz / (1.0 + max(h, 0.0)) * 320.0;
    vec2 cell = floor(star);
    vec3 rnd = fract(cell.xyx * vec3(0.1031,0.11369,0.13787));
    rnd += dot(rnd, rnd.yzx + 19.19);
    vec3 seed = fract((rnd.xxy + rnd.yzz) * rnd.zyx);
    float footprint = max(0.035, length(fwidth(star)) * 0.42);
    vec2 delta = fract(star) - (seed.xy * 0.60 + 0.2);
    float spark = exp(-dot(delta,delta) / (footprint * footprint)) * step(1.0 - ocSkyPhase.w, seed.z);
    sky += ocSkyPhase.z * spark * smoothstep(0.12,0.45,h) * (1.0 - smoothstep(0.18,0.46,footprint));
    vec3 colour = h >= 0.0 ? sky : mix(horizon, ground, smoothstep(0.0, 0.15, -h));
    gl_FragColor = vec4(colour, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const linear = (hex, scale = 1) => new THREE.Color(hex).multiplyScalar(scale);

const gradientMaterial = (uniforms, { transparent = false } = {}) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: GRADIENT_VERTEX,
    fragmentShader: GRADIENT_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    transparent,
  });

const gradientUniforms = () => ({
  top: { value: new THREE.Color() },
  horizon: { value: new THREE.Color() },
  ground: { value: new THREE.Color() },
  glow: { value: new THREE.Color() },
  glowStrength: { value: 0 },
  glowHeight: { value: 0.2 },
  alpha: { value: 1 },
  ocSolarBearing: { value: new THREE.Vector3() },
  ocSkyPhase: { value: new THREE.Vector4() },
});

const scratch = new THREE.Color();

/** Fill gradient uniforms from a rig (day sky by dayWeight, night sky by its night colours). No allocation. */
const fillGradient = (u, rig, { forEnv = false } = {}, cfg = E) => {
  const day = forEnv ? rig.dayWeight : 0;
  // By day the hemisphere's sky colour is the zenith and the haze the horizon; then the night's colours.
  u.top.value.set(rig.sky.top).lerp(scratch.set(rig.hemi.sky).multiplyScalar(cfg.dayTopScale), day);
  u.horizon.value.set(rig.sky.horizon).lerp(scratch.set(rig.fog.colour), day);
  u.ground.value.set(rig.hemi.ground).multiplyScalar(cfg.groundScale);
  // Paint sees the illuminated tarmac below the car, not the unlit
  // underside of the skydome. Keep this bounce out of the visible sky.
  if (forEnv && rig.flood.on) {
    const bounce = NIGHT.reflection;
    scratch.set(bounce.asphalt).multiplyScalar(1 - bounce.wetLoss * rig.film);
    u.ground.value.lerp(scratch, rig.floodWeight * (1 - day));
  }
  u.glow.value.set(rig.sky.glow);
  u.glowStrength.value = rig.sky.glowStrength;
  u.glowHeight.value = Math.sin((rig.sky.glowHeightDeg * Math.PI) / 180);
  const { sky } = NIGHT;
  const clear = (1 - rig.cloud) * (1 - rig.rainShare) * (rig.sky.starVisibility ?? 1);
  const sunset = rig.sky.afterglow * (1 - (forEnv ? day : 0));
  const d = rig.sun.dir;
  u.ocSolarBearing.value.set(d.x, 0, d.z).normalize();
  u.ocSkyPhase.value.set(sunset * sky.sunsetGain * (1 - rig.rainShare),
    sky.cityGain * (1 + rig.cloud), forEnv ? 0 : clear * rig.nightWeight * sky.starIntensity, sky.starDensity);
};

/**
 * The sky's night dome over the Preetham dome (follows the camera): `{mesh, update(rig), dispose()}`.
 * Opacity 1 − dayWeight; hidden in full day.
 */
export const createNightDome = (radius = LOOK.sky.dome.scale * 0.9) => {
  const uniforms = gradientUniforms();
  const material = gradientMaterial(uniforms, { transparent: true });
  // Keep the backdrop at far depth even when the camera clips before the dome radius.
  material.vertexShader = material.vertexShader.replace("vec4(position, 1.0);", "vec4(position, 1.0); gl_Position.z = gl_Position.w;");
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), material);
  mesh.name = "night-dome";
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.visible = false;
  return {
    mesh,
    material,
    update: (rig) => {
      if (!rig) {
        mesh.visible = false;
        return;
      }
      fillGradient(uniforms, rig);
      uniforms.alpha.value = rig.sky.nightAlpha;
      mesh.visible = rig.sky.nightAlpha > 0.001;
    },
    dispose: () => {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
};

/** The small scene the environment is rendered from (pure THREE, no renderer): sky, sun disc, lamp ring. */
export const environmentSceneFor = (rig, cfg = E, volume = null) => {
  const scene = new THREE.Scene();
  const uniforms = gradientUniforms();
  fillGradient(uniforms, rig, { forEnv: true }, cfg);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), gradientMaterial(uniforms));
  // Low-frequency copy of the visible cloud volume at the last scheduled bake.
  // This borrows the night dome's seeds/textures; the temporary material owns neither.
  if (volume) attachVolume(dome.material, volume, "reflection");
  scene.add(dome);
  const disposables = [dome.geometry, dome.material];
  // The sun's disc by day: as bright as the sun is (HDR), where the sun is (not the blended key).
  const sunDir = rig.sun.dir || rig.key.dir;
  if (rig.sun.intensity > 0 && sunDir.y > 0) {
    const size = 50 * Math.tan((cfg.sunSizeDeg * Math.PI) / 180);
    const material = new THREE.MeshBasicMaterial({ color: linear(rig.sun.colour, (cfg.sunEmissive * rig.sun.intensity) / LOOK.sky.sun.intensityMax), side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(size, 16), material);
    disc.position.set(sunDir.x * 45, sunDir.y * 45, sunDir.z * 45);
    disc.lookAt(0, 0, 0);
    scene.add(disc);
    disposables.push(disc.geometry, material);
  }
  // The floodlights low on the horizon: a ring of lamps, so wet asphalt and paint show streaks of them.
  if (rig.flood.on && rig.flood.weight > 0 && cfg.ringCount > 0) {
    const material = new THREE.MeshBasicMaterial({ color: linear(rig.flood.colour, cfg.ringEmissive * rig.flood.weight) });
    // Long strip highlights on the clear coat and visor, instead of
    // the pin-point reflection of a spherical bulb.
    const probe = NIGHT.reflection;
    const geometry = new THREE.BoxGeometry(probe.bankWidthM, probe.bankHeightM, 0.28);
    const upper = material.clone();
    upper.color.multiplyScalar(probe.upperGain);
    // The distant banks trace a low belt on vertical panels. Nearby
    // fixtures appear much higher on the nose, cockpit and wheel arches.
    for (let i = 0; i < cfg.ringCount; i += 1) {
      const a = (i / cfg.ringCount) * Math.PI * 2;
      const overhead = i % 3 === 1;
      const el = (overhead ? probe.upperAngleDeg : cfg.ringHeightDeg) * Math.PI / 180;
      const lamp = new THREE.Mesh(geometry, overhead ? upper : material);
      lamp.position.set(Math.cos(a) * Math.cos(el) * 40, Math.sin(el) * 40, Math.sin(a) * Math.cos(el) * 40);
      lamp.lookAt(0, 0, 0);
      scene.add(lamp);
    }
    disposables.push(geometry, material, upper);
  }
  return { scene, dispose: () => disposables.forEach((item) => item.dispose()) };
};

/**
 * One environment baker for a renderer (review 5): `{bake(rig) → WebGLRenderTarget, dispose()}`. The
 * PMREMGenerator is created on the first bake and kept until dispose (the view's unmount); `bake` builds
 * the small scene, renders it and frees the scene. The caller owns each returned target (its `.texture` is
 * the scene.environment) and disposes the previous one when it swaps.
 */
export const createEnvironmentBaker = (renderer, { Generator = THREE.PMREMGenerator } = {}, cfg = E) => {
  let pmrem = null;
  let bakes = 0;
  return {
    bake: (rig, state) => {
      if (!pmrem) pmrem = new Generator(renderer);
      const { scene, dispose } = environmentSceneFor(rig, cfg, state?.nightDome?.volume);
      const target = pmrem.fromScene(scene, cfg.blurSigma);
      dispose();
      bakes += 1;
      return target;
    },
    bakes: () => bakes,
    generators: () => (pmrem ? 1 : 0),
    dispose: () => {
      pmrem?.dispose();
      pmrem = null;
    },
  };
};
