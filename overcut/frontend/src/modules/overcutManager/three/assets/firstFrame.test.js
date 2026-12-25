/** RF-3D-01/02/04, RNF-02/04/09. First picture and GPU recovery. */
import { firstFrame } from "./firstFrame";

const start = () => firstFrame(0, { trackWaitMs: 5000, assetWaitMs: 100, frameWaitMs: 200 });
const context = () => ({
  fenceSync: () => ({}), flush: jest.fn(), deleteSync: jest.fn(),
  TIMEOUT_EXPIRED: 1, WAIT_FAILED: 2, clientWaitSync: jest.fn(() => 1),
});

it("waits for the track, cars, effects and a submitted frame even when compilation skips a draw", () => {
  const phase = jest.fn();
  const boot = start();
  expect(boot.next(1, phase)).toBe("wait");
  boot.trackReady();
  boot.next(2, phase);
  boot.gridReady();
  expect(boot.next(3, phase)).toBe("wait");
  boot.effectsReady();
  expect(boot.next(4, phase)).toBe("wait");
  expect(boot.next(5, phase)).toBe("draw");
  expect(boot.next(6, phase)).toBe("draw");
  const gl = context();
  boot.submitted(gl);
  expect(boot.next(7, phase)).toBe("wait");
  expect(gl.clientWaitSync).toHaveBeenCalledWith(expect.anything(), 0, 0);
  expect(boot.ready).toBe(false);
  gl.clientWaitSync.mockReturnValue(3);
  expect(boot.next(8, phase)).toBe("draw");
  expect(boot.ready).toBe(true);
  expect(boot.next(9, phase)).toBe("draw");
  expect(phase.mock.calls.flat()).toEqual(["circuit", "grid", "render", "ready"]);
  boot.dispose();
  expect(gl.deleteSync).toHaveBeenCalledTimes(1);
});

it("never opens the scene on a time limit while the circuit is still loading", () => {
  const phase = jest.fn();
  const boot = start();
  boot.gridReady();
  boot.effectsReady();
  for (const now of [99, 100, 101, 4999]) expect(boot.next(now, phase)).toBe("wait");
  expect(phase.mock.calls.flat()).toEqual(["circuit"]);
  boot.trackReady();
  expect(boot.next(4999, phase)).toBe("wait");
  expect(boot.next(5000, phase)).toBe("draw");
  // A download that hangs for good offers the map, not half a circuit.
  expect(start().next(5000)).toBe("map");
});

it("allows procedural cars after the asset budget and supports contexts without fences", () => {
  const boot = start();
  boot.trackReady();
  expect(boot.next(99)).toBe("wait");
  expect(boot.next(100)).toBe("wait");
  expect(boot.next(101)).toBe("draw");
  boot.submitted({});
  expect(boot.next(102)).toBe("draw");
  expect(boot.ready).toBe(true);
});

it.each(["failed", "timeout", "cancel"])("releases the GPU fence on %s and never signals ready", (reason) => {
  const boot = start();
  const gl = context();
  boot.trackReady();
  boot.next(100);
  boot.submitted(gl);
  if (reason === "failed") gl.clientWaitSync.mockReturnValue(gl.WAIT_FAILED);
  const action = boot.next(reason === "timeout" ? 300 : 102);
  expect(action).toBe(reason === "cancel" ? "wait" : "map");
  boot.dispose();
  expect(boot.ready).toBe(false);
  expect(gl.deleteSync).toHaveBeenCalledTimes(1);
});
