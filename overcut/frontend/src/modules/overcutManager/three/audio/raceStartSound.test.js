/** Sound of the race start as the live view feeds it (RF-3D-04, RF-SIM-10, RNF-05, RNF-07): the race clock stands
 * at 0 while the lights come on, and the click that opened the race is enough for the browser to let it sound. */
import React from "react";
import { act, render } from "@testing-library/react";
import audioData from "../../data/balance/audio.json";
import { createRaceAudio, useRaceAudio } from "./index";

const GRID = audioData.ambience.gridRevs;
const ENTRY = GRID.byEra[0];

const param = () => ({ value: 0, setTargetAtTime: jest.fn(), setValueAtTime: jest.fn(), linearRampToValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn(), cancelScheduledValues: jest.fn() });
const node = () => new Proxy({ connect: (to) => to, disconnect() {}, start() {}, stop() {}, setPeriodicWave() {} }, {
  get: (target, key) => {
    if (!(key in target) && typeof key === "string") target[key] = param();
    return target[key];
  },
});
class FakeContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.state = "running";
    this.destination = node();
    this.listener = node();
    this.resume = jest.fn(() => Promise.resolve());
    FakeContext.last = this;
    ["Gain", "Oscillator", "BufferSource", "BiquadFilter", "Panner", "StereoPanner", "DynamicsCompressor", "WaveShaper", "Delay", "ChannelMerger", "ChannelSplitter"].forEach((name) => {
      this[`create${name}`] = node;
    });
  }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { duration: length / rate, getChannelData: (k) => data[k] };
  }
  createPeriodicWave() { return {}; }
  suspend() { return Promise.resolve(); }
  close() { this.state = "closed"; return Promise.resolve(); }
}

const env = process.env.NODE_ENV;
beforeEach(() => {
  window.AudioContext = FakeContext;
  FakeContext.last = null;
});
afterEach(() => {
  process.env.NODE_ENV = env;
  delete window.AudioContext;
  delete window.navigator.userActivation;
});

test("with the race clock at 0 the revs rise from the first light, hold, stop while paused and do not drop at lights out", () => {
  process.env.NODE_ENV = "development"; // window.__ocAudioDebug: what the audio hears per car
  const audio = createRaceAudio({ seed: "start", year: 2024 });
  audio.start();
  let now = 0;
  const rpm = (frame, seconds = 0.1) => {
    for (let k = 0; k < Math.round(seconds * 10); k += 1) {
      now += 0.1;
      FakeContext.last.currentTime = now;
      audio.frame({ mode: "tv", focusId: "a", playing: true, cars: [{ id: "a", teamId: "t", pose: { x: 0, y: 0, heading: 0, v: 0, ...frame.pose } }], tau: 0, ...frame });
    }
    return window.__ocAudioDebug.cars[0].rpm;
  };
  const lights = (n) => ({ start: { phase: "lights", lights: n } });
  const idle = rpm({ start: { phase: "grid", lights: 0 } }, 1);
  expect(idle).toBeLessThanOrEqual(ENTRY.idleRpm[1]);
  const mid = rpm(lights(1), 0.5);
  expect(mid).toBeGreaterThan(idle);
  expect(rpm({ ...lights(1), playing: false }, 2)).toBeCloseTo(mid, 6);
  const held = rpm(lights(3), 2);
  expect(held).toBeGreaterThanOrEqual(ENTRY.holdRpm[0]);
  expect(rpm(lights(5), 2)).toBeCloseTo(held, 6);
  const out = { started: true, start: { phase: "out", lights: 0 } };
  // The engine's trace climbs from idle in its first quarter of a second.
  expect(rpm({ ...out, tau: 0.03, pose: { rpm: 4000, gear: 1, v: 0.4 } })).toBeCloseTo(held, 6);
  // Then the trace rules.
  expect(rpm({ ...out, tau: 0.4, pose: { rpm: 8000, gear: 1, v: 5 } })).toBeCloseTo(8000, 6);
  audio.dispose();
});

const Probe = ({ out }) => {
  out.current = useRaceAudio({ seed: "probe", year: 2024 });
  return null;
};

test("the click that opened the race is enough: the sound is on without another one", () => {
  Object.defineProperty(window.navigator, "userActivation", { configurable: true, value: { hasBeenActive: true } });
  const out = {};
  const view = render(<Probe out={out} />);
  expect(out.current.enabled).toBe(true);
  // A browser that still wants the gesture here gets it with the first click.
  const { resume } = FakeContext.last;
  const before = resume.mock.calls.length;
  act(() => { window.dispatchEvent(new Event("pointerdown")); });
  expect(resume.mock.calls.length).toBe(before + 1);
  view.unmount();
});

test("without any gesture on the page it waits for the first click", () => {
  const out = {};
  const view = render(<Probe out={out} />);
  expect(out.current.enabled).toBe(false);
  act(() => { window.dispatchEvent(new Event("pointerdown")); });
  expect(out.current.enabled).toBe(true);
  view.unmount();
});
