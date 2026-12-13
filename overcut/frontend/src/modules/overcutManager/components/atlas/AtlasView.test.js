/** RF-3D-02/03/04, RNF-02/03/07, SRS §7.2. */
import React from "react";
import { render, screen } from "@testing-library/react";
import * as THREE from "three";
import AtlasView from "./AtlasView";
import { atlasRoute } from "./AtlasViewCamera";
import { atlasSky, horizon } from "./AtlasViewSky";
import { buildRoad } from "../../three/atlas/road";
import * as studio from "../../three/studio";

const circuit = (closed = true) => ({
  id: "atlas-view-test", name: "Test circuit", lat: 39, lon: -1, width: 10, closed, kind: "road", surface: "asphalt",
  landscape: "grassland",
  points: Array.from({ length: 160 }, (_, i) => {
    const t = 2 * Math.PI * i / 160;
    return closed
      ? [180 * Math.cos(t), 4 * Math.sin(2 * t), 100 * Math.sin(t), 18 * Math.cos(t)]
      : [i * 3, 0, 0, 15];
  }),
  terrain: { x: -600, z: -600, n: 9, step: 150, heights: new Array(81).fill(0) },
});

test("drive follows right-edge-positive bank and holds the last heading on an open road", () => {
  const route = atlasRoute(circuit(false));
  const camera = new THREE.PerspectiveCamera();
  const focus = new THREE.Vector3();
  route.follow(camera, "drive", 1, focus);
  expect(camera.position.x).toBeCloseTo(route.length);
  expect(camera.position.y).toBeGreaterThan(1);
  expect(camera.up.z).toBeCloseTo(-Math.sin(Math.PI / 12));
  expect(camera.getWorldDirection(focus).x).toBeGreaterThan(0.99);
  expect(route.advance(1, 0)).toBe(1);
  expect(route.advance(1, 0.1)).toBeCloseTo(4.5 / route.length);
  expect(route.advance(0.25, 0.2) - 0.25).toBeCloseTo(2 * (route.advance(0.25, 0.1) - 0.25));
});

test.each(["drive", "aerial"])("%s has a continuous seam and deterministic seeks", mode => {
  const route = atlasRoute(circuit());
  const camera = new THREE.PerspectiveCamera();
  const focus = new THREE.Vector3();
  route.follow(camera, mode, 0, focus);
  const position = camera.position.clone();
  const rotation = camera.quaternion.clone();
  for (let i = 0; i < 500; i++) {
    route.follow(camera, mode, i / 500, focus);
    expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
    expect(camera.quaternion.length()).toBeCloseTo(1);
  }
  route.follow(camera, mode, 1 - 0.00001, focus);
  expect(camera.position.distanceTo(position)).toBeLessThan(0.03);
  expect(camera.quaternion.angleTo(rotation)).toBeLessThan(0.01);
  route.follow(camera, mode, 1, focus);
  expect(camera.position.distanceTo(position)).toBeLessThan(0.00001);
  expect(camera.quaternion.angleTo(rotation)).toBeLessThan(0.00001);
});

test.each([0.6, 1.777, 3])("orbit fits every route point at aspect ratio %s", aspect => {
  const site = circuit();
  const route = atlasRoute(site);
  const camera = new THREE.PerspectiveCamera(42, aspect, 1, 8500);
  camera.position.copy(route.center).addScaledVector(route.orbitDirection, route.orbitDistance(camera));
  camera.lookAt(route.center);
  camera.updateMatrixWorld();
  const point = new THREE.Vector3();
  for (const [x, y, z] of site.points) {
    point.set(x, y, z).project(camera);
    expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(1);
  }
});

