/** RF-SIM-11, RF-3D-04, RNF-02/05/07. Real three materials, no fake clock. */
import * as THREE from "three";
import Ajv from "ajv";
import A from "../../data/balance/atmosphere.json";
import schema from "../../engine/packs/schema/atmosphere.schema.json";
import { corner } from "../../engine/weather/radar";
import { createSkyDome, lookAt, lookContextFor, lookIsStale, visibleCoverOf } from "../sky";
import { lightRigFor } from "./rig";
import { createNightDome, environmentSceneFor } from "./environment";
import { cloudCookieOffset, updateCloudSky, valueNoise2 } from "./cloudShadow";

const radar = { key: 918, windX: 4, windY: -2, cloud: 0.57 };
const context = (water, cloud = radar.cloud) => lookContextFor({
  circuit: { ref: "monza" }, year: 2024,
  weather: { state: "sunny", radar: { ...radar, cloud }, waterMm: { line: 0, off: water } },
});

describe("RF-SIM-11 / RF-3D-04 · atmospheric transport", () => {
  it("uses the radar and residual film even in the same nominal weather state", () => {
    const dry = context(0);
    expect(lookAt(dry).cloud).toBeCloseTo(visibleCoverOf(radar.cloud, dry.fairCover));
    const wet = context(1);
    expect(lookIsStale(dry, wet)).toBe(true);
    expect(lookIsStale(dry, context(0, 0.24))).toBe(true);
    const a = lightRigFor({ look: lookAt(dry) });
    const b = lightRigFor({ look: lookAt(wet) });
    expect(b.sun).toEqual(a.sun);
    expect(new THREE.Color(b.hemi.ground).r).toBeLessThan(new THREE.Color(a.hemi.ground).r);
    expect(cloudCookieOffset({ radar, tau: 10 })).toEqual({ x: 40, z: -20 });
  });

  it.each(["low", "medium", "high"])("shares a deterministic field, energy and wind with the night and reflection shaders in %s", async (quality) => {
    const dome = await createSkyDome();
    const nightDome = createNightDome();
    const lightRig = lightRigFor({ look: lookAt(context(0)), quality });
    const state = { dome, nightDome, lightRig, quality, cloudSeed: "Monza|2024", camera: new THREE.PerspectiveCamera() };
    const step = (tau) => updateCloudSky(state, { x: 42, z: -15 }, tau, { radar });
    const first = step(177);
    const { uniforms: u, seed } = nightDome.volume;
    const texture = u.ocCoverage.value;
    const version = texture.version;
    expect(u.ocWind.value.toArray()).toEqual([708, -354]);
    expect(dome.material.uniforms.ocDetail.value.isData3DTexture).toBe(true);
    expect(nightDome.material.uniforms.ocCoverage.value).toBe(texture);
    expect(dome.material.fragmentShader).toContain("#define OC_STEPS " + A.viewSteps[quality]);
    const env = environmentSceneFor(lightRig, undefined, nightDome.volume);
    const probe = env.scene.children[0].material;
    expect(probe.uniforms.ocCoverage.value).toBe(texture);
    expect(probe.fragmentShader).toContain("#define OC_STEPS " + A.viewSteps.reflection);
    // Compare the actual texture bytes with the two CPU fields on both sides of zero.
    const n = A.coverageCells;
    for (const [i, j] of [[0, 0], [-4, 17], [12, -9]]) {
      const index = 2 * (((j + n) % n) * n + ((i + n) % n));
      expect(texture.image.data[index]).toBe(Math.round(valueNoise2(seed, i, j) * 255));
      expect(texture.image.data[index + 1]).toBe(Math.round(corner(i, j, radar.key) * 255));
    }
    const program = dome.material.version;
    step(1700);
    expect(step(177)).toBe(first);
    expect(texture.version).toBe(version);
    expect(dome.material.version).toBe(program);
    const released = jest.fn();
    texture.addEventListener("dispose", released);
    env.dispose();
    expect(released).not.toHaveBeenCalled();
    nightDome.dispose();
    expect(released).toHaveBeenCalledTimes(1);
    dome.geometry.dispose();
    dome.material.dispose();
  });

  it("lowers and thickens the deck in rain, without sunlight at night", () => {
    const look = lookAt({ ...context(1), hour: 0 });
    const state = { camera: new THREE.PerspectiveCamera(), nightDome: createNightDome(), cloudSeed: "night" };
    state.lightRig = lightRigFor({ look, floodlit: true });
    const focus = { x: 40, z: 50 };
    expect(updateCloudSky(state, focus, 14, { radar })).toBe(1);
    const u = state.nightDome.volume.uniforms;
    const dry = u.ocLayer.value.clone();
    state.lightRig = lightRigFor({ look, floodlit: true, rainMmH: 12 });
    updateCloudSky(state, focus, 14, { radar });
    expect(u.ocLayer.value.x).toBeLessThan(dry.x);
    expect(u.ocLayer.value.z).toBeGreaterThan(dry.z);
    expect(u.ocDirect.value.r).toBe(0);
    expect(u.ocGlow.value.r).toBeGreaterThan(0);
    state.nightDome.dispose();
  });

  it("RNF-02/07 bounds the GPU loops, texture allocation and scattering domain", () => {
    const valid = new Ajv().compile(schema);
    expect(valid(A)).toBe(true);
    expect(valid({ ...A, asymmetry: 1 })).toBe(false);
    expect(valid({ ...A, viewSteps: { ...A.viewSteps, high: 0 } })).toBe(false);
    expect(valid({ ...A, coverageCells: 16384 })).toBe(false);
    expect(A.viewSteps.medium).toBeLessThan(A.viewSteps.high);
  });
});
