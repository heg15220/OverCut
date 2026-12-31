/**
 * The own team's kit (RF-CAR-06, RF-3D-02, RF-3D-05, RF-SIM-12, RNF-02, RNF-07, SRS §6; docs/manager/MI-EQUIPO.md
 * ME-6): who wears it, what each era allows, the helmet on lent shells, the overalls on the skeleton and the garage.
 */
import Ajv from "ajv";
import * as THREE from "three";
import KIT from "../../data/balance/own-kit.json";
import schema from "../../engine/packs/schema/own-kit.schema.json";
import FIGURE from "../../data/balance/driver-figure.json";
import crewAssets from "../../data/pit-crew-assets.json";
import { brandOf, catalog, colorOf, normalizeBrand } from "../../engine/ownTeam/brand";
import { HELMET_MANIFEST, helmetFor, pickDesign } from "../assets/helmetPick";
import { helmetMaterialFor, prepareHelmetScene, suitColorOf, tintSuit } from "../assets/helmets";
import { createPitCrewRig } from "../pitCrewRig";
import { pitBoxPoseOf } from "../pitLanePose";
import { circuitFor } from "../../engine/venue";
import { crewMaterialFor } from "./crewKit";
import { buildOwnGarage, createOwnGarages, surveyBox, trianglesIn } from "./garageKit";
import { inkOn, kitBrandOf, kitKey, ownHelmetDesign, suitEraOf, suitOf } from "./kit";
import { kitGeometry } from "./suitMaterial";
import { paintOwnHelmet } from "./helmetPaint";
import { paintSuit, sleeveAt } from "./suitPaint";
import { disposeOwnKit, kitCacheSize, kitMaterial, kitTexture } from "./textures";

jest.mock("./logo", () => ({ drawBrandLogo: jest.fn(), loadBrandLogo: () => Promise.resolve(false) }));
const { drawBrandLogo } = jest.requireMock("./logo");
// jsdom has no 2D canvas and says so on every call.
beforeAll(() => jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null));
afterAll(() => jest.restoreAllMocks());

const brand = normalizeBrand({ colors: { primary: "#ff6600", secondary: "#102030", accent: "#eeeeee" }, sponsors: [{ slot: "nose", name: "Nova" }, { slot: "tub", name: "Luma" }] });
const ownTeam = { id: "own", custom: true, color: "#ff6600", color2: "#102030", short: "OWN", brand };
const realTeam = { id: "ferrari", color: "#dc0000", color2: "#ffffff", short: "FER" };

/** A 2D context that remembers what it filled. */
const recorder = () => {
  const fills = [];
  const g = new Proxy({ fills }, {
    get: (target, key) => (key in target ? target[key] : (...args) => { if (key === "fillRect" || key === "fill") fills.push([target.fillStyle, ...args]); return {}; }),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  return g;
};

/** The crew figure in small: a standing body with arms down, -Z ahead, three vertices. */
const figureOf = (materialName = "suit_primary") => {
  const bone = (name, x, y, z, parent) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); parent?.add(b); return b; };
  const root = bone("root", 0, 0, 0);
  const pelvis = bone("pelvis", 0, 0.94, 0, root);
  const armL = bone("upperArmL", -0.2, 0.45, 0, pelvis);
  const foreL = bone("foreArmL", 0, -0.25, 0, armL);
  const handL = bone("handL", 0, -0.25, 0, foreL);
  const armR = bone("upperArmR", 0.2, 0.45, 0, pelvis);
  const foreR = bone("foreArmR", 0, -0.25, 0, armR);
  const handR = bone("handR", 0, -0.25, 0, foreR);
  const bones = [root, pelvis, armL, foreL, handL, armR, foreR, handR];
  const geometry = new THREE.BufferGeometry();
  // Chest, back, the left elbow.
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0.05, 1.3, -0.12, 0.05, 1.3, 0.12, -0.2, 1.14, 0], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, -1, 0, 0, 1, -1, 0, 0], 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 2, 3, 0, 0], 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0], 4));
  const mesh = new THREE.SkinnedMesh(geometry, Object.assign(new THREE.MeshStandardMaterial({ color: "#ffffff" }), { name: materialName }));
  const figure = new THREE.Group();
  figure.add(root, mesh);
  figure.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  return { figure, mesh };
};

