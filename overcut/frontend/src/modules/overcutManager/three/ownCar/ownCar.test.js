/**
 * The player's own car (RF-CAR-06, RF-3D-01/02/05, RF-FIN-05, RNF-02/07; docs/manager/MI-EQUIPO.md): sheet space, measured
 * places, layout, patterns, the shader's anchors, the asset entry and the dressed car.
 */
import * as THREE from "three";
import Ajv from "ajv";
import CONFIG from "../../data/balance/own-livery.json";
import SCHEMA from "../../engine/packs/schema/own-livery.schema.json";
import FORMULA from "../../data/formula-assets.json";
import { catalog, normalizeBrand } from "../../engine/ownTeam/brand";
import { createWetPaint, wetPaintFor } from "../lighting/wetCar";
import { assetUrl } from "../assets/manifest";
import { LENGTH, ROW, S0, S1, ZONES, decalAt, frameOf, zoneIndex } from "./sheetSpace";
import { createField, freeCells, occupy, placeRect } from "./surfaceField";
import LOOKS from "../../components/ownTeam/looks.json";
import { flapNodesOf } from "../assets/assetCar";
import { contrast, displacedSponsors, layoutDecals, paletteOf, slotsOf, twoLines } from "./liveryLayout";
import { PROJECTION, drawPattern, offsetRange, patternFrame } from "./liveryPatterns";
import { inkOver, numberInks } from "./liveryCanvas";
import { OwnPaintMaterial, SLOTS, createPaintUniforms, injectLivery } from "./ownPaint";
import { ownCarAssetFor } from "./ownCarAsset";
import { bakeGeometry, createOwnCar, dressLevel, partOf, partVisible, proceduralZone, sharedSheetCount, skinsOf } from "./ownCar";
import { ownNumberOf, ownTeamLike, ownTeamOf } from "./ownTeams";
import { carSpec } from "../carBody";

// jsdom has no canvas: a context that takes every call, so the painting code runs for real.
const context = () => new Proxy({ createLinearGradient: () => ({ addColorStop() {} }), measureText: (text) => ({ width: text.length * 40 }) }, { get: (target, key) => target[key] ?? (() => {}), set: () => true });
const original = HTMLCanvasElement.prototype.getContext;
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = context;
  global.Path2D = class { addPath() {} };
  global.DOMMatrix = class {};
});
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = original;
  delete global.Path2D;
  delete global.DOMMatrix;
});

const box = (field, zone, s0, s1, y0, y1, t, skin = 0) => {
  const n = [0, 0, 1];
  field.addTriangle([s0, y0, t], [s1, y0, t], [s1, y1, t], n, zone, skin);
  field.addTriangle([s0, y0, t], [s1, y1, t], [s0, y1, t], n, zone, skin);
};
/** A flat wing element seen from above: from s0 to s1 at height y, `half` metres to each side. */
const lid = (field, zone, s0, s1, y, half, skin = 0) => {
  const n = [0, 1, 0];
  field.addTriangle([s0, y, -half], [s1, y, -half], [s1, y, half], n, zone, skin);
  field.addTriangle([s0, y, -half], [s1, y, half], [s0, y, half], n, zone, skin);
};
const SPONSORS = catalog.sponsorSlots.map((slot, k) => ({ slot, name: `Marca ${k}`, color: "accent" }));

describe("the configuration (RNF-07)", () => {
  it("passes its schema, and its zones are the catalogue's", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(SCHEMA, CONFIG) || ajv.errors).toBe(true);
    catalog.finishes.forEach((finish) => expect(CONFIG.finishes[finish].roughness).toBeLessThan(0.85)); // wetCar.js paints below that
  });
});

