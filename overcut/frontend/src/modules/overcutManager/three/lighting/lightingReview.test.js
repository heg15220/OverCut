/**
 * VIEW-19, revisión del rig de luz (F1M24-CHINA §4; RF-3D-04, RF-SIM-11, RF-SIM-12, RNF-02, RNF-03, RNF-05,
 * RNF-07, SRS §6). Un test por defecto de la revisión:
 *   1  el número de luces visibles por tipo y de las que proyectan sombra no cambia en una puesta de sol
 *      (Abu Dabi 2009 con focos, Sepang 2009 sin ellos): three r170 recompilaría todos los materiales;
 *   2  el coche mojado llega a los uniforms (envMapIntensity que el shader ve de verdad);
 *   4  luz clave continua al cruzarse sol y focos (dirección, color, sombra);
 *   5  un solo PMREMGenerator por vista;
 *   6  el GLB: el asfalto, el terreno y los muros no proyectan sombra;
 *   7  sombras de nubes: media 1 frente a Kasten–Czeplak y sin saltos en el tiempo ni en los bordes;
 *   8  la cúpula nocturna acaba con tone mapping y espacio de color;
 *   9  la lluvia entra por su parte (sin salto en la primera gota);
 *   10 el color del suelo de la luz de cielo es solo el del rig;
 *   11 datos honestos y sin literales en el código;
 *   menores: aire en el sitio, torres de un GLB, colores en lineal, sesiones mixtas.
 * (El 3, la luz de lluvia con el limitador por era y fase del motor, está en lighting.test.js.)
 */

import fs from "fs";
import path from "path";
import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import SITES from "../../data/circuits/sites.json";
import { lookAt, lookContextFor, lightingFor } from "../sky";
import { assetCastsShadow, atlasStemsOf, floodlitFor, keyFillIntensitiesOf, keyFillOf, lightRigFor, materialStemOf, mixHex, shadowSetupFor } from "./rig";
import { applyRigAir, applyRigLights, lightCountsOf } from "./applyLights";
import { createFloodlights, nearestPoles, nearestPolesInto, towerStandsAt } from "./floodlights";
import { createEnvironmentBaker, envIsStale, envKeyOf, GRADIENT_FRAGMENT } from "./environment";
import { cloudAmplitudeOf, cloudLightAt, kastenCzeplakOf, smoothCloudLight } from "./cloudShadow";
import { applyWetPaint, createWetPaint, envIntensitySeenBy, wetPaintFor } from "./wetCar";
import { sessionWeatherOf } from "./session";

const L = LOOK.lighting;
const SRC = path.join(__dirname, "..");
const source = (file) => fs.readFileSync(path.join(SRC, file), "utf8");

const circuitIdOf = (ref) => (SITES.aliases[ref] ? SITES.aliases[ref] : ref.replace(/_/g, "-"));
const rigAt = ({ ref, year, tau = 0, session = null, state = "sunny", rainMmH = 0, quality = "high", sand = false }) => {
  const look = lookAt(lookContextFor({ circuit: { ref }, year, tau, session, weather: { state } }));
  const circuitId = circuitIdOf(ref);
  return lightRigFor({ look, floodlit: floodlitFor(circuitId, year), rainMmH, quality, circuitId, sand });
};

const ring = {
  length: 5000,
  points: Array.from({ length: 500 }, (_, i) => ({ x: Math.cos((i / 500) * Math.PI * 2) * 800, y: Math.sin((i / 500) * Math.PI * 2) * 800 })),
  heading: Array.from({ length: 500 }, (_, i) => (i / 500) * Math.PI * 2 + Math.PI / 2),
};

/** The view's lights as Race3D.js creates them (sun casting, fill, hemi) plus a circuit's floodlights. */
const viewScene = ({ floodlit, quality = "high" }) => {
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight("#cfe4ff", "#4b5a3a", 1.1);
  const sun = new THREE.DirectionalLight("#fff3dd", 2.6);
  sun.castShadow = true;
  const fill = new THREE.DirectionalLight("#ffffff", 0);
  fill.castShadow = false;
  scene.add(hemi, sun, sun.target, fill, fill.target);
  const flood = floodlit ? createFloodlights(ring, { pointCount: L.flood.pointLights[quality] }) : null;
  if (flood) scene.add(flood.group);
  return { scene, sun, fill, hemi, flood };
};

