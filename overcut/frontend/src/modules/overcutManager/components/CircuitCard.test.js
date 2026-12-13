/** RF-3D-01/02/03, RNF-02/03/04/09, SRS §7.2. */
import React from "react";
import * as THREE from "three";
import { act, render, screen, waitFor } from "@testing-library/react";
import { atlasRace } from "../engine/customSeason";
import { loadSite } from "./atlas/atlasData";
import manifest from "../data/atlasModels.json";
import { createRenderer, disposeTree } from "../three/studio";
import { fetchCached, gltfLoader } from "../three/assets/loader";
import { loadCircuitAsset } from "../three/assets/assetCircuit";
import CircuitCard from "./CircuitCard";

jest.mock("../three/support", () => ({canRender3D: () => true}));
jest.mock("../three/studio", () => ({
  createRenderer:jest.fn(), environmentFor:() => ({dispose:jest.fn()}), disposeTree:jest.fn(),
}));
jest.mock("../three/assets/loader", () => ({fetchCached:jest.fn(), gltfLoader:jest.fn()}));
jest.mock("../three/assets/assetCircuit", () => ({loadCircuitAsset:jest.fn()}));

const originalObserver = window.IntersectionObserver;
const originalMatch = window.matchMedia;
let observe, renderer, site, race;
const show = visible => act(() => observe([{isIntersecting:visible}]));
const model = manifest.models[31];
const plan = () => screen.getByRole("img", {name:/Circuit layout|Plano del circuito/});

beforeAll(async () => {
  site = await loadSite(31);
  race = { ...atlasRace(site), name:site.name, profile:{}, laps:12 };
  window.matchMedia = () => ({matches:true});
  window.IntersectionObserver = class {
    constructor(callback) { observe = callback; }
    observe() {}
    disconnect() {}
  };
});

afterAll(() => {
  window.IntersectionObserver = originalObserver;
  window.matchMedia = originalMatch;
});

beforeEach(() => {
  jest.clearAllMocks();
  renderer = { capabilities:{getMaxAnisotropy:() => 8},
    setPixelRatio:jest.fn(), setClearColor:jest.fn(), setSize:jest.fn(), render:jest.fn(), dispose:jest.fn() };
  createRenderer.mockReturnValue(renderer);
});

test("Jerez waits for visibility, shares versioned GLB bytes, frames the lap and resumes without decoding twice", async () => {
  const scene = new THREE.Group();
  scene.userData = { atlasId:31, stands:[] };
  const road = new THREE.Group(), around = new THREE.Group();
  road.name = "atlas-road";
  around.name = "atlas-surroundings";
  for (const kind of ["terrain","asphalt"]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
    mesh.name = "atlas-"+kind;
    road.add(mesh);
  }
  scene.add(road,around);
  fetchCached.mockResolvedValueOnce({byteLength:model.bytes});
  const parseAsync = jest.fn().mockResolvedValue({scene});
  gltfLoader.mockReturnValueOnce({parseAsync});
  // The shader gate skips draws until linking finishes. Reduced motion
  // must still retry until one real frame is visible.
  renderer.info = {render:{frame:0}};
  renderer.render.mockImplementation(() => { renderer.info.render.frame++; })
    .mockImplementationOnce(() => {});
  const {unmount} = render(<CircuitCard race={race} year={2024} preview3D/>);
  expect(plan()).toBeInTheDocument();
  expect(createRenderer).not.toHaveBeenCalled();
  expect(fetchCached).not.toHaveBeenCalled();
  show(true);
  await screen.findByRole("link", {name:model.survey.image});
  expect(fetchCached).toHaveBeenCalledWith(expect.stringContaining(model.path+"?v="+manifest.hash),
    expect.objectContaining({expectedBytes:model.bytes}));
  expect(loadCircuitAsset).not.toHaveBeenCalled();
  const camera = renderer.render.mock.calls[0][1];
  camera.updateMatrixWorld();
  expect(site.points.every(([x,y,z]) => {
    const point = new THREE.Vector3(x,y,z).project(camera);
    return Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z)) <= 1;
  })).toBe(true);
  show(false);
  show(true);
  expect(renderer.render).toHaveBeenCalledTimes(3);
  expect(parseAsync).toHaveBeenCalledTimes(1);
  unmount();
  expect(disposeTree).toHaveBeenCalledWith(scene);
  expect(renderer.dispose).toHaveBeenCalledTimes(1);
});

test("closing the briefing during a download prevents a late decode", async () => {
  let finish;
  fetchCached.mockReturnValueOnce(new Promise(resolve => {finish=resolve;}));
  const {unmount} = render(<CircuitCard race={race} year={2024} preview3D/>);
  show(true);
  await waitFor(() => expect(fetchCached).toHaveBeenCalledTimes(1));
  unmount();
  await act(async () => finish({byteLength:model.bytes}));
  expect(gltfLoader).not.toHaveBeenCalled();
  expect(renderer.dispose).toHaveBeenCalledTimes(1);
});

test("a stale Atlas save preserves its own map instead of downloading a different track", async () => {
  const moved = {...site, points:site.points.map(([x,y,z]) => [x+5,y,z])};
  render(<CircuitCard race={{...race,...atlasRace(moved)}} year={2024} preview3D/>);
  show(true);
  await waitFor(() => expect(renderer.dispose).toHaveBeenCalledTimes(1));
  expect(fetchCached).not.toHaveBeenCalled();
  expect(plan()).toBeInTheDocument();
});

test("an unavailable Atlas GLB keeps the map and changing to historical Jerez uses the exact spline", async () => {
  fetchCached.mockRejectedValueOnce(new Error("offline"));
  const {rerender} = render(<CircuitCard race={race} year={2024} preview3D/>);
  show(true);
  await waitFor(() => expect(renderer.dispose).toHaveBeenCalledTimes(1));
  expect(plan()).toBeInTheDocument();
  loadCircuitAsset.mockResolvedValueOnce({scene:new THREE.Group(), spline:{points:[[0,0,0],[90,0,90]]}});
  rerender(<CircuitCard race={{layoutId:"jerez-2", profile:{}, laps:69}} year={1997} preview3D/>);
  show(true);
  await waitFor(() => expect(renderer.render).toHaveBeenCalledTimes(1));
  expect(loadCircuitAsset).toHaveBeenCalledWith(expect.objectContaining({splineId:"jerez-2"}), renderer);
});