describe("the sheets", () => {
  it("has the nose to the left on the left side and to the right on the right side", () => {
    expect(decalAt("left", { s: 4, y: 0.5 })[0]).toBeLessThan(decalAt("left", { s: 0, y: 0.5 })[0]);
    expect(decalAt("right", { s: 4, y: 0.5 })[0]).toBeGreaterThan(decalAt("right", { s: 0, y: 0.5 })[0]);
    expect(decalAt("left", { s: S1, y: 0 })[0]).toBeCloseTo(0);
    expect(decalAt("right", { s: S0, y: 0 })[0]).toBeCloseTo(0);
    expect(ROW.rear + 1.3).toBeLessThanOrEqual(LENGTH);
  });
  it("never mirrors lettering, in any view", () => {
    ["left", "right", "top", "rear"].forEach((view) => {
      const { right, down } = frameOf(view, { a: 1, b: 0.2 });
      expect(right[0] * down[1] - right[1] * down[0]).toBeGreaterThan(0);
    });
  });
});

describe("where a decal fits", () => {
  it("finds the free part of a panel, clear of what hides it", () => {
    const field = createField();
    box(field, zoneIndex("sidepods"), 0, 2, 0.2, 0.7, 0.6);
    box(field, -1, 0, 0.8, 0, 0.9, 0.9); // a wheel in front of its back
    const cells = freeCells(field.grids.side, zoneIndex("sidepods"));
    const rect = placeRect(field.grids.side, cells, { aspect: 4, maxB: 0.3 });
    expect(rect.a - rect.w / 2).toBeGreaterThanOrEqual(0.78);
    expect(rect.a + rect.w / 2).toBeLessThanOrEqual(2.02);
    expect(rect.w / rect.h).toBeCloseTo(4, 0);
    occupy(field.grids.side, cells, rect, 0.02);
    const next = placeRect(field.grids.side, cells, { aspect: 4, maxB: 0.3 });
    expect(!next || Math.abs(next.b - rect.b) >= (next.h + rect.h) / 2).toBe(true);
  });
  it("gives nothing when nothing fits", () => {
    const field = createField();
    box(field, 0, 0, 0.1, 0.2, 0.24, 0.3);
    expect(placeRect(field.grids.side, freeCells(field.grids.side, 0), { aspect: 4, maxB: 0.3 })).toBeNull();
  });
});

describe("the livery", () => {
  it("never paints a pattern in the colour of the body under it", () => {
    ["primary", "secondary", "accent", "carbon"].forEach((sidepods) => {
      const palette = paletteOf(normalizeBrand({ livery: { zones: { sidepods } } }));
      expect(palette.second).not.toBe(palette.zones.sidepods);
      expect(palette.accent).not.toBe(palette.second);
    });
  });
  it("draws every pattern of the catalogue, and only those", () => {
    expect(Object.keys(PROJECTION).sort()).toEqual([...catalog.patterns].sort());
    catalog.patterns.forEach((pattern) => {
      let shapes = 0;
      const count = () => { shapes += 1; };
      const g = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }), fill: count, stroke: count, fillRect: count }, { get: (target, key) => target[key] ?? (() => {}), set: () => true });
      drawPattern(g, normalizeBrand({ livery: { pattern } }).livery, { s0: -1, s1: 4.7, y1: 1 }, PROJECTION[pattern] === "top" ? "top" : "side");
      expect(shapes > 0).toBe(pattern !== "solid");
    });
  });
  it("keeps lettering readable over the zone and over the pattern (RNF-09)", () => {
    expect(inkOver(["#f2b705"], ["#f3f1e9", "#10294f"]).ink).toBe("#10294f");
    const { ink } = inkOver(["#f2b705", "#10294f"], []);
    expect(Math.min(contrast(ink, "#f2b705"), contrast(ink, "#10294f"))).toBeGreaterThan(1);
  });
});