afterEach(() => {
  disposeOwnKit();
  drawBrandLogo.mockClear();
});

describe("own-kit.json (RNF-07)", () => {
  it("passes its schema and gives every playable season its overalls", () => {
    const validate = new Ajv({ allErrors: true, strict: true, strictTuples: false }).compile(schema);
    expect(validate(KIT) ? [] : validate.errors).toEqual([]);
    for (let year = 1976; year <= 2026; year += 1) expect(KIT.suit.eras.filter((era) => year >= era.from && year <= era.to)).toHaveLength(1);
  });
  it("names only slots and materials of the crew figure", () => {
    expect(crewAssets.figure.lod.length).toBeGreaterThan(0);
    expect(Object.keys(KIT.crew.slots)).toEqual(["suit_primary"]);
  });
});

describe("who wears it (RF-CAR-06)", () => {
  it("is null for a real team and the same object every time for an own one", () => {
    expect(kitBrandOf(realTeam)).toBeNull();
    expect(kitBrandOf(null)).toBeNull();
    expect(kitBrandOf(ownTeam)).toEqual(brand);
    const entrant = { teamId: "own", brand };
    expect(kitBrandOf(entrant)).toBe(kitBrandOf(entrant));
  });
  it("still dresses an old save that has only its two colours", () => {
    const old = kitBrandOf({ custom: true, color: "#ff0000", color2: "#00ff00" });
    expect(suitOf(old, 2012).base).toBe("#ff0000");
  });
  it("keeps the overalls colour of real teams and takes the base of the own one", () => {
    expect(suitColorOf(2012, realTeam)).toBe("#dc0000");
    expect(suitColorOf(1970, realTeam)).toBe(FIGURE.suit.neutralColor);
    expect(suitColorOf(2012, { ...ownTeam, brand: normalizeBrand({ ...brand, suit: { base: "secondary" } }) })).toBe("#102030");
  });
  it("changes its key with the look, never with the object", () => {
    expect(kitKey(brand)).toBe(kitKey(normalizeBrand(JSON.parse(JSON.stringify(brand)))));
    expect(kitKey(brand)).not.toBe(kitKey(normalizeBrand({ ...brand, helmet: { ...brand.helmet, style: "rays" } })));
  });
});

describe("the overalls (SRS §6)", () => {
  it("are neutral with only the badge before team colours", () => {
    const suit = suitOf(brand, FIGURE.suit.eraNeutralTo);
    expect(suit).toMatchObject({ neutral: true, style: "plain", base: FIGURE.suit.neutralColor, sponsors: [] });
    const g = recorder();
    paintSuit(g, 512, brand, FIGURE.suit.eraNeutralTo, {});
    expect(new Set(g.fills.map(([style]) => style).filter((style) => style?.startsWith?.("#")))).toEqual(new Set([FIGURE.suit.neutralColor]));
    expect(drawBrandLogo).toHaveBeenCalledTimes(2);
  });
  it("carry the logo on chest and back, and partners only from their era", () => {
    expect(suitOf(brand, 1978).sponsors).toEqual([]);
    expect(suitOf(brand, 2020).sponsors.map((sponsor) => sponsor.name)).toEqual(["Nova", "Luma"]);
    expect(suitEraOf(1978).chest.sizeM).toBeLessThan(suitEraOf(2020).chest.sizeM);
  });
  it.each(catalog.suitStyles)("paints the %s pattern with the brand's colours", (style) => {
    const own = normalizeBrand({ ...brand, suit: { style, base: "primary", trim: "secondary" } });
    const g = recorder();
    paintSuit(g, 512, own, 2020, { short: "OWN" });
    const colours = g.fills.map(([fill]) => fill);
    expect(colours[0]).toBe("#ff6600");
    expect(colours).toContain("#102030");
  });
  it("puts each vertex where it is on a standing body, front, back and sleeves", () => {
    const { figure, mesh } = figureOf();
    const geometry = kitGeometry(mesh, figure);
    const { kitBody, kitArm } = geometry.attributes;
    expect(kitBody.getX(0)).toBeCloseTo(0.05);
    expect(kitBody.getY(0)).toBeGreaterThan(1.2);
    expect(kitBody.getZ(0)).toBeCloseTo(1);
    expect(kitBody.getZ(1)).toBeCloseTo(-1);
    expect(kitArm.getX(0)).toBe(0);
    expect(kitArm.getX(2)).toBeCloseTo(1);
    // The left elbow: half way down, minus for the left.
    expect(kitArm.getY(2)).toBeCloseTo(-0.5, 1);
    expect(geometry.attributes.position).toBe(mesh.geometry.attributes.position);
    expect(kitGeometry(mesh, figure)).toBe(geometry);
  });
  it("leaves a real team's figure as it was: its own geometry and a plain tint", () => {
    const { figure, mesh } = figureOf();
    const { geometry } = mesh;
    tintSuit(figure, "#dc0000", "#ffffff");
    expect(mesh.geometry).toBe(geometry);
    expect(mesh.material.color.getHexString()).toBe("dc0000");
    expect(mesh.material.customProgramCacheKey()).toBe(new THREE.MeshStandardMaterial().customProgramCacheKey());
  });
  it("tints plainly where nothing can be painted", () => {
    const { figure, mesh } = figureOf();
    tintSuit(figure, "#000000", null, { brand, year: 2020, short: "OWN" });
    expect(`#${mesh.material.color.getHexString()}`).toBe(suitOf(brand, 2020).base);
  });
});

