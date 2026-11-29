/**
 * VIEW-19 propuesto (F1M24-CHINA §4; RF-3D-04, RF-SIM-11, RNF-02, RNF-05, RNF-07, SRS §6): el rig de luz de
 * día, crepúsculo, noche con focos y lluvia, y sus datos (view-look.json lighting con su esquema).
 *   - esquema y fuentes de cada fila de era;
 *   - sin NaN en un barrido de sol × nube × lluvia × focos × calidad, intensidades ≥ 0 y colores hex;
 *   - monotonía: sol con la nube y la lluvia, día y noche con la altura, focos, exposición, transmitancia,
 *     transición entre vueltas;
 *   - era (SRS §6): focos solo en sus circuitos y años, luz de lluvia por era y nunca faros;
 *   - casos reales con sites.json: Abu Dabi 2009, Singapur 2008, Baréin 2014 de día en libres, una carrera
 *     al atardecer sin focos;
 *   - determinismo (RNF-05) sin Math.random; parpadeo de la luz de lluvia; coche mojado sin tocar el albedo;
 *   - sesiones con su propia hora (hueco 10).
 */

import Ajv from "ajv";
import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import SITES from "../../data/circuits/sites.json";
import schema from "../../engine/packs/schema/view-look.schema.json";
import { lookAt, lookContextFor } from "../sky";
import {
  bloomActiveFor,
  conditionWeightsOf,
  dayWeightOf,
  exposureKeyOf,
  floodlitFor,
  floodWeightOf,
  kelvinToRgb,
  lightRigFor,
  nightWeightOf,
  rainDimOf,
} from "./rig";
import { blendOf, cloudAt, lightWeatherOf, rainAheadDim, stateAt, weatherAheadOf } from "./transition";
import { cloudCookieOffset, cloudLightAt, cloudWindOf } from "./cloudShadow";
import { attachRainLights, flashPhaseOf, harvestingOf, pitLimitKmhFor, pitPhaseOf, rainLightLevel, rainLightRuleFor } from "./carLights";
import { applyWetPaint, paintMaterialsOf, restoreDry, wetPaintFor } from "./wetCar";
import { floodPolesFor, nearestPoles } from "./floodlights";
import { envIsStale, envKeyOf, environmentSceneFor } from "./environment";
import { addDays, sessionLookOf } from "./session";
import { postPlanFor } from "../post/chain";
import { gradeFor } from "../post/grade";
import { targetEvFor } from "../post/exposure";
import { tyreForDepth } from "../../engine/weather";

const L = LOOK.lighting;
const HEX = /^#[0-9a-f]{6}$/i;
const QUALITIES = ["low", "medium", "high"];

/** A look at a given sun elevation (the rest of lookAt kept), for sweeps. */
const lookWith = (elevationDeg, cloud = 0) => {
  const base = lookAt({ lat: 0, lon: 0, date: "2024-03-20", hour: 12, state: 0 });
  const rad = (elevationDeg * Math.PI) / 180;
  const light = lookAt({ lat: 0, lon: 0, date: "2024-03-20", hour: 12, state: 0 }).light;
  // Recompute the light for this elevation and cloud through sky.js (lookAt's own path).
  // eslint-disable-next-line global-require
  const { lightingFor } = require("../sky");
  return { ...base, cloud, sun: { ...base.sun, elevationDeg, x: Math.cos(rad), y: Math.sin(rad), z: 0, aboveHorizon: elevationDeg > LOOK.sky.sun.minElevationDeg }, light: { ...light, ...lightingFor({ elevationDeg, cloud }) } };
};

const allFinite = (value, path = "rig") => {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`${path} is ${value}`);
    return;
  }
  if (typeof value === "string") {
    if (value.startsWith("#") && !HEX.test(value)) throw new Error(`${path} is not a hex colour: ${value}`);
    return;
  }
  if (value && typeof value === "object") Object.entries(value).forEach(([key, inner]) => allFinite(inner, `${path}.${key}`));
};

/** A moment of a GP of sites.json `tau` seconds after its start (or a session start), lit. */
const rigAt = ({ ref, year, tau = 0, session = null, state = "sunny", rainMmH = 0, quality = "medium" }) => {
  const ctx = lookContextFor({ circuit: { ref }, year, tau, session, weather: { state } });
  const look = lookAt(ctx);
  const circuitId = ctx && SITES.aliases[ref] ? SITES.aliases[ref] : ref.replace(/_/g, "-");
  return lightRigFor({ look, floodlit: floodlitFor(circuitId, year), rainMmH, quality, circuitId });
};