describe("the shader", () => {
  it("finds every anchor in three's physical shader", () => {
    const source = THREE.ShaderLib.physical;
    const shader = injectLivery({ uniforms: {}, vertexShader: source.vertexShader, fragmentShader: source.fragmentShader }, createPaintUniforms());
    expect(shader.vertexShader).toContain("attribute vec3 ocPos");
    expect(shader.vertexShader).toContain("vOcPos = ocPos;");
    expect(shader.fragmentShader).toContain("diffuseColor.rgb *= ocLivery();");
    expect(shader.fragmentShader).toContain("1.0 - ocSticker");
    expect(shader.uniforms.ocZone.value).toHaveLength(ZONES.length);
  });
  it("keeps the livery when the rain gives the front wing its own finish (lighting/wetCar.js)", () => {
    const material = new OwnPaintMaterial();
    material.ocUniforms = createPaintUniforms();
    const wing = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    wing.add(mesh);
    const car = new THREE.Group();
    car.userData.frontWingNode = wing;
    car.add(wing);
    const wet = createWetPaint();
    wet.trackCar(car);
    wet.update(wetPaintFor(1), null);
    expect(mesh.material).not.toBe(material);
    expect(mesh.material.ocUniforms).toBe(material.ocUniforms);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    mesh.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain("ocLivery()");
    expect(shader.fragmentShader).toContain("ocWingSpec");
    expect(mesh.material.customProgramCacheKey()).not.toBe(material.customProgramCacheKey());
    wet.restore();
  });
});

describe("the parts", () => {
  it("reads zone and variant from a node's name", () => {
    expect(partOf("p_sidepods_b")).toEqual({ zone: "sidepods", variant: "b", painted: true });
    expect(partOf("p_frontWing_a_ep_l_shape")).toEqual({ zone: "frontWing", variant: "a", painted: true });
    expect(partOf("p_tub_1")).toEqual({ zone: "tub", variant: null, painted: true });
    expect(partOf("c_nose_c")).toMatchObject({ variant: "c", painted: false });
    expect(partOf("wheel_fl")).toBeNull();
  });
  it("shows the chosen variant, and the halo from 2018 only (SRS §6)", () => {
    const brand = normalizeBrand({ parts: { nose: "b" } });
    expect(partVisible(partOf("p_nose_b"), brand, 2024)).toBe(true);
    expect(partVisible(partOf("p_nose_a"), brand, 2024)).toBe(false);
    expect(partVisible(partOf("p_halo"), brand, 2017)).toBe(false);
    expect(partVisible(partOf("p_halo"), brand, 2018)).toBe(true);
  });
  it("bakes the place at rest, and a second place for the same geometry in its own shell", () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const one = bakeGeometry(geometry, new THREE.Matrix4().makeTranslation(3, 0, 0), 1);
    const two = bakeGeometry(geometry, new THREE.Matrix4().makeTranslation(-3, 0, 0), 2);
    expect(one).toBe(geometry);
    expect(two).not.toBe(geometry);
    expect(two.attributes.position).toBe(geometry.attributes.position);
    expect(one.attributes.ocPos.getX(0)).toBeCloseTo(3.5);
    expect(two.attributes.ocPos.getX(0)).toBeCloseTo(-2.5);
    expect(two.attributes.ocNrm.getW(0)).toBe(2);
    expect(bakeGeometry(geometry, new THREE.Matrix4().makeTranslation(3, 0, 0), 1)).toBe(one);
  });
});

