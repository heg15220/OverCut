/**
 * What the optional dialogue model is made of and whether the player may use it (GESTION-VIVA §8.8, RF-INB-04).
 *
 * `data/balance/dialogue-model.json` fixes the runtime, the files, the budgets and the tiers;
 * `data/balance/dialogue-release.json` says which adapter is published and in which state
 * (`off` -> `preview` -> `released`, apart for understanding and speaking). Nothing here touches the network
 * and nothing here imports the inference engine.
 */

import MODEL from "../data/balance/dialogue-model.json";
import RELEASE from "../data/balance/dialogue-release.json";

export { MODEL, RELEASE };

const DEV_KEY = "overcut.llm.dev";
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

const safeStorage = () => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Blocked storage: the game goes on without the model.
  }
};

/**
 * Development switch. It only works on this machine's own addresses, so a published page cannot be talked into
 * loading a model from somewhere else: `localStorage["overcut.llm.dev"] = '{"base":"http://127.0.0.1:5191/manager-llm/"}'`.
 * `npm start` is always in development: the game offers the trial adapter from public/manager-llm/. Turn it off with
 * `localStorage["overcut.llm.dev"] = '"off"'`.
 */
export const devMode = ({ storage = safeStorage(), location = typeof window === "undefined" ? null : window.location, server = process.env.NODE_ENV === "development" } = {}) => {
  if (!storage || !location || !LOCAL_HOSTS.includes(location.hostname)) return null;
  try {
    const value = JSON.parse(storage.getItem(DEV_KEY) || (server ? "{}" : "null"));
    if (!value || typeof value !== "object") return null;
    if (!value.base) return {};
    const base = new URL(value.base, location.href);
    if (!LOCAL_HOSTS.includes(base.hostname)) return {};
    return { base: base.href.endsWith("/") ? base.href : `${base.href}/` };
  } catch {
    return null;
  }
};

/** Every file lives under the start of its own hash: a new version is a new address, so caches can be immutable. */
const fileOf = (role, entry, base) => ({
  role,
  file: entry.file,
  url: `${base}${entry.sha256.slice(0, 12)}/${entry.file}`,
  bytes: entry.bytes,
  blocks: entry.blocks,
});

const NOTHING = { understand: "off", speak: "off" };

/**
 * The files and permissions of one variant, or null while nothing is published.
 * `full` is the 2B model; `light` is the 0.8B one, which only understands and only when its own gates are passed.
 */
export const planFor = ({ variant = "full", model = MODEL, release = RELEASE, dev = devMode(), origin = typeof window === "undefined" ? "http://localhost" : window.location.origin } = {}) => {
  const light = variant === "light";
  const published = light ? release.light.adapter : release.adapter;
  let states = light ? { understand: release.light.state, speak: "off" } : release.state;
  let adapter = published;
  if (dev && !light) {
    states = { understand: states.understand === "off" ? "preview" : states.understand, speak: states.speak === "off" ? "preview" : states.speak };
    adapter = published || model.devAdapter;
  }
  if (!adapter || (states.understand === "off" && states.speak === "off")) return null;
  const base = model.models[light ? "light" : "full"];
  const root = (dev && dev.base) || new URL(model.download.path, origin).href;
  const files = [fileOf("base", base, root), fileOf("adapter", adapter, root)];
  return {
    variant,
    version: `${base.id}+${adapter.id}-${adapter.sha256.slice(0, 8)}`,
    model: base.id,
    scale: adapter.scale,
    promptVersion: published ? release.promptVersion : null, // null: the development adapter follows no prompt
    files,
    bytes: files.reduce((sum, file) => sum + file.bytes, 0),
  };
};

/** Current permissions. An installed copy obeys today's release, not the one it was installed with. */
export const statesFor = ({ variant = "full", release = RELEASE, dev = devMode() } = {}) => {
  if (variant === "light") return release.light.adapter ? { understand: release.light.state, speak: "off" } : NOTHING;
  if (!dev) return release.adapter ? release.state : NOTHING;
  return { understand: release.state.understand === "off" ? "preview" : release.state.understand, speak: release.state.speak === "off" ? "preview" : release.state.speak };
};

/** What Settings says about the model: "off", "preview" or "released", the weaker of the two halves in use. */
export const releaseLabel = ({ understand, speak }) => {
  const live = [understand, speak].filter((state) => state !== "off");
  if (!live.length) return "off";
  return live.length === 2 && live.every((state) => state === "released") ? "released" : "preview";
};

/** Megabytes the player downloads, engine included (RNF-03). */
export const downloadBytes = (plan, model = MODEL) => (plan ? plan.bytes + model.download.runtimeBytes : 0);