describe("datos de la luz (view-look.json lighting)", () => {
  it("valida con el esquema ampliado y cada fila de era o de focos lleva fuente y estado", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(schema, LOOK)).toBe(true);
    expect(ajv.errors).toBeNull();
    L.floodlit.circuits.forEach((row) => {
      expect(row.source.length).toBeGreaterThan(0);
      expect(row.status).toEqual(expect.any(String));
    });
    L.carLights.eras.forEach((row) => {
      expect(row.source.length).toBeGreaterThan(0);
      expect(row.status).toEqual(expect.any(String));
    });
    expect(L.headlights).toBe(false);
  });

  it("las eras de la luz de lluvia no se solapan ni dejan huecos desde 1950", () => {
    const eras = [...L.carLights.eras].sort((a, b) => a.from - b.from);
    expect(eras[0].from).toBe(1950);
    for (let k = 1; k < eras.length; k += 1) expect(eras[k].from).toBe(eras[k - 1].to + 1);
  });
});

describe("rig de luz: sin NaN y dentro de rango", () => {
  it("barrido de altura del sol, nube, lluvia, focos y calidad", () => {
    for (let e = -30; e <= 90; e += 3) {
      for (let c = 0; c <= 1.0001; c += 0.25) {
        [0, 0.15, 1.5, 5, 12, 20].forEach((rain) => {
          [false, true].forEach((floodlit) => {
            QUALITIES.forEach((quality) => {
              const rig = lightRigFor({ look: lookWith(e, c), floodlit, rainMmH: rain, quality, circuitId: floodlit ? "marina-bay" : "monza" });
              allFinite(rig);
              expect(rig.key.intensity).toBeGreaterThanOrEqual(0);
              expect(rig.fill.intensity).toBeGreaterThanOrEqual(0);
              expect(rig.hemi.intensity).toBeGreaterThanOrEqual(0);
              expect(rig.env.intensity).toBeGreaterThanOrEqual(0);
              expect(rig.exposureKey).toBeGreaterThan(0);
              const w = rig.weights;
              expect(w.day + w.twilight + w.night + w.rain).toBeCloseTo(1, 9);
              if (!floodlit) expect(rig.floodWeight).toBe(0);
            });
          });
        });
      }
    }
  });

  it("sin look no hay rig (la vista conserva su luz fija)", () => {
    expect(lightRigFor({ look: null })).toBeNull();
  });
});