test("RF-3D-01/04 §7.2 orbit preserves a reordered, textured rim without vertex colours", () => {
  const geo = new THREE.BufferGeometry();
  // Four corners, one extra edge sample and two interior survey vertices.
  geo.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 3, 5, 5, 4, 5, 1, 8, 1, -5, 1, -5, -5, 2, 5, 5, 7, -5, 0, 9, 0,
  ], 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute([
    0.5, 1, 1, 1, 0.6, 0.6, 0, 0, 0, 1, 1, 0, 0.5, 0.5,
  ], 2));
  const map = new THREE.Texture();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map }));
  const apron = horizon(terrain, 520, "forest");
  const { position, uv, color } = apron.geometry.attributes;
  expect(apron.material.map).toBe(map);
  expect(position.array.every(Number.isFinite)).toBe(true);
  expect(Array.from(position.array.slice(0, 15))).toEqual([
    -5, 1, -5, 5, 7, -5, 5, 4, 5, 0, 3, 5, -5, 2, 5,
  ]);
  expect(uv.getX(3)).toBe(0.5);
  expect(uv.getY(3)).toBe(1);
  expect(color.getW(0)).toBe(0);
  expect(color.getW(color.count - 1)).toBe(1);
  expect(apron.geometry.attributes.normal.getY(1)).toBeGreaterThan(0);
  apron.geometry.dispose();
  apron.material.dispose();
  studio.disposeTree(terrain);
});

test("shadow map is reused until the camera crosses its central zone", () => {
  const site = circuit();
  const route = atlasRoute(site);
  const camera = new THREE.PerspectiveCamera();
  const scene = new THREE.Scene();
  const road = buildRoad(site);
  scene.add(road);
  const sky = atlasSky(site, scene, road, route, { capabilities: { maxTextureSize: 1024 } });
  const shadow = scene.getObjectByProperty("isDirectionalLight", true).shadow;
  const target = new THREE.Vector3();
  sky.update(camera, "drive", target);
  expect(shadow.needsUpdate).toBe(true);
  expect(shadow.mapSize.x).toBe(1024);
  shadow.needsUpdate = false;
  sky.update(camera, "drive", target.set(1, 0, 0));
  expect(shadow.needsUpdate).toBe(false);
  sky.update(camera, "drive", target.set(100, 0, 0));
  expect(shadow.needsUpdate).toBe(true);
  const dispose = jest.spyOn(shadow, "dispose");
  sky.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
  studio.disposeTree(scene);
});

afterEach(() => jest.restoreAllMocks());

test("reusing a seek object, pausing and switching cameras preserve the renderer and current lap", () => {
  const renderer = {
    capabilities: { maxTextureSize: 1024 },
    info: { render: { frame: 0 } },
    render: jest.fn(() => { renderer.info.render.frame++; }),
    dispose: jest.fn(),
    setSize: jest.fn(),
  };
  const create = jest.spyOn(studio, "createRenderer").mockReturnValue(renderer);
  let step;
  jest.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {
    step = callback;
    return 17;
  });
  const cancel = jest.spyOn(window, "cancelAnimationFrame");
  const props = { site: circuit(), seek: { fraction: 0.3 }, onProgress: jest.fn(), onError: jest.fn() };
  const view = render(<AtlasView {...props} mode="drive" playing />);
  const canvas = screen.getByLabelText("Test circuit");
  Object.defineProperties(canvas, { clientWidth: { value: 800 }, clientHeight: { value: 450 } });
  step(0);
  expect(props.onProgress).toHaveBeenLastCalledWith(0.3);
  step(50);
  expect(props.onProgress).toHaveBeenCalledTimes(1);
  step(100);
  const progress = props.onProgress.mock.calls[1][0];
  expect(progress).toBeGreaterThan(0.3);
  view.rerender(<AtlasView {...props} mode="aerial" />);
  step(120);
  expect(props.onProgress).toHaveBeenLastCalledWith(progress);
  view.rerender(<AtlasView {...props} mode="orbit" seek={{ fraction: 0.7 }} />);
  step(140);
  expect(props.onProgress).toHaveBeenLastCalledWith(0.7);
  expect(create).toHaveBeenCalledTimes(1);
  expect(renderer.setSize).toHaveBeenCalledWith(800, 450, false);
  expect(props.onError).not.toHaveBeenCalled();
  view.unmount();
  expect(cancel).toHaveBeenCalledWith(17);
  expect(renderer.dispose).toHaveBeenCalledTimes(1);
});

test("a failed WebGL context reports the error to the map fallback", () => {
  const error = new Error("Missing WebGL");
  jest.spyOn(studio, "createRenderer").mockImplementation(() => { throw error; });
  const onError = jest.fn();
  render(<AtlasView site={circuit()} onError={onError} />);
  expect(onError).toHaveBeenCalledWith(error);
});
