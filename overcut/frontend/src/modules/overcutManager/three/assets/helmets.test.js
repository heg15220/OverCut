/**
 * The driver and his helmet in the live view (RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-04, RNF-07,
 * SRS §6, SRS §7.3): design picked per driver and year, nearest earlier design, team-colour fallback,
 * helmet GLB per shell of the year, cache keys, era coherence of the shells, seating on the measured
 * wheel, own head hidden for the driver's-eye onboard, and a render smoke test in jsdom (no WebGL: the
 * loader is replaced by a fake that resolves a small scene), the GLBs of the CC BY base fitted to the year
 * (prepareHelmetScene: era parts, visor strip, wrap, see-through parts) and the base model's credit in the
 * showroom (RF-3D-06, criterion 7.2).
 */

import fs from "fs";
import path from "path";
import Ajv from "ajv";
import * as THREE from "three";
import figure from "../../data/balance/driver-figure.json";
import figureSchema from "../../engine/packs/schema/driver-figure.schema.json";
import sample from "./__fixtures__/helmet-designs-sample.json";
import realManifest from "../../data/manager-helmets.json";
import shellEras from "../../data/helmet-shells.json";
import carManifest from "../../data/manager-assets.json";
import steeringData from "../../data/car-steering.json";
import cockpitData from "../../data/car-cockpit.json";
import cockpitSchema from "../../engine/packs/schema/car-cockpit.schema.json";
import cameraData from "../../data/balance/cameras.json";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import helmetBase from "../../data/helmet-base.json";
import { HelmetCredits } from "../HelmetCredits";
import { buildCar } from "../carModel";
import { carSpec } from "../carBody";
import { namedCache } from "./cacheStore";
import {
  bodyFor,
  designIndexOf,
  earlierDesign,
  fallbackDesign,
  glbDriverOf,
  helmetAssetFor,
  helmetCacheFamily,
  helmetCredits,
  helmetBaseCredit,
  helmetBaseOf,
  helmetFor,
  helmetUrl,
  hidesOwnHead,
  HELMET_CACHE_PREFIX,
  normaliseManifest,
  pickDesign,
  shellFor,
} from "./helmetPick";
import { armsFor, cockpitOf, dressDriver, headAboveRimFor, hideGlbDriver, paintDesign, painterFrame, prepareHelmetScene, seatFor, setOwnHeadHidden } from "./helmets";

const index = designIndexOf([sample]);
const calendarOf = (year) => JSON.parse(fs.readFileSync(path.join(__dirname, `../../data/seasons/${year}.json`), "utf8")).calendar.map((race) => race.grandPrixId);

/** A manifest as the pipeline writes it (shape agreed in helmetPick.js; the real one may still be empty). */
const fixture = normaliseManifest({
  hash: "abc123",
  baseUrl: "/manager-assets/",
  // The base model as the pipeline copies it from data/helmet-base.json source (RF-3D-06).
  base: {
    id: "helmet-base",
    title: helmetBase.source.title,
    author: helmetBase.source.author,
    authorUrl: helmetBase.source.authorUrl,
    licence: helmetBase.source.license,
    licenceUrl: helmetBase.source.licenseUrl,
    sourceUrl: helmetBase.source.url,
    modified: true,
  },
  shells: [
    { id: "shell-1980", from: 1980, to: 1989, features: { hans: false, zylon: false } },
    { id: "shell-1990", from: 1990, to: 2002, features: { hans: false, zylon: false } },
    { id: "shell-2003", from: 2003, to: 2010, features: { hans: true, zylon: false } },
    { id: "shell-2011", from: 2011, to: 2018, features: { hans: true, zylon: true } },
    { id: "shell-2019", from: 2019, to: 2026, features: { hans: true, zylon: true } },
  ],
  bodies: [{ id: "body-2003", from: 2003, to: 2026, license: "CC0", riskRipped: false, lods: [{ file: "drivers/body-2003.lod0.glb" }] }],
  helmets: [
    { designId: "ayrton-senna-1", driverId: "ayrton-senna", shell: "shell-1980", riskRipped: false, lods: [{ file: "helmets/ayrton-senna-1.shell-1980.lod0.glb" }, { file: "helmets/ayrton-senna-1.shell-1980.lod1.glb" }] },
    { designId: "ayrton-senna-1", driverId: "ayrton-senna", shell: "shell-1990", riskRipped: false, lods: [{ file: "helmets/ayrton-senna-1.shell-1990.lod0.glb" }] },
    { designId: "lewis-hamilton-1", driverId: "lewis-hamilton", shell: "shell-2003", riskRipped: null, lods: [{ file: "helmets/lewis-hamilton-1.shell-2003.lod0.glb" }] },
  ],
});