describe("rig de luz: monotonía", () => {
  it("la luz del sol no crece con la nube ni con la lluvia y no baja al subir el sol", () => {
    for (let e = 2; e <= 80; e += 6) {
      let last = Infinity;
      for (let c = 0; c <= 1.0001; c += 0.05) {
        const s = lightRigFor({ look: lookWith(e, c) }).sun.intensity;
        expect(s).toBeLessThanOrEqual(last + 1e-12);
        last = s;
      }
      last = Infinity;
      for (let r = 0; r <= 20; r += 0.5) {
        const s = lightRigFor({ look: lookWith(e, 0.5), rainMmH: r }).sun.intensity;
        expect(s).toBeLessThanOrEqual(last + 1e-12);
        last = s;
      }
    }
    let last = -Infinity;
    for (let e = -10; e <= 90; e += 1) {
      const s = lightRigFor({ look: lookWith(e, 0.3) }).sun.intensity;
      expect(s).toBeGreaterThanOrEqual(last - 1e-12);
      last = s;
    }
  });

  it("dayWeight 0 por debajo de −6° y 1 desde +6°; nightWeight 1 por debajo de −12°; ambos monótonos", () => {
    expect(dayWeightOf(-6)).toBe(0);
    expect(dayWeightOf(-20)).toBe(0);
    expect(dayWeightOf(6)).toBe(1);
    expect(dayWeightOf(40)).toBe(1);
    expect(nightWeightOf(-12)).toBe(1);
    expect(nightWeightOf(-6)).toBe(0);
    let d = -1;
    let n = 2;
    for (let e = -30; e <= 30; e += 0.5) {
      expect(dayWeightOf(e)).toBeGreaterThanOrEqual(d);
      expect(nightWeightOf(e)).toBeLessThanOrEqual(n);
      d = dayWeightOf(e);
      n = nightWeightOf(e);
    }
  });

  it("los focos pesan más cuando se pone el sol, y nada sin focos", () => {
    let last = -1;
    for (let e = 40; e >= -20; e -= 1) {
      const w = floodWeightOf({ floodlit: true, elevationDeg: e, circuitId: "bahrain" });
      expect(w).toBeGreaterThanOrEqual(last);
      last = w;
      expect(floodWeightOf({ floodlit: false, elevationDeg: e })).toBe(0);
    }
    expect(floodWeightOf({ floodlit: true, elevationDeg: -15 })).toBe(1);
    // De día los focos son la relación de lux (≈2 %), no una segunda luz de día.
    expect(floodWeightOf({ floodlit: true, elevationDeg: 50, circuitId: "bahrain" })).toBeCloseTo(L.flood.trackLux.default / L.flood.dayLux, 9);
  });

  it("la exposición de noche busca un gris más bajo que la de día; la transmitancia de lluvia baja con la intensidad", () => {
    const day = exposureKeyOf(conditionWeightsOf({ dayWeight: 1, nightWeight: 0 }));
    const night = exposureKeyOf(conditionWeightsOf({ dayWeight: 0, nightWeight: 1 }));
    const twilight = exposureKeyOf(conditionWeightsOf({ dayWeight: 0, nightWeight: 0 }));
    expect(night).toBeLessThanOrEqual(twilight);
    expect(twilight).toBeLessThanOrEqual(day);
    expect(day).toBe(LOOK.exposure.key);
    let last = 2;
    for (let r = 0; r <= 30; r += 0.25) {
      expect(rainDimOf(r)).toBeLessThanOrEqual(last);
      last = rainDimOf(r);
    }
    expect(rainDimOf(0)).toBe(1);
    // Llovizna y tormenta ya no tienen la misma luz (hueco 6).
    expect(rainDimOf(12)).toBeLessThan(rainDimOf(0.15));
  });

  it("la nube de la transición es monótona en la vuelta y vale el estado siguiente en la línea", () => {
    const input = { stateNow: "cloudy", stateNext: "light" };
    let last = -1;
    for (let f = 0; f <= 1.0001; f += 0.02) {
      const c = cloudAt({ ...input, lapFrac: f });
      expect(c).toBeGreaterThanOrEqual(last - 1e-12);
      last = c;
    }
    expect(stateAt({ ...input, lapFrac: 1 })).toBe(4);
    expect(stateAt({ ...input, lapFrac: 0 })).toBe(1);
    expect(stateAt({ ...input, lapFrac: L.transition.blendFromLapFrac - 0.01 })).toBe(1);
    expect(blendOf(0.3)).toBe(0);
    // La lluvia que llega oscurece el cielo antes; sin lluvia que llegue, nada.
    expect(rainAheadDim({ ...input, lapFrac: 0.99 })).toBeGreaterThan(0);
    expect(rainAheadDim({ ...input, lapFrac: 0.99 })).toBeLessThanOrEqual(L.transition.rainAheadDim);
    expect(rainAheadDim({ stateNow: "light", stateNext: "heavy", lapFrac: 0.99 })).toBe(0);
    expect(rainAheadDim({ stateNow: "sunny", stateNext: "cloudy", lapFrac: 0.99 })).toBe(0);
  });

  it("la transición sale solo del timeline del motor (estado y lluvia por vuelta)", () => {
    const timeline = { states: [0, 0, 1, 4, 4], rain: [0, 0, 0, 1.5, 1.5] };
    expect(weatherAheadOf(timeline, 2, 0.8)).toEqual({ stateNow: 1, stateNext: 4, rainNow: 0, rainNext: 1.5, lapFrac: 0.8 });
    expect(weatherAheadOf(timeline, 4, 0.5)).toEqual({ stateNow: 4, stateNext: null, rainNow: 1.5, rainNext: null, lapFrac: 0.5 });
    expect(weatherAheadOf(null, 2, 0.5)).toBeNull();
    const w = lightWeatherOf(weatherAheadOf(timeline, 2, 0.8));
    expect(w.state).toBeGreaterThan(1);
    expect(w.rainMmH).toBeGreaterThan(0);
    expect(w.aheadDim).toBeGreaterThan(0);
  });
});