const sweepCounts = ({ ref, year, from, to, stepSec, session = null, state = "sunny" }) => {
  const view = viewScene({ floodlit: floodlitFor(circuitIdOf(ref), year) });
  const first = JSON.stringify(lightCountsOf(view.scene));
  const seen = new Set([first]);
  const rigs = [];
  for (let tau = from; tau <= to; tau += stepSec) {
    const rig = rigAt({ ref, year, tau, session, state });
    rigs.push(rig);
    applyRigLights(view, rig, keyFillIntensitiesOf(rig, 0.7));
    view.flood?.update(rig);
    // The car on air moves round the circuit (the point lights hop from tower to tower).
    const a = (tau / 90) * Math.PI * 2;
    view.flood?.focus({ x: Math.cos(a) * 800, z: Math.sin(a) * 800 });
    seen.add(JSON.stringify(lightCountsOf(view.scene)));
    expect(view.sun.castShadow).toBe(true);
    expect(view.fill.castShadow).toBe(false);
  }
  return { seen, first: JSON.parse(first), rigs, view };
};

describe("revisión 1 (RNF-02): ninguna recompilación por luces a mitad de carrera", () => {
  it("Abu Dabi 2009 (focos): de la salida a las 17:00 a la noche, mismas luces por tipo y mismas sombras", () => {
    const { seen, first, rigs } = sweepCounts({ ref: "yas_marina", year: 2009, from: 0, to: 120 * 60, stepSec: 20 });
    // The sweep crosses the sunset: day at the start, floodlights keying at the end.
    expect(rigs[0].key.from).toBe("sun");
    expect(rigs[rigs.length - 1].key.from).toBe("flood");
    expect(rigs.some((rig) => rig.fill.intensity === 0) || rigs.some((rig) => rig.flood.pointIntensity === 0)).toBe(true);
    expect(seen.size).toBe(1);
    expect(first).toEqual({ directional: 2, point: L.flood.pointLights.high, spot: 0, hemisphere: 1, ambient: 0, directionalShadows: 1, pointShadows: 0, spotShadows: 0 });
  });

  it("Sepang a las 17:00 (como en 2009, sin focos): la puesta de sol tampoco cambia las luces", () => {
    const session = { circuitId: "sepang", date: "2009-04-05", startLocal: "17:00" };
    const { seen, first, rigs } = sweepCounts({ ref: "sepang", year: 2009, from: 0, to: 180 * 60, stepSec: 30, session, state: "cloudy" });
    expect(rigs[rigs.length - 1].dayWeight).toBe(0);
    expect(rigs[rigs.length - 1].key.intensity).toBe(0);
    expect(seen.size).toBe(1);
    expect(first).toEqual({ directional: 2, point: 0, spot: 0, hemisphere: 1, ambient: 0, directionalShadows: 1, pointShadows: 0, spotShadows: 0 });
  });

  it("una luz apagada o sin torre se queda visible con intensidad 0 (focos fuera de pista y de día)", () => {
    const view = viewScene({ floodlit: true });
    view.flood.update(null);
    view.flood.focus({ x: 0, z: 0 });
    view.flood.pointLights.forEach((light) => {
      expect(light.visible).toBe(true);
      expect(light.intensity).toBe(0);
    });
  });

  it("guardia de código: ni trackScene.js ni Race3D.js ni floodlights.js cambian visible/castShadow de una luz con el rig", () => {
    const track = source("trackScene.js");
    const race = source("Race3D.js");
    const flood = source("lighting/floodlights.js");
    expect(track).not.toMatch(/fill\.visible\s*=/);
    expect(track).not.toMatch(/castShadow\s*=\s*rig/);
    expect(race).not.toMatch(/fill\.visible\s*=/);
    expect(flood).not.toMatch(/light\.visible\s*=/);
  });
});

