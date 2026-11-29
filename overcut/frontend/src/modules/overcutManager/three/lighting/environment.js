/**
 * Reflections and the night sky of the live view (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-07).
 *
 * The scene used to reflect three's RoomEnvironment (a bright studio) by day, by night and in the rain, so
 * at night cars and wet asphalt shone with a lit room. `skyEnvironmentFor` builds the environment from the
 * rig instead: a gradient of the sky above, the haze at the horizon and the ground below, the sun's disc by
 * day and, on a floodlit circuit with the lamps on, a ring of lamps low on the horizon, so the paint and the
 * wet asphalt reflect the sky and streaks of floodlight. It is a PMREM of a small scene (three r170 renders
 * it at 256), regenerated only when `envIsStale` (the sun moved lighting.env.regenDeg, the cloud regenCloud,
 * the floodlights regenFlood, or the rain started or stopped) - never per frame.
 *
 * `createNightDome` is the sky over the Preetham dome as the day goes: the twilight's and then the night's
 * gradient with the city and floodlight glow at the horizon, opacity 1 − dayWeight.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";

const E = LOOK.lighting.env;

/** Whether the environment must be rebuilt for a rig (pure). */
export const envIsStale = (last, rig, cfg = E) => {
  if (!rig) return false;
  if (!last) return true;
  return (
    Math.abs(last.elevationDeg - rig.elevationDeg) >= cfg.regenDeg ||
    Math.abs(last.cloud - rig.cloud) >= cfg.regenCloud ||
    Math.abs(last.floodWeight - rig.floodWeight) >= cfg.regenFlood ||
    last.raining !== (rig.rainMmH > 0) ||
    last.mode !== rig.env.mode
  );
};

/** What envIsStale compares, kept after a rebuild. */
export const envKeyOf = (rig) => ({ elevationDeg: rig.elevationDeg, cloud: rig.cloud, floodWeight: rig.floodWeight, raining: rig.rainMmH > 0, mode: rig.env.mode });

const GRADIENT_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const GRADIENT_FRAGMENT = /* glsl */ `
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 ground;
  uniform vec3 glow;
  uniform float glowStrength;
  uniform float glowHeight;
  uniform float alpha;
  varying vec3 vDir;
  void main() {
    float h = vDir.y;
    vec3 sky = mix(horizon, top, smoothstep(0.0, 0.6, h));
    float g = glowStrength * exp(-max(h, 0.0) / max(glowHeight, 1e-3));
    sky += glow * g;
    vec3 colour = h >= 0.0 ? sky : mix(horizon, ground, smoothstep(0.0, 0.15, -h));
    gl_FragColor = vec4(colour, alpha);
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
});

/** Fill gradient uniforms from a rig (day sky by dayWeight, night sky by its night colours). */
const fillGradient = (u, rig, { forEnv = false } = {}) => {
  const day = rig.dayWeight;
  // By day the hemisphere's sky colour is the zenith and the haze the horizon; then the night's colours.
  const dayTop = linear(rig.hemi.sky, 0.9);
  const dayHorizon = linear(rig.fog.colour, 1);
  u.top.value.copy(linear(rig.sky.top)).lerp(dayTop, forEnv ? day : 0);
  u.horizon.value.copy(linear(rig.sky.horizon)).lerp(dayHorizon, forEnv ? day : 0);
  u.ground.value.copy(linear(rig.hemi.ground, 0.6));
  u.glow.value.copy(linear(rig.sky.glow));
  u.glowStrength.value = rig.sky.glowStrength;
  u.glowHeight.value = Math.sin((rig.sky.glowHeightDeg * Math.PI) / 180);
};

/**
 * The sky's night dome over the Preetham dome (follows the camera): `{mesh, update(rig), dispose()}`.
 * Opacity 1 − dayWeight; hidden in full day.
 */
export const createNightDome = (radius = LOOK.sky.dome.scale * 0.9) => {
  const uniforms = gradientUniforms();
  const material = gradientMaterial(uniforms, { transparent: true });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), material);
  mesh.name = "night-dome";
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.visible = false;
  return {
    mesh,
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
export const environmentSceneFor = (rig, cfg = E) => {
  const scene = new THREE.Scene();
  const uniforms = gradientUniforms();
  fillGradient(uniforms, rig, { forEnv: true });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), gradientMaterial(uniforms));
  scene.add(dome);
  const disposables = [dome.geometry, dome.material];
  // The sun's disc by day: as bright as the key light it is (HDR).
  if (rig.key.from === "sun" && rig.sun.intensity > 0) {
    const size = 50 * Math.tan((cfg.sunSizeDeg * Math.PI) / 180);
    const material = new THREE.MeshBasicMaterial({ color: linear(rig.sun.colour, (cfg.sunEmissive * rig.sun.intensity) / LOOK.sky.sun.intensityMax), side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(size, 16), material);
    disc.position.set(rig.key.dir.x * 45, rig.key.dir.y * 45, rig.key.dir.z * 45);
    disc.lookAt(0, 0, 0);
    scene.add(disc);
    disposables.push(disc.geometry, material);
  }
  // The floodlights low on the horizon: a ring of lamps, so wet asphalt and paint show streaks of them.
  if (rig.flood.on && rig.flood.weight > 0 && cfg.ringCount > 0) {
    const material = new THREE.MeshBasicMaterial({ color: linear(rig.flood.colour, cfg.ringEmissive * rig.flood.weight) });
    const geometry = new THREE.SphereGeometry(0.9, 8, 6);
    const el = (cfg.ringHeightDeg * Math.PI) / 180;
    for (let i = 0; i < cfg.ringCount; i += 1) {
      const a = (i / cfg.ringCount) * Math.PI * 2;
      const lamp = new THREE.Mesh(geometry, material);
      lamp.position.set(Math.cos(a) * Math.cos(el) * 40, Math.sin(el) * 40, Math.sin(a) * Math.cos(el) * 40);
      scene.add(lamp);
    }
    disposables.push(geometry, material);
  }
  return { scene, dispose: () => disposables.forEach((item) => item.dispose()) };
};

/**
 * PMREM environment texture of a rig. The caller disposes the previous texture when it swaps this one in.
 */
export const skyEnvironmentFor = (renderer, rig) => {
  const { scene, dispose } = environmentSceneFor(rig);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  dispose();
  return texture;
};
