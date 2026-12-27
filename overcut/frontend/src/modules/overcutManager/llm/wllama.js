/**
 * The only file that knows the inference engine (wllama 4.1.0, llama.cpp in WebAssembly and WebGPU, MIT).
 *
 * It is a chunk of its own: a player who never accepts the download never fetches it. The engine works in its
 * own worker and keeps the files in OPFS, where a stopped download continues from its last complete block.
 * Docs read on 2026-12-27: README, guides/intro-v4.md, compat/README.md and the 4.1.0 type definitions.
 */

import * as runtime from "@wllama/wllama";
import { wasmUrls } from "./wasmUrls";

export class ModelError extends Error {
  constructor(code, cause) {
    super(code);
    this.code = code;
    this.cause = cause;
  }
}

const PARTIAL = "__partial__"; // Prefix wllama gives to the metadata of an unfinished file.

const QUIET = { debug: () => {}, log: () => {}, warn: () => {}, error: () => {} };

const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    const stop = () => {
      window.clearTimeout(handle);
      reject(new ModelError("aborted"));
    };
    const handle = window.setTimeout(() => {
      if (signal) signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    if (signal) signal.addEventListener("abort", stop, { once: true });
  });

const httpStatus = (error) => Number((/HTTP (\d{3})/.exec(String(error && error.message)) || [])[1]) || 0;

/** The engine's failures in the few words the interface can explain. */
const downloadError = (error, signal) => {
  if (error instanceof ModelError) return error;
  if (signal && signal.aborted) return new ModelError("aborted", error);
  if (error && error.name === "QuotaExceededError") return new ModelError("space", error);
  if (error && error.name === "NoModificationAllowedError") return new ModelError("busy", error);
  const status = httpStatus(error);
  if (status === 503) return new ModelError("closed", error); // The host reached its monthly limit.
  if (status) return new ModelError("http", error);
  return new ModelError("network", error);
};

export const createEngine = ({ config, lib = runtime, paths = wasmUrls() }) => {
  const { download, runtime: settings } = config;
  if (lib.DOWNLOAD_CONFIG) {
    lib.DOWNLOAD_CONFIG.partSize = download.blockBytes;
    lib.DOWNLOAD_CONFIG.savePrefixEvery = download.saveEveryBytes; // 256 MB by default: too much to lose on a pause
  }
  const cache = new lib.CacheManager();
  let instance = null;

  /** Bytes already on disk for a file; `complete` when nothing is missing. */
  const stored = async ({ url, bytes }) => {
    const name = await cache.getNameFromURL(url);
    const partial = await cache.getMetadata(`${PARTIAL}${name}`);
    if (partial && partial.originalURL === url) return { bytes: Math.min(partial.contiguous || 0, bytes), complete: false };
    const size = await cache.getSize(name);
    return size === bytes ? { bytes, complete: true } : { bytes: 0, complete: false };
  };

  /** One try. wllama waits for ever for a connection that is open but silent, so silence ends the try here. */
  const attemptFile = async (file, signal, onBytes) => {
    const stop = new AbortController();
    const cancel = () => stop.abort();
    let handle = null;
    let silent = false;
    let last = -1;
    const listen = () => {
      window.clearTimeout(handle);
      handle = window.setTimeout(() => {
        silent = true;
        cancel();
      }, download.stallMs);
    };
    if (signal) {
      if (signal.aborted) throw new ModelError("aborted");
      signal.addEventListener("abort", cancel, { once: true });
    }
    listen();
    try {
      await cache.download(file.url, {
        signal: stop.signal,
        connections: download.connections,
        retries: download.retries,
        progressCallback: ({ loaded }) => {
          if (loaded !== last) listen();
          last = loaded;
          if (onBytes) onBytes(loaded);
        },
      });
    } catch (error) {
      throw silent && !(signal && signal.aborted) ? new ModelError("stalled", error) : error;
    } finally {
      window.clearTimeout(handle);
      if (signal) signal.removeEventListener("abort", cancel);
    }
  };

  const fetchFile = async (file, { signal, onBytes }) => {
    let busy = 0;
    let stalls = 0;
    for (;;) {
      try {
        await attemptFile(file, signal, onBytes);
        return;
      } catch (error) {
        const stalled = error.code === "stalled";
        // 429: the server still counts the connections of the download that was just paused.
        const again = stalled ? (stalls += 1) <= download.retries : httpStatus(error) === 429 && (busy += 1) <= download.busyRetries;
        if ((signal && signal.aborted) || !again) throw stalled ? new ModelError("network", error) : downloadError(error, signal);
        if (!stalled) await pause(download.busyWaitMs, signal);
      }
    }
  };

  const open = (file) => cache.open(file.url);

  /** Deletes our files, finished or not, except `keep`. Other sites cannot be reached: OPFS belongs to the origin. */
  const prune = async (keep = []) => {
    const names = await Promise.all(keep.map((file) => cache.getNameFromURL(file.url)));
    await cache.deleteMany((entry) => !names.includes(entry.name));
  };

  const exit = async () => {
    const old = instance;
    instance = null;
    if (old) await old.exit().catch(() => {});
  };

  const load = async ({ base, adapter, scale }) => {
    await exit();
    const [baseBlob, adapterBlob] = await Promise.all([open(base), open(adapter)]);
    if (!baseBlob || !adapterBlob || baseBlob.size !== base.bytes || adapterBlob.size !== adapter.bytes) throw new ModelError("missing");
    const next = new lib.Wllama({ default: paths.main }, { logger: QUIET, suppressNativeLog: true, cacheManager: cache });
    next.setCompat({ wasm: paths.compat });
    instance = next;
    try {
      await next.loadModel([baseBlob], {
        n_ctx: settings.contextTokens,
        n_gpu_layers: settings.gpuLayers,
        n_parallel: settings.slots,
        lora_adapters: [{ blob: adapterBlob, scale }],
      });
    } catch (error) {
      if (instance === next) await exit();
      throw new ModelError("load", error);
    }
    if (instance !== next) throw new ModelError("aborted");
  };

  /** One request. Returns the text, why it stopped (`stop` or `length`) and the engine's own timings. */
  const chat = async ({ messages, grammar, maxTokens, temperature, topP, seed, signal, onToken, scale }) => {
    if (!instance) throw new ModelError("missing");
    const started = performance.now();
    const stream = await instance.createChatCompletion({
      messages,
      max_tokens: maxTokens,
      temperature,
      ...(topP ? { top_p: topP } : {}),
      ...(seed === undefined ? {} : { seed }),
      ...(grammar ? { grammar } : {}),
      ...(scale === undefined ? {} : { lora: [{ id: 0, scale }] }),
      cache_prompt: true,
      chat_template_kwargs: { enable_thinking: false },
      abortSignal: signal,
      stream: true,
    });
    let text = "";
    let finish = null;
    let timings = null;
    let firstMs = null;
    for await (const chunk of stream) {
      const choice = chunk.choices && chunk.choices[0];
      const piece = choice && choice.delta && choice.delta.content;
      if (piece) {
        if (firstMs === null) firstMs = performance.now() - started;
        text += piece;
        if (onToken) onToken(piece, text);
      }
      if (choice && choice.finish_reason) finish = choice.finish_reason;
      if (chunk.timings) timings = chunk.timings;
    }
    return { text, finish, timings, firstMs, ms: performance.now() - started };
  };

  const countTokens = async (text) => {
    if (!instance) throw new ModelError("missing");
    return (await instance.tokenize(text)).length;
  };

  return { stored, fetchFile, open, prune, load, chat, countTokens, exit, loaded: () => Boolean(instance) };
};