describe("revisión 2: el coche mojado llega al shader", () => {
  it("con scene.environment y envMap null r170 pisa envMapIntensity; con el mapa explícito el reflejo sube con la humedad", () => {
    const scene = new THREE.Scene();
    scene.environment = new THREE.Texture();
    scene.environmentIntensity = 0.55;
    // The old way: only envMapIntensity → the shader still sees the scene's 0.55.
    const old = new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
    old.envMapIntensity = 0.55 * L.wetCar.envBoost;
    expect(envIntensitySeenBy(old, scene)).toBe(0.55);
    // Now: the scene's map explicit, intensity × envBoost.
    const paint = new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
    const env = { map: scene.environment, intensity: scene.environmentIntensity };
    const versions = paint.version;
    applyWetPaint(paint, wetPaintFor(0), env);
    const dry = envIntensitySeenBy(paint, scene);
    expect(dry).toBeCloseTo(0.55, 12);
    applyWetPaint(paint, wetPaintFor(1), env);
    expect(paint.envMap).toBe(scene.environment);
    expect(envIntensitySeenBy(paint, scene)).toBeCloseTo(0.55 * L.wetCar.envBoost, 12);
    expect(paint.roughness).toBeCloseTo(0.3 * L.wetCar.roughnessMul, 12);
    // No define changed: the clearcoat never crosses 0, the envMap is the same texture → no recompile.
    expect(paint.version).toBe(versions);
    expect(paint.clearcoat).toBe(1);
  });

  it("menor: un cambio de LOD no deja materiales mojados; todos vuelven a seco al cerrar la vista", () => {
    const scene = new THREE.Scene();
    scene.environment = new THREE.Texture();
    scene.environmentIntensity = 0.7;
    const wet = createWetPaint();
    const lod1 = new THREE.MeshStandardMaterial({ roughness: 0.4 });
    const lod0 = new THREE.MeshStandardMaterial({ roughness: 0.35 });
    const env = { map: scene.environment, intensity: 0.7 };
    wet.track([lod1]);
    expect(wet.update(wetPaintFor(1), env)).toBe(true);
    expect(wet.update(wetPaintFor(1), env)).toBe(false);
    // The GLB swaps to its LOD0: new materials tracked and wetted; the LOD1 ones stay tracked.
    wet.track([lod0]);
    expect(wet.update(wetPaintFor(1), env)).toBe(true);
    expect(lod0.roughness).toBeCloseTo(0.35 * L.wetCar.roughnessMul, 12);
    expect(wet.size()).toBe(2);
    // A new environment (regenerated) reaches the materials too.
    const env2 = { map: new THREE.Texture(), intensity: 0.25 };
    expect(wet.update(wetPaintFor(1), env2)).toBe(true);
    expect(lod1.envMap).toBe(env2.map);
    wet.restore();
    [lod1, lod0].forEach((material) => {
      expect(material.envMap).toBeNull();
      expect(material.userData.ocDry).toBeUndefined();
    });
    expect(lod1.roughness).toBe(0.4);
    expect(lod0.roughness).toBe(0.35);
  });
});