describe("the entry (data/own-car.json, ME-1)", () => {
  const row = Object.values(FORMULA.cars)[0];
  const index = { ...FORMULA, cars: { e2022: row } };
  it("follows the contract of a formula car, by era", () => {
    const entry = ownCarAssetFor(2023, null, index);
    expect(entry.lods.map((level) => level.file)).toEqual(["cars/own/e2022.lod0.glb", "cars/own/e2022.lod1.glb", "cars/own/e2022.lod2.glb"]);
    expect(entry.hero.file).toBe("cars/own/e2022.hero.glb");
    expect(entry.formulaId).toBe("own-e2022"); // assetCar.js reads carriers, tyres and steering from the entry itself
    expect(entry.metrics.wheelHubs.wheel_fl[2]).toBeCloseTo(-row.metrics.wheelbaseM);
    expect(ownCarAssetFor(1990, null, index)).toBeNull();
    expect(assetUrl(entry.lods[0].file)).toContain("/manager-assets/cars/own/e2022.lod0.glb?v=");
  });
  it("dresses a level: chosen parts, paint, rims, and the carbon left alone", () => {
    const paintSource = new THREE.MeshStandardMaterial({ vertexColors: true });
    paintSource.name = "own_paint";
    const carbon = new THREE.MeshStandardMaterial();
    carbon.name = "own_carbon";
    const rim = new THREE.MeshStandardMaterial();
    rim.name = "own_rim";
    const root = new THREE.Group();
    const add = (name, material, parent = root) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 1), material);
      mesh.name = name;
      parent.add(mesh);
      return mesh;
    };
    const [a, b] = ["a", "b"].map((v) => add(`p_nose_${v}`, paintSource));
    const plain = add("body", carbon);
    const wheel = new THREE.Group();
    wheel.name = "wheel_fl";
    root.add(wheel);
    const tyre = add("rim_mesh", rim, wheel);
    const level = new THREE.Group();
    level.add(root);
    level.userData.wheelNodes = { wheel_fl: wheel };
    const calls = {};
    const material = new OwnPaintMaterial();
    material.name = "own_paint";
    const painter = { state: { brand: normalizeBrand({ parts: { nose: "b" }, livery: { rim: "#ff0000" } }), year: 2024 }, parts: [], tints: [], tint() { painter.parts.forEach(({ node, part }) => { node.visible = partVisible(part, painter.state.brand, 2024); }); }, paintFor: () => material, setField(measure) { painter.tint(); calls.field = measure(); } };
    dressLevel(painter, level, { era: "test" });
    expect([a.visible, b.visible]).toEqual([false, true]);
    expect(b.material).toBe(material);
    expect(plain.material).toBe(carbon);
    expect(tyre.material).not.toBe(rim);
    expect(painter.tints[0][1](painter.state.brand)).toBe("#ff0000");
    expect(calls.field.extent.s1).toBeCloseTo(0.5);
  });
  it("measures the finest level whichever comes first, and gives a bare sidewall its coordinates (RF-SIM-03)", () => {
    const asset = ownCarAssetFor(2024);
    const wheel = asset.tyres.wheels.wheel_fr;
    const levelOf = (segments) => {
      const level = new THREE.Group();
      const root = new THREE.Group();
      const node = new THREE.Group();
      const rubber = new THREE.MeshStandardMaterial();
      rubber.userData.periodSidewall = true;
      // Packed as the pipeline does: positions at half size under a node that doubles them.
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(wheel.radiusM / 2, wheel.radiusM / 2, 0.15, segments).rotateZ(Math.PI / 2).deleteAttribute("uv"), rubber);
      tyre.scale.setScalar(2);
      node.add(tyre);
      root.add(node);
      level.add(root);
      level.userData.wheelNodes = { wheel_fr: node };
      return { level, tyre };
    };
    let measured = 0;
    const painter = { state: { brand: normalizeBrand({}), year: 2024 }, parts: [], tints: [], tint() {}, paintFor: (source) => source, setField() { measured += 1; } };
    const [coarse, fine] = [levelOf(8), levelOf(32)];
    dressLevel(painter, coarse.level, asset);
    dressLevel(painter, fine.level, asset);
    dressLevel(painter, levelOf(16).level, asset);
    expect(measured).toBe(2);
    const { position, uv } = fine.tyre.geometry.attributes;
    // The top of the tyre is the top of the drawing on both faces, and the front is on opposite hands.
    const across = [-1, 1].map((side) => {
      let best = -1;
      for (let k = 0; k < position.count; k += 1) if (position.getX(k) * side > 0 && (best < 0 || position.getZ(k) < position.getZ(best))) best = k;
      return uv.getX(best) - 0.5;
    });
    expect(across[0] * across[1]).toBeLessThan(-0.1);
    expect(Math.max(...uv.array)).toBeLessThanOrEqual(1.0001);
  });
});

