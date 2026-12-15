/** RF-3D-01/02/04/05/06, RNF-02/03/04, §7.2. The offline audit also decodes every delivery GLB. */
import * as THREE from "three";
import base from "../../data/manager-assets.json";
import fleet from "../../data/formula-assets.json";
import { assetUrl, carAssetFor, carChoicesFor, creditsFor } from "./manifest";
import { expandFormulaCar } from "./formulaCars";
import { cleanProfile, tyreProfileOf } from "./carTyres";
import { driverEyeOf, steeringOf } from "./steering";
import { cockpitOf, seatFor } from "./helmets";
import { glbDriverOf } from "./helmetPick";
import { modifiedOf } from "./carFlaps";
import { levelFrom } from "./assetCar";

const PRIVATE = { isPublic: false };
const PUBLIC = { isPublic: true };
const keys = Object.keys(fleet.cars);
const split = (key) => [Number(key.slice(0, 4)), key.slice(5)];

describe("original single seaters · §7.2", () => {
  it("extends 39 seasons exactly once per real entry, without replacing an installed chassis", () => {
    const installed = base.cars.filter((row) => row.season >= 1988 && row.season <= 2026);
    expect(installed).toHaveLength(153);
    expect(keys).toHaveLength(378);
    const protectedKeys = Object.values(fleet.legacy).map(([id]) => id);
    expect(new Set([...keys, ...protectedKeys]).size).toBe(531);
    expect(new Set([...keys, ...protectedKeys].map((id) => split(id)[0])).size).toBe(39);
    const pairs = new Set([...Object.keys(fleet.legacy), ...keys.map((id) => id.slice(0, 5) + fleet.cars[id].team)]);
    expect(pairs.size).toBe(462);
    let multiple = 0;
    for (const pair of pairs) {
      const [year, team] = split(pair);
      const car = carAssetFor(year, team, PRIVATE);
      const versions = carChoicesFor(year, team, PRIVATE);
      expect(versions[0].id).toBe(car.formulaId || "");
      expect(new Set(versions.map((row) => row.id)).size).toBe(versions.length);
      if (versions.length > 1) multiple += 1;
    }
    expect(multiple).toBe(66);
    for (const entry of installed) expect(carAssetFor(entry.season, entry.teamRef, PRIVATE)).toBe(entry);
    for (const id of ["1989-first-f189", "1993-march-cg911c", "1995-larrousse-lh95"]) {
      expect(expandFormulaCar(id)).toBeNull();
    }
  });

  it("never leaks a period livery to the wrong constructor, season or public build", () => {
    expect(carAssetFor(1988, "mclaren", { ...PRIVATE, formulaId: "1988-ags-jh23" })).toBeNull();
    expect(carAssetFor(1989, "ags", { ...PRIVATE, formulaId: "1988-ags-jh23" })).toBeNull();
    expect(carAssetFor(1988, "ags", PRIVATE, { cars: [] })).toBeNull();
    expect(carAssetFor(1990, "benetton", { ...PRIVATE, formulaId: "1990-benetton-b189b" }).chassis).toBe("B189B");
    for (const formulaId of keys) {
      const y = split(formulaId)[0];
      const team = fleet.cars[formulaId].team;
      const asset = carAssetFor(y, team, { ...PRIVATE, formulaId });
      expect(asset.formulaId).toBe(formulaId);
      expect(carAssetFor(y, team, { ...PUBLIC, formulaId })).toBeNull();
      expect(glbDriverOf(asset)).toBeNull();
      expect(modifiedOf(asset)).toBe(false);
      expect(asset.author && asset.license).toBeTruthy();
      expect(assetUrl(asset.lods[0].file)).toContain(`/${formulaId}.lod0.glb?v=${fleet.hash}`);
      expect(asset.lods.map((l) => l.triangles)).toEqual([...asset.lods.map((l) => l.triangles)].sort((a, b) => b - a));
      expect(asset.lods.reduce((sum, l) => sum + l.bytes, 0)).toBeLessThanOrEqual(8_000_000);
    }
    expect(creditsFor(2026).some((entry) => entry.chassis === "FW48" && entry.author === "OverCut")).toBe(true);
  });

  it("has measured hubs at the road, arm's reach to the rim and the right wing assemblies in each era", () => {
    for (const id of keys) {
      const asset = expandFormulaCar(id);
      const { season, metrics } = asset;
      const { wheelbaseM } = metrics;
      const steering = steeringOf(asset);
      const eye = driverEyeOf(steering, wheelbaseM);
      const cockpit = cockpitOf(asset);
      expect(eye.every(Number.isFinite)).toBe(true);
      const seat = seatFor({ year: season, asset });
      if (season >= 2018) {
        expect(cockpit.headM).toEqual(fleet.cars[id].seating.headM);
        expect(steering.eyeM).toEqual(fleet.cars[id].seating.eyeM);
        expect(cockpit.rimM - seat.head[1]).toBeGreaterThan(0.035);
        expect(cockpit.rimM - seat.head[1]).toBeLessThan(0.10);
        expect(eye[1] - seat.head[1]).toBeCloseTo(0.014, 5);
        expect(eye[0] - seat.head[0]).toBeCloseTo(0.08, 5);
        expect(eye[1]).toBeGreaterThan(steering.centre[1] + steering.rimM[1] / 2);
        expect(eye[2]).toBeCloseTo(0, 5);
        const raised = { ...steering, centre: steering.centre.map((x, i) => (i === 1 ? x + 0.02 : x)) };
        expect(driverEyeOf(raised, wheelbaseM)).toEqual(eye);
      } else {
        expect(eye[1]).toBeGreaterThan(cockpit.rimM);
        expect(cockpit.headM).toBeUndefined();
        expect(steering.eyeM).toBeUndefined();
      }
      expect(seat.head.every(Number.isFinite)).toBe(true);
      expect(seat.head[1]).toBeLessThan(metrics.heightM);
      expect(asset.wheelNodes).toHaveLength(4);
      for (const wheel of asset.wheelNodes) {
        const [x, y, z] = metrics.wheelHubs[wheel];
        const profile = tyreProfileOf(asset, wheel);
        expect(y).toBeCloseTo(profile.radius, 5);
        expect(profile.rows).toEqual(cleanProfile(profile.rows));
        expect(Math.sign(x)).toBe(wheel.endsWith("l") ? -1 : 1);
        expect(z).toBeCloseTo(wheel.startsWith("wheel_f") ? -wheelbaseM : 0, 5);
      }
      expect(Boolean(asset.flapNodes?.rear)).toBe(season >= 2011);
      expect(asset.flapNodes?.front?.length || 0).toBe(season === 2026 ? 2 : 0);
    }
  });

  it("uses the original rim measurements when a prior index lacks a headset and eye position", () => {
    const id = "2024-mclaren-mcl38";
    const previous = { ...fleet.cars[id] };
    delete previous.seating;
    const asset = expandFormulaCar(id, { ...fleet, cars: { [id]: previous } });
    const seat = seatFor({ year: asset.season, asset });
    expect(seat.head[1]).toBeCloseTo(asset.cockpit.rimM, 5);
    expect(driverEyeOf(asset.steering, asset.metrics.wheelbaseM)[1]).toBeGreaterThan(seat.head[1]);
  });

  it("assembles wheel, steering, wing damage and active aero pivots without legacy identifiers", () => {
    const asset = expandFormulaCar("2026-williams-fw48");
    const scene = new THREE.Group();
    const add = (name, parent = scene) => {
      const part = new THREE.Group();
      part.name = name;
      parent.add(part);
      return part;
    };
    for (const wheel of asset.wheelNodes) add(wheel).position.fromArray(asset.metrics.wheelHubs[wheel]);
    add(asset.steeringNode);
    const wing = add("front_wing");
    add("front_wing_ep_l", wing);
    add("front_wing_ep_r", wing);
    for (const flap of asset.flapNodes.front) add(flap.node, wing);
    add(asset.flapNodes.rear.node);
    const { userData } = levelFrom({ scene }, asset);
    expect(userData.steeringNode.node.name).toBe("steering_wheel");
    expect(userData.flapNodes).toHaveLength(3);
    expect(userData.damageNodes.flaps).toHaveLength(2);
    expect(userData.suspension.map((s) => s.rest)).toEqual([0, 0, 0, 0]);
  });
});
