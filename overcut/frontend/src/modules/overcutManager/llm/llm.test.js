/**
 * The optional dialogue model without its model (GESTION-VIVA §8.8, §12.3 and §13; RF-INB-04, RNF-03, RNF-04, RNF-07).
 * The suite never loads wllama: a fake engine answers. tools/manager-llm/bench/app_check.py checks the real one in Chrome.
 */

import fs from "fs";
import path from "path";
import { webcrypto } from "crypto";
import Ajv from "ajv";
import modelSchema from "../engine/packs/schema/dialogue-model.schema.json";
import releaseSchema from "../engine/packs/schema/dialogue-release.schema.json";
import { MODEL, RELEASE, devMode, downloadBytes, planFor, releaseLabel, statesFor } from "./manifest";
import { canInstall, createSlowWatch, inspectDevice, lowerTier, tierFor } from "./device";
import { blockDigest } from "./hash";
import { createModelAdapter } from "./adapter";
import { PROMPT_VERSION, toIntent, understandGrammar, understandPrompt } from "../engine/gestion/dialogue/prompt";
import { scriptedAdapter } from "../engine/gestion/testkit";
import { RECORD_KEY, hasModelRecord, readRecord } from "./record";

const clone = (value) => JSON.parse(JSON.stringify(value));
const LOCAL = { base: "http://127.0.0.1:5191/manager-llm/" };

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
};

const published = (change = {}) => ({
  ...clone(RELEASE),
  state: { understand: "preview", speak: "preview" },
  version: "1.0.0",
  date: "2027-01-10",
  promptVersion: 3,
  adapter: { ...MODEL.devAdapter, id: "overcut-1", scale: 1 },
  gates: [{ id: "invented-figures", safety: true, n: 3000, value: 0, limit: "0", passed: true }],
  ...change,
});

const goodDevice = { secure: true, mobile: false, storage: true, webgpu: true, f16: true, freeBytes: 50e9, saveData: false };

/** Answers like the engine: files "on disk", timings to order, and calls that can hang until they are cancelled. */
const fakeEngine = (over = {}) => {
  const disk = new Map();
  const engine = {
    disk,
    calls: [],
    loads: 0,
    ms: { understand: 900, speak: 1100 },
    next: null,
    stored: async (file) => {
      const bytes = disk.get(file.url) || 0;
      return { bytes, complete: bytes === file.bytes };
    },
    fetchFile: async (file, { onBytes }) => {
      onBytes(file.bytes / 2);
      disk.set(file.url, file.bytes);
      onBytes(file.bytes);
    },
    open: async (file) => (disk.has(file.url) ? { size: disk.get(file.url), file } : null),
    prune: async (keep = []) => {
      const urls = keep.map((file) => file.url);
      [...disk.keys()].forEach((url) => urls.includes(url) || disk.delete(url));
    },
    load: async () => {
      engine.loads += 1;
      engine.inMemory = true;
    },
    chat: async (request) => {
      engine.calls.push(request);
      const kind = request.maxTokens === MODEL.budgets.speak.output || request.maxTokens === MODEL.probe.speakTokens ? "speak" : "understand";
      if (engine.next && request.maxTokens >= MODEL.budgets.speak.output) return engine.next(request, kind);
      return { text: '{"acts":[{"a":"thank","q":"Gracias"}]}', finish: "stop", firstMs: 300, ms: engine.ms[kind] };
    },
    countTokens: async (text) => Math.ceil(text.length / 4),
    exit: async () => {
      engine.inMemory = false;
    },
    ...over,
  };
  return engine;
};

const setup = ({ engine = fakeEngine(), release = published(), dev = null, promptVersion = 3, device = goodDevice, model = MODEL, storage = memoryStorage(), nav = {}, digest } = {}) => {
  let engines = 0;
  const adapter = createModelAdapter({
    release, dev, promptVersion, model, storage, nav,
    loadEngine: async () => {
      engines += 1;
      return engine;
    },
    inspect: async () => device,
    digest: digest || (async (blob) => blob.file.blocks),
  });
  return { adapter, engine, storage, engines: () => engines };
};