describe("the procedural car in the same livery (RF-3D-02)", () => {
  it.each([1978, 1988, 1995, 2005, 2012, 2016, 2020, 2024, 2026])("%i: painted, measured, with the number and the logo on it", (year) => {
    const brand = normalizeBrand({ sponsors: SPONSORS });
    const car = createOwnCar({ brand, year, number: 50, name: "OverCut Racing", short: "OCR" });
    const zones = new Set();
    let stickers = 0;
    let field = null;
    car.traverse((mesh) => {
      if (mesh.isMesh && mesh.material.name === "own_paint") {
        const at = mesh.geometry.attributes.ocNrm;
        for (let k = 0; k < at.count; k += 1) zones.add(ZONES[at.getW(k)]);
        field = mesh.material.ocUniforms;
      }
      if (mesh.renderOrder === 2) stickers += 1;
    });
    expect([...zones]).toEqual(expect.arrayContaining(["nose", "tub", "cover", "frontWing", "rearWing", "sidepods"]));
    expect(stickers).toBe(0);
    expect(field.ocNumSide.value.x + field.ocNumTop.value.x).toBeLessThan(150); // at least one number found its place
    const before = field.ocZone.value[zoneIndex("nose")].clone();
    car.userData.own.set({ brand: normalizeBrand({ ...brand, colors: { ...brand.colors, primary: "#0000ff" } }) });
    expect(field.ocZone.value[zoneIndex("nose")].equals(before)).toBe(false);
    car.userData.own.dispose();
    expect(sharedSheetCount()).toBe(0);
  });
  it("shares the sheets between the two cars of a race and frees them with the last", () => {
    const brand = normalizeBrand({});
    const cars = [50, 51].map((number) => createOwnCar({ brand, year: 2024, number, name: "A", short: "AAA" }));
    const uniforms = cars.map((car) => {
      let found = null;
      car.traverse((mesh) => { found = mesh.material?.ocUniforms || found; });
      return found;
    });
    expect(uniforms[0].ocDecals.value).toBe(uniforms[1].ocDecals.value);
    expect(uniforms[0].ocNumber.value).not.toBe(uniforms[1].ocNumber.value);
    expect(sharedSheetCount()).toBe(1);
    cars[0].userData.own.dispose();
    expect(sharedSheetCount()).toBe(1);
    cars[1].userData.own.dispose();
    expect(sharedSheetCount()).toBe(0);
  });
  it("puts wings, sidepods and nose in their zones", () => {
    const spec = carSpec(2024);
    expect(proceduralZone(spec, "trim", spec.fw.x, 0.1, 0)).toBe("frontWing");
    expect(proceduralZone(spec, "trim", spec.rw.x, 0.9, 0)).toBe("rearWing");
    expect(proceduralZone(spec, "paint", 0.1, 0.4, 0.6)).toBe("sidepods");
    expect(proceduralZone(spec, "paint", 2.4, 0.2, 0)).toBe("nose");
    expect(proceduralZone(spec, "paint", -0.6, 0.8, 0.05)).toBe("cover");
  });
});

