/** @jest-environment node */
/** RF-3D-01/02/03/04, RNF-02/03/05/07, SRS §7.2. */
import * as THREE from "three";
import CROWD from "../../data/balance/crowd.json";
import { createCrowd } from "../crowd";
import { createAtlasCrowd } from "./surroundings";

function bank(id = "atlas-3-1", width = 16, rows = 10, z = 0) {
  return {
    id, rows, procedural: false, seats: rows * width * 2,
    profileStepM: 0.4,
    profile: Array.from({ length: 2 * rows + 1 }, (_, i) => 0.4 * Math.floor(i / 2)),
    slices: [-width / 2, width / 2].map(x => ({
      f: { x, y: 0, z }, b: { x, y: 0.4 * (rows - 1), z: z - 0.8 * rows },
    })),
  };
}

const context = { year: 2014, country: "fr", seed: "public" };
const packed = {
  ...CROWD,
  density: { ...CROWD.density, default: 1 },
  palette: { ...CROWD.palette, flagShare: 1 },
};
const shot = (fov = 1.6) => {
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 2000);
  camera.position.set(0, 3, 600);
  return camera;
};
const mesh = (crowd, key) => crowd.group.getObjectByName("crowd-" + key);
const count = (crowd, key) => mesh(crowd, key)?.geometry.instanceCount || 0;
const seats = (crowd, key) => {
  const { attributes, instanceCount } = mesh(crowd, key).geometry;
  const p = attributes.aOffset;
  return Array.from({ length: instanceCount }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]);
};

test("a 600 m TV shot retains chairs, arm joints and wrist-mounted flags as the lens zooms in", () => {
  const crowd = createAtlasCrowd(context, packed).setStands([bank()]);
  const camera = shot(55);
  const zoom = fov => {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    crowd.update({ camera });
    const sum = ["people", "broadcast", "silhouettes"].reduce((n, k) => n + count(crowd, k), 0);
    expect(sum).toBe(crowd.stats.figures);
    expect(crowd.stats.visibleFigures).toBe(sum);
  };
  expect(mesh(crowd, "strip")).toBeUndefined();
  zoom(55);
  const original = seats(crowd, "silhouettes");
  expect(original).toHaveLength(300); // 32 columns of ten, except the two in the stair.
  expect(original.every(([x]) => Math.abs(x) > 0.55)).toBe(true);
  expect(count(crowd, "flags")).toBe(0);
  zoom(5);
  expect(seats(crowd, "broadcast")).toEqual(original);
  const { aDetail } = mesh(crowd, "broadcast").geometry.attributes;
  expect(new Set(Array.from({ length: aDetail.count }, (_, i) => aDetail.getX(i)))).toEqual(new Set([0,1,2,3,4,5,6]));
  expect(seats(crowd, "flags")).toEqual(original);
  zoom(1.6);
  expect(seats(crowd, "people")).toEqual(original);
  expect(seats(crowd, "flags")).toEqual(original);
  camera.lookAt(0, 0, 1000);
  crowd.update({ camera });
  expect(crowd.stats.visibleChunks).toBe(0);
  expect(crowd.stats.visibleFigures).toBe(0);
  expect(crowd.group.getObjectByName("crowd").children.every(m => !m.visible)).toBe(true);
  crowd.dispose();
});

test.each(["low", "medium", "high"])("%s quality reserves its budgets for visible spectators once", quality => {
  const front = bank("atlas-43-1", 72, 64);
  const behind = bank("atlas-43-2", 72, 64, 675);
  const crowd = createAtlasCrowd({ ...context, quality }).setStands([behind, front]);
  const camera = new THREE.OrthographicCamera(-39, 39, 10, -10, 0.1, 1400);
  camera.position.set(0, 11, 600);
  crowd.update({ camera });
  const a = mesh(crowd, "people") ? seats(crowd, "people") : [];
  const b = seats(crowd, "broadcast");
  const c = seats(crowd, "silhouettes");
  const visible = [...a, ...b, ...c];
  expect(a).toHaveLength(CROWD.lod.maxPeople[quality]);
  expect(b.length).toBeLessThanOrEqual(Math.max(512, 4 * CROWD.lod.maxPeople[quality]));
  expect(visible.every(([, y, z]) => z < 0 && ![24,25,49,50].includes(Math.round(y / 0.4)))).toBe(true);
  expect(new Set(visible.map(p => p.join(","))).size).toBe(crowd.stats.visibleFigures);
  expect(crowd.group.getObjectByName("crowd").children.length).toBeLessThanOrEqual(4);
  crowd.dispose();
});