describe("era y coherencia histórica (SRS §6)", () => {
  it("focos solo en sus circuitos y años", () => {
    expect(floodlitFor("bahrain", 2013)).toBe(false);
    expect(floodlitFor("bahrain", 2014)).toBe(true);
    expect(floodlitFor("marina-bay", 2008)).toBe(true);
    expect(floodlitFor("las-vegas", 1982)).toBe(false);
    expect(floodlitFor("caesars-palace", 1982)).toBe(false);
    expect(floodlitFor("yas-marina", 2009)).toBe(true);
    expect(floodlitFor("sepang", 2009)).toBe(false);
    expect(floodlitFor("monza", 2024)).toBe(false);
  });

  it("recorriendo sites.json: ningún GP con focos antes de su año, y todo GP que sale a las 19:00 o más tarde tiene focos", () => {
    Object.entries(SITES.races).forEach(([year, rows]) => {
      rows.forEach(([circuitId, , startLocal]) => {
        const entry = L.floodlit.circuits.find((row) => row.circuitId === circuitId);
        if (floodlitFor(circuitId, Number(year))) expect(Number(year)).toBeGreaterThanOrEqual(entry.from);
        const hour = startLocal ? Number(startLocal.slice(0, 2)) : null;
        if (hour !== null && hour >= 19) expect([circuitId, year, floodlitFor(circuitId, Number(year))]).toEqual([circuitId, year, true]);
      });
    });
  });

  it("luz de lluvia por era y nunca faros", () => {
    expect(rainLightRuleFor(1980).rainLight).toBe(false);
    expect(rainLightRuleFor(1990).rainLight).toBe(true);
    expect(rainLightRuleFor(2012).endplates).toBe(false);
    expect(rainLightRuleFor(2012).harvestFlash).toBe(false);
    expect(rainLightRuleFor(2016).harvestFlash).toBe(true);
    const endFrom = L.carLights.eras.find((row) => row.endplates).from;
    expect(rainLightRuleFor(endFrom - 1).endplates).toBe(false);
    expect(rainLightRuleFor(endFrom).endplates).toBe(true);
    for (let y = 1950; y <= 2026; y += 1) expect(rainLightRuleFor(y).headlights).toBe(false);
  });
});

describe("casos reales (sites.json y el sol de la NOAA)", () => {
  it("Abu Dabi 2009: de día en la salida, de noche al final, y los focos suben", () => {
    const start = rigAt({ ref: "yas_marina", year: 2009, tau: 0 });
    const end = rigAt({ ref: "yas_marina", year: 2009, tau: 100 * 60 });
    expect(start.dayWeight).toBeGreaterThan(0.5);
    expect(end.dayWeight).toBe(0);
    expect(end.floodWeight).toBeGreaterThan(start.floodWeight);
    expect(end.key.from).toBe("flood");
    expect(start.key.from).toBe("sun");
  });

  it("una carrera al atardecer sin focos se oscurece sin ellos (Sepang a las 17:00, como en 2009)", () => {
    // sites.json da 15:00 para Sepang 2009 (climate.json, pending); la salida real fue a las 17:00 (memoria):
    // la sesión la fija aquí para comprobar el oscurecer sin focos.
    const session = { circuitId: "sepang", date: "2009-04-05", startLocal: "17:00" };
    // La bandera roja de 2009 llegó hacia las 18:00 con tormenta y el sol ya bajo: la luz baja con el reloj,
    // sin focos; a la puesta (unas 19:20) el cielo pasa al crepúsculo.
    let last = Infinity;
    let lastHemi = Infinity;
    for (let tau = 0; tau <= 150 * 60; tau += 600) {
      const rig = rigAt({ ref: "sepang", year: 2009, tau, session, state: "heavy", rainMmH: 12 });
      expect(rig.sun.intensity).toBeLessThanOrEqual(last + 1e-12);
      expect(rig.hemi.intensity).toBeLessThanOrEqual(lastHemi + 1e-12);
      expect(rig.floodWeight).toBe(0);
      expect(rig.flood.on).toBe(false);
      last = rig.sun.intensity;
      lastHemi = rig.hemi.intensity;
    }
    const dusk = rigAt({ ref: "sepang", year: 2009, tau: 150 * 60, session, state: "heavy", rainMmH: 12 });
    expect(dusk.dayWeight).toBeLessThan(1);
    expect(dusk.sun.intensity).toBeLessThan(rigAt({ ref: "sepang", year: 2009, tau: 0, session, state: "heavy", rainMmH: 12 }).sun.intensity);
  });

  it("Singapur 2008: noche plena toda la carrera", () => {
    for (let tau = 0; tau <= 120 * 60; tau += 900) {
      const rig = rigAt({ ref: "marina_bay", year: 2008, tau });
      expect(rig.dayWeight).toBe(0);
      expect(rig.floodWeight).toBe(1);
      expect(rig.key.from).toBe("flood");
    }
  });

  it("Baréin 2014: los libres de las 14:30 son de día aunque el GP sea nocturno", () => {
    const fp1 = rigAt({ ref: "bahrain", year: 2014, session: { circuitId: "bahrain", date: "2014-04-04", startLocal: "14:30" } });
    expect(fp1.dayWeight).toBe(1);
    expect(fp1.key.from).toBe("sun");
    expect(fp1.flood.on).toBe(true);
    expect(fp1.floodWeight).toBeLessThan(0.05);
    const race = rigAt({ ref: "bahrain", year: 2014, tau: 30 * 60 });
    expect(race.dayWeight).toBe(0);
  });

  it("el sol de la vista es el del motor (±0,5°) cuando el motor da su altura", () => {
    // engine/weather lleva la altura verdadera del sol por vuelta con el mismo algoritmo NOAA (GS-14).
    const ctx = lookContextFor({ circuit: { ref: "shanghai" }, year: 2024, tau: 0 });
    // eslint-disable-next-line global-require
    const { solarPosition } = require("../sky");
    const view = lookAt(ctx).sun.elevationDeg;
    const truth = solarPosition({ lat: ctx.lat, lon: ctx.lon, date: ctx.date, hour: ctx.hour, tzHours: ctx.tzHours });
    expect(Math.abs(view - truth.trueElevationDeg)).toBeLessThan(0.5);
  });
});