describe("layout over a whole flat car", () => {
  const field = createField();
  box(field, zoneIndex("rearWing"), -0.9, -0.45, 0.5, 1, 0.5);
  box(field, zoneIndex("cover"), 0.4, 1.8, 0.5, 1, 0.1);
  box(field, zoneIndex("sidepods"), 0.8, 2.2, 0.15, 0.48, 0.7);
  box(field, zoneIndex("tub"), 2.2, 3, 0.2, 0.6, 0.3);
  box(field, zoneIndex("nose"), 3, 4.6, 0.15, 0.4, 0.15);
  it("gives each sponsor its slot and never lays two decals on each other", () => {
    const decals = layoutDecals(normalizeBrand({ sponsors: SPONSORS }), field, { name: "OverCut" }).filter((decal) => decal.view === "side");
    expect(decals.find((decal) => decal.text === "Marca 0").zone).toBe("sidepods");
    expect(decals.map((decal) => decal.kind)).toEqual(expect.arrayContaining(["logo", "number", "text"]));
    decals.forEach((a, i) => decals.slice(i + 1).forEach((b) => {
      const apart = Math.abs(a.rect.a - b.rect.a) >= (a.rect.w + b.rect.w) / 2 - 0.001 || Math.abs(a.rect.b - b.rect.b) >= (a.rect.h + b.rect.h) / 2 - 0.001;
      expect(apart).toBe(true);
    }));
    const [pod] = slotsOf(decals, "side").filter(({ on }) => on[0] === zoneIndex("sidepods"));
    expect(pod.box[0]).toBeGreaterThan(0.7);
    expect(pod.on[1]).toBeLessThan(0.7);
    expect(pod.on[2]).toBeGreaterThan(0.7);
  });
  it("puts the team's name where there is no sponsor (RF-FIN-05: none is invented for it)", () => {
    const texts = layoutDecals(normalizeBrand({}), field, { name: "OverCut" }).filter((decal) => decal.kind === "text");
    expect(texts.length).toBeGreaterThan(0);
    texts.forEach((decal) => expect(decal.text).toBe("OverCut"));
  });
});

describe("a name of any length (MI-EQUIPO.md, 28 characters)", () => {
  const LONG = "Montgomery Continental Works";
  it("is cut in two at the space that leaves the lines most alike", () => {
    expect(twoLines(LONG)).toEqual(["Montgomery", "Continental Works"]);
    expect(twoLines("Kuvanta")).toBeNull();
  });
  it("never takes a place wider than the surface, nor off the grid", () => {
    const field = createField();
    lid(field, zoneIndex("rearWing"), -0.8, -0.4, 0.82, 0.4);
    const cells = freeCells(field.grids.top, zoneIndex("rearWing"));
    expect(placeRect(field.grids.top, cells, { aspect: 1 / 19, maxB: 3.2, minB: 0.95, centred: true })).toBeNull();
    const [name] = layoutDecals(normalizeBrand({}), field, { name: LONG, short: "MCW" }).filter((decal) => decal.view === "top");
    expect(name.lines).toHaveLength(2);
    expect(name.rect.h).toBeLessThanOrEqual(0.84); // a cell of 2 cm either way; letters keep to 94 % of it
    const [short] = layoutDecals(normalizeBrand({}), field, { name: "W".repeat(28), short: "WWW" }).filter((decal) => decal.view === "top");
    expect(short.text).toBe("WWW");
  });
  it.each([1978, 1986, 1991, 1995, 2005, 2012, 2015, 2020, 2024, 2026])("%i: every decal lies whole on its zone", (year) => {
    [[], SPONSORS].forEach((sponsors) => {
      const car = createOwnCar({ brand: normalizeBrand({ sponsors }), year, number: 50, name: LONG, short: "MCW" });
      const { layout, field } = car.userData.own.places();
      expect(layout.length).toBeGreaterThan(2);
      layout.forEach(({ view, zone, rect: { a, b, w, h, lo, hi } }) => {
        const grid = field.grids[view];
        const [c0, r0] = [Math.round((a - w / 2 - grid.a0) / 0.02), Math.round((b - h / 2 - grid.b0) / 0.02)];
        const [cols, rows] = [Math.round(w / 0.02), Math.round(h / 0.02)];
        expect(c0 >= 0 && r0 >= 0 && c0 + cols <= grid.cols && r0 + rows <= grid.rows).toBe(true);
        let on = 0;
        for (let y = r0; y < r0 + rows; y += 1) for (let x = c0; x < c0 + cols; x += 1) if (grid.zone[y * grid.cols + x] === zoneIndex(zone)) on += 1;
        // The mirrored half of a front wing may differ by the cell its centre falls in.
        expect(on / (cols * rows)).toBeGreaterThan(CONFIG.decals.fill - 0.12);
        expect(hi).toBeGreaterThanOrEqual(lo);
      });
      Object.entries(SLOTS).forEach(([view, count]) => expect(slotsOf(layout, view).length).toBeLessThanOrEqual(count));
      car.userData.own.dispose();
    });
  });
});