describe("revisión 4: la luz clave no salta cuando los focos superan al sol", () => {
  const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, a.x * b.x + a.y * b.y + a.z * b.z)));
  const rgbDist = (a, b) => {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    return Math.max(Math.abs((pa >> 16) - (pb >> 16)), Math.abs(((pa >> 8) & 255) - ((pb >> 8) & 255)), Math.abs((pa & 255) - (pb & 255)));
  };
  const unit = (v) => {
    const n = Math.hypot(v.x, v.y, v.z);
    return { x: v.x / n, y: v.y / n, z: v.z / n };
  };
  const input = (S, F) => ({
    sun: S,
    sunDir: unit({ x: 0.9, y: Math.sin(0.05), z: 0.42 }),
    flood: F,
    floodDir: unit({ x: 0.42, y: Math.sin((62 * Math.PI) / 180), z: 0.2 }),
    sunColour: "#ff9a4a",
    floodColour: "#fff1e0",
    sunShadow: { opacity: 0.8, radius: 1.5 },
    floodShadow: { opacity: L.shadow.floodShadowOpacity, radius: L.shadow.floodShadowRadius },
  });

  it("keyFillOf es continua en S = F: dirección, color, intensidad y sombra a ambos lados", () => {
    const before = keyFillOf(input(1 + 1e-6, 1));
    const after = keyFillOf(input(1 - 1e-6, 1));
    expect(before.key.from).toBe("sun");
    expect(after.key.from).toBe("flood");
    expect(angle(before.key.dir, after.key.dir)).toBeLessThan(1e-5);
    expect(angle(before.fill.dir, after.fill.dir)).toBeLessThan(1e-5);
    expect(rgbDist(before.key.colour, after.key.colour)).toBeLessThanOrEqual(1);
    expect(Math.abs(before.key.intensity - after.key.intensity)).toBeLessThan(1e-5);
    expect(Math.abs(before.key.shadowOpacity - after.key.shadowOpacity)).toBeLessThan(1e-5);
    expect(Math.abs(before.key.shadowRadius - after.key.shadowRadius)).toBeLessThan(1e-5);
    // At the ends it is exactly the sun or the floodlights.
    const sunOnly = keyFillOf(input(2, 0));
    expect(angle(sunOnly.key.dir, input(2, 0).sunDir)).toBeLessThan(1e-3);
    expect(sunOnly.fill.intensity).toBe(0);
    const floodOnly = keyFillOf(input(0, 2));
    expect(floodOnly.key.shadowOpacity).toBeCloseTo(L.shadow.floodShadowOpacity, 12);
    expect(floodOnly.key.shadowRadius).toBeCloseTo(L.shadow.floodShadowRadius, 12);
  });

  it("Abu Dabi 2009 cada 5 s por el cruce: ningún paso de la clave mayor que los de su alrededor", () => {
    const rigs = [];
    for (let tau = 0; tau <= 110 * 60; tau += 5) rigs.push(rigAt({ ref: "yas_marina", year: 2009, tau }));
    const cross = rigs.findIndex((rig, k) => k > 0 && rig.key.from !== rigs[k - 1].key.from);
    expect(cross).toBeGreaterThan(0);
    const step = (k) => ({
      dir: angle(rigs[k].key.dir, rigs[k - 1].key.dir),
      fillDir: angle(rigs[k].fill.dir, rigs[k - 1].fill.dir),
      opacity: Math.abs(rigs[k].key.shadowOpacity - rigs[k - 1].key.shadowOpacity),
      radius: Math.abs(rigs[k].key.shadowRadius - rigs[k - 1].key.shadowRadius),
      intensity: Math.abs(rigs[k].key.intensity - rigs[k - 1].key.intensity),
      colour: rgbDist(rigs[k].key.colour, rigs[k - 1].key.colour),
    });
    const at = step(cross);
    // Bounded per 5 s step: < 0.5° of direction, 1 % of shadow opacity, a code value or two of colour.
    expect(at.dir).toBeLessThan((0.5 * Math.PI) / 180);
    expect(at.fillDir).toBeLessThan((0.5 * Math.PI) / 180);
    expect(at.opacity).toBeLessThan(0.01);
    expect(at.radius).toBeLessThan(0.05);
    expect(at.intensity).toBeLessThan(0.01);
    expect(at.colour).toBeLessThanOrEqual(2);
    // And over the whole sweep no step is a jump either: the key turns from the sun towards the floodlights'
    // 62° as fast as the sun's light dies at the horizon (Meinel air mass), never by a switch (the old rig
    // jumped by the whole ~60° in one frame here).
    let worst = 0;
    for (let k = 1; k < rigs.length; k += 1) {
      const s = step(k);
      worst = Math.max(worst, s.dir);
      expect(s.dir).toBeLessThan((2 * Math.PI) / 180);
      expect(s.opacity).toBeLessThan(0.02);
    }
    expect(worst).toBeGreaterThan(0);
  });

  it("la nube que pasa reparte su sombra sin salto en el cruce (keyFillIntensitiesOf)", () => {
    const a = keyFillOf(input(1 + 1e-9, 1));
    const b = keyFillOf(input(1 - 1e-9, 1));
    const ia = keyFillIntensitiesOf(a, 0.6);
    const ib = keyFillIntensitiesOf(b, 0.6);
    // Key and fill coincide at the crossover: the total light from that direction is the same.
    expect(Math.abs(ia.key + ia.fill - (ib.key + ib.fill))).toBeLessThan(1e-6);
  });
});

