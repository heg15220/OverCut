/**
 * Acceptance hook of the dialogue model: the game's own adapter on `window.__overcutLlm`, only with the
 * development switch of manifest.js on (this machine's own addresses). `tools/manager-llm/bench/build_app.mjs`
 * adds the import to its private copy of src/index.js; nothing in the shipped game refers to this file.
 */

import { devMode } from "./manifest";
import { createModelAdapter } from "./adapter";

if (devMode()) {
  let engine = null;
  window.__overcutLlm = createModelAdapter({
    loadEngine: async (config) => {
      const { createEngine } = await import(/* webpackChunkName: "manager-llm-engine" */ "./wllama");
      engine = createEngine({ config });
      return engine;
    },
  });
  // A request without prompt or tier rules, to prove which adapter is answering.
  window.__overcutLlmRaw = (request) => engine.chat(request);
}