describe("one surface for each decal", () => {
  it("tells a wing's plane from its flap by what touches, whatever its vertices repeat", () => {
    const two = new THREE.BoxGeometry(1, 1, 1);
    const points = [...two.attributes.position.array, ...two.attributes.position.array.map((v) => v + 5)];
    const index = [...two.index.array, ...Array.from(two.index.array, (k) => k + 24)];
    const [skins, next] = skinsOf(new Float32Array(points), new THREE.BufferAttribute(new Uint16Array(index), 1), 3);
    expect(new Set(skins.slice(0, 24))).toEqual(new Set([3]));
    expect(new Set(skins.slice(24))).toEqual(new Set([4]));
    expect(next).toBe(5);
  });
  it("puts the wing's name on the plane or on the flap, and not on the beam wing below", () => {
    const field = createField();
    lid(field, zoneIndex("rearWing"), -0.74, -0.4, 0.8, 0.5, 1); // plane
    lid(field, zoneIndex("rearWing"), -0.96, -0.74, 0.88, 0.5, 2); // flap
    lid(field, zoneIndex("rearWing"), -0.8, -0.5, 0.3, 0.4, 3); // beam wing
    const layout = layoutDecals(normalizeBrand({}), field, { name: "OverCut" });
    const { rect } = layout.find((decal) => decal.view === "top" && decal.kind === "text");
    expect(rect.a - rect.w / 2).toBeGreaterThanOrEqual(-0.7401);
    const [{ on }] = slotsOf(layout, "top");
    expect(on[1]).toBeGreaterThan(0.4);
    expect(on[1]).toBeLessThan(0.82);
    expect(on[2]).toBeLessThan(0.88);
  });
  it("keeps the logo on the fin or on the cover, never across the two", () => {
    const field = createField();
    box(field, zoneIndex("cover"), 0, 1.6, 0.5, 0.75, 0.25, 1);
    box(field, zoneIndex("cover"), 0, 1.6, 0.75, 1, 0.01, 2); // fin
    const { rect } = layoutDecals(normalizeBrand({}), field, {}).find((decal) => decal.kind === "logo" && decal.view === "side");
    expect(rect.b - rect.h / 2 >= 0.7499 || rect.b + rect.h / 2 <= 0.7501).toBe(true);
    expect(rect.hi - rect.lo).toBeLessThan(0.05);
  });
  it("shrinks the logo and the number before it moves a sponsor off its part", () => {
    const field = createField();
    box(field, zoneIndex("cover"), 0, 1, 0.5, 0.72, 0.1);
    box(field, zoneIndex("rearWing"), -0.9, -0.4, 0.5, 1, 0.5);
    const brand = normalizeBrand({ sponsors: [{ slot: "cover", name: "Ondaria", color: "accent" }] });
    const layout = layoutDecals(brand, field, {});
    expect(layout.find((decal) => decal.slot === "cover").zone).toBe("cover");
    expect(displacedSponsors(brand, layout)).toEqual([]);
    const bare = createField();
    box(bare, zoneIndex("rearWing"), -0.9, -0.4, 0.5, 1, 0.5);
    expect(displacedSponsors(brand, layoutDecals(brand, bare, {}))).toEqual([{ slot: "cover", zone: "rearWing" }]);
    expect(displacedSponsors(brand, layoutDecals(brand, createField(), {}))).toEqual([{ slot: "cover", zone: null }]);
  });
});