describe("revisión 5: un PMREMGenerator por vista", () => {
  it("cinco regeneraciones, un generador; se libera al desmontar", () => {
    const made = [];
    class FakePmrem {
      constructor() {
        this.disposed = 0;
        this.calls = 0;
        made.push(this);
      }

      fromScene(scene, sigma) {
        this.calls += 1;
        expect(sigma).toBe(L.env.blurSigma);
        return { texture: new THREE.Texture(), dispose: () => {} };
      }

      dispose() {
        this.disposed += 1;
      }
    }
    const baker = createEnvironmentBaker({}, { Generator: FakePmrem });
    const rig = rigAt({ ref: "yas_marina", year: 2009, tau: 3600 });
    for (let k = 0; k < 5; k += 1) baker.bake(rig);
    expect(made).toHaveLength(1);
    expect(made[0].calls).toBe(5);
    expect(made[0].disposed).toBe(0);
    baker.dispose();
    expect(made[0].disposed).toBe(1);
    expect(source("lighting/environment.js")).not.toMatch(/pmrem\.dispose\(\);\s*\n\s*dispose\(\);/);
  });
});

describe("revisión 6: sombras del GLB solo de lo que se levanta", () => {
  const setup = shadowSetupFor("high");
  it("asfalto, terreno y muros no proyectan; tribunas, puentes y edificios sí; nada en medium", () => {
    expect(assetCastsShadow({ x: 1400, y: 6, z: 900 }, setup)).toBe(false); // asphalt ribbon of a whole circuit
    expect(assetCastsShadow({ x: 2600, y: 45, z: 2200 }, setup)).toBe(false); // terrain with hills
    expect(assetCastsShadow({ x: 420, y: 1.2, z: 3 }, setup)).toBe(false); // a barrier wall
    expect(assetCastsShadow({ x: 260, y: 4, z: 180 }, setup)).toBe(false); // a gravel trap / run-off patch
    expect(assetCastsShadow({ x: 90, y: 22, z: 30 }, setup)).toBe(true); // a grandstand
    expect(assetCastsShadow({ x: 40, y: 9, z: 14 }, setup)).toBe(true); // a bridge over the track
    expect(assetCastsShadow({ x: 2, y: 2, z: 2 }, setup)).toBe(false); // small clutter
    expect(assetCastsShadow({ x: 90, y: 22, z: 30 }, shadowSetupFor("medium"))).toBe(false);
  });

  it("los GLB agrupan por material todo el circuito: manda el nombre (Monza 7), y un atlas fusionado no cuenta", () => {
    // Monza 7's batches as the GLB has them (metres, measured from its accessors): all span the circuit.
    expect(assetCastsShadow({ x: 1290, y: 22.1, z: 2182 }, setup, "gstand.005")).toBe(true);
    expect(assetCastsShadow({ x: 682, y: 24.3, z: 2014 }, setup, "bridges.005")).toBe(true);
    expect(assetCastsShadow({ x: 1320, y: 13.7, z: 2207 }, setup, "apsh-shader-norm.005")).toBe(false);
    expect(assetCastsShadow({ x: 1312, y: 13.7, z: 2247 }, setup, "grass-shader.005")).toBe(false);
    expect(assetCastsShadow({ x: 1202, y: 12.9, z: 2029 }, setup, "walls.005")).toBe(false);
    expect(assetCastsShadow({ x: 1257, y: 12.7, z: 2172 }, setup, "curb-shader.005")).toBe(false);
    expect(assetCastsShadow({ x: 6009, y: 47, z: 6010 }, setup, "top_new.005")).toBe(false);
    // Yas Marina: 100 batches all called after its first object; the stem is an atlas, not a monitor station.
    const names = Array.from({ length: 100 }, (_, k) => `monitorstation_cats_013_${k}`).concat(["Merged_materials", "gstand"]);
    const atlas = atlasStemsOf(names);
    expect(atlas.has(materialStemOf("monitorstation_cats_013_45"))).toBe(true);
    expect(atlas.has(materialStemOf("gstand"))).toBe(false);
    expect(materialStemOf("building5_90")).toBe("building5");
  });
});

