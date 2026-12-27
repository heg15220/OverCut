/** The wrapper of the inference engine against a fake library with wllama 4.1.0's names (GESTION-VIVA §8.8). */

import { createEngine } from "./wllama";
import MODEL from "../data/balance/dialogue-model.json";

jest.mock("@wllama/wllama", () => ({}));
jest.mock("./wasmUrls", () => ({ wasmUrls: () => ({ main: "/main.wasm", compat: "/compat.wasm" }) }));

const config = { ...MODEL, download: { ...MODEL.download, busyWaitMs: 1, busyRetries: 2, retries: 2, stallMs: 30 } };
const file = { url: "http://x/abc/base.gguf", bytes: 100 };
const lora = { url: "http://x/def/lora.gguf", bytes: 10 };

const library = (cache = {}, chunks = []) => {
  const made = [];
  class CacheManager {
    getNameFromURL = async (url) => `name:${url}`;
    getMetadata = async () => null;
    getSize = async () => -1;
    open = async (url) => ({ size: url === file.url ? file.bytes : lora.bytes });
    download = async () => {};
    deleteMany = async () => {};
    constructor() {
      Object.assign(this, cache);
    }
  }
  class Wllama {
    constructor(paths, options) {
      Object.assign(this, { paths, options, exited: false, requests: [] });
      made.push(this);
    }
    setCompat(compat) {
      this.compat = compat;
    }
    async loadModel(blobs, params) {
      this.params = params;
      if (Wllama.failLoad) throw new Error("no memory");
    }
    async createChatCompletion(request) {
      this.requests.push(request);
      return (async function* stream() {
        yield* chunks;
      })();
    }
    async tokenize(text) {
      return text.split(" ").map((_, index) => index);
    }
    async exit() {
      this.exited = true;
    }
  }
  return { lib: { CacheManager, Wllama, DOWNLOAD_CONFIG: { partSize: 1, savePrefixEvery: 256 } }, made, Wllama };
};

const http = (status) => new Error(`Failed to fetch u: HTTP ${status}`);

test("never more than two connections, and a pause loses one block of each at most", async () => {
  const asked = [];
  const { lib } = library({ download: async (url, options) => asked.push([url, options.connections, options.retries]) });
  await createEngine({ config, lib }).fetchFile(file, {});
  expect(asked).toEqual([[file.url, 2, config.download.retries]]);
  expect(lib.DOWNLOAD_CONFIG).toEqual({ partSize: MODEL.download.blockBytes, savePrefixEvery: MODEL.download.saveEveryBytes });
});

test("waits when the host still counts the old connections, and gives up in the end", async () => {
  let tries = 0;
  const twice = library({ download: async () => { tries += 1; if (tries < 3) throw http(429); } });
  await createEngine({ config, lib: twice.lib }).fetchFile(file, {});
  expect(tries).toBe(3);
  const always = library({ download: async () => { throw http(429); } });
  await expect(createEngine({ config, lib: always.lib }).fetchFile(file, {})).rejects.toMatchObject({ code: "http" });
});

test.each([
  [http(503), "closed"],
  [http(404), "http"],
  [Object.assign(new Error(), { name: "QuotaExceededError" }), "space"],
  [Object.assign(new Error(), { name: "NoModificationAllowedError" }), "busy"],
  [new TypeError("Failed to fetch"), "network"],
])("each failure has a word: %s", async (error, code) => {
  const { lib } = library({ download: async () => { throw error; } });
  await expect(createEngine({ config, lib }).fetchFile(file, {})).rejects.toMatchObject({ code });
});

test("a silent connection is dropped and continued, and progress keeps it alive", async () => {
  let tries = 0;
  const hang = (signal) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("abort"))));
  const { lib } = library({
    download: async (_url, { signal, progressCallback }) => {
      tries += 1;
      if (tries === 1) return hang(signal);
      for (let loaded = 1; loaded < 5; loaded += 1) {
        await new Promise((resolve) => setTimeout(resolve, 15));
        progressCallback({ loaded });
      }
      return undefined;
    },
  });
  await createEngine({ config, lib }).fetchFile(file, {});
  expect(tries).toBe(2);
  const dead = library({ download: async (_url, { signal }) => hang(signal) });
  await expect(createEngine({ config, lib: dead.lib }).fetchFile(file, {})).rejects.toMatchObject({ code: "network" });
});

test("a stop is not a failure", async () => {
  const stop = new AbortController();
  const { lib } = library({ download: async () => { stop.abort(); throw http(429); } });
  await expect(createEngine({ config, lib }).fetchFile(file, { signal: stop.signal })).rejects.toMatchObject({ code: "aborted" });
});

test("knows what is on disk: nothing, a part or all", async () => {
  const none = createEngine({ config, lib: library().lib });
  expect(await none.stored(file)).toEqual({ bytes: 0, complete: false });
  const part = createEngine({ config, lib: library({ getMetadata: async (name) => (name.startsWith("__partial__") ? { originalURL: file.url, contiguous: 64 } : null), getSize: async () => 90 }).lib });
  expect(await part.stored(file)).toEqual({ bytes: 64, complete: false });
  const all = createEngine({ config, lib: library({ getSize: async () => 100 }).lib });
  expect(await all.stored(file)).toEqual({ bytes: 100, complete: true });
});

test("loads base and adapter with our own wasm files, never the CDN", async () => {
  const { lib, made } = library();
  await createEngine({ config, lib }).load({ base: file, adapter: lora, scale: 0.5 });
  expect(made[0].paths).toEqual({ default: "/main.wasm" });
  expect(made[0].compat).toEqual({ wasm: "/compat.wasm" });
  expect(made[0].params).toMatchObject({ n_ctx: 4096, n_parallel: 1, lora_adapters: [{ blob: { size: 10 }, scale: 0.5 }] });
});

test("a missing file and a failed load leave nothing behind", async () => {
  const gone = library({ open: async () => null });
  await expect(createEngine({ config, lib: gone.lib }).load({ base: file, adapter: lora, scale: 1 })).rejects.toMatchObject({ code: "missing" });
  const bad = library();
  bad.Wllama.failLoad = true;
  const engine = createEngine({ config, lib: bad.lib });
  await expect(engine.load({ base: file, adapter: lora, scale: 1 })).rejects.toMatchObject({ code: "load" });
  expect(bad.made[0].exited).toBe(true);
  expect(engine.loaded()).toBe(false);
});

test("a request asks for no reasoning, keeps the prompt cache and reports why it stopped", async () => {
  const { lib, made } = library({}, [{ choices: [{ delta: { content: "Ho" } }] }, { choices: [{ delta: { content: "la" } }] }, { choices: [{ delta: {}, finish_reason: "length" }], timings: { predicted_n: 2 } }]);
  const engine = createEngine({ config, lib });
  await engine.load({ base: file, adapter: lora, scale: 1 });
  const seen = [];
  const answer = await engine.chat({ messages: [], grammar: "g", maxTokens: 9, temperature: 0, scale: 1, onToken: (_piece, text) => seen.push(text) });
  expect(answer).toMatchObject({ text: "Hola", finish: "length", timings: { predicted_n: 2 } });
  expect(seen).toEqual(["Ho", "Hola"]);
  expect(made[0].requests[0]).toMatchObject({ cache_prompt: true, chat_template_kwargs: { enable_thinking: false }, lora: [{ id: 0, scale: 1 }], grammar: "g", max_tokens: 9 });
  expect(await engine.countTokens("a b c")).toBe(3);
  await engine.exit();
  await expect(engine.chat({ messages: [] })).rejects.toMatchObject({ code: "missing" });
});
