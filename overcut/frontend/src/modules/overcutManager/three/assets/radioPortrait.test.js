import * as THREE from "three";
import { loadGltfUrl } from "./loader";
import { compileInBackground } from "./compileGate";
import { radioPortrait } from "./radioPortrait";

jest.mock("three", () => ({ ...jest.requireActual("three"), WebGLRenderer: jest.fn() }));
jest.mock("./loader", () => ({ loadGltfUrl: jest.fn() }));
jest.mock("./helmets", () => ({ prepareHelmetScene: jest.fn() }));
jest.mock("./helmetPick", () => ({ helmetCacheFamily: () => "helmets", helmetUrl: file => file }));
jest.mock("./compileGate", () => ({ compileInBackground: jest.fn() }));

it("does not interrupt a concurrent portrait while linking a slow shader during a pan", async () => {
  jest.useFakeTimers();
  const view = {
    setSize: jest.fn(), render: jest.fn(), dispose: jest.fn(), forceContextLoss: jest.fn(),
    extensions: { has: () => true }, domElement: { toBlob: callback => callback(new Blob(["portrait"])) },
  };
  THREE.WebGLRenderer.mockImplementation(() => view);
  const read = jest.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(function () {
    Object.defineProperty(this, "result", { value: "image" });
    this.onload();
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry()));
  loadGltfUrl.mockResolvedValue({ scene });
  const pick = key => ({ key, asset: { lods: [{ file: key }] } });
  let finish;
  compileInBackground.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  try {
    const first = radioPortrait(pick("a"));
    expect(radioPortrait(pick("a"))).toBe(first);
    expect(await radioPortrait(pick("b"))).toBe("image");
    expect(view.render).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(4500);
    expect(view.dispose).not.toHaveBeenCalled();
    finish();
    expect(await first).toBe("image");
    expect(view.render).toHaveBeenCalledTimes(2);
    expect(THREE.WebGLRenderer).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(3000);
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(view.forceContextLoss).toHaveBeenCalledTimes(1);
  } finally {
    read.mockRestore();
    jest.useRealTimers();
  }
});