describe("revisión 7: sombras de nubes normalizadas y suaves", () => {
  const seedText = "monza|2024-09-01";
  it("la media de la máscara sobre el campo es 1: la atenuación media la pone Kasten–Czeplak una sola vez", () => {
    [0.45, 0.6, 0.75].forEach((cloud) => {
      let sum = 0;
      let n = 0;
      for (let i = 0; i < 90; i += 1)
        for (let j = 0; j < 90; j += 1) {
          sum += cloudLightAt({ seedText, tau: 0, x: i * 173.3 + 11, z: j * 191.7 - 7, cloud });
          n += 1;
        }
      expect(Math.abs(sum / n - 1)).toBeLessThan(0.04);
      // The sun's mean light under the mask is the K–C one (sky.js): no double counting.
      const kc = lightingFor({ elevationDeg: 40, cloud }).sunIntensity / lightingFor({ elevationDeg: 40, cloud: 0 }).sunIntensity;
      expect(kc).toBeCloseTo(kastenCzeplakOf(cloud), 9);
    });
  });

  it("sin salto en los bordes del rango de nube: la amplitud entra y sale suave", () => {
    const { fromCloud, toCloud } = L.cloudShadow;
    expect(cloudAmplitudeOf(fromCloud)).toBe(0);
    expect(cloudAmplitudeOf(toCloud)).toBe(0);
    const at = (cloud) => cloudLightAt({ seedText, tau: 77, x: 100, z: 200, cloud });
    expect(Math.abs(at(fromCloud + 0.001) - at(fromCloud - 0.001))).toBeLessThan(0.01);
    expect(Math.abs(at(toCloud - 0.001) - at(toCloud + 0.001))).toBeLessThan(0.01);
  });

  it("sin salto en el tiempo: un corte del realizador a otro coche se sigue con la constante smoothSec", () => {
    let lit = smoothCloudLight(null, 0.6, 0);
    expect(lit).toBe(0.6);
    const dt = 1 / 60;
    let worst = 0;
    for (let k = 0; k < 60 * 5 * L.cloudShadow.smoothSec; k += 1) {
      const next = smoothCloudLight(lit, 1.4, dt);
      worst = Math.max(worst, Math.abs(next - lit));
      lit = next;
    }
    // Per frame at most Δ·dt/smoothSec (first order), and the target reached.
    expect(worst).toBeLessThanOrEqual((0.8 * dt) / L.cloudShadow.smoothSec + 1e-12);
    expect(Math.abs(lit - 1.4)).toBeLessThan(0.05);
    // The mask itself moves slowly with the wind: between two frames on the same point, tiny.
    const a = cloudLightAt({ seedText, tau: 600, x: 0, z: 0, cloud: 0.6 });
    const b = cloudLightAt({ seedText, tau: 600 + dt, x: 0, z: 0, cloud: 0.6 });
    expect(Math.abs(a - b)).toBeLessThan(0.002);
  });
});