describe("the number's ink (RNF-09)", () => {
  it("keeps the player's colour where it reads, and changes it only on the part where it vanishes", () => {
    const brand = normalizeBrand(LOOKS.looks[0].brand);
    const { zones } = paletteOf(brand);
    const inks = numberInks(brand, { side: [zones.cover], top: [zones.nose] });
    expect(inks.top).toEqual({ ink: brand.colors.secondary, rim: null });
    expect(contrast(inks.side.ink, zones.cover)).toBeGreaterThan(4.5);
  });
  it.each(LOOKS.looks.map((look) => [look.id, look.brand]))("%s: reads on the cover and on the nose, or has a rim or a plate", (id, source) => {
    const brand = normalizeBrand(source);
    const { zones } = paletteOf(brand);
    const under = { side: [zones.cover], top: [zones.nose] };
    Object.entries(numberInks(brand, under)).forEach(([view, { ink, rim }]) => {
      expect(brand.livery.number === "plate" || Boolean(rim) || contrast(ink, under[view][0]) >= CONFIG.numberContrast).toBe(true);
    });
  });
});

describe("how far a pattern moves", () => {
  const cars = [{ s0: -0.8, s1: 3.52 }, { s0: -0.52, s1: 4.08 }, { s0: -0.76, s1: 4.88 }];
  it("always keeps the middle, and never lets the extremes off the bodywork", () => {
    catalog.patterns.forEach((pattern) => [0.4, 1, 2.5].forEach((scale) => [-60, 0, 60].forEach((angle) => [null, ...cars].forEach((extent) => {
      const [least, most] = offsetRange({ pattern, scale, angle }, extent);
      expect(least).toBeGreaterThanOrEqual(-1);
      expect(most).toBeLessThanOrEqual(1);
      expect(least).toBeLessThan(0);
      expect(most).toBeGreaterThan(0);
    }))));
    cars.forEach((extent) => {
      const livery = { pattern: "chevron", scale: 0.4, angle: 60, offset: 1 };
      const ahead = patternFrame(livery, extent);
      const behind = patternFrame({ ...livery, offset: -1 }, extent);
      const length = extent.s1 - extent.s0;
      expect(ahead.mid + 0.55 - 0.9).toBeLessThan(extent.s0 + 0.8 * length);
      expect(behind.mid + 0.55).toBeGreaterThan(extent.s0 + 0.24 * length + 0.72);
    });
  });
});

describe("the rear flap before there was a DRS (SRS §6.2)", () => {
  it("stays still in 2009 and 2010 and moves from 2011, on the same GLB", () => {
    const scene = new THREE.Group();
    const flap = new THREE.Group();
    flap.name = "rear_flap";
    scene.add(flap);
    const moving = (season) => flapNodesOf(scene, { season, formulaId: "own-e2009", flapNodes: { rear: { node: "rear_flap", angleRad: 0.6 } } }).length;
    expect([2009, 2010, 2011, 2013].map(moving)).toEqual([0, 0, 1, 1]);
  });
});

describe("whose car it is", () => {
  const teams = { ferrari: { id: "ferrari", name: "Ferrari" }, "custom-x": { id: "custom-x", custom: true, name: "Mío", short: "MIO", color: "#112233", color2: "#445566" } };
  it("finds the player's team by id or by what a podium knows, and no real team", () => {
    expect(ownTeamOf(teams, "ferrari")).toBeNull();
    expect(ownTeamOf(teams, "custom-x").brand.colors.primary).toBe("#112233"); // a save without a brand (RNF-06)
    expect(ownTeamLike(teams, { name: "Mío", color: "#112233" }).short).toBe("MIO");
    expect(ownTeamLike(teams, { teamRef: "ferrari", name: "Mío", color: "#112233" })).toBeNull();
    expect(ownTeamLike(undefined, {})).toBeNull();
  });
  it("numbers its cars by the team's choice, else by seat", () => {
    expect(ownNumberOf({ custom: true, brand: { livery: { numbers: [7, 8] } } }, 1)).toBe(8);
    expect(ownNumberOf({ custom: true, brand: { livery: { numbers: [7, 100] } } }, 1)).toBe(CONFIG.numbers[1]);
    expect(ownNumberOf(null, 0)).toBe(CONFIG.numbers[0]);
  });
});