describe("determinismo (RNF-05)", () => {
  it("mismas entradas, mismo rig y mismas nubes; sin Math.random", () => {
    const spy = jest.spyOn(Math, "random");
    const a = rigAt({ ref: "yas_marina", year: 2012, tau: 1800, state: "cloudy", rainMmH: 0.15 });
    const b = rigAt({ ref: "yas_marina", year: 2012, tau: 1800, state: "cloudy", rainMmH: 0.15 });
    expect(a).toEqual(b);
    expect(cloudCookieOffset({ seedText: "yas-marina|2012-11-04", tau: 321 })).toEqual(cloudCookieOffset({ seedText: "yas-marina|2012-11-04", tau: 321 }));
    expect(cloudLightAt({ seedText: "monza|2024-09-01", tau: 99, x: 10, z: 20, cloud: 0.69 })).toBe(cloudLightAt({ seedText: "monza|2024-09-01", tau: 99, x: 10, z: 20, cloud: 0.69 }));
    expect(flashPhaseOf(7, "car-1")).toBe(flashPhaseOf(7, "car-1"));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("las nubes pasan: con cielo nuboso la luz del sol sube y baja con el reloj, nunca negativa; sin ellas, 1", () => {
    const wind = cloudWindOf("monza|2024-09-01");
    const speed = Math.hypot(wind.x, wind.z);
    expect(speed).toBeGreaterThanOrEqual(L.cloudShadow.windMps[0]);
    expect(speed).toBeLessThanOrEqual(L.cloudShadow.windMps[1]);
    const values = [];
    for (let tau = 0; tau <= 3600; tau += 30) values.push(cloudLightAt({ seedText: "monza|2024-09-01", tau, cloud: 0.69 }));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.2);
    expect(cloudLightAt({ seedText: "monza|2024-09-01", tau: 50, cloud: 0.19 })).toBe(1);
    expect(cloudLightAt({ seedText: "monza|2024-09-01", tau: 50, cloud: 0.69, quality: "low" })).toBe(1);
  });
});

describe("luces de lluvia de los coches", () => {
  it("encendida con intermedios en 2012 y apagada con medios en seco", () => {
    expect(rainLightLevel({ year: 2012, compound: "inter" })).toBe(1);
    expect(rainLightLevel({ year: 2012, compound: "wet" })).toBe(1);
    expect(rainLightLevel({ year: 2012, compound: "medium", waterMm: 0 })).toBe(0);
    expect(rainLightLevel({ year: 1980, compound: "wet" })).toBe(0);
  });

  it("sin compuesto, la regla del motor (tyreForDepth del agua de la trazada)", () => {
    const wetMm = 5;
    expect(tyreForDepth(wetMm, 2012)).not.toBeNull();
    expect(rainLightLevel({ year: 2012, waterMm: wetMm })).toBe(1);
    expect(rainLightLevel({ year: 2012, waterMm: 0.001 })).toBe(tyreForDepth(0.001, 2012) ? 1 : 0);
    // Sin compuesto ni agua: la lluvia de respaldo.
    expect(rainLightLevel({ year: 2012, rainMmH: 1.5 })).toBe(1);
    expect(rainLightLevel({ year: 2012, rainMmH: 0 })).toBe(0);
  });

  it("parpadea al recuperar energía solo con la pose que lo dice y en una era que lo tiene; y con el limitador en su era", () => {
    const frames = (input) => Array.from({ length: 40 }, (_, k) => rainLightLevel({ ...input, tau: k / 40 }));
    const flash16 = frames({ year: 2016, compound: "soft", waterMm: 0, harvesting: true });
    expect(new Set(flash16).size).toBe(2);
    expect(frames({ year: 2012, compound: "soft", waterMm: 0, harvesting: true }).every((v) => v === 0)).toBe(true);
    expect(frames({ year: 2016, compound: "soft", waterMm: 0 }).every((v) => v === 0)).toBe(true);
    // Review 3 (SRS §6): with the limiter only from carLights.pitLimiterFlash.fromYear, with a pit speed limit
    // and in the engine's limited-zone phases; 2016 at Monza has 80 km/h (era-defaults.json pitLaneSpeed).
    expect(new Set(frames({ year: 2016, compound: "soft", waterMm: 0, pitPhase: "LIMITER", pitLimitKmh: 80 })).size).toBe(2);
  });

  it("revisión 3: el limitador solo en su era, con límite de velocidad y en la fase del motor (nunca frenando en la entrada)", () => {
    const frames = (input) => Array.from({ length: 40 }, (_, k) => rainLightLevel({ compound: "soft", waterMm: 0, ...input, tau: k / 40 }));
    const flashes = (input) => new Set(frames(input)).size === 2;
    const from = L.carLights.pitLimiterFlash.fromYear;
    // The limit of the season from the engine's rules (era-defaults.json pitLaneSpeed): none before Monaco 1994.
    expect(pitLimitKmhFor(1990, { circuitId: "monza" })).toBeNull();
    expect(pitLimitKmhFor(2016, { circuitId: "monza" })).toBe(80);
    expect(pitLimitKmhFor(2016, { circuitId: "monaco" })).toBe(60);
    // In its era, every phase of the limited zone flashes; the entry road (braking for the line) and the exit do not.
    L.carLights.pitLimiterFlash.phases.forEach((phase) => expect(flashes({ year: 2016, pitPhase: phase, pitLimitKmh: 80 })).toBe(true));
    expect(flashes({ year: 2016, pitPhase: "ENTRY_ROAD", pitLimitKmh: 80 })).toBe(false);
    expect(flashes({ year: 2016, pitPhase: "EXIT_ROAD", pitLimitKmh: 80 })).toBe(false);
    expect(flashes({ year: 2016, pitPhase: null, pitLimitKmh: 80 })).toBe(false);
    // Before the era of the limiter flash (a rain light, a speed limit, but no flash): never.
    expect(flashes({ year: from - 1, pitPhase: "LIMITER", pitLimitKmh: pitLimitKmhFor(from - 1, { circuitId: "monza" }) })).toBe(false);
    // A season without a pit speed limit has no limiter to flash with (engine phase LIMITER still exists).
    expect(flashes({ year: 2016, pitPhase: "LIMITER", pitLimitKmh: null })).toBe(false);
    // Every season from 1950: never a limiter flash in a year with no pit speed limit or before fromYear.
    for (let year = 1950; year <= 2026; year += 1) {
      const limit = pitLimitKmhFor(year, { circuitId: "monza" });
      const on = flashes({ year, pitPhase: "LIMITER", pitLimitKmh: limit });
      if (on) {
        expect(year).toBeGreaterThanOrEqual(from);
        expect(limit).toBeGreaterThan(0);
      }
    }
    // The pose's phase: the worker trail's pitPhase, or stepRace's pit.phase.
    expect(pitPhaseOf({ pitPhase: "LIMITER" })).toBe("LIMITER");
    expect(pitPhaseOf({ pit: { phase: "BOX_APPROACH" } })).toBe("BOX_APPROACH");
    expect(pitPhaseOf({ inPit: true })).toBeNull();
  });

  it("menor: la recuperación de energía es la señal instantánea del motor (rastro hv o energy.harvestKw), nunca un modo ERS", () => {
    expect(harvestingOf({ harvesting: true })).toBe(true);
    expect(harvestingOf({ energy: { harvestKw: 120 } })).toBe(true);
    expect(harvestingOf({ energy: { harvestKw: 0 } })).toBe(false);
    // The pose has no ersMode: a mode the engine does not send is not a signal.
    expect(harvestingOf({ ersMode: "recharge" })).toBe(false);
    expect(harvestingOf(null)).toBe(false);
  });

  it("menor: la regla de la era se cachea (sin búsqueda por fotograma)", () => {
    expect(rainLightRuleFor(2016)).toBe(rainLightRuleFor(2016));
    expect(rainLightRuleFor(2016).limiterFlash).toBe(true);
    expect(rainLightRuleFor(1980).rainLight).toBe(false);
  });

  it("cada coche lleva su propio material de luz; un GLB recibe la suya en la cola", () => {
    const shared = new THREE.MeshStandardMaterial({ emissive: "#ff0000", emissiveIntensity: 1.6 });
    const make = () => {
      const car = new THREE.Group();
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), shared);
      lamp.name = "rain-light";
      car.add(lamp);
      car.userData.spec = { rear: -1.6 };
      return car;
    };
    const a = make();
    const b = make();
    const la = attachRainLights(a, { year: 2012 });
    const lb = attachRainLights(b, { year: 2012 });
    la.set(1);
    lb.set(0);
    expect(a.getObjectByName("rain-light").material).not.toBe(shared);
    expect(a.getObjectByName("rain-light").material.emissiveIntensity).toBe(L.carLights.emissiveOn);
    expect(b.getObjectByName("rain-light").material.emissiveIntensity).toBe(L.carLights.emissiveOff);
    expect(shared.emissiveIntensity).toBe(1.6);
    const glb = make();
    attachRainLights(glb, { year: 2012, asset: { metrics: { tailZ: 1 } } });
    expect(glb.getObjectByName("rain-light-own")).toBeTruthy();
    const old = make();
    attachRainLights(old, { year: 1980, asset: { metrics: { tailZ: 1 } } });
    expect(old.getObjectByName("rain-light-own")).toBeUndefined();
  });
});