describe("revisión 8: la cúpula nocturna con tone mapping y espacio de color", () => {
  it("el fragment shader incluye los dos chunks y estos existen en three r170", () => {
    expect(GRADIENT_FRAGMENT).toMatch(/#include <tonemapping_fragment>/);
    expect(GRADIENT_FRAGMENT).toMatch(/#include <colorspace_fragment>/);
    expect(GRADIENT_FRAGMENT.indexOf("gl_FragColor = vec4")).toBeLessThan(GRADIENT_FRAGMENT.indexOf("#include <tonemapping_fragment>"));
    expect(THREE.ShaderChunk.tonemapping_fragment).toEqual(expect.any(String));
    expect(THREE.ShaderChunk.colorspace_fragment).toEqual(expect.any(String));
  });
});

describe("revisión 9: la lluvia entra por su parte, sin salto en la primera gota", () => {
  it("calima, cielo y entorno a 0 y a 0,05 mm/h casi iguales; el entorno no se regenera por una llovizna", () => {
    const dry = rigAt({ ref: "monza", year: 2012, tau: 1800, state: "cloudy", rainMmH: 0 });
    const drop = rigAt({ ref: "monza", year: 2012, tau: 1800, state: "cloudy", rainMmH: 0.05 });
    const dist = (a, b) => {
      const pa = parseInt(a.slice(1), 16);
      const pb = parseInt(b.slice(1), 16);
      return Math.max(Math.abs((pa >> 16) - (pb >> 16)), Math.abs(((pa >> 8) & 255) - ((pb >> 8) & 255)), Math.abs((pa & 255) - (pb & 255)));
    };
    expect(dist(dry.fog.colour, drop.fog.colour)).toBeLessThanOrEqual(2);
    expect(dist(dry.sky.top, drop.sky.top)).toBeLessThanOrEqual(2);
    expect(envIsStale(envKeyOf(dry), drop)).toBe(false);
    // A full rain does change them and does rebuild the environment.
    const storm = rigAt({ ref: "monza", year: 2012, tau: 1800, state: "heavy", rainMmH: 12 });
    expect(dist(dry.fog.colour, storm.fog.colour)).toBeGreaterThan(10);
    expect(envIsStale(envKeyOf(dry), storm)).toBe(true);
  });
});

describe("revisión 10: el suelo de la luz de cielo es solo el del rig", () => {
  it("en un sitio de arena el color del suelo pasa de noche a día sin el salto en dayWeight 0,5", () => {
    const hemi = new THREE.HemisphereLight();
    const view = { sun: new THREE.DirectionalLight(), fill: new THREE.DirectionalLight(), hemi };
    const grounds = [];
    for (let tau = 0; tau <= 90 * 60; tau += 30) {
      const rig = rigAt({ ref: "bahrain", year: 2012, tau, session: { circuitId: "bahrain", date: "2012-04-22", startLocal: "16:30" }, sand: true });
      applyRigLights(view, rig);
      expect(`#${hemi.groundColor.getHexString()}`).toBe(rig.hemi.ground);
      grounds.push(hemi.groundColor.clone());
    }
    for (let k = 1; k < grounds.length; k += 1) {
      const a = grounds[k];
      const b = grounds[k - 1];
      expect(Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))).toBeLessThan(0.05);
    }
    expect(source("trackScene.js")).not.toMatch(/rig\.dayWeight > 0\.5/);
  });
});

describe("revisión 11 (RNF-07): datos honestos y sin literales en el código", () => {
  it("lo escrito de memoria no está como sourced; el comentario de sombra no cita claves inexistentes", () => {
    L.floodlit.circuits.forEach((row) => {
      if (/memoria|verificar/i.test(row.source)) expect(row.status).not.toBe("sourced");
    });
    const keys = Object.keys(L.shadow);
    (L.shadow.$comment.match(/\b[a-z]+[A-Z][A-Za-z]+\b/g) || []).forEach((word) => {
      if (/^(floodShadow|assetCaster|mapSize|boxM|castShadow)/.test(word)) return;
      expect(keys.concat(["castShadow"])).toContain(word);
    });
    expect(L.shadow.$comment).not.toMatch(/minSunForShadow/);
    expect(L.cloudShadow.minLight).toBeUndefined();
  });

  it("los literales de la revisión viven en view-look.json", () => {
    const rig = source("lighting/rig.js");
    expect(rig).not.toMatch(/#8a7550/);
    expect(rig).not.toMatch(/: 0\.6;|: 0\.8;/);
    expect(rig).not.toMatch(/floodColour, 0\.5\)|floodColour, 0\.25\)|nightWeight \* 0\.4|skyRain \* 0\.5/);
    const env = source("lighting/environment.js");
    expect(env).not.toMatch(/fromScene\(scene, 0\.02\)|hemi\.sky, 0\.9|hemi\.ground, 0\.6/);
    const lights = source("lighting/carLights.js");
    expect(lights).not.toMatch(/#3a0a06|#ff2a1a|#ff1a0a|: -1\.6|: 0\.55/);
    const flood = source("lighting/floodlights.js");
    expect(flood).not.toMatch(/#5b6270|#2a2c30|CylinderGeometry\(0\.25, 0\.35/);
    const scenery = source("scenery.js");
    expect(scenery).not.toMatch(/full: 0\.9|litRandom\(\) > 0\.45/);
    const race = source("Race3D.js");
    expect(race).not.toMatch(/\* 20\) \/ 20|\* 50\) \/ 50/);
  });
});