const PROMPT = [{ role: "system", content: "Reglas" }, { role: "user", content: "Gracias" }];
const ready = async (options) => {
  const made = setup(options);
  await made.adapter.install();
  await made.adapter.load();
  return made;
};

describe("data", () => {
  const ajv = new Ajv({ allErrors: true, strict: false });

  test("both files follow their schema and nothing is published yet", () => {
    expect(ajv.validate(modelSchema, MODEL)).toBe(true);
    expect(ajv.validate(releaseSchema, RELEASE)).toBe(true);
    expect(["off", "preview", "released"]).toContain(RELEASE.state.understand);
  });

  test("a request with its answer never passes 1,024 tokens and the parts add up", () => {
    const { budgets } = MODEL;
    ["understand", "speak"].forEach((kind) => {
      const { input, output, ...parts } = budgets[kind];
      expect(input + output).toBeLessThanOrEqual(budgets.requestTokens);
      expect(Object.values(parts).reduce((sum, value) => sum + value, 0)).toBe(input);
    });
    expect(budgets.requestTokens).toBeLessThanOrEqual(1024);
  });

  test("preview needs its safety gates and released needs all of them, people included", () => {
    const valid = (release) => ajv.validate(releaseSchema, release);
    expect(valid(published())).toBe(true);
    expect(valid(published({ adapter: null }))).toBe(false);
    expect(valid(published({ gates: [] }))).toBe(false);
    const failing = { id: "style", safety: false, n: 200, value: 3.1, limit: ">= 4.0", passed: false };
    expect(valid(published({ gates: [...published().gates, failing] }))).toBe(true);
    expect(valid(published({ gates: [{ ...failing, safety: true }] }))).toBe(false);
    const released = { understand: "released", speak: "preview" };
    expect(valid(published({ state: released }))).toBe(false);
    const human = { id: "human-messages", safety: false, n: 300, value: 0.88, limit: ">= 0.85", passed: true };
    expect(valid(published({ state: released, gates: [...published().gates, human] }))).toBe(true);
    expect(valid(published({ state: released, gates: [...published().gates, human, failing] }))).toBe(false);
  });

  test("the installed engine is exactly the version of the data file, both builds", () => {
    const root = path.resolve(__dirname, "../../../..");
    const wanted = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).dependencies;
    ["@wllama/wllama", "@wllama/wllama-compat"].forEach((name) => {
      expect(wanted[name]).toBe(MODEL.runtime.version);
      expect(JSON.parse(fs.readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")).version).toBe(MODEL.runtime.version);
    });
    expect(fs.statSync(path.join(root, "node_modules/@wllama/wllama/esm/wasm/wllama.wasm")).size).toBe(MODEL.download.runtimeBytes);
  });
});

describe("what is published", () => {
  test("off means no files and no permissions, whatever is written elsewhere", () => {
    const release = { ...clone(RELEASE), state: { understand: "off", speak: "off" }, adapter: null };
    expect(planFor({ release, dev: null })).toBeNull();
    expect(statesFor({ release, dev: null })).toEqual({ understand: "off", speak: "off" });
    expect(releaseLabel(statesFor({ release, dev: null }))).toBe("off");
  });

  test("files live under their own hash on this site, and the size includes the engine", () => {
    const plan = planFor({ release: published(), dev: null, origin: "https://example.org" });
    expect(plan.files.map((file) => file.url)).toEqual([
      `https://example.org/manager-llm/${MODEL.models.full.sha256.slice(0, 12)}/${MODEL.models.full.file}`,
      `https://example.org/manager-llm/${MODEL.devAdapter.sha256.slice(0, 12)}/${MODEL.devAdapter.file}`,
    ]);
    expect(downloadBytes(plan)).toBe(MODEL.models.full.bytes + MODEL.devAdapter.bytes + MODEL.download.runtimeBytes);
    expect(downloadBytes(plan) / 1e6).toBeCloseTo(1282.8, 0);
  });

  test("the light model exists only with its own gates and never speaks", () => {
    expect(planFor({ variant: "light", release: published(), dev: null })).toBeNull();
    const release = published({ light: { state: "preview", adapter: { ...MODEL.devAdapter, id: "light-1" } } });
    expect(planFor({ variant: "light", release, dev: null }).model).toBe(MODEL.models.light.id);
    expect(statesFor({ variant: "light", release, dev: null })).toEqual({ understand: "preview", speak: "off" });
  });

  test("the development switch only works on this machine and only towards this machine", () => {
    const storage = memoryStorage();
    storage.setItem("overcut.llm.dev", JSON.stringify({ base: "http://127.0.0.1:5191/manager-llm" }));
    expect(devMode({ storage, location: { hostname: "localhost", href: "http://localhost:3000/" } })).toEqual(LOCAL);
    expect(devMode({ storage, location: { hostname: "overcutf1.com", href: "https://overcutf1.com/" } })).toBeNull();
    storage.setItem("overcut.llm.dev", JSON.stringify({ base: "https://evil.example/" }));
    expect(devMode({ storage, location: { hostname: "localhost", href: "http://localhost:3000/" } })).toEqual({});
    storage.setItem("overcut.llm.dev", "{broken");
    expect(devMode({ storage, location: { hostname: "localhost", href: "http://localhost:3000/" } })).toBeNull();
    // `npm start` offers the trial adapter by itself; "off" turns it away, and a published page never gets it.
    const here = { hostname: "localhost", href: "http://localhost:3000/" };
    expect(devMode({ storage: memoryStorage(), location: here, server: true })).toEqual({});
    expect(devMode({ storage: memoryStorage(), location: here, server: false })).toBeNull();
    expect(devMode({ storage: memoryStorage(), location: { hostname: "overcutf1.com", href: "https://overcutf1.com/" }, server: true })).toBeNull();
    storage.setItem("overcut.llm.dev", '"off"');
    expect(devMode({ storage, location: here, server: true })).toBeNull();
  });
});

describe("the computer", () => {
  const gpu = (features = ["shader-f16"], info = {}) => ({ requestAdapter: async () => ({ features: new Set(features), info }) });
  const disk = { getDirectory: () => {}, estimate: async () => ({ quota: 20e9, usage: 4e9 }) };

  test("a desktop with WebGPU, shader-f16 and space passes", async () => {
    const device = await inspectDevice({ secure: true, nav: { userAgent: "Windows NT 10.0 Chrome", gpu: gpu(), storage: disk } });
    expect(device).toMatchObject({ webgpu: true, f16: true, mobile: false, freeBytes: 16e9 });
    expect(canInstall(device)).toEqual({ ok: true });
  });

  test.each([
    ["insecure", { secure: false }],
    ["mobile", { mobile: true }],
    ["storage", { storage: false }],
    ["webgpu", { webgpu: false }],
    ["f16", { f16: false }],
    ["space", { freeBytes: 2.9e9 }],
  ])("without it the game stays without model: %s", (reason, change) => {
    expect(canInstall({ ...goodDevice, ...change })).toMatchObject({ ok: false, reason });
  });

  test("bytes already on disk count as space, and data saving only warns", () => {
    expect(canInstall({ ...goodDevice, freeBytes: 2.5e9 }, { already: 6e8 }).ok).toBe(true);
    expect(canInstall({ ...goodDevice, saveData: true })).toEqual({ ok: true, warn: "save-data" });
  });

  test("a software GPU, a failing driver, a phone and an iPad are told apart", async () => {
    const soft = await inspectDevice({ secure: true, nav: { userAgent: "x", gpu: gpu(["shader-f16"], { isFallbackAdapter: true }), storage: disk } });
    expect(soft.webgpu).toBe(false);
    const broken = await inspectDevice({ secure: true, nav: { userAgent: "x", gpu: { requestAdapter: async () => { throw new Error("driver"); } }, storage: { ...disk, estimate: async () => { throw new Error("no"); } } } });
    expect(broken).toMatchObject({ webgpu: false, freeBytes: null });
    expect((await inspectDevice({ secure: true, nav: { userAgent: "Android 15 Mobile" } })).mobile).toBe(true);
    expect((await inspectDevice({ secure: true, nav: { userAgent: "Macintosh", maxTouchPoints: 5 } })).mobile).toBe(true);
    expect((await inspectDevice({ secure: true, nav: { userAgent: "Macintosh", maxTouchPoints: 0 } })).mobile).toBe(false);
  });

  test("the tier comes from the time of a whole turn", () => {
    expect(tierFor({ understandMs: 1500, speakMs: 3500 })).toBe("full");
    expect(tierFor({ understandMs: 1500, speakMs: 3501 })).toBe("understand");
    expect(tierFor({ understandMs: 3001, speakMs: 3000 })).toBe("none");
    expect(tierFor({ understandMs: 2000, speakMs: 8001 })).toBe("none");
    expect(tierFor({ understandMs: 3000, speakMs: 0 }, { variant: "light" })).toBe("light");
    expect(tierFor({ understandMs: 3001, speakMs: 0 }, { variant: "light" })).toBe("none");
    expect([lowerTier("full"), lowerTier("understand")]).toEqual(["understand", "none"]);
  });

  test("three slow turns in a row, not three in total", () => {
    const watch = createSlowWatch();
    expect([7000, 7000, 5000, 7000, 7000, 6001].map(watch.push)).toEqual([false, false, false, false, false, true]);
  });
});

describe("integrity", () => {
  const bytes = new Uint8Array(100).map((_, index) => index);
  const blob = (data) => ({ size: data.length, slice: (from, to) => ({ arrayBuffer: async () => data.slice(from, to).buffer }) });
  const digest = (data, options) => blockDigest(blob(data), 32, { subtle: webcrypto.subtle, ...options });

  test("the digest is the hash of the hashes of each block, as hash_files.py writes it", async () => {
    const { createHash } = jest.requireActual("crypto");
    const joined = Buffer.concat([0, 32, 64, 96].map((from) => createHash("sha256").update(bytes.slice(from, from + 32)).digest()));
    const seen = [];
    expect(await digest(bytes, { onBytes: (done) => seen.push(done) })).toBe(createHash("sha256").update(joined).digest("hex"));
    expect(seen).toEqual([32, 64, 96, 100]);
  });

  test("one changed byte changes it, and it can be stopped", async () => {
    const wrong = bytes.slice();
    wrong[50] ^= 1;
    expect(await digest(wrong)).not.toBe(await digest(bytes));
    const stop = new AbortController();
    stop.abort();
    await expect(digest(bytes, { signal: stop.signal })).rejects.toBeDefined();
  });
});

describe("download", () => {
  test("creating the adapter loads nothing, and nothing is installed without asking", async () => {
    const { adapter, engines } = setup();
    expect(adapter.status()).toMatchObject({ phase: "none", tier: "none", label: "preview" });
    expect(await adapter.understand(PROMPT, "g")).toBeNull();
    expect(await adapter.speak(PROMPT, "g")).toBeNull();
    expect(await adapter.countTokens("hola")).toBeNull();
    await adapter.check();
    expect(engines()).toBe(0);
  });

  test("with the release off there is nothing to install", async () => {
    const { adapter, engines } = setup({ release: { ...clone(RELEASE), state: { understand: "off", speak: "off" }, adapter: null } });
    expect(await adapter.install()).toEqual({ error: "off" });
    expect(await adapter.check()).toEqual({ ok: false, reason: "off" });
    expect(engines()).toBe(0);
  });

  test("a computer that cannot run it never starts the download", async () => {
    const { adapter, engines } = setup({ device: { ...goodDevice, webgpu: false } });
    expect(await adapter.install()).toEqual({ error: "webgpu" });
    expect(adapter.status()).toMatchObject({ phase: "none", error: "webgpu" });
    expect(engines()).toBe(0);
  });

  test("downloads, checks, remembers and asks the browser to keep the storage", async () => {
    const persist = jest.fn(async () => true);
    const { adapter, storage, engine } = setup({ nav: { storage: { persist } } });
    const phases = new Set();
    adapter.subscribe((state) => phases.add(state.phase));
    expect(await adapter.install()).toEqual({ ok: true });
    expect([...phases]).toEqual(["downloading", "verifying", "installed"]);
    expect(persist).toHaveBeenCalled();
    expect(engine.disk.size).toBe(2);
    expect(hasModelRecord(storage)).toBe(true);
    expect(adapter.status()).toMatchObject({ phase: "installed", error: null, update: false });
    const later = setup({ storage, engine });
    expect(later.adapter.status().phase).toBe("installed");
    expect(later.engines()).toBe(0);
  });

  test("a damaged file is deleted and never used", async () => {
    const { adapter, engine, storage } = setup({ digest: async (blob) => (blob.file.role === "adapter" ? "0".repeat(64) : blob.file.blocks) });
    expect(await adapter.install()).toEqual({ error: "hash" });
    expect([...engine.disk.keys()]).toEqual([expect.stringContaining("Qwen3.5-2B")]); // The good one is kept for the retry
    expect(readRecord(storage).state).toBe("partial");
    expect((await adapter.load()).error).toBe("missing");
  });

  test("pause keeps the bytes and resume goes on", async () => {
    const engine = fakeEngine();
    const whole = engine.fetchFile;
    engine.fetchFile = (file, { signal, onBytes }) =>
      new Promise((resolve, reject) => {
        engine.disk.set(file.url, 4e8);
        onBytes(4e8);
        signal.addEventListener("abort", () => reject(new Error("aborted")));
      });
    const { adapter, storage } = setup({ engine });
    const running = adapter.install();
    expect(adapter.install()).toBe(running); // A second click does not start another
    await new Promise((resolve) => setTimeout(resolve, 0));
    await adapter.pause();
    expect(await running).toEqual({ error: "aborted" });
    expect(adapter.status()).toMatchObject({ phase: "partial", loaded: 4e8, error: null });
    engine.fetchFile = whole;
    const later = setup({ engine, storage });
    expect(later.adapter.status()).toMatchObject({ phase: "partial", loaded: 4e8 });
    expect(await later.adapter.install()).toEqual({ ok: true });
  });

  test.each(["space", "closed", "network"])("a failure is explained and the game goes on: %s", async (code) => {
    const engine = fakeEngine({ fetchFile: async () => { throw Object.assign(new Error(code), { code }); } });
    const { adapter } = setup({ engine });
    expect(await adapter.install()).toEqual({ error: code });
    expect(adapter.status()).toMatchObject({ phase: "none", error: code });
  });

  test("another tab already downloading", async () => {
    const { adapter } = setup({ nav: { locks: { request: async (_name, _options, run) => run(null) } } });
    expect(await adapter.install()).toEqual({ error: "busy" });
  });

  test("a new version replaces the old one only when it is whole", async () => {
    const { storage, engine } = await ready();
    const newer = published({ adapter: { ...MODEL.devAdapter, id: "overcut-2", scale: 1, sha256: "f".repeat(64) } });
    const broken = setup({ storage, engine, release: newer, digest: async () => "bad" });
    expect(broken.adapter.status()).toMatchObject({ phase: "installed", update: true });
    const oldUrls = readRecord(storage).plan.files.map((file) => file.url);
    await broken.adapter.install();
    expect(broken.adapter.status().phase).toBe("installed");
    expect(oldUrls.every((url) => engine.disk.has(url))).toBe(true);
    expect((await broken.adapter.load()).phase).toBe("ready");
    const good = setup({ storage, engine, release: newer });
    expect(await good.adapter.install()).toEqual({ ok: true });
    expect(good.adapter.status()).toMatchObject({ update: false, version: expect.stringContaining("overcut-2") });
    expect(engine.disk.size).toBe(2);
    expect(engine.disk.has(oldUrls[1])).toBe(false);
  });

  test("delete leaves no file and no note", async () => {
    const { adapter, engine, storage } = await ready();
    await adapter.remove();
    expect(engine.disk.size).toBe(0);
    expect(storage.getItem(RECORD_KEY)).toBeNull();
    expect(engine.inMemory).toBe(false);
    expect(adapter.status()).toMatchObject({ phase: "none", tier: "none", loaded: 0 });
  });

  test("a note that makes no sense is ignored", () => {
    const storage = memoryStorage();
    ["", "{", "3", '{"state":"installed"}', '{"state":"installed","plan":{"files":[{},{}]}}'].forEach((text) => {
      storage.setItem(RECORD_KEY, text);
      expect(readRecord(storage)).toBeNull();
    });
  });
});

describe("in memory", () => {
  test("loads once, warms up, measures and decides the tier", async () => {
    const { adapter, engine } = setup();
    await adapter.install();
    const [one, two] = await Promise.all([adapter.load(), adapter.load()]);
    expect(one).toBe(two);
    expect(engine.loads).toBe(1);
    expect(engine.calls).toHaveLength(4); // Two whole turns: warm, then measured
    expect(one).toMatchObject({ phase: "ready", tier: "full", timings: { understandMs: 900, speakMs: 1100 } });
  });

  test("a middling computer understands and templates answer", async () => {
    const engine = fakeEngine();
    engine.ms = { understand: 2500, speak: 5000 };
    const { adapter } = await ready({ engine });
    expect(adapter.status().tier).toBe("understand");
    expect(await adapter.understand(PROMPT, "g")).toEqual({ acts: [{ a: "thank", q: "Gracias" }] });
    expect(await adapter.speak(PROMPT, "g")).toBeNull();
  });

  test("a slow computer frees the memory and says why", async () => {
    const engine = fakeEngine();
    engine.ms = { understand: 9000, speak: 9000 };
    const { adapter } = await ready({ engine });
    expect(adapter.status()).toMatchObject({ phase: "installed", tier: "none", error: "slow" });
    expect(engine.inMemory).toBe(false);
  });

  test("a model trained for other prompts stays off", async () => {
    const { adapter } = await ready({ promptVersion: 4 });
    expect(adapter.status()).toMatchObject({ phase: "installed", error: "prompt-version" });
    expect(await adapter.understand(PROMPT, "g")).toBeNull();
  });

  test("withdrawing the release turns an installed copy off", async () => {
    const { storage, engine } = await ready();
    const later = setup({ storage, engine, release: published({ state: { understand: "off", speak: "off" } }) });
    expect((await later.adapter.load()).error).toBe("off");
    const half = setup({ storage, engine, release: published({ state: { understand: "preview", speak: "off" } }) });
    await half.adapter.load();
    expect(await half.adapter.understand(PROMPT, "g")).not.toBeNull();
    expect(await half.adapter.speak(PROMPT, "g")).toBeNull();
  });

  test("files the browser deleted are noticed", async () => {
    const { storage } = await ready();
    const empty = fakeEngine({ load: async () => { throw Object.assign(new Error("missing"), { code: "missing" }); } });
    const later = setup({ storage, engine: empty });
    expect(await later.adapter.load()).toMatchObject({ phase: "none", error: "missing" });
    expect(hasModelRecord(storage)).toBe(false);
  });

  test("unload during a load leaves nothing in memory", async () => {
    const { adapter, engine } = setup();
    await adapter.install();
    adapter.load();
    await adapter.unload();
    expect(adapter.status()).toMatchObject({ phase: "installed", tier: "none" });
    expect(engine.inMemory).toBe(false);
  });
});

describe("answers", () => {
  test("understand returns the object, speak the text and whether it ended", async () => {
    const { adapter, engine } = await ready();
    engine.next = async (request) => ({ text: ' {"acts":[]} ', finish: "stop", firstMs: 1, ms: 5, request });
    expect(await adapter.understand({ system: "s", user: "u" }, "GU")).toEqual({ acts: [] });
    expect(engine.calls.at(-1)).toMatchObject({ grammar: "GU", temperature: 0, maxTokens: 160, scale: 1, messages: [{ role: "system", content: "s" }, { role: "user", content: "u" }] });
    engine.next = async ({ onToken }) => {
      onToken("Hola", "Hola");
      return { text: "Hola", finish: "length", firstMs: 1, ms: 5 };
    };
    const seen = [];
    expect(await adapter.speak(PROMPT, "GH", { onToken: (_piece, text) => seen.push(text) })).toEqual({ text: "Hola", finished: false });
    expect(seen).toEqual(["Hola"]);
    expect(engine.calls.at(-1)).toMatchObject({ temperature: 0.7, maxTokens: 130 });
  });

  test("two retries of a line use different seeds", async () => {
    const { adapter, engine } = await ready();
    await adapter.speak(PROMPT, "g");
    await adapter.speak(PROMPT, "g");
    expect(engine.calls.at(-1).seed).not.toBe(engine.calls.at(-2).seed);
  });

  test("a cut or broken JSON is no act", async () => {
    const { adapter, engine } = await ready();
    engine.next = async () => ({ text: '{"acts":[', finish: "length", ms: 5 });
    expect(await adapter.understand(PROMPT, "g")).toBeNull();
    engine.next = async () => ({ text: "nope", finish: "stop", ms: 5 });
    expect(await adapter.understand(PROMPT, "g")).toBeNull();
    expect(adapter.status().phase).toBe("ready");
  });

  test("a request over its budget is not sent", async () => {
    const { adapter, engine } = await ready();
    const before = engine.calls.length;
    expect(await adapter.understand([{ role: "user", content: "x".repeat(4 * MODEL.budgets.understand.input) }], "g")).toBeNull();
    expect(engine.calls).toHaveLength(before);
    expect(adapter.status()).toMatchObject({ phase: "ready", error: "budget" });
  });

  test("closing the conversation cancels, and the next one waits its turn", async () => {
    const { adapter, engine } = await ready();
    const order = [];
    engine.next = ({ signal }) =>
      new Promise((_resolve, reject) => {
        order.push("first");
        signal.addEventListener("abort", () => setTimeout(() => { order.push("freed"); reject(new Error("abort")); }, 5));
      });
    const stop = new AbortController();
    const first = adapter.speak(PROMPT, "g", { signal: stop.signal });
    const second = adapter.speak(PROMPT, "g").then((line) => { order.push("second"); return line; });
    await new Promise((resolve) => setTimeout(resolve, 5));
    engine.next = async () => ({ text: "Sí.", finish: "stop", ms: 5 });
    stop.abort();
    expect(await first).toBeNull();
    expect(await second).toEqual({ text: "Sí.", finished: true });
    expect(order).toEqual(["first", "freed", "second"]);
    expect(adapter.status()).toMatchObject({ phase: "ready", error: null });
  });

  test("a hung engine times out, and two failures in a row free the memory", async () => {
    const model = { ...clone(MODEL), timeouts: { ...MODEL.timeouts, understandMs: 10, cancelMs: 10 } };
    const hung = await ready({ model });
    hung.engine.next = () => new Promise(() => {});
    expect(await hung.adapter.understand(PROMPT, "g")).toBeNull();
    expect(hung.adapter.status()).toMatchObject({ phase: "installed", error: "engine" });
    expect(hung.engine.inMemory).toBe(false);
    const failing = await ready();
    failing.engine.next = async () => { throw new Error("gpu lost"); };
    expect(await failing.adapter.understand(PROMPT, "g")).toBeNull();
    expect(failing.adapter.status()).toMatchObject({ phase: "ready", error: "answer" });
    expect(await failing.adapter.understand(PROMPT, "g")).toBeNull();
    expect(failing.adapter.status()).toMatchObject({ phase: "installed", error: "engine" });
    failing.engine.next = null;
    expect((await failing.adapter.load()).phase).toBe("ready");
  });

  test("three slow turns propose a lower tier and never apply it alone", async () => {
    const { adapter, engine } = await ready();
    engine.next = async (_request, kind) => ({ text: "{}", finish: "stop", ms: kind === "speak" ? 5000 : 1500 });
    for (let turn = 0; turn < 3; turn += 1) {
      expect(adapter.status().notice).toBeNull();
      await adapter.understand(PROMPT, "g");
      await adapter.speak(PROMPT, "g");
    }
    expect(adapter.status()).toMatchObject({ tier: "full", notice: { kind: "slow", suggest: "understand" } });
    await adapter.setTier("understand");
    expect(adapter.status()).toMatchObject({ tier: "understand", notice: null });
    await adapter.setTier("full");
    expect(adapter.status().tier).toBe("full");
    await adapter.setTier("none");
    expect(adapter.status()).toMatchObject({ phase: "installed", tier: "none" });
    expect(engine.inMemory).toBe(false);
  });

  test("the status is one unchanged object between changes, as React needs", async () => {
    const { adapter } = await ready();
    expect(adapter.status()).toBe(adapter.status());
  });
});

describe("the engine's talker", () => {
  test("the adapter has everything the talker and its stand-ins use, and takes its prompts as they are written", async () => {
    const { adapter, engine } = await ready({ promptVersion: PROMPT_VERSION, release: published({ promptVersion: PROMPT_VERSION }) });
    Object.keys(scriptedAdapter()).filter((key) => key !== "asked").forEach((key) => expect([key, typeof adapter[key]]).not.toEqual([key, "undefined"]));
    const packet = {
      v: 1, type: "driver_talk", lang: "es", era: { year: 1988, phase: "racing", round: 3, races: 16, absent: [] }, other: { kind: "driver", traits: [] }, relation: { word: "tense", reason: null }, table: [],
      legal: { acts: ["ask", "thank", "unclear"], topics: ["mood"], options: [], clauses: [], terms: [], roles: [], optionText: {} }, facts: [], memory: [], recent: [],
    };
    const prompt = await understandPrompt(packet, "Gracias", { countTokens: adapter.countTokens });
    expect(toIntent(await adapter.understand(prompt, understandGrammar(packet)), packet)).toEqual({ acts: [{ act: "thank", quote: "Gracias" }] });
    expect(engine.calls.at(-1).messages.map((message) => message.role)).toEqual(["system", "user"]);
  });
});

describe("borders", () => {
  const files = fs.readdirSync(__dirname).filter((name) => name.endsWith(".js") && !name.endsWith(".test.js"));
  const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

  test("only wllama.js and wasmUrls.js name the engine, and both hang from a dynamic import", () => {
    const naming = files.filter((name) => /from "@wllama|new URL\("@wllama/.test(read(name)));
    expect(naming.sort()).toEqual(["wasmUrls.js", "wllama.js"]);
    files.filter((name) => name !== "wllama.js").forEach((name) => expect(read(name)).not.toMatch(/^import .*"\.\/(wllama|wasmUrls)"/m));
  });

  test("record.js imports nothing, so knowing whether there is a model costs nothing", () => {
    expect(read("record.js")).not.toMatch(/\bimport\b[^.]*from/);
  });

  test("the simulation does not know the model", () => {
    const walk = (folder) => fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.join(folder, entry.name)]));
    const guilty = walk(path.join(__dirname, "../engine")).filter((file) => file.endsWith(".js") && /from ["'][./]+llm\/|import\(["'][./]+llm\//.test(fs.readFileSync(file, "utf8")));
    expect(guilty).toEqual([]);
  });
});