it("carries the hoops of the body on across the armpit at the same height", () => {
  expect(KIT.suit.sleeveM.map(sleeveAt)).toEqual([0, 0.5, 1]);
  const fills = [];
  const g = new Proxy({}, {
    get: (target, key) => (key in target ? target[key] : (...args) => { if (key === "fillRect") fills.push([target.fillStyle, ...args]); }),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  paintSuit(g, 512, normalizeBrand({ ...brand, suit: { style: "hoops", base: "primary", trim: "secondary" } }), 2020, {});
  const low = sleeveAt(KIT.suit.patterns.hoopFromM);
  expect(fills.some(([fill, , y, , h]) => fill === "#102030" && Math.abs((y + h) / 512 - low) < 1e-6)).toBe(true);
});

describe("the helmet (RF-3D-02, RF-3D-05)", () => {
  const real = { id: "real-1", driverId: "real", from: 2010, to: 2012, base: "#FFFFFF", layers: [], sources: [{ url: "x" }] };
  const flag = { ...real, id: "flag-1", driverId: "flag", fallback: true };
  const index = new Map([["real", { driverId: "real", designs: [real] }], ["flag", { driverId: "flag", designs: [flag] }]]);

  it("keeps a real design and dresses who has none of his own", () => {
    expect(pickDesign({ driverId: "real", year: 2011, team: ownTeam }, index)).toEqual({ design: real, match: "season" });
    expect(pickDesign({ driverId: "real", year: 2020, team: ownTeam }, index).match).toBe("earlier");
    expect(pickDesign({ driverId: "nobody", year: 2011, team: ownTeam }, index).match).toBe("own");
    expect(pickDesign({ driverId: "flag", year: 2011, team: ownTeam }, index).match).toBe("own");
    // Real teams: exactly as before.
    expect(pickDesign({ driverId: "flag", year: 2011, team: realTeam }, index)).toEqual({ design: flag, match: "season" });
    expect(pickDesign({ driverId: "nobody", year: 2011, team: realTeam }, index).match).toBe("fallback");
  });
  it("borrows a shell of the year, and the oldest before there were any", () => {
    [[1978, "1980"], [1995, "1993"], [2012, "2011"], [2026, "2019"]].forEach(([year, shell]) => {
      const pick = helmetFor({ driverId: "nobody", year, team: ownTeam }, { index, isPublic: false });
      expect(pick.shell.id).toBe(shell);
      expect(pick.asset.shell).toBe(shell);
      expect(pick.key).toContain(kitKey(brand));
    });
    expect(helmetFor({ driverId: "nobody", year: 2012, team: ownTeam }, { index, manifest: { ...HELMET_MANIFEST, helmets: [] } }).asset).toBeNull();
  });
  it("repaints a copy: the lender's materials stay his", () => {
    const material = Object.assign(new THREE.MeshPhysicalMaterial({ color: "#ffffff" }), { name: "helmet_livery" });
    const trim = Object.assign(new THREE.MeshPhysicalMaterial({ color: "#111111" }), { name: "helmet_trim" });
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BufferGeometry(), material), new THREE.Mesh(new THREE.BufferGeometry(), trim));
    const design = ownHelmetDesign(brand, { year: 2012, short: "OWN" });
    prepareHelmetScene(scene, { design });
    expect(scene.children[0].material).not.toBe(material);
    expect(`#${scene.children[0].material.color.getHexString()}`).toBe(colorOf(brand, brand.helmet.base));
    expect(scene.children[1].material).toBe(trim);
    expect(helmetMaterialFor(design)).toBe(helmetMaterialFor(ownHelmetDesign(brand, { year: 2012, short: "OWN" })));
  });
  it.each(catalog.helmetStyles)("paints %s, and says so in the common design vocabulary", (style) => {
    const own = normalizeBrand({ ...brand, helmet: { style, base: "primary", trim: "secondary" } });
    const g = recorder();
    paintOwnHelmet(g, 512, 512, own, { short: "OWN" });
    expect(g.fills[0][0]).toBe("#ff6600");
    expect(g.fills.some(([fill]) => fill === "#102030")).toBe(true);
    const design = ownHelmetDesign(own, { year: 2020 });
    expect(design).toMatchObject({ base: "#FF6600", confidence: "NV", sources: [] });
    design.layers.forEach((layer) => expect(layer.color).toMatch(/^#[0-9A-F]{6}$/));
  });
});

describe("the crew (RF-SIM-12)", () => {
  it("wears the kit on cloth and helmet and shares the rest", () => {
    const { figure, mesh } = figureOf();
    const ask = (name) => crewMaterialFor({ mesh, frame: figure, material: Object.assign(new THREE.MeshStandardMaterial(), { name }), brand, year: 2020, short: "OWN" });
    expect(ask("suit_primary")).not.toBeNull();
    expect(ask("crew_helmet")).not.toBeNull();
    expect(ask("gloves")).toBeNull();
  });
  it("builds no garage for a grid of real teams", () => {
    const scene = new THREE.Scene();
    const rig = createPitCrewRig(scene, { manifest: null });
    const pose = { heading: 0, inPit: false, v: 60 };
    const at = { x: 0, z: 0, ground: 0, circuit: null };
    rig.update({ object: new THREE.Group() }, pose, null, { car: { id: "a", teamId: "ferrari", color: "#dc0000" }, ...at });
    expect(rig.garages.places.size).toBe(0);
  });
});

describe("the garage (RF-3D-02, RNF-02)", () => {
  // Along x at y = 0, the garages on the right (+z) and the pit wall on the left.
  const world = (owner = "circuit", z = 8) => {
    const root = new THREE.Group();
    root.userData.owner = owner;
    const add = (w, h, d, x, y, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, pz); root.add(m); };
    add(400, 1, 60, 100, -0.5, 0);
    add(400, 5, 2, 100, 2.5, z + 1);
    add(400, 1, 0.3, 100, 0.5, -7);
    root.updateMatrixWorld(true);
    return root;
  };
  const car = { id: "c1", teamId: "own", boxSlot: 0.5, short: "OWN", teamName: "Own" };

  it("measures the ground, the garage front and the pit wall", () => {
    const found = surveyBox([world()], { x: 100, y: 1, heading: 0 }, 1, 0.4);
    expect(found.ground).toBeCloseTo(0);
    expect(found.facadeM).toBeCloseTo(7);
    expect(found.openM).toBe(0);
    expect(found.wallM).toBeCloseTo(7.85);
    expect(surveyBox([], { x: 0, y: 0, heading: 0 }, 1, 2)).toEqual({ ground: 2, facadeM: null, freeM: KIT.garage.fallbackFacadeM, openM: 0, wallM: null, standX: 0, frontY: 0, wallY: 0 });
    // A stand across the grass is not a garage.
    expect(surveyBox([world("circuit", 20)], { x: 100, y: 1, heading: 0 }, 1, 0).facadeM).toBeNull();
  });
  it("looks only at what is near the box, instances too, and takes no post for a front", () => {
    const root = world("circuit", 30);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 9, 0.4), new THREE.MeshBasicMaterial(), 2);
    posts.setMatrixAt(0, new THREE.Matrix4().makeTranslation(100, 4, 6));
    posts.setMatrixAt(1, new THREE.Matrix4().makeTranslation(900, 4, 6));
    root.add(posts);
    root.updateMatrixWorld(true);
    const local = trianglesIn([root], new THREE.Box3(new THREE.Vector3(90, -5, 4), new THREE.Vector3(110, 9, 8)));
    // The post in reach and the top of the ground, not the far post.
    local.geometry.computeBoundingBox();
    expect(local.geometry.boundingBox.max.x).toBeLessThan(400);
    expect(local.geometry.boundingBox.max.y).toBeCloseTo(8.5);
    const found = surveyBox([root], { x: 100, y: 1, heading: 0 }, 1, 0);
    expect(found.facadeM).toBeNull();
    expect(found.freeM).toBeCloseTo(4.5);
    root.visible = false;
    expect(trianglesIn([root], new THREE.Box3().setFromObject(root)).geometry.attributes.position.count).toBe(0);
  });
  it("stays out of the road of the crew and in few draw calls", () => {
    const group = buildOwnGarage(brand, { side: 1, facadeM: 5, openM: 0, wallM: 7, session: false }, { short: "OWN" });
    expect(group.children.length).toBeLessThanOrEqual(3);
    expect(group.userData.owner).toBe("crew");
    const { position } = group.children[0].geometry.attributes;
    // Below head height nothing stands between the pit wall and the crew by the garage front.
    const low = Array.from({ length: position.count }, (_, k) => [position.getY(k), position.getZ(k)]).filter(([y]) => y < 2.2);
    expect(low.filter(([, z]) => z < KIT.garage.equipmentFacadeM && z > -6.04)).toEqual([]);
    expect(low.some(([, z]) => z <= -6.04)).toBe(true);
    const mirrored = buildOwnGarage(brand, { side: -1, facadeM: 5, openM: 0, wallM: NaN, session: false });
    mirrored.children[0].geometry.computeBoundingBox();
    expect(mirrored.children[0].geometry.boundingBox.max.z).toBeLessThan(0);
  });
  it("stands once, moves to the loaded circuit and goes away with it", () => {
    const scene = new THREE.Scene();
    scene.add(world("track"));
    const garages = createOwnGarages(scene);
    const lane = circuitFor({ name: "Australian Grand Prix", layoutId: "melbourne-1" }, 2012);
    const box = pitBoxPoseOf(lane, car);
    garages.sync(brand, car, lane, box.x + 5000, box.y, 0, 2020);
    expect(garages.places.get("own").group).toBeNull();
    garages.sync(brand, car, lane, box.x, box.y, 0, 2020);
    const first = garages.places.get("own").group;
    expect([first.position.x, first.position.z]).toEqual([box.x, box.y]);
    garages.sync(brand, { ...car, id: "c2" }, lane, box.x, box.y, 0, 2020);
    expect(garages.places.get("own").group).toBe(first);
    // The real circuit replaces the temporary one: measured again.
    scene.children[0].visible = false;
    scene.add(world("circuit", 6));
    garages.sync(brand, car, lane, box.x, box.y, 0, 2020);
    const second = garages.places.get("own");
    expect(second.group).not.toBe(first);
    expect(first.parent).toBeNull();
    garages.dispose();
    expect(scene.children.some((child) => child.name === "own-garage")).toBe(false);
  });
});

describe("shared textures (RNF-02)", () => {
  it("keeps a bounded cache and frees what it drops", () => {
    const first = kitTexture("k0", brand, 8, 8, () => {});
    const material = kitMaterial(first, "m", () => new THREE.MeshBasicMaterial());
    const freed = jest.fn();
    material.addEventListener("dispose", freed);
    expect(kitTexture("k0", brand, 8, 8, () => {})).toBe(first);
    for (let k = 1; k <= KIT.textures.cacheMax; k += 1) kitTexture(`k${k}`, brand, 8, 8, () => {});
    expect(kitCacheSize()).toBe(KIT.textures.cacheMax);
    expect(freed).toHaveBeenCalledTimes(1);
  });
  it("inks text so it reads on any colour (RNF-09)", () => {
    expect(inkOn("#ffffff", ["#ffee00"])).toBe("#1b1d21");
    expect(inkOn("#000000", ["#ffee00"])).toBe("#ffee00");
  });
  it("gives the brand of a team as brandOf does", () => expect(kitBrandOf(ownTeam)).toBe(brandOf(ownTeam)));
});
