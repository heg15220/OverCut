/**
 * Daytime broadcast grade (VIEW-06, LOOK-C1; RF-3D-04, RNF-07): lifted blacks, a touch of gamma and
 * a saturation below 1, applied after tone mapping. The same formula runs on the CPU (tests, the
 * exposure meter) and in the shader of the ShaderPass, so what is tested is what is drawn.
 *
 *   out = gain · (lift + (1 − lift) · in^gamma), then saturation around the Rec. 709 luma.
 *
 * Values in data/balance/view-look.json grade. Not wired to Race3D.js until LOOK-C3.
 */

import LOOK from "../../data/balance/view-look.json";

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Grade parameters. `gradeFor(cloud)` (a number) is the daytime grade of before: saturation drops a little
 * under cover. VIEW-19: `gradeFor({cloud, profile})` takes the profile of the moment from the light rig
 * (three/lighting/rig.js gradeProfileOf: view-look.json lighting.grade.profiles day, twilight, night and
 * rain mixed) - lift, gamma, saturation and a white balance (temperature, tint) - with the same cloud term.
 */
export const gradeFor = (cloudOrMoment = 0, grade = LOOK.grade) => {
  const moment = cloudOrMoment && typeof cloudOrMoment === "object" ? cloudOrMoment : { cloud: cloudOrMoment };
  const profile = moment.profile || null;
  const cloud = Number.isFinite(moment.cloud) ? moment.cloud : 0;
  return {
    lift: profile ? profile.lift : grade.lift,
    gamma: profile ? profile.gamma : grade.gamma,
    gain: grade.gain,
    saturation: Math.max(0, (profile ? profile.saturation : grade.saturation) + grade.cloudSaturation * clamp01(cloud)),
    temperature: profile ? profile.temperature : 0,
    tint: profile ? profile.tint : 0,
    lumaWeights: grade.lumaWeights,
  };
};

/** White balance: + temperature warms (red up, blue down), + tint greens. */
const balance = (rgb, temperature = 0, tint = 0) => [rgb[0] * (1 + temperature), rgb[1] * (1 + tint), rgb[2] * (1 - temperature)];

/** Grade one display-referred colour [r, g, b] in 0..1. */
export const gradeColour = (rgb, params = gradeFor(0)) => {
  const { lift, gamma, gain, saturation, lumaWeights: w } = params;
  const toned = balance(
    rgb.map((c) => gain * (lift + (1 - lift) * clamp01(c) ** gamma)),
    params.temperature || 0,
    params.tint || 0,
  );
  const luma = w[0] * toned[0] + w[1] * toned[1] + w[2] * toned[2];
  return toned.map((c) => clamp01(luma + (c - luma) * saturation));
};

/** ShaderPass definition with the same formula as gradeColour. */
export const GradeShader = {
  name: "OverCutGradeShader",
  uniforms: {
    tDiffuse: { value: null },
    lift: { value: LOOK.grade.lift },
    gamma: { value: LOOK.grade.gamma },
    gain: { value: LOOK.grade.gain },
    saturation: { value: LOOK.grade.saturation },
    temperature: { value: 0 },
    tint: { value: 0 },
    lumaWeights: { value: LOOK.grade.lumaWeights.slice() },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float lift;
    uniform float gamma;
    uniform float gain;
    uniform float saturation;
    uniform float temperature;
    uniform float tint;
    uniform vec3 lumaWeights;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 toned = gain * (lift + (1.0 - lift) * pow(clamp(texel.rgb, 0.0, 1.0), vec3(gamma)));
      toned *= vec3(1.0 + temperature, 1.0 + tint, 1.0 - temperature);
      float luma = dot(toned, lumaWeights);
      gl_FragColor = vec4(clamp(vec3(luma) + (toned - vec3(luma)) * saturation, 0.0, 1.0), texel.a);
    }`,
};

/** Copy grade parameters into a pass's uniforms (a ShaderPass made from GradeShader). */
export const applyGrade = (uniforms, params) => {
  uniforms.lift.value = params.lift;
  uniforms.gamma.value = params.gamma;
  uniforms.gain.value = params.gain;
  uniforms.saturation.value = params.saturation;
  if (uniforms.temperature) uniforms.temperature.value = params.temperature || 0;
  if (uniforms.tint) uniforms.tint.value = params.tint || 0;
  uniforms.lumaWeights.value = params.lumaWeights.slice();
  return uniforms;
};
