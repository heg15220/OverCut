/**
 * The game's only door to the dialogue model (GESTION-VIVA §8.1 and §8.8, RF-INB-04, RNF-03, RNF-04).
 *
 * The model is optional and off by default. It understands what the player types and puts the engine's decision
 * into words; it decides nothing. Whatever fails here (no GPU, no space, a slow or broken answer) comes back as
 * null, and the talker answers with a template, so no conversation depends on this file.
 *
 * Load it only when it is needed, so a player without the model downloads none of it:
 *
 *   if (hasModelRecord() || playerOpensTheModelPanel) {      // llm/record.js, a few lines with no imports
 *     const { createModelAdapter } = await import(/* webpackChunkName: "manager-llm" *\/ "../llm/adapter");
 *   }
 *
 * Contract used by engine/gestion/dialogue/talker.js:
 *   { id, version, status(), load(), understand(), speak(), countTokens(), unload(), remove() }
 * For Settings: check(), install(), pause(), subscribe(), setTier(), dismissNotice().
 */

import { MODEL, RELEASE, devMode, downloadBytes, planFor, releaseLabel, statesFor } from "./manifest";
import { canInstall, createSlowWatch, inspectDevice, lowerTier, tierFor } from "./device";
import { blockDigest } from "./hash";
import { PROBE_GRAMMAR, probeTurn } from "./probe";
import { clearRecord, readRecord, writeRecord } from "./record";

const loadWllama = async (config) => {
  const { createEngine } = await import(/* webpackChunkName: "manager-llm-engine" */ "./wllama");
  return createEngine({ config });
};

const codeOf = (error) => (error && error.code && typeof error.code === "string" ? error.code : "failed");

const failure = (code) => Object.assign(new Error(code), { code });

/** Rejects when `signal` stops or `ms` pass, for the steps the engine cannot interrupt on its own. */
const guarded = (work, { signal, ms, code }) =>
  new Promise((resolve, reject) => {
    let handle = null;
    const stop = () => settle(reject, failure("aborted"));
    const settle = (finish, value) => {
      if (handle !== null) window.clearTimeout(handle);
      if (signal) signal.removeEventListener("abort", stop);
      finish(value);
    };
    if (signal && signal.aborted) {
      stop();
      return;
    }
    if (signal) signal.addEventListener("abort", stop, { once: true });
    if (ms) handle = window.setTimeout(() => settle(reject, failure(code)), ms);
    work.then((value) => settle(resolve, value), (error) => settle(reject, error));
  });

/** One controller that follows the caller's signal as well as our own stops. */
const linked = (signal) => {
  const controller = new AbortController();
  const follow = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", follow, { once: true });
  }
  return { controller, release: () => signal && signal.removeEventListener("abort", follow) };
};

/** prompt.js may hand over the two messages as a list or as `{ system, user }`. */
const messagesOf = (prompt) =>
  Array.isArray(prompt)
    ? prompt
    : [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ];