describe("menores", () => {
  it("el aire se actualiza en el sitio (misma FogExp2 y mismo Color)", () => {
    const scene = new THREE.Scene();
    const fog = applyRigAir(scene, "#203040", { density: 0.001 });
    const background = scene.background;
    applyRigAir(scene, "#405060", { density: 0.002 });
    expect(scene.fog).toBe(fog);
    expect(scene.background).toBe(background);
    expect(scene.fog.density).toBe(0.002);
    expect(`#${scene.fog.color.getHexString()}`).toBe("#405060");
    applyRigAir(scene, "#405060", { dome: true, density: 0.002 });
    expect(scene.background).toBeNull();
  });

  it("las torres de focos más cercanas sin reservar memoria dan lo mismo que nearestPoles", () => {
    const poles = Array.from({ length: 30 }, (_, k) => ({ x: Math.cos(k) * 300, z: Math.sin(k * 1.3) * 300 }));
    const out = new Int32Array(5);
    const dist = new Float64Array(5);
    [{ x: 0, z: 0 }, { x: 250, z: -40 }, { x: -300, z: 300 }].forEach((point) => {
      expect([...nearestPolesInto(point, poles, out, dist)]).toEqual(nearestPoles(point, poles, 5));
    });
  });

  it("en un GLB que ya tiene torres o tribunas altas no se dobla la torre", () => {
    const pole = { x: 0, z: 0 };
    const field = (foot, around) => ({ size: 5, topNear: (x, z, r) => (r <= 1 ? foot : around) });
    expect(towerStandsAt(pole, 10, null)).toBe(true);
    expect(towerStandsAt(pole, 10, field(10.5, 12))).toBe(true);
    // Its own floodlight tower 30 m off (higher than minAboveRoadM above the road, within radiusM).
    expect(towerStandsAt(pole, 10, field(10.5, 10 + L.flood.glbTowers.minAboveRoadM + 5))).toBe(false);
    // A roof at the foot.
    expect(towerStandsAt(pole, 10, field(10 + L.flood.glbTowers.footAboveRoadM + 2, 20))).toBe(false);
  });

  it("los colores de luz se mezclan en lineal", () => {
    // Half of black and white in linear light is 0.5 linear = 188 in sRGB (not 128).
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#bcbcbc");
    expect(mixHex("#123456", "#abcdef", 0)).toBe("#123456");
    expect(mixHex("#123456", "#abcdef", 1)).toBe("#abcdef");
  });

  it("sesiones mixtas: el agua de la sesión del motor llega a la vista por grados", () => {
    expect(sessionWeatherOf(0)).toBeNull();
    const damp = sessionWeatherOf(0.1);
    const wet = sessionWeatherOf(0.6);
    expect(damp.waterMm.line).toBeGreaterThan(0);
    expect(damp.rainRate).toBe(0);
    expect(wet.waterMm.line).toBeGreaterThan(damp.waterMm.line);
    expect(wet.rainRate).toBe(LOOK.rain.hookup.flagFallback.rainMmH);
    expect(source("../components/SessionLive.js")).toMatch(/weather=\{sessionWeather\}/);
  });
});