test("shared race clock and flag owners stay in sync during pause, correction and release", () => {
  const crowd = createAtlasCrowd(context, packed).setStands([bank("atlas-105-0", 8, 1)]);
  const camera = shot();
  crowd.update({ camera, dt: 1, simDt: 1, tau: 1 });
  const people = mesh(crowd, "people");
  const flags = mesh(crowd, "flags");
  const compile = m => {
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
    m.material.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain("vec3 hip");
    return shader.uniforms;
  };
  const bodies = compile(people);
  const cloth = compile(flags);
  expect(cloth.uTime).toBe(bodies.uTime);
  expect(cloth.uExcite).toBe(bodies.uExcite);
  const stream = people.geometry.attributes.aOffset.data;
  const version = stream.version;
  crowd.update({ camera, dt: 5, simDt: 0, tau: 1 });
  expect(cloth.uTime.value).toBe(1);
  expect(stream.version).toBe(version);
  const probe = crowd.seatProbe({ minX: -20, minZ: -20, size: 40, nx: 1, nz: 1 });
  probe.triangle(0, 0, 0, 0, -20, 0.28, -20, 40, 0, 0, 0, 0, 40, 1600);
  probe.finish();
  crowd.update({ camera, dt: 1, simDt: 16, tau: 17 });
  expect(stream.version).toBeGreaterThan(version);
  expect(cloth.uTime.value).toBe(2);
  expect(crowd.stats.figures).toBeGreaterThan(0);
  expect(crowd.stats.figures).toBeLessThan(16);
  expect(crowd.stats.flags).toBe(crowd.stats.figures);
  expect(seats(crowd, "people").every(([, y]) => Math.abs(y - 0.28) < 1e-5)).toBe(true);
  expect(seats(crowd, "flags")).toEqual(seats(crowd, "people"));
  const dispose = jest.fn();
  const owned = [bodies.uFlags.value, bodies.uExcite.value, flags.material, people.material, people.geometry];
  owned.forEach(x => x.addEventListener("dispose", dispose));
  crowd.setStands([]);
  crowd.dispose();
  expect(dispose).toHaveBeenCalledTimes(owned.length);
});

test("open ground stays chair-free among regular seats, including flags and long shots", () => {
  const lawn = { ...bank("atlas-64-lawn-0", 3, 1, 7), surface: "lawn" };
  const raised = bank("atlas-26-survey-0", 3, 1);
  const crowd = createAtlasCrowd(context, packed).setStands([lawn, raised]);
  for (const [fov, key] of [[55, "silhouettes"], [5, "broadcast"], [1.6, "people"], [1.6, "flags"]]) {
    crowd.update({ camera: shot(fov) });
    const m = mesh(crowd, key);
    const { aRand, aOffset } = m.geometry.attributes;
    expect(m.geometry.instanceCount).toBe(12);
    for (let i = 0; i < m.geometry.instanceCount; i++) {
      expect(aRand.getY(i) < 0).toBe(aOffset.getZ(i) > 0);
    }
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
    m.material.onBeforeCompile(shader);
    const card = key === "silhouettes";
    expect(shader.vertexShader).toContain(card ? "bool standing = excite > aRand.y" : "bool seated = excite <= aRand.y");
    expect(shader.vertexShader.includes("excite > abs(aRand.y) *")).toBe(!card);
    expect(shader.vertexShader.includes("joint == 6.0 && aRand.y < 0.0")).toBe(!card && key !== "flags");
  }
  crowd.dispose();
});

test("historical circuits keep their own renderer and Atlas honours restricted attendance", () => {
  const historic = createCrowd(context).setStands([bank()]);
  expect(mesh(historic, "strip")).toBeTruthy();
  historic.dispose();
  const closed = createAtlasCrowd({ ...context, year: 2020 }).setStands([bank()]);
  expect(closed.stats.figures).toBe(0);
  expect(closed.group.children).toHaveLength(0);
  closed.dispose();
});