export const createModelAdapter = ({
  promptVersion = null, // PROMPT_VERSION of engine/gestion/dialogue/prompt.js
  model = MODEL,
  release = RELEASE,
  dev = devMode(),
  loadEngine = loadWllama,
  inspect = inspectDevice,
  digest = blockDigest,
  nav = typeof navigator === "undefined" ? {} : navigator,
  storage,
} = {}) => {
  const listeners = new Set();
  const slow = createSlowWatch(model.slowTurns);
  const newest = (variant) => planFor({ variant, model, release, dev });

  let record = readRecord(storage);
  let plan = record ? record.plan : newest("full");
  let engine = null;
  let enginePromise = null;
  let loading = null;
  let installing = null;
  let removal = 0; // Bumped by unload/remove so a load already on its way does not come back to life
  let queue = Promise.resolve();
  let running = null;
  let understoodMs = 0;
  let turns = 0;
  let failures = 0;

  const permissions = () => (plan ? statesFor({ variant: plan.variant, release, dev }) : { understand: "off", speak: "off" });

  const describe = () => {
    const states = permissions();
    const latest = newest(plan ? plan.variant : "full");
    return {
      release: states,
      label: releaseLabel(states),
      version: record && record.state === "installed" ? record.plan.version : null,
      update: Boolean(record && record.state === "installed" && latest && latest.version !== record.plan.version),
      variant: plan ? plan.variant : "full",
      total: downloadBytes(plan, model),
    };
  };

  let state = {
    phase: record ? (record.state === "installed" ? "installed" : "partial") : "none",
    tier: "none",
    measured: "none",
    loaded: record && record.state !== "installed" ? record.loaded || 0 : 0,
    error: null,
    notice: null,
    timings: null,
    ...describe(),
  };

  const set = (change) => {
    state = { ...state, ...change, ...describe() };
    listeners.forEach((listener) => listener(state));
    return state;
  };

  const getEngine = async () => {
    if (engine) return engine;
    if (!enginePromise) {
      enginePromise = loadEngine(model).then(
        (made) => {
          engine = made;
          return made;
        },
        (error) => {
          enginePromise = null; // A failed chunk can be asked for again
          throw Object.assign(new Error("network"), { code: "network", cause: error });
        }
      );
    }
    return enginePromise;
  };

  const save = (next) => {
    record = next;
    if (next) writeRecord(next, storage);
    else clearRecord(storage);
  };

  /* ---- Before the download ---- */

  /** What this computer can do and how much is already on disk. Nothing is stored or sent. */
  const check = async ({ variant = "full" } = {}) => {
    const wanted = newest(variant);
    if (!wanted) return { ok: false, reason: "off" };
    const already = record && record.state === "partial" && record.plan.version === wanted.version ? record.loaded || 0 : 0;
    return { ...canInstall(await inspect(), { variant, already, model }), total: downloadBytes(wanted, model), already };
  };

  /* ---- Download, pause and check ---- */

  const fetchAll = async (wanted, signal, onProgress) => {
    const tools = await getEngine();
    let before = 0;
    const report = (bytes) => {
      const loaded = before + bytes;
      set({ loaded });
      if (onProgress) onProgress({ phase: "downloading", loaded, total: wanted.bytes });
    };
    for (const file of wanted.files) {
      const have = await tools.stored(file);
      report(have.bytes);
      if (!have.complete) await tools.fetchFile(file, { signal, onBytes: report });
      before += file.bytes;
    }
    set({ phase: "verifying", loaded: 0 });
    before = 0;
    for (const file of wanted.files) {
      const blob = await tools.open(file);
      const offset = before;
      const sum =
        blob && blob.size === file.bytes
          ? await digest(blob, model.download.blockBytes, {
              signal,
              onBytes: (bytes) => {
                set({ loaded: offset + bytes });
                if (onProgress) onProgress({ phase: "verifying", loaded: offset + bytes, total: wanted.bytes });
              },
            })
          : null;
      if (sum !== file.blocks) {
        await tools.prune(wanted.files.filter((other) => other !== file).concat(record && record.state === "installed" ? record.plan.files : []));
        throw failure("hash");
      }
      before += file.bytes;
    }
  };

  /** The bytes kept after a stop, for "resume" and for the space check. */
  const keptBytes = async (wanted) => {
    if (!engine) return 0;
    let kept = 0;
    for (const file of wanted.files) kept += (await engine.stored(file).catch(() => ({ bytes: 0 }))).bytes;
    return kept;
  };

  const runInstall = async (variant, signal, onProgress) => {
    const wanted = newest(variant);
    if (!wanted) return { error: "off" };
    if (record && record.state === "installed" && record.plan.version === wanted.version) return { ok: true };
    const verdict = await check({ variant });
    if (!verdict.ok) {
      set({ error: verdict.reason });
      return { error: verdict.reason };
    }
    if (nav.storage && nav.storage.persist) await nav.storage.persist().catch(() => false);
    const old = record && record.state === "installed" ? record : null; // Its files stay until the new ones are whole
    if (old) await unload(); // Templates answer meanwhile; if the update fails, the old one is still here
    else plan = wanted;
    set({ phase: "downloading", error: null, loaded: verdict.already });
    try {
      await fetchAll(wanted, signal, onProgress);
      if (signal.aborted) throw failure("aborted");
    } catch (error) {
      const code = signal.aborted ? "aborted" : codeOf(error);
      const kept = await keptBytes(wanted);
      if (!old) save(kept > 0 ? { state: "partial", plan: wanted, loaded: kept } : null);
      set({ phase: old ? "installed" : kept > 0 ? "partial" : "none", loaded: kept, error: code === "aborted" ? null : code });
      return { error: code };
    }
    plan = wanted;
    save({ state: "installed", plan: wanted });
    await engine.prune(wanted.files).catch(() => {}); // The version it replaces, if any
    set({ phase: "installed", loaded: wanted.bytes, error: null });
    return { ok: true };
  };

  /** Downloads, or goes on from where it stopped. Call it only after the player has agreed to `total` bytes. */
  const install = ({ variant = "full", onProgress, signal } = {}) => {
    if (installing) return installing.promise;
    const { controller, release: unlink } = linked(signal);
    const work = () => runInstall(variant, controller.signal, onProgress);
    // Two tabs must not write the same file.
    const guardedWork =
      nav.locks && nav.locks.request
        ? nav.locks.request("overcut-llm-install", { ifAvailable: true }, (lock) => {
            if (lock) return work();
            set({ error: "busy" });
            return { error: "busy" };
          })
        : work();
    const promise = Promise.resolve(guardedWork)
      .catch((error) => {
        set({ phase: record && record.state === "installed" ? "installed" : record ? "partial" : "none", error: codeOf(error) });
        return { error: codeOf(error) };
      })
      .finally(() => {
        unlink();
        installing = null;
      });
    installing = { promise, controller };
    return promise;
  };

  /** Stops the download and keeps what is complete. `install()` goes on from there. */
  const pause = async () => {
    if (!installing) return state;
    installing.controller.abort();
    await installing.promise;
    return state;
  };

  /* ---- Memory ---- */

  const usable = () => {
    if (!plan || !record || record.state !== "installed") return "missing";
    const states = permissions();
    if (states.understand === "off" && states.speak === "off") return "off";
    if (plan.promptVersion !== null && plan.promptVersion !== promptVersion) return "prompt-version";
    return null;
  };

  const requestOf = (kind, messages, extra) => {
    const budget = model.budgets[kind];
    const sampling = model.sampling[kind];
    return { messages, maxTokens: budget.output, temperature: sampling.temperature, topP: sampling.topP, scale: plan.scale, ...extra };
  };

  /** A whole turn of fixed size, once to warm up and once to measure. */
  const measure = async (signal) => {
    let times = null;
    for (const round of [1, 2]) {
      const turn = probeTurn(round);
      const heard = await engine.chat(requestOf("understand", turn.understand, { grammar: PROBE_GRAMMAR, maxTokens: model.probe.understandTokens, signal }));
      const said =
        plan.variant === "light"
          ? { ms: 0, firstMs: 0 }
          : await engine.chat(requestOf("speak", turn.speak, { grammar: PROBE_GRAMMAR, maxTokens: model.probe.speakTokens, signal, seed: round }));
      times = { understandMs: Math.round(heard.ms), firstTokenMs: Math.round(said.firstMs || 0), speakMs: Math.round(said.ms) };
    }
    return times;
  };

  const runLoad = async (signal, onProgress) => {
    const reason = usable();
    if (reason) return set({ error: reason });
    const ticket = removal;
    set({ phase: "loading", error: null, notice: null });
    if (onProgress) onProgress({ phase: "loading" });
    try {
      const tools = await guarded(getEngine(), { signal });
      const [base, adapter] = plan.files;
      await guarded(tools.load({ base, adapter, scale: plan.scale }), { signal, ms: model.timeouts.loadMs, code: "load-timeout" });
      set({ phase: "measuring" });
      if (onProgress) onProgress({ phase: "measuring" });
      const timings = await guarded(measure(signal), { signal, ms: model.timeouts.loadMs, code: "load-timeout" });
      if (ticket !== removal) throw failure("aborted");
      const measured = tierFor(timings, { variant: plan.variant, model });
      slow.reset();
      if (measured === "none") {
        await tools.exit();
        return set({ phase: "installed", tier: "none", measured, timings, error: "slow" });
      }
      return set({ phase: "ready", tier: measured, measured, timings });
    } catch (error) {
      if (engine) await engine.exit();
      const code = signal.aborted || ticket !== removal ? "aborted" : codeOf(error);
      if (code === "missing") {
        // The browser emptied its storage: the record no longer says the truth.
        save(null);
        plan = newest("full");
        return set({ phase: "none", tier: "none", loaded: 0, error: "missing" });
      }
      return set({ phase: record ? "installed" : "none", tier: "none", error: code === "aborted" ? null : code });
    }
  };

  /** Brings the model to memory and decides the tier. Safe to call twice. */
  const load = ({ onProgress, signal } = {}) => {
    if (state.phase === "ready") return Promise.resolve(state);
    if (loading) return loading.promise;
    if (installing) return Promise.resolve(state);
    const { controller, release: unlink } = linked(signal);
    const promise = runLoad(controller.signal, onProgress).finally(() => {
      unlink();
      loading = null;
    });
    loading = { promise, controller };
    return promise;
  };

  /** Frees the memory (a race weekend starts, or the player turns it off). The files stay. */
  async function unload() {
    removal += 1;
    if (running) running.abort();
    if (loading) {
      loading.controller.abort();
      await loading.promise;
    }
    await queue;
    if (engine) await engine.exit();
    slow.reset();
    if (state.phase === "ready") set({ phase: "installed", tier: "none", notice: null });
    return state;
  }

  /** Deletes every file of the model, finished or not. */
  const remove = async () => {
    await pause();
    await unload();
    try {
      await (await getEngine()).prune([]);
    } catch (error) {
      return set({ error: codeOf(error) });
    }
    save(null);
    plan = newest("full");
    return set({ phase: "none", tier: "none", measured: "none", loaded: 0, error: null, notice: null, timings: null });
  };

  /* ---- Talking ---- */

  const can = (kind) => {
    if (state.phase !== "ready" || state.release[kind] === "off") return false;
    return kind === "speak" ? state.tier === "full" : state.tier !== "none";
  };

  /** One request at a time: a second conversation waits its turn instead of sharing the slot. */
  const ask = (kind, prompt, grammar, { signal, onToken, seed } = {}) => {
    if (!can(kind)) return Promise.resolve(null);
    const { controller, release: unlink } = linked(signal);
    const work = async () => {
      if (controller.signal.aborted || !can(kind)) return null;
      running = controller;
      const limit = model.timeouts[`${kind}Ms`];
      let pending = null;
      try {
        const messages = messagesOf(prompt);
        const size = await guarded(engine.countTokens(messages.map((message) => message.content).join("\n")), { signal: controller.signal, ms: limit, code: "timeout" });
        if (size + model.budgets[kind].template > model.budgets[kind].input) throw failure("budget");
        pending = engine.chat(requestOf(kind, messages, { grammar, signal: controller.signal, onToken, seed }));
        const answer = await guarded(pending, {
          signal: controller.signal,
          ms: limit,
          code: "timeout",
        });
        failures = 0;
        if (state.error) set({ error: null });
        return answer;
      } catch (error) {
        const code = controller.signal.aborted ? "aborted" : codeOf(error);
        controller.abort();
        if (code === "budget") {
          set({ error: code });
          return null;
        }
        // The slot is free again only when the engine has really let go of the request.
        const freed = await guarded(pending ? pending.then(() => true, () => true) : Promise.resolve(true), { ms: model.timeouts.cancelMs, code: "stuck" }).catch(() => false);
        if (code !== "aborted") {
          failures += 1;
          if (code === "timeout") watch(limit);
        }
        if (!freed || failures >= model.timeouts.failuresInRow) {
          // A lost GPU or a dead worker: leave the memory clean and let the player load it again.
          failures = 0;
          await engine.exit();
          set({ phase: "installed", tier: "none", notice: null, error: "engine" });
        } else if (code !== "aborted") set({ error: code === "timeout" ? "timeout" : "answer" });
        return null;
      } finally {
        running = null;
        unlink();
      }
    };
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };

  const watch = (ms) => {
    if (slow.push(ms)) set({ notice: { kind: "slow", suggest: lowerTier(state.tier) } });
  };

  /** The player's sentence as the compact object of §8.3, or null. `grammar` comes from prompt.js. */
  const understand = async (prompt, grammar, { signal } = {}) => {
    const answer = await ask("understand", prompt, grammar, { signal });
    if (!answer) return null;
    understoodMs = answer.ms;
    if (state.tier !== "full" || state.release.speak === "off") watch(answer.ms);
    if (answer.finish !== "stop") return null; // Cut by the token limit: half a JSON is not an act
    try {
      const value = JSON.parse(answer.text);
      return value && typeof value === "object" ? value : null;
    } catch {
      return null;
    }
  };

  /** The engine's decision in words, with marks: `{ text, finished }`, or null. `onToken(piece, textSoFar)`. */
  const speak = async (prompt, grammar, { signal, onToken, seed } = {}) => {
    turns += 1;
    const answer = await ask("speak", prompt, grammar, { signal, onToken, seed: seed === undefined ? turns : seed });
    if (!answer) return null;
    watch(understoodMs + answer.ms);
    understoodMs = 0;
    return { text: answer.text.trim(), finished: answer.finish === "stop" };
  };

  /** Exact tokens of a text, or null while the model is not in memory. */
  const countTokens = async (text) => {
    if (state.phase !== "ready") return null;
    try {
      return await engine.countTokens(text);
    } catch {
      return null;
    }
  };

  /** The player accepts a lower tier (or goes back to the measured one). It never changes on its own. */
  const setTier = async (tier) => {
    if (state.phase !== "ready") return state;
    if (tier === "none") {
      await unload();
      return set({ notice: null });
    }
    const allowed = state.measured === "full" ? ["full", "understand"] : [state.measured];
    return allowed.includes(tier) ? set({ tier, notice: null }) : state;
  };

  return {
    id: "wllama",
    get version() {
      return plan ? plan.version : null;
    },
    status: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    check,
    install,
    pause,
    load,
    understand,
    speak,
    countTokens,
    unload,
    remove,
    setTier,
    dismissNotice: () => set({ notice: null }),
  };
};