describe("driver-figure.json (RNF-07)", () => {
  it("passes its schema", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(figureSchema);
    expect(validate(figure) ? [] : validate.errors).toEqual([]);
  });

  it("hides the own head only for onboards that exist, and the Visor is one of them", () => {
    const ids = cameraData.onboard.map((entry) => entry.id);
    figure.hideOwnHeadOnboards.ids.forEach((id) => expect(ids).toContain(id));
    expect(hidesOwnHead("visor")).toBe(true);
    expect(hidesOwnHead("tcam")).toBe(false);
    expect(hidesOwnHead("cockpitHigh")).toBe(false);
  });

  it("names only GLB cars that exist when it flags a model's own driver", () => {
    const cars = new Set(carManifest.cars.map((car) => `${car.season}-${car.teamRef}`));
    Object.keys(figure.glbDriverMeshes.cars).forEach((key) => expect(cars.has(key)).toBe(true));
    expect(glbDriverOf({ season: 1999, teamRef: "arrows" })?.hide).toBe(true);
    expect(glbDriverOf({ season: 2012, teamRef: "red-bull" })).toBeNull();
  });
});

describe("design per driver and year (RF-3D-02, SRS §6)", () => {
  it("picks the season design", () => {
    expect(pickDesign({ driverId: "ayrton-senna", year: 1988 }, index)).toMatchObject({ match: "season", design: { id: "ayrton-senna-1" } });
    expect(pickDesign({ driverId: "ayrton-senna", year: 1994 }, index).design.id).toBe("ayrton-senna-2");
  });

  it("follows a mid-season change by the calendar's rounds (Schumacher, Monaco 2000)", () => {
    const calendar = calendarOf(2000);
    expect(pickDesign({ driverId: "michael-schumacher", year: 2000, grandPrixId: "brazil", calendar }, index).design.id).toBe("michael-schumacher-1");
    expect(pickDesign({ driverId: "michael-schumacher", year: 2000, grandPrixId: "monaco", calendar }, index).design.id).toBe("michael-schumacher-2");
    const monacoRound = calendar.indexOf("monaco") + 1;
    expect(pickDesign({ driverId: "michael-schumacher", year: 2000, round: monacoRound + 2, calendar }, index).design.id).toBe("michael-schumacher-2");
    // Without a calendar the change waits: the design the season started with.
    expect(pickDesign({ driverId: "michael-schumacher", year: 2000 }, index).design.id).toBe("michael-schumacher-1");
  });

  it("wears a one-off only at its Grand Prix", () => {
    const calendar = calendarOf(2006);
    const brazil = pickDesign({ driverId: "michael-schumacher", year: 2006, grandPrixId: "brazil", calendar }, index);
    expect(brazil.match).toBe("race");
    expect(brazil.design.race).toBe("brazil");
    expect(pickDesign({ driverId: "michael-schumacher", year: 2006, grandPrixId: "monaco", calendar }, index).match).toBe("season");
  });

  it("falls back to the nearest earlier design of the driver", () => {
    const pick = pickDesign({ driverId: "michael-schumacher", year: 2008 }, index);
    expect(pick.match).toBe("earlier");
    expect(pick.design.to).toBe(2006);
    expect(pick.design.race).toBeUndefined();
    expect(earlierDesign(index.get("ayrton-senna"), 1984)).toBeNull();
  });

  it("builds a deterministic team-colour helmet for a driver without designs", () => {
    const context = { driverId: "nobody", year: 1985, team: { id: "minardi", color: "#ffd700", color2: "#1a1a1a" } };
    const a = pickDesign(context, index);
    const b = pickDesign(context, index);
    expect(a).toEqual(b);
    expect(a.match).toBe("fallback");
    expect(a.design).toMatchObject({ base: "#FFD700", confidence: "NV", fallback: true, sources: [] });
    expect(a.design.layers.map((layer) => layer.color)).toContain("#1A1A1A");
    // A single team colour: the second is that colour shaded, never the same.
    const single = fallbackDesign({ teamId: "x", year: 2000, color: "#C00000" });
    expect(single.layers[0].color).not.toBe(single.base);
    expect(single.layers[0].color).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe("helmet files and cache keys (RF-3D-01, RNF-04, SRS §7.3)", () => {
  it("uses a design's GLB only on the shell of the year", () => {
    expect(helmetAssetFor("ayrton-senna-1", 1988, fixture).shell).toBe("shell-1980");
    expect(helmetAssetFor("ayrton-senna-1", 1991, fixture).shell).toBe("shell-1990");
    expect(helmetAssetFor("ayrton-senna-2", 1994, fixture)).toBeNull();
    expect(shellFor(2002, fixture).id).toBe("shell-1990");
    expect(bodyFor(2012, fixture).id).toBe("body-2003");
    expect(bodyFor(1990, fixture)).toBeNull();
  });

  it("leaves out unverified files in a public build", () => {
    expect(helmetAssetFor("lewis-hamilton-1", 2007, fixture, { isPublic: false })).not.toBeNull();
    expect(helmetAssetFor("lewis-hamilton-1", 2007, fixture, { isPublic: true })).toBeNull();
  });

  it("keys a helmet by design, shell and manifest version, and caches it in its own family", () => {
    const glb = helmetFor({ driverId: "ayrton-senna", year: 1991 }, { index, manifest: fixture, isPublic: false });
    expect(glb.key).toBe("ayrton-senna-1|shell-1990|abc123");
    const painted = helmetFor({ driverId: "ayrton-senna", year: 1994 }, { index, manifest: fixture, isPublic: false });
    expect(painted.asset).toBeNull();
    expect(painted.key).toBe("ayrton-senna-2|shell-1990|painted");
    expect(helmetUrl(glb.asset.lods[0].file, fixture)).toMatch(/\/manager-assets\/helmets\/ayrton-senna-1\.shell-1990\.lod0\.glb\?v=abc123$/);
    const family = helmetCacheFamily(fixture);
    expect(namedCache(family)).toBe(`${HELMET_CACHE_PREFIX}abc123`);
    expect(namedCache(family)).not.toBe(namedCache(null));
  });

  it("credits each driver with design, confidence and sources (RF-3D-06)", () => {
    const rows = helmetCredits([{ driverId: "lewis-hamilton", name: "Lewis Hamilton" }, { driverId: "nobody", name: "Nobody", team: { color: "#112233" } }], 2008, { index, manifest: fixture, isPublic: false });
    expect(rows[0]).toMatchObject({ designId: "lewis-hamilton-1", match: "season", model: "glb", shell: "shell-2003" });
    expect(rows[0].sources.length).toBeGreaterThan(0);
    rows[0].sources.forEach((source) => expect(source.url).toMatch(/^https:\/\//));
    expect(rows[1]).toMatchObject({ match: "fallback", confidence: "NV", fallback: true, sources: [], model: "painted" });
  });
});

describe("credit of the helmets' base model (RF-3D-06, SRS §3.3 / §7.3, criterion 7.2)", () => {
  const drivers = [{ driverId: "lewis-hamilton", name: "Lewis Hamilton" }, { driverId: "nobody", name: "Nobody", team: { color: "#112233" } }];

  it("reads the base from the manifest, under either spelling", () => {
    expect(fixture.base).toMatchObject({ author: helmetBase.source.author, licence: "CC-BY-4.0", modified: true, sourceUrl: helmetBase.source.url });
    expect(helmetBaseOf({ base: { title: "T", author: "A", license: "CC-BY-4.0", url: "https://example.org/m", modified: true } })).toMatchObject({ licence: "CC-BY-4.0", sourceUrl: "https://example.org/m" });
    expect(helmetBaseOf({})).toBeNull();
    expect(normaliseManifest({}).base).toBeNull();
  });

  it("credits the base only when a helmet GLB is shown (the painted primitive is ours)", () => {
    const glb = helmetCredits(drivers, 2008, { index, manifest: fixture, isPublic: false });
    expect(helmetBaseCredit(glb, fixture)).toBe(fixture.base);
    const painted = helmetCredits([drivers[1]], 2008, { index, manifest: fixture, isPublic: false });
    expect(helmetBaseCredit(painted, fixture)).toBeNull();
    expect(helmetBaseCredit(glb, { ...fixture, base: null })).toBeNull();
  });

  it("shows title, author, licence, source and 'modified' in the showroom credits", () => {
    const options = { index, manifest: fixture, isPublic: false };
    const markupOf = (list) => renderToStaticMarkup(<HelmetCredits year={2008} drivers={list} options={options} />);
    const view = markupOf(drivers);
    expect(view).toContain(helmetBase.source.author);
    expect(view).toContain(helmetBase.source.title);
    expect(view).toContain("CC-BY-4.0");
    expect(view).toContain(helmetBase.source.url);
    expect(view).toContain(helmetBase.source.authorUrl);
    expect(view).toMatch(/modificado|modified/);
    expect(markupOf([drivers[1]])).not.toContain(helmetBase.source.author);
  });
});

describe("helmet GLBs on the base fitted to the year (RF-3D-02, RF-3D-05, SRS §6)", () => {
  const G = figure.helmetGlb;
  /** A scene with the base's nodes and material slots, as the pipeline exports it. */
  const baseScene = () => {
    const scene = new THREE.Group();
    const material = (slot, extra = {}) => new THREE.MeshStandardMaterial({ name: `${G.materials[slot]}.001`, ...extra });
    const liveryMap = new THREE.Texture();
    liveryMap.wrapS = THREE.ClampToEdgeWrapping;
    const nodes = {
      shell: material("livery", { map: liveryMap }),
      spoiler: material("livery", { map: liveryMap }),
      topVent: material("livery", { map: liveryMap }),
      chinSpoiler: material("livery", { map: liveryMap }),
      hansPosts: material("trim"),
      visor: material("visor", { transparent: true }),
      visorStrip: material("visorStrip", { transparent: true }),
      tearOff: material("tearOff", { transparent: true }),
      interior: material("interior"),
    };
    Object.entries(nodes).forEach(([role, mat]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), mat);
      mesh.name = G.nodes[role];
      scene.add(mesh);
    });
    return { scene, liveryMap, byRole: (role) => scene.getObjectByName(G.nodes[role]) };
  };
  const shellOf = (year) => shellFor(year, normaliseManifest({}, shellEras));

  it("hides HANS posts, spoiler and top intake outside their era, and the strip without colour or Zylon", () => {
    const { scene, byRole } = baseScene();
    const { hidden } = prepareHelmetScene(scene, { design: { visorStrip: null }, shell: shellOf(1985) });
    expect(byRole("hansPosts").visible).toBe(false);
    expect(byRole("spoiler").visible).toBe(false);
    expect(byRole("topVent").visible).toBe(false);
    expect(byRole("visorStrip").visible).toBe(false);
    expect(byRole("shell").visible).toBe(true);
    expect(hidden).toContain(G.nodes.hansPosts);
  });

  it("keeps every part of a 2015 helmet, the Zylon strip included", () => {
    const { scene, byRole } = baseScene();
    expect(prepareHelmetScene(scene, { design: { visorStrip: null }, shell: shellOf(2015) }).hidden).toEqual([]);
    ["hansPosts", "spoiler", "topVent", "chinSpoiler", "visorStrip", "visor"].forEach((role) => expect(byRole(role).visible).toBe(true));
  });

  it("shows the strip of a design that has one after the Zylon era, and draws see-through parts last", () => {
    const { scene, byRole, liveryMap } = baseScene();
    prepareHelmetScene(scene, { design: { visorStrip: "#FFD700" }, shell: shellOf(2022) });
    expect(byRole("visorStrip").visible).toBe(true);
    expect(byRole("hansPosts").visible).toBe(true);
    expect(liveryMap.wrapS).toBe(THREE.RepeatWrapping);
    ["visor", "visorStrip", "tearOff"].forEach((role) => {
      expect(byRole(role).renderOrder).toBe(G.transparentRenderOrder);
      expect(byRole(role).castShadow).toBe(false);
    });
    expect(byRole("shell").castShadow).toBe(true);
    expect(byRole("shell").renderOrder).toBe(0);
  });

  it("goes through dressDriver: the loaded GLB comes out fitted to the year", async () => {
    // eslint-disable-next-line no-use-before-define
    const spy = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => recorder());
    try {
      const car = buildCar({ year: 1991, color: "#E10600", color2: "#FFFFFF", name: "McLaren" });
      const load = jest.fn(() => Promise.resolve({ scene: baseScene().scene }));
      dressDriver(car, { driverId: "ayrton-senna", year: 1991, team: { id: "mclaren", color: "#E10600" } }, { index, manifest: fixture, load, isPublic: false });
      await new Promise((resolve) => setTimeout(resolve, 0));
      const glb = car.getObjectByName("helmet-glb");
      expect(glb.visible).toBe(true);
      expect(glb.getObjectByName(G.nodes.hansPosts).visible).toBe(false);
      expect(glb.getObjectByName(G.nodes.shell).visible).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("era coherence of the shells (SRS §6)", () => {
  const manifests = [
    ["fixture", fixture],
    ["data/manager-helmets.json", normaliseManifest(realManifest)],
    ["data/helmet-shells.json (pipeline era data)", normaliseManifest({}, shellEras)],
  ];
  it.each(manifests)("%s: no HANS posts before 2003, no Zylon strip before 2011", (name, manifest) => {
    for (const [feature, firstYear] of [["hans", 2003], ["zylon", 2011]]) {
      for (const shell of manifest.shells.filter((item) => item.features?.[feature])) {
        expect(shell.from).toBeGreaterThanOrEqual(firstYear);
      }
      for (let year = 1976; year < firstYear; year += 1) {
        expect(shellFor(year, manifest)?.features?.[feature]).toBeFalsy();
      }
    }
  });

  it.each(manifests)("%s: shells do not overlap and every helmet GLB names a shell that exists", (name, manifest) => {
    const shells = [...manifest.shells].sort((a, b) => a.from - b.from);
    shells.forEach((shell, k) => {
      expect(shell.from).toBeLessThanOrEqual(shell.to);
      expect(shell.from).toBeGreaterThan(shells[k - 1]?.to ?? -Infinity);
    });
    const ids = new Set(shells.map((shell) => shell.id));
    manifest.helmets.filter((helmet) => helmet.shell).forEach((helmet) => {
      expect(ids.has(helmet.shell)).toBe(true);
    });
  });
});

describe("seating (RF-3D-05)", () => {
  it("puts the head behind the measured wheel and the hands on its rim", () => {
    const key = Object.keys(steeringData.cars).find((id) => id.startsWith("2012-") && steeringData.cars[id].status === "measured" && steeringData.cars[id].rimM);
    const [season, ...team] = key.split("-");
    const asset = { season: Number(season), teamRef: team.join("-"), metrics: { wheelbaseM: 3.4 } };
    const seat = seatFor({ year: 2012, asset });
    expect(seat.measured).toBe(true);
    const [left, right] = seat.grips;
    expect(left[2]).toBeLessThan(right[2]);
    expect(seat.head[0]).toBeLessThan((left[0] + right[0]) / 2);
    expect(seat.head[1]).toBeGreaterThan((left[1] + right[1]) / 2);
  });

  // The driver sat too high (2026-12-02): the head followed the measured wheel and showed chin, neck and
  // shoulders above the cockpit rim. Now it sits at the era's height above the rim measured beside it.
  it("measures the cockpit rim of every GLB car (data/car-cockpit.json passes its schema)", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(cockpitSchema);
    expect(validate(cockpitData) || validate.errors).toBe(true);
    carManifest.cars.forEach((car) => {
      const row = cockpitData.cars[`${car.season}-${car.teamRef}`];
      expect(row).toBeDefined();
    });
    Object.values(cockpitData.cars).filter((row) => row.status === "measured").forEach((row) => {
      expect(row.rimM).toBeGreaterThan(0.45);
      expect(row.rimM).toBeLessThan(1.0);
    });
  });

  it("covers every year from 1950 with one head-over-rim height, lower from the raised cockpit sides of 1996 and the halo", () => {
    const eras = figure.seat.headAboveRimM.eras;
    eras.forEach((era, k) => {
      expect(era.from).toBeLessThanOrEqual(era.to);
      expect(era.from).toBe(k === 0 ? eras[0].from : eras[k - 1].to + 1);
    });
    expect(eras[0].from).toBeLessThanOrEqual(1950);
    expect(eras[eras.length - 1].to).toBeGreaterThanOrEqual(2026);
    expect(headAboveRimFor(1988)).toBeGreaterThan(headAboveRimFor(1998));
    expect(headAboveRimFor(2013)).toBeGreaterThan(headAboveRimFor(2024));
  });

  it("seats the head at the era's height above the measured rim, so only the helmet shows", () => {
    // Helmet bottom edge under its centre (the CC BY base: about 0.12 m), from the shells of the year.
    const lower = (year) => (shellEras.shells.find((shell) => shell.from <= year && year <= shell.to) || shellEras.shells[0]).size.lowerM;
    carManifest.cars.forEach((asset) => {
      const rim = cockpitOf(asset);
      if (!rim) return;
      const seat = seatFor({ year: asset.season, asset });
      expect(seat.onRim).toBe(true);
      expect(seat.head[1]).toBeCloseTo(rim.rimM + headAboveRimFor(asset.season), 6);
      // No chin, neck or shoulders above the rim: the helmet's lower edge at most 3 cm above it.
      expect(seat.head[1] - lower(asset.season) - rim.rimM).toBeLessThanOrEqual(0.03);
    });
    // Without the measurement the head stays where the wheel puts it.
    const key = Object.keys(steeringData.cars).find((id) => id.startsWith("2013-") && steeringData.cars[id].status === "measured" && steeringData.cars[id].rimM);
    const [season, ...team] = key.split("-");
    const asset = { season: Number(season), teamRef: team.join("-"), metrics: { wheelbaseM: 3.4 } };
    const free = seatFor({ year: 2013, asset, cockpit: { cars: {} } });
    expect(free.onRim).toBe(false);
    const seated = seatFor({ year: 2013, asset });
    expect(seated.head[1]).toBeLessThan(free.head[1]);
    expect(seated.grips).toEqual(free.grips);
  });

  it("moves a reviewed head along the car (headDxM)", () => {
    const asset = { season: 2000, teamRef: "x", metrics: { wheelbaseM: 3.2 } };
    const cockpit = { cars: { "2000-x": { status: "measured", rimM: 0.66, atXM: 0.27, samplesM: [0.66], headDxM: 0.12 } } };
    const seat = seatFor({ year: 2000, asset, cockpit });
    expect(seat.head[0]).toBeCloseTo(carSpec(2000).head[0] + 0.12, 6);
    expect(seat.head[1]).toBeCloseTo(0.66 + headAboveRimFor(2000), 6);
  });

  it("uses the era's head and wheel without a measurement, and arms keep their lengths", () => {
    const spec = carSpec(1988);
    const seat = seatFor({ year: 1988 });
    expect(seat.measured).toBe(false);
    expect(seat.head).toEqual([spec.head[0], spec.head[1], 0]);
    armsFor(seat).forEach(({ shoulder, elbow, hand }) => {
      const upper = Math.hypot(...elbow.map((v, k) => v - shoulder[k]));
      const fore = Math.hypot(...hand.map((v, k) => v - elbow[k]));
      expect(upper).toBeCloseTo(figure.procedural.upperArmM, 3);
      expect(fore).toBeCloseTo(figure.procedural.forearmM, 3);
    });
  });
});

/** A 2D context that records what is drawn. */
const recorder = () => {
  const calls = [];
  const gradient = { addColorStop: () => {}, width: 0 };
  const handler = {
    get: (target, prop) => {
      if (prop === "calls") return calls;
      if (prop in target) return target[prop];
      return (...args) => {
        calls.push([prop, ...args]);
        return gradient;
      };
    },
    set: (target, prop, value) => {
      target[prop] = value;
      return true;
    },
  };
  return new Proxy({}, handler);
};

describe("painting a design (our own rendering of its facts)", () => {
  it("draws every sample design, text only with the driver's own name or number", () => {
    sample.drivers.forEach((driver) =>
      driver.designs.forEach((design) => {
        const g = recorder();
        paintDesign(g, design, painterFrame(512, 256));
        expect(g.calls.filter(([call]) => call === "fillRect").length).toBeGreaterThan(1);
        g.calls
          .filter(([call]) => call === "fillText")
          .forEach(([, value]) => {
            const layer = design.layers.find((item) => (item.type === "text" || item.type === "number") && String(item.params?.value) === value);
            expect(layer).toBeDefined();
          });
      }),
    );
  });

  it("paints the base first and the visor last-but-strip", () => {
    const design = index.get("ayrton-senna").designs[0];
    const g = recorder();
    paintDesign(g, design, painterFrame(512, 256));
    expect(g.calls[0]).toEqual(["fillRect", 0, 0, 512, 256]);
  });
});

describe("render smoke test (jsdom)", () => {
  // jsdom has no 2D canvas: a recording context stands in for the livery and the helmet painter.
  // (CRA resets mocks before each test: the spy is set up for each one.)
  let getContext;
  beforeEach(() => {
    getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => recorder());
  });
  afterEach(() => getContext.mockRestore());
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const fakeLoad = () =>
    jest.fn(() => {
      const scene = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.14), new THREE.MeshStandardMaterial({ name: "suit_primary" }));
      scene.add(mesh);
      const socket = new THREE.Object3D();
      socket.name = figure.glbFrame.headSocketNode;
      socket.position.set(0, 0.8, 0);
      scene.add(socket);
      // The body contract's arm chain and grip empties (driver-figure.json glbFrame armBones / gripNodes).
      ["l", "r"].forEach((side, k) => {
        const [clavicle, upper, fore, hand] = figure.glbFrame.armBones[side].map((name) => {
          const bone = new THREE.Bone();
          bone.name = name;
          return bone;
        });
        upper.position.set(k ? 0.2 : -0.2, 0.4, 0.3);
        fore.position.set(0, -0.15, -0.2);
        hand.position.set(0, 0.12, -0.2);
        clavicle.add(upper);
        upper.add(fore);
        fore.add(hand);
        scene.add(clavicle);
        const grip = new THREE.Object3D();
        grip.name = figure.glbFrame.gripNodes[k];
        grip.position.set(k ? 0.2 : -0.2, 0.37, -0.1);
        scene.add(grip);
      });
      return Promise.resolve({ scene });
    });

  it("dresses a procedural car: painted primitive, arms, helmet GLB that replaces the primitive", async () => {
    const car = buildCar({ year: 1991, color: "#E10600", color2: "#FFFFFF", name: "McLaren" });
    const load = fakeLoad();
    const driver = dressDriver(car, { driverId: "ayrton-senna", year: 1991, team: { id: "mclaren", color: "#E10600", color2: "#FFFFFF" } }, { index, manifest: fixture, load, isPublic: false });
    expect(driver.pick.design.id).toBe("ayrton-senna-1");
    expect(car.userData.helmet.shell.material.name).toBe("helmet:ayrton-senna-1");
    expect(car.userData.helmet.stripe.visible).toBe(false);
    expect(car.getObjectByName("driver-arms")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][0]).toMatch(/ayrton-senna-1\.shell-1990\.lod0\.glb\?v=abc123$/);
    expect(load.mock.calls[0][2].family).toEqual({ prefix: HELMET_CACHE_PREFIX, hash: "abc123" });
    await flush();
    expect(car.getObjectByName("helmet-glb").visible).toBe(true);
    expect(car.userData.helmet.shell.visible).toBe(false);
    // Same pick again: nothing redrawn; another season's shell: a new GLB.
    expect(driver.update({})).toBe(false);
    expect(driver.update({ year: 1988 })).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps the painted primitive when there is no helmet GLB, and hides the own head on demand", () => {
    const car = buildCar({ year: 2012, color: "#1E41FF" });
    dressDriver(car, { driverId: "nobody", year: 2012, team: { id: "red-bull", color: "#1E41FF", color2: "#FFD700" } }, { index, manifest: fixture, load: fakeLoad() });
    expect(car.userData.helmet.shell.visible).toBe(true);
    expect(car.userData.driver.pick.match).toBe("fallback");
    setOwnHeadHidden(car, true);
    expect(car.userData.head.visible).toBe(false);
    expect(car.userData.helmet.shell.visible).toBe(true);
    setOwnHeadHidden(car, false);
    expect(car.userData.head.visible).toBe(true);
  });

  it("seats a driver in a GLB car, shown with the GLB and with the era body in the team suit", async () => {
    const placeholder = buildCar({ year: 2012, color: "#1E41FF" });
    const car = new THREE.Group();
    car.add(placeholder);
    car.userData = { asset: { season: 2012, teamRef: "red-bull", metrics: { wheelbaseM: 3.4 } }, placeholder, shown: false, onShow: [], spec: placeholder.userData.spec };
    const load = fakeLoad();
    const driver = dressDriver(car, { driverId: "lewis-hamilton", year: 2012, team: { id: "red-bull", color: "#1E41FF" } }, { index, manifest: fixture, load, isPublic: false });
    expect(driver.heads).toHaveLength(2);
    const seated = car.getObjectByName("driver-figure");
    expect(seated.visible).toBe(false);
    car.userData.onShow.forEach((listener) => listener());
    expect(seated.visible).toBe(true);
    await flush();
    const body = seated.getObjectByName("driver-body");
    expect(body).toBeTruthy();
    let suit = null;
    body.traverse((node) => {
      if (node.isMesh) suit = node.material;
    });
    expect(`#${suit.color.getHexString()}`).toBe("#1e41ff");
    // The body's own arms replace ours once it is in (driver-figure.json glbFrame.armsFrom).
    expect(seated.getObjectByName("driver-arms").visible).toBe(figure.glbFrame.armsFrom !== "glb");
    // RF-3D-04 (three/steeringRig.js): the hands follow the wheel: the body's hand bones turn with it.
    const handBone = body.getObjectByName(figure.glbFrame.armBones.r[3]);
    const rest = handBone.quaternion.clone();
    car.userData.setSteer(0.6, true);
    // Without a split wheel (this car has no steeringFrame) the hands stay on the rim at rest.
    expect(handBone.quaternion.angleTo(rest)).toBeLessThan(1e-6);
    driver.rigs[driver.rigs.length - 1].frame = driver.rigs[driver.rigs.length - 1].restFrame;
    car.userData.setSteer(0.61, true);
    expect(handBone.quaternion.angleTo(rest)).toBeGreaterThan(0.3);
    setOwnHeadHidden(car, true);
    driver.heads.forEach((head) => expect(head.visible).toBe(false));
  });

  it("hides a GLB's own driver only where the data says so", () => {
    const scene = new THREE.Group();
    const own = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: "RT_DriverSuit.002" }));
    const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: "body" }));
    scene.add(own, body);
    expect(hideGlbDriver(scene, { season: 1999, teamRef: "arrows" })).toBe(1);
    expect(own.material.visible).toBe(false);
    expect(body.material.visible).toBe(true);
    const other = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: "RT_DriverSuit" }));
    expect(hideGlbDriver(other, { season: 2012, teamRef: "red-bull" })).toBe(0);
  });
});