describe("coche mojado (sin tocar el albedo, SRS 3.3)", () => {
  it("más brillo con la humedad, monótono, y vuelve a seco", () => {
    let last = 2;
    for (let w = 0; w <= 1.0001; w += 0.05) {
      const p = wetPaintFor(w);
      expect(p.roughnessMul).toBeLessThanOrEqual(last + 1e-12);
      last = p.roughnessMul;
    }
    expect(wetPaintFor(0).roughnessMul).toBe(1);
    const paint = new THREE.MeshPhysicalMaterial({ color: "#c8102e", roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
    const tyre = new THREE.MeshStandardMaterial({ color: "#141416", roughness: 0.92 });
    const car = new THREE.Group();
    car.add(new THREE.Mesh(new THREE.BoxGeometry(), paint));
    car.add(new THREE.Mesh(new THREE.BoxGeometry(), tyre));
    const list = paintMaterialsOf(car);
    expect(list).toEqual([paint]);
    const colour = paint.color.getHex();
    applyWetPaint(paint, wetPaintFor(1));
    applyWetPaint(paint, wetPaintFor(1));
    expect(paint.roughness).toBeCloseTo(0.32 * L.wetCar.roughnessMul, 9);
    expect(paint.clearcoatRoughness).toBeCloseTo(L.wetCar.clearcoatRoughness, 9);
    expect(paint.color.getHex()).toBe(colour);
    restoreDry(list);
    expect(paint.roughness).toBe(0.32);
    expect(paint.clearcoatRoughness).toBe(0.12);
  });
});

describe("focos, entorno y post", () => {
  const circuit = {
    length: 5000,
    points: Array.from({ length: 500 }, (_, i) => ({ x: Math.cos((i / 500) * Math.PI * 2) * 800, y: Math.sin((i / 500) * Math.PI * 2) * 800 })),
    heading: Array.from({ length: 500 }, (_, i) => (i / 500) * Math.PI * 2 + Math.PI / 2),
  };

  it("postes fuera de la recta principal, a su distancia de la pista, y los más cercanos primero", () => {
    const poles = floodPolesFor(circuit);
    expect(poles.length).toBeGreaterThan(10);
    poles.forEach((pole) => {
      expect(pole.share).toBeGreaterThanOrEqual(L.flood.excludeShare[0]);
      expect(pole.share).toBeLessThanOrEqual(L.flood.excludeShare[1]);
      expect(Math.hypot(pole.x - pole.cx, pole.z - pole.cz)).toBeCloseTo(L.flood.poleLateralM, 6);
    });
    const near = nearestPoles({ x: poles[3].x, z: poles[3].z }, poles, 3);
    expect(near[0]).toBe(3);
    expect(near).toHaveLength(3);
  });

  it("el entorno se regenera solo cuando cambia de verdad", () => {
    const rig = rigAt({ ref: "yas_marina", year: 2012, tau: 0 });
    const key = envKeyOf(rig);
    expect(envIsStale(null, rig)).toBe(true);
    expect(envIsStale(key, rig)).toBe(false);
    const later = rigAt({ ref: "yas_marina", year: 2012, tau: 90 * 60 });
    expect(envIsStale(key, later)).toBe(true);
    // De noche con focos la escena del entorno lleva la corona de lámparas; de día, el disco del sol.
    const night = environmentSceneFor(later);
    const day = environmentSceneFor(rigAt({ ref: "monza", year: 2024, tau: 0 }));
    expect(night.scene.children.length).toBeGreaterThan(day.scene.children.length);
    night.dispose();
    day.dispose();
  });

  it("bloom: nunca en low, en medium solo de noche, en high siempre; el plan de post lo pone antes del tone mapping", () => {
    expect(bloomActiveFor("low", 1)).toBe(false);
    expect(bloomActiveFor("medium", 0)).toBe(false);
    expect(bloomActiveFor("medium", 1)).toBe(true);
    expect(bloomActiveFor("high", 0)).toBe(true);
    expect(postPlanFor("low", { bloom: true })).toEqual([]);
    expect(postPlanFor("medium", { bloom: true })).toEqual(["render", "motionBlur", "bloom", "output", "grade"]);
    expect(postPlanFor("medium")).toEqual(["render", "motionBlur", "output", "grade"]);
    expect(rigAt({ ref: "marina_bay", year: 2012, quality: "medium" }).bloom.enabled).toBe(true);
    expect(rigAt({ ref: "monza", year: 2024, quality: "medium" }).bloom.enabled).toBe(false);
  });

  it("grading y exposición: el día es el de siempre y la noche no levanta los negros", () => {
    const day = rigAt({ ref: "monza", year: 2024 });
    const g = gradeFor({ cloud: day.cloud, profile: day.grade });
    const old = gradeFor(day.cloud);
    expect(g.lift).toBeCloseTo(old.lift, 9);
    expect(g.gamma).toBeCloseTo(old.gamma, 9);
    expect(g.saturation).toBeCloseTo(old.saturation, 9);
    const night = rigAt({ ref: "marina_bay", year: 2012 });
    expect(night.grade.lift).toBeLessThan(day.grade.lift);
    // A la misma luminancia la noche pide menos EV que el día (no la aclara hacia un gris).
    expect(targetEvFor(0.05, LOOK.exposure, night.exposureKey)).toBeLessThan(targetEvFor(0.05, LOOK.exposure, day.exposureKey));
  });

  it("el spray y las rayas se oscurecen de noche sin focos y bajo la tormenta", () => {
    const sunny = lightRigFor({ look: lookWith(50, 0.19) });
    const storm = lightRigFor({ look: lookWith(50, 1), rainMmH: 12 });
    const dark = lightRigFor({ look: lookWith(-20, 1), rainMmH: 5 });
    expect(storm.particles.lum).toBeLessThan(sunny.particles.lum);
    expect(dark.particles.lum).toBeLessThan(storm.particles.lum);
    expect(dark.particles.lum).toBeGreaterThanOrEqual(L.particles.minLum);
  });

  it("color de los focos por Planck: más cálido a menos kelvin", () => {
    const warm = kelvinToRgb(3000);
    const cool = kelvinToRgb(8000);
    const r = (hex) => parseInt(hex.slice(1, 3), 16);
    const b = (hex) => parseInt(hex.slice(5, 7), 16);
    expect(r(warm) - b(warm)).toBeGreaterThan(r(cool) - b(cool));
    expect(kelvinToRgb(6500)).toMatch(HEX);
  });
});

describe("sesiones con su propia hora (hueco 10)", () => {
  it("la fecha es la de la carrera más el día del reloj de la sesión, y el huso el del GP", () => {
    expect(addDays("2014-04-06", -2)).toBe("2014-04-04");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    const s = sessionLookOf({ clock: { day: -2, seconds: 14.5 * 3600 }, raceDate: "2014-04-06", circuitId: "bahrain", year: 2014 });
    expect(s).toEqual({ circuitId: "bahrain", date: "2014-04-04", startLocal: "14:30", tzHours: 3 });
    expect(sessionLookOf({ clock: null, raceDate: "2014-04-06" })).toBeNull();
  });
});