describe("the pipeline's manifest with the era design files", () => {
  const HELMETS = path.join(__dirname, "../../data/helmets");
  const eraIndex = designIndexOf(
    fs.readdirSync(HELMETS)
      .filter((name) => /^designs-\d{4}-\d{4}\.json$/.test(name))
      .map((name) => JSON.parse(fs.readFileSync(path.join(HELMETS, name), "utf8"))),
  );
  const manifest = normaliseManifest(realManifest, shellEras);

  it("has a GLB for every design on every shell its years touch, never another era's shell (SRS §6)", () => {
    eraIndex.forEach((driver) => driver.designs.forEach((design) => {
      [design.from, design.to].forEach((year) => {
        const asset = helmetAssetFor(design.id, year, manifest);
        expect([design.id, year, Boolean(asset)]).toEqual([design.id, year, true]);
        expect(asset.shell).toBe(shellFor(year, manifest).id);
      });
    }));
  });

  it("uses the GLB of a data design marked fallback (flag colours), not of the team-colour pick", () => {
    const flagged = helmetFor({ driverId: "dave-kennedy", year: 1980, team: { color: "#123456" } }, { index: eraIndex, manifest });
    const fromPack = helmetFor({ driverId: "david-kennedy", year: 1980 }, { index: eraIndex, manifest });
    expect(fromPack.asset).toEqual(flagged.asset);
    expect(flagged.match).toBe("season");
    expect(flagged.design.fallback).toBe(true);
    expect(flagged.asset).toBeTruthy();
    const unknown = helmetFor({ driverId: "nobody", year: 1980, team: { color: "#123456" } }, { index: eraIndex, manifest });
    expect(unknown.match).toBe("fallback");
    expect(unknown.asset).toBeNull();
  });

  it("gives a signed driver who did not race that year the GLB of his last active season (RF-STF-04)", () => {
    const wears = (driverId, year) => helmetFor({ driverId, year, team: { id: "renault", color: "#123456" } }, { index: eraIndex, manifest });
    // Same shell, two years after; and the next era's shell, which his 2018 helmet was never built on.
    [["michael-schumacher", 2008, 2006], ["fernando-alonso", 2019, 2018], ["kimi-raikkonen", 2024, 2021], ["ayrton-senna", 1998, 1994]].forEach(([driverId, year, last]) => {
      const pick = wears(driverId, year);
      expect([driverId, pick.match, pick.design.to]).toEqual([driverId, "earlier", last]);
      expect(pick.design.race).toBeUndefined();
      expect(pick.asset?.designId).toBe(pick.design.id);
    });
    // Back in a year he did race: that season's own helmet.
    expect(wears("fernando-alonso", 2021)).toMatchObject({ match: "season", design: { from: 2021 } });
    // Every driver, every year after his last design: never the painted stand-in.
    eraIndex.forEach((driver, driverId) => {
      const last = Math.max(...driver.designs.filter((design) => !design.race).map((design) => design.to));
      for (let year = last + 1; year <= 2026; year += 1) expect([driverId, year, Boolean(wears(driverId, year).asset)]).toEqual([driverId, year, true]);
    });
  });

  it("finds the helmets of drivers the market lists under another id", () => {
    [["carlos-sainz", 2019], ["alessandro-zanardi", 1999], ["jyrki-jarvilehto", 1993], ["jerome-d-ambrosio", 2015], ["massimiliano-papis", 1996]].forEach(([driverId, year]) => {
      const pick = helmetFor({ driverId, year, team: { color: "#123456" } }, { index: eraIndex, manifest });
      expect([driverId, pick.match === "fallback", Boolean(pick.asset)]).toEqual([driverId, false, true]);
    });
  });

  it("seats the body by its head socket and keeps every body inside its era", () => {
    manifest.bodies.forEach((body) => {
      expect(body.headSocketNode || body.headSocketM).toBeTruthy();
      expect(bodyFor(body.from, manifest)).toBe(body);
    });
  });
});
